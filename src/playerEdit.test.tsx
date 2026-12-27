import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, rs } from '@rstest/core';
import { App } from './App.tsx';
import { COPY } from './i18n.ts';
import { SESSION_KEY } from './state/storage.ts';
import type { Match, Player } from './engine/types.ts';

const pt = COPY['pt-BR'];

function addPlayers(names: string[]) {
  for (const name of names) {
    fireEvent.change(screen.getByLabelText(pt.playerName), { target: { value: name } });
    fireEvent.click(screen.getByRole('button', { name: pt.addPlayer }));
  }
}

function startMexicanoLive(playerCount = 6) {
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: pt.totalMode }));
  fireEvent.change(screen.getByLabelText(pt.targetValue), { target: { value: '6' } });
  addPlayers(Array.from({ length: playerCount }, (_, i) => `Jogador ${i + 1}`));
  fireEvent.click(screen.getByRole('button', { name: /Preparar torneio/ }));
  fireEvent.click(screen.getByRole('button', { name: /Iniciar torneio/ }));
}

function startGroupedTournament() {
  render(<App />);
  fireEvent.change(screen.getByLabelText('Escolher modelo'), { target: { value: 'tpl-demo-2plus1' } });
  fireEvent.click(screen.getByRole('button', { name: pt.prepareTournament }));
  fireEvent.click(screen.getByRole('button', { name: /Iniciar torneio/ }));
}

interface SavedEngine {
  matches: Match[];
  players: Player[];
  groups: Array<{ id: string; name: string }>;
}

function savedEngine(): SavedEngine {
  const saved = JSON.parse(window.localStorage.getItem(SESSION_KEY) ?? '{}') as { tournament?: { engine?: SavedEngine } };
  return saved.tournament!.engine!;
}

function openRoster() {
  fireEvent.click(document.querySelector('[data-roster-toggle]')!);
}

function rows(): HTMLElement[] {
  return [...document.querySelectorAll('[data-roster-entry]')] as HTMLElement[];
}

describe('players and groups: single Edit button and rename', () => {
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

  it('shows only one Edit button per player row and reveals all actions after clicking Edit', () => {
    startGroupedTournament();
    openRoster();
    const all = rows();
    expect(all.length).toBeGreaterThan(1);
    for (const row of all) {
      const actions = row.querySelector('.pp-roster-line .pp-roster-actions')!;
      expect(actions.querySelectorAll('button').length).toBe(1);
      const edit = actions.querySelector('[data-edit-player-btn]')!;
      expect(edit).not.toBeNull();
      expect(edit.getAttribute('aria-expanded')).toBe('false');
      expect(row.querySelector('[data-move-group-btn]')).toBeNull();
      expect(row.querySelector('[data-disable-player-btn]')).toBeNull();
      expect(row.querySelector('[data-sub-btn]')).toBeNull();
    }

    const first = all[0]!;
    const firstKey = first.getAttribute('data-roster-entry')!;
    fireEvent.click(first.querySelector('[data-edit-player-btn]')!);
    const panel = document.querySelector(`[data-edit-panel="${firstKey}"]`)!;
    expect(panel).not.toBeNull();
    expect(panel.querySelector('[data-rename-input]')).not.toBeNull();
    expect(panel.querySelector('[data-rename-save]')).not.toBeNull();
    expect(panel.querySelector('[data-disable-player-btn]')).not.toBeNull();
    expect(panel.querySelector('[data-sub-btn]')).not.toBeNull();
    if (savedEngine().groups.length > 1) {
      expect(panel.querySelector('[data-move-group-btn]')).not.toBeNull();
    }
    expect(first.querySelector('[data-edit-player-btn]')!.getAttribute('aria-expanded')).toBe('true');
    expect(first.querySelector('[data-edit-player-btn]')!.textContent).toBe(pt.rosterEditClose);

    // Opening another player's edit panel closes the first one.
    const second = rows()[1]!;
    const secondKey = second.getAttribute('data-roster-entry')!;
    fireEvent.click(second.querySelector('[data-edit-player-btn]')!);
    expect(document.querySelector(`[data-edit-panel="${firstKey}"]`)).toBeNull();
    expect(document.querySelector(`[data-edit-panel="${secondKey}"]`)).not.toBeNull();
    expect(document.querySelectorAll('[data-edit-panel]').length).toBe(1);

    // Clicking Close collapses it again.
    fireEvent.click(second.querySelector('[data-edit-player-btn]')!);
    expect(document.querySelectorAll('[data-edit-panel]').length).toBe(0);
  });

  it('opens the move and substitute sub-forms inside the edit panel', () => {
    startGroupedTournament();
    openRoster();
    const entry = rows()[0]!;
    const key = entry.getAttribute('data-roster-entry')!;
    fireEvent.click(entry.querySelector('[data-edit-player-btn]')!);
    fireEvent.click(entry.querySelector('[data-move-group-btn]')!);
    expect(document.querySelector(`[data-edit-panel="${key}"] [data-move-panel="${key}"]`)).not.toBeNull();
    fireEvent.click(entry.querySelector('[data-sub-btn]')!);
    expect(document.querySelector(`[data-move-panel="${key}"]`)).toBeNull();
    expect(document.querySelector(`[data-edit-panel="${key}"] [data-sub-panel="${key}"]`)).not.toBeNull();
  });

  it('renames a player, updates the roster and standings, and closes the edit panel', () => {
    startMexicanoLive(6);
    openRoster();
    const entry = rows()[0]!;
    const key = entry.getAttribute('data-roster-entry')!;
    const before = savedEngine().players.find((player) => player.id === key)!.name;
    fireEvent.click(entry.querySelector('[data-edit-player-btn]')!);
    const input = document.querySelector(`[data-rename-input="${key}"]`) as HTMLInputElement;
    expect(input.value).toBe(before);
    fireEvent.change(input, { target: { value: '  Saymon Renomeado ' } });
    fireEvent.click(document.querySelector(`[data-rename-save="${key}"]`)!);
    const after = savedEngine();
    expect(after.players.find((player) => player.id === key)!.name).toBe('Saymon Renomeado');
    expect(document.querySelector(`[data-roster-entry="${key}"] .pp-roster-name`)!.textContent).toContain('Saymon Renomeado');
    expect(document.querySelector('[data-edit-panel]')).toBeNull();
    expect(document.body.textContent).toContain('Saymon Renomeado');
    expect(screen.getByText(pt.playerRenamedToast.replace('{old}', before).replace('{name}', 'Saymon Renomeado'))).toBeInTheDocument();
  });

  it('shows inline errors for empty and duplicate names without changing the player', () => {
    startMexicanoLive(6);
    openRoster();
    const [first, second] = rows() as [HTMLElement, HTMLElement];
    const key = first.getAttribute('data-roster-entry')!;
    const otherKey = second.getAttribute('data-roster-entry')!;
    const otherName = savedEngine().players.find((player) => player.id === otherKey)!.name;
    const beforeName = savedEngine().players.find((player) => player.id === key)!.name;
    fireEvent.click(first.querySelector('[data-edit-player-btn]')!);

    fireEvent.change(document.querySelector(`[data-rename-input="${key}"]`)!, { target: { value: '   ' } });
    fireEvent.click(document.querySelector(`[data-rename-save="${key}"]`)!);
    expect(document.querySelector(`[data-rename-error="${key}"]`)!.textContent).toBe(pt.renameEmptyName);

    fireEvent.change(document.querySelector(`[data-rename-input="${key}"]`)!, { target: { value: otherName.toUpperCase() } });
    fireEvent.click(document.querySelector(`[data-rename-save="${key}"]`)!);
    expect(document.querySelector(`[data-rename-error="${key}"]`)!.textContent).toBe(pt.renameDuplicateName);
    expect(savedEngine().players.find((player) => player.id === key)!.name).toBe(beforeName);
    expect(document.querySelector(`[data-edit-panel="${key}"]`)).not.toBeNull();
  });

  it('keeps the live Mexicano catch-up preview on disabled players before opening Edit, and allows renaming them', () => {
    startMexicanoLive(6);
    openRoster();
    const first = rows()[0]!;
    const key = first.getAttribute('data-roster-entry')!;
    fireEvent.click(first.querySelector('[data-edit-player-btn]')!);
    fireEvent.click(first.querySelector('[data-disable-player-btn]')!);

    const absent = document.querySelector(`[data-absent-entry="${key}"]`) as HTMLElement;
    expect(absent).not.toBeNull();
    expect(absent.querySelector(`[data-mexicano-catchup="${key}"]`)).not.toBeNull();
    expect(absent.querySelectorAll('.pp-roster-line .pp-roster-actions button').length).toBe(1);
    expect(absent.querySelector('[data-enable-player-btn]')).toBeNull();
    expect(absent.querySelector('[data-edit-panel]')).toBeNull();

    fireEvent.click(absent.querySelector('[data-edit-player-btn]')!);
    expect(absent.querySelector(`[data-mexicano-catchup="${key}"]`)).not.toBeNull();
    fireEvent.change(absent.querySelector(`[data-rename-input="${key}"]`)!, { target: { value: 'Atrasado Renomeado' } });
    fireEvent.click(absent.querySelector(`[data-rename-save="${key}"]`)!);
    const renamed = savedEngine().players.find((player) => player.id === key)!;
    expect(renamed.name).toBe('Atrasado Renomeado');
    expect(renamed.active).toBe(false);
    const absentAfter = document.querySelector(`[data-absent-entry="${key}"]`) as HTMLElement;
    expect(absentAfter.querySelector('.pp-absent-name')!.textContent).toContain('Atrasado Renomeado');
    expect(absentAfter.querySelector(`[data-mexicano-catchup="${key}"]`)).not.toBeNull();

    fireEvent.click(absentAfter.querySelector('[data-edit-player-btn]')!);
    fireEvent.click(absentAfter.querySelector(`[data-enable-player-btn="${key}"]`)!);
    expect(document.querySelector(`[data-absent-entry="${key}"]`)).toBeNull();
    expect(savedEngine().players.find((player) => player.id === key)!.active).toBe(true);
  });
});
