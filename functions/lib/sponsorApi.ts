import { isSuperAdminSession } from './adminAuth.ts';
import { execute, executeChanges, queryAll, queryFirst } from './d1.ts';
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
import { requireOrganizerSession } from './organizers.ts';
import {
  canManagePhotos,
  cloudinaryConfig,
  destroyCloudinaryAsset,
  isPhotoPublicId,
  loadPhotoTournament,
  type PhotoTournamentRow,
} from './photos.ts';
import { readSignedInEmail } from './privateTest.ts';
import {
  MAX_CLUB_SPONSORS,
  MAX_SPONSOR_LOGO_BYTES,
  MAX_SPONSOR_LOGO_EDGE,
  MAX_TOURNAMENT_SPONSORS,
  createSignedSponsorUpload,
  isMissingSponsorsTableError,
  sanitizeSponsorName,
  sanitizeSponsorTagline,
  validateCloudinarySponsorUrl,
  validateSponsorLink,
  type SponsorDbRow,
  type VisibilityRow,
} from './sponsors.ts';
import { isValidId, isValidSlug } from './validation.ts';
import type { Env, PagesContext } from '../types.ts';

const SPONSOR_COLUMNS =
  'id, scope, tournament_id, name, tagline, link_url, cloudinary_id, url, width, height, bytes, sort_order, default_visible, is_test, created_at';

function slugParam(context: PagesContext): string {
  const raw = context.params?.slug;
  return typeof raw === 'string' ? raw.trim().toLowerCase() : '';
}

function positiveInt(value: unknown, max: number): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= max ? value : null;
}

function serializeManagedSponsor(row: SponsorDbRow, tournamentVisible?: boolean): Record<string, unknown> {
  const out: Record<string, unknown> = {
    id: row.id,
    scope: row.scope,
    tournamentId: row.tournament_id,
    name: row.name,
    tagline: row.tagline,
    linkUrl: row.link_url,
    url: row.url,
    width: row.width,
    height: row.height,
    bytes: row.bytes,
    sortOrder: row.sort_order,
    defaultVisible: row.default_visible === 1,
    createdAt: row.created_at,
  };
  if (typeof tournamentVisible === 'boolean') {
    out.visibleForTournament = tournamentVisible;
  }
  return out;
}

async function hasAnyManagementSession(env: Env, request: Request, now: Date): Promise<boolean> {
  if (await isSuperAdminSession(env, request, now)) {
    return true;
  }
  if (await readSignedInEmail(env, request, now)) {
    return true;
  }
  const session = await requireOrganizerSession(env, request, now);
  return !(session instanceof Response);
}

async function requireAdminWrite(context: PagesContext, now: Date, action: string, limit: number): Promise<Response | null> {
  const originError = requireSameOrigin(context.request);
  if (originError) return originError;
  if (!context.env.DB) return unavailable();
  const limited = await enforceRateLimit(context.env, context.request, action, limit, 600, nowSeconds(now));
  if (limited) return limited;
  if (!(await isSuperAdminSession(context.env, context.request, now))) {
    return unauthorized();
  }
  return null;
}

type ManagedTarget = { row: PhotoTournamentRow } | Response;

async function requireTournamentManager(
  context: PagesContext,
  now: Date,
  action: string,
  limit: number,
): Promise<ManagedTarget> {
  const originError = requireSameOrigin(context.request);
  if (originError) return originError;
  const db = context.env.DB;
  if (!db) return unavailable();
  const slug = slugParam(context);
  if (!isValidSlug(slug)) return badRequest();
  const limited = await enforceRateLimit(context.env, context.request, action, limit, 600, nowSeconds(now));
  if (limited) return limited;
  // 401 before lookup so private/test slugs cannot be probed anonymously.
  if (!(await hasAnyManagementSession(context.env, context.request, now))) {
    return unauthorized();
  }
  const row = await loadPhotoTournament(db, slug);
  if (!row) {
    return notFound();
  }
  if (await canManagePhotos(context.env, context.request, row, now)) {
    return { row };
  }
  if (row.is_private_test === 1 || row.is_test === 1) {
    return notFound();
  }
  return unauthorized();
}

function handleDbError(error: unknown): Response {
  if (isMissingSponsorsTableError(error)) {
    return jsonResponse({ error: 'sponsors_migration_pending' }, 503);
  }
  return unavailable();
}

/* ------------------------------------------------------------------ */
/* Club Sponsors (/api/sponsors*)                                      */
/* ------------------------------------------------------------------ */

export async function handleClubSponsorsGet(context: PagesContext, now = new Date()): Promise<Response> {
  const db = context.env.DB;
  if (!db) return unavailable();
  const isAdmin = await isSuperAdminSession(context.env, context.request, now);
  if (!isAdmin && !(await hasAnyManagementSession(context.env, context.request, now))) {
    return unauthorized();
  }
  try {
    const rows = await queryAll<SponsorDbRow>(
      db,
      `SELECT ${SPONSOR_COLUMNS}
       FROM sponsors
       WHERE scope = 'club' AND tournament_id IS NULL AND is_test = 0
       ORDER BY sort_order ASC, created_at ASC, id ASC`,
    );
    return jsonResponse(
      {
        canManageClub: isAdmin,
        cloudinaryConfigured: cloudinaryConfig(context.env) !== null,
        sponsors: rows.map((row) => serializeManagedSponsor(row)),
      },
      200,
    );
  } catch (error) {
    return handleDbError(error);
  }
}

export async function handleClubSponsorSign(context: PagesContext, now = new Date()): Promise<Response> {
  const guard = await requireAdminWrite(context, now, 'club-sponsor-sign', 40);
  if (guard) return guard;
  const config = cloudinaryConfig(context.env);
  if (!config) {
    return jsonResponse({ error: 'cloudinary_not_configured' }, 503);
  }
  const signed = await createSignedSponsorUpload(config, 'club', null, nowSeconds(now));
  return jsonResponse(signed, 200);
}

export async function handleClubSponsorCreate(context: PagesContext, now = new Date()): Promise<Response> {
  const guard = await requireAdminWrite(context, now, 'club-sponsor-create', 40);
  if (guard) return guard;
  return createSponsorRecord(context, 'club', null, false, now);
}

export async function handleClubSponsorPatch(context: PagesContext, now = new Date()): Promise<Response> {
  const guard = await requireAdminWrite(context, now, 'club-sponsor-patch', 60);
  if (guard) return guard;
  const id = context.params?.id;
  if (!isValidId(id)) return badRequest();
  return patchSponsorRecord(context, id, 'club', null, now);
}

export async function handleClubSponsorDelete(context: PagesContext, now = new Date()): Promise<Response> {
  const guard = await requireAdminWrite(context, now, 'club-sponsor-delete', 40);
  if (guard) return guard;
  const id = context.params?.id;
  if (!isValidId(id)) return badRequest();
  return deleteSponsorRecord(context, id, 'club', null, now);
}

export async function handleClubSponsorReorder(context: PagesContext, now = new Date()): Promise<Response> {
  const guard = await requireAdminWrite(context, now, 'club-sponsor-reorder', 60);
  if (guard) return guard;
  const body = await readJsonObject(context.request);
  if (!body || !Array.isArray(body.ids)) return badRequest();
  const ids = body.ids.filter((item): item is string => isValidId(item));
  if (ids.length !== body.ids.length || ids.length === 0 || ids.length > MAX_CLUB_SPONSORS) {
    return badRequest();
  }
  if (new Set(ids).size !== ids.length) return badRequest();
  const db = context.env.DB!;
  try {
    for (let index = 0; index < ids.length; index += 1) {
      await execute(
        db,
        `UPDATE sponsors SET sort_order = ? WHERE id = ? AND scope = 'club' AND tournament_id IS NULL`,
        [index, ids[index]],
      );
    }
    return jsonResponse({ ok: true }, 200);
  } catch (error) {
    return handleDbError(error);
  }
}

/* ------------------------------------------------------------------ */
/* Tournament Sponsors & Visibility (/api/t/:slug/sponsors*)           */
/* ------------------------------------------------------------------ */

export async function handleTournamentSponsorsGet(context: PagesContext, now = new Date()): Promise<Response> {
  const db = context.env.DB;
  if (!db) return unavailable();
  const slug = slugParam(context);
  if (!isValidSlug(slug)) return badRequest();
  if (!(await hasAnyManagementSession(context.env, context.request, now))) {
    return unauthorized();
  }
  try {
    const row = await loadPhotoTournament(db, slug);
    if (!row) return notFound();
    const canManage = await canManagePhotos(context.env, context.request, row, now);
    if (!canManage) {
      return row.is_private_test === 1 || row.is_test === 1 ? notFound() : unauthorized();
    }
    const [clubRows, tournamentRows, overrides] = await Promise.all([
      queryAll<SponsorDbRow>(
        db,
        `SELECT ${SPONSOR_COLUMNS} FROM sponsors WHERE scope = 'club' AND tournament_id IS NULL AND is_test = 0 ORDER BY sort_order ASC, created_at ASC, id ASC`,
      ),
      queryAll<SponsorDbRow>(
        db,
        `SELECT ${SPONSOR_COLUMNS} FROM sponsors WHERE scope = 'tournament' AND tournament_id = ? ORDER BY sort_order ASC, created_at ASC, id ASC`,
        [row.id],
      ),
      queryAll<VisibilityRow>(
        db,
        'SELECT sponsor_id, visible FROM tournament_sponsor_visibility WHERE tournament_id = ?',
        [row.id],
      ),
    ]);
    const overrideMap = new Map(overrides.map((entry) => [entry.sponsor_id, entry.visible === 1]));
    const visibleOf = (sponsor: SponsorDbRow) =>
      overrideMap.has(sponsor.id) ? overrideMap.get(sponsor.id)! : sponsor.default_visible === 1;

    return jsonResponse(
      {
        slug: row.slug,
        canManage: true,
        canManageClub: await isSuperAdminSession(context.env, context.request, now),
        cloudinaryConfigured: cloudinaryConfig(context.env) !== null,
        clubSponsors: clubRows.map((sponsor) => serializeManagedSponsor(sponsor, visibleOf(sponsor))),
        tournamentSponsors: tournamentRows.map((sponsor) => serializeManagedSponsor(sponsor, visibleOf(sponsor))),
      },
      200,
    );
  } catch (error) {
    return handleDbError(error);
  }
}

export async function handleTournamentSponsorSign(context: PagesContext, now = new Date()): Promise<Response> {
  const target = await requireTournamentManager(context, now, 'tournament-sponsor-sign', 40);
  if (target instanceof Response) return target;
  const config = cloudinaryConfig(context.env);
  if (!config) {
    return jsonResponse({ error: 'cloudinary_not_configured' }, 503);
  }
  const signed = await createSignedSponsorUpload(config, 'tournament', target.row.id, nowSeconds(now));
  return jsonResponse(signed, 200);
}

export async function handleTournamentSponsorCreate(context: PagesContext, now = new Date()): Promise<Response> {
  const target = await requireTournamentManager(context, now, 'tournament-sponsor-create', 40);
  if (target instanceof Response) return target;
  return createSponsorRecord(context, 'tournament', target.row.id, target.row.is_test === 1, now);
}

export async function handleTournamentSponsorPatch(context: PagesContext, now = new Date()): Promise<Response> {
  const target = await requireTournamentManager(context, now, 'tournament-sponsor-patch', 60);
  if (target instanceof Response) return target;
  const id = context.params?.id;
  if (!isValidId(id)) return badRequest();
  return patchSponsorRecord(context, id, 'tournament', target.row.id, now);
}

export async function handleTournamentSponsorDelete(context: PagesContext, now = new Date()): Promise<Response> {
  const target = await requireTournamentManager(context, now, 'tournament-sponsor-delete', 40);
  if (target instanceof Response) return target;
  const id = context.params?.id;
  if (!isValidId(id)) return badRequest();
  return deleteSponsorRecord(context, id, 'tournament', target.row.id, now);
}

export async function handleTournamentSponsorVisibility(context: PagesContext, now = new Date()): Promise<Response> {
  const target = await requireTournamentManager(context, now, 'tournament-sponsor-visibility', 80);
  if (target instanceof Response) return target;
  const body = await readJsonObject(context.request);
  if (!body || !isValidId(body.sponsorId) || typeof body.visible !== 'boolean') {
    return badRequest();
  }
  const db = context.env.DB!;
  try {
    const sponsor = await queryFirst<{ id: string }>(
      db,
      `SELECT id FROM sponsors
       WHERE id = ? AND ((scope = 'club' AND tournament_id IS NULL AND is_test = 0) OR (scope = 'tournament' AND tournament_id = ?))`,
      [body.sponsorId, target.row.id],
    );
    if (!sponsor) {
      return notFound();
    }
    await execute(
      db,
      `INSERT INTO tournament_sponsor_visibility (tournament_id, sponsor_id, visible, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT (tournament_id, sponsor_id) DO UPDATE SET visible = excluded.visible, updated_at = excluded.updated_at`,
      [target.row.id, sponsor.id, body.visible ? 1 : 0, nowIso(now)],
    );
    await execute(db, 'UPDATE tournaments SET version = version + 1 WHERE id = ?', [target.row.id]);
    return jsonResponse({ ok: true, sponsorId: sponsor.id, visible: body.visible }, 200);
  } catch (error) {
    return handleDbError(error);
  }
}

/* ------------------------------------------------------------------ */
/* Shared create / patch / delete                                      */
/* ------------------------------------------------------------------ */

async function createSponsorRecord(
  context: PagesContext,
  scope: 'club' | 'tournament',
  tournamentId: string | null,
  isTest: boolean,
  now: Date,
): Promise<Response> {
  const config = cloudinaryConfig(context.env);
  if (!config) {
    return jsonResponse({ error: 'cloudinary_not_configured' }, 503);
  }
  const body = await readJsonObject(context.request);
  if (!body) return badRequest();

  const name = sanitizeSponsorName(body.name);
  if (!name.ok) return jsonResponse({ error: 'invalid_sponsor_name' }, 400);
  const tagline = sanitizeSponsorTagline(body.tagline);
  if (!tagline.ok) return jsonResponse({ error: 'invalid_sponsor_tagline' }, 400);
  const link = validateSponsorLink(body.linkUrl);
  if (!link.ok) return jsonResponse({ error: 'invalid_sponsor_link' }, 400);

  const publicId = body.publicId;
  if (!isPhotoPublicId(publicId)) return badRequest();
  const checkedLogo = validateCloudinarySponsorUrl(body.url, config.cloudName, scope, tournamentId, publicId);
  if (!checkedLogo) {
    return jsonResponse({ error: 'invalid_logo_url' }, 400);
  }
  if (body.mimeType !== undefined && body.mimeType !== 'image/webp') {
    return jsonResponse({ error: 'unsupported_type' }, 400);
  }
  const width = positiveInt(body.width, MAX_SPONSOR_LOGO_EDGE);
  const height = positiveInt(body.height, MAX_SPONSOR_LOGO_EDGE);
  const bytes = positiveInt(body.bytes, MAX_SPONSOR_LOGO_BYTES);
  if (!width || !height || !bytes) {
    return jsonResponse({ error: 'invalid_logo_metadata' }, 400);
  }
  const defaultVisible = body.defaultVisible === false ? 0 : 1;

  const db = context.env.DB!;
  try {
    const countRow =
      scope === 'club'
        ? await queryFirst<{ count: number; max_order: number | null }>(
            db,
            `SELECT COUNT(*) AS count, MAX(sort_order) AS max_order FROM sponsors WHERE scope = 'club' AND tournament_id IS NULL`,
          )
        : await queryFirst<{ count: number; max_order: number | null }>(
            db,
            `SELECT COUNT(*) AS count, MAX(sort_order) AS max_order FROM sponsors WHERE scope = 'tournament' AND tournament_id = ?`,
            [tournamentId],
          );
    const maxAllowed = scope === 'club' ? MAX_CLUB_SPONSORS : MAX_TOURNAMENT_SPONSORS;
    if ((countRow?.count ?? 0) >= maxAllowed) {
      return jsonResponse({ error: 'sponsor_limit_reached' }, 400);
    }
    const duplicate = await queryFirst<{ id: string }>(db, 'SELECT id FROM sponsors WHERE cloudinary_id = ?', [
      checkedLogo.cloudinaryId,
    ]);
    if (duplicate) {
      return jsonResponse({ error: 'sponsor_logo_exists' }, 409);
    }

    const id = crypto.randomUUID();
    const sortOrder = typeof countRow?.max_order === 'number' ? countRow.max_order + 1 : 0;
    await execute(
      db,
      `INSERT INTO sponsors (id, scope, tournament_id, name, tagline, link_url, cloudinary_id, url, width, height, bytes, mime_type, sort_order, default_visible, is_test, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'image/webp', ?, ?, ?, ?)`,
      [
        id,
        scope,
        tournamentId,
        name.name,
        tagline.tagline,
        link.url,
        checkedLogo.cloudinaryId,
        checkedLogo.url,
        width,
        height,
        bytes,
        sortOrder,
        defaultVisible,
        isTest ? 1 : 0,
        nowIso(now),
      ],
    );
    if (tournamentId) {
      await execute(db, 'UPDATE tournaments SET version = version + 1 WHERE id = ?', [tournamentId]);
    }
    const stored = await queryFirst<SponsorDbRow>(db, `SELECT ${SPONSOR_COLUMNS} FROM sponsors WHERE id = ?`, [id]);
    return jsonResponse(
      { ok: true, sponsor: stored ? serializeManagedSponsor(stored, stored.default_visible === 1) : null },
      201,
    );
  } catch (error) {
    return handleDbError(error);
  }
}

async function patchSponsorRecord(
  context: PagesContext,
  id: string,
  scope: 'club' | 'tournament',
  tournamentId: string | null,
  now: Date,
): Promise<Response> {
  const body = await readJsonObject(context.request);
  if (!body) return badRequest();
  const db = context.env.DB!;
  try {
    const existing =
      scope === 'club'
        ? await queryFirst<SponsorDbRow>(
            db,
            `SELECT ${SPONSOR_COLUMNS} FROM sponsors WHERE id = ? AND scope = 'club' AND tournament_id IS NULL`,
            [id],
          )
        : await queryFirst<SponsorDbRow>(
            db,
            `SELECT ${SPONSOR_COLUMNS} FROM sponsors WHERE id = ? AND scope = 'tournament' AND tournament_id = ?`,
            [id, tournamentId],
          );
    if (!existing) return notFound();

    let nextName = existing.name;
    let nextTagline = existing.tagline;
    let nextLink = existing.link_url;
    let nextDefaultVisible = existing.default_visible;
    let nextUrl = existing.url;
    let nextCloudinaryId = existing.cloudinary_id;
    let nextWidth = existing.width;
    let nextHeight = existing.height;
    let nextBytes = existing.bytes;
    let oldCloudinaryIdToDelete: string | null = null;

    if (body.name !== undefined) {
      const checked = sanitizeSponsorName(body.name);
      if (!checked.ok) return jsonResponse({ error: 'invalid_sponsor_name' }, 400);
      nextName = checked.name;
    }
    if (body.tagline !== undefined) {
      const checked = sanitizeSponsorTagline(body.tagline);
      if (!checked.ok) return jsonResponse({ error: 'invalid_sponsor_tagline' }, 400);
      nextTagline = checked.tagline;
    }
    if (body.linkUrl !== undefined) {
      const checked = validateSponsorLink(body.linkUrl);
      if (!checked.ok) return jsonResponse({ error: 'invalid_sponsor_link' }, 400);
      nextLink = checked.url;
    }
    if (body.defaultVisible !== undefined) {
      if (typeof body.defaultVisible !== 'boolean') return badRequest();
      nextDefaultVisible = body.defaultVisible ? 1 : 0;
    }
    if (body.url !== undefined || body.publicId !== undefined) {
      const config = cloudinaryConfig(context.env);
      if (!config) return jsonResponse({ error: 'cloudinary_not_configured' }, 503);
      if (!isPhotoPublicId(body.publicId)) return badRequest();
      const checkedLogo = validateCloudinarySponsorUrl(body.url, config.cloudName, scope, tournamentId, body.publicId);
      if (!checkedLogo) return jsonResponse({ error: 'invalid_logo_url' }, 400);
      const width = positiveInt(body.width, MAX_SPONSOR_LOGO_EDGE);
      const height = positiveInt(body.height, MAX_SPONSOR_LOGO_EDGE);
      const bytes = positiveInt(body.bytes, MAX_SPONSOR_LOGO_BYTES);
      if (!width || !height || !bytes) return jsonResponse({ error: 'invalid_logo_metadata' }, 400);
      oldCloudinaryIdToDelete = existing.cloudinary_id !== checkedLogo.cloudinaryId ? existing.cloudinary_id : null;
      nextUrl = checkedLogo.url;
      nextCloudinaryId = checkedLogo.cloudinaryId;
      nextWidth = width;
      nextHeight = height;
      nextBytes = bytes;
    }

    await execute(
      db,
      `UPDATE sponsors
       SET name = ?, tagline = ?, link_url = ?, default_visible = ?, cloudinary_id = ?, url = ?, width = ?, height = ?, bytes = ?
       WHERE id = ?`,
      [nextName, nextTagline, nextLink, nextDefaultVisible, nextCloudinaryId, nextUrl, nextWidth, nextHeight, nextBytes, id],
    );
    if (tournamentId) {
      await execute(db, 'UPDATE tournaments SET version = version + 1 WHERE id = ?', [tournamentId]);
    }
    if (oldCloudinaryIdToDelete) {
      const config = cloudinaryConfig(context.env);
      if (config) {
        await destroyCloudinaryAsset(config, oldCloudinaryIdToDelete, nowSeconds(now)).catch(() => false);
      }
    }
    const updated = await queryFirst<SponsorDbRow>(db, `SELECT ${SPONSOR_COLUMNS} FROM sponsors WHERE id = ?`, [id]);
    return jsonResponse({ ok: true, sponsor: updated ? serializeManagedSponsor(updated) : null }, 200);
  } catch (error) {
    return handleDbError(error);
  }
}

async function deleteSponsorRecord(
  context: PagesContext,
  id: string,
  scope: 'club' | 'tournament',
  tournamentId: string | null,
  now: Date,
): Promise<Response> {
  const db = context.env.DB!;
  try {
    const existing =
      scope === 'club'
        ? await queryFirst<SponsorDbRow>(
            db,
            `SELECT ${SPONSOR_COLUMNS} FROM sponsors WHERE id = ? AND scope = 'club' AND tournament_id IS NULL`,
            [id],
          )
        : await queryFirst<SponsorDbRow>(
            db,
            `SELECT ${SPONSOR_COLUMNS} FROM sponsors WHERE id = ? AND scope = 'tournament' AND tournament_id = ?`,
            [id, tournamentId],
          );
    if (!existing) return notFound();

    const config = cloudinaryConfig(context.env);
    if (config && existing.cloudinary_id) {
      const destroyed = await destroyCloudinaryAsset(config, existing.cloudinary_id, nowSeconds(now));
      if (!destroyed) {
        return jsonResponse({ error: 'cloudinary_delete_failed' }, 502);
      }
    }
    const deleted = await executeChanges(db, 'DELETE FROM sponsors WHERE id = ?', [id]);
    if (deleted === 0) return notFound();
    if (tournamentId) {
      await execute(db, 'UPDATE tournaments SET version = version + 1 WHERE id = ?', [tournamentId]);
    }
    return jsonResponse({ ok: true, id }, 200);
  } catch (error) {
    return handleDbError(error);
  }
}
