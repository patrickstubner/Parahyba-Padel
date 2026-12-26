import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from '@rstest/core';
import { App } from './App.tsx';
import { COPY, LANGUAGE_OPTIONS } from './i18n.ts';
import { SESSION_KEY } from './state/storage.ts';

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

  it('falls back to pt-BR when the stored locale is unknown', () => {
    window.localStorage.setItem(SESSION_KEY, JSON.stringify({ locale: 'xx' }));
    render(<App />);
    expect(screen.getByText(COPY['pt-BR'].setupTitle)).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('pt-BR');
  });
});
