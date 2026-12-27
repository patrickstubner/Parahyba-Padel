import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, rs } from '@rstest/core';
import { App } from './App.tsx';
import { LateScoreConfirmDialog } from './ui/LateScoreConfirmDialog.tsx';
import { COPY } from './i18n.ts';
import { isAfterTournamentDate, localIsoDate } from './lib/tournamentDate.ts';

describe('isAfterTournamentDate', () => {
  it('is false before and on the tournament day and true from the next day', () => {
    expect(isAfterTournamentDate('2026-12-26', new Date(2026, 11, 25, 23, 59))).toBe(false);
    expect(isAfterTournamentDate('2026-12-26', new Date(2026, 11, 26, 0, 0))).toBe(false);
    expect(isAfterTournamentDate('2026-12-26', new Date(2026, 11, 26, 23, 59))).toBe(false);
    expect(isAfterTournamentDate('2026-12-26', new Date(2026, 11, 27, 0, 0))).toBe(true);
    expect(isAfterTournamentDate('2026-12-31', new Date(2027, 0, 1, 8, 0))).toBe(true);
  });

  it('returns false for empty or invalid tournament dates', () => {
    const later = new Date(2030, 0, 1);
    for (const value of ['', '   ', 'tomorrow', '2026-13-01', '2026-02-30', '26.12.2026', '2026-12-26T10:00:00Z']) {
      expect(isAfterTournamentDate(value, later)).toBe(false);
    }
  });

  it('formats the local calendar date', () => {
    expect(localIsoDate(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05');
  });
});

function addPlayers(names: string[]) {
  for (const name of names) {
    fireEvent.change(screen.getByLabelText(COPY['pt-BR'].playerName), { target: { value: name } });
    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].addPlayer }));
  }
}

// These tests exercise score entry with the previous default scoring (Games, total 6).
function applyTotalSixScoring() {
  fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].totalMode }));
  fireEvent.change(screen.getByLabelText(COPY['pt-BR'].targetValue), { target: { value: '6' } });
}

function startLiveTournament() {
  render(<App />);
  applyTotalSixScoring();
  addPlayers(['Lucas M.', 'Rafael S.', 'Camila R.', 'Bruno T.', 'Mariana L.', 'Diego P.', 'Fernanda C.', 'Thiago A.']);
  fireEvent.click(screen.getByRole('button', { name: 'Preparar torneio (rodada 1)' }));
  fireEvent.click(screen.getByRole('button', { name: /Iniciar torneio/ }));
}

function firstMatch(): HTMLElement {
  return document.querySelector('[data-match]') as HTMLElement;
}

function scoreA(): string {
  return within(firstMatch()).getByRole('button', { name: 'Placar da dupla A' }).textContent ?? '';
}

/** Changes team A's score to 1 through the score picker (mouse press opens it immediately). */
function plusA() {
  const field = within(firstMatch()).getByRole('button', { name: 'Placar da dupla A' });
  fireEvent.pointerDown(field, { pointerType: 'mouse', pointerId: 1, button: 0, clientX: 40, clientY: 40 });
  const picker = screen.getByRole('listbox', { name: 'Escolher placar' });
  fireEvent.click(within(picker).getByRole('option', { name: '1' }));
}

function confirmDialog(): HTMLElement | null {
  return document.querySelector('[data-late-score-confirm="1"]');
}

describe('score change confirmation after the tournament day', () => {
  beforeEach(() => {
    window.localStorage.clear();
    rs.useFakeTimers();
    rs.setSystemTime(new Date(2026, 11, 26, 15, 0));
  });

  afterEach(() => {
    rs.useRealTimers();
  });

  it('does not ask for confirmation on the tournament day', () => {
    startLiveTournament();
    plusA();
    expect(confirmDialog()).toBeNull();
    expect(scoreA()).not.toBe('0');
  });

  it('does not ask for confirmation before the tournament day', () => {
    startLiveTournament();
    rs.setSystemTime(new Date(2026, 11, 20, 9, 0));
    plusA();
    expect(confirmDialog()).toBeNull();
    expect(scoreA()).not.toBe('0');
  });

  it('asks after the tournament day and keeps the score when cancelled', () => {
    startLiveTournament();
    rs.setSystemTime(new Date(2026, 11, 27, 0, 5));
    plusA();
    const dialog = confirmDialog();
    expect(dialog).not.toBeNull();
    expect(within(dialog as HTMLElement).getByText('Alterar resultado após o dia do torneio?')).toBeInTheDocument();
    expect(scoreA()).toBe('0');
    fireEvent.click(within(dialog as HTMLElement).getByRole('button', { name: 'Cancelar' }));
    expect(confirmDialog()).toBeNull();
    expect(scoreA()).toBe('0');
  });

  it('asks after the tournament day and applies the score when confirmed', () => {
    startLiveTournament();
    rs.setSystemTime(new Date(2026, 11, 28, 12, 0));
    plusA();
    const dialog = confirmDialog();
    expect(dialog).not.toBeNull();
    fireEvent.click(within(dialog as HTMLElement).getByRole('button', { name: 'Sim, alterar' }));
    expect(confirmDialog()).toBeNull();
    expect(scoreA()).not.toBe('0');
  });

  it('asks after the tournament day when a score is picked in the score picker', () => {
    startLiveTournament();
    rs.setSystemTime(new Date(2026, 11, 27, 10, 0));
    const field = within(firstMatch()).getByRole('button', { name: 'Placar da dupla A' });
    fireEvent.pointerDown(field, { pointerType: 'mouse', pointerId: 1, button: 0, clientX: 40, clientY: 40 });
    const picker = screen.getByRole('listbox', { name: 'Escolher placar' });
    fireEvent.click(within(picker).getByRole('option', { name: '4' }));
    expect(confirmDialog()).not.toBeNull();
    expect(scoreA()).toBe('0');
    fireEvent.click(screen.getByRole('button', { name: 'Sim, alterar' }));
    expect(scoreA()).toBe('4');
  });
});

describe('late score confirmation dialog focus trap', () => {
  it('keeps Tab and Shift+Tab focus on the two dialog buttons', () => {
    const outside = document.createElement('button');
    outside.textContent = 'Outside';
    document.body.appendChild(outside);
    const { unmount } = render(
      <LateScoreConfirmDialog copy={COPY['pt-BR']} onConfirm={() => undefined} onCancel={() => undefined} />,
    );
    const cancel = screen.getByRole('button', { name: 'Cancelar' });
    const confirm = screen.getByRole('button', { name: 'Sim, alterar' });
    expect(cancel).toHaveFocus();

    fireEvent.keyDown(cancel, { key: 'Tab' });
    expect(confirm).toHaveFocus();

    fireEvent.keyDown(confirm, { key: 'Tab' });
    expect(cancel).toHaveFocus();

    fireEvent.keyDown(cancel, { key: 'Tab', shiftKey: true });
    expect(confirm).toHaveFocus();

    fireEvent.keyDown(confirm, { key: 'Tab', shiftKey: true });
    expect(cancel).toHaveFocus();

    outside.focus();
    fireEvent.keyDown(outside, { key: 'Tab' });
    expect(cancel).toHaveFocus();

    unmount();
    outside.remove();
  });
});
