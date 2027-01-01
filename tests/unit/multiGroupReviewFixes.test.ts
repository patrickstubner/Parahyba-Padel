import { describe, expect, it } from '@rstest/core';
import {
  applyScore,
  createTournament,
  generateAllGroupRounds,
  generateRound,
  movePlayerToGroup,
  multiGroupRestOverrideAvailable,
  personClashes,
  personNeedsRest,
  restoreMatch,
  setPlayerPresence,
  substitutePlayer,
  voidMatch,
} from '../../src/engine/index.ts';
import type { Match, TournamentState } from '../../src/engine/types.ts';

function players(count: number, groupId: string, prefix: string) {
  return Array.from({ length: count }, (_, index) => ({ id: prefix + (index + 1), name: prefix.toUpperCase() + (index + 1), groupId }));
}

/** Men, Mix and Third; Carol plays in Men (p1) and Mix (p1__mg1). */
function threeGroups(maxRounds: number | null = null): TournamentState {
  const men = players(4, 'men', 'p');
  men[0] = { id: 'p1', name: 'Carol', groupId: 'men' };
  const mix = players(4, 'mix', 'x');
  mix[0] = { id: 'p1__mg1', name: 'Carol', groupId: 'mix' };
  const third = players(4, 'third', 't');
  const created = createTournament({
    format: 'mexicano',
    courtCount: 3,
    ...(maxRounds !== null ? { maxRounds } : {}),
    groups: [
      { id: 'men', name: 'Men' },
      { id: 'mix', name: 'Mix' },
      { id: 'third', name: 'Third' },
    ],
    players: [...men, ...mix, ...third],
  });
  if (!created.ok) throw new Error(created.error.message);
  return created.value;
}

function started(state: TournamentState): TournamentState {
  const all = generateAllGroupRounds(state);
  if (!all.ok) throw new Error(all.error.message);
  return all.value.state;
}

function score(state: TournamentState, matchId: string): TournamentState {
  const result = applyScore(state, matchId, 4, 2);
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}

/** Finishes all open matches so that Carol's Men match finishes last. */
function finishWithCarolLast(state: TournamentState): TournamentState {
  let next = state;
  const open = next.matches.filter((match) => match.status !== 'done');
  for (const match of open.filter((match) => match.groupId !== 'men')) next = score(next, match.id);
  for (const match of open.filter((match) => match.groupId === 'men')) next = score(next, match.id);
  return next;
}

function withoutFinishSeq(state: TournamentState): TournamentState {
  return {
    ...state,
    matches: state.matches.map((match) => {
      const { finishSeq: _drop, ...rest } = match;
      void _drop;
      return rest as Match;
    }),
  };
}

describe('review repro 1: stall exception must not start a round without rest', () => {
  it('holds Mix back after Carol finished her only Men round last, and offers the organizer override', () => {
    const state = finishWithCarolLast(started(threeGroups(1)));
    const mix = generateRound(state, { groupId: 'mix' });
    expect(mix.ok).toBe(false);
    if (!mix.ok) expect(mix.error.code).toBe('MULTI_GROUP_PLAYER_REST');
    expect(multiGroupRestOverrideAvailable(state, 'mix')).toBe(true);
  });

  it('starts the held-back round only with the explicit override', () => {
    const state = finishWithCarolLast(started(threeGroups(1)));
    const mix = generateRound(state, { groupId: 'mix', allowMultiGroupRestOverride: true });
    expect(mix.ok).toBe(true);
    if (mix.ok) expect(mix.value.round.matches.some((match) => match.groupId === 'mix')).toBe(true);
  });

  it('does not offer the override while another match is still running', () => {
    let state = started(threeGroups());
    const men = state.matches.find((match) => match.groupId === 'men')!;
    state = score(state, men.id);
    // Third is still playing, so play can progress without an override.
    expect(multiGroupRestOverrideAvailable(state, 'mix')).toBe(false);
  });

  it('never lets the override put a person on two courts at the same time', () => {
    const state = started(threeGroups());
    const playing = state.matches.find((match) => [...match.teamA, ...match.teamB].includes('p1'))!;
    const other = playing.groupId === 'men' ? 'mix' : 'men';
    const forced = generateRound(state, { groupId: other, allowMultiGroupRestOverride: true });
    expect(forced.ok).toBe(false);
    if (!forced.ok) expect(forced.error.code).toBe('MULTI_GROUP_PLAYER_BUSY');
    expect(multiGroupRestOverrideAvailable(state, other)).toBe(false);
  });
});

describe('review repro 2: substitution onto two courts', () => {
  it("rejects substituting Carol's Mix entry or root into an open match while her Men match is open", () => {
    const state = started(threeGroups());
    expect(state.matches.some((match) => match.groupId === 'men' && match.status !== 'done')).toBe(true);
    for (const candidate of ['p1__mg1', 'p1']) {
      const result = substitutePlayer(state, 't1', { kind: 'other_team', playerId: candidate });
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.code).toBe('MULTI_GROUP_PLAYER_BUSY');
      const forced = substitutePlayer(state, 't1', { kind: 'other_team', playerId: candidate }, { allowMultiGroupRestOverride: true });
      expect(forced.ok).toBe(false);
      if (!forced.ok) expect(forced.error.code).toBe('MULTI_GROUP_PLAYER_BUSY');
    }
  });

  it('applies the rest rule to substitutions, with the same override', () => {
    let state = started(threeGroups());
    // Third finishes its round and starts the next one, so it has an open match again.
    const third = state.matches.find((match) => match.groupId === 'third')!;
    state = score(state, third.id);
    const nextThird = generateRound(state, { groupId: 'third' });
    if (!nextThird.ok) throw new Error(nextThird.error.message);
    state = nextThird.value.state;
    // Carol's Men match finishes last.
    const men = state.matches.find((match) => match.groupId === 'men')!;
    state = score(state, men.id);
    const blocked = substitutePlayer(state, 't1', { kind: 'other_team', playerId: 'p1__mg1' });
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) expect(blocked.error.code).toBe('MULTI_GROUP_PLAYER_REST');
    const forced = substitutePlayer(state, 't1', { kind: 'other_team', playerId: 'p1__mg1' }, { allowMultiGroupRestOverride: true });
    expect(forced.ok).toBe(true);
  });
});

describe('review repro 3: reopening a finished match', () => {
  it("blocks resetting Carol's Men match to 0:0 while her Mix match is open, and keeps finish_seq", () => {
    let state = finishWithCarolLast(started(threeGroups()));
    const mix = generateRound(state, { groupId: 'mix', allowMultiGroupRestOverride: true });
    if (!mix.ok) throw new Error(mix.error.message);
    state = mix.value.state;
    const men = state.matches.find((match) => match.id === 'men-r1-c1')!;
    expect(men.finishSeq).toBeDefined();
    const reopened = applyScore(state, men.id, 0, 0);
    expect(reopened.ok).toBe(false);
    if (!reopened.ok) expect(reopened.error.code).toBe('MULTI_GROUP_REOPEN_CLASH');
    expect(personClashes(state.matches)).toHaveLength(0);
  });

  it('blocks restoring an annulled 0:0 match when that would put a person on two courts', () => {
    let state = started(threeGroups());
    const men = state.matches.find((match) => match.groupId === 'men')!;
    const voided = voidMatch(state, men.id);
    if (!voided.ok) throw new Error(voided.error.message);
    state = voided.value;
    // Men is annulled, so Mix may start once rest is satisfied or overridden.
    for (const match of state.matches.filter((match) => match.groupId === 'third' && match.status !== 'done')) {
      state = score(state, match.id);
    }
    const mix = generateRound(state, { groupId: 'mix', allowMultiGroupRestOverride: true });
    if (!mix.ok) throw new Error(mix.error.code);
    state = mix.value.state;
    const restored = restoreMatch(state, men.id);
    expect(restored.ok).toBe(false);
    if (!restored.ok) expect(restored.error.code).toBe('MULTI_GROUP_REOPEN_CLASH');
  });

  it('clears finish_seq when a finished match is reopened without a clash', () => {
    let state = started(threeGroups());
    const third = state.matches.find((match) => match.groupId === 'third')!;
    state = score(state, third.id);
    expect(state.matches.find((match) => match.id === third.id)!.finishSeq).toBe(1);
    const reopened = applyScore(state, third.id, 0, 0);
    expect(reopened.ok).toBe(true);
    if (reopened.ok) expect(reopened.value.matches.find((match) => match.id === third.id)!.finishSeq).toBeUndefined();
  });
});

describe('review finding 4: voided matches and legacy matches without finish_seq', () => {
  it('does not count an annulled match that was never played as the rest match', () => {
    let state = started(threeGroups());
    // Carol's Men match finishes first, then the Third match is annulled without being played.
    const men = state.matches.find((match) => match.groupId === 'men')!;
    state = score(state, men.id);
    const third = state.matches.find((match) => match.groupId === 'third' && match.status !== 'done')!;
    const voided = voidMatch(state, third.id);
    if (!voided.ok) throw new Error(voided.error.message);
    state = voided.value;
    const mix = generateRound(state, { groupId: 'mix' });
    expect(mix.ok).toBe(false);
    if (!mix.ok) expect(mix.error.code).toBe('MULTI_GROUP_PLAYER_REST');
  });

  it('does not block legacy matches without finish_seq forever', () => {
    let state = started(threeGroups());
    for (const match of [...state.matches]) state = score(state, match.id);
    const legacy = withoutFinishSeq(state);
    // Carol played Men; another legacy match (Third) was also finished. Order unknown: rest counts as done.
    expect(personNeedsRest(legacy.matches, 'p1', 'mix')).toBe(false);
    const mix = generateRound(legacy, { groupId: 'mix' });
    expect(mix.ok).toBe(true);
  });

  it('treats legacy matches without finish_seq as finished before matches with one', () => {
    let state = started(threeGroups());
    const men = state.matches.find((match) => match.groupId === 'men')!;
    state = score(state, men.id);
    // Men match becomes legacy (no sequence); then Third finishes with a sequence number.
    let legacy = withoutFinishSeq(state);
    const third = legacy.matches.find((match) => match.groupId === 'third' && match.status !== 'done')!;
    legacy = score(legacy, third.id);
    expect(personNeedsRest(legacy.matches, 'p1', 'mix')).toBe(false);
  });

  it('still requires rest when the only legacy finished match is the person\'s own', () => {
    let state = started(threeGroups());
    const men = state.matches.find((match) => match.groupId === 'men')!;
    state = withoutFinishSeq(score(state, men.id));
    expect(personNeedsRest(state.matches, 'p1', 'mix')).toBe(true);
  });
});

describe('other roster paths keep rule (a)', () => {
  it('moving Carol\'s Mix entry into Third does not put her on two courts while Men is open', () => {
    const state = started(threeGroups());
    const moved = movePlayerToGroup(state, 'p1__mg1', 'third');
    if (moved.ok) {
      expect(personClashes(moved.value.state.matches)).toHaveLength(0);
    }
    void setPlayerPresence;
  });
});
