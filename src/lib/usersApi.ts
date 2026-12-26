export type ManagedRole = 'organizer' | 'admin';

export interface ManagedUser {
  id: string;
  email: string;
  displayName: string;
  role: ManagedRole;
  createdAt: string;
  disabledAt: string | null;
  hasPendingReset: boolean;
}

export interface ResetLinkResult {
  ok: boolean;
  status: number;
  error: string | null;
  resetLink: string | null;
  expiresAt: string | null;
  user: ManagedUser | null;
}

async function parseJson(response: Response): Promise<Record<string, unknown> | null> {
  try {
    const value: unknown = await response.json();
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      return null;
    }
    return value as Record<string, unknown>;
  } catch {
    return null;
  }
}

function asText(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

export function parseManagedUser(value: unknown): ManagedUser | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }
  const row = value as Record<string, unknown>;
  if (
    typeof row.id !== 'string' ||
    typeof row.email !== 'string' ||
    typeof row.displayName !== 'string' ||
    (row.role !== 'organizer' && row.role !== 'admin')
  ) {
    return null;
  }
  return {
    id: row.id,
    email: row.email,
    displayName: row.displayName,
    role: row.role,
    createdAt: typeof row.createdAt === 'string' ? row.createdAt : '',
    disabledAt: typeof row.disabledAt === 'string' ? row.disabledAt : null,
    hasPendingReset: row.hasPendingReset === true,
  };
}

/** Only accept links that carry the token in the fragment of our own origin. */
export function isSafeResetLink(value: unknown): value is string {
  if (typeof value !== 'string') {
    return false;
  }
  try {
    const url = new URL(value);
    const origin = typeof window === 'undefined' ? url.origin : window.location.origin;
    return url.origin === origin && /^#reset=[A-Za-z0-9_-]{43}$/.test(url.hash) && url.search === '';
  } catch {
    return false;
  }
}

export async function fetchUsers(): Promise<{ ok: boolean; status: number; users: ManagedUser[] }> {
  try {
    const response = await fetch('/api/users', {
      method: 'GET',
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    });
    const body = response.ok ? await parseJson(response) : null;
    const list = Array.isArray(body?.users) ? body.users : [];
    const users = list.map(parseManagedUser).filter((user): user is ManagedUser => user !== null);
    return { ok: response.ok && body !== null, status: response.status, users };
  } catch {
    return { ok: false, status: 0, users: [] };
  }
}

async function postJson(path: string, body: unknown): Promise<{ status: number; body: Record<string, unknown> | null }> {
  try {
    const response = await fetch(path, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
    });
    return { status: response.status, body: await parseJson(response) };
  } catch {
    return { status: 0, body: null };
  }
}

function toLinkResult(status: number, body: Record<string, unknown> | null): ResetLinkResult {
  const link = body?.resetLink;
  const ok = status >= 200 && status < 300 && body?.ok === true && isSafeResetLink(link);
  return {
    ok,
    status,
    error: asText(body?.error),
    resetLink: ok ? (link as string) : null,
    expiresAt: asText(body?.expiresAt),
    user: parseManagedUser(body?.user),
  };
}

export async function createUser(input: { email: string; displayName: string; role: ManagedRole }): Promise<ResetLinkResult> {
  const { status, body } = await postJson('/api/users', input);
  return toLinkResult(status, body);
}

export async function createResetLink(userId: string): Promise<ResetLinkResult> {
  const { status, body } = await postJson(`/api/users/${encodeURIComponent(userId)}/reset-link`, {});
  return toLinkResult(status, body);
}

export async function setUserDisabled(
  userId: string,
  disabled: boolean,
): Promise<{ ok: boolean; status: number; error: string | null; user: ManagedUser | null }> {
  const { status, body } = await postJson(`/api/users/${encodeURIComponent(userId)}/status`, { disabled });
  return {
    ok: status >= 200 && status < 300 && body?.ok === true,
    status,
    error: asText(body?.error),
    user: parseManagedUser(body?.user),
  };
}

export interface ResetPreview {
  ok: boolean;
  status: number;
  email: string | null;
  displayName: string | null;
  purpose: 'setup' | 'reset' | null;
}

export async function previewPasswordReset(token: string): Promise<ResetPreview> {
  const { status, body } = await postJson('/api/auth/password-reset/preview', { token });
  const ok = status === 200 && body?.valid === true;
  return {
    ok,
    status,
    email: ok ? asText(body?.email) : null,
    displayName: ok ? asText(body?.displayName) : null,
    purpose: ok && (body?.purpose === 'setup' || body?.purpose === 'reset') ? body.purpose : null,
  };
}

export async function confirmPasswordReset(token: string, password: string): Promise<{ ok: boolean; status: number; error: string | null }> {
  const { status, body } = await postJson('/api/auth/password-reset', { token, password });
  return { ok: status === 200 && body?.ok === true, status, error: asText(body?.error) };
}
