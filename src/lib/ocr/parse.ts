export type ScanStatus = 'ok' | 'dup' | 'noise';

export interface ScanCandidate {
  id: string;
  raw: string;
  name: string;
  checked: boolean;
  groupId: string | null;
}

const WHATSAPP_STAMP =
  /\[?\s*\d{1,2}[./-]\d{1,2}(?:[./-]\d{2,4})?,?\s+\d{1,2}[:.h]\d{2}(?::\d{2})?\s*(?:[APap]\.?[Mm]\.?)?\s*\]?/g;
const LEADING_TIME = /^\s*\d{1,2}[:.h]\d{2}(?::\d{2})?\s*(?:[APap]\.?[Mm]\.?)?\s*[-–]?\s*/i;
const TRAILING_TIME = /\s+\d{1,2}[:.h]\d{2}(?::\d{2})?\s*(?:[APap]\.?[Mm]\.?)?\s*$/i;
const DATE_ONLY = /^\s*\d{1,2}[./-]\d{1,2}(?:[./-]\d{2,4})?\s*$/;
const TIME_ONLY = /^\s*\d{1,2}[:.h]\d{2}(?::\d{2})?\s*(?:[APap]\.?[Mm]\.?)?\s*$/i;
const LIST_PREFIX = /^\s*(?:\d+\s*[.)\-:]|[-*•●▪‣]+)\s*/;
const NOISE_WORDS = /quadra|confirmad|lista de espera|inscrit|\bvs\b|platz|horario|horário/i;
const PHONE_LINE = /^\+?\d[\d\s().-]{6,}$/;

export function stripWhatsAppMeta(raw: string): string {
  return raw.replace(WHATSAPP_STAMP, ' ').replace(LEADING_TIME, '').replace(TRAILING_TIME, '').replace(/\s+/g, ' ').trim();
}

export function cleanScanName(raw: string): string {
  return stripWhatsAppMeta(raw)
    .replace(LIST_PREFIX, '')
    .replace(/[^\p{L}\p{M}\s.'-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
}

function letterCount(name: string): number {
  return name.replace(/[^\p{L}]/gu, '').length;
}

function namesMatch(left: string, right: string): boolean {
  return left.trim().toLowerCase() === right.trim().toLowerCase();
}

export function classifyScanLine(raw: string, existing: string[]): ScanStatus {
  const stripped = stripWhatsAppMeta(raw);
  if (!stripped || DATE_ONLY.test(stripped) || TIME_ONLY.test(stripped) || PHONE_LINE.test(stripped)) {
    return 'noise';
  }
  const name = cleanScanName(stripped);
  if (letterCount(name) < 2) {
    return 'noise';
  }
  if (/\d{1,2}\s*[:h]\s*\d{0,2}/i.test(stripped) || NOISE_WORDS.test(stripped)) {
    return 'noise';
  }
  if (existing.some((player) => namesMatch(player, name))) {
    return 'dup';
  }
  return 'ok';
}

export function parseOcrText(text: string, existing: string[], defaultGroupId: string | null): ScanCandidate[] {
  const lines = text.split(/\r?\n/);
  const rows: ScanCandidate[] = [];
  lines.forEach((line, index) => {
    const raw = line.trim();
    if (!raw) {
      return;
    }
    const status = classifyScanLine(raw, existing);
    const name = cleanScanName(raw) || raw;
    const duplicateInBatch = rows.some((row) => row.checked && cleanScanName(row.name).toLowerCase() === name.toLowerCase());
    rows.push({
      id: `ocr-${index}-${rows.length}`,
      raw,
      name,
      checked: status === 'ok' && !duplicateInBatch,
      groupId: defaultGroupId,
    });
  });
  return rows;
}

export function scanRowStatus(row: ScanCandidate, rows: ScanCandidate[], existing: string[]): ScanStatus {
  const base = classifyScanLine(row.name, existing);
  if (base !== 'ok') {
    return base;
  }
  const key = cleanScanName(row.name).toLowerCase();
  const duplicateInList = rows.some(
    (other) => other.id !== row.id && other.checked && cleanScanName(other.name).toLowerCase() === key && rows.indexOf(other) < rows.indexOf(row),
  );
  return duplicateInList ? 'dup' : 'ok';
}

export function selectedScanNames(
  rows: ScanCandidate[],
  existing: string[],
): Array<{ name: string; groupId: string | null }> {
  const seen = existing.map((name) => name.trim().toLowerCase());
  const selected: Array<{ name: string; groupId: string | null }> = [];
  for (const row of rows) {
    if (!row.checked) {
      continue;
    }
    if (scanRowStatus(row, rows, existing) === 'noise') {
      continue;
    }
    const name = cleanScanName(row.name);
    if (!name || seen.includes(name.toLowerCase()) || selected.some((item) => item.name.toLowerCase() === name.toLowerCase())) {
      continue;
    }
    selected.push({ name, groupId: row.groupId });
    seen.push(name.toLowerCase());
  }
  return selected;
}
