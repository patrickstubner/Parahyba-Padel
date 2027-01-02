import { sanitizeMultiGroupOverrides } from './multiGroupOverrides.ts';
import { sanitizeGroupColor } from './groupColors.ts';
import { parsePodiumEntries } from './podium.ts';
import { sanitizeScheduleDays } from './scheduleDays.ts';
import { sanitizeScheduleOverrides } from './scheduleOverrides.ts';
import type { AmericanoScheduleOverride, GroupGenderCategory, KnockoutStage, MatchStatus, PairingMode, PlayerGender, TournamentDay } from '../engine/types.ts';
import { groupFixedPairing, isStrictMixedGroup, sanitizeGroupGenderCategory } from '../engine/gender.ts';
import { isFixedTeamConfig } from '../engine/options.ts';
import { isSubstitutedOut } from '../engine/smartAmericano.ts';
import { fixedTeamsOf } from '../engine/standings.ts';
import type { TournamentState } from '../engine/types.ts';
import type { StoredTournament } from '../state/storage.ts';
import { isOverviewTournament, type OverviewTournament } from '../state/tournamentCatalog.ts';

export interface TournamentSnapshotPayload {
  id: string;
  title: string;
  eventDate: string;
  format: 'americano' | 'mexicano';
  status: 'draft' | 'live' | 'completed';
  scoreUnit: 'games' | 'points';
  scoreMode: 'total' | 'target';
  targetValue: number;
  startTime: string | null;
  endTime: string | null;
  scheduleDays?: TournamentDay[];
  scheduleOverrides?: AmericanoScheduleOverride[];
  revision: number;
  pairingMode: PairingMode;
  isTest: boolean;
  isPrivateTest: boolean;
  groups: Array<{ id: string; name: string; courtCount: number; color?: string; genderCategory: GroupGenderCategory; courtPriorities?: number[] }>;
  courts: Array<{ number: number; name: string; livestreamUrl: string | null }>;
  players: Array<{ id: string; name: string; groupId: string | null; active: boolean; joinedFromRound: number; gender?: PlayerGender }>;
  matches: Array<{
    id: string;
    groupId: string | null;
    roundNumber: number;
    courtNumber: number;
    teamA: [string, string];
    teamB: [string, string];
    scoreA: number | null;
    scoreB: number | null;
    status: MatchStatus;
    voided?: boolean;
    stage?: KnockoutStage;
    placementRank?: number;
  }>;
  groupRounds: Record<string, number>;
}

export interface PublishSnapshotResult {
  ok: boolean;
  status: number;
  retryable: boolean;
  version?: number;
  updatedAt?: string;
  privateViewKey?: string | null;
}

function pairingModeForTournament(tournament: StoredTournament): PairingMode {
  const { config } = tournament.engine;
  if (config.format === 'americano') {
    if (config.americanoVariant === 'individual') return 'americano_individual';
    if (config.americanoVariant === 'mixed') return 'americano_mixed';
    return 'americano_team';
  }
  if (config.useElo) return 'mexicano_elo';
  switch (config.mexicanoOption) {
    case 'random':
      return 'mexicano_random';
    case 'rematch_avoidance':
      return 'mexicano_rematch_avoidance';
    case 'balanced':
      return 'mexicano_balanced';
    case 'court_priority':
      return 'mexicano_court_priority';
    case 'super8':
      return 'mexicano_super8';
    case 'super_mexicano':
      return 'mexicano_super_mexicano';
    case 'team':
      return 'mexicano_team';
    default:
      return 'mexicano_ranked';
  }
}

function snapshotStatusForTournament(tournament: StoredTournament): 'draft' | 'live' | 'completed' {
  if (tournament.phase === 'finished' || tournament.engine.status === 'completed' || tournament.completedAt) {
    return 'completed';
  }
  if (tournament.phase === 'live') {
    return 'live';
  }
  return 'draft';
}

/**
 * Orders the published players of Mixed fixed-team groups so each team is adjacent.
 * Public and TV views do not receive player gender, and older clients derive teams from adjacent pairs.
 * Only the published copy is reordered; players stay within their own group's list positions.
 */
function publishedPlayerOrder(state: TournamentState): TournamentState['players'] {
  if (!isFixedTeamConfig(state.config)) return state.players;
  let result = state.players;
  for (const group of state.groups) {
    if (!isStrictMixedGroup(state, group.id)) continue;
    const members = state.players.filter((player) => player.groupId === group.id);
    const active = members.filter((player) => player.active).map((player) => player.id);
    const inactive = members.filter((player) => !player.active && !isSubstitutedOut(state, player.id)).map((player) => player.id);
    const replaced = members.filter((player) => !player.active && isSubstitutedOut(state, player.id)).map((player) => player.id);
    const activePairing = groupFixedPairing(state, group.id, active);
    // Already adjacent: keep the organizer's order.
    const consecutive = fixedTeamsOf(active);
    if (
      activePairing.unpaired.length === 0 &&
      consecutive.length === activePairing.pairs.length &&
      consecutive.every((pair, i) => pair[0] === activePairing.pairs[i]![0] && pair[1] === activePairing.pairs[i]![1])
    ) {
      continue;
    }
    const inactivePairing = groupFixedPairing(state, group.id, inactive);
    const ordered = [
      ...activePairing.pairs.flat(),
      ...inactivePairing.pairs.flat(),
      ...inactivePairing.unpaired,
      ...replaced,
      ...activePairing.unpaired,
    ];
    const byId = new Map(members.map((player) => [player.id, player]));
    if (result === state.players) result = [...state.players];
    let cursor = 0;
    result.forEach((player, index) => {
      if (player.groupId === group.id) {
        result[index] = byId.get(ordered[cursor++]!)!;
      }
    });
  }
  return result;
}

export function buildTournamentSnapshot(tournament: StoredTournament): TournamentSnapshotPayload {
  const { engine } = tournament;
  const courts = engine.courts.map((court) => ({
    number: court.number,
    name: court.name,
    livestreamUrl: tournament.livestreams[String(court.number)]?.trim() || null,
  }));
  const defaultCourtCount = Math.max(1, courts.length);
  const scheduleDays = sanitizeScheduleDays(tournament.scheduleDays);
  return {
    id: tournament.id,
    title: tournament.title,
    eventDate: tournament.eventDate,
    format: engine.config.format === 'mexicano' ? 'mexicano' : 'americano',
    status: snapshotStatusForTournament(tournament),
    scoreUnit: engine.config.scoreUnit === 'points' ? 'points' : 'games',
    scoreMode: engine.config.scoreMode === 'target' ? 'target' : 'total',
    targetValue: engine.config.targetValue,
    startTime: tournament.startTime?.trim() || null,
    endTime: tournament.endTime?.trim() || null,
    ...(scheduleDays.length >= 2 ? { scheduleDays } : {}),
    ...(sanitizeMultiGroupOverrides(tournament.multiGroupOverrides).length > 0
      ? { multiGroupOverrides: sanitizeMultiGroupOverrides(tournament.multiGroupOverrides) }
      : {}),
    revision: Math.max(0, tournament.version ?? 1),
    pairingMode: pairingModeForTournament(tournament),
    isTest: tournament.isTest === true,
    isPrivateTest: tournament.isPrivateTest === true,
    groups: engine.groups.map((group) => {
      const priorities = engine.courtPriorities[group.id]?.filter(
        (n, idx, list) => Number.isInteger(n) && n >= 1 && n <= 32 && list.indexOf(n) === idx,
      );
      const color = sanitizeGroupColor(group.color);
      return {
        id: group.id,
        name: group.name,
        courtCount: Math.max(1, priorities?.length || defaultCourtCount),
        ...(color ? { color } : {}),
        genderCategory: sanitizeGroupGenderCategory(group.genderCategory),
        ...(priorities && priorities.length > 0 ? { courtPriorities: priorities } : {}),
      };
    }),
    courts,
    players: publishedPlayerOrder(engine).map((player) => ({
      id: player.id,
      name: player.name,
      groupId: player.groupId,
      active: player.active,
      joinedFromRound: player.joinedFromRound,
      ...(player.gender === 'male' || player.gender === 'female' ? { gender: player.gender } : {}),
    })),
    matches: engine.matches.map((match) => ({
      id: match.id,
      groupId: match.groupId,
      roundNumber: match.roundNumber,
      courtNumber: match.courtNumber,
      teamA: [match.teamA[0], match.teamA[1]],
      teamB: [match.teamB[0], match.teamB[1]],
      scoreA: match.scoreA,
      scoreB: match.scoreB,
      status: match.status,
      ...(match.voided === true ? { voided: true } : {}),
      ...(match.stage ? { stage: match.stage } : {}),
      ...(typeof match.placementRank === 'number' ? { placementRank: match.placementRank } : {}),
      ...(typeof match.finishSeq === 'number' ? { finishSeq: match.finishSeq } : {}),
    })),
    ...(sanitizeScheduleOverrides(engine.scheduleOverrides).length > 0 ? { scheduleOverrides: sanitizeScheduleOverrides(engine.scheduleOverrides) } : {}),
    groupRounds: { ...engine.groupRounds },
  };
}

export function tournamentSnapshotFingerprint(snapshot: TournamentSnapshotPayload): string {
  return JSON.stringify(snapshot);
}

async function parseJson(response: Response): Promise<Record<string, unknown> | null> {
  try {
    const value: unknown = await response.json();
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      return null;
    }
    return value as Record<string, unknown>;
  } catch {
    return null;
  }
}

export async function publishTournamentSnapshot(
  slug: string,
  snapshot: TournamentSnapshotPayload,
  fetchImpl: typeof fetch = fetch,
): Promise<PublishSnapshotResult> {
  try {
    const response = await fetchImpl(`/api/t/${encodeURIComponent(slug)}/snapshot`, {
      method: 'PUT',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(snapshot),
    });
    if (!response.ok) {
      const retryable = response.status >= 500 || response.status === 429 || response.status === 408;
      return { ok: false, status: response.status, retryable };
    }
    const body = await parseJson(response);
    if (body?.ok !== true) {
      return { ok: false, status: response.status, retryable: true };
    }
    const key = body.privateViewKey;
    return {
      ok: true,
      status: response.status,
      retryable: false,
      version: typeof body.version === 'number' ? body.version : undefined,
      updatedAt: typeof body.updatedAt === 'string' ? body.updatedAt : undefined,
      privateViewKey: typeof key === 'string' && /^[A-Za-z0-9_-]{43}$/.test(key) ? key : null,
    };
  } catch {
    return { ok: false, status: 0, retryable: true };
  }
}

function asRemote(value: unknown): OverviewTournament | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }
  const row = value as Record<string, unknown>;
  const podium = parsePodiumEntries(row.podium);
  const mapped = {
    id: row.id,
    slug: row.slug,
    title: row.title,
    eventDate: row.eventDate,
    format: row.format,
    status: row.status,
    playerCount: row.playerCount,
    groupCount: row.groupCount,
    isTest: row.isTest === true || row.isPrivateTest === true,
    isPrivateTest: row.isPrivateTest === true,
    createdByEmail: null,
    privateViewKey: typeof row.privateViewKey === 'string' ? row.privateViewKey : null,
    ...(podium.length > 0 ? { podium } : {}),
    local: false,
  };
  return isOverviewTournament(mapped) ? mapped : null;
}

export async function fetchRemoteTournaments(): Promise<OverviewTournament[] | null> {
  try {
    const response = await fetch('/api/tournaments', {
      method: 'GET',
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) {
      return null;
    }
    const body = await parseJson(response);
    if (!Array.isArray(body?.tournaments)) {
      return null;
    }
    return body.tournaments.map(asRemote).filter((item): item is OverviewTournament => item !== null);
  } catch {
    return null;
  }
}

export async function createRemoteTournament(input: {
  id: string;
  slug: string;
  title: string;
  eventDate: string;
  format: 'americano' | 'mexicano';
  isTest: boolean;
  isPrivateTest?: boolean;
}): Promise<{ ok: boolean; privateViewKey: string | null }> {
  try {
    const response = await fetch('/api/tournaments', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(input),
    });
    const body = response.ok ? await parseJson(response) : null;
    const tournament = body?.tournament;
    const key =
      typeof tournament === 'object' && tournament !== null ? (tournament as { privateViewKey?: unknown }).privateViewKey : null;
    return {
      ok: response.ok || response.status === 409,
      privateViewKey: typeof key === 'string' && /^[A-Za-z0-9_-]{43}$/.test(key) ? key : null,
    };
  } catch {
    return { ok: false, privateViewKey: null };
  }
}

export async function deleteRemoteTournament(id: string, adminTestOnly: boolean): Promise<boolean> {
  const path = adminTestOnly ? `/api/admin/tournaments/${encodeURIComponent(id)}` : `/api/tournaments/${encodeURIComponent(id)}`;
  try {
    const response = await fetch(path, {
      method: 'DELETE',
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    });
    if (response.status === 404) {
      return true;
    }
    const contentType = response.headers.get('Content-Type') ?? '';
    if (!response.ok || !contentType.toLowerCase().includes('application/json')) {
      return false;
    }
    const body = await parseJson(response);
    return body?.ok === true;
  } catch {
    return false;
  }
}
