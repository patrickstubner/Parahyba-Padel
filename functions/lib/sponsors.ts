import { queryAll } from './d1.ts';
import {
  PHOTO_FOLDER_ROOT,
  isPhotoPublicId,
  newPhotoPublicId,
  signCloudinaryParams,
  type CloudinaryConfig,
  type SignedUpload,
} from './photos.ts';
import { validateLivestreamUrl } from './validation.ts';
import type { D1Database } from '../types.ts';

export const SPONSOR_FOLDER_ROOT = `${PHOTO_FOLDER_ROOT}/sponsors`;
export const MAX_SPONSOR_LOGO_BYTES = 1 * 1024 * 1024;
export const MAX_SPONSOR_LOGO_EDGE = 800;
export const MAX_SPONSOR_NAME_LENGTH = 60;
export const MAX_SPONSOR_TAGLINE_LENGTH = 90;
export const MAX_SPONSOR_LINK_LENGTH = 512;
export const MAX_CLUB_SPONSORS = 24;
export const MAX_TOURNAMENT_SPONSORS = 12;

const CLOUD_NAME_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

export interface PublicSponsorPayload {
  id: string;
  name: string;
  url: string;
  tagline: string | null;
  linkUrl: string | null;
  width: number | null;
  height: number | null;
}

export interface SponsorDbRow {
  id: string;
  scope: 'club' | 'tournament';
  tournament_id: string | null;
  name: string;
  tagline: string | null;
  link_url: string | null;
  cloudinary_id: string;
  url: string;
  width: number | null;
  height: number | null;
  bytes: number | null;
  sort_order: number;
  default_visible: number;
  is_test: number;
  created_at: string;
}

export interface VisibilityRow {
  sponsor_id: string;
  visible: number;
}

export function sponsorFolder(scope: 'club' | 'tournament', tournamentId: string | null): string {
  return scope === 'club' ? `${SPONSOR_FOLDER_ROOT}/club` : `${SPONSOR_FOLDER_ROOT}/${tournamentId ?? 'unknown'}`;
}

export async function createSignedSponsorUpload(
  config: CloudinaryConfig,
  scope: 'club' | 'tournament',
  tournamentId: string | null,
  nowSeconds: number,
): Promise<SignedUpload> {
  const folder = sponsorFolder(scope, tournamentId);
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

function escapeRegExp(value: string): string {
  return value.replace(/[^A-Za-z0-9_-]/g, (ch) => `\\${ch}`);
}

export function validateCloudinarySponsorUrl(
  raw: unknown,
  cloudName: string,
  scope: 'club' | 'tournament',
  tournamentId: string | null,
  publicId: string,
): { url: string; cloudinaryId: string } | null {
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
  const folder = sponsorFolder(scope, tournamentId);
  const expected = new RegExp(
    `^/${cloudName}/image/upload/(?:v\\d{1,20}/)?${escapeRegExp(folder)}/${publicId}\\.webp$`,
  );
  if (!expected.test(parsed.pathname) || parsed.pathname.includes('..')) {
    return null;
  }
  return {
    url: `https://res.cloudinary.com${parsed.pathname}`,
    cloudinaryId: `${folder}/${publicId}`,
  };
}

function stripControlChars(value: string): string {
  let out = '';
  for (const ch of value) {
    const code = ch.charCodeAt(0);
    out += code < 0x20 || code === 0x7f ? ' ' : ch;
  }
  return out;
}

function hasControlChar(value: string): boolean {
  for (const ch of value) {
    const code = ch.charCodeAt(0);
    if (code < 0x20 || code === 0x7f) {
      return true;
    }
  }
  return false;
}

export function sanitizeSponsorName(value: unknown): { ok: true; name: string } | { ok: false } {
  if (typeof value !== 'string') return { ok: false };
  const cleaned = stripControlChars(value).replace(/\s+/g, ' ').trim();
  if (cleaned.length < 1 || cleaned.length > MAX_SPONSOR_NAME_LENGTH) return { ok: false };
  return { ok: true, name: cleaned };
}

export function sanitizeSponsorTagline(value: unknown): { ok: true; tagline: string | null } | { ok: false } {
  if (value === null || value === undefined) return { ok: true, tagline: null };
  if (typeof value !== 'string') return { ok: false };
  const cleaned = stripControlChars(value).replace(/\s+/g, ' ').trim();
  if (cleaned.length > MAX_SPONSOR_TAGLINE_LENGTH) return { ok: false };
  return { ok: true, tagline: cleaned.length > 0 ? cleaned : null };
}

export function validateSponsorLink(value: unknown): { ok: true; url: string | null } | { ok: false } {
  if (value === null || value === undefined) return { ok: true, url: null };
  if (typeof value !== 'string') return { ok: false };
  if (hasControlChar(value)) return { ok: false };
  const trimmed = value.trim();
  if (trimmed.length === 0) return { ok: true, url: null };
  if (trimmed.length > MAX_SPONSOR_LINK_LENGTH) return { ok: false };
  const checked = validateLivestreamUrl(trimmed);
  if (!checked.ok) return { ok: false };
  return { ok: true, url: checked.url };
}

export function isMissingSponsorsTableError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? '');
  return /no such table:\s*(?:sponsors|tournament_sponsor_visibility)/i.test(message);
}

/**
 * Resolves the active public sponsors for a tournament, merging club sponsors + tournament-specific
 * sponsors with per-tournament visibility overrides. Returns only public fields.
 * Gracefully returns [] if migration 0011_sponsors.sql has not been applied yet.
 */
export async function loadActivePublicSponsors(
  db: D1Database,
  tournamentId: string,
  includeTestRows: boolean,
): Promise<PublicSponsorPayload[]> {
  try {
    const testClause = includeTestRows ? '' : 'AND s.is_test = 0';
    const [rows, overrides] = await Promise.all([
      queryAll<SponsorDbRow>(
        db,
        `SELECT id, scope, tournament_id, name, tagline, link_url, cloudinary_id, url, width, height, bytes, sort_order, default_visible, is_test, created_at
         FROM sponsors s
         WHERE ((s.scope = 'club' AND s.tournament_id IS NULL) OR (s.scope = 'tournament' AND s.tournament_id = ?))
           ${testClause}
         ORDER BY CASE WHEN s.scope = 'tournament' THEN 0 ELSE 1 END ASC, s.sort_order ASC, s.created_at ASC, s.id ASC`,
        [tournamentId],
      ),
      queryAll<VisibilityRow>(
        db,
        'SELECT sponsor_id, visible FROM tournament_sponsor_visibility WHERE tournament_id = ?',
        [tournamentId],
      ),
    ]);
    const overrideMap = new Map(overrides.map((entry) => [entry.sponsor_id, entry.visible === 1]));
    const active: PublicSponsorPayload[] = [];
    for (const row of rows) {
      const visible = overrideMap.has(row.id) ? overrideMap.get(row.id)! : row.default_visible === 1;
      if (!visible) continue;
      const checkedLink = validateSponsorLink(row.link_url);
      active.push({
        id: row.id,
        name: row.name,
        url: row.url,
        tagline: row.tagline,
        linkUrl: checkedLink.ok ? checkedLink.url : null,
        width: row.width,
        height: row.height,
      });
    }
    return active;
  } catch (error) {
    if (isMissingSponsorsTableError(error)) {
      return [];
    }
    throw error;
  }
}

/** Short deterministic FNV-1a hex fingerprint of active public sponsors so club sponsor edits bust ETags. */
export function sponsorEtagFingerprint(sponsors: readonly PublicSponsorPayload[]): string {
  if (sponsors.length === 0) {
    return '';
  }
  const input = JSON.stringify(sponsors);
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}
