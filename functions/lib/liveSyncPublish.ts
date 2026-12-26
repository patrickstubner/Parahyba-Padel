import { queryFirst } from './d1.ts';
import { signLiveSyncPublish } from './liveSyncAuth.ts';
import { loadPublicTournament } from './publicTournament.ts';
import { isValidSlug } from './validation.ts';
import type { D1Database, Env, PagesContext } from '../types.ts';

interface PublishRow {
  slug: string;
  status: string;
  version: number;
  created_at: string;
  is_test: number;
  is_private_test: number;
}

async function loadPublishRow(db: D1Database, slug: string): Promise<PublishRow | null> {
  return queryFirst<PublishRow>(
    db,
    'SELECT slug, status, version, created_at, is_test, is_private_test FROM tournaments WHERE slug = ?',
    [slug],
  );
}

/**
 * Best-effort push of the current tournament state to the live-sync Durable Object.
 * Mirrors the disconnect helper: authenticated with Bearer plus HMAC, and silently skipped when
 * the LIVE_SYNC binding or a strong LIVE_SYNC_INTERNAL_SECRET is missing (tests, local dev).
 */
export async function publishLiveSyncSnapshot(env: Env, slug: string): Promise<void> {
  const secret = env.LIVE_SYNC_INTERNAL_SECRET;
  if (!env.LIVE_SYNC || !env.DB || typeof secret !== 'string' || secret.length < 32 || !isValidSlug(slug)) {
    return;
  }
  try {
    const row = await loadPublishRow(env.DB, slug);
    if (!row || typeof row.version !== 'number') {
      return;
    }
    const isPrivate = row.is_private_test === 1;
    // Club test tournaments are never served to spectators, so they are never pushed.
    if (row.is_test === 1 && !isPrivate) {
      return;
    }
    const isPublicStatus = row.status === 'live' || row.status === 'completed' || row.status === 'archived';
    // A draft disconnects every socket in the room ("unpublished").
    const status = isPublicStatus ? row.status : isPrivate ? 'live' : 'draft';
    const snapshot = status === 'draft' ? null : await loadPublicTournament(env.DB, slug, isPrivate);
    if (status !== 'draft' && !snapshot) {
      return;
    }
    const body = JSON.stringify({
      status,
      version: row.version,
      updatedAt: row.created_at,
      snapshot,
    });
    const pathname = `/internal/t/${slug}/publish`;
    const signature = await signLiveSyncPublish(secret, 'POST', pathname, body);
    await env.LIVE_SYNC.fetch(
      new Request(`https://live-sync.internal${pathname}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${secret}`,
          'X-Live-Sync-Signature': signature,
        },
        body,
      }),
    );
  } catch {
    // Spectators still refresh through ETag polling; publishing is best-effort.
  }
}

/** Runs the publish after the response when waitUntil exists, otherwise awaits it inline. */
export async function scheduleLiveSyncPublish(context: PagesContext, slug: string | null | undefined): Promise<void> {
  if (!slug || !context.env.LIVE_SYNC) {
    return;
  }
  const task = publishLiveSyncSnapshot(context.env, slug);
  if (typeof context.waitUntil === 'function') {
    context.waitUntil(task);
    return;
  }
  await task;
}
