import { describe, expect, it } from '@rstest/core';
import { LOCALES } from './i18n.ts';
import { APP_VERSION } from './version.ts';
import { VERSION_HISTORY, changelogText } from './lib/versionHistory.ts';

const EXPECTED_LOCALES = ['pt-BR', 'de', 'en', 'es', 'fr', 'it', 'nl', 'pl', 'ru', 'sv', 'ht'];

function stringsOf(entry: (typeof VERSION_HISTORY)[number], locale: (typeof LOCALES)[number]): string[] {
  const text = changelogText(entry, locale);
  return [text.title, ...text.items];
}

describe('version history', () => {
  it('shows the shipped app version as the newest entry', () => {
    expect(APP_VERSION).toBe('0.13.29');
    expect(VERSION_HISTORY[0]?.version).toBe(APP_VERSION);
  });

  it('lists versions newest first and keeps the earlier 0.1.0 history', () => {
    const versions = [...new Set(VERSION_HISTORY.map((entry) => entry.version))];
    expect(versions).toEqual(['0.13.29', '0.13.28', '0.13.27', '0.13.26', '0.13.25', '0.13.24', '0.13.23', '0.13.22', '0.13.21', '0.13.20', '0.13.19', '0.13.18', '0.13.17', '0.13.16', '0.13.15', '0.13.14', '0.13.13', '0.13.12', '0.13.11', '0.13.10', '0.13.9', '0.13.8', '0.13.7', '0.13.6', '0.13.5', '0.13.4', '0.13.3', '0.13.2', '0.13.1', '0.13.0', '0.12.1', '0.12.0', '0.11.0', '0.10.0', '0.9.0', '0.8.0', '0.7.0', '0.6.2', '0.6.1', '0.6.0', '0.5.0', '0.4.0', '0.3.0', '0.2.0', '0.1.0']);
    const ids = VERSION_HISTORY.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ['live-sync', 'organizer-invites', 'system-status', 'spectator-tv', 'setup-live', 'engine', 'bootstrap']) {
      expect(ids).toContain(id);
    }
  });

  it('has non-empty text in all 11 languages for every entry', () => {
    expect([...LOCALES].sort()).toEqual([...EXPECTED_LOCALES].sort());
    for (const entry of VERSION_HISTORY) {
      expect(Object.keys(entry.text).sort()).toEqual([...EXPECTED_LOCALES].sort());
      const englishCount = entry.text.en.items.length;
      expect(englishCount).toBeGreaterThan(0);
      for (const locale of LOCALES) {
        const text = entry.text[locale];
        expect(text.title.trim().length, `${entry.id} ${locale} title`).toBeGreaterThan(0);
        expect(text.items.length, `${entry.id} ${locale} item count`).toBe(englishCount);
        for (const item of text.items) {
          expect(item.trim().length, `${entry.id} ${locale} item`).toBeGreaterThan(0);
        }
      }
    }
  });

  it('does not reuse the English text for the other languages', () => {
    for (const entry of VERSION_HISTORY) {
      for (const locale of LOCALES) {
        if (locale === 'en') continue;
        const same = stringsOf(entry, locale).every((value, index) => value === stringsOf(entry, 'en')[index]);
        expect(same, `${entry.id} ${locale} copies English`).toBe(false);
      }
    }
  });

  it('uses Swiss ss in German and never mentions Super Admin', () => {
    for (const entry of VERSION_HISTORY) {
      for (const value of stringsOf(entry, 'de')) {
        expect(value.includes('\u00df'), `${entry.id}: ${value}`).toBe(false);
      }
      for (const locale of LOCALES) {
        for (const value of stringsOf(entry, locale)) {
          expect(/super[\s-]?admin/i.test(value), `${entry.id} ${locale}: ${value}`).toBe(false);
        }
      }
    }
  });
});
