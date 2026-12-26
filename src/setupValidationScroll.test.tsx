import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, rs } from '@rstest/core';
import { App } from './App.tsx';
import { COPY } from './i18n.ts';

const pt = COPY['pt-BR'];

type ScrollSpy = ReturnType<typeof rs.fn>;
let scrollSpy: ScrollSpy;
const originalScroll = (HTMLElement.prototype as { scrollIntoView?: unknown }).scrollIntoView;

function targetInput(): HTMLInputElement {
  return screen.getByLabelText(pt.targetValue) as HTMLInputElement;
}

function prepareButton(): HTMLButtonElement {
  return document.querySelector('[data-prepare-btn="1"]') as HTMLButtonElement;
}

function playerInput(): HTMLInputElement {
  return document.querySelector('[data-player-name-input="1"]') as HTMLInputElement;
}

function addPlayers(names: string[]) {
  for (const name of names) {
    fireEvent.change(screen.getByLabelText(pt.playerName), { target: { value: name } });
    fireEvent.click(screen.getByRole('button', { name: pt.addPlayer }));
  }
}

function scrolledElements(): HTMLElement[] {
  return scrollSpy.mock.contexts as HTMLElement[];
}

function started(): boolean {
  return screen.queryByText(/PRIMEIROS JOGOS|JOGOS ATUAIS/) !== null;
}

function openNewTournamentSetup() {
  fireEvent.click(screen.getByRole('button', { name: 'Abrir menu' }));
  fireEvent.click(screen.getByRole('button', { name: /Criar novo torneio/ }));
}

describe('setup validation scroll and conflict notices', () => {
  beforeEach(() => {
    window.localStorage.clear();
    scrollSpy = rs.fn();
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, writable: true, value: scrollSpy });
  });

  afterEach(() => {
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, writable: true, value: originalScroll });
  });

  it('keeps the prepare button clickable and guides to an empty scoring target', () => {
    render(<App />);
    addPlayers(['Lucas M.', 'Rafael S.', 'Camila R.', 'Bruno T.']);
    fireEvent.change(targetInput(), { target: { value: '' } });
    expect(prepareButton().disabled).toBe(false);
    fireEvent.click(prepareButton());
    expect(started()).toBe(false);
    expect(screen.getByText(pt.targetRequired)).toBeInTheDocument();
    expect(targetInput()).toHaveAttribute('aria-invalid', 'true');
    expect(document.querySelector('[data-setup-summary="1"]')?.textContent).toBe(pt.setupFixHint + pt.targetRequired);
    expect(scrolledElements()).toContain(targetInput());
    expect(scrollSpy).toHaveBeenCalledWith({ behavior: 'smooth', block: 'center' });
    expect(document.activeElement).toBe(targetInput());
  });

  it('scrolls to the player input when fewer than 4 players are registered', () => {
    render(<App />);
    addPlayers(['Lucas M.', 'Rafael S.']);
    fireEvent.click(prepareButton());
    expect(started()).toBe(false);
    const message = pt.startNeedFour + '2.';
    expect(document.querySelector('[data-players-required="1"]')?.textContent).toBe(message);
    expect(playerInput()).toHaveAttribute('aria-invalid', 'true');
    expect(scrolledElements()).toContain(playerInput());
    expect(document.activeElement).toBe(playerInput());
    addPlayers(['Camila R.', 'Bruno T.']);
    expect(document.querySelector('[data-players-required="1"]')).toBeNull();
    fireEvent.click(prepareButton());
    expect(started()).toBe(true);
  });

  it('scrolls to the first invalid field in document order (target before players)', () => {
    render(<App />);
    fireEvent.change(targetInput(), { target: { value: '0' } });
    fireEvent.click(prepareButton());
    expect(scrolledElements()[0]).toBe(targetInput());
    expect(document.activeElement).toBe(targetInput());
  });

  it('blocks Super 8 with a player count other than 8 and points to the players', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: pt.mexicanoDynamic }));
    fireEvent.click(screen.getByRole('button', { name: pt.algoSuper8 }));
    addPlayers(['A1', 'A2', 'A3', 'A4', 'A5', 'A6']);
    expect(prepareButton().disabled).toBe(false);
    fireEvent.click(prepareButton());
    expect(started()).toBe(false);
    expect(document.querySelector('[data-players-required="1"]')?.textContent).toBe(pt.super8NeedEight);
    expect(scrolledElements().some((element) => element === playerInput() || element.matches('[data-player-board="1"]'))).toBe(true);
  });

  it('blocks an invalid livestream link and focuses that court field', () => {
    render(<App />);
    addPlayers(['Lucas M.', 'Rafael S.', 'Camila R.', 'Bruno T.']);
    const stream = document.querySelector('[data-livestream-input="1"]') as HTMLInputElement;
    fireEvent.change(stream, { target: { value: 'http://example.com/live' } });
    fireEvent.click(prepareButton());
    expect(started()).toBe(false);
    expect(scrolledElements()).toContain(stream);
    expect(document.activeElement).toBe(stream);
  });

  it('shows the existing-tournament confirmation next to the prepare button and scrolls it into view', () => {
    render(<App />);
    addPlayers(['Lucas M.', 'Rafael S.', 'Camila R.', 'Bruno T.']);
    fireEvent.click(prepareButton());
    expect(started()).toBe(true);
    openNewTournamentSetup();
    fireEvent.click(prepareButton());
    const panel = document.querySelector('[data-overwrite-confirm="1"]') as HTMLElement;
    expect(panel).not.toBeNull();
    expect(panel.textContent).toContain(pt.overwriteWarning);
    // Rendered inside the setup card, directly above the prepare button.
    expect(panel.closest('.pp-card')).toBe(prepareButton().closest('.pp-card'));
    expect(panel.compareDocumentPosition(prepareButton()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(scrolledElements()).toContain(panel);
    expect(document.activeElement).toBe(panel);

    // Clearing the scoring target while the confirmation is open blocks replacing with a stale value.
    scrollSpy.mockClear();
    fireEvent.change(targetInput(), { target: { value: '' } });
    fireEvent.click(document.querySelector('[data-overwrite-confirm-btn="1"]') as HTMLElement);
    expect(started()).toBe(false);
    expect(document.querySelector('[data-overwrite-confirm="1"]')).not.toBeNull();
    expect(scrolledElements()).toContain(targetInput());
    expect(document.activeElement).toBe(targetInput());

    fireEvent.change(targetInput(), { target: { value: '4' } });
    fireEvent.click(document.querySelector('[data-overwrite-confirm-btn="1"]') as HTMLElement);
    expect(started()).toBe(true);
    expect(document.querySelector('[data-overwrite-confirm="1"]')).toBeNull();
  });

  it('scrolls the group merge dialog into view and blocks merging while the target is empty', () => {
    render(<App />);
    fireEvent.change(screen.getByLabelText(pt.chooseTemplate), { target: { value: 'tpl-demo-2plus1' } });
    const board = document.querySelector('[data-player-board="1"]') as HTMLElement;
    for (const name of ['Ana P.', 'João V.']) {
      const remove = Array.from(board.querySelectorAll<HTMLButtonElement>('[data-remove-player="1"]')).find(
        (button) => button.getAttribute('aria-label') === name,
      );
      fireEvent.click(remove as HTMLElement);
    }
    fireEvent.click(prepareButton());
    const anchor = document.querySelector('[data-merge-anchor="1"]') as HTMLElement;
    expect(anchor).not.toBeNull();
    expect(scrolledElements()).toContain(anchor);

    scrollSpy.mockClear();
    fireEvent.change(targetInput(), { target: { value: '' } });
    fireEvent.click(document.querySelector('[data-merge-without="1"]') as HTMLElement);
    expect(started()).toBe(false);
    expect(document.querySelector('[data-merge-anchor="1"]')).not.toBeNull();
    expect(scrolledElements()).toContain(targetInput());
    expect(document.activeElement).toBe(targetInput());

    fireEvent.change(targetInput(), { target: { value: '6' } });
    fireEvent.click(document.querySelector('[data-merge-without="1"]') as HTMLElement);
    expect(started()).toBe(true);
  });

  it('uses Swiss ss in the German summary hint', () => {
    expect(COPY.de.setupFixHint).not.toContain('\u00df');
    expect(COPY.de.setupFixHint.length).toBeGreaterThan(0);
    expect(pt.setupFixHint.length).toBeGreaterThan(0);
  });
});
