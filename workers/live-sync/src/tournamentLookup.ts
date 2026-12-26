import { isPublicLiveStatus, type D1Database, type PublicLiveStatus } from './types.ts';

export interface PublishedTournament {
  slug: string;
  status: PublicLiveStatus;
  version: number;
}

export async function loadPublishedTournament(db: D1Database, slug: string): Promise<PublishedTournament | null> {
  const row = await db
    .prepare(
      `SELECT slug, status, version
       FROM tournaments
       WHERE is_test = ? AND is_private_test = ? AND slug = ? AND status IN (?, ?, ?)`,
    )
    .bind(0, 0, slug, 'live', 'completed', 'archived')
    .first<{ slug: string; status: string; version: number }>();
  if (!row || !isPublicLiveStatus(row.status) || typeof row.version !== 'number') {
    return null;
  }
  return { slug: row.slug, status: row.status, version: row.version };
}

/**
 * Private test tournaments are only served when Pages Functions already authorized the caller
 * (creator session, tournament-scoped organizer session, or matching view key) and marked the
 * forwarded request. Any status is allowed so the creator can test drafts too.
 */
export async function loadPrivateTestTournament(db: D1Database, slug: string): Promise<PublishedTournament | null> {
  const row = await db
    .prepare(
      `SELECT slug, status, version
       FROM tournaments
       WHERE is_private_test = ? AND slug = ?`,
    )
    .bind(1, slug)
    .first<{ slug: string; status: string; version: number }>();
  if (!row || typeof row.version !== 'number') {
    return null;
  }
  const status: PublicLiveStatus = isPublicLiveStatus(row.status) ? row.status : 'live';
  return { slug: row.slug, status, version: row.version };
}

export async function isPrivateTestSlug(db: D1Database, slug: string): Promise<boolean> {
  const row = await db
    .prepare('SELECT is_private_test FROM tournaments WHERE slug = ?')
    .bind(slug)
    .first<{ is_private_test: number }>();
  return row?.is_private_test === 1;
}
