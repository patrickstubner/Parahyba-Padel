import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, rs } from '@rstest/core';
import { App } from './App.tsx';
import { COPY, LOCALES } from './i18n.ts';
import { SESSION_KEY } from './state/storage.ts';

const pt = COPY['pt-BR'];

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

/** Fake backend: anonymous session until a successful email + password login. */
function stubBackend(options: { role?: 'admin' | 'organizer' } = {}) {
  const role = options.role ?? 'organizer';
  const state = { signedIn: false };
  const mock = rs.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.includes('/api/admin/session') && init?.method === 'POST') {
      const body = JSON.parse(String(init.body)) as { email?: string; password?: string };
      if (body.email === 'organizer@example.com' && body.password === 'a-long-password') {
        state.signedIn = true;
        return json({
          ok: true,
          isSuperAdmin: role === 'admin',
          signedIn: true,
          role,
          email: 'organizer@example.com',
          displayName: 'Org Person',
        });
      }
      return json({ error: 'unauthorized' }, 401);
    }
    if (url.includes('/api/admin/session')) {
      return json({
        ok: true,
        isSuperAdmin: state.signedIn && role === 'admin',
        signedIn: state.signedIn,
        role: state.signedIn ? role : null,
        email: state.signedIn ? 'organizer@example.com' : null,
        displayName: state.signedIn ? 'Org Person' : null,
      });
    }
    if (url.includes('/api/tournaments')) {
      return json({ ok: true, tournaments: [] });
    }
    return json({ error: 'not_found' }, 404);
  });
  rs.stubGlobal('fetch', mock);
  return { mock, state };
}

function addPlayers(names: string[]) {
  for (const name of names) {
    fireEvent.change(screen.getByLabelText(pt.playerName), { target: { value: name } });
    fireEvent.click(screen.getByRole('button', { name: pt.addPlayer }));
  }
}

function openMenu() {
  fireEvent.click(screen.getByRole('button', { name: pt.openMenu }));
}

function closeMenuIfOpen() {
  const close = screen.queryByRole('button', { name: pt.closeMenu });
  if (close) {
    fireEvent.click(close);
  }
}

function clickMenu(selector: string) {
  openMenu();
  fireEvent.click(document.querySelector(selector) as HTMLElement);
}

function expectSingleActive(selector: string) {
  openMenu();
  const menu = document.querySelector('.pp-menu') as HTMLElement;
  expect(menu).not.toBeNull();
  const marked = new Set(Array.from(menu.querySelectorAll('.is-active, [aria-current="page"]')));
  expect(menu.querySelectorAll('.is-active').length).toBe(1);
  expect(menu.querySelectorAll('[aria-current="page"]').length).toBe(1);
  expect(marked.size).toBe(1);
  const item = document.querySelector(selector) as HTMLElement;
  expect(item).not.toBeNull();
  expect(item.classList.contains('is-active')).toBe(true);
  expect(item.getAttribute('aria-current')).toBe('page');
  closeMenuIfOpen();
}

/** Starts a local tournament and reopens it as an unauthenticated spectator on /t/:slug. */
async function openSpectatorTournament(): Promise<string> {
  const view = render(<App />);
  addPlayers(['Lucas M.', 'Rafael S.', 'Camila R.', 'Bruno T.']);
  fireEvent.click(screen.getByRole('button', { name: pt.prepareTournament }));
  fireEvent.click(screen.getByRole('button', { name: /Iniciar torneio/ }));
  await waitFor(() => expect(document.querySelector('[data-live-matches="1"]')).not.toBeNull());
  const saved = JSON.parse(window.localStorage.getItem(SESSION_KEY) ?? '{}') as { tournament?: { slug?: string; id?: string } };
  const slug = saved.tournament?.slug ?? saved.tournament?.id ?? '';
  view.unmount();
  window.history.replaceState({}, '', '/t/' + slug);
  render(<App />);
  await waitFor(() => expect(document.querySelector('[data-live-matches="1"]')).not.toBeNull());
  return slug;
}

describe('spectator menu direct sign-in', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.history.replaceState({}, '', '/');
    stubBackend();
  });

  afterEach(() => {
    cleanup();
    rs.unstubAllGlobals();
    window.history.replaceState({}, '', '/');
  });

  it('shows "Sign in" instead of the organizer access help in the spectator menu', async () => {
    await openSpectatorTournament();
    openMenu();
    const item = document.querySelector('[data-menu-access="1"]') as HTMLElement;
    expect(item).not.toBeNull();
    expect(item.textContent ?? '').toContain(pt.adminNav);
    expect(item.textContent ?? '').toContain(pt.adminNavDetail);
    const menuText = (document.querySelector('.pp-menu') as HTMLElement).textContent ?? '';
    expect(menuText).not.toContain('Acesso de organizador');
    expect(menuText).not.toContain('Link único ou código QR');
    expect(document.querySelector('[data-access-info="1"]')).toBeNull();
  });

  it('opens the email + password login page from the spectator menu and keeps the shared URL', async () => {
    const slug = await openSpectatorTournament();
    clickMenu('[data-menu-access="1"]');
    await waitFor(() => expect(document.querySelector('[data-spectator-signin="1"]')).not.toBeNull());
    expect(document.querySelector('[data-admin-login="1"]')).not.toBeNull();
    expect(screen.getByLabelText(pt.loginEmailLabel)).toBeInTheDocument();
    expect(screen.getByLabelText(pt.loginPasswordLabel)).toBeInTheDocument();
    expect(document.querySelector('[data-live-matches="1"]')).toBeNull();
    expect(window.location.pathname).toBe('/t/' + slug);
    expectSingleActive('[data-menu-access="1"]');
  });

  it('returns from the spectator sign-in page to the shared tournament via back and via cancel', async () => {
    const slug = await openSpectatorTournament();
    clickMenu('[data-menu-access="1"]');
    await waitFor(() => expect(document.querySelector('[data-spectator-signin="1"]')).not.toBeNull());
    fireEvent.click(document.querySelector('[data-app-back="1"]') as HTMLElement);
    await waitFor(() => expect(document.querySelector('[data-live-matches="1"]')).not.toBeNull());
    expect(document.querySelector('[data-spectator-signin="1"]')).toBeNull();
    expect(window.location.pathname).toBe('/t/' + slug);
    expectSingleActive('[data-menu-current="1"]');

    clickMenu('[data-menu-access="1"]');
    await waitFor(() => expect(document.querySelector('[data-spectator-signin="1"]')).not.toBeNull());
    fireEvent.click(screen.getByRole('button', { name: pt.overviewDeleteNo }));
    await waitFor(() => expect(document.querySelector('[data-live-matches="1"]')).not.toBeNull());
    expect(window.location.pathname).toBe('/t/' + slug);
    expectSingleActive('[data-menu-current="1"]');
  });

  it('switches directly between the spectator sign-in page and the version history with one active item', async () => {
    await openSpectatorTournament();
    clickMenu('[data-menu-access="1"]');
    await waitFor(() => expect(document.querySelector('[data-spectator-signin="1"]')).not.toBeNull());
    clickMenu('[data-menu-version-link="1"]');
    await waitFor(() => expect(document.querySelector('[data-app-page="versions"]')).not.toBeNull());
    expect(document.querySelector('[data-spectator-signin="1"]')).toBeNull();
    expectSingleActive('[data-menu-version-link="1"]');
  });

  it('shows the subtle one-time link / QR code hint below the login form', async () => {
    await openSpectatorTournament();
    clickMenu('[data-menu-access="1"]');
    await waitFor(() => expect(document.querySelector('[data-spectator-signin="1"]')).not.toBeNull());
    const card = document.querySelector('[data-admin-login="1"]') as HTMLElement;
    const form = card.querySelector('form') as HTMLElement;
    const hint = card.querySelector('[data-login-invite-hint="1"]') as HTMLElement;
    expect(hint).not.toBeNull();
    expect(hint.textContent).toBe(pt.loginInviteHint);
    expect(form.compareDocumentPosition(hint) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('shows the hint on the regular /admin sign-in page as well', async () => {
    render(<App />);
    clickMenu('[data-menu-admin="1"]');
    await waitFor(() => expect(document.querySelector('[data-admin-login="1"]')).not.toBeNull());
    expect(document.querySelector('[data-login-invite-hint="1"]')?.textContent).toBe(pt.loginInviteHint);
  });

  it('keeps a wrong password on the spectator sign-in page with an error', async () => {
    const slug = await openSpectatorTournament();
    clickMenu('[data-menu-access="1"]');
    await waitFor(() => expect(document.querySelector('[data-spectator-signin="1"]')).not.toBeNull());
    fireEvent.change(screen.getByLabelText(pt.loginEmailLabel), { target: { value: 'organizer@example.com' } });
    fireEvent.change(screen.getByLabelText(pt.loginPasswordLabel), { target: { value: 'wrong-password' } });
    fireEvent.click(screen.getByRole('button', { name: pt.adminLogin }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(pt.adminLoginFailed));
    expect(window.location.pathname).toBe('/t/' + slug);
    expect(document.querySelector('[data-spectator-signin="1"]')).not.toBeNull();
  });

  for (const role of ['organizer', 'admin'] as const) {
    it(`signs in a ${role} from the shared tournament link and recognizes the session`, async () => {
      cleanup();
      rs.unstubAllGlobals();
      const { mock } = stubBackend({ role });
      await openSpectatorTournament();
      clickMenu('[data-menu-access="1"]');
      await waitFor(() => expect(document.querySelector('[data-spectator-signin="1"]')).not.toBeNull());
      fireEvent.change(screen.getByLabelText(pt.loginEmailLabel), { target: { value: 'organizer@example.com' } });
      fireEvent.change(screen.getByLabelText(pt.loginPasswordLabel), { target: { value: 'a-long-password' } });
      fireEvent.click(screen.getByRole('button', { name: pt.adminLogin }));
      await waitFor(() => expect(window.location.pathname).toBe('/'));
      expect(document.querySelector('[data-spectator-signin="1"]')).toBeNull();
      expect(document.querySelector('[data-spectator="1"]')).toBeNull();
      openMenu();
      await waitFor(() => {
        const account = document.querySelector('[data-menu-account="1"]');
        expect(account?.textContent ?? '').toContain('Org Person');
      });
      const roleText = document.querySelector('[data-menu-account-role="1"]')?.textContent ?? '';
      expect(roleText).toBe(role === 'admin' ? pt.roleAdministrator : pt.roleOrganizer);
      expect(document.querySelector('[data-menu-access="1"]')).toBeNull();
      const post = mock.mock.calls.find((call) => (call[1] as RequestInit | undefined)?.method === 'POST');
      expect(post).toBeTruthy();
    });
  }

  it('translates the hint into all 11 languages without sharp s or Super Admin wording', () => {
    expect(LOCALES.length).toBe(11);
    for (const locale of LOCALES) {
      const hint = COPY[locale].loginInviteHint;
      expect(hint.trim().length).toBeGreaterThan(10);
      expect(hint).not.toContain('\u00df');
      expect(hint.toLowerCase()).not.toContain('super admin');
      expect(hint.toLowerCase()).not.toContain('super-admin');
    }
    expect(COPY.de.loginInviteHint).toContain('Einmal-Link oder QR-Code');
  });
});
