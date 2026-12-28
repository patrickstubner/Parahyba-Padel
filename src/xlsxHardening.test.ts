import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from '@rstest/core';
import { parseExcelRoster } from './lib/gripoImport.ts';

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc ^= bytes[i]!;
    for (let b = 0; b < 8; b += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildZip(
  files: Array<{ name: string; content: string }>,
  options: { deflate?: boolean; dataDescriptor?: boolean } = {},
): Uint8Array {
  const enc = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const cdParts: Uint8Array[] = [];
  let offset = 0;
  const method = options.deflate ? 8 : 0;
  const flags = options.dataDescriptor ? 0x0008 : 0;

  for (const file of files) {
    const nameBytes = enc.encode(file.name);
    const raw = enc.encode(file.content);
    const payload = options.deflate ? new Uint8Array(deflateRawSync(raw)) : raw;
    const crc = crc32(raw);

    const ddSize = options.dataDescriptor ? 16 : 0;
    const local = new Uint8Array(30 + nameBytes.length + payload.length + ddSize);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, flags, true);
    lv.setUint16(8, method, true);
    lv.setUint32(14, options.dataDescriptor ? 0 : crc, true);
    lv.setUint32(18, options.dataDescriptor ? 0 : payload.length, true);
    lv.setUint32(22, options.dataDescriptor ? 0 : raw.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    local.set(nameBytes, 30);
    local.set(payload, 30 + nameBytes.length);
    if (options.dataDescriptor) {
      const ddOffset = 30 + nameBytes.length + payload.length;
      lv.setUint32(ddOffset, 0x08074b50, true);
      lv.setUint32(ddOffset + 4, crc, true);
      lv.setUint32(ddOffset + 8, payload.length, true);
      lv.setUint32(ddOffset + 12, raw.length, true);
    }

    const cd = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(cd.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, flags, true);
    cv.setUint16(10, method, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, payload.length, true);
    cv.setUint32(24, raw.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    cd.set(nameBytes, 46);

    localParts.push(local);
    cdParts.push(cd);
    offset += local.length;
  }

  const cdOffset = offset;
  const cdSize = cdParts.reduce((sum, part) => sum + part.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, cdOffset, true);

  const out = new Uint8Array(cdOffset + cdSize + 22);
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

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function colLetter(index: number): string {
  return String.fromCharCode(65 + index);
}

function buildSheetXml(rows: string[][]): string {
  const rowXml = rows
    .map((row, rIdx) => {
      const cells = row
        .map(
          (val, cIdx) =>
            `<c r="${colLetter(cIdx)}${rIdx + 1}" t="inlineStr"><is><t>${escapeXml(val)}</t></is></c>`,
        )
        .join('');
      return `<row r="${rIdx + 1}">${cells}</row>`;
    })
    .join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rowXml}</sheetData></worksheet>`;
}

function buildRealXlsx(
  sheets: Array<{ name: string; rows: string[][] }>,
  filename: string,
  options: { deflate?: boolean; dataDescriptor?: boolean } = {},
): File {
  const sheetOverrides = sheets
    .map(
      (_, i) =>
        `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
    )
    .join('');
  const contentTypes =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
    `<Default Extension="xml" ContentType="application/xml"/>` +
    `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
    sheetOverrides +
    `</Types>`;

  const rootRels =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
    `</Relationships>`;

  const wbSheets = sheets
    .map(
      (sheet, i) =>
        `<sheet name="${escapeXml(sheet.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`,
    )
    .join('');
  const workbook =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
    `<sheets>${wbSheets}</sheets>` +
    `</workbook>`;

  const wbRels =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    sheets
      .map(
        (_, i) =>
          `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`,
      )
      .join('') +
    `</Relationships>`;

  const entries: Array<{ name: string; content: string }> = [
    { name: '[Content_Types].xml', content: contentTypes },
    { name: '_rels/.rels', content: rootRels },
    { name: 'xl/workbook.xml', content: workbook },
    { name: 'xl/_rels/workbook.xml.rels', content: wbRels },
    ...sheets.map((sheet, i) => ({
      name: `xl/worksheets/sheet${i + 1}.xml`,
      content: buildSheetXml(sheet.rows),
    })),
  ];

  const zipBytes = buildZip(entries, options);
  const copy = new Uint8Array(zipBytes.byteLength);
  copy.set(zipBytes);
  return new File([copy], filename, {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

describe('Real .xlsx roster import end-to-end with ZIP pre-check (Issue #110)', () => {
  it('imports a real single-sheet .xlsx roster with groups and players', async () => {
    const file = buildRealXlsx(
      [
        {
          name: 'Gripo Export',
          rows: [
            ['Categoria', 'Jogador'],
            ['Iniciante', 'Ana Paula'],
            ['Iniciante', 'Bruno T.'],
            ['Avançado', 'Carla N.'],
            ['Avançado', 'Diego P.'],
          ],
        },
      ],
      'single-sheet.xlsx',
    );

    const res = await parseExcelRoster(file);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.roster.groups).toEqual([
      { key: 'iniciante', name: 'Iniciante', players: ['Ana Paula', 'Bruno T.'] },
      { key: 'avancado', name: 'Avançado', players: ['Carla N.', 'Diego P.'] },
    ]);
    expect(res.roster.ungrouped).toEqual([]);
  });

  it('imports a real DEFLATE-compressed .xlsx using streaming bit-3 data descriptors', async () => {
    const file = buildRealXlsx(
      [
        {
          name: 'Gripo Export',
          rows: [
            ['Categoria', 'Jogador'],
            ['Intermediário', 'Eduardo R.'],
            ['Intermediário', 'Fernanda C.'],
          ],
        },
      ],
      'deflated-dd.xlsx',
      { deflate: true, dataDescriptor: true },
    );

    const res = await parseExcelRoster(file);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.roster.groups).toEqual([
      { key: 'intermediario', name: 'Intermediário', players: ['Eduardo R.', 'Fernanda C.'] },
    ]);
  });

  it('imports a real multi-sheet .xlsx roster using sheet names as groups', async () => {
    const file = buildRealXlsx(
      [
        {
          name: 'Iniciante',
          rows: [['Lucas M.'], ['Rafael S.']],
        },
        {
          name: 'Feminino',
          rows: [['Mariana L.'], ['Fernanda C.']],
        },
      ],
      'multi-sheet.xlsx',
      { deflate: true },
    );

    const res = await parseExcelRoster(file);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.roster.groups).toEqual([
      { key: 'iniciante', name: 'Iniciante', players: ['Lucas M.', 'Rafael S.'] },
      { key: 'feminino', name: 'Feminino', players: ['Mariana L.', 'Fernanda C.'] },
    ]);
    expect(res.roster.ungrouped).toEqual([]);
  });
});
