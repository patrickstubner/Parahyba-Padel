import { base64UrlToBytes, bytesToBase64Url, isStrongSecret, signPayload, verifySignature } from './crypto.ts';
import type { Env } from '../types.ts';

export const SESSION_COOKIE = 'pp_org_session';
export const DEFAULT_SESSION_TTL_SECONDS = 86_400;

export interface SessionClaims {
  oid: string;
  tid: string;
  ver: number;
  exp: number;
  /** `account` marks an email + password organizer login backed by `user_accounts` (oid = account id, tid = ''). */
  src?: 'account';
  /** Normalized email of the signed-in account, used only for neutral status display. */
  eml?: string;
}

export function sessionTtlSeconds(env: Env): number {
  const raw = env.SESSION_TTL_SECONDS;
  if (typeof raw !== 'string' || raw.trim() === '') {
    return DEFAULT_SESSION_TTL_SECONDS;
  }
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isInteger(parsed) || parsed < 60 || parsed > 60 * 60 * 24 * 30) {
    return DEFAULT_SESSION_TTL_SECONDS;
  }
  return parsed;
}

export function encodeSessionCookie(value: string, maxAge: number): string {
  return `${SESSION_COOKIE}=${value}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${maxAge}`;
}

export function clearSessionCookie(): string {
  return `${SESSION_COOKIE}=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0`;
}

export function readCookie(header: string | null, name: string): string | null {
  if (!header) {
    return null;
  }
  for (const part of header.split(';')) {
    const trimmed = part.trim();
    const eq = trimmed.indexOf('=');
    if (eq <= 0) {
      continue;
    }
    if (trimmed.slice(0, eq) === name) {
      return trimmed.slice(eq + 1);
    }
  }
  return null;
}

/** Encode claims as UTF-8 so non-Latin-1 emails or names never break btoa. */
function encodeClaims(claims: SessionClaims): string {
  return bytesToBase64Url(new TextEncoder().encode(JSON.stringify(claims)));
}

function decodeClaims(value: string): SessionClaims | null {
  try {
    const bytes = base64UrlToBytes(value);
    if (!bytes) {
      return null;
    }
    const parsed = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) as Partial<SessionClaims>;
    if (
      typeof parsed.oid !== 'string' ||
      typeof parsed.tid !== 'string' ||
      typeof parsed.ver !== 'number' ||
      typeof parsed.exp !== 'number' ||
      !Number.isInteger(parsed.ver) ||
      !Number.isInteger(parsed.exp)
    ) {
      return null;
    }
    if (parsed.src !== undefined && parsed.src !== 'account') {
      return null;
    }
    if (parsed.eml !== undefined && (typeof parsed.eml !== 'string' || parsed.eml.length > 254)) {
      return null;
    }
    const claims: SessionClaims = { oid: parsed.oid, tid: parsed.tid, ver: parsed.ver, exp: parsed.exp };
    if (parsed.src === 'account') {
      claims.src = 'account';
    }
    if (parsed.eml !== undefined) {
      claims.eml = parsed.eml;
    }
    return claims;
  } catch {
    return null;
  }
}

export async function createSessionValue(secret: string, claims: SessionClaims): Promise<string> {
  const payload = encodeClaims(claims);
  const signature = await signPayload(secret, payload);
  return `${payload}.${signature}`;
}

export async function readSessionClaims(secret: string | null, cookieHeader: string | null, nowSeconds: number): Promise<SessionClaims | null> {
  if (!isStrongSecret(secret)) {
    return null;
  }
  const raw = readCookie(cookieHeader, SESSION_COOKIE);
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
