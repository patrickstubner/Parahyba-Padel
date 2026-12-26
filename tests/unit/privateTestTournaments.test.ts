import { describe, expect, it } from '@rstest/core';
import { onRequestPost as loginPost } from '../../functions/api/auth/login.ts';
import { onRequestGet as listGet, onRequestPost as createPost } from '../../functions/api/tournaments/index.ts';
import { onRequestDelete as deleteTournament } from '../../functions/api/tournaments/[id].ts';
import { onRequestDelete as adminDeleteTournament } from '../../functions/api/admin/tournaments/[id].ts';
import { onRequestGet as publicGet, onRequestHead as publicHead } from '../../functions/api/t/[slug].ts';
import { onRequestGet as wsGet } from '../../functions/ws/t/[slug].ts';
import { onRequestPost as ensurePost } from '../../functions/api/organizers/ensure.ts';
import { onRequestGet as organizersGet, onRequestPost as invitePost } from '../../functions/api/organizers/index.ts';
import { onRequestPost as redeemPost } from '../../functions/api/auth/invite/redeem.ts';
import { handleLiveSyncRequest } from '../../workers/live-sync/src/index.ts';
import { signInternalPublish } from '../../workers/live-sync/src/auth.ts';
import { hashPassword } from '../../functions/lib/password.ts';
import { createMemoryD1 } from './helpers/sqlite-d1.ts';
import type { Env, PagesContext } from '../../functions/types.ts';
import type { DatabaseSync } from 'node:sqlite';

const SIGNING = 'test-session-signing-key-32bytes!!';
const ADMIN_PASSWORD = 'correct-horse-battery';
const ADMIN_EMAIL = 'admin@example.com';
const ORIGIN = 'https://example.test';
const KEY = 'A'.repeat(43);
const LIVE_SYNC_SECRET = 'live-sync-internal-secret-32-bytes!!';

function envFor(d1: Env['DB'], extra: Partial<Env> = {}): Env {
  return {
    DB: d1,
    SESSION_SIGNING_KEY: SIGNING,
    TOKEN_HASH_KEY: 'test-token-hash-key-32-bytes-long!',
    SUPER_ADMIN_SECRET: ADMIN_PASSWORD,
    ADMIN_EMAIL,
    SESSION_TTL_SECONDS: '86400',
    ...extra,
  };
}

function request(method: string, path: string, options: { body?: unknown; cookie?: string; headers?: Record<string, string> } = {}): Request {
  const headers = new Headers({ Accept: 'application/json', ...(options.headers ?? {}) });
  if (method !== 'GET' && method !== 'HEAD') {
    headers.set('Content-Type', 'application/json');
    headers.set('Origin', ORIGIN);
  }
  if (options.cookie) {
    headers.set('Cookie', options.cookie);
  }
  return new Request(`${ORIGIN}${path}`, {
    method,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
}

function ctx(req: Request, env: Env, params?: Record<string, string>): PagesContext {
  return params ? { request: req, env, params } : { request: req, env };
}

function setCookies(response: Response): string[] {
  const headers = response.headers as Headers & { getSetCookie?: () => string[] };
  return typeof headers.getSetCookie === 'function' ? headers.getSetCookie() : [response.headers.get('Set-Cookie') ?? ''];
}

function cookieFrom(response: Response): string {
  for (const raw of setCookies(response)) {
    for (const name of ['pp_admin_session', 'pp_org_session']) {
      const match = new RegExp(`(?:^|,\\s*)${name}=([^;,]+)`).exec(raw);
      if (match?.[1]) {
        return `${name}=${match[1]}`;
      }
    }
  }
  return '';
}

async function login(env: Env, email: string, password: string): Promise<string> {
  const response = await loginPost(ctx(request('POST', '/api/auth/login', { body: { email, password } }), env));
  expect(response.status).toBe(200);
  const cookie = cookieFrom(response);
  expect(cookie).not.toBe('');
  return cookie;
}

async function insertAccount(sqlite: DatabaseSync, id: string, email: string, role: 'organizer' | 'admin', password: string): Promise<void> {
  sqlite
    .prepare(
      `INSERT INTO user_accounts (id, email, display_name, role, password_hash, session_version, created_at, disabled_at)
       VALUES (?, ?, ?, ?, ?, 0, ?, NULL)`,
    )
    .run(id, email, email, role, await hashPassword(password), '2026-12-26T00:00:00.000Z');
}

interface Created {
  id: string;
  slug: string;
  key: string;
}

async function createPrivate(env: Env, cookie: string, id: string, extra: Record<string, unknown> = {}): Promise<Created> {
  const response = await createPost(
    ctx(request('POST', '/api/tournaments', { cookie, body: { id, slug: id, title: `Private ${id}`, isPrivateTest: true, ...extra } }), env),
  );
  expect(response.status).toBe(201);
  const body = (await response.json()) as { tournament: { id: string; slug: string; isPrivateTest: boolean; privateViewKey: string } };
  expect(body.tournament.isPrivateTest).toBe(true);
  expect(body.tournament.privateViewKey).toMatch(/^[A-Za-z0-9_-]{43}$/);
  return { id: body.tournament.id, slug: body.tournament.slug, key: body.tournament.privateViewKey };
}

async function listIds(env: Env, cookie?: string): Promise<string[]> {
  const response = await listGet(ctx(request('GET', '/api/tournaments', { cookie }), env));
  if (response.status !== 200) {
    return [];
  }
  const body = (await response.json()) as { tournaments: { id: string }[] };
  return body.tournaments.map((row) => row.id);
}

async function setup() {
  const { d1, sqlite } = createMemoryD1();
  const env = envFor(d1);
  await insertAccount(sqlite, 'acc-admin2', 'admin2@example.com', 'admin', 'second-admin-password');
  await insertAccount(sqlite, 'acc-org', 'org@example.com', 'organizer', 'organizer-password-1');
  await insertAccount(sqlite, 'acc-org2', 'org2@example.com', 'organizer', 'organizer-password-2');
  return { sqlite, env };
}

describe('private test tournaments: schema', () => {
  it('adds is_private_test, created_by_email, private_view_key and the creator index via migration 0006', () => {
    const { sqlite } = createMemoryD1();
    const columns = (sqlite.prepare('PRAGMA table_info(tournaments)').all() as { name: string }[]).map((row) => row.name);
    expect(columns).toEqual(expect.arrayContaining(['is_private_test', 'created_by_email', 'private_view_key']));
    const indexes = (sqlite.prepare('PRAGMA index_list(tournaments)').all() as { name: string }[]).map((row) => row.name);
    expect(indexes).toContain('idx_tournaments_private_test_creator');
    expect(() =>
      sqlite
        .prepare(
          `INSERT INTO tournaments (id, slug, title, event_date, format, status, created_at, is_private_test)
           VALUES ('bad', 'bad', 'Bad', '2026-12-26', 'americano', 'draft', '2026-12-26T00:00:00.000Z', 2)`,
        )
        .run(),
    ).toThrow();
  });
});

describe('private test tournaments: creation and listing', () => {
  it('lets the env admin create a private test, stores the session email, and ignores forged creator fields', async () => {
    const { sqlite, env } = await setup();
    const admin = await login(env, ADMIN_EMAIL, ADMIN_PASSWORD);
    const created = await createPrivate(env, admin, 'priv-env', { createdByEmail: 'admin2@example.com', created_by_email: 'admin2@example.com' });
    const row = sqlite
      .prepare('SELECT is_private_test, created_by_email, private_view_key, is_test FROM tournaments WHERE id = ?')
      .get(created.id) as { is_private_test: number; created_by_email: string; private_view_key: string; is_test: number };
    expect(row.is_private_test).toBe(1);
    expect(row.created_by_email).toBe(ADMIN_EMAIL);
    expect(row.private_view_key).toBe(created.key);
    expect(row.is_test).toBe(0);
    expect(await listIds(env, admin)).toContain(created.id);
  });

  it('lets D1 admin and organizer accounts create private tests owned by their own email', async () => {
    const { sqlite, env } = await setup();
    const admin2 = await login(env, 'admin2@example.com', 'second-admin-password');
    const org = await login(env, 'org@example.com', 'organizer-password-1');
    const a = await createPrivate(env, admin2, 'priv-admin2');
    const o = await createPrivate(env, org, 'priv-org');
    const owners = sqlite.prepare('SELECT id, created_by_email FROM tournaments WHERE is_private_test = 1 ORDER BY id').all() as {
      id: string;
      created_by_email: string;
    }[];
    expect(owners).toEqual([
      { id: a.id, created_by_email: 'admin2@example.com' },
      { id: o.id, created_by_email: 'org@example.com' },
    ]);
    expect(await listIds(env, admin2)).toContain(a.id);
    expect(await listIds(env, admin2)).not.toContain(o.id);
    expect(await listIds(env, org)).toContain(o.id);
    expect(await listIds(env, org)).not.toContain(a.id);
  });

  it('rejects private test creation without an identifiable account email', async () => {
    const { sqlite, env } = await setup();
    const boot = await ensurePost(
      ctx(request('POST', '/api/organizers/ensure', { body: { slug: 'club-open', title: 'Club Open', ownerName: 'Ana' } }), env),
    );
    expect(boot.status).toBe(200);
    const ownerCookie = cookieFrom(boot);
    const response = await createPost(
      ctx(request('POST', '/api/tournaments', { cookie: ownerCookie, body: { id: 'priv-anon', slug: 'priv-anon', title: 'X', isPrivateTest: true } }), env),
    );
    expect(response.status).toBe(403);
    const anon = await createPost(
      ctx(request('POST', '/api/tournaments', { body: { id: 'priv-none', slug: 'priv-none', title: 'X', isPrivateTest: true } }), env),
    );
    expect([401, 403]).toContain(anon.status);
    expect(sqlite.prepare('SELECT COUNT(*) AS n FROM tournaments WHERE is_private_test = 1').get()).toEqual({ n: 0 });
  });

  it('hides private tests from other admins and other organizers in GET /api/tournaments', async () => {
    const { env } = await setup();
    const admin = await login(env, ADMIN_EMAIL, ADMIN_PASSWORD);
    const created = await createPrivate(env, admin, 'priv-hidden');
    const admin2 = await login(env, 'admin2@example.com', 'second-admin-password');
    const org2 = await login(env, 'org2@example.com', 'organizer-password-2');
    expect(await listIds(env, admin2)).not.toContain(created.id);
    expect(await listIds(env, org2)).not.toContain(created.id);
    const otherList = await listGet(ctx(request('GET', '/api/tournaments', { cookie: admin2 }), env));
    expect(await otherList.text()).not.toContain(created.key);
    const ownList = await listGet(ctx(request('GET', '/api/tournaments', { cookie: admin }), env));
    expect(await ownList.text()).toContain(created.key);
  });
});

describe('private test tournaments: spectator and TV endpoint', () => {
  it('returns 404 to anonymous spectators even when live, and 200 no-store to the creator', async () => {
    const { sqlite, env } = await setup();
    const admin = await login(env, ADMIN_EMAIL, ADMIN_PASSWORD);
    const created = await createPrivate(env, admin, 'priv-spec');
    sqlite.prepare("UPDATE tournaments SET status = 'live' WHERE id = ?").run(created.id);

    const anon = await publicGet(ctx(request('GET', `/api/t/${created.slug}`), env, { slug: created.slug }));
    expect(anon.status).toBe(404);
    expect(anon.headers.get('Cache-Control')).toBe('no-store');
    const head = await publicHead(ctx(request('HEAD', `/api/t/${created.slug}`), env, { slug: created.slug }));
    expect(head.status).toBe(404);

    const creator = await publicGet(ctx(request('GET', `/api/t/${created.slug}`, { cookie: admin }), env, { slug: created.slug }));
    expect(creator.status).toBe(200);
    expect(creator.headers.get('Cache-Control')).toBe('no-store');
    const payload = (await creator.json()) as { slug: string };
    expect(payload.slug).toBe(created.slug);
    expect(JSON.stringify(payload)).not.toContain(created.key);

    sqlite.prepare("UPDATE tournaments SET status = 'completed' WHERE id = ?").run(created.id);
    expect((await publicGet(ctx(request('GET', `/api/t/${created.slug}`), env, { slug: created.slug }))).status).toBe(404);
  });

  it('returns 404 to a different admin and a different organizer', async () => {
    const { sqlite, env } = await setup();
    const admin = await login(env, ADMIN_EMAIL, ADMIN_PASSWORD);
    const created = await createPrivate(env, admin, 'priv-others');
    sqlite.prepare("UPDATE tournaments SET status = 'live' WHERE id = ?").run(created.id);
    const admin2 = await login(env, 'admin2@example.com', 'second-admin-password');
    const org2 = await login(env, 'org2@example.com', 'organizer-password-2');
    for (const cookie of [admin2, org2]) {
      const response = await publicGet(ctx(request('GET', `/api/t/${created.slug}`, { cookie }), env, { slug: created.slug }));
      expect(response.status).toBe(404);
    }
  });

  it('allows spectators holding the matching view key and rejects wrong keys', async () => {
    const { sqlite, env } = await setup();
    const admin = await login(env, ADMIN_EMAIL, ADMIN_PASSWORD);
    const created = await createPrivate(env, admin, 'priv-key');
    sqlite.prepare("UPDATE tournaments SET status = 'live' WHERE id = ?").run(created.id);
    const ok = await publicGet(
      ctx(request('GET', `/api/t/${created.slug}`, { headers: { 'X-Test-Key': created.key } }), env, { slug: created.slug }),
    );
    expect(ok.status).toBe(200);
    expect(ok.headers.get('Cache-Control')).toBe('no-store');
    for (const wrong of [KEY, created.key.slice(0, 42) + (created.key.endsWith('B') ? 'C' : 'B'), 'short']) {
      const response = await publicGet(
        ctx(request('GET', `/api/t/${created.slug}`, { headers: { 'X-Test-Key': wrong } }), env, { slug: created.slug }),
      );
      expect(response.status).toBe(404);
    }
  });

  it('keeps normal tournaments visible to spectators once published', async () => {
    const { sqlite, env } = await setup();
    const admin = await login(env, ADMIN_EMAIL, ADMIN_PASSWORD);
    const created = await createPost(
      ctx(request('POST', '/api/tournaments', { cookie: admin, body: { id: 'club-normal', slug: 'club-normal', title: 'Club' } }), env),
    );
    expect(created.status).toBe(201);
    sqlite.prepare("UPDATE tournaments SET status = 'live' WHERE id = 'club-normal'").run();
    const response = await publicGet(ctx(request('GET', '/api/t/club-normal'), env, { slug: 'club-normal' }));
    expect(response.status).toBe(200);
    expect(await listIds(env, admin)).toContain('club-normal');
  });
});

describe('private test tournaments: deletion', () => {
  it('lets only the creator delete a private test tournament', async () => {
    const { sqlite, env } = await setup();
    const admin = await login(env, ADMIN_EMAIL, ADMIN_PASSWORD);
    const created = await createPrivate(env, admin, 'priv-del');
    const admin2 = await login(env, 'admin2@example.com', 'second-admin-password');
    const org2 = await login(env, 'org2@example.com', 'organizer-password-2');
    for (const cookie of [admin2, org2]) {
      expect((await deleteTournament(ctx(request('DELETE', `/api/tournaments/${created.id}`, { cookie }), env, { id: created.id }))).status).toBe(404);
      expect(
        (await adminDeleteTournament(ctx(request('DELETE', `/api/admin/tournaments/${created.id}`, { cookie }), env, { id: created.id }))).status,
      ).toBe(404);
    }
    expect(sqlite.prepare('SELECT COUNT(*) AS n FROM tournaments WHERE id = ?').get(created.id)).toEqual({ n: 1 });
    const deleted = await deleteTournament(ctx(request('DELETE', `/api/tournaments/${created.id}`, { cookie: admin }), env, { id: created.id }));
    expect(deleted.status).toBe(200);
    expect(sqlite.prepare('SELECT COUNT(*) AS n FROM tournaments WHERE id = ?').get(created.id)).toEqual({ n: 0 });
  });
});

describe('private test tournaments: invited co-organizers', () => {
  it('lets the creator invite a co-organizer who can then view that private test only', async () => {
    const { sqlite, env } = await setup();
    const admin = await login(env, ADMIN_EMAIL, ADMIN_PASSWORD);
    const created = await createPrivate(env, admin, 'priv-invite');
    sqlite.prepare("UPDATE tournaments SET status = 'live' WHERE id = ?").run(created.id);

    const admin2 = await login(env, 'admin2@example.com', 'second-admin-password');
    const foreign = await invitePost(
      ctx(request('POST', '/api/organizers', { cookie: admin2, body: { name: 'Intruder', note: '' }, headers: { 'X-Tournament-Slug': created.slug } }), env),
    );
    expect(foreign.status).toBe(404);

    const invite = await invitePost(
      ctx(request('POST', '/api/organizers', { cookie: admin, body: { name: 'Coorg Test', note: '' }, headers: { 'X-Tournament-Slug': created.slug } }), env),
    );
    expect(invite.status).toBe(200);
    const inviteBody = (await invite.json()) as { linkToken: string };
    const list = await organizersGet(
      ctx(request('GET', '/api/organizers', { cookie: admin, headers: { 'X-Tournament-Slug': created.slug } }), env),
    );
    expect(list.status).toBe(200);

    const redeemed = await redeemPost(ctx(request('POST', '/api/auth/invite/redeem', { body: { token: inviteBody.linkToken } }), env));
    expect(redeemed.status).toBe(200);
    const coCookie = cookieFrom(redeemed);
    expect(coCookie).toContain('pp_org_session=');

    const view = await publicGet(ctx(request('GET', `/api/t/${created.slug}`, { cookie: coCookie }), env, { slug: created.slug }));
    expect(view.status).toBe(200);
    expect(view.headers.get('Cache-Control')).toBe('no-store');
    expect(await listIds(env, coCookie)).toContain(created.id);

    const coDelete = await deleteTournament(ctx(request('DELETE', `/api/tournaments/${created.id}`, { cookie: coCookie }), env, { id: created.id }));
    expect([403, 404]).toContain(coDelete.status);
    expect(sqlite.prepare('SELECT COUNT(*) AS n FROM tournaments WHERE id = ?').get(created.id)).toEqual({ n: 1 });

    const ensure = await ensurePost(
      ctx(request('POST', '/api/organizers/ensure', { body: { slug: created.slug, title: 'Private', ownerName: 'Mallory' } }), env),
    );
    expect(ensure.status).toBe(409);
  });
});

describe('private test tournaments: live-sync WebSocket', () => {
  function liveSyncBinding(db: Env['DB']) {
    const seen: Request[] = [];
    return {
      seen,
      binding: {
        fetch: async (input: RequestInfo | URL) => {
          const req = input as Request;
          // Only WebSocket upgrades are recorded; tournament creation also publishes to the Worker.
          if (new URL(req.url).pathname.startsWith('/ws/')) {
            seen.push(req);
          }
          return handleLiveSyncRequest(req, { DB: db, LIVE_SYNC_INTERNAL_SECRET: LIVE_SYNC_SECRET } as never);
        },
      },
    };
  }

  it('rejects anonymous and foreign users with 404 and forwards authorized upgrades', async () => {
    const { d1, sqlite } = createMemoryD1();
    const sync = liveSyncBinding(d1);
    const env = envFor(d1, { LIVE_SYNC: sync.binding, LIVE_SYNC_INTERNAL_SECRET: LIVE_SYNC_SECRET });
    await insertAccount(sqlite, 'acc-admin2', 'admin2@example.com', 'admin', 'second-admin-password');
    const admin = await login(env, ADMIN_EMAIL, ADMIN_PASSWORD);
    const created = await createPrivate(env, admin, 'priv-ws');
    sqlite.prepare("UPDATE tournaments SET status = 'live' WHERE id = ?").run(created.id);
    const admin2 = await login(env, 'admin2@example.com', 'second-admin-password');
    const upgrade = { Upgrade: 'websocket' };

    const anon = await wsGet(ctx(request('GET', `/ws/t/${created.slug}`, { headers: upgrade }), env, { slug: created.slug }));
    expect(anon.status).toBe(404);
    const other = await wsGet(ctx(request('GET', `/ws/t/${created.slug}`, { cookie: admin2, headers: upgrade }), env, { slug: created.slug }));
    expect(other.status).toBe(404);
    const spoof = await wsGet(
      ctx(request('GET', `/ws/t/${created.slug}`, { headers: { ...upgrade, 'X-Private-Test-Access': '1' } }), env, { slug: created.slug }),
    );
    expect(spoof.status).toBe(404);
    const spoofSigned = await wsGet(
      ctx(
        request('GET', `/ws/t/${created.slug}`, {
          headers: { ...upgrade, 'X-Private-Test-Access': '1', 'X-Private-Test-Signature': 'f'.repeat(64) },
        }),
        env,
        { slug: created.slug },
      ),
    );
    expect(spoofSigned.status).toBe(404);
    expect(sync.seen).toHaveLength(0);

    const wrongKey = await wsGet(ctx(request('GET', `/ws/t/${created.slug}?key=${KEY}`, { headers: upgrade }), env, { slug: created.slug }));
    expect(wrongKey.status).toBe(404);

    for (const req of [
      request('GET', `/ws/t/${created.slug}`, { cookie: admin, headers: upgrade }),
      request('GET', `/ws/t/${created.slug}?key=${created.key}`, { headers: upgrade }),
    ]) {
      const response = await wsGet(ctx(req, env, { slug: created.slug }));
      expect(response.status).not.toBe(404);
      expect(response.status).not.toBe(403);
    }
    expect(sync.seen.length).toBe(2);
    expect(sync.seen.every((req) => req.headers.get('X-Private-Test-Access') === '1')).toBe(true);
    expect(sync.seen.every((req) => !new URL(req.url).searchParams.has('key'))).toBe(true);
    const expected = await signInternalPublish(
      LIVE_SYNC_SECRET,
      'GET',
      `/ws/t/${created.slug}`,
      `private-test-access\n${created.slug}`,
    );
    expect(sync.seen.every((req) => req.headers.get('X-Private-Test-Signature') === expected)).toBe(true);
  });

  it('does not forward the private marker when the internal secret is missing', async () => {
    const { d1, sqlite } = createMemoryD1();
    const sync = liveSyncBinding(d1);
    const env = envFor(d1, { LIVE_SYNC: sync.binding });
    const admin = await login(env, ADMIN_EMAIL, ADMIN_PASSWORD);
    const created = await createPrivate(env, admin, 'priv-ws-nosecret');
    sqlite.prepare("UPDATE tournaments SET status = 'live' WHERE id = ?").run(created.id);
    await wsGet(
      ctx(request('GET', `/ws/t/${created.slug}`, { cookie: admin, headers: { Upgrade: 'websocket' } }), env, { slug: created.slug }),
    );
    expect(sync.seen).toHaveLength(1);
    expect(sync.seen[0]?.headers.get('X-Private-Test-Access')).toBeNull();
    expect(sync.seen[0]?.headers.get('X-Private-Test-Signature')).toBeNull();
  });

  it('worker refuses private test sockets without the internal access marker', async () => {
    const { d1, sqlite } = createMemoryD1();
    sqlite
      .prepare(
        `INSERT INTO tournaments (id, slug, title, event_date, format, status, created_at, is_private_test, created_by_email, private_view_key)
         VALUES ('w1', 'worker-priv', 'W', '2026-12-26', 'americano', 'live', '2026-12-26T00:00:00.000Z', 1, 'admin@example.com', ?)`,
      )
      .run(KEY);
    const workerEnv = { DB: d1, LIVE_SYNC_INTERNAL_SECRET: LIVE_SYNC_SECRET } as never;
    const response = await handleLiveSyncRequest(
      new Request('https://live-sync.internal/ws/t/worker-priv', { headers: { Upgrade: 'websocket' } }),
      workerEnv,
    );
    expect(response.status).toBe(404);

    // A bare marker, a forged signature, and a signature for another slug are all ignored.
    const valid = await signInternalPublish(LIVE_SYNC_SECRET, 'GET', '/ws/t/worker-priv', 'private-test-access\nworker-priv');
    const otherSlug = await signInternalPublish(LIVE_SYNC_SECRET, 'GET', '/ws/t/other', 'private-test-access\nother');
    const wrongSecret = await signInternalPublish('another-internal-secret-32-bytes-xx', 'GET', '/ws/t/worker-priv', 'private-test-access\nworker-priv');
    const forgedHeaders: Record<string, string>[] = [
      { 'X-Private-Test-Access': '1' },
      { 'X-Private-Test-Access': '1', 'X-Private-Test-Signature': 'a'.repeat(64) },
      { 'X-Private-Test-Access': '1', 'X-Private-Test-Signature': otherSlug },
      { 'X-Private-Test-Access': '1', 'X-Private-Test-Signature': wrongSecret },
      { 'X-Private-Test-Signature': valid },
    ];
    for (const headers of forgedHeaders) {
      const forged = await handleLiveSyncRequest(
        new Request('https://live-sync.internal/ws/t/worker-priv', { headers: { Upgrade: 'websocket', ...headers } }),
        workerEnv,
      );
      expect(forged.status).toBe(404);
    }

    // Without the configured secret the Worker fails closed even for a correctly signed marker.
    const noSecret = await handleLiveSyncRequest(
      new Request('https://live-sync.internal/ws/t/worker-priv', {
        headers: { Upgrade: 'websocket', 'X-Private-Test-Access': '1', 'X-Private-Test-Signature': valid },
      }),
      { DB: d1 } as never,
    );
    expect(noSecret.status).toBe(404);
  });

  it('worker serves a private test socket for a marker signed by Pages Functions', async () => {
    const { d1, sqlite } = createMemoryD1();
    const sync = liveSyncBinding(d1);
    const env = envFor(d1, { LIVE_SYNC: sync.binding, LIVE_SYNC_INTERNAL_SECRET: LIVE_SYNC_SECRET });
    const admin = await login(env, ADMIN_EMAIL, ADMIN_PASSWORD);
    const created = await createPrivate(env, admin, 'priv-ws-signed');
    sqlite.prepare("UPDATE tournaments SET status = 'live' WHERE id = ?").run(created.id);
    await wsGet(
      ctx(request('GET', `/ws/t/${created.slug}?key=${created.key}`, { headers: { Upgrade: 'websocket' } }), env, {
        slug: created.slug,
      }),
    );
    expect(sync.seen).toHaveLength(1);
    const forwarded = sync.seen[0]!;
    const direct = await handleLiveSyncRequest(
      new Request(`https://live-sync.internal/ws/t/${created.slug}`, {
        headers: {
          Upgrade: 'websocket',
          'X-Private-Test-Access': forwarded.headers.get('X-Private-Test-Access') ?? '',
          'X-Private-Test-Signature': forwarded.headers.get('X-Private-Test-Signature') ?? '',
        },
      }),
      { DB: d1, LIVE_SYNC_INTERNAL_SECRET: LIVE_SYNC_SECRET } as never,
    );
    // The signed marker passes the lookup; without a Durable Object binding the Worker answers 503, never 404.
    expect(direct.status).not.toBe(404);
  });
});

describe('private test tournaments: no unauthenticated existence oracle', () => {
  it('answers anonymous requests with the same 401 for private test and non-existent targets', async () => {
    const { sqlite, env } = await setup();
    const admin = await login(env, ADMIN_EMAIL, ADMIN_PASSWORD);
    const created = await createPrivate(env, admin, 'priv-oracle');
    const invite = await invitePost(
      ctx(request('POST', '/api/organizers', { cookie: admin, body: { name: 'Coorg Oracle', note: '' }, headers: { 'X-Tournament-Slug': created.slug } }), env),
    );
    expect(invite.status).toBe(200);
    const inviteBody = (await invite.json()) as { organizer: { id: string } };
    const organizerId = inviteBody.organizer.id;
    expect(organizerId).toBeTruthy();

    const { onRequestPost: revokePost } = await import('../../functions/api/organizers/[id]/revoke.ts');
    const { onRequestPost: replacePost } = await import('../../functions/api/organizers/[id]/replace.ts');
    const { onRequestPost: qrPost } = await import('../../functions/api/organizers/[id]/qr.ts');

    const adminDeletePrivate = await adminDeleteTournament(
      ctx(request('DELETE', `/api/admin/tournaments/${created.id}`), env, { id: created.id }),
    );
    const adminDeleteMissing = await adminDeleteTournament(
      ctx(request('DELETE', '/api/admin/tournaments/missing-oracle'), env, { id: 'missing-oracle' }),
    );
    expect(adminDeletePrivate.status).toBe(401);
    expect(adminDeleteMissing.status).toBe(401);

    const listPrivate = await organizersGet(ctx(request('GET', `/api/organizers?slug=${created.slug}`), env));
    const listMissing = await organizersGet(ctx(request('GET', '/api/organizers?slug=missing-oracle'), env));
    expect(listPrivate.status).toBe(401);
    expect(listMissing.status).toBe(401);

    const invitePrivate = await invitePost(
      ctx(request('POST', '/api/organizers', { body: { name: 'Anon', note: '' }, headers: { 'X-Tournament-Slug': created.slug } }), env),
    );
    const inviteMissing = await invitePost(
      ctx(request('POST', '/api/organizers', { body: { name: 'Anon', note: '' }, headers: { 'X-Tournament-Slug': 'missing-oracle' } }), env),
    );
    expect(invitePrivate.status).toBe(401);
    expect(inviteMissing.status).toBe(401);

    for (const [name, handler] of [
      ['revoke', revokePost],
      ['replace', replacePost],
      ['qr', qrPost],
    ] as const) {
      const onPrivate = await handler(
        ctx(request('POST', `/api/organizers/${organizerId}/${name}`, { body: {} }), env, { id: organizerId }),
      );
      const onMissing = await handler(
        ctx(request('POST', `/api/organizers/org-missing-oracle/${name}`, { body: {} }), env, { id: 'org-missing-oracle' }),
      );
      expect(onPrivate.status, name).toBe(401);
      expect(onMissing.status, name).toBe(401);
    }

    expect(sqlite.prepare('SELECT COUNT(*) AS n FROM tournaments WHERE id = ?').get(created.id)).toEqual({ n: 1 });
  });

  it('returns 409 from ensure for a foreign private test slug, same as an occupied public slug', async () => {
    const { env } = await setup();
    const admin = await login(env, ADMIN_EMAIL, ADMIN_PASSWORD);
    const created = await createPrivate(env, admin, 'priv-ensure');
    const foreign = await ensurePost(
      ctx(request('POST', '/api/organizers/ensure', { body: { slug: created.slug, title: 'Private', ownerName: 'Mallory' } }), env),
    );
    expect(foreign.status).toBe(409);
    expect(await foreign.json()).toEqual({ error: 'conflict' });
    const admin2 = await login(env, 'admin2@example.com', 'second-admin-password');
    const otherAdmin = await ensurePost(
      ctx(
        request('POST', '/api/organizers/ensure', { cookie: admin2, body: { slug: created.slug, title: 'Private', ownerName: 'Mallory' } }),
        env,
      ),
    );
    expect(otherAdmin.status).toBe(409);
    const creator = await ensurePost(
      ctx(request('POST', '/api/organizers/ensure', { cookie: admin, body: { slug: created.slug, title: 'Private', ownerName: 'Owner' } }), env),
    );
    expect(creator.status).toBe(200);
  });
});
