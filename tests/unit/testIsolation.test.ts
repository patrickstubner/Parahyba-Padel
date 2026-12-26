import { describe, expect, it } from '@rstest/core';
import { onRequestPost as ensurePost } from '../../functions/api/organizers/ensure.ts';
import { onRequestGet as publicGet } from '../../functions/api/t/[slug].ts';
import { onRequestGet as listGet, onRequestPost as createPost } from '../../functions/api/tournaments/index.ts';
import { onRequestDelete as deleteTournament } from '../../functions/api/tournaments/[id].ts';
import { onRequestDelete as adminDelete } from '../../functions/api/admin/tournaments/[id].ts';
import { onRequestPost as adminLogin } from '../../functions/api/admin/session.ts';
import { onRequestGet as wsGet } from '../../functions/ws/t/[slug].ts';
import { onRequestGet as organizersGet } from '../../functions/api/organizers/index.ts';
import { handleLiveSyncRequest } from '../../workers/live-sync/src/index.ts';
import { createMemoryD1 } from './helpers/sqlite-d1.ts';
import { createNamespace, liveSyncEnv } from './helpers/live-sync-harness.ts';
import type { Env } from '../../functions/types.ts';
import type { DatabaseSync } from 'node:sqlite';

const SIGNING = 'test-session-signing-key-32bytes!!';
const ADMIN_SECRET = 'super-admin-secret-value-32bytes!';
const ADMIN_EMAIL = 'admin@example.com';
const LIVE_SECRET = 'live-sync-internal-secret-32bytes!!';
const ORIGIN = 'https://example.test';

function envFor(d1: Env['DB'], extra: Partial<Env> = {}): Env {
  return { DB: d1, SESSION_SIGNING_KEY: SIGNING, SUPER_ADMIN_SECRET: ADMIN_SECRET, ADMIN_EMAIL: ADMIN_EMAIL, SESSION_TTL_SECONDS: '86400', ...extra };
}

function jsonRequest(path: string, body: unknown, cookie?: string, method = 'POST'): Request {
  const headers = new Headers({
    'Content-Type': 'application/json',
    Origin: ORIGIN,
  });
  if (cookie) {
    headers.set('Cookie', cookie);
  }
  return new Request(`${ORIGIN}${path}`, { method, headers, body: JSON.stringify(body) });
}

function cookieFrom(response: Response, name: string): string {
  const raw = response.headers.get('Set-Cookie') ?? '';
  const match = new RegExp(`${name}=([^;]+)`).exec(raw);
  return match?.[1] ? `${name}=${match[1]}` : '';
}

function seedTestTournament(sqlite: DatabaseSync) {
  sqlite
    .prepare(
      `INSERT INTO tournaments (
        id, slug, title, event_date, format, score_unit, score_mode, target_value, status, version, is_test, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run('test-1', 'hidden-test', 'Hidden Test', '2026-12-25', 'americano', 'games', 'total', 6, 'live', 1, 1, '2026-12-25T00:00:00Z');
  sqlite
    .prepare('INSERT INTO players (id, tournament_id, group_id, name, active, joined_from_round) VALUES (?, ?, ?, ?, ?, ?)')
    .run('tp1', 'test-1', null, 'Secret Player', 1, 1);
}

describe('is_test isolation', () => {
  it('hides test tournaments from spectator, organizer, websocket, and live-sync endpoints', async () => {
    const { d1, sqlite } = createMemoryD1();
    seedTestTournament(sqlite);
    const env = envFor(d1);

    const spectator = await publicGet({
      request: new Request(`${ORIGIN}/api/t/hidden-test`),
      env,
      params: { slug: 'hidden-test' },
    });
    expect(spectator.status).toBe(404);
    expect(await spectator.json()).toEqual({ error: 'not_found' });

    const ensure = await ensurePost({
      request: jsonRequest('/api/organizers/ensure', { slug: 'hidden-test', title: 'Hidden Test', ownerName: 'Ana Owner', is_test: 1 }),
      env,
    });
    expect(ensure.status).toBe(409);

    const organizers = await organizersGet({
      request: new Request(`${ORIGIN}/api/organizers`, { headers: { Cookie: cookieFrom(ensure, 'pp_org_session') } }),
      env,
    });
    expect(organizers.status).toBeGreaterThanOrEqual(400);

    const ws = await wsGet({
      request: new Request(`${ORIGIN}/ws/t/hidden-test`, { headers: { Upgrade: 'websocket' } }),
      env: { ...env, LIVE_SYNC: { fetch: async () => new Response('should-not-forward') } },
      params: { slug: 'hidden-test' },
    });
    expect(ws.status).toBe(404);

    const { namespace } = createNamespace({} as never);
    const live = await handleLiveSyncRequest(
      new Request('https://live.example/ws/t/hidden-test', { headers: { Upgrade: 'websocket' } }),
      liveSyncEnv(d1, LIVE_SECRET, namespace),
    );
    expect(live.status).toBe(404);
  });

  it('never lets a non-admin caller spoof is_test or read, list, or delete a guessed test id', async () => {
    const { d1, sqlite } = createMemoryD1();
    seedTestTournament(sqlite);
    const env = envFor(d1);
    const boot = await ensurePost({
      request: jsonRequest('/api/organizers/ensure', { slug: 'club-open', title: 'Club Open', ownerName: 'Ana Owner' }),
      env,
    });
    expect(boot.status).toBe(200);
    const cookie = cookieFrom(boot, 'pp_org_session');

    const created = await createPost({
      request: jsonRequest('/api/tournaments', { id: 'club-2', slug: 'club-two', title: 'Club Two', isTest: true, is_test: 1 }, cookie),
      env,
    });
    expect(created.status).toBe(201);
    const createdBody = (await created.json()) as { tournament: { isTest: boolean } };
    expect(createdBody.tournament.isTest).toBe(false);
    const stored = sqlite.prepare('SELECT is_test FROM tournaments WHERE id = ?').get('club-2') as { is_test: number };
    expect(stored.is_test).toBe(0);

    const listed = await listGet({
      request: new Request(`${ORIGIN}/api/tournaments`, { headers: { Cookie: cookie } }),
      env,
    });
    expect(listed.status).toBe(200);
    const listBody = (await listed.json()) as { tournaments: Array<{ id: string; isTest: boolean }> };
    expect(listBody.tournaments.every((row) => row.isTest === false)).toBe(true);
    expect(listBody.tournaments.some((row) => row.id === 'test-1')).toBe(false);

    const guessed = await deleteTournament({
      request: new Request(`${ORIGIN}/api/tournaments/test-1`, { method: 'DELETE', headers: { Origin: ORIGIN, Cookie: cookie } }),
      env,
      params: { id: 'test-1' },
    });
    expect(guessed.status).toBe(404);

    const adminGuess = await adminDelete({
      request: new Request(`${ORIGIN}/api/admin/tournaments/test-1`, { method: 'DELETE', headers: { Origin: ORIGIN } }),
      env,
      params: { id: 'test-1' },
    });
    expect(adminGuess.status).toBe(401);

    const stillThere = sqlite.prepare('SELECT id FROM tournaments WHERE id = ?').get('test-1') as { id: string } | undefined;
    expect(stillThere?.id).toBe('test-1');
  });

  it('lets Super-Admin create, list, and delete is_test tournaments and cascade child rows', async () => {
    const { d1, sqlite } = createMemoryD1();
    const env = envFor(d1);
    const login = await adminLogin({
      request: jsonRequest('/api/admin/session', { email: ADMIN_EMAIL, password: ADMIN_SECRET }),
      env,
    });
    const cookie = cookieFrom(login, 'pp_admin_session');

    const created = await createPost({
      request: jsonRequest('/api/tournaments', { id: 'test-9', slug: 'admin-test', title: 'Admin Test', isTest: true }, cookie),
      env,
    });
    expect(created.status).toBe(201);
    const createdBody = (await created.json()) as { tournament: { isTest: boolean } };
    expect(createdBody.tournament.isTest).toBe(true);

    sqlite.prepare('INSERT INTO players (id, tournament_id, group_id, name, active, joined_from_round) VALUES (?, ?, ?, ?, ?, ?)').run(
      'p-test',
      'test-9',
      null,
      'Test Player',
      1,
      1,
    );

    const listed = await listGet({
      request: new Request(`${ORIGIN}/api/tournaments`, { headers: { Cookie: cookie } }),
      env,
    });
    const listBody = (await listed.json()) as { tournaments: Array<{ id: string; isTest: boolean }> };
    expect(listBody.tournaments.some((row) => row.id === 'test-9' && row.isTest)).toBe(true);

    const deleted = await adminDelete({
      request: new Request(`${ORIGIN}/api/admin/tournaments/test-9`, { method: 'DELETE', headers: { Origin: ORIGIN, Cookie: cookie } }),
      env,
      params: { id: 'test-9' },
    });
    expect(deleted.status).toBe(200);
    expect(sqlite.prepare('SELECT id FROM tournaments WHERE id = ?').get('test-9')).toBeUndefined();
    expect(sqlite.prepare('SELECT id FROM players WHERE id = ?').get('p-test')).toBeUndefined();
  });

  it('returns 401 for unauthenticated DELETE of test, club, and missing ids on both endpoints', async () => {
    const { d1, sqlite } = createMemoryD1();
    seedTestTournament(sqlite);
    sqlite
      .prepare(
        `INSERT INTO tournaments (
          id, slug, title, event_date, format, status, version, is_test, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run('club-1', 'club-open', 'Club Open', '2026-12-25', 'americano', 'live', 1, 0, '2026-12-25T00:00:00Z');
    const env = envFor(d1);
    for (const id of ['test-1', 'club-1', 'missing-id']) {
      const clubDelete = await deleteTournament({
        request: new Request(`${ORIGIN}/api/tournaments/${id}`, { method: 'DELETE', headers: { Origin: ORIGIN } }),
        env,
        params: { id },
      });
      expect(clubDelete.status).toBe(401);
      const adminDeleteResponse = await adminDelete({
        request: new Request(`${ORIGIN}/api/admin/tournaments/${id}`, { method: 'DELETE', headers: { Origin: ORIGIN } }),
        env,
        params: { id },
      });
      expect(adminDeleteResponse.status).toBe(401);
    }
    expect(sqlite.prepare('SELECT id FROM tournaments WHERE id = ?').get('test-1')).toBeTruthy();
    expect(sqlite.prepare('SELECT id FROM tournaments WHERE id = ?').get('club-1')).toBeTruthy();
  });
});
