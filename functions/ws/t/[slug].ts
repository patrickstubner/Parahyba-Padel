import { queryFirst } from '../../lib/d1.ts';
import { jsonResponse } from '../../lib/headers.ts';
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
     WHERE is_test = ? AND slug = ? AND status IN (?, ?, ?)`,
    [0, slug, 'live', 'completed', 'archived'],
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
  try {
    const visible = await clubPublishedSlug(context, slug);
    if (visible === false) {
      return jsonResponse({ error: 'not_found' }, 404);
    }
  } catch {
    return jsonResponse({ error: 'unavailable' }, 503);
  }
  if (!context.env.LIVE_SYNC) {
    return jsonResponse({ error: 'unavailable' }, 503);
  }
  try {
    return await context.env.LIVE_SYNC.fetch(context.request);
  } catch {
    return jsonResponse({ error: 'unavailable' }, 503);
  }
}
