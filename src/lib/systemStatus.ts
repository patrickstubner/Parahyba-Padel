import { APP_VERSION } from '../version.ts';
import { FREE_TIER_LIMITS } from './freeTier.ts';

export type StatusSource = 'server' | 'local';
export type DatabaseState = 'ok' | 'unbound' | 'unavailable' | 'unknown';

export interface FreeTierLimits {
  d1Bytes: number;
  d1ReadsPerDay: number;
  d1WritesPerDay: number;
  workerRequestsPerDay: number;
  cloudinaryCreditsPer30Days: number;
}

export interface FreeTierUsage {
  d1Bytes: number | null;
  d1ReadsToday: number | null;
  d1WritesToday: number | null;
  workerRequestsToday: number | null;
  cloudinaryCredits: number | null;
  localStorageBytes: number | null;
}

export interface SystemStatusSnapshot {
  source: StatusSource;
  version: string;
  database: DatabaseState;
  limits: FreeTierLimits;
  usage: FreeTierUsage;
}

const VERSION_PATTERN = /^\d+\.\d+\.\d+$/;
const STATUS_PATH = '/api/status';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readNonNegativeNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
}

function readPositiveNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback;
}

function readDatabase(value: unknown): DatabaseState {
  return value === 'ok' || value === 'unbound' || value === 'unavailable' ? value : 'unknown';
}

export function defaultLimits(): FreeTierLimits {
  return {
    d1Bytes: FREE_TIER_LIMITS.d1Bytes,
    d1ReadsPerDay: FREE_TIER_LIMITS.d1ReadsPerDay,
    d1WritesPerDay: FREE_TIER_LIMITS.d1WritesPerDay,
    workerRequestsPerDay: FREE_TIER_LIMITS.workerRequestsPerDay,
    cloudinaryCreditsPer30Days: FREE_TIER_LIMITS.cloudinaryCreditsPer30Days,
  };
}

export function measureLocalStorageBytes(storage: Storage | undefined = typeof window === 'undefined' ? undefined : window.localStorage): number {
  if (!storage) {
    return 0;
  }
  let total = 0;
  try {
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (!key) {
        continue;
      }
      const value = storage.getItem(key) ?? '';
      total += (key.length + value.length) * 2;
    }
  } catch {
    return 0;
  }
  return total;
}

export function localStatusSnapshot(storage?: Storage): SystemStatusSnapshot {
  return {
    source: 'local',
    version: APP_VERSION,
    database: 'unknown',
    limits: defaultLimits(),
    usage: {
      d1Bytes: null,
      d1ReadsToday: null,
      d1WritesToday: null,
      workerRequestsToday: null,
      cloudinaryCredits: 0,
      localStorageBytes: measureLocalStorageBytes(storage),
    },
  };
}

export function parseStatusPayload(raw: unknown): SystemStatusSnapshot | null {
  if (!isRecord(raw)) {
    return null;
  }
  const version = typeof raw.version === 'string' && VERSION_PATTERN.test(raw.version) ? raw.version : APP_VERSION;
  const limitsRaw = isRecord(raw.limits) ? raw.limits : {};
  const usageRaw = isRecord(raw.usage) ? raw.usage : {};
  return {
    source: 'server',
    version,
    database: readDatabase(raw.database),
    limits: {
      d1Bytes: readPositiveNumber(limitsRaw.d1Bytes, FREE_TIER_LIMITS.d1Bytes),
      d1ReadsPerDay: readPositiveNumber(limitsRaw.d1ReadsPerDay, FREE_TIER_LIMITS.d1ReadsPerDay),
      d1WritesPerDay: readPositiveNumber(limitsRaw.d1WritesPerDay, FREE_TIER_LIMITS.d1WritesPerDay),
      workerRequestsPerDay: readPositiveNumber(limitsRaw.workerRequestsPerDay, FREE_TIER_LIMITS.workerRequestsPerDay),
      cloudinaryCreditsPer30Days: readPositiveNumber(limitsRaw.cloudinaryCreditsPer30Days, FREE_TIER_LIMITS.cloudinaryCreditsPer30Days),
    },
    usage: {
      d1Bytes: readNonNegativeNumber(usageRaw.d1Bytes),
      d1ReadsToday: readNonNegativeNumber(usageRaw.d1ReadsToday),
      d1WritesToday: readNonNegativeNumber(usageRaw.d1WritesToday),
      workerRequestsToday: readNonNegativeNumber(usageRaw.workerRequestsToday),
      cloudinaryCredits: readNonNegativeNumber(usageRaw.cloudinaryCredits) ?? 0,
      localStorageBytes: null,
    },
  };
}

export async function loadSystemStatus(
  fetchImpl: typeof fetch = fetch,
  storage?: Storage,
): Promise<SystemStatusSnapshot> {
  const fallback = localStatusSnapshot(storage);
  try {
    const response = await fetchImpl(STATUS_PATH, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      credentials: 'same-origin',
    });
    if (!response.ok) {
      return fallback;
    }
    const contentType = response.headers.get('Content-Type') ?? '';
    if (!contentType.toLowerCase().includes('application/json')) {
      return fallback;
    }
    const parsed = parseStatusPayload(await response.json());
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}
