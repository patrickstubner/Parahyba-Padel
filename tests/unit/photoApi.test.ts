import { afterEach, describe, expect, it, rs } from '@rstest/core';
import type { DatabaseSync } from 'node:sqlite';
import { onRequestPost as loginPost } from '../../functions/api/auth/login.ts';
import { onRequestPost as createPost } from '../../functions/api/tournaments/index.ts';
import { onRequestGet as photosGet, onRequestPost as photosPost } from '../../functions/api/t/[slug]/photos/index.ts';
import { onRequestPost as signPost } from '../../functions/api/t/[slug]/photos/sign.ts';
import {
  onRequestDelete as photoDelete,
  onRequestPatch as photoPatch,
} from '../../functions/api/t/[slug]/photos/[id].ts';
import { onRequestGet as statusGet } from '../../functions/api/status.ts';
import { resetCloudinaryUsageCache } from '../../functions/lib/status.ts';
import { MAX_PHOTO_BYTES, MAX_PHOTO_EDGE, signCloudinaryParams, validateCloudinaryPhotoUrl } from '../../functions/lib/photos.ts';
import { hashPassword } from '../../functions/lib/password.ts';
import { createMemoryD1 } from './helpers/sqlite-d1.ts';
import type { Env, PagesContext } from '../../functions/types.ts';

const SIGNING = 'test-session-signing-key-32bytes!!';
const ADMIN_PASSWORD = 'correct-horse-battery';
const ADMIN_EMAIL = 'admin@example.com';
const ORIGIN = 'https://example.test';
const CLOUD = 'parahyba-test';
const API_KEY = '123456789012345';
const API_SECRET = 'cloudinary-test-secret-value';

type PhotoEnv = Env & { CLOUDINARY_CLOUD_NAME?: string; CLOUDINARY_API_KEY?: string; CLOUDINARY_API_SECRET?: string };

function envFor(d1: Env['DB'], cloudinary = true): PhotoEnv {
  return {
    DB: d1,
    SESSION_SIGNING_KEY: SIGNING,
    TOKEN_HASH_KEY: 'test-token-hash-key-32-bytes-long!',
    SUPER_ADMIN_SECRET: ADMIN_PASSWORD,
    ADMIN_EMAIL,
    SESSION_TTL_SECONDS: '86400',
    ...(cloudinary
      ? { CLOUDINARY_CLOUD_NAME: CLOUD, CLOUDINARY_API_KEY: API_KEY, CLOUDINARY_API_SECRET: API_SECRET }
      : {}),
  };
}

function request(
  method: string,
  path: string,
  options: { body?: unknown; cookie?: string; headers?: Record<string, string>; origin?: string | null } = {},
): Request {
  const headers = new Headers({ Accept: 'application/json', ...(options.headers ?? {}) });
  if (method !== 'GET' && method !== 'HEAD') {
    headers.set('Content-Type', 'application/json');
    if (options.origin !== null) headers.set('Origin', options.origin ?? ORIGIN);
  }
  if (options.cookie) headers.set('Cookie', options.cookie);
  return new Request(`${ORIGIN}${path}`, {
    method,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
}

function ctx(req: Request, env: Env, params?: Record<string, string>): PagesContext {
  return params ? { request: req, env, params } : { request: req, env };
}

function cookieFrom(response: Response): string {
  const headers = response.headers as Headers & { getSetCookie?: () => string[] };
  const cookies = typeof headers.getSetCookie === 'function' ? headers.getSetCookie() : [response.headers.get('Set-Cookie') ?? ''];
  for (const raw of cookies) {
    for (const name of ['pp_admin_session', 'pp_org_session']) {
      const match = new RegExp(`(?:^|,\\s*)${name}=([^;,]+)`).exec(raw);
      if (match?.[1]) return `${name}=${match[1]}`;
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

async function insertAccount(sqlite: DatabaseSync, id: string, email: string, role: 'organizer' | 'admin', password: string) {
  sqlite
    .prepare(
      `INSERT INTO user_accounts (id, email, display_name, role, password_hash, session_version, created_at, disabled_at)
       VALUES (?, ?, ?, ?, ?, 0, ?, NULL)`,
    )
    .run(id, email, email, role, await hashPassword(password), '2026-12-26T00:00:00.000Z');
}

async function createTournament(env: Env, cookie: string, id: string, extra: Record<string, unknown> = {}): Promise<string> {
  const response = await createPost(
    ctx(request('POST', '/api/tournaments', { cookie, body: { id, slug: id, title: `T ${id}`, ...extra } }), env),
  );
  expect(response.status).toBe(201);
  const body = (await response.json()) as { tournament: { id: string } };
  return body.tournament.id;
}

async function setup(cloudinary = true) {
  const { d1, sqlite } = createMemoryD1();
  const env = envFor(d1, cloudinary);
  await insertAccount(sqlite, 'acc-admin2', 'admin2@example.com', 'admin', 'second-admin-password');
  await insertAccount(sqlite, 'acc-org', 'org@example.com', 'organizer', 'organizer-password-1');
  await insertAccount(sqlite, 'acc-org2', 'org2@example.com', 'organizer', 'organizer-password-2');
  const admin = await login(env, ADMIN_EMAIL, ADMIN_PASSWORD);
  const admin2 = await login(env, 'admin2@example.com', 'second-admin-password');
  const org = await login(env, 'org@example.com', 'organizer-password-1');
  const org2 = await login(env, 'org2@example.com', 'organizer-password-2');
  return { sqlite, env, admin, admin2, org, org2 };
}

const PID_A = 'a'.repeat(32);
const PID_B = 'b'.repeat(32);
const PID_C = 'c'.repeat(32);

function deliveryUrl(tournamentId: string, publicId: string): string {
  return `https://res.cloudinary.com/${CLOUD}/image/upload/v1700000000/parahyba-padel/${tournamentId}/${publicId}.webp`;
}

async function createPhoto(
  env: Env,
  slug: string,
  cookie: string | undefined,
  tournamentId: string,
  publicId: string,
  extra: Record<string, unknown> = {},
): Promise<Response> {
  return photosPost(
    ctx(
      request('POST', `/api/t/${slug}/photos`, {
        cookie,
        body: {
          url: deliveryUrl(tournamentId, publicId),
          publicId,
          mimeType: 'image/webp',
          width: 1600,
          height: 1200,
          bytes: 210_000,
          takenAt: '2026-12-19T18:30:05',
          cameraModel: 'Apple iPhone 15',
          gpsLat: -7.115,
          gpsLng: -34.88,
          ...extra,
        },
      }),
      env,
      { slug },
    ),
  );
}

async function getGallery(env: Env, slug: string, cookie?: string, headers?: Record<string, string>) {
  return photosGet(ctx(request('GET', `/api/t/${slug}/photos`, { cookie, headers }), env, { slug }));
}

interface GalleryBody {
  canManage: boolean;
  cloudinaryConfigured: boolean;
  photos: Record<string, unknown>[];
}

afterEach(() => {
  rs.unstubAllGlobals();
  resetCloudinaryUsageCache();
});

describe('photo URL validation', () => {
  it('accepts only https delivery URLs of the configured cloud, folder, and public id', () => {
    const ok = validateCloudinaryPhotoUrl(deliveryUrl('t1', PID_A), CLOUD, 't1', PID_A);
    expect(ok?.cloudinaryId).toBe(`parahyba-padel/t1/${PID_A}`);
    expect(validateCloudinaryPhotoUrl(`https://res.cloudinary.com/${CLOUD}/image/upload/parahyba-padel/t1/${PID_A}.webp`, CLOUD, 't1', PID_A)).not.toBeNull();
    const bad = [
      `http://res.cloudinary.com/${CLOUD}/image/upload/parahyba-padel/t1/${PID_A}.webp`,
      `https://evil.example/${CLOUD}/image/upload/parahyba-padel/t1/${PID_A}.webp`,
      `https://res.cloudinary.com.evil.example/${CLOUD}/image/upload/parahyba-padel/t1/${PID_A}.webp`,
      `https://res.cloudinary.com/other-cloud/image/upload/parahyba-padel/t1/${PID_A}.webp`,
      `https://user:pw@res.cloudinary.com/${CLOUD}/image/upload/parahyba-padel/t1/${PID_A}.webp`,
      `https://res.cloudinary.com:8443/${CLOUD}/image/upload/parahyba-padel/t1/${PID_A}.webp`,
      `${deliveryUrl('t1', PID_A)}?x=1`,
      `${deliveryUrl('t1', PID_A)}#frag`,
      deliveryUrl('t2', PID_A),
      deliveryUrl('t1', PID_B),
      `https://res.cloudinary.com/${CLOUD}/image/upload/w_100/parahyba-padel/t1/${PID_A}.webp`,
      `https://res.cloudinary.com/${CLOUD}/image/upload/parahyba-padel/t1/${PID_A}.jpg`,
      `https://res.cloudinary.com/${CLOUD}/raw/upload/parahyba-padel/t1/${PID_A}.webp`,
      'java' + 'script:alert(1)',
      '',
      42,
      null,
    ];
    for (const url of bad) {
      expect(validateCloudinaryPhotoUrl(url, CLOUD, 't1', PID_A), String(url)).toBeNull();
    }
  });
});

describe('photo API: signed uploads and configuration', () => {
  it('returns signed upload parameters without the API secret', async () => {
    const { env, org } = await setup();
    const id = await createTournament(env, org, 'club-sign');
    const response = await signPost(ctx(request('POST', '/api/t/club-sign/photos/sign', { cookie: org, body: {} }), env, { slug: 'club-sign' }));
    expect(response.status).toBe(200);
    const text = await response.text();
    expect(text).not.toContain(API_SECRET);
    const body = JSON.parse(text) as Record<string, unknown>;
    expect(body.cloudName).toBe(CLOUD);
    expect(body.apiKey).toBe(API_KEY);
    expect(body.folder).toBe(`parahyba-padel/${id}`);
    expect(body.allowedFormats).toBe('webp');
    expect(body.uploadUrl).toBe(`https://api.cloudinary.com/v1_1/${CLOUD}/image/upload`);
    expect(typeof body.publicId).toBe('string');
    const expected = await signCloudinaryParams(
      {
        allowed_formats: 'webp',
        folder: `parahyba-padel/${id}`,
        public_id: String(body.publicId),
        timestamp: Number(body.timestamp),
      },
      API_SECRET,
    );
    expect(body.signature).toBe(expected);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
  });

  it('returns 503 cloudinary_not_configured for sign and create when env vars are missing', async () => {
    const { env, org } = await setup(false);
    const id = await createTournament(env, org, 'club-noconf');
    const sign = await signPost(ctx(request('POST', '/api/t/club-noconf/photos/sign', { cookie: org, body: {} }), env, { slug: 'club-noconf' }));
    expect(sign.status).toBe(503);
    expect(await sign.json()).toEqual({ error: 'cloudinary_not_configured' });
    const create = await createPhoto(env, 'club-noconf', org, id, PID_A);
    expect(create.status).toBe(503);
    expect(await create.json()).toEqual({ error: 'cloudinary_not_configured' });
    const gallery = await getGallery(env, 'club-noconf', org);
    expect(((await gallery.json()) as GalleryBody).cloudinaryConfigured).toBe(false);
  });

  it('rejects cross-origin management requests', async () => {
    const { env, org } = await setup();
    await createTournament(env, org, 'club-origin');
    const response = await signPost(
      ctx(request('POST', '/api/t/club-origin/photos/sign', { cookie: org, body: {}, origin: 'https://evil.example' }), env, { slug: 'club-origin' }),
    );
    expect(response.status).toBe(403);
  });
});

describe('photo API: D1 CRUD, GPS privacy, and test filtering', () => {
  it('stores metadata with GPS hidden by default and strips GPS from public reads', async () => {
    const { env, sqlite, org } = await setup();
    const id = await createTournament(env, org, 'club-gps');
    sqlite.prepare("UPDATE tournaments SET status = 'live' WHERE id = ?").run(id);
    const created = await createPhoto(env, 'club-gps', org, id, PID_A);
    expect(created.status).toBe(201);
    const createdBody = (await created.json()) as { photo: Record<string, unknown> };
    expect(createdBody.photo.showGpsPublic).toBe(false);
    expect(createdBody.photo.gpsLat).toBe(-7.115);
    const row = sqlite.prepare('SELECT show_gps_public, is_test, gps_lat, taken_at, camera_model, mime_type FROM photos').get() as Record<string, unknown>;
    expect(row).toMatchObject({ show_gps_public: 0, is_test: 0, gps_lat: -7.115, taken_at: '2026-12-19T18:30:05', camera_model: 'Apple iPhone 15', mime_type: 'image/webp' });

    const pub = await getGallery(env, 'club-gps');
    expect(pub.status).toBe(200);
    const pubText = await pub.text();
    const pubBody = JSON.parse(pubText) as GalleryBody;
    expect(pubBody.canManage).toBe(false);
    expect(pubBody.photos).toHaveLength(1);
    expect(pubText).not.toContain('gpsLat');
    expect(pubText).not.toContain('gpsLng');
    expect(pubText).not.toContain('cameraModel');
    expect(pubText).not.toContain('-7.115');

    const managed = (await (await getGallery(env, 'club-gps', org)).json()) as GalleryBody;
    expect(managed.canManage).toBe(true);
    expect(managed.photos[0]?.gpsLat).toBe(-7.115);

    const photoId = String(createdBody.photo.id);
    const patch = await photoPatch(
      ctx(request('PATCH', `/api/t/club-gps/photos/${photoId}`, { cookie: org, body: { showGpsPublic: true, caption: 'Final' } }), env, {
        slug: 'club-gps',
        id: photoId,
      }),
    );
    expect(patch.status).toBe(200);
    const shown = (await (await getGallery(env, 'club-gps')).json()) as GalleryBody;
    expect(shown.photos[0]?.gpsLat).toBe(-7.115);
    expect(shown.photos[0]?.gpsLng).toBe(-34.88);
    expect(shown.photos[0]?.caption).toBe('Final');

    const hide = await photoPatch(
      ctx(request('PATCH', `/api/t/club-gps/photos/${photoId}`, { cookie: org, body: { showGpsPublic: false } }), env, { slug: 'club-gps', id: photoId }),
    );
    expect(hide.status).toBe(200);
    expect(await (await getGallery(env, 'club-gps')).text()).not.toContain('gpsLat');
  });

  it('rejects non-Cloudinary URLs, bad metadata, duplicates, and non-WebP types', async () => {
    const { env, sqlite, org } = await setup();
    const id = await createTournament(env, org, 'club-validate');
    const evil = await createPhoto(env, 'club-validate', org, id, PID_A, { url: 'https://evil.example/x.webp' });
    expect(evil.status).toBe(400);
    expect(await evil.json()).toEqual({ error: 'invalid_photo_url' });
    const otherFolder = await createPhoto(env, 'club-validate', org, id, PID_A, { url: deliveryUrl('someone-else', PID_A) });
    expect(otherFolder.status).toBe(400);
    const badDims = await createPhoto(env, 'club-validate', org, id, PID_A, { width: 5000 });
    expect(badDims.status).toBe(400);
    const big = await createPhoto(env, 'club-validate', org, id, PID_A, { bytes: 10 * 1024 * 1024 + 1 });
    expect(big.status).toBe(400);
    const jpeg = await createPhoto(env, 'club-validate', org, id, PID_A, { mimeType: 'image/jpeg' });
    expect(jpeg.status).toBe(400);
    expect((await createPhoto(env, 'club-validate', org, id, PID_A)).status).toBe(201);
    expect((await createPhoto(env, 'club-validate', org, id, PID_A)).status).toBe(409);
    expect((sqlite.prepare('SELECT COUNT(*) AS n FROM photos').get() as { n: number }).n).toBe(1);
  });

  it('accepts 1600 px photos (MAX_PHOTO_EDGE) and rejects anything larger', async () => {
    const { env, org } = await setup();
    await createTournament(env, org, 'club-edge');
    expect(MAX_PHOTO_EDGE).toBe(1600);
    const tooWide = await createPhoto(env, 'club-edge', org, 'club-edge', PID_A, { width: 1601, height: 1200 });
    expect(tooWide.status).toBe(400);
    expect(await tooWide.json()).toEqual({ error: 'invalid_photo_metadata' });
    const tooTall = await createPhoto(env, 'club-edge', org, 'club-edge', PID_A, { width: 1200, height: 1601 });
    expect(tooTall.status).toBe(400);
    const previousLimit = await createPhoto(env, 'club-edge', org, 'club-edge', PID_A, { width: 2048, height: 1536, bytes: 300_000 });
    expect(previousLimit.status).toBe(400);
    const fallbackEdge = await createPhoto(env, 'club-edge', org, 'club-edge', PID_A, { width: 1280, height: 960, bytes: 290_000 });
    expect(fallbackEdge.status).toBe(201);
    const ok = await createPhoto(env, 'club-edge', org, 'club-edge', PID_B, { width: 1600, height: 1200, bytes: 310_000 });
    expect(ok.status).toBe(201);
  });

  it('accepts photos up to 5 MB (MAX_PHOTO_BYTES) and rejects anything larger', async () => {
    const { env, org } = await setup();
    await createTournament(env, org, 'club-bytes');
    expect(MAX_PHOTO_BYTES).toBe(5 * 1024 * 1024);
    const atLimit = await createPhoto(env, 'club-bytes', org, 'club-bytes', PID_A, { width: 1600, height: 1200, bytes: 5 * 1024 * 1024 });
    expect(atLimit.status).toBe(201);
    const overLimit = await createPhoto(env, 'club-bytes', org, 'club-bytes', PID_B, { width: 1600, height: 1200, bytes: 5 * 1024 * 1024 + 1 });
    expect(overLimit.status).toBe(400);
    expect(await overLimit.json()).toEqual({ error: 'invalid_photo_metadata' });
  });

  it('hides draft tournaments and test photos from the public gallery', async () => {
    const { env, sqlite, admin, org } = await setup();
    const id = await createTournament(env, org, 'club-draft');
    expect((await createPhoto(env, 'club-draft', org, id, PID_A)).status).toBe(201);
    expect((await getGallery(env, 'club-draft')).status).toBe(404);
    sqlite.prepare("UPDATE tournaments SET status = 'completed' WHERE id = ?").run(id);
    sqlite.prepare('UPDATE photos SET is_test = 1 WHERE tournament_id = ?').run(id);
    expect((await createPhoto(env, 'club-draft', org, id, PID_B)).status).toBe(201);
    const pub = (await (await getGallery(env, 'club-draft')).json()) as GalleryBody;
    expect(pub.photos).toHaveLength(1);
    const managed = (await (await getGallery(env, 'club-draft', org)).json()) as GalleryBody;
    expect(managed.photos).toHaveLength(2);

    const testId = await createTournament(env, admin, 'admin-test', { isTest: true });
    expect(sqlite.prepare('SELECT is_test FROM tournaments WHERE id = ?').get(testId)).toMatchObject({ is_test: 1 });
    expect((await createPhoto(env, 'admin-test', admin, testId, PID_C)).status).toBe(201);
    expect(sqlite.prepare('SELECT is_test FROM photos WHERE tournament_id = ?').get(testId)).toMatchObject({ is_test: 1 });
    sqlite.prepare("UPDATE tournaments SET status = 'live' WHERE id = ?").run(testId);
    expect((await getGallery(env, 'admin-test')).status).toBe(404);
    expect((await getGallery(env, 'admin-test', org)).status).toBe(404);
    expect((await getGallery(env, 'admin-test', admin)).status).toBe(200);
  });

  it('lets admins manage any club tournament, but not another organizer manage it', async () => {
    const { env, org, org2, admin2 } = await setup();
    const id = await createTournament(env, org, 'club-roles');
    expect((await createPhoto(env, 'club-roles', admin2, id, PID_A)).status).toBe(201);
    expect((await createPhoto(env, 'club-roles', org2, id, PID_B)).status).toBe(401);
    const anon = await createPhoto(env, 'club-roles', undefined, id, PID_B);
    expect(anon.status).toBe(401);
  });
});

describe('photo API: private test isolation', () => {
  it('returns 404 with no-store to anonymous users and to other admins/organizers', async () => {
    const { env, org, admin, admin2, org2 } = await setup();
    const response = await createPost(
      ctx(request('POST', '/api/tournaments', { cookie: org, body: { id: 'priv-1', slug: 'priv-1', title: 'Private', isPrivateTest: true } }), env),
    );
    expect(response.status).toBe(201);
    const created = (await response.json()) as { tournament: { id: string; privateViewKey: string } };
    const id = created.tournament.id;

    // Anonymous management attempts look exactly like anonymous attempts on public or unknown slugs.
    await createTournament(env, org2, 'club-public');
    for (const slug of ['priv-1', 'club-public', 'does-not-exist']) {
      const sign = await signPost(ctx(request('POST', `/api/t/${slug}/photos/sign`, { body: {} }), env, { slug }));
      expect(sign.status, slug).toBe(401);
      const del = await photoDelete(ctx(request('DELETE', `/api/t/${slug}/photos/some-id`), env, { slug, id: 'some-id' }));
      expect(del.status, slug).toBe(401);
    }

    // Anonymous gallery reads without the view key.
    const anonGet = await getGallery(env, 'priv-1');
    expect(anonGet.status).toBe(404);
    expect(anonGet.headers.get('Cache-Control')).toBe('no-store');

    // Other admins and organizers are not creator/co-organizer.
    for (const cookie of [admin, admin2, org2]) {
      const get = await getGallery(env, 'priv-1', cookie);
      expect(get.status).toBe(404);
      expect(get.headers.get('Cache-Control')).toBe('no-store');
      const sign = await signPost(ctx(request('POST', '/api/t/priv-1/photos/sign', { cookie, body: {} }), env, { slug: 'priv-1' }));
      expect(sign.status).toBe(404);
      expect(sign.headers.get('Cache-Control')).toBe('no-store');
    }

    // Creator can manage; view-key holders can view but GPS stays hidden.
    expect((await createPhoto(env, 'priv-1', org, id, PID_A)).status).toBe(201);
    const creator = (await (await getGallery(env, 'priv-1', org)).json()) as GalleryBody;
    expect(creator.canManage).toBe(true);
    const keyed = await getGallery(env, 'priv-1', undefined, { 'X-Test-Key': created.tournament.privateViewKey });
    expect(keyed.status).toBe(200);
    const keyedText = await keyed.text();
    expect((JSON.parse(keyedText) as GalleryBody).canManage).toBe(false);
    expect(keyedText).not.toContain('gpsLat');
    const wrongKey = await getGallery(env, 'priv-1', undefined, { 'X-Test-Key': 'B'.repeat(43) });
    expect(wrongKey.status).toBe(404);
  });
});

describe('photo API: deletion', () => {
  it('verifies the photo belongs to the slug, destroys the Cloudinary asset, and deletes the D1 row', async () => {
    const { env, sqlite, org, org2 } = await setup();
    const idA = await createTournament(env, org, 'club-del-a');
    const idB = await createTournament(env, org2, 'club-del-b');
    const a = (await (await createPhoto(env, 'club-del-a', org, idA, PID_A)).json()) as { photo: { id: string } };
    const b = (await (await createPhoto(env, 'club-del-b', org2, idB, PID_B)).json()) as { photo: { id: string } };

    const calls: { url: string; body: string }[] = [];
    rs.stubGlobal(
      'fetch',
      rs.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        calls.push({ url: String(input), body: String(init?.body ?? '') });
        return new Response(JSON.stringify({ result: 'ok' }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }),
    );

    // Photo b belongs to club-del-b, so deleting it through club-del-a must fail without touching Cloudinary.
    const cross = await photoDelete(
      ctx(request('DELETE', `/api/t/club-del-a/photos/${b.photo.id}`, { cookie: org }), env, { slug: 'club-del-a', id: b.photo.id }),
    );
    expect(cross.status).toBe(404);
    expect(calls).toHaveLength(0);
    expect((sqlite.prepare('SELECT COUNT(*) AS n FROM photos').get() as { n: number }).n).toBe(2);

    // Another organizer cannot delete through a tournament they do not manage.
    const foreign = await photoDelete(
      ctx(request('DELETE', `/api/t/club-del-a/photos/${a.photo.id}`, { cookie: org2 }), env, { slug: 'club-del-a', id: a.photo.id }),
    );
    expect(foreign.status).toBe(401);
    expect(calls).toHaveLength(0);

    const ok = await photoDelete(
      ctx(request('DELETE', `/api/t/club-del-a/photos/${a.photo.id}`, { cookie: org }), env, { slug: 'club-del-a', id: a.photo.id }),
    );
    expect(ok.status).toBe(200);
    const okText = await ok.text();
    expect(okText).not.toContain(API_SECRET);
    expect(JSON.parse(okText)).toMatchObject({ ok: true, deleted: a.photo.id, cloudinaryDeleted: true });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe(`https://api.cloudinary.com/v1_1/${CLOUD}/image/destroy`);
    const params = new URLSearchParams(calls[0]?.body ?? '');
    expect(params.get('public_id')).toBe(`parahyba-padel/${idA}/${PID_A}`);
    expect(params.get('api_key')).toBe(API_KEY);
    expect(params.get('signature')).toBe(
      await signCloudinaryParams({ public_id: `parahyba-padel/${idA}/${PID_A}`, timestamp: Number(params.get('timestamp')) }, API_SECRET),
    );
    expect(calls[0]?.body).not.toContain(API_SECRET);
    expect(sqlite.prepare('SELECT id FROM photos WHERE id = ?').get(a.photo.id)).toBeUndefined();
    expect(sqlite.prepare('SELECT id FROM photos WHERE id = ?').get(b.photo.id)).toBeDefined();
  });

  it('keeps the D1 row when Cloudinary destroy fails', async () => {
    const { env, sqlite, org } = await setup();
    const id = await createTournament(env, org, 'club-del-fail');
    const a = (await (await createPhoto(env, 'club-del-fail', org, id, PID_A)).json()) as { photo: { id: string } };
    rs.stubGlobal('fetch', rs.fn(async () => new Response(JSON.stringify({ result: 'error' }), { status: 500 })));
    const response = await photoDelete(
      ctx(request('DELETE', `/api/t/club-del-fail/photos/${a.photo.id}`, { cookie: org }), env, { slug: 'club-del-fail', id: a.photo.id }),
    );
    expect(response.status).toBe(502);
    expect(sqlite.prepare('SELECT id FROM photos WHERE id = ?').get(a.photo.id)).toBeDefined();
  });
});

describe('system status: Cloudinary usage', () => {
  it('reports null credits and not_configured when Cloudinary env vars are absent', async () => {
    const { env } = await setup(false);
    const fetchSpy = rs.fn(async () => new Response('{}'));
    rs.stubGlobal('fetch', fetchSpy);
    const response = await statusGet(ctx(request('GET', '/api/status'), env));
    const body = (await response.json()) as { usage: { cloudinaryCredits: number | null; cloudinary: string } };
    expect(body.usage.cloudinaryCredits).toBeNull();
    expect(body.usage.cloudinary).toBe('not_configured');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('reports real Cloudinary credit usage when configured, without leaking the secret', async () => {
    const { env } = await setup(true);
    const fetchSpy = rs.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      expect(String(input)).toBe(`https://api.cloudinary.com/v1_1/${CLOUD}/usage`);
      const auth = new Headers(init?.headers).get('Authorization') ?? '';
      expect(auth.startsWith('Basic ')).toBe(true);
      return new Response(JSON.stringify({ credits: { usage: 3.5, limit: 25 } }), { status: 200 });
    });
    rs.stubGlobal('fetch', fetchSpy);
    const response = await statusGet(ctx(request('GET', '/api/status'), env));
    const text = await response.text();
    expect(text).not.toContain(API_SECRET);
    const body = JSON.parse(text) as { usage: { cloudinaryCredits: number | null; cloudinary: string } };
    expect(body.usage.cloudinaryCredits).toBe(3.5);
    expect(body.usage.cloudinary).toBe('ok');
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });
});
