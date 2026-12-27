import type { TournamentConfig, TournamentState } from './types.ts';
import { OPEN_GROUP_KEY } from './types.ts';

/** Epoch milliseconds when each round finished, keyed by group id ('' for open tournament). */
export type RoundCompletedAtMap = Record<string, Record<number, number>>;

export interface AmericanoEtaInput {
  state: TournamentState;
  groupId: string | null;
  eventDate: string;
  startTime: string;
  phase: 'upcoming' | 'live' | 'finished';
  roundNumbers: readonly number[];
  startedAt?: number | null;
  roundCompletedAt?: RoundCompletedAtMap;
  nowMs?: number;
}

export interface AmericanoEtaResult {
  /** Current estimated duration per round in minutes (initial or pace-adapted). */
  roundMinutes: number;
  /** True once observed completion timestamps have adjusted the estimate. */
  adapted: boolean;
  /** Approximate local start times formatted as HH:MM, keyed by round number. */
  times: Record<number, string>;
}

export interface RoundPaceInput {
  config: Pick<TournamentConfig, 'scoreUnit' | 'scoreMode' | 'targetValue'>;
  groupId: string | null;
  eventDate?: string;
  startTime?: string;
  startedAt?: number | null;
  roundCompletedAt?: RoundCompletedAtMap;
}

export interface RoundPaceResult {
  roundMinutes: number;
  adapted: boolean;
  startAnchorMs: number | null;
  lastCompleted: readonly [number, number] | null;
}

const MINUTES_PER_GOLDEN_POINT_GAME = 3.25;
const MINUTES_PER_POINT = 0.65;
const CHANGEOVER_MINUTES = 2;
const MIN_ROUND_MINUTES = 5;
const MAX_ROUND_MINUTES = 90;
const MS_PER_MINUTE = 60_000;
const MS_PER_DAY = 24 * 60 * MS_PER_MINUTE;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * Estimates initial average duration (in minutes) of one round from the scoring format.
 * Padel games here use Golden Point (no extended deuces), plus a short court changeover buffer.
 */
export function estimateInitialRoundMinutes(
  config: Pick<TournamentConfig, 'scoreUnit' | 'scoreMode' | 'targetValue'>,
): number {
  const target = Math.max(1, config.targetValue);
  let rawMinutes: number;
  if (config.scoreUnit === 'games') {
    const expectedGames =
      config.scoreMode === 'total'
        ? target
        : clamp(target * 1.55, target, Math.max(target, target * 2 - 1));
    rawMinutes = expectedGames * MINUTES_PER_GOLDEN_POINT_GAME + CHANGEOVER_MINUTES;
  } else {
    const expectedPoints =
      config.scoreMode === 'total'
        ? target
        : clamp(target * 1.6, target, Math.max(target, target * 2 - 1));
    rawMinutes = expectedPoints * MINUTES_PER_POINT + CHANGEOVER_MINUTES;
  }
  return Math.round(clamp(rawMinutes, MIN_ROUND_MINUTES, MAX_ROUND_MINUTES));
}

/**
 * Parses an event date (YYYY-MM-DD) and time (HH:MM) into local epoch milliseconds.
 * Returns null if either value is missing or invalid.
 */
export function parseScheduledStartMs(eventDate: string, startTime: string): number | null {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(eventDate.trim());
  const timeMatch = /^(\d{1,2}):(\d{2})$/.exec(startTime.trim());
  if (!dateMatch || !timeMatch) {
    return null;
  }
  const year = Number.parseInt(dateMatch[1] ?? '', 10);
  const month = Number.parseInt(dateMatch[2] ?? '', 10);
  const day = Number.parseInt(dateMatch[3] ?? '', 10);
  const hour = Number.parseInt(timeMatch[1] ?? '', 10);
  const minute = Number.parseInt(timeMatch[2] ?? '', 10);
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour < 0 || hour > 23 || minute < 0 || minute > 59) {
    return null;
  }
  const date = new Date(year, month - 1, day, hour, minute, 0, 0);
  if (
    Number.isNaN(date.getTime()) ||
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date.getTime();
}

/**
 * Parses an end time (HH:MM) on the tournament's event date (or the reference date when eventDate is empty).
 * If endTime is earlier than startTime (midnight rollover), shifts endTime to the following day.
 */
export function parseScheduledEndMs(
  eventDate: string | undefined,
  endTime: string | undefined,
  startTime?: string,
  referenceNowMs?: number,
): number | null {
  if (!endTime || !endTime.trim()) {
    return null;
  }
  let effectiveDate = eventDate?.trim() ?? '';
  if (!effectiveDate && typeof referenceNowMs === 'number' && Number.isFinite(referenceNowMs)) {
    const ref = new Date(referenceNowMs);
    const y = ref.getFullYear();
    const m = String(ref.getMonth() + 1).padStart(2, '0');
    const d = String(ref.getDate()).padStart(2, '0');
    effectiveDate = `${y}-${m}-${d}`;
  }
  if (!effectiveDate) {
    return null;
  }
  const endMs = parseScheduledStartMs(effectiveDate, endTime);
  if (endMs === null) {
    return null;
  }
  const startMs = startTime ? parseScheduledStartMs(effectiveDate, startTime) : null;
  if (startMs !== null && endMs < startMs) {
    return endMs + MS_PER_DAY;
  }
  return endMs;
}

export function formatEtaTime(epochMs: number): string {
  const date = new Date(epochMs);
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

/**
 * Estimates the current average round duration in minutes, blending the scoring-format baseline
 * with observed round completion timestamps when available.
 */
export function estimateEffectiveRoundMinutes(input: RoundPaceInput): RoundPaceResult {
  const initialMinutes = estimateInitialRoundMinutes(input.config);
  const groupKey = input.groupId ?? OPEN_GROUP_KEY;
  const scheduledStartMs =
    input.eventDate && input.startTime ? parseScheduledStartMs(input.eventDate, input.startTime) : null;

  let startAnchorMs: number | null = scheduledStartMs;
  if (typeof input.startedAt === 'number' && Number.isFinite(input.startedAt) && input.startedAt > 0) {
    if (scheduledStartMs === null || Math.abs(input.startedAt - scheduledStartMs) < 12 * 60 * MS_PER_MINUTE) {
      startAnchorMs = input.startedAt;
    }
  }

  const rawCompleted = input.roundCompletedAt?.[groupKey] ?? {};
  const completedEntries = Object.entries(rawCompleted)
    .map(([roundStr, ts]) => [Number.parseInt(roundStr, 10), ts] as const)
    .filter(([roundNum, ts]) => Number.isInteger(roundNum) && roundNum >= 1 && typeof ts === 'number' && Number.isFinite(ts) && ts > 0)
    .sort((a, b) => a[0] - b[0]);

  const samples: number[] = [];
  const minSample = initialMinutes * 0.4;
  const maxSample = initialMinutes * 2.5;
  for (let i = 0; i < completedEntries.length; i += 1) {
    const entry = completedEntries[i];
    if (!entry) continue;
    const [roundNum, ts] = entry;
    if (i === 0) {
      if (roundNum === 1 && startAnchorMs !== null && ts > startAnchorMs) {
        samples.push(clamp((ts - startAnchorMs) / MS_PER_MINUTE, minSample, maxSample));
      }
      continue;
    }
    const prev = completedEntries[i - 1];
    if (!prev) continue;
    const roundGap = roundNum - prev[0];
    if (roundGap > 0 && ts > prev[1]) {
      const perRound = (ts - prev[1]) / MS_PER_MINUTE / roundGap;
      samples.push(clamp(perRound, minSample, maxSample));
    }
  }

  let effectiveMinutes = initialMinutes;
  let adapted = false;
  if (samples.length > 0) {
    const observedAvg = samples.reduce((sum, val) => sum + val, 0) / samples.length;
    const weight = Math.min(0.8, samples.length / (samples.length + 1));
    const blended = initialMinutes * (1 - weight) + observedAvg * weight;
    effectiveMinutes = Math.round(clamp(blended, initialMinutes * 0.5, initialMinutes * 2.0));
    adapted = true;
  }

  const lastCompleted = completedEntries[completedEntries.length - 1] ?? null;
  return { roundMinutes: effectiveMinutes, adapted, startAnchorMs, lastCompleted };
}

/**
 * Computes approximate start times (HH:MM) for upcoming Americano rounds of a group.
 * Automatically adapts to actual tournament pace once rounds finish.
 */
export function computeAmericanoRoundEtas(input: AmericanoEtaInput): AmericanoEtaResult {
  const initialMinutes = estimateInitialRoundMinutes(input.state.config);
  if (input.state.config.format !== 'americano' || input.phase === 'finished' || input.roundNumbers.length === 0) {
    return { roundMinutes: initialMinutes, adapted: false, times: {} };
  }

  const scheduledStartMs = parseScheduledStartMs(input.eventDate, input.startTime);
  if (scheduledStartMs === null) {
    return { roundMinutes: initialMinutes, adapted: false, times: {} };
  }

  const groupKey = input.groupId ?? OPEN_GROUP_KEY;
  const currentRound = input.state.groupRounds[groupKey] ?? 0;
  const nowMs = typeof input.nowMs === 'number' && Number.isFinite(input.nowMs) ? input.nowMs : Date.now();

  const pace = estimateEffectiveRoundMinutes({
    config: input.state.config,
    groupId: input.groupId,
    eventDate: input.eventDate,
    startTime: input.startTime,
    startedAt: input.startedAt,
    roundCompletedAt: input.roundCompletedAt,
  });
  const startAnchorMs = pace.startAnchorMs ?? scheduledStartMs;
  const roundMs = pace.roundMinutes * MS_PER_MINUTE;
  const times: Record<number, string> = {};
  const lastCompleted = pace.lastCompleted;

  for (const roundNumber of input.roundNumbers) {
    if (!Number.isInteger(roundNumber) || roundNumber < 1) {
      continue;
    }
    let etaMs: number;
    if (input.phase === 'upcoming') {
      etaMs = scheduledStartMs + (roundNumber - 1) * roundMs;
    } else if (lastCompleted !== null) {
      const [lastRound, lastTs] = lastCompleted;
      if (roundNumber > currentRound) {
        if (currentRound > lastRound) {
          // Current round is actively being played since lastTs.
          const currentRoundExpectedEnd = Math.max(nowMs, lastTs + roundMs);
          etaMs = currentRoundExpectedEnd + (roundNumber - currentRound - 1) * roundMs;
        } else {
          // Current round just finished at lastTs; next round starts from max(now, lastTs).
          etaMs = Math.max(nowMs, lastTs) + (roundNumber - currentRound - 1) * roundMs;
        }
      } else {
        etaMs = startAnchorMs + (roundNumber - 1) * roundMs;
      }
    } else if (roundNumber > currentRound) {
      const activeRound = Math.max(1, currentRound);
      const currentRoundExpectedEnd = Math.max(nowMs, startAnchorMs + activeRound * roundMs);
      etaMs = currentRoundExpectedEnd + (roundNumber - activeRound - 1) * roundMs;
    } else {
      etaMs = startAnchorMs + (roundNumber - 1) * roundMs;
    }
    times[roundNumber] = formatEtaTime(etaMs);
  }

  return { roundMinutes: pace.roundMinutes, adapted: pace.adapted, times };
}
