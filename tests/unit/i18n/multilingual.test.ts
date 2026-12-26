import { describe, expect, it } from '@rstest/core';
import {
  COPY,
  DEFAULT_LOCALE,
  LANGUAGE_OPTIONS,
  LOCALES,
  collectCopyStrings,
  isSupportedLocale,
  languageOption,
  resolveLocale,
  type Locale,
} from '../../../src/i18n.ts';

const EXPECTED_LOCALES: readonly Locale[] = ['pt-BR', 'de', 'en', 'es', 'fr', 'it', 'nl', 'pl', 'ru', 'sv', 'ht'];

function placeholders(value: string): string[] {
  return (value.match(/\{[^{}]*\}/g) ?? []).sort();
}

describe('multilingual dictionaries', () => {
  it('supports exactly the 11 languages covering the 18 club flags', () => {
    expect([...LOCALES]).toEqual([...EXPECTED_LOCALES]);
    expect(DEFAULT_LOCALE).toBe('pt-BR');
    expect(LANGUAGE_OPTIONS.map((option) => option.locale)).toEqual([...EXPECTED_LOCALES]);
    expect(Object.keys(COPY).sort()).toEqual([...EXPECTED_LOCALES].sort());
    for (const option of LANGUAGE_OPTIONS) {
      expect(option.short).toMatch(/^[A-Z]{2}$/);
      expect(option.nativeName.trim()).not.toBe('');
      expect(option.flag.trim()).not.toBe('');
      expect(() => new Intl.DateTimeFormat(option.intlLocale)).not.toThrow();
      expect(languageOption(option.locale)).toBe(option);
    }
  });

  it('has at least the original Portuguese and German keys', () => {
    expect(Object.keys(COPY['pt-BR']).length).toBeGreaterThanOrEqual(615);
    expect(Object.keys(COPY.de).sort()).toEqual(Object.keys(COPY['pt-BR']).sort());
  });

  for (const locale of EXPECTED_LOCALES) {
    it(`${locale} has 100% key parity with pt-BR, no empty values and identical placeholders`, () => {
      const base = COPY['pt-BR'];
      const bundle = COPY[locale];
      const baseKeys = Object.keys(base).sort();
      expect(Object.keys(bundle).sort()).toEqual(baseKeys);
      expect(Object.keys(bundle).sort()).toEqual(Object.keys(COPY.de).sort());
      for (const key of baseKeys) {
        const value = bundle[key as keyof typeof bundle];
        expect(typeof value, `${locale}.${key} must be a string`).toBe('string');
        expect(value.trim(), `${locale}.${key} must not be empty`).not.toBe('');
        expect(placeholders(value), `${locale}.${key} placeholder mismatch`).toEqual(
          placeholders(base[key as keyof typeof base]),
        );
      }
    });
  }

  it('keeps German in Swiss spelling without the sharp-s character', () => {
    for (const value of collectCopyStrings(COPY.de)) {
      expect(value).not.toContain('\u00df');
    }
  });

  it('never labels the super admin role as "Super Admin" in any language', () => {
    for (const locale of EXPECTED_LOCALES) {
      for (const value of collectCopyStrings(COPY[locale])) {
        expect(value.toLowerCase(), `${locale}: ${value}`).not.toContain('super admin');
      }
    }
  });

  it('translates the main setup heading differently per language', () => {
    const headings = EXPECTED_LOCALES.map((locale) => COPY[locale].setupTitle);
    expect(new Set(headings).size).toBeGreaterThanOrEqual(9);
    expect(COPY.en.setupTitle).not.toBe(COPY.de.setupTitle);
    expect(COPY.en.setupTitle).not.toBe(COPY['pt-BR'].setupTitle);
  });
});

describe('resolveLocale', () => {
  it('returns every supported language unchanged', () => {
    for (const locale of EXPECTED_LOCALES) {
      expect(isSupportedLocale(locale)).toBe(true);
      expect(resolveLocale(locale)).toBe(locale);
    }
  });

  it('falls back to pt-BR for unknown or non-string values', () => {
    for (const value of ['xx', 'pt', 'PT', 'EN', 'en-US', 'de-CH', '', ' pt-BR', null, undefined, 42, {}, ['en']]) {
      expect(resolveLocale(value)).toBe('pt-BR');
    }
    expect(isSupportedLocale('xx')).toBe(false);
    expect(isSupportedLocale('pt')).toBe(false);
  });
});
