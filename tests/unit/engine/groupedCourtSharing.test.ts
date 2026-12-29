import { describe, expect, it } from '@rstest/core';
import {
  addLateJoiner,
  applyScore,
  availableCourtsForGroupRound,
  canRecalculateCurrentRound,
  closeGroupRound,
  finishTournament,
  generateAllGroupRounds,
  generateRound,
  mergeGroups,
  restoreMatch,
  setCourtClosed,
  voidMatch,
} from '../../../src/engine/index.ts';
import type { TournamentState } from '../../../src/engine/types.ts';
import { makePlayers, mustCreate } from './helpers.ts';

function scoreAllMatches(state: TournamentState, scoreA = 4, scoreB = 2): TournamentState {
  let next = state;
  for (const match of next.matches) {
    if (match.status === 'done' || match.voided === true) continue;
    const scored = applyScore(next, match.id, scoreA, scoreB);
    expect(scored.ok).toBe(true);
    if (!scored.ok) throw new Error(scored.error.message);
    next = scored.value;
  }
  return next;
}

function scoreGroupMatches(state: TournamentState, groupId: string, scoreA = 4, scoreB = 2): TournamentState {
  let next = state;
  for (const match of next.matches) {
    if (match.groupId !== groupId || match.status === 'done' || match.voided === true) continue;
    const scored = applyScore(next, match.id, scoreA, scoreB);
    expect(scored.ok).toBe(true);
    if (!scored.ok) throw new Error(scored.error.message);
    next = scored.value;
  }
  return next;
}

describe('grouped court sharing and round closing', () => {
  it('limits an 8-player group to 1 court when 3 groups share 2 open courts after blocking Court 3, and allows closing and resuming the waiting group', () => {
    const initial = mustCreate({
      format: 'mexicano',
      courtCount: 3,
      groups: [
        { id: 'g-adv', name: 'Avancado' },
        { id: 'g-int', name: 'Intermediario' },
        { id: 'g-ini', name: 'Iniciantes' },
      ],
      players: [
        ...makePlayers(4, 'g-adv', 'a'),
        ...makePlayers(4, 'g-int', 'm'),
        ...makePlayers(8, 'g-ini', 'i'),
      ],
    });

    const started = generateAllGroupRounds(initial);
    expect(started.ok).toBe(true);
    if (!started.ok) return;
    expect(started.value.rounds).toHaveLength(3);

    let state = scoreAllMatches(started.value.state);
    const closedCourt = setCourtClosed(state, 3, true);
    expect(closedCourt.ok).toBe(true);
    if (!closedCourt.ok) return;
    state = closedCourt.value;

    // 1. Advancing Iniciantes (8 players) takes only 1 of the 2 open courts.
    const iniRound2 = generateRound(state, { groupId: 'g-ini' });
    expect(iniRound2.ok).toBe(true);
    if (!iniRound2.ok) return;
    expect(iniRound2.value.round.matches).toHaveLength(1);
    const iniCourt = iniRound2.value.round.matches[0]!.courtNumber;
    expect([1, 2]).toContain(iniCourt);

    // 2. Advancing Avancado takes the other open court.
    const advRound2 = generateRound(iniRound2.value.state, { groupId: 'g-adv' });
    expect(advRound2.ok).toBe(true);
    if (!advRound2.ok) return;
    expect(advRound2.value.round.matches).toHaveLength(1);
    const advCourt = advRound2.value.round.matches[0]!.courtNumber;
    expect(advCourt).not.toBe(iniCourt);
    state = advRound2.value.state;

    // 3. Intermediario now has 0 free courts, but can still close its finished Round 1 cleanly.
    expect(availableCourtsForGroupRound(state, 'g-int')).toEqual([]);
    const closedRound = closeGroupRound(state, 'g-int');
    expect(closedRound.ok).toBe(true);
    if (!closedRound.ok) return;
    state = closedRound.value;
    expect(state.waitingGroups).toEqual(['g-int']);
    expect(state.groupRounds['g-int']).toBe(1);
    expect(canRecalculateCurrentRound(state, 'g-int')).toBe(false);

    // Idempotent when called a second time.
    const closedAgain = closeGroupRound(state, 'g-int');
    expect(closedAgain.ok).toBe(true);
    if (closedAgain.ok) {
      expect(closedAgain.value.waitingGroups).toEqual(['g-int']);
    }

    // Path A: Scoring Iniciantes Round 2 frees its court for Intermediario Round 2.
    const afterIniDone = scoreGroupMatches(state, 'g-ini');
    expect(availableCourtsForGroupRound(afterIniDone, 'g-int')).toEqual([iniCourt]);
    const intRound2FromScore = generateRound(afterIniDone, { groupId: 'g-int' });
    expect(intRound2FromScore.ok).toBe(true);
    if (!intRound2FromScore.ok) return;
    expect(intRound2FromScore.value.round.roundNumber).toBe(2);
    expect(intRound2FromScore.value.round.matches).toHaveLength(1);
    expect(intRound2FromScore.value.round.matches[0]?.courtNumber).toBe(iniCourt);
    expect(intRound2FromScore.value.state.waitingGroups).toBeUndefined();

    // Path B: Unlocking Court 3 frees Court 3 immediately (truly free) for Intermediario Round 2.
    const unlocked = setCourtClosed(state, 3, false);
    expect(unlocked.ok).toBe(true);
    if (!unlocked.ok) return;
    expect(availableCourtsForGroupRound(unlocked.value, 'g-int')).toEqual([3]);
    const intRound2FromUnlock = generateRound(unlocked.value, { groupId: 'g-int' });
    expect(intRound2FromUnlock.ok).toBe(true);
    if (!intRound2FromUnlock.ok) return;
    expect(intRound2FromUnlock.value.round.roundNumber).toBe(2);
    expect(intRound2FromUnlock.value.round.matches[0]?.courtNumber).toBe(3);
    expect(intRound2FromUnlock.value.state.waitingGroups).toBeUndefined();
  });

  it('does not steal courts from other finished groups when 3 groups have 3 open courts', () => {
    const initial = mustCreate({
      format: 'mexicano',
      courtCount: 3,
      groups: [
        { id: 'g-adv', name: 'Avancado' },
        { id: 'g-int', name: 'Intermediario' },
        { id: 'g-ini', name: 'Iniciantes' },
      ],
      players: [
        ...makePlayers(4, 'g-adv', 'a'),
        ...makePlayers(4, 'g-int', 'm'),
        ...makePlayers(8, 'g-ini', 'i'),
      ],
    });

    const started = generateAllGroupRounds(initial);
    expect(started.ok).toBe(true);
    if (!started.ok) return;
    const iniCourtRound1 = started.value.state.matches.find((match) => match.groupId === 'g-ini')?.courtNumber;
    const state = scoreAllMatches(started.value.state);

    const iniRound2 = generateRound(state, { groupId: 'g-ini' });
    expect(iniRound2.ok).toBe(true);
    if (!iniRound2.ok) return;
    expect(iniRound2.value.round.matches).toHaveLength(1);
    expect(iniRound2.value.round.matches[0]?.courtNumber).toBe(iniCourtRound1);
  });

  it('allocates surplus courts fairly to larger groups when open courts exceed active groups', () => {
    const initial = mustCreate({
      format: 'mexicano',
      courtCount: 4,
      groups: [
        { id: 'g-adv', name: 'Avancado' },
        { id: 'g-int', name: 'Intermediario' },
        { id: 'g-ini', name: 'Iniciantes' },
      ],
      players: [
        ...makePlayers(4, 'g-adv', 'a'),
        ...makePlayers(4, 'g-int', 'm'),
        ...makePlayers(8, 'g-ini', 'i'),
      ],
    });

    const started = generateAllGroupRounds(initial);
    expect(started.ok).toBe(true);
    if (!started.ok) return;
    const state = scoreAllMatches(started.value.state);

    const iniRound2 = generateRound(state, { groupId: 'g-ini' });
    expect(iniRound2.ok).toBe(true);
    if (!iniRound2.ok) return;
    expect(iniRound2.value.round.matches).toHaveLength(2);
    const iniCourts = iniRound2.value.round.matches.map((match) => match.courtNumber).sort((a, b) => a - b);
    expect(iniCourts).toEqual([3, 4]);
  });

  it('expands court share to a larger group once another group finishes its finals', () => {
    const initial = mustCreate({
      format: 'americano',
      americanoVariant: 'team',
      courtCount: 3,
      groupFinals: {
        'g-adv': { enabled: true, mode: 'final_only' },
        'g-int': { enabled: false, mode: 'final_only' },
        'g-ini': { enabled: false, mode: 'final_only' },
      },
      groups: [
        { id: 'g-adv', name: 'Avancado' },
        { id: 'g-int', name: 'Intermediario' },
        { id: 'g-ini', name: 'Iniciantes' },
      ],
      players: [
        ...makePlayers(4, 'g-adv', 'a'),
        ...makePlayers(4, 'g-int', 'm'),
        ...makePlayers(8, 'g-ini', 'i'),
      ],
    });

    const started = generateAllGroupRounds(initial);
    expect(started.ok).toBe(true);
    if (!started.ok) return;
    let state = scoreAllMatches(started.value.state, 4, 2);

    // g-adv has 2 teams -> 1 group round + 1 final match completes g-adv's finals.
    const advFinal = generateRound(state, { groupId: 'g-adv' });
    expect(advFinal.ok).toBe(true);
    if (!advFinal.ok) return;
    state = scoreGroupMatches(advFinal.value.state, 'g-adv', 5, 1);

    // Only 2 active groups remain on 3 open courts -> g-ini (8 players) gets 2 courts.
    const iniRound2 = generateRound(state, { groupId: 'g-ini' });
    expect(iniRound2.ok).toBe(true);
    if (!iniRound2.ok) return;
    expect(iniRound2.value.round.matches).toHaveLength(2);
  });

  it('avoids deadlock in both advance orders when 2 groups (8 + 4 players) drop from 3 to 2 open courts', () => {
    const initial = mustCreate({
      format: 'mexicano',
      courtCount: 3,
      groups: [
        { id: 'g-big', name: 'Large' },
        { id: 'g-small', name: 'Small' },
      ],
      players: [...makePlayers(8, 'g-big', 'b'), ...makePlayers(4, 'g-small', 's')],
    });
    const started = generateAllGroupRounds(initial);
    expect(started.ok).toBe(true);
    if (!started.ok) return;
    let base = scoreAllMatches(started.value.state);
    const closed = setCourtClosed(base, 3, true);
    expect(closed.ok).toBe(true);
    if (!closed.ok) return;
    base = closed.value;

    // Order 1: Large group advances first -> capped to 1 court so Small keeps the other.
    const bigFirst = generateRound(base, { groupId: 'g-big' });
    expect(bigFirst.ok).toBe(true);
    if (!bigFirst.ok) return;
    expect(bigFirst.value.round.matches).toHaveLength(1);
    const smallSecond = generateRound(bigFirst.value.state, { groupId: 'g-small' });
    expect(smallSecond.ok).toBe(true);
    if (!smallSecond.ok) return;
    expect(smallSecond.value.round.matches).toHaveLength(1);
    expect(smallSecond.value.round.matches[0]?.courtNumber).not.toBe(bigFirst.value.round.matches[0]?.courtNumber);

    // Order 2: Small group (whose Court 3 was closed) advances first -> takes 1 of Large's finished courts.
    const smallFirst = generateRound(base, { groupId: 'g-small' });
    expect(smallFirst.ok).toBe(true);
    if (!smallFirst.ok) return;
    expect(smallFirst.value.round.matches).toHaveLength(1);
    const bigSecond = generateRound(smallFirst.value.state, { groupId: 'g-big' });
    expect(bigSecond.ok).toBe(true);
    if (!bigSecond.ok) return;
    expect(bigSecond.value.round.matches).toHaveLength(1);
    expect(bigSecond.value.round.matches[0]?.courtNumber).not.toBe(smallFirst.value.round.matches[0]?.courtNumber);
  });

  it('respects court priorities without mismatching match ids or stealing soft-occupied courts', () => {
    const initial = mustCreate({
      format: 'mexicano',
      courtCount: 3,
      groups: [
        { id: 'g1', name: 'One' },
        { id: 'g2', name: 'Two' },
        { id: 'g3', name: 'Three' },
      ],
      players: [...makePlayers(4, 'g1', 'a'), ...makePlayers(4, 'g2', 'b'), ...makePlayers(8, 'g3', 'c')],
      courtPriorities: { g1: [1, 2, 3], g2: [2, 1, 3], g3: [3, 2, 1] },
    });
    const started = generateAllGroupRounds(initial);
    expect(started.ok).toBe(true);
    if (!started.ok) return;
    const state = scoreAllMatches(started.value.state);

    const g3Next = generateRound(state, { groupId: 'g3' });
    expect(g3Next.ok).toBe(true);
    if (!g3Next.ok) return;
    expect(g3Next.value.round.matches).toHaveLength(1);
    expect(g3Next.value.round.matches[0]?.courtNumber).toBe(3);
    expect(g3Next.value.round.matches[0]?.id).toBe('g3-r2-c3');

    // When Court 3 is closed, g3 falls back to its next preferred open court (Court 2).
    const closed = setCourtClosed(state, 3, true);
    expect(closed.ok).toBe(true);
    if (!closed.ok) return;
    const g3Fallback = generateRound(closed.value, { groupId: 'g3' });
    expect(g3Fallback.ok).toBe(true);
    if (!g3Fallback.ok) return;
    expect(g3Fallback.value.round.matches).toHaveLength(1);
    expect(g3Fallback.value.round.matches[0]?.courtNumber).toBe(2);
    expect(g3Fallback.value.round.matches[0]?.id).toBe('g3-r2-c2');
  });

  it('validates closeGroupRound and keeps waitingGroups consistent across score edits, void/restore, late joiners, and merges', () => {
    const initial = mustCreate({
      format: 'mexicano',
      courtCount: 2,
      groups: [
        { id: 'g1', name: 'A' },
        { id: 'g2', name: 'B' },
        { id: 'g3', name: 'C' },
      ],
      players: [...makePlayers(4, 'g1', 'a'), ...makePlayers(4, 'g2', 'b'), ...makePlayers(4, 'g3', 'c')],
    });
    const started = generateAllGroupRounds(initial);
    expect(started.ok).toBe(true);
    if (!started.ok) return;
    let state = started.value.state;

    // g3 has no matches yet and both courts are busy.
    expect(availableCourtsForGroupRound(state, 'g3')).toEqual([]);
    expect(closeGroupRound(state, 'g3').ok).toBe(false);
    // g1 still has an open match -> cannot close yet.
    expect(closeGroupRound(state, 'g1').ok).toBe(false);
    // Unknown group rejected.
    expect(closeGroupRound(state, 'missing').ok).toBe(false);

    // Score g1, then close g1 into waitingGroups.
    state = scoreGroupMatches(state, 'g1', 4, 2);
    const closedG1 = closeGroupRound(state, 'g1');
    expect(closedG1.ok).toBe(true);
    if (!closedG1.ok) return;
    state = closedG1.value;
    expect(state.waitingGroups).toEqual(['g1']);

    // Editing the closed match to another non-zero score keeps g1 waiting.
    const g1MatchId = state.matches.find((match) => match.groupId === 'g1')!.id;
    const edited = applyScore(state, g1MatchId, 5, 1);
    expect(edited.ok).toBe(true);
    if (!edited.ok) return;
    expect(edited.value.waitingGroups).toEqual(['g1']);

    // Late joiner in a waiting group joins from round + 1 (Round 2).
    const joined = addLateJoiner(edited.value, { id: 'late-g1', name: 'Late G1', groupId: 'g1' });
    expect(joined.ok).toBe(true);
    if (!joined.ok) return;
    expect(joined.value.players.find((player) => player.id === 'late-g1')?.joinedFromRound).toBe(2);

    // Resetting the closed match back to 0:0 reopens g1 out of waitingGroups.
    const reopened = applyScore(edited.value, g1MatchId, 0, 0);
    expect(reopened.ok).toBe(true);
    if (!reopened.ok) return;
    expect(reopened.value.waitingGroups).toBeUndefined();

    // Voiding a 0:0 match allows closing, and restoring that 0:0 match reopens g1 out of waitingGroups.
    const voided = voidMatch(reopened.value, g1MatchId);
    expect(voided.ok).toBe(true);
    if (!voided.ok) return;
    const closedVoided = closeGroupRound(voided.value, 'g1');
    expect(closedVoided.ok).toBe(true);
    if (!closedVoided.ok) return;
    expect(closedVoided.value.waitingGroups).toEqual(['g1']);
    const restored = restoreMatch(closedVoided.value, g1MatchId);
    expect(restored.ok).toBe(true);
    if (!restored.ok) return;
    expect(restored.value.waitingGroups).toBeUndefined();

    // Partial merge cleans merged group IDs out of waitingGroups; full merge clears waitingGroups.
    const partialMerged = mergeGroups(state, ['g1', 'g2']);
    expect(partialMerged.ok).toBe(true);
    if (!partialMerged.ok) return;
    expect(partialMerged.value.waitingGroups).toBeUndefined();

    const allMerged = mergeGroups(state, ['g1', 'g2', 'g3']);
    expect(allMerged.ok).toBe(true);
    if (!allMerged.ok) return;
    expect(allMerged.value.waitingGroups).toBeUndefined();

    // Completed tournaments cannot close a group round.
    const finished = finishTournament(state);
    expect(finished.ok).toBe(true);
    if (!finished.ok) return;
    expect(closeGroupRound(finished.value, 'g2').ok).toBe(false);
  });
});
