import { afterEach, beforeEach, describe, expect, it } from '@rstest/core';
import { emptyDraft } from '../../src/state/templates.ts';
import { resetIdbRuntimeForTests } from '../../src/state/idb.ts';
import { migrateLocalStorageSession, persistOrganizerSession } from '../../src/state/organizerStore.ts';
import {
  backoffMs,
  coalesceMutation,
  enqueueSessionMutation,
  flushPendingMutations,
  organizerWins,
  pendingMutationCount,
  SYNC_PATH,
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

  it('replays queued items on reconnect and clears them after a successful sync', async () => {
    await enqueueSessionMutation({ tournamentId: 't1', revision: 4, payload: { ok: true }, now: 10 });
    const calls: string[] = [];
    const result = await flushPendingMutations({
      online: true,
      now: 20,
      fetchImpl: async (input) => {
        calls.push(String(input));
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      },
    });
    expect(calls).toEqual([SYNC_PATH]);
    expect(result.flushed).toBe(1);
    expect(result.remaining).toBe(0);
  });

  it('backs off after transient failures and stops retrying unconfigured endpoints', async () => {
    await enqueueSessionMutation({ tournamentId: 't1', revision: 1, payload: {}, now: 1 });
    const failed = await flushPendingMutations({
      online: true,
      now: 1,
      fetchImpl: async () => new Response('nope', { status: 503 }),
    });
    expect(failed.remaining).toBe(1);
    expect(failed.retryScheduled).toBe(true);
    expect(backoffMs(1)).toBeGreaterThan(backoffMs(0));

    resetIdbRuntimeForTests();
    uninstallFakeIndexedDb();
    installFakeIndexedDb();
    await enqueueSessionMutation({ tournamentId: 't1', revision: 1, payload: {}, now: 1 });
    let hits = 0;
    const missing = await flushPendingMutations({
      online: true,
      now: 1,
      fetchImpl: async () => {
        hits += 1;
        return new Response('missing', { status: 404 });
      },
    });
    expect(missing.backend).toBe('unconfigured');
    expect(missing.retryScheduled).toBe(false);
    const again = await flushPendingMutations({
      online: true,
      now: 50_000,
      fetchImpl: async () => {
        hits += 1;
        return new Response('missing', { status: 404 });
      },
    });
    expect(again.backend).toBe('unconfigured');
    expect(hits).toBe(1);
  });

  it('keeps local organizer state on revision conflicts', () => {
    expect(organizerWins({ revision: 2, title: 'local' }, { revision: 9, title: 'remote' })).toEqual({
      revision: 2,
      title: 'local',
    });
  });
});
