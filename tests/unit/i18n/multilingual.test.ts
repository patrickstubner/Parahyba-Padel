import { describe, expect, it } from '@rstest/core';
import {
  COPY,
  DEFAULT_LOCALE,
  LANGUAGE_OPTIONS,
  LOCALES,
  collectCopyStrings,
  isSupportedLocale,
  detectBrowserLocale,
  languageOption,
  matchLocale,
  resolveInitialLocale,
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
    expect(DEFAULT_LOCALE).toBe('en');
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

  it('normalizes regional and differently cased tags to the supported language', () => {
    const cases: Array<[string, Locale]> = [
      ['pt', 'pt-BR'],
      ['PT', 'pt-BR'],
      ['pt-BR', 'pt-BR'],
      ['pt-PT', 'pt-BR'],
      ['PT-pt', 'pt-BR'],
      ['pt_BR', 'pt-BR'],
      ['de', 'de'],
      ['de-CH', 'de'],
      ['de-DE', 'de'],
      ['de-AT', 'de'],
      ['en', 'en'],
      ['en-US', 'en'],
      ['en-GB', 'en'],
      ['EN-gb', 'en'],
      ['es', 'es'],
      ['es-AR', 'es'],
      ['es-ES', 'es'],
      ['fr', 'fr'],
      ['fr-FR', 'fr'],
      ['fr-CH', 'fr'],
      ['fr-BE', 'fr'],
      ['it', 'it'],
      ['it-IT', 'it'],
      ['it-CH', 'it'],
      ['nl', 'nl'],
      ['nl-NL', 'nl'],
      ['nl-BE', 'nl'],
      ['pl', 'pl'],
      ['pl-PL', 'pl'],
      ['ru', 'ru'],
      ['ru-RU', 'ru'],
      ['sv', 'sv'],
      ['sv-SE', 'sv'],
      ['ht', 'ht'],
      ['ht-HT', 'ht'],
      [' de-CH ', 'de'],
    ];
    for (const [tag, locale] of cases) {
      expect(matchLocale(tag)).toBe(locale);
      expect(resolveLocale(tag)).toBe(locale);
    }
  });

  it('falls back to English for unknown or non-string values', () => {
    for (const value of ['xx', 'ja-JP', 'ko-KR', 'zh-CN', '', '   ', null, undefined, 42, {}, ['en'], 'constructor', '__proto__']) {
      expect(matchLocale(value)).toBeNull();
      expect(resolveLocale(value)).toBe('en');
    }
    expect(isSupportedLocale('xx')).toBe(false);
    expect(isSupportedLocale('pt')).toBe(false);
  });
});

describe('browser language detection', () => {
  it('uses navigator.languages in preference order', () => {
    expect(detectBrowserLocale({ languages: ['de-CH', 'en-US'], language: 'de-CH' })).toBe('de');
    expect(detectBrowserLocale({ languages: ['pt-PT', 'en'], language: 'pt-PT' })).toBe('pt-BR');
    expect(detectBrowserLocale({ languages: ['es-AR'], language: 'es-AR' })).toBe('es');
    expect(detectBrowserLocale({ languages: ['ja-JP', 'fr-CH', 'en'], language: 'ja-JP' })).toBe('fr');
    expect(detectBrowserLocale({ languages: ['ko-KR', 'IT-ch'], language: 'ko-KR' })).toBe('it');
  });

  it('falls back to navigator.language when the preferred list has no supported language', () => {
    expect(detectBrowserLocale({ languages: ['ja-JP'], language: 'nl-BE' })).toBe('nl');
    expect(detectBrowserLocale({ languages: [], language: 'sv-SE' })).toBe('sv');
    expect(detectBrowserLocale({ language: 'ht-HT' })).toBe('ht');
  });

  it('falls back to English when no browser language is supported or present', () => {
    expect(detectBrowserLocale({ languages: ['ja-JP', 'ko-KR'], language: 'ja-JP' })).toBe('en');
    expect(detectBrowserLocale({ languages: [], language: '' })).toBe('en');
    expect(detectBrowserLocale({ languages: [], language: undefined })).toBe('en');
    expect(detectBrowserLocale(null)).toBe('en');
  });

  it('reads the real navigator when no source is given', () => {
    Object.defineProperty(window.navigator, 'languages', { configurable: true, get: () => ['pl-PL', 'en'] });
    Object.defineProperty(window.navigator, 'language', { configurable: true, get: () => 'pl-PL' });
    expect(detectBrowserLocale()).toBe('pl');
  });
});

describe('resolveInitialLocale', () => {
  const germanBrowser = { languages: ['de-CH', 'en-US'], language: 'de-CH' };

  it('prefers an explicitly saved supported language over the browser language', () => {
    expect(resolveInitialLocale('fr', germanBrowser)).toBe('fr');
    expect(resolveInitialLocale('pt-BR', germanBrowser)).toBe('pt-BR');
    expect(resolveInitialLocale('PT', { languages: ['en-US'], language: 'en-US' })).toBe('pt-BR');
    expect(resolveInitialLocale('ru-RU', germanBrowser)).toBe('ru');
  });

  it('uses the browser language when nothing supported was saved', () => {
    expect(resolveInitialLocale(undefined, germanBrowser)).toBe('de');
    expect(resolveInitialLocale('xx', germanBrowser)).toBe('de');
    expect(resolveInitialLocale('xx', { languages: ['ja-JP'], language: 'ko-KR' })).toBe('en');
    expect(resolveInitialLocale(null, { languages: [], language: '' })).toBe('en');
  });
});
