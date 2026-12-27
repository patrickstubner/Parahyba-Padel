export type LoginRole = 'admin' | 'organizer';

export interface AdminSessionState {
  available: boolean;
  /** Internal capability flag: the signed-in account may manage test tournaments. */
  isSuperAdmin: boolean;
  signedIn: boolean;
  role: LoginRole | null;
  email: string | null;
  displayName: string | null;
}

export interface LoginResponse {
  ok: boolean;
  status: number;
  isSuperAdmin: boolean;
  role: LoginRole | null;
  email: string | null;
  displayName: string | null;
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
  return typeof value === 'string' && value.trim().length > 0 ? value.trim().slice(0, 254) : null;
}

function asRole(value: unknown): LoginRole | null {
  return value === 'admin' || value === 'organizer' ? value : null;
}

const SIGNED_OUT: AdminSessionState = {
  available: false,
  isSuperAdmin: false,
  signedIn: false,
  role: null,
  email: null,
  displayName: null,
};

export async function fetchAdminSession(): Promise<AdminSessionState> {
  try {
    const response = await fetch('/api/admin/session', {
      method: 'GET',
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    });
    if (response.status === 404 || response.status === 405) {
      return SIGNED_OUT;
    }
    const body = await parseJson(response);
    const isSuperAdmin = body?.isSuperAdmin === true;
    const signedIn = body?.signedIn === true || isSuperAdmin;
    return {
      available: response.ok,
      isSuperAdmin,
      signedIn,
      role: asRole(body?.role) ?? (isSuperAdmin ? 'admin' : signedIn ? 'organizer' : null),
      email: asText(body?.email),
      displayName: asText(body?.displayName),
    };
  } catch {
    return SIGNED_OUT;
  }
}

export interface OrganizerSessionIdentity {
  signedIn: boolean;
  displayName: string | null;
  /** Role of the organizer invite session, when the backend reports it. */
  role: 'owner' | 'co_organizer' | null;
}

/** Reads the organizer invite session so the header can show who is signed in. */
export async function fetchOrganizerIdentity(): Promise<OrganizerSessionIdentity> {
  try {
    const response = await fetch('/api/auth/session', {
      method: 'GET',
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) {
      return { signedIn: false, displayName: null, role: null };
    }
    const body = await parseJson(response);
    const organizer = body?.organizer;
    if (typeof organizer !== 'object' || organizer === null) {
      return { signedIn: false, displayName: null, role: null };
    }
    const name = asText((organizer as { name?: unknown }).name) ?? asText(body?.displayName);
    const rawRole = (organizer as { role?: unknown }).role;
    const role = rawRole === 'co_organizer' ? 'co_organizer' : rawRole === 'owner' ? 'owner' : null;
    return { signedIn: true, displayName: name, role };
  } catch {
    return { signedIn: false, displayName: null, role: null };
  }
}

export async function loginAdmin(email: string, password: string): Promise<LoginResponse> {
  try {
    const response = await fetch('/api/admin/session', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const body = response.ok ? await parseJson(response) : null;
    const isSuperAdmin = body?.isSuperAdmin === true;
    return {
      ok: response.ok,
      status: response.status,
      isSuperAdmin,
      role: asRole(body?.role) ?? (isSuperAdmin ? 'admin' : response.ok ? 'organizer' : null),
      email: asText(body?.email),
      displayName: asText(body?.displayName),
    };
  } catch {
    return { ok: false, status: 0, isSuperAdmin: false, role: null, email: null, displayName: null };
  }
}

export async function logoutAdmin(): Promise<void> {
  try {
    await fetch('/api/admin/session', {
      method: 'DELETE',
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    });
  } catch {
    // Static hosting has no login endpoint.
  }
}
