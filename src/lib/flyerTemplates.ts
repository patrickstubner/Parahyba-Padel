import { qrEncode } from './qrEncode.ts';
import { GROUP_COLOR_STYLES, sanitizeGroupColor } from './groupColors.ts';
import {
  drawLogoBadge,
  drawQr,
  fitText,
  flyerFont,
  layoutFlyerChips,
  roundRect,
  sanitizeFlyerNote,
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
  note: string;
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
    note: sanitizeFlyerNote(content.note),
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

type FallbackKind = 'stadium' | 'sunset' | 'nightcourt' | 'arena3d' | 'grandslam' | 'palmcourt';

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
  } else if (kind === 'arena3d') {
    bg.addColorStop(0, '#050C1D');
    bg.addColorStop(0.45, '#091B3A');
    bg.addColorStop(0.72, '#0B2D63');
    bg.addColorStop(1, '#071C44');
  } else if (kind === 'grandslam') {
    bg.addColorStop(0, '#060A14');
    bg.addColorStop(0.48, '#0E172A');
    bg.addColorStop(0.75, '#192942');
    bg.addColorStop(1, '#081224');
  } else if (kind === 'palmcourt') {
    bg.addColorStop(0, '#03172C');
    bg.addColorStop(0.42, '#083254');
    bg.addColorStop(0.64, '#0E5570');
    bg.addColorStop(0.74, '#D97C4A');
    bg.addColorStop(0.82, '#0A6E8A');
    bg.addColorStop(1, '#043A52');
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
  } else if (kind === 'grandslam' || kind === 'arena3d' || kind === 'palmcourt') {
    // One-point 3D perspective court lines + atmospheric spotlight cones.
    const beamColor =
      kind === 'grandslam'
        ? 'rgba(245, 200, 105, 0.14)'
        : kind === 'palmcourt'
          ? 'rgba(72, 220, 210, 0.14)'
          : 'rgba(120, 180, 255, 0.15)';
    for (const [sx, tx] of [[0, 680], [W, 400]] as Array<[number, number]>) {
      const cone = ctx.createLinearGradient(sx, 260, tx, 1520);
      cone.addColorStop(0, beamColor);
      cone.addColorStop(1, 'rgba(0, 0, 0, 0)');
      polygon(ctx, [[sx, 200], [sx, 520], [tx + 180, 1520], [tx - 180, 1520]]);
      ctx.fillStyle = cone;
      ctx.fill();
    }
    ctx.strokeStyle = kind === 'grandslam' ? 'rgba(242, 196, 100, 0.34)' : 'rgba(255, 255, 255, 0.32)';
    ctx.lineWidth = 6;
    polygon(ctx, [[180, 1520], [W - 180, 1520], [W + 120, 1920], [-120, 1920]]);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(CX, 1520);
    ctx.lineTo(CX, 1920);
    ctx.moveTo(70, 1710);
    ctx.lineTo(W - 70, 1710);
    ctx.stroke();
    ctx.fillStyle = '#D8F028';
    ctx.beginPath();
    ctx.arc(CX + 130, 1740, 48, 0, Math.PI * 2);
    ctx.fill();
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
  const topAlpha = kind === 'sunset' ? 0.3 : kind === 'palmcourt' ? 0.28 : kind === 'grandslam' ? 0.32 : 0.22;
  shade.addColorStop(0, `rgba(2, 8, 28, ${topAlpha})`);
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
    roundRect(ctx, cx - s, cy - s * 0.78, size, s * 1.7, size * 0.16);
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
      const normalizedColor = sanitizeGroupColor(color);
      const style = normalizedColor ? GROUP_COLOR_STYLES[normalizedColor] : null;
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

interface NoteLayout {
  lines: string[];
  size: number;
  lineHeight: number;
}

/** Wraps multi-line custom note text preserving explicit line breaks and fitting within maxLines. */
function layoutNoteLines(
  ctx: Ctx,
  note: string,
  maxWidth: number,
  maxLines: number,
  startSize: number,
  minSize: number,
  weight: number,
): NoteLayout {
  const paragraphs = note.split('\n');
  const measurer: FlyerTextMeasurer = {
    measure: (text, font) => {
      ctx.font = font;
      return ctx.measureText(text).width;
    },
  };
  const wrapAt = (size: number): string[] => {
    const font = flyerFont(weight, size);
    const out: string[] = [];
    for (const para of paragraphs) {
      if (para.length === 0) {
        out.push('');
      } else {
        out.push(...wrapFlyerText(para, font, maxWidth, measurer));
      }
    }
    return out;
  };
  for (let size = startSize; size >= minSize; size -= 2) {
    const lines = wrapAt(size);
    if (lines.length <= maxLines) {
      return { lines, size, lineHeight: Math.round(size * 1.32) };
    }
  }
  const lines = wrapAt(minSize).slice(0, maxLines);
  if (lines.length === maxLines) {
    let last = lines[maxLines - 1] ?? '';
    ctx.font = flyerFont(weight, minSize);
    while (last.length > 1 && ctx.measureText(`${last.trimEnd()}…`).width > maxWidth) {
      last = last.slice(0, -1);
    }
    lines[maxLines - 1] = last ? `${last.trimEnd()}…` : '…';
  }
  return { lines, size: minSize, lineHeight: Math.round(minSize * 1.32) };
}

/**
 * Appends a template-matched custom note panel to `blocks` when `p.note` is non-empty.
 * Respects the remaining vertical budget above CONTENT_BOTTOM so it never collides with groups or QR.
 */
function maybePushCustomNoteBlock(
  ctx: Ctx,
  p: Prepared,
  blocks: MiddleBlock[],
  middleTop: number,
  template: FlyerTemplateId,
): void {
  if (!p.note) {
    return;
  }
  const usedSoFar = blocks.reduce((sum, block) => sum + block.height, 0) + blocks.length * 14;
  const reserveGroups = p.groups.length > 0 ? 105 : 12;
  const avail = CONTENT_BOTTOM - middleTop - usedSoFar - reserveGroups;
  const maxLines = avail >= 175 ? 4 : avail >= 115 ? 3 : 2;
  const startSize = maxLines >= 4 ? 32 : maxLines === 3 ? 28 : 24;
  const minSize = 19;
  const boxW = W - 160;
  const boxX = (W - boxW) / 2;
  const padX = template === 'coastal' ? 56 : 44;
  const padY = maxLines >= 3 ? 20 : 14;
  const weight = template === 'coastal' ? 600 : 700;
  const layout = layoutNoteLines(ctx, p.note, boxW - padX * 2, maxLines, startSize, minSize, weight);
  const textH = layout.lines.reduce((sum, line) => sum + (line === '' ? Math.round(layout.lineHeight * 0.55) : layout.lineHeight), 0);
  const is3d = template === 'arena3d' || template === 'grandslam' || template === 'palmcourt';
  const boxH = Math.max(60, textH + padY * 2);
  const totalH = boxH + (is3d ? 8 : 0);

  blocks.push({
    height: totalH,
    draw: (top) => {
      ctx.save();
      let textColor: string = PRO.offWhite;

      if (template === 'arena3d') {
        drawBevelSurface(
          ctx,
          () => chamferRect(ctx, boxX, top, boxW, boxH, 18),
          { x: boxX, y: top, w: boxW, h: boxH },
          {
            depth: 8,
            faceStops: [
              [0, 'rgba(16, 40, 92, 0.88)'],
              [1, 'rgba(5, 14, 38, 0.94)'],
            ],
            edgeStops: [
              [0, '#07132B'],
              [0.5, '#255294'],
              [1, '#061128'],
            ],
            rimTop: 'rgba(255, 255, 255, 0.52)',
            rimMid: 'rgba(255, 155, 26, 0.82)',
            rimBottom: 'rgba(10, 26, 62, 0.9)',
            rimWidth: 2.5,
            sheenAlpha: 0.14,
          },
        );
        textColor = '#EEF4FF';
      } else if (template === 'grandslam') {
        drawBevelSurface(
          ctx,
          () => chamferRect(ctx, boxX, top, boxW, boxH, 20),
          { x: boxX, y: top, w: boxW, h: boxH },
          {
            depth: 8,
            faceStops: [
              [0, 'rgba(20, 29, 50, 0.90)'],
              [1, 'rgba(7, 11, 22, 0.96)'],
            ],
            edgeStops: [
              [0, '#3C2708'],
              [0.5, '#B07B20'],
              [1, '#3C2708'],
            ],
            rimTop: 'rgba(255, 240, 184, 0.62)',
            rimMid: 'rgba(232, 179, 74, 0.82)',
            rimBottom: 'rgba(92, 58, 12, 0.85)',
            rimWidth: 2.5,
            sheenAlpha: 0.13,
          },
        );
        // Subtle gold diamond accent at top border center.
        polygon(ctx, [[CX, top - 6], [CX + 7, top], [CX, top + 6], [CX - 7, top]]);
        ctx.fillStyle = '#FFE799';
        ctx.fill();
        textColor = '#F5E7C4';
      } else if (template === 'palmcourt') {
        drawBevelSurface(
          ctx,
          () => roundRect(ctx, boxX, top, boxW, boxH, 26),
          { x: boxX, y: top, w: boxW, h: boxH },
          {
            depth: 8,
            faceStops: [
              [0, 'rgba(9, 64, 92, 0.85)'],
              [1, 'rgba(4, 28, 48, 0.92)'],
            ],
            edgeStops: [
              [0, '#021B2B'],
              [0.5, '#1A9BA6'],
              [1, '#021B2B'],
            ],
            rimTop: 'rgba(186, 250, 248, 0.62)',
            rimMid: 'rgba(41, 211, 200, 0.82)',
            rimBottom: 'rgba(5, 58, 76, 0.9)',
            rimWidth: 2.5,
            sheenAlpha: 0.16,
          },
        );
        textColor = '#F0FCFF';
      } else if (template === 'coastal') {
        roundRect(ctx, boxX, top, boxW, boxH, 18);
        ctx.fillStyle = 'rgba(4, 14, 36, 0.82)';
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = 'rgba(240, 106, 20, 0.72)';
        ctx.stroke();
        // Matching vertical editorial accent rules inside left & right edges.
        const ruleH = Math.max(24, boxH - 36);
        const ruleY = top + (boxH - ruleH) / 2;
        ctx.fillStyle = PRO.orangeEditorial;
        ctx.fillRect(boxX + 18, ruleY, 5, ruleH);
        ctx.fillRect(boxX + boxW - 23, ruleY, 5, ruleH);
        textColor = PRO.offWhite;
      } else if (template === 'court') {
        roundRect(ctx, boxX, top, boxW, boxH, 24);
        ctx.shadowColor = PRO.glow;
        ctx.shadowBlur = 22;
        ctx.fillStyle = 'rgba(6, 21, 51, 0.80)';
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.lineWidth = 3;
        ctx.strokeStyle = PRO.orangeLight;
        ctx.stroke();
        textColor = PRO.offWhite;
      } else if (template === 'angled') {
        glassPanel(ctx, boxX, top, boxW, boxH, 20);
        // Matching orange top accent bar.
        roundRect(ctx, CX - 64, top + 6, 128, 5, 3);
        ctx.fillStyle = PRO.orangeLight;
        ctx.fill();
        textColor = PRO.white;
      } else {
        // classic (Stadium)
        roundRect(ctx, boxX, top, boxW, boxH, 22);
        paintPanel(ctx, 'glass', top, boxH, false);
        textColor = PRO.offWhite;
      }

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = textColor;
      ctx.font = flyerFont(weight, layout.size);
      let ty = top + (boxH - textH) / 2;
      for (const line of layout.lines) {
        if (line === '') {
          ty += Math.round(layout.lineHeight * 0.55);
        } else {
          ctx.fillText(line, CX, ty + layout.lineHeight / 2, boxW - padX * 2);
          ty += layout.lineHeight;
        }
      }
      ctx.restore();
    },
  });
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
  maybePushCustomNoteBlock(ctx, p, blocks, middleTop, 'classic');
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

  maybePushCustomNoteBlock(ctx, p, blocks, middleTop, 'angled');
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
  maybePushCustomNoteBlock(ctx, p, blocks, y, 'court');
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
  maybePushCustomNoteBlock(ctx, p, blocks, y, 'coastal');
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

/* ------------------------------------------------------------------ */
/* 3D-depth primitives (extruded typography, bevel surfaces, depth)    */
/* ------------------------------------------------------------------ */

/** Chamfered (octagonal) rectangle for architectural / sports-broadcast 3D plaques. */
function chamferRect(ctx: Ctx, x: number, y: number, w: number, h: number, cut: number): void {
  const c = Math.min(cut, w / 3, h / 3);
  polygon(ctx, [
    [x + c, y],
    [x + w - c, y],
    [x + w, y + c],
    [x + w, y + h - c],
    [x + w - c, y + h],
    [x + c, y + h],
    [x, y + h - c],
    [x, y + c],
  ]);
}

interface BevelSurfaceOptions {
  depth: number;
  faceStops: Array<[number, string]>;
  edgeStops: Array<[number, string]>;
  rimTop: string;
  rimMid: string;
  rimBottom: string;
  rimWidth?: number;
  sheenAlpha?: number;
  glowColor?: string;
  innerBorder?: string;
}

/**
 * Renders a floating physical 3D surface: deep floating drop shadow, multi-step solid bottom
 * extrusion slab, directional lit front face, diagonal glass specular sheen, and top-lit rim.
 */
function drawBevelSurface(
  ctx: Ctx,
  tracePath: () => void,
  bounds: { x: number; y: number; w: number; h: number },
  opts: BevelSurfaceOptions,
): void {
  const { x, y, w, h } = bounds;
  const depth = Math.max(2, Math.round(opts.depth));

  // 1. Deep floating cast shadow behind the slab.
  ctx.save();
  ctx.translate(0, depth + 4);
  tracePath();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
  ctx.shadowBlur = 42;
  ctx.shadowOffsetY = 18;
  ctx.fillStyle = 'rgba(2, 6, 18, 0.9)';
  ctx.fill();
  ctx.restore();

  // 2. Solid 3D extrusion slab (metallic / dark glass bottom thickness).
  const edgeGrad = ctx.createLinearGradient(x, y, x + w, y);
  for (const [stop, color] of opts.edgeStops) {
    edgeGrad.addColorStop(stop, color);
  }
  ctx.save();
  for (let k = depth; k >= 1; k -= 1) {
    ctx.save();
    ctx.translate(0, k);
    tracePath();
    ctx.fillStyle = edgeGrad;
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  // 3. Optional outer ambient rim glow + front face gradient.
  ctx.save();
  tracePath();
  if (opts.glowColor) {
    ctx.shadowColor = opts.glowColor;
    ctx.shadowBlur = 28;
  }
  const faceGrad = ctx.createLinearGradient(x, y, x + w * 0.25, y + h);
  for (const [stop, color] of opts.faceStops) {
    faceGrad.addColorStop(stop, color);
  }
  ctx.fillStyle = faceGrad;
  ctx.fill();
  ctx.shadowBlur = 0;

  // 4. Diagonal specular glass reflection clipped to the front face.
  const sheen = opts.sheenAlpha ?? 0.16;
  if (sheen > 0) {
    ctx.save();
    ctx.clip();
    const gloss = ctx.createLinearGradient(x, y, x + w * 0.58, y + h * 0.92);
    gloss.addColorStop(0, `rgba(255, 255, 255, ${sheen})`);
    gloss.addColorStop(0.36, `rgba(255, 255, 255, ${(sheen * 0.32).toFixed(3)})`);
    gloss.addColorStop(0.55, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = gloss;
    ctx.fillRect(x - 20, y - 20, w + 40, h + 40);

    // Crisp specular light bar along the top interior edge.
    const topLip = ctx.createLinearGradient(x, y, x, y + 18);
    topLip.addColorStop(0, `rgba(255, 255, 255, ${(sheen * 1.45).toFixed(3)})`);
    topLip.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = topLip;
    ctx.fillRect(x, y, w, 18);
    ctx.restore();
  }

  // 5. Top-lit metallic bevel stroke.
  const rimGrad = ctx.createLinearGradient(x, y, x, y + h);
  rimGrad.addColorStop(0, opts.rimTop);
  rimGrad.addColorStop(0.45, opts.rimMid);
  rimGrad.addColorStop(1, opts.rimBottom);
  ctx.lineWidth = opts.rimWidth ?? 3.5;
  ctx.strokeStyle = rimGrad;
  ctx.stroke();

  if (opts.innerBorder) {
    ctx.save();
    ctx.clip();
    ctx.lineWidth = 8;
    ctx.strokeStyle = opts.innerBorder;
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

interface ExtrudedHeadlinePalette {
  baseTop: string;
  baseMid: string;
  baseBottom: string;
  baseExtrudeDeep: string;
  baseExtrudeMid: string;
  accentTop: string;
  accentMid: string;
  accentBottom: string;
  accentExtrudeDeep: string;
  accentExtrudeMid: string;
  accentGlow: string;
  steps?: number;
}

/**
 * Draws sculpted 3D extruded two-tone typography with multi-step solid depth, metallic face
 * gradient, ambient ground shadow, and top-lit edge gleam.
 */
function drawExtrudedHeadline(
  ctx: Ctx,
  layout: HeadlineLayout,
  x: number,
  top: number,
  align: 'center' | 'left',
  palette: ExtrudedHeadlinePalette,
): number {
  const steps = palette.steps ?? 8;
  ctx.textBaseline = 'middle';
  ctx.font = headlineFont(layout.size);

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
    const startX = align === 'center' ? x - total / 2 : x;

    const drawSegment = (
      segText: string,
      segX: number,
      topColor: string,
      midColor: string,
      bottomColor: string,
      extDeep: string,
      extMid: string,
      glow: string | null,
    ) => {
      if (!segText) return;
      ctx.save();
      ctx.textAlign = 'left';
      ctx.font = headlineFont(layout.size);

      // Ambient cast shadow beneath the deepest 3D layer.
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.78)';
      ctx.shadowBlur = 24;
      ctx.shadowOffsetX = steps * 1.1;
      ctx.shadowOffsetY = steps * 1.8 + 6;
      ctx.fillStyle = extDeep;
      ctx.fillText(segText, segX, cy);
      ctx.restore();

      // Solid 3D extrusion stack from back to front.
      for (let s = steps; s >= 1; s -= 1) {
        ctx.fillStyle = s > Math.ceil(steps / 2) ? extDeep : extMid;
        ctx.fillText(segText, segX + s * 0.9, cy + s * 1.65);
      }

      // Crisp specular highlight rim just above the top bevel.
      ctx.fillStyle = 'rgba(255, 255, 255, 0.48)';
      ctx.fillText(segText, segX - 0.5, cy - 1.8);

      // Front metallic / glossy face gradient.
      const face = ctx.createLinearGradient(0, cy - layout.size * 0.52, 0, cy + layout.size * 0.52);
      face.addColorStop(0, topColor);
      face.addColorStop(0.52, midColor);
      face.addColorStop(1, bottomColor);
      if (glow) {
        ctx.shadowColor = glow;
        ctx.shadowBlur = 20;
      }
      ctx.fillStyle = face;
      ctx.fillText(segText, segX, cy);
      ctx.restore();
    };

    drawSegment(
      lead,
      startX,
      palette.baseTop,
      palette.baseMid,
      palette.baseBottom,
      palette.baseExtrudeDeep,
      palette.baseExtrudeMid,
      null,
    );
    drawSegment(
      accent,
      startX + leadW,
      palette.accentTop,
      palette.accentMid,
      palette.accentBottom,
      palette.accentExtrudeDeep,
      palette.accentExtrudeMid,
      palette.accentGlow,
    );
  });

  return layout.lines.length * layout.lineHeight;
}

/** 3D sculpted club medallion logo with solid rim thickness, ambient shadow, and top gloss. */
function draw3dLogo(
  ctx: Ctx,
  logo: Logo,
  brand: string,
  cy: number,
  radius: number,
  opts: { ring: string; rimDark: string; halo: string },
): void {
  ctx.save();
  // Soft atmospheric halo.
  const halo = ctx.createRadialGradient(CX, cy, radius * 0.65, CX, cy, radius * 1.8);
  halo.addColorStop(0, opts.halo);
  halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(CX - radius * 1.9, cy - radius * 1.9, radius * 3.8, radius * 3.8);

  // Floating shadow + solid 3D medallion depth rim.
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
  ctx.shadowBlur = 32;
  ctx.shadowOffsetY = 16;
  ctx.fillStyle = opts.rimDark;
  ctx.beginPath();
  ctx.arc(CX, cy + 8, radius + 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  for (let k = 7; k >= 1; k -= 1) {
    ctx.fillStyle = opts.rimDark;
    ctx.beginPath();
    ctx.arc(CX, cy + k, radius + 4, 0, Math.PI * 2);
    ctx.fill();
  }

  drawLogoBadge(ctx, logo ?? null, CX, cy, radius, { ring: opts.ring, ringWidth: 6 });

  // Subtle glossy crescent highlight on upper rim.
  ctx.beginPath();
  ctx.arc(CX, cy, radius + 2, -Math.PI * 0.85, -Math.PI * 0.15);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 3;
  ctx.stroke();

  if (!hasLogo(logo)) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.7)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 4;
    ctx.fillStyle = PRO.white;
    ctx.font = flyerFont(900, 42);
    ctx.fillText(brand, CX, cy + radius + 42);
  }
  ctx.restore();
}

interface Pill3dOptions extends PillOptions {
  depth?: number;
  chamfer?: number;
  surface: BevelSurfaceOptions;
  iconColor: string;
}

/** Floating 3D extruded pill with bevel slab, specular gloss, and crisp centered icon + label. */
function draw3dPill(ctx: Ctx, text: string, cx: number, cy: number, o: Pill3dOptions): number {
  const m = pillMetrics(ctx, text, o);
  const slant = o.slant ?? 0;
  const x = cx - m.width / 2;
  const y = cy - o.height / 2;
  const trace = () => {
    if (slant !== 0) {
      slantRect(ctx, x, y, m.width, o.height, slant);
    } else if (o.chamfer) {
      chamferRect(ctx, x, y, m.width, o.height, o.chamfer);
    } else {
      roundRect(ctx, x, y, m.width, o.height, o.height / 2);
    }
  };
  drawBevelSurface(ctx, trace, { x, y, w: m.width + Math.abs(slant), h: o.height }, o.surface);

  const color = pillTextColor(o.style, o.textColor);
  const contentLeft = x + slant / 2 + m.padX;
  const contentWidth = m.width - m.padX * 2;
  const groupWidth = m.iconBox + m.gap + m.textWidth;
  let cursor = contentLeft + Math.max(0, (contentWidth - groupWidth) / 2);
  if (o.icon) {
    drawIcon(ctx, o.icon, cursor + m.iconBox / 2, cy, m.iconBox * 0.92, o.iconColor);
    cursor += m.iconBox + m.gap;
  }
  ctx.save();
  ctx.font = flyerFont(800, m.size, o.italic ?? false);
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, cursor, cy + m.size * 0.03, Math.max(10, m.textWidth));
  ctx.restore();
  return m.width;
}

/** Tactile 3D-lifted group chips with solid bottom bevel, drop shadow, and top gloss highlight. */
function draw3dChips(
  ctx: Ctx,
  p: Prepared,
  chips: FlyerChipLayout | null,
  theme: ChipTheme,
  top: number,
  fallbackRim: string,
  fallbackEdge: string,
): number {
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
      const normalizedColor = sanitizeGroupColor(color);
      const style = normalizedColor ? GROUP_COLOR_STYLES[normalizedColor] : null;
      const r = chips.chipHeight / 2;

      // Shadow + 5px 3D bottom ledge.
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.58)';
      ctx.shadowBlur = 16;
      ctx.shadowOffsetY = 8;
      roundRect(ctx, x, y + 5, chip.width, chips.chipHeight, r);
      ctx.fillStyle = style ? 'rgba(4, 12, 32, 0.85)' : fallbackEdge;
      ctx.fill();
      ctx.restore();

      // Main chip face + subtle top-half glass sheen.
      ctx.save();
      roundRect(ctx, x, y, chip.width, chips.chipHeight, r);
      ctx.fillStyle = style ? style.bg : 'rgba(12, 28, 64, 0.82)';
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.fillRect(x, y, chip.width, chips.chipHeight * 0.44);
      ctx.restore();
      ctx.lineWidth = 3;
      ctx.strokeStyle = style ? 'rgba(255, 255, 255, 0.65)' : fallbackRim;
      ctx.stroke();

      ctx.fillStyle = style ? style.fg : PRO.white;
      ctx.font = font;
      ctx.fillText(chip.label, x + chip.width / 2, y + chips.chipHeight / 2 + chips.fontSize * 0.04);
      ctx.restore();
      x += chip.width + chips.gap;
    }
    y += chips.chipHeight + chips.gap;
  }
  return chipsHeight(chips);
}

interface DepthQrOptions {
  chamfer?: number;
  radius?: number;
  surface: BevelSurfaceOptions;
  bracketColor?: string;
  hintColor: string;
}

/** Floating 3D QR showcase card positioned at QR_TOP with recessed QR frame and glowing bezel. */
function drawDepthQrCard(ctx: Ctx, p: Prepared, content: FlyerContent, opts: DepthQrOptions): void {
  const qrMatrix = content.link ? qrEncode(content.link.url) : null;
  if (!qrMatrix || !content.link) {
    return;
  }
  const x = 84;
  const w = W - 168;
  const top = QR_TOP;
  const h = QR_HEIGHT;
  const trace = () => {
    if (opts.chamfer) {
      chamferRect(ctx, x, top, w, h, opts.chamfer);
    } else {
      roundRect(ctx, x, top, w, h, opts.radius ?? 32);
    }
  };
  drawBevelSurface(ctx, trace, { x, y: top, w, h }, opts.surface);

  if (opts.bracketColor) {
    ctx.save();
    ctx.strokeStyle = opts.bracketColor;
    ctx.lineWidth = 7;
    ctx.shadowColor = opts.bracketColor;
    ctx.shadowBlur = 16;
    const c = 46;
    const o = 10;
    const corners: Array<Array<[number, number]>> = [
      [[x - o, top + c], [x - o, top - o], [x + c, top - o]],
      [[x + w - c, top - o], [x + w + o, top - o], [x + w + o, top + c]],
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

  // Recessed shadow frame behind the QR code for crisp 3D depth separation.
  const qrPadY = 18;
  const qrSize = h - qrPadY * 2;
  const qrX = x + 30;
  const qrY = top + qrPadY;
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 8;
  roundRect(ctx, qrX - 4, qrY - 4, qrSize + 8, qrSize + 8, 22);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.fill();
  ctx.restore();
  drawQr(ctx, qrMatrix, qrX, qrY, qrSize);

  // Localized QR callout text with template-specific accent color.
  const textX = qrX + qrSize + 36;
  const textRight = x + w - 34;
  const textW = textRight - textX;
  const textCx = textX + textW / 2;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const hintFont = flyerFont(800, 38);
  const hintLines = wrapFlyerText(content.scanHint, hintFont, textW, p.measurer).slice(0, 3);
  const urlFontSize = fitText(ctx, content.link.display, textW, 700, 34, 22);
  const urlLines = wrapFlyerText(content.link.display, flyerFont(700, urlFontSize), textW, p.measurer).slice(0, 4);
  const hintLH = 48;
  const urlLH = Math.round(urlFontSize * 1.3);
  const blockH = hintLines.length * hintLH + 22 + urlLines.length * urlLH;
  let ty = top + (h - blockH) / 2;
  ctx.fillStyle = opts.hintColor;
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
  ctx.restore();
}

/** 3D floating footer plaque with bottom depth edge and tapered luminous side wings. */
function draw3dFooter(ctx: Ctx, footer: string, accent: string, edgeDark: string): void {
  ctx.save();
  ctx.font = flyerFont(800, 31);
  const fw = ctx.measureText(footer).width;
  const pillW = Math.min(W - 180, fw + 210);
  const px = CX - pillW / 2;
  const py = FOOTER_Y - 28;
  drawBevelSurface(
    ctx,
    () => roundRect(ctx, px, py, pillW, 56, 28),
    { x: px, y: py, w: pillW, h: 56 },
    {
      depth: 5,
      faceStops: [
        [0, 'rgba(12, 26, 62, 0.90)'],
        [1, 'rgba(4, 10, 28, 0.94)'],
      ],
      edgeStops: [
        [0, edgeDark],
        [0.5, accent],
        [1, edgeDark],
      ],
      rimTop: 'rgba(255, 255, 255, 0.55)',
      rimMid: accent,
      rimBottom: edgeDark,
      rimWidth: 2.5,
      sheenAlpha: 0.14,
    },
  );
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PRO.white;
  ctx.fillText(footer, CX, FOOTER_Y, pillW - 120);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(CX + side * (fw / 2 + 22), FOOTER_Y);
    ctx.lineTo(CX + side * (fw / 2 + 74), FOOTER_Y);
    ctx.stroke();
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* Template 5 - arena3d: Championship Floodlight 3D Bevel              */
/* ------------------------------------------------------------------ */

function drawArena3d(ctx: Ctx, content: FlyerContent, logo: Logo, background: FlyerBackground): void {
  const p = prepare(ctx, content);
  drawBackground(ctx, background, 'arena3d');

  // Subtle translucent volumetric spotlight sheen behind the floating 3D panels.
  ctx.save();
  const beam = ctx.createLinearGradient(0, 60, 740, 1180);
  beam.addColorStop(0, 'rgba(145, 205, 255, 0.14)');
  beam.addColorStop(0.55, 'rgba(255, 165, 60, 0.05)');
  beam.addColorStop(1, 'rgba(0, 0, 0, 0)');
  polygon(ctx, [[0, 0], [340, 0], [880, 1140], [220, 1140]]);
  ctx.fillStyle = beam;
  ctx.fill();
  ctx.restore();

  draw3dLogo(ctx, logo, content.brand, 148, 100, {
    ring: '#FF9B1A',
    rimDark: '#7A3200',
    halo: 'rgba(255, 138, 0, 0.34)',
  });
  const logoBottom = hasLogo(logo) ? 260 : 300;

  // Floating chamfered 3D glass hero stage with 14px solid metallic bevel depth.
  const frameW = 916;
  const frameX = (W - frameW) / 2;
  const headline = layoutHeadline(ctx, p.title, frameW - 128, 112, 52, 3);
  const subH = p.subtitle ? 58 : 0;
  const frameH = 56 + headline.lines.length * headline.lineHeight + subH + 26;
  const frameTop = logoBottom + 24;

  drawBevelSurface(
    ctx,
    () => chamferRect(ctx, frameX, frameTop, frameW, frameH, 30),
    { x: frameX, y: frameTop, w: frameW, h: frameH },
    {
      depth: 14,
      faceStops: [
        [0, 'rgba(16, 40, 92, 0.88)'],
        [0.52, 'rgba(7, 22, 56, 0.90)'],
        [1, 'rgba(4, 12, 34, 0.95)'],
      ],
      edgeStops: [
        [0, '#07142E'],
        [0.32, '#2B5AA0'],
        [0.62, '#FF9B1A'],
        [1, '#08142E'],
      ],
      rimTop: 'rgba(255, 255, 255, 0.65)',
      rimMid: '#FF9B1A',
      rimBottom: '#6E2F00',
      rimWidth: 3.5,
      sheenAlpha: 0.18,
      glowColor: 'rgba(255, 138, 0, 0.36)',
      innerBorder: 'rgba(120, 185, 255, 0.12)',
    },
  );

  // Subtle glowing orange top accent bar recessed into the hero stage.
  ctx.save();
  roundRect(ctx, CX - 110, frameTop + 14, 220, 7, 4);
  const topBarGrad = ctx.createLinearGradient(CX - 110, 0, CX + 110, 0);
  topBarGrad.addColorStop(0, '#FF7A00');
  topBarGrad.addColorStop(0.5, '#FFE08A');
  topBarGrad.addColorStop(1, '#FF7A00');
  ctx.fillStyle = topBarGrad;
  ctx.fill();
  ctx.restore();

  drawExtrudedHeadline(ctx, headline, CX, frameTop + 50, 'center', {
    baseTop: '#FFFFFF',
    baseMid: '#EEF4FF',
    baseBottom: '#B8CCF2',
    baseExtrudeDeep: '#040B20',
    baseExtrudeMid: '#18376F',
    accentTop: '#FFE799',
    accentMid: '#FFA024',
    accentBottom: '#E05B00',
    accentExtrudeDeep: '#4B1D00',
    accentExtrudeMid: '#9E4100',
    accentGlow: 'rgba(255, 138, 0, 0.55)',
    steps: 8,
  });

  if (p.subtitle) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#D9E8FF';
    const size = fitText(ctx, p.subtitle, frameW - 150, 700, 38, 24);
    ctx.font = flyerFont(700, size, true);
    ctx.fillText(
      p.subtitle,
      CX,
      frameTop + 50 + headline.lines.length * headline.lineHeight + subH / 2 + 4,
      frameW - 150,
    );
    ctx.restore();
  }

  const orange3d: BevelSurfaceOptions = {
    depth: 10,
    faceStops: [
      [0, '#FFC457'],
      [0.45, '#FF9412'],
      [1, '#D85800'],
    ],
    edgeStops: [
      [0, '#5E2200'],
      [0.5, '#A84200'],
      [1, '#4A1800'],
    ],
    rimTop: '#FFF3C4',
    rimMid: '#FFB647',
    rimBottom: '#8C3500',
    rimWidth: 3,
    sheenAlpha: 0.24,
    glowColor: 'rgba(255, 138, 0, 0.45)',
  };

  const glass3d: BevelSurfaceOptions = {
    depth: 8,
    faceStops: [
      [0, 'rgba(18, 44, 96, 0.90)'],
      [1, 'rgba(5, 16, 42, 0.94)'],
    ],
    edgeStops: [
      [0, '#07132B'],
      [0.5, '#255294'],
      [1, '#061128'],
    ],
    rimTop: 'rgba(255, 255, 255, 0.55)',
    rimMid: 'rgba(255, 155, 26, 0.85)',
    rimBottom: 'rgba(10, 26, 62, 0.9)',
    rimWidth: 3,
    sheenAlpha: 0.16,
  };

  const blocks: MiddleBlock[] = [];
  if (p.dateText) {
    blocks.push({
      height: 106,
      draw: (top) => {
        draw3dPill(ctx, p.dateText, CX, top + 48, {
          style: 'orange',
          icon: 'calendar',
          chamfer: 22,
          height: 96,
          fontSize: 45,
          maxWidth: 920,
          italic: true,
          surface: orange3d,
          iconColor: PRO.navyDeep,
        });
      },
    });
  }
  if (p.timeText || p.formatText) {
    blocks.push({
      height: 94,
      draw: (top) => {
        const cy = top + 43;
        if (p.timeText && p.formatText) {
          const timeOpt: Pill3dOptions = {
            style: 'glass',
            icon: 'clock',
            chamfer: 18,
            height: 84,
            fontSize: 40,
            maxWidth: 430,
            surface: glass3d,
            iconColor: '#FFB038',
          };
          const fmtOpt: Pill3dOptions = {
            style: 'glass',
            chamfer: 18,
            height: 84,
            fontSize: 38,
            maxWidth: 468,
            textColor: '#FFB84D',
            surface: glass3d,
            iconColor: '#FFB038',
          };
          const tw = measurePill(ctx, p.timeText, timeOpt);
          const fw = measurePill(ctx, p.formatText, fmtOpt);
          const gap = 22;
          const left = CX - (tw + gap + fw) / 2;
          draw3dPill(ctx, p.timeText, left + tw / 2, cy, timeOpt);
          draw3dPill(ctx, p.formatText, left + tw + gap + fw / 2, cy, fmtOpt);
        } else if (p.timeText) {
          draw3dPill(ctx, p.timeText, CX, cy, {
            style: 'glass',
            icon: 'clock',
            chamfer: 18,
            height: 84,
            fontSize: 40,
            maxWidth: 700,
            surface: glass3d,
            iconColor: '#FFB038',
          });
        } else {
          draw3dPill(ctx, p.formatText, CX, cy, {
            style: 'glass',
            chamfer: 18,
            height: 84,
            fontSize: 38,
            maxWidth: 860,
            textColor: '#FFB84D',
            surface: glass3d,
            iconColor: '#FFB038',
          });
        }
      },
    });
  }
  if (p.venue) {
    blocks.push({
      height: 48,
      draw: (top) => {
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.shadowColor = 'rgba(0, 0, 0, 0.75)';
        ctx.shadowBlur = 10;
        ctx.fillStyle = '#D9E8FF';
        const size = fitText(ctx, p.venue, 880, 700, 35, 24);
        ctx.font = flyerFont(700, size);
        ctx.fillText(p.venue, CX, top + 24, 880);
        ctx.restore();
      },
    });
  }

  const middleTop = frameTop + frameH + 22;
  maybePushCustomNoteBlock(ctx, p, blocks, middleTop, 'arena3d');
  const theme: ChipTheme = { align: 'center', left: 80, width: W - 160 };
  const fixed = blocks.reduce((s, b) => s + b.height, 0) + blocks.length * 28;
  const headingH = 54;
  const chips = layoutChips(p, theme, Math.floor((CONTENT_BOTTOM - middleTop - fixed - headingH - 40) / 78));
  if (chips && p.groups.length > 0) {
    blocks.push({
      height: headingH + chipsHeight(chips),
      draw: (top) => {
        drawGroupsHeading(ctx, content, top + headingH / 2, '#FFB038');
        draw3dChips(ctx, p, chips, theme, top + headingH, '#FF9B1A', '#071430');
      },
    });
  }
  stackBlocks(blocks, middleTop, CONTENT_BOTTOM, 14);

  drawDepthQrCard(ctx, p, content, {
    chamfer: 26,
    bracketColor: '#FF9B1A',
    hintColor: '#FFB84D',
    surface: {
      depth: 12,
      faceStops: [
        [0, 'rgba(12, 30, 72, 0.92)'],
        [1, 'rgba(4, 12, 34, 0.96)'],
      ],
      edgeStops: [
        [0, '#07142E'],
        [0.5, '#C45B00'],
        [1, '#07142E'],
      ],
      rimTop: 'rgba(255, 255, 255, 0.6)',
      rimMid: '#FF9B1A',
      rimBottom: '#7A3200',
      rimWidth: 3.5,
      sheenAlpha: 0.14,
      glowColor: 'rgba(255, 138, 0, 0.35)',
    },
  });
  draw3dFooter(ctx, content.footer, '#FF9B1A', '#5C2600');
}

/* ------------------------------------------------------------------ */
/* Template 6 - grandslam: Sculpted Gold Championship 3D               */
/* ------------------------------------------------------------------ */

function drawGrandSlam(ctx: Ctx, content: FlyerContent, logo: Logo, background: FlyerBackground): void {
  const p = prepare(ctx, content);
  drawBackground(ctx, background, 'grandslam');

  // Subtle architectural outer hairline gold frame for gala depth.
  ctx.save();
  const outerRim = ctx.createLinearGradient(0, 44, 0, 1480);
  outerRim.addColorStop(0, 'rgba(255, 232, 160, 0.42)');
  outerRim.addColorStop(0.55, 'rgba(218, 162, 62, 0.24)');
  outerRim.addColorStop(1, 'rgba(218, 162, 62, 0)');
  chamferRect(ctx, 44, 44, W - 88, 1440, 26);
  ctx.lineWidth = 2;
  ctx.strokeStyle = outerRim;
  ctx.stroke();
  ctx.restore();

  draw3dLogo(ctx, logo, content.brand, 146, 98, {
    ring: '#F4C763',
    rimDark: '#6B4509',
    halo: 'rgba(244, 199, 99, 0.36)',
  });
  const logoBottom = hasLogo(logo) ? 256 : 296;

  // Sculpted double-bezel obsidian & brushed-gold championship hero crest.
  const frameW = 910;
  const frameX = (W - frameW) / 2;
  const headline = layoutHeadline(ctx, p.title, frameW - 140, 114, 52, 3);
  const subH = p.subtitle ? 56 : 0;
  const frameH = 66 + headline.lines.length * headline.lineHeight + subH + 26;
  const frameTop = logoBottom + 24;

  drawBevelSurface(
    ctx,
    () => chamferRect(ctx, frameX, frameTop, frameW, frameH, 34),
    { x: frameX, y: frameTop, w: frameW, h: frameH },
    {
      depth: 14,
      faceStops: [
        [0, 'rgba(18, 26, 46, 0.90)'],
        [0.5, 'rgba(10, 15, 28, 0.94)'],
        [1, 'rgba(5, 8, 18, 0.97)'],
      ],
      edgeStops: [
        [0, '#4A2F06'],
        [0.25, '#D49E3B'],
        [0.5, '#FFF0B8'],
        [0.75, '#C48B28'],
        [1, '#4A2F06'],
      ],
      rimTop: '#FFF3C4',
      rimMid: '#E8B34A',
      rimBottom: '#8C5B12',
      rimWidth: 4.5,
      sheenAlpha: 0.15,
      glowColor: 'rgba(242, 192, 87, 0.32)',
      innerBorder: 'rgba(242, 192, 87, 0.16)',
    },
  );

  // Ornamental gold diamond crest divider at the top of the hero plaque.
  ctx.save();
  const crestY = frameTop + 26;
  const wingGrad = ctx.createLinearGradient(CX - 200, crestY, CX + 200, crestY);
  wingGrad.addColorStop(0, 'rgba(242, 192, 87, 0)');
  wingGrad.addColorStop(0.5, '#FFE8A3');
  wingGrad.addColorStop(1, 'rgba(242, 192, 87, 0)');
  ctx.strokeStyle = wingGrad;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(CX - 200, crestY);
  ctx.lineTo(CX - 22, crestY);
  ctx.moveTo(CX + 22, crestY);
  ctx.lineTo(CX + 200, crestY);
  ctx.stroke();
  polygon(ctx, [[CX, crestY - 11], [CX + 12, crestY], [CX, crestY + 11], [CX - 12, crestY]]);
  ctx.fillStyle = '#FFE799';
  ctx.fill();
  ctx.restore();

  drawExtrudedHeadline(ctx, headline, CX, frameTop + 56, 'center', {
    baseTop: '#FFFFFF',
    baseMid: '#F8F4EA',
    baseBottom: '#D6CCB6',
    baseExtrudeDeep: '#1A1308',
    baseExtrudeMid: '#4A3A20',
    accentTop: '#FFF6D1',
    accentMid: '#F3C355',
    accentBottom: '#C08018',
    accentExtrudeDeep: '#3E2504',
    accentExtrudeMid: '#8A560E',
    accentGlow: 'rgba(243, 195, 85, 0.50)',
    steps: 9,
  });

  if (p.subtitle) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#EDE2C8';
    const size = fitText(ctx, p.subtitle, frameW - 150, 700, 38, 24);
    ctx.font = flyerFont(700, size, true);
    ctx.fillText(
      p.subtitle,
      CX,
      frameTop + 56 + headline.lines.length * headline.lineHeight + subH / 2 + 4,
      frameW - 150,
    );
    ctx.restore();
  }

  const goldPlaque: BevelSurfaceOptions = {
    depth: 10,
    faceStops: [
      [0, '#FFF1BD'],
      [0.42, '#F0BE52'],
      [1, '#BA7B16'],
    ],
    edgeStops: [
      [0, '#4E2F05'],
      [0.5, '#9B6410'],
      [1, '#4E2F05'],
    ],
    rimTop: '#FFFBE6',
    rimMid: '#F7D278',
    rimBottom: '#784A0A',
    rimWidth: 3,
    sheenAlpha: 0.28,
    glowColor: 'rgba(243, 195, 85, 0.38)',
  };

  const obsidianPlaque: BevelSurfaceOptions = {
    depth: 8,
    faceStops: [
      [0, 'rgba(20, 29, 50, 0.92)'],
      [1, 'rgba(7, 11, 22, 0.96)'],
    ],
    edgeStops: [
      [0, '#3C2708'],
      [0.5, '#B07B20'],
      [1, '#3C2708'],
    ],
    rimTop: 'rgba(255, 240, 184, 0.65)',
    rimMid: 'rgba(232, 179, 74, 0.85)',
    rimBottom: 'rgba(92, 58, 12, 0.85)',
    rimWidth: 2.5,
    sheenAlpha: 0.14,
  };

  const blocks: MiddleBlock[] = [];
  // Layered Z-depth date + recessed time/format plaque pair.
  const subDetails = [p.timeText, p.formatText].filter(Boolean).join('   ·   ');
  if (p.dateText && subDetails) {
    blocks.push({
      height: 186,
      draw: (top) => {
        // Lower recessed obsidian bar sits physically behind the elevated gold date plaque.
        draw3dPill(ctx, subDetails, CX, top + 132, {
          style: 'glass',
          icon: p.timeText ? 'clock' : undefined,
          chamfer: 18,
          height: 84,
          fontSize: 38,
          maxWidth: 880,
          textColor: '#F5E7C4',
          surface: obsidianPlaque,
          iconColor: '#F3C355',
        });
        // Elevated brushed-gold date plaque casts shadow onto the lower bar.
        draw3dPill(ctx, p.dateText, CX, top + 48, {
          style: 'orange',
          icon: 'calendar',
          chamfer: 22,
          height: 94,
          fontSize: 44,
          maxWidth: 920,
          italic: true,
          textColor: '#120D05',
          surface: goldPlaque,
          iconColor: '#120D05',
        });
      },
    });
  } else if (p.dateText) {
    blocks.push({
      height: 106,
      draw: (top) => {
        draw3dPill(ctx, p.dateText, CX, top + 48, {
          style: 'orange',
          icon: 'calendar',
          chamfer: 22,
          height: 94,
          fontSize: 44,
          maxWidth: 920,
          italic: true,
          textColor: '#120D05',
          surface: goldPlaque,
          iconColor: '#120D05',
        });
      },
    });
  } else if (subDetails) {
    blocks.push({
      height: 94,
      draw: (top) => {
        draw3dPill(ctx, subDetails, CX, top + 44, {
          style: 'glass',
          icon: p.timeText ? 'clock' : undefined,
          chamfer: 18,
          height: 84,
          fontSize: 38,
          maxWidth: 880,
          textColor: '#F5E7C4',
          surface: obsidianPlaque,
          iconColor: '#F3C355',
        });
      },
    });
  }

  if (p.venue) {
    blocks.push({
      height: 46,
      draw: (top) => {
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.shadowColor = 'rgba(0, 0, 0, 0.8)';
        ctx.shadowBlur = 10;
        ctx.fillStyle = '#EFE3C6';
        const size = fitText(ctx, p.venue, 880, 700, 34, 24);
        ctx.font = flyerFont(700, size);
        ctx.fillText(p.venue, CX, top + 23, 880);
        ctx.restore();
      },
    });
  }

  const middleTop = frameTop + frameH + 22;
  maybePushCustomNoteBlock(ctx, p, blocks, middleTop, 'grandslam');
  const theme: ChipTheme = { align: 'center', left: 80, width: W - 160 };
  const fixed = blocks.reduce((s, b) => s + b.height, 0) + blocks.length * 26;
  const headingH = 54;
  const chips = layoutChips(p, theme, Math.floor((CONTENT_BOTTOM - middleTop - fixed - headingH - 40) / 78));
  if (chips && p.groups.length > 0) {
    blocks.push({
      height: headingH + chipsHeight(chips),
      draw: (top) => {
        drawGroupsHeading(ctx, content, top + headingH / 2, '#F3C355');
        draw3dChips(ctx, p, chips, theme, top + headingH, '#E8B34A', '#3B2608');
      },
    });
  }
  stackBlocks(blocks, middleTop, CONTENT_BOTTOM, 14);

  drawDepthQrCard(ctx, p, content, {
    chamfer: 28,
    hintColor: '#F3C355',
    surface: {
      depth: 12,
      faceStops: [
        [0, 'rgba(18, 25, 44, 0.94)'],
        [1, 'rgba(6, 9, 20, 0.97)'],
      ],
      edgeStops: [
        [0, '#4A2F06'],
        [0.5, '#E2AA3F'],
        [1, '#4A2F06'],
      ],
      rimTop: '#FFF3C4',
      rimMid: '#E8B34A',
      rimBottom: '#8C5B12',
      rimWidth: 4,
      sheenAlpha: 0.14,
      glowColor: 'rgba(242, 192, 87, 0.30)',
      innerBorder: 'rgba(242, 192, 87, 0.16)',
    },
  });
  draw3dFooter(ctx, content.footer, '#E8B34A', '#4A2F06');
}

/* ------------------------------------------------------------------ */
/* Template 7 - palmcourt: Coastal Twilight 3D Parallax                */
/* ------------------------------------------------------------------ */

function drawPalmCourt(ctx: Ctx, content: FlyerContent, logo: Logo, background: FlyerBackground): void {
  const p = prepare(ctx, content);
  drawBackground(ctx, background, 'palmcourt');

  draw3dLogo(ctx, logo, content.brand, 146, 100, {
    ring: '#FF8A3D',
    rimDark: '#05445E',
    halo: 'rgba(38, 208, 206, 0.30)',
  });
  let y = hasLogo(logo) ? 276 : 316;

  // Open-air 3D extruded headline floating cleanly between the foreground palm silhouettes.
  const headline = layoutHeadline(ctx, p.title, 900, 126, 54, 3);
  drawExtrudedHeadline(ctx, headline, CX, y, 'center', {
    baseTop: '#FFFFFF',
    baseMid: '#F2FAFF',
    baseBottom: '#BCE8F5',
    baseExtrudeDeep: '#022334',
    baseExtrudeMid: '#0A5470',
    accentTop: '#FFE7A3',
    accentMid: '#FF9442',
    accentBottom: '#EA5822',
    accentExtrudeDeep: '#4F1A08',
    accentExtrudeMid: '#9E3814',
    accentGlow: 'rgba(255, 138, 61, 0.55)',
    steps: 7,
  });
  y += headline.lines.length * headline.lineHeight + 18;

  // Glowing 3D coastal horizon accent bar (turquoise to warm sunset coral).
  ctx.save();
  ctx.shadowColor = 'rgba(255, 138, 61, 0.45)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 5;
  const barGrad = ctx.createLinearGradient(CX - 150, 0, CX + 150, 0);
  barGrad.addColorStop(0, '#29D3C8');
  barGrad.addColorStop(0.5, '#FFE08A');
  barGrad.addColorStop(1, '#FF7B38');
  roundRect(ctx, CX - 150, y, 300, 9, 5);
  ctx.fillStyle = barGrad;
  ctx.fill();
  ctx.restore();
  y += 28;

  if (p.subtitle) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#E8F7FC';
    const size = fitText(ctx, p.subtitle, 880, 700, 40, 26);
    ctx.font = flyerFont(700, size, true);
    ctx.fillText(p.subtitle, CX, y + 22, 880);
    ctx.restore();
    y += 52;
  }

  const coral3d: BevelSurfaceOptions = {
    depth: 10,
    faceStops: [
      [0, '#FFC672'],
      [0.48, '#FF8538'],
      [1, '#DC4E1C'],
    ],
    edgeStops: [
      [0, '#591A08'],
      [0.5, '#A63A14'],
      [1, '#591A08'],
    ],
    rimTop: '#FFF1C7',
    rimMid: '#FFA966',
    rimBottom: '#8C2F10',
    rimWidth: 3,
    sheenAlpha: 0.24,
    glowColor: 'rgba(255, 133, 56, 0.45)',
  };

  const tealGlass3d: BevelSurfaceOptions = {
    depth: 9,
    faceStops: [
      [0, 'rgba(9, 64, 92, 0.86)'],
      [1, 'rgba(4, 28, 48, 0.92)'],
    ],
    edgeStops: [
      [0, '#021B2B'],
      [0.5, '#1A9BA6'],
      [1, '#021B2B'],
    ],
    rimTop: 'rgba(186, 250, 248, 0.65)',
    rimMid: 'rgba(41, 211, 200, 0.85)',
    rimBottom: 'rgba(5, 58, 76, 0.90)',
    rimWidth: 3,
    sheenAlpha: 0.18,
    glowColor: 'rgba(41, 211, 200, 0.26)',
  };

  const blocks: MiddleBlock[] = [];
  if (p.dateText) {
    blocks.push({
      height: 108,
      draw: (top) => {
        draw3dPill(ctx, p.dateText, CX, top + 49, {
          style: 'orange',
          icon: 'calendar',
          height: 96,
          fontSize: 45,
          maxWidth: 920,
          italic: true,
          textColor: '#041E2E',
          surface: coral3d,
          iconColor: '#041E2E',
        });
      },
    });
  }

  const infoLine = [p.timeText, p.formatText].filter(Boolean).join('   ·   ');
  if (infoLine) {
    blocks.push({
      height: 94,
      draw: (top) => {
        draw3dPill(ctx, infoLine, CX, top + 43, {
          style: 'glass',
          icon: p.timeText ? 'clock' : undefined,
          height: 84,
          fontSize: 38,
          maxWidth: 920,
          textColor: '#F0FCFF',
          surface: tealGlass3d,
          iconColor: '#42E5DA',
        });
      },
    });
  }

  if (p.venue) {
    blocks.push({
      height: 46,
      draw: (top) => {
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.shadowColor = 'rgba(0, 0, 0, 0.78)';
        ctx.shadowBlur = 10;
        ctx.fillStyle = '#E6F8FC';
        const size = fitText(ctx, p.venue, 880, 700, 35, 24);
        ctx.font = flyerFont(700, size);
        ctx.fillText(p.venue, CX, top + 23, 880);
        ctx.restore();
      },
    });
  }

  maybePushCustomNoteBlock(ctx, p, blocks, y, 'palmcourt');
  const theme: ChipTheme = { align: 'center', left: 80, width: W - 160 };
  const fixed = blocks.reduce((s, b) => s + b.height, 0) + blocks.length * 26;
  const headingH = 54;
  const chips = layoutChips(p, theme, Math.floor((CONTENT_BOTTOM - y - fixed - headingH - 40) / 78));
  if (chips && p.groups.length > 0) {
    blocks.push({
      height: headingH + chipsHeight(chips),
      draw: (top) => {
        drawGroupsHeading(ctx, content, top + headingH / 2, '#5CEBE1');
        draw3dChips(ctx, p, chips, theme, top + headingH, '#42E5DA', '#03293A');
      },
    });
  }
  stackBlocks(blocks, y, CONTENT_BOTTOM, 14);

  drawDepthQrCard(ctx, p, content, {
    radius: 34,
    hintColor: '#FFB066',
    surface: {
      depth: 12,
      faceStops: [
        [0, 'rgba(7, 48, 72, 0.90)'],
        [1, 'rgba(3, 20, 36, 0.95)'],
      ],
      edgeStops: [
        [0, '#021B2B'],
        [0.4, '#21A8B0'],
        [0.75, '#E0692D'],
        [1, '#021B2B'],
      ],
      rimTop: 'rgba(186, 250, 248, 0.65)',
      rimMid: '#FF9442',
      rimBottom: '#0B5A6E',
      rimWidth: 3.5,
      sheenAlpha: 0.16,
      glowColor: 'rgba(41, 211, 200, 0.28)',
    },
  });
  draw3dFooter(ctx, content.footer, '#42E5DA', '#04384A');
}

/**
 * Renders the active sponsors as a "Patrocínio / Apoio" row cleanly below FOOTER_Y (y = 1458 + 28 = 1486),
 * never colliding with the QR card, its 4-module quiet zone, or the footer pill.
 * Scales logos cleanly across 1 row (up to 4) or 2 rows (5..8); skips any logo that failed to load.
 */
function drawProSponsors(
  ctx: Ctx,
  content: FlyerContent,
  sponsorLogos?: ReadonlyMap<string, CanvasImageSource & FlyerLogo>,
  template: FlyerTemplateId = 'classic',
): void {
  const items = (content.sponsors ?? [])
    .slice(0, 8)
    .map((sponsor) => {
      const img = sponsorLogos?.get(sponsor.url);
      if (!img || img.width <= 0 || img.height <= 0) return null;
      return { name: sponsor.name, img };
    })
    .filter((entry): entry is { name: string; img: CanvasImageSource & FlyerLogo } => entry !== null);

  if (items.length === 0) {
    return;
  }

  const x = 84;
  const w = W - 168;
  const top = 1540;
  const rowsCount = items.length > 4 ? 2 : 1;
  const rowItems: Array<typeof items> =
    rowsCount === 2 ? [items.slice(0, Math.ceil(items.length / 2)), items.slice(Math.ceil(items.length / 2))] : [items];

  const headingH = 44;
  const slotH = rowsCount === 2 ? 96 : 112;
  const rowGap = 16;
  const padX = 24;
  const padBottom = 22;
  const boxH = headingH + rowsCount * slotH + (rowsCount - 1) * rowGap + padBottom;

  const accentBorder =
    template === 'grandslam'
      ? 'rgba(232, 179, 74, 0.55)'
      : template === 'palmcourt'
        ? 'rgba(66, 229, 218, 0.50)'
        : 'rgba(255, 138, 0, 0.45)';
  const accentHeading =
    template === 'grandslam' ? '#F3C355' : template === 'palmcourt' ? '#5CEBE1' : PRO.orangeLight;

  ctx.save();
  roundRect(ctx, x, top, w, boxH, 24);
  ctx.fillStyle = 'rgba(4, 14, 43, 0.78)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = accentBorder;
  ctx.stroke();

  const heading = clean(content.sponsorsHeading || 'PATROCÍNIO / APOIO').toLocaleUpperCase();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = accentHeading;
  ctx.font = flyerFont(800, 22);
  ctx.fillText(heading, CX, top + 24, w - 48);

  const innerW = w - padX * 2;
  const colGap = 18;
  rowItems.forEach((row, rowIndex) => {
    const rowY = top + headingH + rowIndex * (slotH + rowGap);
    const cols = row.length;
    const slotW = Math.min(260, (innerW - colGap * (cols - 1)) / cols);
    const totalRowW = cols * slotW + (cols - 1) * colGap;
    const startX = CX - totalRowW / 2;

    row.forEach((entry, colIndex) => {
      const sx = startX + colIndex * (slotW + colGap);
      roundRect(ctx, sx, rowY, slotW, slotH, 14);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.fill();

      const pad = 12;
      const availW = slotW - pad * 2;
      const availH = slotH - pad * 2;
      const scale = Math.min(availW / entry.img.width, availH / entry.img.height);
      const dw = entry.img.width * scale;
      const dh = entry.img.height * scale;
      ctx.drawImage(entry.img, sx + (slotW - dw) / 2, rowY + (slotH - dh) / 2, dw, dh);
    });
  });

  ctx.restore();
}

/** Draws one of the seven pro poster templates. */
export function drawTemplateFlyer(
  ctx: Ctx,
  template: FlyerTemplateId,
  content: FlyerContent,
  logo: Logo,
  background: FlyerBackground = null,
  sponsorLogos?: ReadonlyMap<string, CanvasImageSource & FlyerLogo>,
): void {
  ctx.save();
  if (template === 'angled') {
    drawAngled(ctx, content, logo, background);
  } else if (template === 'court') {
    drawCourt(ctx, content, logo, background);
  } else if (template === 'coastal') {
    drawCoastal(ctx, content, logo, background);
  } else if (template === 'arena3d') {
    drawArena3d(ctx, content, logo, background);
  } else if (template === 'grandslam') {
    drawGrandSlam(ctx, content, logo, background);
  } else if (template === 'palmcourt') {
    drawPalmCourt(ctx, content, logo, background);
  } else {
    drawClassic(ctx, content, logo, background);
  }
  drawProSponsors(ctx, content, sponsorLogos, template);
  ctx.restore();
}
