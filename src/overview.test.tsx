import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, rs } from '@rstest/core';
import { App } from './App.tsx';
import { COPY } from './i18n.ts';
import { SESSION_KEY } from './state/storage.ts';
import { CATALOG_KEY } from './state/tournamentCatalog.ts';

function addPlayers(names: string[]) {
  for (const name of names) {
    fireEvent.change(screen.getByLabelText(COPY['pt-BR'].playerName), { target: { value: name } });
    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].addPlayer }));
  }
}

function startNamedTournament(title: string) {
  fireEvent.change(screen.getByLabelText('Nome do torneio'), { target: { value: title } });
  addPlayers(['Lucas M.', 'Rafael S.', 'Camila R.', 'Bruno T.']);
  fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].prepareTournament }));
}

describe('tournament overview', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.history.replaceState({}, '', '/');
  });

  afterEach(() => {
    rs.unstubAllGlobals();
  });

  it('opens the overview from the menu, lists a tournament, and deletes it only after confirmation', async () => {
    render(<App />);
    startNamedTournament('Primeiro Open');
    fireEvent.click(screen.getByRole('button', { name: 'Abrir menu' }));
    fireEvent.click(screen.getByRole('button', { name: /Torneios/ }));
    expect(await screen.findByText('Primeiro Open')).toBeInTheDocument();
    expect(screen.queryByText(COPY['pt-BR'].overviewSoon)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].overviewDelete }));
    expect(screen.getByText('Excluir o torneio «Primeiro Open»? Esta ação não pode ser desfeita.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].overviewDeleteNo }));
    expect(screen.getByText('Primeiro Open')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].overviewDelete }));
    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].overviewDeleteYes }));
    await waitFor(() => {
      expect(screen.queryByText('Primeiro Open')).not.toBeInTheDocument();
    });
  });

  it('creates a second tournament, switches between them, and keeps Super-Admin login off the header', async () => {
    render(<App />);
    startNamedTournament('Primeiro Open');
    fireEvent.click(screen.getByRole('button', { name: 'Abrir menu' }));
    fireEvent.click(screen.getByRole('button', { name: /Torneios/ }));
    expect(await screen.findByText('Primeiro Open')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].overviewCreate }));
    startNamedTournament('Segundo Open');
    fireEvent.click(screen.getByRole('button', { name: 'Substituir torneio' }));
    expect(screen.getAllByText('Segundo Open').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'Abrir menu' }));
    fireEvent.click(screen.getByRole('button', { name: /Torneios/ }));
    expect(await screen.findByText('Primeiro Open')).toBeInTheDocument();
    expect(screen.getByText('Segundo Open')).toBeInTheDocument();

    const firstCard = screen.getByText('Primeiro Open').closest('[data-overview-item]') as HTMLElement;
    fireEvent.click(firstCard.querySelector('[data-overview-open]') as HTMLElement);
    expect(screen.getAllByText('Primeiro Open').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'Abrir menu' }));
    fireEvent.click(document.querySelector('[data-menu-admin="1"]') as HTMLElement);
    expect(document.querySelector('[data-admin-login="1"]')).not.toBeNull();
    expect(document.querySelector('[data-app-header="1"]')?.textContent ?? '').not.toContain(COPY['pt-BR'].loginPasswordLabel);
  });

  it('keeps a remote tournament and shows an error when server delete fails', async () => {
    rs.stubGlobal(
      'fetch',
      rs.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.includes('/api/admin/session')) {
          return new Response(JSON.stringify({ ok: true, isSuperAdmin: false }), { status: 200, headers: { 'Content-Type': 'application/json' } });
        }
        if (url.includes('/api/tournaments') && (!init?.method || init.method === 'GET')) {
          return new Response(
            JSON.stringify({
              ok: true,
              tournaments: [
                {
                  id: 'remote-1',
                  slug: 'remote-1',
                  title: 'Remoto Open',
                  eventDate: '2026-12-25',
                  format: 'americano',
                  status: 'draft',
                  playerCount: 4,
                  groupCount: 0,
                  isTest: false,
                },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        if (url.includes('/api/tournaments/') && init?.method === 'DELETE') {
          return new Response(JSON.stringify({ error: 'unavailable' }), { status: 500, headers: { 'Content-Type': 'application/json' } });
        }
        return new Response(JSON.stringify({ error: 'not_found' }), { status: 404, headers: { 'Content-Type': 'application/json' } });
      }),
    );

    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Abrir menu' }));
    fireEvent.click(screen.getByRole('button', { name: /Torneios/ }));
    expect(await screen.findByText('Remoto Open')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].overviewDelete }));
    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].overviewDeleteYes }));
    expect(await screen.findByText(COPY['pt-BR'].overviewDeleteFailed)).toBeInTheDocument();
    expect(screen.getByText('Remoto Open')).toBeInTheDocument();
    expect(screen.queryByText(COPY['pt-BR'].overviewDeleted)).not.toBeInTheDocument();
  });

  it('clears remote tournaments and leaves an active test tournament after Super-Admin logout', async () => {
    rs.stubGlobal(
      'fetch',
      rs.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.includes('/api/admin/session') && (!init?.method || init.method === 'GET')) {
          return new Response(JSON.stringify({ ok: true, isSuperAdmin: true }), { status: 200, headers: { 'Content-Type': 'application/json' } });
        }
        if (url.includes('/api/admin/session') && init?.method === 'DELETE') {
          return new Response(JSON.stringify({ ok: true, isSuperAdmin: false }), { status: 200, headers: { 'Content-Type': 'application/json' } });
        }
        if (url.includes('/api/tournaments') && (!init?.method || init.method === 'GET')) {
          return new Response(
            JSON.stringify({
              ok: true,
              tournaments: [
                {
                  id: 'test-remote',
                  slug: 'test-remote',
                  title: 'Teste Remoto',
                  eventDate: '2026-12-25',
                  format: 'mexicano',
                  status: 'draft',
                  playerCount: 4,
                  groupCount: 0,
                  isTest: true,
                },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        return new Response(JSON.stringify({ error: 'not_found' }), { status: 404, headers: { 'Content-Type': 'application/json' } });
      }),
    );

    render(<App />);
    startNamedTournament('Clube Open');
    fireEvent.click(screen.getByRole('button', { name: 'Abrir menu' }));
    fireEvent.click(screen.getByRole('button', { name: /Torneios/ }));
    expect(await screen.findByText(COPY['pt-BR'].overviewCreateTest)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].overviewCreateTest }));
    startNamedTournament('Teste Local');
    fireEvent.click(screen.getByRole('button', { name: 'Substituir torneio' }));
    expect(await screen.findByText(COPY['pt-BR'].testBannerTitle)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Abrir menu' }));
    await waitFor(() => expect(document.querySelector('[data-menu-signout="1"]')).not.toBeNull());
    fireEvent.click(document.querySelector('[data-menu-signout="1"]') as HTMLElement);
    // Signing out closes the menu right away, so the account summary disappears before the
    // asynchronous logout finishes. Wait for the logout itself: the active test tournament is
    // replaced by the remaining non-test tournament (or cleared) only after logout completes.
    const storedIsTest = () =>
      (JSON.parse(window.localStorage.getItem(SESSION_KEY) ?? '{}') as { tournament?: { isTest?: boolean } | null }).tournament
        ?.isTest === true;
    await waitFor(() => {
      expect(storedIsTest()).toBe(false);
    });
    expect(document.querySelector('[data-menu-account="1"]')).toBeNull();
    expect(screen.queryByText(COPY['pt-BR'].testBannerTitle)).not.toBeInTheDocument();
    expect(screen.queryByText('Teste Remoto')).not.toBeInTheDocument();
    const stored = JSON.parse(window.localStorage.getItem(SESSION_KEY) ?? '{}') as { tournament?: { title?: string; isTest?: boolean } | null };
    expect(stored.tournament?.isTest === true).toBe(false);
    void CATALOG_KEY;
  });

  it('shows winner podiums, group color badges, public result links, and Winners filter for completed tournaments', async () => {
    rs.stubGlobal(
      'fetch',
      rs.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/api/admin/session')) {
          return new Response(JSON.stringify({ ok: true, isSuperAdmin: false }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        if (url.includes('/api/tournaments')) {
          return new Response(
            JSON.stringify({
              ok: true,
              tournaments: [
                {
                  id: 'done-grouped',
                  slug: 'open-dezembro',
                  title: 'Open de Dezembro',
                  eventDate: '2026-12-22',
                  format: 'mexicano',
                  status: 'completed',
                  playerCount: 12,
                  groupCount: 2,
                  isTest: false,
                  podium: [
                    { groupId: 'g1', groupName: 'Grupo A', groupColor: 'amber', places: ['Ana Silva', 'Bruno Lima', 'Carla Souza'] },
                    { groupId: 'g2', groupName: 'Grupo B', groupColor: 'teal', places: ['Eva Costa', 'Fabio Reis', 'Gabi Nunes'] },
                  ],
                },
                {
                  id: 'done-legacy',
                  slug: 'open-novembro',
                  title: 'Open Antigo',
                  eventDate: '2026-11-15',
                  format: 'americano',
                  status: 'completed',
                  playerCount: 8,
                  groupCount: 0,
                  isTest: false,
                },
                {
                  id: 'still-live',
                  slug: 'open-hoje',
                  title: 'Open Ao Vivo',
                  eventDate: '2026-12-28',
                  format: 'mexicano',
                  status: 'live',
                  playerCount: 8,
                  groupCount: 0,
                  isTest: false,
                },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        return new Response(JSON.stringify({ error: 'not_found' }), { status: 404, headers: { 'Content-Type': 'application/json' } });
      }),
    );

    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Abrir menu' }));
    fireEvent.click(screen.getByRole('button', { name: /Torneios/ }));

    expect(await screen.findByText('Open de Dezembro')).toBeInTheDocument();
    expect(screen.getByText('Open Ao Vivo')).toBeInTheDocument();
    expect(screen.getByText('Open Antigo')).toBeInTheDocument();

    // Completed tournament with podium shows colored groups, top 3 places, and direct public results link.
    const doneCard = document.querySelector('[data-overview-item="done-grouped"]') as HTMLElement;
    expect(doneCard.querySelector('[data-overview-podium="done-grouped"]')).not.toBeNull();
    expect(doneCard.textContent).toContain('Grupo A');
    expect(doneCard.textContent).toContain('🏆 1º Ana Silva');
    expect(doneCard.textContent).toContain('2º Bruno Lima');
    expect(doneCard.textContent).toContain('3º Carla Souza');
    expect(doneCard.textContent).toContain('Grupo B');
    const resultLink = doneCard.querySelector('[data-overview-result-link="done-grouped"]') as HTMLAnchorElement;
    expect(resultLink).not.toBeNull();
    expect(resultLink.getAttribute('href')).toBe('/t/open-dezembro');

    // Older completed tournament without podium degrades gracefully (no podium block, still has public results link).
    const legacyCard = document.querySelector('[data-overview-item="done-legacy"]') as HTMLElement;
    expect(legacyCard.querySelector('[data-overview-podium]')).toBeNull();
    expect(legacyCard.querySelector('[data-overview-result-link="done-legacy"]')?.getAttribute('href')).toBe('/t/open-novembro');

    // Live tournament shows neither podium nor public results link.
    const liveCard = document.querySelector('[data-overview-item="still-live"]') as HTMLElement;
    expect(liveCard.querySelector('[data-overview-podium]')).toBeNull();
    expect(liveCard.querySelector('[data-overview-result-link]')).toBeNull();

    // Winners filter pill filters chronologically to completed/archived tournaments only.
    const winnersPill = document.querySelector('[data-overview-filter-winners="1"]') as HTMLButtonElement;
    expect(winnersPill).not.toBeNull();
    fireEvent.click(winnersPill);
    expect(screen.getByText('Open de Dezembro')).toBeInTheDocument();
    expect(screen.getByText('Open Antigo')).toBeInTheDocument();
    expect(screen.queryByText('Open Ao Vivo')).not.toBeInTheDocument();
  });
});
