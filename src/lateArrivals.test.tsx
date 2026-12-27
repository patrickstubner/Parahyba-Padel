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
  const names = Array.from({ length: playerCount }, (_, i) => `Jogador ${i + 1}`);
  addPlayers(names);
  fireEvent.click(screen.getByRole('button', { name: /Preparar torneio/ }));
  fireEvent.click(screen.getByRole('button', { name: /Iniciar torneio/ }));
}

interface SavedEngine {
  matches: Match[];
  players: Player[];
}

function savedEngine(): SavedEngine {
  const saved = JSON.parse(window.localStorage.getItem(SESSION_KEY) ?? '{}') as { tournament?: { engine?: SavedEngine } };
  return saved.tournament!.engine!;
}

function openRoster() {
  fireEvent.click(document.querySelector('[data-roster-toggle]')!);
}

describe('late arrivals organizer UI & live Mexicano catch-up', () => {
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

  it('disables a not-yet-arrived player, shows live Mexicano catch-up BEFORE activating, and re-enables them', () => {
    startMexicanoLive(6);
    openRoster();

    const firstRow = document.querySelector('[data-roster-entry]') as HTMLElement;
    const key = firstRow.getAttribute('data-roster-entry')!;
    fireEvent.click(firstRow.querySelector('[data-edit-player-btn]')!);
    fireEvent.click(firstRow.querySelector('[data-disable-player-btn]')!);

    // Player moves to the "Not yet arrived" subsection and Round 1 is recalculated without them.
    const absentRow = document.querySelector(`[data-absent-entry="${key}"]`) as HTMLElement;
    expect(absentRow).not.toBeNull();
    const afterDisable = savedEngine();
    expect(afterDisable.players.find((p) => p.id === key)!.active).toBe(false);
    expect(afterDisable.matches.every((m) => ![...m.teamA, ...m.teamB].includes(key))).toBe(true);

    // Live Mexicano catch-up box is rendered DIRECTLY on the disabled player row BEFORE clicking Activate!
    const catchUpBox = absentRow.querySelector(`[data-mexicano-catchup="${key}"]`);
    expect(catchUpBox).not.toBeNull();
    expect(catchUpBox!.getAttribute('data-catchup-status')).toBe('already_caught_up');

    // Re-enable the player via "Arrived" button.
    fireEvent.click(absentRow.querySelector('[data-edit-player-btn]')!);
    fireEvent.click(absentRow.querySelector(`[data-enable-player-btn="${key}"]`)!);
    expect(document.querySelector(`[data-absent-entry="${key}"]`)).toBeNull();
    const afterEnable = savedEngine();
    expect(afterEnable.players.find((p) => p.id === key)!.active).toBe(true);
  });

  it('keeps permanently substituted-out injured players out of the Not-yet-arrived list', () => {
    startMexicanoLive(6);
    openRoster();

    const firstRow = document.querySelector('[data-roster-entry]') as HTMLElement;
    const key = firstRow.getAttribute('data-roster-entry')!;
    fireEvent.click(firstRow.querySelector('[data-edit-player-btn]')!);
    fireEvent.click(firstRow.querySelector('[data-sub-btn]')!);
    fireEvent.change(document.querySelector(`[data-sub-name="${key}"]`)!, { target: { value: 'Reserva Maria' } });
    fireEvent.click(document.querySelector(`[data-sub-confirm="${key}"]`)!);

    // Injured player is inactive, but MUST NOT show up in the temporary "Not yet arrived" subsection!
    expect(document.querySelector('[data-absent-section]')).toBeNull();
    expect(document.querySelector(`[data-absent-entry="${key}"]`)).toBeNull();
  });
});
