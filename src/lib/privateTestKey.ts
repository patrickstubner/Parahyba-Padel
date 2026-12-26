/**
 * Private test tournament spectator/TV share links carry the secret view key in the URL fragment
 * (`/t/<slug>#key=<token>` or `/tv/<slug>#key=<token>`). The fragment is never sent to the server.
 * The key is kept in sessionStorage (per tab) so reloads and live-sync reconnects keep working,
 * and it is sent to GET /api/t/:slug via the `X-Test-Key` header and to `/ws/t/:slug` via `?key=`.
 */

const KEY_PATTERN = /^[A-Za-z0-9_-]{43}$/;
const STORAGE_PREFIX = 'parahyba-padel-test-key:';

export function isPrivateViewKey(value: unknown): value is string {
  return typeof value === 'string' && KEY_PATTERN.test(value);
}

export function readTestKeyFromHash(hash: string): string | null {
  if (typeof hash !== 'string' || hash.length === 0) {
    return null;
  }
  const raw = hash.startsWith('#') ? hash.slice(1) : hash;
  const key = new URLSearchParams(raw).get('key');
  return isPrivateViewKey(key) ? key : null;
}

function store(slug: string, key: string): void {
  try {
    window.sessionStorage?.setItem(STORAGE_PREFIX + slug, key);
  } catch {
    memoryKeys.set(slug, key);
  }
}

const memoryKeys = new Map<string, string>();

function recall(slug: string): string | null {
  const memory = memoryKeys.get(slug);
  if (memory) {
    return memory;
  }
  try {
    const value = window.sessionStorage?.getItem(STORAGE_PREFIX + slug) ?? null;
    return isPrivateViewKey(value) ? value : null;
  } catch {
    return null;
  }
}

/** Read `#key=` from the current location, remember it for this tab, strip it from the address bar. */
export function takeTestKeyForSlug(slug: string | null): string | null {
  if (!slug || typeof window === 'undefined') {
    return null;
  }
  const fromHash = readTestKeyFromHash(window.location.hash);
  if (fromHash) {
    memoryKeys.set(slug, fromHash);
    store(slug, fromHash);
    try {
      window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.search}`);
    } catch {
      // Ignore history failures; the key is still held in memory.
    }
    return fromHash;
  }
  return recall(slug);
}

export function rememberTestKey(slug: string, key: string | null | undefined): void {
  if (!slug || !isPrivateViewKey(key) || typeof window === 'undefined') {
    return;
  }
  memoryKeys.set(slug, key);
  store(slug, key);
}

export function withTestKeyFragment(url: string, key: string | null | undefined): string {
  return isPrivateViewKey(key) ? `${url}#key=${key}` : url;
}
