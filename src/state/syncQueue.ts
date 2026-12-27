import {
  deleteMutation,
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

export interface TournamentSnapshotMutationPayload {
  slug: string;
  fingerprint: string;
  snapshot: unknown;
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
      retryCount: 0,
      nextAttemptAt: next.updatedAt,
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
  const current = (await listMutations()).find(
    (item) => item.tournamentId === input.tournamentId && item.kind === 'session-upsert',
  );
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

export async function enqueueTournamentSnapshotMutation(input: {
  tournamentId: string;
  slug: string;
  revision: number;
  snapshot: unknown;
  fingerprint: string;
  now?: number;
}): Promise<PendingMutation> {
  const now = input.now ?? Date.now();
  const current = (await listMutations()).find(
    (item) => item.tournamentId === input.tournamentId && item.kind === 'tournament-snapshot',
  );
  const mutation = coalesceMutation(current, {
    tournamentId: input.tournamentId,
    kind: 'tournament-snapshot',
    revision: input.revision,
    updatedAt: now,
    payload: {
      slug: input.slug,
      fingerprint: input.fingerprint,
      snapshot: input.snapshot,
    } satisfies TournamentSnapshotMutationPayload,
  });
  await putMutation(mutation);
  return mutation;
}

export async function pendingMutationCount(): Promise<number> {
  return (await listMutations()).length;
}

function backoffDelayMs(retryCount: number): number {
  return Math.min(60_000, 2_000 * 2 ** Math.min(Math.max(0, retryCount - 1), 5));
}

/**
 * Flushes queued mutations when online.
 * - `tournament-snapshot` mutations are NEVER silently dropped: they are removed only after
 *   `publish` confirms server persistence. Failures stay queued with exponential backoff.
 * - `session-upsert` mutations hold local-only UI state (view/locale) and are cleared once online
 *   (or passed to `publish` when provided).
 */
export async function flushPendingMutations(options: {
  online: boolean;
  now?: number;
  force?: boolean;
  publish?: (mutation: PendingMutation) => Promise<boolean>;
}): Promise<SyncFlushResult> {
  const pending = await listMutations();
  if (!options.online || pending.length === 0) {
    return { flushed: 0, remaining: pending.length, backend: 'available', retryScheduled: false };
  }
  const now = options.now ?? Date.now();
  let flushed = 0;
  let retryScheduled = false;

  for (const mutation of pending) {
    if (mutation.kind === 'session-upsert') {
      await deleteMutation(mutation.id);
      flushed += 1;
      continue;
    }

    if (!options.publish) {
      retryScheduled = true;
      continue;
    }

    if (!options.force && mutation.nextAttemptAt > now) {
      retryScheduled = true;
      continue;
    }

    let ok = false;
    try {
      ok = await options.publish(mutation);
    } catch {
      ok = false;
    }

    if (ok) {
      await deleteMutation(mutation.id);
      flushed += 1;
    } else {
      const nextRetry = mutation.retryCount + 1;
      await putMutation({
        ...mutation,
        retryCount: nextRetry,
        nextAttemptAt: now + backoffDelayMs(nextRetry),
      });
      retryScheduled = true;
    }
  }

  const remaining = (await listMutations()).length;
  return { flushed, remaining, backend: 'available', retryScheduled };
}
