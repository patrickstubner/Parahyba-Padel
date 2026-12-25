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

  it('keeps the merged group round counter at the maximum of the merged groups', () => {
    let state = mustCreate({
      format: 'mexicano',
      courtCount: 2,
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
    expect(state.groupRounds.g1).toBe(1);
    expect(state.groupRounds.g2).toBe(1);

    for (let round = 1; round < 3; round += 1) {
      for (const match of state.matches.filter((item) => item.groupId === 'g2' && item.status !== 'done')) {
        const scored = applyScore(state, match.id, 4, 2);
        expect(scored.ok).toBe(true);
        if (!scored.ok) return;
        state = scored.value;
      }
      const next = generateRound(state, { groupId: 'g2' });
      expect(next.ok).toBe(true);
      if (!next.ok) return;
      state = next.value.state;
    }
    expect(state.groupRounds.g1).toBe(1);
    expect(state.groupRounds.g2).toBe(3);

    const merged = mergeGroups(state, ['g1', 'g2']);
    expect(merged.ok).toBe(true);
    if (!merged.ok) return;
    expect(merged.value.groups).toHaveLength(0);
    expect(merged.value.groupRounds['']).toBe(3);

    const partialBase = mustCreate({
      format: 'mexicano',
      courtCount: 3,
      groups: [
        { id: 'g1', name: 'A' },
        { id: 'g2', name: 'B' },
        { id: 'g3', name: 'C' },
      ],
      players: [...makePlayers(4, 'g1', 'a'), ...makePlayers(4, 'g2', 'b'), ...makePlayers(4, 'g3', 'c')],
    });
    const started = generateAllGroupRounds(partialBase);
    expect(started.ok).toBe(true);
    if (!started.ok) return;
    let partial = started.value.state;
    for (let round = 1; round < 3; round += 1) {
      for (const match of partial.matches.filter((item) => item.groupId === 'g2' && item.status !== 'done')) {
        const scored = applyScore(partial, match.id, 4, 2);
        expect(scored.ok).toBe(true);
        if (!scored.ok) return;
        partial = scored.value;
      }
      const next = generateRound(partial, { groupId: 'g2' });
      expect(next.ok).toBe(true);
      if (!next.ok) return;
      partial = next.value.state;
    }
    const partialMerged = mergeGroups(partial, ['g1', 'g2']);
    expect(partialMerged.ok).toBe(true);
    if (!partialMerged.ok) return;
    expect(partialMerged.value.groupRounds.g1).toBe(3);
    const nextMerged = generateRound(partialMerged.value, { groupId: 'g1' });
    expect(nextMerged.ok).toBe(true);
    if (!nextMerged.ok) return;
    expect(nextMerged.value.round.roundNumber).toBe(4);
  });

  it('does not double-book courts when three groups share two courts', () => {
    const state = mustCreate({
      format: 'mexicano',
      courtCount: 2,
      groups: [
        { id: 'g1', name: 'A' },
        { id: 'g2', name: 'B' },
        { id: 'g3', name: 'C' },
      ],
      players: [...makePlayers(4, 'g1', 'a'), ...makePlayers(4, 'g2', 'b'), ...makePlayers(4, 'g3', 'c')],
      courtPriorities: { g1: [1], g2: [1], g3: [2] },
    });
    const generated = generateAllGroupRounds(state);
    expect(generated.ok).toBe(true);
    if (!generated.ok) return;
    const courts = generated.value.state.matches.map((match) => match.courtNumber);
    expect(new Set(courts).size).toBe(courts.length);
    expect(courts.length).toBeLessThanOrEqual(2);

    const blocked = generateRound(generated.value.state, { groupId: 'g3' });
    expect(blocked.ok).toBe(false);
    if (blocked.ok) return;
    expect(blocked.error.code).toBe('INVALID_COURT');
  });

  it('allocates shared courts without double-booking 12 and 4 players on 3 courts', () => {
    const state = mustCreate({
      format: 'mexicano',
      courtCount: 3,
      groups: [
        { id: 'g1', name: 'Large' },
        { id: 'g2', name: 'Small' },
      ],
      players: [...makePlayers(12, 'g1', 'a'), ...makePlayers(4, 'g2', 'b')],
      courtPriorities: { g1: [1, 2], g2: [1] },
    });
    const generated = generateAllGroupRounds(state);
    expect(generated.ok).toBe(true);
    if (!generated.ok) return;
    const courts = generated.value.state.matches.map((match) => match.courtNumber);
    expect(new Set(courts).size).toBe(courts.length);
    expect(generated.value.state.matches.filter((match) => match.groupId === 'g1')).toHaveLength(2);
    expect(generated.value.state.matches.filter((match) => match.groupId === 'g2')).toHaveLength(1);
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
