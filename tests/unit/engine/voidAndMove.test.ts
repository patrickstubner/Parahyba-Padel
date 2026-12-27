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

describe('voiding a knockout match rolls back unplayed later knockout rounds', () => {
  function teamSemisWithFinal(): TournamentState {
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
    state = sf.value.state;
    const semis = state.matches.filter((m) => m.stage === 'semifinal');
    for (const [index, semi] of semis.entries()) {
      const applied = applyScore(state, semi.id, index === 0 ? 4 : 2, index === 0 ? 2 : 4);
      if (!applied.ok) throw new Error(applied.error.message);
      state = applied.value;
    }
    const fin = generateRound(state);
    if (!fin.ok) throw new Error(fin.error.message);
    return fin.value.state;
  }

  it('removes the unplayed final that still contains the voided semifinal winner', () => {
    const state = teamSemisWithFinal();
    const finalBefore = state.matches.filter((m) => m.roundNumber === 3);
    expect(finalBefore.length).toBeGreaterThan(0);
    const voided = voidMatch(state, 'open-r2-c1');
    if (!voided.ok) throw new Error(voided.error.message);
    const next = voided.value;
    expect(next.matches.some((m) => m.roundNumber > 2)).toBe(false);
    expect(next.groupRounds[''] ?? 0).toBe(2);
    expect(next.matches.find((m) => m.id === 'open-r2-c1')!.voided).toBe(true);
    const status = finalsStatus(next, null);
    expect(status.currentStage).toBe('semifinal');
    expect(status.canAdvanceKnockout).toBe(false);
    // A semifinal without a decided winner cannot advance into a broken final.
    const advance = generateRound(next);
    expect(advance.ok).toBe(false);
  });

  it('allows generating the final again after the voided semifinal is restored', () => {
    const state = teamSemisWithFinal();
    const voided = voidMatch(state, 'open-r2-c1');
    if (!voided.ok) throw new Error(voided.error.message);
    const restored = restoreMatch(voided.value, 'open-r2-c1');
    if (!restored.ok) throw new Error(restored.error.message);
    expect(finalsStatus(restored.value, null).canAdvanceKnockout).toBe(true);
    const fin = generateRound(restored.value);
    if (!fin.ok) throw new Error(fin.error.message);
    const final = fin.value.state.matches.filter((m) => m.roundNumber === 3);
    expect(final.length).toBeGreaterThan(0);
    const before = state.matches.filter((m) => m.roundNumber === 3).map((m) => [...m.teamA, ...m.teamB].join(','));
    expect(final.map((m) => [...m.teamA, ...m.teamB].join(','))).toEqual(before);
  });

  it('still blocks voiding a semifinal once the final has a score', () => {
    const state = scoreRound(teamSemisWithFinal(), 4, 2);
    const blocked = voidMatch(state, 'open-r2-c1');
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) expect(blocked.error.code).toBe('KNOCKOUT_DOWNSTREAM_STARTED');
  });

  it('rolls back only the affected group in a grouped tournament', () => {
    let state = mustCreate({
      format: 'americano',
      americanoVariant: 'team',
      courtCount: 4,
      groups: [
        { id: 'gA', name: 'A' },
        { id: 'gB', name: 'B' },
      ],
      players: [...makePlayers(8, 'gA', 'a'), ...makePlayers(8, 'gB', 'b')],
      finalsEnabled: true,
      finalsMode: 'semifinals_final',
      maxRounds: 1,
    });
    const all = generateAllGroupRounds(state);
    if (!all.ok) throw new Error(all.error.message);
    state = all.value.state;
    for (const g of ['gA', 'gB']) {
      state = scoreGroup(state, g, 5, 1);
      state = nextGroup(state, g);
      state = scoreGroup(state, g, 4, 2);
      state = nextGroup(state, g);
    }
    const semiA = state.matches.find((m) => m.groupId === 'gA' && m.stage === 'semifinal')!;
    const finalsB = state.matches.filter((m) => m.groupId === 'gB' && m.roundNumber === 3);
    expect(finalsB.length).toBeGreaterThan(0);
    const voided = voidMatch(state, semiA.id);
    if (!voided.ok) throw new Error(voided.error.message);
    expect(voided.value.matches.some((m) => m.groupId === 'gA' && m.roundNumber > 2)).toBe(false);
    expect(voided.value.groupRounds['gA']).toBe(2);
    expect(voided.value.matches.filter((m) => m.groupId === 'gB' && m.roundNumber === 3)).toEqual(finalsB);
    expect(voided.value.groupRounds['gB']).toBe(3);
  });
});

describe('moving a player during a partially scored round', () => {
  function partial(format: 'americano' | 'mexicano', variant: 'individual' | 'mixed' | 'team', courtCount = 6) {
    const created = mustCreate({
      format,
      ...(format === 'americano' ? { americanoVariant: variant } : {}),
      courtCount,
      groups: [
        { id: 'gA', name: 'A' },
        { id: 'gB', name: 'B' },
      ],
      players: [...makePlayers(12, 'gA', 'a'), ...makePlayers(12, 'gB', 'b')],
    });
    let state = created;
    for (const g of ['gA', 'gB']) {
      const gen = generateRound(state, { groupId: g });
      if (!gen.ok) throw new Error(gen.error.message);
      state = scoreGroup(gen.value.state, g, 5, 1);
    }
    for (const g of ['gA', 'gB']) {
      state = nextGroup(state, g);
    }
    const round2 = state.matches.filter((m) => m.groupId === 'gA' && m.roundNumber === 2);
    expect(round2).toHaveLength(3);
    const scored = applyScore(state, round2[0]!.id, 4, 2);
    if (!scored.ok) throw new Error(scored.error.message);
    return { state: scored.value, scoredId: round2[0]!.id };
  }

  function checkRepair(next: TournamentState, scoredId: string, movedOut: string[]) {
    const round2 = next.matches.filter((m) => m.groupId === 'gA' && m.roundNumber === 2);
    const scored = round2.find((m) => m.id === scoredId)!;
    expect(scored).toBeDefined();
    expect(scored.scoreA).toBe(4);
    expect(scored.scoreB).toBe(2);
    const open = round2.filter((m) => m.id !== scoredId);
    // 11 remaining players, 4 busy in the scored match: 7 free players fill one more court.
    expect(open).toHaveLength(1);
    const seen = new Set<string>();
    for (const m of round2) {
      for (const id of playersOf(m)) {
        expect(seen.has(id)).toBe(false);
        expect(movedOut.includes(id)).toBe(false);
        seen.add(id);
      }
    }
    const courts = round2.map((m) => m.courtNumber);
    expect(new Set(courts).size).toBe(courts.length);
    const ids = next.matches.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(next.groupRounds['gA']).toBe(2);
    for (const p of next.players) {
      expect(p.joinedFromRound).toBe(1);
    }
  }

  it('re-pairs the free players in Individual Americano (12 per group, 1 of 3 scored, move a7)', () => {
    const { state, scoredId } = partial('americano', 'individual');
    const moved = movePlayerToGroup(state, 'a7', 'gB');
    if (!moved.ok) throw new Error(moved.error.message);
    checkRepair(moved.value.state, scoredId, ['a7']);
  });

  it('re-pairs the free players in Mexicano (12 per group, 1 of 3 scored, move a7)', () => {
    const { state, scoredId } = partial('mexicano', 'individual');
    const moved = movePlayerToGroup(state, 'a7', 'gB');
    if (!moved.ok) throw new Error(moved.error.message);
    checkRepair(moved.value.state, scoredId, ['a7']);
  });

  it('re-pairs the free players in Mixed Americano and keeps fixed pairs in Team Americano', () => {
    const mixed = partial('americano', 'mixed');
    const movedMixed = movePlayerToGroup(mixed.state, 'a7', 'gB');
    if (!movedMixed.ok) throw new Error(movedMixed.error.message);
    checkRepair(movedMixed.value.state, mixed.scoredId, ['a7']);
    const openMixed = movedMixed.value.state.matches.filter(
      (m) => m.groupId === 'gA' && m.roundNumber === 2 && m.id !== mixed.scoredId,
    );
    // Mixed teams pair one player of each mixed pool (default pool by group order when untagged).
    const pools = movedMixed.value.state.mixedPools;
    const order = movedMixed.value.state.players.filter((p) => p.groupId === 'gA').map((p) => p.id);
    const poolOf = (id: string) => pools[id] ?? (order.indexOf(id) % 2 === 0 ? 'A' : 'B');
    for (const m of openMixed) {
      for (const team of [m.teamA, m.teamB]) {
        expect(poolOf(team[0])).not.toBe(poolOf(team[1]));
      }
    }

    const team = partial('americano', 'team');
    const movedTeam = movePlayerToGroup(team.state, 'a7', 'gB');
    if (!movedTeam.ok) throw new Error(movedTeam.error.message);
    expect(movedTeam.value.movedPlayerIds.sort()).toEqual(['a7', 'a8']);
    checkRepair(movedTeam.value.state, team.scoredId, ['a7', 'a8']);
  });

  it('keeps a voided match of the partial round and does not re-pair its players', () => {
    const { state, scoredId } = partial('americano', 'individual');
    const other = state.matches.find((m) => m.groupId === 'gA' && m.roundNumber === 2 && m.id !== scoredId)!;
    const voided = voidMatch(state, other.id);
    if (!voided.ok) throw new Error(voided.error.message);
    const candidate = playersOf(state.matches.find((m) => m.groupId === 'gA' && m.roundNumber === 2 && m.id !== scoredId && m.id !== other.id)!)[0]!;
    const moved = movePlayerToGroup(voided.value, candidate, 'gB');
    if (!moved.ok) throw new Error(moved.error.message);
    const round2 = moved.value.state.matches.filter((m) => m.groupId === 'gA' && m.roundNumber === 2);
    expect(round2.find((m) => m.id === other.id)!.voided).toBe(true);
    const busy = new Set([...playersOf(other), ...playersOf(round2.find((m) => m.id === scoredId)!)]);
    for (const m of round2.filter((m) => m.id !== other.id && m.id !== scoredId)) {
      for (const id of playersOf(m)) expect(busy.has(id)).toBe(false);
    }
  });

  it('rejects moving an inactive player', () => {
    const state = grouped('individual');
    const inactive: TournamentState = {
      ...state,
      players: state.players.map((p) => (p.id === 'a3' ? { ...p, active: false } : p)),
    };
    const moved = movePlayerToGroup(inactive, 'a3', 'gB');
    expect(moved.ok).toBe(false);
    if (!moved.ok) expect(moved.error.code).toBe('GROUP_MOVE_INVALID');
  });
});
