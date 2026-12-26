import { describe, expect, it } from '@rstest/core';
import { onRequestDelete, onRequestGet, onRequestPost } from '../../functions/api/admin/session.ts';
import { onRequestPost as loginPost } from '../../functions/api/auth/login.ts';
import { onRequestGet as sessionGet } from '../../functions/api/auth/session.ts';
import { onRequestPost as organizerLogout } from '../../functions/api/auth/logout.ts';
import { onRequestGet as listGet } from '../../functions/api/tournaments/index.ts';
import { ADMIN_SESSION_COOKIE, createAdminSessionValue, readAdminSessionClaims } from '../../functions/lib/adminSession.ts';
import { createSessionValue, readSessionClaims } from '../../functions/lib/session.ts';
import { onRequestGet as organizersListGet, onRequestPost as organizersCreatePost } from '../../functions/api/organizers/index.ts';
import { onRequestPost as ensurePost } from '../../functions/api/organizers/ensure.ts';
import { onRequestPost as revokePost } from '../../functions/api/organizers/[id]/revoke.ts';
import { onRequestPost as replacePost } from '../../functions/api/organizers/[id]/replace.ts';
import { onRequestPost as qrPost } from '../../functions/api/organizers/[id]/qr.ts';
import { SESSION_COOKIE } from '../../functions/lib/session.ts';
import { hashPassword, verifyPassword, PBKDF2_ITERATIONS } from '../../functions/lib/password.ts';
import { createMemoryD1 } from './helpers/sqlite-d1.ts';
import type { Env } from '../../functions/types.ts';
import type { DatabaseSync } from 'node:sqlite';

const SIGNING = 'test-session-signing-key-32bytes!!';
// 20 characters: shorter than the old 32-byte minimum that silently blocked login.
const ADMIN_PASSWORD = 'correct-horse-battery';
const SHORT_ADMIN_PASSWORD = 'twelve-chars';
const ADMIN_EMAIL = 'admin@example.com';
const ORIGIN = 'https://example.test';

function envFor(d1: Env['DB'], extra: Partial<Env> = {}): Env {
  return {
    DB: d1,
    SESSION_SIGNING_KEY: SIGNING,
    SUPER_ADMIN_SECRET: ADMIN_PASSWORD,
    ADMIN_EMAIL: ADMIN_EMAIL,
    SESSION_TTL_SECONDS: '86400',
    ...extra,
  };
}

function jsonRequest(path: string, body: unknown, cookie?: string): Request {
  const headers = new Headers({
    'Content-Type': 'application/json',
    Origin: ORIGIN,
  });
  if (cookie) {
    headers.set('Cookie', cookie);
  }
  return new Request(`${ORIGIN}${path}`, { method: 'POST', headers, body: JSON.stringify(body) });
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

async function insertAccount(
  sqlite: DatabaseSync,
  account: { id: string; email: string; displayName: string; role: 'organizer' | 'admin'; password: string; disabled?: boolean },
): Promise<void> {
  const hash = await hashPassword(account.password);
  sqlite
    .prepare(
      `INSERT INTO user_accounts (id, email, display_name, role, password_hash, session_version, created_at, disabled_at)
       VALUES (?, ?, ?, ?, ?, 0, ?, ?)`,
    )
    .run(
      account.id,
      account.email,
      account.displayName,
      account.role,
      hash,
      '2026-12-26T00:00:00.000Z',
      account.disabled ? '2026-12-26T01:00:00.000Z' : null,
    );
}

describe('password hashing', () => {
  it('hashes with PBKDF2-SHA-256 at 100,000 iterations and verifies in constant-length comparison', async () => {
    const hash = await hashPassword('a-long-enough-password');
    const parts = hash.split('$');
    expect(parts[0]).toBe('pbkdf2_sha256');
    expect(parts[1]).toBe(String(PBKDF2_ITERATIONS));
    expect(PBKDF2_ITERATIONS).toBe(100_000);
    expect(await verifyPassword('a-long-enough-password', hash)).toBe(true);
    expect(await verifyPassword('another-long-password', hash)).toBe(false);
    expect(await verifyPassword('a-long-enough-password', 'not-a-hash')).toBe(false);
    expect(await verifyPassword('a-long-enough-password', null)).toBe(false);
  });
});

describe('neutral email + password login', () => {
  it('fails closed when the admin password is missing or shorter than 12 characters and never leaks that status', async () => {
    const { d1 } = createMemoryD1();
    const missing = await onRequestPost({
      request: jsonRequest('/api/admin/session', { email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
      env: envFor(d1, { SUPER_ADMIN_SECRET: undefined }),
    });
    expect(missing.status).toBe(401);
    expect(await missing.json()).toEqual({ error: 'unauthorized' });

    const short = await onRequestPost({
      request: jsonRequest('/api/admin/session', { email: ADMIN_EMAIL, password: 'too-short' }),
      env: envFor(d1, { SUPER_ADMIN_SECRET: 'too-short' }),
    });
    expect(short.status).toBe(401);

    const noEmail = await onRequestPost({
      request: jsonRequest('/api/admin/session', { email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
      env: envFor(d1, { ADMIN_EMAIL: undefined }),
    });
    expect(noEmail.status).toBe(401);

    const check = await onRequestGet({
      request: new Request(`${ORIGIN}/api/admin/session`),
      env: envFor(d1, { SUPER_ADMIN_SECRET: 'too-short' }),
    });
    expect(check.status).toBe(200);
    expect(await check.json()).toEqual({
      ok: true,
      isSuperAdmin: false,
      signedIn: false,
      role: null,
      email: null,
      displayName: null,
    });
  });

  it('fails closed without the signing key', async () => {
    const { d1 } = createMemoryD1();
    const response = await onRequestPost({
      request: jsonRequest('/api/admin/session', { email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
      env: envFor(d1, { SESSION_SIGNING_KEY: undefined }),
    });
    expect(response.status).toBe(401);
  });

  it('rejects cross-origin login and logout attempts', async () => {
    const { d1 } = createMemoryD1();
    const env = envFor(d1);
    const foreign = await onRequestPost({
      request: new Request(`${ORIGIN}/api/admin/session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' },
        body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
      }),
      env,
    });
    expect(foreign.status).toBe(403);
    const foreignLogout = await onRequestDelete({
      request: new Request(`${ORIGIN}/api/admin/session`, { method: 'DELETE', headers: { Origin: 'https://evil.example' } }),
      env,
    });
    expect(foreignLogout.status).toBe(403);
  });

  it('accepts the saved SUPER_ADMIN_SECRET as password when it has at least 12 characters', async () => {
    const { d1 } = createMemoryD1();
    const env = envFor(d1, { SUPER_ADMIN_SECRET: SHORT_ADMIN_PASSWORD });
    expect(SHORT_ADMIN_PASSWORD.length).toBe(12);
    const login = await onRequestPost({
      request: jsonRequest('/api/admin/session', { email: '  Admin@Example.COM ', password: SHORT_ADMIN_PASSWORD }),
      env,
    });
    expect(login.status).toBe(200);
    const cookie = cookieFrom(login, ADMIN_SESSION_COOKIE);
    const check = await onRequestGet({
      request: new Request(`${ORIGIN}/api/admin/session`, { headers: { Cookie: cookie } }),
      env,
    });
    expect(await check.json()).toMatchObject({ ok: true, isSuperAdmin: true, signedIn: true, email: ADMIN_EMAIL });
  });

  it('prefers ADMIN_PASSWORD over SUPER_ADMIN_SECRET when both are set', async () => {
    const { d1 } = createMemoryD1();
    const env = envFor(d1, { ADMIN_PASSWORD: 'dedicated-admin-password' });
    const old = await onRequestPost({
      request: jsonRequest('/api/admin/session', { email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
      env,
    });
    expect(old.status).toBe(401);
    const login = await onRequestPost({
      request: jsonRequest('/api/admin/session', { email: ADMIN_EMAIL, password: 'dedicated-admin-password' }),
      env,
    });
    expect(login.status).toBe(200);
  });

  it('rejects a wrong email or a wrong password with the same 401 response', async () => {
    const { d1 } = createMemoryD1();
    const env = envFor(d1);
    const wrongEmail = await onRequestPost({
      request: jsonRequest('/api/admin/session', { email: 'other@example.com', password: ADMIN_PASSWORD }),
      env,
    });
    const wrongPassword = await onRequestPost({
      request: jsonRequest('/api/admin/session', { email: ADMIN_EMAIL, password: 'wrong-password-value' }),
      env,
    });
    expect(wrongEmail.status).toBe(401);
    expect(wrongPassword.status).toBe(401);
    expect(await wrongEmail.json()).toEqual(await wrongPassword.json());
  });

  it('logs in the env admin with a signed HttpOnly cookie, reports email, and revokes it on logout', async () => {
    const { d1 } = createMemoryD1();
    const env = envFor(d1);
    const login = await loginPost({
      request: jsonRequest('/api/auth/login', { email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
      env,
    });
    expect(login.status).toBe(200);
    expect(login.headers.get('Cache-Control')).toBe('no-store');
    const adminCookieHeader = setCookies(login).find((value) => value.startsWith(`${ADMIN_SESSION_COOKIE}=`)) ?? '';
    expect(adminCookieHeader).toContain('HttpOnly');
    expect(adminCookieHeader).toContain('Secure');
    expect(adminCookieHeader).toContain('SameSite=Lax');
    expect(adminCookieHeader).toContain('Path=/');
    expect(await login.json()).toMatchObject({ ok: true, isSuperAdmin: true, role: 'admin', email: ADMIN_EMAIL });
    const cookie = cookieFrom(login, ADMIN_SESSION_COOKIE);

    const check = await onRequestGet({
      request: new Request(`${ORIGIN}/api/admin/session`, { headers: { Cookie: cookie } }),
      env,
    });
    expect(await check.json()).toEqual({
      ok: true,
      isSuperAdmin: true,
      signedIn: true,
      role: 'admin',
      email: ADMIN_EMAIL,
      displayName: ADMIN_EMAIL,
    });

    const folded = await sessionGet({
      request: new Request(`${ORIGIN}/api/auth/session`, { headers: { Cookie: cookie } }),
      env,
    });
    expect(folded.status).toBe(200);
    expect(await folded.json()).toMatchObject({ ok: true, isSuperAdmin: true, email: ADMIN_EMAIL });

    const logout = await onRequestDelete({
      request: new Request(`${ORIGIN}/api/admin/session`, { method: 'DELETE', headers: { Origin: ORIGIN, Cookie: cookie } }),
      env,
    });
    expect(logout.status).toBe(200);
    const cleared = setCookies(logout);
    expect(cleared.some((value) => value.startsWith(`${ADMIN_SESSION_COOKIE}=`) && value.includes('Max-Age=0'))).toBe(true);
    expect(cleared.some((value) => value.startsWith(`${SESSION_COOKIE}=`) && value.includes('Max-Age=0'))).toBe(true);

    const reused = await onRequestGet({
      request: new Request(`${ORIGIN}/api/admin/session`, { headers: { Cookie: cookie } }),
      env,
    });
    expect(await reused.json()).toMatchObject({ ok: true, isSuperAdmin: false, signedIn: false });
  });

  it('logs in a D1 admin account and revokes its sessions through user_accounts.session_version', async () => {
    const { d1, sqlite } = createMemoryD1();
    await insertAccount(sqlite, {
      id: 'usr-admin-1',
      email: 'second-admin@example.com',
      displayName: 'Second Admin',
      role: 'admin',
      password: 'account-admin-password',
    });
    const env = envFor(d1);
    const wrong = await onRequestPost({
      request: jsonRequest('/api/admin/session', { email: 'second-admin@example.com', password: 'wrong-password-value' }),
      env,
    });
    expect(wrong.status).toBe(401);

    const login = await onRequestPost({
      request: jsonRequest('/api/admin/session', { email: 'Second-Admin@example.com', password: 'account-admin-password' }),
      env,
    });
    expect(login.status).toBe(200);
    expect(await login.json()).toMatchObject({ isSuperAdmin: true, role: 'admin', displayName: 'Second Admin' });
    const cookie = cookieFrom(login, ADMIN_SESSION_COOKIE);

    const list = await listGet({ request: new Request(`${ORIGIN}/api/tournaments`, { headers: { Cookie: cookie } }), env });
    expect(list.status).toBe(200);

    await onRequestDelete({
      request: new Request(`${ORIGIN}/api/admin/session`, { method: 'DELETE', headers: { Origin: ORIGIN, Cookie: cookie } }),
      env,
    });
    const reused = await onRequestGet({
      request: new Request(`${ORIGIN}/api/admin/session`, { headers: { Cookie: cookie } }),
      env,
    });
    expect(await reused.json()).toMatchObject({ isSuperAdmin: false });
  });

  it('rejects disabled D1 accounts', async () => {
    const { d1, sqlite } = createMemoryD1();
    await insertAccount(sqlite, {
      id: 'usr-disabled',
      email: 'disabled@example.com',
      displayName: 'Disabled',
      role: 'admin',
      password: 'disabled-account-password',
      disabled: true,
    });
    const response = await onRequestPost({
      request: jsonRequest('/api/admin/session', { email: 'disabled@example.com', password: 'disabled-account-password' }),
      env: envFor(d1),
    });
    expect(response.status).toBe(401);
  });

  it('logs in a D1 organizer account with an organizer cookie that works on session and tournament APIs', async () => {
    const { d1, sqlite } = createMemoryD1();
    await insertAccount(sqlite, {
      id: 'usr-org-1',
      email: 'organizer@example.com',
      displayName: 'Org Person',
      role: 'organizer',
      password: 'organizer-account-pass',
    });
    const env = envFor(d1);
    const login = await onRequestPost({
      request: jsonRequest('/api/admin/session', { email: 'organizer@example.com', password: 'organizer-account-pass' }),
      env,
    });
    expect(login.status).toBe(200);
    expect(await login.json()).toMatchObject({ ok: true, isSuperAdmin: false, signedIn: true, role: 'organizer' });
    const cookie = cookieFrom(login, SESSION_COOKIE);
    expect(cookie).not.toBe('');
    expect(cookieFrom(login, ADMIN_SESSION_COOKIE)).toBe('');

    const adminState = await onRequestGet({
      request: new Request(`${ORIGIN}/api/admin/session`, { headers: { Cookie: cookie } }),
      env,
    });
    expect(await adminState.json()).toEqual({
      ok: true,
      isSuperAdmin: false,
      signedIn: true,
      role: 'organizer',
      email: 'organizer@example.com',
      displayName: 'Org Person',
    });

    const session = await sessionGet({
      request: new Request(`${ORIGIN}/api/auth/session`, { headers: { Cookie: cookie } }),
      env,
    });
    expect(session.status).toBe(200);
    expect(await session.json()).toMatchObject({
      ok: true,
      isSuperAdmin: false,
      email: 'organizer@example.com',
      displayName: 'Org Person',
      organizer: { id: 'usr-org-1', name: 'Org Person', role: 'owner' },
    });

    const list = await listGet({ request: new Request(`${ORIGIN}/api/tournaments`, { headers: { Cookie: cookie } }), env });
    expect(list.status).toBe(200);

    const logout = await organizerLogout({
      request: new Request(`${ORIGIN}/api/auth/logout`, { method: 'POST', headers: { Origin: ORIGIN, Cookie: cookie } }),
      env,
    });
    expect(logout.status).toBe(200);
    const after = await sessionGet({
      request: new Request(`${ORIGIN}/api/auth/session`, { headers: { Cookie: cookie } }),
      env,
    });
    expect(after.status).toBe(401);
  });

  it('rate-limits brute-force login attempts per IP with 429 and Retry-After', async () => {
    const { d1 } = createMemoryD1();
    const env = envFor(d1);
    let last = new Response();
    for (let i = 0; i < 9; i++) {
      last = await onRequestPost({
        request: jsonRequest('/api/admin/session', { email: `guess${i}@example.com`, password: 'wrong-password-value' }),
        env,
      });
    }
    expect(last.status).toBe(429);
    expect(last.headers.get('Retry-After')).toBeTruthy();
    expect(last.headers.get('Cache-Control')).toBe('no-store');
  });

  it('rate-limits repeated attempts against one email across client IPs', async () => {
    const { d1 } = createMemoryD1();
    const env = envFor(d1);
    let last = new Response();
    for (let i = 0; i < 9; i++) {
      const request = jsonRequest('/api/admin/session', { email: ADMIN_EMAIL, password: 'wrong-password-value' });
      request.headers.set('CF-Connecting-IP', `203.0.113.${i + 1}`);
      last = await onRequestPost({ request, env });
    }
    expect(last.status).toBe(429);
  });

  it('revokes an env admin session server-side through POST /api/auth/logout and clears both cookies', async () => {
    const { d1 } = createMemoryD1();
    const env = envFor(d1);
    const login = await loginPost({
      request: jsonRequest('/api/auth/login', { email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
      env,
    });
    expect(login.status).toBe(200);
    const cookie = cookieFrom(login, ADMIN_SESSION_COOKIE);
    expect(cookie).not.toBe('');

    const logout = await organizerLogout({
      request: new Request(ORIGIN + '/api/auth/logout', { method: 'POST', headers: { Origin: ORIGIN, Cookie: cookie } }),
      env,
    });
    expect(logout.status).toBe(200);
    expect(await logout.json()).toEqual({ ok: true });
    const cleared = setCookies(logout);
    expect(cleared.some((value) => value.startsWith(ADMIN_SESSION_COOKIE + '=') && value.includes('Max-Age=0'))).toBe(true);
    expect(cleared.some((value) => value.startsWith(SESSION_COOKIE + '=') && value.includes('Max-Age=0'))).toBe(true);

    const replayAdmin = await onRequestGet({
      request: new Request(ORIGIN + '/api/admin/session', { headers: { Cookie: cookie } }),
      env,
    });
    expect(await replayAdmin.json()).toMatchObject({ isSuperAdmin: false, signedIn: false });
    const replaySession = await sessionGet({
      request: new Request(ORIGIN + '/api/auth/session', { headers: { Cookie: cookie } }),
      env,
    });
    expect(replaySession.status).toBe(401);
    const replayList = await listGet({ request: new Request(ORIGIN + '/api/tournaments', { headers: { Cookie: cookie } }), env });
    expect(replayList.status).toBe(401);
  });

  it('revokes a D1 admin session server-side through POST /api/auth/logout', async () => {
    const { d1, sqlite } = createMemoryD1();
    await insertAccount(sqlite, {
      id: 'usr-admin-logout',
      email: 'logout-admin@example.com',
      displayName: 'Logout Admin',
      role: 'admin',
      password: 'account-admin-password',
    });
    const env = envFor(d1);
    const login = await loginPost({
      request: jsonRequest('/api/auth/login', { email: 'logout-admin@example.com', password: 'account-admin-password' }),
      env,
    });
    expect(login.status).toBe(200);
    const cookie = cookieFrom(login, ADMIN_SESSION_COOKIE);
    const before = sqlite.prepare('SELECT session_version FROM user_accounts WHERE id = ?').get('usr-admin-logout') as {
      session_version: number;
    };

    const logout = await organizerLogout({
      request: new Request(ORIGIN + '/api/auth/logout', { method: 'POST', headers: { Origin: ORIGIN, Cookie: cookie } }),
      env,
    });
    expect(logout.status).toBe(200);
    const cleared = setCookies(logout);
    expect(cleared.some((value) => value.startsWith(ADMIN_SESSION_COOKIE + '=') && value.includes('Max-Age=0'))).toBe(true);
    expect(cleared.some((value) => value.startsWith(SESSION_COOKIE + '=') && value.includes('Max-Age=0'))).toBe(true);
    const after = sqlite.prepare('SELECT session_version FROM user_accounts WHERE id = ?').get('usr-admin-logout') as {
      session_version: number;
    };
    expect(after.session_version).toBe(before.session_version + 1);

    const replayAdmin = await onRequestGet({
      request: new Request(ORIGIN + '/api/admin/session', { headers: { Cookie: cookie } }),
      env,
    });
    expect(await replayAdmin.json()).toMatchObject({ isSuperAdmin: false, signedIn: false });
    const replaySession = await sessionGet({
      request: new Request(ORIGIN + '/api/auth/session', { headers: { Cookie: cookie } }),
      env,
    });
    expect(replaySession.status).toBe(401);
  });

  it('reports the D1 admin display name on GET /api/auth/session like GET /api/admin/session', async () => {
    const { d1, sqlite } = createMemoryD1();
    await insertAccount(sqlite, {
      id: 'usr-admin-named',
      email: 'named-admin@example.com',
      displayName: 'Named Admin',
      role: 'admin',
      password: 'account-admin-password',
    });
    const env = envFor(d1);
    const login = await loginPost({
      request: jsonRequest('/api/auth/login', { email: 'named-admin@example.com', password: 'account-admin-password' }),
      env,
    });
    const cookie = cookieFrom(login, ADMIN_SESSION_COOKIE);
    const folded = await sessionGet({
      request: new Request(ORIGIN + '/api/auth/session', { headers: { Cookie: cookie } }),
      env,
    });
    expect(folded.status).toBe(200);
    expect(await folded.json()).toEqual({
      ok: true,
      isSuperAdmin: true,
      signedIn: true,
      role: 'admin',
      email: 'named-admin@example.com',
      displayName: 'Named Admin',
    });
  });

  it('rejects a D1 organizer account on tournament-scoped organizer management with 403', async () => {
    const { d1, sqlite } = createMemoryD1();
    await insertAccount(sqlite, {
      id: 'usr-org-scope',
      email: 'scope-organizer@example.com',
      displayName: 'Scope Organizer',
      role: 'organizer',
      password: 'organizer-account-pass',
    });
    const env = envFor(d1);
    const login = await loginPost({
      request: jsonRequest('/api/auth/login', { email: 'scope-organizer@example.com', password: 'organizer-account-pass' }),
      env,
    });
    expect(login.status).toBe(200);
    const cookie = cookieFrom(login, SESSION_COOKIE);
    expect(cookie).not.toBe('');

    const list = await organizersListGet({
      request: new Request(ORIGIN + '/api/organizers', { headers: { Cookie: cookie } }),
      env,
    });
    expect(list.status).toBe(403);
    expect(await list.json()).toEqual({ error: 'forbidden' });

    const create = await organizersCreatePost({
      request: jsonRequest('/api/organizers', { name: 'New Co Organizer' }, cookie),
      env,
    });
    expect(create.status).toBe(403);
    expect(await create.json()).toEqual({ error: 'forbidden' });

    for (const handler of [revokePost, replacePost, qrPost]) {
      const response = await handler({
        request: jsonRequest('/api/organizers/org-target/revoke', {}, cookie),
        env,
        params: { id: 'org-target' },
      });
      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({ error: 'forbidden' });
    }

    const ensure = await ensurePost({
      request: jsonRequest('/api/organizers/ensure', { slug: 'club-open', title: 'Club Open', ownerName: 'Ana Owner' }, cookie),
      env,
    });
    expect(ensure.status).toBe(403);

    const rows = sqlite.prepare('SELECT COUNT(*) AS n FROM tournament_organizers').get() as { n: number };
    expect(rows.n).toBe(0);

    // The account session itself stays valid for the overview and tournament APIs.
    const tournaments = await listGet({ request: new Request(ORIGIN + '/api/tournaments', { headers: { Cookie: cookie } }), env });
    expect(tournaments.status).toBe(200);
  });

  it('round-trips Unicode emails and display names in admin and organizer session cookies', async () => {
    const { d1, sqlite } = createMemoryD1();
    await insertAccount(sqlite, {
      id: 'usr-unicode-admin',
      email: 'jo\u00e3o@example.com',
      displayName: 'Jana\u00edna',
      role: 'admin',
      password: 'unicode-admin-password',
    });
    await insertAccount(sqlite, {
      id: 'usr-unicode-org',
      email: 'concei\u00e7\u00e3o@example.com',
      displayName: 'Concei\u00e7\u00e3o',
      role: 'organizer',
      password: 'unicode-organizer-pass',
    });
    const env = envFor(d1);

    const adminLogin = await loginPost({
      request: jsonRequest('/api/auth/login', { email: 'Jo\u00e3o@example.com', password: 'unicode-admin-password' }),
      env,
    });
    expect(adminLogin.status).toBe(200);
    const adminCookie = cookieFrom(adminLogin, ADMIN_SESSION_COOKIE);
    expect(adminCookie).not.toBe('');
    const adminClaims = await readAdminSessionClaims(SIGNING, adminCookie, 0);
    expect(adminClaims?.eml).toBe('jo\u00e3o@example.com');
    const adminState = await onRequestGet({
      request: new Request(ORIGIN + '/api/admin/session', { headers: { Cookie: adminCookie } }),
      env,
    });
    expect(await adminState.json()).toMatchObject({ isSuperAdmin: true, email: 'jo\u00e3o@example.com', displayName: 'Jana\u00edna' });
    const adminFolded = await sessionGet({
      request: new Request(ORIGIN + '/api/auth/session', { headers: { Cookie: adminCookie } }),
      env,
    });
    expect(await adminFolded.json()).toMatchObject({ isSuperAdmin: true, displayName: 'Jana\u00edna' });

    const orgLogin = await loginPost({
      request: jsonRequest('/api/auth/login', { email: 'concei\u00e7\u00e3o@example.com', password: 'unicode-organizer-pass' }),
      env,
    });
    expect(orgLogin.status).toBe(200);
    const orgCookie = cookieFrom(orgLogin, SESSION_COOKIE);
    expect(orgCookie).not.toBe('');
    const orgClaims = await readSessionClaims(SIGNING, orgCookie, 0);
    expect(orgClaims?.eml).toBe('concei\u00e7\u00e3o@example.com');
    const orgState = await sessionGet({
      request: new Request(ORIGIN + '/api/auth/session', { headers: { Cookie: orgCookie } }),
      env,
    });
    expect(orgState.status).toBe(200);
    expect(await orgState.json()).toMatchObject({ role: 'organizer', email: 'concei\u00e7\u00e3o@example.com', displayName: 'Concei\u00e7\u00e3o' });

    // Direct unit round-trip with Unicode in the claims payload.
    const value = await createAdminSessionValue(SIGNING, {
      kind: 'admin',
      ver: 1,
      exp: 4_000_000_000,
      eml: 'jo\u00e3o@example.com',
    });
    expect((await readAdminSessionClaims(SIGNING, ADMIN_SESSION_COOKIE + '=' + value, 0))?.eml).toBe('jo\u00e3o@example.com');
    const orgValue = await createSessionValue(SIGNING, {
      oid: 'usr-unicode-org',
      tid: '',
      ver: 1,
      exp: 4_000_000_000,
      src: 'account',
      eml: 'concei\u00e7\u00e3o@example.com',
    });
    expect((await readSessionClaims(SIGNING, SESSION_COOKIE + '=' + orgValue, 0))?.eml).toBe('concei\u00e7\u00e3o@example.com');
  });
});
