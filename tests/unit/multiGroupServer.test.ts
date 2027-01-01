import { describe, expect, it } from '@rstest/core';
import { onRequestPost as ensurePost } from '../../functions/api/organizers/ensure.ts';
import { onRequestGet as publicTournamentGet } from '../../functions/api/t/[slug].ts';
import { onRequestPut as snapshotPut } from '../../functions/api/t/[slug]/snapshot.ts';
import { createMemoryD1 } from './helpers/sqlite-d1.ts';
import type { DatabaseSync } from 'node:sqlite';
import type { Env } from '../../functions/types.ts';

const ORIGIN = 'https://example.test';

function makeEnv(d1: Env['DB']): Env {
  return {
    DB: d1,
    SESSION_SIGNING_KEY: 'test-session-signing-key-32bytes!!',
    SESSION_TTL_SECONDS: '86400',
    SUPER_ADMIN_SECRET: 'super-admin-test-secret-32bytes!!',
    ADMIN_EMAIL: 'admin@parahyba.test',
    ADMIN_PASSWORD: 'super-admin-test-secret-32bytes!!',
  };
}

function jsonReq(method: 'POST' | 'PUT', path: string, body: unknown, cookie?: string): Request {
  const headers = new Headers({ 'Content-Type': 'application/json', Origin: ORIGIN });
  if (cookie) headers.set('Cookie', cookie);
  return new Request(ORIGIN + path, { method, headers, body: JSON.stringify(body) });
}

function cookies(response: Response): string {
  const raw = response.headers.get('Set-Cookie') ?? '';
  return raw
    .split(/,(?=\s*[a-zA-Z0-9_-]+=)/)
    .map((segment) => segment.trim().split(';')[0] ?? '')
    .filter(Boolean)
    .join('; ');
}

function snapshot(overrides: Record<string, unknown> = {}) {
  return {
    title: 'Multi group',
    eventDate: '2027-01-10',
    format: 'mexicano',
    status: 'live',
    scoreUnit: 'games',
    scoreMode: 'total',
    targetValue: 6,
    revision: 1,
    pairingMode: 'mexicano_ranked',
    groups: [
      { id: 'men', name: 'Men', courtCount: 1 },
      { id: 'mix', name: 'Mix', courtCount: 1 },
    ],
    courts: [
      { number: 1, name: 'Quadra 1', livestreamUrl: null },
      { number: 2, name: 'Quadra 2', livestreamUrl: null },
    ],
    players: [
      { id: 'p1', name: 'Carol', groupId: 'men', active: true, joinedFromRound: 1 },
      { id: 'p2', name: 'B', groupId: 'men', active: true, joinedFromRound: 1 },
      { id: 'p3', name: 'C', groupId: 'men', active: true, joinedFromRound: 1 },
      { id: 'p4', name: 'D', groupId: 'men', active: true, joinedFromRound: 1 },
      { id: 'p1__mg1', name: 'Carol', groupId: 'mix', active: true, joinedFromRound: 1 },
      { id: 'x2', name: 'E', groupId: 'mix', active: true, joinedFromRound: 1 },
      { id: 'x3', name: 'F', groupId: 'mix', active: true, joinedFromRound: 1 },
      { id: 'x4', name: 'G', groupId: 'mix', active: true, joinedFromRound: 1 },
    ],
    matches: [
      { id: 'men-r1-c1', groupId: 'men', roundNumber: 1, courtNumber: 1, teamA: ['p1', 'p2'], teamB: ['p3', 'p4'], scoreA: null, scoreB: null, status: 'scheduled' },
      { id: 'mix-r1-c2', groupId: 'mix', roundNumber: 1, courtNumber: 2, teamA: ['x2', 'x3'], teamB: ['x4', 'p1__mg1'], scoreA: null, scoreB: null, status: 'scheduled' },
    ],
    groupRounds: { men: 1, mix: 1 },
    ...overrides,
  };
}

async function owner(env: Env, slug: string): Promise<string> {
  const res = await ensurePost({
    request: jsonReq('POST', '/api/organizers/ensure', { slug, title: 'Club', ownerName: 'Owner Club' }),
    env,
  });
  expect(res.status).toBe(200);
  return cookies(res);
}

describe('multi-group server checks on snapshot publish', () => {
  it('rejects a live snapshot where one person has unfinished matches in two groups', async () => {
    const { d1 } = createMemoryD1();
    const env = makeEnv(d1);
    const cookie = await owner(env, 'mg-clash');
    const res = await snapshotPut({ request: jsonReq('PUT', '/api/t/mg-clash/snapshot', snapshot(), cookie), env, params: { slug: 'mg-clash' } });
    expect(res.status).toBe(409);
  });

  it('stores the override log durably and attributes new entries to the authenticated organizer', async () => {
    const { d1, sqlite } = createMemoryD1();
    const env = makeEnv(d1);
    const cookie = await owner(env, 'mg-log');
    const body = snapshot({
      matches: [
        { id: 'men-r1-c1', groupId: 'men', roundNumber: 1, courtNumber: 1, teamA: ['p1', 'p2'], teamB: ['p3', 'p4'], scoreA: 4, scoreB: 2, status: 'done', finishSeq: 1 },
        { id: 'mix-r1-c2', groupId: 'mix', roundNumber: 1, courtNumber: 2, teamA: ['x2', 'x3'], teamB: ['x4', 'p1__mg1'], scoreA: null, scoreB: null, status: 'scheduled' },
      ],
      multiGroupOverrides: [
        { at: '2027-01-01T20:00:00.000Z', by: 'Forged Name', kind: 'round', groupId: 'mix', roundNumber: 1, matchIds: ['mix-r1-c2'], person: 'Carol' },
      ],
    });
    const res = await snapshotPut({ request: jsonReq('PUT', '/api/t/mg-log/snapshot', body, cookie), env, params: { slug: 'mg-log' } });
    expect(res.status).toBe(200);
    const stored = storedLog(sqlite, 'mg-log');
    expect(stored).toHaveLength(1);
    expect(stored[0]!.person).toBe('Carol');
    expect(stored[0]!.by).not.toBe('Forged Name');
    expect(stored[0]!.by.length).toBeGreaterThan(0);
  });

  it('rejects override writes from unauthenticated clients', async () => {
    const { d1 } = createMemoryD1();
    const env = makeEnv(d1);
    const res = await snapshotPut({
      request: jsonReq('PUT', '/api/t/mg-anon/snapshot', snapshot({ multiGroupOverrides: [] })),
      env,
      params: { slug: 'mg-anon' },
    });
    expect(res.status).toBe(401);
  });
});

type LogEntry = { at: string; by: string; kind: string; groupId: string | null; roundNumber: number | null; matchIds: string[]; person: string };

function storedLog(sqlite: DatabaseSync, slug: string): LogEntry[] {
  const row = sqlite.prepare('SELECT multi_group_overrides FROM tournaments WHERE slug = ?').get(slug) as
    | { multi_group_overrides: string | null }
    | undefined;
  return row?.multi_group_overrides ? (JSON.parse(row.multi_group_overrides) as LogEntry[]) : [];
}

function doneMatches() {
  return [
    { id: 'men-r1-c1', groupId: 'men', roundNumber: 1, courtNumber: 1, teamA: ['p1', 'p2'], teamB: ['p3', 'p4'], scoreA: 4, scoreB: 2, status: 'done', finishSeq: 1 },
    { id: 'mix-r1-c2', groupId: 'mix', roundNumber: 1, courtNumber: 2, teamA: ['x2', 'x3'], teamB: ['x4', 'p1__mg1'], scoreA: null, scoreB: null, status: 'scheduled' },
  ];
}

function entry(at: string, person: string, extra: Record<string, unknown> = {}) {
  return { at, by: 'Forged Name', kind: 'round', groupId: 'mix', roundNumber: 1, matchIds: ['mix-r1-c2'], person, ...extra };
}

async function publish(env: Env, slug: string, cookie: string, overrides: unknown, revision = 1) {
  const res = await snapshotPut({
    request: jsonReq('PUT', '/api/t/' + slug + '/snapshot', snapshot({ matches: doneMatches(), revision, multiGroupOverrides: overrides }), cookie),
    env,
    params: { slug },
  });
  expect(res.status).toBe(200);
}

async function publicGet(env: Env, slug: string, cookie?: string) {
  const headers = new Headers({ Origin: ORIGIN });
  if (cookie) headers.set('Cookie', cookie);
  return publicTournamentGet({ request: new Request(ORIGIN + '/api/t/' + slug, { headers }), env, params: { slug } });
}

describe('multi-group override log privacy and append-only storage', () => {
  it('never exposes the override log or the organizer name on the public tournament endpoint', async () => {
    const { d1, sqlite } = createMemoryD1();
    const env = makeEnv(d1);
    const cookie = await owner(env, 'mg-private-log');
    await publish(env, 'mg-private-log', cookie, [entry('2027-01-01T20:00:00.000Z', 'Carol')]);
    const stored = storedLog(sqlite, 'mg-private-log');
    expect(stored).toHaveLength(1);
    const organizerName = stored[0]!.by;
    expect(organizerName.length).toBeGreaterThan(0);

    for (const withCookie of [undefined, cookie]) {
      const res = await publicGet(env, 'mg-private-log', withCookie);
      expect(res.status).toBe(200);
      const text = await res.text();
      const payload = JSON.parse(text) as Record<string, unknown>;
      expect('multiGroupOverrides' in payload).toBe(false);
      expect(text).not.toContain('multiGroupOverrides');
      expect(text).not.toContain('multi_group_overrides');
      expect(text).not.toContain(organizerName);
    }
  });

  it('keeps stored entries when a publisher sends an empty or partial list', async () => {
    const { d1, sqlite } = createMemoryD1();
    const env = makeEnv(d1);
    const cookie = await owner(env, 'mg-append');
    const first = entry('2027-01-01T20:00:00.000Z', 'Carol');
    const second = entry('2027-01-01T20:10:00.000Z', 'Carol', { kind: 'substitution' });
    await publish(env, 'mg-append', cookie, [first, second]);
    const before = storedLog(sqlite, 'mg-append');
    expect(before).toHaveLength(2);

    await publish(env, 'mg-append', cookie, [], 2);
    expect(storedLog(sqlite, 'mg-append')).toEqual(before);

    await publish(env, 'mg-append', cookie, [second], 3);
    expect(storedLog(sqlite, 'mg-append')).toEqual(before);
  });

  it('appends only new entries, deduplicates by stable key and never rewrites stored entries', async () => {
    const { d1, sqlite } = createMemoryD1();
    const env = makeEnv(d1);
    const cookie = await owner(env, 'mg-dedupe');
    const first = entry('2027-01-01T20:00:00.000Z', 'Carol');
    await publish(env, 'mg-dedupe', cookie, [first]);
    const before = storedLog(sqlite, 'mg-dedupe');
    const author = before[0]!.by;

    // Same key with a different client author: ignored, stored entry unchanged.
    const rewritten = { ...first, by: 'Someone Else' };
    const third = entry('2027-01-01T20:20:00.000Z', 'Carol', { roundNumber: 2 });
    await publish(env, 'mg-dedupe', cookie, [rewritten, third, third], 2);
    const after = storedLog(sqlite, 'mg-dedupe');
    expect(after).toHaveLength(2);
    expect(after[0]).toEqual(before[0]);
    expect(after[0]!.by).toBe(author);
    expect(after[1]!.at).toBe('2027-01-01T20:20:00.000Z');
    expect(after[1]!.by).toBe(author);
    expect(after[1]!.by).not.toBe('Forged Name');
  });

  it('caps the log size without dropping entries that are already stored', async () => {
    const { d1, sqlite } = createMemoryD1();
    const env = makeEnv(d1);
    const cookie = await owner(env, 'mg-cap');
    const many = Array.from({ length: 200 }, (_, i) =>
      entry(new Date(Date.UTC(2027, 0, 1, 10, 0, i)).toISOString(), 'Carol', { roundNumber: (i % 900) + 1 }),
    );
    await publish(env, 'mg-cap', cookie, many);
    const before = storedLog(sqlite, 'mg-cap');
    expect(before).toHaveLength(200);

    await publish(env, 'mg-cap', cookie, [...many, entry('2027-01-02T08:00:00.000Z', 'Carol', { roundNumber: 5 })], 2);
    expect(storedLog(sqlite, 'mg-cap')).toEqual(before);

    await publish(env, 'mg-cap', cookie, [], 3);
    expect(storedLog(sqlite, 'mg-cap')).toEqual(before);
  });
});
