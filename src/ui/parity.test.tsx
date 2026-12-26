import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from '@rstest/core';
import { COPY, LANGUAGE_OPTIONS } from '../i18n.ts';
import { Header } from './Header.tsx';
import { TemplateBar } from './TemplateBar.tsx';
import { ScorePicker, placePicker } from './ScorePicker.tsx';
import { TEMPLATES } from '../state/templates.ts';

describe('prototype parity components', () => {
  it('opens the language dropdown with all 11 supported languages and selects English', () => {
    const selected: string[] = [];
    render(
      <Header
        copy={COPY['pt-BR']}
        locale="pt-BR"
        title="Novo torneio"
        info={null}
        menuOpen={false}
        onLocale={(locale) => {
          selected.push(locale);
        }}
        onToggleMenu={() => undefined}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Idioma' }));
    expect(screen.getByRole('option', { name: /PT · Português/ })).toBeInTheDocument();
    const options = screen.getAllByRole('option');
    expect(options).toHaveLength(LANGUAGE_OPTIONS.length);
    expect(LANGUAGE_OPTIONS).toHaveLength(11);
    for (const option of options) {
      expect(option).not.toHaveAttribute('aria-disabled');
      expect(option.className).not.toContain('is-soon');
    }
    expect(screen.queryByText(/em breve|bald|coming soon/i)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('option', { name: /EN · English/ }));
    expect(selected).toEqual(['en']);
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('renders the template bar select, save, and delete controls', () => {
    render(
      <TemplateBar
        copy={COPY.de}
        locale="de"
        templates={TEMPLATES}
        selectedId="tpl-mex-abend"
        onSelect={() => undefined}
        onSave={() => undefined}
        onDelete={() => undefined}
      />,
    );
    expect(screen.getByLabelText('Vorlage wählen')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Speichern/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Löschen/ })).toBeInTheDocument();
  });

  it('commits a score from the number picker overlay', () => {
    let picked: number | null = null;
    const picker = { matchId: 'm1', team: 'A' as const, value: 0, ...placePicker(120, 200, 6) };
    render(
      <ScorePicker
        copy={COPY['pt-BR']}
        picker={picker}
        targetValue={6}
        onCommit={(value) => {
          picked = value;
        }}
        onClose={() => undefined}
      />,
    );
    fireEvent.click(screen.getByRole('option', { name: '3' }));
    expect(picked).toBe(3);
  });
});
