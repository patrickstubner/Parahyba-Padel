import { executeChanges, queryAll, queryFirst } from './d1.ts';
import { generateInviteToken, hashInviteToken, isInviteToken, randomId, tokenHashSecret } from './crypto.ts';
import { jsonResponse } from './headers.ts';
import {
  badRequest,
  enforceRateLimit,
  forbidden,
  notFound,
  nowIso,
  nowSeconds,
  readJsonObject,
  requireSameOrigin,
  unauthorized,
  unavailable,
} from './http.ts';
import {
  createSessionValue,
  encodeSessionCookie,
  readSessionClaims,
  sessionTtlSeconds,
} from './session.ts';
import { signingSecret } from './crypto.ts';
import { readAccountOrganizerSession, readAdminSessionInfo, revokeAllSessions } from './adminAuth.ts';
import {
  TOURNAMENT_SLUG_HEADER,
  isCreator,
  readScopedOrganizerTournamentId,
  readSignedInEmail,
} from './privateTest.ts';
import type { UserAccountRow } from './adminAuth.ts';
import { isNonEmptyString, isValidId, isValidSlug } from './validation.ts';
import type { D1Database, Env, PagesContext } from '../types.ts';

export const LINK_TTL_SECONDS = 24 * 60 * 60;
export const QR_TTL_SECONDS = 15 * 60;
const NAME_MAX = 80;
const NOTE_MAX = 120;
const TITLE_MAX = 120;

export type OrganizerRole = 'owner' | 'co_organizer';
export type OrganizerStatus = 'open' | 'active' | 'revoked';
export type InviteKind = 'link' | 'qr';

export interface OrganizerRow {
  id: string;
  tournament_id: string;
  role: OrganizerRole;
  name: string;
  note: string | null;
  token_hash: string | null;
  token_expires_at: string | null;
  status: OrganizerStatus;
  session_expires_at: string | null;
  redeemed_at: string | null;
  session_version: number;
  invite_kind: InviteKind;
  qr_token_hash: string | null;
  qr_expires_at: string | null;
}

interface TournamentAuthRow {
  id: string;
  slug: string;
  title: string;
  is_test: number;
}

export interface PublicOrganizer {
  id: string;
  name: string;
  note: string;
  role: OrganizerRole;
  status: OrganizerStatus | 'expired';
}

const ORGANIZER_COLUMNS = `id, tournament_id, role, name, note, token_hash, token_expires_at, status,
  session_expires_at, redeemed_at, session_version, invite_kind, qr_token_hash, qr_expires_at`;

function secrets(env: Env): { signing: string; hashing: string } | null {
  const signing = signingSecret(env);
  const hashing = tokenHashSecret(env);
  if (!signing || !hashing) {
    return null;
  }
  return { signing, hashing };
}

function sanitizeName(value: unknown): string | null {
  if (!isNonEmptyString(value)) {
    return null;
  }
  const name = value.trim().replace(/\s+/g, ' ');
  if (name.length < 2 || name.length > NAME_MAX) {
    return null;
  }
  return name;
}

function sanitizeNote(value: unknown): string {
  if (value === null || value === undefined) {
    return '';
  }
  if (typeof value !== 'string') {
    return '';
  }
  return value.trim().slice(0, NOTE_MAX);
}

function sanitizeTitle(value: unknown): string | null {
  if (!isNonEmptyString(value)) {
    return null;
  }
  const title = value.trim().replace(/\s+/g, ' ');
  if (title.length < 1 || title.length > TITLE_MAX) {
    return null;
  }
  return title;
}

function addSeconds(now: Date, seconds: number): string {
  return new Date(now.getTime() + seconds * 1000).toISOString();
}

function isExpired(iso: string | null, now: string): boolean {
  return !iso || iso <= now;
}

export function displayStatus(row: OrganizerRow, now: string): OrganizerStatus | 'expired' {
  if (row.status === 'revoked') {
    return 'revoked';
  }
  if (row.status === 'open' && isExpired(row.token_expires_at, now) && isExpired(row.qr_expires_at, now)) {
    return 'expired';
  }
  return row.status;
}

function toPublic(row: OrganizerRow, now: string): PublicOrganizer {
  return {
    id: row.id,
    name: row.name,
    note: row.note ?? '',
    role: row.role,
    status: displayStatus(row, now),
  };
}

async function clubTournamentBySlug(db: D1Database, slug: string): Promise<TournamentAuthRow | null> {
  return queryFirst<TournamentAuthRow>(
    db,
    'SELECT id, slug, title, is_test FROM tournaments WHERE is_test = ? AND is_private_test = 0 AND slug = ?',
    [0, slug],
  );
}

async function clubTournamentById(db: D1Database, id: string): Promise<TournamentAuthRow | null> {
  return queryFirst<TournamentAuthRow>(
    db,
    'SELECT id, slug, title, is_test FROM tournaments WHERE is_test = ? AND id = ?',
    [0, id],
  );
}

async function organizerById(db: D1Database, id: string): Promise<OrganizerRow | null> {
  return queryFirst<OrganizerRow>(db, `SELECT ${ORGANIZER_COLUMNS} FROM tournament_organizers WHERE id = ?`, [id]);
}

async function organizersForTournament(db: D1Database, tournamentId: string): Promise<OrganizerRow[]> {
  return queryAll<OrganizerRow>(
    db,
    `SELECT ${ORGANIZER_COLUMNS} FROM tournament_organizers WHERE tournament_id = ? ORDER BY role ASC, name ASC`,
    [tournamentId],
  );
}

async function findByTokenHash(db: D1Database, tokenHash: string): Promise<{ row: OrganizerRow; kind: InviteKind } | null> {
  const byLink = await queryFirst<OrganizerRow>(
    db,
    `SELECT ${ORGANIZER_COLUMNS} FROM tournament_organizers WHERE token_hash = ?`,
    [tokenHash],
  );
  if (byLink) {
    return { row: byLink, kind: 'link' };
  }
  const byQr = await queryFirst<OrganizerRow>(
    db,
    `SELECT ${ORGANIZER_COLUMNS} FROM tournament_organizers WHERE qr_token_hash = ?`,
    [tokenHash],
  );
  if (byQr) {
    return { row: byQr, kind: 'qr' };
  }
  return null;
}

export interface OrganizerSessionContext {
  organizer: OrganizerRow;
  tournament: TournamentAuthRow;
  /** Set when the session comes from an email + password organizer account instead of an invite. */
  accountEmail?: string;
}

function accountOrganizerRow(account: UserAccountRow): OrganizerRow {
  return {
    id: account.id,
    tournament_id: '',
    role: 'owner',
    name: account.display_name,
    note: '',
    token_hash: null,
    token_expires_at: null,
    status: 'active',
    session_expires_at: null,
    redeemed_at: null,
    session_version: account.session_version,
    invite_kind: 'link',
    qr_token_hash: null,
    qr_expires_at: null,
  };
}

export async function requireOrganizerSession(
  env: Env,
  request: Request,
  now = new Date(),
): Promise<OrganizerSessionContext | Response> {
  const keys = secrets(env);
  if (!keys || !env.DB) {
    return keys ? unavailable() : unauthorized();
  }
  const claims = await readSessionClaims(keys.signing, request.headers.get('Cookie'), nowSeconds(now));
  if (!claims) {
    return unauthorized();
  }
  if (claims.src === 'account') {
    const accountSession = await readAccountOrganizerSession(env, request, now);
    if (!accountSession) {
      return unauthorized();
    }
    return {
      organizer: accountOrganizerRow(accountSession.account),
      tournament: { id: '', slug: '', title: '', is_test: 0 },
      accountEmail: accountSession.email,
    };
  }
  const organizer = await organizerById(env.DB, claims.oid);
  const tournament = organizer ? await clubTournamentById(env.DB, organizer.tournament_id) : null;
  if (
    !organizer ||
    !tournament ||
    organizer.tournament_id !== claims.tid ||
    organizer.status !== 'active' ||
    organizer.session_version !== claims.ver ||
    isExpired(organizer.session_expires_at, nowIso(now))
  ) {
    return unauthorized();
  }
  return { organizer, tournament };
}

async function issueSessionResponse(
  env: Env,
  organizer: OrganizerRow,
  tournament: TournamentAuthRow,
  now: Date,
  extra: Record<string, unknown> = {},
): Promise<Response> {
  const keys = secrets(env);
  if (!keys) {
    return unauthorized();
  }
  const ttl = sessionTtlSeconds(env);
  const exp = nowSeconds(now) + ttl;
  const value = await createSessionValue(keys.signing, {
    oid: organizer.id,
    tid: tournament.id,
    ver: organizer.session_version,
    exp,
  });
  return jsonResponse(
    {
      ok: true,
      organizer: toPublic({ ...organizer, status: 'active' }, nowIso(now)),
      tournament: { slug: tournament.slug, title: tournament.title },
      ...extra,
    },
    200,
    { 'Set-Cookie': encodeSessionCookie(value, ttl) },
  );
}

export async function handleEnsure(context: PagesContext, now = new Date()): Promise<Response> {
  const originError = requireSameOrigin(context.request);
  if (originError) {
    return originError;
  }
  if (!secrets(context.env) || !context.env.DB) {
    return secrets(context.env) ? unavailable() : unauthorized();
  }
  const limited = await enforceRateLimit(context.env, context.request, 'ensure', 20, 3600, nowSeconds(now));
  if (limited) {
    return limited;
  }
  const body = await readJsonObject(context.request);
  const slug = typeof body?.slug === 'string' ? body.slug.trim().toLowerCase() : '';
  const title = sanitizeTitle(body?.title) ?? 'Parahyba Open';
  const ownerName = sanitizeName(body?.ownerName) ?? 'Organizador';
  if (!isValidSlug(slug)) {
    return badRequest();
  }

  const privateExisting = await privateTournamentBySlug(context.env.DB, slug);
  if (privateExisting) {
    // Never let /api/organizers/ensure mint an owner session for a private test tournament.
    const email = await readSignedInEmail(context.env, context.request, now);
    if (!isCreator(privateExisting, email)) {
      // Same 409 as an occupied public slug, so foreign private test slugs are not distinguishable.
      return jsonResponse({ error: 'conflict' }, 409);
    }
    return jsonResponse({
      ok: true,
      created: false,
      tournament: { slug: privateExisting.slug, title: privateExisting.title },
    });
  }

  const existingSession = await requireOrganizerSession(context.env, context.request, now);
  if (!(existingSession instanceof Response)) {
    if (isAccountScopedSession(existingSession) || existingSession.tournament.slug !== slug) {
      return forbidden();
    }
    return jsonResponse({
      ok: true,
      created: false,
      tournament: { slug: existingSession.tournament.slug, title: existingSession.tournament.title },
      organizer: toPublic(existingSession.organizer, nowIso(now)),
    });
  }

  const existingTournament = await clubTournamentBySlug(context.env.DB, slug);
  if (existingTournament) {
    const existing = await organizersForTournament(context.env.DB, existingTournament.id);
    return existing.length > 0 ? jsonResponse({ error: 'conflict' }, 409) : forbidden();
  }

  const tournamentId = randomId('t');
  try {
    await executeChanges(
      context.env.DB,
      `INSERT INTO tournaments (id, slug, created_by, title, event_date, format, status, is_test, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [tournamentId, slug, ownerName, title, nowIso(now).slice(0, 10), 'americano', 'live', 0, nowIso(now)],
    );
  } catch {
    return jsonResponse({ error: 'conflict' }, 409);
  }
  const tournament = await clubTournamentBySlug(context.env.DB, slug);
  if (!tournament) {
    return unavailable();
  }

  const ownerId = randomId('org');
  const ttl = sessionTtlSeconds(context.env);
  try {
    await executeChanges(
      context.env.DB,
      `INSERT INTO tournament_organizers (
         id, tournament_id, role, name, note, token_hash, token_expires_at, status, session_expires_at,
         redeemed_at, session_version, invite_kind, qr_token_hash, qr_expires_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        ownerId,
        tournament.id,
        'owner',
        ownerName,
        '',
        null,
        null,
        'active',
        addSeconds(now, ttl),
        nowIso(now),
        1,
        'link',
        null,
        null,
      ],
    );
  } catch {
    return jsonResponse({ error: 'conflict' }, 409);
  }
  const owner = await organizerById(context.env.DB, ownerId);
  if (!owner) {
    return unavailable();
  }
  return issueSessionResponse(context.env, owner, tournament, now, { created: true });
}


interface PrivateTournamentRef {
  id: string;
  slug: string;
  title: string;
  is_private_test: number;
  created_by_email: string | null;
}

async function privateTournamentBySlug(db: D1Database, slug: string): Promise<PrivateTournamentRef | null> {
  return queryFirst<PrivateTournamentRef>(
    db,
    'SELECT id, slug, title, is_private_test, created_by_email FROM tournaments WHERE slug = ? AND is_private_test = 1',
    [slug],
  );
}

async function privateTournamentById(db: D1Database, id: string): Promise<PrivateTournamentRef | null> {
  return queryFirst<PrivateTournamentRef>(
    db,
    'SELECT id, slug, title, is_private_test, created_by_email FROM tournaments WHERE id = ? AND is_private_test = 1',
    [id],
  );
}

function slugHint(request: Request): string | null {
  const header = request.headers.get(TOURNAMENT_SLUG_HEADER);
  const query = new URL(request.url).searchParams.get('slug');
  const raw = (header ?? query ?? '').trim().toLowerCase();
  return isValidSlug(raw) ? raw : null;
}

/**
 * Organizer management of a private test tournament: allowed for its creator (signed-in email match,
 * tournament named by the X-Tournament-Slug header) or for a tournament-scoped owner session of it.
 * Anyone else gets null (caller falls through) or, when the slug names a foreign private test, 'hidden'.
 */
async function privateTestOwnerContext(
  context: PagesContext,
  now: Date,
  tournamentId?: string,
): Promise<{ tournament: TournamentAuthRow } | 'hidden' | null> {
  const db = context.env.DB;
  if (!db) {
    return null;
  }
  let target: PrivateTournamentRef | null = null;
  if (tournamentId) {
    target = await privateTournamentById(db, tournamentId);
  } else {
    const slug = slugHint(context.request);
    target = slug ? await privateTournamentBySlug(db, slug) : null;
  }
  if (!target) {
    return null;
  }
  const email = await readSignedInEmail(context.env, context.request, now);
  if (isCreator(target, email)) {
    return { tournament: { id: target.id, slug: target.slug, title: target.title, is_test: 0 } };
  }
  const scoped = await readScopedOrganizerTournamentId(context.env, context.request, now);
  if (scoped === target.id) {
    return null; // fall through to the normal tournament-scoped owner checks
  }
  return 'hidden';
}

/**
 * Organizer management requires some valid session (admin, account, or tournament-scoped organizer).
 * Returns the error response for anonymous callers, or null when a session is present.
 * Callers run this before any private-test lookup so anonymous requests cannot probe slugs or ids.
 */
async function requireAnyManagementSession(context: PagesContext, now: Date): Promise<Response | null> {
  if (await readSignedInEmail(context.env, context.request, now)) {
    return null;
  }
  const session = await requireOrganizerSession(context.env, context.request, now);
  return session instanceof Response ? session : null;
}

export async function handleListOrganizers(context: PagesContext, now = new Date()): Promise<Response> {
  const unauthenticated = await requireAnyManagementSession(context, now);
  if (unauthenticated) {
    return unauthenticated;
  }
  if (context.env.DB) {
    const creator = await privateTestOwnerContext(context, now);
    if (creator === 'hidden') {
      return notFound();
    }
    if (creator) {
      const rows = await organizersForTournament(context.env.DB, creator.tournament.id);
      return jsonResponse({
        tournament: { slug: creator.tournament.slug, title: creator.tournament.title },
        organizers: rows.map((row) => toPublic(row, nowIso(now))),
      });
    }
  }
  const session = await requireOrganizerSession(context.env, context.request, now);
  if (session instanceof Response) {
    return session;
  }
  if (isAccountScopedSession(session)) {
    return forbidden();
  }
  const rows = await organizersForTournament(context.env.DB!, session.tournament.id);
  return jsonResponse({
    tournament: { slug: session.tournament.slug, title: session.tournament.title },
    organizers: rows.map((row) => toPublic(row, nowIso(now))),
  });
}

async function mintInviteTokens(
  hashingSecret: string,
  now: Date,
): Promise<{ linkToken: string; qrToken: string; linkHash: string; qrHash: string; linkExpires: string; qrExpires: string }> {
  const linkToken = generateInviteToken();
  const qrToken = generateInviteToken();
  return {
    linkToken,
    qrToken,
    linkHash: await hashInviteToken(hashingSecret, linkToken),
    qrHash: await hashInviteToken(hashingSecret, qrToken),
    linkExpires: addSeconds(now, LINK_TTL_SECONDS),
    qrExpires: addSeconds(now, QR_TTL_SECONDS),
  };
}

export async function handleCreateInvite(context: PagesContext, now = new Date()): Promise<Response> {
  const originError = requireSameOrigin(context.request);
  if (originError) {
    return originError;
  }
  const keys = secrets(context.env);
  if (!keys || !context.env.DB) {
    return keys ? unavailable() : unauthorized();
  }
  const unauthenticated = await requireAnyManagementSession(context, now);
  if (unauthenticated) {
    return unauthenticated;
  }
  const limited = await enforceRateLimit(context.env, context.request, 'invite-create', 30, 3600, nowSeconds(now));
  if (limited) {
    return limited;
  }
  let tournamentId: string | null = null;
  const creator = await privateTestOwnerContext(context, now);
  if (creator === 'hidden') {
    return notFound();
  }
  if (creator) {
    tournamentId = creator.tournament.id;
  } else {
    const session = await requireOrganizerSession(context.env, context.request, now);
    if (session instanceof Response) {
      return session;
    }
    if (isAccountScopedSession(session) || session.organizer.role !== 'owner') {
      return forbidden();
    }
    tournamentId = session.tournament.id;
  }
  const body = await readJsonObject(context.request);
  const name = sanitizeName(body?.name);
  const note = sanitizeNote(body?.note);
  if (!name) {
    return badRequest();
  }
  const current = await organizersForTournament(context.env.DB, tournamentId);
  if (current.some((row) => row.role === 'co_organizer' && row.status !== 'revoked' && row.name.toLowerCase() === name.toLowerCase())) {
    return jsonResponse({ error: 'already_invited' }, 409);
  }
  const minted = await mintInviteTokens(keys.hashing, now);
  const id = randomId('org');
  await executeChanges(
    context.env.DB,
    `INSERT INTO tournament_organizers (
       id, tournament_id, role, name, note, token_hash, token_expires_at, status, session_expires_at,
       redeemed_at, session_version, invite_kind, qr_token_hash, qr_expires_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, tournamentId, 'co_organizer', name, note, minted.linkHash, minted.linkExpires, 'open', null, null, 0, 'link', minted.qrHash, minted.qrExpires],
  );
  const created = await organizerById(context.env.DB, id);
  if (!created) {
    return unavailable();
  }
  return jsonResponse({
    organizer: toPublic(created, nowIso(now)),
    linkToken: minted.linkToken,
    qrToken: minted.qrToken,
    linkExpiresAt: minted.linkExpires,
    qrExpiresAt: minted.qrExpires,
  });
}

/**
 * Email + password organizer accounts are not tied to one tournament, so they cannot manage
 * tournament-scoped invite organizers. Their synthetic session has tournament.id = ''.
 */
function isAccountScopedSession(session: OrganizerSessionContext): boolean {
  return Boolean(session.accountEmail) || !session.tournament.id;
}

async function loadManagedOrganizer(
  context: PagesContext,
  now: Date,
): Promise<{ session: { organizer: OrganizerRow; tournament: TournamentAuthRow }; target: OrganizerRow } | Response> {
  const originError = requireSameOrigin(context.request);
  if (originError) {
    return originError;
  }
  if (!context.env.DB) {
    return unavailable();
  }
  const id = context.params?.id;
  if (!isValidId(id)) {
    return badRequest();
  }
  const unauthenticated = await requireAnyManagementSession(context, now);
  if (unauthenticated) {
    return unauthenticated;
  }
  const candidate = await organizerById(context.env.DB, id);
  if (candidate) {
    const creator = await privateTestOwnerContext(context, now, candidate.tournament_id);
    if (creator === 'hidden') {
      return notFound();
    }
    if (creator) {
      if (candidate.role === 'owner') {
        return forbidden();
      }
      return { session: { organizer: candidate, tournament: creator.tournament }, target: candidate };
    }
  }
  const session = await requireOrganizerSession(context.env, context.request, now);
  if (session instanceof Response) {
    return session;
  }
  if (isAccountScopedSession(session) || session.organizer.role !== 'owner') {
    return forbidden();
  }
  const target = candidate;
  if (!target || target.tournament_id !== session.tournament.id) {
    return notFound();
  }
  if (target.role === 'owner' || target.id === session.organizer.id) {
    return forbidden();
  }
  return { session, target };
}

export async function handleRevokeOrganizer(context: PagesContext, now = new Date()): Promise<Response> {
  const loaded = await loadManagedOrganizer(context, now);
  if (loaded instanceof Response) {
    return loaded;
  }
  const limited = await enforceRateLimit(context.env, context.request, 'invite-revoke', 30, 3600, nowSeconds(now));
  if (limited) {
    return limited;
  }
  const changes = await executeChanges(
    context.env.DB!,
    `UPDATE tournament_organizers
     SET status = 'revoked', token_hash = NULL, qr_token_hash = NULL, token_expires_at = NULL, qr_expires_at = NULL,
         session_expires_at = NULL, session_version = session_version + 1
     WHERE id = ? AND tournament_id = ? AND status != 'revoked'`,
    [loaded.target.id, loaded.session.tournament.id],
  );
  if (changes !== 1) {
    return notFound();
  }
  const updated = await organizerById(context.env.DB!, loaded.target.id);
  return jsonResponse({ organizer: updated ? toPublic(updated, nowIso(now)) : null });
}

export async function handleReplaceInvite(context: PagesContext, now = new Date()): Promise<Response> {
  const keys = secrets(context.env);
  if (!keys) {
    return unauthorized();
  }
  const loaded = await loadManagedOrganizer(context, now);
  if (loaded instanceof Response) {
    return loaded;
  }
  const limited = await enforceRateLimit(context.env, context.request, 'invite-replace', 30, 3600, nowSeconds(now));
  if (limited) {
    return limited;
  }
  const minted = await mintInviteTokens(keys.hashing, now);
  const changes = await executeChanges(
    context.env.DB!,
    `UPDATE tournament_organizers
     SET status = 'open', token_hash = ?, token_expires_at = ?, qr_token_hash = ?, qr_expires_at = ?,
         session_expires_at = NULL, redeemed_at = NULL, session_version = session_version + 1, invite_kind = 'link'
     WHERE id = ? AND tournament_id = ?`,
    [minted.linkHash, minted.linkExpires, minted.qrHash, minted.qrExpires, loaded.target.id, loaded.session.tournament.id],
  );
  if (changes !== 1) {
    return notFound();
  }
  const updated = await organizerById(context.env.DB!, loaded.target.id);
  if (!updated) {
    return unavailable();
  }
  return jsonResponse({
    organizer: toPublic(updated, nowIso(now)),
    linkToken: minted.linkToken,
    qrToken: minted.qrToken,
    linkExpiresAt: minted.linkExpires,
    qrExpiresAt: minted.qrExpires,
  });
}

export async function handleRefreshQr(context: PagesContext, now = new Date()): Promise<Response> {
  const keys = secrets(context.env);
  if (!keys) {
    return unauthorized();
  }
  const loaded = await loadManagedOrganizer(context, now);
  if (loaded instanceof Response) {
    return loaded;
  }
  const limited = await enforceRateLimit(context.env, context.request, 'invite-qr', 40, 3600, nowSeconds(now));
  if (limited) {
    return limited;
  }
  if (loaded.target.status !== 'open') {
    return jsonResponse({ error: 'invite_closed' }, 409);
  }
  const qrToken = generateInviteToken();
  const qrHash = await hashInviteToken(keys.hashing, qrToken);
  const qrExpires = addSeconds(now, QR_TTL_SECONDS);
  const changes = await executeChanges(
    context.env.DB!,
    `UPDATE tournament_organizers SET qr_token_hash = ?, qr_expires_at = ? WHERE id = ? AND tournament_id = ? AND status = 'open'`,
    [qrHash, qrExpires, loaded.target.id, loaded.session.tournament.id],
  );
  if (changes !== 1) {
    return notFound();
  }
  return jsonResponse({ qrToken, qrExpiresAt: qrExpires });
}

async function previewOrRedeem(context: PagesContext, consume: boolean, now: Date): Promise<Response> {
  const originError = requireSameOrigin(context.request);
  if (originError) {
    return originError;
  }
  const keys = secrets(context.env);
  if (!keys || !context.env.DB) {
    return keys ? unavailable() : unauthorized();
  }
  const limited = await enforceRateLimit(
    context.env,
    context.request,
    consume ? 'invite-redeem' : 'invite-preview',
    consume ? 10 : 30,
    900,
    nowSeconds(now),
  );
  if (limited) {
    return limited;
  }
  const body = await readJsonObject(context.request);
  if (!isInviteToken(body?.token)) {
    return jsonResponse({ error: 'invalid_token', reason: 'invalid' }, 400);
  }
  const tokenHash = await hashInviteToken(keys.hashing, body.token);
  const found = await findByTokenHash(context.env.DB, tokenHash);
  if (!found) {
    return jsonResponse({ error: 'invalid_token', reason: 'invalid' }, 404);
  }
  const tournament = await clubTournamentById(context.env.DB, found.row.tournament_id);
  if (!tournament) {
    return notFound();
  }
  const nowText = nowIso(now);
  const expiresAt = found.kind === 'qr' ? found.row.qr_expires_at : found.row.token_expires_at;
  if (found.row.status === 'revoked') {
    return jsonResponse({ error: 'invalid_token', reason: 'revoked' }, 410);
  }
  if (found.row.status !== 'open' || isExpired(expiresAt, nowText)) {
    return jsonResponse({ error: 'invalid_token', reason: found.row.status === 'open' ? 'expired' : 'used' }, 410);
  }

  const preview = {
    ok: true,
    tournament: { slug: tournament.slug, title: tournament.title },
    organizer: {
      name: found.row.name,
      role: found.row.role,
    },
    kind: found.kind,
  };

  if (!consume) {
    return jsonResponse(preview);
  }

  const ttl = sessionTtlSeconds(context.env);
  const sessionExpires = addSeconds(now, ttl);
  const changes =
    found.kind === 'qr'
      ? await executeChanges(
          context.env.DB,
          `UPDATE tournament_organizers
           SET status = 'active', redeemed_at = ?, session_expires_at = ?, session_version = session_version + 1,
               token_hash = NULL, qr_token_hash = NULL, token_expires_at = NULL, qr_expires_at = NULL
           WHERE qr_token_hash = ? AND status = 'open' AND qr_expires_at > ?`,
          [nowText, sessionExpires, tokenHash, nowText],
        )
      : await executeChanges(
          context.env.DB,
          `UPDATE tournament_organizers
           SET status = 'active', redeemed_at = ?, session_expires_at = ?, session_version = session_version + 1,
               token_hash = NULL, qr_token_hash = NULL, token_expires_at = NULL, qr_expires_at = NULL
           WHERE token_hash = ? AND status = 'open' AND token_expires_at > ?`,
          [nowText, sessionExpires, tokenHash, nowText],
        );
  if (changes !== 1) {
    return jsonResponse({ error: 'invalid_token', reason: 'used' }, 409);
  }
  const updated = await organizerById(context.env.DB, found.row.id);
  if (!updated) {
    return unavailable();
  }
  return issueSessionResponse(context.env, updated, tournament, now);
}

export async function handleInvitePreview(context: PagesContext, now = new Date()): Promise<Response> {
  return previewOrRedeem(context, false, now);
}

export async function handleInviteRedeem(context: PagesContext, now = new Date()): Promise<Response> {
  return previewOrRedeem(context, true, now);
}

export async function handleSession(context: PagesContext, now = new Date()): Promise<Response> {
  const admin = await readAdminSessionInfo(context.env, context.request, now);
  const isSuperAdmin = admin.isAdmin;
  const session = await requireOrganizerSession(context.env, context.request, now);
  if (session instanceof Response) {
    if (isSuperAdmin) {
      return jsonResponse({
        ok: true,
        isSuperAdmin: true,
        signedIn: true,
        role: 'admin',
        email: admin.email,
        displayName: admin.displayName,
      });
    }
    return session;
  }
  if (session.accountEmail) {
    return jsonResponse({
      ok: true,
      isSuperAdmin,
      signedIn: true,
      role: 'organizer',
      email: session.accountEmail,
      displayName: session.organizer.name,
      organizer: toPublic(session.organizer, nowIso(now)),
      tournament: null,
    });
  }
  return jsonResponse({
    ok: true,
    isSuperAdmin,
    signedIn: true,
    role: 'organizer',
    email: null,
    displayName: session.organizer.name,
    organizer: toPublic(session.organizer, nowIso(now)),
    tournament: { slug: session.tournament.slug, title: session.tournament.title },
  });
}

export async function handleLogout(context: PagesContext, now = new Date()): Promise<Response> {
  const originError = requireSameOrigin(context.request);
  if (originError) {
    return originError;
  }
  // Revoke admin sessions (env admin and D1 admin) as well as organizer sessions, and clear both cookies.
  const headers = await revokeAllSessions(context.env, context.request, now);
  return jsonResponse({ ok: true }, 200, headers);
}
