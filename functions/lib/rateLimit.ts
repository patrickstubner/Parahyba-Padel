import { executeChanges, queryFirst } from './d1.ts';
import type { D1Database } from '../types.ts';

export interface RateLimitResult {
  ok: boolean;
  retryAfterSeconds: number;
}

interface RateRow {
  window_start: number;
  count: number;
}

export async function consumeRateLimit(
  db: D1Database,
  bucket: string,
  limit: number,
  windowSeconds: number,
  nowSeconds: number,
): Promise<RateLimitResult> {
  const existing = await queryFirst<RateRow>(db, 'SELECT window_start, count FROM auth_rate_limits WHERE bucket = ?', [bucket]);
  if (!existing || nowSeconds - existing.window_start >= windowSeconds) {
    await executeChanges(
      db,
      `INSERT INTO auth_rate_limits (bucket, window_start, count) VALUES (?, ?, ?)
       ON CONFLICT(bucket) DO UPDATE SET window_start = excluded.window_start, count = excluded.count`,
      [bucket, nowSeconds, 1],
    );
    return { ok: true, retryAfterSeconds: 0 };
  }
  if (existing.count >= limit) {
    return { ok: false, retryAfterSeconds: Math.max(1, windowSeconds - (nowSeconds - existing.window_start)) };
  }
  await executeChanges(db, 'UPDATE auth_rate_limits SET count = count + 1 WHERE bucket = ? AND window_start = ?', [
    bucket,
    existing.window_start,
  ]);
  return { ok: true, retryAfterSeconds: 0 };
}
