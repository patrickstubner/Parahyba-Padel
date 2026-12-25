const TOKEN_BYTES = 32;
const MIN_SECRET_BYTES = 32;
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export function isStrongSecret(secret: unknown): secret is string {
  return typeof secret === 'string' && new TextEncoder().encode(secret).length >= MIN_SECRET_BYTES;
}

export function signingSecret(env: { SESSION_SIGNING_KEY?: string }): string | null {
  return isStrongSecret(env.SESSION_SIGNING_KEY) ? env.SESSION_SIGNING_KEY : null;
}

export function tokenHashSecret(env: { SESSION_SIGNING_KEY?: string; TOKEN_HASH_KEY?: string }): string | null {
  if (isStrongSecret(env.TOKEN_HASH_KEY)) {
    return env.TOKEN_HASH_KEY;
  }
  return signingSecret(env);
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function base64UrlToBytes(value: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) {
    return null;
  }
  const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (value.length % 4)) % 4);
  try {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

export function generateInviteToken(): string {
  const bytes = new Uint8Array(TOKEN_BYTES);
  crypto.getRandomValues(bytes);
  return bytesToBase64Url(bytes);
}

export function isInviteToken(value: unknown): value is string {
  if (typeof value !== 'string' || !TOKEN_PATTERN.test(value)) {
    return false;
  }
  const bytes = base64UrlToBytes(value);
  return bytes !== null && bytes.length === TOKEN_BYTES;
}

export function timingSafeEqual(left: Uint8Array, right: Uint8Array): boolean {
  if (left.length !== right.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < left.length; i++) {
    diff |= (left[i] ?? 0) ^ (right[i] ?? 0);
  }
  return diff === 0;
}

export function timingSafeEqualText(left: string, right: string): boolean {
  const encoder = new TextEncoder();
  return timingSafeEqual(encoder.encode(left), encoder.encode(right));
}

async function hmacSha256(secret: string, data: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(data));
  return new Uint8Array(signature);
}

export async function hashInviteToken(secret: string, token: string): Promise<string> {
  return bytesToBase64Url(await hmacSha256(secret, `invite:${token}`));
}

export async function signPayload(secret: string, payload: string): Promise<string> {
  return bytesToBase64Url(await hmacSha256(secret, payload));
}

export async function verifySignature(secret: string, payload: string, signature: string): Promise<boolean> {
  const expected = await hmacSha256(secret, payload);
  const actual = base64UrlToBytes(signature);
  if (!actual) {
    return false;
  }
  return timingSafeEqual(expected, actual);
}

/** Compare two secrets by HMAC digest so length and prefix never leak through early exits. */
export async function secretsMatch(hmacKey: string, left: string, right: string): Promise<boolean> {
  const leftDigest = await hmacSha256(hmacKey, `secret:${left}`);
  const rightDigest = await hmacSha256(hmacKey, `secret:${right}`);
  return timingSafeEqual(leftDigest, rightDigest);
}

export function randomId(prefix: string): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return `${prefix}${bytesToBase64Url(bytes)}`;
}
