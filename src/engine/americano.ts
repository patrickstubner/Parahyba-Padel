import { pairKey } from './ids.ts';
import { fixedTeamsOf } from './standings.ts';
import type { CourtPlan, MixedPool } from './types.ts';

const AMERICANO_4: Array<[[number, number], [number, number]]> = [
  [
    [0, 1],
    [2, 3],
  ],
  [
    [0, 2],
    [1, 3],
  ],
  [
    [0, 3],
    [1, 2],
  ],
];

export const AMERICANO_8_SCHEDULE: Array<[[number, number], [number, number], [number, number], [number, number]]> = [
  [
    [0, 1],
    [2, 3],
    [4, 5],
    [6, 7],
  ],
  [
    [0, 2],
    [4, 6],
    [1, 3],
    [5, 7],
  ],
  [
    [0, 3],
    [5, 6],
    [1, 2],
    [4, 7],
  ],
  [
    [0, 4],
    [1, 5],
    [2, 6],
    [3, 7],
  ],
  [
    [0, 5],
    [2, 7],
    [1, 4],
    [3, 6],
  ],
  [
    [0, 6],
    [3, 5],
    [1, 7],
    [2, 4],
  ],
  [
    [0, 7],
    [1, 6],
    [2, 5],
    [3, 4],
  ],
];

export function teamAmericanoMeta(
  playerCount: number,
  courts: number,
  maxRoundsLimit: number | null,
): { teams: number; fullRounds: number; plannedRounds: number; isPartial: boolean; oddExtra: boolean } {
  const teams = Math.floor(playerCount / 2);
  const oddExtra = playerCount % 2 === 1;
  if (teams < 2) {
    return { teams, fullRounds: 0, plannedRounds: 0, isPartial: false, oddExtra };
  }
  const maxMatchesPerRound = Math.max(1, Math.min(courts, Math.floor(teams / 2)));
  const bergerRounds = teams % 2 === 0 ? teams - 1 : teams;
  const totalEdges = (teams * (teams - 1)) / 2;
  const fullRounds = maxMatchesPerRound >= Math.floor(teams / 2) ? bergerRounds : Math.ceil(totalEdges / maxMatchesPerRound);
  const plannedRounds = maxRoundsLimit && maxRoundsLimit > 0 ? Math.min(maxRoundsLimit, fullRounds) : fullRounds;
  return { teams, fullRounds, plannedRounds, isPartial: plannedRounds < fullRounds, oddExtra };
}

function bergerPairings(teamCount: number, round: number): Array<[number, number]> {
  const n = teamCount % 2 === 0 ? teamCount : teamCount + 1;
  const totalRounds = n - 1;
  const r = (((round - 1) % totalRounds) + totalRounds) % totalRounds;
  const arr: Array<number | null> = [0];
  for (let i = 1; i < n; i += 1) {
    const idx = ((i - 1 + r) % (n - 1)) + 1;
    arr.push(idx < teamCount ? idx : null);
  }
  const pairs: Array<[number, number]> = [];
  for (let i = 0; i < n / 2; i += 1) {
    const a = arr[i];
    const b = arr[n - 1 - i];
    if (a !== null && a !== undefined && b !== null && b !== undefined) {
      pairs.push([a, b]);
    }
  }
  return pairs;
}

export function planTeamAmericano(round: number, pool: string[], maxCourts: number): CourtPlan[] {
  const teams = fixedTeamsOf(pool);
  const teamCount = teams.length;
  if (teamCount < 2 || maxCourts < 1) {
    return [];
  }
  const cap = Math.min(maxCourts, Math.floor(teamCount / 2));
  if (cap < 1) {
    return [];
  }

  if (cap >= Math.floor(teamCount / 2)) {
    return bergerPairings(teamCount, round)
      .slice(0, cap)
      .flatMap(([a, b]) => {
        const teamA = teams[a];
        const teamB = teams[b];
        return teamA && teamB ? [{ teamA, teamB }] : [];
      });
  }

  const played = new Array<number>(teamCount).fill(0);
  const used = new Set<string>();
  const totalEdges = (teamCount * (teamCount - 1)) / 2;
  const edgeKey = (a: number, b: number) => (a < b ? `${a}:${b}` : `${b}:${a}`);

  const pairSubset = (list: number[], allowRepeat: boolean): Array<[number, number]> | null => {
    if (list.length === 0) return [];
    const first = list[0];
    if (first === undefined) return [];
    const rest = list.slice(1);
    for (let i = 0; i < rest.length; i += 1) {
      const mate = rest[i];
      if (mate === undefined) continue;
      if (!allowRepeat && used.has(edgeKey(first, mate))) continue;
      const sub = pairSubset([...rest.slice(0, i), ...rest.slice(i + 1)], allowRepeat);
      if (sub) return [[first, mate], ...sub];
    }
    return null;
  };

  let lastRoundPlans: CourtPlan[] = [];
  for (let r = 1; r <= round; r += 1) {
    if (used.size >= totalEdges) used.clear();
    const order = Array.from({ length: teamCount }, (_, i) => i).sort(
      (a, b) => (played[a] ?? 0) - (played[b] ?? 0) || ((a + r) % teamCount) - ((b + r) % teamCount),
    );
    const active = order.slice(0, cap * 2);
    const chosen = pairSubset(active, false) ?? pairSubset(active, true) ?? [];
    for (const [a, b] of chosen) {
      used.add(edgeKey(a, b));
      played[a] = (played[a] ?? 0) + 1;
      played[b] = (played[b] ?? 0) + 1;
    }
    lastRoundPlans = chosen.flatMap(([a, b]) => {
      const teamA = teams[a];
      const teamB = teams[b];
      return teamA && teamB ? [{ teamA, teamB }] : [];
    });
  }
  return lastRoundPlans;
}

export function planMixedAmericano(
  round: number,
  pool: string[],
  maxCourts: number,
  mixedPools?: Record<string, MixedPool>,
  strictMixed = false,
): CourtPlan[] {
  const poolA: string[] = [];
  const poolB: string[] = [];
  pool.forEach((player, index) => {
    const explicit = mixedPools?.[player];
    const tag = strictMixed ? explicit : (explicit ?? (index % 2 === 0 ? 'A' : 'B'));
    if (tag === 'A') poolA.push(player);
    else if (tag === 'B') poolB.push(player);
  });
  const courts = Math.min(maxCourts, Math.floor(poolA.length / 2), Math.floor(poolB.length / 2));
  if (courts < 1) {
    return [];
  }
  const need = courts * 2;
  const shiftA = poolA.length > need ? ((round - 1) * (poolA.length - need)) % poolA.length : 0;
  const shiftB = poolB.length > need ? ((round - 1) * (poolB.length - need)) % poolB.length : 0;
  const actA = Array.from({ length: need }, (_, i) => poolA[(i + shiftA) % poolA.length]).filter(
    (player): player is string => player !== undefined,
  );
  const actB = Array.from({ length: need }, (_, i) => poolB[(i + shiftB) % poolB.length]).filter(
    (player): player is string => player !== undefined,
  );
  if (actA.length !== need || actB.length !== need) {
    return [];
  }
  const rotB = (round - 1) % need;
  const pairs: Array<[string, string]> = actA.map((a, i) => {
    const partner = actB[(i + rotB) % need];
    return [a, partner ?? actB[0] ?? a];
  });
  // Pair the `need` M+F teams into `courts` disjoint matches using Berger round-robin
  // rotation so no pair ever appears twice on the same round.
  const oppRound = Math.floor((round - 1) / Math.max(1, need)) + 1;
  return bergerPairings(need, oppRound)
    .slice(0, courts)
    .flatMap(([idxA, idxB]) => {
      const p1 = pairs[idxA];
      const p2 = pairs[idxB];
      return p1 && p2 ? [{ teamA: p1, teamB: p2 }] : [];
    });
}

export function planIndividualAmericano(round: number, pool: string[], maxCourts: number): CourtPlan[] {
  if (pool.length < 4 || maxCourts < 1) {
    return [];
  }
  if (pool.length === 8 && maxCourts >= 2) {
    const schedule = AMERICANO_8_SCHEDULE[(round - 1) % AMERICANO_8_SCHEDULE.length];
    if (!schedule) return [];
    const [a1, b1, a2, b2] = schedule;
    const plans: CourtPlan[] = [];
    const t = (pair: [number, number]): [string, string] | null => {
      const a = pool[pair[0]];
      const b = pool[pair[1]];
      return a && b ? [a, b] : null;
    };
    const teamA1 = t(a1);
    const teamB1 = t(b1);
    const teamA2 = t(a2);
    const teamB2 = t(b2);
    if (teamA1 && teamB1) plans.push({ teamA: teamA1, teamB: teamB1 });
    if (teamA2 && teamB2) plans.push({ teamA: teamA2, teamB: teamB2 });
    return plans;
  }

  const playerCount = pool.length;
  const shift = ((round - 1) * Math.max(1, playerCount - maxCourts * 4)) % playerCount;
  const rotated = pool.map((_, i) => pool[(i + shift) % playerCount]).filter((player): player is string => player !== undefined);
  const playing = rotated.slice(0, maxCourts * 4);
  const order = playing.map((_, i) => playing[(i + (round - 1)) % playing.length]).filter((player): player is string => player !== undefined);
  const plans: CourtPlan[] = [];
  for (let court = 0; court < maxCourts; court += 1) {
    const four = order.slice(court * 4, court * 4 + 4);
    if (four.length < 4) break;
    const split = AMERICANO_4[(round - 1 + court) % AMERICANO_4.length];
    if (!split) continue;
    const [pairA, pairB] = split;
    const a0 = four[pairA[0]];
    const a1 = four[pairA[1]];
    const b0 = four[pairB[0]];
    const b1 = four[pairB[1]];
    if (a0 && a1 && b0 && b1) {
      plans.push({ teamA: [a0, a1], teamB: [b0, b1] });
    }
  }
  return plans;
}

export function partnerPairsOf(plans: readonly CourtPlan[]): string[] {
  return plans.flatMap((plan) => [pairKey(plan.teamA[0], plan.teamA[1]), pairKey(plan.teamB[0], plan.teamB[1])]);
}
