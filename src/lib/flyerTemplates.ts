import { qrEncode } from './qrEncode.ts';
import { GROUP_COLOR_STYLES, isGroupColorId } from './groupColors.ts';
import {

  drawLogoBadge,
  drawQr,
  fitText,
  flyerFont,
  layoutFlyerChips,

  roundRect,
  wrapFlyerText,
  type DrawFlyerOptions,
  type FlyerChipLayout,
  type FlyerContent,
  type FlyerLogo,
  type FlyerTemplateId,
  type FlyerTextMeasurer,
} from './flyerGenerator.ts';

type Ctx = CanvasRenderingContext2D;
type Logo = DrawFlyerOptions['logo'];
/** Same-origin court background image, or null when it could not be loaded (gradient fallback). */
export type FlyerBackground = (CanvasImageSource & FlyerLogo) | null | undefined;

const W = 1080;
const H = 1920;
const CX = W / 2;

/** Pro poster palette (Parahyba Padel club flyers). */
const PRO = {
  orange: '#FF8A00',
  orangeLight: '#FF9B1A',
  orangeDeep: '#E86400',
  orangeTitle: '#FF951A',
  orangeEditorial: '#F06A14',
  white: '#FFFFFF',
  offWhite: '#F3EFE6',
  glass: 'rgba(6, 21, 51, 0.85)',
  glassStrong: 'rgba(6, 21, 51, 0.92)',
  navyDeep: '#040E2B',
  glow: 'rgba(255, 138, 0, 0.55)',
  secondary: '#D6E2FA',
} as const;

/** QR card placement: right above the court / net / ball zone of the background photos. */
const QR_TOP = 1120;
const QR_HEIGHT = 306;
/** Footer sits directly under the QR card, ending above y = 1480 so the court stays open. */
const FOOTER_Y = 1458;
/** Content above the QR card must end before this y. */
const CONTENT_BOTTOM = QR_TOP - 26;

interface GroupEntry {
  label: string;
  color: string | undefined;
}

interface Prepared {
  measurer: FlyerTextMeasurer;
  title: string;
  subtitle: string;
  venue: string;
  dateText: string;
  timeText: string;
  formatText: string;
  groups: GroupEntry[];
  labels: { date: string; time: string; format: string; venue: string };
}

function clean(value: string | undefined): string {
  return (value ?? '').replace(/\s+/g, ' ').trim();
}

function prepare(ctx: Ctx, content: FlyerContent): Prepared {
  const measurer: FlyerTextMeasurer = {
    measure: (text, font) => {
      ctx.font = font;
      return ctx.measureText(text).width;
    },
  };
  return {
    measurer,
    title: clean(content.title),
    subtitle: clean(content.subtitle),
    venue: clean(content.venue),
    dateText: clean(content.dateText),
    timeText: clean(content.timeText),
    formatText: clean(content.formatText),
    groups: content.groups
      .map((group, index) => ({ label: clean(group), color: content.groupColors?.[index] }))
      .filter((entry) => entry.label.length > 0),
    labels: {
      date: clean(content.labels?.date).toLocaleUpperCase(),
      time: clean(content.labels?.time).toLocaleUpperCase(),
      format: clean(content.labels?.format).toLocaleUpperCase(),
      venue: clean(content.labels?.venue).toLocaleUpperCase(),
    },
  };
}

function hasLogo(logo: Logo): logo is CanvasImageSource & FlyerLogo {
  return Boolean(logo && logo.width > 0 && logo.height > 0);
}

function polygon(ctx: Ctx, points: Array<[number, number]>): void {
  ctx.beginPath();
  points.forEach(([x, y], index) => {
    if (index === 0) {
      ctx.moveTo(x, y);
    } else {
      ctx.lineTo(x, y);
    }
  });
  ctx.closePath();
}

/** Parallelogram with the given horizontal slant (top edge shifted right by slant). */
function slantRect(ctx: Ctx, x: number, y: number, w: number, h: number, slant: number): void {
  polygon(ctx, [
    [x + slant, y],
    [x + w + slant, y],
    [x + w, y + h],
    [x, y + h],
  ]);
}

/* ------------------------------------------------------------------ */
/* Backgrounds                                                         */
/* ------------------------------------------------------------------ */

type FallbackKind = 'stadium' | 'sunset' | 'nightcourt';

function drawFallbackBackground(ctx: Ctx, kind: FallbackKind): void {
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  if (kind === 'sunset') {
    bg.addColorStop(0, '#03123A');
    bg.addColorStop(0.45, '#0A2A6B');
    bg.addColorStop(0.66, '#C8702E');
    bg.addColorStop(0.74, '#1B4E86');
    bg.addColorStop(1, '#0A2C5C');
  } else if (kind === 'nightcourt') {
    bg.addColorStop(0, '#020A1C');
    bg.addColorStop(0.6, '#06203A');
    bg.addColorStop(1, '#03101F');
  } else {
    bg.addColorStop(0, '#0A2A78');
    bg.addColorStop(0.35, '#04164A');
    bg.addColorStop(1, '#03103A');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Suggested court at the bottom so the fallback still reads as a padel poster.
  ctx.save();
  if (kind === 'nightcourt') {
    ctx.strokeStyle = 'rgba(120, 190, 230, 0.22)';
    ctx.lineWidth = 5;
    ctx.strokeRect(250, 1500, 600, 300);
    ctx.beginPath();
    ctx.moveTo(250, 1640);
    ctx.lineTo(850, 1640);
    ctx.stroke();
  } else {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(0, 1330);
    ctx.lineTo(W, 1290);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.10)';
    ctx.lineWidth = 4;
    for (let y = 1345; y < 1500; y += 22) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y - 40);
      ctx.stroke();
    }
    ctx.fillStyle = '#D8F028';
    ctx.beginPath();
    ctx.arc(CX, 1700, 62, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawBackground(ctx: Ctx, background: FlyerBackground, kind: FallbackKind): void {
  if (background && background.width > 0 && background.height > 0) {
    // Cover-fit the 9:16 photo.
    const scale = Math.max(W / background.width, H / background.height);
    const w = background.width * scale;
    const h = background.height * scale;
    ctx.drawImage(background, (W - w) / 2, (H - h) / 2, w, h);
  } else {
    drawFallbackBackground(ctx, kind);
  }
  // Calm the upper area slightly so white and orange type stays crisp.
  const shade = ctx.createLinearGradient(0, 0, 0, 1150);
  shade.addColorStop(0, kind === 'sunset' ? 'rgba(2, 10, 34, 0.30)' : 'rgba(2, 8, 28, 0.22)');
  shade.addColorStop(1, 'rgba(2, 8, 28, 0)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, W, 1150);
}

/* ------------------------------------------------------------------ */
/* Logo                                                                */
/* ------------------------------------------------------------------ */

/** Club emblem at top-center inside a soft radial navy vignette (no harsh square edge). */
function drawProLogo(ctx: Ctx, logo: Logo, brand: string, cy: number, radius: number): void {
  const halo = ctx.createRadialGradient(CX, cy, radius * 0.7, CX, cy, radius * 1.55);
  halo.addColorStop(0, 'rgba(4, 16, 56, 0.55)');
  halo.addColorStop(1, 'rgba(4, 16, 56, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(CX - radius * 1.6, cy - radius * 1.6, radius * 3.2, radius * 3.2);
  drawLogoBadge(ctx, logo ?? null, CX, cy, radius, { ring: PRO.orange, ringWidth: 5 });
  if (!hasLogo(logo)) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PRO.white;
    ctx.font = flyerFont(900, 44);
    ctx.fillText(brand, CX, cy + radius + 40);
  }
}

/* ------------------------------------------------------------------ */
/* Vector icons (hand-drawn canvas paths)                              */
/* ------------------------------------------------------------------ */

type IconKind = 'calendar' | 'clock' | 'people' | 'ball';

function drawIcon(ctx: Ctx, kind: IconKind, cx: number, cy: number, size: number, color: string): void {
  const s = size / 2;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(3, size * 0.09);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (kind === 'calendar') {
    roundRect(ctx, cx - s, cy - s * 0.78, size, size * 1.7, size * 0.16);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - s, cy - s * 0.25);
    ctx.lineTo(cx + s, cy - s * 0.25);
    ctx.stroke();
    for (const dx of [-s * 0.5, s * 0.5]) {
      ctx.beginPath();
      ctx.moveTo(cx + dx, cy - s * 1.05);
      ctx.lineTo(cx + dx, cy - s * 0.55);
      ctx.stroke();
    }
    const dot = size * 0.07;
    for (const ry of [s * 0.12, s * 0.55]) {
      for (const dx of [-s * 0.5, 0, s * 0.5]) {
        ctx.fillRect(cx + dx - dot, cy + ry - dot, dot * 2, dot * 2);
      }
    }
  } else if (kind === 'clock') {
    ctx.beginPath();
    ctx.arc(cx, cy, s * 0.95, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx, cy - s * 0.55);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + s * 0.42, cy + s * 0.25);
    ctx.stroke();
  } else if (kind === 'people') {
    ctx.beginPath();
    ctx.arc(cx - s * 0.38, cy - s * 0.38, s * 0.3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx + s * 0.42, cy - s * 0.3, s * 0.24, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx - s * 0.38, cy + s * 0.75, s * 0.62, Math.PI, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx + s * 0.5, cy + s * 0.7, s * 0.45, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
  } else {
    // Flying padel ball: clean filled circle with one curved seam and three tapered speed lines.
    const bx = cx + s * 0.42;
    const br = s * 0.56;
    ctx.beginPath();
    ctx.arc(bx, cy, br, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.save();
    ctx.beginPath();
    ctx.arc(bx, cy, br, 0, Math.PI * 2);
    ctx.clip();
    ctx.strokeStyle = 'rgba(6, 21, 51, 0.75)';
    ctx.lineWidth = Math.max(2.5, size * 0.06);
    ctx.beginPath();
    ctx.arc(bx - br * 1.25, cy, br * 1.05, -Math.PI * 0.38, Math.PI * 0.38);
    ctx.stroke();
    ctx.restore();
    // Tapered speed lines (thin at the tail, thicker near the ball).
    const tail = cx - s * 1.25;
    const head = bx - br - s * 0.16;
    for (const [dy, scale] of [[-0.42, 0.7], [0, 1], [0.42, 0.7]] as Array<[number, number]>) {
      const y0 = cy + dy * s;
      const x0 = tail + (1 - scale) * (head - tail);
      const t = Math.max(1.5, size * 0.035);
      polygon(ctx, [
        [x0, y0 - t * 0.35],
        [head, y0 - t * 1.4],
        [head, y0 + t * 1.4],
        [x0, y0 + t * 0.35],
      ]);
      ctx.fillStyle = color;
      ctx.fill();
    }
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* Glowing panels, pills and banners                                   */
/* ------------------------------------------------------------------ */

type PanelStyle = 'glass' | 'orange' | 'navy';

function glossyOrange(ctx: Ctx, y: number, h: number): CanvasGradient {
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, '#FFB13D');
  g.addColorStop(0.45, PRO.orangeLight);
  g.addColorStop(1, PRO.orangeDeep);
  return g;
}

/** Fills and strokes the current path as a glowing pro panel. */
function paintPanel(ctx: Ctx, style: PanelStyle, y: number, h: number, glow = true): void {
  ctx.save();
  if (glow) {
    ctx.shadowColor = PRO.glow;
    ctx.shadowBlur = 26;
  }
  if (style === 'orange') {
    ctx.fillStyle = glossyOrange(ctx, y, h);
  } else if (style === 'navy') {
    ctx.fillStyle = PRO.navyDeep;
  } else {
    ctx.fillStyle = PRO.glass;
  }
  ctx.fill();
  ctx.shadowBlur = 0;
  if (style === 'orange') {
    // Gloss highlight on the upper half.
    ctx.save();
    ctx.clip();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.fillRect(0, y, W, h * 0.42);
    ctx.restore();
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(255, 214, 150, 0.9)';
  } else {
    ctx.lineWidth = 3;
    ctx.strokeStyle = PRO.orange;
  }
  ctx.stroke();
  ctx.restore();
}

function glassPanel(ctx: Ctx, x: number, y: number, w: number, h: number, radius = 26, style: PanelStyle = 'glass'): void {
  roundRect(ctx, x, y, w, h, radius);
  paintPanel(ctx, style, y, h);
}

/* ------------------------------------------------------------------ */
/* Two-tone bold italic hero headline                                  */
/* ------------------------------------------------------------------ */

interface HeadlineLayout {
  lines: string[];
  size: number;
  lineHeight: number;
}

function headlineFont(size: number): string {
  return flyerFont(900, size, true);
}

function measureItalic(ctx: Ctx, text: string, size: number): number {
  ctx.font = headlineFont(size);
  // Italic glyphs lean to the right; add a small allowance.
  return ctx.measureText(text).width + size * 0.12;
}

/** Largest italic headline (startSize..minSize) fitting into maxLines lines. */
function layoutHeadline(ctx: Ctx, text: string, maxWidth: number, startSize: number, minSize: number, maxLines: number): HeadlineLayout {
  const upper = text.toLocaleUpperCase();
  let last: HeadlineLayout | null = null;
  for (let size = startSize; size >= minSize; size -= 4) {
    const font = headlineFont(size);
    const lines = wrapFlyerText(upper, font, maxWidth - size * 0.12, {
      measure: (t, f) => {
        ctx.font = f;
        return ctx.measureText(t).width;
      },
    });
    last = { lines, size, lineHeight: Math.round(size * 1.02) };
    if (lines.length <= maxLines) {
      return last;
    }
  }
  const layout = last ?? { lines: [], size: minSize, lineHeight: minSize };
  if (layout.lines.length > maxLines) {
    const kept = layout.lines.slice(0, maxLines);
    let tail = kept[maxLines - 1] ?? '';
    while (tail.length > 1 && measureItalic(ctx, tail.trimEnd() + '…', layout.size) > maxWidth) {
      tail = tail.slice(0, -1);
    }
    kept[maxLines - 1] = tail.trimEnd() + '…';
    return { ...layout, lines: kept };
  }
  return layout;
}

/**
 * Draws the headline centered (or left aligned) at top y. Multi-line titles: first line white,
 * following lines orange. Single-line multi-word titles: last word orange. Returns the height used.
 */
function drawTwoToneHeadline(
  ctx: Ctx,
  layout: HeadlineLayout,
  x: number,
  top: number,
  align: 'center' | 'left',
  colors: { base: string; accent: string } = { base: PRO.white, accent: PRO.orangeTitle },
): number {
  ctx.textBaseline = 'middle';
  ctx.font = headlineFont(layout.size);
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 4;
  layout.lines.forEach((line, index) => {
    const cy = top + layout.lineHeight * (index + 0.5);
    const words = line.split(' ').filter(Boolean);
    const multiLine = layout.lines.length > 1;
    let lead = line;
    let accent = '';
    if (multiLine) {
      if (index > 0) {
        lead = '';
        accent = line;
      }
    } else if (words.length > 1) {
      accent = words[words.length - 1] ?? '';
      lead = words.slice(0, -1).join(' ') + ' ';
    }
    ctx.font = headlineFont(layout.size);
    const leadW = lead ? ctx.measureText(lead).width : 0;
    const accentW = accent ? ctx.measureText(accent).width : 0;
    const total = leadW + accentW;
    let cursor = align === 'center' ? x - total / 2 : x;
    ctx.textAlign = 'left';
    if (lead) {
      ctx.fillStyle = colors.base;
      ctx.fillText(lead, cursor, cy);
      cursor += leadW;
    }
    if (accent) {
      ctx.save();
      ctx.shadowColor = 'rgba(255, 138, 0, 0.6)';
      ctx.shadowBlur = 18;
      ctx.fillStyle = colors.accent;
      ctx.fillText(accent, cursor, cy);
      ctx.restore();
    }
  });
  ctx.restore();
  return layout.lines.length * layout.lineHeight;
}

/* ------------------------------------------------------------------ */
/* Text pills with icons                                               */
/* ------------------------------------------------------------------ */

interface PillOptions {
  style: PanelStyle;
  icon?: IconKind;
  slant?: number;
  height: number;
  fontSize: number;
  maxWidth: number;
  textColor?: string;
  italic?: boolean;
}

function pillTextColor(style: PanelStyle, override?: string): string {
  return override ?? (style === 'orange' ? PRO.navyDeep : PRO.white);
}

interface PillMetrics {
  width: number;
  size: number;
  textWidth: number;
  iconBox: number;
  gap: number;
  padX: number;
}

/** Measures a pill: horizontal padding + icon + gap + text + padding (+ slant allowance). */
function pillMetrics(ctx: Ctx, text: string, o: PillOptions): PillMetrics {
  const slant = Math.abs(o.slant ?? 0);
  const padX = Math.round(o.height * 0.42) + slant / 2;
  const iconBox = o.icon ? Math.round(o.height * 0.5) : 0;
  const gap = o.icon ? Math.round(o.height * 0.22) : 0;
  const avail = o.maxWidth - padX * 2 - iconBox - gap;
  const size = fitText(ctx, text, avail, 800, o.fontSize, 24);
  ctx.font = flyerFont(800, size, o.italic ?? false);
  // Italic glyphs lean right; reserve a little extra room.
  const textWidth = Math.min(avail, ctx.measureText(text).width + (o.italic ? size * 0.14 : 0));
  const width = Math.min(o.maxWidth, padX * 2 + iconBox + gap + textWidth);
  return { width, size, textWidth, iconBox, gap, padX };
}

function measurePill(ctx: Ctx, text: string, o: PillOptions): number {
  return pillMetrics(ctx, text, o).width;
}

/** Draws a pill centered at (cx, cy); returns its width. */
function drawIconPill(ctx: Ctx, text: string, cx: number, cy: number, o: PillOptions): number {
  const m = pillMetrics(ctx, text, o);
  const slant = o.slant ?? 0;
  const x = cx - m.width / 2;
  const y = cy - o.height / 2;
  if (slant !== 0) {
    // One clean closed parallelogram: the top edge is shifted right by `slant`.
    slantRect(ctx, x, y, m.width, o.height, slant);
  } else {
    roundRect(ctx, x, y, m.width, o.height, o.height / 2);
  }
  paintPanel(ctx, o.style, y, o.height);
  const color = pillTextColor(o.style, o.textColor);
  // Content is laid out along the pill's middle line, which is shifted by slant / 2.
  const contentLeft = x + slant / 2 + m.padX;
  const contentWidth = m.width - m.padX * 2;
  const groupWidth = m.iconBox + m.gap + m.textWidth;
  let cursor = contentLeft + Math.max(0, (contentWidth - groupWidth) / 2);
  if (o.icon) {
    drawIcon(ctx, o.icon, cursor + m.iconBox / 2, cy, m.iconBox * 0.92, o.style === 'orange' ? PRO.navyDeep : PRO.orangeLight);
    cursor += m.iconBox + m.gap;
  }
  ctx.font = flyerFont(800, m.size, o.italic ?? false);
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, cursor, cy + m.size * 0.03, Math.max(10, m.textWidth));
  return m.width;
}

/* ------------------------------------------------------------------ */
/* Group chips                                                         */
/* ------------------------------------------------------------------ */

interface ChipTheme {
  align: 'center' | 'left';
  left: number;
  width: number;
}

function chipsHeight(chips: FlyerChipLayout | null): number {
  if (!chips || chips.rows.length === 0) {
    return 0;
  }
  return chips.rows.length * chips.chipHeight + (chips.rows.length - 1) * chips.gap;
}

function layoutChips(p: Prepared, theme: ChipTheme, maxRows: number): FlyerChipLayout | null {
  if (p.groups.length === 0) {
    return null;
  }
  return layoutFlyerChips(
    p.groups.map((group) => group.label),
    theme.width,
    Math.max(1, maxRows),
    p.measurer,
  );
}

function drawChips(ctx: Ctx, p: Prepared, chips: FlyerChipLayout | null, theme: ChipTheme, top: number): number {
  if (!chips) {
    return 0;
  }
  const font = flyerFont(800, chips.fontSize);
  let y = top;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  for (const row of chips.rows) {
    let x = theme.align === 'center' ? theme.left + (theme.width - row.width) / 2 : theme.left;
    for (const chip of row.chips) {
      const color = chip.index >= 0 ? p.groups[chip.index]?.color : undefined;
      const style = isGroupColorId(color) ? GROUP_COLOR_STYLES[color] : null;
      roundRect(ctx, x, y, chip.width, chips.chipHeight, chips.chipHeight / 2);
      ctx.fillStyle = style ? style.bg : 'rgba(255, 255, 255, 0.12)';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = style ? 'rgba(255, 255, 255, 0.55)' : PRO.orange;
      ctx.stroke();
      ctx.fillStyle = style ? style.fg : PRO.white;
      ctx.font = font;
      ctx.fillText(chip.label, x + chip.width / 2, y + chips.chipHeight / 2 + chips.fontSize * 0.04);
      x += chip.width + chips.gap;
    }
    y += chips.chipHeight + chips.gap;
  }
  return chipsHeight(chips);
}

/** Groups heading with a small people icon, centered. */
function drawGroupsHeading(ctx: Ctx, content: FlyerContent, cy: number, color: string = PRO.orangeLight): void {
  const text = content.groupsHeading.toLocaleUpperCase();
  ctx.font = flyerFont(800, 34, true);
  const tw = ctx.measureText(text).width;
  const icon = 40;
  const left = CX - (tw + icon + 14) / 2;
  drawIcon(ctx, 'people', left + icon / 2, cy, icon, color);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(text, left + icon + 14, cy);
}

/* ------------------------------------------------------------------ */
/* QR card and footer                                                  */
/* ------------------------------------------------------------------ */

function drawQrTexts(
  ctx: Ctx,
  p: Prepared,
  content: FlyerContent,
  textX: number,
  textRight: number,
  top: number,
  height: number,
): void {
  if (!content.link) {
    return;
  }
  const textW = textRight - textX;
  const textCx = textX + textW / 2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const hintFont = flyerFont(800, 38);
  const hintLines = wrapFlyerText(content.scanHint, hintFont, textW, p.measurer).slice(0, 3);
  const urlFontSize = fitText(ctx, content.link.display, textW, 700, 34, 22);
  const urlLines = wrapFlyerText(content.link.display, flyerFont(700, urlFontSize), textW, p.measurer).slice(0, 4);
  const hintLH = 48;
  const urlLH = Math.round(urlFontSize * 1.3);
  const blockH = hintLines.length * hintLH + 22 + urlLines.length * urlLH;
  let ty = top + (height - blockH) / 2;
  ctx.fillStyle = PRO.orangeLight;
  ctx.font = hintFont;
  for (const line of hintLines) {
    ctx.fillText(line, textCx, ty + hintLH / 2, textW);
    ty += hintLH;
  }
  ty += 22;
  ctx.fillStyle = PRO.white;
  ctx.font = flyerFont(700, urlFontSize);
  for (const line of urlLines) {
    ctx.fillText(line, textCx, ty + urlLH / 2, textW);
    ty += urlLH;
  }
}

interface QrCardStyle {
  slant?: number;
  radius?: number;
  fill?: string;
  brackets?: boolean;
}

function drawProQrCard(ctx: Ctx, p: Prepared, content: FlyerContent, style: QrCardStyle = {}): void {
  const qrMatrix = content.link ? qrEncode(content.link.url) : null;
  if (!qrMatrix || !content.link) {
    return;
  }
  const x = 84;
  const w = W - 168;
  const top = QR_TOP;
  const h = QR_HEIGHT;
  const slant = style.slant ?? 0;
  ctx.save();
  if (slant !== 0) {
    slantRect(ctx, x, top, w, h, slant);
  } else {
    roundRect(ctx, x, top, w, h, style.radius ?? 34);
  }
  ctx.shadowColor = PRO.glow;
  ctx.shadowBlur = 30;
  ctx.fillStyle = style.fill ?? PRO.glassStrong;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.lineWidth = 4;
  ctx.strokeStyle = PRO.orange;
  ctx.stroke();
  ctx.restore();

  if (style.brackets) {
    ctx.save();
    ctx.strokeStyle = PRO.orangeLight;
    ctx.lineWidth = 10;
    ctx.shadowColor = PRO.glow;
    ctx.shadowBlur = 16;
    const c = 54;
    const o = 12;
    const corners: Array<Array<[number, number]>> = [
      [[x + slant - o, top + c], [x + slant - o, top - o], [x + slant + c, top - o]],
      [[x + w + slant - c, top - o], [x + w + slant + o, top - o], [x + w + slant + o, top + c]],
      [[x - o, top + h - c], [x - o, top + h + o], [x + c, top + h + o]],
      [[x + w - c, top + h + o], [x + w + o, top + h + o], [x + w + o, top + h - c]],
    ];
    for (const pts of corners) {
      ctx.beginPath();
      pts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
      ctx.stroke();
    }
    ctx.restore();
  }

  const qrPadY = 16;
  const qrSize = h - qrPadY * 2;
  const qrX = x + 28 + Math.max(0, slant);
  const qrY = top + qrPadY;
  drawQr(ctx, qrMatrix, qrX, qrY, qrSize);
  drawQrTexts(ctx, p, content, qrX + qrSize + 36, x + w - 36 + slant / 2, top, h);
}

function drawProFooter(ctx: Ctx, footer: string): void {
  ctx.save();
  ctx.font = flyerFont(700, 32);
  const fw = ctx.measureText(footer).width;
  const pillW = fw + 2 * 100 + 40;
  roundRect(ctx, CX - pillW / 2, FOOTER_Y - 28, pillW, 56, 28);
  ctx.fillStyle = 'rgba(4, 14, 43, 0.72)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255, 138, 0, 0.55)';
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PRO.white;
  ctx.fillText(footer, CX, FOOTER_Y);
  ctx.strokeStyle = PRO.orange;
  ctx.lineWidth = 4;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(CX + side * (fw / 2 + 22), FOOTER_Y);
    ctx.lineTo(CX + side * (fw / 2 + 84), FOOTER_Y);
    ctx.stroke();
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* Shared middle block: info rows + groups, fitted above the QR card   */
/* ------------------------------------------------------------------ */

interface MiddleBlock {
  height: number;
  draw: (top: number) => void;
}

/** Stacks blocks between top and bottom, distributing spare space evenly. */
function stackBlocks(blocks: MiddleBlock[], top: number, bottom: number, minGap: number): void {
  const visible = blocks.filter((b) => b.height > 0);
  if (visible.length === 0) {
    return;
  }
  const total = visible.reduce((sum, b) => sum + b.height, 0);
  const spare = bottom - top - total;
  // Never let the minimum gap push content past the bottom (which would run into the QR card).
  const fitGap = Math.max(0, spare / (visible.length + 1));
  const gap = Math.min(Math.max(minGap, Math.min(46, spare / (visible.length + 1))), Math.max(fitGap, 0));
  const used = total + gap * (visible.length + 1);
  let y = top + Math.max(0, (bottom - top - used) / 2) + gap;
  for (const block of visible) {
    block.draw(y);
    y += block.height + gap;
  }
}

/* ------------------------------------------------------------------ */
/* Template 1 - classic: Stadium Night / Parahyba Signature            */
/* ------------------------------------------------------------------ */

function drawClassic(ctx: Ctx, content: FlyerContent, logo: Logo, background: FlyerBackground): void {
  const p = prepare(ctx, content);
  drawBackground(ctx, background, 'stadium');

  // Subtle orange diagonal slash in the top-left corner.
  ctx.save();
  polygon(ctx, [[0, 0], [250, 0], [0, 250]]);
  ctx.fillStyle = 'rgba(255, 138, 0, 0.85)';
  ctx.fill();
  polygon(ctx, [[0, 290], [40, 290], [0, 330]]);
  ctx.fillStyle = PRO.orangeLight;
  ctx.fill();
  ctx.restore();

  drawProLogo(ctx, logo, content.brand, 150, 104);
  const logoBottom = hasLogo(logo) ? 262 : 300;

  // Hero frame: skewed parallelogram (about -3 degrees) with a glowing double border.
  const frameW = 900;
  const frameX = (W - frameW) / 2;
  const headline = layoutHeadline(ctx, p.title, frameW - 130, 112, 52, 3);
  const subH = p.subtitle ? 58 : 0;
  const frameH = 56 + headline.lines.length * headline.lineHeight + subH + 44;
  const frameTop = logoBottom + 26;
  const skew = Math.round(frameH * Math.tan((3 * Math.PI) / 180));
  ctx.save();
  // Outer soft highlight.
  slantRect(ctx, frameX - 12, frameTop - 12, frameW + 24, frameH + 24, skew);
  ctx.strokeStyle = 'rgba(255, 155, 26, 0.35)';
  ctx.lineWidth = 3;
  ctx.stroke();
  slantRect(ctx, frameX, frameTop, frameW, frameH, skew);
  paintPanel(ctx, 'glass', frameTop, frameH);
  ctx.restore();
  drawTwoToneHeadline(ctx, headline, CX + skew / 2, frameTop + 52, 'center');
  if (p.subtitle) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PRO.secondary;
    const size = fitText(ctx, p.subtitle, frameW - 160, 700, 40, 26);
    ctx.font = flyerFont(700, size, true);
    ctx.fillText(p.subtitle, CX + skew / 2, frameTop + 52 + headline.lines.length * headline.lineHeight + subH / 2, frameW - 160);
  }

  const blocks: MiddleBlock[] = [];
  if (p.dateText) {
    blocks.push({
      height: 100,
      draw: (top) => {
        drawIconPill(ctx, p.dateText, CX, top + 50, { style: 'orange', icon: 'calendar', slant: 22, height: 100, fontSize: 46, maxWidth: 940, italic: true });
      },
    });
  }
  if (p.timeText || p.formatText) {
    blocks.push({
      height: 88,
      draw: (top) => {
        const cy = top + 44;
        if (p.timeText && p.formatText) {
          const timeOpt: PillOptions = { style: 'glass', icon: 'clock', height: 88, fontSize: 42, maxWidth: 440 };
          const fmtOpt: PillOptions = { style: 'glass', height: 88, fontSize: 40, maxWidth: 470, textColor: PRO.orangeLight };
          const tw = measurePill(ctx, p.timeText, timeOpt);
          const fw = measurePill(ctx, p.formatText, fmtOpt);
          const gap = 24;
          const left = CX - (tw + gap + fw) / 2;
          drawIconPill(ctx, p.timeText, left + tw / 2, cy, timeOpt);
          drawIconPill(ctx, p.formatText, left + tw + gap + fw / 2, cy, fmtOpt);
        } else if (p.timeText) {
          drawIconPill(ctx, p.timeText, CX, cy, { style: 'glass', icon: 'clock', height: 88, fontSize: 42, maxWidth: 700 });
        } else {
          drawIconPill(ctx, p.formatText, CX, cy, { style: 'glass', height: 88, fontSize: 40, maxWidth: 860, textColor: PRO.orangeLight });
        }
      },
    });
  }
  if (p.venue) {
    blocks.push({
      height: 50,
      draw: (top) => {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = PRO.secondary;
        const size = fitText(ctx, p.venue, 880, 700, 36, 24);
        ctx.font = flyerFont(700, size);
        ctx.fillText(p.venue, CX, top + 25, 880);
      },
    });
  }
  const middleTop = frameTop + frameH + 10;
  const theme: ChipTheme = { align: 'center', left: 80, width: W - 160 };
  const fixed = blocks.reduce((s, b) => s + b.height, 0) + blocks.length * 30;
  const headingH = 54;
  const chips = layoutChips(p, theme, Math.floor((CONTENT_BOTTOM - middleTop - fixed - headingH - 40) / 78));
  if (chips && p.groups.length > 0) {
    blocks.push({
      height: headingH + chipsHeight(chips),
      draw: (top) => {
        drawGroupsHeading(ctx, content, top + headingH / 2);
        drawChips(ctx, p, chips, theme, top + headingH);
      },
    });
  }
  stackBlocks(blocks, middleTop, CONTENT_BOTTOM, 16);

  drawProQrCard(ctx, p, content);
  drawProFooter(ctx, content.footer);
}

/* ------------------------------------------------------------------ */
/* Template 2 - angled: Torneio Poster                                 */
/* ------------------------------------------------------------------ */

const ANGLED_TILT = (-6 * Math.PI) / 180;

function drawAngled(ctx: Ctx, content: FlyerContent, logo: Logo, background: FlyerBackground): void {
  const p = prepare(ctx, content);
  drawBackground(ctx, background, 'stadium');

  // Bold diagonal orange corner slashes.
  polygon(ctx, [[0, 0], [330, 0], [0, 190]]);
  ctx.fillStyle = PRO.orange;
  ctx.fill();
  polygon(ctx, [[0, 214], [70, 214], [0, 256]]);
  ctx.fillStyle = 'rgba(255, 177, 61, 0.9)';
  ctx.fill();
  polygon(ctx, [[W, H], [W - 330, H], [W, H - 190]]);
  ctx.fillStyle = PRO.orange;
  ctx.fill();
  polygon(ctx, [[W, H - 214], [W - 70, H - 214], [W, H - 256]]);
  ctx.fillStyle = 'rgba(255, 177, 61, 0.9)';
  ctx.fill();

  drawProLogo(ctx, logo, content.brand, 138, 96);
  const logoBottom = hasLogo(logo) ? 240 : 280;

  // Stacked skewed ribbons: dark navy top ribbon + glossy orange hero banner.
  const bannerW = 940;
  const ribbonH = 64;
  const headline = layoutHeadline(ctx, p.title, bannerW - 150, 118, 52, 3);
  const subH = p.subtitle ? 56 : 0;
  const bannerH = 44 + headline.lines.length * headline.lineHeight + subH + 36;
  const stackCy = logoBottom + 34 + ribbonH + bannerH / 2 - 10;
  ctx.save();
  ctx.translate(CX, stackCy);
  ctx.rotate(ANGLED_TILT);
  // Top ribbon.
  const ribbonW = 620;
  const ribbonCy = -bannerH / 2 - ribbonH / 2 + 14;
  polygon(ctx, [
    [-ribbonW / 2 + 16, ribbonCy - ribbonH / 2],
    [ribbonW / 2 + 16, ribbonCy - ribbonH / 2],
    [ribbonW / 2 - 16, ribbonCy + ribbonH / 2],
    [-ribbonW / 2 - 16, ribbonCy + ribbonH / 2],
  ]);
  paintPanel(ctx, 'navy', ribbonCy - ribbonH / 2, ribbonH);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PRO.white;
  const ribbonText = p.formatText ? p.formatText.toLocaleUpperCase() : content.brand;
  const rSize = fitText(ctx, ribbonText, ribbonW - 90, 800, 36, 22);
  ctx.font = flyerFont(800, rSize, true);
  ctx.fillText(ribbonText, 0, ribbonCy, ribbonW - 90);

  // Main hero banner.
  polygon(ctx, [
    [-bannerW / 2 + 34, -bannerH / 2],
    [bannerW / 2 + 34, -bannerH / 2],
    [bannerW / 2 - 34, bannerH / 2],
    [-bannerW / 2 - 34, bannerH / 2],
  ]);
  paintPanel(ctx, 'orange', -bannerH / 2, bannerH);
  drawTwoToneHeadline(ctx, headline, 0, -bannerH / 2 + 40, 'center', { base: PRO.white, accent: PRO.navyDeep });
  if (p.subtitle) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PRO.navyDeep;
    const size = fitText(ctx, p.subtitle, bannerW - 180, 800, 38, 24);
    ctx.font = flyerFont(800, size, true);
    ctx.fillText(p.subtitle, 0, -bannerH / 2 + 40 + headline.lines.length * headline.lineHeight + subH / 2, bannerW - 180);
  }
  ctx.restore();

  // Flying padel ball in the free top-right corner, clear of the logo and the ribbons.
  ctx.save();
  ctx.shadowColor = 'rgba(216, 240, 40, 0.45)';
  ctx.shadowBlur = 22;
  drawIcon(ctx, 'ball', W - 118, 118, 104, '#D8F028');
  ctx.restore();

  const middleTop = stackCy + bannerH / 2 + 40;

  // Structured 2-column info cards.
  const blocks: MiddleBlock[] = [];
  const left = 80;
  const width = W - 160;
  const gap = 24;
  const colW = (width - gap) / 2;
  const cardH = 136;
  const infoCards: Array<{ icon: IconKind; label: string; value: string }> = [];
  if (p.dateText) infoCards.push({ icon: 'calendar', label: p.labels.date, value: p.dateText });
  if (p.timeText) infoCards.push({ icon: 'clock', label: p.labels.time, value: p.timeText });
  if (p.venue) infoCards.push({ icon: 'people', label: p.labels.venue, value: p.venue });
  if (p.formatText && (p.dateText || p.timeText)) infoCards.push({ icon: 'ball', label: p.labels.format, value: p.formatText });
  if (infoCards.length > 0) {
    const rows = Math.ceil(infoCards.length / 2);
    blocks.push({
      height: rows * cardH + (rows - 1) * gap,
      draw: (top) => {
        infoCards.forEach((card, index) => {
          const col = index % 2;
          const row = Math.floor(index / 2);
          const single = index === infoCards.length - 1 && infoCards.length % 2 === 1;
          const x = single ? left : left + col * (colW + gap);
          const w = single ? width : colW;
          const y = top + row * (cardH + gap);
          glassPanel(ctx, x, y, w, cardH, 22);
          // Icon on the left, label and value stacked to its right: nothing can overlap the icon.
          drawIcon(ctx, card.icon, x + 50, y + cardH / 2, 46, PRO.orangeLight);
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          const textX = x + 92;
          const textW = w - 92 - 24;
          const lines = fitLines(ctx, card.value, textW, 800, 38, 24, 2);
          const lh = Math.round(lines.size * 1.14);
          const labelH = card.label ? 34 : 0;
          const blockH = labelH + lines.lines.length * lh;
          let ty = y + (cardH - blockH) / 2;
          if (card.label) {
            ctx.fillStyle = PRO.orangeLight;
            ctx.font = flyerFont(800, 25, true);
            ctx.fillText(card.label, textX, ty + labelH / 2, textW);
            ty += labelH;
          }
          ctx.fillStyle = PRO.white;
          ctx.font = flyerFont(800, lines.size);
          lines.lines.forEach((line, k) => ctx.fillText(line, textX, ty + lh * (k + 0.5), textW));
        });
      },
    });
  } else if (p.formatText) {
    blocks.push({
      height: 88,
      draw: (top) => {
        drawIconPill(ctx, p.formatText, CX, top + 44, { style: 'glass', icon: 'ball', height: 88, fontSize: 40, maxWidth: 860 });
      },
    });
  }

  const theme: ChipTheme = { align: 'center', left: 80, width: W - 160 };
  const fixed = blocks.reduce((s, b) => s + b.height, 0) + blocks.length * 30;
  const headingH = 54;
  const chips = layoutChips(p, theme, Math.floor((CONTENT_BOTTOM - middleTop - fixed - headingH - 40) / 78));
  if (chips && p.groups.length > 0) {
    blocks.push({
      height: headingH + chipsHeight(chips),
      draw: (top) => {
        drawGroupsHeading(ctx, content, top + headingH / 2);
        drawChips(ctx, p, chips, theme, top + headingH);
      },
    });
  }
  stackBlocks(blocks, middleTop, CONTENT_BOTTOM, 16);

  drawProQrCard(ctx, p, content, { slant: 26, brackets: true });
  drawProFooter(ctx, content.footer);
}

/** Largest font size whose wrapped text fits in maxLines lines; truncates the last line if needed. */
function fitLines(
  ctx: Ctx,
  text: string,
  maxWidth: number,
  weight: number,
  startSize: number,
  minSize: number,
  maxLines: number,
): { lines: string[]; size: number } {
  const measurer: FlyerTextMeasurer = {
    measure: (t, f) => {
      ctx.font = f;
      return ctx.measureText(t).width;
    },
  };
  for (let size = startSize; size >= minSize; size -= 2) {
    const lines = wrapFlyerText(text, flyerFont(weight, size), maxWidth, measurer);
    if (lines.length <= maxLines) {
      return { lines, size };
    }
  }
  const lines = wrapFlyerText(text, flyerFont(weight, minSize), maxWidth, measurer).slice(0, maxLines);
  if (lines.length === maxLines) {
    let last = lines[maxLines - 1] ?? '';
    ctx.font = flyerFont(weight, minSize);
    while (last.length > 1 && ctx.measureText(last.trimEnd() + '…').width > maxWidth) {
      last = last.slice(0, -1);
    }
    lines[maxLines - 1] = last.trimEnd() + '…';
  }
  return { lines, size: minSize };
}

/* ------------------------------------------------------------------ */
/* Template 3 - court: Sunset Court / Halftone Outdoor                 */
/* ------------------------------------------------------------------ */

function drawCourt(ctx: Ctx, content: FlyerContent, logo: Logo, background: FlyerBackground): void {
  const p = prepare(ctx, content);
  drawBackground(ctx, background, 'sunset');

  drawProLogo(ctx, logo, content.brand, 146, 104);
  let y = hasLogo(logo) ? 284 : 326;

  // Bold slightly slanted two-tone display title.
  const headline = layoutHeadline(ctx, p.title, 900, 128, 56, 3);
  drawTwoToneHeadline(ctx, headline, CX, y, 'center');
  y += headline.lines.length * headline.lineHeight + 22;
  if (p.subtitle) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PRO.offWhite;
    const size = fitText(ctx, p.subtitle, 880, 700, 40, 26);
    ctx.font = flyerFont(700, size, true);
    ctx.fillText(p.subtitle, CX, y + 24, 880);
    y += 56;
  }

  const blocks: MiddleBlock[] = [];
  if (p.dateText) {
    blocks.push({
      height: 104,
      draw: (top) => {
        drawIconPill(ctx, p.dateText, CX, top + 52, { style: 'orange', icon: 'calendar', slant: 40, height: 104, fontSize: 48, maxWidth: 960, italic: true });
      },
    });
  }
  const line = [p.timeText, p.formatText].filter(Boolean);
  if (line.length > 0 || p.venue) {
    const h = (line.length > 0 ? 84 : 0) + (p.venue ? 50 : 0);
    blocks.push({
      height: h,
      draw: (top) => {
        let cy = top;
        if (line.length > 0) {
          const text = line.join('   ·   ');
          const opt: PillOptions = { style: 'glass', icon: p.timeText ? 'clock' : undefined, height: 84, fontSize: 40, maxWidth: 940 };
          drawIconPill(ctx, text, CX, cy + 42, opt);
          cy += 84;
        }
        if (p.venue) {
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = PRO.offWhite;
          const size = fitText(ctx, p.venue, 880, 700, 36, 24);
          ctx.font = flyerFont(700, size);
          ctx.fillText(p.venue, CX, cy + 30, 880);
        }
      },
    });
  }
  const theme: ChipTheme = { align: 'center', left: 80, width: W - 160 };
  const fixed = blocks.reduce((s, b) => s + b.height, 0) + blocks.length * 30;
  const headingH = 54;
  const chips = layoutChips(p, theme, Math.floor((CONTENT_BOTTOM - y - fixed - headingH - 40) / 78));
  if (chips && p.groups.length > 0) {
    blocks.push({
      height: headingH + chipsHeight(chips),
      draw: (top) => {
        drawGroupsHeading(ctx, content, top + headingH / 2);
        drawChips(ctx, p, chips, theme, top + headingH);
      },
    });
  }
  stackBlocks(blocks, y, CONTENT_BOTTOM, 16);

  drawProQrCard(ctx, p, content, { fill: 'rgba(6, 21, 51, 0.80)' });
  drawProFooter(ctx, content.footer);
}

/* ------------------------------------------------------------------ */
/* Template 4 - coastal: Night Court / Editorial Pro                   */
/* ------------------------------------------------------------------ */

function drawCoastal(ctx: Ctx, content: FlyerContent, logo: Logo, background: FlyerBackground): void {
  const p = prepare(ctx, content);
  drawBackground(ctx, background, 'nightcourt');

  // Editorial side rules.
  ctx.fillStyle = PRO.orangeEditorial;
  ctx.fillRect(64, 70, 6, 120);
  ctx.fillRect(W - 70, 70, 6, 120);

  drawProLogo(ctx, logo, content.brand, 150, 100);
  let y = hasLogo(logo) ? 290 : 330;

  const headline = layoutHeadline(ctx, p.title, 920, 136, 56, 3);
  drawTwoToneHeadline(ctx, headline, CX, y, 'center', { base: PRO.offWhite, accent: PRO.orangeEditorial });
  y += headline.lines.length * headline.lineHeight + 18;
  ctx.fillStyle = PRO.orangeEditorial;
  ctx.fillRect(CX - 90, y, 180, 8);
  y += 30;
  if (p.subtitle) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PRO.offWhite;
    const size = fitText(ctx, p.subtitle, 880, 600, 40, 26);
    ctx.font = flyerFont(600, size);
    ctx.fillText(p.subtitle, CX, y + 24, 880);
    y += 56;
  }

  const blocks: MiddleBlock[] = [];
  if (p.dateText || p.timeText) {
    blocks.push({
      height: 92,
      draw: (top) => {
        const cy = top + 46;
        const dateOpt: PillOptions = { style: 'orange', icon: 'calendar', height: 92, fontSize: 42, maxWidth: 620 };
        const timeOpt: PillOptions = { style: 'orange', icon: 'clock', height: 92, fontSize: 42, maxWidth: 380 };
        if (p.dateText && p.timeText) {
          const dw = measurePill(ctx, p.dateText, dateOpt);
          const tw = measurePill(ctx, p.timeText, timeOpt);
          const gap = 22;
          if (dw + gap + tw <= 960) {
            const left = CX - (dw + gap + tw) / 2;
            drawIconPill(ctx, p.dateText, left + dw / 2, cy, dateOpt);
            drawIconPill(ctx, p.timeText, left + dw + gap + tw / 2, cy, timeOpt);
            return;
          }
        }
        if (p.dateText) {
          drawIconPill(ctx, p.dateText, CX, cy, { ...dateOpt, maxWidth: 960 });
        } else {
          drawIconPill(ctx, p.timeText, CX, cy, { ...timeOpt, maxWidth: 700 });
        }
      },
    });
    if (p.dateText && p.timeText) {
      // If both do not fit side by side, reserve a second row.
      const dateOpt: PillOptions = { style: 'orange', icon: 'calendar', height: 92, fontSize: 42, maxWidth: 620 };
      const timeOpt: PillOptions = { style: 'orange', icon: 'clock', height: 92, fontSize: 42, maxWidth: 380 };
      const dw = measurePill(ctx, p.dateText, dateOpt);
      const tw = measurePill(ctx, p.timeText, timeOpt);
      if (dw + 22 + tw > 960) {
        blocks.push({
          height: 92,
          draw: (top) => {
            drawIconPill(ctx, p.timeText, CX, top + 46, { ...timeOpt, maxWidth: 700 });
          },
        });
      }
    }
  }
  if (p.formatText || p.venue) {
    const text = [p.formatText, p.venue].filter(Boolean).join('   ·   ');
    blocks.push({
      height: 56,
      draw: (top) => {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = PRO.offWhite;
        const size = fitText(ctx, text, 900, 700, 38, 24);
        ctx.font = flyerFont(700, size);
        ctx.fillText(text, CX, top + 28, 900);
      },
    });
  }
  const theme: ChipTheme = { align: 'center', left: 80, width: W - 160 };
  const fixed = blocks.reduce((s, b) => s + b.height, 0) + blocks.length * 30;
  const headingH = 54;
  const chips = layoutChips(p, theme, Math.floor((CONTENT_BOTTOM - y - fixed - headingH - 40) / 78));
  if (chips && p.groups.length > 0) {
    blocks.push({
      height: headingH + chipsHeight(chips),
      draw: (top) => {
        drawGroupsHeading(ctx, content, top + headingH / 2, PRO.orangeEditorial);
        drawChips(ctx, p, chips, theme, top + headingH);
      },
    });
  }
  stackBlocks(blocks, y, CONTENT_BOTTOM, 16);

  drawProQrCard(ctx, p, content, { radius: 22, fill: 'rgba(4, 14, 36, 0.82)' });
  drawProFooter(ctx, content.footer);
}

/** Draws one of the four pro poster templates. */
export function drawTemplateFlyer(
  ctx: Ctx,
  template: FlyerTemplateId,
  content: FlyerContent,
  logo: Logo,
  background: FlyerBackground = null,
): void {
  ctx.save();
  if (template === 'angled') {
    drawAngled(ctx, content, logo, background);
  } else if (template === 'court') {
    drawCourt(ctx, content, logo, background);
  } else if (template === 'coastal') {
    drawCoastal(ctx, content, logo, background);
  } else {
    drawClassic(ctx, content, logo, background);
  }
  ctx.restore();
}
