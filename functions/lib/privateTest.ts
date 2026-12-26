import { normalizeEmail, readAccountOrganizerSession, readAdminSessionInfo } from './adminAuth.ts';
import { bytesToBase64Url, signingSecret, timingSafeEqualText } from './crypto.ts';
import { queryFirst } from './d1.ts';
import { nowIso, nowSeconds } from './http.ts';
import { readSessionClaims } from './session.ts';
import type { D1Database, Env } from '../types.ts';

/** Header carrying the private spectator/TV view key on GET /api/t/:slug (never in the query string). */
export const TEST_KEY_HEADER = 'X-Test-Key';
/** Query parameter carrying the private view key on WebSocket upgrades (browsers cannot set WS headers). */
export const TEST_KEY_QUERY = 'key';
/** Internal header set by Pages Functions after authorizing a private test WebSocket upgrade. */
export const PRIVATE_TEST_ACCESS_HEADER = 'X-Private-Test-Access';
/**
 * HMAC-SHA256 (hex) of `privateTestAccessSignaturePayload(slug)` with LIVE_SYNC_INTERNAL_SECRET.
 * Proves to the live-sync Worker that Pages Functions, not an external caller, authorized the upgrade.
 */
export const PRIVATE_TEST_SIGNATURE_HEADER = 'X-Private-Test-Signature';

export function privateTestAccessSignaturePayload(slug: string): string {
  return `private-test-access
${slug}`;
}
/** Request header naming the tournament slug for organizer management by a signed-in creator. */
export const TOURNAMENT_SLUG_HEADER = 'X-Tournament-Slug';

const VIEW_KEY_BYTES = 32;
const VIEW_KEY_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export interface PrivateTestRow {
  id: string;
  is_private_test: number;
  created_by_email: string | null;
  private_view_key: string | null;
}

export function generatePrivateViewKey(): string {
  const bytes = new Uint8Array(VIEW_KEY_BYTES);
  crypto.getRandomValues(bytes);
  return bytesToBase64Url(bytes);
}

export function isPrivateViewKey(value: unknown): value is string {
  return typeof value === 'string' && VIEW_KEY_PATTERN.test(value);
}

export function viewKeyMatches(provided: string | null, stored: string | null): boolean {
  if (!isPrivateViewKey(provided) || !isPrivateViewKey(stored)) {
    return false;
  }
  return timingSafeEqualText(provided, stored);
}

/** Normalized email of the signed-in account (env admin, D1 admin, or D1 organizer account), else null. */
export async function readSignedInEmail(env: Env, request: Request, now = new Date()): Promise<string | null> {
  const admin = await readAdminSessionInfo(env, request, now);
  if (admin.isAdmin) {
    return normalizeEmail(admin.email);
  }
  const organizer = await readAccountOrganizerSession(env, request, now);
  if (organizer) {
    return normalizeEmail(organizer.email) ?? normalizeEmail(organizer.account.email);
  }
  return null;
}

export function isCreator(row: Pick<PrivateTestRow, 'created_by_email'>, email: string | null): boolean {
  if (!email || !row.created_by_email) {
    return false;
  }
  const owner = normalizeEmail(row.created_by_email);
  return owner !== null && owner === email;
}

/**
 * Tournament id of a valid tournament-scoped organizer session (invite link / QR redemption).
 * Account sessions (email + password) are not tournament-scoped and return null.
 */
export async function readScopedOrganizerTournamentId(env: Env, request: Request, now = new Date()): Promise<string | null> {
  const signing = signingSecret(env);
  if (!signing || !env.DB) {
    return null;
  }
  const claims = await readSessionClaims(signing, request.headers.get('Cookie'), nowSeconds(now));
  if (!claims || claims.src === 'account') {
    return null;
  }
  const row = await queryFirst<{ tournament_id: string }>(
    env.DB,
    `SELECT o.tournament_id AS tournament_id
     FROM tournament_organizers o
     WHERE o.id = ? AND o.tournament_id = ? AND o.status = 'active' AND o.session_version = ?
       AND o.session_expires_at IS NOT NULL AND o.session_expires_at > ?`,
    [claims.oid, claims.tid, claims.ver, nowIso(now)],
  );
  return row?.tournament_id ?? null;
}

export async function loadPrivateTestBySlug(db: D1Database, slug: string): Promise<(PrivateTestRow & { slug: string; status: string }) | null> {
  return queryFirst<PrivateTestRow & { slug: string; status: string }>(
    db,
    'SELECT id, slug, status, is_private_test, created_by_email, private_view_key FROM tournaments WHERE slug = ?',
    [slug],
  );
}

/** Creator session, tournament-scoped organizer session for this tournament, or matching view key. */
export async function canViewPrivateTest(
  env: Env,
  request: Request,
  row: PrivateTestRow,
  providedKey: string | null,
  now = new Date(),
): Promise<boolean> {
  if (viewKeyMatches(providedKey, row.private_view_key)) {
    return true;
  }
  const email = await readSignedInEmail(env, request, now);
  if (isCreator(row, email)) {
    return true;
  }
  const scoped = await readScopedOrganizerTournamentId(env, request, now);
  return scoped !== null && scoped === row.id;
}
