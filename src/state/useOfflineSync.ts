import { useCallback, useEffect, useRef, useState } from 'react';
import {
  buildTournamentSnapshot,
  publishTournamentSnapshot,
  tournamentSnapshotFingerprint,
  type PublishSnapshotResult,
  type TournamentSnapshotPayload,
} from '../lib/tournamentApi.ts';
import { readMeta, writeMeta, type PendingMutation } from './idb.ts';
import { migrateLocalStorageSession, persistOrganizerSession } from './organizerStore.ts';
import {
  enqueueTournamentSnapshotMutation,
  flushPendingMutations,
  pendingMutationCount,
  type TournamentSnapshotMutationPayload,
} from './syncQueue.ts';
import type { AppSession } from './storage.ts';

const SYNC_RETRY_INTERVAL_MS = 10_000;

function syncedMetaKey(slug: string): string {
  return `lastSyncedSnapshot:${slug}`;
}

function isSnapshotPayload(value: unknown): value is TournamentSnapshotMutationPayload {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return typeof record.slug === 'string' && typeof record.fingerprint === 'string' && typeof record.snapshot === 'object' && record.snapshot !== null;
}

interface UseOfflineSyncOptions {
  enabled: boolean;
  session: AppSession;
  online: boolean;
  fallback: AppSession;
  onHydrate: (session: AppSession) => void;
  canPublishRemote?: boolean;
  publishSnapshot?: (slug: string, snapshot: TournamentSnapshotPayload) => Promise<PublishSnapshotResult>;
  onPrivateViewKey?: (slug: string, key: string) => void;
}

export function useOfflineSync({
  enabled,
  session,
  online,
  fallback,
  onHydrate,
  canPublishRemote = false,
  publishSnapshot = publishTournamentSnapshot,
  onPrivateViewKey,
}: UseOfflineSyncOptions): {
  pendingCount: number;
  syncNow: () => void;
  syncedSlugs: ReadonlySet<string>;
} {
  const [pendingCount, setPendingCount] = useState(0);
  const [syncedSlugs, setSyncedSlugs] = useState<ReadonlySet<string>>(() => new Set());
  const hydratedRef = useRef(false);
  const skipPersistRef = useRef(false);
  const dirtyRef = useRef(false);
  const sessionRef = useRef(session);
  const onHydrateRef = useRef(onHydrate);
  const fallbackRef = useRef(fallback);
  const onlineRef = useRef(online);
  const canPublishRef = useRef(canPublishRemote);
  const publishSnapshotRef = useRef(publishSnapshot);
  const onPrivateViewKeyRef = useRef(onPrivateViewKey);
  const confirmedFingerprintsRef = useRef<Map<string, string>>(new Map());
  const flushingRef = useRef(false);

  const markSlugSynced = useCallback((slug: string) => {
    setSyncedSlugs((current) => {
      if (current.has(slug)) {
        return current;
      }
      const next = new Set(current);
      next.add(slug);
      return next;
    });
  }, []);

  useEffect(() => {
    if (sessionRef.current !== session) {
      dirtyRef.current = true;
    }
    sessionRef.current = session;
    onHydrateRef.current = onHydrate;
    fallbackRef.current = fallback;
    onlineRef.current = online;
    canPublishRef.current = canPublishRemote;
    publishSnapshotRef.current = publishSnapshot;
    onPrivateViewKeyRef.current = onPrivateViewKey;
  }, [canPublishRemote, fallback, onHydrate, onPrivateViewKey, online, publishSnapshot, session]);

  const publishMutation = useCallback(async (mutation: PendingMutation): Promise<boolean> => {
    if (!canPublishRef.current || mutation.kind !== 'tournament-snapshot' || !isSnapshotPayload(mutation.payload)) {
      return false;
    }
    const { slug, fingerprint, snapshot } = mutation.payload;
    const result = await publishSnapshotRef.current(slug, snapshot as TournamentSnapshotPayload);
    if (!result.ok) {
      return false;
    }
    confirmedFingerprintsRef.current.set(slug, fingerprint);
    await writeMeta(syncedMetaKey(slug), fingerprint);
    markSlugSynced(slug);
    if (result.privateViewKey) {
      onPrivateViewKeyRef.current?.(slug, result.privateViewKey);
    }
    return true;
  }, [markSlugSynced]);

  const runFlush = useCallback(
    async (force = false): Promise<number> => {
      if (flushingRef.current) {
        return pendingMutationCount();
      }
      flushingRef.current = true;
      try {
        const result = await flushPendingMutations({
          online: onlineRef.current,
          force,
          publish: canPublishRef.current ? publishMutation : undefined,
        });
        return result.remaining;
      } finally {
        flushingRef.current = false;
      }
    },
    [publishMutation],
  );

  const enqueueCurrentTournamentIfNeeded = useCallback(async (currentSession: AppSession, force = false): Promise<boolean> => {
    if (!canPublishRef.current || !currentSession.tournament) {
      return false;
    }
    const tournament = currentSession.tournament;
    const snapshot = buildTournamentSnapshot(tournament);
    const fingerprint = tournamentSnapshotFingerprint(snapshot);
    let confirmed = confirmedFingerprintsRef.current.get(tournament.slug);
    if (confirmed === undefined) {
      const stored = await readMeta(syncedMetaKey(tournament.slug));
      if (typeof stored === 'string') {
        confirmed = stored;
        confirmedFingerprintsRef.current.set(tournament.slug, stored);
        markSlugSynced(tournament.slug);
      }
    }
    if (!force && confirmed === fingerprint) {
      return false;
    }
    await enqueueTournamentSnapshotMutation({
      tournamentId: tournament.id,
      slug: tournament.slug,
      revision: tournament.version ?? 1,
      snapshot,
      fingerprint,
    });
    return true;
  }, [markSlugSynced]);

  useEffect(() => {
    const slug = session.tournament?.slug;
    if (!enabled || !slug) {
      return;
    }
    let cancelled = false;
    void readMeta(syncedMetaKey(slug)).then((stored) => {
      if (!cancelled && typeof stored === 'string' && stored.length > 0) {
        confirmedFingerprintsRef.current.set(slug, stored);
        markSlugSynced(slug);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [enabled, session.tournament?.slug, markSlugSynced]);

  useEffect(() => {
    if (!enabled) {
      hydratedRef.current = false;
      dirtyRef.current = false;
      return;
    }
    let cancelled = false;
    dirtyRef.current = false;
    void migrateLocalStorageSession(fallbackRef.current).then(async (loaded) => {
      if (cancelled) {
        return;
      }
      hydratedRef.current = true;
      if (dirtyRef.current) {
        // The session changed while IndexedDB was loading; the persist effect skipped it
        // because hydration had not finished yet, so persist the latest session now.
        void persistOrganizerSession(sessionRef.current, { enqueue: true, online: onlineRef.current }).then((count) => {
          if (!cancelled) {
            setPendingCount(count);
          }
        });
      } else {
        // Only skip the follow-up persist when hydration actually replaces the session;
        // otherwise React bails out, no render follows, and the flag would swallow the first real change.
        skipPersistRef.current = loaded !== sessionRef.current;
        onHydrateRef.current(loaded);
      }
      setPendingCount(await pendingMutationCount());
    });
    return () => {
      cancelled = true;
    };
  }, [enabled]);

  useEffect(() => {
    if (!enabled || !hydratedRef.current) {
      return;
    }
    if (skipPersistRef.current) {
      skipPersistRef.current = false;
      return;
    }
    let cancelled = false;
    void persistOrganizerSession(session, { enqueue: true, online }).then(async (count) => {
      if (cancelled) {
        return;
      }
      await enqueueCurrentTournamentIfNeeded(session);
      const afterEnqueue = await pendingMutationCount();
      if (!cancelled) {
        setPendingCount(Math.max(count, afterEnqueue));
      }
      if (!online) {
        return;
      }
      const remaining = await runFlush(false);
      if (!cancelled) {
        setPendingCount(remaining);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [enabled, online, session, enqueueCurrentTournamentIfNeeded, runFlush]);

  // Auto-sync already-running local tournaments as soon as organizer auth is confirmed,
  // and flush any queued snapshots when returning online.
  useEffect(() => {
    if (!enabled) {
      return;
    }
    let cancelled = false;
    void enqueueCurrentTournamentIfNeeded(sessionRef.current).then(async () => {
      if (cancelled) {
        return;
      }
      const queued = await pendingMutationCount();
      if (!cancelled) {
        setPendingCount(queued);
      }
      if (!online) {
        return;
      }
      const remaining = await runFlush(false);
      if (!cancelled) {
        setPendingCount(remaining);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [enabled, online, canPublishRemote, session.tournament, enqueueCurrentTournamentIfNeeded, runFlush]);

  // Periodic retry while online with unconfirmed mutations.
  useEffect(() => {
    if (!enabled || !online || !canPublishRemote || pendingCount === 0) {
      return;
    }
    let cancelled = false;
    const timer = window.setInterval(() => {
      void runFlush(false).then((remaining) => {
        if (!cancelled) {
          setPendingCount(remaining);
        }
      });
    }, SYNC_RETRY_INTERVAL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [enabled, online, canPublishRemote, pendingCount, runFlush]);

  function syncNow() {
    if (!enabled) {
      return;
    }
    void persistOrganizerSession(sessionRef.current, { enqueue: true })
      .then(() => enqueueCurrentTournamentIfNeeded(sessionRef.current, true))
      .then(() => runFlush(true))
      .then((remaining) => setPendingCount(remaining));
  }

  return { pendingCount, syncNow, syncedSlugs };
}
