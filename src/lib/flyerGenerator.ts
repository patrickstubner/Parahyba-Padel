import { qrEncode } from './qrEncode.ts';
import { languageOption, type Locale } from '../i18n.ts';
import { GROUP_COLOR_STYLES, isGroupColorId } from './groupColors.ts';
import { drawTemplateFlyer } from './flyerTemplates.ts';

/** Flyer canvas size: 9:16 story/status format. */
export const FLYER_WIDTH = 1080;
export const FLYER_HEIGHT = 1920;

/** Longest accepted info/registration link (QR versions up to 20 hold about 660 bytes). */
export const MAX_FLYER_LINK_LENGTH = 600;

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
export const FLYER_TEMPLATE_IDS = ['classic', 'angled', 'court', 'coastal'] as const;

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
  /** Optional localized labels for structured info grids (court template). */
  labels?: { date?: string; time?: string; format?: string; venue?: string };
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

function drawBackground(ctx: Ctx): void {
  const gradient = ctx.createLinearGradient(0, 0, FLYER_WIDTH * 0.4, FLYER_HEIGHT);
  gradient.addColorStop(0, FLYER_COLORS.bgTop);
  gradient.addColorStop(0.52, FLYER_COLORS.bgMid);
  gradient.addColorStop(1, FLYER_COLORS.bgBottom);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, FLYER_WIDTH, FLYER_HEIGHT);

  // Subtle padel court lines as a calm texture.
  ctx.save();
  ctx.strokeStyle = 'rgba(201, 216, 245, 0.07)';
  ctx.lineWidth = 6;
  const left = 90;
  const right = FLYER_WIDTH - 90;
  const top = 120;
  const bottom = FLYER_HEIGHT - 120;
  ctx.strokeRect(left, top, right - left, bottom - top);
  const midY = FLYER_HEIGHT / 2;
  ctx.beginPath();
  ctx.moveTo(left, midY);
  ctx.lineTo(right, midY);
  ctx.stroke();
  for (const y of [midY - 470, midY + 470]) {
    ctx.beginPath();
    ctx.moveTo(left, y);
    ctx.lineTo(right, y);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(FLYER_WIDTH / 2, midY - 470);
  ctx.lineTo(FLYER_WIDTH / 2, midY + 470);
  ctx.stroke();
  ctx.restore();

  // Orange accent bars at the very top and bottom.
  ctx.fillStyle = FLYER_COLORS.orange;
  ctx.fillRect(0, 0, FLYER_WIDTH, 18);
  ctx.fillRect(0, FLYER_HEIGHT - 18, FLYER_WIDTH, 18);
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

function drawFittedSubtitle(ctx: Ctx, text: string, cx: number, cy: number, maxWidth: number): void {
  const size = fitText(ctx, text, maxWidth, 700, 42, 28);
  ctx.font = flyerFont(700, size);
  ctx.fillText(text, cx, cy, maxWidth);
}

function drawPill(
  ctx: Ctx,
  text: string,
  cx: number,
  cy: number,
  options: { fill: string; color: string; stroke?: string; fontSize: number; weight: number; maxWidth: number; height: number },
): { width: number; height: number } {
  const size = fitText(ctx, text, options.maxWidth - options.height, options.weight, options.fontSize, 26);
  ctx.font = flyerFont(options.weight, size);
  const textWidth = ctx.measureText(text).width;
  const width = Math.min(options.maxWidth, textWidth + options.height * 0.9);
  roundRect(ctx, cx - width / 2, cy - options.height / 2, width, options.height, options.height / 2);
  ctx.fillStyle = options.fill;
  ctx.fill();
  if (options.stroke) {
    ctx.lineWidth = 4;
    ctx.strokeStyle = options.stroke;
    ctx.stroke();
  }
  ctx.fillStyle = options.color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, cx, cy + size * 0.04, options.maxWidth - options.height);
  return { width, height: options.height };
}

export function drawQr(ctx: Ctx, matrix: boolean[][], x: number, y: number, size: number): void {
  const n = matrix.length;
  const quiet = 3;
  const cell = size / (n + quiet * 2);
  ctx.fillStyle = FLYER_COLORS.white;
  roundRect(ctx, x, y, size, size, 18);
  ctx.fill();
  ctx.fillStyle = FLYER_COLORS.navy;
  for (let row = 0; row < n; row++) {
    for (let col = 0; col < n; col++) {
      if (matrix[row]?.[col]) {
        const px = x + (col + quiet) * cell;
        const py = y + (row + quiet) * cell;
        ctx.fillRect(Math.floor(px), Math.floor(py), Math.ceil(cell + 0.5), Math.ceil(cell + 0.5));
      }
    }
  }
}

export interface DrawFlyerOptions {
  logo?: (CanvasImageSource & FlyerLogo) | null;
  /** Template id; unknown values fall back to 'classic'. */
  template?: unknown;
}

/**
 * Draws the flyer onto a 1080x1920 canvas context. Pure drawing: all texts are passed in already
 * localized, and the optional link must already be validated.
 */
export function drawFlyer(ctx: Ctx, content: FlyerContent, options: DrawFlyerOptions = {}): void {
  const template = sanitizeFlyerTemplate(options.template);
  if (template !== 'classic') {
    drawTemplateFlyer(ctx, template, content, options.logo ?? null);
    return;
  }
  const measurer: FlyerTextMeasurer = {
    measure: (text, font) => {
      ctx.font = font;
      return ctx.measureText(text).width;
    },
  };
  const cx = FLYER_WIDTH / 2;
  const contentWidth = 900;
  drawBackground(ctx);

  // Header: club emblem inside a circular badge (no square logo edge).
  const logoSize = 300;
  const logoTop = 78;
  const logo = options.logo ?? null;
  drawLogoBadge(ctx, logo, cx, logoTop + logoSize / 2, logoSize / 2 + 8, { ring: FLYER_COLORS.orange, ringWidth: 6 });
  if (!(logo && logo.width > 0 && logo.height > 0)) {
    ctx.fillStyle = FLYER_COLORS.white;
    ctx.font = flyerFont(900, 54);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(content.brand, cx, logoTop + logoSize + 40);
  }

  // Bottom block: QR card (optional) and footer. Compute its top first so the middle can be balanced.
  const footerY = FLYER_HEIGHT - 92;
  const qrMatrix = content.link ? qrEncode(content.link.url) : null;
  const qrCardHeight = 470;
  const qrCardTop = footerY - 70 - qrCardHeight;
  const middleBottom = qrMatrix ? qrCardTop - 50 : footerY - 110;
  const subtitle = (content.subtitle ?? '').replace(/\s+/g, ' ').trim();
  const venue = (content.venue ?? '').replace(/\s+/g, ' ').trim();
  const middleTop = logoTop + logoSize + 50 + (!(logo && logo.width > 0 && logo.height > 0) ? 40 : 0);

  // Measure middle content.
  const title = layoutFlyerTitle(content.title, contentWidth, measurer);
  const titleHeight = title.lines.length * title.lineHeight;
  const subtitleHeight = subtitle ? 64 : 0;
  const venueHeight = venue ? 64 : 0;
  const dateLine = [content.dateText, content.timeText].filter(Boolean).join('  ·  ');
  const dateHeight = dateLine ? 104 : 0;
  const formatHeight = content.formatText ? 96 : 0;
  const groupEntries = content.groups
    .map((group, index) => ({ label: group.trim(), color: content.groupColors?.[index] }))
    .filter((entry) => entry.label.length > 0);
  const groupLabels = groupEntries.map((entry) => entry.label);
  const groupsHeadingHeight = groupLabels.length > 0 ? 70 : 0;

  const fixedGaps = 44 + (dateLine ? 40 : 0) + (content.formatText ? 34 : 0);
  const available = middleBottom - middleTop;
  const fixed = titleHeight + subtitleHeight + venueHeight + dateHeight + formatHeight + groupsHeadingHeight + fixedGaps;
  const chipSpace = Math.max(0, available - fixed);
  let chips: FlyerChipLayout | null = null;
  if (groupLabels.length > 0) {
    const maxRows = Math.max(1, Math.min(6, Math.floor(chipSpace / 80)));
    chips = layoutFlyerChips(groupLabels, contentWidth, maxRows, measurer);
  }
  const chipsHeight = chips ? chips.rows.length * chips.chipHeight + Math.max(0, chips.rows.length - 1) * chips.gap : 0;
  const totalMiddle = fixed + chipsHeight;
  let y = middleTop + Math.max(0, (available - totalMiddle) / 2);

  // Title.
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = FLYER_COLORS.white;
  ctx.font = flyerFont(900, title.fontSize);
  for (const line of title.lines) {
    ctx.fillText(line, cx, y + title.lineHeight / 2, contentWidth);
    y += title.lineHeight;
  }
  if (subtitle) {
    ctx.fillStyle = FLYER_COLORS.secondary;
    drawFittedSubtitle(ctx, subtitle, cx, y + subtitleHeight / 2, contentWidth);
    y += subtitleHeight;
  }
  y += 44;

  // Date / time pill.
  if (dateLine) {
    drawPill(ctx, dateLine, cx, y + dateHeight / 2, {
      fill: FLYER_COLORS.orange,
      color: FLYER_COLORS.navy,
      fontSize: 46,
      weight: 800,
      maxWidth: contentWidth,
      height: dateHeight,
    });
    y += dateHeight + 40;
  }
  if (venue) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = FLYER_COLORS.secondary;
    drawFittedSubtitle(ctx, venue, cx, y + venueHeight / 2, contentWidth);
    y += venueHeight;
  }

  // Format + variant badge.
  if (content.formatText) {
    drawPill(ctx, content.formatText, cx, y + formatHeight / 2, {
      fill: 'rgba(10, 31, 86, 0.85)',
      color: FLYER_COLORS.lime,
      stroke: FLYER_COLORS.lime,
      fontSize: 44,
      weight: 800,
      maxWidth: contentWidth,
      height: formatHeight,
    });
    y += formatHeight + 34;
  }

  // Groups.
  if (chips && groupLabels.length > 0) {
    ctx.fillStyle = FLYER_COLORS.orangeBright;
    ctx.font = flyerFont(800, 36, true);
    ctx.fillText(content.groupsHeading.toLocaleUpperCase(), cx, y + groupsHeadingHeight / 2);
    y += groupsHeadingHeight;
    const font = flyerFont(800, chips.fontSize);
    for (const row of chips.rows) {
      let x = cx - row.width / 2;
      for (const chip of row.chips) {
        const chipColor = chip.index >= 0 ? groupEntries[chip.index]?.color : undefined;
        const chipStyle = isGroupColorId(chipColor) ? GROUP_COLOR_STYLES[chipColor] : null;
        roundRect(ctx, x, y, chip.width, chips.chipHeight, chips.chipHeight / 2);
        ctx.fillStyle = chipStyle ? chipStyle.bg : 'rgba(255, 255, 255, 0.08)';
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = chipStyle ? chipStyle.bg : FLYER_COLORS.orange;
        ctx.stroke();
        ctx.fillStyle = chipStyle ? chipStyle.fg : FLYER_COLORS.white;
        ctx.font = font;
        ctx.fillText(chip.label, x + chip.width / 2, y + chips.chipHeight / 2 + chips.fontSize * 0.04);
        x += chip.width + chips.gap;
      }
      y += chips.chipHeight + chips.gap;
    }
  }

  // QR card.
  if (qrMatrix && content.link) {
    const cardX = 90;
    const cardW = FLYER_WIDTH - 180;
    roundRect(ctx, cardX, qrCardTop, cardW, qrCardHeight, 36);
    ctx.fillStyle = 'rgba(10, 31, 86, 0.9)';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = FLYER_COLORS.orange;
    ctx.stroke();

    const qrSize = 380;
    const qrX = cardX + 46;
    const qrY = qrCardTop + (qrCardHeight - qrSize) / 2;
    drawQr(ctx, qrMatrix, qrX, qrY, qrSize);

    const textX = qrX + qrSize + 50;
    const textW = cardX + cardW - 46 - textX;
    const textCx = textX + textW / 2;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = FLYER_COLORS.lime;
    const hintFont = flyerFont(800, 40);
    const hintLines = wrapFlyerText(content.scanHint, hintFont, textW, measurer).slice(0, 3);
    const urlFontSize = fitText(ctx, content.link.display, textW, 700, 38, 24);
    const urlLines = wrapFlyerText(content.link.display, flyerFont(700, urlFontSize), textW, measurer).slice(0, 4);
    const hintLH = 50;
    const urlLH = Math.round(urlFontSize * 1.3);
    const blockH = hintLines.length * hintLH + 26 + urlLines.length * urlLH;
    let ty = qrCardTop + (qrCardHeight - blockH) / 2;
    ctx.fillStyle = FLYER_COLORS.lime;
    ctx.font = hintFont;
    for (const line of hintLines) {
      ctx.fillText(line, textCx, ty + hintLH / 2, textW);
      ty += hintLH;
    }
    ty += 26;
    ctx.fillStyle = FLYER_COLORS.white;
    ctx.font = flyerFont(700, urlFontSize);
    for (const line of urlLines) {
      ctx.fillText(line, textCx, ty + urlLH / 2, textW);
      ty += urlLH;
    }
  }

  // Footer.
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = FLYER_COLORS.secondary;
  ctx.font = flyerFont(700, 34);
  const footer = content.footer;
  ctx.fillText(footer, cx, footerY);
  const footerWidth = ctx.measureText(footer).width;
  ctx.strokeStyle = FLYER_COLORS.orange;
  ctx.lineWidth = 4;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx + side * (footerWidth / 2 + 28), footerY);
    ctx.lineTo(cx + side * (footerWidth / 2 + 110), footerY);
    ctx.stroke();
  }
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

/** Renders the flyer to a PNG blob, fully client-side. */
export async function renderFlyerPng(content: FlyerContent, template: unknown = DEFAULT_FLYER_TEMPLATE): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = FLYER_WIDTH;
  canvas.height = FLYER_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('canvas_unavailable');
  }
  const logo = await loadFlyerLogo();
  drawFlyer(ctx, content, { logo, template });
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
