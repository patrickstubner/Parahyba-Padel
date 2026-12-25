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
  if (!context.env.LIVE_SYNC) {
    return jsonResponse({ error: 'unavailable' }, 503);
  }
  try {
    return await context.env.LIVE_SYNC.fetch(context.request);
  } catch {
    return jsonResponse({ error: 'unavailable' }, 503);
  }
}
