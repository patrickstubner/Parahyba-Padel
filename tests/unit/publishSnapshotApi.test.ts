import { describe, expect, it } from '@rstest/core';
import { onRequestPost as adminLoginPost } from '../../functions/api/admin/session.ts';
import { onRequestPost as ensurePost } from '../../functions/api/organizers/ensure.ts';
import { onRequestPost as createTournamentPost } from '../../functions/api/tournaments/index.ts';
import { onRequestGet as publicTournamentGet } from '../../functions/api/t/[slug].ts';
import { onRequestPut as snapshotPut } from '../../functions/api/t/[slug]/snapshot.ts';
import { createMemoryD1 } from './helpers/sqlite-d1.ts';
import type { Env, LiveSyncBinding } from '../../functions/types.ts';

const SIGNING = 'test-session-signing-key-32bytes!!';
const ADMIN_SECRET = 'super-admin-test-secret-32bytes!!';
const LIVE_SYNC_SECRET = 'live-sync-internal-secret-32bytes!!';
const ORIGIN = 'https://example.test';

function makeEnv(d1: Env['DB'], liveSync?: LiveSyncBinding): Env {
  return {
    DB: d1,
    SESSION_SIGNING_KEY: SIGNING,
    SESSION_TTL_SECONDS: '86400',
    SUPER_ADMIN_SECRET: ADMIN_SECRET,
    ADMIN_EMAIL: 'admin@parahyba.test',
    ADMIN_PASSWORD: ADMIN_SECRET,
    ...(liveSync ? { LIVE_SYNC: liveSync, LIVE_SYNC_INTERNAL_SECRET: LIVE_SYNC_SECRET } : {}),
  };
}

function jsonReq(method: 'POST' | 'PUT', path: string, body: unknown, cookie?: string): Request {
  const headers = new Headers({
    'Content-Type': 'application/json',
    Origin: ORIGIN,
  });
  if (cookie) {
    headers.set('Cookie', cookie);
  }
  return new Request(`${ORIGIN}${path}`, { method, headers, body: JSON.stringify(body) });
}

function extractCookies(response: Response): string {
  const raw = response.headers.get('Set-Cookie') ?? '';
  const parts = raw
    .split(/,(?=\s*[a-zA-Z0-9_-]+=)/)
    .map((segment) => segment.trim().split(';')[0] ?? '')
    .filter(Boolean);
  return parts.join('; ');
}

function sampleLiveSnapshot(overrides: Record<string, unknown> = {}) {
  return {
    title: 'Parahyba Mexicano',
    eventDate: '2026-12-27',
    format: 'mexicano',
    status: 'live',
    scoreUnit: 'games',
    scoreMode: 'total',
    targetValue: 6,
    startTime: '18:00',
    endTime: '21:00',
    revision: 3,
    pairingMode: 'mexicano_ranked',
    groups: [
      { id: 'g1', name: 'Grupo A', courtCount: 1 },
      { id: 'g2', name: 'Grupo B', courtCount: 1 },
    ],
    courts: [
      { number: 1, name: 'Quadra 1', livestreamUrl: 'https://youtube.com/live/quadra1' },
      { number: 2, name: 'Quadra 2', livestreamUrl: null },
    ],
    players: [
      { id: 'p1', name: 'Patrick Stubner', groupId: 'g1', active: true, joinedFromRound: 1 },
      { id: 'p2', name: 'Lucas Mendes', groupId: 'g1', active: true, joinedFromRound: 1 },
      { id: 'p3', name: 'Camila Rocha', groupId: 'g1', active: true, joinedFromRound: 1 },
      { id: 'p4', name: 'Rafael Silva', groupId: 'g1', active: true, joinedFromRound: 1 },
      { id: 'p5', name: 'Ana Costa', groupId: 'g2', active: true, joinedFromRound: 1 },
      { id: 'p6', name: 'Bruno Lima', groupId: 'g2', active: true, joinedFromRound: 1 },
      { id: 'p7', name: 'Clara Dias', groupId: 'g2', active: true, joinedFromRound: 1 },
      { id: 'p8', name: 'Diego Alves', groupId: 'g2', active: true, joinedFromRound: 1 },
    ],
    matches: [
      {
        id: 'm1',
        groupId: 'g1',
        roundNumber: 1,
        courtNumber: 1,
        teamA: ['p1', 'p2'],
        teamB: ['p3', 'p4'],
        scoreA: 6,
        scoreB: 4,
        status: 'done',
      },
      {
        id: 'm2',
        groupId: 'g2',
        roundNumber: 1,
        courtNumber: 2,
        teamA: ['p5', 'p6'],
        teamB: ['p7', 'p8'],
        scoreA: 5,
        scoreB: 5,
        status: 'done',
        voided: true,
        stage: 'placement',
        placementRank: 5,
      },
    ],
    groupRounds: { g1: 1, g2: 1 },
    ...overrides,
  };
}

describe('PUT /api/t/:slug/snapshot', () => {
  it('returns 401 for unauthenticated requests', async () => {
    const { d1 } = createMemoryD1();
    const res = await snapshotPut({
      request: jsonReq('PUT', '/api/t/t1798320806766/snapshot', sampleLiveSnapshot()),
      env: makeEnv(d1),
      params: { slug: 't1798320806766' },
    });
    expect(res.status).toBe(401);
  });

  it('returns 403 for an organizer of a different tournament', async () => {
    const { d1 } = createMemoryD1();
    const env = makeEnv(d1);

    const ownerA = await ensurePost({
      request: jsonReq('POST', '/api/organizers/ensure', { slug: 'club-a', title: 'Club A', ownerName: 'Owner A' }),
      env,
    });
    expect(ownerA.status).toBe(200);

    const ownerB = await ensurePost({
      request: jsonReq('POST', '/api/organizers/ensure', { slug: 'club-b', title: 'Club B', ownerName: 'Owner B' }),
      env,
    });
    expect(ownerB.status).toBe(200);
    const cookieB = extractCookies(ownerB);

    const forbiddenRes = await snapshotPut({
      request: jsonReq('PUT', '/api/t/club-a/snapshot', sampleLiveSnapshot(), cookieB),
      env,
      params: { slug: 'club-a' },
    });
    expect(forbiddenRes.status).toBe(403);
  });

  it('returns 400 for invalid snapshot payloads', async () => {
    const { d1 } = createMemoryD1();
    const env = makeEnv(d1);
    const owner = await ensurePost({
      request: jsonReq('POST', '/api/organizers/ensure', { slug: 'club-bad', title: 'Club Bad', ownerName: 'Ana' }),
      env,
    });
    const cookie = extractCookies(owner);

    const badFormat = await snapshotPut({
      request: jsonReq('PUT', '/api/t/club-bad/snapshot', sampleLiveSnapshot({ format: 'invalid' }), cookie),
      env,
      params: { slug: 'club-bad' },
    });
    expect(badFormat.status).toBe(400);

    const badStatus = await snapshotPut({
      request: jsonReq('PUT', '/api/t/club-bad/snapshot', sampleLiveSnapshot({ status: 'hacked' }), cookie),
      env,
      params: { slug: 'club-bad' },
    });
    expect(badStatus.status).toBe(400);

    const badLivestream = await snapshotPut({
      request: jsonReq(
        'PUT',
        '/api/t/club-bad/snapshot',
        sampleLiveSnapshot({ courts: [{ number: 1, name: 'Q1', livestreamUrl: 'http://insecure.test' }] }),
        cookie,
      ),
      env,
      params: { slug: 'club-bad' },
    });
    expect(badLivestream.status).toBe(400);
  });

  it('transitions a draft tournament to live, persists all D1 rows, notifies live-sync, and serves 200 to unauthenticated spectators', async () => {
    const { d1 } = createMemoryD1();
    const publishedUrls: string[] = [];
    const liveSync: LiveSyncBinding = {
      async fetch(input) {
        publishedUrls.push(typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url);
        return new Response('ok', { status: 200 });
      },
    };
    const env = makeEnv(d1, liveSync);

    const owner = await ensurePost({
      request: jsonReq('POST', '/api/organizers/ensure', { slug: 'owner-home', title: 'Owner Home', ownerName: 'Patrick' }),
      env,
    });
    expect(owner.status).toBe(200);
    const ownerCookie = extractCookies(owner);

    // Create a new tournament via POST /api/tournaments (starts as status = 'draft', empty shell).
    const created = await createTournamentPost({
      request: jsonReq(
        'POST',
        '/api/tournaments',
        { id: 't1798320806766', slug: 't1798320806766', title: 'Parahyba Mexicano', format: 'mexicano' },
        ownerCookie,
      ),
      env,
    });
    expect(created.status).toBe(201);

    // Before live publish, public draft serves a pre-start preview (200, status 'draft', no matches or rounds).
    const before = await publicTournamentGet({
      request: new Request(`${ORIGIN}/api/t/t1798320806766`),
      env,
      params: { slug: 't1798320806766' },
    });
    expect(before.status).toBe(200);
    const beforeBody = (await before.json()) as { status: string; matches: unknown[]; groupRounds: Record<string, number> };
    expect(beforeBody.status).toBe('draft');
    expect(beforeBody.matches).toEqual([]);
    expect(beforeBody.groupRounds).toEqual({});

    // Authorized organizer publishes live snapshot.
    const putRes = await snapshotPut({
      request: jsonReq('PUT', '/api/t/t1798320806766/snapshot', sampleLiveSnapshot(), ownerCookie),
      env,
      params: { slug: 't1798320806766' },
    });
    expect(putRes.status).toBe(200);
    const putBody = (await putRes.json()) as { ok: boolean; slug: string; status: string; version: number; updatedAt: string };
    expect(putBody.ok).toBe(true);
    expect(putBody.slug).toBe('t1798320806766');
    expect(putBody.status).toBe('live');
    expect(putBody.version).toBe(2);
    expect(publishedUrls).toContain('https://live-sync.internal/internal/t/t1798320806766/publish');

    // Unauthenticated spectator GET returns 200 with exact players, groups, courts, matches, scores, voided & stage!
    const after = await publicTournamentGet({
      request: new Request(`${ORIGIN}/api/t/t1798320806766`),
      env,
      params: { slug: 't1798320806766' },
    });
    expect(after.status).toBe(200);
    expect(after.headers.get('ETag')).toBe('"2"');
    const pub = (await after.json()) as {
      slug: string;
      title: string;
      status: string;
      format: string;
      mexicanoOption?: string;
      groups: Array<{ id: string; name: string }>;
      courts: Array<{ number: number; name: string; livestreamUrl: string | null }>;
      players: Array<{ id: string; name: string; groupId: string | null }>;
      matches: Array<{
        id: string;
        teamA: [string, string];
        teamB: [string, string];
        scoreA: number | null;
        scoreB: number | null;
        voided?: boolean;
        stage?: string;
        placementRank?: number;
      }>;
      groupRounds: Record<string, number>;
    };
    expect(pub.slug).toBe('t1798320806766');
    expect(pub.title).toBe('Parahyba Mexicano');
    expect(pub.status).toBe('live');
    expect(pub.format).toBe('mexicano');
    expect(pub.mexicanoOption).toBe('ranked');
    expect(pub.groups).toEqual([
      { id: 'g1', name: 'Grupo A' },
      { id: 'g2', name: 'Grupo B' },
    ]);
    expect(pub.courts[0]?.livestreamUrl).toBe('https://youtube.com/live/quadra1');
    expect(pub.players).toHaveLength(8);
    expect(pub.players.find((p) => p.id === 'p1')?.name).toBe('Patrick Stubner');
    expect(pub.matches).toHaveLength(2);
    expect(pub.matches[0]).toMatchObject({ id: 'm1', teamA: ['p1', 'p2'], teamB: ['p3', 'p4'], scoreA: 6, scoreB: 4 });
    expect(pub.matches[1]).toMatchObject({ id: 'm2', voided: true, stage: 'placement', placementRank: 5 });
    expect(pub.groupRounds).toMatchObject({ g1: 1, g2: 1 });
  });

  it('allows two separate tournaments to publish identical local player/group/match IDs without PK collisions', async () => {
    const { d1 } = createMemoryD1();
    const env = makeEnv(d1);

    const adminLogin = await adminLoginPost({
      request: jsonReq('POST', '/api/admin/session', { email: 'admin@parahyba.test', password: ADMIN_SECRET }),
      env,
    });
    expect(adminLogin.status).toBe(200);
    const adminCookie = extractCookies(adminLogin);

    const put1 = await snapshotPut({
      request: jsonReq('PUT', '/api/t/tour-one/snapshot', sampleLiveSnapshot({ id: 'tour-one', title: 'Tour One' }), adminCookie),
      env,
      params: { slug: 'tour-one' },
    });
    const put2 = await snapshotPut({
      request: jsonReq('PUT', '/api/t/tour-two/snapshot', sampleLiveSnapshot({ id: 'tour-two', title: 'Tour Two' }), adminCookie),
      env,
      params: { slug: 'tour-two' },
    });
    expect(put1.status).toBe(200);
    expect(put2.status).toBe(200);

    const get1 = await publicTournamentGet({
      request: new Request(`${ORIGIN}/api/t/tour-one`),
      env,
      params: { slug: 'tour-one' },
    });
    const get2 = await publicTournamentGet({
      request: new Request(`${ORIGIN}/api/t/tour-two`),
      env,
      params: { slug: 'tour-two' },
    });
    expect(get1.status).toBe(200);
    expect(get2.status).toBe(200);
    expect(((await get1.json()) as { title: string }).title).toBe('Tour One');
    expect(((await get2.json()) as { title: string }).title).toBe('Tour Two');
  });

  it('keeps private test tournaments hidden from unauthenticated GET even after publishing live', async () => {
    const { d1 } = createMemoryD1();
    const env = makeEnv(d1);

    const adminLogin = await adminLoginPost({
      request: jsonReq('POST', '/api/admin/session', { email: 'admin@parahyba.test', password: ADMIN_SECRET }),
      env,
    });
    const adminCookie = extractCookies(adminLogin);

    const created = await createTournamentPost({
      request: jsonReq(
        'POST',
        '/api/tournaments',
        { id: 'priv-1', slug: 'priv-live-test', title: 'Private Live', format: 'mexicano', isPrivateTest: true },
        adminCookie,
      ),
      env,
    });
    expect(created.status).toBe(201);
    const createdBody = (await created.json()) as { tournament: { privateViewKey: string } };
    const viewKey = createdBody.tournament.privateViewKey;

    const putRes = await snapshotPut({
      request: jsonReq(
        'PUT',
        '/api/t/priv-live-test/snapshot',
        sampleLiveSnapshot({ title: 'Private Live', isPrivateTest: true }),
        adminCookie,
      ),
      env,
      params: { slug: 'priv-live-test' },
    });
    expect(putRes.status).toBe(200);

    // Unauthenticated spectator still gets 404.
    const anonGet = await publicTournamentGet({
      request: new Request(`${ORIGIN}/api/t/priv-live-test`),
      env,
      params: { slug: 'priv-live-test' },
    });
    expect(anonGet.status).toBe(404);

    // Spectator with X-Test-Key gets 200 with all published players.
    const keyGet = await publicTournamentGet({
      request: new Request(`${ORIGIN}/api/t/priv-live-test`, { headers: { 'X-Test-Key': viewKey } }),
      env,
      params: { slug: 'priv-live-test' },
    });
    expect(keyGet.status).toBe(200);
    expect(((await keyGet.json()) as { players: unknown[] }).players).toHaveLength(8);
  });
});
