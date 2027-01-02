import { err, ok, type Result } from './errors.ts';
import { isNonEmptyName } from './ids.ts';
import { isDecidedKnockoutMatch, loserOf } from './finals.ts';
import { genderOfPerson, groupCategoryOf, groupFixedPairing, isGenderAllowedInGroup, isMixedGroup, isPlayerGender, sanitizePlayerGender } from './gender.ts';
import { isFixedTeamConfig } from './options.ts';
import { isVoidedMatch } from './scoring.ts';
import { multiGroupBlockForSubstitution } from './multiGroup.ts';
import type { Match, MixedPool, Player, PlayerGender, TournamentState } from './types.ts';
import { OPEN_GROUP_KEY } from './types.ts';
import { personOf } from './personId.ts';

export type SubstitutionSource = 'walk_in' | 'eliminated' | 'other_team';

export type SubstituteReplacement =
  | { kind: 'walk_in'; name: string; mixedPool?: MixedPool; gender?: PlayerGender }
  | { kind: 'eliminated'; playerId: string }
  | { kind: 'other_team'; playerId: string };

export interface SubstitutePlayerResult {
  state: TournamentState;
  injuredPlayerId: string;
  /** Id of the player record that now occupies the injured player's place. */
  substitutePlayerId: string;
  substituteName: string;
  source: SubstitutionSource;
  /** Unplayed matches in which the injured player was replaced. */
  replacedMatchIds: string[];
  /** True when the substitute is still active elsewhere, so matches may overlap. */
  overlapWarning: boolean;
  /** True when the organizer explicitly used the emergency gender override for this substitution. */
  genderOverrideUsed: boolean;
}

export interface SubstitutionCandidate {
  playerId: string;
  name: string;
  groupId: string | null;
  source: 'eliminated' | 'other_team';
  /** True when the candidate is still active elsewhere (overlap possible). */
  activeElsewhere: boolean;
  /** Optional gender of the candidate player. */
  gender?: PlayerGender;
  /** True when selecting this candidate requires the emergency gender override. */
  requiresGenderOverride?: boolean;
}

/**
 * Substitute records get ids of the form `sub-<n>--<personToken>--<replacedToken>`:
 * - `<n>` is a globally increasing substitution number,
 * - `personToken` identifies the real person: the root record id of the chosen existing player
 *   (a record id that is not itself a substitute id), or `w<n>` for a brand-new walk-in,
 * - `replacedToken` is the record this substitute replaced: its id when it is a root record,
 *   or `s<m>` (the substitution number) when the replaced record is itself a substitute.
 * Tokens never embed a compound substitute id, so ids stay short across arbitrarily long
 * substitution chains. Encoding the lineage in the id keeps team continuity and person identity
 * available even when a spectator client receives only the persisted player columns.
 */
const SUBSTITUTE_ID = /^sub-(\d+)--([A-Za-z0-9_-]+)--(.+)$/;
const SUBSTITUTE_REF = /^s(\d+)$/;

interface SubstituteIdParts {
  seq: number;
  personToken: string;
  replacedToken: string;
}

function parseSubstituteId(id: string): SubstituteIdParts | null {
  const match = SUBSTITUTE_ID.exec(id);
  if (!match || !match[1] || !match[2] || !match[3]) {
    return null;
  }
  return { seq: Number(match[1]), personToken: match[2], replacedToken: match[3] };
}

function nextSubstitutionNumber(state: TournamentState): number {
  let max = 0;
  for (const player of state.players) {
    const parts = parseSubstituteId(player.id);
    if (parts && parts.seq > max) {
      max = parts.seq;
    }
  }
  return max + 1;
}

/** Short token that identifies a player record inside a substitute id. */
function tokenOf(recordId: string): string {
  const parts = parseSubstituteId(recordId);
  return parts ? 's' + parts.seq : recordId;
}

/** Resolves a token from a substitute id back to the player record id it refers to. */
function recordOfToken(state: TournamentState, token: string): string {
  const ref = SUBSTITUTE_REF.exec(token);
  if (!ref || !ref[1]) {
    return token;
  }
  const seq = Number(ref[1]);
  const found = state.players.find((player) => parseSubstituteId(player.id)?.seq === seq);
  return found ? found.id : token;
}

/**
 * Builds the id of a new substitute record. Returns null when the resulting id would not be a
 * valid engine id (for example longer than 64 characters because of unusually long root ids).
 */
function nextSubstituteId(state: TournamentState, personToken: string | null, replacedId: string): string | null {
  const seq = nextSubstitutionNumber(state);
  const person = personToken ?? 'w' + seq;
  const candidate = 'sub-' + seq + '--' + person + '--' + tokenOf(replacedId);
  const used = state.players.some((player) => player.id === candidate);
  if (used || candidate.length > 64 || !SUBSTITUTE_ID.test(candidate)) {
    return null;
  }
  return candidate;
}

/** Real person behind a player record (follows alias records created for substitutions). */
export { personOf };

/** Id of the player record that a substitute replaced, or null when the record is not a substitute. */
export function replacedRecordOf(state: TournamentState, playerId: string): string | null {
  const parts = parseSubstituteId(playerId);
  return parts ? recordOfToken(state, parts.replacedToken) : null;
}

/** Map from replaced player record id to the record that replaced it. */
function replacementMap(state: TournamentState): Map<string, string> {
  const map = new Map<string, string>();
  for (const player of state.players) {
    const parts = parseSubstituteId(player.id);
    if (parts) {
      map.set(recordOfToken(state, parts.replacedToken), player.id);
    }
  }
  return map;
}

/** Follows the substitution chain from a player record to the record that currently holds its place. */
export function currentHolderOf(state: TournamentState, playerId: string, map = replacementMap(state)): string {
  let current = playerId;
  const seen = new Set<string>([current]);
  for (;;) {
    const next = map.get(current);
    if (!next || seen.has(next)) {
      return current;
    }
    seen.add(next);
    current = next;
  }
}

/** Replaces substituted player ids in a knockout pair with the records that currently hold their places. */
export function resolveSubstitutedPair(state: TournamentState, pair: [string, string]): [string, string] {
  const map = replacementMap(state);
  if (map.size === 0) {
    return pair;
  }
  return [currentHolderOf(state, pair[0], map), currentHolderOf(state, pair[1], map)];
}

export function hasSubstitutions(state: TournamentState): boolean {
  return state.players.some((player) => parseSubstituteId(player.id) !== null);
}

/**
 * For Team Americano standings: maps every historical player record (including replaced, inactive ones)
 * to the key of the fixed team whose place it belongs to.
 */
export function teamKeyLineage(state: TournamentState, currentTeamOfPlayer: ReadonlyMap<string, string>): Map<string, string> {
  const result = new Map(currentTeamOfPlayer);
  const map = replacementMap(state);
  if (map.size === 0) {
    return result;
  }
  for (const replaced of map.keys()) {
    const holder = currentHolderOf(state, replaced, map);
    const key = currentTeamOfPlayer.get(holder);
    if (key && !result.has(replaced)) {
      result.set(replaced, key);
    }
  }
  return result;
}

function isUnplayed(match: Match): boolean {
  return !isVoidedMatch(match) && (match.scoreA ?? 0) === 0 && (match.scoreB ?? 0) === 0;
}

function matchPlayers(match: Match): string[] {
  return [...match.teamA, ...match.teamB];
}

function isTeamMode(state: TournamentState): boolean {
  return isFixedTeamConfig(state.config);
}

function isMixedForInjured(state: TournamentState, injured: Player): boolean {
  return isMixedGroup(state, injured.groupId);
}

function isGenderCompatibleForSubstitution(
  state: TournamentState,
  injured: Player,
  candidateGender: PlayerGender | undefined,
  candidatePool?: MixedPool,
): boolean {
  const category = groupCategoryOf(state.groups, injured.groupId);
  if (category === 'men' || category === 'women') {
    return isGenderAllowedInGroup(candidateGender, category);
  }
  if (category === 'mixed') {
    const injuredGender = genderOfPerson(state.players, injured.id);
    if (injuredGender === 'male') {
      return candidateGender === 'male';
    }
    if (injuredGender === 'female') {
      return candidateGender === 'female';
    }
    const injuredPool = state.mixedPools[injured.id];
    if (injuredPool === 'A') return candidateGender === 'male' || (!candidateGender && candidatePool === 'A');
    if (injuredPool === 'B') return candidateGender === 'female' || (!candidateGender && candidatePool === 'B');
    return true;
  }
  return true;
}

function groupPlayers(state: TournamentState, groupId: string | null): Player[] {
  return state.players.filter((player) => (groupId === null ? player.groupId === null || state.groups.length === 0 : player.groupId === groupId));
}

function currentRoundOf(state: TournamentState, groupId: string | null): number {
  return state.groupRounds[groupId ?? OPEN_GROUP_KEY] ?? 0;
}

/** Fixed team partner of a player in Team Americano (by consecutive active players of the group). */
function teamPartnerOf(state: TournamentState, player: Player): string | null {
  const active = groupPlayers(state, player.groupId)
    .filter((item) => item.active)
    .map((item) => item.id);
  const team = groupFixedPairing(state, player.groupId, active).pairs.find((ids) => ids.includes(player.id));
  if (!team) return null;
  return team[0] === player.id ? team[1] : team[0];
}

function lostKnockout(state: TournamentState, playerId: string): boolean {
  const person = personOf(playerId);
  const lost = state.matches.some((match) => {
    if (match.stage === undefined || !isDecidedKnockoutMatch(match)) return false;
    const losers = loserOf(match);
    return losers !== null && losers.some((id) => personOf(id) === person);
  });
  if (!lost) return false;
  // Still in contention while the person appears in an undecided knockout match.
  const stillPlaying = state.matches.some(
    (match) =>
      match.stage !== undefined &&
      !isVoidedMatch(match) &&
      !isDecidedKnockoutMatch(match) &&
      matchPlayers(match).some((id) => personOf(id) === person),
  );
  return !stillPlaying;
}

function appearsInUnplayed(state: TournamentState, playerId: string): boolean {
  const person = personOf(playerId);
  return state.matches.some((match) => isUnplayed(match) && matchPlayers(match).some((id) => personOf(id) === person));
}

/**
 * Lists players that can replace `injuredPlayerId`, split into eliminated/inactive players and
 * active players from another team or group.
 */
export interface SubstitutionCandidatesOptions {
  /** When true, include opposite-gender candidates (marked with requiresGenderOverride: true). */
  allowAnyGenderOverride?: boolean;
}

export function substitutionCandidates(
  state: TournamentState,
  injuredPlayerId: string,
  options: SubstitutionCandidatesOptions = {},
): SubstitutionCandidate[] {
  const injured = state.players.find((player) => player.id === injuredPlayerId);
  if (!injured) return [];
  const allowAnyGender = options.allowAnyGenderOverride === true;
  const teamMode = isTeamMode(state);
  const partner = teamMode ? teamPartnerOf(state, injured) : null;
  const partnerPerson = partner ? personOf(partner) : null;
  const injuredPerson = personOf(injured.id);
  const result: SubstitutionCandidate[] = [];
  const seenPersons = new Set<string>();
  for (const player of state.players) {
    const person = personOf(player.id);
    if (person === injuredPerson || person === partnerPerson) continue;
    if (player.id === partner) continue;
    const playerGender = genderOfPerson(state.players, player.id);
    const compatible = isGenderCompatibleForSubstitution(state, injured, playerGender, state.mixedPools[player.id]);
    if (!compatible && !allowAnyGender) continue;
    const genderMeta = {
      ...(playerGender ? { gender: playerGender } : {}),
      ...(!compatible ? { requiresGenderOverride: true } : {}),
    };
    if (!player.active) {
      if (seenPersons.has(person)) continue;
      seenPersons.add(person);
      result.push({ playerId: player.id, name: player.name, groupId: player.groupId, source: 'eliminated', activeElsewhere: false, ...genderMeta });
      continue;
    }
    if (lostKnockout(state, player.id)) {
      if (seenPersons.has(person)) continue;
      seenPersons.add(person);
      result.push({ playerId: player.id, name: player.name, groupId: player.groupId, source: 'eliminated', activeElsewhere: appearsInUnplayed(state, player.id), ...genderMeta });
      continue;
    }
    const sameGroup = player.groupId === injured.groupId;
    const eligibleOther = teamMode ? true : !sameGroup;
    if (!eligibleOther) continue;
    if (seenPersons.has('active:' + person)) continue;
    seenPersons.add('active:' + person);
    result.push({ playerId: player.id, name: player.name, groupId: player.groupId, source: 'other_team', activeElsewhere: true, ...genderMeta });
  }
  // A person listed as eliminated should not also appear as active elsewhere.
  const eliminatedPersons = new Set(result.filter((item) => item.source === 'eliminated').map((item) => personOf(item.playerId)));
  return result.filter((item) => item.source === 'eliminated' || !eliminatedPersons.has(personOf(item.playerId)));
}

/** Unplayed matches in which replacing `injuredId` by `substitutePerson` would duplicate a person. */
export function substitutionConflicts(
  state: TournamentState,
  injuredPlayerId: string,
  substitutePerson: string,
): string[] {
  return state.matches
    .filter((match) => isUnplayed(match) && matchPlayers(match).includes(injuredPlayerId))
    .filter((match) => matchPlayers(match).some((id) => id !== injuredPlayerId && personOf(id) === substitutePerson))
    .map((match) => match.id);
}

/**
 * Substitutes an injured or withdrawn player for all unplayed matches (current round and already
 * generated future/knockout rounds). Scored and voided matches keep their historical players and scores.
 */
export interface SubstitutePlayerOptions {
  /**
   * Organizer override ("Substitute anyway"): skips the multi-group rest rule.
   * It never skips the clash rule (a person on two courts at the same time).
   */
  allowMultiGroupRestOverride?: boolean;
  /**
   * Emergency organizer override ("Allow any gender for this substitution"): relaxes only
   * the gender/category check for this single substitution; never relaxes the clash rule.
   */
  allowAnyGenderOverride?: boolean;
}

export function substitutePlayer(
  state: TournamentState,
  injuredPlayerId: string,
  replacement: SubstituteReplacement,
  options: SubstitutePlayerOptions = {},
): Result<SubstitutePlayerResult> {
  if (state.status !== 'live') {
    return err('INVALID_STATE', 'players can only be substituted during a live tournament');
  }
  const injured = state.players.find((player) => player.id === injuredPlayerId);
  if (!injured) {
    return err('INVALID_PLAYER', 'unknown player ' + injuredPlayerId);
  }
  if (!injured.active) {
    return err('SUBSTITUTION_INVALID', 'inactive players cannot be substituted');
  }

  let name: string;
  let personId: string | null;
  let source: SubstitutionSource;
  let chosen: Player | null = null;
  let substituteGender: PlayerGender | undefined;
  let candidatePool: MixedPool | undefined;
  if (replacement.kind === 'walk_in') {
    if (typeof replacement.name !== 'string' || !isNonEmptyName(replacement.name)) {
      return err('INVALID_PLAYER', 'the substitute needs a non-empty name of at most 80 characters');
    }
    if (replacement.gender !== undefined && !isPlayerGender(replacement.gender)) {
      return err('INVALID_PLAYER', 'invalid gender for substitute');
    }
    name = replacement.name.trim();
    personId = null;
    source = 'walk_in';
    substituteGender = sanitizePlayerGender(replacement.gender);
    candidatePool = replacement.mixedPool;
  } else {
    if (replacement.kind !== 'eliminated' && replacement.kind !== 'other_team') {
      return err('SUBSTITUTION_INVALID', 'unknown replacement source');
    }
    chosen = state.players.find((player) => player.id === replacement.playerId) ?? null;
    if (!chosen) {
      return err('INVALID_PLAYER', 'unknown substitute ' + replacement.playerId);
    }
    if (chosen.id === injured.id || personOf(chosen.id) === personOf(injured.id)) {
      return err('SUBSTITUTION_INVALID', 'a player cannot substitute themselves');
    }
    name = chosen.name;
    personId = personOf(chosen.id);
    source = replacement.kind;
    substituteGender = genderOfPerson(state.players, chosen.id);
    candidatePool = state.mixedPools[chosen.id];
    const candidate = substitutionCandidates(state, injured.id, { allowAnyGenderOverride: true }).find(
      (item) => personOf(item.playerId) === personId && item.source === source,
    );
    if (!candidate) {
      return err('SUBSTITUTION_INVALID', 'this player is not available as a ' + source + ' substitute');
    }
  }

  const genderCompatible = isGenderCompatibleForSubstitution(state, injured, substituteGender, candidatePool);
  if (!genderCompatible && options.allowAnyGenderOverride !== true) {
    return err('GROUP_GENDER_MISMATCH', 'substitute gender does not match the group category');
  }
  const genderOverrideUsed = !genderCompatible && options.allowAnyGenderOverride === true;

  if (isTeamMode(state)) {
    const partner = teamPartnerOf(state, injured);
    if (partner && chosen && (chosen.id === partner || personOf(chosen.id) === personOf(partner))) {
      return err('SUBSTITUTION_INVALID', 'a Team Americano player cannot be substituted by their own partner');
    }
  }

  const substitutePerson = personId ?? '';
  if (chosen) {
    const conflicts = substitutionConflicts(state, injured.id, substitutePerson);
    if (conflicts.length > 0) {
      return err('SUBSTITUTION_CONFLICT', 'the substitute already plays in an unplayed match of the injured player');
    }
  }

  if (chosen && !isTeamMode(state)) {
    const duplicate = state.players.some(
      (player) =>
        player.active &&
        player.id !== injured.id &&
        player.groupId === injured.groupId &&
        personOf(player.id) === substitutePerson,
    );
    if (duplicate) {
      return err('SUBSTITUTION_CONFLICT', 'the substitute is already an active player in this group');
    }
  }

  if (chosen) {
    const replaced = state.matches.filter((match) => isUnplayed(match) && matchPlayers(match).includes(injured.id));
    const block = multiGroupBlockForSubstitution(state, substitutePerson, injured.groupId, replaced);
    if (block && (block.kind === 'busy' || options.allowMultiGroupRestOverride !== true)) {
      return block.kind === 'busy'
        ? err('MULTI_GROUP_PLAYER_BUSY', `multi-group busy: ${block.name}`)
        : err('MULTI_GROUP_PLAYER_REST', `multi-group rest: ${block.name}`);
    }
  }

  const substituteId = nextSubstituteId(state, personId, injured.id);
  if (substituteId === null) {
    return err('SUBSTITUTION_INVALID', 'could not create a valid id for the substitute');
  }
  const round = currentRoundOf(state, injured.groupId);
  const substitute: Player = {
    id: substituteId,
    name,
    groupId: injured.groupId,
    active: true,
    joinedFromRound: Math.max(1, Math.min(injured.joinedFromRound, Math.max(1, round))),
    ...(substituteGender ? { gender: substituteGender } : {}),
  };

  const players: Player[] = [];
  for (const player of state.players) {
    if (player.id === injured.id) {
      players.push({ ...player, active: false });
      players.push(substitute);
    } else {
      players.push(player);
    }
  }

  const replacedMatchIds: string[] = [];
  const swap = (id: string) => (id === injured.id ? substituteId : id);
  const matches = state.matches.map((match) => {
    if (!isUnplayed(match) || !matchPlayers(match).includes(injured.id)) {
      return match;
    }
    replacedMatchIds.push(match.id);
    return {
      ...match,
      teamA: [swap(match.teamA[0]), swap(match.teamA[1])] as [string, string],
      teamB: [swap(match.teamB[0]), swap(match.teamB[1])] as [string, string],
    };
  });

  let mixedPools = state.mixedPools;
  if (isMixedForInjured(state, injured)) {
    const inherited: MixedPool | undefined =
      injured.gender === 'male'
        ? 'A'
        : injured.gender === 'female'
          ? 'B'
          : state.mixedPools[injured.id];
    const pool: MixedPool | undefined = genderOverrideUsed
      ? inherited
      : substituteGender === 'male'
        ? 'A'
        : substituteGender === 'female'
          ? 'B'
          : replacement.kind === 'walk_in' && (replacement.mixedPool === 'A' || replacement.mixedPool === 'B')
            ? replacement.mixedPool
            : inherited;
    if (pool) {
      mixedPools = { ...state.mixedPools, [substituteId]: pool };
    }
  }

  const overlapWarning = chosen !== null && chosen.active && appearsInUnplayed(state, chosen.id);

  const scheduleOverrides = state.scheduleOverrides
    ? state.scheduleOverrides.map((entry) => ({
        ...entry,
        teamA: [swap(entry.teamA[0]), swap(entry.teamA[1])] as [string, string],
        teamB: [swap(entry.teamB[0]), swap(entry.teamB[1])] as [string, string],
      }))
    : undefined;

  return ok({
    state: { ...state, players, matches, mixedPools, ...(scheduleOverrides ? { scheduleOverrides } : {}) },
    injuredPlayerId: injured.id,
    substitutePlayerId: substituteId,
    substituteName: name,
    source,
    replacedMatchIds,
    overlapWarning,
    genderOverrideUsed,
  });
}
