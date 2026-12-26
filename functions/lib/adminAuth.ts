import { hashInviteToken, secretsMatch, signingSecret } from './crypto.ts';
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
import { consumeRateLimit } from './rateLimit.ts';
import { tooManyRequests } from './headers.ts';
import {
  ADMIN_SESSION_ID,
  clearAdminSessionCookie,
  createAdminSessionValue,
  encodeAdminSessionCookie,
  readAdminSessionClaims,
  type AdminSessionClaims,
} from './adminSession.ts';
import {
  clearSessionCookie,
  createSessionValue,
  readSessionClaims,
  encodeSessionCookie,
  sessionTtlSeconds,
} from './session.ts';
import { DUMMY_PASSWORD_HASH, MAX_PASSWORD_CHARS, MIN_PASSWORD_CHARS, verifyPassword } from './password.ts';
import type { D1Database, Env, PagesContext } from '../types.ts';

const EMAIL_MAX = 254;
const LOGIN_IP_LIMIT = 8;
const LOGIN_EMAIL_LIMIT = 8;
const LOGIN_WINDOW_SECONDS = 900;
const DUMMY_EMAIL = 'missing-admin-email-placeholder@example.invalid';
const DUMMY_PASSWORD = 'missing-admin-password-placeholder';
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type AccountRole = 'organizer' | 'admin';

export interface UserAccountRow {
  id: string;
  email: string;
  display_name: string;
  role: AccountRole;
  password_hash: string;
  session_version: number;
  disabled_at: string | null;
}

interface AdminSessionRow {
  session_version: number;
  session_expires_at: string | null;
}

export interface AdminSessionInfo {
  isAdmin: boolean;
  email: string | null;
  displayName: string | null;
}

export interface AccountOrganizerSession {
  account: UserAccountRow;
  email: string;
}

export function normalizeEmail(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const email = value.trim().toLowerCase();
  if (email.length < 3 || email.length > EMAIL_MAX || !EMAIL_PATTERN.test(email)) {
    return null;
  }
  return email;
}

function byteLength(value: string): number {
  return new TextEncoder().encode(value).length;
}

/** Env-configured primary admin password: ADMIN_PASSWORD, falling back to the existing SUPER_ADMIN_SECRET. */
function envAdminPassword(env: Env): string | null {
  const candidate =
    typeof env.ADMIN_PASSWORD === 'string' && env.ADMIN_PASSWORD.length > 0 ? env.ADMIN_PASSWORD : env.SUPER_ADMIN_SECRET;
  if (typeof candidate !== 'string' || byteLength(candidate) < MIN_PASSWORD_CHARS || candidate.length > MAX_PASSWORD_CHARS) {
    return null;
  }
  return candidate;
}

function envAdminEmail(env: Env): string | null {
  return normalizeEmail(env.ADMIN_EMAIL);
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

export async function loadAccountById(db: D1Database, id: string): Promise<UserAccountRow | null> {
  return queryFirst<UserAccountRow>(
    db,
    `SELECT id, email, display_name, role, password_hash, session_version, disabled_at
     FROM user_accounts WHERE id = ? AND disabled_at IS NULL`,
    [id],
  );
}

async function loadAccountByEmail(db: D1Database, email: string): Promise<UserAccountRow | null> {
  return queryFirst<UserAccountRow>(
    db,
    `SELECT id, email, display_name, role, password_hash, session_version, disabled_at
     FROM user_accounts WHERE email = ? AND disabled_at IS NULL`,
    [email],
  );
}

async function adminClaimsAreCurrent(
  db: D1Database,
  claims: AdminSessionClaims,
  now: Date,
): Promise<boolean> {
  if (claims.uid) {
    const account = await loadAccountById(db, claims.uid);
    return Boolean(account && account.role === 'admin' && account.session_version === claims.ver);
  }
  const row = await loadAdminRow(db);
  return Boolean(row && row.session_version === claims.ver && !isExpired(row.session_expires_at, nowIso(now)));
}

export async function readAdminSessionInfo(env: Env, request: Request, now = new Date()): Promise<AdminSessionInfo> {
  const signing = signingSecret(env);
  if (!signing || !env.DB) {
    return { isAdmin: false, email: null, displayName: null };
  }
  const claims = await readAdminSessionClaims(signing, request.headers.get('Cookie'), nowSeconds(now));
  if (!claims) {
    return { isAdmin: false, email: null, displayName: null };
  }
  try {
    if (!(await adminClaimsAreCurrent(env.DB, claims, now))) {
      return { isAdmin: false, email: null, displayName: null };
    }
    if (claims.uid) {
      const account = await loadAccountById(env.DB, claims.uid);
      const email = claims.eml ?? account?.email ?? null;
      return { isAdmin: true, email, displayName: account?.display_name ?? email };
    }
    const email = claims.eml ?? envAdminEmail(env);
    return { isAdmin: true, email, displayName: email };
  } catch {
    return { isAdmin: false, email: null, displayName: null };
  }
}

export async function isSuperAdminSession(env: Env, request: Request, now = new Date()): Promise<boolean> {
  return (await readAdminSessionInfo(env, request, now)).isAdmin;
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

/** Resolve an email + password organizer account session carried in the organizer cookie. */
export async function readAccountOrganizerSession(
  env: Env,
  request: Request,
  now = new Date(),
): Promise<AccountOrganizerSession | null> {
  const signing = signingSecret(env);
  if (!signing || !env.DB) {
    return null;
  }
  const claims = await readSessionClaims(signing, request.headers.get('Cookie'), nowSeconds(now));
  if (!claims || claims.src !== 'account') {
    return null;
  }
  try {
    const account = await loadAccountById(env.DB, claims.oid);
    if (!account || account.role !== 'organizer' || account.session_version !== claims.ver) {
      return null;
    }
    return { account, email: claims.eml ?? account.email };
  } catch {
    return null;
  }
}

export async function handleAdminSessionGet(context: PagesContext, now = new Date()): Promise<Response> {
  const admin = await readAdminSessionInfo(context.env, context.request, now);
  if (admin.isAdmin) {
    return jsonResponse({
      ok: true,
      isSuperAdmin: true,
      signedIn: true,
      role: 'admin',
      email: admin.email,
      displayName: admin.displayName,
    });
  }
  const organizer = await readAccountOrganizerSession(context.env, context.request, now);
  if (organizer) {
    return jsonResponse({
      ok: true,
      isSuperAdmin: false,
      signedIn: true,
      role: 'organizer',
      email: organizer.email,
      displayName: organizer.account.display_name,
    });
  }
  return jsonResponse({ ok: true, isSuperAdmin: false, signedIn: false, role: null, email: null, displayName: null });
}

async function bumpAccountVersion(db: D1Database, account: UserAccountRow): Promise<number | null> {
  const nextVersion = account.session_version + 1;
  const changes = await executeChanges(
    db,
    'UPDATE user_accounts SET session_version = ? WHERE id = ? AND session_version = ? AND disabled_at IS NULL',
    [nextVersion, account.id, account.session_version],
  );
  return changes === 1 ? nextVersion : null;
}

async function issueAdminCookie(
  signing: string,
  claims: AdminSessionClaims,
  body: Record<string, unknown>,
  ttl: number,
): Promise<Response> {
  const value = await createAdminSessionValue(signing, claims);
  const headers = new Headers();
  headers.append('Set-Cookie', encodeAdminSessionCookie(value, ttl));
  headers.append('Set-Cookie', clearSessionCookie());
  return jsonResponse(body, 200, headers);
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
  const limited = await enforceRateLimit(
    context.env,
    context.request,
    'login',
    LOGIN_IP_LIMIT,
    LOGIN_WINDOW_SECONDS,
    nowSeconds(now),
  );
  if (limited) {
    return limited;
  }
  const body = await readJsonObject(context.request);
  const rawEmail = typeof body?.email === 'string' ? body.email : '';
  const password = typeof body?.password === 'string' ? body.password : '';
  if (rawEmail.length < 1 || rawEmail.length > EMAIL_MAX || password.length < 1 || password.length > MAX_PASSWORD_CHARS) {
    return badRequest();
  }
  const email = normalizeEmail(rawEmail) ?? '';
  const emailBucket = await hashInviteToken(signing, `login-email:${email || rawEmail.trim().toLowerCase()}`);
  const emailLimit = await consumeRateLimit(
    context.env.DB,
    `login-email:${emailBucket}`,
    LOGIN_EMAIL_LIMIT,
    LOGIN_WINDOW_SECONDS,
    nowSeconds(now),
  );
  if (!emailLimit.ok) {
    return tooManyRequests(emailLimit.retryAfterSeconds);
  }

  // Env-configured primary admin: always compare both email and password in constant time.
  const configuredEmail = envAdminEmail(context.env);
  const configuredPassword = envAdminPassword(context.env);
  const emailMatches = await secretsMatch(signing, email || DUMMY_EMAIL, configuredEmail ?? DUMMY_EMAIL);
  const passwordMatches = await secretsMatch(signing, password, configuredPassword ?? DUMMY_PASSWORD);
  const envAdminOk = Boolean(configuredEmail && configuredPassword && email && emailMatches && passwordMatches);

  // D1 accounts: always run one PBKDF2 verification so misses cost the same as hits.
  let account: UserAccountRow | null = null;
  if (email) {
    try {
      account = await loadAccountByEmail(context.env.DB, email);
    } catch {
      account = null;
    }
  }
  const accountPasswordOk = await verifyPassword(password, account?.password_hash ?? DUMMY_PASSWORD_HASH);
  const accountOk = Boolean(account && accountPasswordOk && !envAdminOk);

  const ttl = sessionTtlSeconds(context.env);
  const exp = nowSeconds(now) + ttl;

  if (envAdminOk && configuredEmail) {
    const row = await ensureAdminRow(context.env.DB);
    if (!row) {
      return unavailable();
    }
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
    return issueAdminCookie(
      signing,
      { kind: 'admin', ver: nextVersion, exp, eml: configuredEmail },
      { ok: true, isSuperAdmin: true, signedIn: true, role: 'admin', email: configuredEmail, displayName: configuredEmail },
      ttl,
    );
  }

  if (accountOk && account) {
    const nextVersion = await bumpAccountVersion(context.env.DB, account);
    if (nextVersion === null) {
      return unavailable();
    }
    if (account.role === 'admin') {
      return issueAdminCookie(
        signing,
        { kind: 'admin', ver: nextVersion, exp, uid: account.id, eml: account.email },
        {
          ok: true,
          isSuperAdmin: true,
          signedIn: true,
          role: 'admin',
          email: account.email,
          displayName: account.display_name,
        },
        ttl,
      );
    }
    const value = await createSessionValue(signing, {
      oid: account.id,
      tid: '',
      ver: nextVersion,
      exp,
      src: 'account',
      eml: account.email,
    });
    const headers = new Headers();
    headers.append('Set-Cookie', encodeSessionCookie(value, ttl));
    headers.append('Set-Cookie', clearAdminSessionCookie());
    return jsonResponse(
      {
        ok: true,
        isSuperAdmin: false,
        signedIn: true,
        role: 'organizer',
        email: account.email,
        displayName: account.display_name,
      },
      200,
      headers,
    );
  }

  return unauthorized();
}

/**
 * Revoke every signed-in session carried by the request (env admin, D1 admin, D1 organizer
 * account, and invite-based organizer) server-side and return headers that clear both cookies.
 * Shared by DELETE /api/admin/session and POST /api/auth/logout.
 */
export async function revokeAllSessions(env: Env, request: Request, now = new Date()): Promise<Headers> {
  const signing = signingSecret(env);
  const db = env.DB;
  if (signing && db) {
    const cookie = request.headers.get('Cookie');
    try {
      const claims = await readAdminSessionClaims(signing, cookie, nowSeconds(now));
      if (claims && (await adminClaimsAreCurrent(db, claims, now))) {
        if (claims.uid) {
          await executeChanges(
            db,
            'UPDATE user_accounts SET session_version = session_version + 1 WHERE id = ? AND session_version = ?',
            [claims.uid, claims.ver],
          );
        } else {
          await executeChanges(
            db,
            `UPDATE super_admin_sessions
             SET session_version = session_version + 1, session_expires_at = NULL
             WHERE id = ? AND session_version = ?`,
            [ADMIN_SESSION_ID, claims.ver],
          );
        }
      }
      const orgClaims = await readSessionClaims(signing, cookie, nowSeconds(now));
      if (orgClaims && orgClaims.src !== 'account') {
        // Invite-based organizer session: revoke it server-side as well.
        await executeChanges(
          db,
          `UPDATE tournament_organizers
           SET session_version = session_version + 1, session_expires_at = NULL
           WHERE id = ? AND session_version = ?`,
          [orgClaims.oid, orgClaims.ver],
        );
      }
      const organizer = await readAccountOrganizerSession(env, request, now);
      if (organizer) {
        await executeChanges(
          db,
          'UPDATE user_accounts SET session_version = session_version + 1 WHERE id = ? AND session_version = ?',
          [organizer.account.id, organizer.account.session_version],
        );
      }
    } catch {
      // Logout still clears cookies below.
    }
  }
  const headers = new Headers();
  headers.append('Set-Cookie', clearAdminSessionCookie());
  headers.append('Set-Cookie', clearSessionCookie());
  return headers;
}

export async function handleAdminLogout(context: PagesContext, now = new Date()): Promise<Response> {
  const originError = requireSameOrigin(context.request);
  if (originError) {
    return originError;
  }
  const headers = await revokeAllSessions(context.env, context.request, now);
  return jsonResponse({ ok: true, isSuperAdmin: false, signedIn: false, role: null, email: null, displayName: null },
    200,
    headers,);
}
