import { describe, expect, it } from '@rstest/core';
import { computeGroupTeamStandings, computeTeamStandings, createTournament, generateRound } from '../../../src/engine/index.ts';
import type { PlayerGender, TournamentInput, TournamentState } from '../../../src/engine/types.ts';

const fixedModes: Array<[string, Partial<TournamentInput>]> = [
  ['Team Americano', { format: 'americano', americanoVariant: 'team' }],
  ['Team Mexicano', { format: 'mexicano', mexicanoOption: 'team' }],
];

const rotatingModes: Array<[string, Partial<TournamentInput>]> = [
  ['Individual Americano', { format: 'americano', americanoVariant: 'individual' }],
  ['Mixed Americano', { format: 'americano', americanoVariant: 'mixed' }],
  ['Ranked Mexicano', { format: 'mexicano', mexicanoOption: 'ranked' }],
  ['Random Mexicano', { format: 'mexicano', mexicanoOption: 'random' }],
  ['Balanced Mexicano', { format: 'mexicano', mexicanoOption: 'balanced' }],
];

function start(extra: Partial<TournamentInput> = {}): TournamentState {
  const created = createTournament({
    format: 'americano',
    americanoVariant: 'team',
    courtCount: 1,
    seed: 42,
    groups: [{ id: 'g1', name: 'Intermediate', genderCategory: 'mixed' }],
    players: ['male', 'male', 'female', 'female'].map((gender, i) => ({
      id: `p${i + 1}`,
      name: `Player ${i + 1}`,
      groupId: 'g1',
      gender: gender as PlayerGender,
    })),
    ...extra,
  });
  if (!created.ok) throw new Error(created.error.message);
  return created.value;
}

function teams(state: TournamentState): string[] {
  const view = (rows: ReturnType<typeof computeTeamStandings>) =>
    rows.map((row) => [...row.playerIds].sort().join('+')).sort();
  const all = view(computeTeamStandings(state, 'g1'));
  expect(view(computeGroupTeamStandings(state, 'g1'))).toEqual(all);
  expect(view(computeTeamStandings(state))).toEqual(all);
  return all;
}

function withoutGender(state: TournamentState): TournamentState {
  return {
    ...state,
    mixedPools: {},
    players: state.players.map((player) => {
      const copy = { ...player };
      delete copy.gender;
      return copy;
    }),
  };
}

function withGender(state: TournamentState, id: string, gender: unknown): TournamentState {
  return {
    ...state,
    players: state.players.map((player) =>
      player.id === id ? ({ ...player, gender } as unknown as typeof player) : player,
    ),
  };
}

describe('Mixed group standings follow-ups', () => {
  it.each(fixedModes)('uses opposite-gender pairs for %s', (_name, mode) => {
    expect(teams(start(mode))).toEqual(['p1+p3', 'p2+p4']);
  });

  it.each(rotatingModes)('keeps consecutive pairs for %s with and without gender data', (_name, mode) => {
    const state = start(mode);
    const consecutive = ['p1+p2', 'p3+p4'];
    expect(teams(state)).toEqual(consecutive);
    expect(teams(withoutGender(state))).toEqual(consecutive);
    const generated = generateRound(state, { groupId: 'g1' });
    if (!generated.ok) throw new Error(generated.error.message);
    expect(teams(generated.value.state)).toEqual(consecutive);
    expect(teams(withoutGender(generated.value.state))).toEqual(consecutive);
  });

  describe.each(fixedModes)('%s gender data', (_name, mode) => {
    function olderPublicState(): TournamentState {
      const state = start(mode);
      const generated = generateRound(state, { groupId: 'g1' });
      if (!generated.ok) throw new Error(generated.error.message);
      return withoutGender(generated.value.state);
    }

    it('restores public teams from matches when no gender is present', () => {
      const state = olderPublicState();
      const actual = teams(state);
      expect(actual).toContain([...state.matches[0]!.teamA].sort().join('+'));
      expect(actual).toContain([...state.matches[0]!.teamB].sort().join('+'));
    });

    it.each<unknown>(['unknown', 'other', '', 'Male', 'FEMALE', 1])('ignores invalid gender value %j', (gender) => {
      const state = olderPublicState();
      expect(teams(withGender(state, 'p2', gender))).toEqual(teams(state));
    });

    it.each(['male', 'female'] as const)('treats %s as valid gender data', (gender) => {
      const state = olderPublicState();
      // Only one player has a valid gender, so no opposite-gender pair can be formed.
      expect(teams(withGender(state, 'p2', gender))).toEqual([]);
    });

    it('uses valid gender data even when another player has an invalid value', () => {
      const state = start(mode);
      expect(teams(withGender(state, 'p2', 'unknown'))).toEqual(['p1+p3']);
    });
  });
});
