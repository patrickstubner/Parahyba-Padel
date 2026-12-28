import { describe, expect, it } from '@rstest/core';
import {
  applyScore,
  computeStandings,
  createTournament,
  generateAllGroupRounds,
  generateRound,
  normalizeMexicanoOption,
  pairingModeFor,
  restoreMatch,
  substitutePlayer,
  superMexicanoCourtBonus,
  switchMexicanoOption,
  voidMatch,
} from '../../../src/engine/index.ts';
import { parsePublicTournament, storedTournamentFromPublic } from '../../../src/lib/publicTournament.ts';

function players(count: number, groupId: string | null = null) {
  return Array.from({ length: count }, (_, index) => ({
    id: `p${index + 1}`,
    name: `Player ${index + 1}`,
    groupId,
  }));
}

describe('Super Mexicano engine', () => {
  it('normalizes aliases and maps pairingModeFor to mexicano_super_mexicano', () => {
    expect(normalizeMexicanoOption('super_mexicano')).toBe('super_mexicano');
    expect(normalizeMexicanoOption('supermexicano')).toBe('super_mexicano');
    expect(pairingModeFor('mexicano', 'team', 'super_mexicano', false, false)).toBe('mexicano_super_mexicano');
  });

  it('awards +2 on top court, +1 on 2nd court, 0 on lower courts, 0 on draws, and keeps diff pure', () => {
    const created = createTournament({
      format: 'mexicano',
      mexicanoOption: 'super_mexicano',
      scoreUnit: 'games',
      scoreMode: 'total',
      targetValue: 6,
      seed: 11,
      courts: [
        { number: 1, name: 'Court 1' },
        { number: 2, name: 'Court 2' },
        { number: 3, name: 'Court 3' },
      ],
      players: players(12),
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const round1 = generateRound(created.value);
    expect(round1.ok).toBe(true);
    if (!round1.ok) return;
    let state = round1.value.state;
    const [m1, m2, m3] = state.matches;
    expect(m1 && m2 && m3).toBeTruthy();
    if (!m1 || !m2 || !m3) return;

    expect(superMexicanoCourtBonus(state, m1)).toBe(2);
    expect(superMexicanoCourtBonus(state, m2)).toBe(1);
    expect(superMexicanoCourtBonus(state, m3)).toBe(0);

    // Same 4-2 win on all three courts so bonus directly differentiates the ranking.
    const s1 = applyScore(state, m1.id, 4, 2);
    expect(s1.ok).toBe(true);
    if (!s1.ok) return;
    const s2 = applyScore(s1.value, m2.id, 4, 2);
    expect(s2.ok).toBe(true);
    if (!s2.ok) return;
    const s3 = applyScore(s2.value, m3.id, 4, 2);
    expect(s3.ok).toBe(true);
    if (!s3.ok) return;
    state = s3.value;

    const standings = computeStandings(state);
    const byId = new Map(standings.map((row) => [row.playerId, row]));

    for (const id of m1.teamA) {
      expect(byId.get(id)?.realPoints).toBe(4);
      expect(byId.get(id)?.bonus).toBe(2);
      expect(byId.get(id)?.points).toBe(6);
      expect(byId.get(id)?.diff).toBe(2);
    }
    for (const id of m1.teamB) {
      expect(byId.get(id)?.bonus).toBe(0);
      expect(byId.get(id)?.points).toBe(2);
    }
    for (const id of m2.teamA) {
      expect(byId.get(id)?.realPoints).toBe(4);
      expect(byId.get(id)?.bonus).toBe(1);
      expect(byId.get(id)?.points).toBe(5);
      expect(byId.get(id)?.diff).toBe(2);
    }
    for (const id of m3.teamA) {
      expect(byId.get(id)?.realPoints).toBe(4);
      expect(byId.get(id)?.bonus).toBe(0);
      expect(byId.get(id)?.points).toBe(4);
      expect(byId.get(id)?.diff).toBe(2);
    }

    // Court 1 winners top the standings, then Court 2 winners, then Court 3 winners.
    expect(standings.slice(0, 2).map((row) => row.playerId).sort()).toEqual([...m1.teamA].sort());
    expect(standings.slice(2, 4).map((row) => row.playerId).sort()).toEqual([...m2.teamA].sort());
    expect(standings.slice(4, 6).map((row) => row.playerId).sort()).toEqual([...m3.teamA].sort());

    // A draw on Court 1 yields 0 bonus.
    const draw = applyScore(state, m1.id, 3, 3);
    expect(draw.ok).toBe(true);
    if (!draw.ok) return;
    const afterDraw = new Map(computeStandings(draw.value).map((row) => [row.playerId, row]));
    for (const id of [...m1.teamA, ...m1.teamB]) {
      expect(afterDraw.get(id)?.bonus).toBe(0);
      expect(afterDraw.get(id)?.points).toBe(3);
    }
  });

  it('uses pure match diff to break ties when total points including bonus are equal', () => {
    const created = createTournament({
      format: 'mexicano',
      mexicanoOption: 'super_mexicano',
      scoreUnit: 'games',
      scoreMode: 'total',
      targetValue: 6,
      seed: 3,
      courts: [
        { number: 1, name: 'Court 1' },
        { number: 2, name: 'Court 2' },
      ],
      players: players(8),
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const round1 = generateRound(created.value);
    expect(round1.ok).toBe(true);
    if (!round1.ok) return;
    const [m1, m2] = round1.value.state.matches;
    if (!m1 || !m2) return;

    // Court 1 winners win 4-2 -> real 4 + bonus 2 = 6 points, diff +2.
    // Court 2 winners win 5-1 -> real 5 + bonus 1 = 6 points, diff +4.
    const s1 = applyScore(round1.value.state, m1.id, 4, 2);
    expect(s1.ok).toBe(true);
    if (!s1.ok) return;
    const s2 = applyScore(s1.value, m2.id, 5, 1);
    expect(s2.ok).toBe(true);
    if (!s2.ok) return;

    const standings = computeStandings(s2.value);
    // Equal 6 points, so +4 diff (Court 2 winners) ranks ahead of +2 diff (Court 1 winners).
    expect(standings.slice(0, 2).map((row) => row.playerId).sort()).toEqual([...m2.teamA].sort());
    expect(standings.slice(2, 4).map((row) => row.playerId).sort()).toEqual([...m1.teamA].sort());
  });

  it('removes bonus on voided matches, restores it on restore, and recalculates on score correction', () => {
    const created = createTournament({
      format: 'mexicano',
      mexicanoOption: 'super_mexicano',
      scoreUnit: 'games',
      scoreMode: 'total',
      targetValue: 6,
      seed: 5,
      courts: [
        { number: 1, name: 'Court 1' },
        { number: 2, name: 'Court 2' },
      ],
      players: players(8),
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const round1 = generateRound(created.value);
    expect(round1.ok).toBe(true);
    if (!round1.ok) return;
    const [m1, m2] = round1.value.state.matches;
    if (!m1 || !m2) return;

    const s1 = applyScore(round1.value.state, m1.id, 5, 1);
    expect(s1.ok).toBe(true);
    if (!s1.ok) return;
    const s2 = applyScore(s1.value, m2.id, 4, 2);
    expect(s2.ok).toBe(true);
    if (!s2.ok) return;

    const voided = voidMatch(s2.value, m1.id);
    expect(voided.ok).toBe(true);
    if (!voided.ok) return;
    const afterVoid = new Map(computeStandings(voided.value).map((row) => [row.playerId, row]));
    for (const id of m1.teamA) {
      expect(afterVoid.get(id)?.bonus).toBe(0);
      expect(afterVoid.get(id)?.played).toBe(0);
    }
    // Court 2 still keeps its +1 win bonus because round 1 was played across 2 courts.
    for (const id of m2.teamA) {
      expect(afterVoid.get(id)?.bonus).toBe(1);
    }

    const restored = restoreMatch(voided.value, m1.id);
    expect(restored.ok).toBe(true);
    if (!restored.ok) return;
    const afterRestore = new Map(computeStandings(restored.value).map((row) => [row.playerId, row]));
    for (const id of m1.teamA) {
      expect(afterRestore.get(id)?.bonus).toBe(2);
    }

    // Correct Court 1 score so Team B wins instead of Team A.
    const corrected = applyScore(restored.value, m1.id, 1, 5);
    expect(corrected.ok).toBe(true);
    if (!corrected.ok) return;
    const afterCorrection = new Map(computeStandings(corrected.value).map((row) => [row.playerId, row]));
    for (const id of m1.teamA) {
      expect(afterCorrection.get(id)?.bonus).toBe(0);
    }
    for (const id of m1.teamB) {
      expect(afterCorrection.get(id)?.bonus).toBe(2);
      expect(afterCorrection.get(id)?.points).toBe(7);
    }
  });

  it('awards no bonus on a 1-court tournament and matches Classic Mexicano standings', () => {
    const baseInput = {
      format: 'mexicano' as const,
      scoreUnit: 'games' as const,
      scoreMode: 'total' as const,
      targetValue: 6,
      seed: 9,
      courts: [{ number: 1, name: 'Court 1' }],
      players: players(4),
    };
    const superCreated = createTournament({ ...baseInput, mexicanoOption: 'super_mexicano' });
    const classicCreated = createTournament({ ...baseInput, mexicanoOption: 'ranked' });
    expect(superCreated.ok && classicCreated.ok).toBe(true);
    if (!superCreated.ok || !classicCreated.ok) return;

    const rSuper = generateRound(superCreated.value);
    const rClassic = generateRound(classicCreated.value);
    expect(rSuper.ok && rClassic.ok).toBe(true);
    if (!rSuper.ok || !rClassic.ok) return;

    const mSuper = rSuper.value.state.matches[0];
    const mClassic = rClassic.value.state.matches[0];
    if (!mSuper || !mClassic) return;

    expect(superMexicanoCourtBonus(rSuper.value.state, mSuper)).toBe(0);
    const scoredSuper = applyScore(rSuper.value.state, mSuper.id, 5, 1);
    const scoredClassic = applyScore(rClassic.value.state, mClassic.id, 5, 1);
    expect(scoredSuper.ok && scoredClassic.ok).toBe(true);
    if (!scoredSuper.ok || !scoredClassic.ok) return;

    const superRows = computeStandings(scoredSuper.value);
    const classicRows = computeStandings(scoredClassic.value);
    expect(superRows.every((row) => row.bonus === 0)).toBe(true);
    expect(superRows).toEqual(classicRows);
  });

  it('handles bye compensation, substitutions, grouped court priorities, live switching, and public round-trip', () => {
    // 9 players on 2 courts -> 1 player sits out and gets bye compensation with 0 bonus.
    const created = createTournament({
      format: 'mexicano',
      mexicanoOption: 'super_mexicano',
      scoreUnit: 'games',
      scoreMode: 'total',
      targetValue: 6,
      seed: 17,
      courts: [
        { number: 1, name: 'Court 1' },
        { number: 2, name: 'Court 2' },
      ],
      players: players(9),
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const r1 = generateRound(created.value);
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    let state = r1.value.state;
    const [m1, m2] = state.matches;
    if (!m1 || !m2) return;

    // Substitute a player on Court 1 before scoring.
    const sub = substitutePlayer(state, m1.teamA[0], { kind: 'walk_in', name: 'Sub Player' });
    expect(sub.ok).toBe(true);
    if (!sub.ok) return;
    state = sub.value.state;

    const s1 = applyScore(state, m1.id, 4, 2);
    expect(s1.ok).toBe(true);
    if (!s1.ok) return;
    const s2 = applyScore(s1.value, m2.id, 4, 2);
    expect(s2.ok).toBe(true);
    if (!s2.ok) return;
    state = s2.value;

    const rows = computeStandings(state);
    const subRow = rows.find((row) => row.name === 'Sub Player');
    expect(subRow?.bonus).toBe(2);
    expect(subRow?.points).toBe(6);

    const byeRow = rows.find((row) => row.played === 0);
    expect(byeRow?.compensation).toBe(3);
    expect(byeRow?.bonus).toBe(0);
    expect(byeRow?.points).toBe(3);

    // Live switch to Classic removes bonus immediately; switching back restores it.
    const toClassic = switchMexicanoOption(state, 'ranked');
    expect(toClassic.ok).toBe(true);
    if (!toClassic.ok) return;
    expect(computeStandings(toClassic.value).every((row) => row.bonus === 0)).toBe(true);

    const backToSuper = switchMexicanoOption(toClassic.value, 'super_mexicano');
    expect(backToSuper.ok).toBe(true);
    if (!backToSuper.ok) return;
    expect(computeStandings(backToSuper.value).find((row) => row.name === 'Sub Player')?.bonus).toBe(2);

    // Grouped tournament with 2 courts for Group A and 1 court for Group B.
    const grouped = createTournament({
      format: 'mexicano',
      mexicanoOption: 'super_mexicano',
      scoreUnit: 'games',
      scoreMode: 'total',
      targetValue: 6,
      seed: 21,
      courts: [
        { number: 1, name: 'Court 1' },
        { number: 2, name: 'Court 2' },
        { number: 3, name: 'Court 3' },
      ],
      groups: [
        { id: 'ga', name: 'Group A' },
        { id: 'gb', name: 'Group B' },
      ],
      players: [
        ...Array.from({ length: 8 }, (_, i) => ({ id: `a${i + 1}`, name: `A${i + 1}`, groupId: 'ga' })),
        ...Array.from({ length: 4 }, (_, i) => ({ id: `b${i + 1}`, name: `B${i + 1}`, groupId: 'gb' })),
      ],
    });
    expect(grouped.ok).toBe(true);
    if (!grouped.ok) return;
    const gr1 = generateAllGroupRounds(grouped.value);
    expect(gr1.ok).toBe(true);
    if (!gr1.ok) return;
    const groupAMatches = gr1.value.state.matches.filter((m) => m.groupId === 'ga');
    const groupBMatches = gr1.value.state.matches.filter((m) => m.groupId === 'gb');
    expect(groupAMatches).toHaveLength(2);
    expect(groupBMatches).toHaveLength(1);
    expect(groupAMatches.map((m) => superMexicanoCourtBonus(gr1.value.state, m)).sort((a, b) => b - a)).toEqual([2, 1]);
    expect(superMexicanoCourtBonus(gr1.value.state, groupBMatches[0]!)).toBe(0);

    // Public snapshot parser preserves super_mexicano.
    const parsed = parsePublicTournament({
      slug: 'super-open',
      title: 'Super Open',
      eventDate: '2026-12-28',
      format: 'mexicano',
      status: 'live',
      version: 2,
      scoreUnit: 'games',
      scoreMode: 'total',
      targetValue: 6,
      mexicanoOption: 'super_mexicano',
      groups: [],
      courts: [
        { number: 1, name: 'Court 1', closed: false, livestreamUrl: null },
        { number: 2, name: 'Court 2', closed: false, livestreamUrl: null },
      ],
      players: players(8).map((p) => ({ ...p, active: true, joinedFromRound: 1 })),
      matches: [],
      groupRounds: { '': 1 },
    });
    expect(parsed?.mexicanoOption).toBe('super_mexicano');
    expect(storedTournamentFromPublic(parsed!).engine.config.mexicanoOption).toBe('super_mexicano');
  });
});
