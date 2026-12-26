const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export function isClientResetToken(value: unknown): value is string {
  return typeof value === 'string' && TOKEN_PATTERN.test(value);
}

/** True when the URL fragment is a password reset fragment (`#reset=...`), valid token or not. */
export function isResetHash(hash: string): boolean {
  if (typeof hash !== 'string' || hash.length === 0) {
    return false;
  }
  const raw = hash.startsWith('#') ? hash.slice(1) : hash;
  return raw === 'reset' || raw.startsWith('reset=');
}

/** Reads `#reset=<token>`; returns null for missing or malformed tokens. */
export function readResetTokenFromHash(hash: string): string | null {
  if (!isResetHash(hash)) {
    return null;
  }
  const raw = hash.startsWith('#') ? hash.slice(1) : hash;
  const token = new URLSearchParams(raw).get('reset');
  return isClientResetToken(token) ? token : null;
}

export function clearResetHash(): void {
  if (typeof window === 'undefined' || typeof window.history?.replaceState !== 'function') {
    return;
  }
  const next = `${window.location.pathname}${window.location.search}`;
  window.history.replaceState(window.history.state, '', next);
}

/**
 * Reads the reset fragment once and immediately removes it from the address bar and history entry,
 * so the one-time token does not linger in browser history.
 */
export function takeResetTokenFromLocation(): { present: boolean; token: string | null } {
  if (typeof window === 'undefined') {
    return { present: false, token: null };
  }
  const hash = window.location.hash;
  if (!isResetHash(hash)) {
    return { present: false, token: null };
  }
  const token = readResetTokenFromHash(hash);
  clearResetHash();
  return { present: true, token };
}
