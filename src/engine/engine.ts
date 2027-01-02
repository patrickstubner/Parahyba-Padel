import { projectAmericanoSchedule } from './americanoSchedule.ts';
import { reconcileScheduleOverrides } from './reconcileScheduleOverrides.ts';
import { planIndividualAmericano, planMixedAmericano, planTeamAmericano } from './americano.ts';
import { planSmartAmericanoRound } from './smartAmericano.ts';
import { americanoGroupRounds, finalsStatus, planNextFinalsRound, resolveGroupFinalsConfig } from './finals.ts';
import { assignRankedCourts, allocateCourts, priorityOrder } from './courts.ts';
import { err, ok, type Result } from './errors.ts';
import { groupCategoryOf, isGenderAllowedInGroup, isMixedGroup, isPlayerGender, isStrictMixedGroup, resolveMixedPools, sanitizePlayerGender } from './gender.ts';
import { mergeGroups, renameGroup } from './groups.ts';
import { isNonEmptyName, isValidEngineId, matchId } from './ids.ts';
import { planMexicano } from './mexicano.ts';
import { isEloAlgo, isFixedTeamConfig, normalizeMexicanoOption, pairingModeFor } from './options.ts';
import { createRng } from './rng.ts';
import { isPlayedMatch, isSettledMatch, isVoidedMatch, validateScorePair } from './scoring.ts';
import { computeStandings, computeTeamStandings } from './standings.ts';
import { genderOfPerson, gendersByPerson, groupFixedPairing, isMixedPair, isPersonAllowedInGroup, mixedFixedOrder } from './gender.ts';
import type {
  AmericanoVariant,
  PlayerGender,
  CourtPlan,
  GenerateRoundOptions,
  GeneratedRound,
  Match,
  MexicanoAlgoInput,
  Player,
  TournamentInput,
  TournamentState,
} from './types.ts';
import { MIN_PLAYERS, OPEN_GROUP_KEY, SUPER8_PLAYER_COUNT } from './types.ts';
import { eligiblePlayers, openCourts, validateTournamentInput } from './validation.ts';
import { avoidDuplicatePersons, avoidDuplicatePersonsInKnockout, plansHaveDuplicatePerson, replaceConflictingKnockoutSeeds } from './duplicatePerson.ts';
import { hasSubstitutions, personOf, replacedRecordOf } from './substitutePlayer.ts';
import { linkedPersonOf, multiGroupBlockForRound, personName, reopenClash, stampFinishSequence } from './multiGroup.ts';
import { seededPairsForFinals } from './finals.ts';

export function createTournament(input: TournamentInput): Result<TournamentState> {
  return validateTournamentInput(input);
}

function currentRoundOf(state: TournamentState, groupId: string | null): number {
  const key = groupId ?? OPEN_GROUP_KEY;
  return state.groupRounds[key] ?? 0;
}

function isWaitingGroup(state: TournamentState, groupId: string | null): boolean {
  return groupId !== null && (state.waitingGroups?.includes(groupId) ?? false);
}

function withWaitingGroups(state: TournamentState, waiting: string[] | undefined): TournamentState {
  if (waiting && waiting.length > 0) {
    return { ...state, waitingGroups: waiting };
  }
  if (!('waitingGroups' in state)) {
    return state;
  }
  const { waitingGroups: _drop, ...rest } = state;
  void _drop;
  return rest;
}

function withoutWaitingGroup(state: TournamentState, groupId: string | null): string[] | undefined {
  if (groupId === null || !state.waitingGroups || !state.waitingGroups.includes(groupId)) {
    return state.waitingGroups;
  }
  const next = state.waitingGroups.filter((id) => id !== groupId);
  return next.length > 0 ? next : undefined;
}

/** Courts currently holding an unfinished match of another group (never stealable). */
function hardOccupiedCourtNumbers(state: TournamentState, groupId: string | null): Set<number> {
  return new Set(
    state.matches
      .filter((match) => !isSettledMatch(match) && match.groupId !== groupId)
      .map((match) => match.courtNumber),
  );
}

/**
 * Courts holding another non-waiting group's already-finished current-round match.
 * Kept free for that group unless `groupId` needs a court because its own court is closed or shared.
 */
function softOccupiedCourtNumbers(state: TournamentState, groupId: string | null): Set<number> {
  const soft = new Set<number>();
  for (const match of state.matches) {
    if (match.groupId === null || match.groupId === groupId) {
      continue;
    }
    if (isWaitingGroup(state, match.groupId)) {
      continue;
    }
    if (match.roundNumber === currentRoundOf(state, match.groupId) && isSettledMatch(match)) {
      soft.add(match.courtNumber);
    }
  }
  return soft;
}

/**
 * Ordered open court numbers available for `groupId`'s next round.
 * Truly free courts (including `groupId`'s own open courts and vacated/unlocked courts) come first
 * in `groupId`'s priority order, followed by courts with another group's already-finished round.
 * Courts with an unfinished match of another group are excluded.
 */
export function availableCourtsForGroupRound(state: TournamentState, groupId: string | null): number[] {
  if (state.groups.length === 0) {
    return priorityOrder(state.courts, state.courtPriorities[OPEN_GROUP_KEY]);
  }
  if (groupId === null || !state.groups.some((group) => group.id === groupId)) {
    return [];
  }
  const hardOccupied = hardOccupiedCourtNumbers(state, groupId);
  const softOccupied = softOccupiedCourtNumbers(state, groupId);
  const ordered = priorityOrder(state.courts, state.courtPriorities[groupId]).filter(
    (court) => !hardOccupied.has(court),
  );
  return [
    ...ordered.filter((court) => !softOccupied.has(court)),
    ...ordered.filter((court) => softOccupied.has(court)),
  ];
}

/**
 * Fair court cap for one group's round when no explicit `courtLimit` is given.
 * Prevents a larger group from grabbing multiple shared courts and starving other active groups.
 */
function groupedFairCourtLimit(
  state: TournamentState,
  groupId: string,
  openCourtCount: number,
  mexicanoOption: TournamentState['config']['mexicanoOption'],
): number {
  const activePlayable = state.groups.filter((group) => {
    if (group.id === groupId) {
      return true;
    }
    if (finalsStatus(state, group.id).finalsComplete) {
      return false;
    }
    const groupFinals = resolveGroupFinalsConfig(state, group.id).enabled;
    const nextGroupRound = currentRoundOf(state, group.id) + 1;
    if (!groupFinals && state.config.maxRounds !== null && nextGroupRound > state.config.maxRounds) {
      return false;
    }
    const eligibleCount = eligiblePlayers(state.players, nextGroupRound, group.id).length;
    if (state.config.format === 'mexicano' && mexicanoOption === 'super8') {
      return eligibleCount === SUPER8_PLAYER_COUNT;
    }
    return eligibleCount >= MIN_PLAYERS;
  });

  if (openCourtCount <= activePlayable.length) {
    return 1;
  }

  const sizes = activePlayable.map(
    (group) => eligiblePlayers(state.players, currentRoundOf(state, group.id) + 1, group.id).length,
  );
  const shares = allocateCourts(sizes, openCourtCount);
  const index = activePlayable.findIndex((group) => group.id === groupId);
  return Math.max(1, shares[index] ?? 1);
}

function poolIds(state: TournamentState, roundNumber: number, groupId: string | null): string[] {
  return eligiblePlayers(state.players, roundNumber, groupId).map((player) => player.id);
}

function plansForPool(
  state: TournamentState,
  roundNumber: number,
  pool: string[],
  maxCourts: number,
  groupId: string | null,
  options: GenerateRoundOptions,
): { plans: CourtPlan[]; random: boolean; mexicanoOption: TournamentState['config']['mexicanoOption']; americanoVariant: AmericanoVariant; useElo: boolean } {
  const americanoVariant = options.americanoVariant ?? state.config.americanoVariant;
  const rawOption: MexicanoAlgoInput | undefined = options.mexicanoOption;
  const useElo = rawOption ? isEloAlgo(rawOption) : state.config.useElo;
  const mexicanoOption = rawOption && !useElo ? (normalizeMexicanoOption(rawOption) ?? state.config.mexicanoOption) : state.config.mexicanoOption;
  const random = options.random === true || mexicanoOption === 'random';
  const rng = options.rng ?? createRng(state.config.seed + roundNumber * 1009 + (groupId ? groupId.length : 0));

  const strictMixed = isStrictMixedGroup(state, groupId);
  const mixedForGroup = isMixedGroup(state, groupId);
  const effectiveMixedPools = resolveMixedPools(state.players, state.mixedPools, strictMixed, groupId);

  if (state.config.format === 'americano') {
    const smart = planSmartAmericanoRound(state, groupId, roundNumber, pool, maxCourts, americanoVariant);
    if (smart !== null) {
      return { plans: smart, random: false, mexicanoOption, americanoVariant, useElo };
    }
    if (americanoVariant !== 'team' && mixedForGroup) {
      return {
        plans: planMixedAmericano(roundNumber, pool, maxCourts, effectiveMixedPools, strictMixed),
        random: false,
        mexicanoOption,
        americanoVariant,
        useElo,
      };
    }
    if (americanoVariant === 'individual') {
      return { plans: planIndividualAmericano(roundNumber, pool, maxCourts), random: false, mexicanoOption, americanoVariant, useElo };
    }
    return { plans: planTeamAmericano(roundNumber, mixedFixedOrder(state, groupId, pool, true), maxCourts), random: false, mexicanoOption, americanoVariant, useElo };
  }

  const standings = computeStandings(state, groupId);
  const teamStandings = mexicanoOption === 'team' && !useElo ? computeTeamStandings(state, groupId) : undefined;
  const history = state.matches.filter((match) => (groupId === null ? match.groupId === null : match.groupId === groupId));
  const plans = planMexicano({
    round: roundNumber,
    pool,
    standings,
    teamStandings,
    maxCourts,
    option: mexicanoOption,
    history,
    random,
    useElo,
    rng,
    ...(strictMixed ? { mixedPools: effectiveMixedPools, strictMixed: true } : {}),
  });
  return { plans, random, mexicanoOption, americanoVariant, useElo };
}

function sittingOut(pool: string[], plans: CourtPlan[]): string[] {
  const playing = new Set(plans.flatMap((plan) => [...plan.teamA, ...plan.teamB]));
  return pool.filter((playerId) => !playing.has(playerId));
}

function buildMatches(
  groupId: string | null,
  roundNumber: number,
  assigned: Array<CourtPlan & { courtNumber: number }>,
): Match[] {
  const usedIds = new Set<string>();
  return assigned.map((plan, index) => {
    const baseId = matchId(groupId, roundNumber, plan.courtNumber);
    const id = usedIds.has(baseId) ? `${baseId}-m${index + 1}` : baseId;
    usedIds.add(id);
    return {
      id,
      groupId,
      roundNumber,
      courtNumber: plan.courtNumber,
      teamA: plan.teamA,
      teamB: plan.teamB,
      scoreA: null,
      scoreB: null,
      status: 'scheduled',
      ...(plan.stage ? { stage: plan.stage } : {}),
      ...(plan.placementRank !== undefined ? { placementRank: plan.placementRank } : {}),
    };
  });
}


/**
 * True when a round of \`groupId\` is held back only by the rest rule and nothing else can
 * progress: no match is unfinished anywhere and no other group can start a round that the
 * multi-group rules allow. Only then may the organizer use the explicit "Start anyway" override.
 */
export function multiGroupRestOverrideAvailable(state: TournamentState, groupId: string): boolean {
  if (state.groups.length < 2 || !state.groups.some((group) => group.id === groupId)) {
    return false;
  }
  const blocked = generateRound(state, { groupId });
  if (blocked.ok || blocked.error.code !== 'MULTI_GROUP_PLAYER_REST') {
    return false;
  }
  if (state.matches.some((match) => !isSettledMatch(match))) {
    return false;
  }
  for (const group of state.groups) {
    if (group.id === groupId) {
      continue;
    }
    const probe = generateRound(state, { groupId: group.id, courtLimit: undefined });
    if (probe.ok) {
      return false;
    }
  }
  return true;
}

export function generateRound(state: TournamentState, options: GenerateRoundOptions = {}): Result<{
  state: TournamentState;
  round: GeneratedRound;
}> {
  if (state.status === 'completed') {
    return err('INVALID_STATE', 'cannot generate a round for a completed tournament');
  }

  const grouped = state.groups.length > 0;
  const groupId = grouped ? (options.groupId ?? null) : null;
  if (grouped && (groupId === null || !state.groups.some((group) => group.id === groupId))) {
    return err('INVALID_GROUP', 'grouped tournaments generate rounds per group');
  }

  const americanoVariant = options.americanoVariant ?? state.config.americanoVariant;
  const rawOption = options.mexicanoOption;
  const mexicanoOption =
    rawOption && !isEloAlgo(rawOption) ? (normalizeMexicanoOption(rawOption) ?? state.config.mexicanoOption) : state.config.mexicanoOption;

  const nextRound = currentRoundOf(state, groupId) + 1;
  const finalsActive = resolveGroupFinalsConfig(state, groupId).enabled;
  const groupPhaseRounds = finalsActive ? americanoGroupRounds(state, groupId) : 0;
  const generatingFinals = finalsActive && groupPhaseRounds > 0 && nextRound > groupPhaseRounds;
  const useScheduleOverrides =
    state.config.format === 'americano' &&
    !generatingFinals &&
    options.ignoreScheduleOverrides !== true &&
    (state.scheduleOverrides?.length ?? 0) > 0;
  if (useScheduleOverrides) {
    if (poolIds(state, nextRound, groupId).length < MIN_PLAYERS) {
      return err('INVALID_PLAYER_COUNT', `at least ${MIN_PLAYERS} eligible players are required`);
    }
    if (openCourts(state.courts).length === 0) {
      return err('INVALID_COURT', 'at least one court must stay open');
    }
    const projection = projectAmericanoSchedule(state);
    const candidates = projection.games.filter(
      (game) => !game.generated && !game.played && (grouped ? game.groupId === groupId : true) && game.roundNumber >= nextRound,
    );
    if (candidates.length === 0) {
      return err('INVALID_STATE', 'maximum number of rounds reached');
    }
    const targetRound = Math.min(...candidates.map((game) => game.roundNumber));
    const roundGames = candidates
      .filter((game) => game.roundNumber === targetRound)
      .sort((a, b) => a.courtNumber - b.courtNumber || a.matchId.localeCompare(b.matchId));
    const overrideMatches: Match[] = roundGames.map((game) => ({
      id: game.matchId,
      groupId: game.groupId,
      roundNumber: targetRound,
      courtNumber: game.courtNumber,
      teamA: [game.teamA[0], game.teamA[1]],
      teamB: [game.teamB[0], game.teamB[1]],
      scoreA: null,
      scoreB: null,
      status: 'live',
    }));
    const overridePool = poolIds(state, targetRound, groupId);
    if (overridePool.length < MIN_PLAYERS) {
      return err('INVALID_PLAYER_COUNT', `at least ${MIN_PLAYERS} eligible players are required`);
    }
    const availableCourts = openCourts(state.courts);
    if (availableCourts.length === 0) {
      return err('INVALID_COURT', 'at least one court must stay open');
    }
    const availableCourtNumbers = grouped
      ? availableCourtsForGroupRound(state, groupId)
      : priorityOrder(state.courts, state.courtPriorities[OPEN_GROUP_KEY]);
    if (availableCourtNumbers.length === 0) {
      return err('INVALID_COURT', 'no free court is available for this round');
    }
    const availableCourtSet = new Set(availableCourtNumbers);
    const usedCourts = new Set<number>();
    for (const match of overrideMatches) {
      if (!availableCourtSet.has(match.courtNumber)) {
        return err('INVALID_COURT', `court ${match.courtNumber} is not available for this round`);
      }
      if (usedCourts.has(match.courtNumber)) {
        return err('INVALID_COURT', `court ${match.courtNumber} is double-booked in round ${targetRound}`);
      }
      usedCourts.add(match.courtNumber);
    }

    const poolSet = new Set(overridePool);
    const seenPersons = new Set<string>();
    for (const match of overrideMatches) {
      for (const id of [...match.teamA, ...match.teamB]) {
        if (!poolSet.has(id)) {
          return err('INVALID_STATE', `player ${id} is not eligible for round ${targetRound}`);
        }
        const pid = personOf(id);
        if (seenPersons.has(pid)) {
          return err('INVALID_STATE', `player ${id} is double-booked in round ${targetRound}`);
        }
        seenPersons.add(pid);
      }
    }

    const overrideCategory = groupCategoryOf(state.groups, groupId);
    if (overrideCategory === 'men' || overrideCategory === 'women') {
      const genders = gendersByPerson(state.players);
      for (const match of overrideMatches) {
        for (const id of [...match.teamA, ...match.teamB]) {
          const player = state.players.find((item) => item.id === id);
          const known = genders.get(personOf(id)) ?? new Set<PlayerGender>();
          if (!player || player.groupId !== groupId) {
            return err('GROUP_GENDER_MISMATCH', 'player ' + id + ' does not belong to this group');
          }
          for (const gender of known) {
            if (!isGenderAllowedInGroup(gender, overrideCategory) && replacedRecordOf(state, id) === null) {
              return err('GROUP_GENDER_MISMATCH', 'player ' + player.name + ' gender is not allowed in group ' + groupId);
            }
          }
        }
      }
    }
    if (isStrictMixedGroup(state, groupId)) {
      const strictPools = resolveMixedPools(state.players, state.mixedPools, true, groupId);
      for (const match of overrideMatches) {
        for (const team of [match.teamA, match.teamB]) {
          if (!isMixedPair(team, strictPools)) {
            const names = team.map((id) => state.players.find((player) => player.id === id)?.name ?? id);
            return err(
              'GROUP_GENDER_MISMATCH',
              'invalid team ' + names.join(' + ') + ' in Mixed group: every team must consist of 1 man and 1 woman',
            );
          }
        }
      }
    }

    if (grouped && groupId !== null) {
      const block = multiGroupBlockForRound(state, groupId, overrideMatches, {
        restExempt: options.multiGroupRestExempt ? new Set(options.multiGroupRestExempt) : undefined,
        allowRestOverride: options.allowMultiGroupRestOverride === true,
      });
      if (block) {
        return block.kind === 'busy'
          ? err('MULTI_GROUP_PLAYER_BUSY', `multi-group busy: ${block.name}`)
          : err('MULTI_GROUP_PLAYER_REST', `multi-group rest: ${block.name}`);
      }
    }

    const playing = new Set(overrideMatches.flatMap((m) => [...m.teamA, ...m.teamB]));
    const overrideByes = overridePool.filter((id) => !playing.has(id));
    const pairingMode = pairingModeFor(
      state.config.format,
      americanoVariant,
      mexicanoOption,
      false,
      state.config.useElo,
    );
    const nextState: TournamentState = withWaitingGroups(
      {
        ...state,
        status: 'live',
        config: {
          ...state.config,
          americanoVariant,
        },
        matches: [...state.matches, ...overrideMatches],
        groupRounds: {
          ...state.groupRounds,
          [groupId ?? OPEN_GROUP_KEY]: targetRound,
        },
      },
      withoutWaitingGroup(state, groupId),
    );
    return ok({
      state: nextState,
      round: {
        groupId,
        roundNumber: targetRound,
        pairingMode,
        matches: overrideMatches,
        byes: overrideByes,
      },
    });
  }
  if (!finalsActive && state.config.maxRounds !== null && nextRound > state.config.maxRounds) {
    return err('INVALID_STATE', 'maximum number of rounds reached');
  }

  const pool = poolIds(state, nextRound, groupId);
  if (state.config.format === 'mexicano' && mexicanoOption === 'super8' && pool.length !== SUPER8_PLAYER_COUNT) {
    return err('SUPER8_REQUIRES_EIGHT', 'Super 8 requires exactly 8 players');
  }
  if (pool.length < MIN_PLAYERS) {
    return err('INVALID_PLAYER_COUNT', `at least ${MIN_PLAYERS} eligible players are required`);
  }

  const availableCourts = openCourts(state.courts);
  if (availableCourts.length === 0) {
    return err('INVALID_COURT', 'at least one court must stay open');
  }

  const availableCourtNumbers = grouped
    ? availableCourtsForGroupRound(state, groupId)
    : priorityOrder(state.courts, state.courtPriorities[OPEN_GROUP_KEY]);
  if (availableCourtNumbers.length === 0) {
    return err('INVALID_COURT', 'no free court is available for this round');
  }
  const hasExplicitCourtLimit =
    typeof options.courtLimit === 'number' && Number.isInteger(options.courtLimit) && options.courtLimit > 0;
  const courtLimit = hasExplicitCourtLimit
    ? (options.courtLimit as number)
    : grouped && groupId !== null
      ? groupedFairCourtLimit(state, groupId, availableCourts.length, mexicanoOption)
      : availableCourtNumbers.length;
  const maxCourts = Math.min(availableCourtNumbers.length, courtLimit, Math.floor(pool.length / 4));
  if (maxCourts < 1) {
    return err('INVALID_COURT', 'no court is available for this group round');
  }

  if (isStrictMixedGroup(state, groupId)) {
    const fixed = isFixedTeamConfig({
      format: state.config.format,
      americanoVariant,
      mexicanoOption,
      useElo: options.mexicanoOption ? isEloAlgo(options.mexicanoOption) : state.config.useElo,
    });
    if (fixed && !generatingFinals) {
      const pools = resolveMixedPools(state.players, state.mixedPools, true, groupId);
      const fixedPairs = groupFixedPairing(state, groupId, pool).pairs;
      const invalid = fixedPairs.find((team) => !isMixedPair(team, pools));
      const group = state.groups.find((item) => item.id === groupId);
      if (invalid) {
        const names = invalid.map((id) => state.players.find((player) => player.id === id)?.name ?? id);
        return err(
          'GROUP_GENDER_MISMATCH',
          'invalid fixed team ' + names.join(' + ') + ' in Mixed group ' + (group?.name ?? groupId) + ': every fixed team must consist of 1 man and 1 woman',
        );
      }
      if (fixedPairs.length < 2) {
        return err(
          'GROUP_GENDER_MISMATCH',
          'Mixed group ' + (group?.name ?? groupId) + ' needs at least 2 fixed teams: every fixed team must consist of 1 man and 1 woman',
        );
      }
    }
  }

  let planned = generatingFinals
    ? (() => {
        const ko = planNextFinalsRound(state, groupId);
        if (ko.kind === 'pending_scores') {
          return { error: err('INVALID_STATE', 'finish all matches in the current final stage first') } as const;
        }
        if (ko.kind === 'completed') {
          return { error: err('INVALID_STATE', 'final rounds are already complete') } as const;
        }
        if (ko.kind === 'not_enough_teams') {
          return { error: err('INVALID_PLAYER_COUNT', 'not enough teams for final rounds') } as const;
        }
        return {
          plans: ko.plans,
          random: false,
          mexicanoOption,
          americanoVariant,
          useElo: state.config.useElo,
        } as const;
      })()
    : plansForPool(state, nextRound, pool, maxCourts, groupId, {
        ...options,
        americanoVariant,
        // Pass only an explicit override: the resolved stored option would hide
        // config.useElo, because the stored option of an Elo tournament is 'ranked'.
        mexicanoOption: options.mexicanoOption,
      });
  if ('error' in planned && planned.error) {
    return planned.error;
  }
  const strictPools = isStrictMixedGroup(state, groupId)
    ? resolveMixedPools(state.players, state.mixedPools, true, groupId)
    : undefined;
  if (hasSubstitutions(state)) {
    const teamMode = isFixedTeamConfig({
      format: state.config.format,
      americanoVariant: planned.americanoVariant,
      mexicanoOption: planned.mexicanoOption,
      useElo: planned.useElo,
    });
    planned = {
      ...planned,
      plans: generatingFinals
        ? avoidDuplicatePersonsInKnockout(planned.plans)
        : avoidDuplicatePersons(
            planned.plans,
            teamMode && strictPools ? mixedFixedOrder(state, groupId, pool, true) : pool,
            teamMode,
            strictPools,
          ),
    };
  }
  if (generatingFinals && plansHaveDuplicatePerson(planned.plans)) {
    const currentIsKnockout = state.matches.some(
      (match) => match.stage !== undefined && match.roundNumber === currentRoundOf(state, groupId) && (groupId === null ? match.groupId === null : match.groupId === groupId),
    );
    const repaired = currentIsKnockout ? null : replaceConflictingKnockoutSeeds(planned.plans, seededPairsForFinals(state, groupId));
    if (!repaired) {
      return err('SUBSTITUTION_CONFLICT', 'this final round would put the same person on both sides and no alternative pairing exists');
    }
    planned = { ...planned, plans: repaired };
  }
  if (planned.plans.length === 0) {
    return err('INVALID_STATE', 'could not build pairings for this round');
  }
  // Final invariant for every planner, including Smart Americano, finals and duplicate-person repairs.
  {
    const category = groupCategoryOf(state.groups, groupId);
    if (category === 'men' || category === 'women') {
      const genders = gendersByPerson(state.players);
      for (const plan of planned.plans) {
        for (const id of [...plan.teamA, ...plan.teamB]) {
          const player = state.players.find((item) => item.id === id);
          const known = genders.get(personOf(id)) ?? new Set<PlayerGender>();
          if (!player || player.groupId !== groupId) {
            return err('GROUP_GENDER_MISMATCH', 'player ' + id + ' does not belong to this group');
          }
          for (const gender of known) {
            if (!isGenderAllowedInGroup(gender, category) && replacedRecordOf(state, id) === null) {
              return err('GROUP_GENDER_MISMATCH', 'player ' + player.name + ' gender is not allowed in group ' + groupId);
            }
          }
        }
      }
    }
    if (strictPools) {
      for (const plan of planned.plans) {
        for (const team of [plan.teamA, plan.teamB]) {
          if (!isMixedPair(team, strictPools)) {
            const names = team.map((id) => state.players.find((player) => player.id === id)?.name ?? id);
            return err(
              'GROUP_GENDER_MISMATCH',
              'invalid team ' + names.join(' + ') + ' in Mixed group: every team must consist of 1 man and 1 woman',
            );
          }
        }
      }
    }
  }

  const assigned = generatingFinals
    ? planned.plans.map((plan, index) => ({
        ...plan,
        courtNumber: availableCourtNumbers[index % availableCourtNumbers.length] ?? availableCourtNumbers[0] ?? 1,
      }))
    : assignRankedCourts(planned.plans, availableCourtNumbers.slice(0, planned.plans.length));
  const matches = buildMatches(groupId, nextRound, assigned);

  if (grouped && groupId !== null) {
    const block = multiGroupBlockForRound(state, groupId, matches, {
      restExempt: options.multiGroupRestExempt ? new Set(options.multiGroupRestExempt) : undefined,
      allowRestOverride: options.allowMultiGroupRestOverride === true,
    });
    if (block) {
      return block.kind === 'busy'
        ? err('MULTI_GROUP_PLAYER_BUSY', `multi-group busy: ${block.name}`)
        : err('MULTI_GROUP_PLAYER_REST', `multi-group rest: ${block.name}`);
    }
  }

  const pairingMode = pairingModeFor(
    state.config.format,
    planned.americanoVariant,
    planned.mexicanoOption,
    planned.random,
    planned.useElo,
  );

  const nextState: TournamentState = withWaitingGroups(
    {
      ...state,
      status: 'live',
      config: {
        ...state.config,
        americanoVariant,
        mexicanoOption: planned.mexicanoOption,
        useElo: planned.useElo,
      },
      matches: [...state.matches, ...matches],
      groupRounds: {
        ...state.groupRounds,
        [groupId ?? OPEN_GROUP_KEY]: nextRound,
      },
    },
    withoutWaitingGroup(state, groupId),
  );

  return ok({
    state: nextState,
    round: {
      groupId,
      roundNumber: nextRound,
      pairingMode,
      matches,
      byes: sittingOut(pool, planned.plans),
    },
  });
}

/**
 * Closes a group's finished current round and marks the group as waiting for a free court
 * without advancing `groupRounds[groupId]`. The next `generateRound` call for that group
 * will start `groupRounds[groupId] + 1` and clear the waiting marker.
 */
export function closeGroupRound(state: TournamentState, groupId: string): Result<TournamentState> {
  if (state.status === 'completed') {
    return err('INVALID_STATE', 'cannot close a round for a completed tournament');
  }
  if (state.groups.length === 0 || !state.groups.some((group) => group.id === groupId)) {
    return err('INVALID_GROUP', `unknown group ${groupId}`);
  }
  if (isWaitingGroup(state, groupId)) {
    return ok(state);
  }
  const round = currentRoundOf(state, groupId);
  const current = state.matches.filter((match) => match.roundNumber === round && belongsToGroup(match, groupId));
  if (round < 1 || current.length === 0) {
    return err('INVALID_STATE', 'there is no active round to close for this group');
  }
  if (!current.every(isSettledMatch)) {
    return err('INVALID_STATE', 'all matches in the current round must be finished before closing the round');
  }
  return ok(withWaitingGroups(state, [...(state.waitingGroups ?? []), groupId]));
}

export function generateAllGroupRounds(
  state: TournamentState,
  options: Omit<GenerateRoundOptions, 'groupId'> = {},
): Result<{ state: TournamentState; rounds: GeneratedRound[] }> {
  if (state.groups.length === 0) {
    const generated = generateRound(state, options);
    if (!generated.ok) return generated;
    return ok({ state: generated.value.state, rounds: [generated.value.round] });
  }

  let next = state;
  const rounds: GeneratedRound[] = [];
  const playable = state.groups.filter((group) => {
    const eligible = eligiblePlayers(state.players, currentRoundOf(state, group.id) + 1, group.id);
    return eligible.length >= MIN_PLAYERS;
  });
  const sizes = playable.map(
    (group) => eligiblePlayers(state.players, currentRoundOf(state, group.id) + 1, group.id).length,
  );
  const shares = allocateCourts(sizes, openCourts(state.courts).length);

  for (const [index, group] of playable.entries()) {
    const share = shares[index] ?? 0;
    if (share < 1) {
      continue;
    }
    const generated = generateRound(next, { ...options, groupId: group.id, courtLimit: share });
    if (!generated.ok) {
      // A group held back by the multi-group clash/rest guard simply starts later.
      if (generated.error.code === 'MULTI_GROUP_PLAYER_BUSY' || generated.error.code === 'MULTI_GROUP_PLAYER_REST') {
        continue;
      }
      return generated;
    }
    next = generated.value.state;
    rounds.push(generated.value.round);
  }
  if (rounds.length === 0) {
    return err('INVALID_PLAYER_COUNT', `no group has at least ${MIN_PLAYERS} eligible players`);
  }
  return ok({ state: next, rounds });
}

function isZeroScore(scoreA: number | null, scoreB: number | null): boolean {
  return (scoreA ?? 0) === 0 && (scoreB ?? 0) === 0;
}

/** Winning side of a decided match, or null while unplayed or tied. */
function winningSide(scoreA: number | null, scoreB: number | null): 'A' | 'B' | null {
  if (scoreA === null || scoreB === null || isZeroScore(scoreA, scoreB) || scoreA === scoreB) {
    return null;
  }
  return scoreA > scoreB ? 'A' : 'B';
}

export function applyScore(
  state: TournamentState,
  matchIdValue: string,
  scoreA: unknown,
  scoreB: unknown,
): Result<TournamentState> {
  const match = state.matches.find((item) => item.id === matchIdValue);
  if (!match) {
    return err('MATCH_NOT_FOUND', `unknown match ${matchIdValue}`);
  }
  if (isVoidedMatch(match)) {
    return err('MATCH_VOIDED', 'this match is voided; restore it before editing its score');
  }
  const scores = validateScorePair(scoreA, scoreB, state.config.scoreMode, state.config.targetValue);
  if (!scores.ok) {
    return scores;
  }
  const nextA = scores.value.scoreA;
  const nextB = scores.value.scoreB;
  const knockout = match.stage !== undefined;
  if (knockout && nextA === nextB && nextA > 0) {
    return err('KNOCKOUT_TIE_NOT_ALLOWED', 'knockout matches require a winner (no tie allowed)');
  }

  const groupId = state.groups.length === 0 ? null : match.groupId;
  const currentRound = currentRoundOf(state, groupId);
  const isPastRound = match.roundNumber < currentRound;
  const groupMatches = state.matches.filter((item) => belongsToGroup(item, groupId));
  const laterMatches = groupMatches.filter((item) => item.roundNumber > match.roundNumber);
  const laterKnockoutMatches = laterMatches.filter((item) => item.stage !== undefined);
  const currentMatches = groupMatches.filter((item) => item.roundNumber === currentRound);
  const currentIsKnockout = currentMatches.some((item) => item.stage !== undefined);

  if (knockout && nextA === 0 && nextB === 0) {
    if (isPastRound || finalsStatus(state, groupId).finalsComplete) {
      return err('KNOCKOUT_RESET_NOT_ALLOWED', 'a decided knockout match of a completed final stage cannot be reset to 0:0');
    }
  }

  const winnerChanged = knockout && winningSide(match.scoreA, match.scoreB) !== winningSide(nextA, nextB);
  if (knockout && isPastRound && winnerChanged && laterMatches.some((item) => !isZeroScore(item.scoreA, item.scoreB))) {
    return err('KNOCKOUT_DOWNSTREAM_STARTED', 'the winner of this knockout match cannot change because a later final round already has scores');
  }

  if (nextA === 0 && nextB === 0 && isSettledMatch(match)) {
    const clash = reopenClash(state, matchIdValue);
    if (clash) {
      return err('MULTI_GROUP_REOPEN_CLASH', `multi-group reopen: ${personName(state, clash.person)}`);
    }
  }
  const reopenedCurrentRound = nextA === 0 && nextB === 0 && match.roundNumber === currentRound && isWaitingGroup(state, groupId);
  const updatedBase: TournamentState = {
    ...state,
    matches: state.matches.map((item) =>
      item.id === matchIdValue
        ? {
            ...item,
            scoreA: nextA,
            scoreB: nextB,
            status: nextA === 0 && nextB === 0 ? 'scheduled' : 'done',
          }
        : item,
    ),
  };
  const updated: TournamentState = reopenedCurrentRound
    ? withWaitingGroups(updatedBase, withoutWaitingGroup(updatedBase, groupId))
    : updatedBase;

  // Keep an unplayed later knockout round consistent with corrected earlier results.
  if (
    isPastRound &&
    currentIsKnockout &&
    laterKnockoutMatches.length > 0 &&
    laterKnockoutMatches.every((item) => isZeroScore(item.scoreA, item.scoreB)) &&
    state.status !== 'completed'
  ) {
    const rebuilt = recalculateCurrentRound(updated, groupId);
    if (rebuilt.ok) {
      return ok({ ...rebuilt.value.state, matches: stampFinishSequence(state.matches, rebuilt.value.state.matches) });
    }
  }
  return ok({ ...updated, matches: stampFinishSequence(state.matches, updated.matches) });
}

function zeroScore(match: Match): boolean {
  return isZeroScore(match.scoreA, match.scoreB);
}

/**
 * Rebuilds the current round of groupId when it is an unplayed (0 : 0) knockout round,
 * so it follows corrected or annulled earlier results. Returns the input state unchanged
 * when nothing can or needs to be rebuilt.
 */
export function rebuildUnplayedFinalRound(state: TournamentState, groupId: string | null): TournamentState {
  if (state.status === 'completed') {
    return state;
  }
  const current = currentRoundMatches(state, groupId);
  if (current.length === 0 || !current.some((item) => item.stage !== undefined)) {
    return state;
  }
  if (!current.every((item) => zeroScore(item) && !isVoidedMatch(item))) {
    return state;
  }
  const rebuilt = recalculateCurrentRound(state, groupId);
  return rebuilt.ok ? rebuilt.value.state : state;
}

/**
 * Voids (voided = true) or restores (voided = false) a match.
 * A voided match keeps its score but is excluded from standings and pairing history.
 * Decided knockout matches follow the same downstream lock as score corrections, and an
 * unplayed later final round is rebuilt when an earlier result stops or starts counting.
 */
export function setMatchVoided(state: TournamentState, matchIdValue: string, voided: boolean): Result<TournamentState> {
  const match = state.matches.find((item) => item.id === matchIdValue);
  if (!match) {
    return err('MATCH_NOT_FOUND', `unknown match ${matchIdValue}`);
  }
  if (state.status === 'completed') {
    return err('INVALID_STATE', 'cannot void or restore a match of a completed tournament');
  }
  if (isVoidedMatch(match) === voided) {
    return ok(state);
  }
  const knockout = match.stage !== undefined;
  const groupId = state.groups.length === 0 ? null : match.groupId;
  const currentRound = currentRoundOf(state, groupId);
  const isPastRound = match.roundNumber < currentRound;
  const groupMatches = state.matches.filter((item) => belongsToGroup(item, groupId));
  const laterMatches = groupMatches.filter((item) => item.roundNumber > match.roundNumber);
  const laterKnockoutMatches = laterMatches.filter((item) => item.stage !== undefined);
  const decided = knockout && isPlayedMatch({ ...match, voided: false }) && match.scoreA !== match.scoreB;

  if (decided && isPastRound && laterMatches.some((item) => !zeroScore(item))) {
    return err('KNOCKOUT_DOWNSTREAM_STARTED', 'this knockout match cannot be voided or restored because a later final round already has scores');
  }

  if (!voided && zeroScore(match)) {
    const clash = reopenClash(state, matchIdValue);
    if (clash) {
      return err('MULTI_GROUP_REOPEN_CLASH', `multi-group reopen: ${personName(state, clash.person)}`);
    }
  }
  const reopenedCurrentRound = !voided && zeroScore(match) && match.roundNumber === currentRound && isWaitingGroup(state, groupId);
  const updatedBase: TournamentState = {
    ...state,
    matches: state.matches.map((item) => {
      if (item.id !== matchIdValue) return item;
      if (voided) {
        return { ...item, voided: true, status: 'done' };
      }
      const { voided: _drop, ...rest } = item;
      void _drop;
      return { ...rest, status: zeroScore(item) ? 'scheduled' : 'done' };
    }),
  };
  const updated: TournamentState = reopenedCurrentRound
    ? withWaitingGroups(updatedBase, withoutWaitingGroup(updatedBase, groupId))
    : updatedBase;

  // Voiding an earlier knockout match leaves its stage without a decided winner, so the
  // unplayed later knockout round(s) built from that winner are rolled back instead of rebuilt.
  if (
    voided &&
    knockout &&
    isPastRound &&
    laterKnockoutMatches.length > 0 &&
    laterKnockoutMatches.every((item) => zeroScore(item) && !isVoidedMatch(item))
  ) {
    const rolledBack = rollbackUnplayedKnockoutRounds(updated, groupId, match.roundNumber);
    return ok({ ...rolledBack, matches: stampFinishSequence(state.matches, rolledBack.matches) });
  }

  if (isPastRound && laterKnockoutMatches.length > 0 && laterKnockoutMatches.every(zeroScore)) {
    const rebuilt = rebuildUnplayedFinalRound(updated, groupId);
    return ok({ ...rebuilt, matches: stampFinishSequence(state.matches, rebuilt.matches) });
  }
  return ok({ ...updated, matches: stampFinishSequence(state.matches, updated.matches) });
}

/**
 * Removes every knockout round of groupId after roundNumber and makes roundNumber the
 * current round again. Only call this when all of those later knockout matches are unplayed.
 */
function rollbackUnplayedKnockoutRounds(
  state: TournamentState,
  groupId: string | null,
  roundNumber: number,
): TournamentState {
  return {
    ...state,
    matches: state.matches.filter(
      (item) => !(belongsToGroup(item, groupId) && item.roundNumber > roundNumber && item.stage !== undefined),
    ),
    groupRounds: {
      ...state.groupRounds,
      [groupId ?? OPEN_GROUP_KEY]: roundNumber,
    },
  };
}

export function voidMatch(state: TournamentState, matchIdValue: string): Result<TournamentState> {
  return setMatchVoided(state, matchIdValue, true);
}

export function restoreMatch(state: TournamentState, matchIdValue: string): Result<TournamentState> {
  return setMatchVoided(state, matchIdValue, false);
}

function belongsToGroup(match: Match, groupId: string | null): boolean {
  return groupId === null ? match.groupId === null : match.groupId === groupId;
}

/** A match counts as unstarted while both scores are missing or 0 (0 : 0). */
function isUnstartedMatch(match: Match): boolean {
  return !isVoidedMatch(match) && (match.scoreA ?? 0) === 0 && (match.scoreB ?? 0) === 0;
}

function resolveRoundGroup(state: TournamentState, groupId: string | null): { ok: true; groupId: string | null } | { ok: false } {
  if (state.groups.length === 0) {
    return groupId === null ? { ok: true, groupId: null } : { ok: false };
  }
  if (groupId === null || !state.groups.some((group) => group.id === groupId)) {
    return { ok: false };
  }
  return { ok: true, groupId };
}

function currentRoundMatches(state: TournamentState, groupId: string | null): Match[] {
  if (isWaitingGroup(state, groupId)) {
    return [];
  }
  const round = currentRoundOf(state, groupId);
  return state.matches.filter((match) => match.roundNumber === round && belongsToGroup(match, groupId));
}

/**
 * True when the current round of `groupId` (or of the open tournament when `groupId === null`)
 * has at least one match and every match in it is still unstarted (0 : 0 / unscored),
 * so it can be regenerated from the updated standings after a past-round correction.
 */
export function canRecalculateCurrentRound(state: TournamentState, groupId: string | null): boolean {
  if (state.status === 'completed') {
    return false;
  }
  const resolved = resolveRoundGroup(state, groupId);
  if (!resolved.ok) {
    return false;
  }
  const matches = currentRoundMatches(state, resolved.groupId);
  return matches.length > 0 && matches.every(isUnstartedMatch);
}

/**
 * Removes the unstarted current round of `groupId` and generates it again with `generateRound`,
 * so Mexicano pairings follow the updated standings while Americano schedules, random rounds,
 * court priorities, and court availability keep their normal rules.
 * Refuses when any match of the current round already has a score.
 */
export function recalculateCurrentRound(
  state: TournamentState,
  groupId: string | null,
  options: GenerateRoundOptions = {},
): Result<{ state: TournamentState; round: GeneratedRound }> {
  const resolved = resolveRoundGroup(state, groupId);
  if (!resolved.ok) {
    return err('INVALID_GROUP', 'grouped tournaments recalculate rounds per group');
  }
  if (state.status === 'completed') {
    return err('INVALID_STATE', 'cannot recalculate a round of a completed tournament');
  }
  const target = resolved.groupId;
  const round = currentRoundOf(state, target);
  const matches = currentRoundMatches(state, target);
  if (matches.length === 0) {
    return err('INVALID_STATE', 'there is no current round to recalculate');
  }
  if (!matches.every(isUnstartedMatch)) {
    return err('INVALID_STATE', 'the current round already has a score and cannot be recalculated');
  }

  const removedIds = new Set(matches.map((match) => match.id));
  const rewound: TournamentState = {
    ...state,
    matches: state.matches.filter((match) => !removedIds.has(match.id)),
    groupRounds: {
      ...state.groupRounds,
      [target ?? OPEN_GROUP_KEY]: round - 1,
    },
  };
  const exempt = [...new Set(matches.flatMap((match) => [...match.teamA, ...match.teamB].map((id) => linkedPersonOf(id))))];
  const generated = generateRound(
    rewound,
    state.groups.length > 0
      ? { ...options, groupId: target, multiGroupRestExempt: exempt }
      : { ...options, groupId: undefined },
  );
  if (!generated.ok) {
    return generated;
  }
  return ok({ ...generated.value, state: { ...generated.value.state, matches: stampFinishSequence(state.matches, generated.value.state.matches) } });
}

export function addLateJoiner(
  state: TournamentState,
  player: { id: string; name: string; groupId?: string | null; gender?: PlayerGender },
): Result<TournamentState> {
  if (state.config.format === 'mexicano' && state.config.mexicanoOption === 'super8') {
    return err('LATE_JOIN_BLOCKED', 'late joiners are blocked in Super 8');
  }
  if (state.players.some((item) => item.id === player.id)) {
    return err('DUPLICATE_PLAYER_ID', `duplicate player id: ${player.id}`);
  }
  if (!isValidEngineId(player.id) || !isNonEmptyName(player.name)) {
    return err('INVALID_PLAYER', 'late joiner needs a valid id and name');
  }
  if (player.gender !== undefined && !isPlayerGender(player.gender)) {
    return err('INVALID_PLAYER', 'invalid gender for late joiner');
  }
  const requestedGender = sanitizePlayerGender(player.gender);
  const linkedGender = genderOfPerson(state.players, player.id);
  if (requestedGender && linkedGender && requestedGender !== linkedGender) {
    return err('GROUP_GENDER_MISMATCH', 'late joiner gender conflicts with another entry of the same person');
  }
  const gender = requestedGender ?? linkedGender;

  const groupId = state.groups.length === 0 ? null : (player.groupId ?? smallestGroupId(state));
  if (state.groups.length > 0 && (groupId === null || !state.groups.some((group) => group.id === groupId))) {
    return err('INVALID_GROUP', 'late joiner must belong to an existing group');
  }
  if (
    groupId !== null &&
    (!isGenderAllowedInGroup(gender, groupCategoryOf(state.groups, groupId)) ||
      !isPersonAllowedInGroup(state.players, player.id, groupCategoryOf(state.groups, groupId)))
  ) {
    return err('GROUP_GENDER_MISMATCH', 'late joiner gender is not allowed in the target group');
  }

  const current = currentRoundOf(state, groupId);
  const joinedFromRound = Math.max(1, current + 1);
  const nextPlayer: Player = {
    id: player.id,
    name: player.name.trim(),
    groupId,
    active: true,
    joinedFromRound,
    ...(gender ? { gender } : {}),
  };

  const mixedPools =
    gender === 'male'
      ? { ...state.mixedPools, [player.id]: 'A' as const }
      : gender === 'female'
        ? { ...state.mixedPools, [player.id]: 'B' as const }
        : state.mixedPools;

  return ok(
    reconcileScheduleOverrides(
      {
        ...state,
        players: [...state.players, nextPlayer],
        mixedPools,
      },
      groupId,
    ),
  );
}

function smallestGroupId(state: TournamentState): string | null {
  if (state.groups.length === 0) return null;
  let best = state.groups[0]?.id ?? null;
  let bestSize = Number.POSITIVE_INFINITY;
  for (const group of state.groups) {
    const size = state.players.filter((player) => player.active && player.groupId === group.id).length;
    if (size < bestSize) {
      best = group.id;
      bestSize = size;
    }
  }
  return best;
}

export function switchAmericanoVariant(state: TournamentState, variant: AmericanoVariant): Result<TournamentState> {
  if (state.config.format !== 'americano') {
    return err('FORMAT_LOCKED', 'Americano variant can only change on Americano tournaments');
  }
  if (variant !== 'team' && variant !== 'individual' && variant !== 'mixed') {
    return err('INVALID_INPUT', 'americano variant must be team, individual, or mixed');
  }
  return ok({
    ...state,
    config: { ...state.config, americanoVariant: variant },
  });
}

export function switchMexicanoOption(state: TournamentState, option: MexicanoAlgoInput): Result<TournamentState> {
  if (state.config.format !== 'mexicano') {
    return err('FORMAT_LOCKED', 'Mexicano option can only change on Mexicano tournaments');
  }
  const useElo = isEloAlgo(option);
  const mexicanoOption = useElo ? state.config.mexicanoOption : normalizeMexicanoOption(option);
  if (!useElo && !mexicanoOption) {
    return err('INVALID_INPUT', 'unknown Mexicano pairing option');
  }
  const resolvedOption = mexicanoOption ?? state.config.mexicanoOption;
  if (!useElo && resolvedOption === 'super8') {
    const active = state.players.filter((player) => player.active);
    if (state.groups.length === 0 && active.length !== SUPER8_PLAYER_COUNT) {
      return err('SUPER8_REQUIRES_EIGHT', 'Super 8 requires exactly 8 players');
    }
  }
  if (!useElo && resolvedOption === 'team') {
    const active = state.players.filter((player) => player.active);
    const pools =
      state.groups.length === 0
        ? [active]
        : state.groups.map((group) => active.filter((player) => player.groupId === group.id));
    for (const pool of pools) {
      if (pool.length >= MIN_PLAYERS && pool.length % 2 === 1) {
        return err('INVALID_PLAYER_COUNT', 'Team Mexicano requires an even number of active players per group');
      }
    }
  }
  return ok({
    ...state,
    config: {
      ...state.config,
      mexicanoOption: resolvedOption,
      useElo,
    },
  });
}

export function finishTournament(state: TournamentState): Result<TournamentState> {
  if (state.status === 'completed') {
    return ok(state);
  }
  return ok({ ...state, status: 'completed' });
}

export function reopenTournament(state: TournamentState): Result<TournamentState> {
  if (state.status !== 'completed') {
    return ok(state);
  }
  return ok({ ...state, status: 'live' });
}

export function moveMatchCourt(state: TournamentState, matchIdValue: string, courtNumber: number): Result<TournamentState> {
  const match = state.matches.find((item) => item.id === matchIdValue);
  if (!match) {
    return err('MATCH_NOT_FOUND', `unknown match ${matchIdValue}`);
  }
  const court = state.courts.find((item) => item.number === courtNumber);
  if (!court || court.closed) {
    return err('INVALID_COURT', `court ${courtNumber} is not available`);
  }
  return ok({
    ...state,
    matches: state.matches.map((item) => (item.id === matchIdValue ? { ...item, courtNumber } : item)),
  });
}

export function setCourtClosed(state: TournamentState, courtNumber: number, closed: boolean): Result<TournamentState> {
  const court = state.courts.find((item) => item.number === courtNumber);
  if (!court) {
    return err('INVALID_COURT', `unknown court ${courtNumber}`);
  }
  const nextCourts = state.courts.map((item) => (item.number === courtNumber ? { ...item, closed } : item));
  if (openCourts(nextCourts).length === 0) {
    return err('INVALID_COURT', 'at least one court must stay open');
  }
  return ok({ ...state, courts: nextCourts });
}

export { computeStandings, computeTeamStandings, mergeGroups, renameGroup };
