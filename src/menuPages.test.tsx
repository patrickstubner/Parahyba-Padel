import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, rs } from '@rstest/core';
import { App } from './App.tsx';
import { COPY } from './i18n.ts';
import { APP_VERSION } from './version.ts';
import { SESSION_KEY } from './state/storage.ts';
import { activeMenuTarget } from './ui/AppMenu.tsx';

const pt = COPY['pt-BR'];

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function stubSession(role: 'admin' | null) {
  rs.stubGlobal(
    'fetch',
    rs.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/admin/session')) {
        return json({
          ok: true,
          isSuperAdmin: role === 'admin',
          signedIn: role !== null,
          role,
          email: role ? 'person@example.com' : null,
          displayName: role ? 'Person' : null,
        });
      }
      if (url.includes('/api/admin/users')) {
        return json({ ok: true, users: [] });
      }
      return json({ error: 'not_found' }, 404);
    }),
  );
}

function addPlayers(names: string[]) {
  for (const name of names) {
    fireEvent.change(screen.getByLabelText(pt.playerName), { target: { value: name } });
    fireEvent.click(screen.getByRole('button', { name: pt.addPlayer }));
  }
}

function openMenu() {
  const toggle = screen.getByRole('button', { name: pt.openMenu });
  fireEvent.click(toggle);
}

function closeMenuIfOpen() {
  const close = screen.queryByRole('button', { name: pt.closeMenu });
  if (close) {
    fireEvent.click(close);
  }
}

/** Counts menu entries marked active, by class and by aria-current. */
function activeMenuEntries(): { classes: number; aria: number; marked: Element[] } {
  const menu = document.querySelector('.pp-menu') as HTMLElement;
  expect(menu).not.toBeNull();
  const classes = menu.querySelectorAll('.is-active').length;
  const aria = menu.querySelectorAll('[aria-current="page"]').length;
  const marked = Array.from(menu.querySelectorAll('.is-active, [aria-current="page"]'));
  return { classes, aria, marked };
}

function expectSingleActive(selector: string | null) {
  openMenu();
  const { classes, aria, marked } = activeMenuEntries();
  expect(classes).toBeLessThanOrEqual(1);
  expect(aria).toBeLessThanOrEqual(1);
  const unique = new Set(marked);
  expect(unique.size).toBeLessThanOrEqual(1);
  if (selector) {
    expect(classes).toBe(1);
    expect(aria).toBe(1);
    const item = document.querySelector(selector) as HTMLElement;
    expect(item).not.toBeNull();
    expect(item.classList.contains('is-active')).toBe(true);
    expect(item.getAttribute('aria-current')).toBe('page');
  } else {
    expect(classes).toBe(0);
    expect(aria).toBe(0);
  }
  closeMenuIfOpen();
}

function setupVisible(): boolean {
  return document.querySelector('[data-setup-datetime="1"]') !== null;
}

function clickMenu(selector: string) {
  openMenu();
  fireEvent.click(document.querySelector(selector) as HTMLElement);
}

function back() {
  fireEvent.click(document.querySelector('[data-app-back="1"]') as HTMLElement);
}

describe('menu items as dedicated pages', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.history.replaceState({}, '', '/');
    stubSession(null);
  });

  afterEach(() => {
    cleanup();
    rs.unstubAllGlobals();
    window.history.replaceState({}, '', '/');
  });

  it('resolves exactly one active menu target for every view and menu page', () => {
    const pages = ['system', 'versions', 'users', 'photos', 'invite', 'admin'] as const;
    for (const view of ['setup', 'overview', 'live', 'tv'] as const) {
      for (const page of pages) {
        expect(activeMenuTarget(view, page, false)).toBe(page);
        expect(activeMenuTarget(view, page, true)).toBe(page);
      }
      expect(activeMenuTarget(view, null, true)).toBe('admin');
    }
    expect(activeMenuTarget('setup', null, false)).toBe('setup');
    expect(activeMenuTarget('overview', null, false)).toBe('overview');
    expect(activeMenuTarget('tv', null, false)).toBe('tv');
    expect(activeMenuTarget('live', null, false)).toBe('current');
    expect(activeMenuTarget('setup', null, false, true)).toBe('current');
    expect(activeMenuTarget('tv', null, false, true)).toBe('tv');
  });

  it('renders system, photos, invite, versions and sign-in as dedicated pages without the setup screen behind', async () => {
    render(<App />);
    expect(setupVisible()).toBe(true);
    expectSingleActive('[data-menu-setup="1"]');

    const cases: Array<[string, string, () => boolean]> = [
      ['[data-menu-sys="1"]', '[data-menu-sys="1"]', () => document.querySelector('[data-app-page="system"]') !== null],
      ['[data-menu-photos="1"]', '[data-menu-photos="1"]', () => document.querySelector('[data-app-page="photos"]') !== null],
      ['[data-menu-invite="1"]', '[data-menu-invite="1"]', () => document.querySelector('[data-app-page="invite"]') !== null],
      ['[data-menu-version-link="1"]', '[data-menu-version-link="1"]', () => document.querySelector('[data-app-page="versions"]') !== null],
      ['[data-menu-admin="1"]', '[data-menu-admin="1"]', () => document.querySelector('[data-admin-login="1"]') !== null],
    ];
    for (const [trigger, activeSelector, visible] of cases) {
      clickMenu(trigger);
      await waitFor(() => expect(visible()).toBe(true));
      expect(setupVisible()).toBe(false);
      expect(document.querySelector('[data-invite-sheet="1"]')).toBeNull();
      expect(document.querySelector('[aria-modal="true"]')).toBeNull();
      expectSingleActive(activeSelector);
      if (trigger === '[data-menu-admin="1"]') {
        fireEvent.click(screen.getByRole('button', { name: pt.overviewDeleteNo }));
      } else {
        back();
      }
      await waitFor(() => expect(setupVisible()).toBe(true));
      expectSingleActive('[data-menu-setup="1"]');
    }
  });

  it('switches directly between menu pages and returns to the previous main view', async () => {
    render(<App />);
    clickMenu('[data-menu-overview="1"]');
    await waitFor(() => expect(document.querySelector('[data-overview-create="1"]')).not.toBeNull());
    expectSingleActive('[data-menu-overview="1"]');

    clickMenu('[data-menu-sys="1"]');
    await waitFor(() => expect(document.querySelector('[data-app-page="system"]')).not.toBeNull());
    expect(document.querySelector('[data-overview-create="1"]')).toBeNull();
    expectSingleActive('[data-menu-sys="1"]');

    clickMenu('[data-menu-photos="1"]');
    await waitFor(() => expect(document.querySelector('[data-app-page="photos"]')).not.toBeNull());
    expect(document.querySelector('[data-app-page="system"]')).toBeNull();
    expectSingleActive('[data-menu-photos="1"]');

    clickMenu('[data-menu-invite="1"]');
    expect(await screen.findByText(pt.invitePanelTitle)).toBeInTheDocument();
    expect(document.querySelector('[data-app-page="photos"]')).toBeNull();
    expect(document.querySelector('[data-invite-sheet="1"]')).toBeNull();
    expectSingleActive('[data-menu-invite="1"]');

    clickMenu('[data-menu-version-link="1"]');
    await waitFor(() => expect(document.querySelector('[data-app-page="versions"]')).not.toBeNull());
    expect(document.querySelector('[data-app-page="invite"]')).toBeNull();
    expectSingleActive('[data-menu-version-link="1"]');

    clickMenu('[data-menu-admin="1"]');
    await waitFor(() => expect(document.querySelector('[data-admin-login="1"]')).not.toBeNull());
    expect(document.querySelector('[data-app-page="versions"]')).toBeNull();
    expectSingleActive('[data-menu-admin="1"]');

    clickMenu('[data-menu-overview="1"]');
    await waitFor(() => expect(document.querySelector('[data-overview-create="1"]')).not.toBeNull());
    expect(document.querySelector('[data-admin-login="1"]')).toBeNull();
    expect(window.location.pathname).toBe('/');
    expectSingleActive('[data-menu-overview="1"]');

    clickMenu('[data-menu-sys="1"]');
    await waitFor(() => expect(document.querySelector('[data-app-page="system"]')).not.toBeNull());
    back();
    await waitFor(() => expect(document.querySelector('[data-overview-create="1"]')).not.toBeNull());
    expectSingleActive('[data-menu-overview="1"]');
  });

  it('returns from photo management to system status only when opened from there', async () => {
    render(<App />);
    clickMenu('[data-menu-sys="1"]');
    await waitFor(() => expect(document.querySelector('[data-sys-manage-photos="1"]')).not.toBeNull());
    fireEvent.click(document.querySelector('[data-sys-manage-photos="1"]') as HTMLElement);
    await waitFor(() => expect(document.querySelector('[data-app-page="photos"]')).not.toBeNull());
    expectSingleActive('[data-menu-photos="1"]');
    back();
    await waitFor(() => expect(document.querySelector('[data-app-page="system"]')).not.toBeNull());

    clickMenu('[data-menu-photos="1"]');
    await waitFor(() => expect(document.querySelector('[data-app-page="photos"]')).not.toBeNull());
    back();
    await waitFor(() => expect(setupVisible()).toBe(true));
  });

  it('keeps the live tournament and TV mode behind menu pages and marks only the matching entry', async () => {
    render(<App />);
    addPlayers(['Lucas M.', 'Rafael S.', 'Camila R.', 'Bruno T.']);
    fireEvent.click(screen.getByRole('button', { name: pt.prepareTournament }));
    fireEvent.click(screen.getByRole('button', { name: /Iniciar torneio/ }));
    await waitFor(() => expect(document.querySelector('[data-live-matches="1"]')).not.toBeNull());
    expectSingleActive('[data-menu-current="1"]');

    clickMenu('[data-menu-version-link="1"]');
    await waitFor(() => expect(document.querySelector('[data-app-page="versions"]')).not.toBeNull());
    expect(document.querySelector('[data-live-matches="1"]')).toBeNull();
    expectSingleActive('[data-menu-version-link="1"]');
    back();
    await waitFor(() => expect(document.querySelector('[data-live-matches="1"]')).not.toBeNull());

    clickMenu('[data-menu-tv="1"]');
    await waitFor(() => expect(document.querySelector('[data-tv-mode="1"]')).not.toBeNull());
    expectSingleActive('[data-menu-tv="1"]');
    clickMenu('[data-menu-invite="1"]');
    await waitFor(() => expect(document.querySelector('[data-app-page="invite"]')).not.toBeNull());
    expect(document.querySelector('[data-tv-mode="1"]')).toBeNull();
    expectSingleActive('[data-menu-invite="1"]');
    back();
    await waitFor(() => expect(document.querySelector('[data-tv-mode="1"]')).not.toBeNull());
    expectSingleActive('[data-menu-tv="1"]');
  });

  it('shows user management as a dedicated page for administrators', async () => {
    stubSession('admin');
    render(<App />);
    await waitFor(async () => {
      openMenu();
      const found = document.querySelector('[data-menu-users="1"]');
      closeMenuIfOpen();
      expect(found).not.toBeNull();
    });
    clickMenu('[data-menu-users="1"]');
    await waitFor(() => expect(document.querySelector('[data-user-management="1"]')).not.toBeNull());
    expect(setupVisible()).toBe(false);
    expectSingleActive('[data-menu-users="1"]');
    // Signed-in users see the combined sign-out entry with account and role, never a second top card.
    openMenu();
    const signOut = document.querySelector('[data-menu-signout="1"]') as HTMLElement;
    expect(signOut).not.toBeNull();
    expect(signOut.querySelector('[data-menu-account="1"]')).not.toBeNull();
    expect(document.querySelectorAll('[data-menu-account="1"]').length).toBe(1);
    expect(signOut.textContent ?? '').toContain(pt.adminLogout);
    expect(signOut.textContent ?? '').toContain('Person');
    closeMenuIfOpen();
    fireEvent.click(screen.getByRole('button', { name: pt.usersBack }));
    await waitFor(() => expect(setupVisible()).toBe(true));
  });

  it('shows the spectator sign-in as a dedicated page that returns to the shared tournament', async () => {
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
    expectSingleActive('[data-menu-current="1"]');
    clickMenu('[data-menu-access="1"]');
    await waitFor(() => expect(document.querySelector('[data-spectator-signin="1"]')).not.toBeNull());
    expect(document.querySelector('[data-admin-login="1"]')).not.toBeNull();
    expect(window.location.pathname).toBe('/t/' + slug);
    expect(document.querySelector('[data-live-matches="1"]')).toBeNull();
    expectSingleActive('[data-menu-access="1"]');
    back();
    await waitFor(() => expect(document.querySelector('[data-live-matches="1"]')).not.toBeNull());
    expectSingleActive('[data-menu-current="1"]');

    clickMenu('[data-menu-version-link="1"]');
    await waitFor(() => expect(document.querySelector('[data-app-page="versions"]')).not.toBeNull());
    expect(document.querySelector('[data-live-matches="1"]')).toBeNull();
    expectSingleActive('[data-menu-version-link="1"]');
    expect(screen.getByText(pt.versionsPageTitle)).toBeInTheDocument();
    expect(APP_VERSION.length).toBeGreaterThan(0);
  });

  it('closes the sign-in page when browser Back leaves /admin', async () => {
    render(<App />);
    clickMenu('[data-menu-admin="1"]');
    await waitFor(() => expect(document.querySelector('[data-admin-login="1"]')).not.toBeNull());
    expect(window.location.pathname).toBe('/admin');
    window.history.replaceState({}, '', '/');
    fireEvent(window, new PopStateEvent('popstate'));
    await waitFor(() => expect(document.querySelector('[data-admin-login="1"]')).toBeNull());
    expect(setupVisible()).toBe(true);
    expectSingleActive('[data-menu-setup="1"]');
  });

  it('renders the version history as a page, not as a dialog', async () => {
    render(<App />);
    clickMenu('[data-menu-version-link="1"]');
    await waitFor(() => expect(document.querySelector('[data-changelog-page="1"]')).not.toBeNull());
    expect((document.querySelector('[data-changelog-page="1"]') as HTMLElement).getAttribute('role')).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
