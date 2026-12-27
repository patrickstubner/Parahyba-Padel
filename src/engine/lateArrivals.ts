import { allocateCourts } from './courts.ts';
import { generateRound, rebuildUnplayedFinalRound } from './engine.ts';
import { err, ok, type Result } from './errors.ts';
import { finalsStatus } from './finals.ts';
import { matchId } from './ids.ts';
import {
  estimateEffectiveRoundMinutes,
  formatEtaTime,
  parseScheduledEndMs,
  type RoundCompletedAtMap,
} from './scheduleEta.ts';
import { isPlayedMatch, isVoidedMatch } from './scoring.ts';
import { isSubstitutedOut } from './smartAmericano.ts';
import { fixedTeamsOf } from './standings.ts';
import { personOf } from './substitutePlayer.ts';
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
  return state.config.format === 'americano' && state.config.americanoVariant === 'team';
}

function hasScoredKnockout(state: TournamentState, groupId: string | null): boolean {
  return state.matches.some(
    (match) => belongsToGroup(groupId, match.groupId) && match.stage !== undefined && isPlayedMatch(match),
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
  const team = fixedTeamsOf(sameStatePool).find((ids) => ids.includes(player.id));
  return team ? [team[0], team[1]] : [player.id];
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
    const generated = generateRound(rewound, groupId !== null ? { groupId } : {});
    if (!generated.ok) {
      return { state, recalculated: false };
    }
    return { state: generated.value.state, recalculated: true };
  }

  // Partially-scored round: preserve all scored & voided matches and re-pair free active players on free courts.
  const kept = current.filter((match) => !removed.has(match.id));
  const busyPlayers = new Set(kept.flatMap((match) => [...match.teamA, ...match.teamB]));
  const keptCourts = new Set(kept.map((match) => match.courtNumber));
  const freeCourts = [...new Set(current.map((match) => match.courtNumber))]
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
      ? { groupId, courtLimit: freeCourts.length }
      : { courtLimit: freeCourts.length },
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
  if (hasScoredKnockout(state, groupId)) {
    return err('PRESENCE_FINALS_STARTED', 'cannot change player presence after final rounds have started');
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

  let roundsToMinusOne: number | null = playerGames >= maxOtherGames - 1 ? 0 : null;
  let roundsToEven: number | null = playerGames >= maxOtherGames ? 0 : null;

  if ((roundsToMinusOne === null || roundsToEven === null) && slotsPerRound >= 4 && sitOutsPerRound > 0) {
    const simPlayers: Array<{ isReturning: boolean; games: number }> = [
      { isReturning: true, games: playerGames },
      ...otherCounts.map((games) => ({ isReturning: false, games })),
    ];

    for (let r = 1; r <= MAX_CATCH_UP_HORIZON; r += 1) {
      // Mexicano prioritizes players with the fewest games played; break ties in favor of the returning player.
      simPlayers.sort((a, b) => a.games - b.games || (a.isReturning === b.isReturning ? 0 : a.isReturning ? -1 : 1));
      for (let i = 0; i < slotsPerRound && i < simPlayers.length; i += 1) {
        simPlayers[i]!.games += 1;
      }
      let curRet = 0;
      let curMaxOther = 0;
      for (const sim of simPlayers) {
        if (sim.isReturning) curRet = sim.games;
        else if (sim.games > curMaxOther) curMaxOther = sim.games;
      }
      if (roundsToMinusOne === null && curRet >= curMaxOther - 1) {
        roundsToMinusOne = r;
      }
      if (roundsToEven === null && curRet >= curMaxOther) {
        roundsToEven = r;
      }
      if (roundsToMinusOne !== null && roundsToEven !== null) {
        break;
      }
    }
  }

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
