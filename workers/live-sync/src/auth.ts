const MIN_SECRET_BYTES = 32;

export function isStrongSecret(secret: unknown): secret is string {
  return typeof secret === 'string' && new TextEncoder().encode(secret).length >= MIN_SECRET_BYTES;
}

export function liveSyncSecret(env: { LIVE_SYNC_INTERNAL_SECRET?: string }): string | null {
  return isStrongSecret(env.LIVE_SYNC_INTERNAL_SECRET) ? env.LIVE_SYNC_INTERNAL_SECRET : null;
}

function timingSafeEqualBytes(left: Uint8Array, right: Uint8Array): boolean {
  const length = Math.max(left.length, right.length, 1);
  let diff = left.length === right.length ? 0 : 1;
  for (let i = 0; i < length; i++) {
    diff |= (left[i] ?? 0) ^ (right[i] ?? 0);
  }
  return diff === 0 && left.length === right.length;
}

export function timingSafeEqualText(left: string, right: string): boolean {
  const encoder = new TextEncoder();
  return timingSafeEqualBytes(encoder.encode(left), encoder.encode(right));
}

async function hmacSha256(secret: string, data: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(data));
  return new Uint8Array(signature);
}

function bytesToHex(bytes: Uint8Array): string {
  return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

function readBearer(header: string | null): string | null {
  if (!header) {
    return null;
  }
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  return match?.[1] ?? null;
}

export function liveSyncSignaturePayload(method: string, pathname: string, rawBody: string): string {
  return `${method.toUpperCase()}\n${pathname}\n${rawBody}`;
}

export async function signInternalPublish(secret: string, method: string, pathname: string, rawBody: string): Promise<string> {
  return bytesToHex(await hmacSha256(secret, liveSyncSignaturePayload(method, pathname, rawBody)));
}

export async function authorizeInternalPublish(request: Request, secret: string, rawBody: string): Promise<boolean> {
  const bearer = readBearer(request.headers.get('Authorization'));
  if (bearer && timingSafeEqualText(bearer, secret)) {
    return true;
  }
  const signature = request.headers.get('X-Live-Sync-Signature');
  if (!signature || !/^[0-9a-f]{64}$/i.test(signature)) {
    return false;
  }
  const pathname = new URL(request.url).pathname;
  const expected = await signInternalPublish(secret, request.method, pathname, rawBody);
  return timingSafeEqualText(signature.toLowerCase(), expected);
}
