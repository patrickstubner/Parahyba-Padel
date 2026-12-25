import { describe, expect, it } from '@rstest/core';
import { onRequestPost as ensurePost } from '../../functions/api/organizers/ensure.ts';
import { onRequestGet as listGet, onRequestPost as createPost } from '../../functions/api/organizers/index.ts';
import { onRequestPost as redeemPost } from '../../functions/api/auth/invite/redeem.ts';
import { onRequestGet as sessionGet } from '../../functions/api/auth/session.ts';
import { onRequestPost as logoutPost } from '../../functions/api/auth/logout.ts';
import { onRequestPost as revokePost } from '../../functions/api/organizers/[id]/revoke.ts';
import { onRequestPost as replacePost } from '../../functions/api/organizers/[id]/replace.ts';
import { onRequestPost as qrPost } from '../../functions/api/organizers/[id]/qr.ts';
import { consumeRateLimit } from '../../functions/lib/rateLimit.ts';
import { createMemoryD1 } from './helpers/sqlite-d1.ts';
import type { Env } from '../../functions/types.ts';

const SECRET = 'test-session-signing-key-32bytes!!';
const ORIGIN = 'https://example.test';

function envFor(d1: Env['DB']): Env {
  return { DB: d1, SESSION_SIGNING_KEY: SECRET, SESSION_TTL_SECONDS: '86400' };
}

function jsonRequest(path: string, body: unknown, cookie?: string, origin = ORIGIN): Request {
  const headers = new Headers({
    'Content-Type': 'application/json',
    Origin: origin,
  });
  if (cookie) {
    headers.set('Cookie', cookie);
  }
  return new Request(`${ORIGIN}${path}`, { method: 'POST', headers, body: JSON.stringify(body) });
}

function cookieFrom(response: Response): string {
  const raw = response.headers.get('Set-Cookie') ?? '';
  const match = /pp_org_session=([^;]+)/.exec(raw);
  return match?.[1] ? `pp_org_session=${match[1]}` : '';
}

async function bootstrap(d1: Env['DB'], slug = 'club-open'): Promise<string> {
  const response = await ensurePost({
    request: jsonRequest('/api/organizers/ensure', { slug, title: 'Club Open', ownerName: 'Ana Owner' }),
    env: envFor(d1),
  });
  expect(response.status).toBe(200);
  return cookieFrom(response);
}

async function ownerId(d1: Env['DB'], cookie: string): Promise<string> {
  const listed = await listGet({
    request: new Request(`${ORIGIN}/api/organizers`, { headers: { Cookie: cookie } }),
    env: envFor(d1),
  });
  const body = (await listed.json()) as { organizers: Array<{ id: string; role: string }> };
  const owner = body.organizers.find((row) => row.role === 'owner');
  expect(owner?.id).toBeTruthy();
  return owner!.id;
}

describe('organizer auth review regressions', () => {
  it('blocks co-organizer management and owner self-revoke or replace', async () => {
    const { d1 } = createMemoryD1();
    const ownerCookie = await bootstrap(d1);
    const created = await createPost({
      request: jsonRequest('/api/organizers', { name: 'Bia Santos', note: '' }, ownerCookie),
      env: envFor(d1),
    });
    const createdBody = (await created.json()) as { linkToken: string; organizer: { id: string } };
    const redeem = await redeemPost({
      request: jsonRequest('/api/auth/invite/redeem', { token: createdBody.linkToken }),
      env: envFor(d1),
    });
    expect(redeem.status).toBe(200);
    const coCookie = cookieFrom(redeem);
    const owner = await ownerId(d1, ownerCookie);

    const coCreate = await createPost({
      request: jsonRequest('/api/organizers', { name: 'Outra Pessoa', note: '' }, coCookie),
      env: envFor(d1),
    });
    expect(coCreate.status).toBe(403);

    for (const action of [
      () =>
        revokePost({
          request: jsonRequest(`/api/organizers/${owner}/revoke`, {}, coCookie),
          env: envFor(d1),
          params: { id: owner },
        }),
      () =>
        replacePost({
          request: jsonRequest(`/api/organizers/${owner}/replace`, {}, coCookie),
          env: envFor(d1),
          params: { id: owner },
        }),
      () =>
        qrPost({
          request: jsonRequest(`/api/organizers/${createdBody.organizer.id}/qr`, {}, coCookie),
          env: envFor(d1),
          params: { id: createdBody.organizer.id },
        }),
    ]) {
      expect((await action()).status).toBe(403);
    }

    const selfRevoke = await revokePost({
      request: jsonRequest(`/api/organizers/${owner}/revoke`, {}, ownerCookie),
      env: envFor(d1),
      params: { id: owner },
    });
    const selfReplace = await replacePost({
      request: jsonRequest(`/api/organizers/${owner}/replace`, {}, ownerCookie),
      env: envFor(d1),
      params: { id: owner },
    });
    expect(selfRevoke.status).toBe(403);
    expect(selfReplace.status).toBe(403);
  });

  it('invalidates the session cookie on logout', async () => {
    const { d1 } = createMemoryD1();
    const cookie = await bootstrap(d1);
    const before = await sessionGet({
      request: new Request(`${ORIGIN}/api/auth/session`, { headers: { Cookie: cookie } }),
      env: envFor(d1),
    });
    expect(before.status).toBe(200);
    const logout = await logoutPost({
      request: jsonRequest('/api/auth/logout', {}, cookie),
      env: envFor(d1),
    });
    expect(logout.status).toBe(200);
    const replay = await sessionGet({
      request: new Request(`${ORIGIN}/api/auth/session`, { headers: { Cookie: cookie } }),
      env: envFor(d1),
    });
    expect(replay.status).toBe(401);
  });

  it('refuses unauthenticated ensure on an existing tournament and blocks duplicate owners', async () => {
    const { d1, sqlite } = createMemoryD1();
    sqlite
      .prepare(
        `INSERT INTO tournaments (id, slug, title, event_date, format, created_at, is_test)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run('t-orphan', 'orphan-open', 'Orphan Open', '2026-12-25', 'americano', '2026-12-25T00:00:00Z', 0);

    const orphan = await ensurePost({
      request: jsonRequest('/api/organizers/ensure', { slug: 'orphan-open', title: 'Orphan Open', ownerName: 'Hijacker' }),
      env: envFor(d1),
    });
    expect(orphan.status).toBe(403);

    const [first, second] = await Promise.all([
      ensurePost({
        request: jsonRequest('/api/organizers/ensure', { slug: 'race-open', title: 'Race Open', ownerName: 'Ana Owner' }),
        env: envFor(d1),
      }),
      ensurePost({
        request: jsonRequest('/api/organizers/ensure', { slug: 'race-open', title: 'Race Open', ownerName: 'Ana Owner' }),
        env: envFor(d1),
      }),
    ]);
    const statuses = [first.status, second.status].sort();
    expect(statuses[0]).toBe(200);
    expect(statuses[1]).toBeGreaterThanOrEqual(409);

    const owners = sqlite
      .prepare(
        `SELECT COUNT(*) AS n FROM tournament_organizers o
         JOIN tournaments t ON t.id = o.tournament_id
         WHERE o.role = 'owner' AND t.slug = ?`,
      )
      .get('race-open') as { n: number };
    expect(owners.n).toBe(1);

    expect(() =>
      sqlite
        .prepare(
          `INSERT INTO tournament_organizers (id, tournament_id, role, name, status, session_version, invite_kind)
           VALUES (?, ?, 'owner', 'Dup', 'active', 1, 'link')`,
        )
        .run('org-dup', 't-orphan',),
    ).not.toThrow();
    expect(() =>
      sqlite
        .prepare(
          `INSERT INTO tournament_organizers (id, tournament_id, role, name, status, session_version, invite_kind)
           VALUES (?, ?, 'owner', 'Dup2', 'active', 1, 'link')`,
        )
        .run('org-dup-2', 't-orphan'),
    ).toThrow();
  });

  it('does not consume rate-limit quota for unauthenticated or cross-origin management posts', async () => {
    const { d1, sqlite } = createMemoryD1();
    const cookie = await bootstrap(d1);
    const created = await createPost({
      request: jsonRequest('/api/organizers', { name: 'Bia Santos', note: '' }, cookie),
      env: envFor(d1),
    });
    const { organizer } = (await created.json()) as { organizer: { id: string } };

    for (let i = 0; i < 8; i++) {
      const unauth = await revokePost({
        request: jsonRequest(`/api/organizers/${organizer.id}/revoke`, {}),
        env: envFor(d1),
        params: { id: organizer.id },
      });
      expect(unauth.status).toBe(401);
      const cross = await replacePost({
        request: jsonRequest(`/api/organizers/${organizer.id}/replace`, {}, cookie, 'https://evil.test'),
        env: envFor(d1),
        params: { id: organizer.id },
      });
      expect(cross.status).toBe(403);
      const qr = await qrPost({
        request: jsonRequest(`/api/organizers/${organizer.id}/qr`, {}, undefined, 'https://evil.test'),
        env: envFor(d1),
        params: { id: organizer.id },
      });
      expect(qr.status).toBe(403);
    }

    const buckets = sqlite.prepare(`SELECT bucket, count FROM auth_rate_limits WHERE bucket LIKE 'invite-%'`).all() as Array<{
      bucket: string;
      count: number;
    }>;
    expect(buckets.filter((row) => row.bucket.startsWith('invite-revoke') || row.bucket.startsWith('invite-replace') || row.bucket.startsWith('invite-qr'))).toEqual(
      [],
    );

    const revoke = await revokePost({
      request: jsonRequest(`/api/organizers/${organizer.id}/revoke`, {}, cookie),
      env: envFor(d1),
      params: { id: organizer.id },
    });
    expect(revoke.status).toBe(200);
  });

  it('increments the rate-limit counter atomically', async () => {
    const { d1 } = createMemoryD1();
    const first = await consumeRateLimit(d1, 'invite-redeem:test', 2, 60, 1_000);
    const second = await consumeRateLimit(d1, 'invite-redeem:test', 2, 60, 1_001);
    const third = await consumeRateLimit(d1, 'invite-redeem:test', 2, 60, 1_002);
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    expect(third.ok).toBe(false);
    expect(third.retryAfterSeconds).toBeGreaterThan(0);
  });
});
