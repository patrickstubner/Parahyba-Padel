import { queryFirst } from './d1.ts';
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
  const row = await queryFirst<RateRow>(
    db,
    `INSERT INTO auth_rate_limits (bucket, window_start, count)
     VALUES (?, ?, 1)
     ON CONFLICT(bucket) DO UPDATE SET
       count = CASE
         WHEN ? - auth_rate_limits.window_start >= ? THEN 1
         ELSE auth_rate_limits.count + 1
       END,
       window_start = CASE
         WHEN ? - auth_rate_limits.window_start >= ? THEN ?
         ELSE auth_rate_limits.window_start
       END
     RETURNING count, window_start`,
    [bucket, nowSeconds, nowSeconds, windowSeconds, nowSeconds, windowSeconds, nowSeconds],
  );
  if (!row) {
    return { ok: false, retryAfterSeconds: windowSeconds };
  }
  if (row.count > limit) {
    return { ok: false, retryAfterSeconds: Math.max(1, windowSeconds - (nowSeconds - row.window_start)) };
  }
  return { ok: true, retryAfterSeconds: 0 };
}
