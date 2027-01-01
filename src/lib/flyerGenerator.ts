import { languageOption, type Locale } from '../i18n.ts';
import { drawTemplateFlyer } from './flyerTemplates.ts';

/** Flyer canvas size: 9:16 story/status format. */
export const FLYER_WIDTH = 1080;
export const FLYER_HEIGHT = 1920;

/** Longest accepted info/registration link (QR versions up to 20 hold about 660 bytes). */
export const MAX_FLYER_LINK_LENGTH = 600;
/** Longest accepted custom flyer note text (multi-line plain text). */
export const MAX_FLYER_NOTE_LENGTH = 240;

export const FLYER_COLORS = {
  bgTop: '#040E2B',
  bgMid: '#071947',
  bgBottom: '#0B2563',
  navy: '#051338',
  panel: '#0A1F56',
  orange: '#F78812',
  orangeBright: '#FF9B1A',
  lime: '#D8F028',
  white: '#FFFFFF',
  secondary: '#C9D8F5',
} as const;

const FONT_STACK = "system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";

/** Selectable flyer templates (allowlist). */
export const FLYER_TEMPLATE_IDS = ['classic', 'angled', 'court', 'coastal', 'arena3d', 'grandslam', 'palmcourt'] as const;

export type FlyerTemplateId = (typeof FLYER_TEMPLATE_IDS)[number];

export const DEFAULT_FLYER_TEMPLATE: FlyerTemplateId = 'classic';

/** localStorage key for the organizer's last chosen flyer template. */
export const FLYER_TEMPLATE_STORAGE_KEY = 'parahyba-padel.flyer-template';

const FLYER_TEMPLATE_SET: ReadonlySet<string> = new Set(FLYER_TEMPLATE_IDS);

export function isFlyerTemplateId(value: unknown): value is FlyerTemplateId {
  return typeof value === 'string' && FLYER_TEMPLATE_SET.has(value);
}

/** Returns the template id when it is allowlisted, otherwise 'classic'. */
export function sanitizeFlyerTemplate(value: unknown): FlyerTemplateId {
  return isFlyerTemplateId(value) ? value : DEFAULT_FLYER_TEMPLATE;
}

/** Reads the saved template from localStorage; invalid or unavailable storage falls back to 'classic'. */
export function loadSavedFlyerTemplate(): FlyerTemplateId {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return DEFAULT_FLYER_TEMPLATE;
    }
    return sanitizeFlyerTemplate(window.localStorage.getItem(FLYER_TEMPLATE_STORAGE_KEY));
  } catch {
    return DEFAULT_FLYER_TEMPLATE;
  }
}

/** Saves an allowlisted template id; storage errors (private mode, quota) are ignored. */
export function saveFlyerTemplate(template: FlyerTemplateId): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage || !isFlyerTemplateId(template)) {
      return;
    }
    window.localStorage.setItem(FLYER_TEMPLATE_STORAGE_KEY, template);
  } catch {
    // Ignore storage failures; the selection still applies for this session.
  }
}

function hasControlOrSpace(value: string): boolean {
  for (const ch of value) {
    const code = ch.codePointAt(0) ?? 0;
    if (code <= 0x1f || code === 0x7f || /\s/.test(ch)) {
      return true;
    }
  }
  return false;
}

export type FlyerLinkResult =
  | { status: 'empty' }
  | { status: 'valid'; url: string; display: string }
  | { status: 'invalid' };

/**
 * Accepts only absolute http:// or https:// links with a host and without credentials.
 * Rejects javascript:, data:, blob:, file: and every other scheme, plus control characters.
 */
export function validateFlyerLink(value: unknown): FlyerLinkResult {
  if (typeof value !== 'string') {
    return { status: 'invalid' };
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return { status: 'empty' };
  }
  if (trimmed.length > MAX_FLYER_LINK_LENGTH || hasControlOrSpace(trimmed)) {
    return { status: 'invalid' };
  }
  if (!/^https?:\/\//i.test(trimmed)) {
    return { status: 'invalid' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { status: 'invalid' };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { status: 'invalid' };
  }
  if (!parsed.hostname || parsed.username || parsed.password) {
    return { status: 'invalid' };
  }
  const url = parsed.toString();
  if (url.length > MAX_FLYER_LINK_LENGTH + 50) {
    return { status: 'invalid' };
  }
  return { status: 'valid', url, display: flyerDisplayUrl(parsed) };
}

/** Short, readable form of a link for printing under the QR code. */
export function flyerDisplayUrl(parsed: URL): string {
  const host = parsed.host.replace(/^www\./i, '');
  let path = parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/$/, '');
  try {
    path = decodeURI(path);
  } catch {
    // Keep the encoded path when it is not valid percent-encoding.
  }
  const query = parsed.search && parsed.search.length <= 24 ? parsed.search : '';
  return host + path + query;
}

/** Download file name: parahyba-padel-<slug>-flyer.png. */
export function flyerFileName(title: string): string {
  const slug = title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '');
  return `parahyba-padel-${slug || 'tournament'}-flyer.png`;
}

function parseIsoDate(iso: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day, 12));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return null;
  }
  return date;
}

function parseTime(value: string): { hour: number; minute: number } | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) {
    return null;
  }
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) {
    return null;
  }
  return { hour, minute };
}

/** Localized long date with weekday, e.g. "sábado, 10 de janeiro de 2027". Empty when missing/invalid. */
export function formatFlyerDate(iso: string, locale: Locale): string {
  const date = parseIsoDate(iso);
  if (!date) {
    return '';
  }
  const intlLocale = languageOption(locale).intlLocale;
  try {
    return new Intl.DateTimeFormat(intlLocale, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(date);
  } catch {
    return iso;
  }
}

/** Compact localized date, e.g. "Sat, 16 Jan". Empty when missing/invalid. */
export function formatShortScheduleDate(iso: string, locale: Locale): string {
  const date = parseIsoDate(iso);
  if (!date) {
    return '';
  }
  const intlLocale = languageOption(locale).intlLocale;
  try {
    return new Intl.DateTimeFormat(intlLocale, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    }).format(date);
  } catch {
    return iso;
  }
}

/** Localized multi-day date range (e.g. "16 – 18 Jan 2027"), or single-day formatFlyerDate when < 2 days. */
export function formatFlyerMultiDayDate(
  eventDate: string,
  scheduleDays: ReadonlyArray<{ date: string }> | null | undefined,
  locale: Locale,
): string {
  const validDates = [
    ...(parseIsoDate(eventDate) ? [eventDate.trim()] : []),
    ...(Array.isArray(scheduleDays)
      ? scheduleDays.map((day) => day.date.trim()).filter((iso) => parseIsoDate(iso) !== null)
      : []),
  ].sort();
  if (validDates.length === 0) {
    return '';
  }
  const firstIso = validDates[0]!;
  const lastIso = validDates[validDates.length - 1]!;
  if (firstIso === lastIso) {
    return formatFlyerDate(firstIso, locale);
  }
  const first = parseIsoDate(firstIso)!;
  const last = parseIsoDate(lastIso)!;
  const intlLocale = languageOption(locale).intlLocale;
  try {
    const formatter = new Intl.DateTimeFormat(intlLocale, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    });
    if (typeof formatter.formatRange === 'function') {
      return formatter.formatRange(first, last);
    }
    return `${formatter.format(first)} – ${formatter.format(last)}`;
  } catch {
    return `${firstIso} – ${lastIso}`;
  }
}

/** Localized start time (optionally with end time). Empty when the start time is missing/invalid. */
export function formatFlyerTime(start: string, end: string, locale: Locale): string {
  const from = parseTime(start);
  if (!from) {
    return '';
  }
  const intlLocale = languageOption(locale).intlLocale;
  const format = (time: { hour: number; minute: number }): string => {
    const date = new Date(Date.UTC(2026, 0, 1, time.hour, time.minute));
    try {
      return new Intl.DateTimeFormat(intlLocale, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(date);
    } catch {
      return `${String(time.hour).padStart(2, '0')}:${String(time.minute).padStart(2, '0')}`;
    }
  };
  const to = parseTime(end);
  return to ? `${format(from)} – ${format(to)}` : format(from);
}

export interface FlyerTextMeasurer {
  measure(text: string, font: string): number;
}

export function flyerFont(weight: number, size: number, italic = false): string {
  return `${italic ? 'italic ' : ''}${weight} ${Math.round(size)}px ${FONT_STACK}`;
}

/** Greedy word wrap; overlong single words are split by character. */
export function wrapFlyerText(text: string, font: string, maxWidth: number, measurer: FlyerTextMeasurer): string[] {
  const words = text.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  const lines: string[] = [];
  let current = '';
  const pushWord = (word: string) => {
    const candidate = current ? `${current} ${word}` : word;
    if (measurer.measure(candidate, font) <= maxWidth) {
      current = candidate;
      return;
    }
    if (current) {
      lines.push(current);
      current = '';
    }
    if (measurer.measure(word, font) <= maxWidth) {
      current = word;
      return;
    }
    let chunk = '';
    for (const ch of Array.from(word)) {
      if (chunk && measurer.measure(chunk + ch, font) > maxWidth) {
        lines.push(chunk);
        chunk = ch;
      } else {
        chunk += ch;
      }
    }
    current = chunk;
  };
  for (const word of words) {
    pushWord(word);
  }
  if (current) {
    lines.push(current);
  }
  return lines;
}

export interface FlyerTitleLayout {
  lines: string[];
  fontSize: number;
  lineHeight: number;
}

/** Picks the largest title size (96..44 px) that fits into at most 3 lines. */
export function layoutFlyerTitle(title: string, maxWidth: number, measurer: FlyerTextMeasurer): FlyerTitleLayout {
  const sizes = [96, 88, 80, 72, 66, 60, 54, 48, 44];
  let fallback: FlyerTitleLayout | null = null;
  for (const fontSize of sizes) {
    const font = flyerFont(900, fontSize);
    const lines = wrapFlyerText(title, font, maxWidth, measurer);
    const layout = { lines, fontSize, lineHeight: Math.round(fontSize * 1.1) };
    if (lines.length <= 3) {
      return layout;
    }
    fallback = layout;
  }
  const layout = fallback ?? { lines: [], fontSize: 44, lineHeight: 48 };
  if (layout.lines.length > 4) {
    const kept = layout.lines.slice(0, 4);
    kept[3] = (kept[3] ?? '').replace(/\s*\S?$/, '') + '…';
    return { ...layout, lines: kept };
  }
  return layout;
}

export interface FlyerChip {
  label: string;
  width: number;
  /** Index of the source group label, or -1 for the "+N" overflow chip. */
  index: number;
}

export interface FlyerChipRow {
  chips: FlyerChip[];
  width: number;
}

export interface FlyerChipLayout {
  rows: FlyerChipRow[];
  fontSize: number;
  chipHeight: number;
  gap: number;
  hidden: number;
}

/** Lays out group chips in centered rows, shrinking the font and finally summarizing overflow as "+N". */
export function layoutFlyerChips(
  labels: string[],
  maxWidth: number,
  maxRows: number,
  measurer: FlyerTextMeasurer,
  moreLabel: (count: number) => string = (count) => `+${count}`,
): FlyerChipLayout {
  const clean = labels.map((label) => label.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const sizes = [46, 42, 38, 34, 30];
  const buildIndexed = (fontSize: number, items: Array<{ label: string; index: number }>): FlyerChipRow[] => {
    const font = flyerFont(800, fontSize);
    const padX = Math.round(fontSize * 0.85);
    const gap = Math.round(fontSize * 0.45);
    const rows: FlyerChipRow[] = [];
    let row: FlyerChipRow = { chips: [], width: 0 };
    for (const item of items) {
      const label = item.label;
      let text = label;
      let width = Math.ceil(measurer.measure(text, font)) + padX * 2;
      while (width > maxWidth && text.length > 1) {
        text = text.slice(0, -2).trimEnd() + '…';
        width = Math.ceil(measurer.measure(text, font)) + padX * 2;
      }
      const needed = row.chips.length === 0 ? width : row.width + gap + width;
      if (needed > maxWidth && row.chips.length > 0) {
        rows.push(row);
        row = { chips: [{ label: text, width, index: item.index }], width };
      } else {
        row.chips.push({ label: text, width, index: item.index });
        row.width = needed;
      }
    }
    if (row.chips.length > 0) {
      rows.push(row);
    }
    return rows;
  };
  const indexed = clean.map((label, index) => ({ label, index }));
  const build = (fontSize: number, visible: number, hidden: number): FlyerChipRow[] =>
    buildIndexed(fontSize, hidden > 0 ? [...indexed.slice(0, visible), { label: moreLabel(hidden), index: -1 }] : indexed);
  for (const fontSize of sizes) {
    const rows = build(fontSize, clean.length, 0);
    if (rows.length <= maxRows) {
      return { rows, fontSize, chipHeight: Math.round(fontSize * 1.9), gap: Math.round(fontSize * 0.45), hidden: 0 };
    }
  }
  const fontSize = sizes[sizes.length - 1] ?? 30;
  for (let visible = clean.length - 1; visible >= 0; visible--) {
    const hidden = clean.length - visible;
    const rows = build(fontSize, visible, hidden);
    if (rows.length <= maxRows) {
      return { rows, fontSize, chipHeight: Math.round(fontSize * 1.9), gap: Math.round(fontSize * 0.45), hidden };
    }
  }
  return { rows: [], fontSize, chipHeight: Math.round(fontSize * 1.9), gap: 14, hidden: clean.length };
}

/**
 * Cleans optional multi-line custom flyer text: strips control characters other than newlines,
 * normalizes horizontal spaces per line while preserving intentional line breaks, and enforces
 * MAX_FLYER_NOTE_LENGTH.
 */
export function sanitizeFlyerNote(value: unknown): string {
  if (typeof value !== 'string') {
    return '';
  }
  const normalized = value.replace(/\r\n?/g, '\n');
  let cleaned = '';
  for (const ch of normalized) {
    const code = ch.codePointAt(0) ?? 0;
    if (ch === '\n') {
      cleaned += '\n';
    } else if (code >= 0x20 && code !== 0x7f) {
      cleaned += ch;
    } else if (ch === '\t') {
      cleaned += ' ';
    }
  }
  const lines = cleaned
    .split('\n')
    .map((line) => line.replace(/[ \u00a0]+/g, ' ').trim());
  while (lines.length > 0 && lines[0] === '') {
    lines.shift();
  }
  while (lines.length > 0 && lines[lines.length - 1] === '') {
    lines.pop();
  }
  const collapsed: string[] = [];
  for (const line of lines) {
    if (line === '' && collapsed[collapsed.length - 1] === '') {
      continue;
    }
    collapsed.push(line);
  }
  return collapsed.join('\n').slice(0, MAX_FLYER_NOTE_LENGTH).trim();
}

export interface FlyerContent {
  title: string;
  dateText: string;
  timeText: string;
  formatText: string;
  groups: string[];
  /** Optional palette id per group (same order as `groups`); missing entries use the default chip style. */
  groupColors?: Array<string | undefined>;
  groupsHeading: string;
  link: { url: string; display: string } | null;
  scanHint: string;
  footer: string;
  brand: string;
  /** Optional short subtitle under the title (not collected by setup yet). */
  subtitle?: string;
  /** Optional venue / location (not collected by setup yet). */
  venue?: string;
  /** Optional multi-line custom note printed on the flyer in the active template's design. */
  note?: string;
  /** Optional localized labels for structured info grids (court template). */
  labels?: { date?: string; time?: string; format?: string; venue?: string };
  /** Optional active sponsors shown in the bottom "Patrocínio / Apoio" row. */
  sponsors?: Array<{ name: string; url: string }>;
  /** Localized heading for the sponsor row (e.g. "Patrocínio / Apoio"). */
  sponsorsHeading?: string;
}

export interface FlyerLogo {
  width: number;
  height: number;
}

export type FlyerCtx = CanvasRenderingContext2D;
type Ctx = FlyerCtx;

export function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.arcTo(x + w, y, x + w, y + radius, radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.arcTo(x + w, y + h, x + w - radius, y + h, radius);
  ctx.lineTo(x + radius, y + h);
  ctx.arcTo(x, y + h, x, y + h - radius, radius);
  ctx.lineTo(x, y + radius);
  ctx.arcTo(x, y, x + radius, y, radius);
  ctx.closePath();
}

/** Background color of the club emblem PNG (public/icons/icon-512.png). */
export const LOGO_BACKDROP = '#041038';

/**
 * Draws the club emblem clipped to a circle filled with the emblem's own backdrop color,
 * so the square PNG edge is never visible. Falls back to a simple emblem when the logo is missing.
 */
export function drawLogoBadge(
  ctx: Ctx,
  logo: (CanvasImageSource & FlyerLogo) | null,
  cx: number,
  cy: number,
  radius: number,
  ring?: { ring: string; ringWidth: number },
): void {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.closePath();
  ctx.fillStyle = LOGO_BACKDROP;
  ctx.fill();
  ctx.clip();
  if (logo && logo.width > 0 && logo.height > 0) {
    // Scale so the emblem artwork (which spans most of the square) stays inside the circle.
    const side = radius * 2 * 1.0;
    const scale = side / Math.max(logo.width, logo.height);
    const w = logo.width * scale;
    const h = logo.height * scale;
    ctx.drawImage(logo, cx - w / 2, cy - h / 2, w, h);
  } else {
    ctx.strokeStyle = FLYER_COLORS.orange;
    ctx.lineWidth = radius * 0.06;
    ctx.beginPath();
    ctx.arc(cx - radius * 0.18, cy - radius * 0.1, radius * 0.42, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx + radius * 0.05, cy - radius * 0.45);
    ctx.lineTo(cx + radius * 0.45, cy - radius * 0.45);
    ctx.arc(cx + radius * 0.45, cy - radius * 0.1, radius * 0.35, -Math.PI / 2, Math.PI / 2);
    ctx.lineTo(cx + radius * 0.2, cy + radius * 0.25);
    ctx.stroke();
  }
  ctx.restore();
  if (ring) {
    ctx.beginPath();
    ctx.arc(cx, cy, radius + ring.ringWidth / 2, 0, Math.PI * 2);
    ctx.lineWidth = ring.ringWidth;
    ctx.strokeStyle = ring.ring;
    ctx.stroke();
  }
}


export function fitText(ctx: Ctx, text: string, maxWidth: number, weight: number, startSize: number, minSize: number): number {
  let size = startSize;
  while (size > minSize) {
    ctx.font = flyerFont(weight, size);
    if (ctx.measureText(text).width <= maxWidth) {
      return size;
    }
    size -= 2;
  }
  return minSize;
}



/** ISO/IEC 18004 minimum quiet zone around QR codes (4 modules on every side). */
export const FLYER_QR_QUIET_MODULES = 4;

export function drawQr(ctx: Ctx, matrix: boolean[][], x: number, y: number, size: number): void {
  const n = matrix.length;
  const quiet = FLYER_QR_QUIET_MODULES;
  const totalModules = n + quiet * 2;
  const intCell = Math.floor(size / totalModules);
  const cell = intCell >= 2 ? intCell : size / totalModules;
  const gridSize = n * cell;
  const offset = intCell >= 2 ? Math.floor((size - gridSize) / 2) : quiet * cell;
  const radius = Math.min(14, Math.max(0, Math.floor(offset * 0.45)));

  ctx.save();
  ctx.shadowBlur = 0;
  ctx.shadowColor = 'transparent';
  ctx.fillStyle = FLYER_COLORS.white;
  roundRect(ctx, x, y, size, size, radius);
  ctx.fill();

  ctx.fillStyle = FLYER_COLORS.navy;
  for (let row = 0; row < n; row++) {
    const py = y + offset + row * cell;
    for (let col = 0; col < n; col++) {
      if (matrix[row]?.[col]) {
        const px = x + offset + col * cell;
        ctx.fillRect(px, py, cell, cell);
      }
    }
  }
  ctx.restore();
}

export interface DrawFlyerOptions {
  logo?: (CanvasImageSource & FlyerLogo) | null;
  /** Template id; unknown values fall back to 'classic'. */
  template?: unknown;
  /** Same-origin court background photo; null/undefined draws the gradient fallback. */
  background?: (CanvasImageSource & FlyerLogo) | null;
  /** Pre-loaded CORS-safe sponsor logos keyed by URL. */
  sponsorLogos?: ReadonlyMap<string, CanvasImageSource & FlyerLogo>;
}

/**
 * Draws the flyer onto a 1080x1920 canvas context. Pure drawing: all texts are passed in already
 * localized, and the optional link must already be validated. Unknown templates fall back to 'classic'.
 */
export function drawFlyer(ctx: Ctx, content: FlyerContent, options: DrawFlyerOptions = {}): void {
  const template = sanitizeFlyerTemplate(options.template);
  drawTemplateFlyer(ctx, template, content, options.logo ?? null, options.background ?? null, options.sponsorLogos);
}

export const FLYER_LOGO_SRC = '/icons/icon-512.png';

let logoPromise: Promise<HTMLImageElement | null> | null = null;

/** Loads the same-origin club emblem once; resolves null when it cannot be loaded. */
export function loadFlyerLogo(): Promise<HTMLImageElement | null> {
  if (logoPromise) {
    return logoPromise;
  }
  logoPromise = new Promise((resolve) => {
    if (typeof Image === 'undefined') {
      resolve(null);
      return;
    }
    const image = new Image();
    const timer = setTimeout(() => resolve(null), 4000);
    image.onload = () => {
      clearTimeout(timer);
      resolve(image);
    };
    image.onerror = () => {
      clearTimeout(timer);
      resolve(null);
    };
    image.src = FLYER_LOGO_SRC;
  });
  return logoPromise;
}

/** Same-origin court background photos (public/flyer-bg), one per template mood. */
export const FLYER_BACKGROUND_SRC: Readonly<Record<FlyerTemplateId, string>> = {
  classic: '/flyer-bg/stadium.webp',
  angled: '/flyer-bg/stadium.webp',
  court: '/flyer-bg/sunset.webp',
  coastal: '/flyer-bg/nightcourt.webp',
  arena3d: '/flyer-bg/arena3d.webp',
  grandslam: '/flyer-bg/grandslam.webp',
  palmcourt: '/flyer-bg/palmcourt.webp',
};

const backgroundPromises = new Map<string, Promise<HTMLImageElement | null>>();

/** Loads a same-origin court background once and caches successful loads; resolves null when it cannot be loaded. */
export function loadFlyerBackground(template: unknown): Promise<HTMLImageElement | null> {
  const src = FLYER_BACKGROUND_SRC[sanitizeFlyerTemplate(template)];
  const cached = backgroundPromises.get(src);
  if (cached) {
    return cached;
  }
  const pending: { promise?: Promise<HTMLImageElement | null> } = {};
  const promise: Promise<HTMLImageElement | null> = new Promise<HTMLImageElement | null>((resolve) => {
    if (typeof Image === 'undefined') {
      resolve(null);
      return;
    }
    const image = new Image();
    const fail = () => {
      clearTimeout(timer);
      // Do not keep a failed load cached, so a transient network error can recover on the next render.
      if (backgroundPromises.get(src) === pending.promise) {
        backgroundPromises.delete(src);
      }
      resolve(null);
    };
    const timer = setTimeout(fail, 4000);
    image.onload = () => {
      clearTimeout(timer);
      resolve(image);
    };
    image.onerror = fail;
    image.src = src;
  });
  if (typeof Image !== 'undefined') {
    // Cache the in-flight load so concurrent renders share it; failures remove themselves above.
    pending.promise = promise;
    backgroundPromises.set(src, promise);
  }
  return promise;
}

/**
 * Loads sponsor logo images with `crossOrigin = 'anonymous'` so PNG export never taints the canvas.
 * Any logo that fails to load or times out is skipped cleanly without failing flyer rendering.
 */
export async function loadFlyerSponsorLogos(
  sponsors: ReadonlyArray<{ name: string; url: string }> | undefined,
): Promise<Map<string, HTMLImageElement>> {
  const map = new Map<string, HTMLImageElement>();
  if (!sponsors || sponsors.length === 0 || typeof Image === 'undefined') {
    return map;
  }
  const uniqueUrls = [...new Set(sponsors.map((item) => item.url).filter((url) => url.length > 0))].slice(0, 8);
  await Promise.all(
    uniqueUrls.map(
      (url) =>
        new Promise<void>((resolve) => {
          const img = new Image();
          if (/^https:\/\//i.test(url)) {
            img.crossOrigin = 'anonymous';
          }
          const timer = setTimeout(() => resolve(), 4000);
          img.onload = () => {
            clearTimeout(timer);
            if ((img.naturalWidth || img.width) > 0 && (img.naturalHeight || img.height) > 0) {
              map.set(url, img);
            }
            resolve();
          };
          img.onerror = () => {
            clearTimeout(timer);
            resolve();
          };
          img.src = url;
        }),
    ),
  );
  return map;
}

/** Renders the flyer to a PNG blob, fully client-side. */
export async function renderFlyerPng(content: FlyerContent, template: unknown = DEFAULT_FLYER_TEMPLATE): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = FLYER_WIDTH;
  canvas.height = FLYER_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('canvas_unavailable');
  }
  const [logo, background, sponsorLogos] = await Promise.all([
    loadFlyerLogo(),
    loadFlyerBackground(template),
    loadFlyerSponsorLogos(content.sponsors),
  ]);
  drawFlyer(ctx, content, { logo, template, background, sponsorLogos });
  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        reject(new Error('png_export_failed'));
      }
    }, 'image/png');
  });
}
