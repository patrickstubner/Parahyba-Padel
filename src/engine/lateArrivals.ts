import { allocateCourts } from './courts.ts';
import { applyScore, generateRound, rebuildUnplayedFinalRound } from './engine.ts';
import { err, ok, type Result } from './errors.ts';
import { finalsStatus } from './finals.ts';
import { matchId } from './ids.ts';
import {
  estimateEffectiveRoundMinutes,
  formatEtaTime,
  parseScheduledEndMs,
  type RoundCompletedAtMap,
} from './scheduleEta.ts';
import { isFixedTeamConfig } from './options.ts';
import { isPlayedMatch, isVoidedMatch } from './scoring.ts';
import { isSubstitutedOut } from './smartAmericano.ts';
import { groupFixedPairing } from './gender.ts';
import { personOf } from './substitutePlayer.ts';
import { introducedClash, personName, stampFinishSequence } from './multiGroup.ts';
import type { Match, Player, TournamentState } from './types.ts';
import { MIN_PLAYERS, OPEN_GROUP_KEY, SUPER8_PLAYER_COUNT } from './types.ts';
import { openCourts } from './validation.ts';

export { isSubstitutedOut } from './smartAmericano.ts';

export interface SetPlayerPresenceResult {
  state: TournamentState;
  /** Player ids whose presence changed (two ids for a fixed Team Americano pair). */
  toggledPlayerIds: string[];
  present: boolean;
  groupId: string | null;
  /** True when the current unplayed round (or unplayed part of it) was recalculated. */
  recalculatedCurrentRound: boolean;
}

export interface MexicanoCatchUpOptions {
  eventDate?: string;
  startTime?: string;
  endTime?: string;
  startedAt?: number | null;
  roundCompletedAt?: RoundCompletedAtMap;
  nowMs?: number;
}

export type MexicanoCatchUpStatus =
  | 'already_caught_up'
  | 'feasible'
  | 'tight_or_after_end'
  | 'unreachable_no_sitouts';

export interface MexicanoCatchUpEstimate {
  playerId: string;
  groupId: string | null;
  playerGames: number;
  maxOtherGames: number;
  gap: number;
  activeCountAfter: number;
  slotsPerRound: number;
  sitOutsPerRound: number;
  roundMinutes: number;
  adaptedPace: boolean;
  roundsToMinusOne: number | null;
  roundsToEven: number | null;
  etaMinusOneMs: number | null;
  etaEvenMs: number | null;
  etaMinusOneTime: string | null;
  etaEvenTime: string | null;
  fitsBeforeEndTimeMinusOne: boolean | null;
  fitsBeforeEndTimeEven: boolean | null;
  status: MexicanoCatchUpStatus;
}

const MS_PER_MINUTE = 60_000;
const MAX_CATCH_UP_HORIZON = 60;

/** Persons scheduled in the given matches (used to exempt them from the rest rule on regeneration). */
function personsOf(matches: readonly Match[]): string[] {
  return [...new Set(matches.flatMap((match) => [...match.teamA, ...match.teamB].map((id) => personOf(id))))];
}

function belongsToGroup(groupId: string | null, targetGroupId: string | null): boolean {
  return groupId === null ? targetGroupId === null : targetGroupId === groupId;
}

function zeroScore(match: Match): boolean {
  return (match.scoreA ?? 0) === 0 && (match.scoreB ?? 0) === 0;
}

function openMatch(match: Match): boolean {
  return !isVoidedMatch(match) && zeroScore(match);
}

function involves(match: Match, ids: ReadonlySet<string>): boolean {
  return [...match.teamA, ...match.teamB].some((id) => ids.has(id));
}

function currentRoundOf(state: TournamentState, groupId: string | null): number {
  return state.groupRounds[groupId ?? OPEN_GROUP_KEY] ?? 0;
}

function currentMatchesOf(state: TournamentState, groupId: string | null): Match[] {
  const round = currentRoundOf(state, groupId);
  return state.matches.filter(
    (match) => belongsToGroup(groupId, match.groupId) && match.roundNumber === round,
  );
}

function isTeamMode(state: TournamentState): boolean {
  return isFixedTeamConfig(state.config);
}

function hasGeneratedKnockout(state: TournamentState, groupId: string | null): boolean {
  return state.matches.some(
    (match) => belongsToGroup(groupId, match.groupId) && match.stage !== undefined,
  );
}

/**
 * Lists players who are temporarily disabled (not yet arrived), strictly excluding
 * permanently substituted-out injured players.
 */
export function temporarilyDisabledPlayers(
  state: TournamentState,
  groupId?: string | null,
): Player[] {
  return state.players.filter((player) => {
    if (player.active || isSubstitutedOut(state, player.id)) {
      return false;
    }
    if (groupId === undefined) return true;
    return belongsToGroup(groupId, player.groupId);
  });
}

function pairIdsForToggle(
  state: TournamentState,
  player: Player,
  groupId: string | null,
  present: boolean,
): string[] {
  if (!isTeamMode(state)) {
    return [player.id];
  }
  const sameStatePool = state.players
    .filter(
      (item) =>
        belongsToGroup(groupId, item.groupId) &&
        !isSubstitutedOut(state, item.id) &&
        item.active === !present,
    )
    .map((item) => item.id);
  const team = groupFixedPairing(state, groupId, sameStatePool).pairs.find((ids) => ids.includes(player.id));
  return team ? [team[0], team[1]] : [player.id];
}


function courtPoolForGroup(state: TournamentState, groupId: string | null): number[] {
  const open = openCourts(state.courts).map((court) => court.number);
  if (state.groups.length === 0 || groupId === null) {
    return open;
  }
  const occupiedByOthers = new Set(
    state.matches
      .filter(
        (match) =>
          !belongsToGroup(groupId, match.groupId) &&
          match.status !== 'done' &&
          !isVoidedMatch(match),
      )
      .map((match) => match.courtNumber),
  );
  return open.filter((court) => !occupiedByOthers.has(court));
}

function refreshCurrentRoundForPresence(
  state: TournamentState,
  groupId: string | null,
  toggledIds: ReadonlySet<string>,
  present: boolean,
): { state: TournamentState; recalculated: boolean } {
  if (state.status === 'completed') {
    return { state, recalculated: false };
  }
  const current = currentMatchesOf(state, groupId);
  if (current.length === 0 || current.some((match) => match.stage !== undefined)) {
    return { state, recalculated: false };
  }
  const open = current.filter(openMatch);
  if (open.length === 0) {
    return { state, recalculated: false };
  }
  const fullyOpen = open.length === current.length;
  // When disabling in a partially-scored round, only recalculate if an open match involves the disabled player(s).
  // When re-enabling, always try to include the arriving player(s) in the unplayed part of the round.
  if (!present && !fullyOpen && !open.some((match) => involves(match, toggledIds))) {
    return { state, recalculated: false };
  }

  const round = currentRoundOf(state, groupId);
  const removed = new Set(open.map((match) => match.id));
  const groupKey = groupId ?? OPEN_GROUP_KEY;
  const rewound: TournamentState = {
    ...state,
    matches: state.matches.filter((match) => !removed.has(match.id)),
    groupRounds: { ...state.groupRounds, [groupKey]: round - 1 },
  };

  if (fullyOpen) {
    const generated = generateRound(rewound, groupId !== null ? { groupId, multiGroupRestExempt: personsOf(open) } : { multiGroupRestExempt: personsOf(open) });
    if (!generated.ok) {
      return { state, recalculated: false };
    }
    return { state: generated.value.state, recalculated: true };
  }

  // Partially-scored round: preserve all scored & voided matches and re-pair free active players on free courts.
  const kept = current.filter((match) => !removed.has(match.id));
  const busyPlayers = new Set(kept.flatMap((match) => [...match.teamA, ...match.teamB]));
  const keptCourts = new Set(kept.map((match) => match.courtNumber));
  // Use the group's configured court pool, not only courts that still have a match.
  // A previous disable can drop an unplayed match and free its court; re-enabling must
  // be able to put that court back into the partially scored round.
  const freeCourts = courtPoolForGroup(state, groupId)
    .filter((court) => !keptCourts.has(court))
    .sort((a, b) => a - b);
  const withoutOpen: TournamentState = {
    ...state,
    matches: state.matches.filter((match) => !removed.has(match.id)),
  };
  if (freeCourts.length === 0) {
    return { state: withoutOpen, recalculated: true };
  }

  const postponed: TournamentState = {
    ...rewound,
    players: rewound.players.map((player) =>
      busyPlayers.has(player.id) && player.joinedFromRound <= round
        ? { ...player, joinedFromRound: round + 1 }
        : player,
    ),
  };
  const freeGenerated = generateRound(
    postponed,
    groupId !== null
      ? { groupId, courtLimit: freeCourts.length, multiGroupRestExempt: personsOf(open) }
      : { courtLimit: freeCourts.length, multiGroupRestExempt: personsOf(open) },
  );
  if (!freeGenerated.ok) {
    return { state: withoutOpen, recalculated: true };
  }

  const joinedBefore = new Map(state.players.map((player) => [player.id, player.joinedFromRound]));
  const freeState = freeGenerated.value.state;
  const existingIds = new Set(withoutOpen.matches.map((match) => match.id));
  const fresh = freeState.matches
    .filter((match) => belongsToGroup(groupId, match.groupId) && match.roundNumber === round)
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
    state: {
      ...freeState,
      players: freeState.players.map((player) => ({
        ...player,
        joinedFromRound: joinedBefore.get(player.id) ?? player.joinedFromRound,
      })),
      matches: [
        ...freeState.matches.filter(
          (match) => !(belongsToGroup(groupId, match.groupId) && match.roundNumber === round),
        ),
        ...kept,
        ...fresh,
      ],
    },
    recalculated: true,
  };
}

function refreshFinalRound(
  before: Match[],
  state: TournamentState,
  groupId: string | null,
): TournamentState {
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
 * Temporarily disables ("Not yet arrived") or re-enables ("Arrived") a player
 * (or fixed pair in Team Americano) during a live tournament.
 *
 * - Never alters or wipes scored or voided matches.
 * - Recalculates unplayed matches in the current round (including Round 1 and partially-scored rounds).
 * - Strictly rejects permanently substituted-out injured players.
 */
export function setPlayerPresence(
  state: TournamentState,
  playerId: string,
  present: boolean,
): Result<SetPlayerPresenceResult> {
  if (state.status === 'completed') {
    return err('INVALID_STATE', 'cannot change player presence in a completed tournament');
  }
  const player = state.players.find((item) => item.id === playerId);
  if (!player) {
    return err('INVALID_PLAYER', 'unknown player ' + playerId);
  }
  if (isSubstitutedOut(state, player.id)) {
    return err('PRESENCE_INVALID', 'permanently substituted players cannot be toggled as late arrivals');
  }
  if (player.active === present) {
    return err('PRESENCE_INVALID', present ? 'player is already active' : 'player is already disabled');
  }

  const groupId = state.groups.length === 0 ? null : player.groupId;
  if (hasGeneratedKnockout(state, groupId)) {
    return err('PRESENCE_FINALS_STARTED', 'cannot change player presence after a final round has been generated');
  }

  const toggledList = pairIdsForToggle(state, player, groupId, present);
  const toggledIds = new Set(toggledList);

  if (!present) {
    const remainingActive = state.players.filter(
      (item) => item.active && belongsToGroup(groupId, item.groupId) && !toggledIds.has(item.id),
    );
    if (remainingActive.length < MIN_PLAYERS) {
      return err(
        'PRESENCE_TOO_FEW_PLAYERS',
        `a group needs at least ${MIN_PLAYERS} active players`,
      );
    }
    if (
      state.config.format === 'mexicano' &&
      state.config.mexicanoOption === 'super8' &&
      remainingActive.length !== SUPER8_PLAYER_COUNT
    ) {
      return err('SUPER8_REQUIRES_EIGHT', 'Super 8 requires exactly 8 active players');
    }
    if (state.config.format === 'americano' && state.config.americanoVariant === 'mixed') {
      let poolA = 0;
      let poolB = 0;
      remainingActive.forEach((item, index) => {
        const tag = state.mixedPools[item.id] ?? (index % 2 === 0 ? 'A' : 'B');
        if (tag === 'A') poolA += 1;
        else poolB += 1;
      });
      if (poolA < 2 || poolB < 2) {
        return err(
          'PRESENCE_TOO_FEW_PLAYERS',
          'mixed americano requires at least 2 active players in each pool',
        );
      }
    }
  } else {
    const toggledPersons = new Set(toggledList.map((id) => personOf(id)));
    const duplicate = state.players.some(
      (item) =>
        item.active &&
        belongsToGroup(groupId, item.groupId) &&
        !toggledIds.has(item.id) &&
        toggledPersons.has(personOf(item.id)),
    );
    if (duplicate) {
      return err('PRESENCE_INVALID', 'this person is already active in this group');
    }
  }

  const currentRound = currentRoundOf(state, groupId);
  const currentBefore = currentMatchesOf(state, groupId);
  const inFinals = finalsStatus(state, groupId).inFinals;
  const targetJoinedRound = Math.max(1, currentRound);

  let next: TournamentState = {
    ...state,
    players: state.players.map((item) => {
      if (!toggledIds.has(item.id)) return item;
      return {
        ...item,
        active: present,
        joinedFromRound: present ? Math.min(item.joinedFromRound, targetJoinedRound) : item.joinedFromRound,
      };
    }),
  };

  let recalculatedCurrentRound = false;
  if (!inFinals) {
    const refreshed = refreshCurrentRoundForPresence(next, groupId, toggledIds, present);
    next = refreshed.state;
    recalculatedCurrentRound = refreshed.recalculated;
  } else {
    next = refreshFinalRound(currentBefore, next, groupId);
  }

  const clash = introducedClash(state, next);
  if (clash) {
    return err('MULTI_GROUP_PLAYER_BUSY', `multi-group busy: ${personName(next, clash)}`);
  }
  if (!inFinals && next.scheduleOverrides && next.scheduleOverrides.length > 0) {
    const grouped = next.groups.length > 0;
    const keptOverrides = grouped
      ? next.scheduleOverrides.filter((entry) => entry.groupId !== groupId)
      : [];
    next = {
      ...next,
      scheduleOverrides: keptOverrides.length > 0 ? keptOverrides : undefined,
    };
  }
  next = { ...next, matches: stampFinishSequence(state.matches, next.matches) };
  return ok({
    state: next,
    toggledPlayerIds: toggledList,
    present,
    groupId,
    recalculatedCurrentRound,
  });
}

function courtsForGroupAfterReturn(state: TournamentState, groupId: string | null): number {
  const available = openCourts(state.courts).length;
  if (available < 1) {
    return 0;
  }
  if (state.groups.length === 0 || groupId === null) {
    return available;
  }
  const sizes = state.groups.map((group) => {
    const activeCount = state.players.filter((p) => p.active && p.groupId === group.id).length;
    return group.id === groupId ? activeCount + 1 : activeCount;
  });
  const groupIdx = state.groups.findIndex((group) => group.id === groupId);
  if (groupIdx < 0) {
    return available;
  }
  const shares = allocateCourts(sizes, available);
  return Math.max(1, shares[groupIdx] ?? 1);
}


function gamesPlayedInGroup(state: TournamentState, groupId: string | null, playerId: string): number {
  let games = 0;
  for (const match of state.matches) {
    if (!belongsToGroup(groupId, match.groupId) || !isPlayedMatch(match)) continue;
    if ([...match.teamA, ...match.teamB].includes(playerId)) games += 1;
  }
  return games;
}

function catchUpGap(
  state: TournamentState,
  groupId: string | null,
  playerId: string,
): { playerGames: number; maxOtherGames: number } {
  const playerGames = gamesPlayedInGroup(state, groupId, playerId);
  const others = state.players.filter(
    (item) => item.active && item.id !== playerId && belongsToGroup(groupId, item.groupId),
  );
  const maxOtherGames = others.reduce((max, item) => Math.max(max, gamesPlayedInGroup(state, groupId, item.id)), 0);
  return { playerGames, maxOtherGames };
}

function simulatedWinningScore(state: TournamentState): [number, number] {
  const counts = new Map<string, { scoreA: number; scoreB: number; count: number }>();
  for (const match of state.matches) {
    if (!isPlayedMatch(match) || match.scoreA === null || match.scoreB === null) continue;
    const hi = Math.max(match.scoreA, match.scoreB);
    const lo = Math.min(match.scoreA, match.scoreB);
    if (hi === lo) continue;
    const key = hi + ':' + lo;
    const prev = counts.get(key);
    counts.set(key, { scoreA: hi, scoreB: lo, count: (prev?.count ?? 0) + 1 });
  }
  let best: { scoreA: number; scoreB: number; count: number } | null = null;
  for (const item of counts.values()) {
    if (!best || item.count > best.count) best = item;
  }
  if (best) return [best.scoreA, best.scoreB];
  const target = Math.max(1, state.config.targetValue);
  if (state.config.scoreMode === 'total' && target >= 2) {
    return [target - 1, 1];
  }
  return [target, 0];
}

function scoreOpenMatchesOfRound(state: TournamentState, groupId: string | null): TournamentState {
  const round = currentRoundOf(state, groupId);
  const [scoreA, scoreB] = simulatedWinningScore(state);
  let next = state;
  const open = next.matches.filter(
    (match) =>
      belongsToGroup(groupId, match.groupId) &&
      match.roundNumber === round &&
      openMatch(match),
  );
  for (const match of open) {
    const scored = applyScore(next, match.id, scoreA, scoreB);
    if (scored.ok) next = scored.value;
  }
  return next;
}

function activateForSimulation(state: TournamentState, playerId: string): TournamentState {
  const enabled = setPlayerPresence(state, playerId, true);
  if (enabled.ok) return enabled.value.state;
  const player = state.players.find((item) => item.id === playerId);
  if (!player) return state;
  const groupId = state.groups.length === 0 ? null : player.groupId;
  const round = Math.max(1, currentRoundOf(state, groupId));
  return {
    ...state,
    players: state.players.map((item) =>
      item.id === playerId ? { ...item, active: true, joinedFromRound: Math.min(item.joinedFromRound, round) } : item,
    ),
  };
}

/**
 * Plays the tournament forward with the real Mexicano generator, assuming the late player
 * is activated now. Future matches are scored with a deterministic team-A win so the
 * variant's own selection and tie-break rules (ranked standings, court-priority winners)
 * decide who sits out.
 */
function simulateMexicanoCatchUp(
  state: TournamentState,
  playerId: string,
  groupId: string | null,
): { roundsToMinusOne: number | null; roundsToEven: number | null } {
  let sim = activateForSimulation(state, playerId);
  let roundsToMinusOne: number | null = null;
  let roundsToEven: number | null = null;

  const record = (playedRounds: number) => {
    const { playerGames, maxOtherGames } = catchUpGap(sim, groupId, playerId);
    if (roundsToMinusOne === null && playerGames >= maxOtherGames - 1) roundsToMinusOne = playedRounds;
    if (roundsToEven === null && playerGames >= maxOtherGames) roundsToEven = playedRounds;
  };

  record(0);
  let playedRounds = 0;
  let guard = 0;
  while ((roundsToMinusOne === null || roundsToEven === null) && playedRounds < MAX_CATCH_UP_HORIZON && guard < MAX_CATCH_UP_HORIZON * 3) {
    guard += 1;
    const round = currentRoundOf(sim, groupId);
    const current = sim.matches.filter(
      (match) => belongsToGroup(groupId, match.groupId) && match.roundNumber === round,
    );
    const open = current.filter(openMatch);
    if (current.length === 0 || open.length === 0) {
      const generated = generateRound(sim, groupId !== null ? { groupId } : {});
      if (!generated.ok) break;
      sim = generated.value.state;
      continue;
    }
    sim = scoreOpenMatchesOfRound(sim, groupId);
    playedRounds += 1;
    record(playedRounds);
  }
  return { roundsToMinusOne, roundsToEven };
}

/**
 * Continuously computes exact Mexicano catch-up rounds, approximate wall-clock times,
 * and feasibility vs endTime for a temporarily disabled player BEFORE re-enabling them.
 *
 * Returns null if the tournament is not Mexicano, is completed, or the player is active / substituted-out.
 */
export function estimateMexicanoCatchUp(
  state: TournamentState,
  playerId: string,
  options: MexicanoCatchUpOptions = {},
): MexicanoCatchUpEstimate | null {
  if (state.config.format !== 'mexicano' || state.status === 'completed') {
    return null;
  }
  const player = state.players.find((item) => item.id === playerId);
  if (!player || player.active || isSubstitutedOut(state, player.id)) {
    return null;
  }

  const groupId = state.groups.length === 0 ? null : player.groupId;
  const activeOthers = state.players.filter(
    (item) => item.active && belongsToGroup(groupId, item.groupId),
  );

  const gamesMap = new Map<string, number>();
  gamesMap.set(player.id, 0);
  for (const other of activeOthers) {
    gamesMap.set(other.id, 0);
  }

  for (const match of state.matches) {
    if (!belongsToGroup(groupId, match.groupId) || !isPlayedMatch(match)) {
      continue;
    }
    for (const id of [...match.teamA, ...match.teamB]) {
      if (gamesMap.has(id)) {
        gamesMap.set(id, (gamesMap.get(id) ?? 0) + 1);
      }
    }
  }

  const playerGames = gamesMap.get(player.id) ?? 0;
  const otherCounts = activeOthers.map((other) => gamesMap.get(other.id) ?? 0);
  const maxOtherGames = otherCounts.length > 0 ? Math.max(...otherCounts) : 0;
  const gap = Math.max(0, maxOtherGames - playerGames);

  const activeCountAfter = activeOthers.length + 1;
  const groupCourts = courtsForGroupAfterReturn(state, groupId);
  const slotsPerRound = Math.floor(Math.min(activeCountAfter, groupCourts * 4) / 4) * 4;
  const sitOutsPerRound = Math.max(0, activeCountAfter - slotsPerRound);

  const simulated = simulateMexicanoCatchUp(state, player.id, groupId);
  const roundsToMinusOne = simulated.roundsToMinusOne;
  const roundsToEven = simulated.roundsToEven;

  const nowMs =
    typeof options.nowMs === 'number' && Number.isFinite(options.nowMs) ? options.nowMs : Date.now();
  const pace = estimateEffectiveRoundMinutes({
    config: state.config,
    groupId,
    eventDate: options.eventDate,
    startTime: options.startTime,
    startedAt: options.startedAt,
    roundCompletedAt: options.roundCompletedAt,
  });
  const roundMs = pace.roundMinutes * MS_PER_MINUTE;

  // Estimate remaining time of an already-started, partially-scored current round.
  const currentRound = currentRoundOf(state, groupId);
  const currentMatches = currentMatchesOf(state, groupId);
  const openCount = currentMatches.filter(openMatch).length;
  const isPartiallyScored = openCount > 0 && openCount < currentMatches.length;
  let remainingCurrentRoundMs = 0;
  if (isPartiallyScored) {
    let expectedCurrentEnd: number | null = null;
    if (pace.lastCompleted !== null && currentRound > pace.lastCompleted[0]) {
      expectedCurrentEnd = pace.lastCompleted[1] + roundMs;
    } else if (pace.startAnchorMs !== null && currentRound >= 1) {
      expectedCurrentEnd = pace.startAnchorMs + currentRound * roundMs;
    }
    if (expectedCurrentEnd !== null) {
      remainingCurrentRoundMs = Math.max(0, Math.min(roundMs, expectedCurrentEnd - nowMs));
    }
  }

  const etaFor = (rounds: number | null): number | null => {
    if (rounds === null) return null;
    if (rounds === 0) return nowMs;
    return nowMs + remainingCurrentRoundMs + rounds * roundMs;
  };

  const etaMinusOneMs = etaFor(roundsToMinusOne);
  const etaEvenMs = etaFor(roundsToEven);
  const etaMinusOneTime = etaMinusOneMs !== null ? formatEtaTime(etaMinusOneMs) : null;
  const etaEvenTime = etaEvenMs !== null ? formatEtaTime(etaEvenMs) : null;

  const endMs = parseScheduledEndMs(options.eventDate, options.endTime, options.startTime, nowMs);
  const fitsBeforeEndTimeMinusOne =
    endMs !== null && etaMinusOneMs !== null ? etaMinusOneMs <= endMs : null;
  const fitsBeforeEndTimeEven =
    endMs !== null && etaEvenMs !== null ? etaEvenMs <= endMs : null;

  let status: MexicanoCatchUpStatus;
  if (gap === 0) {
    status = 'already_caught_up';
  } else if (roundsToMinusOne === null) {
    status = 'unreachable_no_sitouts';
  } else if (fitsBeforeEndTimeMinusOne === false) {
    status = 'tight_or_after_end';
  } else if (roundsToMinusOne === 0 && fitsBeforeEndTimeEven === false) {
    status = 'tight_or_after_end';
  } else if (roundsToMinusOne === 0 && roundsToEven === null) {
    status = 'already_caught_up';
  } else {
    status = 'feasible';
  }

  return {
    playerId: player.id,
    groupId,
    playerGames,
    maxOtherGames,
    gap,
    activeCountAfter,
    slotsPerRound,
    sitOutsPerRound,
    roundMinutes: pace.roundMinutes,
    adaptedPace: pace.adapted,
    roundsToMinusOne,
    roundsToEven,
    etaMinusOneMs,
    etaEvenMs,
    etaMinusOneTime,
    etaEvenTime,
    fitsBeforeEndTimeMinusOne,
    fitsBeforeEndTimeEven,
    status,
  };
}
