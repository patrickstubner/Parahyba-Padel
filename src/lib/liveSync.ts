import { parsePublicTournament, type PublicTournamentPayload } from './publicTournament.ts';
import { isValidSlug } from '../../functions/lib/validation.ts';

export const LIVE_SYNC_POLL_MS = 15_000;
export const LIVE_SYNC_PING_MS = 25_000;
export const LIVE_SYNC_BASE_DELAY_MS = 500;
export const LIVE_SYNC_MAX_DELAY_MS = 30_000;

export type LiveSyncStatus = 'idle' | 'live' | 'reconnecting' | 'polling';

export interface LiveSyncUpdateMessage {
  type: 'update';
  slug: string;
  version: number;
  updatedAt: string;
  snapshot: PublicTournamentPayload | null;
}

export function liveSyncSocketUrl(
  slug: string,
  locationLike: Pick<Location, 'protocol' | 'host'> = window.location,
  testKey: string | null = null,
): string | null {
  if (!isValidSlug(slug) || !locationLike.host) {
    return null;
  }
  const protocol = locationLike.protocol === 'https:' ? 'wss:' : 'ws:';
  const keyQuery = testKey && /^[A-Za-z0-9_-]{43}$/.test(testKey) ? `?key=${encodeURIComponent(testKey)}` : '';
  return `${protocol}//${locationLike.host}/ws/t/${encodeURIComponent(slug)}${keyQuery}`;
}

export function reconnectDelayMs(attempt: number, random: () => number = Math.random): number {
  const safeAttempt = Number.isFinite(attempt) && attempt > 0 ? Math.min(Math.floor(attempt), 8) : 0;
  const exp = Math.min(LIVE_SYNC_MAX_DELAY_MS, LIVE_SYNC_BASE_DELAY_MS * 2 ** safeAttempt);
  const jitter = 0.5 + Math.min(1, Math.max(0, random())) * 0.5;
  return Math.max(1, Math.round(exp * jitter));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseLiveSyncMessage(raw: unknown, expectedSlug: string): LiveSyncUpdateMessage | null {
  if (typeof raw !== 'string' || raw === 'pong' || raw === 'ping') {
    return null;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
  if (!isRecord(parsed) || parsed.type !== 'update' || parsed.slug !== expectedSlug) {
    return null;
  }
  if (typeof parsed.version !== 'number' || !Number.isInteger(parsed.version) || parsed.version < 1) {
    return null;
  }
  if (typeof parsed.updatedAt !== 'string') {
    return null;
  }
  if (parsed.snapshot === null) {
    return {
      type: 'update',
      slug: expectedSlug,
      version: parsed.version,
      updatedAt: parsed.updatedAt,
      snapshot: null,
    };
  }
  const snapshot = parsePublicTournament(parsed.snapshot);
  if (!snapshot || snapshot.slug !== expectedSlug) {
    return null;
  }
  return {
    type: 'update',
    slug: expectedSlug,
    version: parsed.version,
    updatedAt: parsed.updatedAt,
    snapshot,
  };
}
