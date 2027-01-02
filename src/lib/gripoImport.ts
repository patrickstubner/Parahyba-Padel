import { genderOfPerson, inferGroupGenderCategoryFromName, isGenderAllowedInGroup, isPersonAllowedInGroup } from '../engine/gender.ts';
import type { PlayerGender } from '../engine/types.ts';
import { foldName } from './foldName.ts';
import { nextGroupColor, withGroupColors, type GroupColorId } from './groupColors.ts';
import { classifyScanLine, stripWhatsAppMeta } from './ocr/parse.ts';
import { assignDefaultGroups, sanitizeName } from '../state/draftOps.ts';
import { nextGroupId, nextPlayerId } from '../state/ids.ts';
import type { SetupDraft, SetupGroup, SetupPlayer } from '../state/templates.ts';

/** Hardened DoS & Zip-bomb caps for client-side roster imports. */
export const GRIPO_MAX_TEXT_BYTES = 1 * 1024 * 1024; // 1 MB
export const GRIPO_MAX_XLSX_BYTES = 2 * 1024 * 1024; // 2 MB compressed archive
export const GRIPO_MAX_XLSX_UNCOMPRESSED_BYTES = 20 * 1024 * 1024; // 20 MB total declared uncompressed
export const GRIPO_MAX_XLSX_ENTRY_UNCOMPRESSED_BYTES = 10 * 1024 * 1024; // 10 MB per archive entry
export const GRIPO_MAX_XLSX_ENTRIES = 256;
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
  reserves: string[];
  /** Optional detected gender per folded player name (from gender/sex column or inline marker). */
  playerGenders?: Record<string, PlayerGender>;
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
  /** Optional detected gender per folded player name. */
  playerGenders?: Record<string, PlayerGender>;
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

function trimWrappingUnderscores(input: string): string {
  let start = 0;
  while (start < input.length && input.charCodeAt(start) === 95) {
    start += 1;
  }
  if (start === input.length) {
    return '';
  }
  let end = input.length;
  while (end > start && input.charCodeAt(end - 1) === 95) {
    end -= 1;
  }
  if (start > 0 && end < input.length) {
    return input.slice(start, end).trim();
  }
  return input;
}

function cleanGroupHeading(raw: string): string {
  let s = raw.trim();
  if (FORBIDDEN_NAMES.has(s.toLowerCase())) {
    return '';
  }
  // Strip wrapping underscore borders like "___Iniciante___" in linear time without mangling literal headings such as "Categoria __proto__".
  s = trimWrappingUnderscores(s);
  // Strip wrapping markdown / decorative borders like "--- Iniciante ---", "*Grupo A*", "[Open]", "# Feminino"
  s = s.replace(/^(?:[#*=—–~[(•·-]|🎾|🏆|📋|👥)+\s*/u, '');
  s = s.replace(/\s*[#*=—–~\]):.-]+$/u, '');
  // Strip trailing player count like "(8)", "(8 jogadores)", "- 6 players"
  s = s.replace(/\s*\(\s*\d+\s*(jogadores|jogadoras|players|spieler|atletas|duplas)?\s*\)$/i, '');
  s = s.replace(/\s*[-–—]\s*\d+\s*(jogadores|jogadoras|players|spieler|atletas|duplas)$/i, '');
  return normalizeImportedName(s);
}

const LEVEL_PREFIX_CATEGORY =
  /^(?:n[ií]vel|nivel|level|categoria|category|kategorie|klasse)\s+(.+)$/i;

const CANONICAL_CATEGORY_NAMES: ReadonlyMap<string, string> = new Map([
  ['iniciante', 'Iniciante'],
  ['iniciantes', 'Iniciante'],
  ['intermediario', 'Intermediário'],
  ['intermediarios', 'Intermediário'],
  ['avancado', 'Avançado'],
  ['avancados', 'Avançado'],
  ['beginner', 'Beginner'],
  ['intermediate', 'Intermediate'],
  ['advanced', 'Advanced'],
  ['feminino', 'Feminino'],
  ['masculino', 'Masculino'],
  ['misto', 'Misto'],
  ['mista', 'Mista'],
]);

/**
 * "Nível intermediário" / "Categoria Iniciante" name the built-in category, so the
 * heading is normalized to that category ("Intermediário") and matches the Setup group.
 * Non-category levels such as "Nível 2" or "Nível constructor" stay unchanged.
 */
export function canonicalGroupHeading(name: string): string {
  const match = name.match(LEVEL_PREFIX_CATEGORY);
  if (!match) {
    return name;
  }
  const rest = foldName(match[1] ?? '').replace(/[^a-z0-9\s]/g, '').trim();
  return CANONICAL_CATEGORY_NAMES.get(rest) ?? name;
}

/**
 * Decorative marks around names in WhatsApp / Gripo lists: pictographic emojis,
 * keycap sequences ("1️⃣"), variation selectors, ZWJ, skin tones and bullets.
 */
const KEYCAP_SEQUENCE = /[0-9#*]\uFE0F?\u20E3/gu;
const DECORATIVE_SYMBOLS =
  /\p{Extended_Pictographic}|\p{Emoji_Modifier}|\uFE0E|\uFE0F|\u200D|\u20E3|[\u{1F1E6}-\u{1F1FF}]|[\u2022\u25AA\u25AB\u25E6\u25B8\u25B9\u25BA\u25CF\u25CB\u2023\u2043\u2219]/gu;

/** Removes emojis and decorative bullets anywhere in a line, keeping letters, digits and punctuation. */
function stripDecorativeSymbols(raw: string): string {
  return raw.replace(KEYCAP_SEQUENCE, ' ').replace(DECORATIVE_SYMBOLS, ' ').replace(/\s+/g, ' ').trim();
}

const STATUS_NOTE_WORDS =
  /^(?:pago|paga|paid|ok|confirmad[oa]s?|confirmed|conf\.?|inscrit[oa]s?|pendente|pending|reserva|suplente|talvez|maybe|\?|\+|\d{1,2}h(?:\d{2})?)$/i;

/**
 * Removes a trailing parenthetical / bracketed status note such as "(confirmada)",
 * "(pago)" or "[ok]" while keeping the player name. Any trailing note of up to
 * three words is dropped, because the note is not needed to identify the player.
 *
 * Finds one trailing "(...)" or "[...]" note at the end of an already trimmed line.
 * Strictly linear: the closing delimiter must be the last character, the matching
 * opening delimiter is found with lastIndexOf, and the note may not contain the
 * other delimiter of the same kind (same as the former "[^()]*" / "[^[\]]*").
 * Returns the prefix (which must contain a letter) and the note, or null.
 */
function splitTrailingStatusNote(s: string): { prefix: string; note: string } | null {
  const close = s.charAt(s.length - 1);
  const open = close === ')' ? '(' : close === ']' ? '[' : '';
  if (!open) {
    return null;
  }
  const openIndex = s.lastIndexOf(open);
  if (openIndex < 0) {
    return null;
  }
  const note = s.slice(openIndex + 1, -1);
  if (note.includes(close)) {
    return null;
  }
  const prefix = s.slice(0, openIndex).trim();
  if (!/\p{L}/u.test(prefix)) {
    return null;
  }
  return { prefix, note: note.trim() };
}

function stripTrailingStatusNote(raw: string): string {
  let s = raw.trim();
  for (let i = 0; i < 3; i += 1) {
    const parts = splitTrailingStatusNote(s);
    if (!parts) {
      break;
    }
    const words = parts.note.split(/\s+/).filter(Boolean);
    if (parts.note.length === 0 || STATUS_NOTE_WORDS.test(parts.note) || words.length <= 3) {
      s = parts.prefix;
      continue;
    }
    break;
  }
  return s;
}

function stripPlayerPrefix(raw: string): string {
  let s = stripDecorativeSymbols(raw);
  // Strip leading numbering or bullet symbols
  s = s.replace(/^\s*(?:[•▪▫◦▸▹►●○*—–-]|\d{1,3}\s*[.):-]|\(\d{1,3}\))\s*/u, '');
  // A keycap number such as "2️⃣. Gustavo" leaves only its separator behind.
  s = s.replace(/^\s*[.):]+\s+(?=\p{L})/u, '');
  // Strip trailing payment/status tags like "(pago)", "- pago", "[ok]"
  s = s.replace(/\s*(?:\((?:pago|paid|ok|confirmado|conf\.?)\)|\[(?:pago|paid|ok)\]|[-–]\s*(?:pago|paid|ok|confirmado))\s*$/iu, '');
  s = stripTrailingStatusNote(s);
  // OCR often puts the WhatsApp message time on the same line: "24-Beto 11:03".
  s = s.replace(/\s+\d{1,2}[:.]\d{2}(?:\s*[APap]\.?[Mm]\.?)?\s*$/, '');
  // Leftover symbol glyphs from emoji that OCR could not read (e.g. "SERGIO ©").
  s = s.replace(/[\s©®™§|]+$/u, '');
  s = stripDecorativeSymbols(s);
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

const GENDER_HEADER_TOKENS = new Set([
  'gender',
  'sex',
  'sexo',
  'genero',
  'geschlecht',
  'sexe',
  'sesso',
  'geslacht',
  'plec',
  'kon',
  'pol',
  'seks',
  'mf',
  'mw',
]);

const MALE_TOKENS = new Set([
  'm',
  'male',
  'man',
  'men',
  'masculino',
  'masc',
  'homem',
  'homens',
  'mann',
  'maenner',
  'maennlich',
  'mannlich',
  'h',
  'homme',
  'hommes',
  'uomo',
  'uomini',
  'hombre',
  'hombres',
  'masculin',
  'maschile',
  'mezczyzna',
  'muzhchina',
  'gason',
]);

const FEMALE_TOKENS = new Set([
  'f',
  'female',
  'woman',
  'women',
  'feminino',
  'fem',
  'mulher',
  'mulheres',
  'frau',
  'frauen',
  'weiblich',
  'w',
  'femme',
  'femmes',
  'donna',
  'donne',
  'mujer',
  'mujeres',
  'feminin',
  'femminile',
  'kobieta',
  'zhenshchina',
  'fanm',
]);

export function parseImportedGender(raw: string): PlayerGender | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (trimmed === '♂') return 'male';
  if (trimmed === '♀') return 'female';
  const token = foldName(trimmed).replace(/[^a-z]/g, '');
  if (!token) return undefined;
  if (MALE_TOKENS.has(token)) return 'male';
  if (FEMALE_TOKENS.has(token)) return 'female';
  return undefined;
}

function extractInlineGenderMarker(raw: string): PlayerGender | undefined {
  const match = raw.match(/\(\s*([MmFfWw]|♂|♀|male|female|masc\.?|fem\.?)\s*\)\s*$/i);
  if (!match?.[1]) return undefined;
  return parseImportedGender(match[1]);
}

function isGenderHeaderCell(cell: string): boolean {
  const token = headerToken(cell);
  if (GENDER_HEADER_TOKENS.has(token)) {
    return true;
  }
  const first = foldName(cell).split(/[\s/_-]+/)[0] ?? '';
  return GENDER_HEADER_TOKENS.has(first);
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
  private readonly reserves: string[] = [];
  private readonly playerGenders: Record<string, PlayerGender> = {};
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

  addPlayer(rawName: string, rawGroupName: string | null, reserve = false, explicitGender?: PlayerGender): void {
    const detectedGender = explicitGender ?? extractInlineGenderMarker(rawName);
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
    if (detectedGender) {
      this.playerGenders[key] = detectedGender;
    }
    if (reserve) {
      this.seenPlayers.add(key);
      this.totalPlayers += 1;
      this.reserves.push(name);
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
      reserves: this.reserves,
      ...(Object.keys(this.playerGenders).length > 0 ? { playerGenders: { ...this.playerGenders } } : {}),
      duplicateCount: this.duplicateCount,
      skippedLines: this.skippedLines,
      truncated: this.truncated,
    };
  }
}

function hasAnyRecognizedPlayers(roster: ParsedRoster): boolean {
  return roster.groups.length > 0 || roster.ungrouped.length > 0 || roster.reserves.length > 0;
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
  const genderCols: number[] = [];
  for (let c = 0; c < firstRow.length; c += 1) {
    const cell = firstRow[c] ?? '';
    if (!cell) continue;
    if (isGroupHeaderCell(cell)) {
      groupCols.push(c);
    } else if (isPlayerHeaderCell(cell)) {
      playerCols.push(c);
    } else if (isGenderHeaderCell(cell)) {
      genderCols.push(c);
    }
  }

  if (playerCols.length > 0) {
    const groupCol = groupCols[0] ?? -1;
    const genderCol = genderCols[0] ?? -1;
    let lastGroup: string | null = fallbackGroupName;
    let inReserves = Boolean(fallbackGroupName && isReserveSectionLabel(fallbackGroupName));
    if (inReserves) {
      lastGroup = null;
    }
    for (let r = 1; r < rows.length; r += 1) {
      const row = rows[r] ?? [];
      if (groupCol >= 0) {
        const gCell = normalizeImportedName(row[groupCol] ?? '');
        if (gCell) {
          if (isReserveSectionLabel(cleanGroupHeading(gCell) || gCell)) {
            inReserves = true;
            lastGroup = null;
          } else {
            inReserves = false;
            lastGroup = gCell;
          }
        }
      }
      const rowGender = genderCol >= 0 ? parseImportedGender(row[genderCol] ?? '') : undefined;
      for (const pCol of playerCols) {
        const pCell = row[pCol] ?? '';
        if (pCell.trim().length > 0) {
          acc.addPlayer(pCell, inReserves ? null : lastGroup, inReserves, rowGender);
        }
      }
    }
    const roster = acc.build();
    return !hasAnyRecognizedPlayers(roster)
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
      let inReserves = Boolean(fallbackGroupName && isReserveSectionLabel(fallbackGroupName));
      if (inReserves) lastGroup = null;
      for (const row of rows) {
        const gCell = normalizeImportedName(row[0] ?? '');
        if (gCell) {
          if (isReserveSectionLabel(cleanGroupHeading(gCell) || gCell)) {
            inReserves = true;
            lastGroup = null;
          } else {
            inReserves = false;
            lastGroup = gCell;
          }
        }
        if ((row[1] ?? '').trim()) acc.addPlayer(row[1] ?? '', inReserves ? null : lastGroup, inReserves);
      }
      const roster = acc.build();
      return !hasAnyRecognizedPlayers(roster)
        ? { ok: false, code: 'no_players_found' }
        : { ok: true, roster };
    }
    if (col1Repeated && !col0Repeated) {
      let lastGroup: string | null = fallbackGroupName;
      let inReserves = Boolean(fallbackGroupName && isReserveSectionLabel(fallbackGroupName));
      if (inReserves) lastGroup = null;
      for (const row of rows) {
        const gCell = normalizeImportedName(row[1] ?? '');
        if (gCell) {
          if (isReserveSectionLabel(cleanGroupHeading(gCell) || gCell)) {
            inReserves = true;
            lastGroup = null;
          } else {
            inReserves = false;
            lastGroup = gCell;
          }
        }
        if ((row[0] ?? '').trim()) acc.addPlayer(row[0] ?? '', inReserves ? null : lastGroup, inReserves);
      }
      const roster = acc.build();
      return !hasAnyRecognizedPlayers(roster)
        ? { ok: false, code: 'no_players_found' }
        : { ok: true, roster };
    }
  }

  // Multi-column group-per-column matrix: row 0 = group names, rows 1..N = players under each column
  const colReserves = firstRow.map((cell) => {
    const cleaned = cleanGroupHeading(cell);
    return Boolean(cleaned && isReserveSectionLabel(cleaned));
  });
  const colGroups = firstRow.map((cell, index) => {
    if (colReserves[index]) return null;
    const cleaned = cleanGroupHeading(cell);
    return cleaned && !isMetadataHeading(cleaned) ? cleaned : null;
  });
  const hasAnyColGroup = colGroups.some((g) => g !== null) || colReserves.some(Boolean);

  if (hasAnyColGroup && rows.length >= 2) {
    for (let c = 0; c < maxCols; c += 1) {
      const isReserveCol = colReserves[c] === true;
      const groupName = isReserveCol ? null : (colGroups[c] ?? fallbackGroupName);
      for (let r = 1; r < rows.length; r += 1) {
        const cell = rows[r]?.[c] ?? '';
        if (cell.trim().length > 0) {
          acc.addPlayer(cell, groupName, isReserveCol);
        }
      }
    }
  } else {
    // Fallback: treat all cells as players
    const fallbackReserve = Boolean(fallbackGroupName && isReserveSectionLabel(fallbackGroupName));
    for (const row of rows) {
      for (const cell of row) {
        if (cell.trim().length > 0) {
          acc.addPlayer(cell, fallbackReserve ? null : fallbackGroupName, fallbackReserve);
        }
      }
    }
  }

  const roster = acc.build();
  return !hasAnyRecognizedPlayers(roster)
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

const WHATSAPP_EXPORT_LINE =
  /^\s*\[?\d{1,2}[./-]\d{1,2}[./-]\d{2,4},?\s+\d{1,2}[:.h]\d{2}(?::\d{2})?\s*(?:[APap]\.?[Mm]\.?)?\]?\s*(?:[-\u2013]\s*)?(.*)$/;
const WHATSAPP_SENDER_PREFIX = /^([^:\n]{1,40}):\s+(.*)$/;

/**
 * WhatsApp chat exports prefix every message with "[date, time] Sender:" (iOS) or
 * "date, time - Sender:" (Android). Those commas must not be mistaken for CSV
 * separators, and the sender is not a player. Returns the message bodies, or null
 * when the text is not a WhatsApp export.
 */
function stripWhatsAppExport(text: string): string | null {
  const lines = text.split(/\r?\n/);
  const nonEmpty = lines.filter((line) => line.trim().length > 0);
  if (nonEmpty.length === 0) {
    return null;
  }
  const stamped = nonEmpty.filter((line) => WHATSAPP_EXPORT_LINE.test(line)).length;
  if (stamped < Math.max(1, Math.ceil(nonEmpty.length * 0.3))) {
    return null;
  }
  const out: string[] = [];
  for (const line of lines) {
    const match = line.match(WHATSAPP_EXPORT_LINE);
    if (!match) {
      // Continuation line of a multi-line message.
      out.push(line);
      continue;
    }
    let body = (match[1] ?? '').trim();
    const sender = body.match(WHATSAPP_SENDER_PREFIX);
    if (sender) {
      body = (sender[2] ?? '').trim();
    }
    if (body) {
      out.push(body);
    }
  }
  return out.join('\n');
}

const RESERVE_SECTION_LABELS = new Set([
  'suplente',
  'suplentes',
  'reserva',
  'reservas',
  'lista de espera',
  'espera',
  'waitlist',
  'waiting list',
  'reserve',
  'reserves',
  'substitute',
  'substitutes',
  'warteliste',
  'ersatz',
  'ersatzspieler',
  'reserveliste',
]);

function isReserveSectionLabel(candidate: string): boolean {
  const folded = foldName(candidate).replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  return RESERVE_SECTION_LABELS.has(folded);
}

/**
 * Detects a reserve / waitlist section heading such as "Suplentes:", "Reservas",
 * "Lista de espera:", "--- Warteliste ---", or inline "Suplentes: Ana, Bruno".
 */
function detectReserveHeadingLine(rawLine: string): { inlinePlayers: string[] } | null {
  const trimmed = rawLine.trim();
  if (!trimmed) {
    return null;
  }

  // Inline "Suplentes: Ana, Bruno" or "Reservas: Carla"
  const colonIdx = trimmed.indexOf(':');
  if (colonIdx > 0 && colonIdx < trimmed.length - 1 && !trimmed.endsWith(':')) {
    const left = cleanGroupHeading(trimmed.slice(0, colonIdx));
    const right = trimmed.slice(colonIdx + 1).trim();
    if (left && isReserveSectionLabel(left) && right.length > 0) {
      const players = right
        .split(/[,;]/)
        .map((part) => part.trim())
        .filter(Boolean);
      return { inlinePlayers: players };
    }
  }

  const candidate = cleanGroupHeading(trimmed);
  if (candidate && candidate.length <= 50 && isReserveSectionLabel(candidate)) {
    return { inlinePlayers: [] };
  }
  return null;
}

/**
 * A heading only counts as a tournament group when it is structurally a group label:
 * an explicit group/category keyword ("Grupo A", "Nivel 2", "Cat. B") or a known
 * padel category ("Iniciante", "Feminino", ...). Arbitrary lines ending with a colon,
 * chat intros, or sentences are never groups.
 */
function isStructuredGroupLabel(label: string): boolean {
  const cleaned = cleanGroupHeading(label);
  if (!cleaned || isMetadataHeading(cleaned) || isReserveSectionLabel(cleaned)) {
    return false;
  }
  const folded = foldName(cleaned).replace(/\s+/g, ' ').trim();
  if (STANDALONE_GROUP_LABELS.has(folded)) {
    return true;
  }
  const words = folded.split(' ');
  if (
    words.length >= 2 &&
    words.length <= 3 &&
    STANDALONE_GROUP_LABELS.has(words[0] ?? '') &&
    words.slice(1).every((word) => /^[a-z0-9]{1,3}$/.test(word) || STANDALONE_GROUP_LABELS.has(word))
  ) {
    return true;
  }
  const prefixMatch = cleaned.match(EXPLICIT_GROUP_PREFIX);
  if (prefixMatch) {
    const rest = (prefixMatch[2] ?? '').trim();
    if (/[!?]/.test(rest) || rest.includes(',')) {
      return false;
    }
    return rest.length === 0 || rest.split(/\s+/).length <= 4;
  }
  return false;
}

function detectHeadingLine(rawLine: string): { group: string; inlinePlayers: string[] } | null {
  const trimmed = rawLine.trim();
  if (!trimmed) {
    return null;
  }

  // Inline "Group: Player 1, Player 2"
  const colonIdx = trimmed.indexOf(':');
  if (colonIdx > 0 && colonIdx < trimmed.length - 1 && !trimmed.endsWith(':')) {
    const left = trimmed.slice(0, colonIdx).trim();
    const right = trimmed.slice(colonIdx + 1).trim();
    if (isStructuredGroupLabel(left) && (right.includes(',') || right.includes(';'))) {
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

  // Trailing colon heading: "Iniciante:", "Grupo A:", "Categoria Feminino (8):"
  if (trimmed.endsWith(':')) {
    const candidate = cleanGroupHeading(trimmed);
    if (candidate && candidate.length <= 50 && isStructuredGroupLabel(candidate)) {
      return { group: candidate, inlinePlayers: [] };
    }
    return null;
  }

  // Decorated heading: "--- Intermediario ---", "*Avancado*", "**Grupo A**", "[Open]", "# Feminino"
  if (
    /^[-=\u2014\u2013_~]{2,}.+[-=\u2014\u2013_~]{2,}$/.test(trimmed) ||
    /^\*{1,2}[^*]+\*{1,2}$/.test(trimmed) ||
    /^\[[^\]]+\]$/.test(trimmed) ||
    /^#{1,3}\s+.+$/.test(trimmed)
  ) {
    const candidate = cleanGroupHeading(trimmed);
    if (!candidate || isMetadataHeading(candidate) || candidate.length > 50 || isNonNameTextLine(trimmed)) {
      return null;
    }
    // Decorated custom labels (e.g. "--- Turma da Noite ---") stay groups only when short.
    if (isStructuredGroupLabel(candidate) || candidate.split(/\s+/).length <= 3) {
      return { group: candidate, inlinePlayers: [] };
    }
    return null;
  }

  // Explicit group keyword prefix: "Grupo A", "Categoria Iniciante", "Gruppe B"
  const prefixMatch = trimmed.match(EXPLICIT_GROUP_PREFIX);
  if (prefixMatch) {
    const rest = (prefixMatch[2] ?? '').trim();
    if (rest.length > 0 && isStructuredGroupLabel(trimmed)) {
      const candidate = cleanGroupHeading(trimmed);
      if (candidate && !isMetadataHeading(candidate)) {
        return { group: candidate, inlinePlayers: [] };
      }
    }
    if (rest.length === 0 && isStructuredGroupLabel(trimmed)) {
      const candidate = cleanGroupHeading(trimmed);
      if (candidate) {
        return { group: candidate, inlinePlayers: [] };
      }
    }
  }

  // Known standalone padel category labels: "Iniciante", "Intermediario", "Avancado", "Feminino", etc.
  const cleaned = cleanGroupHeading(trimmed);
  const folded = foldName(cleaned);
  if (cleaned && STANDALONE_GROUP_LABELS.has(folded)) {
    return { group: cleaned, inlinePlayers: [] };
  }
  if (cleaned && isStructuredGroupLabel(cleaned) && /^(iniciante|intermediario|avancado|beginner|intermediate|advanced)\b/.test(folded) ) {
    return { group: cleaned, inlinePlayers: [] };
  }

  return null;
}

const WHATSAPP_NOISE_PHRASES = new Set([
  'hoje',
  'ontem',
  'amanha',
  'today',
  'yesterday',
  'tomorrow',
  'heute',
  'gestern',
  'online',
  'offline',
  'digitando',
  'digitando...',
  'typing',
  'gravando audio',
  'recording audio',
  'mensagem',
  'mensagens',
  'message',
  'messages',
  'audio',
  'foto',
  'photo',
  'imagem',
  'image',
  'video',
  'sticker',
  'figurinha',
  'gif',
  'documento',
  'document',
  'whatsapp',
  'voce',
  'you',
  'eu',
  'eu vou',
  'vou',
  'vou sim',
  'eu tambem',
  'tambem',
  'bora',
  'ok',
  'okay',
  'blz',
  'beleza',
  'fechado',
  'presente',
  'sim',
  'nao',
  'obrigado',
  'obrigada',
  'valeu',
  'bom dia',
  'boa tarde',
  'boa noite',
  'visto por ultimo',
  'last seen',
  'encaminhada',
  'forwarded',
  'mensagem apagada',
  'esta mensagem foi apagada',
  'voce apagou esta mensagem',
  'chamada',
  'chamada de voz',
  'chamada de video',
  'ligacao',
  'search',
  'pesquisar',
  'buscar',
]);

const WHATSAPP_NOISE_PATTERNS: RegExp[] = [
  /\bparticipantes?\b/i,
  /\bparticipants?\b/i,
  /\bmembros?\b/i,
  /\bmembers?\b/i,
  /\bdigitando\b/i,
  /\btyping\b/i,
  /\bonline\b/i,
  /\bvisto por ultimo\b/i,
  /\blast seen\b/i,
  /\bmensagem\b/i,
  /\bcriptografia\b/i,
  /\bend-to-end\b/i,
  /\bapagou\b/i,
  /\bdeleted this message\b/i,
];

const CHECK_EMOJI = /(?:\u2705|\u2611|\u2714|\u274C)\uFE0F?/gu;

/**
 * Lines from WhatsApp screenshots / chat text that are not player names:
 * chat headers, day separators, UI labels, status texts, sentences, emoji-only lines.
 */
function isNonNameTextLine(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) {
    return true;
  }
  // Strip decorative emojis / bullets first so "🎾 Viktor" or "Ana 🎾" is judged by its text.
  const withoutDecorations = stripDecorativeSymbols(trimmed.replace(CHECK_EMOJI, ''));
  if (!withoutDecorations) {
    return true;
  }
  if (/^[\u2190\u2192\u2039\u203A<]\s*/.test(trimmed) || /^[\u2190\u2192\u2039\u203A<]\s*/.test(withoutDecorations)) {
    return true;
  }
  const body = stripTrailingStatusNote(
    stripWhatsAppMeta(withoutDecorations).replace(LIST_PREFIX_TEXT, '').trim(),
  );
  if (!body) {
    return true;
  }
  if (/[?!]/.test(body)) {
    return true;
  }
  const folded = foldName(body)
    .replace(/[^a-z0-9\s.]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const foldedNoDots = folded.replace(/\.+/g, '').trim();
  if (WHATSAPP_NOISE_PHRASES.has(folded) || WHATSAPP_NOISE_PHRASES.has(foldedNoDots)) {
    return true;
  }
  if (isReserveSectionLabel(foldedNoDots)) {
    return true;
  }
  // Bare metadata words such as "Lista", "Data", "Local" are not player names.
  if (METADATA_HEADING_TOKENS.has(foldedNoDots)) {
    return true;
  }
  const foldedPlain = foldName(body);
  if (WHATSAPP_NOISE_PATTERNS.some((pattern) => pattern.test(foldedPlain))) {
    return true;
  }
  // Intro / section lines ending with a colon that are not real group headings.
  if (body.endsWith(':')) {
    return true;
  }
  // Sentences: player names rarely exceed five words.
  const words = body.split(/\s+/).filter(Boolean);
  if (words.length >= 6) {
    return true;
  }
  // "12 participantes" style counters, or lines that are mostly digits.
  if (/^\d+\s+\p{L}+/u.test(body)) {
    return true;
  }
  return false;
}

const LIST_PREFIX_TEXT = /^\s*(?:\d{1,3}\s*[.):-]|\(\d{1,3}\)|[-*\u2022\u25AA\u25AB\u25E6\u25B8\u25B9\u25BA\u25CF\u25CB*]+)\s*/;

const WHATSAPP_STATUS_LINE =
  /^(?:online|offline|digitando\.*|typing\.*|gravando [aá]udio\.*|recording audio\.*|visto por [uú]ltimo.*|last seen.*|\d+\s+(?:participantes?|participants?|membros?|members?)|clique para.*|tap here.*)$/i;

/**
 * In a WhatsApp screenshot the chat title sits in the top bar, directly above the
 * status line ("online", "digitando...", "12 participantes", "visto por ultimo ...").
 * Such a title line is chat chrome, not a player.
 */
function findWhatsAppChatTitleLines(lines: string[]): Set<number> {
  const titles = new Set<number>();
  for (let i = 0; i < lines.length; i += 1) {
    const current = (lines[i] ?? '').trim();
    if (!current || !WHATSAPP_STATUS_LINE.test(foldName(current))) {
      continue;
    }
    for (let j = i - 1; j >= 0; j -= 1) {
      const prev = (lines[j] ?? '').trim();
      if (!prev) {
        continue;
      }
      if (!WHATSAPP_STATUS_LINE.test(foldName(prev)) && !detectHeadingLine(prev)) {
        titles.add(j);
      }
      break;
    }
  }
  return titles;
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
  let inReserves = Boolean(fallbackGroupName && isReserveSectionLabel(fallbackGroupName));
  let currentGroup: string | null = inReserves ? null : fallbackGroupName;
  let nonEmptyProcessed = 0;
  const chatTitleIndexes = findWhatsAppChatTitleLines(lines);

  for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
    const rawLine = lines[lineIndex] ?? '';
    const trimmed = rawLine.trim();
    if (!trimmed) {
      continue;
    }
    if (chatTitleIndexes.has(lineIndex)) {
      nonEmptyProcessed += 1;
      acc.skippedLines += 1;
      continue;
    }
    nonEmptyProcessed += 1;
    if (nonEmptyProcessed > GRIPO_MAX_ROWS) {
      acc.truncated = true;
      break;
    }

    const strippedHeadingCandidate = stripDecorativeSymbols(trimmed) || trimmed;
    const reserveHeading = detectReserveHeadingLine(strippedHeadingCandidate);
    if (reserveHeading) {
      inReserves = true;
      currentGroup = null;
      for (const inlinePlayer of reserveHeading.inlinePlayers) {
        if (isNonNameTextLine(inlinePlayer)) {
          acc.skippedLines += 1;
          continue;
        }
        acc.addPlayer(inlinePlayer, null, true);
      }
      continue;
    }

    const heading = detectHeadingLine(strippedHeadingCandidate);
    if (heading) {
      inReserves = false;
      currentGroup = canonicalGroupHeading(heading.group);
      for (const inlinePlayer of heading.inlinePlayers) {
        if (isNonNameTextLine(inlinePlayer)) {
          acc.skippedLines += 1;
          continue;
        }
        acc.addPlayer(inlinePlayer, currentGroup);
      }
      continue;
    }

    if (isNonNameTextLine(trimmed)) {
      acc.skippedLines += 1;
      continue;
    }

    acc.addPlayer(trimmed, inReserves ? null : currentGroup, inReserves);
  }

  const roster = acc.build();
  return !hasAnyRecognizedPlayers(roster)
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
  const chatText = stripWhatsAppExport(text);
  if (chatText !== null) {
    return parseTextRosterLines(chatText, fallbackGroupName);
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

const ZIP_LOCAL_FILE_HEADER_SIG = 0x04034b50;
const ZIP_CENTRAL_DIR_HEADER_SIG = 0x02014b50;
const ZIP_EOCD_SIG = 0x06054b50;
const ZIP64_EOCD_LOCATOR_SIG = 0x07064b50;
const ZIP64_EXTRA_HEADER_ID = 0x0001;
const ZIP_EOCD_MIN_BYTES = 22;
const ZIP_EOCD_MAX_COMMENT = 0xffff;
const ZIP_CD_HEADER_MIN_BYTES = 46;
const ZIP_LOCAL_HEADER_MIN_BYTES = 30;
const ZIP_FLAG_ENCRYPTED = 0x0001;
const ZIP_FLAG_DATA_DESCRIPTOR = 0x0008;
const ZIP_FLAG_STRONG_ENCRYPTED = 0x0040;
const ZIP_METHOD_STORED = 0;
const ZIP_METHOD_DEFLATE = 8;

function hasValidNonZip64ExtraField(view: DataView, start: number, length: number): boolean {
  let pos = start;
  const end = start + length;
  while (pos < end) {
    if (pos + 4 > end) {
      return false;
    }
    const headerId = view.getUint16(pos, true);
    const dataSize = view.getUint16(pos + 2, true);
    pos += 4;
    if (headerId === ZIP64_EXTRA_HEADER_ID || pos + dataSize > end) {
      return false;
    }
    pos += dataSize;
  }
  return true;
}

/**
 * Inspects a ZIP archive's End Of Central Directory, Central Directory, and local file headers
 * without decompressing any entry. Rejects ZIP bombs (excessive declared uncompressed size,
 * entry count, or overlapping local payloads), ZIP64 extensions, multi-disk or encrypted archives,
 * truncated/malformed structures, and inconsistent local vs. central-directory metadata.
 */
export function validateXlsxZipArchive(bytes: Uint8Array): boolean {
  const len = bytes.byteLength;
  if (len < ZIP_EOCD_MIN_BYTES || len > GRIPO_MAX_XLSX_BYTES) {
    return false;
  }
  if (!hasMagic(bytes, [0x50, 0x4b, 0x03, 0x04])) {
    return false;
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, len);
  const u16 = (offset: number) => view.getUint16(offset, true);
  const u32 = (offset: number) => view.getUint32(offset, true);

  // Locate the End Of Central Directory (EOCD) record using the same backward scan as fflate's unzipSync:
  // take the FIRST EOCD signature found scanning backward from EOF and reject if its comment length does not
  // end exactly at EOF. Skipping non-matching signatures would allow a second EOCD hidden inside an archive
  // comment to redirect fflate to an unvalidated central directory.
  const minEocdOffset = Math.max(0, len - ZIP_EOCD_MIN_BYTES - ZIP_EOCD_MAX_COMMENT);
  let eocdOffset = -1;
  for (let offset = len - ZIP_EOCD_MIN_BYTES; offset >= minEocdOffset; offset -= 1) {
    if (u32(offset) === ZIP_EOCD_SIG) {
      eocdOffset = offset;
      break;
    }
  }
  if (eocdOffset < 0) {
    return false;
  }
  const commentLength = u16(eocdOffset + 20);
  if (eocdOffset + ZIP_EOCD_MIN_BYTES + commentLength !== len) {
    return false;
  }

  const diskNumber = u16(eocdOffset + 4);
  const cdStartDisk = u16(eocdOffset + 6);
  const entriesOnDisk = u16(eocdOffset + 8);
  const totalEntries = u16(eocdOffset + 10);
  const cdSize = u32(eocdOffset + 12);
  const cdOffset = u32(eocdOffset + 16);

  // Reject multi-disk archives and ZIP64 EOCD sentinels.
  if (
    diskNumber !== 0 ||
    cdStartDisk !== 0 ||
    entriesOnDisk === 0xffff ||
    totalEntries === 0xffff ||
    entriesOnDisk !== totalEntries ||
    cdSize === 0xffffffff ||
    cdOffset === 0xffffffff
  ) {
    return false;
  }
  // Reject ZIP64 EOCD Locator immediately before EOCD.
  if (eocdOffset >= 20 && u32(eocdOffset - 20) === ZIP64_EOCD_LOCATOR_SIG) {
    return false;
  }
  if (totalEntries === 0 || totalEntries > GRIPO_MAX_XLSX_ENTRIES) {
    return false;
  }
  if (cdSize === 0 || cdOffset >= eocdOffset || cdOffset + cdSize !== eocdOffset) {
    return false;
  }

  const cdEnd = cdOffset + cdSize;
  let pos = cdOffset;
  let totalUncompressed = 0;
  let totalCompressed = 0;
  const localRanges: Array<{ start: number; end: number }> = [];

  for (let i = 0; i < totalEntries; i += 1) {
    if (pos + ZIP_CD_HEADER_MIN_BYTES > cdEnd) {
      return false;
    }
    if (u32(pos) !== ZIP_CENTRAL_DIR_HEADER_SIG) {
      return false;
    }

    const flags = u16(pos + 8);
    const method = u16(pos + 10);
    const compressedSize = u32(pos + 20);
    const uncompressedSize = u32(pos + 24);
    const fileNameLength = u16(pos + 28);
    const extraFieldLength = u16(pos + 30);
    const fileCommentLength = u16(pos + 32);
    const diskNumberStart = u16(pos + 34);
    const localHeaderOffset = u32(pos + 42);

    if ((flags & (ZIP_FLAG_ENCRYPTED | ZIP_FLAG_STRONG_ENCRYPTED)) !== 0) {
      return false;
    }
    if (method !== ZIP_METHOD_STORED && method !== ZIP_METHOD_DEFLATE) {
      return false;
    }
    if (
      diskNumberStart !== 0 ||
      compressedSize === 0xffffffff ||
      uncompressedSize === 0xffffffff ||
      localHeaderOffset === 0xffffffff
    ) {
      return false;
    }

    const entryEnd = pos + ZIP_CD_HEADER_MIN_BYTES + fileNameLength + extraFieldLength + fileCommentLength;
    if (fileNameLength === 0 || entryEnd > cdEnd) {
      return false;
    }
    if (!hasValidNonZip64ExtraField(view, pos + ZIP_CD_HEADER_MIN_BYTES + fileNameLength, extraFieldLength)) {
      return false;
    }

    if (method === ZIP_METHOD_STORED && compressedSize !== uncompressedSize) {
      return false;
    }
    if (uncompressedSize > GRIPO_MAX_XLSX_ENTRY_UNCOMPRESSED_BYTES) {
      return false;
    }
    totalUncompressed += uncompressedSize;
    if (totalUncompressed > GRIPO_MAX_XLSX_UNCOMPRESSED_BYTES) {
      return false;
    }
    totalCompressed += compressedSize;
    if (totalCompressed > cdOffset) {
      return false;
    }

    // Cross-check the corresponding local file header without decompressing payload bytes.
    if (localHeaderOffset + ZIP_LOCAL_HEADER_MIN_BYTES > cdOffset) {
      return false;
    }
    if (u32(localHeaderOffset) !== ZIP_LOCAL_FILE_HEADER_SIG) {
      return false;
    }
    const localFlags = u16(localHeaderOffset + 6);
    const localMethod = u16(localHeaderOffset + 8);
    const localCompressedSize = u32(localHeaderOffset + 18);
    const localUncompressedSize = u32(localHeaderOffset + 22);
    const localNameLength = u16(localHeaderOffset + 26);
    const localExtraLength = u16(localHeaderOffset + 28);

    if (
      (localFlags & (ZIP_FLAG_ENCRYPTED | ZIP_FLAG_STRONG_ENCRYPTED)) !== 0 ||
      localMethod !== method ||
      localNameLength !== fileNameLength ||
      localCompressedSize === 0xffffffff ||
      localUncompressedSize === 0xffffffff
    ) {
      return false;
    }

    const localDataStart = localHeaderOffset + ZIP_LOCAL_HEADER_MIN_BYTES + localNameLength + localExtraLength;
    const localDataEnd = localDataStart + compressedSize;
    if (localDataEnd > cdOffset) {
      return false;
    }
    if (!hasValidNonZip64ExtraField(view, localHeaderOffset + ZIP_LOCAL_HEADER_MIN_BYTES + localNameLength, localExtraLength)) {
      return false;
    }

    // Ensure local and central-directory filenames match byte-for-byte.
    const cdNameStart = pos + ZIP_CD_HEADER_MIN_BYTES;
    const localNameStart = localHeaderOffset + ZIP_LOCAL_HEADER_MIN_BYTES;
    for (let k = 0; k < fileNameLength; k += 1) {
      if (bytes[cdNameStart + k] !== bytes[localNameStart + k]) {
        return false;
      }
    }

    // Verify local vs. central-directory size consistency (allowing 0 in local header when bit 3 data descriptor is set).
    if ((localFlags & ZIP_FLAG_DATA_DESCRIPTOR) === 0) {
      if (localCompressedSize !== compressedSize || localUncompressedSize !== uncompressedSize) {
        return false;
      }
    } else if (
      (localCompressedSize !== 0 && localCompressedSize !== compressedSize) ||
      (localUncompressedSize !== 0 && localUncompressedSize !== uncompressedSize)
    ) {
      return false;
    }

    localRanges.push({ start: localHeaderOffset, end: localDataEnd });
    pos = entryEnd;
  }

  if (pos !== cdEnd) {
    return false;
  }

  // Reject overlapping local file entries (classic non-recursive ZIP bomb technique).
  localRanges.sort((a, b) => a.start - b.start);
  for (let i = 1; i < localRanges.length; i += 1) {
    if (localRanges[i]!.start < localRanges[i - 1]!.end) {
      return false;
    }
  }

  return true;
}

/**
 * Lazily parses an uploaded .xlsx file using read-excel-file/universal-single-thread.
 * Rejects legacy binary .xls (BIFF8 / OLE2) with a typed error so the UI can guide the user,
 * and validates the ZIP central directory limits before decompressing any entry.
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

  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await file.arrayBuffer());
  } catch {
    return { ok: false, code: 'invalid_xlsx' };
  }

  if (bytes.byteLength === 0) {
    return { ok: false, code: 'empty_input' };
  }
  if (bytes.byteLength > GRIPO_MAX_XLSX_BYTES) {
    return { ok: false, code: 'file_too_large' };
  }

  // Legacy OLE2 Compound Document (.xls BIFF8): D0 CF 11 E0 A1 B1 1A E1
  if (hasMagic(bytes, [0xd0, 0xcf, 0x11, 0xe0])) {
    return { ok: false, code: 'legacy_xls' };
  }
  // OOXML .xlsx is a ZIP archive: verify EOCD, central directory, and size caps before decompression.
  if (!validateXlsxZipArchive(bytes)) {
    return { ok: false, code: 'invalid_xlsx' };
  }

  try {
    const { default: readXlsxFile } = await import('read-excel-file/universal-single-thread');
    const sheets = await readXlsxFile(bytes);
    if (!Array.isArray(sheets) || sheets.length === 0) {
      return { ok: false, code: 'empty_input' };
    }

    const merged = new RosterAccumulator();
    for (const sheet of sheets) {
      const sheetName = normalizeImportedName(sheet.sheet ?? '');
      const sheetIsReserve = Boolean(sheetName && isReserveSectionLabel(sheetName));
      const fallbackGroup =
        sheetIsReserve
          ? sheetName
          : sheets.length > 1 && sheetName && !GENERIC_SHEET_NAMES.test(sheetName)
            ? sheetName
            : null;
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
        merged.addPlayer(player, sheetIsReserve ? null : fallbackGroup, sheetIsReserve);
      }
      for (const player of parsed.roster.reserves) {
        merged.addPlayer(player, null, true);
      }
    }

    const roster = merged.build();
    return !hasAnyRecognizedPlayers(roster)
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
    const inferredCategory = prior ? prior.genderCategory : inferGroupGenderCategoryFromName(entry.name);
    nextGroups.push({
      id,
      name: entry.name,
      color,
      ...(inferredCategory && inferredCategory !== 'all' ? { genderCategory: inferredCategory } : {}),
      active: true,
      ...(prior
        ? {}
        : { finalsEnabled: false, finalsMode: 'final_only' as const }),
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
    const rawImportedGender = plan.playerGenders?.[key];
    const importedGender = rawImportedGender === 'male' || rawImportedGender === 'female' ? rawImportedGender : undefined;
    const id = nextPlayerId(nextPlayers.map((p) => p.id));
    const inheritedGender = genderOfPerson(nextPlayers, id);
    const resolvedGender = importedGender ?? inheritedGender;
    const targetGroup = groupId ? nextGroups.find((g) => g.id === groupId) : undefined;
    // An imported player is never placed directly into an opposite-gender group.
    // assignDefaultGroups picks an allowed group or leaves the player unassigned.
    const conflicting =
      importedGender !== undefined && inheritedGender !== undefined && importedGender !== inheritedGender;
    const allowedTarget =
      !targetGroup ||
      (!conflicting &&
        isGenderAllowedInGroup(resolvedGender, targetGroup.genderCategory) &&
        isPersonAllowedInGroup(nextPlayers, id, targetGroup.genderCategory));
    nextPlayers.push({
      id,
      name: clean,
      groupId: allowedTarget ? groupId : null,
      mixedPool:
        importedGender === 'male'
          ? 'A'
          : importedGender === 'female'
            ? 'B'
            : nextPlayers.length % 2 === 0
              ? 'A'
              : 'B',
      ...(resolvedGender ? { gender: resolvedGender } : {}),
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
