import { isSuperAdminSession } from './adminAuth.ts';
import {
  generatePrivateViewKey,
  isCreator,
  readScopedOrganizerTournamentId,
  readSignedInEmail,
} from './privateTest.ts';
import { randomId } from './crypto.ts';
import { executeBatch, executeChanges, queryAll, queryFirst } from './d1.ts';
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
import { signLiveSyncPublish } from './liveSyncAuth.ts';
import { scheduleLiveSyncPublish } from './liveSyncPublish.ts';
import { requireOrganizerSession, type OrganizerRow } from './organizers.ts';
import { sessionTtlSeconds } from './session.ts';
import { isNonEmptyString, isValidId, isValidSlug } from './validation.ts';
import type { D1Database, Env, PagesContext } from '../types.ts';

const TITLE_MAX = 120;
const SLUG_MAX = 80;

export type TournamentStatus = 'draft' | 'live' | 'completed' | 'archived';

interface TournamentListRow {
  id: string;
  slug: string;
  title: string;
  event_date: string;
  format: string;
  status: string;
  is_test: number;
  is_private_test: number;
  created_by_email: string | null;
  private_view_key: string | null;
  created_by_organizer_id: string | null;
  player_count: number;
  group_count: number;
}

export interface TournamentListItem {
  id: string;
  slug: string;
  title: string;
  eventDate: string;
  format: 'americano' | 'mexicano';
  status: TournamentStatus;
  isTest: boolean;
  isPrivateTest: boolean;
  privateViewKey?: string;
  playerCount: number;
  groupCount: number;
}

const LIST_SELECT = `
  SELECT t.id, t.slug, t.title, t.event_date, t.format, t.status, t.is_test, t.is_private_test, t.created_by_email,
    t.private_view_key, t.created_by_organizer_id,
    (SELECT COUNT(*) FROM players p WHERE p.tournament_id = t.id) AS player_count,
    (SELECT COUNT(*) FROM groups g WHERE g.tournament_id = t.id) AS group_count
  FROM tournaments t
`;

function asStatus(value: string): TournamentStatus {
  return value === 'live' || value === 'completed' || value === 'archived' ? value : 'draft';
}

function toListItem(row: TournamentListRow): TournamentListItem {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    eventDate: row.event_date,
    format: row.format === 'mexicano' ? 'mexicano' : 'americano',
    status: asStatus(row.status),
    isTest: row.is_test === 1 || row.is_private_test === 1,
    isPrivateTest: row.is_private_test === 1,
    playerCount: Number(row.player_count) || 0,
    groupCount: Number(row.group_count) || 0,
  };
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

function slugFromTitle(title: string, fallback: string): string {
  const slug = title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, SLUG_MAX);
  return isValidSlug(slug) ? slug : fallback;
}

interface ListViewer {
  email: string | null;
  scopedTournamentId: string | null;
}

/** Private test rows are listed only for their creator or an organizer scoped to that tournament. */
function canSeePrivate(row: TournamentListRow, viewer: ListViewer): boolean {
  if (row.is_private_test !== 1) {
    return true;
  }
  return isCreator(row, viewer.email) || (viewer.scopedTournamentId !== null && viewer.scopedTournamentId === row.id);
}

function toVisibleItems(rows: TournamentListRow[], viewer: ListViewer): TournamentListItem[] {
  return rows
    .filter((row) => canSeePrivate(row, viewer))
    .map((row) => {
      const item = toListItem(row);
      if (row.is_private_test === 1 && isCreator(row, viewer.email) && row.private_view_key) {
        item.privateViewKey = row.private_view_key;
      }
      return item;
    });
}

async function listViewer(env: Env, request: Request, now: Date): Promise<ListViewer> {
  return {
    email: await readSignedInEmail(env, request, now),
    scopedTournamentId: await readScopedOrganizerTournamentId(env, request, now),
  };
}

async function listAllTournaments(db: D1Database, viewer: ListViewer): Promise<TournamentListItem[]> {
  const rows = await queryAll<TournamentListRow>(db, `${LIST_SELECT} ORDER BY t.event_date DESC, t.created_at DESC`);
  return toVisibleItems(rows, viewer);
}

async function listClubTournamentsForOrganizer(
  db: D1Database,
  organizer: OrganizerRow,
  sessionTournamentId: string,
): Promise<TournamentListRow[]> {
  const rows =
    organizer.role === 'owner'
      ? await queryAll<TournamentListRow>(
          db,
          `${LIST_SELECT}
           WHERE t.is_test = ?
             AND (t.id = ? OR t.created_by_organizer_id = ?)
           ORDER BY t.event_date DESC, t.created_at DESC`,
          [0, sessionTournamentId, organizer.id],
        )
      : await queryAll<TournamentListRow>(
          db,
          `${LIST_SELECT}
           WHERE t.is_test = ? AND t.id = ?
           ORDER BY t.event_date DESC, t.created_at DESC`,
          [0, sessionTournamentId],
        );
  return rows;
}

function organizerOwnsClubTournament(organizer: OrganizerRow, sessionTournamentId: string, tournament: TournamentListRow): boolean {
  if (organizer.role !== 'owner') {
    return false;
  }
  return tournament.id === sessionTournamentId || tournament.created_by_organizer_id === organizer.id;
}

function addSeconds(now: Date, seconds: number): string {
  return new Date(now.getTime() + seconds * 1000).toISOString();
}

async function tournamentById(db: D1Database, id: string): Promise<TournamentListRow | null> {
  return queryFirst<TournamentListRow>(db, `${LIST_SELECT} WHERE t.id = ?`, [id]);
}

async function notifyLiveSyncDisconnect(env: Env, slug: string): Promise<void> {
  const secret = env.LIVE_SYNC_INTERNAL_SECRET;
  if (!env.LIVE_SYNC || typeof secret !== 'string' || secret.length < 32) {
    return;
  }
  const pathname = `/internal/t/${slug}/disconnect`;
  const body = '';
  try {
    const signature = await signLiveSyncPublish(secret, 'POST', pathname, body);
    await env.LIVE_SYNC.fetch(
      new Request(`https://live-sync.internal${pathname}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${secret}`,
          'X-Live-Sync-Signature': signature,
        },
        body,
      }),
    );
  } catch {
    // Spectator sockets also drop on the next lookup miss; disconnect is best-effort.
  }
}

export async function handleListTournaments(context: PagesContext, now = new Date()): Promise<Response> {
  if (!context.env.DB) {
    return unavailable();
  }
  if (await isSuperAdminSession(context.env, context.request, now)) {
    return jsonResponse({
      ok: true,
      tournaments: await listAllTournaments(context.env.DB, await listViewer(context.env, context.request, now)),
    });
  }
  const session = await requireOrganizerSession(context.env, context.request, now);
  if (session instanceof Response) {
    return session;
  }
  const rows = await listClubTournamentsForOrganizer(context.env.DB, session.organizer, session.tournament.id);
  return jsonResponse({
    ok: true,
    tournaments: toVisibleItems(rows, await listViewer(context.env, context.request, now)),
  });
}

export async function handleCreateTournament(context: PagesContext, now = new Date()): Promise<Response> {
  const originError = requireSameOrigin(context.request);
  if (originError) {
    return originError;
  }
  if (!context.env.DB) {
    return unavailable();
  }
  const admin = await isSuperAdminSession(context.env, context.request, now);
  const organizer = admin ? null : await requireOrganizerSession(context.env, context.request, now);
  if (!admin && organizer instanceof Response) {
    return organizer;
  }
  if (!admin && organizer && !(organizer instanceof Response) && organizer.organizer.role !== 'owner') {
    return forbidden();
  }
  const limited = await enforceRateLimit(context.env, context.request, 'tournament-create', 20, 3600, nowSeconds(now));
  if (limited) {
    return limited;
  }
  const body = await readJsonObject(context.request);
  const title = sanitizeTitle(body?.title) ?? 'Parahyba Open';
  const format = body?.format === 'mexicano' ? 'mexicano' : 'americano';
  const eventDate =
    typeof body?.eventDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.eventDate) ? body.eventDate : nowIso(now).slice(0, 10);
  const requestedSlug = typeof body?.slug === 'string' ? body.slug.trim().toLowerCase() : '';
  const id = typeof body?.id === 'string' && isValidId(body.id) ? body.id : randomId('t');
  const slug = isValidSlug(requestedSlug) ? requestedSlug : slugFromTitle(title, id.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, SLUG_MAX) || 'torneio');
  if (!isValidSlug(slug)) {
    return badRequest();
  }
  const wantsPrivateTest =
    body?.isPrivateTest === true || body?.is_private_test === 1 || body?.is_private_test === true;
  const creatorEmail = wantsPrivateTest ? await readSignedInEmail(context.env, context.request, now) : null;
  if (wantsPrivateTest && !creatorEmail) {
    // Private test tournaments need an identifiable signed-in account email (invite sessions have none).
    return forbidden();
  }
  const wantsTest = body?.isTest === true || body?.is_test === 1 || body?.is_test === true;
  // Private test tournaments keep is_test = 0 so invite redemption still resolves them; every public
  // query additionally filters is_private_test = 0, and listings filter by creator.
  const isTest = admin && wantsTest && !wantsPrivateTest ? 1 : 0;
  const privateViewKey = wantsPrivateTest ? generatePrivateViewKey() : null;
  const createdBy = admin ? 'super-admin' : organizer && !(organizer instanceof Response) ? organizer.organizer.name : 'organizer';
  const createdByOrganizerId = !admin && organizer && !(organizer instanceof Response) ? organizer.organizer.id : null;
  const ownerId = randomId('org');
  const ttl = sessionTtlSeconds(context.env);
  try {
    if (wantsPrivateTest) {
      // No owner organizer row: nobody can obtain an owner session through /api/organizers/ensure.
      await executeChanges(
        context.env.DB,
        `INSERT INTO tournaments (id, slug, created_by, title, event_date, format, status, is_test, created_at,
                                 created_by_organizer_id, is_private_test, created_by_email, private_view_key)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [id, slug, createdBy, title, eventDate, format, 'draft', 0, nowIso(now), createdByOrganizerId, 1, creatorEmail, privateViewKey],
      );
    } else if (isTest === 1) {
      await executeChanges(
        context.env.DB,
        `INSERT INTO tournaments (id, slug, created_by, title, event_date, format, status, is_test, created_at, created_by_organizer_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [id, slug, createdBy, title, eventDate, format, 'draft', isTest, nowIso(now), createdByOrganizerId],
      );
    } else {
      await executeBatch(context.env.DB, [
        {
          sql: `INSERT INTO tournaments (id, slug, created_by, title, event_date, format, status, is_test, created_at, created_by_organizer_id)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          params: [id, slug, createdBy, title, eventDate, format, 'draft', 0, nowIso(now), createdByOrganizerId],
        },
        {
          sql: `INSERT INTO tournament_organizers (
                  id, tournament_id, role, name, note, token_hash, token_expires_at, status, session_expires_at,
                  redeemed_at, session_version, invite_kind, qr_token_hash, qr_expires_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          params: [ownerId, id, 'owner', createdBy, '', null, null, 'active', addSeconds(now, ttl), nowIso(now), 1, 'link', null, null],
        },
      ]);
    }
  } catch {
    return jsonResponse({ error: 'conflict' }, 409);
  }
  const created = await tournamentById(context.env.DB, id);
  if (!created) {
    return unavailable();
  }
  const item = toListItem(created);
  if (created.is_private_test === 1 && created.private_view_key) {
    item.privateViewKey = created.private_view_key;
  }
  await scheduleLiveSyncPublish(context, created.slug);
  return jsonResponse({ ok: true, tournament: item }, 201);
}

async function deleteTournamentRow(env: Env, id: string, requireTest: boolean): Promise<Response> {
  if (!env.DB) {
    return unavailable();
  }
  const row = requireTest ? await queryFirst<TournamentListRow>(env.DB, `${LIST_SELECT} WHERE t.id = ? AND t.is_test = ?`, [id, 1]) : await tournamentById(env.DB, id);
  if (!row) {
    return notFound();
  }
  const changes = await executeChanges(
    env.DB,
    requireTest ? 'DELETE FROM tournaments WHERE id = ? AND is_test = ?' : 'DELETE FROM tournaments WHERE id = ?',
    requireTest ? [id, 1] : [id],
  );
  if (changes !== 1) {
    return notFound();
  }
  await notifyLiveSyncDisconnect(env, row.slug);
  return jsonResponse({ ok: true, deleted: { id: row.id, slug: row.slug, isTest: row.is_test === 1 } });
}

export async function handleDeleteTournament(context: PagesContext, now = new Date()): Promise<Response> {
  const originError = requireSameOrigin(context.request);
  if (originError) {
    return originError;
  }
  if (!context.env.DB) {
    return unavailable();
  }
  const admin = await isSuperAdminSession(context.env, context.request, now);
  const session = admin ? null : await requireOrganizerSession(context.env, context.request, now);
  if (!admin && session instanceof Response) {
    return unauthorized();
  }
  const limited = await enforceRateLimit(context.env, context.request, 'tournament-delete', 20, 3600, nowSeconds(now));
  if (limited) {
    return limited;
  }
  const id = context.params?.id;
  if (!isValidId(id)) {
    return badRequest();
  }
  const target = await tournamentById(context.env.DB, id);
  if (target && target.is_private_test === 1) {
    // Only the creator may delete a private test tournament; invited co-organizers and other admins get 404.
    const email = await readSignedInEmail(context.env, context.request, now);
    if (!isCreator(target, email)) {
      return notFound();
    }
    return deleteTournamentRow(context.env, id, false);
  }
  if (admin) {
    return deleteTournamentRow(context.env, id, false);
  }
  if (!session || session instanceof Response) {
    return unauthorized();
  }
  if (session.organizer.role !== 'owner') {
    return forbidden();
  }
  const hidden = target;
  if (!hidden || hidden.is_test === 1) {
    return notFound();
  }
  if (!organizerOwnsClubTournament(session.organizer, session.tournament.id, hidden)) {
    return notFound();
  }
  return deleteTournamentRow(context.env, id, false);
}

export async function handleAdminDeleteTournament(context: PagesContext, now = new Date()): Promise<Response> {
  const originError = requireSameOrigin(context.request);
  if (originError) {
    return originError;
  }
  const id = context.params?.id;
  if (!isValidId(id)) {
    return badRequest();
  }
  // Authenticate before any tournament lookup so anonymous callers cannot tell private test ids apart.
  const admin = await isSuperAdminSession(context.env, context.request, now);
  const signedInEmail = await readSignedInEmail(context.env, context.request, now);
  if (!admin && !signedInEmail) {
    const session = await requireOrganizerSession(context.env, context.request, now);
    if (session instanceof Response) {
      return session.status === 401 ? unauthorized() : session;
    }
  }
  const limited = await enforceRateLimit(context.env, context.request, 'admin-tournament-delete', 20, 3600, nowSeconds(now));
  if (limited) {
    return limited;
  }
  if (!context.env.DB) {
    return unavailable();
  }
  const target = await tournamentById(context.env.DB, id);
  if (target && target.is_private_test === 1) {
    // Only the creator may delete a private test tournament; everyone else gets 404.
    if (!isCreator(target, signedInEmail)) {
      return notFound();
    }
    return deleteTournamentRow(context.env, id, false);
  }
  if (!admin) {
    return unauthorized();
  }
  return deleteTournamentRow(context.env, id, true);
}
