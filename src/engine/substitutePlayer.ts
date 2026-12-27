import { err, ok, type Result } from './errors.ts';
import { isNonEmptyName } from './ids.ts';
import { isDecidedKnockoutMatch, loserOf } from './finals.ts';
import { fixedTeamsOf } from './standings.ts';
import { isVoidedMatch } from './scoring.ts';
import type { Match, MixedPool, Player, TournamentState } from './types.ts';
import { OPEN_GROUP_KEY } from './types.ts';

export type SubstitutionSource = 'walk_in' | 'eliminated' | 'other_team';

export type SubstituteReplacement =
  | { kind: 'walk_in'; name: string; mixedPool?: MixedPool }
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
}

export interface SubstitutionCandidate {
  playerId: string;
  name: string;
  groupId: string | null;
  source: 'eliminated' | 'other_team';
  /** True when the candidate is still active elsewhere (overlap possible). */
  activeElsewhere: boolean;
}

/**
 * Substitute records get ids of the form `sub-<n>--<personId>--<replacedId>`:
 * - `personId` identifies the real person (the chosen existing player, or the record itself for a walk-in),
 * - `replacedId` is the player record this substitute replaced.
 * Encoding the lineage in the id keeps team continuity and person identity available even when a
 * spectator client receives only the persisted player columns (id, name, group, active, joined round).
 */
const SUBSTITUTE_ID = /^sub-(\d+)--([A-Za-z0-9_-]+?)--([A-Za-z0-9_-]+)$/;

interface SubstituteIdParts {
  personId: string;
  replacedId: string;
}

function parseSubstituteId(id: string): SubstituteIdParts | null {
  const match = SUBSTITUTE_ID.exec(id);
  if (!match || !match[2] || !match[3]) {
    return null;
  }
  return { personId: match[2], replacedId: match[3] };
}

function nextSubstituteId(state: TournamentState, personId: string | null, replacedId: string): string {
  const used = new Set(state.players.map((player) => player.id));
  let index = 1;
  for (;;) {
    const person = personId ?? 'sub-' + index;
    const candidate = 'sub-' + index + '--' + person + '--' + replacedId;
    if (!used.has(candidate) && candidate.length <= 64 && SUBSTITUTE_ID.test(candidate)) {
      return candidate;
    }
    index += 1;
  }
}

/** Real person behind a player record (follows alias records created for substitutions). */
export function personOf(playerId: string): string {
  const parts = parseSubstituteId(playerId);
  return parts ? parts.personId : playerId;
}

/** Map from replaced player record id to the record that replaced it. */
function replacementMap(state: TournamentState): Map<string, string> {
  const map = new Map<string, string>();
  for (const player of state.players) {
    const parts = parseSubstituteId(player.id);
    if (parts) {
      map.set(parts.replacedId, player.id);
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
  return state.config.format === 'americano' && state.config.americanoVariant === 'team';
}

function isMixed(state: TournamentState): boolean {
  return state.config.format === 'americano' && state.config.americanoVariant === 'mixed';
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
  const team = fixedTeamsOf(active).find((ids) => ids.includes(player.id));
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
export function substitutionCandidates(state: TournamentState, injuredPlayerId: string): SubstitutionCandidate[] {
  const injured = state.players.find((player) => player.id === injuredPlayerId);
  if (!injured) return [];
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
    if (!player.active) {
      if (seenPersons.has(person)) continue;
      seenPersons.add(person);
      result.push({ playerId: player.id, name: player.name, groupId: player.groupId, source: 'eliminated', activeElsewhere: false });
      continue;
    }
    if (lostKnockout(state, player.id)) {
      if (seenPersons.has(person)) continue;
      seenPersons.add(person);
      result.push({ playerId: player.id, name: player.name, groupId: player.groupId, source: 'eliminated', activeElsewhere: appearsInUnplayed(state, player.id) });
      continue;
    }
    const sameGroup = player.groupId === injured.groupId;
    const eligibleOther = teamMode ? true : !sameGroup;
    if (!eligibleOther) continue;
    if (seenPersons.has('active:' + person)) continue;
    seenPersons.add('active:' + person);
    result.push({ playerId: player.id, name: player.name, groupId: player.groupId, source: 'other_team', activeElsewhere: true });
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
export function substitutePlayer(
  state: TournamentState,
  injuredPlayerId: string,
  replacement: SubstituteReplacement,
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
  if (replacement.kind === 'walk_in') {
    if (typeof replacement.name !== 'string' || !isNonEmptyName(replacement.name)) {
      return err('INVALID_PLAYER', 'the substitute needs a non-empty name of at most 80 characters');
    }
    name = replacement.name.trim();
    personId = null;
    source = 'walk_in';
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
    const candidate = substitutionCandidates(state, injured.id).find(
      (item) => personOf(item.playerId) === personId && item.source === source,
    );
    if (!candidate) {
      return err('SUBSTITUTION_INVALID', 'this player is not available as a ' + source + ' substitute');
    }
  }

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

  const substituteId = nextSubstituteId(state, personId, injured.id);
  const round = currentRoundOf(state, injured.groupId);
  const substitute: Player = {
    id: substituteId,
    name,
    groupId: injured.groupId,
    active: true,
    joinedFromRound: Math.max(1, Math.min(injured.joinedFromRound, Math.max(1, round))),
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
  if (isMixed(state)) {
    const inherited = state.mixedPools[injured.id];
    const pool: MixedPool | undefined =
      replacement.kind === 'walk_in' && (replacement.mixedPool === 'A' || replacement.mixedPool === 'B')
        ? replacement.mixedPool
        : inherited;
    if (pool) {
      mixedPools = { ...state.mixedPools, [substituteId]: pool };
    }
  }

  const overlapWarning = chosen !== null && chosen.active && appearsInUnplayed(state, chosen.id);

  return ok({
    state: { ...state, players, matches, mixedPools },
    injuredPlayerId: injured.id,
    substitutePlayerId: substituteId,
    substituteName: name,
    source,
    replacedMatchIds,
    overlapWarning,
  });
}
