import { afterEach, beforeEach, describe, expect, it, rs } from '@rstest/core';
import { emptyDraft } from '../../src/state/templates.ts';
import { BACKEND_META_KEY, resetIdbRuntimeForTests, writeMeta } from '../../src/state/idb.ts';
import { migrateLocalStorageSession, persistOrganizerSession } from '../../src/state/organizerStore.ts';
import {
  coalesceMutation,
  enqueueSessionMutation,
  flushPendingMutations,
  organizerWins,
  pendingMutationCount,
} from '../../src/state/syncQueue.ts';
import { SESSION_KEY, type AppSession } from '../../src/state/storage.ts';
import { setStorageWritesEnabled } from '../../src/state/storageGate.ts';
import { installFakeIndexedDb, uninstallFakeIndexedDb } from '../helpers/fakeIndexedDb.ts';

function fallbackSession(): AppSession {
  return {
    version: 1,
    locale: 'pt-BR',
    view: 'setup',
    draft: emptyDraft('2026-12-25'),
    tournament: null,
    pendingScores: {},
  };
}

describe('IndexedDB persistence and offline sync queue', () => {
  beforeEach(() => {
    setStorageWritesEnabled(true);
    resetIdbRuntimeForTests();
    window.localStorage.clear();
    installFakeIndexedDb();
  });

  afterEach(() => {
    uninstallFakeIndexedDb();
    resetIdbRuntimeForTests();
    setStorageWritesEnabled(true);
  });

  it('migrates organizer localStorage state into IndexedDB on first load', async () => {
    const fallback = fallbackSession();
    const stored = { ...fallback, draft: { ...fallback.draft, title: 'Migrated Open' } };
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(stored));
    const loaded = await migrateLocalStorageSession(fallback);
    expect(loaded.draft.title).toBe('Migrated Open');
    window.localStorage.removeItem(SESSION_KEY);
    const again = await migrateLocalStorageSession(fallback);
    expect(again.draft.title).toBe('Migrated Open');
  });

  it('falls back to memory and localStorage when IndexedDB is unavailable', async () => {
    uninstallFakeIndexedDb();
    resetIdbRuntimeForTests();
    const fallback = fallbackSession();
    const session = { ...fallback, draft: { ...fallback.draft, title: 'Private Mode' } };
    await persistOrganizerSession(session, { enqueue: true, online: false });
    expect(window.localStorage.getItem(SESSION_KEY)).toContain('Private Mode');
    expect(await pendingMutationCount()).toBe(1);
  });

  it('coalesces queued mutations for the same tournament and keeps unique operation IDs', async () => {
    const first = await enqueueSessionMutation({
      tournamentId: 't1',
      revision: 1,
      payload: { score: 1 },
      now: 1000,
    });
    const second = await enqueueSessionMutation({
      tournamentId: 't1',
      revision: 2,
      payload: { score: 2 },
      now: 2000,
    });
    expect(second.id).toBe(first.id);
    expect(second.revision).toBe(2);
    expect(second.createdAt).toBe(1000);
    expect(second.updatedAt).toBe(2000);
    expect(await pendingMutationCount()).toBe(1);
    const coalesced = coalesceMutation(first, {
      tournamentId: 't1',
      kind: 'session-upsert',
      revision: 3,
      updatedAt: 3000,
      payload: { score: 3 },
    });
    expect(coalesced.id).toBe(first.id);
  });

  it('clears queued local session snapshots once online without calling /api/sync', async () => {
    await enqueueSessionMutation({ tournamentId: 't1', revision: 4, payload: { ok: true }, now: 10 });
    await enqueueSessionMutation({ tournamentId: 'draft', revision: 1, payload: { view: 'setup' }, now: 11 });
    const fetchSpy = rs.spyOn(globalThis, 'fetch');
    const result = await flushPendingMutations({ online: true, now: 20 });
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
    expect(result.flushed).toBe(2);
    expect(result.remaining).toBe(0);
    expect(await pendingMutationCount()).toBe(0);
  });

  it('keeps queued items while offline and clears stuck items from older versions when back online', async () => {
    await enqueueSessionMutation({ tournamentId: 't1', revision: 1, payload: {}, now: 1 });
    await enqueueSessionMutation({ tournamentId: 'draft', revision: 1, payload: {}, now: 2 });
    const offline = await flushPendingMutations({ online: false, now: 3 });
    expect(offline.flushed).toBe(0);
    expect(offline.remaining).toBe(2);

    // Simulate items left behind by the old queue that posted to the missing /api/sync route.
    await writeMeta(BACKEND_META_KEY, 'unconfigured');
    const online = await flushPendingMutations({ online: true, now: 4 });
    expect(online.remaining).toBe(0);
    expect(online.retryScheduled).toBe(false);
    expect(await pendingMutationCount()).toBe(0);
  });

  it('keeps local organizer state on revision conflicts', () => {
    expect(organizerWins({ revision: 2, title: 'local' }, { revision: 9, title: 'remote' })).toEqual({
      revision: 2,
      title: 'local',
    });
  });
});
