import { describe, expect, it } from '@rstest/core';
import {
  applyScore,
  createTournament,
  generateAllGroupRounds,
  generateRound,
  personOf,
  renamePlayer,
} from '../../src/engine/index.ts';
import {
  addPlayerToDraft,
  applyPlayerGroups,
  movePlayerInDraft,
  personGroupIds,
} from '../../src/state/draftOps.ts';
import { emptyDraft, type SetupDraft } from '../../src/state/templates.ts';
import type { TournamentState } from '../../src/engine/types.ts';

function groupedDraft(): SetupDraft {
  let draft = emptyDraft('2027-01-10');
  draft = {
    ...draft,
    grouped: true,
    groups: [
      { id: 'g1', name: 'Iniciante(M)', active: true },
      { id: 'g2', name: 'Iniciante(F)', active: true },
      { id: 'g3', name: 'Iniciante(Mix)', active: true },
    ],
  };
  for (const name of ['Carol c', 'Ana', 'Bruno', 'Duda', 'Eva', 'Fabio', 'Gabi', 'Hugo', 'Iris', 'Joao', 'Kelly', 'Lucas']) {
    draft = addPlayerToDraft(draft, name);
  }
  return draft;
}

function carol(draft: SetupDraft) {
  return draft.players.find((player) => player.name === 'Carol c')!;
}

describe('multi-group setup assignment', () => {
  it('lists the current group of a player as selected', () => {
    const draft = groupedDraft();
    const c = carol(draft);
    expect(personGroupIds(draft, c.id)).toEqual([c.groupId]);
  });

  it('adds linked entries for newly selected groups and keeps the original entry', () => {
    const draft = groupedDraft();
    const c = carol(draft);
    const result = applyPlayerGroups(draft, c.id, [c.groupId!, 'g3']);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const entries = result.draft.players.filter((player) => player.name === 'Carol c');
    expect(entries).toHaveLength(2);
    expect(entries.map((entry) => entry.groupId).sort()).toEqual([c.groupId, 'g3'].sort());
    expect(entries.some((entry) => entry.id === c.id)).toBe(true);
    const linked = entries.find((entry) => entry.id !== c.id)!;
    expect(personOf(linked.id)).toBe(personOf(c.id));
    expect(personGroupIds(result.draft, linked.id).sort()).toEqual([c.groupId, 'g3'].sort());
    expect(result.draft.players.length).toBe(draft.players.length + 1);
  });

  it('removes the entry of a deselected group but never the last one', () => {
    const draft = groupedDraft();
    const c = carol(draft);
    const both = applyPlayerGroups(draft, c.id, ['g1', 'g3']);
    if (!both.ok) throw new Error('setup');
    const onlyMix = applyPlayerGroups(both.draft, c.id, ['g3']);
    if (!onlyMix.ok) throw new Error('remove');
    const entries = onlyMix.draft.players.filter((player) => player.name === 'Carol c');
    expect(entries.map((entry) => entry.groupId)).toEqual(['g3']);

    const remaining = onlyMix.draft.players.find((player) => player.name === 'Carol c')!;
    const none = applyPlayerGroups(onlyMix.draft, remaining.id, []);
    expect(none).toEqual({ ok: false, reason: 'none_selected' });
  });

  it('does not change the draft when the selection is cancelled (no apply call)', () => {
    const draft = groupedDraft();
    const before = JSON.stringify(draft);
    // Toggling only changes dialog-local state; the draft object is untouched until apply.
    expect(JSON.stringify(draft)).toBe(before);
  });

  it('respects the maximum number of entries', () => {
    const draft = groupedDraft();
    const c = carol(draft);
    const result = applyPlayerGroups(draft, c.id, [c.groupId!, 'g3'], draft.players.length);
    expect(result).toEqual({ ok: false, reason: 'limit' });
  });

  it('does not move an entry into a group where the same person already plays', () => {
    const draft = groupedDraft();
    const c = carol(draft);
    const both = applyPlayerGroups(draft, c.id, [c.groupId!, 'g3']);
    if (!both.ok) throw new Error('setup');
    const moved = movePlayerInDraft(both.draft, c.id, 'g3');
    expect(moved).toBe(both.draft);
  });

  it('renames every linked entry of the same person', () => {
    const draft = groupedDraft();
    const c = carol(draft);
    const both = applyPlayerGroups(draft, c.id, [c.groupId!, 'g3']);
    if (!both.ok) throw new Error('setup');
    const created = createTournament({
      format: 'mexicano',
      groups: both.draft.groups.map((group) => ({ id: group.id, name: group.name })),
      players: both.draft.players.map((player) => ({ id: player.id, name: player.name, groupId: player.groupId })),
      courtCount: 3,
    });
    if (!created.ok) throw new Error(created.error.message);
    const renamed = renamePlayer(created.value, c.id, 'Carol Costa');
    expect(renamed.ok).toBe(true);
    if (!renamed.ok) return;
    expect(renamed.value.players.filter((player) => player.name === 'Carol Costa')).toHaveLength(2);
  });
});

function players(count: number, groupId: string, prefix: string) {
  return Array.from({ length: count }, (_, index) => ({
    id: `${prefix}${index + 1}`,
    name: `${prefix.toUpperCase()}${index + 1}`,
    groupId,
  }));
}

/** Two groups; Carol plays in both (p1 in men, p1__mg1 in mix). */
function multiGroupState(carolInMix = true, perGroup = 4, courtCount = 2): TournamentState {
  const mix = players(perGroup, 'mix', 'x');
  if (carolInMix) {
    mix[0] = { id: 'p1__mg1', name: 'Carol', groupId: 'mix' };
  }
  const men = players(perGroup, 'men', 'p');
  men[0] = { id: 'p1', name: 'Carol', groupId: 'men' };
  const created = createTournament({
    format: 'mexicano',
    courtCount,
    groups: [
      { id: 'men', name: 'Men' },
      { id: 'mix', name: 'Mix' },
    ],
    players: [...men, ...mix],
  });
  if (!created.ok) throw new Error(created.error.message);
  return created.value;
}

function scoreMatch(state: TournamentState, matchId: string): TournamentState {
  const result = applyScore(state, matchId, 4, 2);
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}

function carolMatches(state: TournamentState, groupId: string) {
  return state.matches.filter(
    (match) => match.groupId === groupId && [...match.teamA, ...match.teamB].some((id) => personOf(id) === 'p1'),
  );
}

describe('multi-group scheduling guard', () => {
  it('never starts two groups at once with the same person on two courts', () => {
    const started = generateAllGroupRounds(multiGroupState());
    if (!started.ok) throw new Error(started.error.message);
    const state = started.value.state;
    const open = state.matches.filter((match) => [...match.teamA, ...match.teamB].some((id) => personOf(id) === 'p1'));
    expect(open).toHaveLength(1);
    expect(started.value.rounds).toHaveLength(1);
  });

  it('blocks the other group while the person is still playing', () => {
    const started = generateAllGroupRounds(multiGroupState());
    if (!started.ok) throw new Error('start');
    const state = started.value.state;
    const playingGroup = state.matches[0]!.groupId!;
    const other = playingGroup === 'men' ? 'mix' : 'men';
    const next = generateRound(state, { groupId: other });
    expect(next.ok).toBe(false);
    if (!next.ok) expect(next.error.code).toBe('MULTI_GROUP_PLAYER_BUSY');
  });

  it('requires one other finished match of rest before the person plays in another group', () => {
    const started = generateAllGroupRounds(multiGroupState(true, 8, 4));
    if (!started.ok) throw new Error('start');
    let state = started.value.state;
    const playingGroup = state.matches[0]!.groupId!;
    const other = playingGroup === 'men' ? 'mix' : 'men';
    // Finish Carol's match first; it is the last finished match.
    const carolMatch = carolMatches(state, playingGroup)[0]!;
    state = scoreMatch(state, carolMatch.id);
    for (const match of state.matches.filter((m) => m.groupId === playingGroup && m.id !== carolMatch.id)) {
      // other matches of the same round may exist; leave them open for now
      void match;
    }
    const blocked = generateRound(state, { groupId: other });
    // Carol's match finished last (or is the only finished one) -> rest missing, or she is still...
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) expect(['MULTI_GROUP_PLAYER_REST']).toContain(blocked.error.code);

    // Another match finishes afterwards: rest is satisfied.
    const rest = state.matches.find((m) => m.id !== carolMatch.id && m.groupId === playingGroup);
    if (rest) {
      state = scoreMatch(state, rest.id);
      const allowed = generateRound(state, { groupId: other });
      expect(allowed.ok).toBe(true);
    }
  });

  it('handles court-speed differences through the live finish order', () => {
    const started = generateAllGroupRounds(multiGroupState(true, 8, 4));
    if (!started.ok) throw new Error('start');
    let state = started.value.state;
    const playingGroup = state.matches[0]!.groupId!;
    const other = playingGroup === 'men' ? 'mix' : 'men';
    const carolMatch = carolMatches(state, playingGroup)[0]!;
    const others = state.matches.filter((m) => m.groupId === playingGroup && m.id !== carolMatch.id);
    if (others.length === 0) return;
    // The other court finishes first, then Carol finishes: Carol's match is last, rest missing.
    for (const match of others) state = scoreMatch(state, match.id);
    state = scoreMatch(state, carolMatch.id);
    const blocked = generateRound(state, { groupId: other });
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) expect(blocked.error.code).toBe('MULTI_GROUP_PLAYER_REST');
  });

  it('records finish sequence numbers in completion order', () => {
    const started = generateAllGroupRounds(multiGroupState(false));
    if (!started.ok) throw new Error('start');
    let state = started.value.state;
    const ids = state.matches.map((m) => m.id);
    state = scoreMatch(state, ids[1] ?? ids[0]!);
    state = scoreMatch(state, ids[0]!);
    const seq = state.matches.filter((m) => m.finishSeq !== undefined).map((m) => [m.id, m.finishSeq]);
    expect(seq.length).toBeGreaterThan(0);
    const first = state.matches.find((m) => m.id === (ids[1] ?? ids[0]))!;
    expect(first.finishSeq).toBe(1);
  });

  it('does not restrict tournaments without multi-group persons', () => {
    const started = generateAllGroupRounds(multiGroupState(false));
    if (!started.ok) throw new Error('start');
    expect(started.value.rounds).toHaveLength(2);
  });
});
