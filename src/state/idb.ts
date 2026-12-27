import { areStorageWritesEnabled } from './storageGate.ts';

export const IDB_NAME = 'parahyba-padel';
export const IDB_VERSION = 2;
export const SESSION_STORE = 'session';
export const MUTATION_STORE = 'pendingMutations';
export const META_STORE = 'meta';
export const TOURNAMENT_STORE = 'tournaments';
export const SESSION_RECORD_KEY = 'current';
export const MIGRATION_META_KEY = 'localStorageMigrated';
export const BACKEND_META_KEY = 'syncBackend';

export interface PendingMutation {
  id: string;
  tournamentId: string;
  kind: 'session-upsert' | 'tournament-snapshot';
  revision: number;
  createdAt: number;
  updatedAt: number;
  retryCount: number;
  nextAttemptAt: number;
  payload: unknown;
}

interface MemoryDb {
  session: Map<string, unknown>;
  pendingMutations: Map<string, PendingMutation>;
  meta: Map<string, unknown>;
  tournaments: Map<string, unknown>;
}

const memoryDb: MemoryDb = {
  session: new Map(),
  pendingMutations: new Map(),
  meta: new Map(),
  tournaments: new Map(),
};

let opened: Promise<IDBDatabase | null> | null = null;
let idbDisabled = false;

function canUseIndexedDb(): boolean {
  try {
    return typeof indexedDB !== 'undefined' && indexedDB !== null && !idbDisabled;
  } catch {
    return false;
  }
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'));
  });
}

function openIndexedDb(): Promise<IDBDatabase | null> {
  if (!canUseIndexedDb()) {
    return Promise.resolve(null);
  }
  if (!opened) {
    opened = new Promise((resolve) => {
      let request: IDBOpenDBRequest;
      try {
        request = indexedDB.open(IDB_NAME, IDB_VERSION);
      } catch {
        idbDisabled = true;
        resolve(null);
        return;
      }
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(SESSION_STORE)) {
          db.createObjectStore(SESSION_STORE);
        }
        if (!db.objectStoreNames.contains(MUTATION_STORE)) {
          db.createObjectStore(MUTATION_STORE, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(META_STORE)) {
          db.createObjectStore(META_STORE);
        }
        if (!db.objectStoreNames.contains(TOURNAMENT_STORE)) {
          db.createObjectStore(TOURNAMENT_STORE);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        idbDisabled = true;
        resolve(null);
      };
      request.onblocked = () => {
        idbDisabled = true;
        resolve(null);
      };
    });
  }
  return opened;
}

async function withStore<T>(
  storeName: string,
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T> | Promise<T>,
): Promise<T | null> {
  const db = await openIndexedDb();
  if (!db) {
    return null;
  }
  try {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    const result = run(store);
    if (result instanceof Promise) {
      return await result;
    }
    return await requestToPromise(result);
  } catch {
    idbDisabled = true;
    opened = null;
    return null;
  }
}

export function resetIdbRuntimeForTests(): void {
  opened = null;
  idbDisabled = false;
  memoryDb.session.clear();
  memoryDb.pendingMutations.clear();
  memoryDb.meta.clear();
  memoryDb.tournaments.clear();
}

export async function idbAvailable(): Promise<boolean> {
  return (await openIndexedDb()) !== null;
}

export async function readSessionRecord(): Promise<unknown | null> {
  const stored = await withStore(SESSION_STORE, 'readonly', (store) => store.get(SESSION_RECORD_KEY));
  if (stored !== null && stored !== undefined) {
    return stored;
  }
  return memoryDb.session.get(SESSION_RECORD_KEY) ?? null;
}

export async function writeSessionRecord(value: unknown): Promise<void> {
  if (!areStorageWritesEnabled()) {
    return;
  }
  memoryDb.session.set(SESSION_RECORD_KEY, value);
  await withStore(SESSION_STORE, 'readwrite', (store) => store.put(value, SESSION_RECORD_KEY));
}

export async function readMeta(key: string): Promise<unknown | null> {
  const stored = await withStore(META_STORE, 'readonly', (store) => store.get(key));
  if (stored !== null && stored !== undefined) {
    return stored;
  }
  return memoryDb.meta.get(key) ?? null;
}

export async function writeMeta(key: string, value: unknown): Promise<void> {
  if (!areStorageWritesEnabled()) {
    return;
  }
  memoryDb.meta.set(key, value);
  await withStore(META_STORE, 'readwrite', (store) => store.put(value, key));
}

function isPendingMutation(value: unknown): value is PendingMutation {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const item = value as PendingMutation;
  return (
    typeof item.id === 'string' &&
    item.id.length > 0 &&
    typeof item.tournamentId === 'string' &&
    (item.kind === 'session-upsert' || item.kind === 'tournament-snapshot') &&
    typeof item.revision === 'number' &&
    typeof item.createdAt === 'number' &&
    typeof item.updatedAt === 'number' &&
    typeof item.retryCount === 'number' &&
    typeof item.nextAttemptAt === 'number'
  );
}

export async function listMutations(): Promise<PendingMutation[]> {
  const db = await openIndexedDb();
  if (db) {
    try {
      const tx = db.transaction(MUTATION_STORE, 'readonly');
      const rows = await requestToPromise(tx.objectStore(MUTATION_STORE).getAll());
      return rows.filter(isPendingMutation);
    } catch {
      idbDisabled = true;
      opened = null;
    }
  }
  return [...memoryDb.pendingMutations.values()];
}

export async function putMutation(mutation: PendingMutation): Promise<void> {
  if (!areStorageWritesEnabled()) {
    return;
  }
  memoryDb.pendingMutations.set(mutation.id, mutation);
  await withStore(MUTATION_STORE, 'readwrite', (store) => store.put(mutation));
}

export async function deleteMutation(id: string): Promise<void> {
  if (!areStorageWritesEnabled()) {
    return;
  }
  memoryDb.pendingMutations.delete(id);
  await withStore(MUTATION_STORE, 'readwrite', (store) => store.delete(id));
}

export async function readTournamentRecord(id: string): Promise<unknown | null> {
  const stored = await withStore(TOURNAMENT_STORE, 'readonly', (store) => store.get(id));
  if (stored !== null && stored !== undefined) {
    return stored;
  }
  return memoryDb.tournaments.get(id) ?? null;
}

export async function listTournamentRecords(): Promise<unknown[]> {
  const db = await openIndexedDb();
  if (db) {
    try {
      const tx = db.transaction(TOURNAMENT_STORE, 'readonly');
      return await requestToPromise(tx.objectStore(TOURNAMENT_STORE).getAll());
    } catch {
      idbDisabled = true;
      opened = null;
    }
  }
  return [...memoryDb.tournaments.values()];
}

export async function writeTournamentRecord(id: string, value: unknown): Promise<void> {
  if (!areStorageWritesEnabled()) {
    return;
  }
  memoryDb.tournaments.set(id, value);
  await withStore(TOURNAMENT_STORE, 'readwrite', (store) => store.put(value, id));
}

export async function deleteTournamentRecord(id: string): Promise<void> {
  if (!areStorageWritesEnabled()) {
    return;
  }
  memoryDb.tournaments.delete(id);
  await withStore(TOURNAMENT_STORE, 'readwrite', (store) => store.delete(id));
}

export async function clearMutations(): Promise<void> {
  if (!areStorageWritesEnabled()) {
    return;
  }
  memoryDb.pendingMutations.clear();
  const db = await openIndexedDb();
  if (!db) {
    return;
  }
  try {
    const tx = db.transaction(MUTATION_STORE, 'readwrite');
    await requestToPromise(tx.objectStore(MUTATION_STORE).clear());
  } catch {
    idbDisabled = true;
    opened = null;
  }
}
