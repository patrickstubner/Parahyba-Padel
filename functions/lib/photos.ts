import { isSuperAdminSession } from './adminAuth.ts';
import { requireOrganizerSession } from './organizers.ts';
import { isCreator, readScopedOrganizerTournamentId, readSignedInEmail } from './privateTest.ts';
import { queryFirst } from './d1.ts';
import type { D1Database, Env } from '../types.ts';

export interface CloudinaryConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
}

export interface PhotoEnv extends Env {
  CLOUDINARY_CLOUD_NAME?: string;
  CLOUDINARY_API_KEY?: string;
  CLOUDINARY_API_SECRET?: string;
}

const CLOUD_NAME_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

export function cloudinaryConfig(env: Env): CloudinaryConfig | null {
  const e = env as PhotoEnv;
  const cloudName = (e.CLOUDINARY_CLOUD_NAME ?? '').trim();
  const apiKey = (e.CLOUDINARY_API_KEY ?? '').trim();
  const apiSecret = (e.CLOUDINARY_API_SECRET ?? '').trim();
  if (!CLOUD_NAME_PATTERN.test(cloudName) || !apiKey || !apiSecret) {
    return null;
  }
  return { cloudName, apiKey, apiSecret };
}

export const PHOTO_FOLDER_ROOT = 'parahyba-padel';
export const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
export const MAX_PHOTO_EDGE = 4096;
export const MAX_CAPTION_LENGTH = 140;
const PUBLIC_ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;

export function photoFolder(tournamentId: string): string {
  return `${PHOTO_FOLDER_ROOT}/${tournamentId}`;
}

export function newPhotoPublicId(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function isPhotoPublicId(value: unknown): value is string {
  return typeof value === 'string' && PUBLIC_ID_PATTERN.test(value);
}

async function sha1Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Cloudinary signature: SHA-1 of sorted "k=v" pairs joined by "&", followed by the API secret. */
export async function signCloudinaryParams(params: Record<string, string | number>, apiSecret: string): Promise<string> {
  const toSign = Object.keys(params)
    .sort()
    .map((key) => `${key}=${String(params[key])}`)
    .join('&');
  return sha1Hex(toSign + apiSecret);
}

export interface SignedUpload {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  folder: string;
  publicId: string;
  allowedFormats: 'webp';
  signature: string;
  uploadUrl: string;
}

export async function createSignedUpload(
  config: CloudinaryConfig,
  tournamentId: string,
  nowSeconds: number,
): Promise<SignedUpload> {
  const folder = photoFolder(tournamentId);
  const publicId = newPhotoPublicId();
  const params = { allowed_formats: 'webp', folder, public_id: publicId, timestamp: nowSeconds };
  const signature = await signCloudinaryParams(params, config.apiSecret);
  return {
    cloudName: config.cloudName,
    apiKey: config.apiKey,
    timestamp: nowSeconds,
    folder,
    publicId,
    allowedFormats: 'webp',
    signature,
    uploadUrl: `https://api.cloudinary.com/v1_1/${config.cloudName}/image/upload`,
  };
}

export interface ValidatedPhotoUrl {
  url: string;
  cloudinaryId: string;
}

/**
 * Accepts only delivery URLs of this Cloudinary cloud for the given tournament folder and public id:
 * https://res.cloudinary.com/<cloudName>/image/upload/v<digits>/<folder>/<publicId>.webp
 */
export function validateCloudinaryPhotoUrl(
  raw: unknown,
  cloudName: string,
  tournamentId: string,
  publicId: string,
): ValidatedPhotoUrl | null {
  if (typeof raw !== 'string' || raw.length > 512 || !isPhotoPublicId(publicId) || !CLOUD_NAME_PATTERN.test(cloudName)) {
    return null;
  }
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return null;
  }
  if (
    parsed.protocol !== 'https:' ||
    parsed.hostname !== 'res.cloudinary.com' ||
    parsed.port !== '' ||
    parsed.username ||
    parsed.password ||
    parsed.search ||
    parsed.hash
  ) {
    return null;
  }
  const expected = new RegExp(
    `^/${cloudName}/image/upload/(?:v\\d{1,20}/)?${PHOTO_FOLDER_ROOT}/${escapeRegExp(tournamentId)}/${publicId}\\.webp$`,
  );
  if (!expected.test(parsed.pathname) || parsed.pathname.includes('..')) {
    return null;
  }
  return {
    url: `https://res.cloudinary.com${parsed.pathname}`,
    cloudinaryId: `${photoFolder(tournamentId)}/${publicId}`,
  };
}

function escapeRegExp(value: string): string {
  return value.replace(/[^A-Za-z0-9_-]/g, (ch) => `\\${ch}`);
}

function stripControlChars(value: string): string {
  let out = '';
  for (const ch of value) {
    const code = ch.charCodeAt(0);
    out += code < 0x20 || code === 0x7f ? ' ' : ch;
  }
  return out;
}

export function sanitizeCaption(value: unknown): { ok: true; caption: string | null } | { ok: false } {
  if (value === null || value === undefined) return { ok: true, caption: null };
  if (typeof value !== 'string') return { ok: false };
  const cleaned = stripControlChars(value).replace(/\s+/g, ' ').trim();
  if (cleaned.length > MAX_CAPTION_LENGTH) return { ok: false };
  return { ok: true, caption: cleaned ? cleaned : null };
}

export function sanitizeTakenAt(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})$/.exec(value);
  if (!m) return null;
  const [y = 0, mo = 0, d = 0, h = 0, mi = 0, s = 0] = m.slice(1).map(Number);
  if (y < 1990 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || s > 60) return null;
  return value;
}

export function sanitizeCamera(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const cleaned = stripControlChars(value).trim().slice(0, 120);
  return cleaned ? cleaned : null;
}

export function sanitizeGps(lat: unknown, lng: unknown): { lat: number; lng: number } | null {
  if (typeof lat !== 'number' || typeof lng !== 'number') return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  if (lat === 0 && lng === 0) return null;
  return { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6 };
}

export interface PhotoTournamentRow {
  id: string;
  slug: string;
  title: string;
  status: string;
  is_test: number;
  is_private_test: number;
  created_by_email: string | null;
  created_by_organizer_id: string | null;
  private_view_key: string | null;
}

export async function loadPhotoTournament(db: D1Database, slug: string): Promise<PhotoTournamentRow | null> {
  return queryFirst<PhotoTournamentRow>(
    db,
    `SELECT id, slug, title, status, is_test, is_private_test, created_by_email, created_by_organizer_id, private_view_key
     FROM tournaments WHERE slug = ?`,
    [slug],
  );
}

/** Organizer/admin management rights for a tournament's photos. */
export async function canManagePhotos(env: Env, request: Request, row: PhotoTournamentRow, now = new Date()): Promise<boolean> {
  if (row.is_private_test === 1) {
    const email = await readSignedInEmail(env, request, now);
    if (isCreator(row, email)) return true;
    const scoped = await readScopedOrganizerTournamentId(env, request, now);
    return scoped !== null && scoped === row.id;
  }
  if (await isSuperAdminSession(env, request, now)) {
    return true;
  }
  if (row.is_test === 1) {
    return false;
  }
  const session = await requireOrganizerSession(env, request, now);
  if (session instanceof Response) {
    return false;
  }
  if (session.tournament.id === row.id) {
    return true;
  }
  if (session.organizer.role !== 'owner') {
    return false;
  }
  return row.created_by_organizer_id !== null && row.created_by_organizer_id === session.organizer.id;
}

async function cloudinaryAuthHeader(config: CloudinaryConfig): Promise<string> {
  return 'Basic ' + btoa(`${config.apiKey}:${config.apiSecret}`);
}

/** Deletes a Cloudinary asset server-side. Returns true when the asset is gone (deleted or already missing). */
export async function destroyCloudinaryAsset(
  config: CloudinaryConfig,
  cloudinaryId: string,
  nowSeconds: number,
  fetchImpl: typeof fetch = fetch,
): Promise<boolean> {
  const signature = await signCloudinaryParams({ public_id: cloudinaryId, timestamp: nowSeconds }, config.apiSecret);
  const body = new URLSearchParams({
    public_id: cloudinaryId,
    timestamp: String(nowSeconds),
    api_key: config.apiKey,
    signature,
  });
  try {
    const response = await fetchImpl(`https://api.cloudinary.com/v1_1/${config.cloudName}/image/destroy`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return false;
    const json = (await response.json()) as { result?: unknown };
    return json.result === 'ok' || json.result === 'not found';
  } catch {
    return false;
  }
}

export { cloudinaryAuthHeader };
