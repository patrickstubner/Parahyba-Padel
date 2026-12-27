import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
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
});
