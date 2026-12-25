import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from '@rstest/core';
import { App } from './App.tsx';
import { APP_VERSION, isSupportedLocale } from './i18n.ts';

describe('Parahyba Padel starter shell', () => {
  it('renders the PT-BR default view and switches cleanly to DE', () => {
    render(<App />);

    expect(screen.getByRole('heading', { level: 1, name: 'Parahyba Padel' })).toBeInTheDocument();
    expect(screen.getByText('Setup MVP pronto')).toBeInTheDocument();
    expect(screen.getByText(`Versao v${APP_VERSION}`)).toBeInTheDocument();

    const select = screen.getByLabelText('Idioma');
    fireEvent.change(select, { target: { value: 'de' } });

    expect(screen.getByText('MVP-Setup bereit')).toBeInTheDocument();
    expect(screen.getByText(`Version v${APP_VERSION}`)).toBeInTheDocument();
  });

  it('validates supported locales', () => {
    expect(isSupportedLocale('pt-BR')).toBe(true);
    expect(isSupportedLocale('de')).toBe(true);
    expect(isSupportedLocale('en')).toBe(false);
  });
});
