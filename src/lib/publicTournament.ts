import { sanitizeMultiGroupOverrides, type MultiGroupOverride } from './multiGroupOverrides.ts';
import { sanitizeGroupColor, withGroupColors, type GroupColorId } from './groupColors.ts';
import { sanitizeScheduleDays } from './scheduleDays.ts';
import { sanitizeScheduleOverrides } from './scheduleOverrides.ts';
import { parsePublicSponsors, type PublicSponsor } from './sponsors.ts';
import type { AmericanoScheduleOverride, GroupGenderCategory, KnockoutStage, Match, MatchStatus, TournamentDay, TournamentState } from '../engine/types.ts';
import type { StoredTournament, TournamentPhase } from '../state/storage.ts';
import { isValidId, isValidSlug } from '../../functions/lib/validation.ts';

const KNOCKOUT_STAGES = new Set<KnockoutStage>([
  'round_of_32',
  'round_of_16',
  'quarterfinal',
  'semifinal',
  'third_place',
  'final',
  'placement',
]);

export interface PublicTournamentPayload {
  slug: string;
  title: string;
  eventDate: string;
  format: 'americano' | 'mexicano';
  status: 'draft' | 'live' | 'completed' | 'archived';
  version: number;
  scoreUnit: 'games' | 'points';
  scoreMode: 'total' | 'target';
  targetValue: number;
  americanoVariant?: 'team' | 'individual' | 'mixed';
  mexicanoOption?: 'ranked' | 'random' | 'rematch_avoidance' | 'balanced' | 'court_priority' | 'super8' | 'super_mexicano' | 'team';
  useElo?: boolean;
  startTime: string | null;
  endTime: string | null;
  scheduleDays?: TournamentDay[];
  scheduleOverrides?: AmericanoScheduleOverride[];
  groups: Array<{ id: string; name: string; color?: GroupColorId; genderCategory?: GroupGenderCategory }>;
  courts: Array<{ number: number; name: string; livestreamUrl: string | null }>;
  players: Array<{ id: string; name: string; groupId: string | null; active: boolean; joinedFromRound: number }>;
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
    finishSeq?: number;
  }>;
  groupRounds: Record<string, number>;
  courtPriorities?: Record<string, number[]>;
  sponsors?: PublicSponsor[];
  multiGroupOverrides?: MultiGroupOverride[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isTeamPair(value: unknown): value is [string, string] {
  return Array.isArray(value) && value.length === 2 && typeof value[0] === 'string' && typeof value[1] === 'string';
}

function isMatchStatus(value: unknown): value is MatchStatus {
  return value === 'scheduled' || value === 'live' || value === 'done';
}

function isKnockoutStage(value: unknown): value is KnockoutStage {
  return typeof value === 'string' && KNOCKOUT_STAGES.has(value as KnockoutStage);
}

export function parsePublicTournament(value: unknown): PublicTournamentPayload | null {
  if (!isRecord(value) || !isValidSlug(value.slug) || typeof value.title !== 'string' || typeof value.eventDate !== 'string') {
    return null;
  }
  if (value.format !== 'americano' && value.format !== 'mexicano') {
    return null;
  }
  if (value.status !== 'draft' && value.status !== 'live' && value.status !== 'completed' && value.status !== 'archived') {
    return null;
  }
  if (typeof value.version !== 'number' || !Number.isInteger(value.version) || value.version < 1) {
    return null;
  }
  if (value.scoreUnit !== 'games' && value.scoreUnit !== 'points') {
    return null;
  }
  if (value.scoreMode !== 'total' && value.scoreMode !== 'target') {
    return null;
  }
  if (typeof value.targetValue !== 'number' || !Number.isInteger(value.targetValue) || value.targetValue < 1 || value.targetValue > 99) {
    return null;
  }
  if (!Array.isArray(value.groups) || !Array.isArray(value.courts) || !Array.isArray(value.players) || !Array.isArray(value.matches) || !isRecord(value.groupRounds)) {
    return null;
  }

  const groups = value.groups.flatMap((group) => {
    if (!isRecord(group) || !isValidId(group.id) || typeof group.name !== 'string') {
      return [];
    }
    const color = sanitizeGroupColor(group.color);
    const genderCategory: GroupGenderCategory | undefined =
      group.genderCategory === 'men' || group.genderCategory === 'women' || group.genderCategory === 'mixed'
        ? group.genderCategory
        : undefined;
    return [{ id: group.id, name: group.name, ...(color ? { color } : {}), ...(genderCategory ? { genderCategory } : {}) }];
  });
  if (groups.length !== value.groups.length) {
    return null;
  }

  const courts = value.courts.flatMap((court) => {
    if (!isRecord(court) || typeof court.number !== 'number' || typeof court.name !== 'string') {
      return [];
    }
    const livestreamUrl = court.livestreamUrl === null || typeof court.livestreamUrl === 'string' ? court.livestreamUrl : null;
    return [{ number: court.number, name: court.name, livestreamUrl }];
  });
  if (courts.length !== value.courts.length) {
    return null;
  }

  const players = value.players.flatMap((player) => {
    if (
      !isRecord(player) ||
      !isValidId(player.id) ||
      typeof player.name !== 'string' ||
      (player.groupId !== null && typeof player.groupId !== 'string') ||
      typeof player.active !== 'boolean' ||
      typeof player.joinedFromRound !== 'number'
    ) {
      return [];
    }
    return [
      {
        id: player.id,
        name: player.name,
        groupId: player.groupId,
        active: player.active,
        joinedFromRound: player.joinedFromRound,
      },
    ];
  });
  if (players.length !== value.players.length) {
    return null;
  }

  const matches = value.matches.flatMap((match) => {
    if (
      !isRecord(match) ||
      !isValidId(match.id) ||
      (match.groupId !== null && typeof match.groupId !== 'string') ||
      typeof match.roundNumber !== 'number' ||
      typeof match.courtNumber !== 'number' ||
      !isTeamPair(match.teamA) ||
      !isTeamPair(match.teamB) ||
      (match.scoreA !== null && typeof match.scoreA !== 'number') ||
      (match.scoreB !== null && typeof match.scoreB !== 'number') ||
      !isMatchStatus(match.status)
    ) {
      return [];
    }
    const entry: PublicTournamentPayload['matches'][number] = {
      id: match.id,
      groupId: match.groupId,
      roundNumber: match.roundNumber,
      courtNumber: match.courtNumber,
      teamA: match.teamA,
      teamB: match.teamB,
      scoreA: match.scoreA,
      scoreB: match.scoreB,
      status: match.status,
    };
    if (match.voided === true) {
      entry.voided = true;
    }
    if (isKnockoutStage(match.stage)) {
      entry.stage = match.stage;
    }
    if (typeof match.placementRank === 'number' && Number.isInteger(match.placementRank) && match.placementRank >= 1) {
      entry.placementRank = match.placementRank;
    }
    if (typeof match.finishSeq === 'number' && Number.isInteger(match.finishSeq) && match.finishSeq >= 1) {
      entry.finishSeq = match.finishSeq;
    }
    return [entry];
  });
  if (matches.length !== value.matches.length) {
    return null;
  }

  const groupRounds: Record<string, number> = {};
  for (const [key, round] of Object.entries(value.groupRounds)) {
    if ((key === '' || isValidId(key)) && typeof round === 'number' && Number.isInteger(round) && round >= 0) {
      groupRounds[key] = round;
    }
  }

  const groupIdSet = new Set(groups.map((group) => group.id));
  const courtPriorities: Record<string, number[]> = {};
  if (isRecord(value.courtPriorities)) {
    for (const [key, rawList] of Object.entries(value.courtPriorities)) {
      if (
        key === '__proto__' ||
        key === 'constructor' ||
        key === 'prototype' ||
        !isValidId(key) ||
        !groupIdSet.has(key) ||
        !Array.isArray(rawList)
      ) {
        continue;
      }
      const seen = new Set<number>();
      const cleaned: number[] = [];
      for (const entry of rawList.slice(0, 32)) {
        if (typeof entry === 'number' && Number.isInteger(entry) && entry >= 1 && entry <= 32 && !seen.has(entry)) {
          seen.add(entry);
          cleaned.push(entry);
        }
      }
      if (cleaned.length > 0) {
        courtPriorities[key] = cleaned;
      }
    }
  }

  const americanoVariant =
    value.americanoVariant === 'team' || value.americanoVariant === 'individual' || value.americanoVariant === 'mixed' ? value.americanoVariant : undefined;
  const mexicanoOption =
    value.mexicanoOption === 'ranked' ||
    value.mexicanoOption === 'random' ||
    value.mexicanoOption === 'rematch_avoidance' ||
    value.mexicanoOption === 'balanced' ||
    value.mexicanoOption === 'court_priority' ||
    value.mexicanoOption === 'super8' ||
    value.mexicanoOption === 'super_mexicano' ||
    value.mexicanoOption === 'team'
      ? value.mexicanoOption
      : undefined;

  const sponsors = parsePublicSponsors(value.sponsors);
  const scheduleDays = sanitizeScheduleDays(value.scheduleDays);
  const scheduleOverrides = sanitizeScheduleOverrides(value.scheduleOverrides);
  const multiGroupOverrides = sanitizeMultiGroupOverrides(value.multiGroupOverrides);

  return {
    slug: value.slug,
    title: value.title,
    eventDate: value.eventDate,
    format: value.format,
    status: value.status,
    version: value.version,
    scoreUnit: value.scoreUnit,
    scoreMode: value.scoreMode,
    targetValue: value.targetValue,
    americanoVariant,
    mexicanoOption,
    useElo: typeof value.useElo === 'boolean' ? value.useElo : undefined,
    startTime: typeof value.startTime === 'string' ? value.startTime : null,
    endTime: typeof value.endTime === 'string' ? value.endTime : null,
    ...(scheduleDays.length >= 2 ? { scheduleDays } : {}),
    ...(scheduleOverrides.length > 0 ? { scheduleOverrides } : {}),
    ...(multiGroupOverrides.length > 0 ? { multiGroupOverrides } : {}),
    groups,
    courts,
    players,
    matches,
    groupRounds,
    ...(Object.keys(courtPriorities).length > 0 ? { courtPriorities } : {}),
    ...(sponsors.length > 0 ? { sponsors } : {}),
  };
}

function phaseFromStatus(status: PublicTournamentPayload['status']): TournamentPhase {
  if (status === 'completed' || status === 'archived') {
    return 'finished';
  }
  if (status === 'live') {
    return 'live';
  }
  return 'upcoming';
}

export function storedTournamentFromPublic(payload: PublicTournamentPayload): StoredTournament {
  const livestreams: Record<string, string> = {};
  for (const court of payload.courts) {
    if (court.livestreamUrl) {
      livestreams[String(court.number)] = court.livestreamUrl;
    }
  }
  const matches: Match[] = payload.matches.map((match) => ({ ...match }));
  const restoredPriorities: Record<string, number[]> = {};
  if (payload.courtPriorities) {
    for (const [groupId, list] of Object.entries(payload.courtPriorities)) {
      restoredPriorities[groupId] = [...list];
    }
  }
  const engine: TournamentState = {
    config: {
      format: payload.format,
      americanoVariant: payload.americanoVariant ?? 'team',
      mexicanoOption: payload.mexicanoOption ?? 'ranked',
      useElo: payload.useElo ?? false,
      scoreUnit: payload.scoreUnit,
      scoreMode: payload.scoreMode,
      targetValue: payload.targetValue,
      maxRounds: null,
      seed: 1,
    },
    status: payload.status === 'completed' || payload.status === 'archived' ? 'completed' : payload.status === 'live' ? 'live' : 'draft',
    courts: payload.courts.map((court) => ({
      number: court.number,
      name: court.name,
      closed: false,
      priority: court.number,
    })),
    // Older rows without a stored color get a deterministic palette color by group position.
    groups: withGroupColors(payload.groups),
    players: payload.players,
    matches,
    groupRounds: Object.keys(payload.groupRounds).length > 0 ? payload.groupRounds : { '': 1 },
    courtPriorities: restoredPriorities,
    mixedPools: {},
    ...(payload.scheduleOverrides && payload.scheduleOverrides.length > 0 ? { scheduleOverrides: payload.scheduleOverrides } : {}),
  };
  const scheduleDays = sanitizeScheduleDays(payload.scheduleDays);
  const payloadOverrides = sanitizeMultiGroupOverrides(payload.multiGroupOverrides);
  return {
    id: payload.slug,
    slug: payload.slug,
    title: payload.title,
    eventDate: payload.eventDate,
    completedAt: phaseFromStatus(payload.status) === 'finished' ? payload.eventDate : null,
    livestreams,
    engine,
    phase: phaseFromStatus(payload.status),
    startTime: payload.startTime ?? '',
    endTime: payload.endTime ?? '',
    ...(scheduleDays.length >= 2 ? { scheduleDays } : {}),
    ...(payloadOverrides.length > 0 ? { multiGroupOverrides: payloadOverrides } : {}),
    randomRounds: [],
    groupRandomRounds: {},
    queuedMatchIds: [],
    version: payload.version,
    isTest: false,
    ...(payload.sponsors && payload.sponsors.length > 0 ? { sponsors: payload.sponsors } : {}),
  };
}

export function localTournamentMatchesSlug(tournament: StoredTournament | null, slug: string): tournament is StoredTournament {
  if (!tournament) {
    return false;
  }
  return tournament.slug === slug || tournament.id === slug;
}
