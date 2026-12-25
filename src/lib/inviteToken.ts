const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export function isClientInviteToken(value: unknown): value is string {
  return typeof value === 'string' && TOKEN_PATTERN.test(value);
}

export function readInviteTokenFromHash(hash: string): string | null {
  if (typeof hash !== 'string' || hash.length === 0) {
    return null;
  }
  const raw = hash.startsWith('#') ? hash.slice(1) : hash;
  const params = new URLSearchParams(raw);
  const token = params.get('token');
  return isClientInviteToken(token) ? token : null;
}

export function invitePath(slug: string): string {
  return `/t/${slug}/einladen`;
}

export function inviteUrl(slug: string, token: string, origin = typeof window === 'undefined' ? '' : window.location.origin): string {
  return `${origin}${invitePath(slug)}#token=${token}`;
}

export function clearInviteHash(): void {
  if (typeof window === 'undefined' || typeof window.history?.replaceState !== 'function') {
    return;
  }
  const next = `${window.location.pathname}${window.location.search}`;
  window.history.replaceState(window.history.state, '', next);
}

export function takeInviteTokenFromLocation(): string | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const token = readInviteTokenFromHash(window.location.hash);
  if (window.location.hash) {
    clearInviteHash();
  }
  return token;
}
