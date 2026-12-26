import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from '@rstest/core';
import { App } from './App.tsx';
import { COPY, LANGUAGE_OPTIONS } from './i18n.ts';
import { SESSION_KEY } from './state/storage.ts';
import { emptyDraft } from './state/templates.ts';

function setBrowserLanguages(languages: readonly string[], language: string): void {
  Object.defineProperty(window.navigator, 'languages', { configurable: true, get: () => languages });
  Object.defineProperty(window.navigator, 'language', { configurable: true, get: () => language });
}

function savedLocale(): unknown {
  return (JSON.parse(window.localStorage.getItem(SESSION_KEY) ?? '{}') as { locale?: unknown }).locale;
}

describe('header language popover with all club languages', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.lang = '';
  });

  it('lists all 11 languages without coming-soon entries', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].languageLabel }));
    const options = within(screen.getByRole('listbox')).getAllByRole('option');
    expect(options).toHaveLength(11);
    for (const option of LANGUAGE_OPTIONS) {
      expect(screen.getByRole('option', { name: new RegExp(`${option.short} · ${option.nativeName}`) })).toBeInTheDocument();
    }
    expect(screen.queryByText(/em breve|\bbald\b|coming soon/i)).not.toBeInTheDocument();
  });

  for (const locale of ['en', 'es', 'fr', 'sv', 'ht', 'ru'] as const) {
    it(`switches to ${locale}, updates labels and the html lang, and persists the choice`, () => {
      const view = render(<App />);
      fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].languageLabel }));
      const option = LANGUAGE_OPTIONS.find((item) => item.locale === locale)!;
      fireEvent.click(screen.getByRole('option', { name: new RegExp(`${option.short} · ${option.nativeName}`) }));

      expect(screen.getByText(COPY[locale].setupTitle)).toBeInTheDocument();
      expect(screen.queryByText(COPY['pt-BR'].setupTitle)).not.toBeInTheDocument();
      expect(document.documentElement.lang).toBe(locale);
      expect(savedLocale()).toBe(locale);
      expect(screen.getByRole('button', { name: COPY[locale].languageLabel })).toHaveTextContent(option.short);
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument();

      view.unmount();
      cleanup();
      render(<App />);
      expect(screen.getByText(COPY[locale].setupTitle)).toBeInTheDocument();
      expect(document.documentElement.lang).toBe(locale);
    });
  }

  it('uses the browser language on the first visit', () => {
    setBrowserLanguages(['de-CH', 'en-US'], 'de-CH');
    render(<App />);
    expect(screen.getByText(COPY.de.setupTitle)).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('de');
  });

  it('maps a regional Portuguese browser language to pt-BR', () => {
    setBrowserLanguages(['pt-PT', 'en'], 'pt-PT');
    render(<App />);
    expect(screen.getByText(COPY['pt-BR'].setupTitle)).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('pt-BR');
  });

  it('maps a regional Spanish browser language to es', () => {
    setBrowserLanguages(['es-AR'], 'es-AR');
    render(<App />);
    expect(screen.getByText(COPY.es.setupTitle)).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('es');
  });

  it('falls back to English when no browser language is supported', () => {
    setBrowserLanguages(['ja-JP', 'ko-KR'], 'ja-JP');
    render(<App />);
    expect(screen.getByText(COPY.en.setupTitle)).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('en');
  });

  it('falls back to English when the browser reports no language', () => {
    setBrowserLanguages([], '');
    render(<App />);
    expect(screen.getByText(COPY.en.setupTitle)).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('en');
  });

  it('lets a saved language override the browser language', () => {
    setBrowserLanguages(['de-CH', 'en-US'], 'de-CH');
    window.localStorage.setItem(
      SESSION_KEY,
      JSON.stringify({ version: 1, locale: 'fr', view: 'setup', draft: emptyDraft('2026-12-26'), tournament: null, pendingScores: {} }),
    );
    render(<App />);
    expect(screen.getByText(COPY.fr.setupTitle)).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('fr');
  });

  it('uses the browser language when the stored locale is unknown', () => {
    setBrowserLanguages(['es-AR'], 'es-AR');
    window.localStorage.setItem(
      SESSION_KEY,
      JSON.stringify({ version: 1, locale: 'xx', view: 'setup', draft: emptyDraft('2026-12-26'), tournament: null, pendingScores: {} }),
    );
    render(<App />);
    expect(screen.getByText(COPY.es.setupTitle)).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('es');
  });

  it('falls back to English when the stored locale is unknown and the browser language is unsupported', () => {
    setBrowserLanguages(['ja-JP', 'ko-KR'], 'ja-JP');
    window.localStorage.setItem(SESSION_KEY, JSON.stringify({ locale: 'xx' }));
    render(<App />);
    expect(screen.getByText(COPY.en.setupTitle)).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('en');
  });
});
