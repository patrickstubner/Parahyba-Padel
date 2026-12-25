import { describe, expect, it } from '@rstest/core';
import { onRequestDelete, onRequestGet, onRequestPost } from '../../functions/api/admin/session.ts';
import { onRequestGet as sessionGet } from '../../functions/api/auth/session.ts';
import { ADMIN_SESSION_COOKIE } from '../../functions/lib/adminSession.ts';
import { createMemoryD1 } from './helpers/sqlite-d1.ts';
import type { Env } from '../../functions/types.ts';

const SIGNING = 'test-session-signing-key-32bytes!!';
const ADMIN_SECRET = 'super-admin-secret-value-32bytes!';
const ORIGIN = 'https://example.test';

function envFor(d1: Env['DB'], extra: Partial<Env> = {}): Env {
  return { DB: d1, SESSION_SIGNING_KEY: SIGNING, SUPER_ADMIN_SECRET: ADMIN_SECRET, SESSION_TTL_SECONDS: '86400', ...extra };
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

function cookieFrom(response: Response): string {
  const raw = response.headers.get('Set-Cookie') ?? '';
  const match = /pp_admin_session=([^;]+)/.exec(raw);
  return match?.[1] ? `${ADMIN_SESSION_COOKIE}=${match[1]}` : '';
}

describe('Super-Admin session', () => {
  it('fails closed when the secret is missing or too short and never leaks that status', async () => {
    const { d1 } = createMemoryD1();
    const missing = await onRequestPost({
      request: jsonRequest('/api/admin/session', { secret: ADMIN_SECRET }),
      env: envFor(d1, { SUPER_ADMIN_SECRET: undefined }),
    });
    expect(missing.status).toBe(401);
    expect(await missing.json()).toEqual({ error: 'unauthorized' });

    const short = await onRequestGet({
      request: new Request(`${ORIGIN}/api/admin/session`),
      env: envFor(d1, { SUPER_ADMIN_SECRET: 'too-short' }),
    });
    expect(short.status).toBe(200);
    expect(await short.json()).toEqual({ ok: true, isSuperAdmin: false });
  });

  it('logs in with a signed HttpOnly cookie, reports the session, and revokes it on logout', async () => {
    const { d1 } = createMemoryD1();
    const env = envFor(d1);
    const denied = await onRequestPost({
      request: jsonRequest('/api/admin/session', { secret: 'wrong-secret-value-that-is-long' }),
      env,
    });
    expect(denied.status).toBe(401);

    const login = await onRequestPost({
      request: jsonRequest('/api/admin/session', { secret: ADMIN_SECRET }),
      env,
    });
    expect(login.status).toBe(200);
    expect(login.headers.get('Cache-Control')).toBe('no-store');
    expect(login.headers.get('Set-Cookie') ?? '').toContain('HttpOnly');
    expect(login.headers.get('Set-Cookie') ?? '').toContain('Secure');
    expect(login.headers.get('Set-Cookie') ?? '').toContain('SameSite=Lax');
    expect(login.headers.get('Set-Cookie') ?? '').toContain('Path=/');
    const cookie = cookieFrom(login);

    const check = await onRequestGet({
      request: new Request(`${ORIGIN}/api/admin/session`, { headers: { Cookie: cookie } }),
      env,
    });
    expect(await check.json()).toEqual({ ok: true, isSuperAdmin: true });

    const folded = await sessionGet({
      request: new Request(`${ORIGIN}/api/auth/session`, { headers: { Cookie: cookie } }),
      env,
    });
    expect(folded.status).toBe(200);
    expect(await folded.json()).toEqual({ ok: true, isSuperAdmin: true });

    const logout = await onRequestDelete({
      request: new Request(`${ORIGIN}/api/admin/session`, { method: 'DELETE', headers: { Origin: ORIGIN, Cookie: cookie } }),
      env,
    });
    expect(logout.status).toBe(200);
    expect(logout.headers.get('Set-Cookie') ?? '').toContain('Max-Age=0');

    const reused = await onRequestGet({
      request: new Request(`${ORIGIN}/api/admin/session`, { headers: { Cookie: cookie } }),
      env,
    });
    expect(await reused.json()).toEqual({ ok: true, isSuperAdmin: false });
  });

  it('rate-limits brute-force login attempts with 429 and Retry-After', async () => {
    const { d1 } = createMemoryD1();
    const env = envFor(d1);
    let last = new Response();
    for (let i = 0; i < 9; i++) {
      last = await onRequestPost({
        request: jsonRequest('/api/admin/session', { secret: 'wrong-secret-value-that-is-long' }),
        env,
      });
    }
    expect(last.status).toBe(429);
    expect(last.headers.get('Retry-After')).toBeTruthy();
    expect(last.headers.get('Cache-Control')).toBe('no-store');
  });
});
