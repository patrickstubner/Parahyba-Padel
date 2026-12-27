import { useEffect, useRef, useState } from 'react';
import { migrateLocalStorageSession, persistOrganizerSession } from './organizerStore.ts';
import { flushPendingMutations, pendingMutationCount } from './syncQueue.ts';
import type { AppSession } from './storage.ts';

interface UseOfflineSyncOptions {
  enabled: boolean;
  session: AppSession;
  online: boolean;
  fallback: AppSession;
  onHydrate: (session: AppSession) => void;
}

export function useOfflineSync({ enabled, session, online, fallback, onHydrate }: UseOfflineSyncOptions): {
  pendingCount: number;
  syncNow: () => void;
} {
  const [pendingCount, setPendingCount] = useState(0);
  const hydratedRef = useRef(false);
  const skipPersistRef = useRef(false);
  const dirtyRef = useRef(false);
  const sessionRef = useRef(session);
  const onHydrateRef = useRef(onHydrate);
  const fallbackRef = useRef(fallback);
  const onlineRef = useRef(online);

  useEffect(() => {
    if (sessionRef.current !== session) {
      dirtyRef.current = true;
    }
    sessionRef.current = session;
    onHydrateRef.current = onHydrate;
    fallbackRef.current = fallback;
    onlineRef.current = online;
  }, [fallback, onHydrate, online, session]);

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
      setPendingCount(count);
      if (!online) {
        return;
      }
      const result = await flushPendingMutations({ online: true });
      if (!cancelled) {
        setPendingCount(result.remaining);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [enabled, online, session]);

  useEffect(() => {
    if (!enabled || !online) {
      return;
    }
    let cancelled = false;
    void flushPendingMutations({ online: true }).then((result) => {
      if (!cancelled) {
        setPendingCount(result.remaining);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [enabled, online]);

  function syncNow() {
    if (!enabled) {
      return;
    }
    void persistOrganizerSession(sessionRef.current, { enqueue: true })
      .then(() => flushPendingMutations({ online: true, force: true }))
      .then((result) => setPendingCount(result.remaining));
  }

  return { pendingCount, syncNow };
}
