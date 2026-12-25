import { useEffect, useRef, useState } from 'react';
import { fetchTournamentSnapshot, TOURNAMENT_REFRESH_MS } from '../lib/etagRefresh.ts';
import { storedTournamentFromPublic } from '../lib/publicTournament.ts';
import { loadSession, SESSION_KEY, type AppSession, type StoredTournament } from './storage.ts';

interface UseTournamentRefreshOptions {
  enabled: boolean;
  slug: string | null;
  localTournament: StoredTournament | null;
  fallbackSession: AppSession;
  onRemoteTournament: (tournament: StoredTournament) => void;
  onLocalSession: (session: AppSession) => void;
}

export function useTournamentRefresh({
  enabled,
  slug,
  fallbackSession,
  onRemoteTournament,
  onLocalSession,
}: UseTournamentRefreshOptions): { countdown: number; autoRefresh: boolean; setAutoRefresh: (value: boolean | ((current: boolean) => boolean)) => void } {
  const [countdown, setCountdown] = useState(15);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const etagRef = useRef<string | null>(null);
  const inFlightRef = useRef(false);
  const onRemoteRef = useRef(onRemoteTournament);
  const onLocalRef = useRef(onLocalSession);
  const fallbackRef = useRef(fallbackSession);

  useEffect(() => {
    onRemoteRef.current = onRemoteTournament;
    onLocalRef.current = onLocalSession;
    fallbackRef.current = fallbackSession;
  }, [fallbackSession, onLocalSession, onRemoteTournament]);

  useEffect(() => {
    if (!enabled || !autoRefresh) {
      return;
    }
    const timer = window.setInterval(() => {
      setCountdown((current) => (current <= 1 ? 15 : current - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [autoRefresh, enabled]);

  useEffect(() => {
    if (!enabled || !slug) {
      return;
    }

    let cancelled = false;
    etagRef.current = null;
    inFlightRef.current = false;

    const applyLocal = () => {
      const session = loadSession(fallbackRef.current);
      onLocalRef.current(session);
    };

    const poll = async () => {
      if (cancelled || inFlightRef.current) {
        return;
      }
      inFlightRef.current = true;
      try {
        const result = await fetchTournamentSnapshot(slug, etagRef.current);
        if (cancelled) {
          return;
        }
        if (result.kind === 'updated') {
          etagRef.current = result.etag;
          onRemoteRef.current(storedTournamentFromPublic(result.payload));
          return;
        }
        if (result.kind === 'not-modified') {
          if (result.etag) {
            etagRef.current = result.etag;
          }
          return;
        }
        applyLocal();
      } finally {
        inFlightRef.current = false;
      }
    };

    void poll();

    const refreshTimer = window.setInterval(() => {
      if (!autoRefresh) {
        return;
      }
      setCountdown(15);
      void poll();
    }, TOURNAMENT_REFRESH_MS);

    const onStorage = (event: StorageEvent) => {
      if (event.key === SESSION_KEY || event.key === null) {
        applyLocal();
      }
    };
    window.addEventListener('storage', onStorage);

    return () => {
      cancelled = true;
      window.clearInterval(refreshTimer);
      window.removeEventListener('storage', onStorage);
    };
  }, [autoRefresh, enabled, slug]);

  return { countdown, autoRefresh, setAutoRefresh };
}
