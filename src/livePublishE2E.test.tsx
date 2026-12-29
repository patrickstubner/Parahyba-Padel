import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, rs } from '@rstest/core';
import { App } from './App.tsx';
import { COPY } from './i18n.ts';
import { createTournament, generateRound } from './engine/index.ts';
import { SESSION_KEY, type AppSession, type StoredTournament } from './state/storage.ts';
import { setStorageWritesEnabled } from './state/storageGate.ts';
import { resetIdbRuntimeForTests } from './state/idb.ts';
import { emptyDraft } from './state/templates.ts';
import { installFakeIndexedDb, uninstallFakeIndexedDb } from '../tests/helpers/fakeIndexedDb.ts';

function jsonRes(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}

function addPlayers(names: string[]) {
  for (const name of names) {
    fireEvent.change(screen.getByLabelText(COPY['pt-BR'].playerName), { target: { value: name } });
    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].addPlayer }));
  }
}

describe('live tournament publish -> shared link -> unauthenticated spectator E2E', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    window.localStorage.clear();
    window.history.replaceState({}, '', '/');
    setStorageWritesEnabled(true);
    resetIdbRuntimeForTests();
    installFakeIndexedDb();
  });

  afterEach(() => {
    cleanup();
    globalThis.fetch = originalFetch;
    window.localStorage.clear();
    window.history.replaceState({}, '', '/');
    setStorageWritesEnabled(true);
    resetIdbRuntimeForTests();
    uninstallFakeIndexedDb();
  });

  it('publishes live snapshot on tournament start and renders live tournament + menu card for an unauthenticated spectator on /t/:slug', async () => {
    const serverStore = new Map<string, Record<string, unknown>>();
    const putCalls: Array<{ slug: string; status: string }> = [];

    globalThis.fetch = rs.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.pathname : input.url;
      const method = (init?.method ?? 'GET').toUpperCase();

      if (url === '/api/admin/session') {
        return jsonRes({
          available: true,
          signedIn: true,
          isSuperAdmin: true,
          role: 'admin',
          email: 'patrick@parahyba.test',
          displayName: 'Patrick',
        });
      }
      if (url === '/api/auth/session') {
        return jsonRes({ signedIn: false }, 200);
      }
      if (url === '/api/tournaments' && method === 'GET') {
        return jsonRes({ ok: true, tournaments: [] });
      }
      if (url === '/api/tournaments' && method === 'POST') {
        return jsonRes({ ok: true, tournament: {} }, 201);
      }
      if (url.startsWith('/api/t/') && url.endsWith('/snapshot') && method === 'PUT') {
        const slug = decodeURIComponent(url.slice('/api/t/'.length, -'/snapshot'.length));
        const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
        putCalls.push({ slug, status: String(body.status) });
        const prevVersion = Number((serverStore.get(slug)?.version as number | undefined) ?? 0);
        const version = prevVersion + 1;
        serverStore.set(slug, {
          slug,
          title: body.title,
          eventDate: body.eventDate,
          format: body.format,
          status: body.status,
          version,
          scoreUnit: body.scoreUnit,
          scoreMode: body.scoreMode,
          targetValue: body.targetValue,
          startTime: body.startTime ?? null,
          endTime: body.endTime ?? null,
          groups: body.groups ?? [],
          courts: body.courts ?? [],
          players: body.players ?? [],
          matches: body.matches ?? [],
          groupRounds: body.groupRounds ?? { '': 1 },
        });
        return jsonRes({ ok: true, slug, status: body.status, version, updatedAt: '2026-12-27T09:00:00Z' });
      }
      if (url.startsWith('/api/t/') && url.endsWith('/photos')) {
        return jsonRes({ ok: true, photos: [], canManage: false });
      }
      if (url.startsWith('/api/t/') && method === 'GET') {
        const slug = decodeURIComponent(url.slice('/api/t/'.length));
        const stored = serverStore.get(slug);
        if (!stored || stored.status === 'draft') {
          return jsonRes({ error: 'not_found' }, 404);
        }
        return jsonRes(stored, 200, { ETag: `"${stored.version}"` });
      }
      return jsonRes({ error: 'not_found' }, 404);
    }) as typeof fetch;

    // 1. Organizer creates and starts a tournament.
    const organizerView = render(<App />);
    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalledWith('/api/admin/session', expect.anything()));
    addPlayers(['Patrick S.', 'Lucas M.', 'Camila R.', 'Rafael S.']);
    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].prepareTournament }));
    fireEvent.click(screen.getByRole('button', { name: /Iniciar torneio/ }));

    await waitFor(() => {
      expect(putCalls.some((c) => c.status === 'live')).toBe(true);
    });
    const publishedSlug = putCalls.find((c) => c.status === 'live')!.slug;
    expect(screen.getByText(COPY['pt-BR'].onlineSynced)).toBeInTheDocument();
    organizerView.unmount();

    // 2. Fresh unauthenticated spectator opens the shared link /t/<slug> with empty localStorage and empty IDB.
    window.localStorage.clear();
    resetIdbRuntimeForTests();
    uninstallFakeIndexedDb();
    installFakeIndexedDb();
    window.history.replaceState({}, '', `/t/${publishedSlug}`);

    // Switch fetch to unauthenticated spectator session.
    globalThis.fetch = rs.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.pathname : input.url;
      if (url === `/api/t/${publishedSlug}`) {
        const stored = serverStore.get(publishedSlug);
        return stored && stored.status !== 'draft'
          ? jsonRes(stored, 200, { ETag: `"${stored.version}"` })
          : jsonRes({ error: 'not_found' }, 404);
      }
      if (url.endsWith('/photos')) {
        return jsonRes({ ok: true, photos: [], canManage: false });
      }
      return jsonRes({ signedIn: false }, 401);
    }) as typeof fetch;

    render(<App />);

    // Spectator sees the live tournament (NOT "Torneio não encontrado") with all players!
    await waitFor(() => {
      expect(screen.getAllByText('Patrick S.').length).toBeGreaterThan(0);
    });
    expect(screen.queryByText(COPY['pt-BR'].spectatorNotFound)).not.toBeInTheDocument();

    // Opening the spectator menu shows the current tournament card AND TV-Modus!
    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].openMenu }));
    expect(document.querySelector('[data-menu-current="1"]')).not.toBeNull();
    expect(screen.getByRole('button', { name: new RegExp(COPY['pt-BR'].tvMode) })).toBeInTheDocument();
  });

  it('keeps pending status honest when publish fails and syncs cleanly on retry', async () => {
    let failSnapshot = true;
    let putAttempts = 0;

    globalThis.fetch = rs.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.pathname : input.url;
      const method = (init?.method ?? 'GET').toUpperCase();
      if (url === '/api/admin/session') {
        return jsonRes({
          available: true,
          signedIn: true,
          isSuperAdmin: true,
          role: 'admin',
          email: 'patrick@parahyba.test',
          displayName: 'Patrick',
        });
      }
      if (url === '/api/auth/session') return jsonRes({ signedIn: false }, 200);
      if (url === '/api/tournaments') return jsonRes({ ok: true, tournaments: [] });
      if (url.endsWith('/snapshot') && method === 'PUT') {
        putAttempts += 1;
        if (failSnapshot) {
          return jsonRes({ error: 'unavailable' }, 503);
        }
        return jsonRes({ ok: true, slug: 'retry-test', status: 'live', version: 2, updatedAt: '2026-12-27T09:00:00Z' });
      }
      return jsonRes({ ok: true });
    }) as typeof fetch;

    render(<App />);
    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalledWith('/api/admin/session', expect.anything()));
    addPlayers(['Ana', 'Bia', 'Caio', 'Davi']);
    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].prepareTournament }));
    fireEvent.click(screen.getByRole('button', { name: /Iniciar torneio/ }));

    // Publish fails -> must NOT show "Online · sincronizado", must show pending + Sync Now button!
    await waitFor(() => expect(putAttempts).toBeGreaterThan(0));
    await waitFor(() => {
      expect(screen.queryByText(COPY['pt-BR'].onlineSynced)).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: COPY['pt-BR'].syncNow })).toBeInTheDocument();
    });

    // Server recovers -> clicking Sync Now succeeds and shows "Online · sincronizado"!
    failSnapshot = false;
    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].syncNow }));
    await waitFor(() => {
      expect(screen.getByText(COPY['pt-BR'].onlineSynced)).toBeInTheDocument();
    });
  });

  it('auto-syncs an already-running local tournament when opened by a signed-in organizer', async () => {
    const created = createTournament({
      format: 'mexicano',
      mexicanoOption: 'ranked',
      scoreUnit: 'games',
      scoreMode: 'total',
      targetValue: 6,
      courts: [{ number: 1, name: 'Quadra 1' }],
      players: [
        { id: 'p1', name: 'Patrick' },
        { id: 'p2', name: 'Lucas' },
        { id: 'p3', name: 'Camila' },
        { id: 'p4', name: 'Rafael' },
      ],
    });
    if (!created.ok) throw new Error('seed failed');
    const generated = generateRound(created.value);
    if (!generated.ok) throw new Error('round failed');

    const runningTournament: StoredTournament = {
      id: 't1798320806766',
      slug: 't1798320806766',
      title: 'Parahyba Mexicano',
      eventDate: '2026-12-27',
      completedAt: null,
      livestreams: {},
      engine: generated.value.state,
      phase: 'live',
      startTime: '18:00',
      endTime: '',
      randomRounds: [],
      groupRandomRounds: {},
      queuedMatchIds: [],
      version: 1,
      isTest: false,
    };
    const existingSession: AppSession = {
      version: 1,
      locale: 'pt-BR',
      view: 'live',
      draft: emptyDraft('2026-12-27'),
      tournament: runningTournament,
      pendingScores: {},
    };
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(existingSession));

    const syncedSlugs: Array<{ slug: string; status: string; playerCount: number }> = [];
    globalThis.fetch = rs.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.pathname : input.url;
      const method = (init?.method ?? 'GET').toUpperCase();
      if (url === '/api/admin/session') {
        return jsonRes({
          available: true,
          signedIn: true,
          isSuperAdmin: true,
          role: 'admin',
          email: 'patrick@parahyba.test',
          displayName: 'Patrick',
        });
      }
      if (url === '/api/auth/session') return jsonRes({ signedIn: false }, 200);
      if (url === '/api/tournaments') return jsonRes({ ok: true, tournaments: [] });
      if (url === '/api/t/t1798320806766/snapshot' && method === 'PUT') {
        const body = JSON.parse(String(init?.body ?? '{}')) as { status: string; players: unknown[] };
        syncedSlugs.push({ slug: 't1798320806766', status: body.status, playerCount: body.players.length });
        return jsonRes({ ok: true, slug: 't1798320806766', status: body.status, version: 2, updatedAt: '2026-12-27T09:00:00Z' });
      }
      return jsonRes({ ok: true });
    }) as typeof fetch;

    render(<App />);
    await waitFor(() => {
      expect(syncedSlugs).toEqual([{ slug: 't1798320806766', status: 'live', playerCount: 4 }]);
    });
    expect(screen.getByText(COPY['pt-BR'].onlineSynced)).toBeInTheDocument();
  });

  it('publishes pre-start draft before kickoff, renders public preview on /t/:slug, and transitions smoothly to live when started', async () => {
    const serverStore = new Map<string, Record<string, unknown>>();
    const putCalls: Array<{ slug: string; status: string }> = [];
    const writeText = rs.fn(async (_text: string) => undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    globalThis.fetch = rs.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.pathname : input.url;
      const method = (init?.method ?? 'GET').toUpperCase();

      if (url === '/api/admin/session') {
        return jsonRes({
          available: true,
          signedIn: true,
          isSuperAdmin: true,
          role: 'admin',
          email: 'patrick@parahyba.test',
          displayName: 'Patrick',
        });
      }
      if (url === '/api/auth/session') {
        return jsonRes({ signedIn: false }, 200);
      }
      if (url === '/api/tournaments' && method === 'GET') {
        return jsonRes({ ok: true, tournaments: [] });
      }
      if (url === '/api/tournaments' && method === 'POST') {
        return jsonRes({ ok: true, tournament: {} }, 201);
      }
      if (url.startsWith('/api/t/') && url.endsWith('/snapshot') && method === 'PUT') {
        const slug = decodeURIComponent(url.slice('/api/t/'.length, -'/snapshot'.length));
        const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
        putCalls.push({ slug, status: String(body.status) });
        const prevVersion = Number((serverStore.get(slug)?.version as number | undefined) ?? 0);
        const version = prevVersion + 1;
        const isDraft = body.status === 'draft';
        serverStore.set(slug, {
          slug,
          title: body.title,
          eventDate: body.eventDate,
          format: body.format,
          status: body.status,
          version,
          scoreUnit: body.scoreUnit,
          scoreMode: body.scoreMode,
          targetValue: body.targetValue,
          startTime: body.startTime ?? null,
          endTime: body.endTime ?? null,
          groups: body.groups ?? [],
          courts: isDraft
            ? ((body.courts as Array<{ number: number; name: string }>) ?? []).map((court) => ({ ...court, livestreamUrl: null }))
            : (body.courts ?? []),
          players: body.players ?? [],
          matches: isDraft ? [] : (body.matches ?? []),
          groupRounds: isDraft ? {} : (body.groupRounds ?? { '': 1 }),
        });
        return jsonRes({ ok: true, slug, status: body.status, version, updatedAt: '2026-12-27T09:00:00Z' });
      }
      if (url.startsWith('/api/t/') && url.endsWith('/photos')) {
        return jsonRes({ ok: true, photos: [], canManage: false });
      }
      return jsonRes({ error: 'not_found' }, 404);
    }) as typeof fetch;

    // 1. Organizer prepares tournament (does NOT click Start Tournament yet).
    const organizerView = render(<App />);
    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalledWith('/api/admin/session', expect.anything()));
    fireEvent.change(screen.getByLabelText(COPY['pt-BR'].tournamentName), { target: { value: 'Copa Pré-Jogo' } });
    fireEvent.change(screen.getByLabelText(COPY['pt-BR'].startTime), { target: { value: '18:00' } });
    fireEvent.change(screen.getByLabelText(COPY['pt-BR'].endTimeOptional), { target: { value: '21:00' } });
    const firstGroupToggle = document.querySelector('[data-group-active-toggle]') as HTMLInputElement | null;
    if (firstGroupToggle && !firstGroupToggle.checked) {
      fireEvent.click(firstGroupToggle);
    }
    addPlayers(['Ana Lima', 'Bruno T.', 'Carla N.', 'Davi S.']);
    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].prepareTournament }));

    await waitFor(() => {
      expect(putCalls.some((c) => c.status === 'draft')).toBe(true);
    });
    const draftSlug = putCalls.find((c) => c.status === 'draft')!.slug;
    expect(draftSlug).not.toBe('torneio');
    expect(screen.getByText(COPY['pt-BR'].onlineSynced)).toBeInTheDocument();

    // Copying share link before Start succeeds and copies the real /t/<slug> URL.
    fireEvent.click(document.querySelector('[data-share-link="1"]') as HTMLElement);
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining(`/t/${draftSlug}`));
    organizerView.unmount();

    // 2. Unauthenticated spectator opens /t/<slug> while status is still 'draft'.
    window.localStorage.clear();
    resetIdbRuntimeForTests();
    uninstallFakeIndexedDb();
    installFakeIndexedDb();
    window.history.replaceState({}, '', `/t/${draftSlug}`);

    class FakeSocket {
      static instances: FakeSocket[] = [];
      onopen: ((event: Event) => void) | null = null;
      onclose: ((event: Event) => void) | null = null;
      onerror: ((event: Event) => void) | null = null;
      onmessage: ((event: MessageEvent) => void) | null = null;
      close() {
        this.onclose?.(new Event('close'));
      }
      send() {
        return undefined;
      }
      constructor() {
        FakeSocket.instances.push(this);
        queueMicrotask(() => {
          this.onopen?.(new Event('open'));
        });
      }
    }
    const originalWs = globalThis.WebSocket;
    globalThis.WebSocket = FakeSocket as unknown as typeof WebSocket;

    try {
      globalThis.fetch = rs.fn(async (input: RequestInfo | URL) => {
        const url = typeof input === 'string' ? input : input instanceof URL ? input.pathname : input.url;
        if (url === `/api/t/${draftSlug}`) {
          const stored = serverStore.get(draftSlug);
          return stored
            ? jsonRes(stored, 200, { ETag: `"${stored.version}"` })
            : jsonRes({ error: 'not_found' }, 404);
        }
        if (url.endsWith('/photos')) {
          return jsonRes({ ok: true, photos: [], canManage: false });
        }
        return jsonRes({ signedIn: false }, 401);
      }) as typeof fetch;

      render(<App />);

      // Spectator sees the clean PreStartPreview page (no 404, no empty rounds/standings, no organizer controls).
      await waitFor(() => {
        expect(document.querySelector('[data-pre-start-preview="1"]')).not.toBeNull();
      });
      expect(screen.queryByText(COPY['pt-BR'].spectatorNotFound)).not.toBeInTheDocument();
      expect(document.querySelector('[data-pre-start-badge="1"]')?.textContent).toBe(COPY['pt-BR'].preStartBadge);
      expect(screen.getAllByText('Copa Pré-Jogo').length).toBeGreaterThan(0);
      expect(screen.getByText('Ana Lima')).toBeInTheDocument();
      expect(screen.getByText('Bruno T.')).toBeInTheDocument();
      expect(screen.getByText('Carla N.')).toBeInTheDocument();
      expect(screen.getByText('Davi S.')).toBeInTheDocument();
      expect(document.querySelector('[data-group-badge]')).not.toBeNull();
      expect(document.querySelector('[data-match]')).toBeNull();
      expect(screen.queryByRole('button', { name: /Iniciar torneio/ })).not.toBeInTheDocument();

      // 3. Organizer starts the tournament (draft -> live, version bumped to 2).
      const currentDraft = serverStore.get(draftSlug)!;
      const players = currentDraft.players as Array<{ id: string; groupId: string | null }>;
      const liveSnapshot = {
        ...currentDraft,
        status: 'live',
        version: 2,
        matches: [
          {
            id: 'm1',
            groupId: players[0]?.groupId ?? null,
            roundNumber: 1,
            courtNumber: 1,
            teamA: [players[0]!.id, players[1]!.id],
            teamB: [players[2]!.id, players[3]!.id],
            scoreA: null,
            scoreB: null,
            status: 'scheduled',
          },
        ],
        groupRounds: { [players[0]?.groupId ?? '']: 1 },
      };
      serverStore.set(draftSlug, liveSnapshot);

      // Push live update over the live-sync socket (or version notification triggering ETag poll).
      const activeSocket = FakeSocket.instances[FakeSocket.instances.length - 1];
      act(() => {
        activeSocket?.onmessage?.(
          new MessageEvent('message', {
            data: JSON.stringify({
              type: 'update',
              slug: draftSlug,
              version: 2,
              updatedAt: '2026-12-27T09:05:00Z',
              snapshot: liveSnapshot,
            }),
          }),
        );
      });

      // Spectator transitions smoothly from PreStartPreview into the live tournament view without reloading!
      await waitFor(() => {
        expect(document.querySelector('[data-pre-start-preview="1"]')).toBeNull();
        expect(document.querySelectorAll('[data-match]').length).toBe(1);
      });
      expect(screen.getByLabelText(COPY['pt-BR'].filterPlayer)).toBeInTheDocument();
    } finally {
      globalThis.WebSocket = originalWs;
    }
  });

  it('never copies a broken link when offline or before draft sync succeeds, showing honest warnings instead', async () => {
    const writeText = rs.fn(async (_text: string) => undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    let failSnapshot = true;
    globalThis.fetch = rs.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.pathname : input.url;
      const method = (init?.method ?? 'GET').toUpperCase();
      if (url === '/api/admin/session') {
        return jsonRes({
          available: true,
          signedIn: true,
          isSuperAdmin: true,
          role: 'admin',
          email: 'patrick@parahyba.test',
          displayName: 'Patrick',
        });
      }
      if (url === '/api/auth/session') return jsonRes({ signedIn: false }, 200);
      if (url === '/api/tournaments') return jsonRes({ ok: true, tournaments: [] });
      if (url.endsWith('/snapshot') && method === 'PUT') {
        if (failSnapshot) {
          return jsonRes({ error: 'unavailable' }, 503);
        }
        return jsonRes({ ok: true, slug: 'synced-draft', status: 'draft', version: 1, updatedAt: '2026-12-27T09:00:00Z' });
      }
      return jsonRes({ ok: true });
    }) as typeof fetch;

    render(<App />);
    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalledWith('/api/admin/session', expect.anything()));
    addPlayers(['Ana', 'Bia', 'Caio', 'Davi']);
    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].prepareTournament }));

    // Wait for failed sync attempt -> online but unsynced -> clicking Share link must NOT copy and must warn honestly.
    await waitFor(() => {
      expect(screen.getByRole('button', { name: COPY['pt-BR'].syncNow })).toBeInTheDocument();
    });
    fireEvent.click(document.querySelector('[data-share-link="1"]') as HTMLElement);
    expect(writeText).not.toHaveBeenCalled();
    expect(screen.getByText(COPY['pt-BR'].shareLinkUnsynced)).toBeInTheDocument();

    // Going offline while unsynced -> clicking Share link warns about being offline and still does NOT copy.
    act(() => {
      window.dispatchEvent(new Event('offline'));
    });
    fireEvent.click(document.querySelector('[data-share-link="1"]') as HTMLElement);
    expect(writeText).not.toHaveBeenCalled();
    expect(screen.getByText(COPY['pt-BR'].shareLinkOffline)).toBeInTheDocument();

    // Returning online and syncing -> Share link now copies the real synced link.
    failSnapshot = false;
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    await waitFor(() => {
      expect(screen.getByText(COPY['pt-BR'].onlineSynced)).toBeInTheDocument();
    });
    fireEvent.click(document.querySelector('[data-share-link="1"]') as HTMLElement);
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText.mock.calls[0]?.[0]).toMatch(/\/t\/t\d+$/);
  });

  it('hides the flyer "Use tournament link" button when starting a new tournament while a previous tournament exists', async () => {
    globalThis.fetch = rs.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.pathname : input.url;
      const method = (init?.method ?? 'GET').toUpperCase();
      if (url === '/api/admin/session') {
        return jsonRes({
          available: true,
          signedIn: true,
          isSuperAdmin: true,
          role: 'admin',
          email: 'patrick@parahyba.test',
          displayName: 'Patrick',
        });
      }
      if (url === '/api/auth/session') return jsonRes({ signedIn: false }, 200);
      if (url === '/api/tournaments') return jsonRes({ ok: true, tournaments: [] });
      if (url.endsWith('/snapshot') && method === 'PUT') {
        return jsonRes({ ok: true, slug: 'prev-cup', status: 'draft', version: 1, updatedAt: '2026-12-27T09:00:00Z' });
      }
      return jsonRes({ ok: true });
    }) as typeof fetch;

    render(<App />);
    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalledWith('/api/admin/session', expect.anything()));

    // Prepare and sync a first tournament ("Torneio Anterior").
    fireEvent.change(screen.getByLabelText(COPY['pt-BR'].tournamentName), { target: { value: 'Torneio Anterior' } });
    addPlayers(['Ana', 'Bia', 'Caio', 'Davi']);
    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].prepareTournament }));
    await waitFor(() => {
      expect(screen.getByText(COPY['pt-BR'].onlineSynced)).toBeInTheDocument();
    });

    // Returning to setup directly from the prepared tournament still offers its synced link on the flyer card.
    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].settingsPlayers }));
    const flyerToggleSame = document.querySelector('[data-flyer-toggle="1"]') as HTMLElement;
    fireEvent.click(flyerToggleSame);
    const useLinkBtn = document.querySelector('[data-flyer-use-tournament-link="1"]') as HTMLElement | null;
    expect(useLinkBtn).not.toBeNull();
    fireEvent.click(useLinkBtn!);
    expect((document.querySelector('[data-flyer-link="1"]') as HTMLInputElement).value).toMatch(/\/t\/t\d+$/);

    // 1) Opening Menu -> "New tournament" while the previous tournament still exists must NOT offer the old tournament's link (and clears any auto-inserted old link).
    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].openMenu }));
    fireEvent.click(document.querySelector('[data-menu-setup="1"]') as HTMLElement);
    expect(document.querySelector('[data-flyer-use-tournament-link="1"]')).toBeNull();
    expect((document.querySelector('[data-flyer-link="1"]') as HTMLInputElement).value).toBe('');

    // 2) Opening Overview -> "Create" while the previous tournament still exists must also NOT offer the old tournament's link.
    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].openMenu }));
    fireEvent.click(document.querySelector('[data-menu-overview="1"]') as HTMLElement);
    fireEvent.click(document.querySelector('[data-overview-create="1"]') as HTMLElement);
    const flyerToggleNew = document.querySelector('[data-flyer-toggle="1"]') as HTMLElement;
    fireEvent.click(flyerToggleNew);
    expect(document.querySelector('[data-flyer-use-tournament-link="1"]')).toBeNull();
    expect((document.querySelector('[data-flyer-link="1"]') as HTMLInputElement).value).toBe('');
  });

  it('blocks copying an unsynced share link when online even if the organizer is not signed in (canPublishRemote=false)', async () => {
    const writeText = rs.fn(async (_text: string) => undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    globalThis.fetch = rs.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.pathname : input.url;
      if (url === '/api/admin/session') return jsonRes({ available: true, signedIn: false, isSuperAdmin: false });
      if (url === '/api/auth/session') return jsonRes({ signedIn: false });
      if (url === '/api/tournaments') return jsonRes({ error: 'unauthorized' }, 401);
      return jsonRes({ error: 'unauthorized' }, 401);
    }) as typeof fetch;

    render(<App />);
    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalledWith('/api/admin/session', expect.anything()));
    addPlayers(['Ana', 'Bia', 'Caio', 'Davi']);
    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].prepareTournament }));

    // Online, not signed in (canPublishRemote === false), slug was never published -> MUST block copy and show shareLinkUnsynced.
    const shareBtn = await waitFor(() => {
      const el = document.querySelector('[data-share-link="1"]') as HTMLElement | null;
      expect(el).not.toBeNull();
      return el!;
    });
    fireEvent.click(shareBtn);
    expect(writeText).not.toHaveBeenCalled();
    expect(screen.getByText(COPY['pt-BR'].shareLinkUnsynced)).toBeInTheDocument();
  });
});
