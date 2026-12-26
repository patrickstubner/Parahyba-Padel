import { describe, expect, it } from '@rstest/core';
import { onRequestGet as usersGet, onRequestPost as usersPost } from '../../functions/api/users/index.ts';
import { onRequestPost as resetLinkPost } from '../../functions/api/users/[id]/reset-link.ts';
import { onRequestPost as statusPost } from '../../functions/api/users/[id]/status.ts';
import { onRequestPost as previewPost } from '../../functions/api/auth/password-reset/preview.ts';
import { onRequestPost as confirmPost } from '../../functions/api/auth/password-reset/index.ts';
import { onRequestPost as loginPost } from '../../functions/api/auth/login.ts';
import { onRequestGet as adminSessionGet } from '../../functions/api/admin/session.ts';
import { hashPassword } from '../../functions/lib/password.ts';
import { hashResetToken } from '../../functions/lib/users.ts';
import { createMemoryD1 } from './helpers/sqlite-d1.ts';
import type { Env, PagesContext } from '../../functions/types.ts';
import type { DatabaseSync } from 'node:sqlite';

const SIGNING = 'test-session-signing-key-32bytes!!';
const ADMIN_PASSWORD = 'correct-horse-battery';
const ADMIN_EMAIL = 'admin@example.com';
const ORIGIN = 'https://example.test';

function envFor(d1: Env['DB']): Env {
  return {
    DB: d1,
    SESSION_SIGNING_KEY: SIGNING,
    SUPER_ADMIN_SECRET: ADMIN_PASSWORD,
    ADMIN_EMAIL: ADMIN_EMAIL,
    SESSION_TTL_SECONDS: '86400',
  };
}

function post(path: string, body: unknown, cookie?: string, origin: string | null = ORIGIN): Request {
  const headers = new Headers({ 'Content-Type': 'application/json' });
  if (origin) {
    headers.set('Origin', origin);
  }
  if (cookie) {
    headers.set('Cookie', cookie);
  }
  return new Request(`${ORIGIN}${path}`, { method: 'POST', headers, body: JSON.stringify(body) });
}

function get(path: string, cookie?: string): Request {
  const headers = new Headers({ Accept: 'application/json' });
  if (cookie) {
    headers.set('Cookie', cookie);
  }
  return new Request(`${ORIGIN}${path}`, { method: 'GET', headers });
}

function ctx(request: Request, env: Env, id?: string): PagesContext {
  return id ? { request, env, params: { id } } : { request, env };
}

function setCookies(response: Response): string[] {
  const headers = response.headers as Headers & { getSetCookie?: () => string[] };
  if (typeof headers.getSetCookie === 'function') {
    return headers.getSetCookie();
  }
  const raw = response.headers.get('Set-Cookie');
  return raw ? [raw] : [];
}

function cookieFrom(response: Response, name: string): string {
  for (const raw of setCookies(response)) {
    const match = new RegExp(`(?:^|,\\s*)${name}=([^;,]*)`).exec(raw);
    if (match?.[1]) {
      return `${name}=${match[1]}`;
    }
  }
  return '';
}

async function login(env: Env, email: string, password: string): Promise<{ status: number; cookie: string }> {
  const response = await loginPost(ctx(post('/api/auth/login', { email, password }), env));
  const admin = cookieFrom(response, 'pp_admin_session');
  const organizer = cookieFrom(response, 'pp_org_session');
  return { status: response.status, cookie: admin || organizer };
}

async function insertAccount(
  sqlite: DatabaseSync,
  account: { id: string; email: string; displayName: string; role: 'organizer' | 'admin'; password: string },
): Promise<void> {
  sqlite
    .prepare(
      `INSERT INTO user_accounts (id, email, display_name, role, password_hash, session_version, created_at, disabled_at)
       VALUES (?, ?, ?, ?, ?, 0, ?, NULL)`,
    )
    .run(account.id, account.email, account.displayName, account.role, await hashPassword(account.password), '2026-12-26T00:00:00.000Z');
}

function tokenFromLink(link: string): string {
  const url = new URL(link);
  expect(url.origin).toBe(ORIGIN);
  expect(url.pathname).toBe('/');
  expect(url.search).toBe('');
  const token = new URLSearchParams(url.hash.slice(1)).get('reset');
  expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
  return token ?? '';
}

async function json(response: Response): Promise<Record<string, unknown>> {
  return (await response.json()) as Record<string, unknown>;
}

async function adminCookie(env: Env): Promise<string> {
  const result = await login(env, ADMIN_EMAIL, ADMIN_PASSWORD);
  expect(result.status).toBe(200);
  return result.cookie;
}

async function createUser(env: Env, cookie: string, email: string, role: 'organizer' | 'admin' = 'organizer') {
  const response = await usersPost(ctx(post('/api/users', { email, displayName: 'Test Person', role }, cookie), env));
  return { response, body: await json(response) };
}

describe('migration 0005 password reset tokens', () => {
  it('creates the table with foreign key cascade and indexes', () => {
    const { sqlite } = createMemoryD1();
    const columns = sqlite.prepare('PRAGMA table_info(password_reset_tokens)').all() as { name: string }[];
    expect(columns.map((column) => column.name)).toEqual([
      'id',
      'user_id',
      'token_hash',
      'purpose',
      'expires_at',
      'consumed_at',
      'created_at',
      'created_by_email',
    ]);
    const indexes = sqlite.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'password_reset_tokens'").all() as {
      name: string;
    }[];
    expect(indexes.map((index) => index.name)).toContain('idx_password_reset_tokens_user_consumed');
    expect(indexes.map((index) => index.name)).toContain('idx_password_reset_tokens_expires_at');
    sqlite
      .prepare(
        `INSERT INTO user_accounts (id, email, display_name, role, password_hash, session_version, created_at)
         VALUES ('u1', 'a@example.com', 'A', 'organizer', 'locked$x', 0, '2026-12-26T00:00:00.000Z')`,
      )
      .run();
    sqlite
      .prepare(
        `INSERT INTO password_reset_tokens (id, user_id, token_hash, purpose, expires_at, created_at)
         VALUES ('t1', 'u1', 'h1', 'setup', '2026-12-26T01:00:00.000Z', '2026-12-26T00:00:00.000Z')`,
      )
      .run();
    expect(() =>
      sqlite
        .prepare(
          `INSERT INTO password_reset_tokens (id, user_id, token_hash, purpose, expires_at, created_at)
           VALUES ('t2', 'u1', 'h2', 'other', '2026-12-26T01:00:00.000Z', '2026-12-26T00:00:00.000Z')`,
        )
        .run(),
    ).toThrow();
    expect(() =>
      sqlite
        .prepare(
          `INSERT INTO password_reset_tokens (id, user_id, token_hash, purpose, expires_at, created_at)
           VALUES ('t3', 'missing', 'h3', 'reset', '2026-12-26T01:00:00.000Z', '2026-12-26T00:00:00.000Z')`,
        )
        .run(),
    ).toThrow();
    sqlite.prepare("DELETE FROM user_accounts WHERE id = 'u1'").run();
    const left = sqlite.prepare('SELECT COUNT(*) AS n FROM password_reset_tokens').get() as { n: number };
    expect(Number(left.n)).toBe(0);
  });
});

describe('admin user management authorization', () => {
  it('rejects anonymous callers with 401 and no user data', async () => {
    const { d1 } = createMemoryD1();
    const env = envFor(d1);
    const list = await usersGet(ctx(get('/api/users'), env));
    expect(list.status).toBe(401);
    expect(await list.text()).not.toContain('email');
    expect((await usersPost(ctx(post('/api/users', { email: 'x@example.com', displayName: 'X', role: 'admin' }), env))).status).toBe(401);
    expect((await resetLinkPost(ctx(post('/api/users/u1/reset-link', {}, undefined), env, 'u1'))).status).toBe(401);
    expect((await statusPost(ctx(post('/api/users/u1/status', { disabled: true }), env, 'u1'))).status).toBe(401);
  });

  it('rejects signed-in organizer accounts with 401 and no user data', async () => {
    const { d1, sqlite } = createMemoryD1();
    const env = envFor(d1);
    await insertAccount(sqlite, { id: 'org1', email: 'org@example.com', displayName: 'Org', role: 'organizer', password: 'organizer-password' });
    const session = await login(env, 'org@example.com', 'organizer-password');
    expect(session.status).toBe(200);
    const list = await usersGet(ctx(get('/api/users', session.cookie), env));
    expect(list.status).toBe(401);
    expect(await list.text()).not.toContain('org@example.com');
    expect((await createUser(env, session.cookie, 'new@example.com')).response.status).toBe(401);
    expect((await statusPost(ctx(post('/api/users/org1/status', { disabled: true }, session.cookie), env, 'org1'))).status).toBe(401);
  });

  it('rejects cross-origin mutations with 403', async () => {
    const { d1 } = createMemoryD1();
    const env = envFor(d1);
    const cookie = await adminCookie(env);
    const response = await usersPost(ctx(post('/api/users', { email: 'a@example.com', displayName: 'A', role: 'organizer' }, cookie, 'https://evil.test'), env));
    expect(response.status).toBe(403);
    const noOrigin = await usersPost(ctx(post('/api/users', { email: 'a@example.com', displayName: 'A', role: 'organizer' }, cookie, null), env));
    expect(noOrigin.status).toBe(403);
  });

  it('allows a D1 admin account to manage users', async () => {
    const { d1, sqlite } = createMemoryD1();
    const env = envFor(d1);
    await insertAccount(sqlite, { id: 'adm1', email: 'boss@example.com', displayName: 'Boss', role: 'admin', password: 'admin-account-pass' });
    const session = await login(env, 'boss@example.com', 'admin-account-pass');
    expect(session.status).toBe(200);
    const list = await usersGet(ctx(get('/api/users', session.cookie), env));
    expect(list.status).toBe(200);
    expect(list.headers.get('Cache-Control')).toBe('no-store');
  });
});

describe('admin user management', () => {
  it('creates an account with a locked placeholder hash, stores only the token HMAC, and returns a fragment link', async () => {
    const { d1, sqlite } = createMemoryD1();
    const env = envFor(d1);
    const cookie = await adminCookie(env);
    const { response, body } = await createUser(env, cookie, '  Maria@Example.COM ');
    expect(response.status).toBe(201);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    const user = body.user as Record<string, unknown>;
    expect(user.email).toBe('maria@example.com');
    expect(user.role).toBe('organizer');
    expect(user.hasPendingReset).toBe(true);
    expect(JSON.stringify(body)).not.toContain('password');
    const token = tokenFromLink(String(body.resetLink));
    const expires = Date.parse(String(body.expiresAt)) - Date.now();
    expect(expires).toBeGreaterThan(59 * 60 * 1000);
    expect(expires).toBeLessThanOrEqual(60 * 60 * 1000 + 5000);

    const row = sqlite.prepare("SELECT password_hash FROM user_accounts WHERE email = 'maria@example.com'").get() as { password_hash: string };
    expect(row.password_hash.startsWith('locked$')).toBe(true);
    const stored = sqlite.prepare('SELECT token_hash, purpose, created_by_email FROM password_reset_tokens').all() as {
      token_hash: string;
      purpose: string;
      created_by_email: string;
    }[];
    expect(stored).toHaveLength(1);
    expect(stored[0]?.token_hash).toBe(await hashResetToken(SIGNING, token));
    expect(stored[0]?.token_hash).not.toBe(token);
    expect(stored[0]?.purpose).toBe('setup');
    expect(stored[0]?.created_by_email).toBe(ADMIN_EMAIL);

    // Locked account cannot log in with the placeholder or any guess.
    for (const guess of [row.password_hash, row.password_hash.slice('locked$'.length), 'locked$', 'maria@example.com']) {
      expect((await login(env, 'maria@example.com', guess)).status).toBe(401);
    }
  });

  it('rejects duplicate emails with 409 and invalid input with 400', async () => {
    const { d1 } = createMemoryD1();
    const env = envFor(d1);
    const cookie = await adminCookie(env);
    expect((await createUser(env, cookie, 'dup@example.com')).response.status).toBe(201);
    const dup = await createUser(env, cookie, 'DUP@example.com');
    expect(dup.response.status).toBe(409);
    expect(dup.body.error).toBe('email_exists');
    expect((await usersPost(ctx(post('/api/users', { email: 'not-an-email', displayName: 'X', role: 'organizer' }, cookie), env))).status).toBe(400);
    expect((await usersPost(ctx(post('/api/users', { email: 'ok@example.com', displayName: '  ', role: 'organizer' }, cookie), env))).status).toBe(400);
    expect((await usersPost(ctx(post('/api/users', { email: 'ok@example.com', displayName: 'X', role: 'owner' }, cookie), env))).status).toBe(400);
  });

  it('rejects the environment ADMIN_EMAIL, including mixed case and whitespace, without inserting rows', async () => {
    const { d1, sqlite } = createMemoryD1();
    const env = envFor(d1);
    const cookie = await adminCookie(env);
    for (const email of [ADMIN_EMAIL, '  ADMIN@Example.COM ', 'Admin@example.com']) {
      const { response, body } = await createUser(env, cookie, email, 'admin');
      expect(response.status).toBe(409);
      expect(body.error).toBe('email_exists');
    }
    const accounts = sqlite.prepare('SELECT COUNT(*) AS n FROM user_accounts').get() as { n: number };
    const tokens = sqlite.prepare('SELECT COUNT(*) AS n FROM password_reset_tokens').get() as { n: number };
    expect(accounts.n).toBe(0);
    expect(tokens.n).toBe(0);
  });

  it('lists accounts without password hashes', async () => {
    const { d1, sqlite } = createMemoryD1();
    const env = envFor(d1);
    const cookie = await adminCookie(env);
    await insertAccount(sqlite, { id: 'org1', email: 'org@example.com', displayName: 'Org', role: 'organizer', password: 'organizer-password' });
    const response = await usersGet(ctx(get('/api/users', cookie), env));
    const text = await response.text();
    expect(response.status).toBe(200);
    expect(text).not.toContain('password');
    expect(text).not.toContain('pbkdf2');
    const users = (JSON.parse(text) as { users: Record<string, unknown>[] }).users;
    expect(users).toHaveLength(1);
    expect(Object.keys(users[0] ?? {}).sort()).toEqual(['createdAt', 'disabledAt', 'displayName', 'email', 'hasPendingReset', 'id', 'role']);
  });

  it('issues a fresh reset link and invalidates the previous one', async () => {
    const { d1 } = createMemoryD1();
    const env = envFor(d1);
    const cookie = await adminCookie(env);
    const created = await createUser(env, cookie, 'reset@example.com');
    const userId = String((created.body.user as Record<string, unknown>).id);
    const first = tokenFromLink(String(created.body.resetLink));
    const response = await resetLinkPost(ctx(post(`/api/users/${userId}/reset-link`, {}, cookie), env, userId));
    expect(response.status).toBe(200);
    const second = tokenFromLink(String((await json(response)).resetLink));
    expect(second).not.toBe(first);
    expect((await previewPost(ctx(post('/api/auth/password-reset/preview', { token: first }), env))).status).toBe(410);
    const preview = await previewPost(ctx(post('/api/auth/password-reset/preview', { token: second }), env));
    expect(preview.status).toBe(200);
    expect((await json(preview)).purpose).toBe('reset');
    expect((await resetLinkPost(ctx(post('/api/users/none/reset-link', {}, cookie), env, 'usr_missing'))).status).toBe(404);
  });

  it('disables an account, revokes its sessions and pending links, and re-enables it', async () => {
    const { d1, sqlite } = createMemoryD1();
    const env = envFor(d1);
    const cookie = await adminCookie(env);
    await insertAccount(sqlite, { id: 'org1', email: 'org@example.com', displayName: 'Org', role: 'organizer', password: 'organizer-password' });
    const orgSession = await login(env, 'org@example.com', 'organizer-password');
    expect(orgSession.status).toBe(200);
    const link = await resetLinkPost(ctx(post('/api/users/org1/reset-link', {}, cookie), env, 'org1'));
    const token = tokenFromLink(String((await json(link)).resetLink));

    const disabled = await statusPost(ctx(post('/api/users/org1/status', { disabled: true }, cookie), env, 'org1'));
    expect(disabled.status).toBe(200);
    expect(((await json(disabled)).user as Record<string, unknown>).disabledAt).not.toBeNull();
    const row = sqlite.prepare("SELECT session_version, disabled_at FROM user_accounts WHERE id = 'org1'").get() as {
      session_version: number;
      disabled_at: string | null;
    };
    expect(row.session_version).toBeGreaterThanOrEqual(2);
    expect((await adminSessionGet(ctx(get('/api/admin/session', orgSession.cookie), env))).status).toBe(200);
    expect(((await json(await adminSessionGet(ctx(get('/api/admin/session', orgSession.cookie), env)))).signedIn)).toBe(false);
    expect((await previewPost(ctx(post('/api/auth/password-reset/preview', { token }), env))).status).toBe(410);
    expect((await confirmPost(ctx(post('/api/auth/password-reset', { token, password: 'a-brand-new-password' }), env))).status).toBe(410);
    const blocked = await resetLinkPost(ctx(post('/api/users/org1/reset-link', {}, cookie), env, 'org1'));
    expect(blocked.status).toBe(409);

    const enabled = await statusPost(ctx(post('/api/users/org1/status', { disabled: false }, cookie), env, 'org1'));
    expect(enabled.status).toBe(200);
    expect((await login(env, 'org@example.com', 'organizer-password')).status).toBe(200);
    // Old link stays invalid after re-enabling.
    expect((await previewPost(ctx(post('/api/auth/password-reset/preview', { token }), env))).status).toBe(410);
    expect((await statusPost(ctx(post('/api/users/org1/status', { disabled: 'yes' }, cookie), env, 'org1'))).status).toBe(400);
  });

  it('prevents a D1 admin from disabling their own account', async () => {
    const { d1, sqlite } = createMemoryD1();
    const env = envFor(d1);
    await insertAccount(sqlite, { id: 'adm1', email: 'boss@example.com', displayName: 'Boss', role: 'admin', password: 'admin-account-pass' });
    const session = await login(env, 'boss@example.com', 'admin-account-pass');
    const response = await statusPost(ctx(post('/api/users/adm1/status', { disabled: true }, session.cookie), env, 'adm1'));
    expect(response.status).toBe(409);
    expect((await json(response)).error).toBe('cannot_disable_self');
    const row = sqlite.prepare("SELECT disabled_at FROM user_accounts WHERE id = 'adm1'").get() as { disabled_at: string | null };
    expect(row.disabled_at).toBeNull();
  });
});

describe('one-time password reset', () => {
  it('previews without consuming, sets the password once, and rejects replay', async () => {
    const { d1, sqlite } = createMemoryD1();
    const env = envFor(d1);
    const cookie = await adminCookie(env);
    const created = await createUser(env, cookie, 'new@example.com', 'admin');
    const token = tokenFromLink(String(created.body.resetLink));

    const preview = await previewPost(ctx(post('/api/auth/password-reset/preview', { token }), env));
    expect(preview.status).toBe(200);
    expect(preview.headers.get('Cache-Control')).toBe('no-store');
    const previewBody = await json(preview);
    expect(previewBody).toMatchObject({ ok: true, valid: true, email: 'new@example.com', purpose: 'setup' });
    expect((await previewPost(ctx(post('/api/auth/password-reset/preview', { token }), env))).status).toBe(200);

    expect((await confirmPost(ctx(post('/api/auth/password-reset', { token, password: 'short' }), env))).status).toBe(400);
    expect((await confirmPost(ctx(post('/api/auth/password-reset', { token, password: 'x'.repeat(257) }), env))).status).toBe(400);

    const confirm = await confirmPost(ctx(post('/api/auth/password-reset', { token, password: 'my-new-secret-password' }), env));
    expect(confirm.status).toBe(200);
    expect(await json(confirm)).toEqual({ ok: true });
    const row = sqlite.prepare("SELECT password_hash FROM user_accounts WHERE email = 'new@example.com'").get() as { password_hash: string };
    expect(row.password_hash.startsWith('pbkdf2_sha256$100000$')).toBe(true);

    const replay = await confirmPost(ctx(post('/api/auth/password-reset', { token, password: 'another-new-password' }), env));
    expect(replay.status).toBe(410);
    expect((await json(replay)).error).toBe('invalid_or_expired');
    expect((await login(env, 'new@example.com', 'my-new-secret-password')).status).toBe(200);
    expect((await login(env, 'new@example.com', 'another-new-password')).status).toBe(401);
  });

  it('lets only one of two concurrent confirmations succeed', async () => {
    const { d1 } = createMemoryD1();
    const env = envFor(d1);
    const cookie = await adminCookie(env);
    const created = await createUser(env, cookie, 'race@example.com');
    const token = tokenFromLink(String(created.body.resetLink));
    const results = await Promise.all([
      confirmPost(ctx(post('/api/auth/password-reset', { token, password: 'first-race-password' }), env)),
      confirmPost(ctx(post('/api/auth/password-reset', { token, password: 'second-race-password' }), env)),
    ]);
    expect(results.map((result) => result.status).sort()).toEqual([200, 410]);
  });

  it('rejects expired tokens and malformed tokens', async () => {
    const { d1, sqlite } = createMemoryD1();
    const env = envFor(d1);
    const cookie = await adminCookie(env);
    const created = await createUser(env, cookie, 'late@example.com');
    const token = tokenFromLink(String(created.body.resetLink));
    sqlite.prepare("UPDATE password_reset_tokens SET expires_at = '2000-01-01T00:00:00.000Z'").run();
    expect((await previewPost(ctx(post('/api/auth/password-reset/preview', { token }), env))).status).toBe(410);
    expect((await confirmPost(ctx(post('/api/auth/password-reset', { token, password: 'valid-length-password' }), env))).status).toBe(410);
    expect((await previewPost(ctx(post('/api/auth/password-reset/preview', { token: 'nope' }), env))).status).toBe(404);
    const unknown = 'A'.repeat(43);
    expect((await previewPost(ctx(post('/api/auth/password-reset/preview', { token: unknown }), env))).status).toBe(404);
  });

  it('revokes existing sessions when the password is reset', async () => {
    const { d1, sqlite } = createMemoryD1();
    const env = envFor(d1);
    const cookie = await adminCookie(env);
    await insertAccount(sqlite, { id: 'org1', email: 'org@example.com', displayName: 'Org', role: 'organizer', password: 'organizer-password' });
    const session = await login(env, 'org@example.com', 'organizer-password');
    expect(session.status).toBe(200);
    const before = sqlite.prepare("SELECT session_version FROM user_accounts WHERE id = 'org1'").get() as { session_version: number };
    const link = await resetLinkPost(ctx(post('/api/users/org1/reset-link', {}, cookie), env, 'org1'));
    const token = tokenFromLink(String((await json(link)).resetLink));
    expect((await confirmPost(ctx(post('/api/auth/password-reset', { token, password: 'changed-password-123' }), env))).status).toBe(200);
    const after = sqlite.prepare("SELECT session_version FROM user_accounts WHERE id = 'org1'").get() as { session_version: number };
    expect(after.session_version).toBe(before.session_version + 1);
    const check = await adminSessionGet(ctx(get('/api/admin/session', session.cookie), env));
    expect((await json(check)).signedIn).toBe(false);
    expect((await login(env, 'org@example.com', 'organizer-password')).status).toBe(401);
    expect((await login(env, 'org@example.com', 'changed-password-123')).status).toBe(200);
  });

  it('rejects cross-origin reset requests', async () => {
    const { d1 } = createMemoryD1();
    const env = envFor(d1);
    expect((await previewPost(ctx(post('/api/auth/password-reset/preview', { token: 'A'.repeat(43) }, undefined, 'https://evil.test'), env))).status).toBe(403);
    expect((await confirmPost(ctx(post('/api/auth/password-reset', { token: 'A'.repeat(43), password: 'valid-length-password' }, undefined, null), env))).status).toBe(403);
  });

  it('rate-limits repeated reset confirmations per IP', async () => {
    const { d1 } = createMemoryD1();
    const env = envFor(d1);
    let last = 0;
    for (let i = 0; i < 11; i++) {
      last = (await confirmPost(ctx(post('/api/auth/password-reset', { token: 'A'.repeat(43), password: 'valid-length-password' }), env))).status;
    }
    expect(last).toBe(429);
  });
});
