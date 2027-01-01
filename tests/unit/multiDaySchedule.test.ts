import { describe, expect, it } from '@rstest/core';
import { onRequestPost as adminLoginPost } from '../../functions/api/admin/session.ts';
import { onRequestGet as publicGet } from '../../functions/api/t/[slug].ts';
import { onRequestPut as snapshotPut } from '../../functions/api/t/[slug]/snapshot.ts';
import type { Env } from '../../functions/types.ts';
import {
  applyScore,
  computeAmericanoRoundEtas,
  computeDayStandings,
  computeMultiDayRoundSchedule,
  computeStandings,
  computeTeamDayStandings,
  computeTeamStandings,
  createTournament,
  generateRound,
} from '../../src/engine/index.ts';
import type { TournamentDay, TournamentInput } from '../../src/engine/types.ts';
import { formatFlyerDate, formatFlyerMultiDayDate } from '../../src/lib/flyerGenerator.ts';
import { parsePublicTournament, storedTournamentFromPublic } from '../../src/lib/publicTournament.ts';
import {
  MAX_TOURNAMENT_DAYS,
  buildScheduleDaysFromDraft,
  effectiveScheduleDays,
  hasInvalidScheduleDays,
  isValidIsoCalendarDate,
  lastScheduleDate,
  nextCalendarDate,
  parseScheduleDaysFromDb,
  parseStrictScheduleDays,
  sanitizeScheduleDays,
  serializeScheduleDaysForDb,
} from '../../src/lib/scheduleDays.ts';
import { buildTournamentSnapshot } from '../../src/lib/tournamentApi.ts';
import { isAfterTournamentDate } from '../../src/lib/tournamentDate.ts';
import type { StoredTournament } from '../../src/state/storage.ts';
import { createMemoryD1 } from './helpers/sqlite-d1.ts';

const ORIGIN = 'https://example.test';

function makeEnv(d1: NonNullable<Env['DB']>): Env {
  return {
    DB: d1,
    SESSION_SIGNING_KEY: 'test-session-signing-key-32bytes!!',
    SESSION_TTL_SECONDS: '86400',
    SUPER_ADMIN_SECRET: 'super-admin-test-secret-32bytes!!',
    ADMIN_EMAIL: 'admin@parahyba.test',
    ADMIN_PASSWORD: 'super-admin-test-secret-32bytes!!',
  } as Env;
}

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

function makeFixedTeamInput(format: 'americano' | 'mexicano'): TournamentInput {
  return {
    format,
    americanoVariant: 'team',
    mexicanoOption: format === 'mexicano' ? 'team' : 'ranked',
    scoreUnit: 'games',
    scoreMode: 'total',
    targetValue: 6,
    maxRounds: null,
    groups: [],
    players: [
      { id: 'p1', name: 'Ana Silva', groupId: null },
      { id: 'p2', name: 'Bia Costa', groupId: null },
      { id: 'p3', name: 'Caio Lima', groupId: null },
      { id: 'p4', name: 'Davi Melo', groupId: null },
      { id: 'p5', name: 'Eva Rocha', groupId: null },
      { id: 'p6', name: 'Filipe Cruz', groupId: null },
      { id: 'p7', name: 'Gabi Nunes', groupId: null },
      { id: 'p8', name: 'Hugo Alves', groupId: null },
    ],
    courts: [
      { number: 1, name: 'Quadra 1', closed: false, priority: 1 },
      { number: 2, name: 'Quadra 2', closed: false, priority: 2 },
    ],
    courtPriorities: {},
  };
}

describe('Multi-day schedule helpers & validation (Issue #115)', () => {
  it('validates calendar dates, advances dates cleanly across month/year boundaries, and normalizes day lists', () => {
    expect(isValidIsoCalendarDate('2027-01-16')).toBe(true);
    expect(isValidIsoCalendarDate('2027-02-29')).toBe(false);
    expect(isValidIsoCalendarDate('2028-02-29')).toBe(true);
    expect(nextCalendarDate('2027-01-31')).toBe('2027-02-01');
    expect(nextCalendarDate('2027-12-31')).toBe('2028-01-01');

    const built = buildScheduleDaysFromDraft('2027-01-16', '09:00', '12:00', [
      { dayNumber: 2, date: '2027-01-17', startTime: '10:00', endTime: '13:00' },
      { dayNumber: 3, date: '2027-01-18', startTime: '09:30', endTime: '' },
    ]);
    expect(built).toEqual([
      { dayNumber: 1, date: '2027-01-16', startTime: '09:00', endTime: '12:00' },
      { dayNumber: 2, date: '2027-01-17', startTime: '10:00', endTime: '13:00' },
      { dayNumber: 3, date: '2027-01-18', startTime: '09:30', endTime: '' },
    ]);

    expect(buildScheduleDaysFromDraft('2027-01-16', '09:00', '', undefined)).toEqual([]);
    expect(serializeScheduleDaysForDb(built)).toBe(JSON.stringify(built));
    expect(serializeScheduleDaysForDb(built.slice(0, 1))).toBeNull();
    expect(parseScheduleDaysFromDb(serializeScheduleDaysForDb(built))).toEqual(built);
    expect(parseScheduleDaysFromDb(null)).toEqual([]);
    expect(parseScheduleDaysFromDb('{broken')).toEqual([]);
  });

  it('rejects out-of-order, invalid, or oversized schedule day arrays strictly', () => {
    expect(
      hasInvalidScheduleDays('2027-01-16', [
        { dayNumber: 2, date: '2027-01-15', startTime: '10:00', endTime: '' },
      ]),
    ).toBe(true);
    expect(
      hasInvalidScheduleDays('2027-01-16', [
        { dayNumber: 2, date: '2027-01-17', startTime: '', endTime: '' },
      ]),
    ).toBe(true);
    expect(
      hasInvalidScheduleDays('2027-01-16', [
        { dayNumber: 2, date: '2027-01-17', startTime: '10:00', endTime: '' },
      ]),
    ).toBe(false);

    expect(parseStrictScheduleDays('not-an-array')).toBeNull();
    expect(parseStrictScheduleDays([{ date: '2027-02-30', startTime: '09:00', endTime: '' }])).toBeNull();
    const tooMany = Array.from({ length: MAX_TOURNAMENT_DAYS + 1 }, (_, i) => ({
      date: `2027-01-${String(i + 1).padStart(2, '0')}`,
      startTime: '09:00',
      endTime: '',
    }));
    expect(parseStrictScheduleDays(tooMany)).toBeNull();
    expect(sanitizeScheduleDays(tooMany).length).toBe(MAX_TOURNAMENT_DAYS);
  });

  it('keeps isAfterTournamentDate active through the final scheduled day and formats multi-day date ranges', () => {
    const days: TournamentDay[] = [
      { dayNumber: 1, date: '2027-01-16', startTime: '09:00', endTime: '12:00' },
      { dayNumber: 2, date: '2027-01-17', startTime: '09:00', endTime: '12:00' },
      { dayNumber: 3, date: '2027-01-18', startTime: '09:00', endTime: '' },
    ];
    expect(lastScheduleDate('2027-01-16', days)).toBe('2027-01-18');
    expect(isAfterTournamentDate('2027-01-16', new Date(2027, 0, 17, 15, 0), days)).toBe(false);
    expect(isAfterTournamentDate('2027-01-16', new Date(2027, 0, 18, 22, 0), days)).toBe(false);
    expect(isAfterTournamentDate('2027-01-16', new Date(2027, 0, 19, 8, 0), days)).toBe(true);
    // Single-day behavior unchanged:
    expect(isAfterTournamentDate('2027-01-16', new Date(2027, 0, 17, 8, 0))).toBe(true);

    const single = formatFlyerDate('2027-01-16', 'en');
    expect(formatFlyerMultiDayDate('2027-01-16', undefined, 'en')).toBe(single);
    const rangeEn = formatFlyerMultiDayDate('2027-01-16', days, 'en');
    expect(rangeEn).toContain('16');
    expect(rangeEn).toContain('18');
    expect(rangeEn).toContain('2027');
  });
});

describe('Multi-day round scheduling & cumulative vs. per-day standings', () => {
  it('distributes rounds across explicit day time windows and keeps round-to-day mapping identical between organizer and spectator', () => {
    const days: TournamentDay[] = [
      { dayNumber: 1, date: '2027-01-16', startTime: '09:00', endTime: '09:45' },
      { dayNumber: 2, date: '2027-01-17', startTime: '10:00', endTime: '11:00' },
    ];
    // Total 6 games -> ~22 min per round: 2 rounds fit in 09:00-09:45 (44 min), Round 3+ rolls to Day 2 10:00!
    const orgSchedule = computeMultiDayRoundSchedule({
      config: { format: 'americano', scoreUnit: 'games', scoreMode: 'total', targetValue: 6, maxRounds: null },
      groupId: null,
      eventDate: '2027-01-16',
      startTime: '09:00',
      endTime: '09:45',
      scheduleDays: days,
      phase: 'live',
      currentRound: 3,
      roundNumbers: [1, 2, 3, 4],
      startedAt: new Date(2027, 0, 16, 9, 0).getTime(),
      roundCompletedAt: { '': { 1: new Date(2027, 0, 16, 9, 15).getTime() } },
    });
    const spectatorSchedule = computeMultiDayRoundSchedule({
      config: { format: 'americano', scoreUnit: 'games', scoreMode: 'total', targetValue: 6, maxRounds: null },
      groupId: null,
      eventDate: '2027-01-16',
      startTime: '09:00',
      endTime: '09:45',
      scheduleDays: days,
      phase: 'live',
      currentRound: 3,
      roundNumbers: [1, 2, 3, 4],
    });

    expect(orgSchedule.slots[1]?.dayNumber).toBe(1);
    expect(orgSchedule.slots[2]?.dayNumber).toBe(1);
    expect(orgSchedule.slots[3]?.dayNumber).toBe(2);
    expect(orgSchedule.slots[4]?.dayNumber).toBe(2);
    expect(orgSchedule.slots[3]?.time).toBe('10:00');
    expect(orgSchedule.currentDay).toBe(2);
    // Day assignment is 100% deterministic across organizer and spectator/TV!
    for (const r of [1, 2, 3, 4]) {
      expect(spectatorSchedule.slots[r]?.dayNumber).toBe(orgSchedule.slots[r]?.dayNumber);
    }
    expect(spectatorSchedule.currentDay).toBe(orgSchedule.currentDay);
  });

  it('splits open-ended multi-day schedules evenly when config.maxRounds is fixed', () => {
    const days: TournamentDay[] = [
      { dayNumber: 1, date: '2027-01-16', startTime: '18:00', endTime: '' },
      { dayNumber: 2, date: '2027-01-17', startTime: '10:00', endTime: '' },
    ];
    const schedule = computeMultiDayRoundSchedule({
      config: { format: 'mexicano', scoreUnit: 'games', scoreMode: 'total', targetValue: 6, maxRounds: 4 },
      groupId: null,
      eventDate: '2027-01-16',
      startTime: '18:00',
      endTime: '',
      scheduleDays: days,
      phase: 'live',
      currentRound: 3,
      roundNumbers: [1, 2, 3, 4],
    });
    expect(schedule.slots[1]?.dayNumber).toBe(1);
    expect(schedule.slots[2]?.dayNumber).toBe(1);
    expect(schedule.slots[3]?.dayNumber).toBe(2);
    expect(schedule.slots[4]?.dayNumber).toBe(2);
    expect(schedule.currentDay).toBe(2);
  });

  it('keeps open-ended 3-day Mexicano (maxRounds: null) dayNumber and currentDay identical across Live, TV, and single-round callers', () => {
    const days: TournamentDay[] = [
      { dayNumber: 1, date: '2027-01-16', startTime: '09:00', endTime: '' },
      { dayNumber: 2, date: '2027-01-17', startTime: '09:00', endTime: '' },
      { dayNumber: 3, date: '2027-01-18', startTime: '09:00', endTime: '' },
    ];
    // 16 games total -> 54 min/round -> fixed 180-min open-day block fits 3 rounds/day (1-3: Day 1, 4-6: Day 2, 7+: Day 3).
    const created = createTournament({ ...makeFixedTeamInput('mexicano'), targetValue: 16, maxRounds: null });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const state = { ...created.value, groupRounds: { '': 6 } };

    const base = {
      config: state.config,
      state,
      groupId: null,
      eventDate: '2027-01-16',
      startTime: '09:00',
      endTime: '',
      scheduleDays: days,
      phase: 'live' as const,
      currentRound: 6,
    };

    const liveResult = computeMultiDayRoundSchedule({ ...base, roundNumbers: [1, 2, 3, 4, 5, 6, 7, 8, 9] });
    const tvResult = computeMultiDayRoundSchedule({ ...base, roundNumbers: [1, 2, 3, 4, 5, 6, 7] });
    const singleResult = computeMultiDayRoundSchedule({ ...base, roundNumbers: [6] });
    const subsetResult = computeMultiDayRoundSchedule({ ...base, roundNumbers: [2, 5, 6] });

    // Exact repro check: Round 6 must be Day 2 in Live (1..9), TV (1..7), single ([6]), and subset ([2,5,6]).
    expect(liveResult.slots[6]?.dayNumber).toBe(2);
    expect(tvResult.slots[6]?.dayNumber).toBe(2);
    expect(singleResult.slots[6]?.dayNumber).toBe(2);
    expect(subsetResult.slots[6]?.dayNumber).toBe(2);

    expect(liveResult.currentDay).toBe(2);
    expect(tvResult.currentDay).toBe(liveResult.currentDay);
    expect(singleResult.currentDay).toBe(liveResult.currentDay);
    expect(subsetResult.currentDay).toBe(liveResult.currentDay);

    for (const r of [1, 2, 3, 4, 5, 6, 7]) {
      expect(tvResult.slots[r]?.dayNumber).toBe(liveResult.slots[r]?.dayNumber);
    }
    for (const r of [2, 5, 6]) {
      expect(subsetResult.slots[r]?.dayNumber).toBe(liveResult.slots[r]?.dayNumber);
    }
  });

  it('keeps open-ended 3-day Americano (maxRounds: null) dayNumber and currentDay identical across Live, TV, player-subset, and single-round callers', () => {
    const days: TournamentDay[] = [
      { dayNumber: 1, date: '2027-01-16', startTime: '09:00', endTime: '' },
      { dayNumber: 2, date: '2027-01-17', startTime: '09:00', endTime: '' },
      { dayNumber: 3, date: '2027-01-18', startTime: '09:00', endTime: '' },
    ];
    // 16 players = 8 fixed teams (28 matches) on 2 courts -> 14 planned rounds (Day 1: 1-5, Day 2: 6-10, Day 3: 11-14).
    const players = Array.from({ length: 16 }, (_, idx) => ({
      id: `p${idx + 1}`,
      name: `Player ${idx + 1}`,
      groupId: null,
    }));
    const created = createTournament({
      ...makeFixedTeamInput('americano'),
      players,
      maxRounds: null,
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const state = { ...created.value, groupRounds: { '': 6 } };

    const base = {
      config: state.config,
      state,
      groupId: null,
      eventDate: '2027-01-16',
      startTime: '09:00',
      endTime: '',
      scheduleDays: days,
      phase: 'live' as const,
      currentRound: 6,
    };

    const liveResult = computeMultiDayRoundSchedule({
      ...base,
      roundNumbers: Array.from({ length: 14 }, (_, i) => i + 1),
    });
    const tvResult = computeMultiDayRoundSchedule({ ...base, roundNumbers: [1, 2, 3, 4, 5, 6, 7] });
    const singleRound6 = computeMultiDayRoundSchedule({ ...base, roundNumbers: [6] });
    const singleRound11 = computeMultiDayRoundSchedule({ ...base, roundNumbers: [11] });
    const playerSubsetEta = computeAmericanoRoundEtas({
      state,
      groupId: null,
      eventDate: '2027-01-16',
      startTime: '09:00',
      endTime: '',
      scheduleDays: days,
      phase: 'live',
      roundNumbers: [2, 6, 11],
    });

    expect(liveResult.slots[2]?.dayNumber).toBe(1);
    expect(liveResult.slots[6]?.dayNumber).toBe(2);
    expect(liveResult.slots[11]?.dayNumber).toBe(3);

    expect(liveResult.currentDay).toBe(2);
    expect(tvResult.currentDay).toBe(liveResult.currentDay);
    expect(singleRound6.currentDay).toBe(liveResult.currentDay);
    expect(singleRound11.currentDay).toBe(liveResult.currentDay);
    expect(playerSubsetEta.currentDay).toBe(liveResult.currentDay);

    for (const r of [1, 2, 3, 4, 5, 6, 7]) {
      expect(tvResult.slots[r]?.dayNumber).toBe(liveResult.slots[r]?.dayNumber);
    }
    expect(singleRound6.slots[6]?.dayNumber).toBe(liveResult.slots[6]?.dayNumber);
    expect(singleRound11.slots[11]?.dayNumber).toBe(liveResult.slots[11]?.dayNumber);
    for (const r of [2, 6, 11]) {
      expect(playerSubsetEta.slots?.[r]?.dayNumber).toBe(liveResult.slots[r]?.dayNumber);
    }
  });

  it('preserves fixed teams across days and computes exact cumulative overall vs. per-day standings', () => {
    const created = createTournament(makeFixedTeamInput('mexicano'));
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    // Day 1: Round 1 (Team 1 p1/p2 wins 6-0, Team 3 p5/p6 wins 4-2)
    const r1 = generateRound(created.value);
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    let state = r1.value.state;
    const m1 = r1.value.round.matches[0]!;
    const m2 = r1.value.round.matches[1]!;
    // Verify fixed pairs stay intact
    expect([...m1.teamA].sort()).toEqual(['p1', 'p2']);
    let s = applyScore(state, m1.id, 6, 0);
    expect(s.ok).toBe(true);
    if (!s.ok) return;
    state = s.value;
    s = applyScore(state, m2.id, 4, 2);
    expect(s.ok).toBe(true);
    if (!s.ok) return;
    state = s.value;

    // Day 2: Round 2 (reverse winners so Day 2 leader differs from Day 1 leader!)
    const r2 = generateRound(state);
    expect(r2.ok).toBe(true);
    if (!r2.ok) return;
    state = r2.value.state;
    for (const match of r2.value.round.matches) {
      // Every match still uses fixed pairs (p1+p2, p3+p4, p5+p6, p7+p8)
      const pairA = [...match.teamA].sort().join('|');
      const pairB = [...match.teamB].sort().join('|');
      expect(['p1|p2', 'p3|p4', 'p5|p6', 'p7|p8']).toContain(pairA);
      expect(['p1|p2', 'p3|p4', 'p5|p6', 'p7|p8']).toContain(pairB);
      const res = applyScore(state, match.id, pairA === 'p1|p2' ? 1 : 5, pairA === 'p1|p2' ? 5 : 1);
      expect(res.ok).toBe(true);
      if (!res.ok) return;
      state = res.value;
    }

    const overall = computeTeamStandings(state);
    const day1 = computeTeamDayStandings(state, new Set([1]));
    const day2 = computeTeamDayStandings(state, new Set([2]));

    // Cumulative points == Day 1 points + Day 2 points for every fixed team!
    for (const row of overall) {
      const d1 = day1.find((entry) => entry.playerId === row.playerId)!;
      const d2 = day2.find((entry) => entry.playerId === row.playerId)!;
      expect(row.points).toBe(d1.points + d2.points);
      expect(row.played).toBe(d1.played + d2.played);
      expect(row.wins).toBe(d1.wins + d2.wins);
      expect(row.diff).toBe(d1.diff + d2.diff);
    }

    // Individual day standings helper also sums cleanly to overall individual standings
    const indOverall = computeStandings(state);
    const indDay1 = computeDayStandings(state, new Set([1]));
    const indDay2 = computeDayStandings(state, new Set([2]));
    for (const row of indOverall) {
      const d1 = indDay1.find((entry) => entry.playerId === row.playerId)!;
      const d2 = indDay2.find((entry) => entry.playerId === row.playerId)!;
      expect(row.points).toBe(d1.points + d2.points);
    }
  });

  it('keeps single-day Americano ETA behavior 100% unchanged when scheduleDays is omitted', () => {
    const created = createTournament(makeFixedTeamInput('americano'));
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const r1 = generateRound(created.value);
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;

    const etaSingle = computeAmericanoRoundEtas({
      state: r1.value.state,
      groupId: null,
      eventDate: '2027-01-16',
      startTime: '16:30',
      phase: 'upcoming',
      roundNumbers: [1, 2, 3],
    });
    expect(etaSingle.slots).toBeUndefined();
    expect(etaSingle.times[1]).toBe('16:30');
    expect(effectiveScheduleDays('2027-01-16', '16:30', '')).toHaveLength(1);
  });
});

describe('Multi-day D1 snapshot publish & public spectator/TV round-trip', () => {
  it('round-trips scheduleDays through PUT /api/t/:slug/snapshot and GET /api/t/:slug (draft and live) and keeps single-day rows backward compatible', async () => {
    const { d1 } = await createMemoryD1();
    const env = makeEnv(d1);

    const loginRes = await adminLoginPost({
      request: jsonReq('POST', '/api/admin/session', {
        email: 'admin@parahyba.test',
        password: 'super-admin-test-secret-32bytes!!',
      }),
      env,
      params: {},
      waitUntil: () => {},
    } as never);
    expect(loginRes.status).toBe(200);
    const adminCookie = extractCookies(loginRes);

    const created = createTournament(makeFixedTeamInput('americano'));
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const r1 = generateRound(created.value);
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;

    const scheduleDays: TournamentDay[] = [
      { dayNumber: 1, date: '2027-02-06', startTime: '09:00', endTime: '09:45' },
      { dayNumber: 2, date: '2027-02-07', startTime: '10:00', endTime: '13:00' },
    ];
    const draftTournament: StoredTournament = {
      id: 'weekend-cup',
      slug: 'weekend-cup',
      title: 'Weekend Team Cup',
      eventDate: '2027-02-06',
      completedAt: null,
      livestreams: {},
      engine: r1.value.state,
      phase: 'upcoming',
      startTime: '09:00',
      endTime: '09:45',
      scheduleDays,
      randomRounds: [],
      groupRandomRounds: {},
      queuedMatchIds: [],
      version: 1,
      isTest: false,
    };

    // 1. Publish multi-day draft -> public pre-start preview includes scheduleDays (still strips matches!)
    const snapDraft = buildTournamentSnapshot(draftTournament);
    expect(snapDraft.scheduleDays).toEqual(scheduleDays);
    const putDraft = await snapshotPut({
      request: jsonReq('PUT', '/api/t/weekend-cup/snapshot', snapDraft, adminCookie),
      env,
      params: { slug: 'weekend-cup' },
      waitUntil: () => {},
    } as never);
    expect(putDraft.status).toBe(200);

    const getDraft = await publicGet({
      request: jsonReq('GET', '/api/t/weekend-cup'),
      env,
      params: { slug: 'weekend-cup' },
      waitUntil: () => {},
    } as never);
    expect(getDraft.status).toBe(200);
    const draftJson = (await getDraft.json()) as Record<string, unknown>;
    const parsedDraft = parsePublicTournament(draftJson);
    expect(parsedDraft).not.toBeNull();
    expect(parsedDraft!.status).toBe('draft');
    expect(parsedDraft!.matches).toEqual([]);
    expect(parsedDraft!.scheduleDays).toEqual(scheduleDays);

    // 2. Publish live multi-day tournament -> spectator/TV restores exact scheduleDays
    const liveTournament: StoredTournament = { ...draftTournament, phase: 'live', version: 2 };
    const putLive = await snapshotPut({
      request: jsonReq('PUT', '/api/t/weekend-cup/snapshot', buildTournamentSnapshot(liveTournament), adminCookie),
      env,
      params: { slug: 'weekend-cup' },
      waitUntil: () => {},
    } as never);
    expect(putLive.status).toBe(200);

    const getLive = await publicGet({
      request: jsonReq('GET', '/api/t/weekend-cup'),
      env,
      params: { slug: 'weekend-cup' },
      waitUntil: () => {},
    } as never);
    expect(getLive.status).toBe(200);
    const parsedLive = parsePublicTournament(await getLive.json());
    expect(parsedLive?.scheduleDays).toEqual(scheduleDays);
    const restored = storedTournamentFromPublic(parsedLive!);
    expect(restored.scheduleDays).toEqual(scheduleDays);

    // 3. Single-day tournament omits scheduleDays on wire and stores NULL in D1
    const singleTournament: StoredTournament = {
      ...liveTournament,
      id: 'single-day-cup',
      slug: 'single-day-cup',
      scheduleDays: undefined,
    };
    const putSingle = await snapshotPut({
      request: jsonReq('PUT', '/api/t/single-day-cup/snapshot', buildTournamentSnapshot(singleTournament), adminCookie),
      env,
      params: { slug: 'single-day-cup' },
      waitUntil: () => {},
    } as never);
    expect(putSingle.status).toBe(200);
    const getSingle = await publicGet({
      request: jsonReq('GET', '/api/t/single-day-cup'),
      env,
      params: { slug: 'single-day-cup' },
      waitUntil: () => {},
    } as never);
    expect(getSingle.status).toBe(200);
    const singleJson = (await getSingle.json()) as Record<string, unknown>;
    expect(singleJson.scheduleDays).toBeUndefined();

    // 4. Rejects invalid scheduleDays in snapshot body with 400
    const badSnap = { ...snapDraft, scheduleDays: [{ date: '2027-99-99', startTime: '09:00', endTime: '' }] };
    const putBad = await snapshotPut({
      request: jsonReq('PUT', '/api/t/weekend-cup/snapshot', badSnap, adminCookie),
      env,
      params: { slug: 'weekend-cup' },
      waitUntil: () => {},
    } as never);
    expect(putBad.status).toBe(400);
  });
});
