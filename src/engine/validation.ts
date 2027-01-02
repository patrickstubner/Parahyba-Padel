import { err, ok, type Result } from './errors.ts';
import { sanitizeGroupColor } from '../lib/groupColors.ts';
import { gendersByPerson, isGenderAllowedInGroup, isGroupGenderCategory, isPersonAllowedInGroup, isPlayerGender, sanitizeGroupGenderCategory, sanitizePlayerGender } from './gender.ts';
import { isNonEmptyName, isValidEngineId } from './ids.ts';
import { isEloAlgo, isFixedTeamConfig, normalizeMexicanoOption } from './options.ts';
import { validateTargetValue } from './scoring.ts';
import { personOf } from './personId.ts';
import type {
  AmericanoFinalsMode,
  AmericanoVariant,
  Court,
  GroupFinalsConfig,
  MixedPool,
  Player,
  ScoreMode,
  ScoreUnit,
  TournamentFormat,
  TournamentInput,
  TournamentState,
} from './types.ts';
import {
  AMERICANO_FINALS_MODES,
  DEFAULT_SEED,
  DEFAULT_TARGET,
  MAX_COURTS,
  MIN_PLAYERS,
  OPEN_GROUP_KEY,
  SUPER8_PLAYER_COUNT,
} from './types.ts';

function isFormat(value: unknown): value is TournamentFormat {
  return value === 'americano' || value === 'mexicano';
}

function isAmericanoVariant(value: unknown): value is AmericanoVariant {
  return value === 'team' || value === 'individual' || value === 'mixed';
}

function isScoreUnit(value: unknown): value is ScoreUnit {
  return value === 'games' || value === 'points';
}

function isScoreMode(value: unknown): value is ScoreMode {
  return value === 'total' || value === 'target';
}

function defaultCourts(count: number): Court[] {
  return Array.from({ length: count }, (_, index) => ({
    number: index + 1,
    name: `Court ${index + 1}`,
    closed: false,
    priority: index + 1,
  }));
}

export function eligiblePlayers(players: readonly Player[], roundNumber: number, groupId: string | null): Player[] {
  return players.filter(
    (player) =>
      player.active &&
      player.joinedFromRound <= roundNumber &&
      (groupId === null ? true : player.groupId === groupId),
  );
}

export function openCourts(courts: readonly Court[]): Court[] {
  return courts.filter((court) => !court.closed).sort((a, b) => a.priority - b.priority || a.number - b.number);
}

export function validateTournamentInput(input: TournamentInput): Result<TournamentState> {
  if (!input || typeof input !== 'object') {
    return err('INVALID_INPUT', 'tournament input is required');
  }
  if (!isFormat(input.format)) {
    return err('INVALID_INPUT', 'format must be americano or mexicano');
  }

  const americanoVariant = input.americanoVariant ?? 'team';
  const finalsEnabled = input.format === 'americano' && input.finalsEnabled === true;
  const finalsMode: AmericanoFinalsMode = input.finalsMode ?? 'final_only';
  if (!(AMERICANO_FINALS_MODES as readonly string[]).includes(finalsMode)) {
    return err('INVALID_INPUT', 'invalid americano finals mode');
  }
  let groupFinals: Record<string, GroupFinalsConfig> | undefined;
  if (input.groupFinals !== undefined) {
    if (typeof input.groupFinals !== 'object' || input.groupFinals === null || Array.isArray(input.groupFinals)) {
      return err('INVALID_INPUT', 'groupFinals must be an object');
    }
    const parsed: Record<string, GroupFinalsConfig> = {};
    for (const [groupKey, entry] of Object.entries(input.groupFinals)) {
      if (!groupKey || groupKey === '__proto__' || groupKey === 'constructor' || groupKey === 'prototype') {
        return err('INVALID_INPUT', 'invalid group id in groupFinals');
      }
      if (!entry || typeof entry !== 'object' || typeof entry.enabled !== 'boolean') {
        return err('INVALID_INPUT', 'invalid group finals configuration');
      }
      if (!(AMERICANO_FINALS_MODES as readonly string[]).includes(entry.mode)) {
        return err('INVALID_INPUT', 'invalid americano finals mode in groupFinals');
      }
      parsed[groupKey] = {
        enabled: input.format === 'americano' && entry.enabled,
        mode: entry.mode,
      };
    }
    if (Object.keys(parsed).length > 0) {
      groupFinals = parsed;
    }
  }
  if (!isAmericanoVariant(americanoVariant)) {
    return err('INVALID_INPUT', 'americano variant must be team, individual, or mixed');
  }

  const rawMexicano = input.mexicanoOption ?? 'ranked';
  const useElo = isEloAlgo(rawMexicano);
  const mexicanoOption = useElo ? 'ranked' : normalizeMexicanoOption(rawMexicano);
  if (!mexicanoOption) {
    return err('INVALID_INPUT', 'unknown Mexicano pairing option');
  }

  const scoreUnit = input.scoreUnit ?? 'games';
  if (!isScoreUnit(scoreUnit)) {
    return err('INVALID_INPUT', 'score_unit must be games or points');
  }
  const scoreMode = input.scoreMode ?? 'total';
  if (!isScoreMode(scoreMode)) {
    return err('INVALID_INPUT', 'score_mode must be total or target');
  }

  const target = validateTargetValue(input.targetValue ?? DEFAULT_TARGET);
  if (!target.ok) {
    return target;
  }

  const seed = input.seed ?? DEFAULT_SEED;
  if (typeof seed !== 'number' || !Number.isInteger(seed)) {
    return err('INVALID_INPUT', 'seed must be an integer');
  }

  const maxRounds: number | null = input.maxRounds ?? null;
  if (maxRounds !== null) {
    if (typeof maxRounds !== 'number' || !Number.isInteger(maxRounds) || maxRounds < 1) {
      return err('INVALID_INPUT', 'maxRounds must be a positive integer');
    }
  }

  const groups = input.groups ?? [];
  const groupIds = new Set<string>();
  const groupCategories = new Map<string, ReturnType<typeof sanitizeGroupGenderCategory>>();
  for (const group of groups) {
    if (!isValidEngineId(group.id) || !isNonEmptyName(group.name)) {
      return err('INVALID_GROUP', 'each group needs a valid id and a non-empty name');
    }
    if (group.genderCategory !== undefined && !isGroupGenderCategory(group.genderCategory)) {
      return err('INVALID_GROUP', `invalid gender category for group ${group.id}`);
    }
    if (groupIds.has(group.id)) {
      return err('DUPLICATE_GROUP_ID', `duplicate group id: ${group.id}`);
    }
    groupIds.add(group.id);
    groupCategories.set(group.id, sanitizeGroupGenderCategory(group.genderCategory));
  }

  if (!Array.isArray(input.players) || input.players.length === 0) {
    return err('INVALID_PLAYER_COUNT', 'at least one player is required');
  }

  const playerIds = new Set<string>();
  const players: Player[] = [];
  for (const raw of input.players) {
    if (!isValidEngineId(raw.id) || !isNonEmptyName(raw.name)) {
      return err('INVALID_PLAYER', 'each player needs a valid id and a non-empty name');
    }
    if (playerIds.has(raw.id)) {
      return err('DUPLICATE_PLAYER_ID', `duplicate player id: ${raw.id}`);
    }
    playerIds.add(raw.id);

    const groupId = raw.groupId ?? null;
    if (groups.length === 0) {
      if (groupId !== null) {
        return err('INVALID_GROUP', 'open tournaments must use group_id = null');
      }
    } else if (groupId === null || !groupIds.has(groupId)) {
      return err('INVALID_GROUP', `player ${raw.id} must belong to an existing group`);
    }

    const joinedFromRound = raw.joinedFromRound ?? 1;
    if (typeof joinedFromRound !== 'number' || !Number.isInteger(joinedFromRound) || joinedFromRound < 1) {
      return err('INVALID_PLAYER', 'joined_from_round must be an integer >= 1');
    }
    if (raw.gender !== undefined && !isPlayerGender(raw.gender)) {
      return err('INVALID_PLAYER', `invalid gender for player ${raw.id}`);
    }
    const gender = sanitizePlayerGender(raw.gender);
    const resolvedGroupId = groups.length === 0 ? null : groupId;
    if (resolvedGroupId !== null && !isGenderAllowedInGroup(gender, groupCategories.get(resolvedGroupId))) {
      return err('GROUP_GENDER_MISMATCH', `player ${raw.id} gender is not allowed in group ${resolvedGroupId}`);
    }

    players.push({
      id: raw.id,
      name: raw.name.trim(),
      groupId: resolvedGroupId,
      active: raw.active ?? true,
      joinedFromRound,
      ...(gender ? { gender } : {}),
    });
  }

  // Linked multi-group entries describe the same person and must agree on that person's gender.
  const personGenders = gendersByPerson(players);
  for (const [person, genders] of personGenders) {
    if (genders.size > 1) {
      return err('GROUP_GENDER_MISMATCH', 'linked entries of player ' + person + ' have conflicting genders');
    }
  }
  for (const player of players) {
    if (player.groupId === null) continue;
    const category = groupCategories.get(player.groupId);
    if (!isPersonAllowedInGroup(players, player.id, category)) {
      return err('GROUP_GENDER_MISMATCH', 'player ' + player.id + ' gender is not allowed in group ' + player.groupId);
    }
    const personGender = [...(personGenders.get(personOf(player.id)) ?? [])][0];
    if (!player.gender && personGender) {
      player.gender = personGender;
    }
  }

  const activePlayers = players.filter((player) => player.active);
  if (input.format === 'mexicano' && mexicanoOption === 'super8') {
    if (groups.length === 0) {
      if (activePlayers.length !== SUPER8_PLAYER_COUNT) {
        return err('SUPER8_REQUIRES_EIGHT', 'Super 8 requires exactly 8 players');
      }
    } else {
      for (const group of groups) {
        const count = activePlayers.filter((player) => player.groupId === group.id).length;
        if (count !== SUPER8_PLAYER_COUNT) {
          return err('SUPER8_REQUIRES_EIGHT', `Super 8 requires exactly 8 players in group ${group.id}`);
        }
      }
    }
  } else if (groups.length === 0) {
    if (activePlayers.length < MIN_PLAYERS) {
      return err('INVALID_PLAYER_COUNT', `at least ${MIN_PLAYERS} active players are required`);
    }
  } else {
    const playable = groups.filter(
      (group) => activePlayers.filter((player) => player.groupId === group.id).length >= MIN_PLAYERS,
    );
    if (playable.length === 0) {
      return err('INVALID_PLAYER_COUNT', `at least one group needs ${MIN_PLAYERS} active players`);
    }
  }

  if (isFixedTeamConfig({ format: input.format, americanoVariant, mexicanoOption, useElo })) {
    const pools = groups.length === 0 ? [activePlayers] : groups.map((group) => activePlayers.filter((p) => p.groupId === group.id));
    for (const pool of pools) {
      if (pool.length >= MIN_PLAYERS && pool.length % 2 === 1) {
        return err('INVALID_PLAYER_COUNT', 'Fixed team formats require an even number of players so every player has a partner');
      }
    }
  }

  if (americanoVariant === 'mixed' && input.format === 'americano') {
    const pools = input.mixedPools ?? {};
    for (const player of activePlayers) {
      const tag = pools[player.id];
      if (tag !== undefined && tag !== 'A' && tag !== 'B') {
        return err('INVALID_PLAYER', `mixed pool for ${player.id} must be A or B`);
      }
    }
  }

  let courts: Court[];
  if (input.courts && input.courts.length > 0) {
    if (input.courts.length > MAX_COURTS) {
      return err('INVALID_COURT', `at most ${MAX_COURTS} courts are allowed`);
    }
    const numbers = new Set<number>();
    courts = [];
    for (const [index, raw] of input.courts.entries()) {
      const number = raw.number ?? index + 1;
      if (!Number.isInteger(number) || number < 1) {
        return err('INVALID_COURT', 'court numbers must be integers >= 1');
      }
      if (numbers.has(number)) {
        return err('INVALID_COURT', `duplicate court number: ${number}`);
      }
      numbers.add(number);
      const priority = raw.priority ?? number;
      if (!Number.isInteger(priority) || priority < 1) {
        return err('INVALID_COURT', 'court priority must be an integer >= 1');
      }
      courts.push({
        number,
        name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : `Court ${number}`,
        closed: raw.closed === true,
        priority,
      });
    }
  } else {
    const courtCount = input.courtCount ?? 1;
    if (!Number.isInteger(courtCount) || courtCount < 1 || courtCount > MAX_COURTS) {
      return err('INVALID_COURT', `courtCount must be an integer from 1 to ${MAX_COURTS}`);
    }
    courts = defaultCourts(courtCount);
  }

  if (openCourts(courts).length === 0) {
    return err('INVALID_COURT', 'at least one court must stay open');
  }

  const courtPriorities: Record<string, number[]> = {};
  if (input.courtPriorities) {
    const validCourtNumbers = new Set(courts.map((court) => court.number));
    for (const [groupId, list] of Object.entries(input.courtPriorities)) {
      if (groupId !== OPEN_GROUP_KEY && !groupIds.has(groupId)) {
        return err('INVALID_GROUP', `court priorities reference unknown group ${groupId}`);
      }
      if (!Array.isArray(list)) {
        return err('INVALID_COURT', 'court priorities must be arrays of court numbers');
      }
      const cleaned: number[] = [];
      for (const courtNumber of list) {
        if (!Number.isInteger(courtNumber) || !validCourtNumbers.has(courtNumber)) {
          return err('INVALID_COURT', `invalid priority court ${String(courtNumber)}`);
        }
        if (!cleaned.includes(courtNumber)) {
          cleaned.push(courtNumber);
        }
      }
      courtPriorities[groupId] = cleaned;
    }
  }

  const mixedPools: Record<string, MixedPool> = {};
  if (input.mixedPools) {
    for (const [playerId, pool] of Object.entries(input.mixedPools)) {
      if (!playerIds.has(playerId)) {
        return err('INVALID_PLAYER', `mixed pool references unknown player ${playerId}`);
      }
      if (pool !== 'A' && pool !== 'B') {
        return err('INVALID_PLAYER', `mixed pool for ${playerId} must be A or B`);
      }
      mixedPools[playerId] = pool;
    }
  }
  for (const player of players) {
    if (player.gender === 'male') {
      mixedPools[player.id] = 'A';
    } else if (player.gender === 'female') {
      mixedPools[player.id] = 'B';
    }
  }

  const groupRounds: Record<string, number> = {};
  if (groups.length === 0) {
    groupRounds[OPEN_GROUP_KEY] = 0;
  } else {
    for (const group of groups) {
      groupRounds[group.id] = 0;
    }
  }

  return ok({
    config: {
      format: input.format,
      americanoVariant,
      finalsEnabled: groupFinals ? Object.values(groupFinals).some((item) => item.enabled) : finalsEnabled,
      finalsMode,
      ...(groupFinals ? { groupFinals } : {}),
      mexicanoOption,
      useElo,
      scoreUnit,
      scoreMode,
      targetValue: target.value,
      maxRounds,
      seed,
    },
    status: 'draft',
    courts,
    groups: groups.map((group) => {
      const color = sanitizeGroupColor(group.color);
      const genderCategory = sanitizeGroupGenderCategory(group.genderCategory);
      return {
        id: group.id,
        name: group.name.trim(),
        ...(color ? { color } : {}),
        ...(genderCategory !== 'all' ? { genderCategory } : {}),
      };
    }),
    players,
    matches: [],
    groupRounds,
    courtPriorities,
    mixedPools,
  });
}
