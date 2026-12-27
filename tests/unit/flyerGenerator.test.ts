import { describe, expect, it } from '@rstest/core';
import {
  FLYER_HEIGHT,
  FLYER_WIDTH,
  flyerFileName,
  formatFlyerDate,
  formatFlyerTime,
  layoutFlyerChips,
  layoutFlyerTitle,
  validateFlyerLink,
  wrapFlyerText,
  type FlyerTextMeasurer,
} from '../../src/lib/flyerGenerator.ts';

// Deterministic fake measurer: every character is half the font size wide.
const measurer: FlyerTextMeasurer = {
  measure: (text, font) => {
    const size = Number(/(\d+)px/.exec(font)?.[1] ?? 16);
    return Array.from(text).length * size * 0.52;
  },
};

describe('flyer link validation', () => {
  it('treats empty input as no link', () => {
    expect(validateFlyerLink('')).toEqual({ status: 'empty' });
    expect(validateFlyerLink('   ')).toEqual({ status: 'empty' });
  });

  it('accepts absolute http and https links and builds a short display form', () => {
    expect(validateFlyerLink('https://chat.whatsapp.com/AbCdEf123')).toEqual({
      status: 'valid',
      url: 'https://chat.whatsapp.com/AbCdEf123',
      display: 'chat.whatsapp.com/AbCdEf123',
    });
    const http = validateFlyerLink('  HTTP://www.Example.com/  ');
    expect(http.status).toBe('valid');
    if (http.status === 'valid') {
      expect(http.url).toBe('http://www.example.com/');
      expect(http.display).toBe('example.com');
    }
    const gripo = validateFlyerLink('https://gripo.app/t/123?ref=flyer');
    expect(gripo.status === 'valid' && gripo.display).toBe('gripo.app/t/123?ref=flyer');
  });

  it('rejects javascript:, data: and other non-http schemes', () => {
    for (const bad of [
      ['java', 'script:alert(1)'].join(''),
      ['JAVA', 'SCRIPT:alert(1)'].join(''),
      [' java', 'script:alert(1)'].join(''),
      'data:text/html,<script>alert(1)</script>',
      'data:image/png;base64,AAAA',
      'blob:https://example.com/1234',
      'file:///etc/passwd',
      'vbscript:msgbox(1)',
      'ftp://example.com/file',
      'https:example.com',
      '//example.com/path',
      'example.com',
      'https://',
      'http://user:pass@example.com/',
      'https://exa mple.com',
      'https://example.com/\u0000',
    ]) {
      expect(validateFlyerLink(bad), bad).toEqual({ status: 'invalid' });
    }
  });

  it('rejects non-strings and overly long links', () => {
    expect(validateFlyerLink(null)).toEqual({ status: 'invalid' });
    expect(validateFlyerLink(42)).toEqual({ status: 'invalid' });
    expect(validateFlyerLink('https://example.com/' + 'a'.repeat(700))).toEqual({ status: 'invalid' });
  });
});

describe('flyer file name and dates', () => {
  it('builds a safe slug file name', () => {
    expect(flyerFileName('Torneio de Verão 2027!')).toBe('parahyba-padel-torneio-de-verao-2027-flyer.png');
    expect(flyerFileName('')).toBe('parahyba-padel-tournament-flyer.png');
    expect(flyerFileName('../../etc')).toBe('parahyba-padel-etc-flyer.png');
    expect(flyerFileName('Турнир')).toBe('parahyba-padel-tournament-flyer.png');
  });

  it('formats the date in the active UI language', () => {
    expect(formatFlyerDate('2027-01-10', 'pt-BR')).toMatch(/domingo.*10.*janeiro.*2027/);
    expect(formatFlyerDate('2027-01-10', 'de')).toMatch(/Sonntag.*10.*Januar.*2027/);
    expect(formatFlyerDate('2027-01-10', 'en')).toMatch(/Sunday.*10.*January.*2027/);
    expect(formatFlyerDate('', 'en')).toBe('');
    expect(formatFlyerDate('2027-02-30', 'en')).toBe('');
  });

  it('formats start and end time', () => {
    expect(formatFlyerTime('19:00', '', 'de')).toContain('19:00');
    expect(formatFlyerTime('19:00', '22:30', 'pt-BR')).toContain('–');
    expect(formatFlyerTime('', '', 'en')).toBe('');
    expect(formatFlyerTime('25:00', '', 'en')).toBe('');
  });
});

describe('flyer text layout', () => {
  it('uses the story size', () => {
    expect(FLYER_WIDTH).toBe(1080);
    expect(FLYER_HEIGHT).toBe(1920);
    expect(FLYER_WIDTH / FLYER_HEIGHT).toBeCloseTo(9 / 16, 5);
  });

  it('wraps long words and keeps short titles on one large line', () => {
    const lines = wrapFlyerText('Supercalifragilisticexpialidocious', '900 40px sans-serif', 200, measurer);
    expect(lines.length).toBeGreaterThan(1);
    const title = layoutFlyerTitle('Copa Parahyba', 900, measurer);
    expect(title.lines).toEqual(['Copa Parahyba']);
    expect(title.fontSize).toBe(96);
  });

  it('shrinks and wraps long tournament names into at most 3 lines', () => {
    const title = layoutFlyerTitle('Grande Torneio de Verão Parahyba Padel Open 2027 - Etapa João Pessoa', 900, measurer);
    expect(title.lines.length).toBeLessThanOrEqual(3);
    expect(title.fontSize).toBeLessThan(96);
    expect(title.lines.join(' ')).toContain('João Pessoa');
  });

  it('lays out 1 to many group chips in rows without exceeding the width', () => {
    const one = layoutFlyerChips(['Iniciante'], 900, 5, measurer);
    expect(one.rows).toHaveLength(1);
    const three = layoutFlyerChips(['Iniciante', 'Intermediário', 'Avançado'], 900, 5, measurer);
    expect(three.rows.flatMap((row) => row.chips).map((chip) => chip.label)).toEqual(['Iniciante', 'Intermediário', 'Avançado']);
    const many = layoutFlyerChips(Array.from({ length: 15 }, (_, i) => `Grupo ${i + 1}`), 900, 4, measurer);
    expect(many.rows.length).toBeLessThanOrEqual(4);
    for (const layout of [one, three, many]) {
      for (const row of layout.rows) {
        expect(row.width).toBeLessThanOrEqual(900);
      }
    }
  });

  it('summarizes overflow groups as +N when there are too many', () => {
    const labels = Array.from({ length: 60 }, (_, i) => `Categoria número ${i + 1} muito longa`);
    const layout = layoutFlyerChips(labels, 900, 3, measurer);
    expect(layout.rows.length).toBeLessThanOrEqual(3);
    expect(layout.hidden).toBeGreaterThan(0);
    const shown = layout.rows.flatMap((row) => row.chips).map((chip) => chip.label);
    expect(shown[shown.length - 1]).toBe(`+${layout.hidden}`);
  });
});
