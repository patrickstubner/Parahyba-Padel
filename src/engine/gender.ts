import type { Group, GroupGenderCategory, MixedPool, Player, PlayerGender, TournamentState } from './types.ts';
import { personOf } from './personId.ts';

export const GROUP_GENDER_CATEGORIES: readonly GroupGenderCategory[] = ['all', 'men', 'women', 'mixed'];
export const PLAYER_GENDERS: readonly PlayerGender[] = ['male', 'female'];

export function isGroupGenderCategory(value: unknown): value is GroupGenderCategory {
  return value === 'all' || value === 'men' || value === 'women' || value === 'mixed';
}

export function sanitizeGroupGenderCategory(value: unknown): GroupGenderCategory {
  return isGroupGenderCategory(value) ? value : 'all';
}

export function isPlayerGender(value: unknown): value is PlayerGender {
  return value === 'male' || value === 'female';
}

export function sanitizePlayerGender(value: unknown): PlayerGender | undefined {
  return isPlayerGender(value) ? value : undefined;
}

/**
 * Suggests a group gender category from common group naming suffixes like "(M)", "(F)", "(Mix)".
 * Existing groups default to 'all'; this helper is used when creating/importing new groups.
 */
export function inferGroupGenderCategoryFromName(name: string): GroupGenderCategory {
  const text = name.trim();
  if (!text) return 'all';
  if (/\(\s*(?:mix|mixed|misto|mista|gemischt)\s*\)/i.test(text)) {
    return 'mixed';
  }
  if (/\(\s*(?:m|masc|masculino|men|maenner|männer|homens)\s*\)/i.test(text)) {
    return 'men';
  }
  if (/\(\s*(?:f|w|fem|feminino|women|frauen|mulheres)\s*\)/i.test(text)) {
    return 'women';
  }
  return 'all';
}

/**
 * Hard rule: a player whose gender is set cannot be placed into an opposite single-gender group.
 * - Female cannot enter a Men group.
 * - Male cannot enter a Women group.
 * - Unset gender is allowed (with an inline hint in setup).
 * - All and Mixed accept both genders.
 */
export function isGenderAllowedInGroup(
  gender: PlayerGender | undefined,
  category: GroupGenderCategory | undefined,
): boolean {
  if (!gender) return true;
  const resolved = sanitizeGroupGenderCategory(category);
  if (resolved === 'men' && gender === 'female') return false;
  if (resolved === 'women' && gender === 'male') return false;
  return true;
}

export function groupCategoryOf(
  groups: readonly Pick<Group, 'id' | 'genderCategory'>[],
  groupId: string | null | undefined,
): GroupGenderCategory {
  if (!groupId) return 'all';
  const group = groups.find((item) => item.id === groupId);
  return sanitizeGroupGenderCategory(group?.genderCategory);
}

/** True when the group (or legacy Americano Mixed format) requires 1 man + 1 woman per team. */
export function isMixedGroup(
  state: Pick<TournamentState, 'config' | 'groups'>,
  groupId: string | null,
): boolean {
  if (groupId !== null && groupCategoryOf(state.groups, groupId) === 'mixed') {
    return true;
  }
  return state.config.format === 'americano' && state.config.americanoVariant === 'mixed';
}

/** True when a group strictly enforces gender-based Mixed pairing (group category === 'mixed'). */
export function isStrictMixedGroup(
  state: Pick<TournamentState, 'groups'>,
  groupId: string | null,
): boolean {
  return groupId !== null && groupCategoryOf(state.groups, groupId) === 'mixed';
}

/**
 * Resolves the effective mixed pool map ('A' = male, 'B' = female) for a group.
 * - In strict Mixed groups (genderCategory === 'mixed'), ONLY players with an explicit gender are mapped;
 *   players without gender are omitted so they are never paired with a guessed gender.
 * - In legacy Americano Mixed (genderCategory === 'all' or ungrouped), player.gender takes precedence
 *   over mixedPools[id] so the two models stay unified.
 */
export function resolveMixedPools(
  players: readonly Pick<Player, 'id' | 'gender' | 'groupId'>[],
  mixedPools: Readonly<Record<string, MixedPool>> | undefined,
  strictMixed: boolean,
  groupId?: string | null,
): Record<string, MixedPool> {
  const result: Record<string, MixedPool> = {};
  const groupIndices = new Map<string, number>();
  if (!strictMixed) {
    const scoped =
      groupId === undefined
        ? players
        : players.filter((player) => (groupId === null ? player.groupId === null : player.groupId === groupId));
    scoped.forEach((player, idx) => groupIndices.set(player.id, idx));
  }
  for (const player of players) {
    const isSubstituteRecord = /^sub-\d+--[A-Za-z0-9_-]+--.+/.test(player.id);
    if (isSubstituteRecord && mixedPools && (mixedPools[player.id] === 'A' || mixedPools[player.id] === 'B')) {
      result[player.id] = mixedPools[player.id]!;
    } else if (player.gender === 'male') {
      result[player.id] = 'A';
    } else if (player.gender === 'female') {
      result[player.id] = 'B';
    } else if (!strictMixed) {
      if (mixedPools && (mixedPools[player.id] === 'A' || mixedPools[player.id] === 'B')) {
        result[player.id] = mixedPools[player.id]!;
      } else {
        const idx = groupIndices.get(player.id);
        if (idx !== undefined) {
          result[player.id] = idx % 2 === 0 ? 'A' : 'B';
        }
      }
    }
  }
  return result;
}

export interface GroupGenderValidation {
  category: GroupGenderCategory;
  wrongGenderCount: number;
  missingGenderCount: number;
  menCount: number;
  womenCount: number;
  unevenMixed: boolean;
  invalidFixedTeams: number;
  validFixedTeams: number;
  impossiblePairing: boolean;
  blockReason: 'wrong_gender' | 'mixed_min' | 'mixed_fixed_teams' | null;
}

export function validateGroupGenderMembers(
  category: GroupGenderCategory | undefined,
  members: readonly Pick<Player, 'id' | 'gender'>[],
  isFixedTeam: boolean,
): GroupGenderValidation {
  const resolved = sanitizeGroupGenderCategory(category);
  if (resolved === 'all') {
    return {
      category: 'all',
      wrongGenderCount: 0,
      missingGenderCount: 0,
      menCount: 0,
      womenCount: 0,
      unevenMixed: false,
      invalidFixedTeams: 0,
      validFixedTeams: Math.floor(members.length / 2),
      impossiblePairing: false,
      blockReason: null,
    };
  }

  let wrongGenderCount = 0;
  let missingGenderCount = 0;
  let menCount = 0;
  let womenCount = 0;

  for (const member of members) {
    if (!member.gender) {
      missingGenderCount += 1;
    } else if (member.gender === 'male') {
      menCount += 1;
      if (resolved === 'women') wrongGenderCount += 1;
    } else {
      womenCount += 1;
      if (resolved === 'men') wrongGenderCount += 1;
    }
  }

  if (resolved === 'men' || resolved === 'women') {
    const impossiblePairing = wrongGenderCount > 0;
    return {
      category: resolved,
      wrongGenderCount,
      missingGenderCount,
      menCount,
      womenCount,
      unevenMixed: false,
      invalidFixedTeams: 0,
      validFixedTeams: Math.floor(members.length / 2),
      impossiblePairing,
      blockReason: impossiblePairing ? 'wrong_gender' : null,
    };
  }

  // resolved === 'mixed'
  if (isFixedTeam) {
    const genderPool = (member: Pick<Player, 'id' | 'gender'>): MixedPool | undefined =>
      member.gender === 'male' ? 'A' : member.gender === 'female' ? 'B' : undefined;
    const { pairs, unpaired } = pairMixedPlayers(members, genderPool);
    // Safeguard: every automatically formed fixed team must still be one man and one woman.
    const invalidFixedTeams = pairs.filter(([a, b]) => {
      const ga = genderPool(a);
      const gb = genderPool(b);
      return !((ga === 'A' && gb === 'B') || (ga === 'B' && gb === 'A'));
    }).length;
    const validFixedTeams = pairs.length - invalidFixedTeams;
    // Fixed teams require a partner for every player, as with an odd number of players.
    const hasLeftovers = unpaired.length > 0;
    const impossiblePairing = members.length >= 4 && (invalidFixedTeams > 0 || hasLeftovers || validFixedTeams < 2);
    const blockReason =
      members.length < 4
        ? null
        : invalidFixedTeams > 0
          ? 'mixed_fixed_teams'
          : validFixedTeams < 2
            ? 'mixed_min'
            : hasLeftovers
              ? 'mixed_fixed_teams'
              : null;
    return {
      category: 'mixed',
      wrongGenderCount: 0,
      missingGenderCount,
      menCount,
      womenCount,
      unevenMixed: menCount >= 2 && womenCount >= 2 && menCount !== womenCount,
      invalidFixedTeams,
      validFixedTeams,
      impossiblePairing,
      blockReason,
    };
  }

  const impossiblePairing = members.length >= 4 && (menCount < 2 || womenCount < 2);
  return {
    category: 'mixed',
    wrongGenderCount: 0,
    missingGenderCount,
    menCount,
    womenCount,
    unevenMixed: menCount >= 2 && womenCount >= 2 && menCount !== womenCount,
    invalidFixedTeams: 0,
    validFixedTeams: Math.min(menCount, womenCount),
    impossiblePairing,
    blockReason: impossiblePairing ? 'mixed_min' : null,
  };
}

/** True when a team consists of one male slot and one female slot. */
export function isMixedPair(
  team: readonly [string, string],
  pools: Readonly<Record<string, MixedPool>>,
): boolean {
  const a = pools[team[0]];
  const b = pools[team[1]];
  return (a === 'A' && b === 'B') || (a === 'B' && b === 'A');
}

/**
 * Collects the known gender of every real person. Linked multi-group entries and substitute
 * aliases of the same person share their gender.
 */
export function gendersByPerson(
  players: readonly { id: string; gender?: PlayerGender | null }[],
): Map<string, Set<PlayerGender>> {
  const result = new Map<string, Set<PlayerGender>>();
  for (const player of players) {
    if (!player.gender) continue;
    const key = personOf(player.id);
    const set = result.get(key) ?? new Set<PlayerGender>();
    set.add(player.gender);
    result.set(key, set);
  }
  return result;
}

/** Gender known for the real person behind a player record, including linked entries. */
export function genderOfPerson(
  players: readonly { id: string; gender?: PlayerGender | null }[],
  playerId: string,
): PlayerGender | undefined {
  const own = players.find((player) => player.id === playerId)?.gender;
  if (own) return own;
  const person = personOf(playerId);
  return players.find((player) => player.gender && personOf(player.id) === person)?.gender ?? undefined;
}

/** True when the player and every other entry of the same person are allowed in the group. */
export function isPersonAllowedInGroup(
  players: readonly { id: string; gender?: PlayerGender | null }[],
  playerId: string,
  category: GroupGenderCategory | null | undefined,
): boolean {
  const cat = category ?? 'all';
  if (cat !== 'men' && cat !== 'women') return true;
  const person = personOf(playerId);
  return players.every((player) => personOf(player.id) !== person || isGenderAllowedInGroup(player.gender ?? undefined, cat));
}

/** Pairs players of opposite pools in list order. Players without a known pool are never paired. */
export function pairMixedPlayers<T>(
  items: readonly T[],
  poolOf: (item: T) => MixedPool | undefined,
): { pairs: Array<[T, T]>; unpaired: T[] } {
  const pairs: Array<[T, T]> = [];
  const paired = new Set<number>();
  const waiting: Record<MixedPool, number[]> = { A: [], B: [] };
  const heads: Record<MixedPool, number> = { A: 0, B: 0 };
  items.forEach((item, index) => {
    const pool = poolOf(item);
    if (pool !== 'A' && pool !== 'B') return;
    const opposite: MixedPool = pool === 'A' ? 'B' : 'A';
    const head = heads[opposite];
    const partner = waiting[opposite][head];
    if (partner !== undefined) {
      heads[opposite] = head + 1;
      pairs.push([items[partner]!, item]);
      paired.add(partner);
      paired.add(index);
    } else {
      waiting[pool].push(index);
    }
  });
  return { pairs, unpaired: items.filter((_, index) => !paired.has(index)) };
}

/** Maps tournament player ids to their known Mixed pools using a Map (safe for any id). */
export function mixedPoolLookup(
  state: Pick<TournamentState, 'players' | 'mixedPools'>,
  groupId: string | null,
): (id: string) => MixedPool | undefined {
  const resolved = resolveMixedPools(state.players, state.mixedPools, true, groupId);
  const pools = new Map(Object.entries(resolved));
  return (id) => pools.get(id);
}

/** Fixed team pairing for a group: opposite genders in Mixed groups, consecutive players otherwise. */
export function groupFixedPairing(
  state: Pick<TournamentState, 'groups' | 'players' | 'mixedPools'>,
  groupId: string | null | undefined,
  ids: readonly string[],
): { pairs: Array<[string, string]>; unpaired: string[] } {
  if (isStrictMixedGroup(state, groupId ?? null)) {
    return pairMixedPlayers(ids, mixedPoolLookup(state, groupId ?? null));
  }
  const pairs: Array<[string, string]> = [];
  for (let i = 0; i + 1 < ids.length; i += 2) {
    const a = ids[i];
    const b = ids[i + 1];
    if (a && b) pairs.push([a, b]);
  }
  return { pairs, unpaired: ids.length % 2 === 1 ? [ids[ids.length - 1]!] : [] };
}

/** True when the viewer has no gender data for this group, as in public and TV views. */
export function lacksGroupGenderData(
  state: Pick<TournamentState, 'players'>,
  groupId: string | null,
): boolean {
  return !state.players.some((player) => player.groupId === groupId && (player.gender === 'male' || player.gender === 'female'));
}

/** Places Mixed fixed teams next to each other for planners that read consecutive pairs. */
export function mixedFixedOrder(
  state: Pick<TournamentState, 'groups' | 'players' | 'mixedPools'>,
  groupId: string | null,
  ids: string[],
  discardUnpaired = false,
): string[] {
  if (!isStrictMixedGroup(state, groupId)) return ids;
  const { pairs, unpaired } = pairMixedPlayers(ids, mixedPoolLookup(state, groupId));
  return discardUnpaired ? pairs.flat() : [...pairs.flat(), ...unpaired];
}
