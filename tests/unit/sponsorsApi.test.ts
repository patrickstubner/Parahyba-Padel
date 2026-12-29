import { describe, expect, it } from '@rstest/core';
import { onRequestPost as adminLoginPost } from '../../functions/api/admin/session.ts';
import { onRequestPost as ensurePost } from '../../functions/api/organizers/ensure.ts';
import { onRequestGet as clubGet, onRequestPost as clubPost } from '../../functions/api/sponsors/index.ts';
import { onRequestPost as clubSignPost } from '../../functions/api/sponsors/sign.ts';
import { onRequestPut as clubReorderPut } from '../../functions/api/sponsors/reorder.ts';
import { onRequestDelete as clubDelete, onRequestPatch as clubPatch } from '../../functions/api/sponsors/[id].ts';
import { onRequestGet as publicGet } from '../../functions/api/t/[slug].ts';
import { onRequestGet as tournGet, onRequestPost as tournPost } from '../../functions/api/t/[slug]/sponsors/index.ts';
import { onRequestPost as tournSignPost } from '../../functions/api/t/[slug]/sponsors/sign.ts';
import { onRequestPut as tournVisPut } from '../../functions/api/t/[slug]/sponsors/visibility.ts';
import { onRequestDelete as tournDelete } from '../../functions/api/t/[slug]/sponsors/[id].ts';
import { onRequestPost as createTournamentPost } from '../../functions/api/tournaments/index.ts';
import { validateCloudinarySponsorUrl, validateSponsorLink } from '../../functions/lib/sponsors.ts';
import type { Env } from '../../functions/types.ts';
import { createMemoryD1 } from './helpers/sqlite-d1.ts';

const ORIGIN = 'https://example.test';
const CLOUD = 'demo-club';

function makeEnv(d1: NonNullable<Env['DB']>): Env {
  return {
    DB: d1,
    SESSION_SIGNING_KEY: 'test-session-signing-key-32bytes!!',
    SESSION_TTL_SECONDS: '86400',
    SUPER_ADMIN_SECRET: 'super-admin-test-secret-32bytes!!',
    ADMIN_EMAIL: 'admin@parahyba.test',
    ADMIN_PASSWORD: 'super-admin-test-secret-32bytes!!',
    CLOUDINARY_CLOUD_NAME: CLOUD,
    CLOUDINARY_API_KEY: 'key123',
    CLOUDINARY_API_SECRET: 'secret456',
  } as Env;
}

function jsonReq(method: string, path: string, body?: unknown, cookie?: string): Request {
  const headers = new Headers({ Origin: ORIGIN });
  if (body !== undefined) headers.set('Content-Type', 'application/json');
  if (cookie) headers.set('Cookie', cookie);
  return new Request(`${ORIGIN}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function extractCookies(response: Response): string {
  const raw = response.headers.getSetCookie?.() ?? [];
  const list = raw.length > 0 ? raw : (response.headers.get('Set-Cookie') ?? '').split(/,(?=\s*[A-Za-z0-9_-]+=)/);
  return list
    .map((entry) => entry.split(';')[0]?.trim() ?? '')
    .filter(Boolean)
    .join('; ');
}

describe('Club & tournament sponsors API (Issue #121)', () => {
  it('validates sponsor links and Cloudinary WebP logo URLs strictly', () => {
    expect(validateSponsorLink(null)).toEqual({ ok: true, url: null });
    expect(validateSponsorLink('')).toEqual({ ok: true, url: null });
    expect(validateSponsorLink('https://praianortesports.example/padel')).toEqual({
      ok: true,
      url: 'https://praianortesports.example/padel',
    });
    expect(validateSponsorLink('http://praianortesports.example').ok).toBe(false);
    expect(validateSponsorLink(`java${'script:'}alert(1)`).ok).toBe(false);
    expect(validateSponsorLink('data:text/html,hi').ok).toBe(false);
    expect(validateSponsorLink('https://user:pass@praianortesports.example').ok).toBe(false);
    expect(validateSponsorLink('https://praianortesports.example/\nfoo').ok).toBe(false);
    expect(validateSponsorLink('https://praianortesports.example/' + 'a'.repeat(600)).ok).toBe(false);

    const pid = 'abcdef0123456789';
    expect(
      validateCloudinarySponsorUrl(
        `https://res.cloudinary.com/${CLOUD}/image/upload/v123/parahyba-padel/sponsors/club/${pid}.webp`,
        CLOUD,
        'club',
        null,
        pid,
      ),
    ).toEqual({
      url: `https://res.cloudinary.com/${CLOUD}/image/upload/v123/parahyba-padel/sponsors/club/${pid}.webp`,
      cloudinaryId: `parahyba-padel/sponsors/club/${pid}`,
    });
    // Reject SVG, external hosts, wrong folder, and traversal.
    expect(
      validateCloudinarySponsorUrl(
        `https://res.cloudinary.com/${CLOUD}/image/upload/v123/parahyba-padel/sponsors/club/${pid}.svg`,
        CLOUD,
        'club',
        null,
        pid,
      ),
    ).toBeNull();
    expect(validateCloudinarySponsorUrl('https://evil.example/logo.webp', CLOUD, 'club', null, pid)).toBeNull();
    expect(
      validateCloudinarySponsorUrl(
        `https://res.cloudinary.com/${CLOUD}/image/upload/v123/parahyba-padel/sponsors/other/${pid}.webp`,
        CLOUD,
        'club',
        null,
        pid,
      ),
    ).toBeNull();
  });

  it('enforces authorization, visibility rules, ETag updates, and private/test isolation', async () => {
    const { d1, sqlite } = createMemoryD1();
    const env = makeEnv(d1);

    // Seed two public live tournaments + one private test tournament.
    const insertT = sqlite.prepare(
      `INSERT INTO tournaments (id, slug, title, event_date, format, score_unit, score_mode, target_value, status, version, is_test, is_private_test, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    insertT.run('t-alpha', 'copa-alpha', 'Copa Alpha', '2026-12-29', 'mexicano', 'games', 'total', 6, 'live', 1, 0, 0, '2026-12-29T00:00:00Z');
    insertT.run('t-beta', 'copa-beta', 'Copa Beta', '2026-12-30', 'mexicano', 'games', 'total', 6, 'live', 1, 0, 0, '2026-12-29T00:00:00Z');
    insertT.run('t-priv', 'secret-priv', 'Secret Priv', '2026-12-30', 'mexicano', 'games', 'total', 6, 'live', 1, 1, 1, '2026-12-29T00:00:00Z');

    // 1. Anonymous callers get 401 before lookup on both public and private/missing slugs (no oracle).
    expect((await clubGet({ request: jsonReq('GET', '/api/sponsors'), env })).status).toBe(401);
    expect((await clubSignPost({ request: jsonReq('POST', '/api/sponsors/sign', {}), env })).status).toBe(401);
    expect(
      (await tournGet({ request: jsonReq('GET', '/api/t/secret-priv/sponsors'), env, params: { slug: 'secret-priv' } })).status,
    ).toBe(401);
    expect(
      (
        await tournVisPut({
          request: jsonReq('PUT', '/api/t/secret-priv/sponsors/visibility', { sponsorId: 's1', visible: false }),
          env,
          params: { slug: 'secret-priv' },
        })
      ).status,
    ).toBe(401);

    // 2. Public GET with zero sponsors keeps plain ETag "1" and omits sponsors key.
    const emptyPub = await publicGet({ request: new Request(`${ORIGIN}/api/t/copa-alpha`), env, params: { slug: 'copa-alpha' } });
    expect(emptyPub.status).toBe(200);
    expect(emptyPub.headers.get('ETag')).toBe('"1"');
    const emptyBody = (await emptyPub.json()) as Record<string, unknown>;
    expect(emptyBody.sponsors).toBeUndefined();

    // 3. Sign in as admin and create two club sponsors (fictional names).
    const adminLogin = await adminLoginPost({
      request: jsonReq('POST', '/api/admin/session', {
        email: 'admin@parahyba.test',
        password: 'super-admin-test-secret-32bytes!!',
      }),
      env,
    });
    expect(adminLogin.status).toBe(200);
    const adminCookie = extractCookies(adminLogin);

    const sign1 = await clubSignPost({ request: jsonReq('POST', '/api/sponsors/sign', {}, adminCookie), env });
    expect(sign1.status).toBe(200);
    const s1Signed = (await sign1.json()) as { publicId: string; folder: string };
    expect(s1Signed.folder).toBe('parahyba-padel/sponsors/club');

    const create1 = await clubPost({
      request: jsonReq(
        'POST',
        '/api/sponsors',
        {
          name: 'Praia Norte Sports',
          tagline: 'Raquetes & acessórios',
          linkUrl: 'https://praianortesports.example',
          publicId: s1Signed.publicId,
          url: `https://res.cloudinary.com/${CLOUD}/image/upload/v1/${s1Signed.folder}/${s1Signed.publicId}.webp`,
          width: 400,
          height: 150,
          bytes: 18000,
          mimeType: 'image/webp',
        },
        adminCookie,
      ),
      env,
    });
    expect(create1.status).toBe(201);
    const sponsor1 = ((await create1.json()) as { sponsor: { id: string } }).sponsor;

    // Invalid link rejected with 400.
    const badLink = await clubPost({
      request: jsonReq(
        'POST',
        '/api/sponsors',
        {
          name: 'Bad Link Co',
          linkUrl: 'http://insecure.example',
          publicId: '1234567890abcdef',
          url: `https://res.cloudinary.com/${CLOUD}/image/upload/v1/parahyba-padel/sponsors/club/1234567890abcdef.webp`,
          width: 200,
          height: 80,
          bytes: 5000,
        },
        adminCookie,
      ),
      env,
    });
    expect(badLink.status).toBe(400);

    // Create second club sponsor.
    const pid2 = '2234567890abcdef';
    const create2 = await clubPost({
      request: jsonReq(
        'POST',
        '/api/sponsors',
        {
          name: 'Acai Point JP',
          tagline: 'Energia pós-jogo',
          linkUrl: 'https://acaipointjp.example',
          publicId: pid2,
          url: `https://res.cloudinary.com/${CLOUD}/image/upload/v1/parahyba-padel/sponsors/club/${pid2}.webp`,
          width: 320,
          height: 120,
          bytes: 14000,
        },
        adminCookie,
      ),
      env,
    });
    expect(create2.status).toBe(201);
    const sponsor2 = ((await create2.json()) as { sponsor: { id: string } }).sponsor;

    // Reorder club sponsors so sponsor2 comes first.
    const reorderRes = await clubReorderPut({
      request: jsonReq('PUT', '/api/sponsors/reorder', { ids: [sponsor2.id, sponsor1.id] }, adminCookie),
      env,
    });
    expect(reorderRes.status).toBe(200);

    // Organizer (non-admin) cannot edit club-wide sponsors (401), but CAN manage their own tournament.
    const orgEnsure = await ensurePost({
      request: jsonReq('POST', '/api/organizers/ensure', { slug: 'org-copa', title: 'Org Copa', ownerName: 'Ana' }),
      env,
    });
    expect(orgEnsure.status).toBe(200);
    const orgCookie = extractCookies(orgEnsure);
    await createTournamentPost({
      request: jsonReq('POST', '/api/tournaments', { id: 'org-copa', slug: 'org-copa', title: 'Org Copa', format: 'mexicano' }, orgCookie),
      env,
    });
    sqlite.prepare("UPDATE tournaments SET status = 'live' WHERE slug = 'org-copa'").run();

    expect((await clubSignPost({ request: jsonReq('POST', '/api/sponsors/sign', {}, orgCookie), env })).status).toBe(401);
    expect(
      (await clubPatch({ request: jsonReq('PATCH', `/api/sponsors/${sponsor1.id}`, { name: 'Hack' }, orgCookie), env, params: { id: sponsor1.id } })).status,
    ).toBe(401);

    // Organizer hides sponsor2 for org-copa and adds a tournament-specific sponsor "Quadra Azul Seguros".
    const hideRes = await tournVisPut({
      request: jsonReq('PUT', '/api/t/org-copa/sponsors/visibility', { sponsorId: sponsor2.id, visible: false }, orgCookie),
      env,
      params: { slug: 'org-copa' },
    });
    expect(hideRes.status).toBe(200);

    const signTourn = await tournSignPost({
      request: jsonReq('POST', '/api/t/org-copa/sponsors/sign', {}, orgCookie),
      env,
      params: { slug: 'org-copa' },
    });
    expect(signTourn.status).toBe(200);
    const signedTourn = (await signTourn.json()) as { folder: string; publicId: string };
    const tournCreate = await tournPost({
      request: jsonReq(
        'POST',
        '/api/t/org-copa/sponsors',
        {
          name: 'Quadra Azul Seguros',
          tagline: 'Etapa Verão',
          linkUrl: 'https://quadraazul.example',
          publicId: signedTourn.publicId,
          url: `https://res.cloudinary.com/${CLOUD}/image/upload/v1/${signedTourn.folder}/${signedTourn.publicId}.webp`,
          width: 300,
          height: 120,
          bytes: 12000,
        },
        orgCookie,
      ),
      env,
      params: { slug: 'org-copa' },
    });
    expect(tournCreate.status).toBe(201);
    const tournSponsor = ((await tournCreate.json()) as { sponsor: { id: string } }).sponsor;

    // Public GET on org-copa: shows tournament sponsor + sponsor1 ONLY (sponsor2 is hidden!), strips management fields, updates ETag.
    const pubOrg = await publicGet({ request: new Request(`${ORIGIN}/api/t/org-copa`), env, params: { slug: 'org-copa' } });
    expect(pubOrg.status).toBe(200);
    const orgEtag = pubOrg.headers.get('ETag') ?? '';
    expect(orgEtag).toMatch(/^"\d+-s[0-9a-f]{8}"$/);
    const orgBody = (await pubOrg.json()) as { sponsors: Array<Record<string, unknown>> };
    expect(orgBody.sponsors.map((s) => s.name)).toEqual(['Quadra Azul Seguros', 'Praia Norte Sports']);
    expect(orgBody.sponsors[0]?.cloudinaryId).toBeUndefined();
    expect(orgBody.sponsors[0]?.defaultVisible).toBeUndefined();

    // Conditional 304 works with the sponsor-fingerprinted ETag.
    const notMod = await publicGet({
      request: new Request(`${ORIGIN}/api/t/org-copa`, { headers: { 'If-None-Match': orgEtag } }),
      env,
      params: { slug: 'org-copa' },
    });
    expect(notMod.status).toBe(304);

    // Public GET on copa-alpha: shows reordered club sponsors [Acai Point JP, Praia Norte Sports], never org-copa's tournament sponsor!
    const pubAlpha = await publicGet({ request: new Request(`${ORIGIN}/api/t/copa-alpha`), env, params: { slug: 'copa-alpha' } });
    const alphaBody = (await pubAlpha.json()) as { sponsors: Array<{ name: string }> };
    expect(alphaBody.sponsors.map((s) => s.name)).toEqual(['Acai Point JP', 'Praia Norte Sports']);

    // Private test tournament stays strictly 404 to public and non-creator organizers.
    const privPub = await publicGet({ request: new Request(`${ORIGIN}/api/t/secret-priv`), env, params: { slug: 'secret-priv' } });
    expect(privPub.status).toBe(404);
    const privOrg = await tournGet({ request: jsonReq('GET', '/api/t/secret-priv/sponsors', undefined, orgCookie), env, params: { slug: 'secret-priv' } });
    expect(privOrg.status).toBe(404);

    // Delete tournament sponsor cleanly (mocking global fetch for Cloudinary destroy).
    const origFetch = globalThis.fetch;
    globalThis.fetch = async () => new Response(JSON.stringify({ result: 'ok' }), { status: 200 });
    try {
      const delT = await tournDelete({
        request: jsonReq('DELETE', `/api/t/org-copa/sponsors/${tournSponsor.id}`, undefined, orgCookie),
        env,
        params: { slug: 'org-copa', id: tournSponsor.id },
      });
      expect(delT.status).toBe(200);

      const delC = await clubDelete({
        request: jsonReq('DELETE', `/api/sponsors/${sponsor1.id}`, undefined, adminCookie),
        env,
        params: { id: sponsor1.id },
      });
      expect(delC.status).toBe(200);
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});
