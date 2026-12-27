import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, rs } from '@rstest/core';
import { App } from './App.tsx';
import { COPY } from './i18n.ts';
import { readResetTokenFromHash, takeResetTokenFromLocation } from './lib/resetToken.ts';

const TOKEN = 'A'.repeat(43);
const copy = COPY['pt-BR'];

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

function adminSession(isAdmin: boolean, role: 'admin' | 'organizer' | null = isAdmin ? 'admin' : null) {
  return json({
    ok: true,
    isSuperAdmin: isAdmin,
    signedIn: role !== null,
    role,
    email: role ? 'person@example.com' : null,
    displayName: role ? 'Person' : null,
  });
}

const users = [
  {
    id: 'usr_1',
    email: 'maria@example.com',
    displayName: 'Maria',
    role: 'organizer',
    createdAt: '2026-12-26T00:00:00.000Z',
    disabledAt: null,
    hasPendingReset: false,
  },
  {
    id: 'usr_2',
    email: 'person@example.com',
    displayName: 'Person',
    role: 'admin',
    createdAt: '2026-12-26T00:00:00.000Z',
    disabledAt: null,
    hasPendingReset: false,
  },
];

async function openMenu() {
  fireEvent.click(await screen.findByRole('button', { name: 'Abrir menu' }));
}

describe('reset token fragment handling', () => {
  it('reads #reset=<token> and strips it from the address bar', () => {
    expect(readResetTokenFromHash(`#reset=${TOKEN}`)).toBe(TOKEN);
    expect(readResetTokenFromHash('#reset=short')).toBeNull();
    expect(readResetTokenFromHash('#token=' + TOKEN)).toBeNull();
    window.history.replaceState({}, '', `/admin?x=1#reset=${TOKEN}`);
    expect(takeResetTokenFromLocation()).toEqual({ present: true, token: TOKEN });
    expect(window.location.hash).toBe('');
    expect(window.location.pathname + window.location.search).toBe('/admin?x=1');
  });
});

describe('user management menu', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.history.replaceState({}, '', '/');
  });

  afterEach(() => {
    rs.unstubAllGlobals();
  });

  it('shows the neutral users entry only for admin-role sessions', async () => {
    stubFetch((url) => (url.includes('/api/admin/session') ? adminSession(true) : null));
    render(<App />);
    await openMenu();
    await waitFor(() => expect(document.querySelector('[data-menu-account="1"]')).not.toBeNull());
    const entry = document.querySelector('[data-menu-users="1"]');
    expect(entry?.textContent ?? '').toContain(copy.usersNav);
    expect(document.body.textContent ?? '').not.toMatch(/super.?admin/i);
  });

  it('hides the users entry for organizer accounts and anonymous visitors', async () => {
    stubFetch((url) => (url.includes('/api/admin/session') ? adminSession(false, 'organizer') : null));
    const first = render(<App />);
    await openMenu();
    await waitFor(() => expect(document.querySelector('[data-menu-account="1"]')).not.toBeNull());
    expect(document.querySelector('[data-menu-users="1"]')).toBeNull();
    first.unmount();

    stubFetch((url) => (url.includes('/api/admin/session') ? adminSession(false, null) : null));
    render(<App />);
    await openMenu();
    expect(document.querySelector('[data-menu-users="1"]')).toBeNull();
  });

  it('lists accounts, creates a user, and shows a shareable setup link', async () => {
    const link = `${window.location.origin}/#reset=${TOKEN}`;
    const mock = stubFetch((url, init) => {
      if (url.includes('/api/admin/session')) return adminSession(true);
      if (url.endsWith('/api/users') && init?.method === 'POST') {
        const body = JSON.parse(String(init.body)) as Record<string, unknown>;
        expect(body).toEqual({ email: 'joao@example.com', displayName: 'João', role: 'organizer' });
        return json({ ok: true, user: { ...users[0], id: 'usr_3', email: 'joao@example.com', displayName: 'João' }, resetLink: link, expiresAt: 'x' }, 201);
      }
      if (url.endsWith('/api/users')) return json({ ok: true, users });
      return null;
    });
    render(<App />);
    await openMenu();
    await waitFor(() => expect(document.querySelector('[data-menu-account="1"]')).not.toBeNull());
    fireEvent.click(document.querySelector('[data-menu-users="1"]') as HTMLElement);
    await waitFor(() => expect(document.querySelector('[data-user-row="usr_1"]')).not.toBeNull());
    expect(document.querySelector('[data-user-management="1"]')?.textContent ?? '').toContain('maria@example.com');
    // Own account cannot be disabled from the UI.
    expect(document.querySelector('[data-user-status-toggle="usr_2"]')).toBeNull();
    expect(document.querySelector('[data-user-status-toggle="usr_1"]')?.textContent).toBe(copy.usersDisable);

    fireEvent.change(screen.getByLabelText(copy.usersEmailLabel), { target: { value: 'Joao@Example.com ' } });
    fireEvent.change(screen.getByLabelText(copy.usersNameLabel), { target: { value: 'João' } });
    fireEvent.click(screen.getByRole('button', { name: copy.usersCreate }));
    await waitFor(() => expect(document.querySelector('[data-user-share="1"]')).not.toBeNull());
    expect(document.querySelector('[data-user-share-link]')?.getAttribute('data-user-share-link')).toBe(link);
    expect(document.querySelector('[data-user-whatsapp="1"]')?.getAttribute('href') ?? '').toContain('https://wa.me/?text=');
    expect(document.querySelector('[data-user-mail="1"]')?.getAttribute('href') ?? '').toMatch(/^mailto:joao%40example\.com/);
    expect(document.querySelector('[data-user-copy="1"]')?.textContent ?? '').toContain(copy.inviteCopy);
    expect(document.querySelector('[data-user-share="1"]')?.textContent ?? '').toContain(copy.usersLinkExpiry);
    expect(mock.mock.calls.some((call) => String(call[0]).endsWith('/api/users') && (call[1] as RequestInit | undefined)?.method === 'POST')).toBe(true);
  });

  it('creates a reset link for an existing account and disables it', async () => {
    const link = `${window.location.origin}/#reset=${TOKEN}`;
    let disabled = false;
    stubFetch((url, init) => {
      if (url.includes('/api/admin/session')) return adminSession(true);
      if (url.endsWith('/api/users/usr_1/reset-link')) return json({ ok: true, resetLink: link, expiresAt: 'x' });
      if (url.endsWith('/api/users/usr_1/status')) {
        expect(JSON.parse(String(init?.body))).toEqual({ disabled: true });
        disabled = true;
        return json({ ok: true, user: { ...users[0], disabledAt: '2026-12-26T01:00:00.000Z' } });
      }
      if (url.endsWith('/api/users')) {
        return json({ ok: true, users: disabled ? [{ ...users[0], disabledAt: '2026-12-26T01:00:00.000Z' }, users[1]] : users });
      }
      return null;
    });
    render(<App />);
    await openMenu();
    await waitFor(() => expect(document.querySelector('[data-menu-account="1"]')).not.toBeNull());
    fireEvent.click(document.querySelector('[data-menu-users="1"]') as HTMLElement);
    await waitFor(() => expect(document.querySelector('[data-user-reset="usr_1"]')).not.toBeNull());
    fireEvent.click(document.querySelector('[data-user-reset="usr_1"]') as HTMLElement);
    await waitFor(() => expect(document.querySelector('[data-user-share-link]')?.getAttribute('data-user-share-link')).toBe(link));
    fireEvent.click(document.querySelector('[data-user-status-toggle="usr_1"]') as HTMLElement);
    await waitFor(() => {
      expect(document.querySelector('[data-user-row="usr_1"] [data-user-status]')?.getAttribute('data-user-status')).toBe('disabled');
    });
    expect(document.querySelector('[data-user-status-toggle="usr_1"]')?.textContent).toBe(copy.usersEnable);
  });
});

describe('password reset view', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    rs.unstubAllGlobals();
  });

  it('strips the fragment, toggles both password fields, and routes to the prefilled login', async () => {
    window.history.replaceState({}, '', `/#reset=${TOKEN}`);
    const mock = stubFetch((url, init) => {
      if (url.includes('/api/auth/password-reset/preview')) {
        expect(JSON.parse(String(init?.body))).toEqual({ token: TOKEN });
        return json({ ok: true, valid: true, email: 'maria@example.com', displayName: 'Maria', purpose: 'setup', expiresAt: 'x' });
      }
      if (url.endsWith('/api/auth/password-reset')) {
        expect(JSON.parse(String(init?.body))).toEqual({ token: TOKEN, password: 'a-long-new-password' });
        return json({ ok: true });
      }
      if (url.includes('/api/admin/session')) return adminSession(false, null);
      return null;
    });
    render(<App />);
    expect(window.location.hash).toBe('');
    await waitFor(() => expect(document.querySelector('[data-password-reset="ready"]')).not.toBeNull());
    expect(document.querySelector('[data-reset-account="1"]')?.textContent ?? '').toContain('maria@example.com');

    const password = document.getElementById('reset-password') as HTMLInputElement;
    const confirm = document.getElementById('reset-password-confirm') as HTMLInputElement;
    expect(password.type).toBe('password');
    expect(confirm.type).toBe('password');
    fireEvent.click(document.querySelector('[data-password-toggle="reset-password"]') as HTMLElement);
    expect(password.type).toBe('text');
    expect(confirm.type).toBe('password');
    fireEvent.click(document.querySelector('[data-password-toggle="reset-password-confirm"]') as HTMLElement);
    expect(confirm.type).toBe('text');
    expect(document.querySelector('[data-password-toggle="reset-password-confirm"]')?.getAttribute('aria-label')).toBe(copy.loginHidePassword);

    fireEvent.change(password, { target: { value: 'short' } });
    fireEvent.change(confirm, { target: { value: 'short' } });
    fireEvent.click(screen.getByRole('button', { name: copy.resetSubmit }));
    expect((await screen.findByRole('alert')).textContent).toBe(copy.resetTooShort);

    fireEvent.change(password, { target: { value: 'a-long-new-password' } });
    fireEvent.change(confirm, { target: { value: 'a-different-password' } });
    fireEvent.click(screen.getByRole('button', { name: copy.resetSubmit }));
    expect((await screen.findByRole('alert')).textContent).toBe(copy.resetMismatch);
    expect(mock.mock.calls.some((call) => String(call[0]).endsWith('/api/auth/password-reset'))).toBe(false);

    fireEvent.change(confirm, { target: { value: 'a-long-new-password' } });
    fireEvent.click(screen.getByRole('button', { name: copy.resetSubmit }));
    await waitFor(() => expect(document.querySelector('[data-password-reset="success"]')).not.toBeNull());
    fireEvent.click(screen.getByRole('button', { name: copy.resetToLogin }));
    await waitFor(() => expect(document.querySelector('[data-admin-login="1"]')).not.toBeNull());
    expect((screen.getByLabelText(copy.loginEmailLabel) as HTMLInputElement).value).toBe('maria@example.com');
    expect(window.location.pathname).toBe('/admin');
    expect(document.body.textContent ?? '').not.toMatch(/super.?admin/i);
  });

  it('opens the reset view when a reset link is pasted into an already open tab (hashchange)', async () => {
    window.history.replaceState({}, '', '/');
    const mock = stubFetch((url, init) => {
      if (url.includes('/api/auth/password-reset/preview')) {
        expect(JSON.parse(String(init?.body))).toEqual({ token: TOKEN });
        return json({ ok: true, valid: true, email: 'maria@example.com', displayName: 'Maria', purpose: 'reset', expiresAt: 'x' });
      }
      if (url.includes('/api/admin/session')) return adminSession(false, null);
      return null;
    });
    render(<App />);
    expect(document.querySelector('[data-password-reset]')).toBeNull();

    window.location.hash = 'reset=' + TOKEN;
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    await waitFor(() => expect(document.querySelector('[data-password-reset="ready"]')).not.toBeNull());
    expect(document.querySelector('[data-reset-account="1"]')?.textContent ?? '').toContain('maria@example.com');
    expect(window.location.hash).toBe('');
    expect(mock.mock.calls.some((call) => String(call[0]).includes('/api/auth/password-reset/preview'))).toBe(true);
  });

  it('shows a neutral error for invalid or expired links', async () => {
    window.history.replaceState({}, '', `/#reset=${TOKEN}`);
    stubFetch((url) => {
      if (url.includes('/api/auth/password-reset/preview')) return json({ error: 'invalid_or_expired' }, 410);
      if (url.includes('/api/admin/session')) return adminSession(false, null);
      return null;
    });
    render(<App />);
    await waitFor(() => expect(document.querySelector('[data-password-reset="invalid"]')).not.toBeNull());
    expect(screen.getByRole('alert').textContent).toBe(copy.resetInvalid);
    expect(window.location.hash).toBe('');
    fireEvent.click(screen.getByRole('button', { name: copy.resetToLogin }));
    await waitFor(() => expect(document.querySelector('[data-admin-login="1"]')).not.toBeNull());
  });

  it('treats a malformed reset fragment as invalid without calling the API', async () => {
    window.history.replaceState({}, '', '/#reset=bad');
    const mock = stubFetch((url) => (url.includes('/api/admin/session') ? adminSession(false, null) : null));
    render(<App />);
    await waitFor(() => expect(document.querySelector('[data-password-reset="invalid"]')).not.toBeNull());
    expect(window.location.hash).toBe('');
    expect(mock.mock.calls.some((call) => String(call[0]).includes('password-reset'))).toBe(false);
  });
});
