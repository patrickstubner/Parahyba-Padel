import {
  clearMutations,
  listMutations,
  putMutation,
  type PendingMutation,
} from './idb.ts';

export type SyncBackendState = 'unknown' | 'available' | 'unconfigured';

export interface SyncFlushResult {
  flushed: number;
  remaining: number;
  backend: SyncBackendState;
  retryScheduled: boolean;
}

export function createOperationId(now = Date.now(), random = Math.random()): string {
  return `op-${now.toString(36)}-${Math.floor(random * 1_000_000_000).toString(36)}`;
}

export function coalesceMutation(
  existing: PendingMutation | undefined,
  next: Omit<PendingMutation, 'id' | 'createdAt' | 'retryCount' | 'nextAttemptAt'> & { id?: string },
): PendingMutation {
  if (existing) {
    return {
      ...existing,
      revision: Math.max(existing.revision, next.revision),
      updatedAt: next.updatedAt,
      payload: next.payload,
      kind: next.kind,
      tournamentId: next.tournamentId,
    };
  }
  return {
    id: next.id ?? createOperationId(next.updatedAt),
    tournamentId: next.tournamentId,
    kind: next.kind,
    revision: next.revision,
    createdAt: next.updatedAt,
    updatedAt: next.updatedAt,
    retryCount: 0,
    nextAttemptAt: next.updatedAt,
    payload: next.payload,
  };
}

export function organizerWins<T extends { revision: number }>(local: T, remote: T | null): T {
  if (!remote) {
    return local;
  }
  return local.revision >= remote.revision ? local : local;
}

export async function enqueueSessionMutation(input: {
  tournamentId: string;
  revision: number;
  payload: unknown;
  now?: number;
}): Promise<PendingMutation> {
  const now = input.now ?? Date.now();
  const current = (await listMutations()).find((item) => item.tournamentId === input.tournamentId);
  const mutation = coalesceMutation(current, {
    tournamentId: input.tournamentId,
    kind: 'session-upsert',
    revision: input.revision,
    updatedAt: now,
    payload: input.payload,
  });
  await putMutation(mutation);
  return mutation;
}

export async function pendingMutationCount(): Promise<number> {
  return (await listMutations()).length;
}

/**
 * The offline queue only ever holds local session snapshots (view and locale). The session itself is
 * already persisted in IndexedDB and localStorage, so there is no server endpoint to upload them to.
 * Once the device is online the queued snapshots are simply cleared, which also clears items that
 * older app versions left stuck after posting to the nonexistent /api/sync route.
 */
export async function flushPendingMutations(options: {
  online: boolean;
  now?: number;
  force?: boolean;
}): Promise<SyncFlushResult> {
  const pending = await listMutations();
  if (!options.online || pending.length === 0) {
    return { flushed: 0, remaining: pending.length, backend: 'available', retryScheduled: false };
  }
  await clearMutations();
  const remaining = await listMutations();
  return { flushed: pending.length - remaining.length, remaining: remaining.length, backend: 'available', retryScheduled: false };
}

