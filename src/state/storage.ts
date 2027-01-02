import type { Locale } from '../i18n.ts';
import { withGroupColors } from '../lib/groupColors.ts';
import { matchLocale } from '../i18n.ts';
import { areStorageWritesEnabled } from './storageGate.ts';
import { isAmericanoFinalsMode, isGroupGenderCategory, isPlayerGender } from '../engine/index.ts';
import type { TournamentDay, TournamentState } from '../engine/types.ts';
import { sanitizeScheduleDays } from '../lib/scheduleDays.ts';
import { sanitizeScheduleOverrides } from '../lib/scheduleOverrides.ts';
import { sanitizeMultiGroupOverrides, type MultiGroupOverride } from '../lib/multiGroupOverrides.ts';
import type { PublicSponsor } from '../lib/sponsors.ts';
import type { ScoreDraft } from './scoreDraft.ts';
import type { MexicanoAlgo, SetupCourt, SetupDraft, SetupGroup, SetupPlayer } from './templates.ts';

export const SESSION_KEY = 'parahyba-padel-session-v1';

export type AppView = 'setup' | 'live' | 'overview' | 'tv';
export type TournamentPhase = 'upcoming' | 'live' | 'finished';

export interface StoredTournament {
  id: string;
  slug: string;
  title: string;
  eventDate: string;
  completedAt: string | null;
  livestreams: Record<string, string>;
  engine: TournamentState;
  phase: TournamentPhase;
  startTime: string;
  endTime: string;
  /** Full chronological list of scheduled days (Day 1..N) for multi-day tournaments; omitted on single-day tournaments. */
  scheduleDays?: TournamentDay[];
  randomRounds: number[];
  groupRandomRounds: Record<string, number[]>;
  queuedMatchIds: string[];
  version: number;
  isTest: boolean;
  /** Private test tournament: visible only to its creator (plus invited co-organizers and key holders). */
  isPrivateTest?: boolean;
  /** Normalized email of the creator, used to hide local copies from other users on the same device. */
  createdByEmail?: string | null;
  /** Secret spectator/TV view key, known only to the creator. */
  privateViewKey?: string | null;
  /** Epoch ms when the tournament went live (used for dynamic Americano ETA pacing). */
  startedAt?: number | null;
  /** Epoch ms when each round completed, keyed by group id ('' for open tournament). */
  roundCompletedAt?: Record<string, Record<number, number>>;
  /** Active public sponsors delivered with GET /api/t/:slug (or resolved locally in preview). */
  sponsors?: PublicSponsor[];
  /** Organizer overrides of the multi-group rest rule (who, when, which round or matches). */
  multiGroupOverrides?: MultiGroupOverride[];
}

export interface AppSession {
  version: 1;
  locale: Locale;
  view: AppView;
  draft: SetupDraft;
  tournament: StoredTournament | null;
  pendingScores: Record<string, ScoreDraft>;
}

const BLOCKED_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isView(value: unknown): value is AppView {
  return value === 'setup' || value === 'live' || value === 'overview' || value === 'tv';
}

function isSafeKey(value: string): boolean {
  return value.length > 0 && !BLOCKED_KEYS.has(value);
}

function isSetupGroup(value: unknown): value is SetupGroup {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    (value.active === undefined || typeof value.active === 'boolean') &&
    (value.finalsEnabled === undefined || typeof value.finalsEnabled === 'boolean') &&
    (value.finalsMode === undefined || isAmericanoFinalsMode(value.finalsMode)) &&
    (value.genderCategory === undefined || isGroupGenderCategory(value.genderCategory))
  );
}

function readRoundCompletedAt(value: unknown): Record<string, Record<number, number>> | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const result: Record<string, Record<number, number>> = {};
  for (const [groupKey, rounds] of Object.entries(value)) {
    if ((groupKey !== '' && !isSafeKey(groupKey)) || !isRecord(rounds)) {
      continue;
    }
    const parsedRounds: Record<number, number> = {};
    for (const [roundKey, ts] of Object.entries(rounds)) {
      const roundNum = Number.parseInt(roundKey, 10);
      if (Number.isInteger(roundNum) && roundNum >= 1 && typeof ts === 'number' && Number.isFinite(ts) && ts > 0) {
        parsedRounds[roundNum] = ts;
      }
    }
    if (Object.keys(parsedRounds).length > 0) {
      result[groupKey] = parsedRounds;
    }
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

function isSetupPlayer(value: unknown): value is SetupPlayer {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    (value.groupId === null || typeof value.groupId === 'string') &&
    (value.mixedPool === 'A' || value.mixedPool === 'B') &&
    (value.gender === undefined || isPlayerGender(value.gender))
  );
}

function isSetupCourt(value: unknown): value is SetupCourt {
  return (
    isRecord(value) &&
    typeof value.number === 'number' &&
    typeof value.name === 'string' &&
    typeof value.livestreamUrl === 'string' &&
    typeof value.priority === 'number'
  );
}

function isCourtPriorities(value: unknown): value is Record<string, number[]> {
  if (!isRecord(value)) {
    return false;
  }
  return Object.entries(value).every(
    ([key, list]) => isSafeKey(key) && Array.isArray(list) && list.every((item) => typeof item === 'number'),
  );
}

function isMexicanoAlgo(value: unknown): value is MexicanoAlgo {
  return (
    value === 'classic' ||
    value === 'rotation' ||
    value === 'swiss' ||
    value === 'elo' ||
    value === 'super8' ||
    value === 'rei' ||
    value === 'super_mexicano' ||
    value === 'team'
  );
}

function algoFromOption(option: unknown): MexicanoAlgo {
  if (option === 'rematch_avoidance') return 'rotation';
  if (option === 'balanced') return 'swiss';
  if (option === 'court_priority') return 'rei';
  if (option === 'super8') return 'super8';
  if (option === 'super_mexicano') return 'super_mexicano';
  if (option === 'team') return 'team';
  return 'classic';
}

export function migrateDraft(value: unknown): unknown {
  if (!isRecord(value)) {
    return value;
  }
  const grouped = value.grouped === true;
  const groups = Array.isArray(value.groups)
    ? value.groups.map((group) => {
        if (!isRecord(group)) {
          return group;
        }
        return {
          ...group,
          active: typeof group.active === 'boolean' ? group.active : grouped,
          finalsEnabled:
            typeof group.finalsEnabled === 'boolean'
              ? group.finalsEnabled
              : typeof value.finalsEnabled === 'boolean'
                ? value.finalsEnabled
                : false,
          finalsMode: isAmericanoFinalsMode(group.finalsMode)
            ? group.finalsMode
            : isAmericanoFinalsMode(value.finalsMode)
              ? value.finalsMode
              : 'final_only',
        };
      })
    : value.groups;
  const extraDays = sanitizeScheduleDays(value.scheduleDays).map((day, idx) => ({
    ...day,
    dayNumber: idx + 2,
  }));
  return {
    ...value,
    startTime: typeof value.startTime === 'string' ? value.startTime : '16:30',
    endTime: typeof value.endTime === 'string' ? value.endTime : '',
    ...(extraDays.length > 0 ? { scheduleDays: extraDays } : { scheduleDays: undefined }),
    multiGroupOverrides: (() => {
      const list = sanitizeMultiGroupOverrides(value.multiGroupOverrides);
      return list.length > 0 ? list : undefined;
    })(),
    mexicanoAlgo: isMexicanoAlgo(value.mexicanoAlgo) ? value.mexicanoAlgo : algoFromOption(value.mexicanoOption),
    finalsEnabled: typeof value.finalsEnabled === 'boolean' ? value.finalsEnabled : false,
    finalsMode: isAmericanoFinalsMode(value.finalsMode) ? value.finalsMode : 'final_only',
    useElo: typeof value.useElo === 'boolean' ? value.useElo : false,
    maxRounds: typeof value.maxRounds === 'string' ? value.maxRounds : '',
    minPlayers: typeof value.minPlayers === 'string' ? value.minPlayers : '',
    maxPlayers: typeof value.maxPlayers === 'string' ? value.maxPlayers : '',
    groups,
  };
}

export function isSetupDraft(value: unknown): value is SetupDraft {
  if (!isRecord(value)) {
    return false;
  }
  return (
    typeof value.title === 'string' &&
    typeof value.eventDate === 'string' &&
    (value.format === 'americano' || value.format === 'mexicano') &&
    (value.americanoVariant === 'team' || value.americanoVariant === 'individual' || value.americanoVariant === 'mixed') &&
    typeof value.finalsEnabled === 'boolean' &&
    isAmericanoFinalsMode(value.finalsMode) &&
    typeof value.mexicanoOption === 'string' &&
    (value.scoreUnit === 'games' || value.scoreUnit === 'points') &&
    (value.scoreMode === 'total' || value.scoreMode === 'target') &&
    typeof value.targetValue === 'number' &&
    typeof value.startTime === 'string' &&
    typeof value.endTime === 'string' &&
    typeof value.mexicanoAlgo === 'string' &&
    typeof value.useElo === 'boolean' &&
    typeof value.maxRounds === 'string' &&
    typeof value.minPlayers === 'string' &&
    typeof value.maxPlayers === 'string' &&
    typeof value.grouped === 'boolean' &&
    Array.isArray(value.groups) &&
    value.groups.every(isSetupGroup) &&
    Array.isArray(value.players) &&
    value.players.every(isSetupPlayer) &&
    Array.isArray(value.courts) &&
    value.courts.every(isSetupCourt) &&
    isCourtPriorities(value.courtPriorities)
  );
}

function isTeamPair(value: unknown): value is [string, string] {
  return Array.isArray(value) && value.length === 2 && typeof value[0] === 'string' && typeof value[1] === 'string';
}

function isEngineState(value: unknown): value is TournamentState {
  if (!isRecord(value) || !isRecord(value.config) || !isRecord(value.groupRounds)) {
    return false;
  }
  if (
    !Array.isArray(value.players) ||
    !Array.isArray(value.matches) ||
    !Array.isArray(value.courts) ||
    !Array.isArray(value.groups)
  ) {
    return false;
  }
  const groupsOk = value.groups.every(
    (group) => isRecord(group) && typeof group.id === 'string' && typeof group.name === 'string',
  );
  const playersOk = value.players.every(
    (player) =>
      isRecord(player) &&
      typeof player.id === 'string' &&
      typeof player.name === 'string' &&
      (player.groupId === null || typeof player.groupId === 'string') &&
      typeof player.active === 'boolean' &&
      typeof player.joinedFromRound === 'number',
  );
  const matchesOk = value.matches.every(
    (match) =>
      isRecord(match) &&
      typeof match.id === 'string' &&
      isTeamPair(match.teamA) &&
      isTeamPair(match.teamB) &&
      typeof match.roundNumber === 'number' &&
      typeof match.courtNumber === 'number',
  );
  const roundsOk = Object.entries(value.groupRounds).every(
    ([key, round]) => (key === '' || isSafeKey(key)) && typeof round === 'number',
  );
  return groupsOk && playersOk && matchesOk && roundsOk;
}

function readPendingScores(value: unknown): Record<string, ScoreDraft> {
  const pendingScores: Record<string, ScoreDraft> = {};
  if (!isRecord(value)) {
    return pendingScores;
  }
  for (const [matchId, draftScore] of Object.entries(value)) {
    if (!isSafeKey(matchId) || !isRecord(draftScore)) {
      continue;
    }
    const scoreA = typeof draftScore.scoreA === 'number' ? draftScore.scoreA : null;
    const scoreB = typeof draftScore.scoreB === 'number' ? draftScore.scoreB : null;
    pendingScores[matchId] = { scoreA, scoreB };
  }
  return pendingScores;
}

function readLivestreams(value: unknown): Record<string, string> {
  const livestreams: Record<string, string> = {};
  if (!isRecord(value)) {
    return livestreams;
  }
  for (const [key, url] of Object.entries(value)) {
    if (isSafeKey(key) && typeof url === 'string') {
      livestreams[key] = url;
    }
  }
  return livestreams;
}

export function parseSession(raw: unknown, fallback: AppSession): AppSession {
  if (!isRecord(raw) || raw.version !== 1) {
    return fallback;
  }
  const migrated = migrateDraft(raw.draft);
  if (!isSetupDraft(migrated)) {
    return fallback;
  }
  // A saved supported language (exact or normalized) wins; otherwise keep the fallback (browser language or English).
  const locale = matchLocale(raw.locale) ?? fallback.locale;
  const view = isView(raw.view) ? raw.view : raw.view === 'standings' ? 'live' : fallback.view;
  const draft: SetupDraft = {
    ...migrated,
    groups: withGroupColors(migrated.groups.map((group) => ({ ...group, active: group.active !== false }))),
  };
  let tournament: StoredTournament | null = null;
  if (raw.tournament !== null && raw.tournament !== undefined) {
    if (!isRecord(raw.tournament) || typeof raw.tournament.id !== 'string' || !isEngineState(raw.tournament.engine)) {
      return fallback;
    }
    const parsedScheduleDays = sanitizeScheduleDays(raw.tournament.scheduleDays);
    tournament = {
      id: raw.tournament.id,
      slug: typeof raw.tournament.slug === 'string' && raw.tournament.slug.length > 0 ? raw.tournament.slug : raw.tournament.id,
      title: typeof raw.tournament.title === 'string' ? raw.tournament.title : fallback.draft.title,
      eventDate: typeof raw.tournament.eventDate === 'string' ? raw.tournament.eventDate : fallback.draft.eventDate,
      completedAt: typeof raw.tournament.completedAt === 'string' ? raw.tournament.completedAt : null,
      livestreams: readLivestreams(raw.tournament.livestreams),
      engine: (() => {
        const groupIds = new Set(raw.tournament.engine.groups.map((group) => group.id));
        const rawWaiting = (raw.tournament.engine as { waitingGroups?: unknown }).waitingGroups;
        const waitingGroups = Array.isArray(rawWaiting)
          ? [...new Set(rawWaiting.filter((item): item is string => typeof item === 'string' && groupIds.has(item)))]
          : [];
        const scheduleOverrides = sanitizeScheduleOverrides((raw.tournament.engine as { scheduleOverrides?: unknown }).scheduleOverrides);
        const baseEngine = {
          ...raw.tournament.engine,
          groups: withGroupColors(raw.tournament.engine.groups),
          ...(scheduleOverrides.length > 0 ? { scheduleOverrides } : { scheduleOverrides: undefined }),
        };
        if (waitingGroups.length > 0) {
          return { ...baseEngine, waitingGroups };
        }
        const { waitingGroups: _dropWaiting, ...cleanedEngine } = baseEngine;
        void _dropWaiting;
        return cleanedEngine;
      })(),
      phase:
        raw.tournament.phase === 'upcoming' || raw.tournament.phase === 'finished' || raw.tournament.phase === 'live'
          ? raw.tournament.phase
          : raw.tournament.engine.status === 'completed'
            ? 'finished'
            : 'live',
      startTime: typeof raw.tournament.startTime === 'string' ? raw.tournament.startTime : '',
      endTime: typeof raw.tournament.endTime === 'string' ? raw.tournament.endTime : '',
      ...(parsedScheduleDays.length >= 2 ? { scheduleDays: parsedScheduleDays } : {}),
      ...(sanitizeMultiGroupOverrides(raw.tournament.multiGroupOverrides).length > 0
        ? { multiGroupOverrides: sanitizeMultiGroupOverrides(raw.tournament.multiGroupOverrides) }
        : {}),
      randomRounds: Array.isArray(raw.tournament.randomRounds)
        ? raw.tournament.randomRounds.filter((item): item is number => typeof item === 'number')
        : [],
      groupRandomRounds: isRecord(raw.tournament.groupRandomRounds)
        ? Object.fromEntries(
            Object.entries(raw.tournament.groupRandomRounds).filter(
              (entry): entry is [string, number[]] =>
                isSafeKey(entry[0]) && Array.isArray(entry[1]) && entry[1].every((item) => typeof item === 'number'),
            ),
          )
        : {},
      queuedMatchIds: Array.isArray(raw.tournament.queuedMatchIds)
        ? raw.tournament.queuedMatchIds.filter((item): item is string => typeof item === 'string')
        : [],
      version: typeof raw.tournament.version === 'number' && Number.isInteger(raw.tournament.version) && raw.tournament.version >= 1 ? raw.tournament.version : 1,
      isTest: raw.tournament.isTest === true || raw.tournament.isPrivateTest === true,
      isPrivateTest: raw.tournament.isPrivateTest === true,
      createdByEmail: typeof raw.tournament.createdByEmail === 'string' ? raw.tournament.createdByEmail.trim().toLowerCase() : null,
      privateViewKey:
        typeof raw.tournament.privateViewKey === 'string' && /^[A-Za-z0-9_-]{43}$/.test(raw.tournament.privateViewKey)
          ? raw.tournament.privateViewKey
          : null,
      ...(typeof raw.tournament.startedAt === 'number' && Number.isFinite(raw.tournament.startedAt) && raw.tournament.startedAt > 0
        ? { startedAt: raw.tournament.startedAt }
        : {}),
      ...(readRoundCompletedAt(raw.tournament.roundCompletedAt)
        ? { roundCompletedAt: readRoundCompletedAt(raw.tournament.roundCompletedAt) }
        : {}),
    };
  }
  return {
    version: 1,
    locale,
    view,
    draft,
    tournament,
    pendingScores: readPendingScores(raw.pendingScores),
  };
}

export function loadSession(fallback: AppSession): AppSession {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return fallback;
    }
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) {
      return fallback;
    }
    return parseSession(JSON.parse(raw) as unknown, fallback);
  } catch {
    return fallback;
  }
}

export function saveSession(session: AppSession): void {
  try {
    if (!areStorageWritesEnabled() || typeof window === 'undefined' || !window.localStorage) {
      return;
    }
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // Ignore quota or private-mode failures; the in-memory session still works.
  }
}
