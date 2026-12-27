import { describe, expect, it } from '@rstest/core';
import {
  applyScore,
  computeGroupStandings,
  computeGroupTeamStandings,
  computeTeamStandings,
  computeStandings,
  finalsStatus,
  generateAllGroupRounds,
  generateRound,
  movePlayerToGroup,
  restoreMatch,
  upcomingAmericanoSchedule,
  voidMatch,
} from '../../../src/engine/index.ts';
import type { TournamentState } from '../../../src/engine/types.ts';
import { makePlayers, mustCreate, scoreRound } from './helpers.ts';

function grouped(variant: 'team' | 'individual' | 'mixed', perGroup = 8, extra: Record<string, unknown> = {}): TournamentState {
  const created = mustCreate({
    format: 'americano',
    americanoVariant: variant,
    courtCount: 4,
    groups: [
      { id: 'gA', name: 'Group A' },
      { id: 'gB', name: 'Group B' },
    ],
    players: [...makePlayers(perGroup, 'gA', 'a'), ...makePlayers(perGroup, 'gB', 'b')],
    ...extra,
  });
  const all = generateAllGroupRounds(created);
  if (!all.ok) throw new Error(all.error.message);
  return all.value.state;
}

function scoreGroup(state: TournamentState, groupId: string, a = 4, b = 2): TournamentState {
  let next = state;
  const round = next.groupRounds[groupId] ?? 0;
  for (const match of next.matches.filter((m) => m.groupId === groupId && m.roundNumber === round)) {
    const applied = applyScore(next, match.id, a, b);
    if (!applied.ok) throw new Error(applied.error.message);
    next = applied.value;
  }
  return next;
}

function nextGroup(state: TournamentState, groupId: string): TournamentState {
  const gen = generateRound(state, { groupId });
  if (!gen.ok) throw new Error(gen.error.message);
  return gen.value.state;
}

function playersOf(match: { teamA: [string, string]; teamB: [string, string] }): string[] {
  return [...match.teamA, ...match.teamB];
}

describe('void and restore matches', () => {
  it('excludes a voided match from standings and counts it again after restore', () => {
    let state = scoreRound(grouped('individual'));
    const match = state.matches.find((m) => m.groupId === 'gA')!;
    const before = computeGroupStandings(state, 'gA');
    const voided = voidMatch(state, match.id);
    expect(voided.ok).toBe(true);
    if (!voided.ok) return;
    state = voided.value;
    const after = computeGroupStandings(state, 'gA');
    for (const id of playersOf(match)) {
      const row = after.find((r) => r.playerId === id)!;
      expect(row.played).toBe(0);
      expect(row.points).toBe(0);
      expect(row.wins + row.losses + row.draws).toBe(0);
    }
    const stored = state.matches.find((m) => m.id === match.id)!;
    expect(stored.voided).toBe(true);
    expect(stored.scoreA).toBe(match.scoreA);
    const restored = restoreMatch(state, match.id);
    expect(restored.ok).toBe(true);
    if (!restored.ok) return;
    expect(computeGroupStandings(restored.value, 'gA')).toEqual(before);
    expect(restored.value.matches.find((m) => m.id === match.id)!.voided).toBeUndefined();
  });

  it('does not give Mexicano compensation for a voided match and rejects score edits while voided', () => {
    const created = mustCreate({ format: 'mexicano', courtCount: 1, players: makePlayers(5) });
    const gen = generateRound(created);
    if (!gen.ok) throw new Error(gen.error.message);
    let state = scoreRound(gen.value.state);
    const match = state.matches[0]!;
    const voided = voidMatch(state, match.id);
    if (!voided.ok) throw new Error(voided.error.message);
    state = voided.value;
    const rows = computeStandings(state);
    for (const id of playersOf(match)) {
      expect(rows.find((r) => r.playerId === id)!.played).toBe(0);
    }
    const edit = applyScore(state, match.id, 3, 3);
    expect(edit.ok).toBe(false);
    if (!edit.ok) expect(edit.error.code).toBe('MATCH_VOIDED');
  });

  it('treats a voided match in the current round as settled for advancing', () => {
    let state = grouped('individual');
    const current = state.matches.filter((m) => m.groupId === 'gA');
    const first = applyScore(state, current[0]!.id, 5, 1);
    if (!first.ok) throw new Error(first.error.message);
    state = first.value;
    for (const match of current.slice(1)) {
      const v = voidMatch(state, match.id);
      if (!v.ok) throw new Error(v.error.message);
      state = v.value;
    }
    const round = state.groupRounds['gA']!;
    const settled = state.matches
      .filter((m) => m.groupId === 'gA' && m.roundNumber === round)
      .every((m) => m.status === 'done' || m.voided === true);
    expect(settled).toBe(true);
    expect(generateRound(state, { groupId: 'gA' }).ok).toBe(true);
  });

  it('rebuilds an unplayed first final round when a group match is voided', () => {
    let state = mustCreate({
      format: 'americano',
      americanoVariant: 'individual',
      courtCount: 2,
      players: makePlayers(4),
      finalsEnabled: true,
      finalsMode: 'final_only',
      maxRounds: 1,
    });
    const r1 = generateRound(state);
    if (!r1.ok) throw new Error(r1.error.message);
    state = scoreRound(r1.value.state, 5, 1);
    const fin = generateRound(state);
    if (!fin.ok) throw new Error(fin.error.message);
    state = fin.value.state;
    expect(finalsStatus(state, null).inFinals).toBe(true);
    const groupMatch = state.matches.find((m) => m.stage === undefined)!;
    const finalBefore = state.matches.filter((m) => m.stage !== undefined).map((m) => [...m.teamA, ...m.teamB].join(','));
    const voided = voidMatch(state, groupMatch.id);
    if (!voided.ok) throw new Error(voided.error.message);
    const finalAfter = voided.value.matches.filter((m) => m.stage !== undefined);
    expect(finalAfter.length).toBeGreaterThan(0);
    expect(finalAfter.every((m) => (m.scoreA ?? 0) === 0 && (m.scoreB ?? 0) === 0)).toBe(true);
    void finalBefore;
  });

  it('rejects voiding a decided knockout match when a later final round has scores', () => {
    let state = mustCreate({
      format: 'americano',
      americanoVariant: 'team',
      courtCount: 2,
      players: makePlayers(8),
      finalsEnabled: true,
      finalsMode: 'semifinals_final',
      maxRounds: 1,
    });
    const r1 = generateRound(state);
    if (!r1.ok) throw new Error(r1.error.message);
    state = scoreRound(r1.value.state, 5, 1);
    const sf = generateRound(state);
    if (!sf.ok) throw new Error(sf.error.message);
    state = scoreRound(sf.value.state, 4, 2);
    const semi = state.matches.find((m) => m.stage === 'semifinal')!;
    const fin = generateRound(state);
    if (!fin.ok) throw new Error(fin.error.message);
    state = scoreRound(fin.value.state, 4, 2);
    const blocked = voidMatch(state, semi.id);
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) expect(blocked.error.code).toBe('KNOCKOUT_DOWNSTREAM_STARTED');
  });
});

describe('move player to another group', () => {
  it('moves an individual player and regenerates unplayed current rounds', () => {
    let state = grouped('individual');
    state = scoreGroup(state, 'gA');
    state = scoreGroup(state, 'gB');
    state = nextGroup(state, 'gA');
    state = nextGroup(state, 'gB');
    const moved = movePlayerToGroup(state, 'a1', 'gB');
    expect(moved.ok).toBe(true);
    if (!moved.ok) return;
    const next = moved.value.state;
    expect(next.players.find((p) => p.id === 'a1')!.groupId).toBe('gB');
    const roundA = next.matches.filter((m) => m.groupId === 'gA' && m.roundNumber === 2);
    expect(roundA.some((m) => playersOf(m).includes('a1'))).toBe(false);
    const playedA = next.matches.filter((m) => m.groupId === 'gA' && m.roundNumber === 1);
    expect(playedA).toHaveLength(state.matches.filter((m) => m.groupId === 'gA' && m.roundNumber === 1).length);
    expect(playedA.every((m) => m.status === 'done')).toBe(true);
    const upcoming = upcomingAmericanoSchedule(next, 'a1');
    expect(upcoming.every((r) => r.groupId === 'gB')).toBe(true);
  });

  it('moves the whole fixed pair in Team Americano and keeps pairs intact', () => {
    let state = grouped('team');
    state = scoreGroup(state, 'gA');
    const moved = movePlayerToGroup(state, 'a2', 'gB');
    expect(moved.ok).toBe(true);
    if (!moved.ok) return;
    expect(moved.value.movedPlayerIds.sort()).toEqual(['a1', 'a2']);
    const next = moved.value.state;
    const bActive = next.players.filter((p) => p.active && p.groupId === 'gB').map((p) => p.id);
    const idx = bActive.indexOf('a1');
    expect(bActive[idx + 1]).toBe('a2');
    const aActive = next.players.filter((p) => p.active && p.groupId === 'gA').map((p) => p.id);
    expect(aActive).toHaveLength(6);
  });

  it('voids previous source-group matches in one step when requested', () => {
    let state = grouped('individual');
    state = scoreGroup(state, 'gA');
    state = scoreGroup(state, 'gB');
    const played = state.matches.filter((m) => m.groupId === 'gA' && playersOf(m).includes('a1'));
    expect(played.length).toBe(1);
    const moved = movePlayerToGroup(state, 'a1', 'gB', { voidSourceMatches: true });
    if (!moved.ok) throw new Error(moved.error.message);
    expect(moved.value.voidedMatchIds).toEqual([played[0]!.id]);
    expect(moved.value.state.matches.find((m) => m.id === played[0]!.id)!.voided).toBe(true);
  });

  it('rejects moves that leave fewer than 4 active players and unknown targets', () => {
    const state = grouped('individual', 4);
    const moved = movePlayerToGroup(state, 'a1', 'gB');
    expect(moved.ok).toBe(false);
    if (!moved.ok) expect(moved.error.code).toBe('GROUP_MOVE_TOO_FEW_PLAYERS');
    const bad = movePlayerToGroup(state, 'a1', 'nope');
    expect(bad.ok).toBe(false);
    const same = movePlayerToGroup(state, 'a1', 'gA');
    expect(same.ok).toBe(false);
  });

  it('moves a Mexicano player between groups', () => {
    const created = mustCreate({
      format: 'mexicano',
      courtCount: 4,
      groups: [
        { id: 'gA', name: 'A' },
        { id: 'gB', name: 'B' },
      ],
      players: [...makePlayers(8, 'gA', 'a'), ...makePlayers(8, 'gB', 'b')],
    });
    const all = generateAllGroupRounds(created);
    if (!all.ok) throw new Error(all.error.message);
    const moved = movePlayerToGroup(all.value.state, 'a3', 'gB');
    if (!moved.ok) throw new Error(moved.error.message);
    expect(moved.value.movedPlayerIds).toEqual(['a3']);
    const next = moved.value.state;
    expect(next.matches.filter((m) => m.groupId === 'gA').some((m) => playersOf(m).includes('a3'))).toBe(false);
  });

  it('keeps old-group results out of the new group standings when moving without voiding', () => {
    for (const variant of ['individual', 'team'] as const) {
      let state = grouped(variant);
      state = scoreGroup(state, 'gA');
      state = scoreGroup(state, 'gB');
      const moved = movePlayerToGroup(state, 'a1', 'gB');
      if (!moved.ok) throw new Error(moved.error.message);
      const next = moved.value.state;
      const ids = moved.value.movedPlayerIds;
      const oldMatches = state.matches.filter((m) => m.groupId === 'gA' && [...m.teamA, ...m.teamB].some((id) => ids.includes(id)));
      expect(oldMatches.length).toBeGreaterThan(0);
      if (variant === 'individual') {
        const rowsB = computeGroupStandings(next, 'gB');
        const rowsBAll = computeStandings(next, 'gB');
        for (const id of ids) {
          expect(rowsB.find((r) => r.playerId === id)!.played).toBe(0);
          expect(rowsB.find((r) => r.playerId === id)!.points).toBe(0);
          expect(rowsBAll.find((r) => r.playerId === id)!.played).toBe(0);
        }
        // Opponents in the old group keep their result from the non-voided match.
        const rowsA = computeGroupStandings(next, 'gA');
        const opponents = [...oldMatches[0]!.teamA, ...oldMatches[0]!.teamB].filter((id) => !ids.includes(id));
        for (const id of opponents) {
          expect(rowsA.find((r) => r.playerId === id)!.played).toBe(1);
        }
      } else {
        const key = [...ids].sort().join('|');
        expect(computeGroupTeamStandings(next, 'gB').find((r) => r.playerId === key)!.played).toBe(0);
        expect(computeTeamStandings(next, 'gB').find((r) => r.playerId === key)!.played).toBe(0);
      }
    }
  });
});
