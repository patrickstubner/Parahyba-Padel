import { describe, expect, it } from '@rstest/core';
import { onRequestPost as ensurePost } from '../../../functions/api/organizers/ensure.ts';
import { onRequestPost as createTournamentPost } from '../../../functions/api/tournaments/index.ts';
import { onRequestGet as publicTournamentGet } from '../../../functions/api/t/[slug].ts';
import { onRequestPut as snapshotPut } from '../../../functions/api/t/[slug]/snapshot.ts';
import type { Env } from '../../../functions/types.ts';
import {
  applyScore,
  computeTeamStandings,
  createTournament,
  generateAllGroupRounds,
  generateRound,
  isFixedTeamConfig,
  movePlayerToGroup,
  normalizeMexicanoOption,
  pairingModeFor,
  recalculateCurrentRound,
  restoreMatch,
  setPlayerPresence,
  substitutePlayer,
  switchMexicanoOption,
  voidMatch,
} from '../../../src/engine/index.ts';
import { podiumForTournamentState } from '../../../src/lib/podium.ts';
import { parsePublicTournament, storedTournamentFromPublic } from '../../../src/lib/publicTournament.ts';
import { extractResultsGroups } from '../../../src/lib/resultsGraphic.ts';
import { buildTournamentSnapshot } from '../../../src/lib/tournamentApi.ts';
import type { StoredTournament } from '../../../src/state/storage.ts';
import { createMemoryD1 } from '../helpers/sqlite-d1.ts';

const ORIGIN = 'https://example.test';

function jsonReq(method: string, path: string, body?: unknown, cookie?: string): Request {
  const headers = new Headers({ Origin: ORIGIN });
  if (body !== undefined) headers.set('Content-Type', 'application/json');
  if (cookie) headers.set('Cookie', cookie);
  return new Request(`${ORIGIN}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function extractCookies(response: Response): string {
  const raw = response.headers.getSetCookie?.() ?? [];
  const list = raw.length > 0 ? raw : (response.headers.get('Set-Cookie') ?? '').split(/,(?=\s*[A-Za-z0-9_-]+=)/);
  return list
    .map((entry) => entry.split(';')[0]?.trim() ?? '')
    .filter(Boolean)
    .join('; ');
}

function players(count: number, groupId: string | null = null) {
  return Array.from({ length: count }, (_, index) => ({
    id: `p${index + 1}`,
    name: `Player ${index + 1}`,
    groupId,
  }));
}

function pairKey(pair: readonly [string, string]): string {
  return pair[0] < pair[1] ? `${pair[0]}:${pair[1]}` : `${pair[1]}:${pair[0]}`;
}

describe('Team Mexicano engine', () => {
  it('normalizes aliases, detects fixed-team config, and preserves mexicano_team pairing mode even on random rounds', () => {
    expect(normalizeMexicanoOption('team')).toBe('team');
    expect(normalizeMexicanoOption('team_mexicano')).toBe('team');
    expect(normalizeMexicanoOption('teammexicano')).toBe('team');
    expect(isFixedTeamConfig({ format: 'mexicano', americanoVariant: 'individual', mexicanoOption: 'team', useElo: false })).toBe(true);
    expect(isFixedTeamConfig({ format: 'mexicano', americanoVariant: 'individual', mexicanoOption: 'team', useElo: true })).toBe(false);
    expect(pairingModeFor('mexicano', 'individual', 'team', false, false)).toBe('mexicano_team');
    expect(pairingModeFor('mexicano', 'individual', 'team', true, false)).toBe('mexicano_team');
  });

  it('rejects odd player counts on creation and live switch (ungrouped and grouped)', () => {
    const oddOpen = createTournament({
      format: 'mexicano',
      mexicanoOption: 'team',
      scoreUnit: 'games',
      scoreMode: 'total',
      targetValue: 6,
      courts: [{ number: 1, name: 'Court 1' }],
      players: players(5),
    });
    expect(oddOpen.ok).toBe(false);
    if (!oddOpen.ok) {
      expect(oddOpen.error.code).toBe('INVALID_PLAYER_COUNT');
    }

    const oddGrouped = createTournament({
      format: 'mexicano',
      mexicanoOption: 'team',
      scoreUnit: 'games',
      scoreMode: 'total',
      targetValue: 6,
      courts: [
        { number: 1, name: 'Court 1' },
        { number: 2, name: 'Court 2' },
      ],
      groups: [
        { id: 'ga', name: 'Group A' },
        { id: 'gb', name: 'Group B' },
      ],
      players: [...players(4, 'ga'), ...players(5, 'gb').map((p, i) => ({ ...p, id: `b${i + 1}` }))],
    });
    expect(oddGrouped.ok).toBe(false);
    if (!oddGrouped.ok) {
      expect(oddGrouped.error.code).toBe('INVALID_PLAYER_COUNT');
    }

    const classicOdd = createTournament({
      format: 'mexicano',
      mexicanoOption: 'ranked',
      scoreUnit: 'games',
      scoreMode: 'total',
      targetValue: 6,
      courts: [{ number: 1, name: 'Court 1' }],
      players: players(5),
    });
    expect(classicOdd.ok).toBe(true);
    if (!classicOdd.ok) return;
    const liveSwitch = switchMexicanoOption(classicOdd.value, 'team');
    expect(liveSwitch.ok).toBe(false);
    if (!liveSwitch.ok) {
      expect(liveSwitch.error.code).toBe('INVALID_PLAYER_COUNT');
    }
  });

  it('keeps fixed pairs intact across rounds, pairs by team standings, and avoids immediate rematches on 2+ courts', () => {
    const created = createTournament({
      format: 'mexicano',
      mexicanoOption: 'team',
      scoreUnit: 'games',
      scoreMode: 'total',
      targetValue: 6,
      seed: 7,
      courts: [
        { number: 1, name: 'Court 1' },
        { number: 2, name: 'Court 2' },
      ],
      players: players(8),
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const fixedPairs = new Set(['p1:p2', 'p3:p4', 'p5:p6', 'p7:p8']);
    let state = created.value;

    // Round 1: all fixed pairs stay intact.
    const r1 = generateRound(state);
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    expect(r1.value.round.pairingMode).toBe('mexicano_team');
    state = r1.value.state;
    expect(state.matches).toHaveLength(2);
    for (const match of state.matches) {
      expect(fixedPairs.has(pairKey(match.teamA))).toBe(true);
      expect(fixedPairs.has(pairKey(match.teamB))).toBe(true);
    }

    // Score Round 1 so Court 1 TeamA wins 5-1, Court 2 TeamA wins 4-2.
    // Rankings after R1: #1 (5pts, Court1 A), #2 (4pts, Court2 A), #3 (2pts, Court2 B), #4 (1pt, Court1 B).
    const m1 = state.matches.find((m) => m.courtNumber === 1)!;
    const m2 = state.matches.find((m) => m.courtNumber === 2)!;
    const s1 = applyScore(state, m1.id, 5, 1);
    expect(s1.ok).toBe(true);
    if (!s1.ok) return;
    const s2 = applyScore(s1.value, m2.id, 4, 2);
    expect(s2.ok).toBe(true);
    if (!s2.ok) return;
    state = s2.value;

    const afterR1 = computeTeamStandings(state);
    expect(afterR1).toHaveLength(4);
    expect(pairKey(afterR1[0]!.playerIds)).toBe(pairKey(m1.teamA));
    expect(pairKey(afterR1[1]!.playerIds)).toBe(pairKey(m2.teamA));
    expect(pairKey(afterR1[2]!.playerIds)).toBe(pairKey(m2.teamB));
    expect(pairKey(afterR1[3]!.playerIds)).toBe(pairKey(m1.teamB));

    // Round 2: #1 vs #2 on Court 1, #3 vs #4 on Court 2 (neither was a Round 1 matchup!).
    const r2 = generateRound(state);
    expect(r2.ok).toBe(true);
    if (!r2.ok) return;
    state = r2.value.state;
    const r2Matches = state.matches.filter((m) => m.roundNumber === 2);
    const r2c1 = r2Matches.find((m) => m.courtNumber === 1)!;
    const r2c2 = r2Matches.find((m) => m.courtNumber === 2)!;
    expect([pairKey(r2c1.teamA), pairKey(r2c1.teamB)].sort()).toEqual(
      [pairKey(afterR1[0]!.playerIds), pairKey(afterR1[1]!.playerIds)].sort(),
    );
    expect([pairKey(r2c2.teamA), pairKey(r2c2.teamB)].sort()).toEqual(
      [pairKey(afterR1[2]!.playerIds), pairKey(afterR1[3]!.playerIds)].sort(),
    );

    // Score Round 2 cleanly so #1 and #2 keep top 2 spots, #3 and #4 keep bottom 2 spots:
    // #1 beats #2 (4-2) -> #1=9pts, #2=6pts; #3 beats #4 (3-3 draw -> #3=5pts, #4=4pts).
    // If paired naively (#1 vs #2, #3 vs #4), Round 3 would repeat BOTH Round 2 matchups immediately!
    // Rematch avoidance should swap #2 and #3 -> #1 vs #3 on Court 1 and #2 vs #4 on Court 2.
    const s3 = applyScore(state, r2c1.id, 4, 2);
    expect(s3.ok).toBe(true);
    if (!s3.ok) return;
    const s4 = applyScore(s3.value, r2c2.id, 3, 3);
    expect(s4.ok).toBe(true);
    if (!s4.ok) return;
    state = s4.value;

    const afterR2 = computeTeamStandings(state);
    const r3 = generateRound(state);
    expect(r3.ok).toBe(true);
    if (!r3.ok) return;
    state = r3.value.state;
    const r3Matches = state.matches.filter((m) => m.roundNumber === 3);
    const r3c1 = r3Matches.find((m) => m.courtNumber === 1)!;
    const r3c2 = r3Matches.find((m) => m.courtNumber === 2)!;
    expect([pairKey(r3c1.teamA), pairKey(r3c1.teamB)].sort()).toEqual(
      [pairKey(afterR2[0]!.playerIds), pairKey(afterR2[2]!.playerIds)].sort(),
    );
    expect([pairKey(r3c2.teamA), pairKey(r3c2.teamB)].sort()).toEqual(
      [pairKey(afterR2[1]!.playerIds), pairKey(afterR2[3]!.playerIds)].sort(),
    );

    // Random round also keeps fixed pairs intact and emits mexicano_team.
    for (const match of r3Matches) {
      const scored = applyScore(state, match.id, 4, 2);
      expect(scored.ok).toBe(true);
      if (scored.ok) state = scored.value;
    }
    const r4 = generateRound(state, { random: true });
    expect(r4.ok).toBe(true);
    if (!r4.ok) return;
    expect(r4.value.round.pairingMode).toBe('mexicano_team');
    for (const match of r4.value.round.matches) {
      expect(fixedPairs.has(pairKey(match.teamA))).toBe(true);
      expect(fixedPairs.has(pairKey(match.teamB))).toBe(true);
    }
  });

  it('fairly rotates resting teams and grants bye compensation in Team Mexicano (unlike Team Americano)', () => {
    const created = createTournament({
      format: 'mexicano',
      mexicanoOption: 'team',
      scoreUnit: 'games',
      scoreMode: 'total',
      targetValue: 6,
      seed: 3,
      courts: [{ number: 1, name: 'Court 1' }],
      players: players(6), // 3 fixed teams, 1 court -> 1 resting team per round
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    let state = created.value;
    const fixedPairs = new Set(['p1:p2', 'p3:p4', 'p5:p6']);
    const playCount = new Map<string, number>([
      ['p1:p2', 0],
      ['p3:p4', 0],
      ['p5:p6', 0],
    ]);

    for (let round = 1; round <= 3; round += 1) {
      const next = generateRound(state);
      expect(next.ok).toBe(true);
      if (!next.ok) return;
      state = next.value.state;
      const match = next.value.round.matches[0]!;
      expect(fixedPairs.has(pairKey(match.teamA))).toBe(true);
      expect(fixedPairs.has(pairKey(match.teamB))).toBe(true);
      playCount.set(pairKey(match.teamA), (playCount.get(pairKey(match.teamA)) ?? 0) + 1);
      playCount.set(pairKey(match.teamB), (playCount.get(pairKey(match.teamB)) ?? 0) + 1);
      const scored = applyScore(state, match.id, 4, 2);
      expect(scored.ok).toBe(true);
      if (!scored.ok) return;
      state = scored.value;

      if (round === 1) {
        // After Round 1, resting team has 0 matches played and receives bye compensation (= half target = 3).
        const standings = computeTeamStandings(state);
        const resting = standings.find((row) => row.played === 0)!;
        expect(resting).toBeTruthy();
        expect(resting.compensation).toBe(3);
        expect(resting.points).toBe(3);
        expect(resting.bonus).toBe(0);
      }
    }

    // After 3 rounds with 3 teams on 1 court, every team must have played exactly 2 matches!
    expect([...playCount.values()]).toEqual([2, 2, 2]);
    const finalStandings = computeTeamStandings(state);
    expect(finalStandings.every((row) => row.compensation === 0)).toBe(true);
  });

  it('supports live operations (substitute, presence toggle, group move, void/restore, score edit + recalculate)', () => {
    const created = createTournament({
      format: 'mexicano',
      mexicanoOption: 'team',
      scoreUnit: 'games',
      scoreMode: 'total',
      targetValue: 6,
      seed: 19,
      courts: [
        { number: 1, name: 'Court 1' },
        { number: 2, name: 'Court 2' },
      ],
      groups: [
        { id: 'ga', name: 'Iniciante' },
        { id: 'gb', name: 'Avancado' },
      ],
      players: [
        ...Array.from({ length: 6 }, (_, i) => ({ id: `a${i + 1}`, name: `A${i + 1}`, groupId: 'ga' })),
        ...Array.from({ length: 4 }, (_, i) => ({ id: `b${i + 1}`, name: `B${i + 1}`, groupId: 'gb' })),
      ],
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const r1 = generateAllGroupRounds(created.value);
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    let state = r1.value.state;

    // 1. Substitute player in Team Mexicano keeps partner intact.
    const sub = substitutePlayer(state, 'a1', { kind: 'walk_in', name: 'Sub Ana' });
    expect(sub.ok).toBe(true);
    if (!sub.ok) return;
    state = sub.value.state;
    const subTeam = computeTeamStandings(state, 'ga').find((row) => row.playerIds.includes(sub.value.substitutePlayerId));
    expect(subTeam?.playerIds).toEqual([sub.value.substitutePlayerId, 'a2']);

    // 2. Presence toggle disables the fixed pair together (a5 + a6 in 6-player group -> leaves 4 active).
    const disabled = setPlayerPresence(state, 'a5', false);
    expect(disabled.ok).toBe(true);
    if (!disabled.ok) return;
    expect(disabled.value.state.players.find((p) => p.id === 'a5')?.active).toBe(false);
    expect(disabled.value.state.players.find((p) => p.id === 'a6')?.active).toBe(false);
    const reenabled = setPlayerPresence(disabled.value.state, 'a5', true);
    expect(reenabled.ok).toBe(true);
    if (!reenabled.ok) return;
    state = reenabled.value.state;

    // 3. Move player to another group moves their fixed partner too!
    const moved = movePlayerToGroup(state, 'a5', 'gb');
    expect(moved.ok).toBe(true);
    if (!moved.ok) return;
    state = moved.value.state;
    expect(state.players.find((p) => p.id === 'a5')?.groupId).toBe('gb');
    expect(state.players.find((p) => p.id === 'a6')?.groupId).toBe('gb');

    // 4. Score, void, restore, edit past score, and recalculate current round cleanly.
    const gaMatch = state.matches.find((m) => m.groupId === 'ga')!;
    const scored = applyScore(state, gaMatch.id, 5, 1);
    expect(scored.ok).toBe(true);
    if (!scored.ok) return;
    const voided = voidMatch(scored.value, gaMatch.id);
    expect(voided.ok).toBe(true);
    if (!voided.ok) return;
    expect(computeTeamStandings(voided.value, 'ga').every((row) => row.played === 0)).toBe(true);
    const restored = restoreMatch(voided.value, gaMatch.id);
    expect(restored.ok).toBe(true);
    if (!restored.ok) return;
    state = restored.value;

    // Advance group A to round 2, then edit round 1 score and recalculate round 2.
    const r2 = generateRound(state, { groupId: 'ga' });
    expect(r2.ok).toBe(true);
    if (!r2.ok) return;
    const edited = applyScore(r2.value.state, gaMatch.id, 1, 5);
    expect(edited.ok).toBe(true);
    if (!edited.ok) return;
    const recalc = recalculateCurrentRound(edited.value, 'ga');
    expect(recalc.ok).toBe(true);
  });

  it('round-trips Team Mexicano through D1 public snapshot with non-alphabetical pairs and identical organizer/spectator/podium/graphic standings', async () => {
    const { d1 } = createMemoryD1();
    const env: Env = {
      DB: d1,
      SESSION_SIGNING_KEY: 'test-session-signing-key-32bytes!!',
      SESSION_TTL_SECONDS: '86400',
      SUPER_ADMIN_SECRET: 'super-admin-test-secret-32bytes!!',
      ADMIN_EMAIL: 'admin@parahyba.test',
      ADMIN_PASSWORD: 'super-admin-test-secret-32bytes!!',
    };

    // Intentionally non-alphabetical player order (as produced by Setup Team Pairing Tool):
    // Team 1 = Zoe & Ana, Team 2 = Diego & Bruno, Team 3 = Carla & Enzo (1 resting team in R1!).
    const created = createTournament({
      format: 'mexicano',
      mexicanoOption: 'team',
      scoreUnit: 'games',
      scoreMode: 'total',
      targetValue: 6,
      seed: 13,
      courts: [{ number: 1, name: 'Quadra 1' }],
      players: [
        { id: 'p1', name: 'Zoe Silva', groupId: null },
        { id: 'p2', name: 'Ana Costa', groupId: null },
        { id: 'p3', name: 'Diego Lima', groupId: null },
        { id: 'p4', name: 'Bruno Dias', groupId: null },
        { id: 'p5', name: 'Carla Melo', groupId: null },
        { id: 'p6', name: 'Enzo Rocha', groupId: null },
      ],
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const r1 = generateRound(created.value);
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    const scored = applyScore(r1.value.state, r1.value.round.matches[0]!.id, 5, 1);
    expect(scored.ok).toBe(true);
    if (!scored.ok) return;
    const organizerState = scored.value;

    const organizerStandings = computeTeamStandings(organizerState);
    const organizerPodium = podiumForTournamentState(organizerState);
    const organizerGraphic = extractResultsGroups(organizerState);
    expect(organizerStandings.map((r) => r.name).sort()).toEqual([
      'Carla Melo / Enzo Rocha',
      'Diego Lima / Bruno Dias',
      'Zoe Silva / Ana Costa',
    ]);

    const slug = 'team-mex-club';
    const owner = await ensurePost({
      request: jsonReq('POST', '/api/organizers/ensure', { slug: 'owner-team', title: 'Owner', ownerName: 'Ana' }),
      env,
    });
    expect(owner.status).toBe(200);
    const cookie = extractCookies(owner);

    const createdRow = await createTournamentPost({
      request: jsonReq('POST', '/api/tournaments', { id: slug, slug, title: 'Team Mex Night', format: 'mexicano' }, cookie),
      env,
    });
    expect(createdRow.status).toBe(201);

    const stored: StoredTournament = {
      id: slug,
      slug,
      title: 'Team Mex Night',
      eventDate: '2099-12-31',
      startTime: '18:00',
      endTime: '',
      completedAt: null,
      livestreams: {},
      engine: organizerState,
      phase: 'live',
      randomRounds: [],
      groupRandomRounds: {},
      queuedMatchIds: [],
      version: 2,
      isTest: false,
    };
    const payload = buildTournamentSnapshot(stored);
    expect(payload.pairingMode).toBe('mexicano_team');

    const putRes = await snapshotPut({
      request: jsonReq('PUT', `/api/t/${slug}/snapshot`, payload, cookie),
      env,
      params: { slug },
    });
    expect(putRes.status).toBe(200);

    const pubRes = await publicTournamentGet({
      request: new Request(`${ORIGIN}/api/t/${slug}`),
      env,
      params: { slug },
    });
    expect(pubRes.status).toBe(200);
    const parsed = parsePublicTournament(await pubRes.json());
    expect(parsed).not.toBeNull();
    expect(parsed?.mexicanoOption).toBe('team');
    expect(parsed?.players.map((p) => p.name)).toEqual([
      'Zoe Silva',
      'Ana Costa',
      'Diego Lima',
      'Bruno Dias',
      'Carla Melo',
      'Enzo Rocha',
    ]);

    const spectatorState = storedTournamentFromPublic(parsed!).engine;
    expect(isFixedTeamConfig(spectatorState.config)).toBe(true);
    expect(computeTeamStandings(spectatorState)).toEqual(organizerStandings);
    expect(podiumForTournamentState(spectatorState)).toEqual(organizerPodium);
    expect(extractResultsGroups(spectatorState)).toEqual(organizerGraphic);
  });
});
