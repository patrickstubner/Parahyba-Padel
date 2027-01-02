import { groupDisplayNameById } from './groupDisplayName.ts';
import { isFixedTeamConfig } from '../engine/options.ts';
import { computeStandings, computeTeamStandings } from '../engine/standings.ts';
import type { StandingRow, TournamentDay, TournamentState } from '../engine/types.ts';
import type { CopyBundle, Locale } from '../i18n.ts';
import {
  DEFAULT_FLYER_TEMPLATE,
  FLYER_COLORS,
  FLYER_HEIGHT,
  FLYER_WIDTH,
  drawLogoBadge,
  fitText,
  flyerFont,
  formatFlyerMultiDayDate,
  loadFlyerBackground,
  loadFlyerLogo,
  roundRect,
  sanitizeFlyerTemplate,
  validateFlyerLink,
  wrapFlyerText,
  type DrawFlyerOptions,
  type FlyerTemplateId,
  type FlyerTextMeasurer,
} from './flyerGenerator.ts';
import { GROUP_COLOR_STYLES, resolveGroupColors, sanitizeGroupColor, type GroupColorId } from './groupColors.ts';
import { howWePlayRules } from './howWePlay.ts';
import { qrEncode } from './qrEncode.ts';

export const RESULTS_GRAPHIC_WIDTH = FLYER_WIDTH;
export const RESULTS_GRAPHIC_HEIGHT = FLYER_HEIGHT;
/** Minimum 4-module quiet zone around QR codes for reliable full-poster scanning. */
export const RESULTS_QR_QUIET_MODULES = 4;

export interface ResultsRow {
  rank: number;
  name: string;
  points: number;
  diff: number;
  wins: number;
}

export interface ResultsPodiumGroup {
  groupId: string | null;
  groupName: string | null;
  groupColor?: GroupColorId;
  podium: ResultsRow[];
  standings: ResultsRow[];
}

export interface ResultsGraphicContent {
  brand: string;
  kicker: string;
  title: string;
  dateText: string;
  formatText: string;
  unitLabel: string;
  standingsLabel: string;
  groups: ResultsPodiumGroup[];
  showStandings: boolean;
  link: { url: string; display: string } | null;
  scanHint: string;
  footer: string;
}

type Ctx = CanvasRenderingContext2D;

function toResultsRow(row: StandingRow): ResultsRow {
  return {
    rank: row.rank,
    name: row.name,
    points: row.points,
    diff: row.diff,
    wins: row.wins,
  };
}

/** Download file name: parahyba-padel-<slug>-results.png. */
export function resultsFileName(title: string): string {
  const slug = title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '');
  return `parahyba-padel-${slug || 'tournament'}-results.png`;
}

/**
 * Extracts podium and standings data using the exact same engine logic as the live view
 * (honoring fixed teams, grouped tournaments, voided matches, substitutions, and knockout finals).
 */
export function extractResultsGroups(state: TournamentState): ResultsPodiumGroup[] {
  const fixedTeam = isFixedTeamConfig(state.config);

  if (state.groups.length === 0) {
    const rows = (fixedTeam ? computeTeamStandings(state) : computeStandings(state)).map(toResultsRow);
    return [
      {
        groupId: null,
        groupName: null,
        podium: rows.slice(0, 3),
        standings: rows.slice(0, 8),
      },
    ];
  }

  const colors = resolveGroupColors(state.groups);
  return state.groups
    .map((group) => {
      const rows = (fixedTeam ? computeTeamStandings(state, group.id) : computeStandings(state, group.id)).map(
        toResultsRow,
      );
      const color = colors.get(group.id);
      return {
        groupId: group.id,
        groupName: group.name,
        ...(color ? { groupColor: color } : {}),
        podium: rows.slice(0, 3),
        standings: rows.slice(0, 6),
      };
    })
    .filter((entry) => entry.podium.length > 0);
}

/** Builds localized 9:16 results graphic content from tournament state and options. */
export function buildResultsGraphicContent(args: {
  copy: CopyBundle;
  locale: Locale;
  title: string;
  eventDate: string;
  scheduleDays?: readonly TournamentDay[];
  state: TournamentState;
  showStandings: boolean;
  publicLink: string | null;
}): ResultsGraphicContent {
  const { copy, locale, title, eventDate, scheduleDays, state, showStandings, publicLink } = args;
  const rules = howWePlayRules(copy, state.config);
  const checked = publicLink ? validateFlyerLink(publicLink) : { status: 'empty' as const };
  return {
    brand: 'PARAHYBA PADEL',
    kicker: copy.podium.toUpperCase(),
    title: title.trim() || copy.flyerUntitled,
    dateText: formatFlyerMultiDayDate(eventDate, scheduleDays, locale) || eventDate,
    formatText: rules.title,
    unitLabel: state.config.scoreUnit === 'points' ? copy.points : copy.gamesUnit,
    standingsLabel: copy.finalTable,
    groups: extractResultsGroups(state).map((entry) => {
      const displayName = groupDisplayNameById(state.groups, entry.groupId, copy);
      return entry.groupId !== null && entry.groupName && displayName !== undefined
        ? { ...entry, groupName: displayName }
        : entry;
    }),
    showStandings,
    link: checked.status === 'valid' ? { url: checked.url, display: checked.display } : null,
    scanHint: copy.resultsShareScanHint,
    footer: copy.flyerFooter,
  };
}

function drawQrWithQuietZone(ctx: Ctx, matrix: boolean[][], x: number, y: number, size: number): void {
  const n = matrix.length;
  const quiet = RESULTS_QR_QUIET_MODULES;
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

function templateAccent(template: FlyerTemplateId): { glow: string; border: string; topBg: string; bottomBg: string } {
  switch (template) {
    case 'angled':
      return { glow: 'rgba(240, 106, 20, 0.28)', border: '#F06A14', topBg: '#06143A', bottomBg: '#0C2152' };
    case 'court':
      return { glow: 'rgba(255, 138, 0, 0.34)', border: '#FF8A00', topBg: '#12173A', bottomBg: '#1F1B47' };
    case 'coastal':
      return { glow: 'rgba(56, 189, 248, 0.24)', border: '#38BDF8', topBg: '#04122E', bottomBg: '#07224A' };
    case 'arena3d':
      return { glow: 'rgba(255, 155, 26, 0.34)', border: '#FF9B1A', topBg: '#050D22', bottomBg: '#0B2452' };
    case 'grandslam':
      return { glow: 'rgba(243, 195, 85, 0.32)', border: '#E8B34A', topBg: '#080C18', bottomBg: '#141E36' };
    case 'palmcourt':
      return { glow: 'rgba(66, 229, 218, 0.28)', border: '#42E5DA', topBg: '#03192C', bottomBg: '#073A54' };
    default:
      return { glow: 'rgba(247, 136, 18, 0.30)', border: '#F78812', topBg: '#040E2B', bottomBg: '#0B2563' };
  }
}

function drawBackground(
  ctx: Ctx,
  template: FlyerTemplateId,
  background: DrawFlyerOptions['background'],
): void {
  const W = RESULTS_GRAPHIC_WIDTH;
  const H = RESULTS_GRAPHIC_HEIGHT;
  const accent = templateAccent(template);
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, accent.topBg);
  grad.addColorStop(0.55, FLYER_COLORS.bgMid);
  grad.addColorStop(1, accent.bottomBg);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  if (background && background.width > 0 && background.height > 0) {
    const scale = Math.max(W / background.width, H / background.height);
    const dw = background.width * scale;
    const dh = background.height * scale;
    ctx.save();
    ctx.globalAlpha = 0.42;
    ctx.drawImage(background, (W - dw) / 2, (H - dh) / 2, dw, dh);
    ctx.restore();
  }

  // Dark editorial scrim for legible podium text.
  const scrim = ctx.createLinearGradient(0, 0, 0, H);
  scrim.addColorStop(0, 'rgba(4, 14, 43, 0.84)');
  scrim.addColorStop(0.45, 'rgba(5, 19, 56, 0.72)');
  scrim.addColorStop(0.85, 'rgba(4, 14, 43, 0.88)');
  scrim.addColorStop(1, 'rgba(4, 14, 43, 0.96)');
  ctx.fillStyle = scrim;
  ctx.fillRect(0, 0, W, H);

  // Subtle top accent glow.
  const glow = ctx.createRadialGradient(W / 2, 260, 40, W / 2, 260, 520);
  glow.addColorStop(0, accent.glow);
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, 820);

  // Subtle top bar accent.
  ctx.fillStyle = accent.border;
  ctx.fillRect(0, 0, W, 14);
}

function truncateLine(ctx: Ctx, text: string, font: string, maxWidth: number): string {
  ctx.font = font;
  if (ctx.measureText(text).width <= maxWidth) return text;
  let value = text.trim();
  while (value.length > 1 && ctx.measureText(`${value}…`).width > maxWidth) {
    value = value.slice(0, -1).trimEnd();
  }
  return `${value}…`;
}

/**
 * Draws the 1080x1920 9:16 tournament podium / results story graphic onto a Canvas 2D context.
 * Pure drawing: all labels are already localized and any link must already be validated.
 */
export function drawResultsGraphic(
  ctx: Ctx,
  content: ResultsGraphicContent,
  options: DrawFlyerOptions = {},
): void {
  const W = RESULTS_GRAPHIC_WIDTH;
  const H = RESULTS_GRAPHIC_HEIGHT;
  const CX = W / 2;
  const template = sanitizeFlyerTemplate(options.template);
  const accent = templateAccent(template);
  const measurer: FlyerTextMeasurer = {
    measure: (text, font) => {
      ctx.font = font;
      return ctx.measureText(text).width;
    },
  };

  drawBackground(ctx, template, options.background ?? null);

  // Header: club logo badge + brand text.
  drawLogoBadge(ctx, options.logo ?? null, CX, 106, 48, { ring: accent.border, ringWidth: 4 });

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = FLYER_COLORS.orangeBright;
  ctx.font = flyerFont(900, 26);
  ctx.fillText(content.brand, CX, 170);

  // Kicker pill ("PODIUM").
  const kickerText = `🏆  ${content.kicker}`;
  ctx.font = flyerFont(900, 26);
  const kickerW = Math.min(460, ctx.measureText(kickerText).width + 54);
  ctx.fillStyle = 'rgba(216, 240, 40, 0.14)';
  roundRect(ctx, CX - kickerW / 2, 214, kickerW, 48, 24);
  ctx.fill();
  ctx.strokeStyle = FLYER_COLORS.lime;
  ctx.lineWidth = 2;
  roundRect(ctx, CX - kickerW / 2, 214, kickerW, 48, 24);
  ctx.stroke();
  ctx.fillStyle = FLYER_COLORS.lime;
  ctx.fillText(kickerText, CX, 224);

  // Tournament title (up to 2 wrapped lines).
  const titleSize = fitText(ctx, content.title, 920, 900, 66, 40);
  const titleFont = flyerFont(900, titleSize, true);
  const titleLines = wrapFlyerText(content.title, titleFont, 920, measurer).slice(0, 2);
  ctx.font = titleFont;
  ctx.fillStyle = FLYER_COLORS.white;
  let cursorY = 286;
  for (const line of titleLines) {
    ctx.fillText(line, CX, cursorY);
    cursorY += titleSize + 10;
  }

  // Date & format meta line.
  const metaLine = [content.dateText, content.formatText].filter(Boolean).join('  ·  ');
  const metaFont = flyerFont(700, 26);
  ctx.font = metaFont;
  ctx.fillStyle = FLYER_COLORS.secondary;
  ctx.fillText(truncateLine(ctx, metaLine, metaFont, 940), CX, cursorY + 8);
  cursorY += 58;

  // Reserve bottom region for QR card (if enabled) + club footer.
  const footerY = H - 72;
  const qrCardHeight = content.link ? 250 : 0;
  const qrTop = content.link ? footerY - qrCardHeight - 28 : footerY - 24;
  const contentBottom = qrTop - 24;

  const isGrouped = content.groups.length > 1 || (content.groups.length === 1 && Boolean(content.groups[0]?.groupName));

  if (!isGrouped) {
    const open = content.groups[0];
    const podium = open?.podium ?? [];
    // Draw 3-step visual podium: 2nd (left), 1st (center elevated), 3rd (right).
    const podiumSlots = [
      { idx: 1, rankLabel: '2º', x: 76, w: 288, topOffset: 54, h: 252, highlight: false },
      { idx: 0, rankLabel: '🏆 1º', x: 384, w: 312, topOffset: 0, h: 306, highlight: true },
      { idx: 2, rankLabel: '3º', x: 716, w: 288, topOffset: 82, h: 224, highlight: false },
    ];
    const podiumTop = cursorY + 12;
    for (const slot of podiumSlots) {
      const entry = podium[slot.idx];
      if (!entry) continue;
      const boxY = podiumTop + slot.topOffset;
      ctx.fillStyle = slot.highlight ? 'rgba(247, 136, 18, 0.24)' : 'rgba(10, 31, 86, 0.88)';
      roundRect(ctx, slot.x, boxY, slot.w, slot.h, 24);
      ctx.fill();
      ctx.strokeStyle = slot.highlight ? FLYER_COLORS.lime : 'rgba(247, 136, 18, 0.65)';
      ctx.lineWidth = slot.highlight ? 4 : 2.5;
      roundRect(ctx, slot.x, boxY, slot.w, slot.h, 24);
      ctx.stroke();

      const slotCx = slot.x + slot.w / 2;
      ctx.textAlign = 'center';
      ctx.fillStyle = slot.highlight ? FLYER_COLORS.lime : FLYER_COLORS.orangeBright;
      ctx.font = flyerFont(900, slot.highlight ? 38 : 32);
      ctx.fillText(slot.rankLabel, slotCx, boxY + 24);

      const nameFont = flyerFont(900, slot.highlight ? 30 : 25);
      const nameLines = wrapFlyerText(entry.name, nameFont, slot.w - 32, measurer).slice(0, 3);
      ctx.font = nameFont;
      ctx.fillStyle = FLYER_COLORS.white;
      let ny = boxY + (slot.highlight ? 88 : 74);
      for (const line of nameLines) {
        ctx.fillText(line, slotCx, ny);
        ny += slot.highlight ? 36 : 30;
      }

      ctx.font = flyerFont(800, 22);
      ctx.fillStyle = FLYER_COLORS.secondary;
      ctx.fillText(`${entry.points} ${content.unitLabel}`, slotCx, boxY + slot.h - 44);
    }
    cursorY = podiumTop + 332;

    // Optional compact final standings table below podium.
    const standings = open?.standings ?? [];
    if (content.showStandings && standings.length > 0 && contentBottom - cursorY >= 180) {
      const cardX = 76;
      const cardW = W - 152;
      const rowH = 54;
      const headerH = 58;
      const maxRows = Math.min(standings.length, Math.max(3, Math.floor((contentBottom - cursorY - headerH - 20) / rowH)));
      const cardH = headerH + maxRows * rowH + 16;

      ctx.fillStyle = 'rgba(6, 21, 51, 0.88)';
      roundRect(ctx, cardX, cursorY, cardW, cardH, 22);
      ctx.fill();
      ctx.strokeStyle = 'rgba(247, 136, 18, 0.48)';
      ctx.lineWidth = 2;
      roundRect(ctx, cardX, cursorY, cardW, cardH, 22);
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.fillStyle = FLYER_COLORS.orangeBright;
      ctx.font = flyerFont(900, 24, true);
      ctx.fillText(content.standingsLabel.toUpperCase(), cardX + 28, cursorY + 18);

      let ry = cursorY + headerH;
      for (let i = 0; i < maxRows; i++) {
        const row = standings[i];
        if (!row) continue;
        if (i > 0) {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
          ctx.fillRect(cardX + 24, ry - 1, cardW - 48, 1);
        }
        ctx.textAlign = 'left';
        ctx.font = flyerFont(900, 24);
        ctx.fillStyle = row.rank === 1 ? FLYER_COLORS.lime : FLYER_COLORS.orangeBright;
        ctx.fillText(`${row.rank}.`, cardX + 28, ry + 13);

        const rowNameFont = flyerFont(800, 24);
        ctx.font = rowNameFont;
        ctx.fillStyle = FLYER_COLORS.white;
        ctx.fillText(truncateLine(ctx, row.name, rowNameFont, cardW - 270), cardX + 82, ry + 13);

        ctx.textAlign = 'right';
        ctx.font = flyerFont(900, 24);
        ctx.fillStyle = FLYER_COLORS.white;
        ctx.fillText(`${row.points}`, cardX + cardW - 110, ry + 13);

        ctx.font = flyerFont(700, 21);
        ctx.fillStyle = row.diff > 0 ? FLYER_COLORS.lime : FLYER_COLORS.secondary;
        ctx.fillText(row.diff > 0 ? `+${row.diff}` : `${row.diff}`, cardX + cardW - 28, ry + 15);
        ry += rowH;
      }
    }
  } else {
    // Grouped tournament: one styled card per group with colored badge + top 3 podium rows.
    const groups = content.groups.slice(0, 6);
    const availableH = Math.max(300, contentBottom - cursorY);
    const gap = 18;
    const cardH = Math.min(248, Math.floor((availableH - gap * Math.max(0, groups.length - 1)) / Math.max(1, groups.length)));
    const cardX = 76;
    const cardW = W - 152;
    let gy = cursorY + 6;

    for (const group of groups) {
      const normalizedColor = sanitizeGroupColor(group.groupColor);
      const style = normalizedColor ? GROUP_COLOR_STYLES[normalizedColor] : undefined;
      const stripeColor = style?.bg ?? accent.border;

      ctx.fillStyle = 'rgba(6, 21, 51, 0.9)';
      roundRect(ctx, cardX, gy, cardW, cardH, 22);
      ctx.fill();
      ctx.strokeStyle = stripeColor;
      ctx.lineWidth = 2.5;
      roundRect(ctx, cardX, gy, cardW, cardH, 22);
      ctx.stroke();

      // Colored group badge header.
      ctx.fillStyle = stripeColor;
      ctx.beginPath();
      ctx.arc(cardX + 36, gy + 32, 9, 0, Math.PI * 2);
      ctx.fill();

      ctx.textAlign = 'left';
      const groupTitleFont = flyerFont(900, 26);
      ctx.font = groupTitleFont;
      ctx.fillStyle = FLYER_COLORS.white;
      ctx.fillText(truncateLine(ctx, group.groupName ?? '', groupTitleFont, cardW - 84), cardX + 58, gy + 18);

      // Podium 1..3 rows inside the group card.
      const rowAreaTop = gy + 60;
      const places = group.podium.slice(0, 3);
      const rowStep = Math.min(54, Math.floor((cardH - 72) / Math.max(1, places.length)));
      for (let pIdx = 0; pIdx < places.length; pIdx++) {
        const entry = places[pIdx];
        if (!entry) continue;
        const ry = rowAreaTop + pIdx * rowStep;
        ctx.textAlign = 'left';
        ctx.font = flyerFont(900, pIdx === 0 ? 25 : 22);
        ctx.fillStyle = pIdx === 0 ? FLYER_COLORS.lime : FLYER_COLORS.orangeBright;
        ctx.fillText(pIdx === 0 ? '🏆 1º' : `${pIdx + 1}º`, cardX + 28, ry);

        const pFont = flyerFont(pIdx === 0 ? 900 : 700, pIdx === 0 ? 25 : 22);
        ctx.font = pFont;
        ctx.fillStyle = FLYER_COLORS.white;
        ctx.fillText(truncateLine(ctx, entry.name, pFont, cardW - 260), cardX + 114, ry);

        ctx.textAlign = 'right';
        ctx.font = flyerFont(800, 21);
        ctx.fillStyle = FLYER_COLORS.secondary;
        ctx.fillText(`${entry.points} ${content.unitLabel}`, cardX + cardW - 28, ry + 1);
      }

      gy += cardH + gap;
    }
  }

  // Optional QR code & public results link card (with 4-module quiet zone).
  if (content.link) {
    const qrCardX = 76;
    const qrCardW = W - 152;
    ctx.fillStyle = 'rgba(6, 21, 51, 0.92)';
    roundRect(ctx, qrCardX, qrTop, qrCardW, qrCardHeight, 24);
    ctx.fill();
    ctx.strokeStyle = 'rgba(247, 136, 18, 0.65)';
    ctx.lineWidth = 2.5;
    roundRect(ctx, qrCardX, qrTop, qrCardW, qrCardHeight, 24);
    ctx.stroke();

    const qrSize = 204;
    const qrX = qrCardX + 26;
    const qrY = qrTop + Math.round((qrCardHeight - qrSize) / 2);
    const matrix = qrEncode(content.link.url);
    if (matrix) {
      drawQrWithQuietZone(ctx, matrix, qrX, qrY, qrSize);
    }

    const textX = qrX + qrSize + 30;
    const textMaxW = qrCardX + qrCardW - textX - 26;
    ctx.textAlign = 'left';
    ctx.fillStyle = FLYER_COLORS.lime;
    ctx.font = flyerFont(900, 24);
    ctx.fillText(truncateLine(ctx, content.scanHint, flyerFont(900, 24), textMaxW), textX, qrTop + 54);

    const urlFont = flyerFont(700, 22);
    const urlLines = wrapFlyerText(content.link.display, urlFont, textMaxW, measurer).slice(0, 3);
    ctx.font = urlFont;
    ctx.fillStyle = FLYER_COLORS.white;
    let uy = qrTop + 98;
    for (const line of urlLines) {
      ctx.fillText(line, textX, uy);
      uy += 30;
    }
  }

  // Club footer.
  ctx.textAlign = 'center';
  ctx.fillStyle = FLYER_COLORS.secondary;
  ctx.font = flyerFont(800, 22);
  ctx.fillText(content.footer, CX, footerY);
}

/** Renders the 1080x1920 podium/results story graphic to a PNG blob, 100% client-side. */
export async function renderResultsGraphicPng(
  content: ResultsGraphicContent,
  template: unknown = DEFAULT_FLYER_TEMPLATE,
): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = RESULTS_GRAPHIC_WIDTH;
  canvas.height = RESULTS_GRAPHIC_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('canvas_unavailable');
  }
  const [logo, background] = await Promise.all([loadFlyerLogo(), loadFlyerBackground(template)]);
  drawResultsGraphic(ctx, content, { logo, template, background });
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
