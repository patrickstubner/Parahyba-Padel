import { authorizeInternalPublish, liveSyncSecret } from './auth.ts';
import { badRequest, jsonResponse, notFound, unauthorized, unavailable, upgradeRequired } from './http.ts';
import { MAX_PUBLISH_BYTES, parsePublishPayload } from './protocol.ts';
import { parseLiveSyncPath } from './slug.ts';
import { loadPublishedTournament } from './tournamentLookup.ts';
import { TournamentRoom } from './tournamentRoom.ts';
import type { LiveSyncEnv } from './types.ts';

export { TournamentRoom };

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
    const published = await loadPublishedTournament(env.DB, slug);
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
      const published = await loadPublishedTournament(env.DB, slug);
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
