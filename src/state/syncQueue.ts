import {
  BACKEND_META_KEY,
  deleteMutation,
  listMutations,
  putMutation,
  readMeta,
  writeMeta,
  type PendingMutation,
} from './idb.ts';

export const SYNC_PATH = '/api/sync';
export const MAX_SYNC_RETRIES = 6;
export const BASE_BACKOFF_MS = 500;
export const MAX_BACKOFF_MS = 30_000;

export type SyncBackendState = 'unknown' | 'available' | 'unconfigured';

export interface SyncFlushResult {
  flushed: number;
  remaining: number;
  backend: SyncBackendState;
  retryScheduled: boolean;
}

export function backoffMs(retryCount: number): number {
  const exp = Math.max(0, Math.min(retryCount, 10));
  return Math.min(MAX_BACKOFF_MS, BASE_BACKOFF_MS * 2 ** exp);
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

async function readBackendState(): Promise<SyncBackendState> {
  const value = await readMeta(BACKEND_META_KEY);
  return value === 'available' || value === 'unconfigured' ? value : 'unknown';
}

async function writeBackendState(state: SyncBackendState): Promise<void> {
  await writeMeta(BACKEND_META_KEY, state);
}

function isUnconfiguredStatus(status: number): boolean {
  return status === 404 || status === 405 || status === 501;
}

export async function flushPendingMutations(options: {
  online: boolean;
  fetchImpl?: typeof fetch;
  now?: number;
  force?: boolean;
}): Promise<SyncFlushResult> {
  const now = options.now ?? Date.now();
  const pending = await listMutations();
  const backend = await readBackendState();
  if (!options.online) {
    return { flushed: 0, remaining: pending.length, backend, retryScheduled: false };
  }
  if (backend === 'unconfigured' && !options.force) {
    return { flushed: 0, remaining: pending.length, backend, retryScheduled: false };
  }
  if (pending.length === 0) {
    return { flushed: 0, remaining: 0, backend, retryScheduled: false };
  }

  const due = pending.filter((item) => options.force || item.nextAttemptAt <= now);
  if (due.length === 0) {
    return { flushed: 0, remaining: pending.length, backend, retryScheduled: true };
  }

  const fetchImpl = options.fetchImpl ?? fetch;
  let response: Response;
  try {
    response = await fetchImpl(SYNC_PATH, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        mutations: due.map((item) => ({
          id: item.id,
          tournamentId: item.tournamentId,
          kind: item.kind,
          revision: item.revision,
          updatedAt: item.updatedAt,
          payload: item.payload,
        })),
      }),
    });
  } catch {
    await markRetry(due, now);
    return { flushed: 0, remaining: pending.length, backend, retryScheduled: true };
  }

  if (isUnconfiguredStatus(response.status)) {
    await writeBackendState('unconfigured');
    return { flushed: 0, remaining: pending.length, backend: 'unconfigured', retryScheduled: false };
  }

  if (response.status === 409) {
    for (const item of due) {
      await deleteMutation(item.id);
    }
    await writeBackendState('available');
    const remaining = await listMutations();
    return { flushed: due.length, remaining: remaining.length, backend: 'available', retryScheduled: false };
  }

  if (!response.ok) {
    const exhausted = due.every((item) => item.retryCount + 1 >= MAX_SYNC_RETRIES);
    if (exhausted) {
      return { flushed: 0, remaining: pending.length, backend, retryScheduled: false };
    }
    await markRetry(due, now);
    return { flushed: 0, remaining: pending.length, backend, retryScheduled: true };
  }

  for (const item of due) {
    await deleteMutation(item.id);
  }
  await writeBackendState('available');
  const remaining = await listMutations();
  return { flushed: due.length, remaining: remaining.length, backend: 'available', retryScheduled: false };
}

async function markRetry(items: PendingMutation[], now: number): Promise<void> {
  for (const item of items) {
    const retryCount = item.retryCount + 1;
    if (retryCount >= MAX_SYNC_RETRIES) {
      await putMutation({ ...item, retryCount, nextAttemptAt: now + MAX_BACKOFF_MS });
      continue;
    }
    await putMutation({
      ...item,
      retryCount,
      nextAttemptAt: now + backoffMs(retryCount),
    });
  }
}

export async function resetUnconfiguredBackend(): Promise<void> {
  const state = await readBackendState();
  if (state === 'unconfigured') {
    await writeBackendState('unknown');
  }
}
