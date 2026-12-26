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

export const DEFAULT_LOCALE: Locale = 'pt-BR';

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

/** Returns the locale when supported, otherwise the default locale. */
export function resolveLocale(value: unknown): Locale {
  return typeof value === 'string' && isSupportedLocale(value) ? value : DEFAULT_LOCALE;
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
