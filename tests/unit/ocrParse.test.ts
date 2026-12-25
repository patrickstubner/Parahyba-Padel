import { describe, expect, it } from '@rstest/core';
import { classifyScanLine, cleanScanName, parseOcrText, scanRowStatus, selectedScanNames } from '../../src/lib/ocr/parse.ts';

describe('OCR player-name parser', () => {
  it('strips numbering, bullets, and extra whitespace', () => {
    expect(cleanScanName('1. Lucas M.')).toBe('Lucas M.');
    expect(cleanScanName('2) Beatriz Almeida')).toBe('Beatriz Almeida');
    expect(cleanScanName('  •  Rafael S.  ')).toBe('Rafael S.');
    expect(cleanScanName('3-: Pedro Henrique')).toBe('Pedro Henrique');
  });

  it('strips WhatsApp timestamps and dates from name lines', () => {
    expect(cleanScanName('[25/12/2026, 19:04] Juliana Costa')).toBe('Juliana Costa');
    expect(cleanScanName('19:04 Mariana L.')).toBe('Mariana L.');
    expect(classifyScanLine('25/12/2026', [])).toBe('noise');
    expect(classifyScanLine('19:04', [])).toBe('noise');
  });

  it('keeps accents and umlauts in player names', () => {
    expect(cleanScanName('João Pedro')).toBe('João Pedro');
    expect(cleanScanName('Jürgen Müller')).toBe('Jürgen Müller');
    expect(cleanScanName('Inês Açúcar')).toBe('Inês Açúcar');
  });

  it('filters empty lines, phones, court labels, and confirmation headers', () => {
    const rows = parseOcrText(
      ['Confirmados (8)', '1. Lucas M.', '', 'Quadra 1 - 19h', '+55 83 99999-1234', '2. Beatriz Almeida'].join('\n'),
      [],
      null,
    );
    expect(rows.map((row) => row.raw)).toEqual([
      'Confirmados (8)',
      '1. Lucas M.',
      'Quadra 1 - 19h',
      '+55 83 99999-1234',
      '2. Beatriz Almeida',
    ]);
    expect(rows.find((row) => row.name === 'Lucas M.')?.checked).toBe(true);
    expect(rows.find((row) => row.raw.startsWith('Confirmados'))?.checked).toBe(false);
    expect(rows.find((row) => row.raw.startsWith('+55'))?.checked).toBe(false);
    expect(classifyScanLine('+55 83 99999-1234', [])).toBe('noise');
    expect(classifyScanLine('Quadra 1 - 19h', [])).toBe('noise');
  });

  it('flags names already in the tournament and duplicate checklist rows', () => {
    expect(classifyScanLine('Lucas M.', ['lucas m.'])).toBe('dup');
    const rows = parseOcrText('1. Ana Paula\n2. ana paula\n3. Bruno T.', ['Camila R.'], 'g-iniciante');
    expect(rows[0]?.checked).toBe(true);
    expect(rows[1]?.checked).toBe(false);
    expect(scanRowStatus(rows[1]!, rows, ['Camila R.'])).toBe('dup');
    expect(selectedScanNames(rows, ['Camila R.']).map((item) => item.name)).toEqual(['Ana Paula', 'Bruno T.']);
  });

  it('parses a WhatsApp-style registration list', () => {
    const text = [
      '[25/12/2026, 18:55] Lista',
      'Confirmados (4)',
      '1. Lucas M.',
      '2. Beatriz Almeida ✅',
      '3. Jürgen Müller',
      'Quadra 2 - 20h',
      '4. Camila R.',
    ].join('\n');
    const selected = selectedScanNames(parseOcrText(text, [], null), []);
    expect(selected.map((item) => item.name)).toEqual(['Lista', 'Lucas M.', 'Beatriz Almeida', 'Jürgen Müller', 'Camila R.']);
  });
});
