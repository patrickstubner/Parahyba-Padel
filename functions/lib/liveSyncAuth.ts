/** Canonical HMAC payload for internal live-sync publish requests. */
export function liveSyncSignaturePayload(method: string, pathname: string, rawBody: string): string {
  return `${method.toUpperCase()}\n${pathname}\n${rawBody}`;
}

async function hmacSha256Hex(secret: string, data: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(data));
  return [...new Uint8Array(signature)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function signLiveSyncPublish(secret: string, method: string, pathname: string, rawBody: string): Promise<string> {
  return hmacSha256Hex(secret, liveSyncSignaturePayload(method, pathname, rawBody));
}
