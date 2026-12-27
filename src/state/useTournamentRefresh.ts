import { useEffect, useRef, useState } from 'react';
import { fetchTournamentSnapshot } from '../lib/etagRefresh.ts';
import {
  LIVE_SYNC_PING_MS,
  LIVE_SYNC_POLL_MS,
  liveSyncSocketUrl,
  parseLiveSyncMessage,
  reconnectDelayMs,
  type LiveSyncStatus,
} from '../lib/liveSync.ts';
import { storedTournamentFromPublic, type PublicTournamentPayload } from '../lib/publicTournament.ts';
import { loadSession, SESSION_KEY, type AppSession, type StoredTournament } from './storage.ts';

interface UseTournamentRefreshOptions {
  enabled: boolean;
  slug: string | null;
  localTournament: StoredTournament | null;
  fallbackSession: AppSession;
  publicReadOnly?: boolean;
  /** Secret view key for a private test tournament spectator/TV link. */
  testKey?: string | null;
  onRemoteTournament: (tournament: StoredTournament) => void;
  onLocalSession: (session: AppSession) => void;
}

export function useTournamentRefresh({
  enabled,
  slug,
  fallbackSession,
  publicReadOnly = false,
  testKey = null,
  onRemoteTournament,
  onLocalSession,
}: UseTournamentRefreshOptions): { liveSyncStatus: LiveSyncStatus } {
  const [liveSyncStatus, setLiveSyncStatus] = useState<LiveSyncStatus>('idle');
  const etagRef = useRef<string | null>(null);
  const lastVersionRef = useRef(0);
  const pendingVersionRef = useRef(0);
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
    if (!enabled || !slug) {
      return;
    }

    let cancelled = false;
    let socket: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let pollTimer: number | null = null;
    let pingTimer: number | null = null;
    let attempt = 0;
    let opened = false;
    etagRef.current = null;
    lastVersionRef.current = 0;
    pendingVersionRef.current = 0;
    inFlightRef.current = false;

    const applyLocal = () => {
      if (publicReadOnly) {
        return;
      }
      const session = loadSession(fallbackRef.current);
      onLocalRef.current(session);
    };

    const applySnapshot = (payload: PublicTournamentPayload, etag: string, source: 'http' | 'ws' = 'http') => {
      if (payload.version < lastVersionRef.current) {
        return;
      }
      // A WebSocket update that repeats the version already applied never replaces it.
      // Every published change bumps the tournament version, so an equal-version socket
      // snapshot can only be a replay of the cached Durable Object state, which may predate
      // a server-side representation change (for example the group setup order). The HTTP
      // snapshot is read fresh from D1 and stays authoritative for that version, while a
      // socket snapshot may still fill in a version that HTTP has not delivered yet.
      if (source === 'ws' && payload.version === lastVersionRef.current) {
        return;
      }
      lastVersionRef.current = payload.version;
      etagRef.current = etag;
      onRemoteRef.current(storedTournamentFromPublic(payload));
    };

    const poll = async () => {
      if (cancelled || inFlightRef.current) {
        return;
      }
      inFlightRef.current = true;
      try {
        const result = await fetchTournamentSnapshot(slug, etagRef.current, fetch, testKey);
        if (cancelled) {
          return;
        }
        if (result.kind === 'updated') {
          applySnapshot(result.payload, result.etag);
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
        if (!cancelled && pendingVersionRef.current > lastVersionRef.current) {
          pendingVersionRef.current = 0;
          void poll();
        }
      }
    };

    const stopPolling = () => {
      if (pollTimer !== null) {
        window.clearInterval(pollTimer);
        pollTimer = null;
      }
    };

    const startPolling = (status: LiveSyncStatus = 'polling') => {
      if (cancelled) {
        return;
      }
      setLiveSyncStatus(status);
      if (pollTimer !== null) {
        return;
      }
      void poll();
      pollTimer = window.setInterval(() => {
        void poll();
      }, LIVE_SYNC_POLL_MS);
    };

    const stopPing = () => {
      if (pingTimer !== null) {
        window.clearInterval(pingTimer);
        pingTimer = null;
      }
    };

    const closeSocket = () => {
      stopPing();
      if (!socket) {
        return;
      }
      const current = socket;
      socket = null;
      current.onopen = null;
      current.onmessage = null;
      current.onerror = null;
      current.onclose = null;
      try {
        current.close();
      } catch {
        // Ignore close failures on a half-open socket.
      }
    };

    const scheduleReconnect = () => {
      if (cancelled || reconnectTimer !== null) {
        return;
      }
      startPolling(opened ? 'reconnecting' : 'polling');
      const delay = reconnectDelayMs(attempt);
      attempt += 1;
      reconnectTimer = window.setTimeout(() => {
        reconnectTimer = null;
        connect();
      }, delay);
    };

    const connect = () => {
      if (cancelled) {
        return;
      }
      const url = typeof window === 'undefined' ? null : liveSyncSocketUrl(slug, window.location, testKey);
      if (!url || typeof WebSocket === 'undefined') {
        startPolling();
        return;
      }
      closeSocket();
      try {
        socket = new WebSocket(url);
      } catch {
        socket = null;
        scheduleReconnect();
        return;
      }
      socket.onopen = () => {
        if (cancelled) {
          return;
        }
        opened = true;
        attempt = 0;
        stopPolling();
        setLiveSyncStatus('live');
        stopPing();
        pingTimer = window.setInterval(() => {
          try {
            socket?.send('ping');
          } catch {
            // The close handler will reconnect.
          }
        }, LIVE_SYNC_PING_MS);
      };
      socket.onmessage = (event) => {
        if (cancelled) {
          return;
        }
        const update = parseLiveSyncMessage(event.data, slug);
        if (!update) {
          return;
        }
        if (!update.snapshot) {
          if (update.version > lastVersionRef.current) {
            pendingVersionRef.current = Math.max(pendingVersionRef.current, update.version);
            void poll();
          }
          return;
        }
        applySnapshot(update.snapshot, `"${update.version}"`, 'ws');
      };
      socket.onerror = () => {
        // Fail quietly; onclose starts fallback polling and jittered reconnect.
      };
      socket.onclose = () => {
        if (cancelled) {
          return;
        }
        stopPing();
        socket = null;
        scheduleReconnect();
      };
    };

    void poll();
    connect();

    const onStorage = (event: StorageEvent) => {
      if (publicReadOnly) {
        return;
      }
      if (event.key === SESSION_KEY || event.key === null) {
        applyLocal();
      }
    };
    window.addEventListener('storage', onStorage);

    return () => {
      cancelled = true;
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
      }
      stopPolling();
      closeSocket();
      window.removeEventListener('storage', onStorage);
    };
  }, [enabled, publicReadOnly, slug, testKey]);

  return { liveSyncStatus: enabled && slug ? liveSyncStatus : 'idle' };
}
