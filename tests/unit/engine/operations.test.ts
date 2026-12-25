import { describe, expect, it } from '@rstest/core';
import {
  addLateJoiner,
  applyScore,
  computeStandings,
  generateAllGroupRounds,
  generateRound,
  mergeGroups,
  renameGroup,
  setCourtClosed,
} from '../../../src/engine/index.ts';
import { makePlayers, mexicanoInput, mustCreate, mustRound, scoreRound } from './helpers.ts';

describe('late joiners, courts, and groups', () => {
  it('adds a late joiner from the next round without changing prior matches', () => {
    let state = mustCreate(mexicanoInput({ players: makePlayers(8) }));
    const first = mustRound(state);
    state = scoreRound(first.state, 4, 2);
    const prior = state.matches.map((match) => ({ ...match, teamA: [...match.teamA], teamB: [...match.teamB] }));
    const joined = addLateJoiner(state, { id: 'late1', name: 'Late Player' });
    expect(joined.ok).toBe(true);
    if (!joined.ok) return;
    expect(joined.value.players.find((player) => player.id === 'late1')?.joinedFromRound).toBe(2);
    expect(joined.value.matches).toEqual(prior);

    const second = mustRound(joined.value);
    const playing = new Set(second.round.matches.flatMap((match) => [...match.teamA, ...match.teamB]));
    expect(playing.has('late1')).toBe(true);
    expect(second.state.matches.filter((match) => match.roundNumber === 1)).toHaveLength(prior.length);
  });

  it('blocks late joiners in Super 8', () => {
    const state = mustCreate(mexicanoInput({ mexicanoOption: 'super8' }));
    const joined = addLateJoiner(state, { id: 'late1', name: 'Late Player' });
    expect(joined.ok).toBe(false);
    if (joined.ok) return;
    expect(joined.error.code).toBe('LATE_JOIN_BLOCKED');
  });

  it('assigns priority courts without rotating them between rounds', () => {
    let state = mustCreate(
      mexicanoInput({
        courts: [
          { number: 2, name: 'Side', priority: 2 },
          { number: 1, name: 'Center', priority: 1 },
        ],
      }),
    );
    const first = mustRound(state);
    expect(first.round.matches.find((match) => match.courtNumber === 1)).toBeDefined();
    state = scoreRound(first.state);
    const second = mustRound(state);
    expect(second.round.matches.map((match) => match.courtNumber).sort((a, b) => a - b)).toEqual([1, 2]);
    const closed = setCourtClosed(second.state, 2, true);
    expect(closed.ok).toBe(true);
    if (!closed.ok) return;
    const third = mustRound(scoreRound(closed.value));
    expect(third.round.matches).toHaveLength(1);
    expect(third.round.matches[0]?.courtNumber).toBe(1);
  });

  it('runs independent rounds per group and keeps group_id null for open tournaments', () => {
    const open = mustCreate(mexicanoInput());
    expect(mustRound(open).round.groupId).toBeNull();

    const grouped = mustCreate({
      format: 'mexicano',
      courtCount: 2,
      groups: [
        { id: 'g-ini', name: 'Iniciante' },
        { id: 'g-adv', name: 'Avancado' },
      ],
      players: [...makePlayers(4, 'g-ini', 'i'), ...makePlayers(4, 'g-adv', 'a')],
    });
    const first = generateAllGroupRounds(grouped);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(first.value.rounds).toHaveLength(2);
    expect(first.value.state.groupRounds['g-ini']).toBe(1);
    expect(first.value.state.groupRounds['g-adv']).toBe(1);

    let state = first.value.state;
    for (const match of state.matches.filter((item) => item.groupId === 'g-ini')) {
      const scored = applyScore(state, match.id, 5, 1);
      expect(scored.ok).toBe(true);
      if (!scored.ok) return;
      state = scored.value;
    }
    const nextIni = generateRound(state, { groupId: 'g-ini' });
    expect(nextIni.ok).toBe(true);
    if (!nextIni.ok) return;
    expect(nextIni.value.round.roundNumber).toBe(2);
    expect(nextIni.value.state.groupRounds['g-adv']).toBe(1);
    expect(nextIni.value.round.matches.every((match) => match.groupId === 'g-ini')).toBe(true);
  });

  it('renames groups by stable id and merges with a slash separator', () => {
    const state = mustCreate({
      format: 'mexicano',
      courtCount: 2,
      groups: [
        { id: 'g-ini', name: 'Iniciante' },
        { id: 'g-int', name: 'Intermediario' },
        { id: 'g-adv', name: 'Avancado' },
      ],
      players: [...makePlayers(4, 'g-ini', 'i'), ...makePlayers(2, 'g-int', 'n'), ...makePlayers(4, 'g-adv', 'a')],
    });
    const renamed = renameGroup(state, 'g-ini', 'Beginner');
    expect(renamed.ok).toBe(true);
    if (!renamed.ok) return;
    expect(renamed.value.groups.find((group) => group.id === 'g-ini')?.name).toBe('Beginner');
    expect(renamed.value.players.filter((player) => player.groupId === 'g-ini')).toHaveLength(4);

    const merged = mergeGroups(renamed.value, ['g-ini', 'g-int']);
    expect(merged.ok).toBe(true);
    if (!merged.ok) return;
    expect(merged.value.groups.find((group) => group.id === 'g-ini')?.name).toBe('Beginner / Intermediario');
    expect(merged.value.players.filter((player) => player.groupId === 'g-ini')).toHaveLength(6);
    expect(merged.value.groups.some((group) => group.id === 'g-int')).toBe(false);
  });

  it('merges every group into an open tournament', () => {
    const state = mustCreate({
      format: 'americano',
      courtCount: 2,
      groups: [
        { id: 'g1', name: 'A' },
        { id: 'g2', name: 'B' },
      ],
      players: [...makePlayers(4, 'g1', 'a'), ...makePlayers(4, 'g2', 'b')],
    });
    const merged = mergeGroups(state, ['g1', 'g2']);
    expect(merged.ok).toBe(true);
    if (!merged.ok) return;
    expect(merged.value.groups).toHaveLength(0);
    expect(merged.value.players.every((player) => player.groupId === null)).toBe(true);
  });

  it('rejects invalid scores and unknown matches', () => {
    const state = mustRound(mustCreate(mexicanoInput())).state;
    const bad = applyScore(state, state.matches[0]!.id, -1, 7);
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.error.code).toBe('INVALID_SCORE');
    const missing = applyScore(state, 'missing', 6, 0);
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.error.code).toBe('MATCH_NOT_FOUND');
  });

  it('compensates a late joiner inside the same group only', () => {
    let state = mustCreate({
      format: 'mexicano',
      courtCount: 2,
      targetValue: 21,
      groups: [
        { id: 'g1', name: 'A' },
        { id: 'g2', name: 'B' },
      ],
      players: [...makePlayers(4, 'g1', 'a'), ...makePlayers(4, 'g2', 'b')],
    });
    const first = generateAllGroupRounds(state);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    state = first.value.state;
    for (const match of state.matches) {
      const scored = applyScore(state, match.id, 12, 9);
      expect(scored.ok).toBe(true);
      if (!scored.ok) return;
      state = scored.value;
    }
    const joined = addLateJoiner(state, { id: 'late1', name: 'Late', groupId: 'g1' });
    expect(joined.ok).toBe(true);
    if (!joined.ok) return;
    const rows = computeStandings(joined.value, 'g1');
    const late = rows.find((row) => row.playerId === 'late1');
    expect(late?.compensation).toBe(10);
    const other = computeStandings(joined.value, 'g2');
    expect(other.every((row) => row.compensation === 0)).toBe(true);
  });
});
