import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, rs } from '@rstest/core';
import { App } from './App.tsx';
import { AdminLogin } from './ui/AdminLogin.tsx';
import { COPY } from './i18n.ts';

type FetchHandler = (url: string, init?: RequestInit) => Response | null;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function stubFetch(handler: FetchHandler) {
  const mock = rs.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    return handler(url, init) ?? json({ error: 'not_found' }, 404);
  });
  rs.stubGlobal('fetch', mock);
  return mock;
}

describe('neutral login UI', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.history.replaceState({}, '', '/');
  });

  afterEach(() => {
    rs.unstubAllGlobals();
  });

  it('shows neutral email and password fields without any Super Admin wording', () => {
    for (const locale of ['de', 'pt-BR'] as const) {
      const copy = COPY[locale];
      const { unmount } = render(
        <AdminLogin copy={copy} unavailable={false} onSubmit={async () => 'failed'} onCancel={() => undefined} />,
      );
      const email = screen.getByLabelText(copy.loginEmailLabel) as HTMLInputElement;
      const password = screen.getByLabelText(copy.loginPasswordLabel) as HTMLInputElement;
      expect(email.type).toBe('email');
      expect(email.autocomplete).toBe('username');
      expect(password.type).toBe('password');
      expect(password.autocomplete).toBe('current-password');
      expect(document.body.textContent ?? '').not.toMatch(/super.?admin/i);
      unmount();
    }
  });

  it('toggles the password field between password and text with accessible labels', () => {
    const copy = COPY.de;
    render(<AdminLogin copy={copy} unavailable={false} onSubmit={async () => 'failed'} onCancel={() => undefined} />);
    const password = screen.getByLabelText(copy.loginPasswordLabel) as HTMLInputElement;
    const toggle = document.querySelector('[data-password-toggle="1"]') as HTMLButtonElement;
    expect(toggle.type).toBe('button');
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    expect(toggle.getAttribute('aria-label')).toBe('Passwort anzeigen');
    expect(password.type).toBe('password');

    fireEvent.click(toggle);
    expect(password.type).toBe('text');
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    expect(toggle.getAttribute('aria-label')).toBe('Passwort verbergen');

    fireEvent.click(toggle);
    expect(password.type).toBe('password');
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    expect(COPY['pt-BR'].loginShowPassword).toBe('Mostrar senha');
    expect(COPY['pt-BR'].loginHidePassword).toBe('Ocultar senha');
  });

  it('resets the password visibility after a successful login and after cancel', async () => {
    const copy = COPY.de;
    const onSubmit = rs.fn(async () => 'ok' as const);
    const { unmount } = render(<AdminLogin copy={copy} unavailable={false} onSubmit={onSubmit} onCancel={() => undefined} />);
    fireEvent.change(screen.getByLabelText(copy.loginEmailLabel), { target: { value: 'person@example.com' } });
    fireEvent.change(screen.getByLabelText(copy.loginPasswordLabel), { target: { value: 'a-long-password' } });
    fireEvent.click(document.querySelector('[data-password-toggle="1"]') as HTMLElement);
    expect((screen.getByLabelText(copy.loginPasswordLabel) as HTMLInputElement).type).toBe('text');
    fireEvent.click(screen.getByRole('button', { name: copy.adminLogin }));
    await waitFor(() => {
      expect((screen.getByLabelText(copy.loginPasswordLabel) as HTMLInputElement).type).toBe('password');
    });
    expect(onSubmit).toHaveBeenCalledWith('person@example.com', 'a-long-password');
    unmount();

    const onCancel = rs.fn();
    render(<AdminLogin copy={copy} unavailable={false} onSubmit={async () => 'failed'} onCancel={onCancel} />);
    fireEvent.change(screen.getByLabelText(copy.loginPasswordLabel), { target: { value: 'a-long-password' } });
    fireEvent.click(document.querySelector('[data-password-toggle="1"]') as HTMLElement);
    expect((screen.getByLabelText(copy.loginPasswordLabel) as HTMLInputElement).type).toBe('text');
    fireEvent.click(screen.getByRole('button', { name: copy.overviewDeleteNo }));
    expect(onCancel).toHaveBeenCalled();
    expect((screen.getByLabelText(copy.loginPasswordLabel) as HTMLInputElement).type).toBe('password');
  });

  it('shows the signed-in user in the menu after reload and hides it after signing out from the menu', async () => {
    let signedIn = true;
    stubFetch((url, init) => {
      if (url.includes('/api/admin/session') && (!init?.method || init.method === 'GET')) {
        return json(
          signedIn
            ? { ok: true, isSuperAdmin: true, signedIn: true, role: 'admin', email: 'person@example.com', displayName: 'person@example.com' }
            : { ok: true, isSuperAdmin: false, signedIn: false, role: null, email: null, displayName: null },
        );
      }
      if (url.includes('/api/admin/session') && init?.method === 'DELETE') {
        signedIn = false;
        return json({ ok: true, isSuperAdmin: false, signedIn: false });
      }
      if (url.includes('/api/tournaments')) {
        return json({ ok: true, tournaments: [] });
      }
      return null;
    });

    render(<App />);
    await waitFor(() => expect(document.querySelector('[data-admin-session], [data-co-session]')).toBeNull());
    fireEvent.click(await screen.findByRole('button', { name: 'Abrir menu' }));
    const account = await waitFor(() => {
      const element = document.querySelector('[data-menu-account="1"]');
      expect(element).not.toBeNull();
      return element as HTMLElement;
    });
    expect(account.textContent).toContain('person@example.com');
    expect(document.querySelector('[data-menu-account-role="1"]')?.textContent).toBe(COPY['pt-BR'].roleAdministrator);
    expect(document.body.textContent ?? '').not.toMatch(/super.?admin/i);

    fireEvent.click(document.querySelector('[data-menu-signout="1"]') as HTMLElement);
    // Signing out closes the menu; wait until the session is cleared, then reopen it once.
    await waitFor(() => expect(screen.queryByRole('button', { name: COPY['pt-BR'].usersNav })).toBeNull());
    await waitFor(() => expect(document.querySelector('[data-menu-signout="1"]')).toBeNull());
    fireEvent.click(screen.getByRole('button', { name: 'Abrir menu' }));
    await waitFor(() => {
      expect(document.querySelector('[data-menu-admin="1"]')?.textContent ?? '').toContain(COPY['pt-BR'].adminNav);
    });
    expect(document.querySelector('[data-menu-account="1"]')).toBeNull();
    expect(document.querySelector('[data-menu-signout="1"]')).toBeNull();
  });

  it('shows the organizer invite session name and co-organizer role in the menu', async () => {
    stubFetch((url) => {
      if (url.includes('/api/admin/session')) {
        return json({ ok: true, isSuperAdmin: false, signedIn: false, role: null, email: null, displayName: null });
      }
      if (url.includes('/api/auth/session')) {
        return json({
          ok: true,
          isSuperAdmin: false,
          organizer: { id: 'org-2', name: 'Camila R.', note: '', role: 'co_organizer', status: 'active' },
          tournament: { slug: 'clube-open', title: 'Clube Open' },
        });
      }
      return null;
    });
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Abrir menu' }));
    await waitFor(() => {
      expect(document.querySelector('[data-menu-account="1"]')?.textContent ?? '').toContain('Camila R.');
    });
    expect(document.querySelector('[data-menu-account-role="1"]')?.textContent).toBe(COPY['pt-BR'].roleCoOrganizer);
    expect(document.querySelector('[data-co-session]')).toBeNull();
  });

  it('shows Sign in and no account summary in the menu when nobody is signed in', async () => {
    stubFetch((url) => {
      if (url.includes('/api/admin/session')) {
        return json({ ok: true, isSuperAdmin: false, signedIn: false, role: null, email: null, displayName: null });
      }
      return null;
    });
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Abrir menu' }));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(document.querySelector('[data-menu-account="1"]')).toBeNull();
    expect(document.querySelector('[data-menu-signout="1"]')).toBeNull();
    expect(document.querySelector('[data-menu-admin="1"]')?.textContent ?? '').toContain(COPY['pt-BR'].adminNav);
  });

  it('signs in through the email and password form', async () => {
    let signedIn = false;
    const mock = stubFetch((url, init) => {
      if (url.includes('/api/admin/session') && init?.method === 'POST') {
        const body = JSON.parse(String(init.body)) as { email?: string; password?: string };
        if (body.email === 'person@example.com' && body.password === 'a-long-password') {
          signedIn = true;
          return json({ ok: true, isSuperAdmin: true, signedIn: true, role: 'admin', email: 'person@example.com', displayName: 'person@example.com' });
        }
        return json({ error: 'unauthorized' }, 401);
      }
      if (url.includes('/api/admin/session')) {
        return json({ ok: true, isSuperAdmin: signedIn, signedIn, role: signedIn ? 'admin' : null, email: signedIn ? 'person@example.com' : null, displayName: null });
      }
      if (url.includes('/api/tournaments')) {
        return json({ ok: true, tournaments: [] });
      }
      return null;
    });
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Abrir menu' }));
    fireEvent.click(document.querySelector('[data-menu-admin="1"]') as HTMLElement);
    fireEvent.change(screen.getByLabelText(COPY['pt-BR'].loginEmailLabel), { target: { value: 'person@example.com' } });
    fireEvent.change(screen.getByLabelText(COPY['pt-BR'].loginPasswordLabel), { target: { value: 'a-long-password' } });
    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].adminLogin }));
    fireEvent.click(screen.getByRole('button', { name: 'Abrir menu' }));
    await waitFor(() => {
      expect(document.querySelector('[data-menu-account="1"]')?.textContent ?? '').toContain('person@example.com');
    });
    const post = mock.mock.calls.find((call) => (call[1] as RequestInit | undefined)?.method === 'POST');
    expect(post).toBeTruthy();
  });

  it('reloads the remote overview when a D1 organizer account signs in from the overview', async () => {
    let signedIn = false;
    stubFetch((url, init) => {
      if (url.includes('/api/admin/session') && init?.method === 'POST') {
        signedIn = true;
        return json({
          ok: true,
          isSuperAdmin: false,
          signedIn: true,
          role: 'organizer',
          email: 'organizer@example.com',
          displayName: 'Org Person',
        });
      }
      if (url.includes('/api/admin/session')) {
        return json(
          signedIn
            ? { ok: true, isSuperAdmin: false, signedIn: true, role: 'organizer', email: 'organizer@example.com', displayName: 'Org Person' }
            : { ok: true, isSuperAdmin: false, signedIn: false, role: null, email: null, displayName: null },
        );
      }
      if (url.includes('/api/tournaments') && (!init?.method || init.method === 'GET')) {
        return json({
          ok: true,
          tournaments: signedIn
            ? [
                {
                  id: 'remote-org-1',
                  slug: 'remote-org-1',
                  title: 'Organizer Remote Open',
                  eventDate: '2026-12-25',
                  format: 'americano',
                  status: 'draft',
                  playerCount: 4,
                  groupCount: 0,
                  isTest: false,
                },
              ]
            : [],
        });
      }
      return null;
    });

    render(<App />);
    await screen.findByRole('button', { name: 'Abrir menu' });

    // Go to the overview first, so signing in does not change session.view.
    fireEvent.click(screen.getByRole('button', { name: 'Abrir menu' }));
    fireEvent.click(screen.getByRole('button', { name: /Torneios/ }));
    await screen.findByText(COPY['pt-BR'].overviewTitle);
    expect(screen.queryByText('Organizer Remote Open')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Abrir menu' }));
    fireEvent.click(document.querySelector('[data-menu-admin="1"]') as HTMLElement);
    fireEvent.change(screen.getByLabelText(COPY['pt-BR'].loginEmailLabel), { target: { value: 'organizer@example.com' } });
    fireEvent.change(screen.getByLabelText(COPY['pt-BR'].loginPasswordLabel), { target: { value: 'organizer-account-pass' } });
    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].adminLogin }));

    fireEvent.click(screen.getByRole('button', { name: 'Abrir menu' }));
    await waitFor(() => {
      expect(document.querySelector('[data-menu-account="1"]')?.textContent ?? '').toContain('Org Person');
    });
    expect(document.querySelector('[data-menu-account-role="1"]')?.textContent).toBe(COPY['pt-BR'].roleOrganizer);
    await waitFor(() => {
      expect(screen.getAllByText('Organizer Remote Open').length).toBeGreaterThan(0);
    });
  });
});
