import { describe, expect, it } from '@rstest/core';
import { applyScore, computeStandings } from '../../../src/engine/index.ts';
import { makePlayers, mexicanoInput, mustCreate, mustRound } from './helpers.ts';

describe('standings, tie-breakers, and bye compensation', () => {
  it('tracks points, differential, wins, draws, losses, and games played', () => {
    const created = mustCreate(mexicanoInput({ scoreMode: 'total', targetValue: 6 }));
    const round = mustRound(created);
    const first = round.round.matches[0];
    const second = round.round.matches[1];
    expect(first && second).toBeTruthy();
    if (!first || !second) return;
    const a = applyScore(round.state, first.id, 3, 3);
    expect(a.ok).toBe(true);
    if (!a.ok) return;
    const b = applyScore(a.value, second.id, 6, 0);
    expect(b.ok).toBe(true);
    if (!b.ok) return;
    const rows = computeStandings(b.value);
    const drawn = rows.find((row) => row.playerId === first.teamA[0]);
    const winner = rows.find((row) => row.playerId === second.teamA[0]);
    expect(drawn?.draws).toBe(1);
    expect(drawn?.played).toBe(1);
    expect(winner?.wins).toBe(1);
    expect(winner?.points).toBeGreaterThanOrEqual(6);
    expect(winner?.diff).toBe(6);
  });

  it('breaks ties by differential, then wins, then name', () => {
    const state = mustCreate(
      mexicanoInput({
        players: [
          { id: 'a', name: 'Ana' },
          { id: 'b', name: 'Bruno' },
          { id: 'c', name: 'Carla' },
          { id: 'd', name: 'Diego' },
        ],
        courtCount: 1,
      }),
    );
    const round = mustRound(state);
    const match = round.round.matches[0];
    expect(match).toBeDefined();
    if (!match) return;
    const scored = applyScore(round.state, match.id, 4, 2);
    expect(scored.ok).toBe(true);
    if (!scored.ok) return;
    const rows = computeStandings(scored.value);
    expect(rows[0]?.points).toBe(rows[1]?.points);
    expect((rows[0]?.diff ?? 0) >= (rows[1]?.diff ?? 0)).toBe(true);
    expect(rows.map((row) => row.rank)).toEqual([1, 2, 3, 4]);
  });

  it('awards Mexicano bye compensation when the player count is not divisible by 4', () => {
    const state = mustCreate(
      mexicanoInput({
        players: makePlayers(5),
        courtCount: 1,
        targetValue: 6,
        scoreMode: 'total',
      }),
    );
    const round = mustRound(state);
    expect(round.round.byes).toHaveLength(1);
    const match = round.round.matches[0];
    expect(match).toBeDefined();
    if (!match) return;
    const scored = applyScore(round.state, match.id, 6, 0);
    expect(scored.ok).toBe(true);
    if (!scored.ok) return;
    const rows = computeStandings(scored.value);
    const sitting = rows.find((row) => row.playerId === round.round.byes[0]);
    expect(sitting?.played).toBe(0);
    expect(sitting?.compensation).toBe(3);
    expect(sitting?.points).toBe(3);
    const played = rows.find((row) => row.playerId === match.teamA[0]);
    expect(played?.compensation).toBe(0);
  });

  it('accepts target-mode scores up to the configured target', () => {
    const state = mustCreate(mexicanoInput({ scoreMode: 'target', targetValue: 6, scoreUnit: 'points' }));
    expect(state.config.scoreMode).toBe('target');
    expect(state.config.scoreUnit).toBe('points');
    const round = mustRound(state);
    const match = round.round.matches[0];
    expect(match).toBeDefined();
    if (!match) return;
    const scored = applyScore(round.state, match.id, 6, 4);
    expect(scored.ok).toBe(true);
  });

  it('never awards bye compensation in Americano', () => {
    const state = mustCreate({
      format: 'americano',
      americanoVariant: 'individual',
      players: makePlayers(5),
      courtCount: 1,
    });
    const round = mustRound(state);
    const match = round.round.matches[0];
    expect(match).toBeDefined();
    if (!match) return;
    const scored = applyScore(round.state, match.id, 5, 1);
    expect(scored.ok).toBe(true);
    if (!scored.ok) return;
    expect(computeStandings(scored.value).every((row) => row.compensation === 0)).toBe(true);
  });

  it('keeps the games-played gap at most 1 across Mexicano rounds with byes', () => {
    let state = mustCreate(mexicanoInput({ players: makePlayers(5), courtCount: 1 }));
    for (let round = 1; round <= 5; round += 1) {
      const generated = mustRound(state);
      const match = generated.round.matches[0];
      expect(match).toBeDefined();
      if (!match) return;
      const scored = applyScore(generated.state, match.id, 4, 2);
      expect(scored.ok).toBe(true);
      if (!scored.ok) return;
      state = scored.value;
      const played = computeStandings(state).map((row) => row.played);
      expect(Math.max(...played) - Math.min(...played)).toBeLessThanOrEqual(1);
    }
  });
});
