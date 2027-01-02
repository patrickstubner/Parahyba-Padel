import { afterEach, describe, expect, it } from '@rstest/core';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { useState } from 'react';
import {
  addLateJoiner,
  applyScore,
  computeTeamStandings,
  createRng,
  createTournament,
  generateRound,
  movePlayerToGroup,
  seededPairsForFinals,
  substitutePlayer,
  substitutionCandidates,
} from '../../src/engine/index.ts';
import { setPlayerPresence } from '../../src/engine/lateArrivals.ts';
import type { Result } from '../../src/engine/errors.ts';
import type { GroupGenderCategory, TournamentInput, TournamentState } from '../../src/engine/types.ts';
import { COPY } from '../../src/i18n.ts';
import { applyGripoImport, parseDelimitedRoster } from '../../src/lib/gripoImport.ts';
import { buildTournamentSnapshot } from '../../src/lib/tournamentApi.ts';
import type { StoredTournament } from '../../src/state/storage.ts';
import {
  draftFixedPairing,
  pairOrSwapTeamPlayers,
  restoreTeamOrder,
  shuffleTeamPairs,
  startTournamentFromDraft,
} from '../../src/state/draftOps.ts';
import { emptyDraft, type SetupDraft } from '../../src/state/templates.ts';
import { PlayerBoard } from '../../src/ui/PlayerBoard.tsx';
import { TeamPairingTool } from '../../src/ui/TeamPairingTool.tsx';

afterEach(() => cleanup());

function value<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(result.error.code + ': ' + result.error.message);
  return result.value;
}

function genders(order: string) {
  return order.split(' ').map((g) => (g === 'M' ? ('male' as const) : g === 'F' ? ('female' as const) : undefined));
}

function tournament(order: string, category: GroupGenderCategory = 'mixed', extra: Partial<TournamentInput> = {}): TournamentState {
  return value(
    createTournament({
      format: 'americano',
      americanoVariant: 'team',
      courtCount: 4,
      groups: [
        { id: 'g1', name: 'Mixed', genderCategory: category },
        { id: 'g2', name: 'Open', genderCategory: 'all' },
      ],
      players: genders(order).map((gender, i) => ({
        id: 'p' + (i + 1),
        name: 'Player ' + (i + 1),
        groupId: 'g1',
        ...(gender ? { gender } : {}),
      })),
      ...extra,
    }),
  );
}

function draft(order: string, category: GroupGenderCategory = 'mixed'): SetupDraft {
  return {
    ...emptyDraft('2099-12-31'),
    format: 'americano',
    americanoVariant: 'team',
    grouped: true,
    groups: [{ id: 'g1', name: 'Intermediate', active: true, genderCategory: category }],
    players: genders(order).map((gender, i) => ({
      id: 'p' + (i + 1),
      name: 'Player ' + (i + 1),
      groupId: 'g1',
      mixedPool: i % 2 === 0 ? ('A' as const) : ('B' as const),
      ...(gender ? { gender } : {}),
    })),
  };
}

const key = (team: readonly string[]) => [...team].sort().join('+');

function standingTeams(state: TournamentState): string[] {
  return computeTeamStandings(state, 'g1').map((row) => key(row.playerIds)).sort();
}

function draftTeams(d: SetupDraft, groupId: string | null = 'g1'): string[] {
  return draftFixedPairing(d, groupId).pairs.map((pair) => key(pair.map((p) => p.id))).sort();
}

function finish(state: TournamentState): TournamentState {
  let next = state;
  for (const match of state.matches) {
    if (match.status !== 'done' && !match.voided) next = value(applyScore(next, match.id, next.config.targetValue, 0));
  }
  return next;
}

function expectOpposite(state: TournamentState) {
  const gender = new Map(state.players.map((p) => [p.id, p.gender]));
  for (const match of state.matches.filter((m) => m.groupId === 'g1')) {
    for (const team of [match.teamA, match.teamB]) {
      expect(gender.get(team[0])).toBeDefined();
      expect(gender.get(team[1])).toBeDefined();
      expect(gender.get(team[0])).not.toBe(gender.get(team[1]));
    }
  }
}

function Harness({ initial, onDraft }: { initial: SetupDraft; onDraft: (d: SetupDraft) => void }) {
  const [current, setCurrent] = useState(initial);
  return (
    <TeamPairingTool
      copy={COPY.en}
      draft={current}
      onChange={(next) => {
        setCurrent(next);
        onDraft(next);
      }}
    />
  );
}

describe('Mixed pairing entry points', () => {
  it('shows the same Mixed teams in the preview and on player badges as the started tournament', () => {
    const d = draft('M M F F M F');
    const preview = render(<Harness initial={d} onDraft={() => undefined} />);
    const rows = Array.from(preview.container.querySelectorAll('[data-team-pair-row]')).map((row) =>
      key(Array.from(row.querySelectorAll('[data-team-pair-player]')).map((b) => b.getAttribute('data-team-pair-player') ?? '')),
    );
    expect(rows.sort()).toEqual(['p1+p3', 'p2+p4', 'p5+p6']);
    cleanup();

    const board = render(
      <PlayerBoard copy={COPY.en} draft={d} maxReached={false} onChange={() => undefined} onToast={() => undefined} />,
    );
    const badge = (id: string) =>
      board.container.querySelector('[data-card-player="' + id + '"] [data-team-badge]')?.textContent;
    expect(['p1', 'p2', 'p3', 'p4', 'p5', 'p6'].map(badge)).toEqual(['T1', 'T2', 'T1', 'T2', 'T3', 'T3']);

    const started = value(startTournamentFromDraft(d));
    expectOpposite(started);
    expect(standingTeams(started)).toEqual(rows);
  });

  it('rejects a manual same-gender pair with a clear error and supports a valid manual swap', () => {
    const d = draft('M M F F M F');
    expect(pairOrSwapTeamPlayers(d, 'p1', 'p2')).toBe(d);
    expect(pairOrSwapTeamPlayers(d, 'p3', 'p4')).toBe(d);

    let current = d;
    const view = render(<Harness initial={d} onDraft={(next) => (current = next)} />);
    const click = (id: string) => fireEvent.click(view.container.querySelector('[data-team-pair-player="' + id + '"]')!);
    click('p1');
    click('p2');
    expect(view.container.querySelector('[role="alert"]')?.textContent).toBe(COPY.en.groupGenderMixedFixedTeamsHint);
    expect(current).toBe(d);

    click('p4');
    expect(view.container.querySelector('[role="alert"]')).toBeNull();
    expect(draftTeams(current)).toEqual(['p1+p4', 'p2+p3', 'p5+p6']);
    expect(standingTeams(value(startTournamentFromDraft(current)))).toEqual(draftTeams(current));

    // Selecting two players who already form a Mixed team is a no-op.
    click('p1');
    click('p4');
    expect(view.container.querySelector('[data-team-pair-prompt]')).toBeNull();
  });

  it('pairs a reserve player manually and restores the original Mixed order', () => {
    const d = draft('M M M F F');
    const changed = pairOrSwapTeamPlayers(d, 'p3', 'p4');
    const result = draftFixedPairing(changed, 'g1');
    expect(draftTeams(changed)).toEqual(['p2+p5', 'p3+p4']);
    expect(result.unpaired.map((p) => p.id)).toEqual(['p1']);
    const restored = restoreTeamOrder(changed, d.players.map((p) => p.id), 'g1');
    expect(draftTeams(restored)).toEqual(['p1+p4', 'p2+p5']);
  });

  it('creates varied random man-woman pairs without changing other groups', () => {
    const d = draft('M M M F F F U');
    d.groups.push({ id: 'g2', name: 'Open', active: true });
    d.players.push(
      { id: 'o1', name: 'Open 1', groupId: 'g2', mixedPool: 'A' },
      { id: 'o2', name: 'Open 2', groupId: 'g2', mixedPool: 'B' },
    );
    const seen = new Set<string>();
    for (let seed = 1; seed <= 20; seed += 1) {
      const next = shuffleTeamPairs(d, 'g1', createRng(seed));
      const pairing = draftFixedPairing(next, 'g1');
      expect(pairing.pairs).toHaveLength(3);
      for (const [a, b] of pairing.pairs) {
        expect([a.gender, b.gender].sort()).toEqual(['female', 'male']);
      }
      expect(pairing.unpaired.map((p) => p.id)).toEqual(['p7']);
      expect(next.players.filter((p) => p.groupId === 'g2').map((p) => p.id)).toEqual(['o1', 'o2']);
      seen.add(draftTeams(next).join(','));
    }
    expect(seen.size).toBeGreaterThan(1);
  });

  const sameGender: Array<[GroupGenderCategory, string]> = [
    ['all', 'M M F F'],
    ['men', 'M M M M'],
    ['women', 'F F F F'],
  ];
  for (const [category, order] of sameGender) {
    it('keeps consecutive pairs and manual same-gender edits in ' + category + ' groups', () => {
      const state = value(generateRound(tournament(order, category), { groupId: 'g1' })).state;
      expect(standingTeams(state)).toEqual(['p1+p2', 'p3+p4']);
      const d = draft(order, category);
      expect(draftTeams(d)).toEqual(['p1+p2', 'p3+p4']);
      expect(draftTeams(pairOrSwapTeamPlayers(d, 'p1', 'p3'))).toEqual(['p1+p3', 'p2+p4']);
    });
  }

  it('leaves unknown and surplus players unpaired without guessing', () => {
    const d = draft('U M M M F F');
    const pairing = draftFixedPairing(d, 'g1');
    expect(draftTeams(d)).toEqual(['p2+p5', 'p3+p6']);
    expect(pairing.unpaired.map((p) => p.id)).toEqual(['p1', 'p4']);
    const view = render(<Harness initial={d} onDraft={() => undefined} />);
    expect(view.container.querySelectorAll('[data-team-pair-unpaired]')).toHaveLength(2);
    expect(view.container.querySelector('[data-team-pair-mixed-hint]')?.textContent).toContain('Player 1, Player 4');

    const generated = value(generateRound(tournament('U M M M F F'), { groupId: 'g1' }));
    expect([...generated.round.byes].sort()).toEqual(['p1', 'p4']);
    expectOpposite(generated.state);
  });

  it('uses linked multi-group gender in the preview and engine', () => {
    const d = draft('M M F F');
    d.groups.push({ id: 'g2', name: 'Open', active: true });
    const first = d.players[0]!;
    const linked = { ...first };
    delete linked.gender;
    d.players[0] = linked;
    d.players.push({ ...first, id: 'p1__mg1', groupId: 'g2' });
    d.players.push(
      { id: 'o1', name: 'Open 1', groupId: 'g2', mixedPool: 'A', gender: 'male' },
      { id: 'o2', name: 'Open 2', groupId: 'g2', mixedPool: 'B', gender: 'female' },
      { id: 'o3', name: 'Open 3', groupId: 'g2', mixedPool: 'A', gender: 'male' },
    );
    expect(draftTeams(d)).toEqual(['p1+p3', 'p2+p4']);
    const started = value(startTournamentFromDraft(d));
    expect(standingTeams(started)).toEqual(['p1+p3', 'p2+p4']);
  });

  it('forms Mixed teams from imported players', () => {
    const parsed = parseDelimitedRoster(
      [
        'Group,Player,Sexo',
        'Intermediate (Mixed),Ben,Masculino',
        'Intermediate (Mixed),Carl,Masculino',
        'Intermediate (Mixed),Ana,Feminino',
        'Intermediate (Mixed),Dora,Feminino',
      ].join('\n'),
    );
    if (!parsed.ok) throw new Error('import failed');
    const imported = applyGripoImport(
      { ...emptyDraft('2099-12-31'), format: 'americano', americanoVariant: 'team' },
      {
        groups: parsed.roster.groups.map((g) => ({ name: g.name, players: g.players })),
        ungrouped: [],
        playerGenders: parsed.roster.playerGenders,
      },
      'replace',
    ).draft;
    const group = imported.groups.find((g) => g.active)!;
    expect(group.genderCategory).toBe('mixed');
    const pairs = draftFixedPairing(imported, group.id).pairs.map((pair) => pair.map((p) => p.name).join('+'));
    expect(pairs).toEqual(['Ben+Ana', 'Carl+Dora']);
    expectOpposite(value(startTournamentFromDraft(imported)));
  });

  it('pairs late arrivals with an unpaired player of the opposite gender', () => {
    let state = value(generateRound(tournament('M M M F F F F', 'mixed', { americanoVariant: 'individual' }), { groupId: 'g1' })).state;
    state = finish(state);
    state = { ...state, config: { ...state.config, americanoVariant: 'team' } };
    state = value(addLateJoiner(state, { id: 'late', name: 'Late Man', groupId: 'g1', gender: 'male' }));
    const next = value(generateRound(state, { groupId: 'g1' })).state;
    const lateMatch = next.matches.filter((m) => m.roundNumber === 2).find((m) => [...m.teamA, ...m.teamB].includes('late'));
    expect(lateMatch).toBeDefined();
    expect([key(lateMatch!.teamA), key(lateMatch!.teamB)]).toContain(key(['late', 'p7']));
    expectOpposite(next);
  });

  it('toggles presence and moves groups by the actual Mixed team', () => {
    const state = value(generateRound(tournament('M M F F M F M F'), { groupId: 'g1' })).state;
    const absent = value(setPlayerPresence(state, 'p1', false));
    expect(absent.toggledPlayerIds.sort()).toEqual(['p1', 'p3']);
    const back = value(setPlayerPresence(absent.state, 'p3', true));
    expect(back.state.players.filter((p) => p.groupId === 'g1').every((p) => p.active)).toBe(true);

    const moved = value(movePlayerToGroup(state, 'p2', 'g2')).state;
    expect(moved.players.filter((p) => p.groupId === 'g2').map((p) => p.id).sort()).toEqual(['p2', 'p4']);
    expect(standingTeams(moved)).toEqual(['p1+p3', 'p5+p6', 'p7+p8']);
  });

  it('keeps the Mixed team after a substitution and excludes the actual partner', () => {
    let state = value(generateRound(tournament('M M F F M F'), { groupId: 'g1' })).state;
    const candidates = substitutionCandidates(state, 'p1').map((c) => c.playerId);
    expect(candidates).not.toContain('p3');
    state = value(substitutePlayer(state, 'p1', { kind: 'walk_in', name: 'Replacement', gender: 'male' })).state;
    const sub = state.players.find((p) => p.name === 'Replacement')!;
    expect(standingTeams(state)).toContain(key([sub.id, 'p3']));
    state = finish(state);
    state = value(generateRound(state, { groupId: 'g1' })).state;
    expectOpposite(state);
  });

  it('seeds finals and preserves Mixed teams through Smart Americano', () => {
    let state = tournament('M M F F M M F F M F', 'mixed', {
      courtCount: 1,
      finalsEnabled: true,
      finalsMode: 'final_only',
    });
    state = finish(value(generateRound(state, { groupId: 'g1' })).state);
    state = finish(value(generateRound(state, { groupId: 'g1' })).state);
    const pairs = seededPairsForFinals(state, 'g1').map(key).sort();
    expect(pairs).toEqual(
      [['p1', 'p3'], ['p2', 'p4'], ['p5', 'p7'], ['p6', 'p8'], ['p9', 'p10']].map(key).sort(),
    );
    expectOpposite(state);
  });

  it('publishes adjacent Mixed teams for public views without requiring public gender', () => {
    const state = value(generateRound(tournament('M M F F M M F F', 'mixed', { courtCount: 1 }), { groupId: 'g1' })).state;
    const stored: StoredTournament = {
      id: 't1',
      slug: 't1',
      title: 'Cup',
      eventDate: '2027-01-02',
      completedAt: null,
      livestreams: {},
      engine: state,
      phase: 'live',
      startTime: '18:00',
      endTime: '21:00',
      randomRounds: [],
      groupRandomRounds: [],
      queuedMatchIds: [],
      version: 1,
      isTest: false,
    } as unknown as StoredTournament;
    const snapshot = buildTournamentSnapshot(stored);
    expect(snapshot.players.map((p) => p.id)).toEqual(['p1', 'p3', 'p2', 'p4', 'p5', 'p7', 'p6', 'p8']);
    expect(state.players.map((p) => p.id)).toEqual(['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8']);

    const byId = new Map(state.players.map((p) => [p.id, p]));
    const publicState: TournamentState = {
      ...state,
      mixedPools: {},
      players: snapshot.players.map((p) => {
        const copy = { ...byId.get(p.id)! };
        delete copy.gender;
        return copy;
      }),
    };
    expect(standingTeams(publicState)).toEqual(standingTeams(state));
    expect(standingTeams({ ...publicState, matches: [] })).toEqual(standingTeams(state));

    // An older published order is restored from the published matches.
    const older: TournamentState = {
      ...publicState,
      players: state.players.map((p) => {
        const copy = { ...p };
        delete copy.gender;
        return copy;
      }),
    };
    const played = new Set(state.matches.flatMap((m) => [key(m.teamA), key(m.teamB)]));
    for (const team of played) expect(standingTeams(older)).toContain(team);

    const open = value(generateRound(tournament('M M F F', 'all'), { groupId: 'g1' })).state;
    expect(buildTournamentSnapshot({ ...stored, engine: open }).players.map((p) => p.id)).toEqual(['p1', 'p2', 'p3', 'p4']);
  });
});
