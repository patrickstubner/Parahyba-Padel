import { describe, expect, it } from '@rstest/core';
import {
  AMERICANO_FINALS_MODES,
  applyScore,
  canRecalculateCurrentRound,
  computeStandings,
  computeTeamStandings,
  createTournament,
  effectiveFinalsMode,
  finalsStatus,
  finishTournament,
  generateRound,
  mergeGroups,
  resolveGroupFinalsConfig,
  minTeamsForFinalsMode,
  recalculateCurrentRound,
  upcomingAmericanoSchedule,
} from '../../src/engine/index.ts';
import type { AmericanoFinalsMode, Match, TournamentState } from '../../src/engine/types.ts';

function makePlayers(count: number): Array<{ id: string; name: string }> {
  return Array.from({ length: count }, (_, index) => ({
    id: `p${index + 1}`,
    name: `Player ${String(index + 1).padStart(2, '0')}`,
  }));
}

function mustOk<T>(result: { ok: true; value: T } | { ok: false; error: { code: string; message: string } }): T {
  if (!result.ok) {
    throw new Error(`Expected ok, got ${result.error.code}: ${result.error.message}`);
  }
  return result.value;
}

function scoreRound(state: TournamentState, roundNumber: number, pickWinner: 'teamA' | 'teamB' = 'teamA'): TournamentState {
  let next = state;
  const matches = next.matches.filter((match) => match.roundNumber === roundNumber);
  for (const match of matches) {
    const [a, b] = pickWinner === 'teamA' ? [6, 2] : [2, 6];
    next = mustOk(applyScore(next, match.id, a, b));
  }
  return next;
}

function runGroupPhase(state: TournamentState, rounds: number): TournamentState {
  let next = state;
  for (let r = 1; r <= rounds; r += 1) {
    const gen = mustOk(generateRound(next));
    next = gen.state;
    // Give deterministic varying scores so standings have distinct seeds
    for (const [idx, match] of gen.round.matches.entries()) {
      const target = next.config.targetValue;
      const scoreB = Math.min(Math.floor(target / 2) - 1, idx);
      const scoreA = next.config.scoreMode === 'total' ? target - scoreB : target;
      next = mustOk(applyScore(next, match.id, scoreA, scoreB));
    }
  }
  return next;
}

describe('Americano optional final rounds & schedule engine', () => {
  it('defaults finals to off and keeps backward compatibility when omitted', () => {
    const state = mustOk(
      createTournament({
        format: 'americano',
        americanoVariant: 'team',
        players: makePlayers(8),
        courtCount: 2,
        scoreMode: 'target',
        targetValue: 6,
        maxRounds: 2,
      }),
    );
    expect(state.config.finalsEnabled).toBe(false);
    expect(state.config.finalsMode).toBe('final_only');

    const afterGroup = runGroupPhase(state, 2);
    const blocked = generateRound(afterGroup);
    expect(blocked.ok).toBe(false);
    expect(finalsStatus(afterGroup, null).enabled).toBe(false);

    // Backward-compatible state missing finalsEnabled/finalsMode fields altogether
    const legacyState: TournamentState = {
      ...afterGroup,
      config: { ...afterGroup.config, finalsEnabled: undefined, finalsMode: undefined },
    };
    expect(finalsStatus(legacyState, null).enabled).toBe(false);
  });

  it('checks eligibility and falls back cleanly for all 6 bracket modes', () => {
    expect(AMERICANO_FINALS_MODES).toEqual([
      'final_only',
      'all_placements',
      'semifinals_final',
      'quarterfinals_final',
      'round_of_16_final',
      'round_of_32_final',
    ]);
    expect(minTeamsForFinalsMode('final_only')).toBe(2);
    expect(minTeamsForFinalsMode('all_placements')).toBe(2);
    expect(minTeamsForFinalsMode('semifinals_final')).toBe(4);
    expect(minTeamsForFinalsMode('quarterfinals_final')).toBe(8);
    expect(minTeamsForFinalsMode('round_of_16_final')).toBe(16);
    expect(minTeamsForFinalsMode('round_of_32_final')).toBe(32);

    expect(effectiveFinalsMode('final_only', 1)).toBeNull();
    expect(effectiveFinalsMode('round_of_32_final', 32)).toBe('round_of_32_final');
    expect(effectiveFinalsMode('round_of_32_final', 24)).toBe('round_of_16_final');
    expect(effectiveFinalsMode('round_of_32_final', 10)).toBe('quarterfinals_final');
    expect(effectiveFinalsMode('round_of_32_final', 5)).toBe('semifinals_final');
    expect(effectiveFinalsMode('round_of_32_final', 3)).toBe('final_only');
    expect(effectiveFinalsMode('round_of_16_final', 16)).toBe('round_of_16_final');
    expect(effectiveFinalsMode('round_of_16_final', 10)).toBe('quarterfinals_final');
    expect(effectiveFinalsMode('round_of_16_final', 5)).toBe('semifinals_final');
    expect(effectiveFinalsMode('round_of_16_final', 3)).toBe('final_only');
    expect(effectiveFinalsMode('quarterfinals_final', 4)).toBe('semifinals_final');
    expect(effectiveFinalsMode('semifinals_final', 2)).toBe('final_only');
    expect(effectiveFinalsMode('all_placements', 3)).toBe('all_placements');
  });

  it('runs final_only in Team Americano and crowns the Final winner as Rank 1', () => {
    const initial = mustOk(
      createTournament({
        format: 'americano',
        americanoVariant: 'team',
        finalsEnabled: true,
        finalsMode: 'final_only',
        players: makePlayers(8),
        courtCount: 2,
        scoreMode: 'target',
        targetValue: 6,
        maxRounds: 2,
      }),
    );

    const afterGroup = runGroupPhase(initial, 2);
    const groupSeeds = computeTeamStandings(afterGroup);
    expect(finalsStatus(afterGroup, null).canAdvanceToFinals).toBe(true);
    expect(finalsStatus(afterGroup, null).nextStage).toBe('final');

    const finalGen = mustOk(generateRound(afterGroup));
    expect(finalGen.round.matches).toHaveLength(1);
    const finalMatch = finalGen.round.matches[0]!;
    expect(finalMatch.stage).toBe('final');
    expect(finalMatch.teamA).toEqual(groupSeeds[0]!.playerIds);
    expect(finalMatch.teamB).toEqual(groupSeeds[1]!.playerIds);

    // Upset: #2 beats #1 in the Final
    const afterFinal = mustOk(applyScore(finalGen.state, finalMatch.id, 3, 6));
    expect(finalsStatus(afterFinal, null).finalsComplete).toBe(true);

    const finalStandings = computeTeamStandings(afterFinal);
    expect(finalStandings[0]!.playerIds).toEqual(groupSeeds[1]!.playerIds);
    expect(finalStandings[1]!.playerIds).toEqual(groupSeeds[0]!.playerIds);

    // Cannot generate another round after Final is complete
    expect(generateRound(afterFinal).ok).toBe(false);
  });

  it('runs all_placements in Team Americano (Final, 3rd Place, 5th/6th)', () => {
    const initial = mustOk(
      createTournament({
        format: 'americano',
        americanoVariant: 'team',
        finalsEnabled: true,
        finalsMode: 'all_placements',
        players: makePlayers(12),
        courtCount: 3,
        scoreMode: 'target',
        targetValue: 6,
        maxRounds: 2,
      }),
    );

    const afterGroup = runGroupPhase(initial, 2);
    const seeds = computeTeamStandings(afterGroup);
    const gen = mustOk(generateRound(afterGroup));
    expect(gen.round.matches).toHaveLength(3);
    expect(gen.round.matches.map((m) => [m.stage, m.placementRank])).toEqual([
      ['final', undefined],
      ['third_place', undefined],
      ['placement', 5],
    ]);

    // Every lower seed upsets the higher seed
    const afterPlacements = scoreRound(gen.state, gen.round.roundNumber, 'teamB');
    const ranked = computeTeamStandings(afterPlacements);
    expect(ranked[0]!.playerIds).toEqual(seeds[1]!.playerIds);
    expect(ranked[1]!.playerIds).toEqual(seeds[0]!.playerIds);
    expect(ranked[2]!.playerIds).toEqual(seeds[3]!.playerIds);
    expect(ranked[3]!.playerIds).toEqual(seeds[2]!.playerIds);
    expect(ranked[4]!.playerIds).toEqual(seeds[5]!.playerIds);
    expect(ranked[5]!.playerIds).toEqual(seeds[4]!.playerIds);
    expect(finalsStatus(afterPlacements, null).finalsComplete).toBe(true);
  });

  it('rejects tie scores in knockout matches and progresses semifinals_final -> Final + 3rd Place', () => {
    const initial = mustOk(
      createTournament({
        format: 'americano',
        americanoVariant: 'team',
        finalsEnabled: true,
        finalsMode: 'semifinals_final',
        players: makePlayers(8),
        courtCount: 2,
        scoreMode: 'total',
        targetValue: 12,
        maxRounds: 1,
      }),
    );

    const afterGroup = runGroupPhase(initial, 1);
    const seeds = computeTeamStandings(afterGroup);

    const sfGen = mustOk(generateRound(afterGroup));
    expect(sfGen.round.matches).toHaveLength(2);
    expect(sfGen.round.matches.every((m) => m.stage === 'semifinal')).toBe(true);
    expect(sfGen.round.matches[0]!.teamA).toEqual(seeds[0]!.playerIds);
    expect(sfGen.round.matches[0]!.teamB).toEqual(seeds[3]!.playerIds);
    expect(sfGen.round.matches[1]!.teamA).toEqual(seeds[1]!.playerIds);
    expect(sfGen.round.matches[1]!.teamB).toEqual(seeds[2]!.playerIds);

    // Tie score 6:6 is valid in total-mode group phase, but MUST be rejected in knockout
    const tieRes = applyScore(sfGen.state, sfGen.round.matches[0]!.id, 6, 6);
    expect(tieRes.ok).toBe(false);
    if (!tieRes.ok) {
      expect(tieRes.error.code).toBe('KNOCKOUT_TIE_NOT_ALLOWED');
    }

    // Cannot advance to Final while SF scores are still pending
    expect(generateRound(sfGen.state).ok).toBe(false);

    // Score SF1: #4 upsets #1 (5:7); SF2: #2 beats #3 (8:4)
    let state = mustOk(applyScore(sfGen.state, sfGen.round.matches[0]!.id, 5, 7));
    state = mustOk(applyScore(state, sfGen.round.matches[1]!.id, 8, 4));
    expect(finalsStatus(state, null).canAdvanceKnockout).toBe(true);
    expect(finalsStatus(state, null).nextStage).toBe('final');

    const finalGen = mustOk(generateRound(state));
    expect(finalGen.round.matches).toHaveLength(2);
    const finalMatch = finalGen.round.matches.find((m) => m.stage === 'final')!;
    const thirdMatch = finalGen.round.matches.find((m) => m.stage === 'third_place')!;
    expect(finalMatch.teamA).toEqual(seeds[3]!.playerIds);
    expect(finalMatch.teamB).toEqual(seeds[1]!.playerIds);
    expect(thirdMatch.teamA).toEqual(seeds[0]!.playerIds);
    expect(thirdMatch.teamB).toEqual(seeds[2]!.playerIds);

    // Final: #4 wins (9:3), 3rd Place: #3 beats #1 (4:8)
    state = mustOk(applyScore(finalGen.state, finalMatch.id, 9, 3));
    state = mustOk(applyScore(state, thirdMatch.id, 4, 8));
    expect(finalsStatus(state, null).finalsComplete).toBe(true);

    const ranked = computeTeamStandings(state);
    expect(ranked.map((r) => r.playerIds)).toEqual([
      seeds[3]!.playerIds,
      seeds[1]!.playerIds,
      seeds[2]!.playerIds,
      seeds[0]!.playerIds,
    ]);
  });

  it('progresses quarterfinals_final even with fewer courts than QF matches (unique match IDs)', () => {
    const initial = mustOk(
      createTournament({
        format: 'americano',
        americanoVariant: 'team',
        finalsEnabled: true,
        finalsMode: 'quarterfinals_final',
        players: makePlayers(16),
        courtCount: 2,
        scoreMode: 'target',
        targetValue: 6,
        maxRounds: 1,
      }),
    );

    let state = runGroupPhase(initial, 1);
    const qfGen = mustOk(generateRound(state));
    expect(qfGen.round.matches).toHaveLength(4);
    expect(new Set(qfGen.round.matches.map((m) => m.id)).size).toBe(4);
    expect(qfGen.round.matches.every((m) => m.stage === 'quarterfinal')).toBe(true);

    state = scoreRound(qfGen.state, qfGen.round.roundNumber, 'teamA');
    const sfGen = mustOk(generateRound(state));
    expect(sfGen.round.matches).toHaveLength(2);
    expect(sfGen.round.matches.every((m) => m.stage === 'semifinal')).toBe(true);

    state = scoreRound(sfGen.state, sfGen.round.roundNumber, 'teamA');
    const fGen = mustOk(generateRound(state));
    expect(fGen.round.matches.map((m) => m.stage)).toEqual(['final', 'third_place']);

    state = scoreRound(fGen.state, fGen.round.roundNumber, 'teamA');
    expect(finalsStatus(state, null).finalsComplete).toBe(true);
  });

  it('progresses full round_of_16_final bracket (R16 -> QF -> SF -> Final + 3rd Place)', () => {
    const initial = mustOk(
      createTournament({
        format: 'americano',
        americanoVariant: 'team',
        finalsEnabled: true,
        finalsMode: 'round_of_16_final',
        players: makePlayers(32),
        courtCount: 4,
        scoreMode: 'target',
        targetValue: 6,
        maxRounds: 1,
      }),
    );

    let state = runGroupPhase(initial, 1);
    const r16 = mustOk(generateRound(state));
    expect(r16.round.matches).toHaveLength(8);
    expect(r16.round.matches.every((m) => m.stage === 'round_of_16')).toBe(true);
    expect(new Set(r16.round.matches.map((m) => m.id)).size).toBe(8);

    state = scoreRound(r16.state, r16.round.roundNumber, 'teamA');
    const qf = mustOk(generateRound(state));
    expect(qf.round.matches).toHaveLength(4);
    expect(qf.round.matches.every((m) => m.stage === 'quarterfinal')).toBe(true);

    state = scoreRound(qf.state, qf.round.roundNumber, 'teamA');
    const sf = mustOk(generateRound(state));
    expect(sf.round.matches).toHaveLength(2);
    expect(sf.round.matches.every((m) => m.stage === 'semifinal')).toBe(true);

    state = scoreRound(sf.state, sf.round.roundNumber, 'teamA');
    const fin = mustOk(generateRound(state));
    expect(fin.round.matches.map((m) => m.stage)).toEqual(['final', 'third_place']);

    state = scoreRound(fin.state, fin.round.roundNumber, 'teamA');
    expect(finalsStatus(state, null).finalsComplete).toBe(true);
  });

  it('supports Individual Americano finals with sequential rank-pair seeding (#1+#2 vs #3+#4)', () => {
    const initial = mustOk(
      createTournament({
        format: 'americano',
        americanoVariant: 'individual',
        finalsEnabled: true,
        finalsMode: 'final_only',
        players: makePlayers(8),
        courtCount: 2,
        scoreMode: 'target',
        targetValue: 6,
        maxRounds: 2,
      }),
    );

    const afterGroup = runGroupPhase(initial, 2);
    const groupSeeds = computeStandings(afterGroup);
    const finGen = mustOk(generateRound(afterGroup));
    expect(finGen.round.matches).toHaveLength(1);
    const match = finGen.round.matches[0]!;
    expect(match.stage).toBe('final');
    expect(match.teamA).toEqual([groupSeeds[0]!.playerId, groupSeeds[1]!.playerId]);
    expect(match.teamB).toEqual([groupSeeds[2]!.playerId, groupSeeds[3]!.playerId]);

    // #3+#4 win the final -> they finish top 2 in individual standings
    const afterFinal = mustOk(applyScore(finGen.state, match.id, 4, 6));
    const finalRank = computeStandings(afterFinal);
    expect(new Set([finalRank[0]!.playerId, finalRank[1]!.playerId])).toEqual(
      new Set([groupSeeds[2]!.playerId, groupSeeds[3]!.playerId]),
    );
  });

  it('keeps canRecalculateCurrentRound / recalculateCurrentRound working on an unstarted final round', () => {
    const initial = mustOk(
      createTournament({
        format: 'americano',
        americanoVariant: 'team',
        finalsEnabled: true,
        finalsMode: 'final_only',
        players: makePlayers(8),
        courtCount: 2,
        scoreMode: 'target',
        targetValue: 6,
        maxRounds: 1,
      }),
    );

    const r1 = mustOk(generateRound(initial));
    let state = mustOk(applyScore(r1.state, r1.round.matches[0]!.id, 6, 0));
    state = mustOk(applyScore(state, r1.round.matches[1]!.id, 6, 4));
    const fin = mustOk(generateRound(state));
    expect(canRecalculateCurrentRound(fin.state, null)).toBe(true);

    // Flip round 1 match 0 score so the other team takes Seed 1, then recalculate the unstarted final
    const edited = mustOk(applyScore(fin.state, r1.round.matches[0]!.id, 0, 6));
    const recalc = mustOk(recalculateCurrentRound(edited, null));
    expect(recalc.round.matches).toHaveLength(1);
    expect(recalc.round.matches[0]!.stage).toBe('final');
    expect(recalc.round.matches[0]!.teamA).toEqual(r1.round.matches[0]!.teamB);
  });

  it('computes upcomingAmericanoSchedule for Americano (including byes) and returns [] for Mexicano/completed', () => {
    // 10 players on 2 courts in Individual Americano -> 2 players sit out each round
    const am = mustOk(
      createTournament({
        format: 'americano',
        americanoVariant: 'individual',
        players: makePlayers(10),
        courtCount: 2,
        scoreMode: 'target',
        targetValue: 6,
        maxRounds: 5,
      }),
    );
    const r1 = mustOk(generateRound(am));
    const sched = upcomingAmericanoSchedule(r1.state, 'p1');
    expect(sched.map((item) => item.roundNumber)).toEqual([2, 3, 4, 5]);
    expect(sched.some((item) => !item.bye && item.partnerId !== null && item.opponentIds !== null && item.courtNumber !== null)).toBe(true);

    const completed = mustOk(finishTournament(r1.state));
    expect(upcomingAmericanoSchedule(completed, 'p1')).toEqual([]);

    const mex = mustOk(
      createTournament({
        format: 'mexicano',
        players: makePlayers(8),
        courtCount: 2,
        scoreMode: 'target',
        targetValue: 6,
      }),
    );
    const mr1 = mustOk(generateRound(mex));
    expect(upcomingAmericanoSchedule(mr1.state, 'p1')).toEqual([]);
  });

  it('handles every AmericanoFinalsMode cleanly via createTournament validation', () => {
    for (const mode of AMERICANO_FINALS_MODES as readonly AmericanoFinalsMode[]) {
      const res = createTournament({
        format: 'americano',
        americanoVariant: 'team',
        finalsEnabled: true,
        finalsMode: mode,
        players: makePlayers(8),
        courtCount: 2,
      });
      expect(res.ok).toBe(true);
    }
  });
});

describe('Knockout corrections stay consistent (PR #48 review)', () => {
  function setupSemis() {
    const initial = mustOk(
      createTournament({
        format: 'americano',
        americanoVariant: 'team',
        finalsEnabled: true,
        finalsMode: 'semifinals_final',
        players: makePlayers(8),
        courtCount: 2,
        scoreMode: 'target',
        targetValue: 6,
        maxRounds: 1,
      }),
    );
    let state = runGroupPhase(initial, 1);
    const sf = mustOk(generateRound(state));
    state = scoreRound(sf.state, sf.round.roundNumber, 'teamA');
    const fin = mustOk(generateRound(state));
    return { state: fin.state, sfRound: sf.round.roundNumber, sfMatches: sf.round.matches, finalRound: fin.round.roundNumber, finalMatches: fin.round.matches };
  }

  it('rebuilds the unplayed Final automatically when a past Semifinal winner is flipped', () => {
    const s = setupSemis();
    const sf1 = s.sfMatches[0]!;
    const finalBefore = s.state.matches.find((m) => m.stage === 'final')!;
    expect(finalBefore.teamA).toEqual(sf1.teamA);

    const edited = mustOk(applyScore(s.state, sf1.id, 2, 6));
    const finalAfter = edited.matches.find((m) => m.stage === 'final')!;
    const thirdAfter = edited.matches.find((m) => m.stage === 'third_place')!;
    const sf2 = s.sfMatches[1]!;
    expect([finalAfter.teamA, finalAfter.teamB]).toContainEqual(sf1.teamB);
    expect([finalAfter.teamA, finalAfter.teamB]).not.toContainEqual(sf1.teamA);
    expect([thirdAfter.teamA, thirdAfter.teamB]).toContainEqual(sf1.teamA);
    expect([finalAfter.teamA, finalAfter.teamB]).toContainEqual(sf2.teamA);
    expect(finalAfter.scoreA ?? 0).toBe(0);
    expect(finalsStatus(edited, null).finalsComplete).toBe(false);

    // Score-only correction keeping the same winner leaves the bracket as it is
    const same = mustOk(applyScore(s.state, sf1.id, 6, 3));
    expect(same.matches.find((m) => m.stage === 'final')!.teamA).toEqual(finalBefore.teamA);
    expect(same.matches.find((m) => m.stage === 'final')!.teamB).toEqual(finalBefore.teamB);
  });

  it('rejects flipping a past Semifinal winner after the Final has scores, but allows score-only edits', () => {
    const s = setupSemis();
    let played = s.state;
    for (const m of s.finalMatches) {
      played = mustOk(applyScore(played, m.id, 6, 2));
    }
    expect(finalsStatus(played, null).finalsComplete).toBe(true);
    const standingsBefore = computeTeamStandings(played).map((r) => r.playerId);

    const flip = applyScore(played, s.sfMatches[0]!.id, 2, 6);
    expect(flip.ok).toBe(false);
    if (!flip.ok) expect(flip.error.code).toBe('KNOCKOUT_DOWNSTREAM_STARTED');

    const sameWinner = mustOk(applyScore(played, s.sfMatches[0]!.id, 6, 1));
    expect(sameWinner.matches.find((m) => m.id === s.sfMatches[0]!.id)!.scoreB).toBe(1);
    expect(computeTeamStandings(sameWinner).map((r) => r.playerId)).toEqual(standingsBefore);
    expect(finalsStatus(sameWinner, null).finalsComplete).toBe(true);
  });

  it('keeps standings consistent when the final stage itself is corrected', () => {
    const s = setupSemis();
    let played = s.state;
    for (const m of s.finalMatches) {
      played = mustOk(applyScore(played, m.id, 6, 2));
    }
    const finalMatch = played.matches.find((m) => m.stage === 'final')!;
    const corrected = mustOk(applyScore(played, finalMatch.id, 2, 6));
    const ranked = computeTeamStandings(corrected);
    const key = (team: [string, string]) => (team[0] < team[1] ? team[0] + '|' + team[1] : team[1] + '|' + team[0]);
    expect(ranked[0]!.playerId).toBe(key(finalMatch.teamB));
    expect(ranked[1]!.playerId).toBe(key(finalMatch.teamA));
    expect(finalsStatus(corrected, null).finalsComplete).toBe(true);
  });

  it('rejects resetting a decided past knockout match or a completed final stage to 0:0', () => {
    const s = setupSemis();
    const resetPast = applyScore(s.state, s.sfMatches[0]!.id, 0, 0);
    expect(resetPast.ok).toBe(false);
    if (!resetPast.ok) expect(resetPast.error.code).toBe('KNOCKOUT_RESET_NOT_ALLOWED');

    // Active current knockout round: clearing back to 0:0 stays allowed
    const sfMatch = s.state.matches.find((m) => m.stage === 'final')!;
    const clearedActive = applyScore(s.state, sfMatch.id, 0, 0);
    expect(clearedActive.ok).toBe(true);

    let played = s.state;
    for (const m of s.finalMatches) {
      played = mustOk(applyScore(played, m.id, 6, 2));
    }
    const resetFinal = applyScore(played, s.finalMatches[0]!.id, 0, 0);
    expect(resetFinal.ok).toBe(false);
    if (!resetFinal.ok) expect(resetFinal.error.code).toBe('KNOCKOUT_RESET_NOT_ALLOWED');
  });
});

describe('Group-phase corrections before an unplayed first final round', () => {
  it('rebuilds the unplayed first final round after editing Group Round 1 of a 3-round group phase', () => {
    const initial = mustOk(
      createTournament({
        format: 'americano',
        americanoVariant: 'team',
        finalsEnabled: true,
        finalsMode: 'semifinals_final',
        players: makePlayers(8),
        courtCount: 2,
        scoreMode: 'target',
        targetValue: 6,
        maxRounds: 3,
      }),
    );
    let state = initial;
    const groupRounds: Match[][] = [];
    for (let r = 1; r <= 3; r += 1) {
      const gen = mustOk(generateRound(state));
      state = gen.state;
      groupRounds.push(gen.round.matches);
      for (const [idx, match] of gen.round.matches.entries()) {
        state = mustOk(applyScore(state, match.id, 6, Math.min(4, idx + r - 1)));
      }
    }
    const sf = mustOk(generateRound(state));
    state = sf.state;
    expect(sf.round.matches.every((m) => m.stage === 'semifinal')).toBe(true);
    const seedsBefore = computeTeamStandings(state).map((row) => row.playerId);
    const sfBefore = sf.round.matches.map((m) => [m.teamA, m.teamB]);

    // Flip every Group Round 1 result so the group standings change.
    const round1 = groupRounds[0]!;
    for (const match of round1) {
      const current = state.matches.find((m) => m.id === match.id)!;
      state = mustOk(applyScore(state, match.id, current.scoreB ?? 0, current.scoreA ?? 0));
    }
    const seedsAfter = computeTeamStandings(state).map((row) => row.playerId);
    expect(seedsAfter).not.toEqual(seedsBefore);

    const sfAfter = state.matches.filter((m) => m.roundNumber === sf.round.roundNumber);
    expect(sfAfter).toHaveLength(2);
    expect(sfAfter.every((m) => m.stage === 'semifinal' && (m.scoreA ?? 0) === 0 && (m.scoreB ?? 0) === 0)).toBe(true);
    expect(sfAfter.map((m) => [m.teamA, m.teamB])).not.toEqual(sfBefore);

    // The rebuilt semifinals must match the new group seeds: #1 vs #4 and #2 vs #3.
    const rows = computeTeamStandings(state);
    const keyOf = (team: [string, string]) => (team[0] < team[1] ? team[0] + '|' + team[1] : team[1] + '|' + team[0]);
    const pairs = sfAfter.map((m) => [keyOf(m.teamA), keyOf(m.teamB)].sort().join(' vs ')).sort();
    const expected = [
      [rows[0]!.playerId, rows[3]!.playerId].sort().join(' vs '),
      [rows[1]!.playerId, rows[2]!.playerId].sort().join(' vs '),
    ].sort();
    expect(pairs).toEqual(expected);

    // Later group rounds keep their played scores.
    for (const round of groupRounds.slice(1)) {
      for (const match of round) {
        const stored = state.matches.find((m) => m.id === match.id)!;
        expect(stored.scoreA).toBe(match.id === round[0]!.id ? 6 : 6);
        expect((stored.scoreA ?? 0) + (stored.scoreB ?? 0)).toBeGreaterThan(0);
      }
    }
  });

  it('does not rebuild a later knockout round that already has scores after a group-phase edit', () => {
    const initial = mustOk(
      createTournament({
        format: 'americano',
        americanoVariant: 'team',
        finalsEnabled: true,
        finalsMode: 'semifinals_final',
        players: makePlayers(8),
        courtCount: 2,
        scoreMode: 'target',
        targetValue: 6,
        maxRounds: 3,
      }),
    );
    let state = runGroupPhase(initial, 3);
    const sf = mustOk(generateRound(state));
    state = scoreRound(sf.state, sf.round.roundNumber, 'teamA');
    const fin = mustOk(generateRound(state));
    state = fin.state;
    const before = state.matches.filter((m) => m.stage !== undefined);
    const round1 = state.matches.filter((m) => m.roundNumber === 1 && m.stage === undefined);
    for (const match of round1) {
      state = mustOk(applyScore(state, match.id, match.scoreB ?? 0, match.scoreA ?? 0));
    }
    expect(state.matches.filter((m) => m.stage !== undefined)).toEqual(before);
  });

  it('runs round_of_32_final with 32 teams through R32 -> R16 -> QF -> SF -> Final + 3rd place', () => {
    const initial = mustOk(
      createTournament({
        format: 'americano',
        americanoVariant: 'team',
        finalsEnabled: true,
        finalsMode: 'round_of_32_final',
        players: makePlayers(64),
        courtCount: 8,
        scoreMode: 'target',
        targetValue: 6,
        maxRounds: 1,
      }),
    );

    const afterGroup = runGroupPhase(initial, 1);
    const seeds = computeTeamStandings(afterGroup);
    expect(seeds).toHaveLength(32);
    expect(finalsStatus(afterGroup, null).nextStage).toBe('round_of_32');

    // Round of 32: 16 matches, #1 vs #32 in match 0
    const r32 = mustOk(generateRound(afterGroup));
    expect(r32.round.matches).toHaveLength(16);
    expect(r32.round.matches.every((m) => m.stage === 'round_of_32')).toBe(true);
    expect(r32.round.matches[0]!.teamA).toEqual(seeds[0]!.playerIds);
    expect(r32.round.matches[0]!.teamB).toEqual(seeds[31]!.playerIds);

    let st = r32.state;
    for (const m of r32.round.matches) st = mustOk(applyScore(st, m.id, 6, 2));

    // Round of 16: 8 matches
    const r16 = mustOk(generateRound(st));
    expect(r16.round.matches).toHaveLength(8);
    expect(r16.round.matches.every((m) => m.stage === 'round_of_16')).toBe(true);
    st = r16.state;
    for (const m of r16.round.matches) st = mustOk(applyScore(st, m.id, 6, 3));

    // Quarterfinals: 4 matches
    const qf = mustOk(generateRound(st));
    expect(qf.round.matches).toHaveLength(4);
    expect(qf.round.matches.every((m) => m.stage === 'quarterfinal')).toBe(true);
    st = qf.state;
    for (const m of qf.round.matches) st = mustOk(applyScore(st, m.id, 6, 4));

    // Semifinals: 2 matches
    const sf = mustOk(generateRound(st));
    expect(sf.round.matches).toHaveLength(2);
    expect(sf.round.matches.every((m) => m.stage === 'semifinal')).toBe(true);
    st = sf.state;
    for (const m of sf.round.matches) st = mustOk(applyScore(st, m.id, 6, 1));

    // Final + 3rd place: #1 vs #2 in Final
    const fin = mustOk(generateRound(st));
    expect(fin.round.matches).toHaveLength(2);
    const finalMatch = fin.round.matches.find((m) => m.stage === 'final')!;
    const thirdMatch = fin.round.matches.find((m) => m.stage === 'third_place')!;
    expect(finalMatch.teamA).toEqual(seeds[0]!.playerIds);
    expect(finalMatch.teamB).toEqual(seeds[1]!.playerIds);
    st = mustOk(applyScore(fin.state, finalMatch.id, 6, 4));
    st = mustOk(applyScore(st, thirdMatch.id, 6, 5));

    expect(finalsStatus(st, null).finalsComplete).toBe(true);
    const ranked = computeTeamStandings(st);
    expect(ranked[0]!.playerIds).toEqual(seeds[0]!.playerIds);
    expect(ranked[1]!.playerIds).toEqual(seeds[1]!.playerIds);
  });

  it('supports independent per-group finals config (enabled, disabled, different modes) and legacy fallback', () => {
    const players = [
      ...Array.from({ length: 8 }, (_, i) => ({ id: `ga-${i + 1}`, name: `A${i + 1}`, groupId: 'gA' })),
      ...Array.from({ length: 4 }, (_, i) => ({ id: `gb-${i + 1}`, name: `B${i + 1}`, groupId: 'gB' })),
      ...Array.from({ length: 4 }, (_, i) => ({ id: `gc-${i + 1}`, name: `C${i + 1}`, groupId: 'gC' })),
    ];
    let st = mustOk(
      createTournament({
        format: 'americano',
        americanoVariant: 'team',
        finalsEnabled: false,
        finalsMode: 'final_only',
        groupFinals: {
          gA: { enabled: true, mode: 'semifinals_final' },
          gB: { enabled: false, mode: 'final_only' },
          gC: { enabled: true, mode: 'final_only' },
        },
        groups: [
          { id: 'gA', name: 'Group A' },
          { id: 'gB', name: 'Group B' },
          { id: 'gC', name: 'Group C' },
        ],
        players,
        courtCount: 4,
        scoreMode: 'target',
        targetValue: 6,
        maxRounds: 1,
      }),
    );

    expect(resolveGroupFinalsConfig(st, 'gA')).toEqual({ enabled: true, mode: 'semifinals_final' });
    expect(resolveGroupFinalsConfig(st, 'gB')).toEqual({ enabled: false, mode: 'final_only' });
    expect(resolveGroupFinalsConfig(st, 'gC')).toEqual({ enabled: true, mode: 'final_only' });

    // Play 1 group round in each group
    for (const gid of ['gA', 'gB', 'gC']) {
      const gen = mustOk(generateRound(st, { groupId: gid }));
      st = gen.state;
      for (const m of gen.round.matches) st = mustOk(applyScore(st, m.id, 6, 3));
    }

    // Group A advances to Semifinals; Group C advances to Final; Group B stops at maxRounds=1
    expect(finalsStatus(st, 'gA').canAdvanceToFinals).toBe(true);
    expect(finalsStatus(st, 'gA').nextStage).toBe('semifinal');
    expect(finalsStatus(st, 'gB').enabled).toBe(false);
    expect(finalsStatus(st, 'gB').canAdvanceToFinals).toBe(false);
    expect(finalsStatus(st, 'gC').canAdvanceToFinals).toBe(true);
    expect(finalsStatus(st, 'gC').nextStage).toBe('final');

    const gAFin = mustOk(generateRound(st, { groupId: 'gA' }));
    expect(gAFin.round.matches).toHaveLength(2);
    expect(gAFin.round.matches.every((m) => m.stage === 'semifinal')).toBe(true);
    st = gAFin.state;

    const gBNext = generateRound(st, { groupId: 'gB' });
    expect(gBNext.ok).toBe(false);

    const gCFin = mustOk(generateRound(st, { groupId: 'gC' }));
    expect(gCFin.round.matches).toHaveLength(1);
    expect(gCFin.round.matches[0]!.stage).toBe('final');

    // Merge gB and gC -> orphaned gC key removed cleanly
    const merged = mustOk(mergeGroups(st, ['gB', 'gC'], 'B+C'));
    expect(merged.config.groupFinals?.gC).toBeUndefined();
    expect(merged.config.groupFinals?.gA).toEqual({ enabled: true, mode: 'semifinals_final' });
  });
});
