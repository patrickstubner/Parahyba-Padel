import { describe, expect, it } from '@rstest/core';
import {
  applyScore,
  canRecalculateCurrentRound,
  computeStandings,
  finishTournament,
  generateAllGroupRounds,
  recalculateCurrentRound,
} from '../../../src/engine/index.ts';
import type { Match, TournamentState } from '../../../src/engine/types.ts';
import { makePlayers, mexicanoInput, mustCreate, mustRound, scoreRound } from './helpers.ts';

function teams(matches: Match[]): string[] {
  return matches
    .map((match) => `${[...match.teamA].sort().join('+')} vs ${[...match.teamB].sort().join('+')}`)
    .sort();
}

function roundOf(state: TournamentState, round: number, groupId: string | null = null): Match[] {
  return state.matches.filter((match) => match.roundNumber === round && match.groupId === groupId);
}

/** Mexicano with round 1 played and round 2 generated but still 0 : 0. */
function mexicanoAfterRoundOne(): TournamentState {
  const first = mustRound(mustCreate(mexicanoInput({ players: makePlayers(8) })));
  const scored = scoreRound(first.state, 6, 0);
  return mustRound(scored).state;
}

/** Swaps the result of the first round-1 match so the standings change. */
function swapFirstPastScore(state: TournamentState): TournamentState {
  const past = roundOf(state, 1)[0]!;
  const swapped = applyScore(state, past.id, past.scoreB, past.scoreA);
  if (!swapped.ok) throw new Error(swapped.error.code);
  return swapped.value;
}

describe('canRecalculateCurrentRound', () => {
  it('is true for an open tournament whose current round is still 0 : 0', () => {
    const state = mexicanoAfterRoundOne();
    expect(roundOf(state, 2).every((match) => match.scoreA === null && match.scoreB === null)).toBe(true);
    expect(canRecalculateCurrentRound(state, null)).toBe(true);
  });

  it('treats an explicit 0 : 0 score as unstarted', () => {
    let state = mexicanoAfterRoundOne();
    for (const match of roundOf(state, 2)) {
      const applied = applyScore(state, match.id, 0, 0);
      if (!applied.ok) throw new Error(applied.error.code);
      state = applied.value;
    }
    expect(canRecalculateCurrentRound(state, null)).toBe(true);
  });

  it('is false once any match of the current round has a score', () => {
    const state = mexicanoAfterRoundOne();
    const applied = applyScore(state, roundOf(state, 2)[0]!.id, 4, 2);
    if (!applied.ok) throw new Error(applied.error.code);
    expect(canRecalculateCurrentRound(applied.value, null)).toBe(false);
  });

  it('is false for completed tournaments, missing rounds, and wrong group ids', () => {
    const state = mexicanoAfterRoundOne();
    const finished = finishTournament(state);
    if (!finished.ok) throw new Error(finished.error.code);
    expect(canRecalculateCurrentRound(finished.value, null)).toBe(false);
    expect(canRecalculateCurrentRound(mustCreate(mexicanoInput()), null)).toBe(false);
    expect(canRecalculateCurrentRound(state, 'g-unknown')).toBe(false);
  });
});

describe('recalculateCurrentRound', () => {
  it('regenerates the unstarted round from the corrected standings and keeps earlier rounds', () => {
    const state = mexicanoAfterRoundOne();
    const corrected = swapFirstPastScore(state);
    const before = computeStandings(state).map((row) => row.playerId);
    const after = computeStandings(corrected).map((row) => row.playerId);
    expect(after).not.toEqual(before);

    const result = recalculateCurrentRound(corrected, null);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.round.roundNumber).toBe(2);
    expect(result.value.state.groupRounds['']).toBe(2);
    expect(roundOf(result.value.state, 2)).toHaveLength(roundOf(state, 2).length);
    expect(roundOf(result.value.state, 2).every((match) => match.scoreA === null && match.status === 'scheduled')).toBe(true);
    expect(roundOf(result.value.state, 1)).toEqual(roundOf(corrected, 1));

    // Same pairings as generating round 2 directly from the corrected round-1 results.
    const direct = mustRound(corrected);
    expect(teams(roundOf(result.value.state, 2))).toEqual(teams(direct.round.matches));
    expect(teams(roundOf(result.value.state, 2))).not.toEqual(teams(roundOf(state, 2)));
  });

  it('refuses when the current round already has a score and leaves the state untouched', () => {
    const state = mexicanoAfterRoundOne();
    const applied = applyScore(state, roundOf(state, 2)[0]!.id, 3, 3);
    if (!applied.ok) throw new Error(applied.error.code);
    const snapshot = JSON.stringify(applied.value);
    const result = recalculateCurrentRound(applied.value, null);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('INVALID_STATE');
    expect(JSON.stringify(applied.value)).toBe(snapshot);
  });

  it('refuses completed tournaments and tournaments without a round', () => {
    const finished = finishTournament(mexicanoAfterRoundOne());
    if (!finished.ok) throw new Error(finished.error.code);
    expect(recalculateCurrentRound(finished.value, null).ok).toBe(false);
    expect(recalculateCurrentRound(mustCreate(mexicanoInput()), null).ok).toBe(false);
  });

  it('keeps a random round random when asked', () => {
    const state = mexicanoAfterRoundOne();
    const corrected = swapFirstPastScore(state);
    const result = recalculateCurrentRound(corrected, null, { random: true });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.round.pairingMode).toBe('mexicano_random');
  });

  it('regenerates Americano rounds with the normal schedule', () => {
    const first = mustRound(mustCreate({ format: 'americano', courtCount: 2, players: makePlayers(8) }));
    const second = mustRound(scoreRound(first.state, 6, 0));
    const corrected = swapFirstPastScore(second.state);
    const result = recalculateCurrentRound(corrected, null);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.state.groupRounds['']).toBe(2);
    expect(teams(roundOf(result.value.state, 2))).toEqual(teams(roundOf(second.state, 2)));
  });

  it('only recalculates the requested group in grouped tournaments', () => {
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
    if (!first.ok) throw new Error(first.error.code);
    let state = first.value.state;
    for (const match of state.matches) {
      const applied = applyScore(state, match.id, match.groupId === 'g-ini' ? 6 : 2, match.groupId === 'g-ini' ? 0 : 4);
      if (!applied.ok) throw new Error(applied.error.code);
      state = applied.value;
    }
    state = mustRound(state, { groupId: 'g-ini' }).state;
    state = mustRound(state, { groupId: 'g-adv' }).state;

    expect(canRecalculateCurrentRound(state, 'g-ini')).toBe(true);
    expect(canRecalculateCurrentRound(state, 'g-adv')).toBe(true);
    expect(canRecalculateCurrentRound(state, null)).toBe(false);
    expect(recalculateCurrentRound(state, null).ok).toBe(false);

    const pastIni = roundOf(state, 1, 'g-ini')[0]!;
    const swapped = applyScore(state, pastIni.id, 0, 6);
    if (!swapped.ok) throw new Error(swapped.error.code);
    const advBefore = roundOf(swapped.value, 2, 'g-adv');

    const result = recalculateCurrentRound(swapped.value, 'g-ini');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.round.groupId).toBe('g-ini');
    expect(result.value.state.groupRounds['g-ini']).toBe(2);
    expect(result.value.state.groupRounds['g-adv']).toBe(2);
    expect(roundOf(result.value.state, 2, 'g-adv')).toEqual(advBefore);
    expect(roundOf(result.value.state, 2, 'g-ini').every((match) => match.groupId === 'g-ini')).toBe(true);
    expect(roundOf(result.value.state, 1, 'g-ini')).toEqual(roundOf(swapped.value, 1, 'g-ini'));

    // Protection is per group: scoring the other group's current round does not block this group.
    const advScored = applyScore(swapped.value, advBefore[0]!.id, 5, 1);
    if (!advScored.ok) throw new Error(advScored.error.code);
    expect(canRecalculateCurrentRound(advScored.value, 'g-adv')).toBe(false);
    expect(canRecalculateCurrentRound(advScored.value, 'g-ini')).toBe(true);
  });
});
