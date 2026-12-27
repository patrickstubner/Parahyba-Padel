import { afterEach, beforeEach, describe, expect, it, rs } from '@rstest/core';
import {
  coalesceMutation,
  enqueueSessionMutation,
  enqueueTournamentSnapshotMutation,
  flushPendingMutations,
  organizerWins,
  pendingMutationCount,
} from '../../src/state/syncQueue.ts';
import { BACKEND_META_KEY, clearMutations, resetIdbRuntimeForTests, writeMeta } from '../../src/state/idb.ts';
import { installFakeIndexedDb, uninstallFakeIndexedDb } from '../helpers/fakeIndexedDb.ts';

describe('offline sync queue', () => {
  beforeEach(async () => {
    installFakeIndexedDb();
    await clearMutations();
  });

  afterEach(async () => {
    await clearMutations();
    resetIdbRuntimeForTests();
    uninstallFakeIndexedDb();
  });

  it('coalesces repeated mutations for the same tournament', async () => {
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

  it('clears local-only session-upsert items when online without calling /api/sync', async () => {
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

  it('never drops tournament-snapshot mutations until publish confirms success, and retries after backoff', async () => {
    await enqueueTournamentSnapshotMutation({
      tournamentId: 't1',
      slug: 't1',
      revision: 1,
      snapshot: { title: 'Parahyba Mexicano', status: 'live' },
      fingerprint: 'fp-1',
      now: 1000,
    });

    // Without a publish handler, snapshot stays queued.
    const noHandler = await flushPendingMutations({ online: true, now: 1000 });
    expect(noHandler.flushed).toBe(0);
    expect(noHandler.remaining).toBe(1);
    expect(noHandler.retryScheduled).toBe(true);

    // Failed publish keeps the snapshot queued with backoff.
    const failed = await flushPendingMutations({
      online: true,
      now: 1000,
      publish: async () => false,
    });
    expect(failed.flushed).toBe(0);
    expect(failed.remaining).toBe(1);
    expect(failed.retryScheduled).toBe(true);

    // Before backoff window elapses, non-forced flush skips without calling publish.
    const publishSpy = rs.fn(async () => true);
    const skipped = await flushPendingMutations({ online: true, now: 1500, publish: publishSpy });
    expect(publishSpy).not.toHaveBeenCalled();
    expect(skipped.remaining).toBe(1);

    // Forced flush (or after backoff) succeeds and removes the mutation.
    const succeeded = await flushPendingMutations({ online: true, now: 1500, force: true, publish: publishSpy });
    expect(publishSpy).toHaveBeenCalledTimes(1);
    expect(succeeded.flushed).toBe(1);
    expect(succeeded.remaining).toBe(0);
    expect(await pendingMutationCount()).toBe(0);
  });

  it('keeps queued items while offline and clears legacy session-upsert items when back online', async () => {
    await enqueueSessionMutation({ tournamentId: 't1', revision: 1, payload: {}, now: 1 });
    await enqueueSessionMutation({ tournamentId: 'draft', revision: 1, payload: {}, now: 2 });
    const offline = await flushPendingMutations({ online: false, now: 3 });
    expect(offline.flushed).toBe(0);
    expect(offline.remaining).toBe(2);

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
