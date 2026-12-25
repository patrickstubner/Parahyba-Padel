import { isStrongSecret, secretsMatch, signingSecret } from './crypto.ts';
import { executeChanges, queryFirst } from './d1.ts';
import { jsonResponse } from './headers.ts';
import {
  badRequest,
  enforceRateLimit,
  nowIso,
  nowSeconds,
  readJsonObject,
  requireSameOrigin,
  unauthorized,
  unavailable,
} from './http.ts';
import {
  ADMIN_SESSION_ID,
  clearAdminSessionCookie,
  createAdminSessionValue,
  encodeAdminSessionCookie,
  readAdminSessionClaims,
} from './adminSession.ts';
import { sessionTtlSeconds } from './session.ts';
import type { D1Database, Env, PagesContext } from '../types.ts';

const SECRET_MAX = 256;
const DUMMY_SECRET = 'missing-super-admin-secret-placeholder-32b';

interface AdminSessionRow {
  session_version: number;
  session_expires_at: string | null;
}

function adminSecret(env: Env): string | null {
  return isStrongSecret(env.SUPER_ADMIN_SECRET) ? env.SUPER_ADMIN_SECRET : null;
}

function addSeconds(now: Date, seconds: number): string {
  return new Date(now.getTime() + seconds * 1000).toISOString();
}

function isExpired(iso: string | null, now: string): boolean {
  return !iso || iso <= now;
}

async function loadAdminRow(db: D1Database): Promise<AdminSessionRow | null> {
  return queryFirst<AdminSessionRow>(
    db,
    'SELECT session_version, session_expires_at FROM super_admin_sessions WHERE id = ?',
    [ADMIN_SESSION_ID],
  );
}

async function ensureAdminRow(db: D1Database): Promise<AdminSessionRow | null> {
  const existing = await loadAdminRow(db);
  if (existing) {
    return existing;
  }
  await executeChanges(
    db,
    'INSERT OR IGNORE INTO super_admin_sessions (id, session_version, session_expires_at) VALUES (?, ?, ?)',
    [ADMIN_SESSION_ID, 0, null],
  );
  return loadAdminRow(db);
}

export async function isSuperAdminSession(env: Env, request: Request, now = new Date()): Promise<boolean> {
  const signing = signingSecret(env);
  if (!signing || !env.DB || !adminSecret(env)) {
    return false;
  }
  const claims = await readAdminSessionClaims(signing, request.headers.get('Cookie'), nowSeconds(now));
  if (!claims) {
    return false;
  }
  try {
    const row = await loadAdminRow(env.DB);
    if (!row || row.session_version !== claims.ver || isExpired(row.session_expires_at, nowIso(now))) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export async function requireSuperAdmin(
  env: Env,
  request: Request,
  now = new Date(),
): Promise<true | Response> {
  if (await isSuperAdminSession(env, request, now)) {
    return true;
  }
  return unauthorized();
}

export async function handleAdminSessionGet(context: PagesContext, now = new Date()): Promise<Response> {
  const isSuperAdmin = await isSuperAdminSession(context.env, context.request, now);
  return jsonResponse({ ok: true, isSuperAdmin });
}

export async function handleAdminLogin(context: PagesContext, now = new Date()): Promise<Response> {
  const originError = requireSameOrigin(context.request);
  if (originError) {
    return originError;
  }
  const signing = signingSecret(context.env);
  if (!signing || !context.env.DB) {
    return signing ? unavailable() : unauthorized();
  }
  const limited = await enforceRateLimit(context.env, context.request, 'admin-login', 8, 900, nowSeconds(now));
  if (limited) {
    return limited;
  }
  const body = await readJsonObject(context.request);
  const submitted = typeof body?.secret === 'string' ? body.secret : '';
  if (submitted.length < 1 || submitted.length > SECRET_MAX) {
    return badRequest();
  }
  const expected = adminSecret(context.env) ?? DUMMY_SECRET;
  const matched = await secretsMatch(signing, submitted, expected);
  if (!adminSecret(context.env) || !matched) {
    return unauthorized();
  }
  const row = await ensureAdminRow(context.env.DB);
  if (!row) {
    return unavailable();
  }
  const ttl = sessionTtlSeconds(context.env);
  const nextVersion = row.session_version + 1;
  const changes = await executeChanges(
    context.env.DB,
    `UPDATE super_admin_sessions
     SET session_version = ?, session_expires_at = ?
     WHERE id = ? AND session_version = ?`,
    [nextVersion, addSeconds(now, ttl), ADMIN_SESSION_ID, row.session_version],
  );
  if (changes !== 1) {
    return unavailable();
  }
  const value = await createAdminSessionValue(signing, {
    kind: 'admin',
    ver: nextVersion,
    exp: nowSeconds(now) + ttl,
  });
  return jsonResponse({ ok: true, isSuperAdmin: true }, 200, {
    'Set-Cookie': encodeAdminSessionCookie(value, ttl),
  });
}

export async function handleAdminLogout(context: PagesContext, now = new Date()): Promise<Response> {
  const originError = requireSameOrigin(context.request);
  if (originError) {
    return originError;
  }
  if (context.env.DB && (await isSuperAdminSession(context.env, context.request, now))) {
    const claims = await readAdminSessionClaims(
      signingSecret(context.env),
      context.request.headers.get('Cookie'),
      nowSeconds(now),
    );
    if (claims) {
      await executeChanges(
        context.env.DB,
        `UPDATE super_admin_sessions
         SET session_version = session_version + 1, session_expires_at = NULL
         WHERE id = ? AND session_version = ?`,
        [ADMIN_SESSION_ID, claims.ver],
      );
    }
  }
  return jsonResponse({ ok: true, isSuperAdmin: false }, 200, { 'Set-Cookie': clearAdminSessionCookie() });
}
