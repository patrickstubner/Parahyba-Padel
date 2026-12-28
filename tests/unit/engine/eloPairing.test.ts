import { describe, expect, it } from '@rstest/core';
import { planMexicano } from '../../../src/engine/index.ts';
import { computeEloRatings } from '../../../src/engine/mexicano.ts';
import type { CourtPlan, Match, MexicanoOption, StandingRow } from '../../../src/engine/types.ts';

const pool = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8'];

function match(id: string, roundNumber: number, courtNumber: number, teamA: [string, string], teamB: [string, string], scoreA: number, scoreB: number): Match {
  return { id, groupId: null, roundNumber, courtNumber, teamA, teamB, scoreA, scoreB, status: 'done' };
}

/**
 * History in which p7 and p8 keep winning (their rating rises well above 1000) while
 * p1 and p2 keep losing (their rating falls well below 1000).
 */
const history: Match[] = [
  match('r1c1', 1, 1, ['p7', 'p8'], ['p1', 'p2'], 6, 1),
  match('r1c2', 1, 2, ['p5', 'p6'], ['p3', 'p4'], 4, 3),
  match('r2c1', 2, 1, ['p7', 'p5'], ['p1', 'p3'], 6, 2),
  match('r2c2', 2, 2, ['p8', 'p6'], ['p2', 'p4'], 6, 2),
  match('r3c1', 3, 1, ['p7', 'p6'], ['p1', 'p4'], 6, 1),
  match('r3c2', 3, 2, ['p8', 'p5'], ['p2', 'p3'], 6, 1),
];

/**
 * Raw standings that disagree with the Elo ratings: p1 and p2 lead the table on points,
 * p7 and p8 are at the bottom.
 */
const standings: StandingRow[] = pool.map((playerId, index) => ({
  rank: index + 1,
  playerId,
  name: playerId,
  groupId: null,
  points: 40 - index * 4,
  realPoints: 40 - index * 4,
  bonus: 0,
  diff: 10 - index * 3,
  wins: 3,
  draws: 0,
  losses: 0,
  played: 3,
  compensation: 0,
}));

function seededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function plan(option: MexicanoOption, useElo: boolean, round = 4, seed = 7): CourtPlan[] {
  return planMexicano({ round, pool, standings, maxCourts: 2, option, history, random: false, useElo, rng: seededRng(seed) });
}

function courtOf(plans: CourtPlan[]): Map<string, number> {
  const result = new Map<string, number>();
  plans.forEach((court, index) => {
    for (const player of [...court.teamA, ...court.teamB]) result.set(player, index);
  });
  return result;
}

describe('Rating-Elo pairing in planMexicano', () => {
  it('rates the repeated winners p7 and p8 above the repeated losers p1 and p2', () => {
    const elo = computeEloRatings(pool, history);
    for (const strong of ['p7', 'p8']) {
      for (const weak of ['p1', 'p2']) {
        expect(elo.get(strong)!).toBeGreaterThan(elo.get(weak)!);
      }
    }
    // Raw standings say the opposite.
    expect(standings.find((row) => row.playerId === 'p1')!.rank).toBeLessThan(standings.find((row) => row.playerId === 'p8')!.rank);
  });

  it('pairs ranked + useElo by the hidden Elo rating, differently from classic ranked', () => {
    const classic = plan('ranked', false);
    const elo = plan('ranked', true);
    expect(elo).not.toEqual(classic);

    // Classic ranked puts the standings leaders p1 and p2 on court 1.
    const classicCourts = courtOf(classic);
    expect(classicCourts.get('p1')).toBe(0);
    expect(classicCourts.get('p2')).toBe(0);

    // Rating-Elo puts the highest rated players p7 and p8 on court 1 instead.
    const eloCourts = courtOf(elo);
    expect(eloCourts.get('p7')).toBe(0);
    expect(eloCourts.get('p8')).toBe(0);
    expect(eloCourts.get('p1')).toBe(1);
    expect(eloCourts.get('p2')).toBe(1);
  });

  it('uses the same Elo pairing for ranked, court_priority and balanced when useElo is true', () => {
    const elo = plan('ranked', true);
    expect(plan('court_priority', true)).toEqual(elo);
    expect(plan('balanced', true)).toEqual(elo);
    expect(plan('rematch_avoidance', true)).toEqual(elo);
  });

  it('makes court_priority + useElo differ from the court_priority ladder without Elo', () => {
    const ladder = plan('court_priority', false);
    const elo = plan('court_priority', true);
    expect(elo).not.toEqual(ladder);
    expect(elo).toEqual(plan('ranked', true));
  });

  it('keeps classic ranked and court_priority unchanged when useElo is false', () => {
    expect(plan('ranked', false)).toEqual(planMexicano({ round: 4, pool, standings, maxCourts: 2, option: 'ranked', history, random: false, useElo: false, rng: seededRng(7) }));
    expect(plan('court_priority', false)).not.toEqual(plan('court_priority', true));
  });

  it('ignores Elo for Super 8 and random pairings', () => {
    expect(plan('super8', true)).toEqual(plan('super8', false));
    for (const seed of [1, 7, 42]) {
      expect(plan('random', true, 4, seed)).toEqual(plan('random', false, 4, seed));
    }
    expect(plan('super8', true)).not.toEqual(plan('ranked', true));
  });

  it('uses the classic starting pairing for Rating-Elo before any match is played', () => {
    const fresh = planMexicano({ round: 1, pool, standings: standings.map((row) => ({ ...row, played: 0 })), maxCourts: 2, option: 'ranked', history: [], random: false, useElo: true, rng: seededRng(1) });
    const classic = planMexicano({ round: 1, pool, standings: standings.map((row) => ({ ...row, played: 0 })), maxCourts: 2, option: 'ranked', history: [], random: false, useElo: false, rng: seededRng(1) });
    expect(fresh).toEqual(classic);
  });
});
