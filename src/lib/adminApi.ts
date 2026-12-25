export interface AdminSessionState {
  available: boolean;
  isSuperAdmin: boolean;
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

export async function fetchAdminSession(): Promise<AdminSessionState> {
  try {
    const response = await fetch('/api/admin/session', {
      method: 'GET',
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    });
    if (response.status === 404 || response.status === 405) {
      return { available: false, isSuperAdmin: false };
    }
    const body = await parseJson(response);
    return { available: response.ok, isSuperAdmin: body?.isSuperAdmin === true };
  } catch {
    return { available: false, isSuperAdmin: false };
  }
}

export async function loginAdmin(secret: string): Promise<{ ok: boolean; status: number }> {
  try {
    const response = await fetch('/api/admin/session', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ secret }),
    });
    return { ok: response.ok, status: response.status };
  } catch {
    return { ok: false, status: 0 };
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
    // Static hosting has no admin endpoint.
  }
}
