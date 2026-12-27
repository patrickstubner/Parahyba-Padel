import { queryFirst } from '../../lib/d1.ts';
import {
  PRIVATE_TEST_ACCESS_HEADER,
  PRIVATE_TEST_SIGNATURE_HEADER,
  privateTestAccessSignaturePayload,
  TEST_KEY_QUERY,
  canViewPrivateTest,
  loadPrivateTestBySlug,
} from '../../lib/privateTest.ts';
import { signLiveSyncPublish } from '../../lib/liveSyncAuth.ts';
import { jsonResponse } from '../../lib/headers.ts';
import { publishLiveSyncSnapshot } from '../../lib/liveSyncPublish.ts';
import { isValidSlug } from '../../lib/validation.ts';
import type { PagesContext } from '../../types.ts';

function slugFrom(context: PagesContext): string {
  const raw = context.params?.slug;
  return typeof raw === 'string' ? raw.trim().toLowerCase() : '';
}

function isAllowedWebSocketOrigin(request: Request): boolean {
  const origin = request.headers.get('Origin');
  if (!origin) {
    return true;
  }
  try {
    return origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

async function clubPublishedSlug(context: PagesContext, slug: string): Promise<boolean | null> {
  if (!context.env.DB) {
    return null;
  }
  const row = await queryFirst<{ slug: string }>(
    context.env.DB,
    `SELECT slug FROM tournaments
     WHERE is_test = ? AND is_private_test = ? AND slug = ? AND status IN (?, ?, ?)`,
    [0, 0, slug, 'live', 'completed', 'archived'],
  );
  return Boolean(row);
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const slug = slugFrom(context);
  if (!isValidSlug(slug)) {
    return jsonResponse({ error: 'invalid_request' }, 400);
  }
  if (context.request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
    return jsonResponse({ error: 'upgrade_required' }, 426);
  }
  if (!isAllowedWebSocketOrigin(context.request)) {
    return jsonResponse({ error: 'forbidden' }, 403);
  }
  let privateAuthorized = false;
  try {
    const privateRow = context.env.DB ? await loadPrivateTestBySlug(context.env.DB, slug) : null;
    if (privateRow && privateRow.is_private_test === 1) {
      const key = new URL(context.request.url).searchParams.get(TEST_KEY_QUERY);
      if (!(await canViewPrivateTest(context.env, context.request, privateRow, key))) {
        return jsonResponse({ error: 'not_found' }, 404);
      }
      privateAuthorized = true;
    } else {
      const visible = await clubPublishedSlug(context, slug);
      if (visible === false) {
        return jsonResponse({ error: 'not_found' }, 404);
      }
    }
  } catch {
    return jsonResponse({ error: 'unavailable' }, 503);
  }
  if (!context.env.LIVE_SYNC) {
    return jsonResponse({ error: 'unavailable' }, 503);
  }
  // Never trust client-supplied internal access headers.
  const forwardHeaders = new Headers(context.request.headers);
  forwardHeaders.delete(PRIVATE_TEST_ACCESS_HEADER);
  forwardHeaders.delete(PRIVATE_TEST_SIGNATURE_HEADER);

  if (privateAuthorized) {
    // Sign the marker with the shared internal secret so the Worker can reject forged markers.
    const secret = context.env.LIVE_SYNC_INTERNAL_SECRET;
    if (typeof secret === 'string' && new TextEncoder().encode(secret).length >= 32) {
      const signature = await signLiveSyncPublish(secret, 'GET', `/ws/t/${slug}`, privateTestAccessSignaturePayload(slug));
      forwardHeaders.set(PRIVATE_TEST_ACCESS_HEADER, '1');
      forwardHeaders.set(PRIVATE_TEST_SIGNATURE_HEADER, signature);
    }
  }
  // The Durable Object replays its cached snapshot to every new spectator socket. That cache
  // is only rewritten when a publish happens, so it can lag behind D1 after a server-side
  // representation change that does not bump the version (for example the group order).
  // Re-publishing the current D1 state before the upgrade keeps the replayed snapshot
  // identical to GET /api/t/:slug. Best-effort: failures never block the socket.
  await publishLiveSyncSnapshot(context.env, slug);
  try {
    // The Worker authorizes via the signed access marker, so never forward the raw view key.
    const forwardUrl = new URL(context.request.url);
    forwardUrl.searchParams.delete(TEST_KEY_QUERY);
    return await context.env.LIVE_SYNC.fetch(new Request(forwardUrl.toString(), new Request(context.request, { headers: forwardHeaders })));
  } catch {
    return jsonResponse({ error: 'unavailable' }, 503);
  }
}
