import { describe, expect, it } from '@rstest/core';
import {
  computeTeamStandings,
  createTournament,
  generateRound,
  switchAmericanoVariant,
  teamAmericanoMeta,
} from '../../../src/engine/index.ts';
import { americanoInput, makePlayers, mustCreate, mustRound, scoreRound } from './helpers.ts';

describe('Americano engine', () => {
  it('uses Team-Americano as the default and keeps fixed pairs', () => {
    const state = mustCreate(americanoInput());
    expect(state.config.americanoVariant).toBe('team');
    const round = mustRound(state);
    expect(round.round.pairingMode).toBe('americano_team');
    expect(round.round.matches).toHaveLength(2);
    const pairs = round.round.matches.flatMap((match) => [
      [...match.teamA].sort().join('|'),
      [...match.teamB].sort().join('|'),
    ]);
    expect(pairs).toContain('p1|p2');
    expect(pairs).toContain('p3|p4');
  });

  it('plays a Berger round-robin so every team meets every other team once', () => {
    let state = mustCreate(americanoInput({ players: makePlayers(8), courtCount: 2 }));
    const seen = new Set<string>();
    for (let round = 1; round <= 3; round += 1) {
      const generated = mustRound(state);
      for (const match of generated.round.matches) {
        const teamA = [...match.teamA].sort().join('/');
        const teamB = [...match.teamB].sort().join('/');
        const key = [teamA, teamB].sort().join(' vs ');
        expect(seen.has(key)).toBe(false);
        seen.add(key);
      }
      state = scoreRound(generated.state);
    }
    expect(seen.size).toBe(6);
  });

  it('reports a partial Team-Americano plan when courts cannot fit a full round', () => {
    const meta = teamAmericanoMeta(12, 1, null);
    expect(meta.teams).toBe(6);
    expect(meta.fullRounds).toBeGreaterThan(5);
    expect(meta.isPartial).toBe(false);
    const limited = teamAmericanoMeta(12, 1, 3);
    expect(limited.plannedRounds).toBe(3);
    expect(limited.isPartial).toBe(true);
  });

  it('supports Individual Americano partner rotation', () => {
    const created = createTournament(americanoInput({ americanoVariant: 'individual' }));
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const round1 = mustRound(created.value);
    expect(round1.round.pairingMode).toBe('americano_individual');
    const partners = new Set<string>();
    let state = created.value;
    for (let round = 1; round <= 7; round += 1) {
      const generated = mustRound(state);
      for (const match of generated.round.matches) {
        partners.add([...match.teamA].sort().join('|'));
        partners.add([...match.teamB].sort().join('|'));
      }
      state = scoreRound(generated.state);
    }
    expect(partners.size).toBe(28);
  });

  it('lets the organizer switch Americano variants on tournament day', () => {
    const state = mustCreate(americanoInput());
    const switched = switchAmericanoVariant(state, 'individual');
    expect(switched.ok).toBe(true);
    if (!switched.ok) return;
    const round = generateRound(switched.value);
    expect(round.ok).toBe(true);
    if (!round.ok) return;
    expect(round.value.round.pairingMode).toBe('americano_individual');
  });

  it('counts Team-Americano standings per fixed pair and never applies bye compensation', () => {
    let state = mustCreate(americanoInput({ format: 'americano' }));
    state = mustRound(state).state;
    state = scoreRound(state, 4, 2);
    const rows = computeTeamStandings(state);
    expect(rows).toHaveLength(4);
    expect(rows[0]?.name.includes(' / ')).toBe(true);
    expect(rows.every((row) => row.compensation === 0)).toBe(true);
    expect(rows[0]?.points).toBe(4);
  });

  it('keys Team-Americano standings by player ids so identical display names do not collide', () => {
    const state = mustCreate(
      americanoInput({
        players: [
          { id: 'a1', name: 'Ana' },
          { id: 'a2', name: 'Bruno' },
          { id: 'b1', name: 'Ana' },
          { id: 'b2', name: 'Bruno' },
        ],
        courtCount: 1,
      }),
    );
    let next = mustRound(state).state;
    next = scoreRound(next, 4, 2);
    const rows = computeTeamStandings(next);
    expect(rows).toHaveLength(2);
    expect(rows[0]?.name).toBe('Ana / Bruno');
    expect(rows[1]?.name).toBe('Ana / Bruno');
    expect(new Set(rows.map((row) => row.playerId)).size).toBe(2);
    expect(rows.every((row) => row.played === 1)).toBe(true);
  });

  it('builds Mixed Americano pairs with one player from each pool', () => {
    const players = makePlayers(8);
    const mixedPools = Object.fromEntries(players.map((player, index) => [player.id, index < 4 ? 'A' : 'B'])) as Record<
      string,
      'A' | 'B'
    >;
    const state = mustCreate(americanoInput({ americanoVariant: 'mixed', mixedPools, players }));
    const round = mustRound(state);
    expect(round.round.pairingMode).toBe('americano_mixed');
    for (const match of round.round.matches) {
      const pools = [...match.teamA, ...match.teamB].map((id) => mixedPools[id]);
      expect(match.teamA.map((id) => mixedPools[id]).sort()).toEqual(['A', 'B']);
      expect(match.teamB.map((id) => mixedPools[id]).sort()).toEqual(['A', 'B']);
      expect(pools).toHaveLength(4);
    }
  });
});
