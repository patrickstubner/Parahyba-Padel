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

function startLiveTournament() {
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: pt.totalMode }));
  fireEvent.change(screen.getByLabelText(pt.targetValue), { target: { value: '6' } });
  addPlayers(['Lucas M.', 'Rafael S.', 'Camila R.', 'Bruno T.', 'Mariana L.', 'Diego P.', 'Fernanda C.', 'Thiago A.']);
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

function ids(match: Match): string[] {
  return [...match.teamA, ...match.teamB];
}

describe('injury substitution organizer flow', () => {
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

  it('shows the players section without groups and substitutes a walk-in player', () => {
    startLiveTournament();
    expect(document.querySelector('[data-roster="1"]')).not.toBeNull();
    openRoster();
    expect(document.querySelector('[data-move-group-btn]')).toBeNull();
    const entry = document.querySelector('[data-roster-entry]') as HTMLElement;
    const key = entry.getAttribute('data-roster-entry')!;
    const before = savedEngine();
    const injured = before.players.find((p) => p.id === key)!;
    fireEvent.click(entry.querySelector('[data-edit-player-btn]')!);
    fireEvent.click(entry.querySelector('[data-sub-btn]')!);
    const confirm = document.querySelector('[data-sub-confirm="' + key + '"]') as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    fireEvent.change(document.querySelector('[data-sub-name="' + key + '"]')!, { target: { value: 'Novo Jogador' } });
    expect(confirm.disabled).toBe(false);
    fireEvent.click(confirm);
    const after = savedEngine();
    const sub = after.players.find((p) => p.name === 'Novo Jogador')!;
    expect(sub).toBeDefined();
    expect(sub.active).toBe(true);
    expect(after.players.find((p) => p.id === injured.id)!.active).toBe(false);
    const current = after.matches.filter((m) => (m.scoreA ?? 0) === 0 && (m.scoreB ?? 0) === 0);
    expect(current.some((m) => ids(m).includes(injured.id))).toBe(false);
    expect(current.some((m) => ids(m).includes(sub.id))).toBe(true);
    expect(document.querySelector('[data-sub-note="' + sub.id + '"]')?.textContent).toContain(injured.name);
    expect(document.querySelector('[data-sub-status]')).not.toBeNull();
  });

  it('cancels the substitution panel without changing players', () => {
    startLiveTournament();
    openRoster();
    const entry = document.querySelector('[data-roster-entry]') as HTMLElement;
    const key = entry.getAttribute('data-roster-entry')!;
    const before = JSON.stringify(savedEngine().players);
    fireEvent.click(entry.querySelector('[data-edit-player-btn]')!);
    fireEvent.click(entry.querySelector('[data-sub-btn]')!);
    expect(document.querySelector('[data-sub-panel="' + key + '"]')).not.toBeNull();
    fireEvent.click(document.querySelector('[data-sub-cancel="' + key + '"]')!);
    expect(document.querySelector('[data-sub-panel="' + key + '"]')).toBeNull();
    expect(JSON.stringify(savedEngine().players)).toBe(before);
  });

  it('substitutes an inactive player chosen from the eliminated/inactive list', () => {
    startGroupedTournament();
    openRoster();
    const saved = JSON.parse(window.localStorage.getItem(SESSION_KEY) ?? '{}') as { tournament: { engine: SavedEngine } };
    saved.tournament.engine.players.push({ id: 'inactive1', name: 'Inativo X', groupId: saved.tournament.engine.groups[1]!.id, active: false, joinedFromRound: 1 });
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(saved));
    // Reload the app from storage.
    render(<App />);
    const toggles = document.querySelectorAll('[data-roster-toggle]');
    const toggle = toggles[toggles.length - 1]!;
    if (toggle.getAttribute('aria-expanded') !== 'true') fireEvent.click(toggle);
    const entries = [...document.querySelectorAll('[data-roster-entry]')] as HTMLElement[];
    const entry = entries[entries.length - 1]!;
    const key = entry.getAttribute('data-roster-entry')!;
    fireEvent.click(entry.querySelector('[data-edit-player-btn]')!);
    fireEvent.click(entry.querySelector('[data-sub-btn]')!);
    fireEvent.click(document.querySelector('[data-sub-panel="' + key + '"] [data-sub-source="eliminated"]')!);
    const select = document.querySelector('[data-sub-candidate="' + key + '"]') as HTMLSelectElement;
    expect(select).not.toBeNull();
    const option = [...select.options].find((o) => o.textContent?.includes('Inativo X'))!;
    expect(option).toBeDefined();
    fireEvent.change(select, { target: { value: option.value } });
    expect(document.querySelector('[data-sub-overlap="' + key + '"]')).toBeNull();
    fireEvent.click(document.querySelector('[data-sub-confirm="' + key + '"]')!);
    const after = savedEngine();
    const sub = after.players.find((p) => p.name === 'Inativo X' && p.active)!;
    expect(sub).toBeDefined();
    expect(sub.id).not.toBe('inactive1');
    expect(after.players.find((p) => p.id === 'inactive1')!.active).toBe(false);
  });

  it('warns and blocks when an active player from another team still has an unfinished match', () => {
    startGroupedTournament();
    openRoster();
    const engine = savedEngine();
    expect(engine.groups.length).toBeGreaterThanOrEqual(2);
    const entry = document.querySelector('[data-roster-entry]') as HTMLElement;
    const key = entry.getAttribute('data-roster-entry')!;
    fireEvent.click(entry.querySelector('[data-edit-player-btn]')!);
    expect(entry.querySelector('[data-move-group-btn]')).not.toBeNull();
    fireEvent.click(entry.querySelector('[data-sub-btn]')!);
    fireEvent.click(document.querySelector('[data-sub-panel="' + key + '"] [data-sub-source="other_team"]')!);
    const select = document.querySelector('[data-sub-candidate="' + key + '"]') as HTMLSelectElement | null;
    if (!select) {
      // Team Americano conflict-free candidates may be empty only if none exist; demo template has several.
      throw new Error('no other-team candidates: ' + (document.querySelector('[data-sub-panel="' + key + '"]')?.textContent ?? ''));
    }
    // Every active candidate still has an unfinished match, so the substitution is blocked:
    // the same person would otherwise be on two courts at the same time.
    const options = [...select.options].filter((o) => o.value);
    expect(options.length).toBeGreaterThan(0);
    for (const option of options) {
      fireEvent.change(select, { target: { value: option.value } });
      expect(document.querySelector('[data-sub-overlap="' + key + '"]')?.textContent).toContain(pt.substituteOverlapWarning);
      fireEvent.click(document.querySelector('[data-sub-confirm="' + key + '"]')!);
      const error = document.querySelector('[data-sub-error="' + key + '"]')?.textContent ?? '';
      expect(error === pt.substitutionConflict || error.includes('ainda está jogando')).toBe(true);
    }
    const after = savedEngine();
    expect(after.players.some((p) => p.id.startsWith('sub-') && p.active)).toBe(false);
  });
});
