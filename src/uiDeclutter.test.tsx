import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, rs } from '@rstest/core';
import { App } from './App.tsx';
import { COPY } from './i18n.ts';
import { PICKER_ARM_DELAY_MS } from './ui/ScorePicker.tsx';

const pt = COPY['pt-BR'];

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

interface SessionStub {
  admin?: { isSuperAdmin: boolean; role: 'admin' | 'organizer'; name: string };
  organizer?: { name: string; role: 'owner' | 'co_organizer' };
}

function stubSessions(stub: SessionStub) {
  let adminSignedIn = Boolean(stub.admin);
  let organizerSignedIn = Boolean(stub.organizer);
  rs.stubGlobal(
    'fetch',
    rs.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (url.includes('/api/admin/session')) {
        if (method === 'DELETE') {
          adminSignedIn = false;
          return json({ ok: true, isSuperAdmin: false, signedIn: false });
        }
        if (adminSignedIn && stub.admin) {
          return json({
            ok: true,
            isSuperAdmin: stub.admin.isSuperAdmin,
            signedIn: true,
            role: stub.admin.role,
            email: 'person@example.com',
            displayName: stub.admin.name,
          });
        }
        return json({ ok: true, isSuperAdmin: false, signedIn: false, role: null, email: null, displayName: null });
      }
      if (url.includes('/api/auth/logout')) {
        organizerSignedIn = false;
        return json({ ok: true });
      }
      if (url.includes('/api/auth/session') && organizerSignedIn && stub.organizer) {
        return json({
          ok: true,
          isSuperAdmin: false,
          organizer: { id: 'org-2', name: stub.organizer.name, note: '', role: stub.organizer.role, status: 'active' },
          tournament: { slug: 'clube-open', title: 'Clube Open' },
        });
      }
      return json({ error: 'not_found' }, 404);
    }),
  );
}

function expectNoTopBanner() {
  expect(document.querySelector('[data-admin-session], [data-co-session], [data-header-user]')).toBeNull();
}

async function openMenu() {
  fireEvent.click(await screen.findByRole('button', { name: 'Abrir menu' }));
}

function addPlayers(names: string[]) {
  for (const name of names) {
    fireEvent.change(screen.getByLabelText(pt.playerName), { target: { value: name } });
    fireEvent.click(screen.getByRole('button', { name: pt.addPlayer }));
  }
}

function startLiveTournament() {
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: pt.totalMode }));
  fireEvent.change(screen.getByLabelText(pt.targetValue), { target: { value: '6' } });
  addPlayers(['Lucas M.', 'Rafael S.', 'Camila R.', 'Bruno T.', 'Mariana L.', 'Diego P.', 'Fernanda C.', 'Thiago A.']);
  fireEvent.click(screen.getByRole('button', { name: /Preparar torneio/ }));
  fireEvent.click(screen.getByRole('button', { name: /Iniciar torneio/ }));
}

function liveMatches(): HTMLElement[] {
  return [...document.querySelectorAll('[data-live-matches="1"] [data-match]')].filter(
    (node) => node.closest('[data-round-out="1"]') === null,
  ) as HTMLElement[];
}

function pickScore(match: HTMLElement, team: 'A' | 'B', value: string) {
  const field = within(match).getByRole('button', { name: 'Placar da dupla ' + team });
  fireEvent.pointerDown(field, { pointerType: 'mouse', pointerId: 1, button: 0, clientX: 40, clientY: 40 });
  const picker = screen.getByRole('listbox', { name: 'Escolher placar' });
  fireEvent.click(within(picker).getByRole('option', { name: value }));
}

function expectNoSteppers(scope: ParentNode) {
  expect(scope.querySelectorAll('.pp-sb')).toHaveLength(0);
  const buttons = [...scope.querySelectorAll('button')];
  expect(buttons.some((button) => /^(Mais|Menos) para a dupla/.test(button.getAttribute('aria-label') ?? ''))).toBe(false);
  expect(buttons.some((button) => ['+', '−', '-'].includes((button.textContent ?? '').trim()))).toBe(false);
}

function picker(): HTMLElement | null {
  return screen.queryByRole('listbox', { name: 'Escolher placar' });
}

describe('UI declutter: signed-in state lives in the menu', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.history.replaceState({}, '', '/');
  });

  afterEach(() => {
    cleanup();
    rs.unstubAllGlobals();
  });

  const cases: { label: string; stub: SessionStub; name: string; role: string }[] = [
    { label: 'admin', stub: { admin: { isSuperAdmin: true, role: 'admin', name: 'Admin Person' } }, name: 'Admin Person', role: pt.roleAdministrator },
    { label: 'organizer', stub: { admin: { isSuperAdmin: false, role: 'organizer', name: 'Org Person' } }, name: 'Org Person', role: pt.roleOrganizer },
    { label: 'co-organizer', stub: { organizer: { name: 'Camila R.', role: 'co_organizer' } }, name: 'Camila R.', role: pt.roleCoOrganizer },
  ];

  for (const item of cases) {
    it(`shows no top signed-in banner for a signed-in ${item.label}`, async () => {
      stubSessions(item.stub);
      render(<App />);
      await openMenu();
      await waitFor(() => {
        expect(document.querySelector('[data-menu-account="1"]')?.textContent ?? '').toContain(item.name);
      });
      expectNoTopBanner();
    });

    it(`shows the signed-in ${item.label} with role and Sign out in the menu, and restores Sign in after signing out`, async () => {
      stubSessions(item.stub);
      render(<App />);
      await openMenu();
      const account = await waitFor(() => {
        const element = document.querySelector('[data-menu-account="1"]');
        expect(element?.textContent ?? '').toContain(item.name);
        return element as HTMLElement;
      });
      expect(account.textContent ?? '').toContain(pt.menuAccountSignedIn);
      expect(document.querySelector('[data-menu-account-role="1"]')?.textContent).toBe(item.role);
      const signOut = document.querySelector('[data-menu-signout="1"]') as HTMLElement;
      expect(signOut).not.toBeNull();
      expect(signOut.textContent ?? '').toContain(pt.adminLogout);
      expect(signOut.textContent ?? '').not.toContain(pt.adminNav);

      fireEvent.click(signOut);
      // Signing out closes the menu; let the logout request settle before reopening it.
      await waitFor(() => expect(document.querySelector('[data-menu-signout="1"]')).toBeNull());
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 30));
      });
      await openMenu();
      await waitFor(() => {
        expect(document.querySelector('[data-menu-admin="1"]')?.textContent ?? '').toContain(pt.adminNav);
      });
      expect(document.querySelector('[data-menu-account="1"]')).toBeNull();
      expect(document.querySelector('[data-menu-signout="1"]')).toBeNull();
      expectNoTopBanner();
    });
  }
});

describe('UI declutter: score entry without stepper buttons', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.history.replaceState({}, '', '/');
    rs.stubGlobal('fetch', rs.fn(async () => json({ error: 'not_found' }, 404)));
  });

  afterEach(() => {
    cleanup();
    rs.unstubAllGlobals();
  });

  it('renders no +/- stepper buttons on live matches', () => {
    startLiveTournament();
    const matches = liveMatches();
    expect(matches.length).toBeGreaterThan(0);
    for (const match of matches) {
      expectNoSteppers(match);
      expect(within(match).getByRole('button', { name: 'Placar da dupla A' })).toBeInTheDocument();
      expect(within(match).getByRole('button', { name: 'Placar da dupla B' })).toBeInTheDocument();
    }
  });

  it('renders no +/- stepper buttons in the past-round inline score editor', () => {
    startLiveTournament();
    for (const match of liveMatches()) {
      pickScore(match, 'A', '6');
    }
    fireEvent.click(screen.getByRole('button', { name: `${pt.nextRound} →` }));
    fireEvent.click(screen.getByRole('button', { name: new RegExp(pt.pastRounds) }));
    const row = document.querySelector('[data-past-match]') as HTMLElement;
    expect(row).not.toBeNull();
    fireEvent.click(within(row).getByRole('button', { name: pt.editPastScore }));
    const editor = document.querySelector('[data-past-editor]') as HTMLElement;
    expect(editor).not.toBeNull();
    expectNoSteppers(editor);
    expect(within(editor).getByRole('button', { name: 'Placar da dupla A' })).toBeInTheDocument();
    expect(within(editor).getByRole('button', { name: pt.swapScore })).toBeInTheDocument();
  });
});

describe('UI declutter: 250ms score-picker hold', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.history.replaceState({}, '', '/');
    rs.stubGlobal('fetch', rs.fn(async () => json({ error: 'not_found' }, 404)));
    rs.useFakeTimers();
  });

  afterEach(() => {
    cleanup();
    rs.unstubAllGlobals();
    rs.useRealTimers();
  });

  function advance(ms: number) {
    act(() => {
      rs.advanceTimersByTime(ms);
    });
  }

  function touch(target: Element | Window, type: 'pointerDown' | 'pointerMove' | 'pointerUp', x: number, y: number) {
    fireEvent[type](target, { pointerType: 'touch', pointerId: 7, isPrimary: true, button: 0, clientX: x, clientY: y });
  }

  it('opens the picker at 250ms of holding, not at 249ms', () => {
    startLiveTournament();
    const field = within(liveMatches()[0]!).getByRole('button', { name: 'Placar da dupla A' });
    touch(field, 'pointerDown', 100, 300);
    advance(249);
    expect(picker()).toBeNull();
    advance(1);
    expect(picker()).not.toBeNull();
  });

  it('cancels the hold when the finger moves to scroll', () => {
    startLiveTournament();
    const field = within(liveMatches()[0]!).getByRole('button', { name: 'Placar da dupla A' });
    touch(field, 'pointerDown', 100, 300);
    advance(100);
    touch(window, 'pointerMove', 100, 320);
    advance(500);
    expect(picker()).toBeNull();
    touch(window, 'pointerUp', 100, 320);
    advance(500);
    expect(picker()).toBeNull();
  });

  it('closes the picker on an outside tap or click', () => {
    startLiveTournament();
    const field = within(liveMatches()[0]!).getByRole('button', { name: 'Placar da dupla A' });
    fireEvent.pointerDown(field, { pointerType: 'mouse', pointerId: 1, button: 0, clientX: 40, clientY: 40 });
    expect(picker()).not.toBeNull();
    fireEvent.pointerDown(document.body, { pointerType: 'mouse', pointerId: 1, button: 0, clientX: 5, clientY: 5 });
    expect(picker()).toBeNull();
    expect(field).toHaveTextContent('0');

    touch(field, 'pointerDown', 100, 300);
    advance(250);
    expect(picker()).not.toBeNull();
    touch(window, 'pointerUp', 100, 300);
    advance(PICKER_ARM_DELAY_MS);
    fireEvent.pointerDown(document.body, { pointerType: 'touch', pointerId: 9, clientX: 5, clientY: 5 });
    expect(picker()).toBeNull();
    expect(field).toHaveTextContent('0');
  });
});
