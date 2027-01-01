import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from '@rstest/core';
import { App } from './App.tsx';
import { COPY } from './i18n.ts';

function addPlayers(names: string[]) {
  for (const name of names) {
    fireEvent.change(screen.getByLabelText(COPY['pt-BR'].playerName), { target: { value: name } });
    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].addPlayer }));
  }
}

function openCarol() {
  const card = screen.getAllByText('Carol c')[0]!.closest('[data-player-card]') as HTMLElement;
  fireEvent.pointerDown(card, { pointerType: 'mouse', button: 0, clientX: 10, clientY: 10 });
  fireEvent.pointerUp(card, { pointerType: 'mouse', button: 0, clientX: 10, clientY: 10 });
  fireEvent.click(card);
  return document.querySelector('[data-move-menu="1"]') as HTMLElement;
}

function cardsNamed(name: string) {
  return [...document.querySelectorAll('[data-player-card]')].filter((card) => (card.textContent ?? '').includes(name)).length;
}

function setup() {
  render(<App />);
  fireEvent.click(screen.getByLabelText('Iniciante ativo'));
  fireEvent.click(screen.getByLabelText('Intermediário ativo'));
  fireEvent.click(screen.getByLabelText('Avançado ativo'));
  addPlayers(['Carol c', 'Ana', 'Bruno', 'Duda', 'Eva', 'Fabio']);
}

describe('multi-group player dialog', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('starts with the current group checked and toggles groups on and off', () => {
    setup();
    const menu = openCarol();
    expect(menu).not.toBeNull();
    const boxes = within(menu).getAllByRole('checkbox');
    expect(boxes.filter((box) => box.getAttribute('aria-checked') === 'true')).toHaveLength(1);
    const other = boxes.find((box) => box.getAttribute('aria-checked') === 'false')!;
    fireEvent.click(other);
    expect(other.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(other);
    expect(other.getAttribute('aria-checked')).toBe('false');
  });

  it('applies several groups and creates one entry per selected group', () => {
    setup();
    const menu = openCarol();
    const boxes = within(menu).getAllByRole('checkbox');
    for (const box of boxes.filter((item) => item.getAttribute('aria-checked') === 'false').slice(0, 2)) {
      fireEvent.click(box);
    }
    fireEvent.click(menu.querySelector('[data-move-menu-apply="1"]') as HTMLElement);
    expect(cardsNamed('Carol c')).toBe(3);
    expect(document.querySelector('[data-move-menu="1"]')).toBeNull();
  });

  it('discards toggles on cancel and on the close button', () => {
    setup();
    let menu = openCarol();
    const before = cardsNamed('Carol c');
    fireEvent.click(within(menu).getAllByRole('checkbox').find((box) => box.getAttribute('aria-checked') === 'false')!);
    fireEvent.click(menu.querySelector('[data-move-menu-cancel="1"]') as HTMLElement);
    expect(cardsNamed('Carol c')).toBe(before);

    menu = openCarol();
    expect(within(menu).getAllByRole('checkbox').filter((box) => box.getAttribute('aria-checked') === 'true')).toHaveLength(1);
    fireEvent.click(within(menu).getAllByRole('checkbox').find((box) => box.getAttribute('aria-checked') === 'false')!);
    fireEvent.click(menu.querySelector('[data-move-menu-close="1"]') as HTMLElement);
    expect(cardsNamed('Carol c')).toBe(before);
  });

  it('refuses to apply an empty selection and keeps the player', () => {
    setup();
    const menu = openCarol();
    for (const box of within(menu).getAllByRole('checkbox').filter((item) => item.getAttribute('aria-checked') === 'true')) {
      fireEvent.click(box);
    }
    fireEvent.click(menu.querySelector('[data-move-menu-apply="1"]') as HTMLElement);
    expect(menu.querySelector('[data-group-selection-hint="none"]')).not.toBeNull();
    expect(cardsNamed('Carol c')).toBe(1);
  });
});
