import type { AmericanoScheduleOverride } from '../engine/types.ts';
import { MAX_COURTS } from '../engine/types.ts';

const MAX_OVERRIDES = 400;
const SAFE_ID = /^[A-Za-z0-9_:-]{1,128}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isTeamPair(value: unknown): value is [string, string] {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    typeof value[0] === 'string' &&
    typeof value[1] === 'string' &&
    SAFE_ID.test(value[0]) &&
    SAFE_ID.test(value[1]) &&
    value[0] !== value[1]
  );
}

function parseEntry(
  raw: unknown,
  validPlayerIds?: ReadonlySet<string>,
  validGroupIds?: ReadonlySet<string>,
  validCourtNumbers?: ReadonlySet<number>,
): AmericanoScheduleOverride | null {
  if (!isRecord(raw)) {
    return null;
  }
  const { matchId, groupId, roundNumber, courtNumber, teamA, teamB } = raw;
  if (typeof matchId !== 'string' || !SAFE_ID.test(matchId)) {
    return null;
  }
  if (groupId !== null && (typeof groupId !== 'string' || !SAFE_ID.test(groupId))) {
    return null;
  }
  if (groupId !== null && validGroupIds && !validGroupIds.has(groupId)) {
    return null;
  }
  if (typeof roundNumber !== 'number' || !Number.isInteger(roundNumber) || roundNumber < 1 || roundNumber > 999) {
    return null;
  }
  if (typeof courtNumber !== 'number' || !Number.isInteger(courtNumber) || courtNumber < 1 || courtNumber > MAX_COURTS) {
    return null;
  }
  if (validCourtNumbers && !validCourtNumbers.has(courtNumber)) {
    return null;
  }
  if (!isTeamPair(teamA) || !isTeamPair(teamB)) {
    return null;
  }
  const allPlayers = [teamA[0], teamA[1], teamB[0], teamB[1]];
  if (new Set(allPlayers).size !== 4) {
    return null;
  }
  if (validPlayerIds && allPlayers.some((id) => !validPlayerIds.has(id))) {
    return null;
  }
  return {
    matchId,
    groupId,
    roundNumber,
    courtNumber,
    teamA: [teamA[0], teamA[1]],
    teamB: [teamB[0], teamB[1]],
  };
}

/** Lenient parser for local storage and DB reads: drops invalid entries and deduplicates by matchId. */
export function sanitizeScheduleOverrides(value: unknown): AmericanoScheduleOverride[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const byId = new Map<string, AmericanoScheduleOverride>();
  for (const item of value) {
    if (byId.size >= MAX_OVERRIDES) {
      break;
    }
    const parsed = parseEntry(item);
    if (parsed) {
      byId.set(parsed.matchId, parsed);
    }
  }
  return [...byId.values()].sort((a, b) => a.matchId.localeCompare(b.matchId));
}

/**
 * Strict parser for API boundaries (PUT /api/t/:slug/snapshot).
 * Returns [] when omitted, a validated array when valid, or null on any invalid input.
 */
export function parseStrictScheduleOverrides(
  value: unknown,
  validPlayerIds?: ReadonlySet<string>,
  validGroupIds?: ReadonlySet<string>,
  validCourtNumbers?: ReadonlySet<number>,
): AmericanoScheduleOverride[] | null {
  if (value === undefined || value === null) {
    return [];
  }
  if (!Array.isArray(value) || value.length > MAX_OVERRIDES) {
    return null;
  }
  const seen = new Set<string>();
  const result: AmericanoScheduleOverride[] = [];
  for (const item of value) {
    const parsed = parseEntry(item, validPlayerIds, validGroupIds, validCourtNumbers);
    if (!parsed || seen.has(parsed.matchId)) {
      return null;
    }
    seen.add(parsed.matchId);
    result.push(parsed);
  }
  return result.sort((a, b) => a.matchId.localeCompare(b.matchId));
}

export function serializeScheduleOverridesForDb(list: readonly AmericanoScheduleOverride[]): string | null {
  return list.length > 0 ? JSON.stringify(list) : null;
}

export function parseScheduleOverridesFromDb(raw: string | null | undefined): AmericanoScheduleOverride[] {
  if (typeof raw !== 'string' || raw.trim().length === 0) {
    return [];
  }
  try {
    return sanitizeScheduleOverrides(JSON.parse(raw));
  } catch {
    return [];
  }
}
