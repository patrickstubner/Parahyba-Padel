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
       WHERE is_test = ? AND slug = ? AND status IN (?, ?, ?)`,
    )
    .bind(0, slug, 'live', 'completed', 'archived')
    .first<{ slug: string; status: string; version: number }>();
  if (!row || !isPublicLiveStatus(row.status) || typeof row.version !== 'number') {
    return null;
  }
  return { slug: row.slug, status: row.status, version: row.version };
}
