import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, rs } from '@rstest/core';
import { App } from './App.tsx';
import { COPY } from './i18n.ts';

const TOKEN = 'B'.repeat(43);

function addPlayers(names: string[]) {
  for (const name of names) {
    fireEvent.change(screen.getByLabelText(COPY['pt-BR'].playerName), { target: { value: name } });
    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].addPlayer }));
  }
}

describe('organizer invite UI', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.history.replaceState({}, '', '/');
    rs.stubGlobal(
      'fetch',
      rs.fn(async () => new Response('<!doctype html>', { status: 200, headers: { 'Content-Type': 'text/html' } })),
    );
  });

  afterEach(() => {
    rs.unstubAllGlobals();
    window.history.replaceState({}, '', '/');
  });

  it('opens the invite manager from the menu and creates a local share card with QR and share links', async () => {
    render(<App />);
    addPlayers(['Lucas M.', 'Rafael S.', 'Camila R.', 'Bruno T.']);
    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].prepareTournament }));
    fireEvent.click(screen.getByRole('button', { name: 'Abrir menu' }));
    fireEvent.click(document.querySelector('[data-menu-invite="1"]') as HTMLElement);
    expect(await screen.findByText(COPY['pt-BR'].invitePanelTitle)).toBeInTheDocument();
    expect(screen.getByText(COPY['pt-BR'].inviteApiUnavailable)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(COPY['pt-BR'].inviteNameAria), { target: { value: 'Bia Santos' } });
    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].inviteCreate }));
    expect(await screen.findByText('Bia Santos')).toBeInTheDocument();
    if (!document.querySelector('[data-invite-qr="1"]')) {
      fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].inviteQrShare }));
    }
    expect(document.querySelector('[data-invite-qr="1"]')).not.toBeNull();
    const link = document.querySelector('[data-invite-link="1"]') as HTMLElement;
    expect(link.getAttribute('data-invite-link-value') ?? '').toContain('#token=');
    expect(link.getAttribute('data-invite-link-value') ?? '').not.toContain('?token=');
    expect(document.querySelector('[data-invite-whatsapp="1"]')?.getAttribute('href') ?? '').toContain('https://wa.me/?text=');
    expect(document.querySelector('[data-invite-mail="1"]')?.getAttribute('href') ?? '').toContain('mailto:');
    expect(screen.queryByText('Simular abertura')).not.toBeInTheDocument();
    expect(screen.queryByText('Einmal-Link hier testen')).not.toBeInTheDocument();
  });

  it('renders the read-only confirm screen from a fragment token and never writes spectator storage', async () => {
    window.history.replaceState({}, '', `/t/club-open/einladen#token=${TOKEN}`);
    rs.stubGlobal(
      'fetch',
      rs.fn(async (input: RequestInfo) => {
        const url = String(input);
        if (url.includes('/api/health')) {
          return new Response(JSON.stringify({ status: 'ok' }), { status: 200, headers: { 'Content-Type': 'application/json' } });
        }
        if (url.includes('/api/auth/invite/preview')) {
          return new Response(
            JSON.stringify({
              ok: true,
              tournament: { slug: 'club-open', title: 'Club Open' },
              organizer: { name: 'Bia Santos', role: 'co_organizer' },
              kind: 'link',
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        return new Response(JSON.stringify({ error: 'not_found' }), { status: 404 });
      }),
    );
    render(<App />);
    expect(await screen.findByText(COPY['pt-BR'].inviteConfirmTitle)).toBeInTheDocument();
    expect(screen.getByText('Bia Santos')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: COPY['pt-BR'].inviteActivate })).toBeInTheDocument();
    await waitFor(() => {
      expect(window.location.hash).toBe('');
    });
    expect(window.localStorage.getItem('parahyba-padel-session-v1')).toBeNull();
  });

  it('keeps the activation screen on done after a successful redeem', async () => {
    window.history.replaceState({}, '', `/t/club-open/einladen#token=${TOKEN}`);
    rs.stubGlobal(
      'fetch',
      rs.fn(async (input: RequestInfo) => {
        const url = String(input);
        if (url.includes('/api/health')) {
          return new Response(JSON.stringify({ status: 'ok' }), { status: 200, headers: { 'Content-Type': 'application/json' } });
        }
        if (url.includes('/api/auth/invite/preview') || url.includes('/api/auth/invite/redeem')) {
          return new Response(
            JSON.stringify({
              ok: true,
              tournament: { slug: 'club-open', title: 'Club Open' },
              organizer: { name: 'Bia Santos', role: 'co_organizer' },
              kind: 'link',
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        return new Response(JSON.stringify({ error: 'not_found' }), { status: 404, headers: { 'Content-Type': 'application/json' } });
      }),
    );
    render(<App />);
    expect(await screen.findByText(COPY['pt-BR'].inviteConfirmTitle)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].inviteActivate }));
    expect(await screen.findByText(COPY['pt-BR'].inviteActivated)).toBeInTheDocument();
    await waitFor(() => {
      expect(document.querySelector('[data-activation-state="done"]')).not.toBeNull();
    });
    expect(document.querySelector('[data-activation-state="dead"]')).toBeNull();
    expect(screen.queryByText(COPY['pt-BR'].inviteDeadUsed)).not.toBeInTheDocument();
  });

  it('strips a later #token= hashchange on the invite route', async () => {
    window.history.replaceState({}, '', `/t/club-open/einladen#token=${TOKEN}`);
    rs.stubGlobal(
      'fetch',
      rs.fn(async (input: RequestInfo) => {
        const url = String(input);
        if (url.includes('/api/health')) {
          return new Response(JSON.stringify({ status: 'ok' }), { status: 200, headers: { 'Content-Type': 'application/json' } });
        }
        if (url.includes('/api/auth/invite/preview')) {
          return new Response(
            JSON.stringify({
              ok: true,
              tournament: { slug: 'club-open', title: 'Club Open' },
              organizer: { name: 'Bia Santos', role: 'co_organizer' },
              kind: 'link',
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        return new Response(JSON.stringify({ error: 'not_found' }), { status: 404, headers: { 'Content-Type': 'application/json' } });
      }),
    );
    render(<App />);
    expect(await screen.findByText(COPY['pt-BR'].inviteConfirmTitle)).toBeInTheDocument();
    window.location.hash = `#token=${'C'.repeat(43)}`;
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    await waitFor(() => {
      expect(window.location.hash).toBe('');
    });
  });

  it('offers direct sign-in on spectator routes without demo toggles', () => {
    window.history.replaceState({}, '', '/t/club-open');
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].openMenu }));
    fireEvent.click(document.querySelector('[data-menu-access="1"]') as HTMLElement);
    expect(document.querySelector('[data-admin-login="1"]')).not.toBeNull();
    expect(screen.getByLabelText(COPY['pt-BR'].loginEmailLabel)).toBeInTheDocument();
    expect(screen.getByLabelText(COPY['pt-BR'].loginPasswordLabel)).toBeInTheDocument();
    expect(screen.queryByText(/Demo:/)).not.toBeInTheDocument();
  });
});
