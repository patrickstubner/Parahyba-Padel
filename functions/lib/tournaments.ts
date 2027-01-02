import { MAX_MULTI_GROUP_OVERRIDES, sanitizeMultiGroupOverrides, serializeMultiGroupOverridesForDb, type MultiGroupOverride } from '../../src/lib/multiGroupOverrides.ts';
import { personOf } from '../../src/engine/personId.ts';
import { gendersByPerson, isGenderAllowedInGroup } from '../../src/engine/gender.ts';
import { hasSpecificGenderSubstitution, OVERRIDE_LOG_KEY } from './genderSubstitution.ts';
import { sanitizeStoredGroupColor } from './groupColors.ts';

const GROUP_GENDER_CATEGORIES = new Set(['all', 'men', 'women', 'mixed']);
const PLAYER_GENDERS = new Set(['male', 'female']);

function parseGroupGenderCategory(value: unknown): { ok: true; category: 'men' | 'women' | 'mixed' | null } | { ok: false } {
  if (value === undefined || value === null) return { ok: true, category: null };
  if (typeof value !== 'string' || !GROUP_GENDER_CATEGORIES.has(value)) return { ok: false };
  return { ok: true, category: value === 'all' ? null : (value as 'men' | 'women' | 'mixed') };
}

function parsePlayerGender(value: unknown): { ok: true; gender: 'male' | 'female' | null } | { ok: false } {
  if (value === undefined || value === null) return { ok: true, gender: null };
  if (typeof value !== 'string' || !PLAYER_GENDERS.has(value)) return { ok: false };
  return { ok: true, gender: value as 'male' | 'female' };
}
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
import { isIntegerInRange, isNonEmptyString, isValidId, isValidSlug, validateLivestreamUrl } from './validation.ts';
import type { D1Database, Env, PagesContext } from '../types.ts';
import { podiumForTournamentState, type PodiumEntry } from '../../src/lib/podium.ts';
import { parseStrictScheduleDays, serializeScheduleDaysForDb } from '../../src/lib/scheduleDays.ts';
import { parseStrictScheduleOverrides, serializeScheduleOverridesForDb } from '../../src/lib/scheduleOverrides.ts';
import type { KnockoutStage, Match, TournamentState } from '../../src/engine/types.ts';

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
  podium?: PodiumEntry[];
}

interface PodiumGroupRow {
  id: string;
  gender_category?: string | null;
  name: string;
  color: string | null;
  court_priorities: string | null;
}

interface PodiumPlayerRow {
  id: string;
  name: string;
  group_id: string | null;
  active: number;
  joined_from_round: number;
}

interface PodiumMatchRow {
  id: string;
  group_id: string | null;
  round_number: number;
  court_number: number;
  team_a_p1: string;
  team_a_p2: string;
  team_b_p1: string;
  team_b_p2: string;
  score_a: number | null;
  score_b: number | null;
  status: string;
  voided: number;
  stage: string | null;
  placement_rank: number | null;
}

interface PodiumRoundRow {
  pairing_mode: string;
}

interface PodiumMetaRow {
  format: string;
  score_unit: string;
  score_mode: string;
  target_value: number;
}

const PODIUM_KO_STAGES = new Set<KnockoutStage>([
  'round_of_32',
  'round_of_16',
  'quarterfinal',
  'semifinal',
  'third_place',
  'final',
  'placement',
]);

function unscopeRowId(tournamentId: string, rawId: string): string {
  const prefix = `${tournamentId}__`;
  return rawId.startsWith(prefix) && rawId.length > prefix.length ? rawId.slice(prefix.length) : rawId;
}

function unscopeNullableRowId(tournamentId: string, rawId: string | null): string | null {
  return rawId === null ? null : unscopeRowId(tournamentId, rawId);
}

/**
 * Loads podium entries for an already-authorized completed/archived tournament row.
 * Gracefully returns [] if older rows lack matches or schema tables.
 */
async function loadTournamentPodium(db: D1Database, tournamentId: string): Promise<PodiumEntry[]> {
  try {
    const [meta, groups, players, matches, rounds] = await Promise.all([
      queryFirst<PodiumMetaRow>(
        db,
        'SELECT format, score_unit, score_mode, target_value FROM tournaments WHERE id = ?',
        [tournamentId],
      ),
      queryAll<PodiumGroupRow>(
        db,
        'SELECT id, name, color, court_priorities, gender_category FROM groups WHERE tournament_id = ? ORDER BY rowid ASC',
        [tournamentId],
      ).catch((err: unknown) => {
        const message = err instanceof Error ? err.message : String(err);
        if (message.includes('no such column') && message.includes('gender_category')) {
          return queryAll<PodiumGroupRow>(
            db,
            'SELECT id, name, color, court_priorities FROM groups WHERE tournament_id = ? ORDER BY rowid ASC',
            [tournamentId],
          );
        }
        throw err;
      }),
      queryAll<PodiumPlayerRow>(
        db,
        'SELECT id, name, group_id, active, joined_from_round FROM players WHERE tournament_id = ? ORDER BY rowid ASC',
        [tournamentId],
      ),
      queryAll<PodiumMatchRow>(
        db,
        `SELECT id, group_id, round_number, court_number, team_a_p1, team_a_p2, team_b_p1, team_b_p2, score_a, score_b, status, voided, stage, placement_rank
         FROM matches WHERE tournament_id = ? ORDER BY round_number ASC, court_number ASC`,
        [tournamentId],
      ),
      queryAll<PodiumRoundRow>(db, 'SELECT pairing_mode FROM rounds WHERE tournament_id = ? ORDER BY round_number DESC LIMIT 1', [tournamentId]),
    ]);
    if (!meta || matches.length === 0 || players.length === 0) {
      return [];
    }
    const mode = rounds[0]?.pairing_mode ?? '';
    const format = meta.format === 'mexicano' ? 'mexicano' : 'americano';
    const americanoVariant =
      format === 'americano'
        ? mode === 'americano_individual'
          ? 'individual'
          : mode === 'americano_mixed'
            ? 'mixed'
            : 'team'
        : 'team';
    const engineMatches: Match[] = matches.map((m) => ({
      id: unscopeRowId(tournamentId, m.id),
      groupId: unscopeNullableRowId(tournamentId, m.group_id),
      roundNumber: m.round_number,
      courtNumber: m.court_number,
      teamA: [unscopeRowId(tournamentId, m.team_a_p1), unscopeRowId(tournamentId, m.team_a_p2)],
      teamB: [unscopeRowId(tournamentId, m.team_b_p1), unscopeRowId(tournamentId, m.team_b_p2)],
      scoreA: m.score_a,
      scoreB: m.score_b,
      status: m.status === 'live' || m.status === 'done' ? m.status : 'scheduled',
      ...(m.voided === 1 ? { voided: true } : {}),
      ...(m.stage && PODIUM_KO_STAGES.has(m.stage as KnockoutStage) ? { stage: m.stage as KnockoutStage } : {}),
      ...(typeof m.placement_rank === 'number' && Number.isInteger(m.placement_rank) && m.placement_rank >= 1
        ? { placementRank: m.placement_rank }
        : {}),
    }));
    const courtPriorities: Record<string, number[]> = {};
    for (const g of groups) {
      if (!g.court_priorities) continue;
      try {
        const parsed: unknown = JSON.parse(g.court_priorities);
        if (!Array.isArray(parsed)) continue;
        const seen = new Set<number>();
        const list: number[] = [];
        for (const entry of parsed.slice(0, 32)) {
          if (typeof entry === 'number' && Number.isInteger(entry) && entry >= 1 && entry <= 32 && !seen.has(entry)) {
            seen.add(entry);
            list.push(entry);
          }
        }
        if (list.length > 0) {
          courtPriorities[unscopeRowId(tournamentId, g.id)] = list;
        }
      } catch {
        // Ignore malformed legacy values.
      }
    }
    const state: TournamentState = {
      config: {
        format,
        americanoVariant,
        mexicanoOption:
          mode === 'mexicano_super_mexicano' ? 'super_mexicano' : mode === 'mexicano_team' ? 'team' : 'ranked',
        useElo: mode === 'mexicano_elo',
        scoreUnit: meta.score_unit === 'points' ? 'points' : 'games',
        scoreMode: meta.score_mode === 'target' ? 'target' : 'total',
        targetValue: Number(meta.target_value) || 6,
        maxRounds: null,
        seed: 1,
      },
      status: 'completed',
      courts: [],
      groups: groups.map((g) => {
        const color = sanitizeStoredGroupColor(g.color);
        const genderCategory =
          g.gender_category === 'men' || g.gender_category === 'women' || g.gender_category === 'mixed'
            ? g.gender_category
            : undefined;
        return {
          id: unscopeRowId(tournamentId, g.id),
          name: g.name,
          ...(color ? { color } : {}),
          ...(genderCategory ? { genderCategory } : {}),
        };
      }),
      players: players.map((p) => ({
        id: unscopeRowId(tournamentId, p.id),
        name: p.name,
        groupId: unscopeNullableRowId(tournamentId, p.group_id),
        active: p.active === 1,
        joinedFromRound: p.joined_from_round,
      })),
      matches: engineMatches,
      groupRounds: {},
      courtPriorities,
      mixedPools: {},
    };
    return podiumForTournamentState(state);
  } catch {
    return [];
  }
}

async function attachCompletedPodiums(db: D1Database, items: TournamentListItem[]): Promise<TournamentListItem[]> {
  return Promise.all(
    items.map(async (item) => {
      if (item.status !== 'completed' && item.status !== 'archived') {
        return item;
      }
      const podium = await loadTournamentPodium(db, item.id);
      return podium.length > 0 ? { ...item, podium } : item;
    }),
  );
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
  return attachCompletedPodiums(db, toVisibleItems(rows, viewer));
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
    tournaments: await attachCompletedPodiums(
      context.env.DB,
      toVisibleItems(rows, await listViewer(context.env, context.request, now)),
    ),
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

const MAX_SNAPSHOT_BYTES = 512 * 1024;
const NAME_MAX = 80;
const TIME_MAX = 16;

const ALLOWED_PAIRING_MODES = new Set([
  'americano_team',
  'americano_individual',
  'americano_mixed',
  'mexicano_ranked',
  'mexicano_random',
  'mexicano_rematch_avoidance',
  'mexicano_balanced',
  'mexicano_court_priority',
  'mexicano_super8',
  'mexicano_super_mexicano',
  'mexicano_team',
  'mexicano_elo',
]);

const ALLOWED_KNOCKOUT_STAGES = new Set([
  'round_of_32',
  'round_of_16',
  'quarterfinal',
  'semifinal',
  'third_place',
  'final',
  'placement',
]);

interface SnapshotTournamentRow {
  id: string;
  slug: string;
  is_test: number;
  is_private_test: number;
  created_by_email: string | null;
  created_by_organizer_id: string | null;
  version: number;
  revision: number;
  status: string;
  private_view_key: string | null;
}

interface ParsedSnapshot {
  id: string | null;
  title: string;
  eventDate: string;
  format: 'americano' | 'mexicano';
  status: TournamentStatus;
  scoreUnit: 'games' | 'points';
  scoreMode: 'total' | 'target';
  targetValue: number;
  startTime: string | null;
  endTime: string | null;
  scheduleDaysJson: string | null;
  scheduleOverridesJson: string | null;
  scheduleOverridesProvided: boolean;
  multiGroupOverrides: MultiGroupOverride[];
  multiGroupOverridesProvided: boolean;
  revision: number;
  pairingMode: string;
  isTest: boolean;
  isPrivateTest: boolean;
  groups: Array<{ id: string; name: string; courtCount: number; color: string | null; genderCategory: 'men' | 'women' | 'mixed' | null; courtPriorities: number[] | null }>;
  courts: Array<{ number: number; name: string; livestreamUrl: string | null }>;
  players: Array<{ id: string; name: string; groupId: string | null; active: boolean; joinedFromRound: number; gender: 'male' | 'female' | null }>;
  rounds: Array<{ groupId: string | null; roundNumber: number; pairingMode: string }>;
  matches: Array<{
    id: string;
    groupId: string | null;
    roundNumber: number;
    courtNumber: number;
    teamA: [string, string];
    teamB: [string, string];
    scoreA: number | null;
    scoreB: number | null;
    status: 'scheduled' | 'live' | 'done';
    voided: boolean;
    stage: string | null;
    placementRank: number | null;
    finishSeq: number | null;
  }>;
}

function scopedChildId(tournamentId: string, rawId: string): string {
  return `${tournamentId}__${rawId}`;
}

function sanitizeShortName(value: unknown, maxLen = NAME_MAX): string | null {
  if (!isNonEmptyString(value)) {
    return null;
  }
  const trimmed = value.trim().replace(/\s+/g, ' ');
  return trimmed.length >= 1 && trimmed.length <= maxLen ? trimmed : null;
}

function sanitizeOptionalTime(value: unknown): string | null | undefined {
  if (value === undefined || value === null || value === '') {
    return null;
  }
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return null;
  }
  return trimmed.length <= TIME_MAX ? trimmed : undefined;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseSnapshotBody(body: Record<string, unknown>): ParsedSnapshot | null {
  const title = sanitizeTitle(body.title);
  if (!title) {
    return null;
  }
  if (typeof body.eventDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(body.eventDate)) {
    return null;
  }
  if (body.format !== 'americano' && body.format !== 'mexicano') {
    return null;
  }
  if (body.status !== 'draft' && body.status !== 'live' && body.status !== 'completed' && body.status !== 'archived') {
    return null;
  }
  const scoreUnit = body.scoreUnit === undefined ? 'games' : body.scoreUnit;
  if (scoreUnit !== 'games' && scoreUnit !== 'points') {
    return null;
  }
  const scoreMode = body.scoreMode === undefined ? 'total' : body.scoreMode;
  if (scoreMode !== 'total' && scoreMode !== 'target') {
    return null;
  }
  const targetValue = body.targetValue === undefined ? 6 : body.targetValue;
  if (!isIntegerInRange(targetValue, 1, 99)) {
    return null;
  }
  const startTime = sanitizeOptionalTime(body.startTime);
  const endTime = sanitizeOptionalTime(body.endTime);
  if (startTime === undefined || endTime === undefined) {
    return null;
  }
  const parsedScheduleDays = parseStrictScheduleDays(body.scheduleDays);
  if (parsedScheduleDays === null) {
    return null;
  }
  const scheduleDaysJson = serializeScheduleDaysForDb(parsedScheduleDays);
  if (body.multiGroupOverrides !== undefined && !Array.isArray(body.multiGroupOverrides)) {
    return null;
  }
  if (Array.isArray(body.multiGroupOverrides) && body.multiGroupOverrides.length > 1000) {
    return null;
  }
  const multiGroupOverrides = sanitizeMultiGroupOverrides(body.multiGroupOverrides);
  const revision = body.revision === undefined ? 0 : body.revision;
  if (!isIntegerInRange(revision, 0, 1_000_000)) {
    return null;
  }
  const defaultPairingMode = body.format === 'mexicano' ? 'mexicano_ranked' : 'americano_team';
  const pairingMode = body.pairingMode === undefined ? defaultPairingMode : body.pairingMode;
  if (typeof pairingMode !== 'string' || !ALLOWED_PAIRING_MODES.has(pairingMode)) {
    return null;
  }
  const id = body.id === undefined || body.id === null ? null : isValidId(body.id) ? body.id : undefined;
  if (id === undefined) {
    return null;
  }

  if (!Array.isArray(body.groups) || !Array.isArray(body.courts) || !Array.isArray(body.players) || !Array.isArray(body.matches)) {
    return null;
  }
  if (body.groups.length > 32 || body.courts.length > 32 || body.players.length > 256 || body.matches.length > 2000) {
    return null;
  }

  const groups: ParsedSnapshot['groups'] = [];
  const groupIds = new Set<string>();
  for (const raw of body.groups) {
    if (!isPlainObject(raw) || !isValidId(raw.id) || groupIds.has(raw.id)) {
      return null;
    }
    const name = sanitizeShortName(raw.name);
    if (!name) {
      return null;
    }
    const courtCount = raw.courtCount === undefined ? 2 : raw.courtCount;
    if (!isIntegerInRange(courtCount, 1, 32)) {
      return null;
    }
    let groupPriorities: number[] | null = null;
    if (raw.courtPriorities !== undefined && raw.courtPriorities !== null) {
      if (!Array.isArray(raw.courtPriorities) || raw.courtPriorities.length > 32) {
        return null;
      }
      const seen = new Set<number>();
      const parsed: number[] = [];
      for (const entry of raw.courtPriorities) {
        if (!isIntegerInRange(entry, 1, 32) || seen.has(entry)) {
          return null;
        }
        seen.add(entry);
        parsed.push(entry);
      }
      if (parsed.length > 0) {
        groupPriorities = parsed;
      }
    }
    groupIds.add(raw.id);
    // Unknown or missing colors are stored as NULL instead of rejecting the whole snapshot.
    const parsedCategory = parseGroupGenderCategory(raw.genderCategory);
    if (!parsedCategory.ok) {
      return null;
    }
    groups.push({ id: raw.id, name, courtCount, color: sanitizeStoredGroupColor(raw.color), genderCategory: parsedCategory.category, courtPriorities: groupPriorities });
  }

  const courts: ParsedSnapshot['courts'] = [];
  const courtNumbers = new Set<number>();
  for (const raw of body.courts) {
    if (!isPlainObject(raw) || !isIntegerInRange(raw.number, 1, 32) || courtNumbers.has(raw.number)) {
      return null;
    }
    const name = sanitizeShortName(raw.name);
    if (!name) {
      return null;
    }
    const checkedUrl = validateLivestreamUrl(raw.livestreamUrl);
    if (!checkedUrl.ok) {
      return null;
    }
    courtNumbers.add(raw.number);
    courts.push({ number: raw.number, name, livestreamUrl: checkedUrl.url });
  }

  const players: ParsedSnapshot['players'] = [];
  const playerIds = new Set<string>();
  for (const raw of body.players) {
    if (!isPlainObject(raw) || !isValidId(raw.id) || playerIds.has(raw.id)) {
      return null;
    }
    const name = sanitizeShortName(raw.name);
    if (!name) {
      return null;
    }
    const groupId = raw.groupId === undefined || raw.groupId === null ? null : raw.groupId;
    if (groupId !== null && (typeof groupId !== 'string' || !groupIds.has(groupId))) {
      return null;
    }
    if (typeof raw.active !== 'boolean') {
      return null;
    }
    const joinedFromRound = raw.joinedFromRound === undefined ? 1 : raw.joinedFromRound;
    if (!isIntegerInRange(joinedFromRound, 1, 999)) {
      return null;
    }
    playerIds.add(raw.id);
    const parsedGender = parsePlayerGender(raw.gender);
    if (!parsedGender.ok) {
      return null;
    }
    players.push({ id: raw.id, name, groupId, active: raw.active, joinedFromRound, gender: parsedGender.gender });
  }

  const matches: ParsedSnapshot['matches'] = [];
  const matchIds = new Set<string>();
  for (const raw of body.matches) {
    if (!isPlainObject(raw) || !isValidId(raw.id) || matchIds.has(raw.id)) {
      return null;
    }
    const groupId = raw.groupId === undefined || raw.groupId === null ? null : raw.groupId;
    if (groupId !== null && (typeof groupId !== 'string' || !groupIds.has(groupId))) {
      return null;
    }
    if (!isIntegerInRange(raw.roundNumber, 1, 999) || !isIntegerInRange(raw.courtNumber, 1, 32)) {
      return null;
    }
    if (
      !Array.isArray(raw.teamA) ||
      raw.teamA.length !== 2 ||
      !isValidId(raw.teamA[0]) ||
      !isValidId(raw.teamA[1]) ||
      !Array.isArray(raw.teamB) ||
      raw.teamB.length !== 2 ||
      !isValidId(raw.teamB[0]) ||
      !isValidId(raw.teamB[1])
    ) {
      return null;
    }
    const scoreA = raw.scoreA === undefined ? null : raw.scoreA;
    const scoreB = raw.scoreB === undefined ? null : raw.scoreB;
    if ((scoreA !== null && !isIntegerInRange(scoreA, 0, 999)) || (scoreB !== null && !isIntegerInRange(scoreB, 0, 999))) {
      return null;
    }
    if (raw.status !== 'scheduled' && raw.status !== 'live' && raw.status !== 'done') {
      return null;
    }
    const voided = raw.voided === true;
    const stage = raw.stage === undefined || raw.stage === null ? null : raw.stage;
    if (stage !== null && (typeof stage !== 'string' || !ALLOWED_KNOCKOUT_STAGES.has(stage))) {
      return null;
    }
    const placementRank = raw.placementRank === undefined || raw.placementRank === null ? null : raw.placementRank;
    if (placementRank !== null && !isIntegerInRange(placementRank, 1, 64)) {
      return null;
    }
    const finishSeq = raw.finishSeq === undefined || raw.finishSeq === null ? null : raw.finishSeq;
    if (finishSeq !== null && !isIntegerInRange(finishSeq, 1, 1000000)) {
      return null;
    }
    matchIds.add(raw.id);
    matches.push({
      id: raw.id,
      groupId,
      roundNumber: raw.roundNumber,
      courtNumber: raw.courtNumber,
      teamA: [raw.teamA[0], raw.teamA[1]],
      teamB: [raw.teamB[0], raw.teamB[1]],
      scoreA,
      scoreB,
      status: raw.status,
      voided,
      stage,
      placementRank,
      finishSeq,
    });
  }

  const roundMap = new Map<string, { groupId: string | null; roundNumber: number; pairingMode: string }>();
  if (Array.isArray(body.rounds)) {
    if (body.rounds.length > 200) {
      return null;
    }
    for (const raw of body.rounds) {
      if (!isPlainObject(raw) || !isIntegerInRange(raw.roundNumber, 1, 999)) {
        return null;
      }
      const groupId = raw.groupId === undefined || raw.groupId === null ? null : raw.groupId;
      if (groupId !== null && (typeof groupId !== 'string' || !groupIds.has(groupId))) {
        return null;
      }
      const mode = raw.pairingMode === undefined ? pairingMode : raw.pairingMode;
      if (typeof mode !== 'string' || !ALLOWED_PAIRING_MODES.has(mode)) {
        return null;
      }
      roundMap.set(`${groupId ?? ''}:${raw.roundNumber}`, { groupId, roundNumber: raw.roundNumber, pairingMode: mode });
    }
  }
  if (isPlainObject(body.groupRounds)) {
    for (const [key, value] of Object.entries(body.groupRounds)) {
      if (key !== '' && !groupIds.has(key)) {
        continue;
      }
      if (!isIntegerInRange(value, 0, 999)) {
        return null;
      }
      if (value >= 1) {
        const groupId = key === '' ? null : key;
        for (let r = 1; r <= value; r += 1) {
          const mapKey = `${groupId ?? ''}:${r}`;
          if (!roundMap.has(mapKey)) {
            roundMap.set(mapKey, { groupId, roundNumber: r, pairingMode });
          }
        }
      }
    }
  }
  for (const match of matches) {
    const mapKey = `${match.groupId ?? ''}:${match.roundNumber}`;
    if (!roundMap.has(mapKey)) {
      roundMap.set(mapKey, { groupId: match.groupId, roundNumber: match.roundNumber, pairingMode });
    }
  }
  if (roundMap.size > 200) {
    return null;
  }

  const validPlayerIds = new Set(players.map((p) => p.id));
  const validGroupIds = new Set(groups.map((g) => g.id));
  const validCourtNumbers = new Set(courts.map((c) => c.number));
  const parsedScheduleOverrides = parseStrictScheduleOverrides(
    body.scheduleOverrides,
    validPlayerIds,
    validGroupIds,
    validCourtNumbers,
  );
  if (parsedScheduleOverrides === null) {
    return null;
  }
  const scheduleOverridesJson = serializeScheduleOverridesForDb(parsedScheduleOverrides);

  return {
    id,
    title,
    eventDate: body.eventDate,
    format: body.format,
    status: body.status,
    scoreUnit,
    scoreMode,
    targetValue,
    startTime,
    endTime,
    scheduleDaysJson,
    scheduleOverridesJson,
    scheduleOverridesProvided: body.scheduleOverrides !== undefined,
    multiGroupOverrides,
    multiGroupOverridesProvided: body.multiGroupOverrides !== undefined,
    revision,
    pairingMode,
    isTest: body.isTest === true,
    isPrivateTest: body.isPrivateTest === true,
    groups,
    courts,
    players,
    rounds: [...roundMap.values()],
    matches,
  };
}

export async function handlePublishTournamentSnapshot(context: PagesContext, now = new Date()): Promise<Response> {
  const originError = requireSameOrigin(context.request);
  if (originError) {
    return originError;
  }
  const rawSlug = context.params?.slug;
  const slug = typeof rawSlug === 'string' ? rawSlug.trim().toLowerCase() : '';
  if (!isValidSlug(slug)) {
    return badRequest();
  }
  if (!context.env.DB) {
    return unavailable();
  }

  // Authenticate before reading any tournament row or payload.
  const admin = await isSuperAdminSession(context.env, context.request, now);
  const organizer = admin ? null : await requireOrganizerSession(context.env, context.request, now);
  if (!admin && organizer instanceof Response) {
    return organizer;
  }
  const signedInEmail = await readSignedInEmail(context.env, context.request, now);
  const scopedTournamentId = await readScopedOrganizerTournamentId(context.env, context.request, now);

  const limited = await enforceRateLimit(context.env, context.request, 'tournament-snapshot', 300, 3600, nowSeconds(now));
  if (limited) {
    return limited;
  }

  const contentType = context.request.headers.get('Content-Type') ?? '';
  if (!contentType.toLowerCase().includes('application/json')) {
    return badRequest();
  }
  let rawText: string;
  try {
    rawText = await context.request.text();
  } catch {
    return badRequest();
  }
  if (new TextEncoder().encode(rawText).byteLength > MAX_SNAPSHOT_BYTES) {
    return jsonResponse({ error: 'payload_too_large' }, 413);
  }
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawText);
  } catch {
    return badRequest();
  }
  if (!isPlainObject(parsedJson)) {
    return badRequest();
  }
  const snapshot = parseSnapshotBody(parsedJson);
  if (!snapshot) {
    return badRequest();
  }

  const db = context.env.DB;
  const existing = await queryFirst<SnapshotTournamentRow>(
    db,
    `SELECT id, slug, is_test, is_private_test, created_by_email, created_by_organizer_id, version, revision, status, private_view_key
     FROM tournaments WHERE slug = ?`,
    [slug],
  );

  const actorName = admin
    ? 'super-admin'
    : organizer && !(organizer instanceof Response)
      ? organizer.organizer.name
      : 'organizer';
  const nowStamp = nowIso(now);

  let tournamentId: string;
  let nextVersion: number;
  let createdPrivateViewKey: string | null = null;
  const statements: Array<{ sql: string; params: unknown[] }> = [];

  if (existing) {
    if (existing.is_private_test === 1) {
      const allowedPrivate =
        isCreator(existing, signedInEmail) || (scopedTournamentId !== null && scopedTournamentId === existing.id);
      if (!allowedPrivate) {
        return forbidden();
      }
    } else if (existing.is_test === 1) {
      if (!admin) {
        return forbidden();
      }
    } else if (!admin) {
      const org = organizer && !(organizer instanceof Response) ? organizer : null;
      const allowed =
        org !== null &&
        (org.tournament.id === existing.id ||
          (org.organizer.role === 'owner' && existing.created_by_organizer_id === org.organizer.id) ||
          (signedInEmail !== null && isCreator(existing, signedInEmail)));
      if (!allowed) {
        return forbidden();
      }
    }

    tournamentId = existing.id;
    nextVersion = existing.version + 1;
    const nextRevision = Math.max(existing.revision, snapshot.revision);
    statements.push({
      sql: `UPDATE tournaments
            SET title = ?, event_date = ?, format = ?, score_unit = ?, score_mode = ?, target_value = ?,
                start_time = ?, end_time = ?, schedule_days = ?, status = ?, version = ?, revision = ?
            WHERE id = ?`,
      params: [
        snapshot.title,
        snapshot.eventDate,
        snapshot.format,
        snapshot.scoreUnit,
        snapshot.scoreMode,
        snapshot.targetValue,
        snapshot.startTime,
        snapshot.endTime,
        snapshot.scheduleDaysJson,
        snapshot.status,
        nextVersion,
        nextRevision,
        tournamentId,
      ],
    });
  } else {
    if (!admin && (!organizer || organizer instanceof Response || organizer.organizer.role !== 'owner')) {
      return forbidden();
    }
    const wantsPrivateTest = snapshot.isPrivateTest;
    if (wantsPrivateTest && !signedInEmail) {
      return forbidden();
    }
    const isTest = admin && snapshot.isTest && !wantsPrivateTest ? 1 : 0;
    tournamentId = snapshot.id ?? slug;
    nextVersion = 1;
    const createdByOrganizerId = !admin && organizer && !(organizer instanceof Response) ? organizer.organizer.id : null;
    createdPrivateViewKey = wantsPrivateTest ? generatePrivateViewKey() : null;

    statements.push({
      sql: `INSERT INTO tournaments (
              id, slug, created_by, title, event_date, format, score_unit, score_mode, target_value,
              start_time, end_time, schedule_days, status, version, revision, is_test, created_at,
              created_by_organizer_id, is_private_test, created_by_email, private_view_key
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      params: [
        tournamentId,
        slug,
        actorName,
        snapshot.title,
        snapshot.eventDate,
        snapshot.format,
        snapshot.scoreUnit,
        snapshot.scoreMode,
        snapshot.targetValue,
        snapshot.startTime,
        snapshot.endTime,
        snapshot.scheduleDaysJson,
        snapshot.status,
        nextVersion,
        snapshot.revision,
        isTest,
        nowStamp,
        createdByOrganizerId,
        wantsPrivateTest ? 1 : 0,
        wantsPrivateTest ? signedInEmail : signedInEmail,
        createdPrivateViewKey,
      ],
    });
    if (!wantsPrivateTest && isTest === 0) {
      const ownerId = randomId('org');
      const ttl = sessionTtlSeconds(context.env);
      statements.push({
        sql: `INSERT INTO tournament_organizers (id, tournament_id, role, name, status, session_expires_at, session_version)
              VALUES (?, ?, 'owner', ?, 'active', ?, 0)`,
        params: [ownerId, tournamentId, actorName, addSeconds(now, ttl)],
      });
    }
  }

  // Replace child tables atomically in FK-safe order.
  statements.push(
    { sql: 'DELETE FROM matches WHERE tournament_id = ?', params: [tournamentId] },
    { sql: 'DELETE FROM rounds WHERE tournament_id = ?', params: [tournamentId] },
    { sql: 'DELETE FROM players WHERE tournament_id = ?', params: [tournamentId] },
    { sql: 'DELETE FROM courts WHERE tournament_id = ?', params: [tournamentId] },
    { sql: 'DELETE FROM groups WHERE tournament_id = ?', params: [tournamentId] },
  );

  for (const group of snapshot.groups) {
    statements.push({
      sql: 'INSERT INTO groups (id, tournament_id, name, court_count, color, court_priorities, gender_category) VALUES (?, ?, ?, ?, ?, ?, ?)',
      params: [
        scopedChildId(tournamentId, group.id),
        tournamentId,
        group.name,
        group.courtCount,
        group.color,
        group.courtPriorities ? JSON.stringify(group.courtPriorities) : null,
        group.genderCategory,
      ],
    });
  }

  for (const court of snapshot.courts) {
    statements.push({
      sql: 'INSERT INTO courts (id, tournament_id, position, name, livestream_url) VALUES (?, ?, ?, ?, ?)',
      params: [scopedChildId(tournamentId, `court_${court.number}`), tournamentId, court.number, court.name, court.livestreamUrl],
    });
  }

  for (const player of snapshot.players) {
    statements.push({
      sql: 'INSERT INTO players (id, tournament_id, group_id, name, active, joined_from_round, gender) VALUES (?, ?, ?, ?, ?, ?, ?)',
      params: [
        scopedChildId(tournamentId, player.id),
        tournamentId,
        player.groupId ? scopedChildId(tournamentId, player.groupId) : null,
        player.name,
        player.active ? 1 : 0,
        player.joinedFromRound,
        player.gender,
      ],
    });
  }

  for (const round of snapshot.rounds) {
    const roundKey = `round_${round.groupId ?? 'open'}_${round.roundNumber}`;
    statements.push({
      sql: 'INSERT INTO rounds (id, tournament_id, group_id, round_number, pairing_mode, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      params: [
        scopedChildId(tournamentId, roundKey),
        tournamentId,
        round.groupId ? scopedChildId(tournamentId, round.groupId) : null,
        round.roundNumber,
        round.pairingMode,
        nowStamp,
      ],
    });
  }

  for (const match of snapshot.matches) {
    statements.push({
      sql: `INSERT INTO matches (
              id, tournament_id, group_id, round_number, court_number,
              team_a_p1, team_a_p2, team_b_p1, team_b_p2,
              score_a, score_b, status, revision, updated_at, updated_by,
              voided, stage, placement_rank, finish_seq
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      params: [
        scopedChildId(tournamentId, match.id),
        tournamentId,
        match.groupId ? scopedChildId(tournamentId, match.groupId) : null,
        match.roundNumber,
        match.courtNumber,
        scopedChildId(tournamentId, match.teamA[0]),
        scopedChildId(tournamentId, match.teamA[1]),
        scopedChildId(tournamentId, match.teamB[0]),
        scopedChildId(tournamentId, match.teamB[1]),
        match.scoreA,
        match.scoreB,
        match.status,
        snapshot.revision,
        nowStamp,
        actorName,
        match.voided ? 1 : 0,
        match.stage,
        match.placementRank,
        match.finishSeq,
      ],
    });
  }

  const clash = crossGroupClash(snapshot);
  if (clash) {
    return jsonResponse({ error: 'multi_group_clash' }, 409);
  }

  // Enforce single-gender group membership rule server-side: a player with set gender
  // cannot be in an opposite single-gender group, except emergency substitute records
  // backed by an explicit gender_substitution override entry.
  const groupCategoryById = new Map(snapshot.groups.map((g) => [g.id, g.genderCategory]));
  const personGenders = gendersByPerson(snapshot.players);
  let storedOverrides: MultiGroupOverride[] | null = null;
  let effectiveOverrides: MultiGroupOverride[] = [];
  let emergencyExceptions = 0;
  for (const player of snapshot.players) {
    if (!player.groupId) continue;
    const cat = groupCategoryById.get(player.groupId);
    if (cat !== 'men' && cat !== 'women') continue;
    const known = personGenders.get(personOf(player.id)) ?? new Set<'male' | 'female'>();
    const mismatch = [...known].some((gender) => !isGenderAllowedInGroup(gender, cat));
    if (!mismatch) continue;
    if (storedOverrides === null) {
      storedOverrides = existing ? await loadStoredMultiGroupOverrides(db, tournamentId) : [];
      // Only entries that are stored, or will be stored by this request, can authorize an exception.
      effectiveOverrides = snapshot.multiGroupOverridesProvided
        ? mergeMultiGroupOverrides(storedOverrides, snapshot.multiGroupOverrides, actorName)
        : storedOverrides;
    }
    const isEmergencySub =
      player.gender !== null &&
      known.size === 1 &&
      hasSpecificGenderSubstitution(snapshot, player, effectiveOverrides, storedOverrides);
    if (!isEmergencySub) {
      return jsonResponse({ error: 'group_gender_mismatch' }, 400);
    }
    emergencyExceptions += 1;
  }

  // Save an authorizing emergency override atomically with the players it authorizes.
  const atomicOverrideLog = emergencyExceptions > 0 && snapshot.multiGroupOverridesProvided;
  if (snapshot.scheduleOverridesProvided) {
    statements.push({
      sql: 'UPDATE tournaments SET schedule_overrides = ? WHERE id = ?',
      params: [snapshot.scheduleOverridesJson, tournamentId],
    });
  }

  if (atomicOverrideLog) {
    statements.push({
      sql: 'UPDATE tournaments SET multi_group_overrides = ? WHERE id = ?',
      params: [serializeMultiGroupOverridesForDb(effectiveOverrides), tournamentId],
    });
  }

  try {
    await executeBatch(db, statements);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (snapshot.scheduleDaysJson === null && /schedule_days/i.test(message) && statements.length > 0) {
      const fallbackStatements = statements.map((stmt, index) => {
        if (index !== 0) return stmt;
        if (existing) {
          const nextParams = [...stmt.params];
          nextParams.splice(8, 1);
          return {
            sql: stmt.sql.replace(', schedule_days = ?', ''),
            params: nextParams,
          };
        }
        const nextParams = [...stmt.params];
        nextParams.splice(11, 1);
        return {
          sql: stmt.sql.replace(', schedule_days', '').replace('VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', 'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'),
          params: nextParams,
        };
      });
      try {
        await executeBatch(db, fallbackStatements);
      } catch {
        return unavailable();
      }
    } else if (
      snapshot.scheduleOverridesJson === null &&
      /no such column:\s*schedule_overrides/i.test(message) &&
      statements.length > 0
    ) {
      const fallbackStatements = statements.filter((stmt) => !stmt.sql.includes('schedule_overrides'));
      try {
        await executeBatch(db, fallbackStatements);
      } catch {
        return unavailable();
      }
    } else if (/(?:finish_seq|gender_category|gender)/i.test(message) && statements.length > 0) {
      // Migration 0013 or 0014 not applied yet: strip the missing optional columns and retry.
      const stripOptionalColumns = (list: typeof statements, dropFinishSeq: boolean, dropGender: boolean) =>
        list.map((stmt) => {
          if (dropFinishSeq && stmt.sql.includes('finish_seq')) {
            return {
              sql: stmt.sql.replace(', finish_seq', '').replace(/, \?\)$/, ')'),
              params: stmt.params.slice(0, -1),
            };
          }
          if (dropGender && stmt.sql.includes(', gender_category)')) {
            return {
              sql: stmt.sql.replace(', gender_category)', ')').replace(/, \?\)$/, ')'),
              params: stmt.params.slice(0, -1),
            };
          }
          if (dropGender && stmt.sql.includes(', gender)')) {
            return {
              sql: stmt.sql.replace(', gender)', ')').replace(/, \?\)$/, ')'),
              params: stmt.params.slice(0, -1),
            };
          }
          return stmt;
        });
      const dropFinish = /finish_seq/i.test(message);
      const dropGender = /gender/i.test(message);
      try {
        await executeBatch(db, stripOptionalColumns(statements, dropFinish, dropGender));
      } catch (retryErr) {
        const retryMsg = retryErr instanceof Error ? retryErr.message : String(retryErr);
        if (/(?:finish_seq|gender_category|gender)/i.test(retryMsg)) {
          try {
            await executeBatch(db, stripOptionalColumns(statements, true, true));
          } catch {
            return unavailable();
          }
        } else {
          return unavailable();
        }
      }
    } else {
      return unavailable();
    }
  }

  if (snapshot.multiGroupOverridesProvided && !atomicOverrideLog) {
    await storeMultiGroupOverrides(db, tournamentId, snapshot.multiGroupOverrides, actorName);
  }

  await scheduleLiveSyncPublish(context, slug);

  return jsonResponse({
    ok: true,
    slug,
    status: snapshot.status,
    version: nextVersion,
    updatedAt: nowStamp,
    ...(createdPrivateViewKey ? { privateViewKey: createdPrivateViewKey } : {}),
  });
}

/**
 * Server-side rule (a): a person must never be in unfinished matches of two different groups at
 * the same time. Returns the person id when the snapshot breaks it.
 */
function crossGroupClash(snapshot: ParsedSnapshot): string | null {
  if (snapshot.groups.length < 2 || snapshot.status !== 'live') {
    return null;
  }
  const groupsByPerson = new Map<string, Set<string>>();
  for (const match of snapshot.matches) {
    const unfinished =
      !match.voided &&
      match.status !== 'done' &&
      ((match.scoreA ?? 0) === 0 && (match.scoreB ?? 0) === 0);
    if (!unfinished || match.groupId === null) {
      continue;
    }
    for (const id of [...match.teamA, ...match.teamB]) {
      const person = personOf(id);
      const set = groupsByPerson.get(person) ?? new Set<string>();
      set.add(match.groupId);
      groupsByPerson.set(person, set);
      if (set.size > 1) {
        return person;
      }
    }
  }
  return null;
}

/**
 * Stores the override log. Only authenticated organizers (or admins) reach this point, so the
 * override is organizer-only on the server too. Entries already stored keep their recorded
 * author; new entries are attributed to the authenticated actor, never to a client-sent name.
 * The log is append-only: existing entries are never deleted or modified by a client list.
 */
async function loadStoredMultiGroupOverrides(db: D1Database, tournamentId: string) {
  try {
    const row = await queryFirst<{ multi_group_overrides: string | null }>(
      db,
      'SELECT multi_group_overrides FROM tournaments WHERE id = ?',
      [tournamentId],
    );
    return sanitizeMultiGroupOverrides(row?.multi_group_overrides);
  } catch {
    return [];
  }
}

function mergeMultiGroupOverrides(
  stored: MultiGroupOverride[],
  incoming: MultiGroupOverride[],
  actorName: string,
): MultiGroupOverride[] {
  const key = OVERRIDE_LOG_KEY;
  const seen = new Set(stored.map(key));
  const merged: MultiGroupOverride[] = [...stored];
  for (const entry of incoming) {
    const k = key(entry);
    if (seen.has(k)) continue;
    seen.add(k);
    merged.push({ ...entry, by: actorName });
  }
  // Size cap: stored entries are never dropped. New entries are appended only while the log
  // is below the cap; beyond it, further new entries are not recorded.
  const room = Math.max(0, MAX_MULTI_GROUP_OVERRIDES - stored.length);
  return [...stored, ...merged.slice(stored.length, stored.length + room)];
}

async function storeMultiGroupOverrides(
  db: D1Database,
  tournamentId: string,
  incoming: MultiGroupOverride[],
  actorName: string,
): Promise<void> {
  try {
    const row = await queryFirst<{ multi_group_overrides: string | null }>(
      db,
      'SELECT multi_group_overrides FROM tournaments WHERE id = ?',
      [tournamentId],
    );
    const stored = sanitizeMultiGroupOverrides(row?.multi_group_overrides ?? null);
    // Append-only: stored entries are kept exactly as recorded (content, author and order).
    // Incoming entries whose stable key is already stored are ignored, so a publisher can
    // neither erase nor rewrite the log. New entries are attributed to the authenticated actor.
    const capped = mergeMultiGroupOverrides(stored, incoming, actorName);
    await executeChanges(db, 'UPDATE tournaments SET multi_group_overrides = ? WHERE id = ?', [
      serializeMultiGroupOverridesForDb(capped),
      tournamentId,
    ]);
  } catch {
    // Migration 0013 not applied yet: the log stays on the organizer device only.
  }
}
