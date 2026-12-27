import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, rs } from '@rstest/core';
import { App } from './App.tsx';
import { COPY } from './i18n.ts';
import { SESSION_KEY } from './state/storage.ts';

function addPlayers(names: string[]) {
  for (const name of names) {
    fireEvent.change(screen.getByLabelText(COPY['pt-BR'].playerName), { target: { value: name } });
    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].addPlayer }));
  }
}

function startLiveTournament(names: string[]) {
  const view = render(<App />);
  addPlayers(names);
  fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].prepareTournament }));
  fireEvent.click(screen.getByRole('button', { name: /Iniciar torneio/ }));
  view.unmount();
}

function storedSlug(): string {
  const saved = JSON.parse(window.localStorage.getItem(SESSION_KEY) ?? '{}') as { tournament?: { slug?: string; id?: string } };
  return saved.tournament?.slug ?? saved.tournament?.id ?? '';
}

describe('spectator view and Club TV mode', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.history.replaceState({}, '', '/');
    rs.stubGlobal(
      'fetch',
      rs.fn(async () => new Response(JSON.stringify({ error: 'not_found' }), { status: 404 })),
    );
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
        constructor() {
          queueMicrotask(() => {
            this.onerror?.(new Event('error'));
            this.onclose?.(new Event('close'));
          });
        }
      },
    );
  });

  afterEach(() => {
    rs.unstubAllGlobals();
    rs.useRealTimers();
    window.history.replaceState({}, '', '/');
  });

  it('filters spectator matches accent- and case-insensitively', () => {
    startLiveTournament(['João Silva', 'Müller Souza', 'Camila R.', 'Bruno T.', 'Ana Lima', 'Pedro Alves', 'Rita Costa', 'Nuno Dias']);
    const slug = storedSlug();
    window.history.replaceState({}, '', `/t/${slug}`);
    render(<App />);

    expect(document.querySelector('[data-spectator="1"]')).not.toBeNull();
    expect(screen.getByText(/somente leitura/)).toBeInTheDocument();
    const allMatches = document.querySelectorAll('[data-match]').length;
    expect(allMatches).toBeGreaterThan(1);
    fireEvent.change(screen.getByLabelText(COPY['pt-BR'].filterPlayer), { target: { value: 'joao' } });
    expect(screen.getByText(/jogo encontrado|jogos encontrados/)).toBeInTheDocument();
    expect(document.querySelector('[data-player-hit="1"]')?.textContent).toContain('João');
    const joaoMatches = [...document.querySelectorAll('[data-match]')];
    expect(joaoMatches.length).toBeGreaterThan(0);
    expect(joaoMatches.length).toBeLessThan(allMatches);
    expect(joaoMatches.every((node) => (node.textContent ?? '').includes('João'))).toBe(true);

    fireEvent.change(screen.getByLabelText(COPY['pt-BR'].filterPlayer), { target: { value: 'muller' } });
    expect(document.querySelector('[data-player-hit="1"]')?.textContent).toContain('Müller');
    expect([...document.querySelectorAll('[data-match]')].every((node) => (node.textContent ?? '').includes('Müller'))).toBe(true);
  });

  it('keeps spectator mode read-only without score mutation controls', () => {
    startLiveTournament(['Lucas M.', 'Rafael S.', 'Camila R.', 'Bruno T.']);
    const slug = storedSlug();
    window.history.replaceState({}, '', `/t/${slug}`);
    render(<App />);

    expect(screen.queryByRole('button', { name: 'Mais para a dupla A' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Placar da dupla A' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Próxima rodada/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: COPY['pt-BR'].moreActions })).not.toBeInTheDocument();
    expect(document.querySelector('[data-pick-trigger]')).toBeNull();
  });

  it('opens unfiltered TV mode without a back button and returns through the menu', () => {
    startLiveTournament(['João Silva', 'Müller Souza', 'Camila R.', 'Bruno T.', 'Ana Lima', 'Pedro Alves', 'Rita Costa', 'Nuno Dias']);
    const slug = storedSlug();
    window.history.replaceState({}, '', `/t/${slug}`);
    render(<App />);
    fireEvent.change(screen.getByLabelText(COPY['pt-BR'].filterPlayer), { target: { value: 'joao' } });
    fireEvent.click(document.querySelector('[data-tournament-tv="1"]') as HTMLElement);

    expect(document.querySelector('[data-tv-mode="1"]')).not.toBeNull();
    expect(document.querySelector('[data-tv-mode="1"]')).not.toBeNull();
    expect(screen.queryByLabelText(COPY['pt-BR'].filterPlayer)).not.toBeInTheDocument();
    const tv = document.querySelector('[data-tv-mode="1"]') as HTMLElement;
    expect(within(tv).getByText('Camila R.')).toBeInTheDocument();
    expect(within(tv).getByText('Bruno T.')).toBeInTheDocument();
    expect(within(tv).getByText('João Silva')).toBeInTheDocument();
    expect(tv.querySelectorAll('.pp-match').length).toBeGreaterThan(1);
    expect(screen.queryByRole('button', { name: /voltar/i })).not.toBeInTheDocument();
    expect(document.querySelector('[data-app-back]')).toBeNull();
    expect(document.querySelector('.pp-root.is-tv')).not.toBeNull();

    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].openMenu }));
    fireEvent.click(document.querySelector('[data-menu-current="1"]') as HTMLElement);
    expect(document.querySelector('[data-tv-mode="1"]')).toBeNull();
    expect(screen.getByLabelText(COPY['pt-BR'].filterPlayer)).toBeInTheDocument();
  });

  it('polls with If-None-Match every 15s, keeps state on 304, and cleans up on unmount', async () => {
    rs.useFakeTimers();
    const fetchMock = rs.fn(async (_url: string, init?: RequestInit) => {
      const headers = init?.headers as Record<string, string> | undefined;
      if (headers?.['If-None-Match'] === '"2"') {
        return new Response(null, { status: 304, headers: { ETag: '"2"' } });
      }
      return new Response(
        JSON.stringify({
          slug: 'club-open',
          title: 'Club Open',
          eventDate: '2026-12-25',
          format: 'americano',
          status: 'live',
          version: 2,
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
              id: 'open-r1-c1',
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
        }),
        { status: 200, headers: { ETag: '"2"', 'Content-Type': 'application/json' } },
      );
    });
    rs.stubGlobal('fetch', fetchMock);
    window.history.replaceState({}, '', '/t/club-open');
    const view = render(<App />);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(screen.getByText('Club Open')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].openMenu }));
    fireEvent.click(document.querySelector('[data-menu-tv="1"]') as HTMLElement);
    expect(document.querySelector('[data-tv-mode="1"]')).not.toBeNull();
    expect(screen.queryByText(/Atualização automática em/)).not.toBeInTheDocument();
    expect(screen.queryByText(/ETag/)).not.toBeInTheDocument();
    expect(document.querySelector('[data-live-sync]')).not.toBeNull();

    await act(async () => {
      await rs.advanceTimersByTimeAsync(15_000);
    });
    expect(
      fetchMock.mock.calls.some((call: unknown[]) => {
        const init = call[1] as RequestInit | undefined;
        return Boolean(init?.headers && (init.headers as Record<string, string>)['If-None-Match'] === '"2"');
      }),
    ).toBe(true);
    expect(screen.getByText('Club Open')).toBeInTheDocument();
    const callsAfterPoll = fetchMock.mock.calls.length;
    view.unmount();
    await act(async () => {
      await rs.advanceTimersByTimeAsync(30_000);
    });
    expect(fetchMock.mock.calls.length).toBe(callsAfterPoll);
  });

  it('does not render the prototype offline test toggle', () => {
    render(<App />);
    expect(screen.queryByText('Testar offline')).not.toBeInTheDocument();
    expect(screen.queryByText('Offline testen')).not.toBeInTheDocument();
  });

  it('retries polling after a transient failure and skips overlapping in-flight requests', async () => {
    rs.useFakeTimers();
    let releaseFirst: ((value: Response) => void) | undefined;
    const isPhotosRequest = (url: unknown) => String(url).includes('/photos');
    const tournamentCalls = () => fetchMock.mock.calls.filter((call: unknown[]) => !isPhotosRequest(call[0]));
    const fetchMock = rs.fn((url: string, init?: RequestInit) => {
      // The gallery loads /api/t/:slug/photos separately; it must not consume the pending tournament response.
      if (isPhotosRequest(url)) {
        return Promise.resolve(
          new Response(
            JSON.stringify({ slug: 'club-open', title: 'Recovered Open', canManage: false, cloudinaryConfigured: false, photos: [] }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }
      const headers = init?.headers as Record<string, string> | undefined;
      expect(headers?.['If-None-Match']).toBeUndefined();
      if (tournamentCalls().length === 1) {
        return new Promise<Response>((resolve) => {
          releaseFirst = resolve;
        });
      }
      return Promise.resolve(
        new Response(
          JSON.stringify({
            slug: 'club-open',
            title: 'Recovered Open',
            eventDate: '2026-12-25',
            format: 'americano',
            status: 'live',
            version: 5,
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
            matches: [],
            groupRounds: { '': 1 },
          }),
          { status: 200, headers: { ETag: '"5"', 'Content-Type': 'application/json' } },
        ),
      );
    });
    rs.stubGlobal('fetch', fetchMock);
    window.history.replaceState({}, '', '/t/club-open');
    render(<App />);
    await act(async () => {
      await rs.advanceTimersByTimeAsync(15_000);
    });
    expect(tournamentCalls().length).toBe(1);
    await act(async () => {
      releaseFirst?.(new Response(JSON.stringify({ error: 'unavailable' }), { status: 503 }));
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(screen.getByText(COPY['pt-BR'].spectatorNotFound)).toBeInTheDocument();
    await act(async () => {
      await rs.advanceTimersByTimeAsync(15_000);
    });
    expect(tournamentCalls().length).toBe(2);
    expect(screen.getByText('Recovered Open')).toBeInTheDocument();
  });

  it('applies remote updates in organizer-opened Club TV mode', async () => {
    startLiveTournament(['Lucas M.', 'Rafael S.', 'Camila R.', 'Bruno T.']);
    const slug = storedSlug();
    rs.stubGlobal(
      'fetch',
      rs.fn(async () =>
        new Response(
          JSON.stringify({
            slug,
            title: 'Remote TV Title',
            eventDate: '2026-12-25',
            format: 'americano',
            status: 'live',
            version: 9,
            scoreUnit: 'games',
            scoreMode: 'total',
            targetValue: 6,
            startTime: null,
            endTime: null,
            groups: [],
            courts: [{ number: 1, name: 'Quadra 1', livestreamUrl: null }],
            players: [
              { id: 'p1', name: 'Lucas M.', groupId: null, active: true, joinedFromRound: 1 },
              { id: 'p2', name: 'Rafael S.', groupId: null, active: true, joinedFromRound: 1 },
              { id: 'p3', name: 'Camila R.', groupId: null, active: true, joinedFromRound: 1 },
              { id: 'p4', name: 'Bruno T.', groupId: null, active: true, joinedFromRound: 1 },
            ],
            matches: [
              {
                id: 'open-r1-c1',
                groupId: null,
                roundNumber: 1,
                courtNumber: 1,
                teamA: ['p1', 'p2'],
                teamB: ['p3', 'p4'],
                scoreA: 4,
                scoreB: 2,
                status: 'live',
              },
            ],
            groupRounds: { '': 1 },
          }),
          { status: 200, headers: { ETag: '"9"', 'Content-Type': 'application/json' } },
        ),
      ),
    );
    render(<App />);
    fireEvent.click(document.querySelector('[data-tournament-tv="1"]') as HTMLElement);
    expect(await screen.findByText('Remote TV Title')).toBeInTheDocument();
    expect(screen.getByText('4 : 2')).toBeInTheDocument();
  });

  it('shows grouped next-round matches in Club TV mode', () => {
    const view = render(<App />);
    fireEvent.change(screen.getByLabelText('Escolher modelo'), { target: { value: 'tpl-demo-2plus1' } });
    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].prepareTournament }));
    fireEvent.click(screen.getByRole('button', { name: /Iniciar torneio/ }));
    fireEvent.click(document.querySelector('[data-tournament-tv="1"]') as HTMLElement);
    const tv = document.querySelector('[data-tv-mode="1"]') as HTMLElement;
    expect(within(tv).getByText(/A SEGUIR/)).toBeInTheDocument();
    expect(tv.querySelectorAll('.pp-card')[2]?.textContent ?? '').toMatch(/Quadra|contra/i);
    view.unmount();
  });

  it('resets remote tournament data when the spectator slug changes', async () => {
    const fetchMock = rs.fn(async (url: string) => {
      const slug = url.endsWith('/other-open') ? 'other-open' : 'club-open';
      return new Response(
        JSON.stringify({
          slug,
          title: slug === 'other-open' ? 'Other Open' : 'Club Open',
          eventDate: '2026-12-25',
          format: 'americano',
          status: 'live',
          version: 2,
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
          matches: [],
          groupRounds: { '': 1 },
        }),
        { status: 200, headers: { ETag: '"2"', 'Content-Type': 'application/json' } },
      );
    });
    rs.stubGlobal('fetch', fetchMock);
    window.history.replaceState({}, '', '/t/club-open');
    render(<App />);
    expect(await screen.findByText('Club Open')).toBeInTheDocument();
    await act(async () => {
      window.history.replaceState({}, '', '/t/other-open');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(screen.queryByText('Club Open')).not.toBeInTheDocument();
    expect(await screen.findByText('Other Open')).toBeInTheDocument();
  });

  it('shows a live-connection indicator and never the 15s countdown on spectator and TV views', async () => {
    window.history.replaceState({}, '', '/t/club-open');
    rs.stubGlobal(
      'fetch',
      rs.fn(async () =>
        new Response(
          JSON.stringify({
            slug: 'club-open',
            title: 'Club Open',
            eventDate: '2026-12-25',
            format: 'americano',
            status: 'live',
            version: 2,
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
            matches: [],
            groupRounds: { '': 1 },
          }),
          { status: 200, headers: { ETag: '"2"', 'Content-Type': 'application/json' } },
        ),
      ),
    );
    render(<App />);
    expect(await screen.findByText('Club Open')).toBeInTheDocument();
    expect(screen.queryByText(/Atualização automática em/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Auto-Refresh in/)).not.toBeInTheDocument();
    expect(await screen.findByText(COPY['pt-BR'].liveSyncPolling)).toBeInTheDocument();
    fireEvent.click(document.querySelector('[data-tournament-tv="1"]') as HTMLElement);
    expect(document.querySelector('[data-tv-mode="1"]')).not.toBeNull();
    expect(screen.getByText(COPY['pt-BR'].liveSyncPolling)).toBeInTheDocument();
    expect(screen.queryByText(/Atualização automática/)).not.toBeInTheDocument();
  });

  it('applies a pushed WebSocket snapshot immediately on the spectator route', async () => {
    const sockets: Array<{ onmessage: ((event: MessageEvent) => void) | null; onopen: ((event: Event) => void) | null }> = [];
    rs.stubGlobal(
      'WebSocket',
      class {
        onopen: ((event: Event) => void) | null = null;
        onclose: ((event: Event) => void) | null = null;
        onerror: ((event: Event) => void) | null = null;
        onmessage: ((event: MessageEvent) => void) | null = null;
        close() {
          return undefined;
        }
        send() {
          return undefined;
        }
        constructor() {
          sockets.push(this);
          queueMicrotask(() => this.onopen?.(new Event('open')));
        }
      },
    );
    rs.stubGlobal(
      'fetch',
      rs.fn(async () => new Response(JSON.stringify({ error: 'not_found' }), { status: 404 })),
    );
    window.history.replaceState({}, '', '/t/club-open');
    render(<App />);
    await act(async () => {
      await Promise.resolve();
    });
    expect(sockets.length).toBeGreaterThan(0);
    await act(async () => {
      sockets[0]?.onmessage?.(
        new MessageEvent('message', {
          data: JSON.stringify({
            type: 'update',
            slug: 'club-open',
            version: 8,
            updatedAt: '2026-12-25T12:00:00Z',
            snapshot: {
              slug: 'club-open',
              title: 'Pushed Open',
              eventDate: '2026-12-25',
              format: 'americano',
              status: 'live',
              version: 8,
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
              matches: [],
              groupRounds: { '': 1 },
            },
          }),
        }),
      );
    });
    expect(await screen.findByText('Pushed Open')).toBeInTheDocument();
    expect(screen.getByText(COPY['pt-BR'].liveSyncLive)).toBeInTheDocument();
  });

  it('shows a read-only not-found view for invalid spectator slugs and hides organizer menu items', () => {
    window.history.replaceState({}, '', '/t/NOT_VALID');
    render(<App />);
    expect(document.querySelector('[data-spectator="1"]')).not.toBeNull();
    expect(screen.getByText(COPY['pt-BR'].spectatorNotFound)).toBeInTheDocument();
    expect(screen.queryByText('CONFIGURAR TORNEIO')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].openMenu }));
    expect(screen.queryByText(COPY['pt-BR'].newTournament)).not.toBeInTheDocument();
    expect(screen.queryByText(COPY['pt-BR'].inviteOrganizer)).not.toBeInTheDocument();
    expect(screen.queryByText(COPY['pt-BR'].systemStatus)).not.toBeInTheDocument();
  });

  it('keeps the not-found view for /t/Not_Valid! even when a local tournament is stored', () => {
    startLiveTournament(['Lucas M.', 'Rafael S.', 'Camila R.', 'Bruno T.']);
    expect(window.localStorage.getItem(SESSION_KEY)).toContain('Lucas M.');
    window.history.replaceState({}, '', '/t/Not_Valid!');
    render(<App />);
    expect(document.querySelector('[data-spectator="1"]')).not.toBeNull();
    expect(screen.getByText(COPY['pt-BR'].spectatorNotFound)).toBeInTheDocument();
    expect(screen.queryByText(/somente leitura/)).not.toBeInTheDocument();
    expect(screen.queryByText('Lucas M.')).not.toBeInTheDocument();
    expect(document.querySelector('[data-match]')).toBeNull();
  });
});
