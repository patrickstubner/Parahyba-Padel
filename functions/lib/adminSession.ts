import { base64UrlToBytes, bytesToBase64Url, isStrongSecret, signPayload, verifySignature } from './crypto.ts';
import { readCookie } from './session.ts';

export const ADMIN_SESSION_COOKIE = 'pp_admin_session';
export const ADMIN_SESSION_ID = 'default';

export interface AdminSessionClaims {
  kind: 'admin';
  ver: number;
  exp: number;
  /** Present for D1 `user_accounts` admin logins; absent for the env-configured primary admin. */
  uid?: string;
  /** Normalized email of the signed-in account, used only for neutral status display. */
  eml?: string;
}

export function encodeAdminSessionCookie(value: string, maxAge: number): string {
  return `${ADMIN_SESSION_COOKIE}=${value}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${maxAge}`;
}

export function clearAdminSessionCookie(): string {
  return `${ADMIN_SESSION_COOKIE}=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0`;
}

/** Encode claims as UTF-8 so non-Latin-1 emails or names never break btoa. */
function encodeClaims(claims: AdminSessionClaims): string {
  return bytesToBase64Url(new TextEncoder().encode(JSON.stringify(claims)));
}

function decodeClaims(value: string): AdminSessionClaims | null {
  try {
    const bytes = base64UrlToBytes(value);
    if (!bytes) {
      return null;
    }
    const parsed = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) as Partial<AdminSessionClaims>;
    if (
      parsed.kind !== 'admin' ||
      typeof parsed.ver !== 'number' ||
      typeof parsed.exp !== 'number' ||
      !Number.isInteger(parsed.ver) ||
      !Number.isInteger(parsed.exp)
    ) {
      return null;
    }
    if (parsed.uid !== undefined && (typeof parsed.uid !== 'string' || parsed.uid.length < 1 || parsed.uid.length > 64)) {
      return null;
    }
    if (parsed.eml !== undefined && (typeof parsed.eml !== 'string' || parsed.eml.length > 254)) {
      return null;
    }
    const claims: AdminSessionClaims = { kind: 'admin', ver: parsed.ver, exp: parsed.exp };
    if (parsed.uid !== undefined) {
      claims.uid = parsed.uid;
    }
    if (parsed.eml !== undefined) {
      claims.eml = parsed.eml;
    }
    return claims;
  } catch {
    return null;
  }
}

export async function createAdminSessionValue(secret: string, claims: AdminSessionClaims): Promise<string> {
  const payload = encodeClaims(claims);
  const signature = await signPayload(secret, payload);
  return `${payload}.${signature}`;
}

export async function readAdminSessionClaims(
  secret: string | null,
  cookieHeader: string | null,
  nowSeconds: number,
): Promise<AdminSessionClaims | null> {
  if (!isStrongSecret(secret)) {
    return null;
  }
  const raw = readCookie(cookieHeader, ADMIN_SESSION_COOKIE);
  if (!raw) {
    return null;
  }
  const dot = raw.lastIndexOf('.');
  if (dot <= 0 || dot === raw.length - 1) {
    return null;
  }
  const payload = raw.slice(0, dot);
  const signature = raw.slice(dot + 1);
  if (!(await verifySignature(secret, payload, signature))) {
    return null;
  }
  const claims = decodeClaims(payload);
  if (!claims || claims.exp <= nowSeconds) {
    return null;
  }
  return claims;
}
