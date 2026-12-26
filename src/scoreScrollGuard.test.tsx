import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, rs } from '@rstest/core';
import { App } from './App.tsx';
import { COPY } from './i18n.ts';

function addPlayers(names: string[]) {
  for (const name of names) {
    fireEvent.change(screen.getByLabelText(COPY['pt-BR'].playerName), { target: { value: name } });
    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].addPlayer }));
  }
}

function startLiveTournament() {
  render(<App />);
  addPlayers(['Lucas M.', 'Rafael S.', 'Camila R.', 'Bruno T.', 'Mariana L.', 'Diego P.', 'Fernanda C.', 'Thiago A.']);
  fireEvent.click(screen.getByRole('button', { name: 'Preparar torneio (rodada 1)' }));
  fireEvent.click(screen.getByRole('button', { name: /Iniciar torneio/ }));
}

function scoreField(team: 'A' | 'B' = 'A', index = 0): HTMLElement {
  const matches = document.querySelectorAll('[data-match]');
  return within(matches[index] as HTMLElement).getByRole('button', { name: 'Placar da dupla ' + team });
}

function picker(): HTMLElement | null {
  return screen.queryByRole('listbox', { name: 'Escolher placar' });
}

function touch(target: Element | Window, type: 'pointerDown' | 'pointerMove' | 'pointerUp' | 'pointerCancel', x: number, y: number) {
  fireEvent[type](target, { pointerType: 'touch', pointerId: 7, isPrimary: true, button: 0, clientX: x, clientY: y });
}

function advance(ms: number) {
  act(() => {
    rs.advanceTimersByTime(ms);
  });
}

describe('mobile score scroll guard', () => {
  beforeEach(() => {
    window.localStorage.clear();
    rs.useFakeTimers();
  });

  afterEach(() => {
    rs.useRealTimers();
  });

  it('does not open the picker when a touch on a score field turns into a scroll', () => {
    startLiveTournament();
    const field = scoreField();
    touch(field, 'pointerDown', 100, 300);
    touch(window, 'pointerMove', 102, 312);
    touch(window, 'pointerUp', 102, 330);
    advance(1000);
    expect(picker()).toBeNull();
    expect(field).toHaveTextContent('0');
  });

  it('does not open the picker when the page scrolls while the finger rests on a score field', () => {
    startLiveTournament();
    const field = scoreField();
    touch(field, 'pointerDown', 100, 300);
    fireEvent.scroll(window);
    advance(1000);
    expect(picker()).toBeNull();
  });

  it('does not open the picker when the browser cancels the touch for scrolling', () => {
    startLiveTournament();
    const field = scoreField();
    touch(field, 'pointerDown', 100, 300);
    touch(field, 'pointerCancel', 100, 300);
    advance(1000);
    expect(picker()).toBeNull();
  });

  it('does not open the picker when the finger lifts after 200ms', () => {
    startLiveTournament();
    const field = scoreField();
    touch(field, 'pointerDown', 100, 300);
    advance(200);
    touch(window, 'pointerUp', 100, 300);
    fireEvent.click(field, { detail: 1 });
    advance(1000);
    expect(picker()).toBeNull();
  });

  it('opens the picker after a still touch hold of 500ms and ignores the trailing click', () => {
    startLiveTournament();
    const field = scoreField();
    touch(field, 'pointerDown', 100, 300);
    expect(field.className).toContain('is-holding');
    advance(499);
    expect(picker()).toBeNull();
    advance(1);
    expect(picker()).not.toBeNull();
    touch(window, 'pointerUp', 100, 300);
    // Synthetic click after the finger lifts, landing on the picker under the finger.
    const option = within(picker() as HTMLElement).getByRole('option', { name: '3' });
    fireEvent.click(option, { detail: 1 });
    expect(picker()).not.toBeNull();
    expect(field).toHaveTextContent('0');
    // A deliberate later tap on a picker value still commits.
    fireEvent.pointerDown(option, { pointerType: 'touch', pointerId: 8, clientX: 100, clientY: 300 });
    fireEvent.click(option, { detail: 1 });
    expect(picker()).toBeNull();
    expect(field).toHaveTextContent('3');
  });

  it('keeps small finger jitter within 8px during the hold', () => {
    startLiveTournament();
    const field = scoreField();
    touch(field, 'pointerDown', 100, 300);
    touch(window, 'pointerMove', 106, 307);
    advance(500);
    expect(picker()).not.toBeNull();
  });

  it('opens the picker immediately on mouse press', () => {
    startLiveTournament();
    const field = scoreField('B');
    fireEvent.pointerDown(field, { pointerType: 'mouse', pointerId: 1, button: 0, clientX: 40, clientY: 40 });
    expect(picker()).not.toBeNull();
  });

  it('opens the picker immediately on pen press', () => {
    startLiveTournament();
    const field = scoreField();
    fireEvent.pointerDown(field, { pointerType: 'pen', pointerId: 2, button: 0, clientX: 40, clientY: 40 });
    expect(picker()).not.toBeNull();
  });

  it('opens the picker with keyboard Enter and Space', () => {
    startLiveTournament();
    const field = scoreField();
    field.focus();
    fireEvent.keyDown(field, { key: 'Enter' });
    fireEvent.keyUp(field, { key: 'Enter' });
    fireEvent.click(field, { detail: 0 });
    expect(picker()).not.toBeNull();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(picker()).toBeNull();
    fireEvent.keyDown(field, { key: ' ' });
    fireEvent.keyUp(field, { key: ' ' });
    fireEvent.click(field, { detail: 0 });
    expect(picker()).not.toBeNull();
  });
});
