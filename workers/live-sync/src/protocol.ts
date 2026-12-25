import { isPublicLiveStatus, type PublicLiveStatus } from './types.ts';
import { isValidSlug } from './slug.ts';

export const MAX_PUBLISH_BYTES = 256_000;
export const MAX_CLIENT_MESSAGE_BYTES = 2_048;
export const SPECTATOR_TAG = 'spectator';

export interface LiveSyncUpdate {
  type: 'update';
  slug: string;
  version: number;
  updatedAt: string;
  snapshot: Record<string, unknown> | null;
}

export interface PublishPayload {
  status: PublicLiveStatus | 'draft';
  version: number;
  updatedAt: string;
  snapshot: Record<string, unknown> | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parsePublishPayload(value: unknown, slug: string): PublishPayload | null {
  if (!isRecord(value)) {
    return null;
  }
  if (value.status !== 'draft' && !isPublicLiveStatus(value.status)) {
    return null;
  }
  if (typeof value.version !== 'number' || !Number.isInteger(value.version) || value.version < 1) {
    return null;
  }
  const updatedAt = typeof value.updatedAt === 'string' && value.updatedAt.length > 0 && value.updatedAt.length <= 40 ? value.updatedAt : new Date().toISOString();
  let snapshot: Record<string, unknown> | null = null;
  if (value.snapshot !== undefined && value.snapshot !== null) {
    if (!isRecord(value.snapshot) || !isValidSlug(value.snapshot.slug) || value.snapshot.slug !== slug) {
      return null;
    }
    snapshot = value.snapshot;
  }
  return {
    status: value.status,
    version: value.version,
    updatedAt,
    snapshot,
  };
}

export function buildUpdateMessage(slug: string, payload: PublishPayload): LiveSyncUpdate {
  return {
    type: 'update',
    slug,
    version: payload.version,
    updatedAt: payload.updatedAt,
    snapshot: payload.snapshot,
  };
}

export function isClientMutationMessage(raw: string): boolean {
  const trimmed = raw.trim();
  if (trimmed === 'ping' || trimmed === 'pong') {
    return false;
  }
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (!isRecord(parsed) || typeof parsed.type !== 'string') {
      return true;
    }
    return parsed.type !== 'ping';
  } catch {
    return trimmed.length > 0;
  }
}
