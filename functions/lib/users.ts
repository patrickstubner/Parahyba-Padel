import { bytesToBase64Url, generateInviteToken, isInviteToken, randomId, signPayload, signingSecret, tokenHashSecret } from './crypto.ts';
import { executeChanges, queryAll, queryFirst } from './d1.ts';
import { jsonResponse } from './headers.ts';
import {
  badRequest,
  enforceRateLimit,
  notFound,
  nowIso,
  nowSeconds,
  readJsonObject,
  requireSameOrigin,
  unauthorized,
  unavailable,
} from './http.ts';
import { normalizeEmail, readAdminSessionInfo, type AccountRole } from './adminAuth.ts';
import { readAdminSessionClaims } from './adminSession.ts';
import { hashPassword, MAX_PASSWORD_CHARS, MIN_PASSWORD_CHARS } from './password.ts';
import { isValidId } from './validation.ts';
import type { D1Database, Env, PagesContext } from '../types.ts';

/**
 * Admin-only user management for D1 `user_accounts` and the public one-time password
 * setup/reset flow. Raw tokens are 256-bit, live only in the URL fragment of the shared link,
 * and are stored only as domain-separated HMAC-SHA-256 digests.
 */

export const RESET_TOKEN_TTL_SECONDS = 60 * 60;
const DISPLAY_NAME_MAX = 80;
const LOCKED_HASH_PREFIX = 'locked$';
const ADMIN_LIST_LIMIT = 120;
const ADMIN_MUTATION_LIMIT = 60;
const RESET_PREVIEW_LIMIT = 30;
const RESET_CONFIRM_LIMIT = 10;
const RESET_WINDOW_SECONDS = 900;

export type ResetPurpose = 'setup' | 'reset';

export interface ManagedUser {
  id: string;
  email: string;
  displayName: string;
  role: AccountRole;
  createdAt: string;
  disabledAt: string | null;
  hasPendingReset: boolean;
}

interface ManagedUserRow {
  id: string;
  email: string;
  display_name: string;
  role: AccountRole;
  created_at: string;
  disabled_at: string | null;
  has_pending_reset: number;
}

interface ResetTokenRow {
  id: string;
  user_id: string;
  purpose: ResetPurpose;
  expires_at: string;
  consumed_at: string | null;
  email: string;
  display_name: string;
  disabled_at: string | null;
}

interface AdminActor {
  email: string | null;
  /** D1 account id when the signed-in admin is a D1 admin account; null for the environment admin. */
  accountId: string | null;
}

function addSeconds(now: Date, seconds: number): string {
  return new Date(now.getTime() + seconds * 1000).toISOString();
}

function byteLength(value: string): number {
  return new TextEncoder().encode(value).length;
}

/** Password policy for the reset flow: 12..256 UTF-8 bytes. */
export function isAcceptablePasswordBytes(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > MAX_PASSWORD_CHARS) {
    return false;
  }
  const bytes = byteLength(value);
  return bytes >= MIN_PASSWORD_CHARS && bytes <= MAX_PASSWORD_CHARS;
}

function sanitizeDisplayName(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const name = value.trim().replace(/\s+/g, ' ');
  if (name.length < 1 || name.length > DISPLAY_NAME_MAX) {
    return null;
  }
  return name;
}

function isAccountRole(value: unknown): value is AccountRole {
  return value === 'organizer' || value === 'admin';
}

/** Unguessable placeholder that `verifyPassword` always rejects (it is not a PBKDF2 hash). */
export function createLockedPasswordHash(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return LOCKED_HASH_PREFIX + bytesToBase64Url(bytes);
}

/** Domain-separated HMAC-SHA-256 digest so reset tokens can never collide with invite token digests. */
export async function hashResetToken(secret: string, token: string): Promise<string> {
  return signPayload(secret, 'password-reset:' + token);
}

export function passwordResetLink(origin: string, token: string): string {
  return origin + '/#reset=' + token;
}

function toManagedUser(row: ManagedUserRow): ManagedUser {
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    role: row.role,
    createdAt: row.created_at,
    disabledAt: row.disabled_at,
    hasPendingReset: Number(row.has_pending_reset) === 1,
  };
}

const MANAGED_USER_SELECT = `SELECT u.id, u.email, u.display_name, u.role, u.created_at, u.disabled_at,
  EXISTS (
    SELECT 1 FROM password_reset_tokens p
    WHERE p.user_id = u.id AND p.consumed_at IS NULL AND p.expires_at > ?
  ) AS has_pending_reset
  FROM user_accounts u`;

async function loadManagedUser(db: D1Database, id: string, now: string): Promise<ManagedUser | null> {
  const row = await queryFirst<ManagedUserRow>(db, MANAGED_USER_SELECT + ' WHERE u.id = ?', [now, id]);
  return row ? toManagedUser(row) : null;
}

/**
 * Resolve the signed-in admin actor. Returns a 401 response for anonymous callers and for
 * signed-in non-admin accounts, without revealing whether any account exists.
 */
async function requireAdminActor(env: Env, request: Request, now: Date): Promise<AdminActor | Response> {
  const info = await readAdminSessionInfo(env, request, now);
  if (!info.isAdmin) {
    return unauthorized();
  }
  const signing = signingSecret(env);
  const claims = signing ? await readAdminSessionClaims(signing, request.headers.get('Cookie'), nowSeconds(now)) : null;
  return { email: info.email, accountId: claims?.uid ?? null };
}

async function prepareAdminMutation(
  context: PagesContext,
  action: string,
  now: Date,
): Promise<{ actor: AdminActor; db: D1Database; hashing: string } | Response> {
  const originError = requireSameOrigin(context.request);
  if (originError) {
    return originError;
  }
  const actor = await requireAdminActor(context.env, context.request, now);
  if (actor instanceof Response) {
    return actor;
  }
  const hashing = tokenHashSecret(context.env);
  if (!context.env.DB || !hashing) {
    return unavailable();
  }
  const limited = await enforceRateLimit(context.env, context.request, action, ADMIN_MUTATION_LIMIT, 3600, nowSeconds(now));
  if (limited) {
    return limited;
  }
  return { actor, db: context.env.DB, hashing };
}

async function issueResetToken(
  db: D1Database,
  hashing: string,
  userId: string,
  purpose: ResetPurpose,
  createdByEmail: string | null,
  now: Date,
): Promise<{ token: string; expiresAt: string }> {
  const nowText = nowIso(now);
  // Any earlier unconsumed link for this user stops working as soon as a new one is issued.
  await executeChanges(
    db,
    'UPDATE password_reset_tokens SET consumed_at = ? WHERE user_id = ? AND consumed_at IS NULL',
    [nowText, userId],
  );
  const token = generateInviteToken();
  const tokenHash = await hashResetToken(hashing, token);
  const expiresAt = addSeconds(now, RESET_TOKEN_TTL_SECONDS);
  await executeChanges(
    db,
    `INSERT INTO password_reset_tokens (id, user_id, token_hash, purpose, expires_at, consumed_at, created_at, created_by_email)
     VALUES (?, ?, ?, ?, ?, NULL, ?, ?)`,
    [randomId('prt'), userId, tokenHash, purpose, expiresAt, nowText, createdByEmail],
  );
  return { token, expiresAt };
}

export async function handleListUsers(context: PagesContext, now = new Date()): Promise<Response> {
  const actor = await requireAdminActor(context.env, context.request, now);
  if (actor instanceof Response) {
    return actor;
  }
  if (!context.env.DB) {
    return unavailable();
  }
  const limited = await enforceRateLimit(context.env, context.request, 'users-list', ADMIN_LIST_LIMIT, 3600, nowSeconds(now));
  if (limited) {
    return limited;
  }
  const rows = await queryAll<ManagedUserRow>(
    context.env.DB,
    MANAGED_USER_SELECT + ' ORDER BY u.created_at ASC, u.email ASC',
    [nowIso(now)],
  );
  return jsonResponse({ ok: true, users: rows.map(toManagedUser) });
}

export async function handleCreateUser(context: PagesContext, now = new Date()): Promise<Response> {
  const prepared = await prepareAdminMutation(context, 'users-create', now);
  if (prepared instanceof Response) {
    return prepared;
  }
  const body = await readJsonObject(context.request);
  const email = normalizeEmail(body?.email);
  const displayName = sanitizeDisplayName(body?.displayName);
  const role = body?.role;
  if (!email || !displayName || !isAccountRole(role)) {
    return badRequest();
  }
  // The environment admin (ADMIN_EMAIL) is not stored in user_accounts. Creating a row for it
  // would add a second shadow password and a row the environment admin cannot disable.
  const envEmail = normalizeEmail(context.env.ADMIN_EMAIL);
  if (envEmail && email === envEmail) {
    return jsonResponse({ error: 'email_exists' }, 409);
  }
  const existing = await queryFirst<{ id: string }>(prepared.db, 'SELECT id FROM user_accounts WHERE email = ?', [email]);
  if (existing) {
    return jsonResponse({ error: 'email_exists' }, 409);
  }
  const id = randomId('usr');
  try {
    await executeChanges(
      prepared.db,
      `INSERT INTO user_accounts (id, email, display_name, role, password_hash, session_version, created_at, disabled_at)
       VALUES (?, ?, ?, ?, ?, 0, ?, NULL)`,
      [id, email, displayName, role, createLockedPasswordHash(), nowIso(now)],
    );
  } catch {
    const raced = await queryFirst<{ id: string }>(prepared.db, 'SELECT id FROM user_accounts WHERE email = ?', [email]);
    return raced ? jsonResponse({ error: 'email_exists' }, 409) : unavailable();
  }
  const issued = await issueResetToken(prepared.db, prepared.hashing, id, 'setup', prepared.actor.email, now);
  const user = await loadManagedUser(prepared.db, id, nowIso(now));
  if (!user) {
    return unavailable();
  }
  return jsonResponse(
    {
      ok: true,
      user,
      resetLink: passwordResetLink(new URL(context.request.url).origin, issued.token),
      expiresAt: issued.expiresAt,
    },
    201,
  );
}

async function loadTargetUser(
  context: PagesContext,
  db: D1Database,
): Promise<{ id: string; email: string; disabled_at: string | null } | Response> {
  const id = context.params?.id;
  if (!isValidId(id)) {
    return badRequest();
  }
  const row = await queryFirst<{ id: string; email: string; disabled_at: string | null }>(
    db,
    'SELECT id, email, disabled_at FROM user_accounts WHERE id = ?',
    [id],
  );
  return row ?? notFound();
}

export async function handleCreateResetLink(context: PagesContext, now = new Date()): Promise<Response> {
  const prepared = await prepareAdminMutation(context, 'users-reset-link', now);
  if (prepared instanceof Response) {
    return prepared;
  }
  const target = await loadTargetUser(context, prepared.db);
  if (target instanceof Response) {
    return target;
  }
  if (target.disabled_at) {
    return jsonResponse({ error: 'account_disabled' }, 409);
  }
  const issued = await issueResetToken(prepared.db, prepared.hashing, target.id, 'reset', prepared.actor.email, now);
  return jsonResponse({
    ok: true,
    resetLink: passwordResetLink(new URL(context.request.url).origin, issued.token),
    expiresAt: issued.expiresAt,
  });
}

export async function handleSetUserStatus(context: PagesContext, now = new Date()): Promise<Response> {
  const prepared = await prepareAdminMutation(context, 'users-status', now);
  if (prepared instanceof Response) {
    return prepared;
  }
  const body = await readJsonObject(context.request);
  const disabled = body?.disabled;
  if (typeof disabled !== 'boolean') {
    return badRequest();
  }
  const target = await loadTargetUser(context, prepared.db);
  if (target instanceof Response) {
    return target;
  }
  const actorEmail = prepared.actor.email?.trim().toLowerCase() ?? null;
  const isSelf = prepared.actor.accountId === target.id || (actorEmail !== null && actorEmail === target.email);
  if (disabled && isSelf) {
    return jsonResponse({ error: 'cannot_disable_self' }, 409);
  }
  const nowText = nowIso(now);
  if (disabled) {
    // Revoke active sessions (session_version bump) and pending links immediately.
    await executeChanges(
      prepared.db,
      `UPDATE user_accounts
       SET disabled_at = COALESCE(disabled_at, ?), session_version = session_version + 1
       WHERE id = ?`,
      [nowText, target.id],
    );
    await executeChanges(
      prepared.db,
      'UPDATE password_reset_tokens SET consumed_at = ? WHERE user_id = ? AND consumed_at IS NULL',
      [nowText, target.id],
    );
  } else {
    await executeChanges(prepared.db, 'UPDATE user_accounts SET disabled_at = NULL WHERE id = ?', [target.id]);
  }
  const user = await loadManagedUser(prepared.db, target.id, nowText);
  if (!user) {
    return unavailable();
  }
  return jsonResponse({ ok: true, user });
}

function invalidOrExpired(status: 404 | 410): Response {
  return jsonResponse({ error: 'invalid_or_expired' }, status);
}

async function preparePublicReset(
  context: PagesContext,
  action: string,
  limit: number,
  now: Date,
): Promise<{ db: D1Database; body: Record<string, unknown> } | Response> {
  const originError = requireSameOrigin(context.request);
  if (originError) {
    return originError;
  }
  const hashing = tokenHashSecret(context.env);
  if (!context.env.DB || !hashing) {
    return unavailable();
  }
  const limited = await enforceRateLimit(context.env, context.request, action, limit, RESET_WINDOW_SECONDS, nowSeconds(now));
  if (limited) {
    return limited;
  }
  const body = await readJsonObject(context.request);
  if (!body) {
    return badRequest();
  }
  return { db: context.env.DB, body };
}

async function findResetToken(db: D1Database, hashing: string, token: string): Promise<ResetTokenRow | null> {
  const tokenHash = await hashResetToken(hashing, token);
  return queryFirst<ResetTokenRow>(
    db,
    `SELECT p.id, p.user_id, p.purpose, p.expires_at, p.consumed_at, u.email, u.display_name, u.disabled_at
     FROM password_reset_tokens p
     JOIN user_accounts u ON u.id = p.user_id
     WHERE p.token_hash = ?`,
    [tokenHash],
  );
}

function resetTokenUsable(row: ResetTokenRow | null, nowText: string): row is ResetTokenRow {
  return Boolean(row && row.consumed_at === null && row.expires_at > nowText && row.disabled_at === null);
}

export async function handlePasswordResetPreview(context: PagesContext, now = new Date()): Promise<Response> {
  const prepared = await preparePublicReset(context, 'password-reset-preview', RESET_PREVIEW_LIMIT, now);
  if (prepared instanceof Response) {
    return prepared;
  }
  const token = prepared.body.token;
  if (!isInviteToken(token)) {
    return invalidOrExpired(404);
  }
  const hashing = tokenHashSecret(context.env)!;
  const row = await findResetToken(prepared.db, hashing, token);
  const nowText = nowIso(now);
  if (!row) {
    return invalidOrExpired(404);
  }
  if (!resetTokenUsable(row, nowText)) {
    return invalidOrExpired(410);
  }
  return jsonResponse({
    ok: true,
    valid: true,
    email: row.email,
    displayName: row.display_name,
    purpose: row.purpose,
    expiresAt: row.expires_at,
  });
}

export async function handlePasswordResetConfirm(context: PagesContext, now = new Date()): Promise<Response> {
  const prepared = await preparePublicReset(context, 'password-reset-confirm', RESET_CONFIRM_LIMIT, now);
  if (prepared instanceof Response) {
    return prepared;
  }
  const token = prepared.body.token;
  const password = prepared.body.password;
  if (!isInviteToken(token)) {
    return invalidOrExpired(404);
  }
  if (!isAcceptablePasswordBytes(password)) {
    return jsonResponse({ error: 'invalid_password' }, 400);
  }
  const hashing = tokenHashSecret(context.env)!;
  const row = await findResetToken(prepared.db, hashing, token);
  const nowText = nowIso(now);
  if (!row) {
    return invalidOrExpired(404);
  }
  if (!resetTokenUsable(row, nowText)) {
    return invalidOrExpired(410);
  }
  // Hash before consuming so a hashing failure never burns the link.
  const passwordHash = await hashPassword(password);
  // Atomic single-use consume: only one concurrent request can flip consumed_at.
  const consumed = await executeChanges(
    prepared.db,
    `UPDATE password_reset_tokens
     SET consumed_at = ?
     WHERE id = ? AND consumed_at IS NULL AND expires_at > ?
       AND EXISTS (SELECT 1 FROM user_accounts u WHERE u.id = password_reset_tokens.user_id AND u.disabled_at IS NULL)`,
    [nowText, row.id, nowText],
  );
  if (consumed !== 1) {
    return invalidOrExpired(410);
  }
  const updated = await executeChanges(
    prepared.db,
    `UPDATE user_accounts
     SET password_hash = ?, session_version = session_version + 1
     WHERE id = ? AND disabled_at IS NULL`,
    [passwordHash, row.user_id],
  );
  if (updated !== 1) {
    return invalidOrExpired(410);
  }
  await executeChanges(
    prepared.db,
    'UPDATE password_reset_tokens SET consumed_at = ? WHERE user_id = ? AND consumed_at IS NULL',
    [nowText, row.user_id],
  );
  return jsonResponse({ ok: true });
}
