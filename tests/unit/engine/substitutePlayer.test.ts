import { describe, expect, it } from '@rstest/core';
import {
  applyScore,
  computeStandings,
  computeTeamStandings,
  finalsStatus,
  generateAllGroupRounds,
  generateRound,
  personOf,
  substitutePlayer,
  substitutionCandidates,
  upcomingAmericanoSchedule,
  movePlayerToGroup,
  voidMatch,
} from '../../../src/engine/index.ts';
import type { TournamentState } from '../../../src/engine/types.ts';
import { makePlayers, mustCreate, scoreRound } from './helpers.ts';

function open(variant: 'team' | 'individual' | 'mixed', count = 8, extra: Record<string, unknown> = {}): TournamentState {
  const created = mustCreate({ format: 'americano', americanoVariant: variant, courtCount: 2, players: makePlayers(count), ...extra });
  const gen = generateRound(created);
  if (!gen.ok) throw new Error(gen.error.message);
  return gen.value.state;
}

function mexicano(count = 8): TournamentState {
  const created = mustCreate({ format: 'mexicano', courtCount: 2, players: makePlayers(count) });
  const gen = generateRound(created);
  if (!gen.ok) throw new Error(gen.error.message);
  return gen.value.state;
}

function next(state: TournamentState): TournamentState {
  const gen = generateRound(state);
  if (!gen.ok) throw new Error(gen.error.message);
  return gen.value.state;
}

function ids(match: { teamA: [string, string]; teamB: [string, string] }): string[] {
  return [...match.teamA, ...match.teamB];
}

function unplayed(state: TournamentState): typeof state.matches {
  return state.matches.filter((m) => m.voided !== true && (m.scoreA ?? 0) === 0 && (m.scoreB ?? 0) === 0);
}

function mustSub(state: TournamentState, injured: string, replacement: Parameters<typeof substitutePlayer>[2]) {
  const result = substitutePlayer(state, injured, replacement);
  if (!result.ok) throw new Error(result.error.code + ': ' + result.error.message);
  return result.value;
}

describe('injury substitution: walk-in', () => {
  for (const variant of ['individual', 'mixed', 'team'] as const) {
    it('replaces the injured player in unplayed matches and keeps scored matches (' + variant + ')', () => {
      let state = scoreRound(open(variant));
      state = next(state);
      const scoredBefore = state.matches.filter((m) => m.roundNumber === 1).map((m) => JSON.stringify(m));
      const target = unplayed(state)[0]!;
      const injured = target.teamA[0];
      const sub = mustSub(state, injured, { kind: 'walk_in', name: 'Walk In' });
      expect(sub.replacedMatchIds.length).toBeGreaterThan(0);
      expect(state.matches.filter((m) => m.roundNumber === 1).map((m) => JSON.stringify(m))).toEqual(scoredBefore);
      for (const match of unplayed(sub.state)) {
        expect(ids(match)).not.toContain(injured);
      }
      expect(unplayed(sub.state).some((m) => ids(m).includes(sub.substitutePlayerId))).toBe(true);
      const injuredRecord = sub.state.players.find((p) => p.id === injured)!;
      expect(injuredRecord.active).toBe(false);
      const subRecord = sub.state.players.find((p) => p.id === sub.substitutePlayerId)!;
      expect(subRecord.active).toBe(true);
      expect(subRecord.name).toBe('Walk In');
      // Future rounds include the substitute and never the injured player.
      const scored = scoreRound(sub.state);
      const later = next(scored);
      const round3 = later.matches.filter((m) => m.roundNumber === 3);
      expect(round3.some((m) => ids(m).includes(injured))).toBe(false);
    });
  }

  it('works in Mexicano and future Mexicano rounds pair the substitute', () => {
    let state = scoreRound(mexicano());
    if (!finalsStatus(state, null).inFinals) state = next(state);
    const injured = unplayed(state)[0]!.teamB[1];
    const sub = mustSub(state, injured, { kind: 'walk_in', name: 'Nova' });
    for (const match of unplayed(sub.state)) expect(ids(match)).not.toContain(injured);
    const later = next(scoreRound(sub.state));
    const current = later.matches.filter((m) => m.roundNumber === 3);
    expect(current.some((m) => ids(m).includes(injured))).toBe(false);
    const standings = computeStandings(later);
    expect(standings.some((row) => row.playerId === injured)).toBe(false);
    const row = standings.find((r) => r.playerId === sub.substitutePlayerId);
    expect(row?.name).toBe('Nova');
  });

  it('keeps voided matches unchanged', () => {
    let state = open('individual');
    const first = state.matches[0]!;
    const voided = voidMatch(state, first.id);
    if (!voided.ok) throw new Error('void');
    state = voided.value;
    const injured = first.teamA[0];
    const before = JSON.stringify(state.matches.find((m) => m.id === first.id));
    const sub = mustSub(state, injured, { kind: 'walk_in', name: 'Sub' });
    expect(JSON.stringify(sub.state.matches.find((m) => m.id === first.id))).toBe(before);
  });

  it('inherits the mixed pool of the injured player and allows choosing one', () => {
    const state = open('mixed');
    const injured = state.matches[0]!.teamA[0];
    const inherited = mustSub(state, injured, { kind: 'walk_in', name: 'Mix' });
    expect(inherited.state.mixedPools[inherited.substitutePlayerId]).toBe(state.mixedPools[injured]);
    const chosen = mustSub(state, injured, { kind: 'walk_in', name: 'Mix', mixedPool: 'B' });
    expect(chosen.state.mixedPools[chosen.substitutePlayerId]).toBe('B');
  });
});

describe('injury substitution: Team Americano continuity', () => {
  it('keeps the fixed team slot and its earlier points', () => {
    let state = scoreRound(open('team'));
    if (!finalsStatus(state, null).inFinals) state = next(state);
    const before = computeTeamStandings(state);
    const target = unplayed(state)[0]!;
    const injured = target.teamA[0];
    const partner = target.teamA[1];
    const teamBefore = before.find((row) => row.playerIds.includes(injured))!;
    const sub = mustSub(state, injured, { kind: 'walk_in', name: 'Reserve' });
    const after = computeTeamStandings(sub.state);
    expect(after.length).toBe(before.length);
    const teamAfter = after.find((row) => row.playerIds.includes(partner))!;
    expect(teamAfter.playerIds).toContain(sub.substitutePlayerId);
    expect(teamAfter.points).toBe(teamBefore.points);
    expect(teamAfter.played).toBe(teamBefore.played);
    expect(teamAfter.name).toContain('Reserve');
    expect(after.map((r) => r.points).sort()).toEqual(before.map((r) => r.points).sort());
  });

  it('keeps points through a chain of two substitutions', () => {
    let state = scoreRound(open('team'));
    if (!finalsStatus(state, null).inFinals) state = next(state);
    const target = unplayed(state)[0]!;
    const injured = target.teamA[0];
    const partner = target.teamA[1];
    const points = computeTeamStandings(state).find((row) => row.playerIds.includes(injured))!.points;
    const first = mustSub(state, injured, { kind: 'walk_in', name: 'Sub One' });
    const second = mustSub(first.state, first.substitutePlayerId, { kind: 'walk_in', name: 'Sub Two' });
    const team = computeTeamStandings(second.state).find((row) => row.playerIds.includes(partner))!;
    expect(team.points).toBe(points);
    expect(team.playerIds).toContain(second.substitutePlayerId);
    for (const match of unplayed(second.state)) {
      expect(ids(match)).not.toContain(first.substitutePlayerId);
    }
  });
});

describe('injury substitution: eliminated and other-team sources', () => {
  function groupedTeams(): TournamentState {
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
    return all.value.state;
  }

  it('lets an active player from another team substitute with an alias and keeps their own team', () => {
    const state = groupedTeams();
    const injured = 'a1';
    const candidates = substitutionCandidates(state, injured);
    const other = candidates.find((c) => c.source === 'other_team' && c.playerId === 'a3');
    expect(other).toBeDefined();
    expect(candidates.some((c) => c.playerId === 'a2')).toBe(false); // partner excluded
    // a3 still has an unfinished match: the substitution would put a3 on two courts at once.
    const blocked = substitutePlayer(state, injured, { kind: 'other_team', playerId: 'a3' });
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) expect(blocked.error.code).toBe('MULTI_GROUP_PLAYER_BUSY');
    // Once every match of a3 is finished, a3 can substitute (with the rest-rule override if needed).
    let ready = state;
    for (const m of ready.matches.filter((m) => ids(m).includes('a3') && m.status !== 'done')) {
      const scored = applyScore(ready, m.id, 4, 2);
      if (!scored.ok) throw new Error(scored.error.message);
      ready = scored.value;
    }
    const result = substitutePlayer(ready, injured, { kind: 'other_team', playerId: 'a3' }, { allowMultiGroupRestOverride: true });
    if (!result.ok) throw new Error(result.error.code + ': ' + result.error.message);
    const sub = result.value;
    expect(sub.substitutePlayerId).not.toBe('a3');
    expect(personOf(sub.substitutePlayerId)).toBe('a3');
    expect(sub.state.players.filter((p) => p.id === 'a3')).toHaveLength(1);
    expect(sub.state.players.find((p) => p.id === 'a3')!.active).toBe(true);
    const teams = computeTeamStandings(sub.state, 'gA');
    expect(teams).toHaveLength(4);
  });

  it('rejects a substitution that puts the same person twice in one unplayed match', () => {
    const state = groupedTeams();
    const match = unplayed(state).find((m) => m.groupId === 'gA' && ids(m).includes('a1'))!;
    const opponents = ids(match).includes('a1') ? (match.teamA.includes('a1') ? match.teamB : match.teamA) : null;
    const result = substitutePlayer(state, 'a1', { kind: 'other_team', playerId: opponents![0] });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('SUBSTITUTION_CONFLICT');
  });

  it('accepts an inactive player as eliminated/inactive substitute', () => {
    const state = groupedTeams();
    const withInactive: TournamentState = {
      ...state,
      players: [...state.players, { id: 'x1', name: 'Inactive X', groupId: 'gB', active: false, joinedFromRound: 1 }],
    };
    const candidates = substitutionCandidates(withInactive, 'a1');
    expect(candidates.find((c) => c.playerId === 'x1')?.source).toBe('eliminated');
    const sub = mustSub(withInactive, 'a1', { kind: 'eliminated', playerId: 'x1' });
    expect(sub.state.players.find((p) => p.id === sub.substitutePlayerId)!.name).toBe('Inactive X');
    expect(sub.state.players.find((p) => p.id === 'x1')!.active).toBe(false);
    expect(sub.overlapWarning).toBe(false);
  });
});

describe('injury substitution: guards', () => {
  it('rejects blank names, self substitution, inactive players and completed tournaments', () => {
    const state = open('individual');
    const injured = state.matches[0]!.teamA[0];
    const blank = substitutePlayer(state, injured, { kind: 'walk_in', name: '   ' });
    expect(blank.ok).toBe(false);
    const self = substitutePlayer(state, injured, { kind: 'other_team', playerId: injured });
    expect(self.ok).toBe(false);
    const inactive: TournamentState = { ...state, players: state.players.map((p) => (p.id === injured ? { ...p, active: false } : p)) };
    const inactiveResult = substitutePlayer(inactive, injured, { kind: 'walk_in', name: 'A' });
    expect(inactiveResult.ok).toBe(false);
    const done = substitutePlayer({ ...state, status: 'completed' }, injured, { kind: 'walk_in', name: 'A' });
    expect(done.ok).toBe(false);
    const unknown = substitutePlayer(state, 'nope', { kind: 'walk_in', name: 'A' });
    expect(unknown.ok).toBe(false);
  });

  it('rejects substituting a Team Americano player with their own partner', () => {
    const state = open('team');
    const match = state.matches[0]!;
    const result = substitutePlayer(state, match.teamA[0], { kind: 'other_team', playerId: match.teamA[1] });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('SUBSTITUTION_INVALID');
  });
});

describe('injury substitution: knockout rounds', () => {
  it('replaces the injured player in an unplayed knockout match and in later generated rounds', () => {
    let state = open('team', 8, { finalsEnabled: true, finalsMode: 'semifinals_final', maxRounds: 1 });
    // play group phase
    for (let guard = 0; guard < 20; guard += 1) {
      const status = finalsStatus(state, null);
      if (status.canAdvanceToFinals || status.inFinals) break;
      state = next(scoreRound(state));
    }
    if (!finalsStatus(state, null).inFinals) state = next(state); // semifinals
    expect(state.matches.some((m) => m.stage === 'semifinal')).toBe(true);
    const semi = state.matches.find((m) => m.stage === 'semifinal')!;
    const injured = semi.teamA[0];
    const sub = mustSub(state, injured, { kind: 'walk_in', name: 'Ko Sub' });
    const semiAfter = sub.state.matches.find((m) => m.id === semi.id)!;
    expect(ids(semiAfter)).toContain(sub.substitutePlayerId);
    expect(ids(semiAfter)).not.toContain(injured);
    // play semis, generate final: substitute advances
    let played = sub.state;
    for (const m of played.matches.filter((x) => x.stage === 'semifinal')) {
      const r = applyScore(played, m.id, 4, 2);
      if (!r.ok) throw new Error(r.error.message);
      played = r.value;
    }
    const finalState = next(played);
    const finalMatches = finalState.matches.filter((m) => m.stage === 'final' || m.stage === 'third_place');
    expect(finalMatches.length).toBeGreaterThan(0);
    expect(finalMatches.some((m) => ids(m).includes(injured))).toBe(false);
  });

  it('maps a winner who was substituted after their knockout match was scored', () => {
    let state = open('individual', 8, { finalsEnabled: true, finalsMode: 'semifinals_final', maxRounds: 1 });
    for (let guard = 0; guard < 20; guard += 1) {
      if (finalsStatus(state, null).canAdvanceToFinals || finalsStatus(state, null).inFinals) break;
      state = next(scoreRound(state));
    }
    if (!finalsStatus(state, null).inFinals) state = next(state);
    for (const m of state.matches.filter((x) => x.stage === 'semifinal')) {
      const r = applyScore(state, m.id, 4, 2);
      if (!r.ok) throw new Error(r.error.message);
      state = r.value;
    }
    const semi = state.matches.find((m) => m.stage === 'semifinal')!;
    const winner = semi.teamA[0];
    const scoredSemi = JSON.stringify(semi);
    const sub = mustSub(state, winner, { kind: 'walk_in', name: 'Late Sub' });
    expect(JSON.stringify(sub.state.matches.find((m) => m.id === semi.id))).toBe(scoredSemi);
    const finalState = next(sub.state);
    const ko = finalState.matches.filter((m) => m.stage === 'final' || m.stage === 'third_place');
    expect(ko.some((m) => ids(m).includes(winner))).toBe(false);
    expect(ko.some((m) => ids(m).includes(sub.substitutePlayerId))).toBe(true);
  });

  it('lists players eliminated in knockout rounds as eliminated candidates', () => {
    let state = open('individual', 8, { finalsEnabled: true, finalsMode: 'semifinals_final', maxRounds: 1 });
    for (let guard = 0; guard < 20; guard += 1) {
      if (finalsStatus(state, null).canAdvanceToFinals || finalsStatus(state, null).inFinals) break;
      state = next(scoreRound(state));
    }
    if (!finalsStatus(state, null).inFinals) state = next(state);
    for (const m of state.matches.filter((x) => x.stage === 'semifinal')) {
      const r = applyScore(state, m.id, 4, 2);
      if (!r.ok) throw new Error(r.error.message);
      state = r.value;
    }
    state = next(state);
    for (const m of state.matches.filter((x) => x.stage === 'final' || x.stage === 'third_place')) {
      const r = applyScore(state, m.id, 4, 2);
      if (!r.ok) throw new Error(r.error.message);
      state = r.value;
    }
    const semi = state.matches.find((m) => m.stage === 'semifinal')!;
    void semi;
    const third = state.matches.find((m) => m.stage === 'third_place')!;
    const loser = third.scoreA! > third.scoreB! ? third.teamB[0] : third.teamA[0];
    const finalist = state.matches.find((m) => m.stage === 'final')!.teamA[0];
    const candidates = substitutionCandidates(state, finalist);
    expect(candidates.find((c) => c.playerId === loser)?.source).toBe('eliminated');
  });
});

describe('injury substitution: upcoming schedule', () => {
  it('shows upcoming rounds for the substitute', () => {
    const state = open('individual');
    const injured = state.matches[0]!.teamA[0];
    const sub = mustSub(state, injured, { kind: 'walk_in', name: 'Sched' });
    expect(upcomingAmericanoSchedule(sub.state, injured)).toEqual([]);
    expect(upcomingAmericanoSchedule(sub.state, sub.substitutePlayerId).length).toBeGreaterThan(0);
  });
});

describe('injury substitution: group moves keep substituted team slots', () => {
  it('moves a substituted Team Americano pair together and keeps the team points', () => {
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
    let state = all.value.state;
    for (const m of state.matches) {
      const r = applyScore(state, m.id, 4, 2);
      if (!r.ok) throw new Error(r.error.message);
      state = r.value;
    }
    const genA = generateRound(state, { groupId: 'gA' });
    if (!genA.ok) throw new Error(genA.error.message);
    state = genA.value.state;
    const teamMatch = state.matches.find((m) => m.groupId === 'gA' && m.roundNumber === 2)!;
    const injured = teamMatch.teamA[0];
    const partner = teamMatch.teamA[1];
    const before = computeTeamStandings(state).find((row) => row.playerIds.includes(injured))!;
    const sub = mustSub(state, injured, { kind: 'walk_in', name: 'Moved Sub' });
    const moved = movePlayerToGroup(sub.state, sub.substitutePlayerId, 'gB');
    if (!moved.ok) throw new Error(moved.error.code + ': ' + moved.error.message);
    expect(moved.value.movedPlayerIds.sort()).toEqual([partner, sub.substitutePlayerId].sort());
    const after = moved.value.state;
    expect(after.players.find((p) => p.id === sub.substitutePlayerId)!.groupId).toBe('gB');
    expect(after.players.find((p) => p.id === partner)!.groupId).toBe('gB');
    const team = computeTeamStandings(after).find((row) => row.playerIds.includes(partner))!;
    expect(team.playerIds).toContain(sub.substitutePlayerId);
    expect(team.points).toBe(before.points);
    expect(team.played).toBe(before.played);
    // Historical matches keep the injured player.
    expect(after.matches.filter((m) => m.roundNumber === 1).some((m) => ids(m).includes(injured))).toBe(true);
    // Teams in both groups stay well-formed (even active counts, no injured player scheduled).
    for (const m of after.matches.filter((x) => x.groupId === 'gB' || x.groupId === 'gA')) {
      if (m.roundNumber >= 2 && m.voided !== true) expect(ids(m)).not.toContain(injured);
    }
    const activeA = after.players.filter((p) => p.active && p.groupId === 'gA').length;
    const activeB = after.players.filter((p) => p.active && p.groupId === 'gB').length;
    expect(activeA % 2).toBe(0);
    expect(activeB % 2).toBe(0);
  });
});
