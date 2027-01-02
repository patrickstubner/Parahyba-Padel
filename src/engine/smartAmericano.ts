import { planIndividualAmericano, planMixedAmericano, planTeamAmericano } from './americano.ts';
import { avoidDuplicatePersons, plansHaveDuplicatePerson } from './duplicatePerson.ts';
import { isMixedGroup, isMixedPair, isStrictMixedGroup, mixedFixedOrder, resolveMixedPools } from './gender.ts';
import { pairKey } from './ids.ts';
import { isPlayedMatch, isVoidedMatch } from './scoring.ts';
import { fixedTeamsOf } from './standings.ts';
import { currentHolderOf, personOf } from './substitutePlayer.ts';
import type { AmericanoVariant, CourtPlan, Match, TournamentState } from './types.ts';

function belongsToGroup(groupId: string | null, matchGroupId: string | null): boolean {
  return groupId === null ? matchGroupId === null : matchGroupId === groupId;
}

/** True when a player record has been permanently replaced via injury substitution. */
export function isSubstitutedOut(state: TournamentState, playerId: string): boolean {
  return currentHolderOf(state, playerId) !== playerId;
}

function normalizedPairKey(a: string, b: string): string {
  return pairKey(a, b);
}

function matchupKey(teamA: readonly [string, string], teamB: readonly [string, string]): string {
  const a = normalizedPairKey(teamA[0], teamA[1]);
  const b = normalizedPairKey(teamB[0], teamB[1]);
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

function resolveLineageTeam(state: TournamentState, team: readonly [string, string]): [string, string] {
  return [currentHolderOf(state, team[0]), currentHolderOf(state, team[1])];
}

function canonicalPlansFor(
  round: number,
  pool: string[],
  maxCourts: number,
  variant: AmericanoVariant,
  mixedPools: TournamentState['mixedPools'],
  strictMixed = false,
): CourtPlan[] {
  if (variant === 'individual') {
    return planIndividualAmericano(round, pool, maxCourts);
  }
  if (variant === 'mixed') {
    return planMixedAmericano(round, pool, maxCourts, mixedPools, strictMixed);
  }
  return planTeamAmericano(round, pool, maxCourts);
}

interface CandidatePlan {
  plan: CourtPlan;
  key: string;
  players: [string, string, string, string];
  canonicalRound: number;
  gamesSum: number;
  partnerRepeats: number;
}

function selectBestDisjointCandidates(
  candidates: readonly CandidatePlan[],
  maxCourts: number,
): CourtPlan[] {
  if (candidates.length === 0 || maxCourts < 1) {
    return [];
  }
  const capped = candidates.slice(0, 48);
  let bestCount = 0;
  let bestPartnerRepeats = Number.POSITIVE_INFINITY;
  let bestGamesSum = Number.POSITIVE_INFINITY;
  let bestRoundSum = Number.POSITIVE_INFINITY;
  let bestPicked: CandidatePlan[] = [];
  const picked: CandidatePlan[] = [];
  const used = new Set<string>();
  let visited = 0;
  const MAX_VISITS = 4000;

  function isBetter(count: number, pRep: number, gSum: number, rSum: number): boolean {
    if (count !== bestCount) return count > bestCount;
    if (pRep !== bestPartnerRepeats) return pRep < bestPartnerRepeats;
    if (gSum !== bestGamesSum) return gSum < bestGamesSum;
    return rSum < bestRoundSum;
  }

  function dfs(index: number, pRep: number, gSum: number, rSum: number): void {
    visited += 1;
    if (visited > MAX_VISITS) return;
    if (isBetter(picked.length, pRep, gSum, rSum)) {
      bestCount = picked.length;
      bestPartnerRepeats = pRep;
      bestGamesSum = gSum;
      bestRoundSum = rSum;
      bestPicked = [...picked];
    }
    if (picked.length >= maxCourts || index >= capped.length) {
      return;
    }
    if (picked.length + (capped.length - index) < bestCount) {
      return;
    }
    for (let i = index; i < capped.length; i += 1) {
      const cand = capped[i]!;
      if (cand.players.some((id) => used.has(id))) {
        continue;
      }
      for (const id of cand.players) used.add(id);
      picked.push(cand);
      dfs(i + 1, pRep + cand.partnerRepeats, gSum + cand.gamesSum, rSum + cand.canonicalRound);
      picked.pop();
      for (const id of cand.players) used.delete(id);
      if (visited > MAX_VISITS) return;
    }
  }

  dfs(0, 0, 0, 0);
  return bestPicked.map((item) => item.plan);
}

function fallbackTeamPlans(
  activePool: readonly string[],
  usedPlayers: ReadonlySet<string>,
  playedKeys: ReadonlySet<string>,
  gamesPlayed: ReadonlyMap<string, number>,
  limit: number,
): CourtPlan[] {
  const freeTeams = fixedTeamsOf(activePool).filter(([a, b]) => !usedPlayers.has(a) && !usedPlayers.has(b));
  if (freeTeams.length < 2 || limit < 1) {
    return [];
  }
  const ordered = freeTeams
    .map((team, index) => ({
      team,
      index,
      games: (gamesPlayed.get(team[0]) ?? 0) + (gamesPlayed.get(team[1]) ?? 0),
    }))
    .sort((a, b) => a.games - b.games || a.index - b.index);

  const taken = new Set<number>();
  const plans: CourtPlan[] = [];
  for (let pass = 0; pass < 2 && plans.length < limit; pass += 1) {
    const allowRepeat = pass === 1;
    for (let i = 0; i < ordered.length && plans.length < limit; i += 1) {
      if (taken.has(i)) continue;
      const first = ordered[i]!;
      for (let j = i + 1; j < ordered.length; j += 1) {
        if (taken.has(j)) continue;
        const second = ordered[j]!;
        const plan: CourtPlan = { teamA: first.team, teamB: second.team };
        if (plansHaveDuplicatePerson([plan])) continue;
        if (!allowRepeat && playedKeys.has(matchupKey(plan.teamA, plan.teamB))) continue;
        taken.add(i);
        taken.add(j);
        plans.push(plan);
        break;
      }
    }
  }
  return plans;
}

function hasDivergedFromCanonical(
  state: TournamentState,
  activePool: string[],
  variant: AmericanoVariant,
  playedMatches: readonly Match[],
  mixedPools: TournamentState['mixedPools'],
  strictMixed: boolean,
): boolean {
  if (playedMatches.length === 0) {
    return false;
  }
  const activeSet = new Set(activePool);
  const fullCourts = Math.max(1, Math.floor(activePool.length / 4));
  const roundsCache = new Map<number, Set<string>>();

  for (const match of playedMatches) {
    const teamA = resolveLineageTeam(state, match.teamA);
    const teamB = resolveLineageTeam(state, match.teamB);
    if (![...teamA, ...teamB].every((id) => activeSet.has(id))) {
      return true;
    }
    let expected = roundsCache.get(match.roundNumber);
    if (!expected) {
      const plans = canonicalPlansFor(match.roundNumber, activePool, fullCourts, variant, mixedPools, strictMixed);
      expected = new Set(plans.map((plan) => matchupKey(plan.teamA, plan.teamB)));
      roundsCache.set(match.roundNumber, expected);
    }
    if (!expected.has(matchupKey(teamA, teamB))) {
      return true;
    }
  }
  return false;
}

/**
 * History-aware Americano round planner used when a group has temporarily absent players
 * or has diverged from the canonical schedule due to earlier absences/re-enables.
 *
 * Returns null when the standard deterministic Americano planner should be used unchanged.
 */
export function planSmartAmericanoRound(
  state: TournamentState,
  groupId: string | null,
  roundNumber: number,
  inputPool: string[],
  maxCourts: number,
  variant: AmericanoVariant,
  extraPlayedMatches: readonly Match[] = [],
): CourtPlan[] | null {
  const activePool =
    variant === 'team' && isStrictMixedGroup(state, groupId)
      ? mixedFixedOrder(state, groupId, inputPool, true)
      : inputPool;
  if (state.config.format !== 'americano' || activePool.length < 4 || maxCourts < 1) {
    return null;
  }
  const strictMixed = isStrictMixedGroup(state, groupId);
  const effectiveVariant: AmericanoVariant = variant !== 'team' && isMixedGroup(state, groupId) ? 'mixed' : variant;
  const effectiveMixedPools = resolveMixedPools(state.players, state.mixedPools, strictMixed, groupId);

  const hasDisabled = state.players.some(
    (player) =>
      !player.active &&
      !isSubstitutedOut(state, player.id) &&
      belongsToGroup(groupId, player.groupId),
  );

  const playedMatches = [...state.matches, ...extraPlayedMatches].filter(
    (match) =>
      belongsToGroup(groupId, match.groupId) &&
      match.stage === undefined &&
      !isVoidedMatch(match) &&
      isPlayedMatch(match),
  );

  if (!hasDisabled && !hasDivergedFromCanonical(state, activePool, effectiveVariant, playedMatches, effectiveMixedPools, strictMixed)) {
    return null;
  }

  const canonicalPool = state.players
    .filter(
      (player) =>
        !isSubstitutedOut(state, player.id) &&
        player.joinedFromRound <= roundNumber &&
        belongsToGroup(groupId, player.groupId),
    )
    .map((player) => player.id);

  const orderedCanonicalPool =
    effectiveVariant === 'team' && strictMixed ? mixedFixedOrder(state, groupId, canonicalPool, true) : canonicalPool;

  const activeSet = new Set(activePool);
  const gamesPlayed = new Map<string, number>();
  for (const id of activePool) {
    gamesPlayed.set(id, 0);
  }
  const playedKeys = new Set<string>();
  const partnerCounts = new Map<string, number>();

  for (const match of playedMatches) {
    const teamA = resolveLineageTeam(state, match.teamA);
    const teamB = resolveLineageTeam(state, match.teamB);
    playedKeys.add(matchupKey(teamA, teamB));
    const pA = normalizedPairKey(teamA[0], teamA[1]);
    const pB = normalizedPairKey(teamB[0], teamB[1]);
    partnerCounts.set(pA, (partnerCounts.get(pA) ?? 0) + 1);
    partnerCounts.set(pB, (partnerCounts.get(pB) ?? 0) + 1);
    for (const id of [...teamA, ...teamB]) {
      if (gamesPlayed.has(id)) {
        gamesPlayed.set(id, (gamesPlayed.get(id) ?? 0) + 1);
      }
    }
  }

  const fullCourts = Math.max(1, Math.floor(orderedCanonicalPool.length / 4));
  const horizon = Math.max(orderedCanonicalPool.length + 4, roundNumber + 6, 12);
  const seenCandidateKeys = new Set<string>();
  const candidates: CandidatePlan[] = [];

  for (let r = 1; r <= horizon; r += 1) {
    const plans = canonicalPlansFor(r, orderedCanonicalPool, fullCourts, effectiveVariant, effectiveMixedPools, strictMixed);
    for (const plan of plans) {
      const players: [string, string, string, string] = [
        plan.teamA[0],
        plan.teamA[1],
        plan.teamB[0],
        plan.teamB[1],
      ];
      if (!players.every((id) => activeSet.has(id))) continue;
      if (plansHaveDuplicatePerson([plan])) continue;
      if (strictMixed && (!isMixedPair(plan.teamA, effectiveMixedPools) || !isMixedPair(plan.teamB, effectiveMixedPools))) continue;
      const key = matchupKey(plan.teamA, plan.teamB);
      if (playedKeys.has(key) || seenCandidateKeys.has(key)) continue;
      seenCandidateKeys.add(key);

      const gamesSum = players.reduce((sum, id) => sum + (gamesPlayed.get(id) ?? 0), 0);
      const partnerRepeats =
        variant === 'team'
          ? 0
          : (partnerCounts.get(normalizedPairKey(plan.teamA[0], plan.teamA[1])) ?? 0) +
            (partnerCounts.get(normalizedPairKey(plan.teamB[0], plan.teamB[1])) ?? 0);

      candidates.push({
        plan,
        key,
        players,
        canonicalRound: r,
        gamesSum,
        partnerRepeats,
      });
    }
  }

  // Also include direct unplayed matchups for Team Americano so every pair of active teams is considered.
  if (variant === 'team') {
    const teams = fixedTeamsOf(activePool);
    for (let i = 0; i < teams.length; i += 1) {
      for (let j = i + 1; j < teams.length; j += 1) {
        const teamA = teams[i]!;
        const teamB = teams[j]!;
        const plan: CourtPlan = { teamA, teamB };
        if (plansHaveDuplicatePerson([plan])) continue;
        if (strictMixed && (!isMixedPair(teamA, effectiveMixedPools) || !isMixedPair(teamB, effectiveMixedPools))) continue;
        const key = matchupKey(teamA, teamB);
        if (playedKeys.has(key) || seenCandidateKeys.has(key)) continue;
        seenCandidateKeys.add(key);
        const players: [string, string, string, string] = [teamA[0], teamA[1], teamB[0], teamB[1]];
        const gamesSum = players.reduce((sum, id) => sum + (gamesPlayed.get(id) ?? 0), 0);
        candidates.push({
          plan,
          key,
          players,
          canonicalRound: horizon + 1,
          gamesSum,
          partnerRepeats: 0,
        });
      }
    }
  }

  candidates.sort(
    (a, b) =>
      a.partnerRepeats - b.partnerRepeats ||
      a.gamesSum - b.gamesSum ||
      a.canonicalRound - b.canonicalRound,
  );

  const selected = selectBestDisjointCandidates(candidates, maxCourts);
  const usedPlayers = new Set(selected.flatMap((plan) => [...plan.teamA, ...plan.teamB]));

  if (selected.length < maxCourts) {
    const remainingCourts = maxCourts - selected.length;
    if (variant === 'team') {
      const extra = fallbackTeamPlans(activePool, usedPlayers, playedKeys, gamesPlayed, remainingCourts);
      selected.push(...extra);
    } else {
      const freePool = activePool
        .filter((id) => !usedPlayers.has(id))
        .sort((a, b) => (gamesPlayed.get(a) ?? 0) - (gamesPlayed.get(b) ?? 0));
      if (freePool.length >= 4) {
        const extra = canonicalPlansFor(roundNumber, freePool, remainingCourts, effectiveVariant, effectiveMixedPools, strictMixed);
        const safeExtra = plansHaveDuplicatePerson(extra)
          ? avoidDuplicatePersons(extra, freePool, false, strictMixed ? effectiveMixedPools : undefined)
          : extra;
        selected.push(...safeExtra.slice(0, remainingCourts));
      }
    }
  }

  // Final duplicate-person safety net.
  const finalPlans = plansHaveDuplicatePerson(selected)
    ? avoidDuplicatePersons(selected, activePool, variant === 'team', strictMixed ? effectiveMixedPools : undefined)
    : selected;

  // Ensure no duplicate person across any match in the round (defensive check).
  const usedPersons = new Set<string>();
  const clean: CourtPlan[] = [];
  for (const plan of finalPlans) {
    if (strictMixed && (!isMixedPair(plan.teamA, effectiveMixedPools) || !isMixedPair(plan.teamB, effectiveMixedPools))) continue;
    const ids = [...plan.teamA, ...plan.teamB];
    const persons = ids.map((id) => personOf(id));
    if (new Set(persons).size !== 4) continue;
    if (persons.some((person) => usedPersons.has(person))) continue;
    for (const person of persons) usedPersons.add(person);
    clean.push(plan);
  }
  return clean;
}
