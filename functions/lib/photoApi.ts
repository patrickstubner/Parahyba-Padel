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
import { TEST_KEY_HEADER, canViewPrivateTest, readSignedInEmail } from './privateTest.ts';
import { requireOrganizerSession } from './organizers.ts';
import { isValidId, isValidSlug } from './validation.ts';
import {
  MAX_PHOTO_BYTES,
  MAX_PHOTO_EDGE,
  canManagePhotos,
  cloudinaryConfig,
  createSignedUpload,
  destroyCloudinaryAsset,
  isPhotoPublicId,
  loadPhotoTournament,
  sanitizeCamera,
  sanitizeCaption,
  sanitizeGps,
  sanitizeTakenAt,
  validateCloudinaryPhotoUrl,
  type PhotoTournamentRow,
} from './photos.ts';
import type { Env, PagesContext } from '../types.ts';

interface PhotoRow {
  id: string;
  tournament_id: string;
  cloudinary_id: string;
  url: string;
  caption: string | null;
  width: number | null;
  height: number | null;
  bytes: number | null;
  taken_at: string | null;
  camera_model: string | null;
  gps_lat: number | null;
  gps_lng: number | null;
  show_gps_public: number;
  created_at: string;
}

const PUBLIC_STATUSES = new Set(['live', 'completed', 'archived']);
const PHOTO_COLUMNS =
  'id, tournament_id, cloudinary_id, url, caption, width, height, bytes, taken_at, camera_model, gps_lat, gps_lng, show_gps_public, created_at';

function slugParam(context: PagesContext): string {
  const raw = context.params?.slug;
  return typeof raw === 'string' ? raw.trim().toLowerCase() : '';
}

function serialize(row: PhotoRow, manager: boolean): Record<string, unknown> {
  const showGps = row.show_gps_public === 1;
  const includeGps = manager || showGps;
  const out: Record<string, unknown> = {
    id: row.id,
    url: row.url,
    caption: row.caption,
    width: row.width,
    height: row.height,
    bytes: row.bytes,
    takenAt: row.taken_at,
    showGpsPublic: showGps,
    createdAt: row.created_at,
  };
  if (manager) {
    out.cameraModel = row.camera_model;
  }
  if (includeGps && row.gps_lat !== null && row.gps_lng !== null) {
    out.gpsLat = row.gps_lat;
    out.gpsLng = row.gps_lng;
  }
  return out;
}

async function listPhotos(db: NonNullable<Env['DB']>, tournamentId: string, manager: boolean): Promise<PhotoRow[]> {
  // Public gallery queries always exclude test photos.
  const sql = manager
    ? `SELECT ${PHOTO_COLUMNS} FROM photos WHERE tournament_id = ? ORDER BY created_at DESC, id DESC LIMIT 500`
    : `SELECT ${PHOTO_COLUMNS} FROM photos WHERE tournament_id = ? AND is_test = 0 ORDER BY created_at DESC, id DESC LIMIT 500`;
  return queryAll<PhotoRow>(db, sql, [tournamentId]);
}

export async function handlePhotosGet(context: PagesContext, now = new Date()): Promise<Response> {
  const slug = slugParam(context);
  if (!isValidSlug(slug)) return badRequest();
  const db = context.env.DB;
  if (!db) return unavailable();
  try {
    const row = await loadPhotoTournament(db, slug);
    if (!row) return notFound();
    const manager = await canManagePhotos(context.env, context.request, row, now);
    if (!manager) {
      if (row.is_private_test === 1) {
        const allowed = await canViewPrivateTest(context.env, context.request, row, context.request.headers.get(TEST_KEY_HEADER), now);
        if (!allowed) return notFound();
      } else if (row.is_test === 1) {
        return notFound();
      }
      if (row.is_private_test !== 1 && !PUBLIC_STATUSES.has(row.status)) {
        return notFound();
      }
    }
    const photos = await listPhotos(db, row.id, manager);
    return jsonResponse(
      {
        slug: row.slug,
        title: row.title,
        canManage: manager,
        cloudinaryConfigured: cloudinaryConfig(context.env) !== null,
        photos: photos.map((photo) => serialize(photo, manager)),
      },
      200,
    );
  } catch {
    return unavailable();
  }
}

/** True when the request carries any valid admin, account, or tournament-scoped organizer session. */
async function hasAnyManagementSession(env: Env, request: Request, now: Date): Promise<boolean> {
  if (await readSignedInEmail(env, request, now)) {
    return true;
  }
  const session = await requireOrganizerSession(env, request, now);
  return !(session instanceof Response);
}

type ManagedTarget = { row: PhotoTournamentRow } | Response;

async function requireManager(context: PagesContext, now: Date, action: string, limit: number): Promise<ManagedTarget> {
  const originError = requireSameOrigin(context.request);
  if (originError) return originError;
  const db = context.env.DB;
  if (!db) return unavailable();
  const slug = slugParam(context);
  if (!isValidSlug(slug)) return badRequest();
  const limited = await enforceRateLimit(context.env, context.request, action, limit, 600, nowSeconds(now));
  if (limited) return limited;
  // Anonymous callers get 401 before any tournament lookup, so unknown, public, and private-test
  // slugs are indistinguishable without a session (no 404-vs-401 oracle, same as PR #31).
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

export async function handlePhotoSign(context: PagesContext, now = new Date()): Promise<Response> {
  const target = await requireManager(context, now, 'photo-sign', 60);
  if (target instanceof Response) return target;
  const config = cloudinaryConfig(context.env);
  if (!config) {
    return jsonResponse({ error: 'cloudinary_not_configured' }, 503);
  }
  const signed = await createSignedUpload(config, target.row.id, nowSeconds(now));
  return jsonResponse(signed, 200);
}

function positiveInt(value: unknown, max: number): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= max ? value : null;
}

export async function handlePhotoCreate(context: PagesContext, now = new Date()): Promise<Response> {
  const target = await requireManager(context, now, 'photo-create', 60);
  if (target instanceof Response) return target;
  const config = cloudinaryConfig(context.env);
  if (!config) {
    return jsonResponse({ error: 'cloudinary_not_configured' }, 503);
  }
  const body = await readJsonObject(context.request);
  if (!body) return badRequest();
  const publicId = body.publicId;
  if (!isPhotoPublicId(publicId)) return badRequest();
  const checked = validateCloudinaryPhotoUrl(body.url, config.cloudName, target.row.id, publicId);
  if (!checked) {
    return jsonResponse({ error: 'invalid_photo_url' }, 400);
  }
  if (body.mimeType !== undefined && body.mimeType !== 'image/webp') {
    return jsonResponse({ error: 'unsupported_type' }, 400);
  }
  const width = positiveInt(body.width, MAX_PHOTO_EDGE);
  const height = positiveInt(body.height, MAX_PHOTO_EDGE);
  const bytes = positiveInt(body.bytes, MAX_PHOTO_BYTES);
  if (!width || !height || !bytes) {
    return jsonResponse({ error: 'invalid_photo_metadata' }, 400);
  }
  const caption = sanitizeCaption(body.caption);
  if (!caption.ok) return badRequest();
  const gps = sanitizeGps(body.gpsLat, body.gpsLng);
  const db = context.env.DB!;
  const duplicate = await queryFirst<{ id: string }>(db, 'SELECT id FROM photos WHERE cloudinary_id = ?', [checked.cloudinaryId]);
  if (duplicate) {
    return jsonResponse({ error: 'photo_exists' }, 409);
  }
  const id = crypto.randomUUID();
  try {
    await execute(
      db,
      `INSERT INTO photos (id, tournament_id, cloudinary_id, url, caption, width, height, bytes, mime_type,
                           taken_at, camera_model, gps_lat, gps_lng, show_gps_public, is_test, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'image/webp', ?, ?, ?, ?, 0, ?, ?)`,
      [
        id,
        target.row.id,
        checked.cloudinaryId,
        checked.url,
        caption.caption,
        width,
        height,
        bytes,
        sanitizeTakenAt(body.takenAt),
        sanitizeCamera(body.cameraModel),
        gps?.lat ?? null,
        gps?.lng ?? null,
        target.row.is_test === 1 ? 1 : 0,
        nowIso(now),
      ],
    );
  } catch {
    return unavailable();
  }
  const stored = await queryFirst<PhotoRow>(db, `SELECT ${PHOTO_COLUMNS} FROM photos WHERE id = ? AND tournament_id = ?`, [id, target.row.id]);
  return jsonResponse({ ok: true, photo: stored ? serialize(stored, true) : null }, 201);
}

async function loadOwnedPhoto(context: PagesContext, row: PhotoTournamentRow): Promise<PhotoRow | Response> {
  const id = context.params?.id;
  if (!isValidId(id)) return badRequest();
  const photo = await queryFirst<PhotoRow>(
    context.env.DB!,
    `SELECT ${PHOTO_COLUMNS} FROM photos WHERE id = ? AND tournament_id = ?`,
    [id, row.id],
  );
  return photo ?? notFound();
}

export async function handlePhotoPatch(context: PagesContext, now = new Date()): Promise<Response> {
  const target = await requireManager(context, now, 'photo-update', 120);
  if (target instanceof Response) return target;
  const photo = await loadOwnedPhoto(context, target.row);
  if (photo instanceof Response) return photo;
  const body = await readJsonObject(context.request);
  if (!body) return badRequest();
  let showGps = photo.show_gps_public;
  if ('showGpsPublic' in body) {
    const v = body.showGpsPublic;
    if (v === true || v === 1) showGps = 1;
    else if (v === false || v === 0) showGps = 0;
    else return badRequest();
  }
  let caption = photo.caption;
  if ('caption' in body) {
    const c = sanitizeCaption(body.caption);
    if (!c.ok) return badRequest();
    caption = c.caption;
  }
  if (!('showGpsPublic' in body) && !('caption' in body)) return badRequest();
  await executeChanges(
    context.env.DB!,
    'UPDATE photos SET show_gps_public = ?, caption = ? WHERE id = ? AND tournament_id = ?',
    [showGps, caption, photo.id, target.row.id],
  );
  const stored = await queryFirst<PhotoRow>(context.env.DB!, `SELECT ${PHOTO_COLUMNS} FROM photos WHERE id = ?`, [photo.id]);
  return jsonResponse({ ok: true, photo: stored ? serialize(stored, true) : null }, 200);
}

export async function handlePhotoDelete(context: PagesContext, now = new Date()): Promise<Response> {
  const target = await requireManager(context, now, 'photo-delete', 120);
  if (target instanceof Response) return target;
  const photo = await loadOwnedPhoto(context, target.row);
  if (photo instanceof Response) return photo;
  const config = cloudinaryConfig(context.env);
  if (config) {
    const destroyed = await destroyCloudinaryAsset(config, photo.cloudinary_id, nowSeconds(now));
    if (!destroyed) {
      return jsonResponse({ error: 'cloudinary_delete_failed' }, 502);
    }
  }
  const changes = await executeChanges(
    context.env.DB!,
    'DELETE FROM photos WHERE id = ? AND tournament_id = ?',
    [photo.id, target.row.id],
  );
  if (changes !== 1) return notFound();
  return jsonResponse({ ok: true, deleted: photo.id, cloudinaryDeleted: config !== null }, 200);
}

