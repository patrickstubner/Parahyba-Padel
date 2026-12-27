import { foldName } from './foldName.ts';
import { nextGroupColor, withGroupColors, type GroupColorId } from './groupColors.ts';
import { classifyScanLine } from './ocr/parse.ts';
import { assignDefaultGroups, sanitizeName } from '../state/draftOps.ts';
import { nextGroupId, nextPlayerId } from '../state/ids.ts';
import type { SetupDraft, SetupGroup, SetupPlayer } from '../state/templates.ts';

/** Hardened DoS & Zip-bomb caps for client-side roster imports. */
export const GRIPO_MAX_TEXT_BYTES = 1 * 1024 * 1024; // 1 MB
export const GRIPO_MAX_XLSX_BYTES = 2 * 1024 * 1024; // 2 MB
export const GRIPO_MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
export const GRIPO_MAX_ROWS = 500;
export const GRIPO_MAX_COLS = 30;
export const GRIPO_MAX_GROUPS = 24;
export const GRIPO_MAX_PLAYERS = 256;
export const GRIPO_MAX_NAME_LENGTH = 80;

export type GripoImportErrorCode =
  | 'empty_input'
  | 'file_too_large'
  | 'legacy_xls'
  | 'invalid_xlsx'
  | 'unsupported_file'
  | 'no_players_found';

export interface ParsedRosterGroup {
  key: string;
  name: string;
  players: string[];
}

export interface ParsedRoster {
  groups: ParsedRosterGroup[];
  ungrouped: string[];
  duplicateCount: number;
  skippedLines: number;
  truncated: boolean;
}

export type GripoParseResult =
  | { ok: true; roster: ParsedRoster }
  | { ok: false; code: GripoImportErrorCode };

export type GripoImportMode = 'merge' | 'replace';

export interface GripoImportPlan {
  groups: Array<{ name: string; players: string[] }>;
  ungrouped: string[];
  /** Optional target group name (folded) for ungrouped players when groups are active. */
  ungroupedTargetGroupName?: string | null;
}

export interface GripoApplyResult {
  draft: SetupDraft;
  groupsCreated: number;
  groupsActivated: number;
  playersAdded: number;
  duplicatesSkipped: number;
  cappedSkipped: number;
}

const FORBIDDEN_NAMES = new Set(['__proto__', 'constructor', 'prototype']);

const GROUP_HEADER_TOKENS = new Set([
  'group',
  'groups',
  'grupo',
  'grupos',
  'categoria',
  'categorias',
  'category',
  'categories',
  'cat',
  'gruppe',
  'gruppen',
  'kategorie',
  'kategorien',
  'classe',
  'class',
  'nivel',
  'level',
  'divisao',
  'division',
  'chave',
  'serie',
  'turma',
  'pool',
  'bracket',
  'groep',
  'grupa',
  'grupp',
  'gruppo',
  'groupe',
]);

const PLAYER_HEADER_TOKENS = new Set([
  'player',
  'players',
  'jogador',
  'jogadores',
  'jogadora',
  'jogadoras',
  'name',
  'names',
  'nome',
  'nomes',
  'atleta',
  'atletas',
  'participante',
  'participantes',
  'spieler',
  'teilnehmer',
  'jugador',
  'jugadores',
  'joueur',
  'joueurs',
  'giocatore',
  'giocatori',
  'speler',
  'spelers',
  'zawodnik',
  'zawodnicy',
  'spelare',
  'dupla',
  'parceiro',
  'parceira',
  'partner',
]);

const GENERIC_SHEET_NAMES = /^(sheet|planilha|plan|tabelle|hoja|feuil|foglio|blad|arkusz|blad|лист)s*d*$/i;

const EXPLICIT_GROUP_PREFIX =
  /^(grupo|group|categoria|category|gruppe|kategorie|classe|class|nivel|n[ií]vel|level|divis[aã]o|division|chave|s[eé]rie|turma|pool|bracket|cat\.?)(?=[\s:.-]|$)[\s:.-]*(.*)$/i;

const STANDALONE_GROUP_LABELS = new Set([
  'iniciante',
  'iniciantes',
  'intermediario',
  'intermediarios',
  'avancado',
  'avancados',
  'feminino',
  'masculino',
  'misto',
  'mista',
  'open',
  'pro',
  'elite',
  'amador',
  'amadores',
  'beginner',
  'intermediate',
  'advanced',
  'mixed',
  'women',
  'men',
  'damen',
  'herren',
  'anfanger',
  'anfaenger',
  'fortgeschritten',
  'fortgeschrittene',
]);

const METADATA_HEADING_TOKENS = new Set([
  'data',
  'date',
  'datum',
  'hora',
  'horario',
  'time',
  'uhrzeit',
  'local',
  'location',
  'ort',
  'endereco',
  'address',
  'quadra',
  'quadras',
  'court',
  'courts',
  'platz',
  'valor',
  'preco',
  'price',
  'pix',
  'obs',
  'nota',
  'notas',
  'note',
  'notes',
  'info',
  'contato',
  'contact',
  'organizador',
  'organizer',
  'confirmados',
  'confirmed',
  'lista',
  'list',
  'espera',
  'waitlist',
  'reserva',
  'reservas',
]);

/**
 * Strips control characters, zero-width chars, CSV/Excel formula prefixes,
 * collapses whitespace, caps length, and rejects prototype-pollution keys.
 */
export function normalizeImportedName(raw: unknown): string {
  if (raw === null || raw === undefined) {
    return '';
  }
  let stripped = '';
  for (const ch of String(raw)) {
    const cp = ch.codePointAt(0) ?? 0;
    const isControl = cp <= 0x1f || (cp >= 0x7f && cp <= 0x9f);
    const isZeroWidth = (cp >= 0x200b && cp <= 0x200d) || cp === 0xfeff;
    stripped += isControl || isZeroWidth ? ' ' : ch;
  }
  const text = stripped.replace(/\s+/g, ' ').trim();
  if (!text) {
    return '';
  }
  // Strip leading spreadsheet formula / text-escape prefixes (=, leading ')
  const noFormula = text.replace(/^[=']+/, '').trim();
  const clean = sanitizeName(noFormula).slice(0, GRIPO_MAX_NAME_LENGTH);
  if (!clean) {
    return '';
  }
  if (FORBIDDEN_NAMES.has(clean.toLowerCase())) {
    return '';
  }
  return clean;
}

function cleanGroupHeading(raw: string): string {
  let s = raw.trim();
  // Strip wrapping markdown / decorative borders like "--- Iniciante ---", "*Grupo A*", "[Open]", "# Feminino"
  s = s.replace(/^(?:[#*=—–_~[(•·-]|🎾|🏆|📋|👥)+\s*/u, '');
  s = s.replace(/\s*[#*=—–_~\]):-]+$/u, '');
  // Strip trailing player count like "(8)", "(8 jogadores)", "- 6 players"
  s = s.replace(/\s*\(\s*\d+\s*(jogadores|jogadoras|players|spieler|atletas|duplas)?\s*\)$/i, '');
  s = s.replace(/\s*[-–—]\s*\d+\s*(jogadores|jogadoras|players|spieler|atletas|duplas)$/i, '');
  return normalizeImportedName(s);
}

function stripPlayerPrefix(raw: string): string {
  let s = raw.trim();
  // Strip leading numbering or bullet symbols
  s = s.replace(/^\s*(?:✅|☑️|✔️|🎾|[•▪▫◦▸▹►●○*—–-]|\d{1,3}\s*[.):-]|\(\d{1,3}\))\s*/u, '');
  // Strip trailing payment/status tags like "(pago)", "- pago", "✅", "[ok]"
  s = s.replace(/\s*(?:✅|☑️|✔️|❌|\((?:pago|paid|ok|confirmado|conf\.?)\)|\[(?:pago|paid|ok)\]|[-–]\s*(?:pago|paid|ok|confirmado))\s*$/iu, '');
  return normalizeImportedName(s);
}

function isMetadataHeading(candidate: string): boolean {
  const folded = foldName(candidate).replace(/[^a-z0-9\s]/g, '').trim();
  if (!folded) {
    return true;
  }
  const firstWord = folded.split(/\s+/)[0] ?? '';
  return METADATA_HEADING_TOKENS.has(folded) || METADATA_HEADING_TOKENS.has(firstWord);
}

function looksLikePlayerName(name: string): boolean {
  if (name.length < 2) {
    return false;
  }
  if (!/\p{L}/u.test(name)) {
    return false;
  }
  if (/^https?:\/\//i.test(name) || /@/.test(name)) {
    return false;
  }
  // Pure phone numbers / prices / dates
  if (/^(?:r\$|chf|eur|usd)\s*\d/i.test(name)) {
    return false;
  }
  if (classifyScanLine(name, []) === 'noise') {
    return false;
  }
  return true;
}

/**
 * RFC 4180 delimited text parser supporting comma, semicolon, or tab.
 * Enforces row and column caps to protect against DoS.
 */
export function parseDelimitedMatrix(
  text: string,
  delimiter?: ',' | ';' | '\t',
): { rows: string[][]; truncated: boolean } {
  const clean = text.replace(/^\uFEFF/, '');
  const sep = delimiter ?? detectDelimiter(clean);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  let truncated = false;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"' && field.length === 0) {
      inQuotes = true;
      continue;
    }
    if (ch === sep) {
      if (row.length < GRIPO_MAX_COLS) {
        row.push(field);
      } else {
        truncated = true;
      }
      field = '';
      continue;
    }
    if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && clean[i + 1] === '\n') {
        i += 1;
      }
      if (row.length < GRIPO_MAX_COLS) {
        row.push(field);
      } else {
        truncated = true;
      }
      field = '';
      if (row.some((cell) => cell.trim().length > 0)) {
        if (rows.length < GRIPO_MAX_ROWS) {
          rows.push(row);
        } else {
          truncated = true;
          break;
        }
      }
      row = [];
      continue;
    }
    field += ch;
  }

  if (!truncated && (field.length > 0 || row.length > 0)) {
    if (row.length < GRIPO_MAX_COLS) {
      row.push(field);
    } else {
      truncated = true;
    }
    if (row.some((cell) => cell.trim().length > 0)) {
      if (rows.length < GRIPO_MAX_ROWS) {
        rows.push(row);
      } else {
        truncated = true;
      }
    }
  }

  return { rows, truncated };
}

function detectDelimiter(text: string): ',' | ';' | '\t' {
  const sampleLines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .slice(0, 12);
  const candidates: Array<',' | ';' | '\t'> = ['\t', ';', ','];
  let best: ',' | ';' | '\t' = ',';
  let bestScore = 0;

  for (const sep of candidates) {
    let linesWithSep = 0;
    let totalCount = 0;
    for (const line of sampleLines) {
      const count = countUnquoted(line, sep);
      if (count > 0) {
        linesWithSep += 1;
        totalCount += count;
      }
    }
    const score = linesWithSep * 10 + totalCount;
    if (score > bestScore) {
      bestScore = score;
      best = sep;
    }
  }
  return best;
}

function countUnquoted(line: string, sep: string): number {
  let inQuotes = false;
  let count = 0;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (!inQuotes && ch === sep) {
      count += 1;
    }
  }
  return count;
}

function looksLikeDelimitedText(text: string): boolean {
  const lines = text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .slice(0, 20);
  if (lines.length < 2) {
    return false;
  }
  for (const sep of ['\t', ';', ','] as const) {
    const counts = lines.map((line) => countUnquoted(line, sep));
    const multiColLines = counts.filter((c) => c >= 1).length;
    if (multiColLines >= Math.ceil(lines.length * 0.6)) {
      return true;
    }
  }
  return false;
}

function headerToken(cell: string): string {
  return foldName(cell).replace(/[^a-z0-9]/g, '');
}

function isGroupHeaderCell(cell: string): boolean {
  const token = headerToken(cell);
  if (GROUP_HEADER_TOKENS.has(token)) {
    return true;
  }
  const first = foldName(cell).split(/[\s/_-]+/)[0] ?? '';
  return GROUP_HEADER_TOKENS.has(first);
}

function isPlayerHeaderCell(cell: string): boolean {
  const token = headerToken(cell);
  if (PLAYER_HEADER_TOKENS.has(token)) {
    return true;
  }
  const first = foldName(cell).split(/[\s/_-]+/)[0] ?? '';
  return PLAYER_HEADER_TOKENS.has(first);
}

class RosterAccumulator {
  private readonly groups = new Map<string, ParsedRosterGroup>();
  private readonly seenPlayers = new Set<string>();
  private readonly ungrouped: string[] = [];
  private totalPlayers = 0;
  public duplicateCount = 0;
  public skippedLines = 0;
  public truncated = false;

  ensureGroup(rawName: string): ParsedRosterGroup | null {
    const name = normalizeImportedName(rawName);
    if (!name) {
      return null;
    }
    const key = foldName(name);
    if (!key) {
      return null;
    }
    const existing = this.groups.get(key);
    if (existing) {
      return existing;
    }
    if (this.groups.size >= GRIPO_MAX_GROUPS) {
      this.truncated = true;
      return null;
    }
    const created: ParsedRosterGroup = { key, name, players: [] };
    this.groups.set(key, created);
    return created;
  }

  addPlayer(rawName: string, rawGroupName: string | null): void {
    const name = stripPlayerPrefix(rawName);
    if (!name || !looksLikePlayerName(name)) {
      this.skippedLines += 1;
      return;
    }
    const key = foldName(name);
    if (!key) {
      this.skippedLines += 1;
      return;
    }
    if (this.seenPlayers.has(key)) {
      this.duplicateCount += 1;
      return;
    }
    if (this.totalPlayers >= GRIPO_MAX_PLAYERS) {
      this.truncated = true;
      return;
    }
    if (rawGroupName) {
      const group = this.ensureGroup(rawGroupName);
      if (group) {
        this.seenPlayers.add(key);
        this.totalPlayers += 1;
        group.players.push(name);
        return;
      }
    }
    this.seenPlayers.add(key);
    this.totalPlayers += 1;
    this.ungrouped.push(name);
  }

  build(): ParsedRoster {
    const nonEmptyGroups = [...this.groups.values()].filter((g) => g.players.length > 0);
    return {
      groups: nonEmptyGroups,
      ungrouped: this.ungrouped,
      duplicateCount: this.duplicateCount,
      skippedLines: this.skippedLines,
      truncated: this.truncated,
    };
  }
}

/**
 * Parses a 2D spreadsheet/CSV matrix into groups and players.
 * Supports:
 * - Single-column lists (delegates to line parser)
 * - Header-based tabular data (Group + Player / Player 1 & Player 2 columns)
 * - Headerless 2-column Group/Player or Player/Group lists
 * - Multi-column Group-per-Column matrices (row 0 = group names, rows 1..N = players)
 */
export function parseRosterMatrix(
  rawRows: unknown[][],
  fallbackGroupName: string | null = null,
): GripoParseResult {
  const acc = new RosterAccumulator();
  const rows: string[][] = [];

  for (let r = 0; r < rawRows.length; r += 1) {
    if (rows.length >= GRIPO_MAX_ROWS) {
      acc.truncated = true;
      break;
    }
    const src = rawRows[r] ?? [];
    if (src.length > GRIPO_MAX_COLS) {
      acc.truncated = true;
    }
    const limited = src.slice(0, GRIPO_MAX_COLS).map((cell) =>
      cell === null || cell === undefined ? '' : String(cell).trim(),
    );
    if (limited.some((cell) => cell.length > 0)) {
      rows.push(limited);
    }
  }

  if (rows.length === 0) {
    return { ok: false, code: 'empty_input' };
  }

  const maxCols = Math.max(...rows.map((row) => row.length));
  if (maxCols <= 1) {
    const joined = rows.map((row) => row[0] ?? '').join('\n');
    const textResult = parseTextRosterLines(joined, fallbackGroupName);
    if (!textResult.ok) {
      return textResult;
    }
    return {
      ok: true,
      roster: {
        ...textResult.roster,
        truncated: textResult.roster.truncated || acc.truncated,
      },
    };
  }

  const firstRow = rows[0] ?? [];
  const groupCols: number[] = [];
  const playerCols: number[] = [];
  for (let c = 0; c < firstRow.length; c += 1) {
    const cell = firstRow[c] ?? '';
    if (!cell) continue;
    if (isGroupHeaderCell(cell)) {
      groupCols.push(c);
    } else if (isPlayerHeaderCell(cell)) {
      playerCols.push(c);
    }
  }

  if (playerCols.length > 0) {
    const groupCol = groupCols[0] ?? -1;
    let lastGroup: string | null = fallbackGroupName;
    for (let r = 1; r < rows.length; r += 1) {
      const row = rows[r] ?? [];
      if (groupCol >= 0) {
        const gCell = normalizeImportedName(row[groupCol] ?? '');
        if (gCell) {
          lastGroup = gCell;
        }
      }
      for (const pCol of playerCols) {
        const pCell = row[pCol] ?? '';
        if (pCell.trim().length > 0) {
          acc.addPlayer(pCell, lastGroup);
        }
      }
    }
    const roster = acc.build();
    return roster.groups.length === 0 && roster.ungrouped.length === 0
      ? { ok: false, code: 'no_players_found' }
      : { ok: true, roster };
  }

  // Headerless 2-column heuristic: distinguish [Group, Player] / [Player, Group] vs 2-column group matrix
  if (maxCols === 2 && rows.length >= 2) {
    const col0Vals = rows.map((r) => normalizeImportedName(r[0] ?? '')).filter(Boolean);
    const col1Vals = rows.map((r) => normalizeImportedName(r[1] ?? '')).filter(Boolean);
    const unique0 = new Set(col0Vals.map(foldName)).size;
    const unique1 = new Set(col1Vals.map(foldName)).size;
    const col0Repeated = col0Vals.length >= 3 && unique0 < col0Vals.length && unique0 <= Math.ceil(col0Vals.length / 2);
    const col1Repeated = col1Vals.length >= 3 && unique1 < col1Vals.length && unique1 <= Math.ceil(col1Vals.length / 2);

    if (col0Repeated && !col1Repeated) {
      let lastGroup: string | null = fallbackGroupName;
      for (const row of rows) {
        const gCell = normalizeImportedName(row[0] ?? '');
        if (gCell) lastGroup = gCell;
        if ((row[1] ?? '').trim()) acc.addPlayer(row[1] ?? '', lastGroup);
      }
      const roster = acc.build();
      return roster.groups.length === 0 && roster.ungrouped.length === 0
        ? { ok: false, code: 'no_players_found' }
        : { ok: true, roster };
    }
    if (col1Repeated && !col0Repeated) {
      let lastGroup: string | null = fallbackGroupName;
      for (const row of rows) {
        const gCell = normalizeImportedName(row[1] ?? '');
        if (gCell) lastGroup = gCell;
        if ((row[0] ?? '').trim()) acc.addPlayer(row[0] ?? '', lastGroup);
      }
      const roster = acc.build();
      return roster.groups.length === 0 && roster.ungrouped.length === 0
        ? { ok: false, code: 'no_players_found' }
        : { ok: true, roster };
    }
  }

  // Multi-column group-per-column matrix: row 0 = group names, rows 1..N = players under each column
  const colGroups = firstRow.map((cell) => {
    const cleaned = cleanGroupHeading(cell);
    return cleaned && !isMetadataHeading(cleaned) ? cleaned : null;
  });
  const hasAnyColGroup = colGroups.some((g) => g !== null);

  if (hasAnyColGroup && rows.length >= 2) {
    for (let c = 0; c < maxCols; c += 1) {
      const groupName = colGroups[c] ?? fallbackGroupName;
      for (let r = 1; r < rows.length; r += 1) {
        const cell = rows[r]?.[c] ?? '';
        if (cell.trim().length > 0) {
          acc.addPlayer(cell, groupName);
        }
      }
    }
  } else {
    // Fallback: treat all cells as players
    for (const row of rows) {
      for (const cell of row) {
        if (cell.trim().length > 0) {
          acc.addPlayer(cell, fallbackGroupName);
        }
      }
    }
  }

  const roster = acc.build();
  return roster.groups.length === 0 && roster.ungrouped.length === 0
    ? { ok: false, code: 'no_players_found' }
    : { ok: true, roster };
}

/**
 * Parses CSV / TSV text into a Gripo roster.
 */
export function parseDelimitedRoster(
  text: string,
  fallbackGroupName: string | null = null,
): GripoParseResult {
  if (new TextEncoder().encode(text).byteLength > GRIPO_MAX_TEXT_BYTES) {
    return { ok: false, code: 'file_too_large' };
  }
  if (!text.trim()) {
    return { ok: false, code: 'empty_input' };
  }
  const { rows, truncated } = parseDelimitedMatrix(text);
  const result = parseRosterMatrix(rows, fallbackGroupName);
  if (!result.ok) {
    return result;
  }
  return {
    ok: true,
    roster: {
      ...result.roster,
      truncated: result.roster.truncated || truncated,
    },
  };
}

function detectHeadingLine(rawLine: string): { group: string; inlinePlayers: string[] } | null {
  const trimmed = rawLine.trim();
  if (!trimmed) {
    return null;
  }

  // Inline "Group: Player 1, Player 2"
  const colonIdx = trimmed.indexOf(':');
  if (colonIdx > 0 && colonIdx < trimmed.length - 1) {
    const left = trimmed.slice(0, colonIdx).trim();
    const right = trimmed.slice(colonIdx + 1).trim();
    if (!isMetadataHeading(left) && (right.includes(',') || right.includes(';'))) {
      const group = cleanGroupHeading(left);
      const players = right
        .split(/[,;]/)
        .map((part) => part.trim())
        .filter(Boolean);
      if (group && players.length > 0) {
        return { group, inlinePlayers: players };
      }
    }
  }

  // Trailing colon heading: "Iniciante:", "Categoria Feminino (8):"
  if (trimmed.endsWith(':')) {
    const candidate = cleanGroupHeading(trimmed);
    if (candidate && !isMetadataHeading(candidate) && candidate.length <= 50) {
      return { group: candidate, inlinePlayers: [] };
    }
    return null;
  }

  // Decorated heading: "--- Intermediário ---", "*Avançado*", "**Grupo A**", "[Open]", "# Feminino"
  if (
    /^[-=—–_~]{2,}.+[-=—–_~]{2,}$/.test(trimmed) ||
    /^\*{1,2}[^*]+\*{1,2}$/.test(trimmed) ||
    /^\[[^\]]+\]$/.test(trimmed) ||
    /^#{1,3}\s+.+$/.test(trimmed)
  ) {
    const candidate = cleanGroupHeading(trimmed);
    if (candidate && !isMetadataHeading(candidate) && candidate.length <= 50) {
      return { group: candidate, inlinePlayers: [] };
    }
    return null;
  }

  // Explicit group keyword prefix: "Grupo A", "Categoria Iniciante", "Gruppe B"
  const prefixMatch = trimmed.match(EXPLICIT_GROUP_PREFIX);
  if (prefixMatch) {
    const rest = (prefixMatch[2] ?? '').trim();
    // Avoid matching a full sentence
    if (rest.length > 0 && rest.split(/\s+/).length <= 4) {
      const candidate = cleanGroupHeading(trimmed);
      if (candidate && !isMetadataHeading(candidate)) {
        return { group: candidate, inlinePlayers: [] };
      }
    }
  }

  // Known standalone padel category labels: "Iniciante", "Intermediário", "Avançado", "Feminino", etc.
  const cleaned = cleanGroupHeading(trimmed);
  const folded = foldName(cleaned);
  if (cleaned && STANDALONE_GROUP_LABELS.has(folded)) {
    return { group: cleaned, inlinePlayers: [] };
  }

  return null;
}

function parseTextRosterLines(
  text: string,
  fallbackGroupName: string | null = null,
): GripoParseResult {
  const clean = text.replace(/^\uFEFF/, '');
  if (!clean.trim()) {
    return { ok: false, code: 'empty_input' };
  }
  const acc = new RosterAccumulator();
  const lines = clean.split(/\r?\n/);
  let currentGroup: string | null = fallbackGroupName;
  let nonEmptyProcessed = 0;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      continue;
    }
    nonEmptyProcessed += 1;
    if (nonEmptyProcessed > GRIPO_MAX_ROWS) {
      acc.truncated = true;
      break;
    }

    const heading = detectHeadingLine(trimmed);
    if (heading) {
      currentGroup = heading.group;
      for (const inlinePlayer of heading.inlinePlayers) {
        acc.addPlayer(inlinePlayer, currentGroup);
      }
      continue;
    }

    acc.addPlayer(trimmed, currentGroup);
  }

  const roster = acc.build();
  return roster.groups.length === 0 && roster.ungrouped.length === 0
    ? { ok: false, code: 'no_players_found' }
    : { ok: true, roster };
}

/**
 * Parses Copy & Paste or OCR text. Auto-detects CSV/TSV when pasted directly.
 */
export function parseTextRoster(
  text: string,
  fallbackGroupName: string | null = null,
): GripoParseResult {
  if (new TextEncoder().encode(text).byteLength > GRIPO_MAX_TEXT_BYTES) {
    return { ok: false, code: 'file_too_large' };
  }
  if (!text.trim()) {
    return { ok: false, code: 'empty_input' };
  }
  if (looksLikeDelimitedText(text)) {
    const delimited = parseDelimitedRoster(text, fallbackGroupName);
    if (delimited.ok) {
      return delimited;
    }
  }
  return parseTextRosterLines(text, fallbackGroupName);
}

function hasMagic(bytes: Uint8Array, prefix: number[]): boolean {
  if (bytes.length < prefix.length) {
    return false;
  }
  return prefix.every((b, i) => bytes[i] === b);
}

/**
 * Lazily parses an uploaded .xlsx file using read-excel-file/universal-single-thread.
 * Rejects legacy binary .xls (BIFF8 / OLE2) with a typed error so the UI can guide the user.
 */
export async function parseExcelRoster(file: File): Promise<GripoParseResult> {
  const lowerName = file.name.toLowerCase();
  if (lowerName.endsWith('.xls') && !lowerName.endsWith('.xlsx')) {
    return { ok: false, code: 'legacy_xls' };
  }
  if (file.size === 0) {
    return { ok: false, code: 'empty_input' };
  }
  if (file.size > GRIPO_MAX_XLSX_BYTES) {
    return { ok: false, code: 'file_too_large' };
  }

  const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  // Legacy OLE2 Compound Document (.xls BIFF8): D0 CF 11 E0 A1 B1 1A E1
  if (hasMagic(head, [0xd0, 0xcf, 0x11, 0xe0])) {
    return { ok: false, code: 'legacy_xls' };
  }
  // OOXML .xlsx is a ZIP archive: PK\x03\x04
  if (!hasMagic(head, [0x50, 0x4b, 0x03, 0x04])) {
    return { ok: false, code: 'invalid_xlsx' };
  }

  try {
    const { default: readXlsxFile } = await import('read-excel-file/universal-single-thread');
    const sheets = await readXlsxFile(file);
    if (!Array.isArray(sheets) || sheets.length === 0) {
      return { ok: false, code: 'empty_input' };
    }

    const merged = new RosterAccumulator();
    for (const sheet of sheets) {
      const sheetName = normalizeImportedName(sheet.sheet ?? '');
      const fallbackGroup =
        sheets.length > 1 && sheetName && !GENERIC_SHEET_NAMES.test(sheetName) ? sheetName : null;
      const parsed = parseRosterMatrix(sheet.data as unknown[][], fallbackGroup);
      if (!parsed.ok) {
        continue;
      }
      if (parsed.roster.truncated) {
        merged.truncated = true;
      }
      merged.duplicateCount += parsed.roster.duplicateCount;
      merged.skippedLines += parsed.roster.skippedLines;
      for (const group of parsed.roster.groups) {
        for (const player of group.players) {
          merged.addPlayer(player, group.name);
        }
      }
      for (const player of parsed.roster.ungrouped) {
        merged.addPlayer(player, fallbackGroup);
      }
    }

    const roster = merged.build();
    return roster.groups.length === 0 && roster.ungrouped.length === 0
      ? { ok: false, code: 'no_players_found' }
      : { ok: true, roster };
  } catch {
    return { ok: false, code: 'invalid_xlsx' };
  }
}

/**
 * Parses an uploaded spreadsheet or text file (.csv, .tsv, .txt, .xlsx, .xls).
 */
export async function parseRosterFile(file: File): Promise<GripoParseResult> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.xls') && !lower.endsWith('.xlsx')) {
    return { ok: false, code: 'legacy_xls' };
  }
  if (
    lower.endsWith('.xlsx') ||
    file.type === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ) {
    return parseExcelRoster(file);
  }
  if (
    lower.endsWith('.csv') ||
    lower.endsWith('.tsv') ||
    lower.endsWith('.txt') ||
    file.type.startsWith('text/') ||
    file.type === 'application/csv'
  ) {
    if (file.size === 0) {
      return { ok: false, code: 'empty_input' };
    }
    if (file.size > GRIPO_MAX_TEXT_BYTES) {
      return { ok: false, code: 'file_too_large' };
    }
    const text = await file.text();
    return parseTextRoster(text);
  }
  return { ok: false, code: 'unsupported_file' };
}

/**
 * Computes preview color assignments for imported groups so the organizer sees
 * the exact badge color each new or existing group will get in Setup.
 */
export function previewGroupColors(
  existingGroups: SetupGroup[],
  importedGroupNames: string[],
  mode: GripoImportMode,
): Map<string, { color: GroupColorId; exists: boolean }> {
  const coloredExisting = withGroupColors(existingGroups);
  const existingByKey = new Map<string, SetupGroup>();
  for (const g of coloredExisting) {
    const key = foldName(g.name);
    if (key && !existingByKey.has(key)) {
      existingByKey.set(key, g);
    }
  }

  const simulated: SetupGroup[] = mode === 'merge' ? [...coloredExisting] : [];
  const result = new Map<string, { color: GroupColorId; exists: boolean }>();

  for (const rawName of importedGroupNames) {
    const clean = normalizeImportedName(rawName);
    const key = foldName(clean);
    if (!key || result.has(key)) continue;
    const match = existingByKey.get(key);
    if (match) {
      const color = match.color ?? nextGroupColor(simulated);
      if (mode === 'replace') {
        simulated.push({ ...match, color, active: true });
      }
      result.set(key, { color, exists: true });
    } else {
      const color = nextGroupColor(simulated);
      simulated.push({ id: `preview-${simulated.length}`, name: clean, color, active: true });
      result.set(key, { color, exists: false });
    }
  }

  return result;
}

/**
 * Applies a user-confirmed Gripo import plan to the SetupDraft.
 * Pure & immutable: returns a new draft plus counts for the toast summary.
 */
export function applyGripoImport(
  draft: SetupDraft,
  plan: GripoImportPlan,
  mode: GripoImportMode,
  maxPlayersCap: number | null = null,
): GripoApplyResult {
  const baseGroups = withGroupColors(draft.groups);
  const existingByKey = new Map<string, SetupGroup>();
  for (const g of baseGroups) {
    const key = foldName(g.name);
    if (key && !existingByKey.has(key)) {
      existingByKey.set(key, g);
    }
  }

  let nextGroups: SetupGroup[] = mode === 'merge' ? baseGroups.map((g) => ({ ...g })) : [];
  const groupIdByKey = new Map<string, string>();
  if (mode === 'merge') {
    for (const g of nextGroups) {
      const key = foldName(g.name);
      if (key && !groupIdByKey.has(key)) {
        groupIdByKey.set(key, g.id);
      }
    }
  }

  let groupsCreated = 0;
  let groupsActivated = 0;

  const normalizedPlanGroups: Array<{ key: string; name: string; players: string[] }> = [];
  for (const entry of plan.groups) {
    const name = normalizeImportedName(entry.name);
    const key = foldName(name);
    if (!name || !key) continue;
    const cleanedPlayers = entry.players
      .map((p) => normalizeImportedName(p))
      .filter(Boolean);
    if (cleanedPlayers.length === 0) continue;
    normalizedPlanGroups.push({ key, name, players: cleanedPlayers });
  }

  for (const entry of normalizedPlanGroups) {
    const existingId = groupIdByKey.get(entry.key);
    if (existingId) {
      nextGroups = nextGroups.map((g) => {
        if (g.id !== existingId) return g;
        if (!g.active) {
          groupsActivated += 1;
        }
        return { ...g, active: true };
      });
      continue;
    }

    if (nextGroups.length >= GRIPO_MAX_GROUPS) {
      continue;
    }
    const prior = existingByKey.get(entry.key);
    const id = prior ? prior.id : nextGroupId(nextGroups.map((g) => g.id));
    const color = prior?.color ?? nextGroupColor(nextGroups);
    nextGroups.push({
      id,
      name: entry.name,
      color,
      active: true,
    });
    groupIdByKey.set(entry.key, id);
    if (prior) {
      groupsActivated += 1;
    } else {
      groupsCreated += 1;
    }
  }

  // If replace mode imported only ungrouped players (0 groups), keep existing groups deactivated
  if (mode === 'replace' && nextGroups.length === 0) {
    nextGroups = baseGroups.map((g) => ({ ...g, active: false }));
  }

  const nextPlayers: SetupPlayer[] = mode === 'merge' ? draft.players.map((p) => ({ ...p })) : [];
  const seenPlayerKeys = new Set(nextPlayers.map((p) => foldName(p.name)));
  let playersAdded = 0;
  let duplicatesSkipped = 0;
  let cappedSkipped = 0;

  const cap = maxPlayersCap !== null && maxPlayersCap > 0 ? Math.min(maxPlayersCap, GRIPO_MAX_PLAYERS) : GRIPO_MAX_PLAYERS;

  const tryAddPlayer = (rawName: string, groupId: string | null) => {
    const clean = normalizeImportedName(rawName);
    const key = foldName(clean);
    if (!clean || !key) return;
    if (seenPlayerKeys.has(key)) {
      duplicatesSkipped += 1;
      return;
    }
    if (nextPlayers.length >= cap) {
      cappedSkipped += 1;
      return;
    }
    seenPlayerKeys.add(key);
    nextPlayers.push({
      id: nextPlayerId(nextPlayers.map((p) => p.id)),
      name: clean,
      groupId,
      mixedPool: nextPlayers.length % 2 === 0 ? 'A' : 'B',
    });
    playersAdded += 1;
  };

  for (const entry of normalizedPlanGroups) {
    const groupId = groupIdByKey.get(entry.key) ?? null;
    for (const player of entry.players) {
      tryAddPlayer(player, groupId);
    }
  }

  const activeAfter = nextGroups.filter((g) => g.active);
  let ungroupedTargetId: string | null = null;
  if (activeAfter.length > 0) {
    if (plan.ungroupedTargetGroupName) {
      const targetKey = foldName(plan.ungroupedTargetGroupName);
      const matched = activeAfter.find((g) => foldName(g.name) === targetKey);
      ungroupedTargetId = matched?.id ?? activeAfter[0]?.id ?? null;
    } else {
      ungroupedTargetId = activeAfter[0]?.id ?? null;
    }
  }

  for (const player of plan.ungrouped) {
    tryAddPlayer(player, ungroupedTargetId);
  }

  const rawDraft: SetupDraft = {
    ...draft,
    grouped: activeAfter.length > 0,
    groups: nextGroups,
    players: nextPlayers,
  };

  const finalDraft = activeAfter.length > 0 ? assignDefaultGroups(rawDraft) : rawDraft;

  return {
    draft: finalDraft,
    groupsCreated,
    groupsActivated,
    playersAdded,
    duplicatesSkipped,
    cappedSkipped,
  };
}
