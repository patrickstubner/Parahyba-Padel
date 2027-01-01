import { describe, expect, it } from '@rstest/core';
import {
  applyScore,
  currentHolderOf,
  generateAllGroupRounds,
  generateRound,
  movePlayerToGroup,
  personOf,
  replacedRecordOf,
  finalsStatus,
  computeTeamStandings,
  substitutePlayer,
  substitutionCandidates,
  upcomingAmericanoSchedule,
} from '../../../src/engine/index.ts';
import type { TournamentState } from '../../../src/engine/types.ts';
import { makePlayers, mustCreate, scoreRound } from './helpers.ts';

function ids(match: { teamA: [string, string]; teamB: [string, string] }): string[] {
  return [...match.teamA, ...match.teamB];
}

function next(state: TournamentState, groupId?: string): TournamentState {
  const gen = generateRound(state, groupId ? { groupId } : {});
  if (!gen.ok) throw new Error(gen.error.message);
  return gen.value.state;
}

function mustSub(state: TournamentState, injured: string, replacement: Parameters<typeof substitutePlayer>[2], overrideRest = false) {
  const result = substitutePlayer(state, injured, replacement, { allowMultiGroupRestOverride: overrideRest });
  if (!result.ok) throw new Error(result.error.code + ': ' + result.error.message);
  return result.value;
}


/** Finishes every unfinished match of the person behind `playerId` (so a substitution cannot put them on two courts). */
function finishMatchesOf(state: TournamentState, playerId: string): TournamentState {
  let next = state;
  const person = personOf(playerId);
  for (const m of next.matches.filter((m) => ids(m).some((id) => personOf(id) === person) && m.status !== 'done' && m.voided !== true)) {
    const scored = applyScore(next, m.id, 4, 2);
    if (!scored.ok) throw new Error(scored.error.message);
    next = scored.value;
  }
  return next;
}

function mustSubReady(state: TournamentState, injured: string, substituteId: string, source: 'other_team' | 'eliminated' = 'other_team') {
  return mustSub(finishMatchesOf(state, substituteId), injured, { kind: source, playerId: substituteId }, true);
}

function duplicatePersonMatches(state: TournamentState): string[] {
  return state.matches
    .filter((m) => {
      const persons = ids(m).map(personOf);
      return new Set(persons).size !== persons.length;
    })
    .map((m) => m.id);
}

describe('substitution regression: distinct walk-ins', () => {
  it('gives distinct walk-in substitutes distinct person ids', () => {
    const created = mustCreate({ format: 'americano', americanoVariant: 'individual', courtCount: 2, players: makePlayers(8) });
    const gen = generateRound(created);
    if (!gen.ok) throw new Error(gen.error.message);
    const first = mustSub(gen.value.state, 'p1', { kind: 'walk_in', name: 'WalkA' });
    const second = mustSub(first.state, 'p5', { kind: 'walk_in', name: 'WalkB' });
    expect(personOf(first.substitutePlayerId)).not.toBe(personOf(second.substitutePlayerId));
    // WalkB can later substitute WalkA (they are different people).
    const third = substitutePlayer(second.state, first.substitutePlayerId, { kind: 'other_team', playerId: second.substitutePlayerId });
    // Same open group: individual substitution by an active player of the same group is rejected as a conflict,
    // never as a self-substitution.
    if (!third.ok) expect(third.error.message).not.toContain('themselves');
    const candidates = substitutionCandidates(second.state, first.substitutePlayerId);
    expect(candidates.some((c) => personOf(c.playerId) === personOf(second.substitutePlayerId)) || !third.ok).toBe(true);
  });

  it('lets a walk-in substitute another walk-in across groups', () => {
    const created = mustCreate({
      format: 'americano',
      americanoVariant: 'individual',
      courtCount: 4,
      groups: [
        { id: 'gA', name: 'A' },
        { id: 'gB', name: 'B' },
      ],
      players: [...makePlayers(8, 'gA', 'a'), ...makePlayers(8, 'gB', 'b')],
    });
    const all = generateAllGroupRounds(created);
    if (!all.ok) throw new Error(all.error.message);
    const first = mustSub(all.value.state, 'a1', { kind: 'walk_in', name: 'WalkA' });
    const second = mustSub(first.state, 'b1', { kind: 'walk_in', name: 'WalkB' });
    expect(personOf(first.substitutePlayerId)).not.toBe(personOf(second.substitutePlayerId));
    const candidates = substitutionCandidates(second.state, first.substitutePlayerId);
    expect(candidates.some((c) => c.playerId === second.substitutePlayerId)).toBe(true);
    const third = mustSubReady(second.state, first.substitutePlayerId, second.substitutePlayerId);
    expect(personOf(third.substitutePlayerId)).toBe(personOf(second.substitutePlayerId));
  });
});

describe('substitution regression: chained substitutions stay bounded', () => {
  it('handles 12 chained substitutions on the same Team Americano slot', () => {
    const created = mustCreate({ format: 'americano', americanoVariant: 'team', courtCount: 2, players: makePlayers(8) });
    const gen = generateRound(created);
    if (!gen.ok) throw new Error(gen.error.message);
    let state = scoreRound(gen.value.state);
    state = next(state);
    const target = state.matches.find((m) => m.roundNumber === 2)!;
    const injured = target.teamA[0];
    const partner = target.teamA[1];
    const before = computeTeamStandings(state).find((row) => row.playerIds.includes(injured))!;
    const start = Date.now();
    let holder = injured;
    const chain = [injured];
    for (let i = 1; i <= 12; i += 1) {
      const sub = mustSub(state, holder, { kind: 'walk_in', name: 'Chain ' + i });
      state = sub.state;
      expect(sub.substitutePlayerId.length).toBeLessThan(40);
      expect(replacedRecordOf(state, sub.substitutePlayerId)).toBe(holder);
      holder = sub.substitutePlayerId;
      chain.push(holder);
    }
    expect(Date.now() - start).toBeLessThan(2000);
    for (const id of chain) {
      expect(currentHolderOf(state, id)).toBe(holder);
    }
    const persons = new Set(chain.slice(1).map(personOf));
    expect(persons.size).toBe(12);
    const team = computeTeamStandings(state).find((row) => row.playerIds.includes(partner))!;
    expect(team.playerIds).toContain(holder);
    expect(team.points).toBe(before.points);
    expect(team.played).toBe(before.played);
    for (const m of state.matches.filter((x) => x.roundNumber === 2)) {
      expect(ids(m)).not.toContain(injured);
    }
    expect(state.matches.filter((m) => m.roundNumber === 2).some((m) => ids(m).includes(holder))).toBe(true);
  });
});

describe('substitution regression: same person never twice in one match', () => {
  it('Repro A: open Team Americano never pairs a player against their own alias', () => {
    const created = mustCreate({ format: 'americano', americanoVariant: 'team', courtCount: 2, players: makePlayers(8) });
    const gen = generateRound(created);
    if (!gen.ok) throw new Error(gen.error.message);
    let state = gen.value.state;
    const sub = mustSub(state, 'p1', { kind: 'other_team', playerId: 'p5' });
    expect(sub.overlapWarning).toBe(true);
    state = sub.state;
    for (let round = 1; round <= 6; round += 1) {
      expect(duplicatePersonMatches(state)).toEqual([]);
      for (const m of state.matches.filter((x) => x.roundNumber === round && x.voided !== true)) {
        const r = applyScore(state, m.id, 4, 2);
        if (!r.ok) throw new Error(r.error.message);
        state = r.value;
      }
      const gen2 = generateRound(state);
      if (!gen2.ok) break;
      state = gen2.value.state;
    }
    expect(duplicatePersonMatches(state)).toEqual([]);
    for (const pid of state.players.filter((p) => p.active).map((p) => p.id)) {
      for (const item of upcomingAmericanoSchedule(state, pid)) {
        if (item.bye || !item.opponentIds || !item.partnerId) continue;
        const persons = [pid, item.partnerId, ...item.opponentIds].map(personOf);
        expect(new Set(persons).size).toBe(persons.length);
      }
    }
  });

  function groupedIndividual(): TournamentState {
    const created = mustCreate({
      format: 'americano',
      americanoVariant: 'individual',
      courtCount: 4,
      groups: [
        { id: 'gA', name: 'A' },
        { id: 'gB', name: 'B' },
      ],
      players: [...makePlayers(8, 'gA', 'a'), ...makePlayers(8, 'gB', 'b')],
    });
    const all = generateAllGroupRounds(created);
    if (!all.ok) throw new Error(all.error.message);
    return all.value.state;
  }

  it('Repro B: rejects moving a person into a group where their alias is active, and vice versa', () => {
    const state = groupedIndividual();
    const sub = mustSubReady(state, 'a1', 'b1');
    const moveOriginal = movePlayerToGroup(sub.state, 'b1', 'gA');
    expect(moveOriginal.ok).toBe(false);
    if (!moveOriginal.ok) expect(moveOriginal.error.code).toBe('GROUP_MOVE_INVALID');
    const moveAlias = movePlayerToGroup(sub.state, sub.substitutePlayerId, 'gB');
    expect(moveAlias.ok).toBe(false);
    if (!moveAlias.ok) expect(moveAlias.error.code).toBe('GROUP_MOVE_INVALID');
  });

  it('rejects substituting with a person who is already active in the same individual group', () => {
    const state = groupedIndividual();
    const sub = mustSubReady(state, 'a1', 'b1');
    // The alias of b1 is active in gA, so b1 (same person) cannot also replace a2 in gA.
    const again = substitutePlayer(sub.state, 'a2', { kind: 'other_team', playerId: 'b1' });
    expect(again.ok).toBe(false);
    if (!again.ok) expect(again.error.code).toBe('SUBSTITUTION_CONFLICT');
  });

  it('rejects moving a Team Americano pair when one partner is the same person as an active player in the target', () => {
    const created = mustCreate({
      format: 'americano',
      americanoVariant: 'team',
      courtCount: 4,
      groups: [
        { id: 'gA', name: 'A' },
        { id: 'gB', name: 'B' },
      ],
      players: [...makePlayers(8, 'gA', 'a'), ...makePlayers(8, 'gB', 'b')],
    });
    const all = generateAllGroupRounds(created);
    if (!all.ok) throw new Error(all.error.message);
    const sub = mustSubReady(all.value.state, 'a1', 'b3');
    const moved = movePlayerToGroup(sub.state, 'b3', 'gA');
    expect(moved.ok).toBe(false);
    if (!moved.ok) expect(moved.error.code).toBe('GROUP_MOVE_INVALID');
  });
});

describe('substitution regression: final_only knockout', () => {
  function teamFinalOnly(count: number): TournamentState {
    const created = mustCreate({
      format: 'americano',
      americanoVariant: 'team',
      courtCount: 4,
      players: makePlayers(count),
      finalsEnabled: true,
      finalsMode: 'final_only',
    });
    const gen = generateRound(created);
    if (!gen.ok) throw new Error(gen.error.message);
    return gen.value.state;
  }

  /** Plays group rounds, scoring so that the teams containing the given persons rank highest. */
  function playGroupPhase(state: TournamentState, favoured: string[]): TournamentState {
    for (let guard = 0; guard < 30; guard += 1) {
      const status = finalsStatus(state, null);
      if (status.canAdvanceToFinals || status.inFinals) return state;
      const round = state.groupRounds[''] ?? 0;
      for (const m of state.matches.filter((x) => x.roundNumber === round && x.stage === undefined)) {
        const aFav = m.teamA.some((id) => favoured.includes(personOf(id)));
        const bFav = m.teamB.some((id) => favoured.includes(personOf(id)));
        const [sa, sb] = aFav && !bFav ? [6, 0] : bFav && !aFav ? [0, 6] : [4, 2];
        const r = applyScore(state, m.id, sa, sb);
        if (!r.ok) throw new Error(r.error.message);
        state = r.value;
      }
      state = next(state);
    }
    throw new Error('group phase did not finish');
  }

  it('final_only: replaces the lower finalist with the next-ranked team when both finalists share a person', () => {
    let state = teamFinalOnly(8);
    const sub = mustSub(state, 'p1', { kind: 'other_team', playerId: 'p5' });
    state = playGroupPhase(sub.state, ['p5']);
    if (!state.matches.some((m) => m.stage === 'final')) state = next(state);
    const standings = computeTeamStandings(state);
    const top = standings.slice(0, 2).flatMap((r) => r.playerIds).map(personOf);
    expect(top.filter((p) => p === 'p5').length).toBe(2);
    const final = state.matches.find((m) => m.stage === 'final')!;
    expect(final).toBeDefined();
    const persons = ids(final).map(personOf);
    expect(new Set(persons).size).toBe(persons.length);
    const first = standings[0]!.playerIds;
    expect([...final.teamA, ...final.teamB].some((id) => first.includes(id))).toBe(true);
    const third = standings[2]!.playerIds;
    for (const id of third) expect(ids(final)).toContain(id);
  });

  it('final_only: rejects cleanly when no alternative team exists', () => {
    let state = scoreRound(teamFinalOnly(4));
    const sub = mustSub(state, 'p1', { kind: 'other_team', playerId: 'p3' });
    state = playGroupPhase(sub.state, []);
    expect(finalsStatus(state, null).canAdvanceToFinals).toBe(true);
    const gen = generateRound(state);
    expect(gen.ok).toBe(false);
    if (!gen.ok) expect(gen.error.code).toBe('SUBSTITUTION_CONFLICT');
    expect(state.matches.some((m) => m.stage === 'final')).toBe(false);
  });
});

describe('substitution regression: semifinals_final final round', () => {
  it('rejects the final round when both semifinal winners share a person instead of swapping in a semifinal loser', () => {
    const created = mustCreate({
      format: 'americano',
      americanoVariant: 'team',
      courtCount: 4,
      players: makePlayers(8),
      finalsEnabled: true,
      finalsMode: 'semifinals_final',
    });
    const gen0 = generateRound(created);
    if (!gen0.ok) throw new Error(gen0.error.message);
    let state = mustSub(gen0.value.state, 'p1', { kind: 'other_team', playerId: 'p5' }).state;
    for (let guard = 0; guard < 30; guard += 1) {
      const status = finalsStatus(state, null);
      if (status.inFinals) break;
      const round = state.groupRounds[''] ?? 0;
      for (const m of state.matches.filter((x) => x.roundNumber === round && x.stage === undefined)) {
        const aFav = m.teamA.some((id) => personOf(id) === 'p5');
        const bFav = m.teamB.some((id) => personOf(id) === 'p5');
        const [sa, sb] = aFav && !bFav ? [6, 0] : bFav && !aFav ? [0, 6] : [4, 2];
        const r = applyScore(state, m.id, sa, sb);
        if (!r.ok) throw new Error(r.error.message);
        state = r.value;
      }
      state = next(state);
    }
    if (!state.matches.some((m) => m.stage === 'semifinal')) state = next(state);
    const semis = state.matches.filter((m) => m.stage === 'semifinal');
    expect(semis).toHaveLength(2);
    // Each semifinal contains one team with p5; make that team win.
    for (const m of semis) {
      const aHas = m.teamA.some((id) => personOf(id) === 'p5');
      const r = applyScore(state, m.id, aHas ? 4 : 2, aHas ? 2 : 4);
      if (!r.ok) throw new Error(r.error.message);
      state = r.value;
    }
    const winners = semis.map((m) => (m.teamA.some((id) => personOf(id) === 'p5') ? m.teamA : m.teamB));
    expect(winners.every((team) => team.some((id) => personOf(id) === 'p5'))).toBe(true);
    const gen = generateRound(state);
    expect(gen.ok).toBe(false);
    if (!gen.ok) expect(gen.error.code).toBe('SUBSTITUTION_CONFLICT');
    expect(state.matches.some((m) => m.stage === 'final' || m.stage === 'third_place')).toBe(false);
  });
});
