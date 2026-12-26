import type { CopyBundle } from './i18n/types.ts';
import { ptBR } from './i18n/pt-BR.ts';
import { de } from './i18n/de.ts';
import { en } from './i18n/en.ts';
import { es } from './i18n/es.ts';
import { fr } from './i18n/fr.ts';
import { it } from './i18n/it.ts';
import { nl } from './i18n/nl.ts';
import { pl } from './i18n/pl.ts';
import { ru } from './i18n/ru.ts';
import { sv } from './i18n/sv.ts';
import { ht } from './i18n/ht.ts';

export type { CopyBundle } from './i18n/types.ts';

/**
 * Languages offered in the header, covering the 18 country flags at the club:
 * pt-BR (Brasil), de (Alemanha, Suíça), en (Gana), es (Espanha, Argentina, Chile,
 * Colômbia, Paraguai, Uruguai, Venezuela), fr (França, Bélgica, Haiti, Suíça),
 * it (Itália, Suíça), nl (Bélgica), pl (Polônia), ru (Rússia), sv (Suécia),
 * ht (Haiti, Haitian Creole).
 */
export const LOCALES = ['pt-BR', 'de', 'en', 'es', 'fr', 'it', 'nl', 'pl', 'ru', 'sv', 'ht'] as const;

export type Locale = (typeof LOCALES)[number];

/** Used when no language was saved and none of the browser languages is supported. */
export const DEFAULT_LOCALE: Locale = 'en';

export interface LanguageOption {
  locale: Locale;
  /** Short code shown on the compact header button. */
  short: string;
  /** Native language name shown in the dropdown. */
  nativeName: string;
  flag: string;
  /** BCP 47 tag used for `Intl` formatting. */
  intlLocale: string;
}

export const LANGUAGE_OPTIONS: readonly LanguageOption[] = [
  { locale: 'pt-BR', short: 'PT', nativeName: 'Português', flag: '🇧🇷', intlLocale: 'pt-BR' },
  { locale: 'de', short: 'DE', nativeName: 'Deutsch', flag: '🇩🇪', intlLocale: 'de-CH' },
  { locale: 'en', short: 'EN', nativeName: 'English', flag: '🇬🇧', intlLocale: 'en-GB' },
  { locale: 'es', short: 'ES', nativeName: 'Español', flag: '🇪🇸', intlLocale: 'es' },
  { locale: 'fr', short: 'FR', nativeName: 'Français', flag: '🇫🇷', intlLocale: 'fr' },
  { locale: 'it', short: 'IT', nativeName: 'Italiano', flag: '🇮🇹', intlLocale: 'it' },
  { locale: 'nl', short: 'NL', nativeName: 'Nederlands', flag: '🇳🇱', intlLocale: 'nl' },
  { locale: 'pl', short: 'PL', nativeName: 'Polski', flag: '🇵🇱', intlLocale: 'pl' },
  { locale: 'ru', short: 'RU', nativeName: 'Русский', flag: '🇷🇺', intlLocale: 'ru' },
  { locale: 'sv', short: 'SV', nativeName: 'Svenska', flag: '🇸🇪', intlLocale: 'sv' },
  { locale: 'ht', short: 'HT', nativeName: 'Kreyòl ayisyen', flag: '🇭🇹', intlLocale: 'fr' },
];

export { APP_VERSION } from './version.ts';

export const COPY: Record<Locale, CopyBundle> = {
  'pt-BR': ptBR,
  de,
  en,
  es,
  fr,
  it,
  nl,
  pl,
  ru,
  sv,
  ht,
};

export function isSupportedLocale(value: string): value is Locale {
  return (LOCALES as readonly string[]).includes(value);
}

/** Maps a primary language subtag to the supported locale that serves it. */
const PRIMARY_LANGUAGE_LOCALES: Readonly<Record<string, Locale>> = {
  pt: 'pt-BR',
  de: 'de',
  en: 'en',
  es: 'es',
  fr: 'fr',
  it: 'it',
  nl: 'nl',
  pl: 'pl',
  ru: 'ru',
  sv: 'sv',
  ht: 'ht',
};

/**
 * Matches a BCP 47 language tag to a supported locale, case-insensitively,
 * by exact code or by primary language prefix (`pt-PT` -> `pt-BR`, `de-CH` -> `de`).
 * Returns `null` when the tag is not a string or no supported language matches.
 */
export function matchLocale(value: unknown): Locale | null {
  if (typeof value !== 'string') {
    return null;
  }
  const tag = value.trim().toLowerCase().replace(/_/g, '-');
  if (tag === '') {
    return null;
  }
  const exact = LOCALES.find((locale) => locale.toLowerCase() === tag);
  if (exact) {
    return exact;
  }
  const primary = tag.split('-')[0] ?? '';
  return Object.prototype.hasOwnProperty.call(PRIMARY_LANGUAGE_LOCALES, primary) ? PRIMARY_LANGUAGE_LOCALES[primary]! : null;
}

/** Returns the matching supported locale (exact or normalized), otherwise the default locale. */
export function resolveLocale(value: unknown): Locale {
  return matchLocale(value) ?? DEFAULT_LOCALE;
}

export interface BrowserLanguages {
  readonly languages?: readonly string[] | null;
  readonly language?: string | null;
}

/**
 * Picks the first supported language from the browser preferences
 * (`navigator.languages` in order, then `navigator.language`), or `null` if none matches.
 */
export function matchBrowserLocale(source: BrowserLanguages | null | undefined): Locale | null {
  if (!source) {
    return null;
  }
  const preferred = Array.isArray(source.languages) ? source.languages : [];
  for (const candidate of [...preferred, source.language]) {
    const matched = matchLocale(candidate);
    if (matched) {
      return matched;
    }
  }
  return null;
}

/** Browser language mapped to a supported locale, or English when none is supported. */
export function detectBrowserLocale(source?: BrowserLanguages | null): Locale {
  const nav = source === undefined ? (typeof navigator === 'undefined' ? null : navigator) : source;
  return matchBrowserLocale(nav) ?? DEFAULT_LOCALE;
}

/**
 * Initial UI language: an explicitly saved supported language wins; otherwise the
 * browser language is used, falling back to English when it is not supported.
 */
export function resolveInitialLocale(stored: unknown, source?: BrowserLanguages | null): Locale {
  return matchLocale(stored) ?? detectBrowserLocale(source);
}

export function languageOption(locale: Locale): LanguageOption {
  return LANGUAGE_OPTIONS.find((option) => option.locale === locale) ?? LANGUAGE_OPTIONS[0]!;
}

export function collectCopyStrings(bundle: CopyBundle): string[] {
  return Object.values(bundle);
}

/**
 * Legacy helper for strings that only exist in German and Portuguese.
 * New UI strings belong in `CopyBundle` so every language provides them.
 */
export function tx(locale: Locale, deText: string, pt: string): string {
  if (locale === 'pt-BR') {
    return pt;
  }
  return locale === 'de' ? deText : deText;
}
