import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, rs } from '@rstest/core';
import { App } from './App.tsx';
import { COPY } from './i18n.ts';
import { SESSION_KEY } from './state/storage.ts';
import { buildTournamentSnapshot } from './lib/tournamentApi.ts';

const pt = COPY['pt-BR'];

interface Group {
  id: string;
  name: string;
  color?: string;
}

function readSession(): { draft: { groups: Group[] }; tournament: { engine: { groups: Group[] }; slug?: string; id: string } | null } {
  return JSON.parse(window.localStorage.getItem(SESSION_KEY) ?? '{}');
}

function addPlayers(count: number) {
  for (let index = 0; index < count; index += 1) {
    fireEvent.change(screen.getByLabelText(pt.playerName), { target: { value: 'Jogador ' + (index + 1) } });
    fireEvent.click(screen.getByRole('button', { name: pt.addPlayer }));
  }
}

function openThreeGroupSetup() {
  render(<App />);
  fireEvent.change(screen.getByLabelText('Escolher modelo'), { target: { value: 'tpl-ame-3g' } });
}

function setupPickerColors(): string[] {
  return [...document.querySelectorAll('.pp-group-row [data-group-color-btn]')].map((button) => button.getAttribute('data-group-color') ?? '');
}

function badgeColors(selector: string): string[] {
  return [...document.querySelectorAll(selector)].map((node) => node.getAttribute('data-group-color') ?? '');
}

describe('group colors and colored group badges', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.history.replaceState({}, '', '/');
    rs.stubGlobal(
      'fetch',
      rs.fn(async () => new Response(JSON.stringify({ error: 'not_found' }), { status: 404 })),
    );
  });

  afterEach(() => {
    rs.unstubAllGlobals();
    window.history.replaceState({}, '', '/');
  });

  it('shows a color picker per setup group with distinct default colors and saves a chosen color', () => {
    openThreeGroupSetup();
    const defaults = setupPickerColors();
    expect(defaults).toHaveLength(3);
    expect(new Set(defaults).size).toBe(3);

    const buttons = [...document.querySelectorAll('.pp-group-row [data-group-color-btn]')] as HTMLButtonElement[];
    expect(buttons[0]!.getAttribute('aria-expanded')).toBe('false');
    expect(buttons[0]!.getAttribute('aria-label')).toContain(readSession().draft.groups[0]!.name);
    fireEvent.click(buttons[0]!);
    const swatches = [...document.querySelectorAll('[data-group-swatches] [data-group-swatch]')];
    expect(swatches).toHaveLength(30);
    expect(swatches.filter((swatch) => swatch.getAttribute('aria-checked') === 'true')).toHaveLength(1);
    const red = swatches.find((swatch) => swatch.getAttribute('data-group-swatch') === 'red')!;
    fireEvent.click(red);
    expect(document.querySelector('[data-group-swatches]')).toBeNull();
    expect(setupPickerColors()[0]).toBe('red');
    expect(readSession().draft.groups[0]!.color).toBe('red');

    // Player board sections use the same colors.
    expect(badgeColors('[data-group-drop] .pp-group-badge')).toContain('red');
  });

  it('carries setup colors into the live tournament, shows badges and allows live color changes', () => {
    openThreeGroupSetup();
    const buttons = [...document.querySelectorAll('.pp-group-row [data-group-color-btn]')] as HTMLButtonElement[];
    fireEvent.click(buttons[1]!);
    fireEvent.click(document.querySelector('[data-group-swatch="purple"]')!);
    addPlayers(12);
    fireEvent.click(screen.getByRole('button', { name: pt.prepareTournament }));
    fireEvent.click(screen.getByRole('button', { name: /Iniciar torneio/ }));

    const saved = readSession();
    const colors = saved.tournament!.engine.groups.map((group) => group.color);
    expect(colors[1]).toBe('purple');
    expect(new Set(colors).size).toBe(3);
    expect(buildTournamentSnapshot(saved.tournament as never).groups.map((group) => group.color)).toEqual(colors);

    // Standings headers and current round headings show colored badges.
    expect(badgeColors('[data-standings="1"] .pp-group-badge')).toEqual(colors);
    expect(badgeColors('[data-round-block] > div > span > span > .pp-group-badge')).toEqual(colors);
    expect(badgeColors('[data-court-header] .pp-group-badge').length).toBeGreaterThan(0);
    expect(document.querySelectorAll('[data-group-pills="1"] .pp-group-dot')).toHaveLength(3);

    // Live roster picker changes a color and persists it.
    fireEvent.click(document.querySelector('[data-roster-toggle]')!);
    const liveButtons = [...document.querySelectorAll('[data-roster-group] [data-group-color-btn]')] as HTMLButtonElement[];
    expect(liveButtons).toHaveLength(3);
    fireEvent.click(liveButtons[2]!);
    fireEvent.click(document.querySelector('[data-roster-group] [data-group-swatch="gold"]')!);
    const after = readSession().tournament!.engine.groups.map((group) => group.color);
    expect(after[2]).toBe('gold');
    expect(badgeColors('[data-standings="1"] .pp-group-badge')[2]).toBe('gold');

    // TV mode filter dots and standings badges.
    fireEvent.click(document.querySelector('[data-tournament-tv="1"]') as HTMLElement);
    const tv = document.querySelector('[data-tv-mode="1"]') as HTMLElement;
    expect(tv).not.toBeNull();
    expect(tv.querySelectorAll('[data-tv-group-filter] .pp-group-dot')).toHaveLength(3);
    expect(badgeColors('[data-tv-standings-group-name] .pp-group-badge')).toEqual(after);
  });

  it('falls back to deterministic colors for older saved tournaments without colors', () => {
    const view = render(<App />);
    fireEvent.change(screen.getByLabelText('Escolher modelo'), { target: { value: 'tpl-ame-3g' } });
    addPlayers(12);
    fireEvent.click(screen.getByRole('button', { name: pt.prepareTournament }));
    fireEvent.click(screen.getByRole('button', { name: /Iniciar torneio/ }));
    view.unmount();

    const saved = JSON.parse(window.localStorage.getItem(SESSION_KEY) ?? '{}');
    saved.tournament.engine.groups = saved.tournament.engine.groups.map((group: Group) => ({ id: group.id, name: group.name }));
    saved.tournament.engine.groups[0].color = 'not-a-color';
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(saved));

    render(<App />);
    const colors = badgeColors('[data-standings="1"] .pp-group-badge');
    expect(colors).toEqual(['emerald', 'sky', 'violet']);
  });
});
