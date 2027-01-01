import { describe, expect, it } from '@rstest/core';
import { onRequestPost as ensurePost } from '../../functions/api/organizers/ensure.ts';
import { onRequestGet as publicTournamentGet } from '../../functions/api/t/[slug].ts';
import { onRequestPut as snapshotPut } from '../../functions/api/t/[slug]/snapshot.ts';
import { createMemoryD1 } from './helpers/sqlite-d1.ts';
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
    const { d1 } = createMemoryD1();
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
    const get = await publicTournamentGet({
      request: new Request(ORIGIN + '/api/t/mg-log', { headers: { Origin: ORIGIN } }),
      env,
      params: { slug: 'mg-log' },
    });
    expect(get.status).toBe(200);
    const payload = (await get.json()) as { multiGroupOverrides?: Array<{ by: string; person: string; kind: string }> };
    expect(payload.multiGroupOverrides).toHaveLength(1);
    expect(payload.multiGroupOverrides![0]!.person).toBe('Carol');
    expect(payload.multiGroupOverrides![0]!.by).not.toBe('Forged Name');
    expect(payload.multiGroupOverrides![0]!.by.length).toBeGreaterThan(0);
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
