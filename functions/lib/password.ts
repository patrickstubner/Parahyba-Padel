import { base64UrlToBytes, bytesToBase64Url, timingSafeEqual } from './crypto.ts';

/**
 * Password hashing for D1 `user_accounts` rows.
 * PBKDF2-HMAC-SHA-256 with 100,000 iterations (the maximum Cloudflare Workers Web Crypto accepts),
 * a 16-byte random salt, and a 32-byte derived key.
 * Stored format: `pbkdf2_sha256$100000$<salt_b64url>$<hash_b64url>`.
 */

export const PBKDF2_ITERATIONS = 100_000;
export const MIN_PASSWORD_CHARS = 12;
export const MAX_PASSWORD_CHARS = 256;
const SALT_BYTES = 16;
const KEY_BITS = 256;
const HASH_PREFIX = 'pbkdf2_sha256';

/** Fixed dummy hash used to keep verification timing uniform when no account matches. */
export const DUMMY_PASSWORD_HASH =
  'pbkdf2_sha256$100000$ZHVtbXktc2FsdC0xNmI$yENWF0KafQHxj3qnW0VjJaOMauVHH8FgxAMmsSXxHec';

export function isAcceptablePassword(value: unknown): value is string {
  return typeof value === 'string' && value.length >= MIN_PASSWORD_CHARS && value.length <= MAX_PASSWORD_CHARS;
}

async function deriveKey(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations },
    material,
    KEY_BITS,
  );
  return new Uint8Array(bits);
}

export async function hashPassword(password: string): Promise<string> {
  const salt = new Uint8Array(SALT_BYTES);
  crypto.getRandomValues(salt);
  const key = await deriveKey(password, salt, PBKDF2_ITERATIONS);
  return `${HASH_PREFIX}$${PBKDF2_ITERATIONS}$${bytesToBase64Url(salt)}$${bytesToBase64Url(key)}`;
}

interface ParsedHash {
  iterations: number;
  salt: Uint8Array;
  hash: Uint8Array;
}

function parseHash(stored: string): ParsedHash | null {
  const parts = stored.split('$');
  if (parts.length !== 4 || parts[0] !== HASH_PREFIX) {
    return null;
  }
  const iterations = Number.parseInt(parts[1] ?? '', 10);
  if (!Number.isInteger(iterations) || iterations < 1 || iterations > PBKDF2_ITERATIONS) {
    return null;
  }
  const salt = base64UrlToBytes(parts[2] ?? '');
  const hash = base64UrlToBytes(parts[3] ?? '');
  if (!salt || salt.length < 8 || !hash || hash.length !== KEY_BITS / 8) {
    return null;
  }
  return { iterations, salt, hash };
}

/** Verify a password against a stored hash. Malformed hashes still run one PBKDF2 derivation. */
export async function verifyPassword(password: string, stored: string | null | undefined): Promise<boolean> {
  const parsed = typeof stored === 'string' ? parseHash(stored) : null;
  if (!parsed) {
    const dummy = parseHash(DUMMY_PASSWORD_HASH);
    if (dummy) {
      await deriveKey(password, dummy.salt, dummy.iterations);
    }
    return false;
  }
  const actual = await deriveKey(password, parsed.salt, parsed.iterations);
  return timingSafeEqual(actual, parsed.hash);
}
