import { describe, expect, it } from '@rstest/core';
import { fireEvent, render } from '@testing-library/react';
import {
  addLateJoiner,
  applyScore,
  createTournament,
  generateAllGroupRounds,
  generateRound,
  mergeGroups,
  movePlayerToGroup,
  substitutePlayer,
  substitutionCandidates,
} from './engine/index.ts';
import type { Result } from './engine/errors.ts';
import { planSmartAmericanoRound } from './engine/smartAmericano.ts';
import type { CourtPlan, Match, PlayerGender, TournamentInput, TournamentState } from './engine/types.ts';
import { applyGripoImport, parseDelimitedRoster } from './lib/gripoImport.ts';
import {
  applyPlayerGroups,
  assignDefaultGroups,
  canMovePlayerToGroup,
  deactivateGroupWithReassignment,
  movePlayerInDraft,
  startTournamentFromDraft,
} from './state/draftOps.ts';
import { emptyDraft, type SetupDraft } from './state/templates.ts';
import { PlayerBoard } from './ui/PlayerBoard.tsx';
import { COPY } from './i18n.ts';

function value<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(result.error.code + ': ' + result.error.message);
  return result.value;
}

function roster(pattern: string, groupId = 'g1', prefix = 'p'): TournamentInput['players'] {
  return pattern.split(' ').map((g, i) => {
    const gender: PlayerGender = g === 'M' ? 'male' : 'female';
    return { id: prefix + (i + 1), name: prefix.toUpperCase() + (i + 1), groupId, gender };
  });
}

function mixedTournament(pattern: string, extra: Partial<TournamentInput> = {}): TournamentState {
  return value(
    createTournament({
      format: 'americano',
      americanoVariant: 'team',
      courtCount: 2,
      groups: [{ id: 'g1', name: 'Mixed group', genderCategory: 'mixed' }],
      players: roster(pattern),
      ...extra,
    }),
  );
}

function expectMixed(state: TournamentState, plans: readonly (CourtPlan | Match)[]) {
  expect(plans.length).toBeGreaterThan(0);
  for (const plan of plans) {
    for (const team of [plan.teamA, plan.teamB]) {
      const genders = team.map((id) => state.players.find((p) => p.id === id)?.gender);
      expect([...genders].sort()).toEqual(['female', 'male']);
    }
  }
}

function finish(state: TournamentState): TournamentState {
  let next = state;
  for (const match of state.matches) {
    if (match.status !== 'done') next = value(applyScore(next, match.id, next.config.targetValue, 0));
  }
  return next;
}

describe('Mixed fixed teams and Smart Americano', () => {
  it('rejects Team Americano in a Mixed group when fixed pair p7 and p8 are two men', () => {
    // Reviewer reproduction: 5 men and 3 women.
    const state = mixedTournament('M F M F M F M M');
    const result = generateRound(state, { groupId: 'g1' });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe('GROUP_GENDER_MISMATCH');
      expect(result.error.message).toContain('P7 + P8');
      expect(result.error.message).toContain('1 man and 1 woman');
    }
    expect(generateAllGroupRounds(state).ok).toBe(false);

    const switching = mixedTournament('M F M F M F M M', { americanoVariant: 'individual' });
    expect(generateRound(switching, { groupId: 'g1', americanoVariant: 'team' }).ok).toBe(false);

    const women = mixedTournament('F M F M F F');
    expect(generateRound(women, { groupId: 'g1' }).ok).toBe(false);

    const missing = mixedTournament('M F M F');
    const withoutGender = {
      ...missing,
      players: missing.players.map((p) => {
        if (p.id !== 'p4') return p;
        const rest = { ...p };
        delete rest.gender;
        return rest;
      }),
    };
    expect(generateRound(withoutGender, { groupId: 'g1' }).ok).toBe(false);
  });

  it('keeps valid mixed fixed teams and still allows same-gender teams in an All group', () => {
    let state = mixedTournament('M F F M M F F M');
    for (let round = 0; round < 4; round += 1) {
      const generated = value(generateRound(state, { groupId: 'g1' }));
      expectMixed(generated.state, generated.round.matches);
      for (const match of generated.round.matches) {
        for (const team of [match.teamA, match.teamB]) {
          expect([['p1', 'p2'], ['p3', 'p4'], ['p5', 'p6'], ['p7', 'p8']].some(
            (fixed) => team.every((id) => fixed.includes(id)),
          )).toBe(true);
        }
      }
      state = finish(generated.state);
    }

    const open = mixedTournament('M F M F M F M M', {
      groups: [{ id: 'g1', name: 'Open', genderCategory: 'all' }],
    });
    expect(generateRound(open, { groupId: 'g1' }).ok).toBe(true);
  });

  it('keeps Smart Americano pairs mixed after a player is absent', () => {
    let state = mixedTournament('M M F F M M F F M F', { americanoVariant: 'individual' });
    state = finish(value(generateRound(state, { groupId: 'g1' })).state);
    state = {
      ...state,
      players: state.players.map((p) => (p.id === 'p3' ? { ...p, active: false } : p)),
    };
    const pool = state.players.filter((p) => p.active).map((p) => p.id);
    const smart = planSmartAmericanoRound(state, 'g1', 2, pool, 2, 'individual');
    expect(smart).not.toBeNull();
    expectMixed(state, smart ?? []);

    for (let round = 0; round < 4; round += 1) {
      const generated = value(generateRound(state, { groupId: 'g1' }));
      expectMixed(generated.state, generated.round.matches);
      state = finish(generated.state);
    }
  });

  it('repairs duplicate persons in Mixed groups without creating same-gender teams', () => {
    let state = mixedTournament('M M F F M M F F', { americanoVariant: 'individual' });
    state = value(generateRound(state, { groupId: 'g1' })).state;

    // Model a male player who also appears as a substitute alias in the same group.
    const alias: TournamentState['players'][number] = {
      id: 'sub-1--p1--p7',
      name: 'P1 alias',
      groupId: 'g1',
      active: true,
      joinedFromRound: 1,
      gender: 'male',
    };
    const extraWomen: TournamentState['players'] = [
      { id: 'p9', name: 'P9', groupId: 'g1', active: true, joinedFromRound: 1, gender: 'male' },
      { id: 'p10', name: 'P10', groupId: 'g1', active: true, joinedFromRound: 1, gender: 'female' },
    ];
    state = {
      ...finish(state),
      players: [
        ...state.players.filter((p) => p.id !== 'p7'),
        { ...state.players.find((p) => p.id === 'p7')!, active: false },
        alias,
        ...extraWomen,
      ],
    };
    for (let round = 0; round < 4; round += 1) {
      const generated = generateRound(state, { groupId: 'g1' });
      if (!generated.ok) throw new Error(generated.error.message);
      expectMixed(generated.value.state, generated.value.round.matches);
      state = finish(generated.value.state);
    }
  });
});

describe('emergency substitution and multi-group rules', () => {
  function twoGroups(): TournamentState {
    return value(
      createTournament({
        format: 'americano',
        americanoVariant: 'individual',
        courtCount: 2,
        groups: [
          { id: 'gM', name: 'Men', genderCategory: 'men' },
          { id: 'gF', name: 'Women', genderCategory: 'women' },
          { id: 'gF2', name: 'Women 2', genderCategory: 'women' },
        ],
        players: [
          ...roster('M M M M', 'gM', 'm'),
          ...roster('F F F F', 'gF', 'f'),
          ...roster('F F F F', 'gF2', 'x'),
        ],
      }),
    );
  }

  it('enforces the hard clash rule and the rest rule for emergency gender substitutions', () => {
    let state = value(generateRound(twoGroups(), { groupId: 'gF' })).state;
    expect(state.matches).toHaveLength(1);

    // Busy in another group: neither override allows the substitution.
    const menRunning = value(generateRound(state, { groupId: 'gM' })).state;
    const busy = substitutePlayer(
      menRunning,
      'm1',
      { kind: 'other_team', playerId: 'f1' },
      { allowAnyGenderOverride: true, allowMultiGroupRestOverride: true },
    );
    expect(busy.ok).toBe(false);
    if (!busy.ok) expect(busy.error.code).toBe('MULTI_GROUP_PLAYER_BUSY');

    // The women's match is the most recently finished match, so f1 still needs rest.
    state = finish(state);
    state = value(generateRound(state, { groupId: 'gM' })).state;
    const rest = substitutePlayer(state, 'm1', { kind: 'other_team', playerId: 'f1' }, { allowAnyGenderOverride: true });
    expect(rest.ok).toBe(false);
    if (!rest.ok) expect(rest.error.code).toBe('MULTI_GROUP_PLAYER_REST');
    expect(state.players.find((p) => p.id === 'm1')?.active).toBe(true);

    // Only the separate rest override, together with the gender override, allows it.
    const restOnly = substitutePlayer(state, 'm1', { kind: 'other_team', playerId: 'f1' }, { allowMultiGroupRestOverride: true });
    expect(restOnly.ok).toBe(false);
    if (!restOnly.ok) expect(restOnly.error.code).toBe('GROUP_GENDER_MISMATCH');
    const both = value(
      substitutePlayer(
        state,
        'm1',
        { kind: 'other_team', playerId: 'f1' },
        { allowAnyGenderOverride: true, allowMultiGroupRestOverride: true },
      ),
    );
    expect(both.genderOverrideUsed).toBe(true);
  });

  it('rejects a linked substitute whose other entry is busy in the same current round', () => {
    let state = twoGroups();
    state = value(generateRound(state, { groupId: 'gF' })).state;
    state = value(generateRound(state, { groupId: 'gM' })).state;

    // Add an inactive linked record: the person is still busy through f1.
    state = {
      ...state,
      players: [
        ...state.players,
        { id: 'f1__mg1', name: 'F1', groupId: 'gF2', active: false, joinedFromRound: 1, gender: 'female' },
      ],
    };
    const result = substitutePlayer(
      state,
      'm1',
      { kind: 'eliminated', playerId: 'f1__mg1' },
      { allowAnyGenderOverride: true, allowMultiGroupRestOverride: true },
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('MULTI_GROUP_PLAYER_BUSY');
  });
});

describe('import and linked multi-group gender guards', () => {
  function draft(category: 'men' | 'women' | 'all' = 'men'): SetupDraft {
    return {
      ...emptyDraft('2027-01-02'),
      format: 'americano',
      americanoVariant: 'individual',
      grouped: true,
      groups: [{ id: 'g1', name: 'First', active: true, ...(category !== 'all' ? { genderCategory: category } : {}) }],
      players: ['A', 'B', 'C', 'D'].map((name, i) => ({
        id: 'p' + (i + 1),
        name,
        groupId: 'g1',
        mixedPool: 'A' as const,
        ...(category === 'women' ? { gender: 'female' as const } : category === 'men' ? { gender: 'male' as const } : {}),
      })),
    };
  }

  it('leaves a player unassigned with a hint when no group allows their gender', () => {
    const base = draft('men');
    const input: SetupDraft = {
      ...base,
      players: [...base.players, { id: 'p5', name: 'Ana', groupId: null, mixedPool: 'B', gender: 'female' }],
    };
    let current = assignDefaultGroups(input);
    expect(current.players.find((p) => p.id === 'p5')?.groupId).toBeNull();
    expect(startTournamentFromDraft(current).ok).toBe(false);

    const view = render(
      <PlayerBoard
        copy={COPY.de}
        draft={current}
        maxReached={false}
        onChange={(next) => {
          current = next;
        }}
        onToast={() => {}}
      />,
    );
    expect(view.container.querySelector('[data-unassigned-player="p5"]')?.textContent).toContain('Ana');
    expect(view.container.querySelector('[data-unassigned-players-hint]')?.textContent).toBe(
      COPY.de.groupGenderUnassignedHint,
    );
    const option = view.container.querySelector<HTMLOptionElement>('[data-unassigned-move="p5"] option[value="g1"]');
    expect(option?.disabled).toBe(true);
    fireEvent.change(view.container.querySelector('[data-unassigned-gender="p5"]')!, { target: { value: '' } });
    expect(current.players.find((p) => p.id === 'p5')?.groupId).toBe('g1');
    view.unmount();

    // Adding a suitable group assigns the player.
    const withWomen: SetupDraft = {
      ...input,
      groups: [...input.groups, { id: 'g2', name: 'Second', active: true, genderCategory: 'women' }],
    };
    expect(assignDefaultGroups(withWomen).players.find((p) => p.id === 'p5')?.groupId).toBe('g2');

    const womenOnly = draft('women');
    const man = assignDefaultGroups({
      ...womenOnly,
      players: [...womenOnly.players, { id: 'p5', name: 'Ben', groupId: null, mixedPool: 'A', gender: 'male' }],
    });
    expect(man.players.find((p) => p.id === 'p5')?.groupId).toBeNull();
  });

  it('does not import players into an opposite-gender group', () => {
    const csv = ['Group,Player,Sexo', 'First,Ana,Feminino', 'First,Ben,Masculino'].join('\n');
    const parsed = parseDelimitedRoster(csv);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const plan = {
      groups: parsed.roster.groups.map((g) => ({ name: g.name, players: g.players })),
      ungrouped: [] as string[],
      playerGenders: parsed.roster.playerGenders,
    };
    const merged = applyGripoImport(draft('men'), plan, 'merge');
    expect(merged.draft.players.find((p) => p.name === 'Ana')?.groupId).toBeNull();
    expect(merged.draft.players.find((p) => p.name === 'Ben')?.groupId).toBe('g1');

    const ungrouped = applyGripoImport(
      draft('men'),
      { groups: [], ungrouped: ['Clara'], playerGenders: { clara: 'female' }, ungroupedTargetGroupName: 'First' },
      'merge',
    );
    expect(ungrouped.draft.players.find((p) => p.name === 'Clara')?.groupId).toBeNull();

    const replaced = applyGripoImport(
      emptyDraft('2027-01-02'),
      {
        groups: [
          { name: 'Men (M)', players: ['Ana', 'Ben'] },
          { name: 'Women (F)', players: ['Clara'] },
        ],
        ungrouped: [],
        playerGenders: { ana: 'female', ben: 'male', clara: 'female' },
      },
      'replace',
    );
    const women = replaced.draft.groups.find((g) => g.genderCategory === 'women');
    expect(replaced.draft.players.find((p) => p.name === 'Ana')?.groupId).toBe(women?.id);

    // Direct engine input and later moves are rejected as well.
    const direct = createTournament({
      format: 'americano',
      courtCount: 1,
      groups: [{ id: 'g1', name: 'Men', genderCategory: 'men' }],
      players: roster('M M M F'),
    });
    expect(direct.ok).toBe(false);
  });

  it('applies a person gender to every linked entry in setup, creation, and live play', () => {
    const base = draft('men');
    const d: SetupDraft = {
      ...base,
      groups: [...base.groups, { id: 'g2', name: 'Open', active: true }],
      players: [
        ...base.players,
        { id: 'p9', name: 'Ana', groupId: 'g2', mixedPool: 'B', gender: 'female' },
        { id: 'p9__mg1', name: 'Ana', groupId: null, mixedPool: 'B' },
      ],
    };
    expect(canMovePlayerToGroup(d, 'p9__mg1', 'g1')).toBe(false);
    expect(movePlayerInDraft(d, 'p9__mg1', 'g1')).toEqual(d);
    expect(assignDefaultGroups(d).players.find((p) => p.id === 'p9__mg1')?.groupId).toBe('g2');
    expect(applyPlayerGroups(d, 'p9__mg1', ['g1'])).toEqual({ ok: false, reason: 'gender_mismatch' });

    const deactivated = deactivateGroupWithReassignment(
      { ...d, groups: [...d.groups, { id: 'g3', name: 'Third', active: true }], players: d.players.map((p) => (p.id === 'p9__mg1' ? { ...p, groupId: 'g3' } : p)) },
      'g3',
      { p9__mg1: 'g1' },
    );
    expect(deactivated.players.find((p) => p.id === 'p9__mg1')?.groupId).toBeNull();

    const input: TournamentInput = {
      format: 'americano',
      americanoVariant: 'individual',
      courtCount: 2,
      groups: [
        { id: 'g1', name: 'Men', genderCategory: 'men' },
        { id: 'g2', name: 'Open' },
      ],
      players: [...roster('M M M M M', 'g1'), ...roster('F F F F F', 'g2', 'f')],
    };
    for (const gender of [undefined, 'male', 'female'] as const) {
      const bad = createTournament({
        ...input,
        players: [...input.players, { id: 'f1__mg1', name: 'F1', groupId: 'g1', ...(gender ? { gender } : {}) }],
      });
      expect(bad.ok).toBe(false);
      if (!bad.ok) expect(bad.error.code).toBe('GROUP_GENDER_MISMATCH');
    }

    const live = value(generateRound(value(createTournament(input)), { groupId: 'g1' })).state;
    const late = addLateJoiner(live, { id: 'f1__mg1', name: 'F1', groupId: 'g1' });
    expect(late.ok).toBe(false);
    if (!late.ok) expect(late.error.code).toBe('GROUP_GENDER_MISMATCH');

    // A linked record without its own gender still carries the person's gender.
    const linkedUnset: TournamentState = {
      ...live,
      players: [
        ...live.players,
        { id: 'f1__mg1', name: 'F1', groupId: 'g2', active: false, joinedFromRound: 1 },
        { id: 'f2__mg1', name: 'F2', groupId: 'g2', active: true, joinedFromRound: 1 },
      ].map((p) => (p.id === 'f2' ? { ...p, active: false } : p)),
    };
    const sub = substitutePlayer(linkedUnset, 'p1', { kind: 'eliminated', playerId: 'f1__mg1' });
    expect(sub.ok).toBe(false);
    if (!sub.ok) expect(sub.error.code).toBe('GROUP_GENDER_MISMATCH');
    expect(
      substitutionCandidates(linkedUnset, 'p1', { allowAnyGenderOverride: true }).find((c) => c.playerId === 'f1__mg1')
        ?.requiresGenderOverride,
    ).toBe(true);

    const move = movePlayerToGroup(linkedUnset, 'f2__mg1', 'g1');
    expect(move.ok).toBe(false);
    if (!move.ok) expect(move.error.code).toBe('GROUP_GENDER_MISMATCH');

    const three = value(
      createTournament({
        ...input,
        groups: [...(input.groups ?? []), { id: 'g3', name: 'Other', genderCategory: 'women' }],
        players: [...input.players, ...roster('F F F F', 'g3', 'w')],
      }),
    );
    const forbiddenMerge = mergeGroups(three, ['g1', 'g2']);
    expect(forbiddenMerge.ok).toBe(false);
    if (!forbiddenMerge.ok) expect(forbiddenMerge.error.code).toBe('GROUP_GENDER_MISMATCH');
    expect(mergeGroups(three, ['g2', 'g1']).ok).toBe(true);
  });
});
