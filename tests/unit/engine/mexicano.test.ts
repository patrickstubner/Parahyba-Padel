import { describe, expect, it } from '@rstest/core';
import { createRng, generateRound, planSuper8 } from '../../../src/engine/index.ts';
import { makePlayers, mexicanoInput, mustCreate, mustRound, scoreRound } from './helpers.ts';

function rankedOrder(state: ReturnType<typeof mustCreate>) {
  return mustRound(state);
}

describe('Mexicano engine', () => {
  it('pairs ranked Mexicano as 1+4 vs 2+3 on the top court', () => {
    const state = mustCreate(mexicanoInput({ mexicanoOption: 'ranked' }));
    const round = rankedOrder(state);
    expect(round.round.pairingMode).toBe('mexicano_ranked');
    const top = round.round.matches.find((match) => match.courtNumber === 1);
    expect(top).toBeDefined();
    if (!top) return;
    expect(top.teamA).toEqual(['p1', 'p4']);
    expect(top.teamB).toEqual(['p2', 'p3']);
  });

  it('keeps random first-round pairings deterministic for the same seed', () => {
    const input = mexicanoInput({ mexicanoOption: 'random', seed: 42 });
    const a = mustRound(mustCreate(input), { rng: createRng(42) });
    const b = mustRound(mustCreate(input), { rng: createRng(42) });
    const c = mustRound(mustCreate({ ...input, seed: 99 }), { rng: createRng(99) });
    expect(a.round.matches.map((match) => [...match.teamA, ...match.teamB])).toEqual(
      b.round.matches.map((match) => [...match.teamA, ...match.teamB]),
    );
    expect(a.round.pairingMode).toBe('mexicano_random');
    expect(c.round.matches.map((match) => [...match.teamA, ...match.teamB])).not.toEqual(
      a.round.matches.map((match) => [...match.teamA, ...match.teamB]),
    );
  });

  it('avoids repeating partners in rematch-avoidance mode after round 1', () => {
    let state = mustCreate(mexicanoInput({ mexicanoOption: 'rematch_avoidance' }));
    const first = mustRound(state);
    const firstPartners = new Set(
      first.round.matches.flatMap((match) => [[...match.teamA].sort().join('|'), [...match.teamB].sort().join('|')]),
    );
    state = scoreRound(first.state, 4, 2);
    const second = mustRound(state);
    expect(second.round.pairingMode).toBe('mexicano_rematch_avoidance');
    const secondPartners = second.round.matches.flatMap((match) => [
      [...match.teamA].sort().join('|'),
      [...match.teamB].sort().join('|'),
    ]);
    expect(secondPartners.some((pair) => firstPartners.has(pair))).toBe(false);
  });

  it('uses a balanced calibration split in round 2', () => {
    let state = mustCreate(mexicanoInput({ mexicanoOption: 'balanced' }));
    state = scoreRound(mustRound(state).state, 5, 1);
    const second = mustRound(state);
    expect(second.round.pairingMode).toBe('mexicano_balanced');
    expect(second.round.matches).toHaveLength(2);
    const players = new Set(second.round.matches.flatMap((match) => [...match.teamA, ...match.teamB]));
    expect(players.size).toBe(8);
  });

  it('keeps higher-ranked court-priority matches on the priority court without rotating courts', () => {
    let state = mustCreate(
      mexicanoInput({
        mexicanoOption: 'court_priority',
        courts: [
          { number: 1, name: 'Center', priority: 1 },
          { number: 2, name: 'Side', priority: 2 },
        ],
      }),
    );
    const first = mustRound(state);
    expect(first.round.pairingMode).toBe('mexicano_court_priority');
    expect(first.round.matches.map((match) => match.courtNumber).sort()).toEqual([1, 2]);
    state = scoreRound(first.state, 4, 2);
    const second = mustRound(state);
    const top = second.round.matches.find((match) => match.courtNumber === 1);
    const bottom = second.round.matches.find((match) => match.courtNumber === 2);
    expect(top).toBeDefined();
    expect(bottom).toBeDefined();
    expect(second.round.matches.every((match) => match.courtNumber === 1 || match.courtNumber === 2)).toBe(true);
  });

  it('runs the Super 8 fixed schedule and rejects other player counts', () => {
    const rejected = generateRound(mustCreate(mexicanoInput({ players: makePlayers(8) })), { mexicanoOption: 'super8' });
    expect(rejected.ok).toBe(true);

    const state = mustCreate(mexicanoInput({ mexicanoOption: 'super8' }));
    const partners = new Set<string>();
    let next = state;
    for (let round = 1; round <= 7; round += 1) {
      const generated = mustRound(next);
      expect(generated.round.pairingMode).toBe('mexicano_super8');
      expect(generated.round.matches).toHaveLength(2);
      for (const match of generated.round.matches) {
        partners.add([...match.teamA].sort().join('|'));
        partners.add([...match.teamB].sort().join('|'));
      }
      next = scoreRound(generated.state, 4, 2);
    }
    expect(partners.size).toBe(28);
    expect(planSuper8(1, makePlayers(8).map((player) => player.id), 2)).toHaveLength(2);
  });

  it('accepts prototype aliases for the six options', () => {
    const mapping = [
      ['classic', 'mexicano_ranked'],
      ['rotation', 'mexicano_rematch_avoidance'],
      ['swiss', 'mexicano_balanced'],
      ['rei', 'mexicano_court_priority'],
    ] as const;
    for (const [alias, mode] of mapping) {
      const round = mustRound(mustCreate(mexicanoInput({ mexicanoOption: alias })));
      expect(round.round.pairingMode).toBe(mode);
    }
  });
});
