import { queryFirst } from './d1.ts';
import { jsonResponse } from './headers.ts';
import { cloudinaryAuthHeader, cloudinaryConfig, type CloudinaryConfig } from './photos.ts';
import type { Env } from '../types.ts';

export const STATUS_LIMITS = {
  d1Bytes: 500 * 1024 * 1024,
  d1ReadsPerDay: 5_000_000,
  d1WritesPerDay: 100_000,
  workerRequestsPerDay: 100_000,
  cloudinaryCreditsPer30Days: 25,
} as const;

export interface StatusBody {
  status: 'ok' | 'degraded';
  version: string;
  database: 'ok' | 'unbound' | 'unavailable';
  resetAtUtc: string;
  limits: typeof STATUS_LIMITS;
  usage: {
    d1Bytes: number | null;
    d1ReadsToday: number | null;
    d1WritesToday: number | null;
    workerRequestsToday: number | null;
    cloudinaryCredits: number | null;
    cloudinary: 'ok' | 'not_configured' | 'unavailable';
  };
}

const VERSION_PATTERN = /^\d+\.\d+\.\d+$/;

export function appVersionFromPackage(raw: unknown): string {
  if (typeof raw === 'object' && raw !== null && 'version' in raw) {
    const version = (raw as { version: unknown }).version;
    if (typeof version === 'string' && VERSION_PATTERN.test(version)) {
      return version;
    }
  }
  return '0.0.0';
}

export function nextUtcMidnightIso(now = new Date()): string {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0)).toISOString();
}

async function readDatabaseSizeBytes(env: Env): Promise<number | null> {
  if (!env.DB) {
    return null;
  }
  try {
    const row = await queryFirst<{ size_bytes: number }>(
      env.DB,
      'SELECT page_count * page_size AS size_bytes FROM pragma_page_count(), pragma_page_size()',
    );
    if (!row || typeof row.size_bytes !== 'number' || !Number.isFinite(row.size_bytes) || row.size_bytes < 0) {
      return null;
    }
    return row.size_bytes;
  } catch {
    return null;
  }
}

async function pingDatabase(env: Env): Promise<StatusBody['database']> {
  if (!env.DB) {
    return 'unbound';
  }
  try {
    const row = await queryFirst<{ ok: number }>(env.DB, 'SELECT 1 AS ok');
    return row && row.ok === 1 ? 'ok' : 'unavailable';
  } catch {
    return 'unavailable';
  }
}


const CLOUDINARY_USAGE_TTL_MS = 5 * 60 * 1000;
let cloudinaryUsageCache: { key: string; at: number; credits: number | null } | null = null;

/** Test helper: clears the short-lived Cloudinary usage cache. */
export function resetCloudinaryUsageCache(): void {
  cloudinaryUsageCache = null;
}

async function fetchCloudinaryCredits(config: CloudinaryConfig, fetchImpl: typeof fetch): Promise<number | null> {
  try {
    const response = await fetchImpl(`https://api.cloudinary.com/v1_1/${config.cloudName}/usage`, {
      method: 'GET',
      headers: { Authorization: await cloudinaryAuthHeader(config), Accept: 'application/json' },
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) {
      return null;
    }
    const body = (await response.json()) as { credits?: { usage?: unknown } };
    const usage = body?.credits?.usage;
    return typeof usage === 'number' && Number.isFinite(usage) && usage >= 0 ? usage : null;
  } catch {
    return null;
  }
}

async function readCloudinaryUsage(
  env: Env,
  now: Date,
  fetchImpl: typeof fetch,
): Promise<{ credits: number | null; state: StatusBody['usage']['cloudinary'] }> {
  const config = cloudinaryConfig(env);
  if (!config) {
    return { credits: null, state: 'not_configured' };
  }
  const key = config.cloudName;
  const at = now.getTime();
  if (cloudinaryUsageCache && cloudinaryUsageCache.key === key && at - cloudinaryUsageCache.at < CLOUDINARY_USAGE_TTL_MS) {
    return { credits: cloudinaryUsageCache.credits, state: cloudinaryUsageCache.credits === null ? 'unavailable' : 'ok' };
  }
  const credits = await fetchCloudinaryCredits(config, fetchImpl);
  cloudinaryUsageCache = { key, at, credits };
  return { credits, state: credits === null ? 'unavailable' : 'ok' };
}

export async function buildStatusBody(
  env: Env,
  version: string,
  now = new Date(),
  fetchImpl: typeof fetch = fetch,
): Promise<StatusBody> {
  const database = await pingDatabase(env);
  const d1Bytes = database === 'ok' ? await readDatabaseSizeBytes(env) : null;
  const cloudinary = await readCloudinaryUsage(env, now, fetchImpl);
  return {
    status: database === 'ok' ? 'ok' : 'degraded',
    version,
    database,
    resetAtUtc: nextUtcMidnightIso(now),
    limits: STATUS_LIMITS,
    usage: {
      d1Bytes,
      d1ReadsToday: null,
      d1WritesToday: null,
      workerRequestsToday: null,
      cloudinaryCredits: cloudinary.credits,
      cloudinary: cloudinary.state,
    },
  };
}

export async function buildStatusResponse(env: Env, version: string): Promise<Response> {
  const body = await buildStatusBody(env, version);
  return jsonResponse(body, 200);
}
