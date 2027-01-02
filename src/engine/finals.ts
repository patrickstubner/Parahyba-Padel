import { planIndividualAmericano, planMixedAmericano, planTeamAmericano, teamAmericanoMeta } from './americano.ts';
import { planSmartAmericanoRound } from './smartAmericano.ts';
import { assignRankedCourts, priorityOrder } from './courts.ts';
import { isPlayedMatch } from './scoring.ts';
import { computeGroupStandings, computeGroupTeamStandings } from './standings.ts';
import type {
  AmericanoFinalsMode,
  CourtPlan,
  GroupFinalsConfig,
  KnockoutStage,
  Match,
  PlayerScheduledRound,
  TournamentState,
} from './types.ts';
import { AMERICANO_FINALS_MODES, OPEN_GROUP_KEY } from './types.ts';
import { hasSubstitutions, resolveSubstitutedPair } from './substitutePlayer.ts';
import { avoidDuplicatePersons } from './duplicatePerson.ts';
import { isMixedGroup, isStrictMixedGroup, lacksGroupGenderData, mixedFixedOrder, resolveMixedPools } from './gender.ts';
import { eligiblePlayers, openCourts } from './validation.ts';

export interface FinalsStatus {
  enabled: boolean;
  effectiveMode: AmericanoFinalsMode | null;
  groupPhaseRounds: number;
  inFinals: boolean;
  currentStage: KnockoutStage | null;
  nextStage: KnockoutStage | null;
  canAdvanceToFinals: boolean;
  canAdvanceKnockout: boolean;
  finalsComplete: boolean;
}

export function isAmericanoFinalsMode(value: unknown): value is AmericanoFinalsMode {
  return typeof value === 'string' && (AMERICANO_FINALS_MODES as readonly string[]).includes(value);
}

/**
 * Resolves the effective Americano finals configuration for a specific group (or open tournament).
 * Falls back cleanly to legacy tournament-level finalsEnabled / finalsMode when groupFinals has no entry.
 */
export function resolveGroupFinalsConfig(state: TournamentState, groupId: string | null): GroupFinalsConfig {
  const fallbackMode: AmericanoFinalsMode = state.config.finalsMode ?? 'final_only';
  if (state.config.format !== 'americano') {
    return { enabled: false, mode: fallbackMode };
  }
  if (groupId !== null && state.config.groupFinals && Object.prototype.hasOwnProperty.call(state.config.groupFinals, groupId)) {
    const entry = state.config.groupFinals[groupId];
    if (entry) {
      return {
        enabled: entry.enabled === true,
        mode: isAmericanoFinalsMode(entry.mode) ? entry.mode : fallbackMode,
      };
    }
  }
  return {
    enabled: state.config.finalsEnabled === true,
    mode: fallbackMode,
  };
}

export function minTeamsForFinalsMode(mode: AmericanoFinalsMode): number {
  switch (mode) {
    case 'final_only':
    case 'all_placements':
      return 2;
    case 'semifinals_final':
      return 4;
    case 'quarterfinals_final':
      return 8;
    case 'round_of_16_final':
      return 16;
    case 'round_of_32_final':
      return 32;
  }
}

/**
 * Returns the highest bracket mode eligible for `teamCount`, or `null` if fewer than 2 teams exist.
 */
export function effectiveFinalsMode(mode: AmericanoFinalsMode, teamCount: number): AmericanoFinalsMode | null {
  if (teamCount < 2) {
    return null;
  }
  if (mode === 'all_placements') {
    return 'all_placements';
  }
  if (mode === 'final_only') {
    return 'final_only';
  }
  if (mode === 'round_of_32_final') {
    if (teamCount >= 32) return 'round_of_32_final';
    if (teamCount >= 16) return 'round_of_16_final';
    if (teamCount >= 8) return 'quarterfinals_final';
    if (teamCount >= 4) return 'semifinals_final';
    return 'final_only';
  }
  if (mode === 'round_of_16_final') {
    if (teamCount >= 16) return 'round_of_16_final';
    if (teamCount >= 8) return 'quarterfinals_final';
    if (teamCount >= 4) return 'semifinals_final';
    return 'final_only';
  }
  if (mode === 'quarterfinals_final') {
    if (teamCount >= 8) return 'quarterfinals_final';
    if (teamCount >= 4) return 'semifinals_final';
    return 'final_only';
  }
  return teamCount >= 4 ? 'semifinals_final' : 'final_only';
}

function belongsToGroup(match: Match, groupId: string | null): boolean {
  return groupId === null ? match.groupId === null : match.groupId === groupId;
}

export function isKnockoutMatch(match: Match): boolean {
  return match.stage !== undefined;
}

export function isDecidedKnockoutMatch(match: Match): boolean {
  return isPlayedMatch(match) && match.scoreA !== null && match.scoreB !== null && match.scoreA !== match.scoreB;
}

export function winnerOf(match: Match): [string, string] | null {
  if (!isDecidedKnockoutMatch(match) || match.scoreA === null || match.scoreB === null) {
    return null;
  }
  return match.scoreA > match.scoreB ? match.teamA : match.teamB;
}

export function loserOf(match: Match): [string, string] | null {
  if (!isDecidedKnockoutMatch(match) || match.scoreA === null || match.scoreB === null) {
    return null;
  }
  return match.scoreA > match.scoreB ? match.teamB : match.teamA;
}

/**
 * Un-overridden planned group-phase rounds for an Americano tournament (or group).
 */
export function baseAmericanoGroupRounds(state: TournamentState, groupId: string | null): number {
  if (state.config.format !== 'americano') {
    return 0;
  }
  const current = Math.max(1, state.groupRounds[groupId ?? OPEN_GROUP_KEY] ?? 0);
  const pool = eligiblePlayers(state.players, current, groupId).map((player) => player.id);
  if (pool.length < 4) {
    return 0;
  }
  const courts = Math.max(1, openCourts(state.courts).length);
  const maxRounds = state.config.maxRounds;

  if (state.config.americanoVariant === 'team') {
    const pairedCount = lacksGroupGenderData(state, groupId)
      ? pool.length
      : mixedFixedOrder(state, groupId, pool, true).length;
    return teamAmericanoMeta(pairedCount, courts, maxRounds).plannedRounds;
  }

  if (isMixedGroup(state, groupId)) {
    const strictMixed = isStrictMixedGroup(state, groupId);
    const effectivePools = resolveMixedPools(state.players, state.mixedPools, strictMixed, groupId);
    let countA = 0;
    let countB = 0;
    pool.forEach((playerId, index) => {
      const tag = strictMixed ? effectivePools[playerId] : (effectivePools[playerId] ?? (index % 2 === 0 ? 'A' : 'B'));
      if (tag === 'A') countA += 1;
      else if (tag === 'B') countB += 1;
    });
    const full = Math.max(1, Math.min(countA, countB));
    return maxRounds && maxRounds > 0 ? Math.min(maxRounds, full) : full;
  }

  const full = Math.max(1, pool.length - 1);
  return maxRounds && maxRounds > 0 ? Math.min(maxRounds, full) : full;
}

/**
 * Total planned group-phase rounds for an Americano tournament (or group),
 * accounting for any schedule overrides that pushed a game into a later round.
 */
export function americanoGroupRounds(state: TournamentState, groupId: string | null): number {
  const base = baseAmericanoGroupRounds(state, groupId);
  const overrides = state.scheduleOverrides;
  if (!overrides || overrides.length === 0) {
    return base;
  }
  const grouped = state.groups.length > 0;
  let maxRound = base;
  for (const entry of overrides) {
    const matchesGroup = grouped ? entry.groupId === groupId : entry.groupId === null;
    if (matchesGroup && entry.roundNumber > maxRound) {
      maxRound = entry.roundNumber;
    }
  }
  return maxRound;
}

/**
 * Seeds pairs for Americano final rounds from group-phase standings:
 * - Team Americano: fixed teams ordered by group-phase team standings (#1, #2, ...).
 * - Individual / Mixed Americano: ranked players paired sequentially (#1&#2 = Seed 1, #3&#4 = Seed 2, ...).
 */
export function seededPairsForFinals(state: TournamentState, groupId: string | null): Array<[string, string]> {
  if (state.config.americanoVariant === 'team') {
    return computeGroupTeamStandings(state, groupId).map((row) => row.playerIds);
  }
  const standings = computeGroupStandings(state, groupId);
  if (isMixedGroup(state, groupId)) {
    const strictMixed = isStrictMixedGroup(state, groupId);
    const effectivePools = resolveMixedPools(state.players, state.mixedPools, strictMixed, groupId);
    const poolA: string[] = [];
    const poolB: string[] = [];
    standings.forEach((row, index) => {
      const tag = strictMixed ? effectivePools[row.playerId] : (effectivePools[row.playerId] ?? (index % 2 === 0 ? 'A' : 'B'));
      if (tag === 'A') poolA.push(row.playerId);
      else if (tag === 'B') poolB.push(row.playerId);
    });
    const count = Math.min(poolA.length, poolB.length);
    const pairs: Array<[string, string]> = [];
    for (let i = 0; i < count; i += 1) {
      pairs.push([poolA[i]!, poolB[i]!]);
    }
    return pairs;
  }
  const pairs: Array<[string, string]> = [];
  for (let i = 0; i + 1 < standings.length; i += 2) {
    const a = standings[i];
    const b = standings[i + 1];
    if (a && b) {
      pairs.push([a.playerId, b.playerId]);
    }
  }
  return pairs;
}

const R32_SEED_PAIRS: ReadonlyArray<readonly [number, number]> = [
  [0, 31],
  [15, 16],
  [7, 24],
  [8, 23],
  [3, 28],
  [12, 19],
  [4, 27],
  [11, 20],
  [1, 30],
  [14, 17],
  [6, 25],
  [9, 22],
  [2, 29],
  [13, 18],
  [5, 26],
  [10, 21],
];

const R16_SEED_PAIRS: ReadonlyArray<readonly [number, number]> = [
  [0, 15],
  [7, 8],
  [3, 12],
  [4, 11],
  [1, 14],
  [6, 9],
  [2, 13],
  [5, 10],
];

const QF_SEED_PAIRS: ReadonlyArray<readonly [number, number]> = [
  [0, 7],
  [3, 4],
  [1, 6],
  [2, 5],
];

const SF_SEED_PAIRS: ReadonlyArray<readonly [number, number]> = [
  [0, 3],
  [1, 2],
];

function pairFromSeeds(
  seeds: ReadonlyArray<[string, string]>,
  bracket: ReadonlyArray<readonly [number, number]>,
  stage: KnockoutStage,
): CourtPlan[] {
  const plans: CourtPlan[] = [];
  for (const [idxA, idxB] of bracket) {
    const teamA = seeds[idxA];
    const teamB = seeds[idxB];
    if (teamA && teamB) {
      plans.push({ teamA, teamB, stage });
    }
  }
  return plans;
}

function initialFinalsPlans(mode: AmericanoFinalsMode, seeds: ReadonlyArray<[string, string]>): CourtPlan[] {
  switch (mode) {
    case 'final_only': {
      const a = seeds[0];
      const b = seeds[1];
      return a && b ? [{ teamA: a, teamB: b, stage: 'final' }] : [];
    }
    case 'all_placements': {
      const plans: CourtPlan[] = [];
      for (let i = 0; i + 1 < seeds.length; i += 2) {
        const a = seeds[i];
        const b = seeds[i + 1];
        if (!a || !b) continue;
        if (i === 0) {
          plans.push({ teamA: a, teamB: b, stage: 'final' });
        } else if (i === 2) {
          plans.push({ teamA: a, teamB: b, stage: 'third_place' });
        } else {
          plans.push({ teamA: a, teamB: b, stage: 'placement', placementRank: i + 1 });
        }
      }
      return plans;
    }
    case 'semifinals_final':
      return pairFromSeeds(seeds, SF_SEED_PAIRS, 'semifinal');
    case 'quarterfinals_final':
      return pairFromSeeds(seeds, QF_SEED_PAIRS, 'quarterfinal');
    case 'round_of_16_final':
      return pairFromSeeds(seeds, R16_SEED_PAIRS, 'round_of_16');
    case 'round_of_32_final':
      return pairFromSeeds(seeds, R32_SEED_PAIRS, 'round_of_32');
  }
}

function initialStageForMode(mode: AmericanoFinalsMode): KnockoutStage {
  switch (mode) {
    case 'final_only':
    case 'all_placements':
      return 'final';
    case 'semifinals_final':
      return 'semifinal';
    case 'quarterfinals_final':
      return 'quarterfinal';
    case 'round_of_16_final':
      return 'round_of_16';
    case 'round_of_32_final':
      return 'round_of_32';
  }
}

function nextStageAfter(stage: KnockoutStage): KnockoutStage | null {
  switch (stage) {
    case 'round_of_32':
      return 'round_of_16';
    case 'round_of_16':
      return 'quarterfinal';
    case 'quarterfinal':
      return 'semifinal';
    case 'semifinal':
      return 'final';
    case 'third_place':
    case 'final':
    case 'placement':
      return null;
  }
}

function primaryStageOfMatches(matches: readonly Match[]): KnockoutStage | null {
  const stages = matches.map((match) => match.stage).filter((stage): stage is KnockoutStage => stage !== undefined);
  if (stages.length === 0) return null;
  if (stages.includes('final')) return 'final';
  if (stages.includes('semifinal')) return 'semifinal';
  if (stages.includes('quarterfinal')) return 'quarterfinal';
  if (stages.includes('round_of_16')) return 'round_of_16';
  if (stages.includes('round_of_32')) return 'round_of_32';
  if (stages.includes('third_place')) return 'third_place';
  return 'placement';
}

export type FinalsPlanResult =
  | { kind: 'plans'; plans: CourtPlan[]; stage: KnockoutStage }
  | { kind: 'pending_scores' }
  | { kind: 'completed' }
  | { kind: 'not_enough_teams' };

/**
 * Plans the next knockout/placement round for an Americano tournament (or group)
 * once the group phase has finished.
 */
export function planNextFinalsRound(state: TournamentState, groupId: string | null): FinalsPlanResult {
  const groupConfig = resolveGroupFinalsConfig(state, groupId);
  if (!groupConfig.enabled) {
    return { kind: 'not_enough_teams' };
  }
  const seeds = seededPairsForFinals(state, groupId);
  const mode = effectiveFinalsMode(groupConfig.mode, seeds.length);
  if (!mode) {
    return { kind: 'not_enough_teams' };
  }

  const currentRound = state.groupRounds[groupId ?? OPEN_GROUP_KEY] ?? 0;
  const groupMatches = state.matches.filter((match) => belongsToGroup(match, groupId));
  const currentRoundMatches = groupMatches.filter((match) => match.roundNumber === currentRound);
  const currentStage = primaryStageOfMatches(currentRoundMatches);

  if (currentStage === null) {
    const plans = initialFinalsPlans(mode, seeds);
    if (plans.length === 0) {
      return { kind: 'not_enough_teams' };
    }
    return { kind: 'plans', plans, stage: initialStageForMode(mode) };
  }

  const nextStage = nextStageAfter(currentStage);
  if (nextStage === null) {
    return { kind: 'completed' };
  }

  const stageMatches = currentRoundMatches.filter((match) => match.stage === currentStage);
  if (stageMatches.length === 0 || !stageMatches.every(isDecidedKnockoutMatch)) {
    return { kind: 'pending_scores' };
  }

  const winners = stageMatches
    .map(winnerOf)
    .filter((team): team is [string, string] => team !== null)
    .map((team) => resolveSubstitutedPair(state, team));
  const losers = stageMatches
    .map(loserOf)
    .filter((team): team is [string, string] => team !== null)
    .map((team) => resolveSubstitutedPair(state, team));

  if (currentStage === 'semifinal') {
    const plans: CourtPlan[] = [];
    if (winners[0] && winners[1]) {
      plans.push({ teamA: winners[0], teamB: winners[1], stage: 'final' });
    }
    if (losers[0] && losers[1]) {
      plans.push({ teamA: losers[0], teamB: losers[1], stage: 'third_place' });
    }
    return plans.length > 0 ? { kind: 'plans', plans, stage: 'final' } : { kind: 'completed' };
  }

  const plans: CourtPlan[] = [];
  for (let i = 0; i + 1 < winners.length; i += 2) {
    const teamA = winners[i];
    const teamB = winners[i + 1];
    if (teamA && teamB) {
      plans.push({ teamA, teamB, stage: nextStage });
    }
  }
  return plans.length > 0 ? { kind: 'plans', plans, stage: nextStage } : { kind: 'completed' };
}

export function finalsStatus(state: TournamentState, groupId: string | null): FinalsStatus {
  const groupConfig = resolveGroupFinalsConfig(state, groupId);
  const enabled = groupConfig.enabled;
  if (!enabled) {
    return {
      enabled: false,
      effectiveMode: null,
      groupPhaseRounds: americanoGroupRounds(state, groupId),
      inFinals: false,
      currentStage: null,
      nextStage: null,
      canAdvanceToFinals: false,
      canAdvanceKnockout: false,
      finalsComplete: false,
    };
  }

  const currentRound = state.groupRounds[groupId ?? OPEN_GROUP_KEY] ?? 0;
  const groupPhaseRounds = americanoGroupRounds(state, groupId);
  const pool = eligiblePlayers(state.players, Math.max(1, currentRound), groupId);
  const teamCount = Math.floor(
    (state.config.americanoVariant === 'team' && !lacksGroupGenderData(state, groupId)
      ? mixedFixedOrder(state, groupId, pool.map((player) => player.id), true).length
      : pool.length) / 2,
  );
  const mode = effectiveFinalsMode(groupConfig.mode, teamCount);

  const groupMatches = state.matches.filter((match) => belongsToGroup(match, groupId));
  const currentRoundMatches = groupMatches.filter((match) => match.roundNumber === currentRound);
  const currentStage = primaryStageOfMatches(currentRoundMatches);
  const inFinals = currentStage !== null;

  if (!mode) {
    return {
      enabled: true,
      effectiveMode: null,
      groupPhaseRounds,
      inFinals,
      currentStage,
      nextStage: null,
      canAdvanceToFinals: false,
      canAdvanceKnockout: false,
      finalsComplete: false,
    };
  }

  if (!inFinals) {
    const atLastGroupRound = groupPhaseRounds > 0 && currentRound >= groupPhaseRounds;
    const allCurrentDone = currentRoundMatches.length > 0 && currentRoundMatches.every((match) => isPlayedMatch(match) || match.voided === true);
    return {
      enabled: true,
      effectiveMode: mode,
      groupPhaseRounds,
      inFinals: false,
      currentStage: null,
      nextStage: atLastGroupRound ? initialStageForMode(mode) : null,
      canAdvanceToFinals: atLastGroupRound && allCurrentDone,
      canAdvanceKnockout: false,
      finalsComplete: false,
    };
  }

  const nextStage = nextStageAfter(currentStage);
  const allCurrentDecided = currentRoundMatches.length > 0 && currentRoundMatches.every(isDecidedKnockoutMatch);
  return {
    enabled: true,
    effectiveMode: mode,
    groupPhaseRounds,
    inFinals: true,
    currentStage,
    nextStage,
    canAdvanceToFinals: false,
    canAdvanceKnockout: nextStage !== null && allCurrentDecided,
    finalsComplete: nextStage === null && allCurrentDecided,
  };
}

/**
 * Computes all pre-scheduled upcoming group-phase rounds for a player in an Americano tournament.
 * Returns `[]` for Mexicano (dynamic pairings), completed tournaments, or when no group rounds remain.
 */
export function upcomingAmericanoSchedule(state: TournamentState, playerId: string): PlayerScheduledRound[] {
  if (state.config.format !== 'americano' || state.status === 'completed') {
    return [];
  }
  const player = state.players.find((item) => item.id === playerId && item.active);
  if (!player) {
    return [];
  }
  const grouped = state.groups.length > 0;
  const groupId = grouped ? player.groupId : null;
  const currentRound = state.groupRounds[groupId ?? OPEN_GROUP_KEY] ?? 0;
  const totalGroupRounds = americanoGroupRounds(state, groupId);
  if (currentRound >= totalGroupRounds) {
    return [];
  }

  const availableCourts = openCourts(state.courts);
  if (availableCourts.length === 0) {
    return [];
  }
  const preferred = groupId ? state.courtPriorities[groupId] : state.courtPriorities[OPEN_GROUP_KEY];
  const preferredOrder = priorityOrder(state.courts, preferred);
  const availableNumbers = new Set(availableCourts.map((court) => court.number));
  const orderedCourtNumbers = preferredOrder.filter((court) => availableNumbers.has(court));

  const schedule: PlayerScheduledRound[] = [];
  const projectedMatches: Match[] = [];
  for (let roundNumber = currentRound + 1; roundNumber <= totalGroupRounds; roundNumber += 1) {
    const pool = eligiblePlayers(state.players, roundNumber, groupId).map((item) => item.id);
    if (!pool.includes(playerId)) {
      continue;
    }
    const maxCourts = Math.min(orderedCourtNumbers.length, Math.floor(pool.length / 4));
    if (maxCourts < 1) {
      continue;
    }
    const smart = planSmartAmericanoRound(state, groupId, roundNumber, pool, maxCourts, state.config.americanoVariant, projectedMatches);
    let plans: CourtPlan[];
    const strictMixed = isStrictMixedGroup(state, groupId);
    const mixedForGroup = state.config.americanoVariant !== 'team' && isMixedGroup(state, groupId);
    const effectiveMixedPools = resolveMixedPools(state.players, state.mixedPools, strictMixed, groupId);
    if (smart !== null) {
      plans = smart;
    } else if (mixedForGroup) {
      plans = planMixedAmericano(roundNumber, pool, maxCourts, effectiveMixedPools, strictMixed);
    } else if (state.config.americanoVariant === 'individual') {
      plans = planIndividualAmericano(roundNumber, pool, maxCourts);
    } else {
      plans = planTeamAmericano(roundNumber, mixedFixedOrder(state, groupId, pool, true), maxCourts);
    }
    if (hasSubstitutions(state)) {
      plans = avoidDuplicatePersons(
        plans,
        state.config.americanoVariant === 'team' ? mixedFixedOrder(state, groupId, pool, true) : pool,
        state.config.americanoVariant === 'team',
        isStrictMixedGroup(state, groupId)
          ? resolveMixedPools(state.players, state.mixedPools, true, groupId)
          : undefined,
      );
    }
    const assigned = assignRankedCourts(plans, orderedCourtNumbers.slice(0, plans.length));
    for (const plan of assigned) {
      projectedMatches.push({
        id: `proj-${roundNumber}-${plan.courtNumber}`,
        groupId,
        roundNumber,
        courtNumber: plan.courtNumber,
        teamA: plan.teamA,
        teamB: plan.teamB,
        scoreA: 1,
        scoreB: 0,
        status: 'done',
      });
    }
    const found = assigned.find(
      (plan) =>
        plan.teamA[0] === playerId ||
        plan.teamA[1] === playerId ||
        plan.teamB[0] === playerId ||
        plan.teamB[1] === playerId,
    );
    if (!found) {
      schedule.push({
        roundNumber,
        groupId,
        bye: true,
        courtNumber: null,
        partnerId: null,
        opponentIds: null,
      });
      continue;
    }
    const inA = found.teamA[0] === playerId || found.teamA[1] === playerId;
    const ownTeam = inA ? found.teamA : found.teamB;
    const oppTeam = inA ? found.teamB : found.teamA;
    const partnerId = ownTeam[0] === playerId ? ownTeam[1] : ownTeam[0];
    schedule.push({
      roundNumber,
      groupId,
      bye: false,
      courtNumber: found.courtNumber,
      partnerId,
      opponentIds: oppTeam,
    });
  }
  return schedule;
}

