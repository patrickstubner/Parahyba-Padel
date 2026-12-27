import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, rs } from '@rstest/core';
import { App } from './App.tsx';
import { COPY } from './i18n.ts';
import { SESSION_KEY } from './state/storage.ts';
import { moveItemById, reorderGroup } from './state/draftOps.ts';
import { emptyDraft } from './state/templates.ts';
import { buildTournamentSnapshot } from './lib/tournamentApi.ts';

const pt = COPY['pt-BR'];

interface Engine {
  groups: Array<{ id: string; name: string }>;
}

function readSession(): { draft: { groups: Array<{ id: string; name: string }> }; tournament: { engine: Engine; slug?: string; id: string } | null } {
  return JSON.parse(window.localStorage.getItem(SESSION_KEY) ?? '{}');
}

function addPlayers(count: number) {
  for (let index = 0; index < count; index += 1) {
    fireEvent.change(screen.getByLabelText(pt.playerName), { target: { value: 'Jogador ' + (index + 1) } });
    fireEvent.click(screen.getByRole('button', { name: pt.addPlayer }));
  }
}

function setupGroupNames(): string[] {
  return [...document.querySelectorAll('.pp-group-row .pp-input')].map((input) => (input as HTMLInputElement).value);
}

function rosterGroupNames(): string[] {
  return [...document.querySelectorAll('[data-roster-group] .pp-roster-group-name')].map((node) => node.textContent ?? '');
}

function standingsPillNames(): string[] {
  const pills = document.querySelector('[data-group-pills="1"]') as HTMLElement;
  return [...pills.querySelectorAll('button')].map((button) => button.textContent ?? '');
}

describe('manual group reordering', () => {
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

  it('moves list items up and down without mutating the input', () => {
    const items = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
    expect(moveItemById(items, 'b', -1).map((item) => item.id)).toEqual(['b', 'a', 'c']);
    expect(moveItemById(items, 'b', 1).map((item) => item.id)).toEqual(['a', 'c', 'b']);
    expect(moveItemById(items, 'a', -1).map((item) => item.id)).toEqual(['a', 'b', 'c']);
    expect(moveItemById(items, 'c', 1).map((item) => item.id)).toEqual(['a', 'b', 'c']);
    expect(moveItemById(items, 'zz', 1).map((item) => item.id)).toEqual(['a', 'b', 'c']);
    expect(items.map((item) => item.id)).toEqual(['a', 'b', 'c']);

    const draft = {
      ...emptyDraft('2026-12-27'),
      groups: [
        { id: 'g1', name: 'A', active: true },
        { id: 'g2', name: 'B', active: true },
      ],
    };
    expect(reorderGroup(draft, 'g2', -1).groups.map((group) => group.id)).toEqual(['g2', 'g1']);
    expect(reorderGroup(draft, 'missing', 1)).toBe(draft);
    expect(draft.groups.map((group) => group.id)).toEqual(['g1', 'g2']);
  });

  it('reorders groups in setup and carries the new order into the started tournament and its snapshot', () => {
    render(<App />);
    fireEvent.change(screen.getByLabelText('Escolher modelo'), { target: { value: 'tpl-ame-3g' } });
    addPlayers(12);
    const before = setupGroupNames();
    expect(before).toHaveLength(3);

    const upButtons = [...document.querySelectorAll('[data-group-move-up]')] as HTMLButtonElement[];
    const downButtons = [...document.querySelectorAll('[data-group-move-down]')] as HTMLButtonElement[];
    expect(upButtons).toHaveLength(3);
    expect(upButtons[0]!.disabled).toBe(true);
    expect(downButtons[2]!.disabled).toBe(true);
    expect(upButtons[1]!.disabled).toBe(false);
    expect(upButtons[1]!.getAttribute('aria-label')).toBe(pt.moveGroupUp.replace('{name}', before[1]!));

    fireEvent.click(upButtons[2]!);
    const expected = [before[0]!, before[2]!, before[1]!];
    expect(setupGroupNames()).toEqual(expected);
    expect(readSession().draft.groups.map((group) => group.name)).toEqual(expected);

    fireEvent.click(screen.getByRole('button', { name: pt.prepareTournament }));
    fireEvent.click(screen.getByRole('button', { name: /Iniciar torneio/ }));
    const saved = readSession();
    expect(saved.tournament!.engine.groups.map((group) => group.name)).toEqual(expected);
    const snapshot = buildTournamentSnapshot(saved.tournament as never);
    expect(snapshot.groups.map((group) => group.name)).toEqual(expected);
    expect(standingsPillNames()).toEqual([pt.allFilter, ...expected]);
  });

  it('reorders groups in the live organizer roster and updates standings and past rounds order', () => {
    const view = render(<App />);
    fireEvent.change(screen.getByLabelText('Escolher modelo'), { target: { value: 'tpl-ame-3g' } });
    addPlayers(12);
    fireEvent.click(screen.getByRole('button', { name: pt.prepareTournament }));
    fireEvent.click(screen.getByRole('button', { name: /Iniciar torneio/ }));
    view.unmount();
    render(<App />);

    const before = readSession().tournament!.engine.groups.map((group) => group.name);
    fireEvent.click(document.querySelector('[data-roster-toggle]')!);
    expect(rosterGroupNames()).toEqual(before);
    const ids = readSession().tournament!.engine.groups.map((group) => group.id);
    const firstUp = document.querySelector(`[data-group-move-up="${ids[0]}"]`) as HTMLButtonElement;
    const lastDown = document.querySelector(`[data-group-move-down="${ids[2]}"]`) as HTMLButtonElement;
    expect(firstUp.disabled).toBe(true);
    expect(lastDown.disabled).toBe(true);

    fireEvent.click(document.querySelector(`[data-group-move-down="${ids[0]}"]`)!);
    const expected = [before[1]!, before[0]!, before[2]!];
    expect(readSession().tournament!.engine.groups.map((group) => group.name)).toEqual(expected);
    expect(rosterGroupNames()).toEqual(expected);
    expect(standingsPillNames()).toEqual([pt.allFilter, ...expected]);
    const snapshot = buildTournamentSnapshot(readSession().tournament as never);
    expect(snapshot.groups.map((group) => group.name)).toEqual(expected);

    fireEvent.click(document.querySelector(`[data-group-move-up="${ids[0]}"]`)!);
    expect(readSession().tournament!.engine.groups.map((group) => group.name)).toEqual(before);
  });

  it('keeps past rounds and TV mode in the new order after a live group reorder', () => {
    const view = render(<App />);
    fireEvent.change(screen.getByLabelText('Escolher modelo'), { target: { value: 'tpl-ame-3g' } });
    addPlayers(12);
    fireEvent.click(screen.getByRole('button', { name: pt.prepareTournament }));
    fireEvent.click(screen.getByRole('button', { name: /Iniciar torneio/ }));
    view.unmount();
    render(<App />);

    // Finish round 1 in every group so past rounds have one section per group.
    for (const match of [...document.querySelectorAll('[data-live-matches="1"] [data-match]')] as HTMLElement[]) {
      const field = [...match.querySelectorAll('button')].find((button) => button.getAttribute('aria-label') === 'Placar da dupla A');
      if (!field) continue;
      fireEvent.pointerDown(field, { pointerType: 'mouse', pointerId: 1, button: 0, clientX: 40, clientY: 40 });
      const picker = screen.getByRole('listbox', { name: 'Escolher placar' });
      fireEvent.click(within(picker).getByRole('option', { name: '6' }));
    }
    for (const button of screen.getAllByRole('button', { name: new RegExp('^' + pt.groupNextRound + ' \\(') })) {
      fireEvent.click(button);
    }

    const before = readSession().tournament!.engine.groups.map((group) => group.name);
    const ids = readSession().tournament!.engine.groups.map((group) => group.id);
    fireEvent.click(document.querySelector('[data-roster-toggle]')!);
    fireEvent.click(document.querySelector(`[data-group-move-down="${ids[0]}"]`)!);
    const expected = [before[1]!, before[0]!, before[2]!];
    expect(readSession().tournament!.engine.groups.map((group) => group.name)).toEqual(expected);

    // Past rounds: group pills and group sections follow the reordered groups.
    fireEvent.click(screen.getByRole('button', { name: new RegExp(pt.pastRounds) }));
    const pastPills = document.querySelector('[data-past-group-pills]') as HTMLElement;
    expect(pastPills).not.toBeNull();
    expect([...pastPills.querySelectorAll('button')].map((button) => button.textContent)).toEqual([pt.allFilter, ...expected]);
    expect([...document.querySelectorAll('[data-past-group-heading]')].map((heading) => heading.textContent)).toEqual(expected);

    // TV mode: group pills and the per-group standings tables follow the reordered groups.
    fireEvent.click(document.querySelector('[data-tournament-tv="1"]') as HTMLElement);
    const tv = document.querySelector('[data-tv-mode="1"]') as HTMLElement;
    expect(tv).not.toBeNull();
    expect([...tv.querySelectorAll('[data-tv-group-pills="1"] button.pp-pill')].map((button) => button.textContent ?? '')).toEqual([pt.allGroups, ...expected]);
    expect([...tv.querySelectorAll('[data-tv-standings-group-name]')].map((name) => name.textContent)).toEqual(expected);
    const expectedIds = [ids[1]!, ids[0]!, ids[2]!];
    expect([...tv.querySelectorAll('[data-tv-standings-group]')].map((table) => table.getAttribute('data-tv-standings-group'))).toEqual(expectedIds);
  });
});
