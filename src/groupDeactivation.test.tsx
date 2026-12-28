import { fireEvent, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, rs } from '@rstest/core';
import { App } from './App.tsx';
import { COPY } from './i18n.ts';
import { SESSION_KEY } from './state/storage.ts';
import { deactivateGroupWithReassignment } from './state/draftOps.ts';
import { emptyDraft, type SetupDraft } from './state/templates.ts';

const pt = COPY['pt-BR'];

interface SavedDraft {
  groups: Array<{ id: string; name: string; active: boolean }>;
  players: Array<{ id: string; name: string; groupId: string | null }>;
}

function readDraft(): SavedDraft {
  return (JSON.parse(window.localStorage.getItem(SESSION_KEY) ?? '{}') as { draft: SavedDraft }).draft;
}

function addPlayers(count: number) {
  for (let index = 0; index < count; index += 1) {
    fireEvent.change(screen.getByLabelText(pt.playerName), { target: { value: 'Jogador ' + (index + 1) } });
    fireEvent.click(screen.getByRole('button', { name: pt.addPlayer }));
  }
}

function openThreeGroupSetup(players: number) {
  render(<App />);
  fireEvent.change(screen.getByLabelText('Escolher modelo'), { target: { value: 'tpl-ame-3g' } });
  addPlayers(players);
}

function toggle(groupId: string): HTMLInputElement {
  return document.querySelector('[data-group-active-toggle="' + groupId + '"]') as HTMLInputElement;
}

function dialog(): HTMLElement | null {
  return document.querySelector('[data-group-deactivate-dialog="1"]');
}

function playerSelect(playerId: string): HTMLSelectElement {
  return document.querySelector('[data-group-reassign-player="' + playerId + '"]') as HTMLSelectElement;
}

function groupOf(playerName: string): string | null {
  return readDraft().players.find((player) => player.name === playerName)?.groupId ?? null;
}

function isActive(groupId: string): boolean {
  return readDraft().groups.find((group) => group.id === groupId)?.active === true;
}

function baseDraft(): SetupDraft {
  return {
    ...emptyDraft('2026-12-27'),
    grouped: true,
    groups: [
      { id: 'g1', name: 'A', active: true },
      { id: 'g2', name: 'B', active: true },
      { id: 'g3', name: 'C', active: false },
    ],
    players: [
      { id: 'p1', name: 'One', groupId: 'g1', mixedPool: 'A' },
      { id: 'p2', name: 'Two', groupId: 'g1', mixedPool: 'B' },
      { id: 'p3', name: 'Three', groupId: 'g2', mixedPool: 'A' },
      { id: 'p4', name: 'Four', groupId: null, mixedPool: 'B' },
    ],
  };
}

describe('deactivateGroupWithReassignment', () => {
  it('moves players to valid active targets and leaves the others without a group', () => {
    const draft = baseDraft();
    const next = deactivateGroupWithReassignment(draft, 'g1', { p1: 'g2', p2: null });
    expect(next.groups.find((group) => group.id === 'g1')?.active).toBe(false);
    expect(next.players.map((player) => player.groupId)).toEqual(['g2', null, 'g2', null]);
    expect(next.grouped).toBe(true);
    // Input is not mutated.
    expect(draft.groups[0]?.active).toBe(true);
    expect(draft.players[0]?.groupId).toBe('g1');
  });

  it('falls back to no group for invalid, inactive, unknown or self targets', () => {
    const draft = baseDraft();
    const next = deactivateGroupWithReassignment(draft, 'g1', {
      p1: 'g1',
      p2: 'g3',
    });
    expect(next.players[0]?.groupId).toBeNull();
    expect(next.players[1]?.groupId).toBeNull();
    const unknown = deactivateGroupWithReassignment(draft, 'g1', { p1: 'missing', p2: '<script>' });
    expect(unknown.players[0]?.groupId).toBeNull();
    expect(unknown.players[1]?.groupId).toBeNull();
    const inherited = deactivateGroupWithReassignment(draft, 'g1', JSON.parse('{"__proto__": {"p1": "g2"}}') as Record<string, string>);
    expect(inherited.players[0]?.groupId).toBeNull();
  });

  it('clears grouped when the last active group is deactivated and ignores inactive or unknown groups', () => {
    const draft = baseDraft();
    const onlyOne = deactivateGroupWithReassignment(draft, 'g2', {});
    const last = deactivateGroupWithReassignment(onlyOne, 'g1', { p1: 'g2' });
    expect(last.grouped).toBe(false);
    expect(last.players.every((player) => player.groupId === null || player.groupId === 'g1')).toBe(true);
    expect(deactivateGroupWithReassignment(draft, 'g3', {})).toBe(draft);
    expect(deactivateGroupWithReassignment(draft, 'missing', {})).toBe(draft);
  });
});

describe('setup group rows and deactivation dialog', () => {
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

  it('keeps checkbox, name, color and arrows in each setup group row and has no remove button', () => {
    openThreeGroupSetup(0);
    const rows = [...document.querySelectorAll('.pp-group-row')] as HTMLElement[];
    expect(rows).toHaveLength(3);
    for (const row of rows) {
      const children = [...row.children];
      expect(children[0]?.getAttribute('type')).toBe('checkbox');
      expect(children[1]?.classList.contains('pp-input')).toBe(true);
      expect(row.querySelector('[data-group-color-btn]')).not.toBeNull();
      expect(row.querySelector('[data-group-move-up]')).not.toBeNull();
      expect(row.querySelector('[data-group-move-down]')).not.toBeNull();
      expect([...row.querySelectorAll('button')].some((button) => (button.textContent ?? '').trim() === '×')).toBe(false);
    }
    expect(screen.queryByRole('button', { name: new RegExp(pt.removeGroup) })).toBeNull();
    const css = readFileSync('src/App.css', 'utf8');
    expect(css).not.toContain('flex: 1 1 calc(100% - 40px)');
    expect(css).toMatch(/\.pp-group-row > \.pp-input \{\s*flex: 1 1 0;/);
  });

  it('deactivates an empty group immediately without a dialog', () => {
    openThreeGroupSetup(0);
    fireEvent.click(toggle('g-iniciante'));
    expect(dialog()).toBeNull();
    expect(isActive('g-iniciante')).toBe(false);
    expect(toggle('g-iniciante').checked).toBe(false);
  });

  it('opens the dialog when unchecking a group with players and keeps the group active', () => {
    openThreeGroupSetup(12);
    const members = readDraft().players.filter((player) => player.groupId === 'g-iniciante');
    expect(members.length).toBeGreaterThan(0);
    fireEvent.click(toggle('g-iniciante'));
    const modal = dialog();
    expect(modal).not.toBeNull();
    expect(modal?.getAttribute('role')).toBe('dialog');
    expect(modal?.getAttribute('aria-modal')).toBe('true');
    expect(modal?.textContent).toContain('Iniciante');
    expect(isActive('g-iniciante')).toBe(true);
    expect(toggle('g-iniciante').checked).toBe(true);
    const rows = modal!.querySelectorAll('[data-group-reassign-row]');
    expect(rows).toHaveLength(members.length);
    for (const member of members) {
      const select = playerSelect(member.id);
      expect(select.value).toBe('');
      const labels = [...select.options].map((option) => option.textContent);
      expect(labels).toEqual([pt.groupDeactivateNoGroup, 'Intermediário', 'Avançado']);
    }
    expect(document.querySelector('[data-group-reassign-all="1"]')).not.toBeNull();
  });

  it('cancel, close button and Escape abort without changing the group or players', () => {
    openThreeGroupSetup(12);
    const before = JSON.stringify(readDraft());
    for (const abort of ['cancel', 'close', 'escape', 'backdrop'] as const) {
      fireEvent.click(toggle('g-iniciante'));
      expect(dialog()).not.toBeNull();
      // Change a choice before aborting: it must not be applied.
      const first = readDraft().players.find((player) => player.groupId === 'g-iniciante')!;
      fireEvent.change(playerSelect(first.id), { target: { value: 'g-avancado' } });
      if (abort === 'cancel') {
        fireEvent.click(document.querySelector('[data-group-deactivate-cancel="1"]') as HTMLElement);
      } else if (abort === 'close') {
        fireEvent.click(document.querySelector('[data-group-deactivate-close="1"]') as HTMLElement);
      } else if (abort === 'escape') {
        fireEvent.keyDown(window, { key: 'Escape' });
      } else {
        fireEvent.mouseDown(document.querySelector('[data-group-deactivate-backdrop="1"]') as HTMLElement);
      }
      expect(dialog()).toBeNull();
      expect(toggle('g-iniciante').checked).toBe(true);
      expect(JSON.stringify(readDraft())).toBe(before);
    }
  });

  it('reassigns players individually and in bulk, then deactivates the group', () => {
    openThreeGroupSetup(12);
    const members = readDraft().players.filter((player) => player.groupId === 'g-iniciante');
    fireEvent.click(toggle('g-iniciante'));
    fireEvent.change(document.querySelector('[data-group-reassign-all="1"]') as HTMLSelectElement, { target: { value: 'g-intermediario' } });
    for (const member of members) {
      expect(playerSelect(member.id).value).toBe('g-intermediario');
    }
    fireEvent.change(playerSelect(members[0]!.id), { target: { value: 'g-avancado' } });
    fireEvent.change(playerSelect(members[1]!.id), { target: { value: '' } });
    fireEvent.click(document.querySelector('[data-group-deactivate-confirm="1"]') as HTMLElement);
    expect(dialog()).toBeNull();
    expect(isActive('g-iniciante')).toBe(false);
    expect(toggle('g-iniciante').checked).toBe(false);
    expect(groupOf(members[0]!.name)).toBe('g-avancado');
    expect(groupOf(members[1]!.name)).toBeNull();
    for (const member of members.slice(2)) {
      expect(groupOf(member.name)).toBe('g-intermediario');
    }
  });

  it('defaults to no group and offers only no group when no other active group remains', () => {
    openThreeGroupSetup(12);
    // Deactivate the other two groups by moving their players... first empty them via dialogs into Iniciante.
    for (const groupId of ['g-intermediario', 'g-avancado']) {
      fireEvent.click(toggle(groupId));
      if (dialog()) {
        fireEvent.change(document.querySelector('[data-group-reassign-all="1"]') as HTMLSelectElement, { target: { value: 'g-iniciante' } });
        fireEvent.click(document.querySelector('[data-group-deactivate-confirm="1"]') as HTMLElement);
      }
    }
    expect(readDraft().players.every((player) => player.groupId === 'g-iniciante')).toBe(true);
    fireEvent.click(toggle('g-iniciante'));
    const modal = dialog();
    expect(modal).not.toBeNull();
    expect(modal!.querySelector('[data-group-reassign-all="1"]')).toBeNull();
    const selects = [...modal!.querySelectorAll('[data-group-reassign-player]')] as HTMLSelectElement[];
    expect(selects).toHaveLength(12);
    for (const select of selects) {
      expect(select.value).toBe('');
      expect([...select.options].map((option) => option.textContent)).toEqual([pt.groupDeactivateNoGroup]);
    }
    fireEvent.click(document.querySelector('[data-group-deactivate-confirm="1"]') as HTMLElement);
    expect(isActive('g-iniciante')).toBe(false);
    expect(readDraft().players.every((player) => player.groupId === null)).toBe(true);
  });

  it('confirming with the default leaves the players without a group while other groups stay active', () => {
    openThreeGroupSetup(12);
    const members = readDraft().players.filter((player) => player.groupId === 'g-iniciante');
    fireEvent.click(toggle('g-iniciante'));
    fireEvent.click(document.querySelector('[data-group-deactivate-confirm="1"]') as HTMLElement);
    expect(isActive('g-iniciante')).toBe(false);
    expect(isActive('g-intermediario')).toBe(true);
    for (const member of members) {
      expect(groupOf(member.name)).toBeNull();
    }
  });

  it('keeps mobile CSS rules for full-width deactivation selects at <=480px and non-overflowing long group pills/badges (Issue #108)', () => {
    const css = readFileSync(new URL('./App.css', import.meta.url), 'utf8');
    expect(css).toMatch(/@media\s*\(max-width:\s*480px\)\s*\{[^}]*\.pp-group-deactivate-player\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/s);
    expect(css).toMatch(/\.pp-pill\s*\{[^}]*max-width:\s*100%[^}]*overflow:\s*hidden[^}]*text-overflow:\s*ellipsis/s);
    expect(css).toMatch(/\.pp-group-badge\s*\{[^}]*max-width:\s*100%[^}]*overflow-wrap:\s*anywhere/s);

    openThreeGroupSetup(4);
    const longName = 'SuperTorneioParahybaPadelCategoriaAvancada2026';
    const nameInput = screen.getByDisplayValue('Iniciante') as HTMLInputElement;
    fireEvent.change(nameInput, { target: { value: longName } });
    const badge = document.querySelector('[data-group-badge]') as HTMLElement | null;
    expect(badge).not.toBeNull();
    expect(badge!.textContent).toBe(longName);
    expect(badge!.getAttribute('title')).toBe(longName);
  });
});

