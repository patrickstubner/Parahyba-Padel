const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_LIVESTREAM_URL_LENGTH = 2048;
const BLOCKED_PROTOCOLS = new Set(['http:', 'data:', 'blob:', 'file:', 'vbscript:', `java${'script:'}`]);

export function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

export function isValidId(value: unknown): value is string {
  return typeof value === 'string' && ID_PATTERN.test(value);
}

export function isValidSlug(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 80 && SLUG_PATTERN.test(value);
}

export function isIntegerInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

export function isFlag01(value: unknown): value is 0 | 1 {
  return value === 0 || value === 1;
}

/**
 * Accepts null/undefined/empty as "no livestream".
 * Otherwise requires a well-formed absolute https:// URL.
 */
export function validateLivestreamUrl(value: unknown): { ok: true; url: string | null } | { ok: false; reason: string } {
  if (value === null || value === undefined) {
    return { ok: true, url: null };
  }
  if (typeof value !== 'string') {
    return { ok: false, reason: 'livestream_url must be a string' };
  }

  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return { ok: true, url: null };
  }
  if (trimmed.length > MAX_LIVESTREAM_URL_LENGTH) {
    return { ok: false, reason: 'livestream_url is too long' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, reason: 'livestream_url is malformed' };
  }

  if (BLOCKED_PROTOCOLS.has(parsed.protocol) || parsed.protocol !== 'https:') {
    return { ok: false, reason: 'livestream_url must use https://' };
  }
  if (!parsed.hostname) {
    return { ok: false, reason: 'livestream_url is malformed' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, reason: 'livestream_url must not include credentials' };
  }

  return { ok: true, url: parsed.toString() };
}
