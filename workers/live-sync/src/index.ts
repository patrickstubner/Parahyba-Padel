import { authorizeInternalPublish, liveSyncSecret, signInternalPublish, timingSafeEqualText } from './auth.ts';
import { badRequest, jsonResponse, notFound, unauthorized, unavailable, upgradeRequired } from './http.ts';
import { MAX_PUBLISH_BYTES, parsePublishPayload } from './protocol.ts';
import { parseLiveSyncPath } from './slug.ts';
import { isPrivateTestSlug, loadPrivateTestTournament, loadPublishedTournament } from './tournamentLookup.ts';
import { TournamentRoom } from './tournamentRoom.ts';
import type { LiveSyncEnv } from './types.ts';

export { TournamentRoom };

export const PRIVATE_TEST_SIGNATURE_HEADER = 'X-Private-Test-Signature';

/**
 * The private test access marker is honored only when it carries a valid HMAC over the slug made with
 * LIVE_SYNC_INTERNAL_SECRET, which only Pages Functions knows. A bare `X-Private-Test-Access: 1` header
 * from any caller is ignored, so the Worker never trusts an external request for private test access.
 * Fails closed when the secret is missing or shorter than 32 bytes.
 */
async function hasSignedPrivateTestAccess(request: Request, env: LiveSyncEnv, slug: string): Promise<boolean> {
  if (request.headers.get('X-Private-Test-Access') !== '1') {
    return false;
  }
  const secret = liveSyncSecret(env);
  const signature = request.headers.get(PRIVATE_TEST_SIGNATURE_HEADER);
  if (!secret || !signature || !/^[0-9a-f]{64}$/i.test(signature)) {
    return false;
  }
  const expected = await signInternalPublish(secret, 'GET', `/ws/t/${slug}`, `private-test-access\n${slug}`);
  return timingSafeEqualText(signature.toLowerCase(), expected);
}

async function readPublishBody(request: Request): Promise<string | null> {
  const lengthHeader = request.headers.get('Content-Length');
  if (lengthHeader && Number(lengthHeader) > MAX_PUBLISH_BYTES) {
    return null;
  }
  const raw = await request.text();
  const byteLength = new TextEncoder().encode(raw).byteLength;
  if (byteLength === 0 || byteLength > MAX_PUBLISH_BYTES) {
    return null;
  }
  return raw;
}

async function handleSpectatorSocket(request: Request, env: LiveSyncEnv, slug: string): Promise<Response> {
  if (request.method !== 'GET') {
    return badRequest();
  }
  if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
    return upgradeRequired();
  }
  if (!env.DB) {
    return unavailable();
  }
  try {
    const published =
      (await hasSignedPrivateTestAccess(request, env, slug)) && (await isPrivateTestSlug(env.DB, slug))
        ? await loadPrivateTestTournament(env.DB, slug)
        : await loadPublishedTournament(env.DB, slug);
    if (!published) {
      return notFound();
    }
    const id = env.TOURNAMENT_ROOM.idFromName(slug);
    const stub = env.TOURNAMENT_ROOM.get(id);
    const url = new URL(request.url);
    url.searchParams.set('slug', published.slug);
    url.searchParams.set('status', published.status);
    return stub.fetch(new Request(url.toString(), request));
  } catch {
    return unavailable();
  }
}

async function handlePublish(request: Request, env: LiveSyncEnv, slug: string): Promise<Response> {
  if (request.method !== 'POST') {
    return badRequest();
  }
  const secret = liveSyncSecret(env);
  if (!secret) {
    return unavailable();
  }
  const raw = await readPublishBody(request);
  if (raw === null) {
    return badRequest();
  }
  const authorized = await authorizeInternalPublish(request, secret, raw);
  if (!authorized) {
    return unauthorized();
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch {
    return badRequest();
  }
  const payload = parsePublishPayload(parsed, slug);
  if (!payload) {
    return badRequest();
  }
  if (payload.status !== 'draft') {
    if (!env.DB) {
      return unavailable();
    }
    try {
      const published = (await loadPublishedTournament(env.DB, slug)) ?? (await loadPrivateTestTournament(env.DB, slug));
      if (!published) {
        return notFound();
      }
    } catch {
      return unavailable();
    }
  }
  const id = env.TOURNAMENT_ROOM.idFromName(slug);
  const stub = env.TOURNAMENT_ROOM.get(id);
  const forward = new URL(request.url);
  forward.searchParams.set('slug', slug);
  return stub.fetch(
    new Request(forward.toString(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: raw,
    }),
  );
}

export async function handleLiveSyncRequest(request: Request, env: LiveSyncEnv): Promise<Response> {
  const url = new URL(request.url);
  if (url.pathname === '/health' && request.method === 'GET') {
    return jsonResponse({ status: 'ok' });
  }
  const route = parseLiveSyncPath(url.pathname);
  if (!route) {
    return notFound();
  }
  if (route.kind === 'invalid-slug') {
    return badRequest();
  }
  if (route.kind === 'ws') {
    return handleSpectatorSocket(request, env, route.slug);
  }
  if (route.kind === 'disconnect') {
    return handleDisconnect(request, env, route.slug);
  }
  return handlePublish(request, env, route.slug);
}

async function handleDisconnect(request: Request, env: LiveSyncEnv, slug: string): Promise<Response> {
  if (request.method !== 'POST') {
    return badRequest();
  }
  const secret = liveSyncSecret(env);
  if (!secret) {
    return unavailable();
  }
  const raw = await request.text();
  const authorized = await authorizeInternalPublish(request, secret, raw);
  if (!authorized) {
    return unauthorized();
  }
  const id = env.TOURNAMENT_ROOM.idFromName(slug);
  const stub = env.TOURNAMENT_ROOM.get(id);
  const forward = new URL(request.url);
  forward.searchParams.set('slug', slug);
  return stub.fetch(
    new Request(forward.toString(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: raw,
    }),
  );
}

export default {
  fetch(request: Request, env: LiveSyncEnv): Promise<Response> {
    return handleLiveSyncRequest(request, env);
  },
};
