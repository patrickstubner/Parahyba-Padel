import { describe, expect, it } from '@rstest/core';
import { computeTeamStandings, createTournament, generateRound, validateGroupGenderMembers } from '../../../src/engine/index.ts';
import type { GroupGenderCategory, Player, TournamentInput, TournamentState } from '../../../src/engine/types.ts';

function roster(order: string): Player[] {
  return order.split(' ').map((g, i) => ({
    id: `p${i + 1}`,
    name: `Player ${i + 1}`,
    groupId: 'g1',
    active: true,
    joinedFromRound: 1,
    ...(g === 'M' ? { gender: 'male' as const } : g === 'F' ? { gender: 'female' as const } : {}),
  }));
}

function input(order: string, category: GroupGenderCategory = 'mixed', extra: Partial<TournamentInput> = {}): TournamentInput {
  return {
    format: 'americano',
    americanoVariant: 'team',
    courtCount: 3,
    seed: 42,
    groups: [{ id: 'g1', name: 'Intermediate', genderCategory: category }],
    players: roster(order),
    ...extra,
  };
}

function start(order: string, category: GroupGenderCategory = 'mixed', extra: Partial<TournamentInput> = {}): TournamentState {
  const created = createTournament(input(order, category, extra));
  if (!created.ok) throw new Error(created.error.message);
  return created.value;
}

function playedTeams(state: TournamentState): string[] {
  const gen = generateRound(state, { groupId: 'g1' });
  if (!gen.ok) throw new Error(gen.error.message);
  return gen.value.round.matches.flatMap((m) => [m.teamA, m.teamB]).map((t) => [...t].sort().join('+')).sort();
}

describe('fixed teams in Mixed groups', () => {
  const cases: Array<[string, string[]]> = [
    ['M M F F', ['p1+p3', 'p2+p4']],
    ['M F F M M F', ['p1+p2', 'p3+p4', 'p5+p6']],
    ['F F M M', ['p1+p3', 'p2+p4']],
  ];

  for (const [order, expected] of cases) {
    it(`pairs opposite genders in list order for ${order}`, () => {
      expect(validateGroupGenderMembers('mixed', roster(order), true).blockReason).toBeNull();
      const teamAmericano = start(order);
      const americanoTeams = playedTeams(teamAmericano);
      expect(americanoTeams.length).toBe(expected.length - (expected.length % 2));
      for (const team of americanoTeams) expect(expected).toContain(team);
      const teamMexicano = start(order, 'mixed', { format: 'mexicano', americanoVariant: undefined, mexicanoOption: 'team' });
      const mexicanoTeams = playedTeams(teamMexicano);
      expect(mexicanoTeams.length).toBeGreaterThan(0);
      for (const team of mexicanoTeams) expect(expected).toContain(team);
      for (const state of [teamAmericano, teamMexicano]) {
        const standing = computeTeamStandings(state, 'g1').map((row) => [...row.playerIds].sort().join('+')).sort();
        expect(standing).toEqual(expected);
      }
    });
  }
});
