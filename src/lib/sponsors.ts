import { validateLivestreamUrl } from '../../functions/lib/validation.ts';
import { isValidId } from '../../functions/lib/validation.ts';

export const MAX_SPONSOR_NAME_LENGTH = 60;
export const MAX_SPONSOR_TAGLINE_LENGTH = 90;
export const MAX_SPONSOR_LINK_LENGTH = 512;
export const MAX_PUBLIC_SPONSORS = 24;

export interface PublicSponsor {
  id: string;
  name: string;
  url: string;
  tagline: string | null;
  linkUrl: string | null;
  width: number | null;
  height: number | null;
}

export interface ManagedSponsor extends PublicSponsor {
  scope: 'club' | 'tournament';
  tournamentId: string | null;
  bytes: number | null;
  sortOrder: number;
  defaultVisible: boolean;
  visibleForTournament?: boolean;
  createdAt: string;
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

/**
 * Re-validates an optional sponsor link before rendering an anchor or QR code.
 * Accepts only absolute https:// URLs with a host, without credentials or control characters.
 */
export function sponsorHref(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null;
  if (hasControlChar(raw)) return null;
  const trimmed = raw.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_SPONSOR_LINK_LENGTH) return null;
  const checked = validateLivestreamUrl(trimmed);
  return checked.ok ? checked.url : null;
}

/**
 * Validates that a sponsor logo URL is allowed by the app's strict CSP
 * (`img-src 'self' blob: https://res.cloudinary.com`) and never an arbitrary external host or data/svg URI.
 */
export function isSafeSponsorLogoUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > 512 || hasControlChar(raw)) {
    return false;
  }
  if (raw.startsWith('blob:')) {
    return true;
  }
  if (raw.startsWith('/') && !raw.startsWith('//')) {
    return !raw.includes('..');
  }
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return false;
  }
  return (
    parsed.protocol === 'https:' &&
    parsed.hostname === 'res.cloudinary.com' &&
    parsed.port === '' &&
    !parsed.username &&
    !parsed.password &&
    !parsed.pathname.includes('..') &&
    parsed.pathname.endsWith('.webp')
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function cleanPlainText(value: unknown, maxLength: number): string | null {
  if (typeof value !== 'string') return null;
  let out = '';
  for (const ch of value) {
    const code = ch.charCodeAt(0);
    out += code < 0x20 || code === 0x7f ? ' ' : ch;
  }
  const trimmed = out.replace(/\s+/g, ' ').trim();
  if (trimmed.length === 0) return null;
  return trimmed.slice(0, maxLength);
}

/** Parses and validates public sponsors received from GET /api/t/:slug. */
export function parsePublicSponsors(value: unknown): PublicSponsor[] {
  if (!Array.isArray(value)) return [];
  const out: PublicSponsor[] = [];
  for (const entry of value.slice(0, MAX_PUBLIC_SPONSORS)) {
    if (!isRecord(entry) || !isValidId(entry.id) || !isSafeSponsorLogoUrl(entry.url)) {
      continue;
    }
    const name = cleanPlainText(entry.name, MAX_SPONSOR_NAME_LENGTH);
    if (!name) continue;
    const tagline = cleanPlainText(entry.tagline, MAX_SPONSOR_TAGLINE_LENGTH);
    const linkUrl = sponsorHref(typeof entry.linkUrl === 'string' ? entry.linkUrl : null);
    const width = typeof entry.width === 'number' && Number.isInteger(entry.width) && entry.width > 0 ? entry.width : null;
    const height = typeof entry.height === 'number' && Number.isInteger(entry.height) && entry.height > 0 ? entry.height : null;
    out.push({ id: entry.id, name, url: entry.url, tagline, linkUrl, width, height });
  }
  return out;
}

/**
 * Pure visibility resolver matching the server SQL logic:
 * tournament-specific sponsors first (by sortOrder), then club sponsors (by sortOrder),
 * applying per-tournament overrides (or defaultVisible when no override exists).
 */
export function resolveActiveSponsors(
  clubSponsors: readonly ManagedSponsor[],
  tournamentSponsors: readonly ManagedSponsor[],
  visibilityOverrides: Readonly<Record<string, boolean>> = {},
): PublicSponsor[] {
  const ordered = [
    ...[...tournamentSponsors].sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt)),
    ...[...clubSponsors].sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt)),
  ];
  const out: PublicSponsor[] = [];
  for (const item of ordered) {
    const visible = Object.hasOwn(visibilityOverrides, item.id)
      ? Boolean(visibilityOverrides[item.id])
      : typeof item.visibleForTournament === 'boolean'
        ? item.visibleForTournament
        : item.defaultVisible;
    if (!visible) continue;
    if (!isSafeSponsorLogoUrl(item.url)) continue;
    out.push({
      id: item.id,
      name: item.name,
      url: item.url,
      tagline: item.tagline,
      linkUrl: sponsorHref(item.linkUrl),
      width: item.width,
      height: item.height,
    });
  }
  return out;
}

export interface LocalSponsorPreviewState {
  clubSponsors: ManagedSponsor[];
  tournamentSponsorsBySlug: Record<string, ManagedSponsor[]>;
  visibilityBySlug: Record<string, Record<string, boolean>>;
}

export function emptyLocalSponsorPreviewState(): LocalSponsorPreviewState {
  return {
    clubSponsors: [],
    tournamentSponsorsBySlug: {},
    visibilityBySlug: {},
  };
}

/**
 * Generates a crisp WebP blob logo locally via HTML5 Canvas for fictional preview sponsors
 * (respects CSP `img-src 'self' blob: https://res.cloudinary.com` with zero external requests).
 */
export async function createPreviewSponsorBadgeBlob(
  label: string,
  accent: string,
  bg: string,
): Promise<{ url: string; width: number; height: number; bytes: number } | null> {
  if (typeof document === 'undefined') return null;
  const width = 420;
  const height = 160;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect?.(4, 4, width - 8, height - 8, 22);
  if (typeof ctx.roundRect !== 'function') {
    ctx.rect(4, 4, width - 8, height - 8);
  }
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = accent;
  ctx.stroke();

  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(46, height / 2, 18, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = "900 30px system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(label.slice(0, 22), 80, height / 2, width - 102);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob((b) => resolve(b), 'image/webp', 0.9));
  if (!blob) return null;
  return {
    url: URL.createObjectURL(blob),
    width,
    height,
    bytes: blob.size,
  };
}

/** Fictional example sponsors for in-browser preview before D1 migration 0011 is applied. */
export const FICTIONAL_PREVIEW_SPONSORS: ReadonlyArray<{
  id: string;
  name: string;
  tagline: string;
  linkUrl: string;
  accent: string;
  bg: string;
}> = [
  {
    id: 'preview-praia-norte',
    name: 'Praia Norte Sports',
    tagline: 'Raquetes & acessórios em João Pessoa',
    linkUrl: 'https://praianortesports.example',
    accent: '#D8F028',
    bg: '#082052',
  },
  {
    id: 'preview-acai-point',
    name: 'Acai Point JP',
    tagline: 'Energia gelada pós-jogo',
    linkUrl: 'https://acaipointjp.example',
    accent: '#FF9B1A',
    bg: '#1A1142',
  },
  {
    id: 'preview-quadra-azul',
    name: 'Quadra Azul Seguros',
    tagline: 'Proteção para atletas e clubes',
    linkUrl: 'https://quadraazul.example',
    accent: '#38BDF8',
    bg: '#062647',
  },
];
