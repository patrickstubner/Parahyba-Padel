import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, rs } from '@rstest/core';
import { App } from './App.tsx';
import { COPY, LOCALES } from './i18n.ts';
import { resetPwaInstallForTests, type BeforeInstallPromptEvent } from './lib/usePwaInstall.ts';
import { SESSION_KEY } from './state/storage.ts';

const pt = COPY['pt-BR'];
const originalMatchMedia = window.matchMedia;
const originalUserAgent = window.navigator.userAgent;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function stubStandalone(matches: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: query === '(display-mode: standalone)' ? matches : false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }),
  });
}

function setIosStandalone(value: boolean | undefined) {
  Object.defineProperty(window.navigator, 'standalone', { configurable: true, value });
}

function setUserAgent(ua: string) {
  Object.defineProperty(window.navigator, 'userAgent', { configurable: true, get: () => ua });
}

function makePromptEvent(outcome: 'accepted' | 'dismissed') {
  const event = new Event('beforeinstallprompt', { cancelable: true }) as BeforeInstallPromptEvent;
  const prompt = rs.fn(async () => {});
  Object.defineProperty(event, 'prompt', { value: prompt });
  Object.defineProperty(event, 'userChoice', { value: Promise.resolve({ outcome, platform: 'web' }) });
  return { event, prompt };
}

function openMenu() {
  fireEvent.click(screen.getByRole('button', { name: pt.openMenu }));
}

function installEntry(): HTMLElement | null {
  return document.querySelector('[data-menu-install="1"]');
}

function guide(): HTMLElement | null {
  return document.querySelector('[data-install-guide]');
}

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState({}, '', '/');
  resetPwaInstallForTests();
  stubStandalone(false);
  setIosStandalone(undefined);
  rs.stubGlobal(
    'fetch',
    rs.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/admin/session')) {
        return json({ ok: true, isSuperAdmin: false, signedIn: false, role: null, email: null, displayName: null });
      }
      return json({ error: 'not_found' }, 404);
    }),
  );
});

afterEach(() => {
  cleanup();
  resetPwaInstallForTests();
  Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: originalMatchMedia });
  setIosStandalone(undefined);
  setUserAgent(originalUserAgent);
  rs.unstubAllGlobals();
});

describe('App install menu item', () => {
  it('opens the browser install dialog when beforeinstallprompt was captured and hides the entry after acceptance', async () => {
    render(<App />);
    const { event, prompt } = makePromptEvent('accepted');
    act(() => {
      window.dispatchEvent(event);
    });
    expect(event.defaultPrevented).toBe(true);

    openMenu();
    const entry = installEntry();
    expect(entry).not.toBeNull();
    expect(entry).toHaveTextContent(pt.installApp);
    await act(async () => {
      fireEvent.click(entry as HTMLElement);
    });
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(guide()).toBeNull();

    await waitFor(() => {
      openMenuIfClosed();
      expect(installEntry()).toBeNull();
    });
  });

  it('keeps the entry and shows no guide when the user dismisses the browser install dialog', async () => {
    render(<App />);
    const { event, prompt } = makePromptEvent('dismissed');
    act(() => {
      window.dispatchEvent(event);
    });
    openMenu();
    await act(async () => {
      fireEvent.click(installEntry() as HTMLElement);
    });
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(guide()).toBeNull();
    openMenu();
    expect(installEntry()).not.toBeNull();
  });

  it('shows the manual browser instructions when no beforeinstallprompt is available', async () => {
    render(<App />);
    openMenu();
    fireEvent.click(installEntry() as HTMLElement);

    const page = guide();
    expect(page).not.toBeNull();
    expect(page?.getAttribute('data-install-guide')).toBe('browser');
    expect(page).toHaveTextContent(pt.installBrowserStep1);
    expect(page).toHaveTextContent(pt.installBrowserStep2);
    expect(document.body.textContent).not.toContain(pt.comingSoon);
    // The menu page replaces the main view and offers "Back to tournament".
    const back = document.querySelector('[data-app-page="install"] [data-app-back="1"]') as HTMLElement;
    expect(back).toHaveTextContent(pt.sysBack);

    openMenu();
    expect(installEntry()?.classList.contains('is-active')).toBe(true);
    expect(document.querySelectorAll('.pp-menu .is-active').length).toBe(1);
    fireEvent.click(screen.getByRole('button', { name: pt.closeMenu }));

    fireEvent.click(back);
    expect(guide()).toBeNull();
  });

  it('shows the iOS Share instructions on iPhone Safari', async () => {
    setUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1');
    render(<App />);
    openMenu();
    fireEvent.click(installEntry() as HTMLElement);
    const page = guide();
    expect(page?.getAttribute('data-install-guide')).toBe('ios');
    expect(page).toHaveTextContent(pt.installIosStep1);
    expect(page).toHaveTextContent(pt.installIosStep2);
    expect(page).toHaveTextContent(pt.installIosStep3);
    expect(document.body.textContent).not.toContain(pt.comingSoon);
  });

  it('hides the install entry when running in standalone display mode', () => {
    stubStandalone(true);
    render(<App />);
    openMenu();
    expect(document.querySelector('.pp-menu')).not.toBeNull();
    expect(installEntry()).toBeNull();
    expect(screen.queryByText(pt.installApp)).toBeNull();
  });

  it('hides the install entry when launched from the iOS home screen (navigator.standalone)', () => {
    setIosStandalone(true);
    render(<App />);
    openMenu();
    expect(installEntry()).toBeNull();
  });

  it('hides the install entry and closes the guide after the appinstalled event', async () => {
    render(<App />);
    openMenu();
    fireEvent.click(installEntry() as HTMLElement);
    expect(guide()).not.toBeNull();

    act(() => {
      window.dispatchEvent(new Event('appinstalled'));
    });
    await waitFor(() => expect(guide()).toBeNull());
    // The main view is shown again instead of an empty page.
    expect(document.querySelector('[data-app-page]')).toBeNull();
    openMenu();
    expect(installEntry()).toBeNull();
  });

  it('never shows "coming soon" for the install entry in any language', () => {
    for (const locale of LOCALES) {
      const copy = COPY[locale];
      for (const key of ['installGuideLead', 'installIosStep1', 'installIosStep2', 'installBrowserStep1', 'installBrowserStep2'] as const) {
        expect(copy[key]).not.toBe(copy.comingSoon);
      }
    }
  });
});

  it('opens the install guide from the spectator menu on a shared tournament link', async () => {
    const view = render(<App />);
    for (const name of ['Lucas M.', 'Rafael S.', 'Camila R.', 'Bruno T.']) {
      fireEvent.change(screen.getByLabelText(pt.playerName), { target: { value: name } });
      fireEvent.click(screen.getByRole('button', { name: pt.addPlayer }));
    }
    fireEvent.click(screen.getByRole('button', { name: pt.prepareTournament }));
    fireEvent.click(screen.getByRole('button', { name: /Iniciar torneio/ }));
    await waitFor(() => expect(document.querySelector('[data-live-matches="1"]')).not.toBeNull());
    const saved = JSON.parse(window.localStorage.getItem(SESSION_KEY) ?? '{}') as { tournament?: { slug?: string; id?: string } };
    const slug = saved.tournament?.slug ?? saved.tournament?.id ?? '';
    view.unmount();

    window.history.replaceState({}, '', '/t/' + slug);
    render(<App />);
    await waitFor(() => expect(document.querySelector('[data-spectator="1"]')).not.toBeNull());
    openMenu();
    fireEvent.click(installEntry() as HTMLElement);
    await waitFor(() => expect(guide()).not.toBeNull());
    expect(document.querySelector('[data-app-page="install"]')).not.toBeNull();
  });

function openMenuIfClosed() {
  const toggle = screen.queryByRole('button', { name: pt.openMenu });
  if (toggle) {
    fireEvent.click(toggle);
  }
}
