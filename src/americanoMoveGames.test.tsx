import { afterEach, describe, expect, it } from '@rstest/core';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { useState } from 'react';
import { COPY } from './i18n.ts';
import {
  addLateJoiner,
  applyAmericanoScheduleMove,
  applyScore,
  createTournament,
  detectScheduleConflicts,
  generateRound,
  movePlayerToGroup,
  planAmericanoScheduleMove,
  projectAmericanoSchedule,
  setPlayerPresence,
  substitutePlayer,
} from './engine/index.ts';
import { americanoGroupRounds } from './engine/finals.ts';
import type { TournamentInput, TournamentState } from './engine/types.ts';
import { buildTournamentSnapshot } from './lib/tournamentApi.ts';
import { parsePublicTournament, storedTournamentFromPublic } from './lib/publicTournament.ts';
import { parseStrictScheduleOverrides } from './lib/scheduleOverrides.ts';
import type { StoredTournament } from './state/storage.ts';
import { LiveScreen } from './ui/LiveScreen.tsx';

afterEach(() => {
  cleanup();
});

function makePlayers(count: number, groupId: string | null = null, prefix = 'p') {
  return Array.from({ length: count }, (_, idx) => ({
    id: prefix + (idx + 1),
    name: prefix.toUpperCase() + (idx + 1),
    groupId,
  }));
}

function startOpenAmericano(overrides: Partial<TournamentInput> = {}): TournamentState {
  const created = createTournament({
    format: 'americano',
    americanoVariant: 'individual',
    scoreUnit: 'games',
    scoreMode: 'total',
    targetValue: 6,
    courtCount: 2,
    players: makePlayers(8),
    ...overrides,
  });
  if (!created.ok) throw new Error(created.error.message);
  const r1 = generateRound(created.value);
  if (!r1.ok) throw new Error(r1.error.message);
  return r1.value.state;
}

function startSingleCourtAmericano(overrides: Partial<TournamentInput> = {}): TournamentState {
  return startOpenAmericano({
    courtCount: 1,
    players: makePlayers(4),
    maxRounds: 4,
    ...overrides,
  });
}

function startTwoGroupAmericano(overrides: Partial<TournamentInput> = {}): TournamentState {
  const created = createTournament({
    format: 'americano',
    americanoVariant: 'individual',
    scoreUnit: 'games',
    scoreMode: 'total',
    targetValue: 6,
    courtCount: 2,
    maxRounds: 4,
    groups: [
      { id: 'gA', name: 'Group A' },
      { id: 'gB', name: 'Group B' },
    ],
    players: [...makePlayers(4, 'gA', 'a'), ...makePlayers(4, 'gB', 'b')],
    ...overrides,
  });
  if (!created.ok) throw new Error(created.error.message);
  const rA = generateRound(created.value, { groupId: 'gA' });
  if (!rA.ok) throw new Error(rA.error.message);
  const rB = generateRound(rA.value.state, { groupId: 'gB' });
  if (!rB.ok) throw new Error(rB.error.message);
  return rB.value.state;
}

function wrapStored(engine: TournamentState, extra: Partial<StoredTournament> = {}): StoredTournament {
  return {
    id: 't-move-1',
    slug: 't-move-1',
    title: 'Parahyba Move Test',
    eventDate: '2027-01-10',
    completedAt: null,
    livestreams: {},
    engine,
    phase: 'upcoming',
    startTime: '16:00',
    endTime: '19:00',
    randomRounds: [],
    groupRandomRounds: {},
    queuedMatchIds: [],
    version: 1,
    isTest: false,
    ...extra,
  };
}

function playThroughAll(initial: TournamentState): TournamentState {
  let state = initial;
  const grouped = state.groups.length > 0;
  const groupIds: Array<string | null> = grouped ? state.groups.map((g) => g.id) : [null];
  for (let step = 0; step < 200; step += 1) {
    for (const match of state.matches) {
      if (match.scoreA === null && match.voided !== true) {
        const scored = applyScore(state, match.id, state.config.targetValue, 0);
        if (scored.ok) state = scored.value;
      }
    }
    let progressed = false;
    for (const groupId of groupIds) {
      const current = state.groupRounds[groupId ?? ''] ?? 0;
      const limit = americanoGroupRounds(state, groupId);
      if (current >= limit) continue;
      const next = generateRound(state, grouped && groupId !== null ? { groupId } : {});
      if (next.ok) {
        state = next.value.state;
        progressed = true;
      }
    }
    if (!progressed) break;
  }
  return state;
}

function sig(m: { id?: string; matchId?: string; roundNumber: number; courtNumber: number; teamA: readonly string[]; teamB: readonly string[] }) {
  return [m.id ?? m.matchId ?? '', m.roundNumber, m.courtNumber, m.teamA.join('+'), m.teamB.join('+')].join('|');
}

describe('Americano schedule move engine (displayed == played)', () => {
  it('swaps two games before start and plays the exact moved schedule', () => {
    // 2 disjoint groups on 2 courts: swapping Group A R1C1 with Group A R3C1 has zero player double-bookings.
    const initial = startTwoGroupAmericano();
    const before = projectAmericanoSchedule(initial);
    const r1c1 = before.games.find((g) => g.groupId === 'gA' && g.roundNumber === 1 && g.courtNumber === 1)!;
    const r3c1 = before.games.find((g) => g.groupId === 'gA' && g.roundNumber === 3 && g.courtNumber === 1)!;

    const moved = applyAmericanoScheduleMove(initial, {
      matchId: r1c1.matchId,
      targetRound: 3,
      targetCourt: 1,
      strategy: 'swap',
    });
    expect(moved.ok).toBe(true);
    if (!moved.ok) return;

    const expectedProjection = projectAmericanoSchedule(moved.value.state);
    const afterR1C1 = expectedProjection.games.find((g) => g.matchId === r1c1.matchId)!;
    const afterR3C1 = expectedProjection.games.find((g) => g.matchId === r3c1.matchId)!;
    expect(afterR1C1.roundNumber).toBe(3);
    expect(afterR1C1.courtNumber).toBe(1);
    expect(afterR3C1.roundNumber).toBe(1);
    expect(afterR3C1.courtNumber).toBe(1);

    // Round 1 in state.matches must already contain r3c1 on Court 1 (not r1c1)
    expect(moved.value.state.matches.some((m) => m.id === r3c1.matchId && m.roundNumber === 1 && m.courtNumber === 1)).toBe(true);
    expect(moved.value.state.matches.some((m) => m.id === r1c1.matchId)).toBe(false);

    // Play the whole tournament and verify displayed == played
    const finished = playThroughAll(moved.value.state);
    const playedSigs = finished.matches.filter((m) => m.stage === undefined).map(sig).sort();
    const projectedSigs = expectedProjection.games.map(sig).sort();
    expect(playedSigs).toEqual(projectedSigs);
  });

  it('pushes only the same-court chain later and plays the pushed schedule through round N+1', () => {
    const initial = startTwoGroupAmericano();
    const before = projectAmericanoSchedule(initial);
    const gAr1 = before.games.find((g) => g.groupId === 'gA' && g.roundNumber === 1)!;
    const gAr2 = before.games.find((g) => g.groupId === 'gA' && g.roundNumber === 2)!;
    const gAr3 = before.games.find((g) => g.groupId === 'gA' && g.roundNumber === 3)!;
    const gBr3 = before.games.find((g) => g.groupId === 'gB' && g.roundNumber === 3)!;

    const moved = applyAmericanoScheduleMove(initial, {
      matchId: gAr1.matchId,
      targetRound: 2,
      targetCourt: 1,
      strategy: 'push_later',
    });
    expect(moved.ok).toBe(true);
    if (!moved.ok) return;

    // Displaced list contains only Court 1 games from Round 2 onward (gAr2 -> R3, gAr3 -> R4)
    expect(moved.value.plan.displaced.map((d) => [d.game.matchId, d.fromRound, d.toRound])).toEqual([
      [gAr2.matchId, 2, 3],
      [gAr3.matchId, 3, 4],
    ]);

    const expectedProjection = projectAmericanoSchedule(moved.value.state);
    // Court 2 Round 3 (Group B) is untouched
    expect(expectedProjection.games.find((g) => g.matchId === gBr3.matchId)?.roundNumber).toBe(3);
    expect(expectedProjection.games.find((g) => g.matchId === gBr3.matchId)?.courtNumber).toBe(2);

    // Play all rounds including pushed Round 4
    const finished = playThroughAll(moved.value.state);
    const playedSigs = finished.matches.filter((m) => m.stage === undefined).map(sig).sort();
    const projectedSigs = expectedProjection.games.map(sig).sort();
    expect(playedSigs).toEqual(projectedSigs);
  });

  it('rejects moving played games or targeting a played slot, and works mid-tournament', () => {
    let state = startSingleCourtAmericano({ players: makePlayers(6), maxRounds: 4 });
    // Finish Round 1
    for (const m of state.matches) {
      const scored = applyScore(state, m.id, 4, 2);
      if (!scored.ok) throw new Error(scored.error.message);
      state = scored.value;
    }
    const r2 = generateRound(state);
    if (!r2.ok) throw new Error(r2.error.message);
    state = r2.value.state;

    const proj = projectAmericanoSchedule(state);
    const playedR1 = proj.games.find((g) => g.roundNumber === 1 && g.courtNumber === 1)!;
    const unplayedR2 = proj.games.find((g) => g.roundNumber === 2 && g.courtNumber === 1)!;

    // Played game cannot be moved
    expect(
      planAmericanoScheduleMove(state, {
        matchId: playedR1.matchId,
        targetRound: 3,
        targetCourt: 1,
        strategy: 'swap',
      }),
    ).toEqual({ ok: false, reason: 'game_played' });

    // Unplayed game cannot target a played slot / past round
    const toPast = planAmericanoScheduleMove(state, {
      matchId: unplayedR2.matchId,
      targetRound: 1,
      targetCourt: 1,
      strategy: 'swap',
    });
    expect(toPast.ok).toBe(false);

    // Swapping active unplayed R2 with future R4 succeeds and plays identically
    const moved = applyAmericanoScheduleMove(state, {
      matchId: unplayedR2.matchId,
      targetRound: 4,
      targetCourt: 1,
      strategy: 'swap',
    });
    expect(moved.ok).toBe(true);
    if (!moved.ok) return;

    const expectedProjection = projectAmericanoSchedule(moved.value.state);
    const finished = playThroughAll(moved.value.state);
    expect(finished.matches.filter((m) => m.stage === undefined).map(sig).sort()).toEqual(
      expectedProjection.games.map(sig).sort(),
    );
  });

  // HIGH 1 REPRO
  it('blocks double-booked player on swap of open-r1-c1 with R2C1 (8 players, 2 courts, individual)', () => {
    const state = startOpenAmericano({ maxRounds: 4 });
    const proj = projectAmericanoSchedule(state);
    const r1c1 = proj.games.find((g) => g.roundNumber === 1 && g.courtNumber === 1)!;
    expect(r1c1.matchId).toBe('open-r1-c1');

    const plan = planAmericanoScheduleMove(state, {
      matchId: r1c1.matchId,
      targetRound: 2,
      targetCourt: 1,
      strategy: 'swap',
    });
    expect(plan.ok).toBe(false);
    if (plan.ok || plan.reason !== 'conflict') {
      throw new Error('Expected plan to fail with conflict');
    }
    expect(plan.conflicts.length).toBeGreaterThan(0);
    expect(plan.conflicts.every((c) => c.kind === 'player_double_booked')).toBe(true);
    expect(detectScheduleConflicts(plan.resultingGames).length).toBe(plan.conflicts.length);

    // applyAmericanoScheduleMove must reject too
    const applied = applyAmericanoScheduleMove(state, {
      matchId: r1c1.matchId,
      targetRound: 2,
      targetCourt: 1,
      strategy: 'swap',
    });
    expect(applied.ok).toBe(false);
  });

  // HIGH 1 court double-booking check
  it('detectScheduleConflicts rejects two games on the same court in the same round', () => {
    const conflicts = detectScheduleConflicts([
      {
        key: 'm1',
        matchId: 'm1',
        groupId: null,
        roundNumber: 1,
        courtNumber: 1,
        teamA: ['p1', 'p2'],
        teamB: ['p3', 'p4'],
        played: false,
        generated: false,
      },
      {
        key: 'm2',
        matchId: 'm2',
        groupId: null,
        roundNumber: 1,
        courtNumber: 1,
        teamA: ['p5', 'p6'],
        teamB: ['p7', 'p8'],
        played: false,
        generated: false,
      },
    ]);
    expect(conflicts).toEqual([
      {
        kind: 'court_double_booked',
        roundNumber: 1,
        courtNumber: 1,
        matchIds: ['m1', 'm2'],
      },
    ]);
  });

  // HIGH 2 REPRO: substitution after moving a game
  it('replaces injured player with substitute across projected and generated rounds R2-R4 after moving a game', () => {
    const initial = startSingleCourtAmericano({ players: makePlayers(4), maxRounds: 4 });
    const before = projectAmericanoSchedule(initial);
    const r2 = before.games.find((g) => g.roundNumber === 2)!;
    const moved = applyAmericanoScheduleMove(initial, {
      matchId: r2.matchId,
      targetRound: 3,
      targetCourt: 1,
      strategy: 'swap',
    });
    expect(moved.ok).toBe(true);
    if (!moved.ok) return;

    // Substitute p1 with walk-in sub-1--w1--p1
    const subbed = substitutePlayer(moved.value.state, 'p1', { kind: 'walk_in', name: 'Sub One' });
    expect(subbed.ok).toBe(true);
    if (!subbed.ok) return;
    const subId = subbed.value.substitutePlayerId;

    // Projected rounds R2..R3 must schedule subId and NEVER p1
    const afterSubProj = projectAmericanoSchedule(subbed.value.state);
    for (const game of afterSubProj.games) {
      const ids = [...game.teamA, ...game.teamB];
      expect(ids).not.toContain('p1');
      expect(ids).toContain(subId);
    }

    // Also test defense-in-depth: even if raw scheduleOverrides still had p1 (e.g. legacy storage),
    // projectAmericanoSchedule resolves via currentHolderOf and never schedules p1!
    const staleOverrideState: TournamentState = {
      ...subbed.value.state,
      scheduleOverrides: moved.value.state.scheduleOverrides,
    };
    const resolvedProj = projectAmericanoSchedule(staleOverrideState);
    for (const game of resolvedProj.games) {
      expect([...game.teamA, ...game.teamB]).not.toContain('p1');
    }

    // Playing through R2..R3 via generateRound must never put p1 on court
    const finished = playThroughAll(subbed.value.state);
    for (const match of finished.matches) {
      expect([...match.teamA, ...match.teamB]).not.toContain('p1');
      expect([...match.teamA, ...match.teamB]).toContain(subId);
    }
  });

  // HIGH 2: attendance (setPlayerPresence) and group change (movePlayerToGroup) + stale overrides
  it('drops stale overrides on attendance change and group change, and ignores inactive or out-of-group overrides', () => {
    // Attendance: 6 players on 1 court, move R2 <-> R3, then mark p1 absent
    const attInitial = startSingleCourtAmericano({ players: makePlayers(6), maxRounds: 4 });
    const attMoved = applyAmericanoScheduleMove(attInitial, {
      matchId: projectAmericanoSchedule(attInitial).games.find((g) => g.roundNumber === 2)!.matchId,
      targetRound: 3,
      targetCourt: 1,
      strategy: 'swap',
    });
    expect(attMoved.ok).toBe(true);
    if (!attMoved.ok) return;

    const absent = setPlayerPresence(attMoved.value.state, 'p1', false);
    expect(absent.ok).toBe(true);
    if (!absent.ok) return;
    expect(absent.value.state.scheduleOverrides).toBeUndefined();

    // Even with a manually injected stale override containing inactive p1, projection ignores it
    const manualInactive: TournamentState = {
      ...absent.value.state,
      scheduleOverrides: attMoved.value.state.scheduleOverrides,
    };
    const projInactive = projectAmericanoSchedule(manualInactive);
    for (const game of projInactive.games.filter((g) => !g.generated)) {
      expect([...game.teamA, ...game.teamB]).not.toContain('p1');
    }

    // Group change: 2 groups of 5 players on 2 courts, move gA R2 <-> R3, then move a1 from gA to gB
    const grpInitial = startTwoGroupAmericano({
      players: [...makePlayers(5, 'gA', 'a'), ...makePlayers(5, 'gB', 'b')],
    });
    const gAr2 = projectAmericanoSchedule(grpInitial).games.find((g) => g.groupId === 'gA' && g.roundNumber === 2)!;
    const grpMoved = applyAmericanoScheduleMove(grpInitial, {
      matchId: gAr2.matchId,
      targetRound: 3,
      targetCourt: 1,
      strategy: 'swap',
    });
    expect(grpMoved.ok).toBe(true);
    if (!grpMoved.ok) return;

    const movedGrp = movePlayerToGroup(grpMoved.value.state, 'a1', 'gB');
    expect(movedGrp.ok).toBe(true);
    if (!movedGrp.ok) return;
    expect(movedGrp.value.state.scheduleOverrides).toBeUndefined();

    // Even with manually injected stale override containing out-of-group a1 in gA, projection ignores it
    const manualOutOfGroup: TournamentState = {
      ...movedGrp.value.state,
      scheduleOverrides: grpMoved.value.state.scheduleOverrides,
    };
    const projOutOfGroup = projectAmericanoSchedule(manualOutOfGroup);
    for (const game of projOutOfGroup.games.filter((g) => !g.generated && g.groupId === 'gA')) {
      expect([...game.teamA, ...game.teamB]).not.toContain('a1');
    }
  });


  // HIGH A REPRO: setPlayerPresence must reconcile overrides BEFORE recomputing current round
  it('removes absent player from current R1 when setPlayerPresence runs after swapping R2 games (HIGH A)', () => {
    const initial = startOpenAmericano({ players: makePlayers(8), courtCount: 2 });
    const before = projectAmericanoSchedule(initial);
    const r2c1 = before.games.find((g) => g.roundNumber === 2 && g.courtNumber === 1)!;
    const moved = applyAmericanoScheduleMove(initial, {
      matchId: r2c1.matchId,
      targetRound: 2,
      targetCourt: 2,
      strategy: 'swap',
    });
    expect(moved.ok).toBe(true);
    if (!moved.ok) return;

    const absent = setPlayerPresence(moved.value.state, 'p1', false);
    expect(absent.ok).toBe(true);
    if (!absent.ok) return;

    const r1Matches = absent.value.state.matches.filter((m) => m.roundNumber === 1);
    expect(r1Matches.length).toBeGreaterThan(0);
    for (const match of r1Matches) {
      expect([...match.teamA, ...match.teamB]).not.toContain('p1');
    }
    expect(absent.value.state.scheduleOverrides).toBeUndefined();
  });

  // HIGH A variant: movePlayerToGroup must reconcile overrides BEFORE recomputing current rounds
  it('removes moved player from source group R1 when movePlayerToGroup runs after swapping R2 games (HIGH A moveGroup)', () => {
    const initial = startTwoGroupAmericano({
      courtCount: 3,
      maxRounds: null,
      players: [...makePlayers(8, 'gA', 'a'), ...makePlayers(4, 'gB', 'b')],
    });
    const before = projectAmericanoSchedule(initial);
    const gAr2Games = before.games.filter((g) => g.groupId === 'gA' && g.roundNumber === 2);
    expect(gAr2Games.length).toBe(2);
    const moved = applyAmericanoScheduleMove(initial, {
      matchId: gAr2Games[0]!.matchId,
      targetRound: 2,
      targetCourt: gAr2Games[1]!.courtNumber,
      strategy: 'swap',
    });
    expect(moved.ok).toBe(true);
    if (!moved.ok) return;

    const movedGrp = movePlayerToGroup(moved.value.state, 'a1', 'gB');
    expect(movedGrp.ok).toBe(true);
    if (!movedGrp.ok) return;

    const gAr1Matches = movedGrp.value.state.matches.filter((m) => m.groupId === 'gA' && m.roundNumber === 1);
    expect(gAr1Matches.length).toBeGreaterThan(0);
    for (const match of gAr1Matches) {
      expect([...match.teamA, ...match.teamB]).not.toContain('a1');
    }
    expect(movedGrp.value.state.scheduleOverrides).toBeUndefined();
  });

  // MEDIUM/HIGH B Repro 1: addLateJoiner after swapping R2 games must schedule the late joiner
  it('schedules late joiner in future rounds after swapping R2 games (MEDIUM/HIGH B1)', () => {
    const initial = startOpenAmericano({ players: makePlayers(8), courtCount: 2, maxRounds: 4 });
    const before = projectAmericanoSchedule(initial);
    const r2c1 = before.games.find((g) => g.roundNumber === 2 && g.courtNumber === 1)!;
    const moved = applyAmericanoScheduleMove(initial, {
      matchId: r2c1.matchId,
      targetRound: 2,
      targetCourt: 2,
      strategy: 'swap',
    });
    expect(moved.ok).toBe(true);
    if (!moved.ok) return;

    const joined = addLateJoiner(moved.value.state, { id: 'late1', name: 'Late 1' });
    expect(joined.ok).toBe(true);
    if (!joined.ok) return;

    const proj = projectAmericanoSchedule(joined.value);
    const lateGames = proj.games.filter((g) => [...g.teamA, ...g.teamB].includes('late1'));
    expect(lateGames.length).toBeGreaterThanOrEqual(3);

    const finished = playThroughAll(joined.value);
    const playedLateGames = finished.matches.filter((m) => [...m.teamA, ...m.teamB].includes('late1'));
    expect(playedLateGames.length).toBe(lateGames.length);
  });

  // MEDIUM/HIGH B Repro 2: 7 players, push a game to R5, add late1 -> R2 must not fail with double-booked
  it('does not double-book or stall generateRound R2 when adding late joiner after pushing a game to R5 (MEDIUM/HIGH B2)', () => {
    const initial = startOpenAmericano({ players: makePlayers(7), courtCount: 2 });
    const before = projectAmericanoSchedule(initial);
    const r2 = before.games.find((g) => g.roundNumber === 2)!;
    const moved = applyAmericanoScheduleMove(initial, {
      matchId: r2.matchId,
      targetRound: 5,
      targetCourt: 1,
      strategy: 'push_later',
    });
    expect(moved.ok).toBe(true);
    if (!moved.ok) return;

    const joined = addLateJoiner(moved.value.state, { id: 'late1', name: 'Late 1' });
    expect(joined.ok).toBe(true);
    if (!joined.ok) return;

    // Settle R1 and generate R2 — must succeed without double-booking
    let settled = joined.value;
    for (const m of settled.matches) {
      const scored = applyScore(settled, m.id, 4, 2);
      expect(scored.ok).toBe(true);
      if (scored.ok) settled = scored.value;
    }
    const r2Gen = generateRound(settled);
    expect(r2Gen.ok).toBe(true);
    if (!r2Gen.ok) return;
    expect(r2Gen.value.round.matches.length).toBe(2);

    // Tournament plays all the way through without getting stuck
    const finished = playThroughAll(joined.value);
    expect(finished.matches.some((m) => [...m.teamA, ...m.teamB].includes('late1'))).toBe(true);
  });

  // MEDIUM C REPRO: game pushed out of R1 must not be lost when a player is marked absent
  it('preserves a game pushed out of R1 when another player is marked absent (MEDIUM C)', () => {
    const initial = startTwoGroupAmericano({
      courtCount: 2,
      maxRounds: null,
      players: [...makePlayers(5, 'gA', 'a'), ...makePlayers(4, 'gB', 'b')],
    });
    const before = projectAmericanoSchedule(initial);
    const gAr1 = before.games.find((g) => g.groupId === 'gA' && g.roundNumber === 1)!;
    expect(gAr1).toBeDefined();

    // Push gA-r1-c1 to R5
    const moved = applyAmericanoScheduleMove(initial, {
      matchId: gAr1.matchId,
      targetRound: 5,
      targetCourt: gAr1.courtNumber,
      strategy: 'push_later',
    });
    expect(moved.ok).toBe(true);
    if (!moved.ok) return;

    // Mark a5 (the player sitting out R1) absent -> 4 active players left in gA, must still play all 3 games
    const absent = setPlayerPresence(moved.value.state, 'a5', false);
    expect(absent.ok).toBe(true);
    if (!absent.ok) return;

    const projAfter = projectAmericanoSchedule(absent.value.state);
    const gAGamesProj = projAfter.games.filter((g) => g.groupId === 'gA');
    expect(gAGamesProj.length).toBe(3);
    expect(detectScheduleConflicts(projAfter.games)).toEqual([]);

    // Playing through the full tournament actually plays all 3 games for Group A
    const finished = playThroughAll(absent.value.state);
    const gAPlayed = finished.matches.filter((m) => m.groupId === 'gA');
    expect(gAPlayed.length).toBe(3);
  });

  // MEDIUM C variant: if a player IN the pushed-out R1 game is marked absent, gA rewinds empty R1 and still plays 3 games
  it('rewinds empty R1 when a player inside a pushed-out R1 game is marked absent (MEDIUM C invalid orphan)', () => {
    const initial = startTwoGroupAmericano({
      courtCount: 2,
      maxRounds: null,
      players: [...makePlayers(5, 'gA', 'a'), ...makePlayers(4, 'gB', 'b')],
    });
    const before = projectAmericanoSchedule(initial);
    const gAr1 = before.games.find((g) => g.groupId === 'gA' && g.roundNumber === 1)!;
    const playerInR1 = gAr1.teamA[0];

    const moved = applyAmericanoScheduleMove(initial, {
      matchId: gAr1.matchId,
      targetRound: 5,
      targetCourt: gAr1.courtNumber,
      strategy: 'push_later',
    });
    expect(moved.ok).toBe(true);
    if (!moved.ok) return;

    const absent = setPlayerPresence(moved.value.state, playerInR1, false);
    expect(absent.ok).toBe(true);
    if (!absent.ok) return;

    const projAfter = projectAmericanoSchedule(absent.value.state);
    const gAGamesProj = projAfter.games.filter((g) => g.groupId === 'gA');
    expect(gAGamesProj.length).toBe(3);
    for (const g of gAGamesProj) {
      expect([...g.teamA, ...g.teamB]).not.toContain(playerInR1);
    }

    const finished = playThroughAll(absent.value.state);
    const gAPlayed = finished.matches.filter((m) => m.groupId === 'gA');
    expect(gAPlayed.length).toBe(3);
  });

  // MEDIUM 3 REPRO: incomplete override list must not drop remaining future games
  it('preserves all remaining future games when scheduleOverrides is incomplete (1 override out of 8 games)', () => {
    const state = startOpenAmericano({ maxRounds: 4 });
    const fullBefore = projectAmericanoSchedule(state);
    expect(fullBefore.games).toHaveLength(8);

    const r3c1 = fullBefore.games.find((g) => g.roundNumber === 3 && g.courtNumber === 1)!;
    const partialState: TournamentState = {
      ...state,
      scheduleOverrides: [
        {
          matchId: r3c1.matchId,
          groupId: r3c1.groupId,
          roundNumber: 3,
          courtNumber: 2,
          teamA: [r3c1.teamA[0], r3c1.teamA[1]],
          teamB: [r3c1.teamB[0], r3c1.teamB[1]],
        },
      ],
    };

    const after = projectAmericanoSchedule(partialState);
    expect(after.games).toHaveLength(8);
    expect(after.games.find((g) => g.matchId === r3c1.matchId)?.courtNumber).toBe(2);
  });

  // MEDIUM 4: generateRound override path enforces multiGroupBlockForRound, open courts, min players, and Mixed
  it('enforces multiGroupBlockForRound busy/rest, open courts, min players, and Mixed checks on override path', () => {
    // 1. Cross-group busy rule (linked person playing in gA blocks gB override round)
    const createdMulti = createTournament({
      format: 'americano',
      americanoVariant: 'individual',
      scoreUnit: 'games',
      scoreMode: 'total',
      targetValue: 6,
      courtCount: 2,
      maxRounds: 3,
      groups: [
        { id: 'gA', name: 'Group A' },
        { id: 'gB', name: 'Group B' },
      ],
      players: [
        { id: 'a1', name: 'Shared', groupId: 'gA' },
        { id: 'a2', name: 'A2', groupId: 'gA' },
        { id: 'a3', name: 'A3', groupId: 'gA' },
        { id: 'a4', name: 'A4', groupId: 'gA' },
        { id: 'a1__mg1', name: 'Shared', groupId: 'gB' },
        { id: 'b2', name: 'B2', groupId: 'gB' },
        { id: 'b3', name: 'B3', groupId: 'gB' },
        { id: 'b4', name: 'B4', groupId: 'gB' },
      ],
    });
    if (!createdMulti.ok) throw new Error(createdMulti.error.message);
    const rA1 = generateRound(createdMulti.value, { groupId: 'gA' });
    if (!rA1.ok) throw new Error(rA1.error.message);
    // Inject a valid override for gB Round 1 on Court 2 so generateRound takes the override path
    const stateBusy: TournamentState = {
      ...rA1.value.state,
      scheduleOverrides: [
        {
          matchId: 'gB-r1-c2',
          groupId: 'gB',
          roundNumber: 1,
          courtNumber: 2,
          teamA: ['a1__mg1', 'b2'],
          teamB: ['b3', 'b4'],
        },
      ],
    };
    const busyRes = generateRound(stateBusy, { groupId: 'gB' });
    expect(busyRes.ok).toBe(false);
    if (!busyRes.ok) {
      expect(busyRes.error.code).toBe('MULTI_GROUP_PLAYER_BUSY');
    }

    // Once gA finishes its match, the same linked person still triggers MULTI_GROUP_PLAYER_REST on gB's override path
    const scoredA1 = applyScore(stateBusy, stateBusy.matches[0]!.id, 6, 0);
    if (!scoredA1.ok) throw new Error(scoredA1.error.message);
    const restRes = generateRound(scoredA1.value, { groupId: 'gB' });
    expect(restRes.ok).toBe(false);
    if (!restRes.ok) {
      expect(restRes.error.code).toBe('MULTI_GROUP_PLAYER_REST');
    }

    // 2. Closed court check on override path
    const single = startSingleCourtAmericano({ players: makePlayers(4), maxRounds: 3 });
    const singleMoved = applyAmericanoScheduleMove(single, {
      matchId: projectAmericanoSchedule(single).games.find((g) => g.roundNumber === 2)!.matchId,
      targetRound: 3,
      targetCourt: 1,
      strategy: 'swap',
    });
    if (!singleMoved.ok) throw new Error(singleMoved.error.message);
    let afterR1 = singleMoved.value.state;
    const sc1 = applyScore(afterR1, afterR1.matches[0]!.id, 6, 0);
    if (!sc1.ok) throw new Error(sc1.error.message);
    afterR1 = sc1.value;

    const closedCourtState: TournamentState = {
      ...afterR1,
      courts: afterR1.courts.map((c) => ({ ...c, closed: true })),
    };
    const closedRes = generateRound(closedCourtState);
    expect(closedRes.ok).toBe(false);
    if (!closedRes.ok) {
      expect(closedRes.error.code).toBe('INVALID_COURT');
    }

    // 3. Minimum players check on override path
    const tooFewPlayersState: TournamentState = {
      ...afterR1,
      players: afterR1.players.map((p, idx) => (idx === 0 ? { ...p, active: false } : p)),
    };
    const minPlayersRes = generateRound(tooFewPlayersState);
    expect(minPlayersRes.ok).toBe(false);
    if (!minPlayersRes.ok) {
      expect(minPlayersRes.error.code).toBe('INVALID_PLAYER_COUNT');
    }

    // 4. Strict Mixed check on override path (same-gender team in Mixed group must be rejected)
    const mixedCreated = createTournament({
      format: 'americano',
      americanoVariant: 'mixed',
      scoreUnit: 'games',
      scoreMode: 'total',
      targetValue: 6,
      courtCount: 1,
      maxRounds: 3,
      groups: [{ id: 'gm', name: 'Mixed', genderCategory: 'mixed' }],
      players: [
        { id: 'm1', name: 'M1', groupId: 'gm', gender: 'male' },
        { id: 'm2', name: 'M2', groupId: 'gm', gender: 'male' },
        { id: 'f1', name: 'F1', groupId: 'gm', gender: 'female' },
        { id: 'f2', name: 'F2', groupId: 'gm', gender: 'female' },
      ],
    });
    if (!mixedCreated.ok) throw new Error(mixedCreated.error.message);
    const badMixedState: TournamentState = {
      ...mixedCreated.value,
      scheduleOverrides: [
        {
          matchId: 'gm-r1-c1',
          groupId: 'gm',
          roundNumber: 1,
          courtNumber: 1,
          teamA: ['m1', 'm2'],
          teamB: ['f1', 'f2'],
        },
      ],
    };
    const mixedRes = generateRound(badMixedState, { groupId: 'gm' });
    expect(mixedRes.ok).toBe(false);
    if (!mixedRes.ok) {
      expect(mixedRes.error.code).toBe('GROUP_GENDER_MISMATCH');
    }
  });
});

describe('Persistence, snapshot publish & strict API validation', () => {
  it('includes scheduleOverrides in snapshot (including empty [] for clearing) and round-trips through publicTournament', () => {
    const initial = startTwoGroupAmericano();
    // LOW 5: when no overrides exist, buildTournamentSnapshot still sends [] so server clears schedule_overrides
    const emptySnapshot = buildTournamentSnapshot(wrapStored(initial));
    expect(emptySnapshot.scheduleOverrides).toEqual([]);

    const proj = projectAmericanoSchedule(initial);
    const gAr1 = proj.games.find((g) => g.groupId === 'gA' && g.roundNumber === 1)!;
    const moved = applyAmericanoScheduleMove(initial, {
      matchId: gAr1.matchId,
      targetRound: 3,
      targetCourt: 1,
      strategy: 'swap',
    });
    if (!moved.ok) throw new Error(moved.error.message);

    const stored = wrapStored(moved.value.state);
    const snapshot = buildTournamentSnapshot(stored);
    expect(snapshot.scheduleOverrides?.length).toBe(6);

    const validPlayers = new Set(snapshot.players.map((p) => p.id));
    const validGroups = new Set(snapshot.groups.map((g) => g.id));
    const validCourts = new Set(snapshot.courts.map((c) => c.number));
    expect(parseStrictScheduleOverrides(snapshot.scheduleOverrides, validPlayers, validGroups, validCourts)).toHaveLength(6);

    // Reject malformed inputs at the API boundary
    expect(parseStrictScheduleOverrides('not-an-array')).toBeNull();
    expect(parseStrictScheduleOverrides([{ matchId: '../bad', groupId: null, roundNumber: 1, courtNumber: 1, teamA: ['a1', 'a2'], teamB: ['a3', 'a4'] }])).toBeNull();
    expect(parseStrictScheduleOverrides([{ matchId: 'm1', groupId: null, roundNumber: 0, courtNumber: 1, teamA: ['a1', 'a2'], teamB: ['a3', 'a4'] }])).toBeNull();
    expect(parseStrictScheduleOverrides([{ matchId: 'm1', groupId: null, roundNumber: 1, courtNumber: 9, teamA: ['a1', 'a2'], teamB: ['a3', 'a4'] }], validPlayers, validGroups, validCourts)).toBeNull();
    expect(parseStrictScheduleOverrides([{ matchId: 'm1', groupId: null, roundNumber: 1, courtNumber: 1, teamA: ['a1', 'a1'], teamB: ['a3', 'a4'] }], validPlayers, validGroups, validCourts)).toBeNull();
    expect(parseStrictScheduleOverrides([{ matchId: 'm1', groupId: null, roundNumber: 1, courtNumber: 1, teamA: ['unknown', 'a2'], teamB: ['a3', 'a4'] }], validPlayers, validGroups, validCourts)).toBeNull();

    // Public tournament payload round-trip (spectator / TV sync)
    const parsed = parsePublicTournament({
      slug: stored.slug,
      title: stored.title,
      eventDate: stored.eventDate,
      format: 'americano',
      status: 'live',
      version: 2,
      scoreUnit: 'games',
      scoreMode: 'total',
      targetValue: 6,
      americanoVariant: 'individual',
      startTime: '16:00',
      endTime: '19:00',
      groups: snapshot.groups,
      courts: snapshot.courts,
      players: snapshot.players,
      matches: snapshot.matches,
      groupRounds: snapshot.groupRounds,
      scheduleOverrides: snapshot.scheduleOverrides,
    });
    expect(parsed).not.toBeNull();
    expect(parsed?.scheduleOverrides?.length).toBe(6);
    const restored = storedTournamentFromPublic(parsed!);
    expect(restored.engine.scheduleOverrides?.length).toBe(6);
  });
});

describe('UI confirmation popup, conflict blocking, overflow warning, cancel, and auth', () => {
  function Harness({
    initial,
    spectator = false,
    readOnly = false,
  }: {
    initial: StoredTournament;
    spectator?: boolean;
    readOnly?: boolean;
  }) {
    const [tournament, setTournament] = useState(initial);
    return (
      <LiveScreen
        copy={COPY.de}
        locale="de"
        tournament={tournament}
        pendingScores={{}}
        spectator={spectator}
        readOnly={readOnly}
        onPending={() => {}}
        onTournament={(next) => setTournament(next)}
        onSetup={() => {}}
        onToast={() => {}}
      />
    );
  }

  it('requires confirmation popup on Move and leaves schedule unchanged on Cancel', () => {
    const state = startTwoGroupAmericano();
    const proj = projectAmericanoSchedule(state);
    const r1c1 = proj.games.find((g) => g.roundNumber === 1 && g.courtNumber === 1)!;
    const { container } = render(<Harness initial={wrapStored(state)} />);

    // Preview note is visible
    expect(container.querySelector('[data-schedule-preview-note="1"]')?.textContent).toContain('Vorschau');

    // Open Move popup for R1 C1
    const moveBtn = container.querySelector(`[data-schedule-move-btn="${r1c1.key}"]`) as HTMLButtonElement;
    expect(moveBtn).not.toBeNull();
    fireEvent.click(moveBtn);

    const dialog = container.querySelector('[data-schedule-move-dialog="1"]');
    expect(dialog).not.toBeNull();
    // Swap is preselected on an occupied slot
    const swapRadio = dialog!.querySelector('[data-move-strategy="swap"]') as HTMLInputElement;
    expect(swapRadio.checked).toBe(true);
    // Explicitly states schedule will be changed
    expect(dialog!.querySelector('[data-move-plan-note="1"]')?.textContent).toContain('Spielplan geändert');

    // Click Cancel -> dialog closes and game stays at R1 C1
    fireEvent.click(dialog!.querySelector('[data-move-cancel="1"]')!);
    expect(container.querySelector('[data-schedule-move-dialog="1"]')).toBeNull();
    const card = container.querySelector(`[data-schedule-game="${r1c1.key}"]`);
    expect(card?.getAttribute('data-full-schedule-round')).toBe('1');
    expect(card?.getAttribute('data-full-schedule-court')).toBe('1');
  });

  it('blocks Confirm button and shows error alert when move causes double-booked player', () => {
    const state = startOpenAmericano({ maxRounds: 4 });
    const proj = projectAmericanoSchedule(state);
    const r1c1 = proj.games.find((g) => g.roundNumber === 1 && g.courtNumber === 1)!;
    const { container } = render(<Harness initial={wrapStored(state)} />);

    fireEvent.click(container.querySelector(`[data-schedule-move-btn="${r1c1.key}"]`)!);
    const dialog = container.querySelector('[data-schedule-move-dialog="1"]')!;
    fireEvent.change(dialog.querySelector('[data-move-target-round="1"]')!, { target: { value: '2' } });
    fireEvent.change(dialog.querySelector('[data-move-target-court="1"]')!, { target: { value: '1' } });

    const errorBox = dialog.querySelector('[data-move-conflict-error="1"]');
    expect(errorBox).not.toBeNull();
    expect(errorBox?.getAttribute('role')).toBe('alert');
    expect(errorBox?.textContent).toContain('Nicht möglich');

    const confirmBtn = dialog.querySelector('[data-move-confirm="1"]') as HTMLButtonElement;
    expect(confirmBtn.disabled).toBe(true);
  });

  it('shows affected games list and end-of-day overflow warning for Push later, and applies on Yes', () => {
    // 3 rounds on Court 1 (Group A) * ~22 min = ~66 min from 16:00 -> pushing into round 4 runs past 17:15 endTime
    const state = startTwoGroupAmericano();
    const proj = projectAmericanoSchedule(state);
    const gAr1 = proj.games.find((g) => g.groupId === 'gA' && g.roundNumber === 1)!;
    const { container } = render(<Harness initial={wrapStored(state, { startTime: '16:00', endTime: '17:15' })} />);

    fireEvent.click(container.querySelector(`[data-schedule-move-btn="${gAr1.key}"]`)!);
    const dialog = container.querySelector('[data-schedule-move-dialog="1"]')!;
    // Target Round 2, Court 1, Push later
    fireEvent.change(dialog.querySelector('[data-move-target-round="1"]')!, { target: { value: '2' } });
    fireEvent.change(dialog.querySelector('[data-move-target-court="1"]')!, { target: { value: '1' } });
    fireEvent.click(dialog.querySelector('[data-move-strategy="push_later"]')!);

    expect(dialog.querySelector('[data-move-affected-list="1"]')).not.toBeNull();
    expect(dialog.querySelectorAll('[data-move-affected-item]').length).toBe(2); // R2, R3 on Court 1
    expect(dialog.querySelector('[data-move-overflow-warning="1"]')?.textContent).toContain('17:15');

    // Confirm move
    fireEvent.click(dialog.querySelector('[data-move-confirm="1"]')!);
    expect(container.querySelector('[data-schedule-move-dialog="1"]')).toBeNull();
    const movedCard = container.querySelector(`[data-schedule-game="${gAr1.key}"]`);
    expect(movedCard?.getAttribute('data-full-schedule-round')).toBe('2');
    expect(movedCard?.getAttribute('data-full-schedule-court')).toBe('1');
  });

  it('hides all move controls for spectators and read-only viewers, and defers live <details> projection until opened', () => {
    const state = startOpenAmericano({ maxRounds: 3 });
    const specView = render(<Harness initial={wrapStored(state)} spectator />);
    expect(specView.container.querySelector('[data-schedule-move-btn]')).toBeNull();
    expect(specView.container.querySelector('[data-schedule-move-hint="1"]')).toBeNull();
    for (const card of specView.container.querySelectorAll('[data-schedule-game]')) {
      expect(card.getAttribute('draggable')).toBe('false');
    }
    specView.unmount();

    const liveView = render(<Harness initial={wrapStored(state, { phase: 'live' })} />);
    const details = liveView.container.querySelector('[data-live-full-schedule="1"]') as HTMLDetailsElement;
    expect(details).not.toBeNull();
    // Not rendered while collapsed
    expect(details.querySelector('[data-americano-full-schedule="1"]')).toBeNull();
    // Rendered once opened
    details.open = true;
    fireEvent(details, new Event('toggle'));
    expect(details.querySelector('[data-americano-full-schedule="1"]')).not.toBeNull();
  });
});
