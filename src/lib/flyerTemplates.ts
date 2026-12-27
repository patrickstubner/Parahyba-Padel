import { qrEncode } from './qrEncode.ts';
import { GROUP_COLOR_STYLES, isGroupColorId } from './groupColors.ts';
import {
  FLYER_COLORS,
  FLYER_HEIGHT,
  FLYER_WIDTH,
  drawLogoBadge,
  drawQr,
  fitText,
  flyerFont,
  layoutFlyerChips,
  layoutFlyerTitle,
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

/** Largest font size whose wrapped text fits in maxLines lines; truncates the last line if needed. */
function fitWrappedLines(
  ctx: Ctx,
  text: string,
  maxWidth: number,
  weight: number,
  startSize: number,
  minSize: number,
  maxLines: number,
): { lines: string[]; size: number } {
  for (let size = startSize; size >= minSize; size -= 2) {
    const lines = wrapFlyerText(text, flyerFont(weight, size), maxWidth, {
      measure: (t, f) => {
        ctx.font = f;
        return ctx.measureText(t).width;
      },
    });
    if (lines.length <= maxLines) {
      return { lines, size };
    }
  }
  const size = minSize;
  ctx.font = flyerFont(weight, size);
  const lines = wrapFlyerText(text, flyerFont(weight, size), maxWidth, {
    measure: (t, f) => {
      ctx.font = f;
      return ctx.measureText(t).width;
    },
  }).slice(0, maxLines);
  if (lines.length === maxLines) {
    let last = lines[maxLines - 1] ?? '';
    while (last.length > 1 && ctx.measureText(last.trimEnd() + '…').width > maxWidth) {
      last = last.slice(0, -1);
    }
    lines[maxLines - 1] = last.trimEnd() + '…';
  }
  return { lines, size };
}

/** Draws a single line, shrinking it down to minSize and finally truncating with an ellipsis. */
function drawFittedLine(
  ctx: Ctx,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  weight: number,
  startSize: number,
  minSize: number,
  italic = false,
): number {
  const size = fitText(ctx, text, maxWidth, weight, startSize, minSize);
  ctx.font = flyerFont(weight, size, italic);
  let shown = text;
  if (ctx.measureText(shown).width > maxWidth) {
    const chars = Array.from(shown);
    while (chars.length > 1 && ctx.measureText(chars.join('').trimEnd() + '…').width > maxWidth) {
      chars.pop();
    }
    shown = chars.join('').trimEnd() + '…';
  }
  ctx.fillText(shown, x, y);
  return size;
}

interface ChipTheme {
  align: 'center' | 'left';
  left: number;
  width: number;
  defaultFill: string;
  defaultStroke: string;
  defaultText: string;
  radius?: number;
  strokeWidth?: number;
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

/** Draws colored group chips; returns the height used. */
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
      const radius = theme.radius ?? chips.chipHeight / 2;
      roundRect(ctx, x, y, chip.width, chips.chipHeight, radius);
      ctx.fillStyle = style ? style.bg : theme.defaultFill;
      ctx.fill();
      ctx.lineWidth = theme.strokeWidth ?? 3;
      ctx.strokeStyle = style ? style.bg : theme.defaultStroke;
      ctx.stroke();
      ctx.fillStyle = style ? style.fg : theme.defaultText;
      ctx.font = font;
      ctx.fillText(chip.label, x + chip.width / 2, y + chips.chipHeight / 2 + chips.fontSize * 0.04);
      x += chip.width + chips.gap;
    }
    y += chips.chipHeight + chips.gap;
  }
  return chipsHeight(chips);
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

/* ------------------------------------------------------------------ */
/* Angled: dynamic poster                                              */
/* ------------------------------------------------------------------ */

const ANGLED_TILT = (-6 * Math.PI) / 180;

function drawAngled(ctx: Ctx, content: FlyerContent, logo: Logo): void {
  const p = prepare(ctx, content);
  const W = FLYER_WIDTH;
  const H = FLYER_HEIGHT;

  // Background.
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#0A1C55');
  bg.addColorStop(0.55, '#06123A');
  bg.addColorStop(1, '#030A26');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Bold diagonal ribbons.
  polygon(ctx, [[0, 250], [W, 70], [W, 150], [0, 330]]);
  ctx.fillStyle = 'rgba(247, 136, 18, 0.92)';
  ctx.fill();
  polygon(ctx, [[0, 350], [W, 170], [W, 196], [0, 376]]);
  ctx.fillStyle = FLYER_COLORS.lime;
  ctx.fill();
  polygon(ctx, [[0, 1790], [W, 1610], [W, 1652], [0, 1832]]);
  ctx.fillStyle = 'rgba(216, 240, 40, 0.85)';
  ctx.fill();
  polygon(ctx, [[0, 1852], [W, 1672], [W, 1740], [0, 1920]]);
  ctx.fillStyle = 'rgba(247, 136, 18, 0.9)';
  ctx.fill();
  // Thin speed lines.
  ctx.strokeStyle = 'rgba(201, 216, 245, 0.10)';
  ctx.lineWidth = 5;
  for (let i = 0; i < 7; i++) {
    const y = 960 + i * 46;
    ctx.beginPath();
    ctx.moveTo(W - 40 - i * 30, y);
    ctx.lineTo(W + 20, y - 60);
    ctx.stroke();
  }

  // Header: logo badge left, brand right.
  drawLogoBadge(ctx, logo ?? null, 190, 150, 104, { ring: FLYER_COLORS.orange, ringWidth: 6 });
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = FLYER_COLORS.white;
  drawFittedLine(ctx, content.brand, W - 80, 128, 640, 900, 58, 36);
  ctx.fillStyle = FLYER_COLORS.lime;
  ctx.fillRect(W - 80 - 220, 168, 220, 8);

  // Hero title banner, tilted.
  const bannerW = 960;
  const titleLayout = layoutFlyerTitle(p.title.toLocaleUpperCase(), bannerW - 120, p.measurer);
  const subSize = 40;
  const bannerH = 70 + titleLayout.lines.length * titleLayout.lineHeight + (p.subtitle ? subSize + 26 : 0) + 40;
  const bannerCy = 400 + bannerH / 2 + 40;
  ctx.save();
  ctx.translate(W / 2, bannerCy);
  ctx.rotate(ANGLED_TILT);
  // Offset shadow slab.
  polygon(ctx, [
    [-bannerW / 2 + 18, -bannerH / 2 + 22],
    [bannerW / 2 + 18, -bannerH / 2 + 22],
    [bannerW / 2 - 22, bannerH / 2 + 22],
    [-bannerW / 2 - 22, bannerH / 2 + 22],
  ]);
  ctx.fillStyle = FLYER_COLORS.orange;
  ctx.fill();
  polygon(ctx, [
    [-bannerW / 2, -bannerH / 2],
    [bannerW / 2, -bannerH / 2],
    [bannerW / 2 - 40, bannerH / 2],
    [-bannerW / 2 - 40, bannerH / 2],
  ]);
  ctx.fillStyle = '#F7F9FF';
  ctx.fill();
  // Lime accent bar on the left edge of the banner.
  polygon(ctx, [
    [-bannerW / 2, -bannerH / 2],
    [-bannerW / 2 + 34, -bannerH / 2],
    [-bannerW / 2 - 6, bannerH / 2],
    [-bannerW / 2 - 40, bannerH / 2],
  ]);
  ctx.fillStyle = FLYER_COLORS.lime;
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#051338';
  ctx.font = flyerFont(900, titleLayout.fontSize, true);
  let ty = -bannerH / 2 + 70 + titleLayout.lineHeight / 2;
  for (const line of titleLayout.lines) {
    ctx.fillText(line, -14, ty, bannerW - 130);
    ty += titleLayout.lineHeight;
  }
  if (p.subtitle) {
    ctx.fillStyle = '#B4530A';
    drawFittedLine(ctx, p.subtitle, -14, ty + 8 + subSize / 2, bannerW - 160, 800, subSize, 26, true);
  }
  ctx.restore();

  // Bottom: QR block and footer.
  const footerY = H - 70;
  const qrMatrix = content.link ? qrEncode(content.link.url) : null;
  const qrBlockH = 440;
  const qrBlockBottom = footerY - 56;
  const qrBlockTop = qrBlockBottom - qrBlockH;
  const middleTop = bannerCy + bannerH / 2 + 80;
  const middleBottom = qrMatrix ? qrBlockTop - 50 : footerY - 90;

  // Asymmetric date / time / venue block.
  const infoLeft = 80;
  const infoRight = W - 80;
  const dateH = p.dateText ? 118 : 0;
  const timeH = p.timeText ? 104 : 0;
  const venueH = p.venue ? 70 : 0;
  const formatH = p.formatText ? 84 : 0;
  const infoH = Math.max(dateH + venueH + (p.venue && p.dateText ? 18 : 0), timeH) + (formatH ? formatH + 26 : 0);
  const headingH = p.groups.length > 0 ? 64 : 0;
  const theme: ChipTheme = {
    align: 'left',
    left: infoLeft,
    width: infoRight - infoLeft,
    defaultFill: 'rgba(255, 255, 255, 0.10)',
    defaultStroke: FLYER_COLORS.orange,
    defaultText: FLYER_COLORS.white,
    radius: 14,
  };
  const available = middleBottom - middleTop;
  const gaps = (infoH ? 40 : 0);
  const chipSpace = available - infoH - headingH - gaps;
  const chips = layoutChips(p, theme, Math.floor(chipSpace / 80));
  const total = infoH + headingH + chipsHeight(chips) + gaps;
  let y = middleTop + Math.max(0, (available - total) / 2);

  if (infoH) {
    const top = y;
    // Left: orange slanted date tag.
    let leftY = top;
    if (p.dateText) {
      const tagW = 600;
      polygon(ctx, [
        [infoLeft, leftY],
        [infoLeft + tagW, leftY],
        [infoLeft + tagW - 34, leftY + dateH],
        [infoLeft, leftY + dateH],
      ]);
      ctx.fillStyle = FLYER_COLORS.orange;
      ctx.fill();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#051338';
      drawFittedLine(ctx, p.dateText, infoLeft + 34, leftY + dateH / 2 + 2, tagW - 100, 900, 48, 28);
      leftY += dateH;
    }
    if (p.venue) {
      leftY += p.dateText ? 18 : 0;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = FLYER_COLORS.lime;
      ctx.fillRect(infoLeft, leftY + 14, 10, venueH - 28);
      drawFittedLine(ctx, p.venue, infoLeft + 30, leftY + venueH / 2, 600, 700, 40, 26);
      leftY += venueH;
    }
    // Right: time block, offset lower, with lime edge.
    if (p.timeText) {
      const boxW = 290;
      const boxX = infoRight - boxW;
      const boxY = top + (p.dateText ? 44 : 0);
      polygon(ctx, [
        [boxX + 26, boxY],
        [infoRight, boxY],
        [infoRight, boxY + timeH],
        [boxX, boxY + timeH],
      ]);
      ctx.fillStyle = '#0E2A78';
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = FLYER_COLORS.lime;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = FLYER_COLORS.white;
      drawFittedLine(ctx, p.timeText, boxX + 13 + boxW / 2, boxY + timeH / 2 + 2, boxW - 50, 900, 46, 26);
    }
    y += Math.max(dateH + venueH + (p.venue && p.dateText ? 18 : 0), (p.timeText ? (p.dateText ? 44 : 0) + timeH : 0));
    if (p.formatText) {
      y += 26;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const size = fitText(ctx, p.formatText.toLocaleUpperCase(), 820, 800, 40, 26);
      ctx.font = flyerFont(800, size, true);
      const tw = Math.min(820, ctx.measureText(p.formatText.toLocaleUpperCase()).width);
      polygon(ctx, [
        [infoLeft, y],
        [infoLeft + tw + 70, y],
        [infoLeft + tw + 46, y + formatH],
        [infoLeft - 24, y + formatH],
      ]);
      ctx.fillStyle = FLYER_COLORS.lime;
      ctx.fill();
      ctx.fillStyle = '#051338';
      ctx.fillText(p.formatText.toLocaleUpperCase(), infoLeft + 24, y + formatH / 2 + 2, 820);
      y += formatH;
    }
    y += 40;
  }

  if (chips && p.groups.length > 0) {
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = FLYER_COLORS.orangeBright;
    ctx.font = flyerFont(800, 36, true);
    ctx.fillText(content.groupsHeading.toLocaleUpperCase(), infoLeft, y + headingH / 2);
    y += headingH;
    drawChips(ctx, p, chips, theme, y);
  }

  // QR block with bold angled corner brackets.
  if (qrMatrix && content.link) {
    const bx = 80;
    const bw = W - 160;
    polygon(ctx, [
      [bx + 30, qrBlockTop],
      [bx + bw, qrBlockTop],
      [bx + bw - 30, qrBlockBottom],
      [bx, qrBlockBottom],
    ]);
    ctx.fillStyle = 'rgba(8, 24, 70, 0.94)';
    ctx.fill();
    ctx.strokeStyle = FLYER_COLORS.orange;
    ctx.lineWidth = 12;
    ctx.lineCap = 'square';
    const c = 70;
    const corners: Array<Array<[number, number]>> = [
      [[bx + 30 + c, qrBlockTop - 8], [bx + 30 - 8, qrBlockTop - 8], [bx - 8 - 6, qrBlockTop + c]],
      [[bx + bw - c, qrBlockTop - 8], [bx + bw + 8, qrBlockTop - 8], [bx + bw + 8 - 4, qrBlockTop + c]],
      [[bx - 8, qrBlockBottom - c], [bx - 8 - 4, qrBlockBottom + 8], [bx + c, qrBlockBottom + 8]],
      [[bx + bw - 30 - c, qrBlockBottom + 8], [bx + bw - 30 + 8, qrBlockBottom + 8], [bx + bw + 4, qrBlockBottom - c]],
    ];
    for (const pts of corners) {
      ctx.beginPath();
      pts.forEach(([x, yy], i) => (i === 0 ? ctx.moveTo(x, yy) : ctx.lineTo(x, yy)));
      ctx.stroke();
    }
    const qrSize = 360;
    const qrX = bx + 60;
    const qrY = qrBlockTop + (qrBlockH - qrSize) / 2;
    drawQr(ctx, qrMatrix, qrX, qrY, qrSize);
    drawQrTexts(ctx, p, content, qrX + qrSize + 50, bx + bw - 70, qrBlockTop, qrBlockH, FLYER_COLORS.lime, FLYER_COLORS.white);
  }

  // Footer.
  // Dark navy pill behind the footer keeps it legible where the orange ribbon crosses it.
  ctx.font = flyerFont(700, 34);
  const footerPillW = ctx.measureText(content.footer).width + 2 * 110 + 48;
  roundRect(ctx, W / 2 - footerPillW / 2, footerY - 32, footerPillW, 64, 32);
  ctx.fillStyle = '#030A26';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(216, 240, 40, 0.55)';
  ctx.stroke();
  drawFooter(ctx, content.footer, footerY, FLYER_COLORS.white, FLYER_COLORS.lime);
}

/* ------------------------------------------------------------------ */
/* Court split                                                         */
/* ------------------------------------------------------------------ */

function drawCourtLines(ctx: Ctx): void {
  ctx.save();
  ctx.strokeStyle = 'rgba(160, 220, 255, 0.16)';
  ctx.lineWidth = 7;
  // Court seen from above, rotated slightly, on the right side.
  ctx.translate(760, 1180);
  ctx.rotate((-14 * Math.PI) / 180);
  const w = 620;
  const h = 1240;
  ctx.strokeRect(-w / 2, -h / 2, w, h);
  ctx.strokeRect(-w / 2 + 40, -h / 2 + 40, w - 80, h - 80);
  // Net.
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.moveTo(-w / 2 - 40, 0);
  ctx.lineTo(w / 2 + 40, 0);
  ctx.stroke();
  ctx.lineWidth = 7;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(-w / 2 + 40, s * 330);
    ctx.lineTo(w / 2 - 40, s * 330);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, s * 330);
    ctx.lineTo(0, s * (h / 2 - 40));
    ctx.stroke();
  }
  ctx.restore();
}

function drawCourt(ctx: Ctx, content: FlyerContent, logo: Logo): void {
  const p = prepare(ctx, content);
  const W = FLYER_WIDTH;
  const H = FLYER_HEIGHT;
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#0B3A8C');
  bg.addColorStop(1, '#06245E');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  drawCourtLines(ctx);

  // Split panel on the left.
  ctx.fillStyle = 'rgba(3, 12, 38, 0.55)';
  ctx.fillRect(0, 0, 26, H);
  ctx.fillStyle = FLYER_COLORS.lime;
  ctx.fillRect(26, 0, 10, H);

  // Top header band.
  const bandH = 230;
  ctx.fillStyle = '#03102F';
  ctx.fillRect(0, 0, W, bandH);
  ctx.fillStyle = FLYER_COLORS.orange;
  ctx.fillRect(0, bandH, W, 12);
  drawLogoBadge(ctx, logo ?? null, 150, bandH / 2, 86, { ring: FLYER_COLORS.orange, ringWidth: 5 });
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = FLYER_COLORS.white;
  drawFittedLine(ctx, content.brand, 270, bandH / 2 - (hasLogo(logo) ? 0 : 0), 520, 900, 56, 34);
  // Right side of band: small court glyph.
  ctx.strokeStyle = FLYER_COLORS.lime;
  ctx.lineWidth = 5;
  ctx.strokeRect(W - 250, 60, 170, 110);
  ctx.beginPath();
  ctx.moveTo(W - 250, 115);
  ctx.lineTo(W - 80, 115);
  ctx.moveTo(W - 165, 60);
  ctx.lineTo(W - 165, 170);
  ctx.stroke();

  const left = 90;
  const right = W - 80;
  const width = right - left;

  // Left-aligned oversized title.
  let y = bandH + 70;
  const title = layoutFlyerTitle(p.title.toLocaleUpperCase(), width, p.measurer);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = FLYER_COLORS.white;
  ctx.font = flyerFont(900, Math.min(title.fontSize + 8, 110));
  const titleLH = Math.round(Math.min(title.fontSize + 8, 110) * 1.04);
  // Re-layout if enlarged size wraps more.
  const big = layoutFlyerTitle(p.title.toLocaleUpperCase(), width, p.measurer);
  void titleLH;
  ctx.font = flyerFont(900, big.fontSize);
  for (const line of big.lines) {
    ctx.fillText(line, left, y + big.lineHeight / 2, width);
    y += big.lineHeight;
  }
  ctx.fillStyle = FLYER_COLORS.orange;
  ctx.fillRect(left, y + 14, 180, 12);
  y += 50;
  if (p.subtitle) {
    ctx.fillStyle = FLYER_COLORS.lime;
    drawFittedLine(ctx, p.subtitle, left, y + 26, width, 700, 42, 28);
    y += 64;
  }

  // Bottom strip: QR + footer.
  const stripTop = H - (content.link ? 470 : 130);
  const footerY = H - 62;

  // Two-column info grid.
  interface Cell {
    label: string;
    value: string;
  }
  const cells: Cell[] = [];
  if (p.dateText) cells.push({ label: p.labels.date, value: p.dateText });
  if (p.timeText) cells.push({ label: p.labels.time, value: p.timeText });
  if (p.venue) cells.push({ label: p.labels.venue, value: p.venue });
  if (p.formatText) cells.push({ label: p.labels.format, value: p.formatText });
  const cols = 2;
  const gap = 24;
  const cellW = (width - gap) / cols;
  const rows = Math.ceil(cells.length / cols);
  const gridTop = y + 20;
  const headingH = p.groups.length > 0 ? 64 : 0;
  const theme: ChipTheme = {
    align: 'left',
    left,
    width,
    defaultFill: 'rgba(255, 255, 255, 0.10)',
    defaultStroke: FLYER_COLORS.lime,
    defaultText: FLYER_COLORS.white,
    radius: 16,
  };
  const groupsBottom = stripTop - 40;
  // Choose cell height that leaves room for chips.
  const cellH = 176;
  const gridH = rows * cellH + Math.max(0, rows - 1) * gap;
  const chipSpace = groupsBottom - (gridTop + gridH + 40) - headingH;
  const chips = layoutChips(p, theme, Math.floor(chipSpace / 80));

  cells.forEach((cell, index) => {
    const col = index % cols;
    const row = Math.floor(index / cols);
    const x = left + col * (cellW + gap);
    const cy = gridTop + row * (cellH + gap);
    const last = index === cells.length - 1 && cells.length % cols === 1;
    const w = last ? width : cellW;
    roundRect(ctx, x, cy, w, cellH, 18);
    ctx.fillStyle = 'rgba(3, 14, 44, 0.72)';
    ctx.fill();
    ctx.fillStyle = FLYER_COLORS.orange;
    ctx.fillRect(x, cy + 22, 8, cellH - 44);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const valueW = w - 64;
    const lines = fitWrappedLines(ctx, cell.value, valueW, 800, 42, 28, 2);
    const lineH = Math.round(lines.size * 1.18);
    ctx.font = flyerFont(800, lines.size);
    ctx.fillStyle = FLYER_COLORS.white;
    if (cell.label) {
      ctx.fillStyle = FLYER_COLORS.lime;
      ctx.font = flyerFont(800, 28);
      ctx.fillText(cell.label, x + 34, cy + 42, w - 60);
      ctx.fillStyle = FLYER_COLORS.white;
      ctx.font = flyerFont(800, lines.size);
      const blockTop = cy + 66 + (cellH - 66 - lines.lines.length * lineH) / 2;
      lines.lines.forEach((line, i) => ctx.fillText(line, x + 34, blockTop + lineH * (i + 0.5), valueW));
    } else {
      const blockTop = cy + (cellH - lines.lines.length * lineH) / 2;
      lines.lines.forEach((line, i) => ctx.fillText(line, x + 34, blockTop + lineH * (i + 0.5), valueW));
    }
  });
  y = gridTop + gridH + 40;

  if (chips && p.groups.length > 0) {
    const blockH = headingH + chipsHeight(chips);
    y += Math.max(0, (groupsBottom - y - blockH) / 2);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = FLYER_COLORS.orangeBright;
    ctx.font = flyerFont(800, 36);
    ctx.fillText(content.groupsHeading.toLocaleUpperCase(), left, y + headingH / 2);
    y += headingH;
    drawChips(ctx, p, chips, theme, y);
  }

  // Bottom strip.
  ctx.fillStyle = '#03102F';
  ctx.fillRect(0, stripTop, W, H - stripTop);
  ctx.fillStyle = FLYER_COLORS.lime;
  ctx.fillRect(0, stripTop, W, 10);
  const qrMatrix = content.link ? qrEncode(content.link.url) : null;
  if (qrMatrix && content.link) {
    const qrSize = 330;
    const qrX = left - 10;
    const qrY = stripTop + 10 + (footerY - 40 - stripTop - 10 - qrSize) / 2 + 6;
    drawQr(ctx, qrMatrix, qrX, qrY, qrSize);
    drawQrTexts(ctx, p, content, qrX + qrSize + 56, right, qrY, qrSize, FLYER_COLORS.lime, FLYER_COLORS.white, 'left');
  }
  drawFooter(ctx, content.footer, footerY, FLYER_COLORS.secondary, FLYER_COLORS.orange);
}

/* ------------------------------------------------------------------ */
/* Coastal light                                                       */
/* ------------------------------------------------------------------ */

function drawCoastal(ctx: Ctx, content: FlyerContent, logo: Logo): void {
  const p = prepare(ctx, content);
  const W = FLYER_WIDTH;
  const H = FLYER_HEIGHT;
  const navy = '#06204F';
  const ocean = '#0B7FB3';
  const turquoise = '#19B8C9';

  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#FFF8EA');
  bg.addColorStop(0.6, '#FBEFD8');
  bg.addColorStop(1, '#F3E2C4');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Sun.
  const sun = ctx.createRadialGradient(W - 170, 170, 20, W - 170, 170, 190);
  sun.addColorStop(0, 'rgba(255, 196, 64, 0.95)');
  sun.addColorStop(0.55, 'rgba(255, 184, 48, 0.55)');
  sun.addColorStop(1, 'rgba(255, 184, 48, 0)');
  ctx.fillStyle = sun;
  ctx.fillRect(W - 380, 0, 380, 380);
  ctx.beginPath();
  ctx.arc(W - 170, 170, 92, 0, Math.PI * 2);
  ctx.fillStyle = '#FFC23D';
  ctx.fill();

  // Waves at the bottom.
  const wave = (baseY: number, amp: number, color: string) => {
    ctx.beginPath();
    ctx.moveTo(0, baseY);
    for (let x = 0; x <= W; x += 10) {
      ctx.lineTo(x, baseY + Math.sin((x / W) * Math.PI * 3) * amp);
    }
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  };
  wave(H - 150, 26, 'rgba(25, 184, 201, 0.55)');
  wave(H - 96, 22, ocean);
  wave(H - 46, 16, navy);

  // Header.
  const cx = W / 2;
  drawLogoBadge(ctx, logo ?? null, cx, 200, 140, { ring: turquoise, ringWidth: 8 });
  let y = 370;
  if (!hasLogo(logo)) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = navy;
    ctx.font = flyerFont(900, 50);
    ctx.fillText(content.brand, cx, y + 10);
    y += 70;
  }

  // Title card.
  const cardX = 70;
  const cardW = W - 140;
  const title = layoutFlyerTitle(p.title, cardW - 100, p.measurer);
  const subH = p.subtitle ? 60 : 0;
  const titleCardH = 60 + title.lines.length * title.lineHeight + subH + 40;
  roundRect(ctx, cardX, y, cardW, titleCardH, 40);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(11, 127, 179, 0.25)';
  ctx.stroke();
  ctx.fillStyle = FLYER_COLORS.orange;
  roundRect(ctx, cx - 70, y + 26, 140, 10, 5);
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = navy;
  ctx.font = flyerFont(900, title.fontSize);
  let ty = y + 60 + title.lineHeight / 2;
  for (const line of title.lines) {
    ctx.fillText(line, cx, ty, cardW - 100);
    ty += title.lineHeight;
  }
  if (p.subtitle) {
    ctx.fillStyle = ocean;
    drawFittedLine(ctx, p.subtitle, cx, ty + 10 + 20, cardW - 120, 700, 40, 26);
  }
  y += titleCardH + 34;

  // Date / time / venue pill row card.
  const infoParts = [p.dateText, p.timeText].filter(Boolean);
  if (infoParts.length > 0) {
    const text = infoParts.join('   ·   ');
    const h = 104;
    const size = fitText(ctx, text, cardW - 120, 800, 46, 28);
    ctx.font = flyerFont(800, size);
    const tw = Math.min(cardW, ctx.measureText(text).width + 110);
    const grad = ctx.createLinearGradient(cx - tw / 2, 0, cx + tw / 2, 0);
    grad.addColorStop(0, turquoise);
    grad.addColorStop(1, ocean);
    roundRect(ctx, cx - tw / 2, y, tw, h, h / 2);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(text, cx, y + h / 2 + 2, cardW - 120);
    y += h + 24;
  }
  if (p.venue) {
    ctx.fillStyle = navy;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    drawFittedLine(ctx, p.venue, cx, y + 26, cardW - 80, 700, 40, 26);
    y += 64;
  }
  if (p.formatText) {
    const h = 84;
    const size = fitText(ctx, p.formatText, cardW - 140, 800, 40, 26);
    ctx.font = flyerFont(800, size);
    const tw = Math.min(cardW, ctx.measureText(p.formatText).width + 90);
    roundRect(ctx, cx - tw / 2, y, tw, h, h / 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = ocean;
    ctx.stroke();
    ctx.fillStyle = ocean;
    ctx.fillText(p.formatText, cx, y + h / 2 + 2, cardW - 140);
    y += h;
  }

  // Bottom QR card.
  const footerY = H - 190;
  const qrMatrix = content.link ? qrEncode(content.link.url) : null;
  const qrCardH = 420;
  const qrCardBottom = footerY - 50;
  const qrCardTop = qrCardBottom - qrCardH;
  const middleTop = y + 36;
  const middleBottom = qrMatrix ? qrCardTop - 36 : footerY - 60;

  const headingH = p.groups.length > 0 ? 64 : 0;
  const theme: ChipTheme = {
    align: 'center',
    left: cardX + 30,
    width: cardW - 60,
    defaultFill: '#FFFFFF',
    defaultStroke: ocean,
    defaultText: navy,
  };
  const available = middleBottom - middleTop;
  const chips = layoutChips(p, theme, Math.floor((available - headingH - 50) / 80));
  if (chips && p.groups.length > 0) {
    const blockH = headingH + chipsHeight(chips) + 50;
    const top = middleTop + Math.max(0, (available - blockH) / 2);
    roundRect(ctx, cardX, top, cardW, blockH, 36);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = ocean;
    ctx.font = flyerFont(800, 34);
    ctx.fillText(content.groupsHeading.toLocaleUpperCase(), cx, top + 25 + headingH / 2);
    drawChips(ctx, p, chips, theme, top + 25 + headingH);
  }

  if (qrMatrix && content.link) {
    roundRect(ctx, cardX, qrCardTop, cardW, qrCardH, 36);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = navy;
    ctx.stroke();
    const qrSize = 340;
    const qrX = cardX + 44;
    const qrY = qrCardTop + (qrCardH - qrSize) / 2;
    drawQr(ctx, qrMatrix, qrX, qrY, qrSize);
    drawQrTexts(ctx, p, content, qrX + qrSize + 50, cardX + cardW - 44, qrCardTop, qrCardH, ocean, navy);
  }

  drawFooter(ctx, content.footer, footerY, '#0B2239', '#0B2239');
}

/* ------------------------------------------------------------------ */
/* Shared pieces                                                       */
/* ------------------------------------------------------------------ */

function drawQrTexts(
  ctx: Ctx,
  p: Prepared,
  content: FlyerContent,
  textX: number,
  textRight: number,
  top: number,
  height: number,
  hintColor: string,
  urlColor: string,
  align: 'center' | 'left' = 'center',
): void {
  if (!content.link) {
    return;
  }
  const textW = textRight - textX;
  const textCx = align === 'center' ? textX + textW / 2 : textX;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  const hintFont = flyerFont(800, 40);
  const hintLines = wrapFlyerText(content.scanHint, hintFont, textW, p.measurer).slice(0, 3);
  const urlFontSize = fitText(ctx, content.link.display, textW, 700, 38, 24);
  const urlLines = wrapFlyerText(content.link.display, flyerFont(700, urlFontSize), textW, p.measurer).slice(0, 4);
  const hintLH = 50;
  const urlLH = Math.round(urlFontSize * 1.3);
  const blockH = hintLines.length * hintLH + 26 + urlLines.length * urlLH;
  let ty = top + (height - blockH) / 2;
  ctx.fillStyle = hintColor;
  ctx.font = hintFont;
  for (const line of hintLines) {
    ctx.fillText(line, textCx, ty + hintLH / 2, textW);
    ty += hintLH;
  }
  ty += 26;
  ctx.fillStyle = urlColor;
  ctx.font = flyerFont(700, urlFontSize);
  for (const line of urlLines) {
    ctx.fillText(line, textCx, ty + urlLH / 2, textW);
    ty += urlLH;
  }
}

function drawFooter(ctx: Ctx, footer: string, y: number, color: string, lineColor: string): void {
  const cx = FLYER_WIDTH / 2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.font = flyerFont(700, 34);
  ctx.fillText(footer, cx, y);
  const footerWidth = ctx.measureText(footer).width;
  ctx.strokeStyle = lineColor;
  ctx.lineWidth = 4;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx + side * (footerWidth / 2 + 28), y);
    ctx.lineTo(cx + side * (footerWidth / 2 + 110), y);
    ctx.stroke();
  }
}

/** Draws one of the non-classic templates. */
export function drawTemplateFlyer(
  ctx: Ctx,
  template: Exclude<FlyerTemplateId, 'classic'>,
  content: FlyerContent,
  logo: Logo,
): void {
  ctx.save();
  if (template === 'angled') {
    drawAngled(ctx, content, logo);
  } else if (template === 'court') {
    drawCourt(ctx, content, logo);
  } else {
    drawCoastal(ctx, content, logo);
  }
  ctx.restore();
}
