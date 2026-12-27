import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from '@rstest/core';
import { App } from '../App.tsx';
import { COPY, LANGUAGE_OPTIONS, LOCALES } from '../i18n.ts';
import { FlagIcon } from './FlagIcon.tsx';

/** Regional indicator symbols (U+1F1E6..U+1F1FF) make up Unicode emoji flags. */
const REGIONAL_INDICATORS = /[\u{1F1E6}-\u{1F1FF}]/u;

afterEach(() => cleanup());

describe('FlagIcon', () => {
  for (const locale of LOCALES) {
    it(`renders an inline SVG flag for ${locale}`, () => {
      const { container } = render(<FlagIcon locale={locale} />);
      const svg = container.querySelector('svg');
      expect(svg).not.toBeNull();
      expect(svg!.getAttribute('viewBox')).toBe('0 0 24 16');
      expect(svg!.getAttribute('aria-hidden')).toBe('true');
      expect(svg!.getAttribute('data-flag-icon')).toBe(locale);
      expect(svg!.querySelectorAll('rect, path, polygon, circle').length).toBeGreaterThan(1);
      expect(svg!.querySelector('image')).toBeNull();
      expect(container.innerHTML).not.toMatch(/https?:|url\(/);
      expect(container.textContent).not.toMatch(REGIONAL_INDICATORS);
    });
  }

  it('never emits duplicate ids when the same flag renders twice', () => {
    const { container } = render(
      <>
        {LOCALES.map((locale) => (
          <FlagIcon key={locale} locale={locale} />
        ))}
        {LOCALES.map((locale) => (
          <FlagIcon key={`again-${locale}`} locale={locale} />
        ))}
      </>,
    );
    const ids = [...container.querySelectorAll('[id]')].map((node) => node.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('language switcher flags', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('shows an SVG flag in the header language button and no emoji flag', () => {
    const { container } = render(<App />);
    const button = container.querySelector('[data-lang-button="1"]')!;
    const svg = button.querySelector('svg[data-flag-icon]');
    expect(svg).not.toBeNull();
    expect(svg!.getAttribute('data-flag-icon')).toBe('pt-BR');
    expect(container.textContent).not.toMatch(REGIONAL_INDICATORS);
  });

  it('shows an SVG flag for all 11 locales in the dropdown and no emoji flags', () => {
    const { container } = render(<App />);
    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].languageLabel }));
    const menu = screen.getByRole('listbox');
    const options = within(menu).getAllByRole('option');
    expect(options).toHaveLength(11);
    expect(LANGUAGE_OPTIONS).toHaveLength(11);
    for (const [index, option] of LANGUAGE_OPTIONS.entries()) {
      const svg = options[index]!.querySelector('svg[data-flag-icon]');
      expect(svg, option.locale).not.toBeNull();
      expect(svg!.getAttribute('data-flag-icon')).toBe(option.locale);
    }
    const flags = [...container.querySelectorAll('svg[data-flag-icon]')].map((node) => node.getAttribute('data-flag-icon'));
    expect(flags).toHaveLength(12);
    expect(container.textContent).not.toMatch(REGIONAL_INDICATORS);
    const ids = [...container.querySelectorAll('svg [id]')].map((node) => node.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('updates the header SVG flag after choosing another language', () => {
    const { container } = render(<App />);
    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].languageLabel }));
    fireEvent.click(screen.getByRole('option', { name: /DE · Deutsch/ }));
    const svg = container.querySelector('[data-lang-button="1"] svg[data-flag-icon]');
    expect(svg!.getAttribute('data-flag-icon')).toBe('de');
  });
});
