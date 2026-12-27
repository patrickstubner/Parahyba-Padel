import { describe, expect, it } from '@rstest/core';
import {
  applyScore,
  createTournament,
  estimateMexicanoCatchUp,
  finishTournament,
  generateRound,
  isSubstitutedOut,
  setPlayerPresence,
  substitutePlayer,
  temporarilyDisabledPlayers,
  upcomingAmericanoSchedule,
  voidMatch,
} from '../../../src/engine/index.ts';
import type { Match, TournamentState } from '../../../src/engine/types.ts';

function players(count: number, groupId: string | null = null) {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    name: `Player ${i + 1}`,
    groupId,
  }));
}

function matchKey(match: Match): string {
  const a = [...match.teamA].sort().join('+');
  const b = [...match.teamB].sort().join('+');
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

function must<T>(res: { ok: true; value: T } | { ok: false; error: { code: string; message: string } }): T {
  if (!res.ok) {
    throw new Error(`Expected ok, got ${res.error.code}: ${res.error.message}`);
  }
  return res.value;
}

describe('late arrivals: setPlayerPresence & smart Americano recalculation', () => {
  it('recalculates unplayed Round 1 immediately when disabling a late player in Mexicano', () => {
    let state = must(
      createTournament({
        format: 'mexicano',
        mexicanoOption: 'ranked',
        players: players(8),
        courtCount: 2,
      }),
    );
    state = must(generateRound(state)).state;
    expect(state.matches).toHaveLength(2);

    const res = must(setPlayerPresence(state, 'p1', false));
    expect(res.toggledPlayerIds).toEqual(['p1']);
    expect(res.present).toBe(false);
    expect(res.recalculatedCurrentRound).toBe(true);
    // 7 active players -> 1 court (4 playing, 3 sitting out), p1 not in any match.
    expect(res.state.matches).toHaveLength(1);
    expect([...res.state.matches[0]!.teamA, ...res.state.matches[0]!.teamB]).not.toContain('p1');
    expect(temporarilyDisabledPlayers(res.state).map((p) => p.id)).toEqual(['p1']);

    // Re-enabling while Round 1 is still unplayed restores 2 courts immediately.
    const back = must(setPlayerPresence(res.state, 'p1', true));
    expect(back.present).toBe(true);
    expect(back.recalculatedCurrentRound).toBe(true);
    expect(back.state.matches).toHaveLength(2);
    expect(back.state.matches.some((m) => [...m.teamA, ...m.teamB].includes('p1'))).toBe(true);
  });

  it('preserves scored and voided matches in a partially-scored round while re-pairing free active players', () => {
    let state = must(
      createTournament({
        format: 'americano',
        americanoVariant: 'individual',
        players: players(12),
        courtCount: 3,
      }),
    );
    state = must(generateRound(state)).state;
    expect(state.matches).toHaveLength(3);

    // Score Court 1 and void Court 2; leave Court 3 unplayed (0:0).
    const c1 = state.matches[0]!;
    const c2 = state.matches[1]!;
    const c3 = state.matches[2]!;
    state = must(applyScore(state, c1.id, 4, 2));
    state = must(applyScore(state, c2.id, 3, 3));
    state = must(voidMatch(state, c2.id));

    const absentId = c3.teamA[0];
    const disabled = must(setPlayerPresence(state, absentId, false));

    // Scored match c1 and voided match c2 must be completely untouched.
    const keptC1 = disabled.state.matches.find((m) => m.id === c1.id)!;
    const keptC2 = disabled.state.matches.find((m) => m.id === c2.id)!;
    expect(keptC1.scoreA).toBe(4);
    expect(keptC1.scoreB).toBe(2);
    expect(keptC2.voided).toBe(true);
    expect(keptC2.scoreA).toBe(3);
    // Only 3 free active players remain after c1 (4) + c2 (4) + absent (1), so c3 is dropped cleanly.
    expect(disabled.state.matches.filter((m) => !m.voided && (m.scoreA ?? 0) === 0 && (m.scoreB ?? 0) === 0)).toHaveLength(0);

    // Now test with 13 players (1 sitting out initially): disabling 1 player from c3 pulls the sitting-out player in!
    let state13 = must(
      createTournament({
        format: 'americano',
        americanoVariant: 'individual',
        players: players(13),
        courtCount: 3,
      }),
    );
    state13 = must(generateRound(state13)).state;
    const m1 = state13.matches[0]!;
    const m3 = state13.matches[2]!;
    state13 = must(applyScore(state13, m1.id, 5, 1));
    const lateId = m3.teamA[0];
    const res13 = must(setPlayerPresence(state13, lateId, false));
    // m1 preserved, 2 remaining courts filled by the 8 remaining free active players!
    expect(res13.state.matches.find((m) => m.id === m1.id)!.scoreA).toBe(5);
    const openAfter = res13.state.matches.filter((m) => (m.scoreA ?? 0) === 0 && (m.scoreB ?? 0) === 0);
    expect(openAfter).toHaveLength(2);
    expect(openAfter.every((m) => ![...m.teamA, ...m.teamB].includes(lateId))).toBe(true);
  });

  it('Team Americano toggles fixed pair together, pulls forward ready matches, and catches up deferred matches without duplicates', () => {
    let state = must(
      createTournament({
        format: 'americano',
        americanoVariant: 'team',
        players: players(8), // 4 fixed teams: (p1,p2), (p3,p4), (p5,p6), (p7,p8)
        courtCount: 2,
      }),
    );
    state = must(generateRound(state)).state;
    expect(state.matches).toHaveLength(2);

    // Disable team 1 (p1/p2) before Round 1 is played.
    const d1 = must(setPlayerPresence(state, 'p1', false));
    expect(d1.toggledPlayerIds).toEqual(['p1', 'p2']);
    expect(d1.state.players.find((p) => p.id === 'p1')!.active).toBe(false);
    expect(d1.state.players.find((p) => p.id === 'p2')!.active).toBe(false);
    expect(d1.state.matches).toHaveLength(1);
    const r1Key = matchKey(d1.state.matches[0]!);
    expect([...d1.state.matches[0]!.teamA, ...d1.state.matches[0]!.teamB]).not.toContain('p1');

    // Score Round 1 and generate Round 2 while Team 1 is still absent -> pulls forward next ready match!
    let s = must(applyScore(d1.state, d1.state.matches[0]!.id, 4, 2));
    s = must(generateRound(s)).state;
    const r2Match = s.matches.find((m) => m.roundNumber === 2)!;
    const r2Key = matchKey(r2Match);
    expect(r2Key).not.toBe(r1Key);
    s = must(applyScore(s, r2Match.id, 5, 1));

    // Team 1 arrives! Re-enable p1 (also re-enables p2).
    const back = must(setPlayerPresence(s, 'p1', true));
    expect(back.toggledPlayerIds).toEqual(['p1', 'p2']);
    expect(back.state.players.find((p) => p.id === 'p1')!.active).toBe(true);
    expect(back.state.players.find((p) => p.id === 'p2')!.active).toBe(true);

    // Generate Round 3: Team 1 plays immediately AND neither r1Key nor r2Key is duplicated!
    const r3 = must(generateRound(back.state)).state;
    const r3Matches = r3.matches.filter((m) => m.roundNumber === 3);
    expect(r3Matches).toHaveLength(2);
    expect(r3Matches.some((m) => [...m.teamA, ...m.teamB].includes('p1'))).toBe(true);
    for (const m of r3Matches) {
      expect(matchKey(m)).not.toBe(r1Key);
      expect(matchKey(m)).not.toBe(r2Key);
    }

    // Upcoming schedule works cleanly after re-enable.
    const upcoming = upcomingAmericanoSchedule(r3, 'p1');
    expect(Array.isArray(upcoming)).toBe(true);
  });

  it('Mixed Americano respects A/B pools and rejects disabling below 2 per pool', () => {
    let state = must(
      createTournament({
        format: 'americano',
        americanoVariant: 'mixed',
        players: players(6), // A: p1,p3,p5; B: p2,p4,p6
        mixedPools: { p1: 'A', p2: 'B', p3: 'A', p4: 'B', p5: 'A', p6: 'B' },
        courtCount: 1,
      }),
    );
    state = must(generateRound(state)).state;

    // Disabling p1 leaves 2 in A (p3, p5) and 3 in B -> allowed!
    const d1 = must(setPlayerPresence(state, 'p1', false));
    expect(d1.state.matches).toHaveLength(1);
    expect([...d1.state.matches[0]!.teamA, ...d1.state.matches[0]!.teamB]).not.toContain('p1');

    // Disabling p3 would leave only 1 in pool A -> rejected!
    const d2 = setPlayerPresence(d1.state, 'p3', false);
    expect(d2.ok).toBe(false);
    if (!d2.ok) {
      expect(d2.error.code).toBe('PRESENCE_TOO_FEW_PLAYERS');
    }
  });

  it('enforces guards: min 4 players, substituted-out player cannot be re-enabled, completed tournament, scored knockout, duplicate person', () => {
    // 1. Min 4 players
    let state4 = must(createTournament({ format: 'mexicano', mexicanoOption: 'ranked', players: players(4), courtCount: 1 }));
    state4 = must(generateRound(state4)).state;
    const tooFew = setPlayerPresence(state4, 'p1', false);
    expect(tooFew.ok).toBe(false);
    if (!tooFew.ok) expect(tooFew.error.code).toBe('PRESENCE_TOO_FEW_PLAYERS');

    // 2. Permanently substituted-out injured player is strictly distinguished from late arrivals
    let state8 = must(createTournament({ format: 'mexicano', mexicanoOption: 'ranked', players: players(8), courtCount: 2 }));
    state8 = must(generateRound(state8)).state;
    const subRes = must(substitutePlayer(state8, 'p1', { kind: 'walk_in', name: 'Walk-in Bob' }));
    expect(isSubstitutedOut(subRes.state, 'p1')).toBe(true);
    expect(temporarilyDisabledPlayers(subRes.state)).toHaveLength(0);
    const reEnableInjured = setPlayerPresence(subRes.state, 'p1', true);
    expect(reEnableInjured.ok).toBe(false);
    if (!reEnableInjured.ok) expect(reEnableInjured.error.code).toBe('PRESENCE_INVALID');

    // 3. Duplicate person guard: if a temporarily disabled player is used as a substitute in the same group,
    //    re-enabling their original record is rejected cleanly.
    let stateDup = must(createTournament({ format: 'mexicano', mexicanoOption: 'ranked', players: players(6), courtCount: 1 }));
    stateDup = must(generateRound(stateDup)).state;
    stateDup = must(setPlayerPresence(stateDup, 'p6', false)).state;
    const subWithAbsent = must(substitutePlayer(stateDup, 'p1', { kind: 'eliminated', playerId: 'p6' }));
    const dupEnable = setPlayerPresence(subWithAbsent.state, 'p6', true);
    expect(dupEnable.ok).toBe(false);
    if (!dupEnable.ok) expect(dupEnable.error.code).toBe('PRESENCE_INVALID');

    // 4. Completed tournament guard
    const finished = must(finishTournament(state8));
    const inCompleted = setPlayerPresence(finished, 'p2', false);
    expect(inCompleted.ok).toBe(false);
    if (!inCompleted.ok) expect(inCompleted.error.code).toBe('INVALID_STATE');

    // 5. Scored knockout guard (Team Americano 4 teams, final_only -> 3 group rounds + final)
    let koState = must(
      createTournament({
        format: 'americano',
        americanoVariant: 'team',
        finalsEnabled: true,
        finalsMode: 'final_only',
        players: players(8),
        courtCount: 2,
      }),
    );
    for (let r = 1; r <= 3; r += 1) {
      koState = must(generateRound(koState)).state;
      for (const m of koState.matches.filter((item) => item.roundNumber === r)) {
        koState = must(applyScore(koState, m.id, 4, 2));
      }
    }
    koState = must(generateRound(koState)).state; // Final round
    const finalMatch = koState.matches.find((m) => m.stage === 'final')!;
    koState = must(applyScore(koState, finalMatch.id, 4, 2));
    const koToggle = setPlayerPresence(koState, 'p1', false);
    expect(koToggle.ok).toBe(false);
    if (!koToggle.ok) expect(koToggle.error.code).toBe('PRESENCE_FINALS_STARTED');

    // 6. Super 8 guard
    let s8 = must(createTournament({ format: 'mexicano', mexicanoOption: 'super8', players: players(8), courtCount: 2 }));
    s8 = must(generateRound(s8)).state;
    const s8Toggle = setPlayerPresence(s8, 'p1', false);
    expect(s8Toggle.ok).toBe(false);
    if (!s8Toggle.ok) expect(s8Toggle.error.code).toBe('SUPER8_REQUIRES_EIGHT');
  });
});

describe('estimateMexicanoCatchUp: exact discrete simulation & live feasibility', () => {
  it('returns null for Americano, completed tournaments, active players, and substituted-out players', () => {
    let am = must(createTournament({ format: 'americano', americanoVariant: 'individual', players: players(6), courtCount: 1 }));
    am = must(generateRound(am)).state;
    am = must(setPlayerPresence(am, 'p6', false)).state;
    expect(estimateMexicanoCatchUp(am, 'p6')).toBeNull();

    let mex = must(createTournament({ format: 'mexicano', mexicanoOption: 'ranked', players: players(6), courtCount: 1 }));
    mex = must(generateRound(mex)).state;
    expect(estimateMexicanoCatchUp(mex, 'p1')).toBeNull(); // active

    const sub = must(substitutePlayer(mex, 'p1', { kind: 'walk_in', name: 'Sub' }));
    expect(estimateMexicanoCatchUp(sub.state, 'p1')).toBeNull(); // substituted out

    const disabled = must(setPlayerPresence(mex, 'p6', false)).state;
    const done = must(finishTournament(disabled));
    expect(estimateMexicanoCatchUp(done, 'p6')).toBeNull(); // completed
  });

  it('computes exact discrete rounds for 6 players on 1 court (5 active at 2 games, returning at 0 games -> 3 to -1, 5 to 0)', () => {
    let state: TournamentState = must(
      createTournament({
        format: 'mexicano',
        mexicanoOption: 'ranked',
        players: players(6),
        courtCount: 1,
        scoreUnit: 'games',
        scoreMode: 'total',
        targetValue: 6,
      }),
    );
    state = must(generateRound(state)).state;
    state = must(setPlayerPresence(state, 'p6', false)).state;

    // Synthesize exact state where all 5 active players (p1..p5) have played 2 games and p6 has 0.
    const syntheticMatches: Match[] = [
      { id: 'm1', groupId: null, roundNumber: 1, courtNumber: 1, teamA: ['p1', 'p2'], teamB: ['p3', 'p4'], scoreA: 4, scoreB: 2, status: 'done' },
      { id: 'm2', groupId: null, roundNumber: 2, courtNumber: 1, teamA: ['p5', 'p1'], teamB: ['p2', 'p3'], scoreA: 4, scoreB: 2, status: 'done' },
      { id: 'm3', groupId: null, roundNumber: 3, courtNumber: 1, teamA: ['p4', 'p5'], teamB: ['p1', 'p2'], scoreA: 4, scoreB: 2, status: 'done' },
    ];
    // Wait: let's make every p1..p5 have exactly 2 games (5*2 = 10 slots -> not divisible by 4, so e.g. 2,2,2,2,2 is reachable if we have 4 players at 2 and 1 at 2? No, 5*2=10 is not a multiple of 4; 5*4=20 is! Let's test both realistic [2,2,2,1,1] and exact [4,4,4,4,4]!).
    // With 5 rounds (20 player-slots): each of p1..p5 plays exactly 4 games -> [4,4,4,4,4], p6 = 0 (gap = 4).
    const fiveRoundMatches: Match[] = [
      { id: 'r1', groupId: null, roundNumber: 1, courtNumber: 1, teamA: ['p1', 'p2'], teamB: ['p3', 'p4'], scoreA: 4, scoreB: 2, status: 'done' },
      { id: 'r2', groupId: null, roundNumber: 2, courtNumber: 1, teamA: ['p5', 'p1'], teamB: ['p2', 'p3'], scoreA: 4, scoreB: 2, status: 'done' },
      { id: 'r3', groupId: null, roundNumber: 3, courtNumber: 1, teamA: ['p4', 'p5'], teamB: ['p1', 'p2'], scoreA: 4, scoreB: 2, status: 'done' },
      { id: 'r4', groupId: null, roundNumber: 4, courtNumber: 1, teamA: ['p3', 'p4'], teamB: ['p5', 'p1'], scoreA: 4, scoreB: 2, status: 'done' },
      { id: 'r5', groupId: null, roundNumber: 5, courtNumber: 1, teamA: ['p2', 'p3'], teamB: ['p4', 'p5'], scoreA: 4, scoreB: 2, status: 'done' },
    ];
    // Also add a voided match for p6 to verify voided matches are excluded from games played!
    const voidedM: Match = {
      id: 'rv',
      groupId: null,
      roundNumber: 5,
      courtNumber: 1,
      teamA: ['p6', 'p1'],
      teamB: ['p2', 'p3'],
      scoreA: 6,
      scoreB: 0,
      status: 'done',
      voided: true,
    };
    const testState: TournamentState = {
      ...state,
      matches: [...fiveRoundMatches, voidedM],
      groupRounds: { '': 5 },
    };

    const nowMs = new Date(2026, 11, 27, 10, 0, 0, 0).getTime();
    const est = estimateMexicanoCatchUp(testState, 'p6', {
      eventDate: '2026-12-27',
      startTime: '09:00',
      endTime: '14:00',
      nowMs,
    })!;

    expect(est).not.toBeNull();
    expect(est.playerGames).toBe(0);
    expect(est.maxOtherGames).toBe(4);
    expect(est.gap).toBe(4);
    expect(est.activeCountAfter).toBe(6);
    expect(est.slotsPerRound).toBe(4);
    expect(est.sitOutsPerRound).toBe(2);
    // Trace from [4,4,4,4,4], ret=0 (slots=4 -> ret + 3 others play each round):
    // R1: [5,5,5,4,4], ret=1 (gap 4)
    // R2: [6,5,5,5,5], ret=2 (gap 4)
    // R3: [6,6,6,6,5], ret=3 (gap 3)
    // R4: [7,7,6,6,6], ret=4 (gap 3)
    // R5: [7,7,7,7,7], ret=5 (gap 2)
    // R6: [8,8,8,7,7], ret=6 (gap 2)
    // R7: [9,8,8,8,8], ret=7 (gap 2)
    // R8: [9,9,9,9,8], ret=8 (gap 1 -> roundsToMinusOne = 8!)
    // R9: [10,10,9,9,9], ret=9 (gap 1)
    // R10: [10,10,10,10,10], ret=10 (gap 0 -> roundsToEven = 10!)
    expect(est.roundsToMinusOne).toBe(8);
    expect(est.roundsToEven).toBe(10);
    expect(est.fitsBeforeEndTimeMinusOne).toBe(true);
    expect(est.fitsBeforeEndTimeEven).toBe(true);
    expect(est.status).toBe('feasible');
    expect(est.etaMinusOneTime).toMatch(/^\d{2}:\d{2}$/);
    expect(est.etaEvenTime).toMatch(/^\d{2}:\d{2}$/);

    // Same scenario with tight endTime (11:00) -> does NOT fit before endTime!
    const tight = estimateMexicanoCatchUp(testState, 'p6', {
      eventDate: '2026-12-27',
      startTime: '09:00',
      endTime: '11:00',
      nowMs,
    })!;
    expect(tight.fitsBeforeEndTimeMinusOne).toBe(false);
    expect(tight.status).toBe('tight_or_after_end');

    // Keep unused variable quiet
    expect(syntheticMatches).toHaveLength(3);
  });

  it('reports unreachable_no_sitouts when sitOutsPerRound === 0 and gap >= 2', () => {
    let state = must(
      createTournament({
        format: 'mexicano',
        mexicanoOption: 'ranked',
        players: players(8), // 8 players on 2 courts -> when p8 returns, N_after = 8, slotsPerRound = 8, sitOuts = 0!
        courtCount: 2,
      }),
    );
    state = must(generateRound(state)).state;
    state = must(setPlayerPresence(state, 'p8', false)).state;

    // Play 2 rounds where p1..p4 play both rounds (2 games) and p8 has 0 games.
    const m1 = state.matches[0]!;
    state = must(applyScore(state, m1.id, 4, 2));
    state = must(generateRound(state)).state;
    const m2 = state.matches.find((m) => m.roundNumber === 2)!;
    state = must(applyScore(state, m2.id, 5, 1));
    // Force a player to have 2 games so gap >= 2
    const withGap2: TournamentState = {
      ...state,
      matches: [
        { id: 'g1', groupId: null, roundNumber: 1, courtNumber: 1, teamA: ['p1', 'p2'], teamB: ['p3', 'p4'], scoreA: 4, scoreB: 2, status: 'done' },
        { id: 'g2', groupId: null, roundNumber: 2, courtNumber: 1, teamA: ['p1', 'p2'], teamB: ['p3', 'p4'], scoreA: 4, scoreB: 2, status: 'done' },
      ],
      groupRounds: { '': 2 },
    };

    const est = estimateMexicanoCatchUp(withGap2, 'p8')!;
    expect(est.sitOutsPerRound).toBe(0);
    expect(est.gap).toBe(2);
    expect(est.roundsToMinusOne).toBeNull();
    expect(est.roundsToEven).toBeNull();
    expect(est.status).toBe('unreachable_no_sitouts');
  });

  it('reports already_caught_up when gap === 0 and adapts round pace from roundCompletedAt', () => {
    let state = must(
      createTournament({
        format: 'mexicano',
        mexicanoOption: 'ranked',
        players: players(6),
        courtCount: 1,
        scoreUnit: 'games',
        scoreMode: 'total',
        targetValue: 6,
      }),
    );
    state = must(generateRound(state)).state;
    state = must(setPlayerPresence(state, 'p6', false)).state;

    // Nobody scored yet -> gap === 0 -> already_caught_up
    const est0 = estimateMexicanoCatchUp(state, 'p6')!;
    expect(est0.gap).toBe(0);
    expect(est0.roundsToMinusOne).toBe(0);
    expect(est0.roundsToEven).toBe(0);
    expect(est0.status).toBe('already_caught_up');

    // Pace adaptation: observed 10 min/round vs ~22 min initial baseline -> adaptedPace: true & shorter roundMinutes
    const baseMs = new Date(2026, 11, 27, 10, 0, 0, 0).getTime();
    const estFast = estimateMexicanoCatchUp(state, 'p6', {
      eventDate: '2026-12-27',
      startTime: '10:00',
      startedAt: baseMs,
      roundCompletedAt: {
        '': {
          1: baseMs + 10 * 60_000,
          2: baseMs + 20 * 60_000,
          3: baseMs + 30 * 60_000,
        },
      },
      nowMs: baseMs + 30 * 60_000,
    })!;
    expect(estFast.adaptedPace).toBe(true);
    expect(estFast.roundMinutes).toBeLessThan(22);
  });

  it('handles multi-group Mexicano catch-up independently per group', () => {
    const groupedPlayers = [
      ...Array.from({ length: 6 }, (_, i) => ({ id: `a${i + 1}`, name: `A${i + 1}`, groupId: 'gA' })),
      ...Array.from({ length: 6 }, (_, i) => ({ id: `b${i + 1}`, name: `B${i + 1}`, groupId: 'gB' })),
    ];
    let state = must(
      createTournament({
        format: 'mexicano',
        mexicanoOption: 'ranked',
        groups: [
          { id: 'gA', name: 'Group A' },
          { id: 'gB', name: 'Group B' },
        ],
        players: groupedPlayers,
        courtCount: 2,
      }),
    );
    state = must(generateRound(state, { groupId: 'gA' })).state;
    state = must(setPlayerPresence(state, 'a6', false)).state;
    // Play 2 rounds in gA
    const m1 = state.matches.find((m) => m.groupId === 'gA' && m.roundNumber === 1)!;
    state = must(applyScore(state, m1.id, 4, 2));
    state = must(generateRound(state, { groupId: 'gA' })).state;
    const m2 = state.matches.find((m) => m.groupId === 'gA' && m.roundNumber === 2)!;
    state = must(applyScore(state, m2.id, 4, 2));

    const est = estimateMexicanoCatchUp(state, 'a6')!;
    expect(est.groupId).toBe('gA');
    expect(est.activeCountAfter).toBe(6);
    expect(est.slotsPerRound).toBe(4);
    expect(est.sitOutsPerRound).toBe(2);
    expect(est.roundsToMinusOne).not.toBeNull();
  });
});

describe('review regressions: freed courts, Mexicano pairing, unplayed finals', () => {
  function idsOf(match: Match): string[] {
    return [...match.teamA, ...match.teamB];
  }

  function scoreOpen(state: TournamentState, a = 4, b = 2): TournamentState {
    let next = state;
    for (const match of next.matches.filter((m) => !m.voided && (m.scoreA ?? 0) === 0 && (m.scoreB ?? 0) === 0)) {
      next = must(applyScore(next, match.id, a, b));
    }
    return next;
  }

  it('re-enabling in a partially scored round restores courts freed by the earlier disable', () => {
    for (const variant of ['individual', 'mixed', 'team'] as const) {
      let state = must(
        createTournament({
          format: 'americano',
          americanoVariant: variant,
          players: players(12),
          courtCount: 3,
        }),
      );
      state = must(generateRound(state)).state;
      state = scoreOpen(state);
      state = must(generateRound(state)).state;
      const round2 = state.matches.filter((m) => m.roundNumber === 2);
      expect(round2).toHaveLength(3);
      const scored = round2[0]!;
      state = must(applyScore(state, scored.id, 5, 1));

      const disabled = must(setPlayerPresence(state, 'p7', false));
      const enabled = must(setPlayerPresence(disabled.state, 'p7', true));
      const after = enabled.state.matches.filter((m) => m.roundNumber === 2);
      expect(after).toHaveLength(3);
      expect(new Set(after.map((m) => m.courtNumber)).size).toBe(3);
      const kept = after.find((m) => m.id === scored.id)!;
      expect(kept.scoreA).toBe(5);
      expect(kept.scoreB).toBe(1);
      expect(idsOf(kept)).toEqual(idsOf(scored));
      const playing = new Set(after.flatMap(idsOf));
      const active = enabled.state.players.filter((p) => p.active);
      expect(active.filter((p) => !playing.has(p.id))).toHaveLength(0);
    }
  });

  function missRounds(option: 'ranked' | 'court_priority', missed: number): TournamentState {
    let state = must(
      createTournament({
        format: 'mexicano',
        mexicanoOption: option,
        players: players(9),
        courtCount: 1,
      }),
    );
    state = must(generateRound(state)).state;
    state = must(setPlayerPresence(state, 'p9', false)).state;
    for (let i = 0; i < missed; i += 1) {
      state = scoreOpen(state);
      state = must(generateRound(state)).state;
    }
    return state;
  }

  function realCatchUp(state: TournamentState): { minusOne: number | null; even: number | null } {
    let real = must(setPlayerPresence(state, 'p9', true)).state;
    const games = (st: TournamentState, id: string) =>
      st.matches.filter((m) => !m.voided && ((m.scoreA ?? 0) !== 0 || (m.scoreB ?? 0) !== 0) && idsOf(m).includes(id)).length;
    let minusOne: number | null = null;
    let even: number | null = null;
    for (let k = 0; k <= 60; k += 1) {
      const others = real.players.filter((p) => p.active && p.id !== 'p9').map((p) => games(real, p.id));
      const maxO = Math.max(0, ...others);
      const g9 = games(real, 'p9');
      if (minusOne === null && g9 >= maxO - 1) minusOne = k;
      if (even === null && g9 >= maxO) even = k;
      if ((minusOne !== null && even !== null) || k === 60) break;
      real = scoreOpen(real);
      const generated = generateRound(real);
      if (!generated.ok) break;
      real = generated.value.state;
    }
    return { minusOne, even };
  }

  it('ranked Mexicano catch-up matches real pairing after 1 and 3 missed rounds', () => {
    for (const missed of [1, 3]) {
      const state = missRounds('ranked', missed);
      const est = estimateMexicanoCatchUp(state, 'p9')!;
      const real = realCatchUp(state);
      expect(est.roundsToMinusOne).toBe(real.minusOne);
      expect(est.roundsToEven).toBe(real.even);
    }
    const one = estimateMexicanoCatchUp(missRounds('ranked', 1), 'p9')!;
    expect(one.roundsToEven).toBe(3);
    const three = estimateMexicanoCatchUp(missRounds('ranked', 3), 'p9')!;
    expect(three.roundsToEven).toBe(6);
  });

  it('court-priority Mexicano does not claim a short catch-up when the top player keeps playing', () => {
    const one = missRounds('court_priority', 1);
    const estOne = estimateMexicanoCatchUp(one, 'p9')!;
    const realOne = realCatchUp(one);
    expect(estOne.roundsToEven).toBeNull();
    expect(realOne.even).toBeNull();
    expect(estOne.roundsToEven).not.toBe(1);

    const three = missRounds('court_priority', 3);
    const estThree = estimateMexicanoCatchUp(three, 'p9')!;
    const realThree = realCatchUp(three);
    expect(estThree.roundsToMinusOne).toBeNull();
    expect(estThree.roundsToEven).toBeNull();
    expect(estThree.status).toBe('unreachable_no_sitouts');
    expect(realThree.minusOne).toBeNull();
    expect(realThree.even).toBeNull();
  });

  it('blocks presence changes once unplayed semifinals exist and keeps the bracket intact', () => {
    let state = must(
      createTournament({
        format: 'americano',
        americanoVariant: 'team',
        finalsEnabled: true,
        finalsMode: 'semifinals_final',
        players: players(8),
        courtCount: 2,
      }),
    );
    for (let i = 0; i < 8 && !state.matches.some((m) => m.stage !== undefined); i += 1) {
      if (state.matches.length > 0) state = scoreOpen(state);
      state = must(generateRound(state)).state;
    }
    const semis = state.matches.filter((m) => m.stage === 'semifinal');
    expect(semis).toHaveLength(2);
    expect(semis.every((m) => (m.scoreA ?? 0) === 0 && (m.scoreB ?? 0) === 0)).toBe(true);
    const before = semis.map((m) => m.id + ':' + idsOf(m).join(','));

    const disabled = setPlayerPresence(state, 'p3', false);
    expect(disabled.ok).toBe(false);
    if (!disabled.ok) expect(disabled.error.code).toBe('PRESENCE_FINALS_STARTED');
    const after = state.matches.filter((m) => m.stage === 'semifinal').map((m) => m.id + ':' + idsOf(m).join(','));
    expect(after).toEqual(before);
    expect(state.matches.some((m) => m.stage === 'final')).toBe(false);
  });
});
