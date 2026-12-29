import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, rs } from '@rstest/core';
import { App } from './App.tsx';
import { COPY } from './i18n.ts';
import {
  applyGripoImport,
  canonicalGroupHeading,
  GRIPO_MAX_GROUPS,
  GRIPO_MAX_NAME_LENGTH,
  GRIPO_MAX_PLAYERS,
  GRIPO_MAX_ROWS,
  GRIPO_MAX_TEXT_BYTES,
  GRIPO_MAX_XLSX_BYTES,
  GRIPO_MAX_XLSX_ENTRIES,
  GRIPO_MAX_XLSX_ENTRY_UNCOMPRESSED_BYTES,
  GRIPO_MAX_XLSX_UNCOMPRESSED_BYTES,
  normalizeImportedName,
  parseDelimitedRoster,
  parseExcelRoster,
  parseRosterFile,
  parseRosterMatrix,
  parseTextRoster,
  validateXlsxZipArchive,
} from './lib/gripoImport.ts';
import { emptyDraft } from './state/templates.ts';

rs.mock('./lib/ocr/recognize.ts', () => ({
  recognizePlayerListImage: async () =>
    [
      'Iniciante:',
      '1. Ana Paula',
      '2. Bruno T.',
      'Quadra 1 - 19h',
      '--- Avançado ---',
      '- Carla N.',
      '- Diego P.',
    ].join('\n'),
}));

const readXlsxMock = rs.fn(async () => [
  {
    sheet: 'Gripo Export',
    data: [
      ['Categoria', 'Jogador'],
      ['Iniciante', 'Lucas M.'],
      ['Iniciante', 'Rafael S.'],
      ['Feminino', 'Mariana L.'],
      ['Feminino', 'Fernanda C.'],
    ],
  },
]);

rs.mock('read-excel-file/universal-single-thread', () => ({
  default: (...args: unknown[]) => readXlsxMock(...(args as [])),
}));

interface CraftedZipEntry {
  name: string;
  data?: Uint8Array;
  method?: number;
  flags?: number;
  localFlags?: number;
  cdCompressedSize?: number;
  cdUncompressedSize?: number;
  localCompressedSize?: number;
  localUncompressedSize?: number;
  cdExtra?: Uint8Array;
  localExtra?: Uint8Array;
  localHeaderOffsetOverride?: number;
}

function buildCraftedZip(entries: CraftedZipEntry[]): Uint8Array<ArrayBuffer> {
  const enc = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const cdParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = enc.encode(entry.name);
    const data = entry.data ?? new Uint8Array(0);
    const method = entry.method ?? 0;
    const flags = entry.flags ?? 0;
    const localFlags = entry.localFlags ?? flags;
    const cdExtra = entry.cdExtra ?? new Uint8Array(0);
    const localExtra = entry.localExtra ?? new Uint8Array(0);
    const cdComp = entry.cdCompressedSize ?? data.length;
    const cdUncomp = entry.cdUncompressedSize ?? data.length;
    const localComp = entry.localCompressedSize ?? cdComp;
    const localUncomp = entry.localUncompressedSize ?? cdUncomp;

    const localHeader = new Uint8Array(30 + nameBytes.length + localExtra.length + data.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, localFlags, true);
    lv.setUint16(8, method, true);
    lv.setUint32(18, localComp, true);
    lv.setUint32(22, localUncomp, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, localExtra.length, true);
    localHeader.set(nameBytes, 30);
    localHeader.set(localExtra, 30 + nameBytes.length);
    localHeader.set(data, 30 + nameBytes.length + localExtra.length);

    const cdHeader = new Uint8Array(46 + nameBytes.length + cdExtra.length);
    const cv = new DataView(cdHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, flags, true);
    cv.setUint16(10, method, true);
    cv.setUint32(20, cdComp, true);
    cv.setUint32(24, cdUncomp, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, cdExtra.length, true);
    cv.setUint32(42, entry.localHeaderOffsetOverride ?? offset, true);
    cdHeader.set(nameBytes, 46);
    cdHeader.set(cdExtra, 46 + nameBytes.length);

    localParts.push(localHeader);
    cdParts.push(cdHeader);
    offset += localHeader.length;
  }

  const cdOffset = offset;
  const cdSize = cdParts.reduce((sum, part) => sum + part.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, cdOffset, true);

  const total = cdOffset + cdSize + eocd.length;
  const out = new Uint8Array(total);
  let cursor = 0;
  for (const part of localParts) {
    out.set(part, cursor);
    cursor += part.length;
  }
  for (const part of cdParts) {
    out.set(part, cursor);
    cursor += part.length;
  }
  out.set(eocd, cursor);
  return out;
}

function makeFakeXlsxFile(name = 'gripo.xlsx', sizeOverride?: number): File {
  if (sizeOverride !== undefined) {
    const bytes = new Uint8Array(sizeOverride);
    bytes[0] = 0x50;
    bytes[1] = 0x4b;
    bytes[2] = 0x03;
    bytes[3] = 0x04;
    return new File([bytes], name, {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
  }
  const bytes = buildCraftedZip([
    { name: '[Content_Types].xml', data: new TextEncoder().encode('<Types/>') },
  ]);
  return new File([bytes], name, {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

describe('Gripo roster parser (CSV, TSV, Excel, Copy & Paste, Security)', () => {
  it('parses comma-delimited CSV with UTF-8 BOM, quoted values, and Group/Player headers', () => {
    const csv = '\uFEFFCategoria,Jogador\n"Iniciante","Ana, Paula"\nIniciante,Bruno T.\nAvançado,Carla N.';
    const res = parseDelimitedRoster(csv);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.roster.groups).toEqual([
      { key: 'iniciante', name: 'Iniciante', players: ['Ana, Paula', 'Bruno T.'] },
      { key: 'avancado', name: 'Avançado', players: ['Carla N.'] },
    ]);
    expect(res.roster.ungrouped).toEqual([]);
  });

  it('parses semicolon-delimited CSV and tab-delimited TSV including multi-player pair columns', () => {
    const semi = 'Grupo;Jogador 1;Jogador 2\nChave A;João V.;Pedro H.\nChave B;Beatriz M.;Caio F.';
    const r1 = parseDelimitedRoster(semi);
    expect(r1.ok).toBe(true);
    if (r1.ok) {
      expect(r1.roster.groups[0]?.players).toEqual(['João V.', 'Pedro H.']);
      expect(r1.roster.groups[1]?.players).toEqual(['Beatriz M.', 'Caio F.']);
    }

    const tsv = 'Group\tPlayer\nOpen\tMaria S.\nOpen\tThiago A.';
    const r2 = parseTextRoster(tsv);
    expect(r2.ok).toBe(true);
    if (r2.ok) {
      expect(r2.roster.groups).toEqual([{ key: 'open', name: 'Open', players: ['Maria S.', 'Thiago A.'] }]);
    }
  });

  it('parses multi-column group-per-column CSV matrices', () => {
    const matrixCsv = [
      'Iniciante,Intermediário,Avançado',
      'Ana Paula,Bruno T.,Carla N.',
      'Diego P.,Eduardo R.,Fernanda C.',
    ].join('\n');
    const res = parseDelimitedRoster(matrixCsv);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.roster.groups.map((g) => g.name)).toEqual(['Iniciante', 'Intermediário', 'Avançado']);
    expect(res.roster.groups[0]?.players).toEqual(['Ana Paula', 'Diego P.']);
    expect(res.roster.groups[2]?.players).toEqual(['Carla N.', 'Fernanda C.']);
  });

  it('parses sectioned Gripo / WhatsApp copy-and-paste lists and plain player lists', () => {
    const whatsapp = [
      'Confirmados (6)',
      'Iniciante:',
      '1. Ana Paula ✅',
      '2. Bruno T. (pago)',
      '--- Intermediário ---',
      '- Carla N.',
      '- Diego P.',
      '*Avançado*',
      '• Eduardo R.',
      'Quadra 1 - 19:00',
    ].join('\n');
    const res = parseTextRoster(whatsapp);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.roster.groups).toEqual([
      { key: 'iniciante', name: 'Iniciante', players: ['Ana Paula', 'Bruno T.'] },
      { key: 'intermediario', name: 'Intermediário', players: ['Carla N.', 'Diego P.'] },
      { key: 'avancado', name: 'Avançado', players: ['Eduardo R.'] },
    ]);

    const plain = ['1. Maria', '2. João', '3. Pedro'].join('\n');
    const rPlain = parseTextRoster(plain);
    expect(rPlain.ok).toBe(true);
    if (rPlain.ok) {
      expect(rPlain.roster.groups).toEqual([]);
      expect(rPlain.roster.ungrouped).toEqual(['Maria', 'João', 'Pedro']);
    }
  });

  it('parses .xlsx files lazily and rejects legacy .xls by extension and OLE2 magic bytes', async () => {
    const xlsx = makeFakeXlsxFile('torneio.xlsx');
    const res = await parseExcelRoster(xlsx);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.roster.groups.map((g) => g.name)).toEqual(['Iniciante', 'Feminino']);
      expect(res.roster.groups[0]?.players).toEqual(['Lucas M.', 'Rafael S.']);
    }

    const legacyByExt = new File([new Uint8Array([1, 2, 3, 4])], 'old-roster.xls', { type: 'application/vnd.ms-excel' });
    const rExt = await parseRosterFile(legacyByExt);
    expect(rExt).toEqual({ ok: false, code: 'legacy_xls' });

    const legacyByMagic = new File([new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])], 'disguised.xlsx');
    const rMagic = await parseExcelRoster(legacyByMagic);
    expect(rMagic).toEqual({ ok: false, code: 'legacy_xls' });
  });

  it('enforces DoS size, row, group, player, and name-length caps and blocks prototype pollution', async () => {
    // Reject oversized text
    const hugeText = 'a'.repeat(GRIPO_MAX_TEXT_BYTES + 10);
    expect(parseTextRoster(hugeText)).toEqual({ ok: false, code: 'file_too_large' });

    // Reject oversized xlsx
    const hugeXlsx = makeFakeXlsxFile('huge.xlsx', GRIPO_MAX_XLSX_BYTES + 1);
    expect(await parseExcelRoster(hugeXlsx)).toEqual({ ok: false, code: 'file_too_large' });

    // Row & player cap
    const manyLines = Array.from({ length: GRIPO_MAX_ROWS + 40 }, (_, i) => `Player ${i + 1}`).join('\n');
    const rMany = parseTextRoster(manyLines);
    expect(rMany.ok).toBe(true);
    if (rMany.ok) {
      expect(rMany.roster.ungrouped.length).toBeLessThanOrEqual(GRIPO_MAX_PLAYERS);
      expect(rMany.roster.truncated).toBe(true);
    }

    // Group cap
    const manyGroups = Array.from({ length: GRIPO_MAX_GROUPS + 6 }, (_, i) => `Grupo ${i + 1}:\nJogador ${i + 1}`).join('\n');
    const rGroups = parseTextRoster(manyGroups);
    expect(rGroups.ok).toBe(true);
    if (rGroups.ok) {
      expect(rGroups.roster.groups.length).toBeLessThanOrEqual(GRIPO_MAX_GROUPS);
      expect(rGroups.roster.truncated).toBe(true);
    }

    // Prototype pollution & formula stripping & name length cap
    expect(normalizeImportedName('__proto__')).toBe('');
    expect(normalizeImportedName('constructor')).toBe('');
    expect(normalizeImportedName('prototype')).toBe('');
    expect(normalizeImportedName('=HYPERLINK("evil")')).toBe('HYPERLINK("evil")');
    expect(normalizeImportedName('A'.repeat(200)).length).toBe(GRIPO_MAX_NAME_LENGTH);

    // <script> is safely kept as plain text (React renders text nodes, zero innerHTML)
    const draft = emptyDraft('2026-12-27');
    const applied = applyGripoImport(
      draft,
      { groups: [{ name: '__proto__', players: ['Valid Player'] }, { name: 'Grupo Seguro', players: ['<script>alert(1)</script>'] }], ungrouped: [] },
      'merge',
    );
    expect(applied.draft.groups.some((g) => g.name === '__proto__')).toBe(false);
    expect(Object.prototype).not.toHaveProperty('Valid Player');
    expect(applied.draft.players.some((p) => p.name === '<script>alert(1)</script>')).toBe(true);
  });
});

describe('Unified Gripo Import UI in Setup', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('places the unified Gripo Import card directly before manual groups and removes duplicate player-only scan in PlayerBoard', () => {
    render(<App />);
    const gripoCard = document.querySelector('[data-gripo-import="1"]');
    expect(gripoCard).not.toBeNull();

    const groupsLabelEl = screen.getByText(COPY['pt-BR'].groupsLabel);
    expect(gripoCard!.compareDocumentPosition(groupsLabelEl) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    const playerBoard = document.querySelector('[data-player-board="1"]');
    expect(playerBoard).not.toBeNull();
    expect(playerBoard!.textContent).not.toContain(COPY['pt-BR'].scanPhoto);
  });

  it('previews pasted Gripo list, supports Merge vs Replace, and leaves draft untouched on Cancel', () => {
    render(<App />);
    // Add an existing player first
    fireEvent.change(screen.getByLabelText(COPY['pt-BR'].playerName), { target: { value: 'Jogador Antigo' } });
    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].addPlayer }));
    expect(screen.getByText('Jogador Antigo')).toBeInTheDocument();

    // Open paste panel, preview, then cancel -> draft must stay unchanged
    fireEvent.click(document.querySelector('[data-gripo-paste-btn="1"]')!);
    fireEvent.change(screen.getByLabelText(COPY['pt-BR'].gripoPasteBtn), {
      target: { value: 'Iniciante:\n1. Ana Paula\n2. Bruno T.\nFeminino:\n1. Carla N.' },
    });
    fireEvent.click(document.querySelector('[data-gripo-parse-btn="1"]')!);
    expect(document.querySelector('[data-gripo-preview="1"]')).not.toBeNull();
    expect(screen.getByText(COPY['pt-BR'].gripoGroupExisting)).toBeInTheDocument();
    expect(screen.getByText(COPY['pt-BR'].gripoGroupNew)).toBeInTheDocument();

    fireEvent.click(document.querySelector('[data-gripo-cancel-btn="1"]')!);
    expect(document.querySelector('[data-gripo-preview="1"]')).toBeNull();
    expect(screen.queryByText('Ana Paula')).toBeNull();
    expect(screen.getByText('Jogador Antigo')).toBeInTheDocument();

    // Now import in Replace mode
    fireEvent.click(document.querySelector('[data-gripo-paste-btn="1"]')!);
    fireEvent.change(screen.getByLabelText(COPY['pt-BR'].gripoPasteBtn), {
      target: { value: 'Iniciante:\n1. Ana Paula\n2. Bruno T.\nFeminino:\n1. Carla N.' },
    });
    fireEvent.click(document.querySelector('[data-gripo-parse-btn="1"]')!);
    fireEvent.click(document.querySelector('[data-gripo-mode="replace"]')!);
    fireEvent.click(document.querySelector('[data-gripo-apply-btn="1"]')!);

    expect(screen.queryByText('Jogador Antigo')).toBeNull();
    expect(screen.getByText('Ana Paula')).toBeInTheDocument();
    expect(screen.getByText('Bruno T.')).toBeInTheDocument();
    expect(screen.getByText('Carla N.')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Feminino')).toBeInTheDocument();
  });

  it('shows friendly localized error when uploading a legacy .xls file', async () => {
    render(<App />);
    const input = document.querySelector('[data-gripo-file-input="1"]') as HTMLInputElement;
    const xls = new File([new Uint8Array([0xd0, 0xcf, 0x11, 0xe0])], 'antigo.xls', { type: 'application/vnd.ms-excel' });
    fireEvent.change(input, { target: { files: [xls] } });
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(COPY['pt-BR'].gripoErrLegacyXls);
    });
  });

  it('runs local OCR on an uploaded screenshot, allows editing extracted text, and imports groups + players', async () => {
    render(<App />);
    const ocrInput = document.querySelector('[data-gripo-ocr-input="1"]') as HTMLInputElement;
    expect(ocrInput.accept).toBe('image/*');
    expect(ocrInput.hasAttribute('capture')).toBe(false);

    const png = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])], 'gripo.png', { type: 'image/png' });
    fireEvent.change(ocrInput, { target: { files: [png] } });

    await waitFor(() => {
      expect(document.querySelector('[data-gripo-preview="1"]')).not.toBeNull();
    });
    expect(screen.getByDisplayValue('Ana Paula')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Carla N.')).toBeInTheDocument();

    // Edit OCR text toggle works
    fireEvent.click(document.querySelector('[data-gripo-edit-ocr-btn="1"]')!);
    expect(screen.getByLabelText(COPY['pt-BR'].gripoEditOcrText)).toBeInTheDocument();

    // Apply
    fireEvent.click(document.querySelector('[data-gripo-apply-btn="1"]')!);
    expect(screen.getByText('Ana Paula')).toBeInTheDocument();
    expect(screen.getByText('Diego P.')).toBeInTheDocument();
  });
});

const WHATSAPP_SCREENSHOT_OCR = [
  'Padel Parahyba',
  'online',
  'Hoje',
  '19:02',
  'Pessoal, lista do sábado:',
  '1. Ana Paula',
  '2. Bruno Tavares',
  '3. Carla Nunes',
  '19:03',
  'Diego Pereira',
  'Eduardo Ramos',
  '19:05',
  'Fernanda Costa',
  'Suplentes:',
  'Gustavo Lima',
  '19:10',
  'Digitando...',
  'Mensagem',
].join('\n');

describe('Gripo import: WhatsApp OCR noise and group detection', () => {
  it('extracts only player names from a messy WhatsApp screenshot without inventing groups', () => {
    const res = parseTextRoster(WHATSAPP_SCREENSHOT_OCR);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.roster.groups).toEqual([]);
    expect(res.roster.ungrouped).toEqual([
      'Ana Paula',
      'Bruno Tavares',
      'Carla Nunes',
      'Diego Pereira',
      'Eduardo Ramos',
      'Fernanda Costa',
    ]);
    expect(res.roster.reserves).toEqual(['Gustavo Lima']);
  });

  it('filters WhatsApp chat chrome such as group info header, day separators, and media labels', () => {
    const res = parseTextRoster(
      ['← Padel Sábado 🎾', '12 participantes', 'hoje', 'João Silva', 'Maria Souza', 'Pedro Alves', 'ontem', 'Lucas Mendes', 'Beatriz Lima', 'Mensagem', '📷', 'Áudio'].join('\n'),
    );
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.roster.groups).toEqual([]);
    expect(res.roster.ungrouped).toEqual(['João Silva', 'Maria Souza', 'Pedro Alves', 'Lucas Mendes', 'Beatriz Lima']);
  });

  it('parses WhatsApp chat exports (iOS and Android stamps) without treating timestamp commas as CSV', () => {
    const ios = parseTextRoster(
      ['[27/12/2026, 18:32] Patrick: Lista', '[27/12/2026, 18:33] Ana: Ana Paula', 'Bruno', '[27/12/2026, 18:34] Carla: eu vou', 'Carla Nunes'].join('\n'),
    );
    expect(ios.ok).toBe(true);
    if (ios.ok) {
      expect(ios.roster.groups).toEqual([]);
      expect(ios.roster.ungrouped).toEqual(['Ana Paula', 'Bruno', 'Carla Nunes']);
    }

    const android = parseTextRoster(
      ['27/12/2026, 18:32 - Patrick: Iniciante:', '27/12/2026, 18:33 - Ana: 1. Ana Paula', '27/12/2026, 18:34 - Bruno: Bruno T.', '27/12/2026, 18:35 - Carla: Avançado:', '27/12/2026, 18:36 - Carla: Carla N.'].join('\n'),
    );
    expect(android.ok).toBe(true);
    if (android.ok) {
      expect(android.roster.groups.map((g) => g.name)).toEqual(['Iniciante', 'Avançado']);
    }
  });

  it('does not turn chat sentences or reserve headings ending with a colon into groups', () => {
    const res = parseTextRoster(['Quem vai jogar sábado:', 'Ana Paula', 'Bruno T.', 'Reservas:', 'Carla N.'].join('\n'));
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.roster.groups).toEqual([]);
    expect(res.roster.ungrouped).toEqual(['Ana Paula', 'Bruno T.']);
    expect(res.roster.reserves).toEqual(['Carla N.']);
  });

  it('still detects genuine Gripo group headings from screenshots and pasted lists', () => {
    const res = parseTextRoster(
      ['Iniciante', 'Ana Paula', 'Bruno T.', 'Intermediário', 'Carla N.', 'Avançado', 'Diego P.', 'Grupo A:', 'Eduardo R.', 'Nível 2', 'Fernanda C.'].join('\n'),
    );
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.roster.groups).toEqual([
      { key: 'iniciante', name: 'Iniciante', players: ['Ana Paula', 'Bruno T.'] },
      { key: 'intermediario', name: 'Intermediário', players: ['Carla N.'] },
      { key: 'avancado', name: 'Avançado', players: ['Diego P.'] },
      { key: 'grupo a', name: 'Grupo A', players: ['Eduardo R.'] },
      { key: 'nivel 2', name: 'Nível 2', players: ['Fernanda C.'] },
    ]);
  });
});

describe('Gripo import preview: reversible checkboxes and players-only option', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  function previewPaste(text: string) {
    render(<App />);
    fireEvent.click(document.querySelector('[data-gripo-paste-btn="1"]')!);
    fireEvent.change(screen.getByLabelText(COPY['pt-BR'].gripoPasteBtn), { target: { value: text } });
    fireEvent.click(document.querySelector('[data-gripo-parse-btn="1"]')!);
    expect(document.querySelector('[data-gripo-preview="1"]')).not.toBeNull();
  }

  function playerCheckbox(name: string): HTMLInputElement {
    const input = screen.getByDisplayValue(name);
    const box = input.parentElement!.querySelector('input[type="checkbox"]') as HTMLInputElement;
    expect(box).not.toBeNull();
    return box;
  }

  it('uses checkboxes instead of destructive remove buttons in the preview', () => {
    previewPaste('1. Ana Paula\n2. Bruno T.');
    const preview = document.querySelector('[data-gripo-preview="1"]')!;
    expect(preview.querySelectorAll('.pp-gripo-del-btn').length).toBe(0);
    expect(preview.textContent).not.toContain('×');
    const boxes = preview.querySelectorAll('input[data-gripo-player-check="1"]');
    expect(boxes.length).toBe(2);
    boxes.forEach((box) => expect((box as HTMLInputElement).checked).toBe(true));
    // No groups detected: the players-only option is not needed.
    expect(document.querySelector('[data-gripo-players-only="1"]')).toBeNull();
  });

  it('keeps an unchecked player visible and lets the organizer re-check it before importing', () => {
    previewPaste('1. Ana Paula\n2. Bruno T.\n3. Carla N.');
    const applyBtn = document.querySelector('[data-gripo-apply-btn="1"]')!;
    expect(applyBtn.textContent).toContain('(3)');

    fireEvent.click(playerCheckbox('Bruno T.'));
    expect(screen.getByDisplayValue('Bruno T.')).toBeInTheDocument();
    expect(playerCheckbox('Bruno T.').checked).toBe(false);
    expect(screen.getByDisplayValue('Bruno T.').closest('.pp-gripo-player-row')!.className).toContain('is-excluded');
    expect(applyBtn.textContent).toContain('(2)');

    fireEvent.click(playerCheckbox('Bruno T.'));
    expect(playerCheckbox('Bruno T.').checked).toBe(true);
    expect(applyBtn.textContent).toContain('(3)');

    fireEvent.click(playerCheckbox('Carla N.'));
    fireEvent.click(applyBtn);
    expect(screen.getByText('Ana Paula')).toBeInTheDocument();
    expect(screen.getByText('Bruno T.')).toBeInTheDocument();
    expect(screen.queryByText('Carla N.')).toBeNull();
  });

  it('unchecking a group excludes the group and its players, re-checking restores them', () => {
    previewPaste('Iniciante:\n1. Ana Paula\n2. Bruno T.\nAvançado:\n1. Carla N.');
    const groupBoxes = document.querySelectorAll('input[data-gripo-group-check="1"]');
    expect(groupBoxes.length).toBe(2);
    const applyBtn = document.querySelector('[data-gripo-apply-btn="1"]')!;
    expect(applyBtn.textContent).toContain('(3)');

    fireEvent.click(groupBoxes[0]!);
    expect(document.querySelector('.pp-gripo-group-input[value="Iniciante"], input.pp-gripo-group-input')).not.toBeNull();
    expect(screen.getByDisplayValue('Ana Paula')).toBeInTheDocument();
    expect(playerCheckbox('Ana Paula').checked).toBe(false);
    expect(playerCheckbox('Ana Paula').disabled).toBe(true);
    expect(applyBtn.textContent).toContain('(1)');
    expect(document.querySelector('[data-gripo-summary="1"]')!.textContent).toContain(
      COPY['pt-BR'].gripoSummaryGroups.replace('{n}', '1'),
    );

    fireEvent.click(groupBoxes[0]!);
    expect(playerCheckbox('Ana Paula').checked).toBe(true);
    expect(applyBtn.textContent).toContain('(3)');

    fireEvent.click(groupBoxes[1]!);
    fireEvent.click(applyBtn);
    expect(screen.getByText('Ana Paula')).toBeInTheDocument();
    expect(screen.getByText('Bruno T.')).toBeInTheDocument();
    expect(screen.queryByText('Carla N.')).toBeNull();
    const activeIds = () =>
      [...document.querySelectorAll('input[data-group-active-toggle]')]
        .filter((el) => (el as HTMLInputElement).checked)
        .map((el) => el.getAttribute('data-group-active-toggle'));
    expect(activeIds()).toEqual(['g-iniciante']);
  });

  it('offers "players only" when groups were detected and imports all checked players without groups', () => {
    previewPaste('Iniciante:\n1. Ana Paula\n2. Bruno T.\nAvançado:\n1. Carla N.');
    const toggle = document.querySelector('[data-gripo-players-only="1"] input[type="checkbox"]') as HTMLInputElement;
    expect(toggle).not.toBeNull();
    expect(toggle.checked).toBe(false);
    expect(document.querySelector('[data-gripo-players-only="1"]')!.textContent).toContain(COPY['pt-BR'].gripoPlayersOnly);

    fireEvent.click(toggle);
    expect(toggle.checked).toBe(true);
    expect(document.querySelector('[data-gripo-summary="1"]')!.textContent).not.toContain(
      COPY['pt-BR'].gripoSummaryGroups.replace('{n}', '2'),
    );
    // Groups stay visible so the choice can be reverted.
    expect(document.querySelector('[data-gripo-preview="1"] input.pp-gripo-group-input')).not.toBeNull();

    fireEvent.click(toggle);
    expect(document.querySelector('[data-gripo-summary="1"]')!.textContent).toContain(
      COPY['pt-BR'].gripoSummaryGroups.replace('{n}', '2'),
    );

    fireEvent.click(toggle);
    fireEvent.click(document.querySelector('[data-gripo-apply-btn="1"]')!);
    expect(screen.getByText('Ana Paula')).toBeInTheDocument();
    expect(screen.getByText('Bruno T.')).toBeInTheDocument();
    expect(screen.getByText('Carla N.')).toBeInTheDocument();
    // Players-only import must not activate the imported groups.
    const active = [...document.querySelectorAll('input[data-group-active-toggle]')].filter(
      (el) => (el as HTMLInputElement).checked,
    );
    expect(active).toEqual([]);
    expect(document.querySelector('[data-gripo-preview="1"]')).toBeNull();
  });
});

function rosterOf(text: string) {
  const res = parseTextRoster(text);
  expect(res.ok).toBe(true);
  if (!res.ok) throw new Error(res.code);
  return res.roster;
}

function allPlayers(text: string): string[] {
  const roster = rosterOf(text);
  return [...roster.groups.flatMap((group) => group.players), ...roster.ungrouped, ...roster.reserves];
}

describe('Gripo import recall: WhatsApp copy-paste and OCR (v0.13.5)', () => {
  it('recognizes the four emoji-prefixed players and the "Nível intermediário." group in a WhatsApp invite', () => {
    const invite = [
      'Olá, pessoal! Tudo bem? 😊',
      '',
      'Temos jogo amanhã, quarta-feira, às 18h! 🎾',
      '',
      'Nível intermediário.',
      '',
      'Falta apenas mais uma pessoa. Quem quiser participar, pode se inscrever!',
      '🎾 Viktor',
      '🎾 Davi',
      '🎾 Dmitri',
      '🎾 Nikolai',
    ].join('\n');
    const roster = rosterOf(invite);
    const players = [...roster.groups.flatMap((group) => group.players), ...roster.ungrouped];
    for (const name of ['Viktor', 'Davi', 'Dmitri', 'Nikolai']) {
      expect(players).toContain(name);
    }
    expect(players.length).toBeGreaterThanOrEqual(4);
    expect(roster.groups).toHaveLength(1);
    expect(roster.groups[0]?.name).toBe('Intermediário');
    expect(roster.groups[0]?.players).toEqual(['Viktor', 'Davi', 'Dmitri', 'Nikolai']);
  });

  it('normalizes "Nível <category>" headings but keeps non-category levels such as "Nível 2"', () => {
    const roster = rosterOf(['Nível iniciante.', 'Ana', 'Nivel Avançado:', 'Bruno', 'Categoria Intermediário', 'Carla', 'Nível 2', 'Diego'].join('\n'));
    expect(roster.groups.map((group) => group.name)).toEqual(['Iniciante', 'Avançado', 'Intermediário', 'Nível 2']);
  });

  it.each([
    ['🎾 Viktor', 'Viktor'],
    ['Ana 🎾', 'Ana'],
    ['🏓 Bruno', 'Bruno'],
    ['🔥 Carla', 'Carla'],
    ['👤 Diego', 'Diego'],
    ['👉 Gustavo', 'Gustavo'],
    ['1️⃣ Fernanda', 'Fernanda'],
    ['2️⃣. Gustavo', 'Gustavo'],
    ['✅ Helena', 'Helena'],
    ['João 👍🏽', 'João'],
    ['10- Otávio🇧🇪', 'Otávio'],
    ['14- SERGIO 🍷', 'SERGIO'],
    ['19-Caio', 'Caio'],
    ['3- Paulo S.', 'Paulo S.'],
    ['4- Nina c', 'Nina c'],
    ['11 - Gustavo M.', 'Gustavo M.'],
    ['24-Beto 11:03', 'Beto'],
    ['24-Beto 7:05 PM', 'Beto'],
    ['Ana (confirmada)', 'Ana'],
    ['Pedro (pago)', 'Pedro'],
    ['Luís [ok]', 'Luís'],
    ['Zé', 'Zé'],
    ['Nikolai', 'Nikolai'],
    ['Müller', 'Müller'],
    ['• Diego', 'Diego'],
    ['* Gustavo', 'Gustavo'],
    ['- Carla', 'Carla'],
    ['1) Bruno', 'Bruno'],
    ['1. Ana', 'Ana'],
  ])('recognizes player line %j as %j', (line, expected) => {
    expect(allPlayers(line)).toEqual([expected]);
  });

  it('recognizes all 24 players of a numbered WhatsApp signup list without inventing groups', () => {
    const list = [
      'Lista americanos 19/12 - 16h30min - 24 vagas',
      'R$ 35,00 + um brinquedo:',
      '',
      '1 - Player Um',
      '2 - Player Dois',
      '3- Player Tres',
      '4- Nina c',
      '5 - Player Cinco',
      '6 - Mateus',
      '7 - Luan',
      '8 - Cláudia',
      '9 - Player Nove',
      '10- Player🇧🇪',
      '11 - Gustavo M.',
      '12 - Cátia',
      '13 - Fábio',
      '14- ALLCAPS 🍷',
      '15 - Elisa',
      '16- Camila',
      '17- Sebastião Lima',
      '18- Márcia',
      '19-Caio',
      '20- Henrique',
      '21-André',
      '22-Sofia',
      '23-Nuno ',
      '24-Beto',
    ].join('\n');
    const roster = rosterOf(list);
    expect(roster.groups).toEqual([]);
    expect(roster.ungrouped).toEqual([
      'Player Um',
      'Player Dois',
      'Player Tres',
      'Nina c',
      'Player Cinco',
      'Mateus',
      'Luan',
      'Cláudia',
      'Player Nove',
      'Player',
      'Gustavo M.',
      'Cátia',
      'Fábio',
      'ALLCAPS',
      'Elisa',
      'Camila',
      'Sebastião Lima',
      'Márcia',
      'Caio',
      'Henrique',
      'André',
      'Sofia',
      'Nuno',
      'Beto',
    ]);
    expect(roster.ungrouped).toHaveLength(24);
  });

  it('recognizes the same signup list from noisy screenshot OCR text', () => {
    const ocr = [
      '19:13 EA ms Em',
      'p Parahyba Padel ;',
      'TR = André +00 00 9000-0000',
      'Lista americanos 19/12 - 16h30min - 24',
      'vagas',
      'R$ 35,00 + um brinquedo:',
      '1 - Player Um',
      '2- Player Dois',
      '3- Player Tres',
      '4- Nina c',
      '5 - Player Cinco',
      '6 - Mateus',
      '7 - Luan',
      '8 - Cláudia',
      '9 - Player Nove',
      '10- Player MI',
      '11 - Gustavo M.',
      '12 - Cätia',
      '13 - Fábio',
      '14-ALLCAPS ©',
      '15 - Elisa',
      '16- Camila',
      '17- Sebastiäo Lima',
      '18- Marcia',
      '19-Caio',
      '20- Henrique',
      '21-André',
      '22-Sofia',
      '23-Nuno',
      '24-Beto 11:03',
      '“AA',
      '& Other Person',
      'OC Y',
      'GQ Nachricht 0 © O',
    ].join('\n');
    const roster = rosterOf(ocr);
    expect(roster.groups).toEqual([]);
    const players = roster.ungrouped;
    for (const name of [
      'Player Um', 'Player Dois', 'Player Tres', 'Nina c', 'Player Cinco', 'Mateus', 'Luan', 'Cláudia',
      'Player Nove', 'Gustavo M.', 'Fábio', 'Elisa', 'Camila', 'Marcia', 'Caio', 'Henrique',
      'André', 'Sofia', 'Nuno', 'Beto',
    ]) {
      expect(players).toContain(name);
    }
    expect(players.some((name) => name.startsWith('Player MI'))).toBe(true);
    expect(players).toContain('ALLCAPS');
    expect(players).not.toContain('Beto 11:03');
    expect(players.some((name) => name.includes('0000'))).toBe(false);
  });

  it('keeps players listed under Suplentes / Reservas', () => {
    const roster = rosterOf(['Iniciante:', 'Ana', 'Suplentes:', 'Bruno', 'Reservas:', 'Carla'].join('\n'));
    expect(allPlayers(['Iniciante:', 'Ana', 'Suplentes:', 'Bruno', 'Reservas:', 'Carla'].join('\n'))).toEqual(['Ana', 'Bruno', 'Carla']);
    expect(roster.groups.map((group) => group.name)).toEqual(['Iniciante']);
  });

  it('recognizes emoji-decorated names inside WhatsApp chat exports', () => {
    const roster = rosterOf(
      [
        '[19/12/2026, 18:30] Organizer: Nível intermediário.',
        '[19/12/2026, 18:31] Player A: 🎾 Viktor',
        '🎾 Davi',
        '[19/12/2026, 18:32] Player B: 1) Dmitri 🍷',
      ].join('\n'),
    );
    expect(roster.groups).toEqual([{ key: 'intermediario', name: 'Intermediário', players: ['Viktor', 'Davi', 'Dmitri'] }]);
  });

  it('still filters emoji-only lines, greetings, questions and WhatsApp UI chrome', () => {
    const roster = rosterOf(
      ['🎾', '😊 🎾', 'Olá, pessoal! Tudo bem? 😊', 'online', 'Hoje', 'Áudio', 'digitando...', 'Ana', 'Bruno'].join('\n'),
    );
    expect(roster.groups).toEqual([]);
    expect(roster.ungrouped).toEqual(['Ana', 'Bruno']);
  });

  it('parses very long letter-only lines in linear time (no ReDoS in status-note stripping)', () => {
    const inputs = [
      'a'.repeat(64_000),
      `${'a'.repeat(64_000)} (pago`,
      `${'a'.repeat(64_000)})`,
      `${'a'.repeat(64_000)} (pago)`,
      'a'.repeat(128_000),
    ];
    const started = performance.now();
    for (const input of inputs) {
      const players = allPlayers(input);
      expect(players.length).toBeLessThanOrEqual(1);
    }
    // Names are capped at GRIPO_MAX_NAME_LENGTH, so compare against the capped prefix.
    const capped = 'a'.repeat(GRIPO_MAX_NAME_LENGTH);
    expect(allPlayers(`${'a'.repeat(2_000)} (pago)`)).toEqual([capped]);
    expect(allPlayers(`${'a'.repeat(2_000)} [confirmada]`)).toEqual([capped]);
    expect(performance.now() - started).toBeLessThan(500);
  });
});

describe('Gripo import: separate unchecked reserves section (#113)', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('separates Suplentes from the previous group and ends the reserve section at the next real group heading', () => {
    const roster = rosterOf(
      [
        'Grupo A:',
        '1. Ana Paula',
        '2. Bruno Costa',
        'Suplentes:',
        '3. 🎾 Carla Dias',
        '4. =Diego Lima (reserva)',
        'Grupo B:',
        '5. Eduardo Alves',
      ].join('\n'),
    );
    expect(roster.groups).toEqual([
      { key: 'grupo a', name: 'Grupo A', players: ['Ana Paula', 'Bruno Costa'] },
      { key: 'grupo b', name: 'Grupo B', players: ['Eduardo Alves'] },
    ]);
    expect(roster.ungrouped).toEqual([]);
    expect(roster.reserves).toEqual(['Carla Dias', 'Diego Lima']);
  });

  it.each([
    'Suplentes:',
    'Suplentes',
    'Reservas:',
    'Reserva',
    'Lista de espera:',
    'Espera',
    'Reserve:',
    'Reserves',
    'Substitutes:',
    'Warteliste:',
    'Ersatz',
    '--- Warteliste ---',
  ])('recognizes reserve heading "%s" without inventing a group', (heading) => {
    const roster = rosterOf(['Iniciante:', 'Ana Paula', heading, 'Bruno Costa', 'Carla Dias'].join('\n'));
    expect(roster.groups).toEqual([{ key: 'iniciante', name: 'Iniciante', players: ['Ana Paula'] }]);
    expect(roster.reserves).toEqual(['Bruno Costa', 'Carla Dias']);
  });

  it('supports inline reserves, reserve-only lists, duplicates across regular and reserve players, and CSV matrices', () => {
    const inline = rosterOf(['Iniciante:', 'Ana Paula', 'Suplentes: Bruno Costa, Ana Paula, Carla Dias'].join('\n'));
    expect(inline.groups).toEqual([{ key: 'iniciante', name: 'Iniciante', players: ['Ana Paula'] }]);
    expect(inline.reserves).toEqual(['Bruno Costa', 'Carla Dias']);
    expect(inline.duplicateCount).toBe(1);

    const reservesOnly = rosterOf(['Lista de espera:', '1. Sofia Melo', '2. Tiago Reis'].join('\n'));
    expect(reservesOnly.groups).toEqual([]);
    expect(reservesOnly.ungrouped).toEqual([]);
    expect(reservesOnly.reserves).toEqual(['Sofia Melo', 'Tiago Reis']);

    const csv = parseDelimitedRoster('Grupo,Jogador\nGrupo A,Ana Paula\nGrupo A,Bruno Costa\nSuplentes,Carla Dias\nReservas,Diego Lima');
    expect(csv.ok).toBe(true);
    if (csv.ok) {
      expect(csv.roster.groups).toEqual([{ key: 'grupo a', name: 'Grupo A', players: ['Ana Paula', 'Bruno Costa'] }]);
      expect(csv.roster.reserves).toEqual(['Carla Dias', 'Diego Lima']);
    }

    const colMatrix = parseRosterMatrix([
      ['Grupo A', 'Suplentes'],
      ['Ana Paula', 'Carla Dias'],
      ['Bruno Costa', 'Diego Lima'],
    ]);
    expect(colMatrix.ok).toBe(true);
    if (colMatrix.ok) {
      expect(colMatrix.roster.groups).toEqual([{ key: 'grupo a', name: 'Grupo A', players: ['Ana Paula', 'Bruno Costa'] }]);
      expect(colMatrix.roster.reserves).toEqual(['Carla Dias', 'Diego Lima']);
    }
  });

  it('shows reserves unchecked by default in preview, keeps them unchecked in Players only, and imports only ticked reserves', () => {
    render(<App />);
    fireEvent.click(document.querySelector('[data-gripo-paste-btn="1"]') as HTMLElement);
    const textarea = screen.getByLabelText(COPY['pt-BR'].gripoPasteBtn);
    fireEvent.change(textarea, {
      target: {
        value: ['Grupo A:', '1. Ana Paula', '2. Bruno Costa', 'Suplentes:', '3. Carla Dias', '4. Diego Lima'].join('\n'),
      },
    });
    fireEvent.click(document.querySelector('[data-gripo-parse-btn="1"]') as HTMLElement);

    const reservesBox = document.querySelector('[data-gripo-preview-reserves="1"]');
    expect(reservesBox).not.toBeNull();
    const reserveChecks = [...document.querySelectorAll('input[data-gripo-reserve-check="1"]')] as HTMLInputElement[];
    expect(reserveChecks).toHaveLength(2);
    expect(reserveChecks.every((cb) => !cb.checked)).toBe(true);

    // Apply button counts only the 2 checked regular players, not the 2 unchecked reserves.
    const applyBtn = document.querySelector('[data-gripo-apply-btn="1"]') as HTMLButtonElement;
    expect(applyBtn.textContent).toContain('2');

    // Toggling "Players only" keeps reserves unchecked.
    const playersOnlyInput = document.querySelector('[data-gripo-players-only="1"] input') as HTMLInputElement;
    fireEvent.click(playersOnlyInput);
    expect(playersOnlyInput.checked).toBe(true);
    expect(reserveChecks.every((cb) => !cb.checked)).toBe(true);
    expect(applyBtn.textContent).toContain('2');

    // Tick the first reserve (Carla Dias) and leave the second (Diego Lima) unticked.
    fireEvent.click(reserveChecks[0]!);
    expect(reserveChecks[0]?.checked).toBe(true);
    expect(reserveChecks[1]?.checked).toBe(false);
    expect(applyBtn.textContent).toContain('3');

    fireEvent.click(applyBtn);
    expect(screen.getByText('Ana Paula')).toBeInTheDocument();
    expect(screen.getByText('Bruno Costa')).toBeInTheDocument();
    expect(screen.getByText('Carla Dias')).toBeInTheDocument();
    expect(screen.queryByText('Diego Lima')).not.toBeInTheDocument();
  });
});

describe('Gripo import hardening: .xlsx ZIP pre-checks and prototype-safe headings (Issue #110)', () => {
  beforeEach(() => {
    readXlsxMock.mockClear();
  });

  function asXlsxFile(bytes: Uint8Array, name = 'crafted.xlsx'): File {
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    return new File([copy], name, {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
  }

  it('rejects a small crafted ZIP whose single entry declares an uncompressed size above the cap without invoking read-excel-file', async () => {
    const bombBytes = buildCraftedZip([
      {
        name: 'xl/worksheets/sheet1.xml',
        data: new Uint8Array([0x03, 0x00]),
        method: 8,
        cdUncompressedSize: GRIPO_MAX_XLSX_ENTRY_UNCOMPRESSED_BYTES + 1,
      },
    ]);
    expect(bombBytes.byteLength).toBeLessThan(256);
    const res = await parseExcelRoster(asXlsxFile(bombBytes, 'single-bomb.xlsx'));
    expect(res).toEqual({ ok: false, code: 'invalid_xlsx' });
    expect(readXlsxMock).not.toHaveBeenCalled();
  });

  it('rejects a crafted ZIP whose combined declared uncompressed size exceeds the total cap without invoking read-excel-file', async () => {
    const perEntry = Math.floor(GRIPO_MAX_XLSX_ENTRY_UNCOMPRESSED_BYTES * 0.8);
    const bombBytes = buildCraftedZip([
      { name: 'xl/worksheets/sheet1.xml', data: new Uint8Array([0x03, 0x00]), method: 8, cdUncompressedSize: perEntry },
      { name: 'xl/worksheets/sheet2.xml', data: new Uint8Array([0x03, 0x00]), method: 8, cdUncompressedSize: perEntry },
      { name: 'xl/worksheets/sheet3.xml', data: new Uint8Array([0x03, 0x00]), method: 8, cdUncompressedSize: perEntry },
    ]);
    expect(perEntry * 3).toBeGreaterThan(GRIPO_MAX_XLSX_UNCOMPRESSED_BYTES);
    const res = await parseExcelRoster(asXlsxFile(bombBytes, 'total-bomb.xlsx'));
    expect(res).toEqual({ ok: false, code: 'invalid_xlsx' });
    expect(readXlsxMock).not.toHaveBeenCalled();
  });

  it('rejects archives with too many entries before invoking read-excel-file', async () => {
    const entries = Array.from({ length: GRIPO_MAX_XLSX_ENTRIES + 1 }, (_, i) => ({
      name: `xl/f${i}.xml`,
      data: new Uint8Array([0x3c, 0x2f, 0x3e]),
    }));
    const bytes = buildCraftedZip(entries);
    const res = await parseExcelRoster(asXlsxFile(bytes, 'many-entries.xlsx'));
    expect(res).toEqual({ ok: false, code: 'invalid_xlsx' });
    expect(readXlsxMock).not.toHaveBeenCalled();
  });

  it('rejects truncated, malformed, ZIP64, inconsistent, encrypted, and overlapping archives cleanly without throwing', async () => {
    const valid = buildCraftedZip([
      { name: 'xl/workbook.xml', data: new TextEncoder().encode('<workbook/>') },
    ]);
    expect(validateXlsxZipArchive(valid)).toBe(true);

    // Truncated EOCD
    const truncated = valid.slice(0, valid.length - 10);
    expect(await parseExcelRoster(asXlsxFile(truncated))).toEqual({ ok: false, code: 'invalid_xlsx' });

    // Magic bytes only (no central directory)
    const magicOnly = new Uint8Array(64);
    magicOnly.set([0x50, 0x4b, 0x03, 0x04], 0);
    expect(await parseExcelRoster(asXlsxFile(magicOnly))).toEqual({ ok: false, code: 'invalid_xlsx' });

    // Corrupted central directory header signature
    const badCdSig = valid.slice();
    const cdStart = new DataView(valid.buffer).getUint32(valid.length - 6, true);
    badCdSig[cdStart] = 0x00;
    expect(await parseExcelRoster(asXlsxFile(badCdSig))).toEqual({ ok: false, code: 'invalid_xlsx' });

    // ZIP64 extra field (header id 0x0001)
    const zip64Extra = new Uint8Array(12);
    const zv = new DataView(zip64Extra.buffer);
    zv.setUint16(0, 0x0001, true);
    zv.setUint16(2, 8, true);
    const zip64Archive = buildCraftedZip([
      { name: 'xl/workbook.xml', data: new Uint8Array([0x3c, 0x2f, 0x3e]), cdExtra: zip64Extra },
    ]);
    expect(await parseExcelRoster(asXlsxFile(zip64Archive))).toEqual({ ok: false, code: 'invalid_xlsx' });

    // ZIP64 0xffffffff uncompressed sentinel
    const zip64Sentinel = buildCraftedZip([
      { name: 'xl/workbook.xml', data: new Uint8Array([0x03, 0x00]), method: 8, cdUncompressedSize: 0xffffffff },
    ]);
    expect(await parseExcelRoster(asXlsxFile(zip64Sentinel))).toEqual({ ok: false, code: 'invalid_xlsx' });

    // Inconsistent local vs. central directory uncompressed size (without bit 3 data descriptor)
    const mismatchSizes = buildCraftedZip([
      {
        name: 'xl/workbook.xml',
        data: new Uint8Array([0x03, 0x00]),
        method: 8,
        cdUncompressedSize: 2048,
        localUncompressedSize: 16,
      },
    ]);
    expect(await parseExcelRoster(asXlsxFile(mismatchSizes))).toEqual({ ok: false, code: 'invalid_xlsx' });

    // STORED entry declaring compressedSize !== uncompressedSize
    const storedMismatch = buildCraftedZip([
      {
        name: 'xl/workbook.xml',
        data: new Uint8Array([0x3c, 0x2f, 0x3e]),
        method: 0,
        cdCompressedSize: 3,
        cdUncompressedSize: 300,
      },
    ]);
    expect(await parseExcelRoster(asXlsxFile(storedMismatch))).toEqual({ ok: false, code: 'invalid_xlsx' });

    // Overlapping local header offset (non-recursive ZIP bomb pattern)
    const overlapping = buildCraftedZip([
      { name: 'xl/a.xml', data: new TextEncoder().encode('<a/>') },
      { name: 'xl/b.xml', data: new TextEncoder().encode('<b/>'), localHeaderOffsetOverride: 0 },
    ]);
    expect(await parseExcelRoster(asXlsxFile(overlapping))).toEqual({ ok: false, code: 'invalid_xlsx' });

    // Encrypted entry (bit 0 set)
    const encrypted = buildCraftedZip([
      { name: 'xl/workbook.xml', data: new Uint8Array([0x3c, 0x2f, 0x3e]), flags: 0x0001 },
    ]);
    expect(await parseExcelRoster(asXlsxFile(encrypted))).toEqual({ ok: false, code: 'invalid_xlsx' });

    expect(readXlsxMock).not.toHaveBeenCalled();
  });

  it('accepts valid ZIP archives using bit 3 data descriptors (local sizes = 0)', () => {
    const withDataDescriptor = buildCraftedZip([
      {
        name: 'xl/workbook.xml',
        data: new Uint8Array([0x03, 0x00]),
        method: 8,
        flags: 0x0008,
        cdCompressedSize: 2,
        cdUncompressedSize: 32,
        localCompressedSize: 0,
        localUncompressedSize: 0,
      },
    ]);
    expect(validateXlsxZipArchive(withDataDescriptor)).toBe(true);
  });

  it('rejects a ZIP archive hiding a second EOCD inside its archive comment pointing to an oversized central directory (EOCD differential)', async () => {
    const enc = new TextEncoder();
    const benign = buildCraftedZip([
      { name: 'xl/workbook.xml', data: enc.encode('<workbook/>') },
    ]);
    expect(validateXlsxZipArchive(benign)).toBe(true);

    // Build an oversized central directory (declaring > GRIPO_MAX_XLSX_ENTRY_UNCOMPRESSED_BYTES)
    // embedded as payload inside the archive comment, followed by a second EOCD pointing to it.
    const evilName = enc.encode('xl/worksheets/bomb.xml');
    const evilCd = new Uint8Array(46 + evilName.length);
    const evilCdView = new DataView(evilCd.buffer);
    evilCdView.setUint32(0, 0x02014b50, true);
    evilCdView.setUint16(4, 20, true);
    evilCdView.setUint16(6, 20, true);
    evilCdView.setUint16(10, 8, true); // DEFLATE
    evilCdView.setUint32(20, 2, true);
    evilCdView.setUint32(24, GRIPO_MAX_XLSX_ENTRY_UNCOMPRESSED_BYTES + 1, true);
    evilCdView.setUint16(28, evilName.length, true);
    evilCdView.setUint32(42, 0, true);
    evilCd.set(evilName, 46);

    // Case 1: Second EOCD inside the archive comment with non-matching comment length (trailing padding)
    // — previously skipped by the guard while fflate's unzipSync selected the last EOCD in the file.
    const commentStart = benign.length;
    const evilCdOffset = commentStart;
    const fakeEocdPadded = new Uint8Array(22 + 4);
    const fv1 = new DataView(fakeEocdPadded.buffer);
    fv1.setUint32(0, 0x06054b50, true);
    fv1.setUint16(8, 1, true);
    fv1.setUint16(10, 1, true);
    fv1.setUint32(12, evilCd.length, true);
    fv1.setUint32(16, evilCdOffset, true);
    fv1.setUint16(20, 0, true); // declares 0 comment bytes despite 4 trailing bytes

    const commentPadded = new Uint8Array(evilCd.length + fakeEocdPadded.length);
    commentPadded.set(evilCd, 0);
    commentPadded.set(fakeEocdPadded, evilCd.length);

    const craftedPadded = new Uint8Array(benign.length + commentPadded.length);
    craftedPadded.set(benign, 0);
    new DataView(craftedPadded.buffer).setUint16(benign.length - 2, commentPadded.length, true);
    craftedPadded.set(commentPadded, benign.length);

    expect(validateXlsxZipArchive(craftedPadded)).toBe(false);
    expect(await parseExcelRoster(asXlsxFile(craftedPadded, 'eocd-comment-padded.xlsx'))).toEqual({
      ok: false,
      code: 'invalid_xlsx',
    });

    // Case 2: Second EOCD flush at EOF inside the outer archive comment pointing to the oversized CD.
    const fakeEocdFlush = fakeEocdPadded.slice(0, 22);
    const commentFlush = new Uint8Array(evilCd.length + fakeEocdFlush.length);
    commentFlush.set(evilCd, 0);
    commentFlush.set(fakeEocdFlush, evilCd.length);

    const craftedFlush = new Uint8Array(benign.length + commentFlush.length);
    craftedFlush.set(benign, 0);
    new DataView(craftedFlush.buffer).setUint16(benign.length - 2, commentFlush.length, true);
    craftedFlush.set(commentFlush, benign.length);

    expect(validateXlsxZipArchive(craftedFlush)).toBe(false);
    expect(await parseExcelRoster(asXlsxFile(craftedFlush, 'eocd-comment-flush.xlsx'))).toEqual({
      ok: false,
      code: 'invalid_xlsx',
    });
    expect(readXlsxMock).not.toHaveBeenCalled();
  });

  it('keeps Object.prototype heading suffixes as literal text and trims wrapping underscores in linear time', () => {
    const prototypeHeadings = [
      'Nível constructor',
      'Categoria __proto__',
      'Level toString',
      'Categoria valueOf',
      'Kategorie hasOwnProperty',
      'Level isPrototypeOf',
    ];
    for (const heading of prototypeHeadings) {
      expect(canonicalGroupHeading(heading)).toBe(heading);
    }

    const roster = rosterOf(
      [
        'Nível constructor',
        'Ana Paula',
        'Categoria __proto__',
        'Bruno T.',
        'Level toString',
        'Carla N.',
        'Nível intermediário.',
        'Diego P.',
        '___Iniciante___',
        'Fernanda M.',
        'Nível 2',
        'Eduardo R.',
      ].join('\n'),
    );

    expect(roster.groups.map((group) => group.name)).toEqual([
      'Nível constructor',
      'Categoria __proto__',
      'Level toString',
      'Intermediário',
      'Iniciante',
      'Nível 2',
    ]);
    expect(roster.groups[0]?.players).toEqual(['Ana Paula']);
    expect(roster.groups[1]?.players).toEqual(['Bruno T.']);
    expect(roster.groups[2]?.players).toEqual(['Carla N.']);
    expect(roster.groups[3]?.players).toEqual(['Diego P.']);
    expect(roster.groups[4]?.players).toEqual(['Fernanda M.']);
    expect(roster.groups[5]?.players).toEqual(['Eduardo R.']);
  });
});
