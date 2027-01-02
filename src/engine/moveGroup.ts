import { generateRound, rebuildUnplayedFinalRound, voidMatch } from './engine.ts';
import { matchId } from './ids.ts';
import { finalsStatus } from './finals.ts';
import { groupCategoryOf, isPersonAllowedInGroup } from './gender.ts';
import { err, ok, type Result } from './errors.ts';
import { isFixedTeamConfig } from './options.ts';
import { isPlayedMatch, isVoidedMatch } from './scoring.ts';
import { groupFixedPairing } from './gender.ts';
import { personOf } from './substitutePlayer.ts';
import { introducedClash, personName, stampFinishSequence } from './multiGroup.ts';
import type { Match, Player, TournamentState } from './types.ts';
import { MIN_PLAYERS } from './types.ts';

export interface MovePlayerOptions {
  /** Also void the moved player/team's already played matches in the source group. */
  voidSourceMatches?: boolean;
}

export interface MovePlayerResult {
  state: TournamentState;
  /** Player ids that changed group (two ids for a fixed Team Americano pair). */
  movedPlayerIds: string[];
  sourceGroupId: string;
  targetGroupId: string;
  voidedMatchIds: string[];
}

function zero(match: Match): boolean {
  return (match.scoreA ?? 0) === 0 && (match.scoreB ?? 0) === 0;
}

function openMatch(match: Match): boolean {
  return !isVoidedMatch(match) && zero(match);
}

function involves(match: Match, ids: ReadonlySet<string>): boolean {
  return [...match.teamA, ...match.teamB].some((id) => ids.has(id));
}

/** Persons scheduled in the given matches (used to exempt them from the rest rule on regeneration). */
function personsOf(matches: readonly Match[]): string[] {
  return [...new Set(matches.flatMap((match) => [...match.teamA, ...match.teamB].map((id) => personOf(id))))];
}

function currentRoundOf(state: TournamentState, groupId: string): number {
  return state.groupRounds[groupId] ?? 0;
}

function currentMatchesOf(state: TournamentState, groupId: string): Match[] {
  const round = currentRoundOf(state, groupId);
  return state.matches.filter((match) => match.groupId === groupId && match.roundNumber === round);
}

function activeInGroup(players: readonly Player[], groupId: string): Player[] {
  return players.filter((player) => player.active && player.groupId === groupId);
}

function hasScoredKnockout(state: TournamentState, groupId: string): boolean {
  return state.matches.some((match) => match.groupId === groupId && match.stage !== undefined && isPlayedMatch(match));
}

/**
 * Regenerates the unplayed part of the current group-phase round of groupId after a roster change.
 * - Fully unplayed round: regenerated as a whole.
 * - Partly played round that still has an unplayed match with one of movedIds: only the unplayed
 *   matches are replaced, keeping every scored or voided match of that round.
 */
function refreshCurrentRound(state: TournamentState, groupId: string, movedIds: ReadonlySet<string>): TournamentState {
  if (state.status === 'completed') {
    return state;
  }
  const current = currentMatchesOf(state, groupId);
  if (current.length === 0 || current.some((match) => match.stage !== undefined)) {
    return state;
  }
  const open = current.filter(openMatch);
  if (open.length === 0) {
    return state;
  }
  const fullyOpen = open.length === current.length;
  if (!fullyOpen && !open.some((match) => involves(match, movedIds))) {
    return state;
  }
  const round = currentRoundOf(state, groupId);
  const removed = new Set(open.map((match) => match.id));
  const rewound: TournamentState = {
    ...state,
    matches: state.matches.filter((match) => !removed.has(match.id)),
    groupRounds: { ...state.groupRounds, [groupId]: round - 1 },
  };
  const generated = generateRound(rewound, { groupId, multiGroupRestExempt: personsOf(open) });
  if (!generated.ok) {
    return state;
  }
  const regenerated = generated.value.state;
  if (fullyOpen) {
    return regenerated;
  }
  const kept = current.filter((match) => !removed.has(match.id));
  const busyPlayers = new Set(kept.flatMap((match) => [...match.teamA, ...match.teamB]));
  const keptCourts = new Set(kept.map((match) => match.courtNumber));
  // Courts of this group in this round that are not held by a kept match.
  const freeCourts = [...new Set(current.map((match) => match.courtNumber))]
    .filter((court) => !keptCourts.has(court))
    .sort((a, b) => a - b);
  const withoutOpen: TournamentState = {
    ...state,
    matches: state.matches.filter((match) => !removed.has(match.id)),
  };
  if (freeCourts.length === 0) {
    return withoutOpen;
  }

  // Plan the round for the free players only: players of kept matches are postponed for this
  // single generation so the planners never pair them again.
  const postponed: TournamentState = {
    ...rewound,
    players: rewound.players.map((player) =>
      busyPlayers.has(player.id) && player.joinedFromRound <= round
        ? { ...player, joinedFromRound: round + 1 }
        : player,
    ),
  };
  const freeGenerated = generateRound(postponed, { groupId, courtLimit: freeCourts.length, multiGroupRestExempt: personsOf(open) });
  if (!freeGenerated.ok) {
    // Fewer than four free players (or no usable court): the open matches are simply removed.
    return withoutOpen;
  }
  const joinedBefore = new Map(state.players.map((player) => [player.id, player.joinedFromRound]));
  const freeState = freeGenerated.value.state;
  const existingIds = new Set(withoutOpen.matches.map((match) => match.id));
  const fresh = freeState.matches
    .filter((match) => match.groupId === groupId && match.roundNumber === round)
    .filter((match) => !involves(match, busyPlayers))
    .slice(0, freeCourts.length)
    .map((match, index) => {
      const courtNumber = freeCourts[index] ?? match.courtNumber;
      let id = matchId(groupId, round, courtNumber);
      let suffix = 1;
      while (existingIds.has(id)) {
        suffix += 1;
        id = matchId(groupId, round, courtNumber) + '-r' + suffix;
      }
      existingIds.add(id);
      return { ...match, id, courtNumber };
    });
  return {
    ...freeState,
    players: freeState.players.map((player) => ({
      ...player,
      joinedFromRound: joinedBefore.get(player.id) ?? player.joinedFromRound,
    })),
    matches: [
      ...freeState.matches.filter((match) => !(match.groupId === groupId && match.roundNumber === round)),
      ...kept,
      ...fresh,
    ],
  };
}

/** Rebuilds an unplayed first final round, unless the roster change turned that round back into a group round. */
function refreshFinalRound(before: Match[], state: TournamentState, groupId: string): TournamentState {
  if (!before.some((match) => match.stage !== undefined)) {
    return state;
  }
  const rebuilt = rebuildUnplayedFinalRound(state, groupId);
  const after = currentMatchesOf(rebuilt, groupId);
  if (after.length === 0 || !after.some((match) => match.stage !== undefined)) {
    return state;
  }
  return rebuilt;
}

/**
 * Moves a player (or the whole fixed pair in Team Americano) to another group during a live tournament.
 * Played matches are preserved; unplayed current rounds of both groups and unplayed first final rounds
 * are regenerated with the updated rosters.
 */
export function movePlayerToGroup(
  state: TournamentState,
  playerId: string,
  targetGroupId: string,
  options: MovePlayerOptions = {},
): Result<MovePlayerResult> {
  if (state.groups.length < 2) {
    return err('GROUP_MOVE_INVALID', 'moving between groups requires a tournament with at least two groups');
  }
  if (state.status === 'completed') {
    return err('INVALID_STATE', 'cannot move players in a completed tournament');
  }
  const player = state.players.find((item) => item.id === playerId);
  if (!player) {
    return err('INVALID_PLAYER', 'unknown player ' + playerId);
  }
  if (!player.active) {
    return err('GROUP_MOVE_INVALID', 'inactive players cannot be moved between groups');
  }
  const sourceGroupId = player.groupId;
  if (sourceGroupId === null || !state.groups.some((group) => group.id === sourceGroupId)) {
    return err('GROUP_MOVE_INVALID', 'player does not belong to a group');
  }
  if (!state.groups.some((group) => group.id === targetGroupId)) {
    return err('INVALID_GROUP', 'unknown target group ' + targetGroupId);
  }
  if (targetGroupId === sourceGroupId) {
    return err('GROUP_MOVE_INVALID', 'player is already in this group');
  }

  const teamMode = isFixedTeamConfig(state.config);
  let moved: Player[] = [player];
  if (teamMode) {
    const teams = groupFixedPairing(state, sourceGroupId, activeInGroup(state.players, sourceGroupId).map((item) => item.id)).pairs;
    const team = teams.find((ids) => ids.includes(playerId));
    if (!team) {
      return err('GROUP_MOVE_INVALID', 'only active players of a fixed team can be moved in Team Americano');
    }
    moved = team
      .map((id) => state.players.find((item) => item.id === id))
      .filter((item): item is Player => item !== undefined);
  }
  const movedIds = new Set(moved.map((item) => item.id));
  const targetCategory = groupCategoryOf(state.groups, targetGroupId);
  if (moved.some((item) => !isPersonAllowedInGroup(state.players, item.id, targetCategory))) {
    return err('GROUP_GENDER_MISMATCH', 'player gender is not allowed in the target group');
  }

  // The same real person must never be active twice in one group (substitution aliases).
  const movedPersons = new Set(moved.map((item) => personOf(item.id)));
  const targetHasSamePerson = state.players.some(
    (item) => item.active && item.groupId === targetGroupId && !movedIds.has(item.id) && movedPersons.has(personOf(item.id)),
  );
  if (targetHasSamePerson) {
    return err('GROUP_MOVE_INVALID', 'the target group already has this person as an active player');
  }

  if (hasScoredKnockout(state, sourceGroupId) || hasScoredKnockout(state, targetGroupId)) {
    return err('GROUP_MOVE_FINALS_STARTED', 'players cannot move between groups once final-round matches have results');
  }

  const sourceActiveAfter = activeInGroup(state.players, sourceGroupId).filter((item) => !movedIds.has(item.id)).length;
  if (sourceActiveAfter < MIN_PLAYERS) {
    return err('GROUP_MOVE_TOO_FEW_PLAYERS', 'the source group would have fewer than ' + MIN_PLAYERS + ' active players');
  }

  let next = state;
  const voidedMatchIds: string[] = [];
  if (options.voidSourceMatches === true) {
    const candidates = state.matches.filter(
      (match) =>
        match.groupId === sourceGroupId &&
        match.stage === undefined &&
        !isVoidedMatch(match) &&
        isPlayedMatch(match) &&
        involves(match, movedIds),
    );
    for (const match of candidates) {
      const voided = voidMatch(next, match.id);
      if (!voided.ok) {
        return voided;
      }
      next = voided.value;
      voidedMatchIds.push(match.id);
    }
  }

  const targetRound = currentRoundOf(next, targetGroupId);
  const targetCurrent = currentMatchesOf(next, targetGroupId);
  const targetFinals = finalsStatus(next, targetGroupId).inFinals;
  const targetOpen =
    targetCurrent.length === 0 ||
    targetCurrent.every(openMatch) ||
    targetCurrent.some((match) => openMatch(match) && involves(match, movedIds));
  const joinedFromRound =
    targetFinals || targetOpen ? Math.max(1, targetRound) : Math.max(1, targetRound + 1);

  const movedPlayers = moved.map((item) => ({
    ...item,
    groupId: targetGroupId,
    joinedFromRound: Math.min(item.joinedFromRound, joinedFromRound),
  }));
  const remaining = next.players.filter((item) => !movedIds.has(item.id));
  let insertAt = -1;
  remaining.forEach((item, index) => {
    if (item.groupId === targetGroupId) insertAt = index;
  });
  const players =
    insertAt < 0
      ? [...remaining, ...movedPlayers]
      : [...remaining.slice(0, insertAt + 1), ...movedPlayers, ...remaining.slice(insertAt + 1)];
  next = { ...next, players };

  const sourceBefore = currentMatchesOf(state, sourceGroupId);
  const targetBefore = currentMatchesOf(state, targetGroupId);

  next = refreshCurrentRound(next, sourceGroupId, movedIds);
  if (!targetFinals) {
    next = refreshCurrentRound(next, targetGroupId, movedIds);
  }
  next = refreshFinalRound(sourceBefore, next, sourceGroupId);
  next = refreshFinalRound(targetBefore, next, targetGroupId);

  const clash = introducedClash(state, next);
  if (clash) {
    return err('MULTI_GROUP_PLAYER_BUSY', `multi-group busy: ${personName(next, clash)}`);
  }
  if (next.scheduleOverrides && next.scheduleOverrides.length > 0) {
    const keptOverrides = next.scheduleOverrides.filter(
      (entry) => entry.groupId !== sourceGroupId && entry.groupId !== targetGroupId,
    );
    next = {
      ...next,
      scheduleOverrides: keptOverrides.length > 0 ? keptOverrides : undefined,
    };
  }
  next = { ...next, matches: stampFinishSequence(state.matches, next.matches) };
  return ok({ state: next, movedPlayerIds: [...movedIds], sourceGroupId, targetGroupId, voidedMatchIds });
}
