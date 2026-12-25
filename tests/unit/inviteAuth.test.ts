import { describe, expect, it } from '@rstest/core';
import { onRequestPost as ensurePost } from '../../functions/api/organizers/ensure.ts';
import { onRequestGet as listGet, onRequestPost as createPost } from '../../functions/api/organizers/index.ts';
import { onRequestPost as previewPost, onRequestGet as previewGet } from '../../functions/api/auth/invite/preview.ts';
import { onRequestPost as redeemPost, onRequestGet as redeemGet } from '../../functions/api/auth/invite/redeem.ts';
import { onRequestGet as sessionGet } from '../../functions/api/auth/session.ts';
import { onRequestPost as logoutPost } from '../../functions/api/auth/logout.ts';
import { onRequestPost as revokePost } from '../../functions/api/organizers/[id]/revoke.ts';
import { onRequestPost as replacePost } from '../../functions/api/organizers/[id]/replace.ts';
import { generateInviteToken, hashInviteToken, isInviteToken, timingSafeEqualText, verifySignature } from '../../functions/lib/crypto.ts';
import { createSessionValue, readSessionClaims, SESSION_COOKIE } from '../../functions/lib/session.ts';
import { handleInvitePreview, handleInviteRedeem } from '../../functions/lib/organizers.ts';
import { createMemoryD1 } from './helpers/sqlite-d1.ts';
import type { Env } from '../../functions/types.ts';

const SECRET = 'test-session-signing-key-32bytes!!';
const ORIGIN = 'https://example.test';

function envFor(d1: Env['DB'], extra: Partial<Env> = {}): Env {
  return { DB: d1, SESSION_SIGNING_KEY: SECRET, SESSION_TTL_SECONDS: '86400', ...extra };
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
  return match?.[1] ? `${SESSION_COOKIE}=${match[1]}` : '';
}

async function bootstrap(d1: Env['DB']): Promise<string> {
  const response = await ensurePost({
    request: jsonRequest('/api/organizers/ensure', { slug: 'club-open', title: 'Club Open', ownerName: 'Ana Owner' }),
    env: envFor(d1),
  });
  expect(response.status).toBe(200);
  expect(response.headers.get('Cache-Control')).toBe('no-store');
  expect(response.headers.get('Set-Cookie') ?? '').toContain('HttpOnly');
  expect(response.headers.get('Set-Cookie') ?? '').toContain('Secure');
  expect(response.headers.get('Set-Cookie') ?? '').toContain('SameSite=Lax');
  return cookieFrom(response);
}

describe('organizer invite crypto and sessions', () => {
  it('generates 256-bit base64url tokens and keyed hashes', async () => {
    const token = generateInviteToken();
    expect(isInviteToken(token)).toBe(true);
    expect(token).toHaveLength(43);
    const hash = await hashInviteToken(SECRET, token);
    expect(hash).not.toBe(token);
    expect(await hashInviteToken(SECRET, token)).toBe(hash);
    expect(timingSafeEqualText(hash, hash)).toBe(true);
    expect(timingSafeEqualText(hash, `${hash}x`)).toBe(false);
  });

  it('rejects tampered, expired, and unsigned session cookies', async () => {
    const value = await createSessionValue(SECRET, { oid: 'org1', tid: 't1', ver: 1, exp: 2_000_000_000 });
    const ok = await readSessionClaims(SECRET, `${SESSION_COOKIE}=${value}`, 1_700_000_000);
    expect(ok?.oid).toBe('org1');
    const tampered = await readSessionClaims(SECRET, `${SESSION_COOKIE}=${value}x`, 1_700_000_000);
    expect(tampered).toBeNull();
    const expired = await readSessionClaims(SECRET, `${SESSION_COOKIE}=${value}`, 2_000_000_001);
    expect(expired).toBeNull();
    const missing = await readSessionClaims('short', `${SESSION_COOKIE}=${value}`, 1_700_000_000);
    expect(missing).toBeNull();
    expect(await verifySignature(SECRET, 'payload', 'nope')).toBe(false);
  });
});

describe('two-step invite redemption', () => {
  it('previews without consuming and consumes atomically once', async () => {
    const { d1, sqlite } = createMemoryD1();
    const cookie = await bootstrap(d1);
    const created = await createPost({
      request: jsonRequest('/api/organizers', { name: 'Bia Santos', note: 'mesa' }, cookie),
      env: envFor(d1),
    });
    expect(created.status).toBe(200);
    const body = (await created.json()) as { linkToken: string; organizer: { id: string } };
    expect(isInviteToken(body.linkToken)).toBe(true);
    const stored = sqlite.prepare('SELECT token_hash, status FROM tournament_organizers WHERE id = ?').get(body.organizer.id) as {
      token_hash: string;
      status: string;
    };
    expect(stored.status).toBe('open');
    expect(stored.token_hash).not.toBe(body.linkToken);
    expect(JSON.stringify(stored)).not.toContain(body.linkToken);

    const preview = await previewPost({
      request: jsonRequest('/api/auth/invite/preview', { token: body.linkToken }),
      env: envFor(d1),
    });
    expect(preview.status).toBe(200);
    expect(((await preview.json()) as { organizer: { name: string } }).organizer.name).toBe('Bia Santos');
    const stillOpen = sqlite.prepare('SELECT status FROM tournament_organizers WHERE id = ?').get(body.organizer.id) as { status: string };
    expect(stillOpen.status).toBe('open');

    const redeem = await redeemPost({
      request: jsonRequest('/api/auth/invite/redeem', { token: body.linkToken }),
      env: envFor(d1),
    });
    expect(redeem.status).toBe(200);
    expect(redeem.headers.get('Set-Cookie') ?? '').toContain('HttpOnly');
    const sessionCookie = cookieFrom(redeem);
    const session = await sessionGet({
      request: new Request(`${ORIGIN}/api/auth/session`, { headers: { Cookie: sessionCookie } }),
      env: envFor(d1),
    });
    expect(session.status).toBe(200);

    const replay = await redeemPost({
      request: jsonRequest('/api/auth/invite/redeem', { token: body.linkToken }),
      env: envFor(d1),
    });
    expect(replay.status).toBeGreaterThanOrEqual(400);

    const previewGetResponse = await previewGet();
    const redeemGetResponse = await redeemGet();
    expect(previewGetResponse.status).toBe(405);
    expect(redeemGetResponse.status).toBe(405);
  });

  it('lets only one concurrent consume succeed', async () => {
    const { d1 } = createMemoryD1();
    const cookie = await bootstrap(d1);
    const created = await createPost({
      request: jsonRequest('/api/organizers', { name: 'Rafael Costa', note: '' }, cookie),
      env: envFor(d1),
    });
    const { linkToken } = (await created.json()) as { linkToken: string };
    const [first, second] = await Promise.all([
      handleInviteRedeem({ request: jsonRequest('/api/auth/invite/redeem', { token: linkToken }), env: envFor(d1) }),
      handleInviteRedeem({ request: jsonRequest('/api/auth/invite/redeem', { token: linkToken }), env: envFor(d1) }),
    ]);
    const statuses = [first.status, second.status].sort();
    expect(statuses[0]).toBe(200);
    expect(statuses[1]).toBeGreaterThanOrEqual(400);
  });

  it('rejects expired link and QR tokens, revoked links, and replacement tokens', async () => {
    const { d1, sqlite } = createMemoryD1();
    const cookie = await bootstrap(d1);
    const created = await createPost({
      request: jsonRequest('/api/organizers', { name: 'Camila Reis', note: '' }, cookie),
      env: envFor(d1),
    });
    const createdBody = (await created.json()) as { linkToken: string; qrToken: string; organizer: { id: string } };

    sqlite.prepare('UPDATE tournament_organizers SET token_expires_at = ? WHERE id = ?').run('2000-01-01T00:00:00.000Z', createdBody.organizer.id);
    const expiredLink = await previewPost({
      request: jsonRequest('/api/auth/invite/preview', { token: createdBody.linkToken }),
      env: envFor(d1),
    });
    expect(expiredLink.status).toBe(410);

    sqlite
      .prepare('UPDATE tournament_organizers SET token_expires_at = ?, qr_expires_at = ? WHERE id = ?')
      .run('2099-01-01T00:00:00.000Z', '2000-01-01T00:00:00.000Z', createdBody.organizer.id);
    const expiredQr = await previewPost({
      request: jsonRequest('/api/auth/invite/preview', { token: createdBody.qrToken }),
      env: envFor(d1),
    });
    expect(expiredQr.status).toBe(410);

    const replaced = await replacePost({
      request: jsonRequest(`/api/organizers/${createdBody.organizer.id}/replace`, {}, cookie),
      env: envFor(d1),
      params: { id: createdBody.organizer.id },
    });
    expect(replaced.status).toBe(200);
    const next = (await replaced.json()) as { linkToken: string };
    const oldPreview = await previewPost({
      request: jsonRequest('/api/auth/invite/preview', { token: createdBody.linkToken }),
      env: envFor(d1),
    });
    expect(oldPreview.status).toBe(404);
    const newPreview = await previewPost({
      request: jsonRequest('/api/auth/invite/preview', { token: next.linkToken }),
      env: envFor(d1),
    });
    expect(newPreview.status).toBe(200);

    const revoked = await revokePost({
      request: jsonRequest(`/api/organizers/${createdBody.organizer.id}/revoke`, {}, cookie),
      env: envFor(d1),
      params: { id: createdBody.organizer.id },
    });
    expect(revoked.status).toBe(200);
    const revokedPreview = await previewPost({
      request: jsonRequest('/api/auth/invite/preview', { token: next.linkToken }),
      env: envFor(d1),
    });
    expect([404, 410]).toContain(revokedPreview.status);
  });

  it('fails closed without a signing secret and rate-limits redemption', async () => {
    const { d1 } = createMemoryD1();
    const missing = await previewPost({
      request: jsonRequest('/api/auth/invite/preview', { token: generateInviteToken() }),
      env: { DB: d1 },
    });
    expect(missing.status).toBe(401);

    const cookie = await bootstrap(d1);
    void cookie;
    let last = 0;
    for (let i = 0; i < 12; i++) {
      const response = await redeemPost({
        request: jsonRequest('/api/auth/invite/redeem', { token: generateInviteToken() }),
        env: envFor(d1),
      });
      last = response.status;
      if (response.status === 429) {
        expect(response.headers.get('Retry-After')).toBeTruthy();
        break;
      }
    }
    expect(last).toBe(429);
  });

  it('rejects cross-origin POSTs and logs out by clearing the cookie', async () => {
    const { d1 } = createMemoryD1();
    const cookie = await bootstrap(d1);
    const cross = await createPost({
      request: jsonRequest('/api/organizers', { name: 'Cross Origin', note: '' }, cookie, 'https://evil.test'),
      env: envFor(d1),
    });
    expect(cross.status).toBe(403);

    const listed = await listGet({
      request: new Request(`${ORIGIN}/api/organizers`, { headers: { Cookie: cookie } }),
      env: envFor(d1),
    });
    expect(listed.status).toBe(200);

    const logout = await logoutPost({
      request: jsonRequest('/api/auth/logout', {}, cookie),
      env: envFor(d1),
    });
    expect(logout.status).toBe(200);
    expect(logout.headers.get('Set-Cookie') ?? '').toContain('Max-Age=0');
  });

  it('does not consume a token during preview even when called directly', async () => {
    const { d1, sqlite } = createMemoryD1();
    const cookie = await bootstrap(d1);
    const created = await createPost({
      request: jsonRequest('/api/organizers', { name: 'Preview Only', note: '' }, cookie),
      env: envFor(d1),
    });
    const { linkToken, organizer } = (await created.json()) as { linkToken: string; organizer: { id: string } };
    await handleInvitePreview({ request: jsonRequest('/api/auth/invite/preview', { token: linkToken }), env: envFor(d1) });
    const row = sqlite.prepare('SELECT status, redeemed_at FROM tournament_organizers WHERE id = ?').get(organizer.id) as {
      status: string;
      redeemed_at: string | null;
    };
    expect(row.status).toBe('open');
    expect(row.redeemed_at).toBeNull();
  });
});
