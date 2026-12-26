import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, rs } from '@rstest/core';
import { App } from './App.tsx';
import { COPY, type Locale } from './i18n.ts';
import { SESSION_KEY } from './state/storage.ts';
import {
  readTestKeyFromHash,
  rememberTestKey,
  takeTestKeyForSlug,
  withTestKeyFragment,
} from './lib/privateTestKey.ts';

const KEY = 'K'.repeat(43);
const OTHER_KEY = 'Z'.repeat(43);

type FetchCall = { url: string; init?: RequestInit };

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function stubBackend(options: { signedInAs?: string | null; tournaments?: unknown[]; spectator?: unknown } = {}) {
  const calls: FetchCall[] = [];
  const mock = rs.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init });
    if (url.includes('/api/admin/session')) {
      return options.signedInAs
        ? json({ ok: true, isSuperAdmin: true, signedIn: true, role: 'admin', email: options.signedInAs, displayName: options.signedInAs })
        : json({ ok: true, isSuperAdmin: false, signedIn: false, role: null, email: null, displayName: null });
    }
    if (url.includes('/api/auth/session')) {
      return json({ ok: false }, 401);
    }
    if (url === '/api/tournaments' && init?.method === 'POST') {
      const body = JSON.parse(String(init.body ?? '{}')) as { id: string; slug: string; isPrivateTest?: boolean };
      return json(
        {
          ok: true,
          tournament: {
            id: body.id,
            slug: body.slug,
            isPrivateTest: body.isPrivateTest === true,
            ...(body.isPrivateTest ? { privateViewKey: KEY } : {}),
          },
        },
        201,
      );
    }
    if (url.startsWith('/api/tournaments')) {
      return json({ ok: true, tournaments: options.tournaments ?? [] });
    }
    if (url.startsWith('/api/t/')) {
      return options.spectator ? json(options.spectator) : json({ error: 'not_found' }, 404);
    }
    return json({ error: 'not_found' }, 404);
  });
  rs.stubGlobal('fetch', mock);
  return calls;
}

function stubWebSocket() {
  const urls: string[] = [];
  rs.stubGlobal(
    'WebSocket',
    class {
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
      constructor(url: string) {
        urls.push(String(url));
        queueMicrotask(() => {
          this.onerror?.(new Event('error'));
          this.onclose?.(new Event('close'));
        });
      }
    },
  );
  return urls;
}

async function setLocale(locale: Locale) {
  if (locale === 'pt-BR') {
    return;
  }
  fireEvent.click(document.querySelector('[data-locale-toggle], .pp-lang-btn') ?? screen.getByText('PT'));
  fireEvent.click(await screen.findByText('DE · Deutsch'));
}

function addPlayers(copy: (typeof COPY)[Locale], names: string[]) {
  for (const name of names) {
    fireEvent.change(screen.getByLabelText(copy.playerName), { target: { value: name } });
    fireEvent.click(screen.getByRole('button', { name: copy.addPlayer }));
  }
}

async function openOverview() {
  fireEvent.click(screen.getByRole('button', { name: 'Abrir menu' }));
  fireEvent.click(screen.getByRole('button', { name: /Torneios/ }));
}

function spectatorPayload(slug: string, title: string) {
  return {
    slug,
    title,
    eventDate: '2026-12-26',
    format: 'americano',
    status: 'live',
    version: 1,
    scoreUnit: 'games',
    scoreMode: 'total',
    targetValue: 6,
    startTime: null,
    endTime: null,
    groups: [],
    courts: [{ number: 1, name: 'Quadra 1', livestreamUrl: null }],
    players: [
      { id: 'p1', name: 'João Silva', groupId: null, active: true, joinedFromRound: 1 },
      { id: 'p2', name: 'Ana B.', groupId: null, active: true, joinedFromRound: 1 },
      { id: 'p3', name: 'Mia C.', groupId: null, active: true, joinedFromRound: 1 },
      { id: 'p4', name: 'Bob D.', groupId: null, active: true, joinedFromRound: 1 },
    ],
    matches: [
      {
        id: 'r1-c1',
        groupId: null,
        roundNumber: 1,
        courtNumber: 1,
        teamA: ['p1', 'p2'],
        teamB: ['p3', 'p4'],
        scoreA: 3,
        scoreB: 3,
        status: 'live',
      },
    ],
    groupRounds: { '': 1 },
  };
}

function testKeyHeader(call: FetchCall): string | null {
  const headers = call.init?.headers as Record<string, string> | undefined;
  return headers?.['X-Test-Key'] ?? null;
}

describe('private test tournaments UI', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    window.history.replaceState({}, '', '/');
  });

  afterEach(() => {
    rs.unstubAllGlobals();
    window.history.replaceState({}, '', '/');
  });

  it('hides the private test checkbox from signed-out visitors', async () => {
    stubBackend({ signedInAs: null });
    render(<App />);
    await act(async () => {
      await Promise.resolve();
    });
    expect(document.querySelector('[data-private-test-option="1"]')).toBeNull();
  });

  for (const locale of ['pt-BR', 'de'] as const) {
    it(`shows the private test checkbox for signed-in users and marks the created tournament (${locale})`, async () => {
      const copy = COPY[locale];
      const calls = stubBackend({ signedInAs: 'patrick@example.com' });
      render(<App />);
      await setLocale(locale);
      const option = await waitFor(() => {
        const element = document.querySelector('[data-private-test-option="1"]');
        expect(element).not.toBeNull();
        return element as HTMLElement;
      });
      expect(option.textContent).toContain(copy.privateTestOption);
      const checkbox = document.querySelector('[data-private-test-toggle="1"]') as HTMLInputElement;
      expect(checkbox.checked).toBe(false);
      fireEvent.click(checkbox);
      expect(checkbox.checked).toBe(true);

      fireEvent.change(screen.getByLabelText(copy.tournamentName), { target: { value: 'Teste Privado' } });
      addPlayers(copy, ['Lucas M.', 'Rafael S.', 'Camila R.', 'Bruno T.']);
      fireEvent.click(screen.getByRole('button', { name: copy.prepareTournament }));

      const badge = await waitFor(() => {
        const element = document.querySelector('[data-header-test-badge="1"]');
        expect(element).not.toBeNull();
        return element as HTMLElement;
      });
      expect(badge.textContent).toBe(copy.privateTestBadge);
      expect(copy.privateTestBadge).toBe(locale === 'de' ? 'Test' : 'Teste');

      await waitFor(() => {
        const create = calls.find((call) => call.url === '/api/tournaments' && call.init?.method === 'POST');
        expect(create).toBeDefined();
        expect(JSON.parse(String(create?.init?.body ?? '{}')).isPrivateTest).toBe(true);
      });
      await waitFor(() => {
        const saved = JSON.parse(window.localStorage.getItem(SESSION_KEY) ?? '{}') as {
          tournament?: { isPrivateTest?: boolean; privateViewKey?: string | null; createdByEmail?: string | null };
        };
        expect(saved.tournament?.isPrivateTest).toBe(true);
        expect(saved.tournament?.privateViewKey).toBe(KEY);
        expect(saved.tournament?.createdByEmail).toBe('patrick@example.com');
      });
      expect(document.body.textContent ?? '').not.toMatch(/super.?admin/i);
      expect(document.body.textContent ?? '').not.toContain('ß');
    });
  }

  it('highlights private test rows with the amber class and the Teste badge in the overview', async () => {
    const base = {
      eventDate: '2026-12-26',
      format: 'americano',
      status: 'live',
      playerCount: 4,
      groupCount: 1,
    };
    stubBackend({
      signedInAs: 'patrick@example.com',
      tournaments: [
        { ...base, id: 'club-1', slug: 'club-1', title: 'Club Open', isTest: false, isPrivateTest: false },
        { ...base, id: 'priv-1', slug: 'priv-1', title: 'Meu Teste Privado', isTest: true, isPrivateTest: true, privateViewKey: KEY },
      ],
    });
    render(<App />);
    await waitFor(() => {
      expect(document.querySelector('[data-private-test-option="1"]')).not.toBeNull();
    });
    await openOverview();
    const privateTitle = await screen.findByText('Meu Teste Privado');
    const privateRow = privateTitle.closest('[data-overview-item]') as HTMLElement;
    expect(privateRow.classList.contains('is-private-test')).toBe(true);
    const badge = privateRow.querySelector('[data-private-test-badge="1"]');
    expect(badge?.textContent).toBe(COPY['pt-BR'].privateTestBadge);

    const clubRow = screen.getByText('Club Open').closest('[data-overview-item]') as HTMLElement;
    expect(clubRow.classList.contains('is-private-test')).toBe(false);
    expect(clubRow.querySelector('[data-private-test-badge="1"]')).toBeNull();
  });

  it('reads #key= from a spectator link, strips it from the address bar, and sends it as X-Test-Key', async () => {
    const socketUrls = stubWebSocket();
    const calls = stubBackend({ spectator: spectatorPayload('priv-spec', 'Teste Espectador') });
    window.history.replaceState({}, '', `/t/priv-spec#key=${KEY}`);
    render(<App />);
    expect(await screen.findByText('Teste Espectador')).toBeInTheDocument();
    expect(window.location.hash).toBe('');
    expect(window.location.pathname).toBe('/t/priv-spec');
    expect(window.sessionStorage.getItem('parahyba-padel-test-key:priv-spec')).toBe(KEY);
    await waitFor(() => {
      expect(calls.some((call) => call.url.startsWith('/api/t/priv-spec') && testKeyHeader(call) === KEY)).toBe(true);
    });
    await waitFor(() => {
      expect(socketUrls.some((url) => url.includes('/ws/t/priv-spec') && url.includes(`key=${KEY}`))).toBe(true);
    });
    expect(calls.some((call) => call.url.includes(KEY))).toBe(false);
  });

  it('picks up a #key= link pasted into an already open spectator tab and keeps the key after reload', async () => {
    stubWebSocket();
    const calls = stubBackend({ spectator: spectatorPayload('priv-late', 'Teste Tardio') });
    window.history.replaceState({}, '', '/t/priv-late');
    const view = render(<App />);
    await waitFor(() => {
      expect(calls.some((call) => call.url.startsWith('/api/t/priv-late'))).toBe(true);
    });
    expect(calls.some((call) => testKeyHeader(call) === KEY)).toBe(false);

    await act(async () => {
      window.location.hash = `#key=${KEY}`;
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    await waitFor(() => {
      expect(calls.some((call) => call.url.startsWith('/api/t/priv-late') && testKeyHeader(call) === KEY)).toBe(true);
    });
    expect(window.location.hash).toBe('');

    view.unmount();
    calls.length = 0;
    render(<App />);
    await waitFor(() => {
      expect(calls.some((call) => call.url.startsWith('/api/t/priv-late') && testKeyHeader(call) === KEY)).toBe(true);
    });
  });

  it('reads #key= from a Club TV link and strips it from the address bar', async () => {
    stubWebSocket();
    const calls = stubBackend({ spectator: spectatorPayload('priv-tv', 'Teste TV') });
    window.history.replaceState({}, '', `/tv/priv-tv#key=${KEY}`);
    render(<App />);
    expect(await screen.findByText('Teste TV')).toBeInTheDocument();
    expect(window.location.hash).toBe('');
    expect(window.location.pathname).toBe('/tv/priv-tv');
    await waitFor(() => {
      expect(calls.some((call) => call.url.startsWith('/api/t/priv-tv') && testKeyHeader(call) === KEY)).toBe(true);
    });
  });
});

describe('private test view key helpers', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    window.history.replaceState({}, '', '/');
  });

  it('accepts only well-formed 43-character keys from the fragment', () => {
    expect(readTestKeyFromHash(`#key=${KEY}`)).toBe(KEY);
    expect(readTestKeyFromHash(`key=${KEY}`)).toBe(KEY);
    expect(readTestKeyFromHash('#key=short')).toBeNull();
    expect(readTestKeyFromHash(`#key=${KEY}!`)).toBeNull();
    expect(readTestKeyFromHash('#reset=abc')).toBeNull();
    expect(readTestKeyFromHash('')).toBeNull();
  });

  it('stores the key per slug for this tab and strips the fragment with replaceState', () => {
    window.history.replaceState({}, '', `/t/slug-a?x=1#key=${KEY}`);
    expect(takeTestKeyForSlug('slug-a')).toBe(KEY);
    expect(window.location.hash).toBe('');
    expect(window.location.search).toBe('?x=1');
    expect(takeTestKeyForSlug('slug-a')).toBe(KEY);
    expect(takeTestKeyForSlug('slug-b')).toBeNull();
    rememberTestKey('slug-b', OTHER_KEY);
    expect(takeTestKeyForSlug('slug-b')).toBe(OTHER_KEY);
    rememberTestKey('slug-c', 'bad');
    expect(takeTestKeyForSlug('slug-c')).toBeNull();
  });

  it('appends the key as a fragment only when it is valid', () => {
    expect(withTestKeyFragment('https://example.test/t/a', KEY)).toBe(`https://example.test/t/a#key=${KEY}`);
    expect(withTestKeyFragment('https://example.test/t/a', null)).toBe('https://example.test/t/a');
    expect(withTestKeyFragment('https://example.test/t/a', 'bad')).toBe('https://example.test/t/a');
  });
});
