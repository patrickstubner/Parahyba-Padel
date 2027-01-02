import { AMERICANO_8_SCHEDULE } from './americano.ts';
import { pairKey } from './ids.ts';
import { shuffle } from './rng.ts';
import { isPlayedMatch } from './scoring.ts';
import { playedCountMap, pointsMap, rankIndexMap } from './standings.ts';
import type { CourtPlan, Match, MexicanoOption, MixedPool, StandingRow, TeamStandingRow } from './types.ts';
import { SUPER8_PLAYER_COUNT } from './types.ts';

const TEAM_SPLITS: Array<[[number, number], [number, number]]> = [
  [
    [0, 3],
    [1, 2],
  ],
  [
    [0, 2],
    [1, 3],
  ],
  [
    [0, 1],
    [2, 3],
  ],
];

type PlanMode = 'rotation' | 'elo' | 'swiss2';

export interface HistoryCounts {
  partner: Map<string, number>;
  opponent: Map<string, number>;
}

export function buildHistoryCounts(pool: readonly string[], history: readonly Match[]): HistoryCounts {
  const inPool = new Set(pool);
  const partner = new Map<string, number>();
  const opponent = new Map<string, number>();
  const inc = (map: Map<string, number>, a: string, b: string) => {
    const key = pairKey(a, b);
    map.set(key, (map.get(key) ?? 0) + 1);
  };
  for (const match of history) {
    if (!isPlayedMatch(match)) continue;
    if (
      !inPool.has(match.teamA[0]) ||
      !inPool.has(match.teamA[1]) ||
      !inPool.has(match.teamB[0]) ||
      !inPool.has(match.teamB[1])
    ) {
      continue;
    }
    inc(partner, match.teamA[0], match.teamA[1]);
    inc(partner, match.teamB[0], match.teamB[1]);
    for (const a of match.teamA) {
      for (const b of match.teamB) {
        inc(opponent, a, b);
      }
    }
  }
  return { partner, opponent };
}

export function computeEloRatings(pool: readonly string[], history: readonly Match[]): Map<string, number> {
  const inPool = new Set(pool);
  const elo = new Map<string, number>(pool.map((player) => [player, 1000]));
  const played = history
    .filter(
      (match) =>
        isPlayedMatch(match) &&
        inPool.has(match.teamA[0]) &&
        inPool.has(match.teamA[1]) &&
        inPool.has(match.teamB[0]) &&
        inPool.has(match.teamB[1]),
    )
    .map((match, index) => ({ match, index }))
    .sort((a, b) => a.match.roundNumber - b.match.roundNumber || a.match.courtNumber - b.match.courtNumber || a.index - b.index)
    .map((item) => item.match);

  for (const match of played) {
    if (match.scoreA === null || match.scoreB === null) continue;
    const rating = (player: string) => elo.get(player) ?? 1000;
    const ratingA = (rating(match.teamA[0]) + rating(match.teamA[1])) / 2;
    const ratingB = (rating(match.teamB[0]) + rating(match.teamB[1])) / 2;
    const expectedA = 1 / (1 + 10 ** ((ratingB - ratingA) / 400));
    const total = match.scoreA + match.scoreB;
    const actualA = total === 0 ? 0.5 : match.scoreA / total;
    const delta = 120 * (actualA - expectedA);
    for (const player of match.teamA) elo.set(player, rating(player) + delta);
    for (const player of match.teamB) elo.set(player, rating(player) - delta);
  }
  return elo;
}

function combinations(n: number, k: number): number[][] {
  const out: number[][] = [];
  const current: number[] = [];
  const rec = (start: number) => {
    if (current.length === k) {
      out.push([...current]);
      return;
    }
    for (let i = start; i < n; i += 1) {
      current.push(i);
      rec(i + 1);
      current.pop();
    }
  };
  rec(0);
  return out;
}

function courtCost(
  mode: PlanMode,
  four: string[],
  split: [[number, number], [number, number]],
  courtIdx: number,
  orderIdx: Map<string, number>,
  counts: HistoryCounts,
  value: Map<string, number>,
  windowWeight: number,
): number {
  const teamA = split[0].map((index) => four[index]).filter((player): player is string => player !== undefined);
  const teamB = split[1].map((index) => four[index]).filter((player): player is string => player !== undefined);
  if (teamA.length !== 2 || teamB.length !== 2) {
    return Number.POSITIVE_INFINITY;
  }
  let cost = 0;
  cost += 1000 * (counts.partner.get(pairKey(teamA[0]!, teamA[1]!)) ?? 0);
  cost += 1000 * (counts.partner.get(pairKey(teamB[0]!, teamB[1]!)) ?? 0);
  for (const a of teamA) {
    for (const b of teamB) {
      cost += 120 * (counts.opponent.get(pairKey(a, b)) ?? 0);
    }
  }
  if (mode === 'swiss2') return cost;
  const valueA = (value.get(teamA[0]!) ?? 0) + (value.get(teamA[1]!) ?? 0);
  const valueB = (value.get(teamB[0]!) ?? 0) + (value.get(teamB[1]!) ?? 0);
  cost += (mode === 'elo' ? 1.5 : 8) * Math.abs(valueA - valueB);
  if (mode === 'rotation') {
    const mid = 4 * courtIdx + 1.5;
    for (const player of four) {
      cost += windowWeight * Math.abs((orderIdx.get(player) ?? 0) - mid);
    }
  } else {
    const vals = four.map((player) => value.get(player) ?? 1000);
    cost += 2.0 * (Math.max(...vals) - Math.min(...vals));
  }
  return cost;
}

function bestSplit(
  mode: PlanMode,
  four: string[],
  courtIdx: number,
  orderIdx: Map<string, number>,
  counts: HistoryCounts,
  value: Map<string, number>,
  windowWeight: number,
  crossOnly: boolean,
): { split: [[number, number], [number, number]]; cost: number } {
  let best: { split: [[number, number], [number, number]]; cost: number } | null = null;
  for (let s = 0; s < TEAM_SPLITS.length; s += 1) {
    if (crossOnly && s === 2) continue;
    const split = TEAM_SPLITS[s];
    if (!split) continue;
    const cost = courtCost(mode, four, split, courtIdx, orderIdx, counts, value, windowWeight);
    if (!best || cost < best.cost - 1e-9) {
      best = { split, cost };
    }
  }
  return best ?? { split: TEAM_SPLITS[0]!, cost: Number.POSITIVE_INFINITY };
}

function toPlan(four: string[], split: [[number, number], [number, number]]): CourtPlan | null {
  const a0 = four[split[0][0]];
  const a1 = four[split[0][1]];
  const b0 = four[split[1][0]];
  const b1 = four[split[1][1]];
  if (!a0 || !a1 || !b0 || !b1) return null;
  return { teamA: [a0, a1], teamB: [b0, b1] };
}

function planCourts(
  mode: PlanMode,
  active: string[],
  orderIdx: Map<string, number>,
  counts: HistoryCounts,
  value: Map<string, number>,
  windowWeight: number,
): CourtPlan[] {
  const n = active.length;
  const courts = Math.floor(n / 4);
  const cross = mode === 'swiss2';
  const sortFour = (list: string[]) => [...list].sort((a, b) => (orderIdx.get(a) ?? 0) - (orderIdx.get(b) ?? 0));

  if (cross) {
    const half = n / 2;
    const winners = active.slice(0, half);
    const losers = active.slice(half);
    if (n <= 8) {
      const bestRef: { current: { plans: CourtPlan[]; cost: number } | null } = { current: null };
      const rec = (restW: string[], restL: string[], plans: CourtPlan[], cost: number, courtIdx: number) => {
        if (courtIdx === courts) {
          if (!bestRef.current || cost < bestRef.current.cost - 1e-9) bestRef.current = { plans: [...plans], cost };
          return;
        }
        for (const cw of combinations(restW.length, 2)) {
          for (const cl of combinations(restL.length, 2)) {
            const four = [restW[cw[0]!], restW[cw[1]!], restL[cl[0]!], restL[cl[1]!]].filter(
              (player): player is string => player !== undefined,
            );
            if (four.length !== 4) continue;
            const split = bestSplit(mode, four, courtIdx, orderIdx, counts, value, windowWeight, true);
            const plan = toPlan(four, split.split);
            if (!plan) continue;
            plans.push(plan);
            rec(
              restW.filter((_, i) => !cw.includes(i)),
              restL.filter((_, i) => !cl.includes(i)),
              plans,
              cost + split.cost,
              courtIdx + 1,
            );
            plans.pop();
          }
        }
      };
      rec(winners, losers, [], 0, 0);
      return bestRef.current?.plans ?? [];
    }

    const plans: CourtPlan[] = [];
    const restW = [...winners];
    const restL = [...losers];
    for (let court = 0; court < courts; court += 1) {
      let bestCourt: { four: string[]; split: [[number, number], [number, number]]; cost: number } | null = null;
      const cw = combinations(Math.min(restW.length, 4), 2);
      const cl = combinations(Math.min(restL.length, 4), 2);
      for (const a of cw) {
        for (const b of cl) {
          const four = [restW[a[0]!], restW[a[1]!], restL[b[0]!], restL[b[1]!]].filter(
            (player): player is string => player !== undefined,
          );
          if (four.length !== 4) continue;
          const split = bestSplit(mode, four, court, orderIdx, counts, value, windowWeight, true);
          if (!bestCourt || split.cost < bestCourt.cost - 1e-9) {
            bestCourt = { four, split: split.split, cost: split.cost };
          }
        }
      }
      if (!bestCourt) break;
      const plan = toPlan(bestCourt.four, bestCourt.split);
      if (plan) plans.push(plan);
      for (const player of bestCourt.four) {
        const iw = restW.indexOf(player);
        if (iw >= 0) restW.splice(iw, 1);
        const il = restL.indexOf(player);
        if (il >= 0) restL.splice(il, 1);
      }
    }
    return plans;
  }

  if (n <= 8) {
    const bestRef: { current: { plans: CourtPlan[]; cost: number } | null } = { current: null };
    const rec = (rest: string[], plans: CourtPlan[], cost: number, courtIdx: number) => {
      if (courtIdx === courts) {
        if (!bestRef.current || cost < bestRef.current.cost - 1e-9) bestRef.current = { plans: [...plans], cost };
        return;
      }
      for (const comb of combinations(rest.length, 4)) {
        const four = sortFour(comb.map((index) => rest[index]).filter((player): player is string => player !== undefined));
        if (four.length !== 4) continue;
        for (let s = 0; s < TEAM_SPLITS.length; s += 1) {
          const split = TEAM_SPLITS[s];
          if (!split) continue;
          const nextCost = courtCost(mode, four, split, courtIdx, orderIdx, counts, value, windowWeight);
          const plan = toPlan(four, split);
          if (!plan) continue;
          plans.push(plan);
          rec(
            rest.filter((_, i) => !comb.includes(i)),
            plans,
            cost + nextCost,
            courtIdx + 1,
          );
          plans.pop();
        }
      }
    };
    rec(active, [], 0, 0);
    return bestRef.current?.plans ?? [];
  }

  const groups: string[][] = [];
  const rest = [...active];
  for (let court = 0; court < courts; court += 1) {
    let bestCourt: { four: string[]; cost: number } | null = null;
    for (const comb of combinations(Math.min(rest.length, 6), 4)) {
      const four = sortFour(comb.map((index) => rest[index]).filter((player): player is string => player !== undefined));
      if (four.length !== 4) continue;
      const split = bestSplit(mode, four, court, orderIdx, counts, value, windowWeight, false);
      if (!bestCourt || split.cost < bestCourt.cost - 1e-9) {
        bestCourt = { four, cost: split.cost };
      }
    }
    if (!bestCourt) break;
    groups.push(bestCourt.four);
    for (const player of bestCourt.four) {
      const index = rest.indexOf(player);
      if (index >= 0) rest.splice(index, 1);
    }
  }

  const groupCost = (group: string[], court: number) =>
    bestSplit(mode, sortFour(group), court, orderIdx, counts, value, windowWeight, false).cost;
  for (let pass = 0; pass < 4; pass += 1) {
    let improved = false;
    for (let i = 0; i < groups.length; i += 1) {
      for (let j = i + 1; j < groups.length; j += 1) {
        for (let a = 0; a < 4; a += 1) {
          for (let b = 0; b < 4; b += 1) {
            const gi = groups[i];
            const gj = groups[j];
            if (!gi || !gj) continue;
            const before = groupCost(gi, i) + groupCost(gj, j);
            const nextI = [...gi];
            const nextJ = [...gj];
            const tmp = nextI[a];
            const swap = nextJ[b];
            if (tmp === undefined || swap === undefined) continue;
            nextI[a] = swap;
            nextJ[b] = tmp;
            const after = groupCost(nextI, i) + groupCost(nextJ, j);
            if (after < before - 1e-9) {
              groups[i] = nextI;
              groups[j] = nextJ;
              improved = true;
            }
          }
        }
      }
    }
    if (!improved) break;
  }

  return groups.flatMap((group, court) => {
    const four = sortFour(group);
    const split = bestSplit(mode, four, court, orderIdx, counts, value, windowWeight, false);
    const plan = toPlan(four, split.split);
    return plan ? [plan] : [];
  });
}

function classicPlans(active: string[], rankOf: Map<string, number>): CourtPlan[] {
  const byRank = [...active].sort((a, b) => (rankOf.get(a) ?? 999) - (rankOf.get(b) ?? 999));
  const plans: CourtPlan[] = [];
  const courts = Math.floor(byRank.length / 4);
  for (let court = 0; court < courts; court += 1) {
    const base = court * 4;
    const p0 = byRank[base];
    const p1 = byRank[base + 1];
    const p2 = byRank[base + 2];
    const p3 = byRank[base + 3];
    if (p0 && p1 && p2 && p3) {
      plans.push({ teamA: [p0, p3], teamB: [p1, p2] });
    }
  }
  return plans;
}

function selectActive(
  pool: string[],
  standings: StandingRow[],
  maxCourts: number,
): { active: string[]; playedOf: Map<string, number>; rankOf: Map<string, number> } {
  const playedOf = playedCountMap(standings);
  const rankOf = rankIndexMap(standings);
  const byFair = (a: string, b: string) =>
    (playedOf.get(a) ?? 0) - (playedOf.get(b) ?? 0) || (rankOf.get(a) ?? 999) - (rankOf.get(b) ?? 999);
  const active = [...pool].sort(byFair).slice(0, maxCourts * 4);
  return { active, playedOf, rankOf };
}

export function planRankedMexicano(pool: string[], standings: StandingRow[], maxCourts: number): CourtPlan[] {
  const { active, rankOf } = selectActive(pool, standings, maxCourts);
  return classicPlans(active, rankOf);
}

export function planRandomMexicano(
  pool: string[],
  standings: StandingRow[],
  maxCourts: number,
  rng: () => number,
): CourtPlan[] {
  const playedOf = playedCountMap(standings);
  const shuffled = shuffle(pool, rng);
  const ordered = shuffled.sort((a, b) => (playedOf.get(a) ?? 0) - (playedOf.get(b) ?? 0));
  const byOrder = ordered.slice(0, maxCourts * 4);
  const plans: CourtPlan[] = [];
  const courts = Math.floor(byOrder.length / 4);
  for (let court = 0; court < Math.min(courts, maxCourts); court += 1) {
    const base = court * 4;
    const p0 = byOrder[base];
    const p1 = byOrder[base + 1];
    const p2 = byOrder[base + 2];
    const p3 = byOrder[base + 3];
    if (p0 && p1 && p2 && p3) {
      plans.push({ teamA: [p0, p3], teamB: [p1, p2] });
    }
  }
  return plans;
}

export function planSuper8(round: number, pool: string[], maxCourts: number): CourtPlan[] {
  if (pool.length !== SUPER8_PLAYER_COUNT) {
    return [];
  }
  const schedule = AMERICANO_8_SCHEDULE[(round - 1) % AMERICANO_8_SCHEDULE.length];
  if (!schedule) return [];
  const [a1, b1, a2, b2] = schedule;
  const team = (pair: [number, number]): [string, string] | null => {
    const a = pool[pair[0]];
    const b = pool[pair[1]];
    return a && b ? [a, b] : null;
  };
  const plans: CourtPlan[] = [];
  const teamA1 = team(a1);
  const teamB1 = team(b1);
  if (teamA1 && teamB1) plans.push({ teamA: teamA1, teamB: teamB1 });
  if (maxCourts >= 2) {
    const teamA2 = team(a2);
    const teamB2 = team(b2);
    if (teamA2 && teamB2) plans.push({ teamA: teamA2, teamB: teamB2 });
  }
  return plans;
}

function splitFourAvoidingRematches(four: string[], counts: HistoryCounts): CourtPlan | null {
  let best: { split: [[number, number], [number, number]]; cost: number } | null = null;
  for (const split of TEAM_SPLITS) {
    const teamA = split[0].map((index) => four[index]);
    const teamB = split[1].map((index) => four[index]);
    if (teamA.some((player) => !player) || teamB.some((player) => !player)) continue;
    let cost =
      1000 *
      ((counts.partner.get(pairKey(teamA[0]!, teamA[1]!)) ?? 0) + (counts.partner.get(pairKey(teamB[0]!, teamB[1]!)) ?? 0));
    for (const a of teamA) {
      for (const b of teamB) {
        if (a && b) cost += 120 * (counts.opponent.get(pairKey(a, b)) ?? 0);
      }
    }
    if (!best || cost < best.cost - 1e-9) best = { split, cost };
  }
  return best ? toPlan(four, best.split) : null;
}

export function planCourtPriorityMexicano(
  round: number,
  pool: string[],
  standings: StandingRow[],
  maxCourts: number,
  history: readonly Match[],
): CourtPlan[] {
  const { active, playedOf, rankOf } = selectActive(pool, standings, maxCourts);
  const byFair = (a: string, b: string) =>
    (playedOf.get(a) ?? 0) - (playedOf.get(b) ?? 0) || (rankOf.get(a) ?? 999) - (rankOf.get(b) ?? 999);
  const classic = () => classicPlans(active, rankOf);
  if (round <= 1 || !pool.some((player) => (playedOf.get(player) ?? 0) > 0)) {
    return classic();
  }
  const inPool = new Set(pool);
  const hist = history.filter((match) => isPlayedMatch(match) && inPool.has(match.teamA[0]) && inPool.has(match.teamB[0]));
  if (hist.length === 0) return classic();
  const lastRound = Math.max(...hist.map((match) => match.roundNumber));
  const last = hist.filter((match) => match.roundNumber === lastRound).sort((a, b) => a.courtNumber - b.courtNumber);
  const counts = buildHistoryCounts(pool, history);
  const nCourts = Math.min(maxCourts, Math.floor(active.length / 4));

  if (nCourts <= 1) {
    const match = last[last.length - 1];
    if (!match || match.scoreA === null || match.scoreB === null) return classic();
    const winners: string[] = match.scoreA > match.scoreB ? [...match.teamA] : match.scoreB > match.scoreA ? [...match.teamB] : [];
    const losers: string[] = match.scoreA > match.scoreB ? [...match.teamB] : match.scoreB > match.scoreA ? [...match.teamA] : [];
    const order = [...pool].sort((a, b) => byFair(a, b) || (losers.includes(a) ? 1 : 0) - (losers.includes(b) ? 1 : 0));
    const chosen: string[] = [];
    for (const winner of winners) {
      if (order.includes(winner) && chosen.length < 4) chosen.push(winner);
    }
    for (const player of order) {
      if (chosen.length < 4 && !chosen.includes(player)) chosen.push(player);
    }
    if (chosen.length < 4) return classic();
    const plan = splitFourAvoidingRematches(chosen, counts);
    return plan ? [plan] : classic();
  }

  const slots: string[][] = Array.from({ length: nCourts }, () => []);
  const assigned = new Set<string>();
  last.forEach((match, index) => {
    if (match.scoreA === null || match.scoreB === null) return;
    const top = index === 0;
    const bottom = index === last.length - 1;
    const draw = match.scoreA === match.scoreB;
    const win = match.scoreA > match.scoreB ? match.teamA : match.teamB;
    const lose = match.scoreA > match.scoreB ? match.teamB : match.teamA;
    const put = (players: readonly string[], pos: number) => {
      const target = Math.max(0, Math.min(nCourts - 1, pos));
      for (const player of players) {
        if (active.includes(player) && !assigned.has(player)) {
          slots[target]?.push(player);
          assigned.add(player);
        }
      }
    };
    if (draw) {
      put(match.teamA, index);
      put(match.teamB, index);
    } else {
      put(win, top ? 0 : index - 1);
      put(lose, bottom ? nCourts - 1 : index + 1);
    }
  });

  const waiting = active.filter((player) => !assigned.has(player)).sort(byFair);
  for (const player of waiting) {
    let target = nCourts - 1;
    while (target > 0 && (slots[target]?.length ?? 0) >= 4) target -= 1;
    slots[target]?.push(player);
    assigned.add(player);
  }

  for (let court = 0; court < nCourts; court += 1) {
    while ((slots[court]?.length ?? 0) > 4) {
      const mover = slots[court]?.pop();
      if (!mover) break;
      let target = court + 1;
      while (target < nCourts && (slots[target]?.length ?? 0) >= 4) target += 1;
      if (target >= nCourts) {
        target = court - 1;
        while (target >= 0 && (slots[target]?.length ?? 0) >= 4) target -= 1;
      }
      if (target < 0) {
        slots[court]?.push(mover);
        break;
      }
      slots[target]?.push(mover);
    }
  }
  for (let court = 0; court < nCourts; court += 1) {
    while ((slots[court]?.length ?? 0) < 4) {
      let src = -1;
      for (let d = 0; d < nCourts; d += 1) {
        if ((slots[d]?.length ?? 0) > 4) {
          src = d;
          break;
        }
      }
      if (src < 0) break;
      const mover = slots[src]?.pop();
      if (mover) slots[court]?.push(mover);
    }
  }

  const plans: CourtPlan[] = [];
  for (let court = 0; court < nCourts; court += 1) {
    const four = slots[court] ?? [];
    if (four.length === 4) {
      const plan = splitFourAvoidingRematches(four, counts);
      if (plan) plans.push(plan);
    }
  }
  return plans.length === nCourts ? plans : classic();
}

/**
 * Team Mexicano: fixed 2-player pairs (ordered consecutively in `pool`) stay intact and are
 * ranked by team standings. Teams with the fewest played matches are picked first (match-count
 * fairness, at most 1 match apart), ordered by current team rank (strongest on court 1, etc.),
 * and paired #1 vs #2, #3 vs #4, ... Within each adjacent 2-court block (4 teams), swapping #2
 * and #3 is applied when it strictly reduces immediate back-to-back or total opponent rematches
 * while keeping top teams on top courts. Random rounds shuffle within equal-played buckets.
 */
export function planTeamMexicano(args: {
  pool: string[];
  teamStandings: readonly TeamStandingRow[];
  maxCourts: number;
  history: readonly Match[];
  random: boolean;
  rng: () => number;
}): CourtPlan[] {
  const { pool, teamStandings, maxCourts, history, random, rng } = args;
  const teams: Array<[string, string]> = [];
  for (let i = 0; i + 1 < pool.length; i += 2) {
    teams.push([pool[i]!, pool[i + 1]!]);
  }
  const courtSlots = Math.min(maxCourts, Math.floor(teams.length / 2));
  if (courtSlots < 1) {
    return [];
  }

  const standingByMember = new Map<string, { rankIndex: number; played: number }>();
  teamStandings.forEach((row, index) => {
    for (const id of row.playerIds) {
      standingByMember.set(id, { rankIndex: index, played: row.played });
    }
  });

  const indexed = teams.map((pair, originalIndex) => {
    const info = standingByMember.get(pair[0]) ?? standingByMember.get(pair[1]);
    return {
      pair,
      key: pairKey(pair[0], pair[1]),
      played: info?.played ?? 0,
      rankIndex: info?.rankIndex ?? Number.MAX_SAFE_INTEGER,
      originalIndex,
    };
  });

  // Fairness: teams with fewer played matches play first.
  const byFairness = [...indexed].sort(
    (a, b) => a.played - b.played || a.rankIndex - b.rankIndex || a.originalIndex - b.originalIndex,
  );

  if (random) {
    // Preserve fairness buckets (fewest played first) while randomizing within each played count.
    const groupsByPlayed = new Map<number, typeof indexed>();
    for (const item of byFairness) {
      const bucket = groupsByPlayed.get(item.played) ?? [];
      bucket.push(item);
      groupsByPlayed.set(item.played, bucket);
    }
    const chosen: typeof indexed = [];
    for (const played of [...groupsByPlayed.keys()].sort((a, b) => a - b)) {
      const bucket = shuffle(groupsByPlayed.get(played) ?? [], rng);
      for (const item of bucket) {
        if (chosen.length < courtSlots * 2) {
          chosen.push(item);
        }
      }
    }
    const shuffled = shuffle(chosen, rng);
    const plans: CourtPlan[] = [];
    for (let i = 0; i + 1 < shuffled.length; i += 2) {
      plans.push({ teamA: shuffled[i]!.pair, teamB: shuffled[i + 1]!.pair });
    }
    return plans;
  }

  const chosen = byFairness.slice(0, courtSlots * 2);
  // Order active teams by current standings rank so top teams play on the highest-priority court.
  const ordered = [...chosen].sort((a, b) => a.rankIndex - b.rankIndex || a.originalIndex - b.originalIndex);

  // Build opponent repeat counts & immediate-rematch set from played history.
  const vsCount = new Map<string, number>();
  const lastRound = history.reduce((max, m) => (isPlayedMatch(m) ? Math.max(max, m.roundNumber) : max), 0);
  const lastRoundPairs = new Set<string>();
  const teamOfMember = new Map<string, string>();
  for (const item of indexed) {
    teamOfMember.set(item.pair[0], item.key);
    teamOfMember.set(item.pair[1], item.key);
  }
  for (const match of history) {
    if (!isPlayedMatch(match)) continue;
    const ka = teamOfMember.get(match.teamA[0]) ?? teamOfMember.get(match.teamA[1]);
    const kb = teamOfMember.get(match.teamB[0]) ?? teamOfMember.get(match.teamB[1]);
    if (!ka || !kb || ka === kb) continue;
    const k = pairKey(ka, kb);
    vsCount.set(k, (vsCount.get(k) ?? 0) + 1);
    if (match.roundNumber === lastRound) {
      lastRoundPairs.add(k);
    }
  }

  const pairPenalty = (a: string, b: string) =>
    (vsCount.get(pairKey(a, b)) ?? 0) * 10 + (lastRoundPairs.has(pairKey(a, b)) ? 25 : 0);

  // Match adjacent ranked teams (#1 vs #2 on Court 1, #3 vs #4 on Court 2, ...).
  // For each consecutive pair of courts (4 teams), swap #2 and #3 if doing so strictly avoids an
  // immediate rematch or lowers opponent repeats while keeping top teams on top courts.
  const arranged = [...ordered];
  for (let i = 0; i + 3 < arranged.length; i += 4) {
    const t0 = arranged[i]!;
    const t1 = arranged[i + 1]!;
    const t2 = arranged[i + 2]!;
    const t3 = arranged[i + 3]!;
    const baseCost = pairPenalty(t0.key, t1.key) + pairPenalty(t2.key, t3.key);
    const swapCost = pairPenalty(t0.key, t2.key) + pairPenalty(t1.key, t3.key);
    if (baseCost > 0 && swapCost < baseCost) {
      arranged[i + 1] = t2;
      arranged[i + 2] = t1;
    }
  }

  const plans: CourtPlan[] = [];
  for (let i = 0; i + 1 < arranged.length; i += 2) {
    plans.push({ teamA: arranged[i]!.pair, teamB: arranged[i + 1]!.pair });
  }
  return plans;
}


function selectFairMixedSide(
  side: readonly string[],
  count: number,
  playedOf: Map<string, number>,
  rankOf: Map<string, number>,
  random: boolean,
  rng: () => number,
): string[] {
  if (random) {
    const byPlayed = new Map<number, string[]>();
    for (const id of side) {
      const p = playedOf.get(id) ?? 0;
      const list = byPlayed.get(p) ?? [];
      list.push(id);
      byPlayed.set(p, list);
    }
    const picked: string[] = [];
    for (const p of [...byPlayed.keys()].sort((a, b) => a - b)) {
      const bucket = shuffle(byPlayed.get(p) ?? [], rng);
      for (const id of bucket) {
        if (picked.length < count) picked.push(id);
      }
    }
    return picked;
  }
  return [...side]
    .sort(
      (a, b) =>
        (playedOf.get(a) ?? 0) - (playedOf.get(b) ?? 0) ||
        (rankOf.get(a) ?? 999) - (rankOf.get(b) ?? 999) ||
        (a < b ? -1 : a > b ? 1 : 0),
    )
    .slice(0, count);
}

function mixedCourtCost(
  m0: string,
  m1: string,
  w0: string,
  w1: string,
  swapWomen: boolean,
  counts: HistoryCounts,
  value: Map<string, number>,
  useElo: boolean,
  courtIdx: number,
  orderMen: Map<string, number>,
  orderWomen: Map<string, number>,
  windowWeight: number,
): number {
  const aW = swapWomen ? w1 : w0;
  const bW = swapWomen ? w0 : w1;
  let cost = 0;
  cost += 1000 * (counts.partner.get(pairKey(m0, aW)) ?? 0);
  cost += 1000 * (counts.partner.get(pairKey(m1, bW)) ?? 0);
  cost += 120 * (counts.opponent.get(pairKey(m0, m1)) ?? 0);
  cost += 120 * (counts.opponent.get(pairKey(m0, bW)) ?? 0);
  cost += 120 * (counts.opponent.get(pairKey(aW, m1)) ?? 0);
  cost += 120 * (counts.opponent.get(pairKey(aW, bW)) ?? 0);
  const valA = (value.get(m0) ?? 0) + (value.get(aW) ?? 0);
  const valB = (value.get(m1) ?? 0) + (value.get(bW) ?? 0);
  cost += (useElo ? 1.5 : 8) * Math.abs(valA - valB);
  if (windowWeight > 0) {
    const mid = 2 * courtIdx + 0.5;
    cost += windowWeight * Math.abs((orderMen.get(m0) ?? 0) - mid);
    cost += windowWeight * Math.abs((orderMen.get(m1) ?? 0) - mid);
    cost += windowWeight * Math.abs((orderWomen.get(w0) ?? 0) - mid);
    cost += windowWeight * Math.abs((orderWomen.get(w1) ?? 0) - mid);
  }
  return cost;
}

function bestMixedSplitForCourt(
  m0: string,
  m1: string,
  w0: string,
  w1: string,
  counts: HistoryCounts,
  value: Map<string, number>,
  useElo: boolean,
  courtIdx: number,
  orderMen: Map<string, number>,
  orderWomen: Map<string, number>,
  windowWeight: number,
): { plan: CourtPlan; cost: number } {
  const c0 = mixedCourtCost(m0, m1, w0, w1, false, counts, value, useElo, courtIdx, orderMen, orderWomen, windowWeight);
  const c1 = mixedCourtCost(m0, m1, w0, w1, true, counts, value, useElo, courtIdx, orderMen, orderWomen, windowWeight);
  if (c1 < c0 - 1e-9) {
    return { plan: { teamA: [m0, w1], teamB: [m1, w0] }, cost: c1 };
  }
  return { plan: { teamA: [m0, w0], teamB: [m1, w1] }, cost: c0 };
}

/**
 * Strict Mixed Mexicano planner: every team is guaranteed 1 pool-A (man) + 1 pool-B (woman).
 * Handles odd/unequal counts via per-gender fairness selection, and supports all Mexicano options.
 */
export function planMixedMexicano(args: {
  round: number;
  pool: string[];
  standings: StandingRow[];
  teamStandings?: readonly TeamStandingRow[];
  maxCourts: number;
  option: MexicanoOption;
  history: readonly Match[];
  random: boolean;
  useElo: boolean;
  rng: () => number;
  mixedPools: Readonly<Record<string, MixedPool>>;
}): CourtPlan[] {
  const { pool, standings, teamStandings, maxCourts, option, history, random, useElo, rng, mixedPools } = args;
  if (pool.length < 4 || maxCourts < 1) {
    return [];
  }
  if (option === 'team' && !useElo) {
    // Filter fixed pairs to strictly valid M+F teams only.
    const validFlat: string[] = [];
    for (let i = 0; i + 1 < pool.length; i += 2) {
      const a = pool[i]!;
      const b = pool[i + 1]!;
      const pa = mixedPools[a];
      const pb = mixedPools[b];
      if ((pa === 'A' && pb === 'B') || (pa === 'B' && pb === 'A')) {
        validFlat.push(a, b);
      }
    }
    return planTeamMexicano({
      pool: validFlat,
      teamStandings: teamStandings ?? [],
      maxCourts,
      history,
      random,
      rng,
    });
  }

  const men = pool.filter((id) => mixedPools[id] === 'A');
  const women = pool.filter((id) => mixedPools[id] === 'B');
  const courts = Math.min(maxCourts, Math.floor(men.length / 2), Math.floor(women.length / 2));
  if (courts < 1) {
    return [];
  }

  const need = courts * 2;
  const playedOf = playedCountMap(standings);
  const rankOf = rankIndexMap(standings);
  const isRandom = random || option === 'random';

  const activeMen = selectFairMixedSide(men, need, playedOf, rankOf, isRandom, rng);
  const activeWomen = selectFairMixedSide(women, need, playedOf, rankOf, isRandom, rng);

  if (isRandom) {
    const shM = shuffle(activeMen, rng);
    const shW = shuffle(activeWomen, rng);
    const plans: CourtPlan[] = [];
    for (let c = 0; c < courts; c += 1) {
      plans.push({
        teamA: [shM[2 * c]!, shW[2 * c]!],
        teamB: [shM[2 * c + 1]!, shW[2 * c + 1]!],
      });
    }
    return plans;
  }

  const pointsOf = pointsMap(standings);
  const elo = useElo ? computeEloRatings(pool, history) : null;
  const value = elo ?? pointsOf;

  const sortSide = (side: string[]) =>
    [...side].sort((a, b) => {
      if (elo) {
        const diff = (elo.get(b) ?? 1000) - (elo.get(a) ?? 1000);
        if (Math.abs(diff) > 1e-9) return diff;
      }
      return (rankOf.get(a) ?? 999) - (rankOf.get(b) ?? 999) || (a < b ? -1 : a > b ? 1 : 0);
    });

  const sortedMen = sortSide(activeMen);
  const sortedWomen = sortSide(activeWomen);

  if ((option === 'ranked' || option === 'super_mexicano') && !useElo) {
    const plans: CourtPlan[] = [];
    for (let c = 0; c < courts; c += 1) {
      plans.push({
        teamA: [sortedMen[2 * c]!, sortedWomen[2 * c + 1]!],
        teamB: [sortedMen[2 * c + 1]!, sortedWomen[2 * c]!],
      });
    }
    return plans;
  }

  const counts = buildHistoryCounts(pool, history);
  const orderMen = new Map(sortedMen.map((id, idx) => [id, idx]));
  const orderWomen = new Map(sortedWomen.map((id, idx) => [id, idx]));
  const windowWeight = useElo ? 0 : 40;

  const courtMen: Array<[string, string]> = [];
  const courtWomen: Array<[string, string]> = [];
  for (let c = 0; c < courts; c += 1) {
    courtMen.push([sortedMen[2 * c]!, sortedMen[2 * c + 1]!]);
    courtWomen.push([sortedWomen[2 * c]!, sortedWomen[2 * c + 1]!]);
  }

  // 2-opt swaps preserving 2 men + 2 women on every court.
  const costOf = (c: number) =>
    bestMixedSplitForCourt(
      courtMen[c]![0],
      courtMen[c]![1],
      courtWomen[c]![0],
      courtWomen[c]![1],
      counts,
      value,
      useElo,
      c,
      orderMen,
      orderWomen,
      windowWeight,
    ).cost;

  for (let pass = 0; pass < 4; pass += 1) {
    let improved = false;
    for (let i = 0; i < courts; i += 1) {
      for (let j = i + 1; j < courts; j += 1) {
        // Try swapping men between court i and j
        for (const a of [0, 1] as const) {
          for (const b of [0, 1] as const) {
            const before = costOf(i) + costOf(j);
            const tmp = courtMen[i]![a];
            courtMen[i]![a] = courtMen[j]![b];
            courtMen[j]![b] = tmp;
            const after = costOf(i) + costOf(j);
            if (after < before - 1e-9) {
              improved = true;
            } else {
              courtMen[j]![b] = courtMen[i]![a];
              courtMen[i]![a] = tmp;
            }
          }
        }
        // Try swapping women between court i and j
        for (const a of [0, 1] as const) {
          for (const b of [0, 1] as const) {
            const before = costOf(i) + costOf(j);
            const tmp = courtWomen[i]![a];
            courtWomen[i]![a] = courtWomen[j]![b];
            courtWomen[j]![b] = tmp;
            const after = costOf(i) + costOf(j);
            if (after < before - 1e-9) {
              improved = true;
            } else {
              courtWomen[j]![b] = courtWomen[i]![a];
              courtWomen[i]![a] = tmp;
            }
          }
        }
      }
    }
    if (!improved) break;
  }

  return Array.from({ length: courts }, (_, c) =>
    bestMixedSplitForCourt(
      courtMen[c]![0],
      courtMen[c]![1],
      courtWomen[c]![0],
      courtWomen[c]![1],
      counts,
      value,
      useElo,
      c,
      orderMen,
      orderWomen,
      windowWeight,
    ).plan,
  );
}

export function planMexicano(args: {
  round: number;
  pool: string[];
  standings: StandingRow[];
  teamStandings?: readonly TeamStandingRow[];
  maxCourts: number;
  option: MexicanoOption;
  history: readonly Match[];
  random: boolean;
  useElo: boolean;
  rng: () => number;
  mixedPools?: Readonly<Record<string, MixedPool>>;
  strictMixed?: boolean;
}): CourtPlan[] {
  const { round, pool, standings, teamStandings, maxCourts, option, history, random, useElo, rng, mixedPools, strictMixed } = args;
  if (pool.length < 4 || maxCourts < 1) {
    return [];
  }
  if (strictMixed && mixedPools) {
    return planMixedMexicano({
      round,
      pool,
      standings,
      teamStandings,
      maxCourts,
      option,
      history,
      random,
      useElo,
      rng,
      mixedPools,
    });
  }
  if (option === 'team' && !useElo) {
    return planTeamMexicano({
      pool,
      teamStandings: teamStandings ?? [],
      maxCourts,
      history,
      random,
      rng,
    });
  }
  if (option === 'super8') {
    return planSuper8(round, pool, maxCourts);
  }
  if (random || option === 'random') {
    return planRandomMexicano(pool, standings, maxCourts, rng);
  }
  if (useElo) {
    // Rating-Elo keeps the stored option (usually 'ranked', possibly 'court_priority' or
    // 'balanced' after a live switch), so it must be handled before those early returns.
    const { active, playedOf, rankOf } = selectActive(pool, standings, maxCourts);
    if (!pool.some((player) => (playedOf.get(player) ?? 0) > 0)) {
      return classicPlans(active, rankOf);
    }
    const elo = computeEloRatings(pool, history);
    const pointsOf = pointsMap(standings);
    const byElo = [...active].sort(
      (a, b) => (elo.get(b) ?? 1000) - (elo.get(a) ?? 1000) || (pointsOf.get(b) ?? 0) - (pointsOf.get(a) ?? 0) || (a < b ? -1 : a > b ? 1 : 0),
    );
    const orderIdx = new Map(byElo.map((player, index) => [player, index]));
    return planCourts('elo', byElo, orderIdx, buildHistoryCounts(pool, history), elo, 0);
  }
  if (option === 'ranked' || option === 'super_mexicano') {
    return planRankedMexicano(pool, standings, maxCourts);
  }
  if (option === 'court_priority') {
    return planCourtPriorityMexicano(round, pool, standings, maxCourts, history);
  }

  const { active, playedOf, rankOf } = selectActive(pool, standings, maxCourts);
  const anyPlayed = pool.some((player) => (playedOf.get(player) ?? 0) > 0);
  if (!anyPlayed) {
    return classicPlans(active, rankOf);
  }

  const counts = buildHistoryCounts(pool, history);
  const pointsOf = pointsMap(standings);

  if (option === 'balanced' && round === 2) {
    const byRank = [...active].sort((a, b) => (rankOf.get(a) ?? 999) - (rankOf.get(b) ?? 999));
    const orderIdx = new Map(byRank.map((player, index) => [player, index]));
    return planCourts('swiss2', byRank, orderIdx, counts, pointsOf, 0);
  }

  if (useElo) {
    const elo = computeEloRatings(pool, history);
    const byElo = [...active].sort(
      (a, b) => (elo.get(b) ?? 1000) - (elo.get(a) ?? 1000) || (pointsOf.get(b) ?? 0) - (pointsOf.get(a) ?? 0) || (a < b ? -1 : a > b ? 1 : 0),
    );
    const orderIdx = new Map(byElo.map((player, index) => [player, index]));
    return planCourts('elo', byElo, orderIdx, counts, elo, 0);
  }

  const byRank = [...active].sort((a, b) => (rankOf.get(a) ?? 999) - (rankOf.get(b) ?? 999));
  const orderIdx = new Map(byRank.map((player, index) => [player, index]));
  return planCourts('rotation', byRank, orderIdx, counts, pointsOf, 40);
}
