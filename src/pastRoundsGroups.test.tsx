import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, rs } from '@rstest/core';
import { App } from './App.tsx';
import { COPY } from './i18n.ts';
import { SESSION_KEY } from './state/storage.ts';
import type { Match, Player } from './engine/types.ts';

const pt = COPY['pt-BR'];
let organizer: ReturnType<typeof render> | null = null;

interface SavedEngine {
  matches: Match[];
  players: Player[];
  groups: Array<{ id: string; name: string }>;
}

function savedEngine(): SavedEngine {
  const saved = JSON.parse(window.localStorage.getItem(SESSION_KEY) ?? '{}') as { tournament?: { engine?: SavedEngine } };
  return saved.tournament!.engine!;
}

function storedSlug(): string {
  const saved = JSON.parse(window.localStorage.getItem(SESSION_KEY) ?? '{}') as { tournament?: { slug?: string; id?: string } };
  return saved.tournament?.slug ?? saved.tournament?.id ?? '';
}

function addPlayers(names: string[]) {
  for (const name of names) {
    fireEvent.change(screen.getByLabelText(pt.playerName), { target: { value: name } });
    fireEvent.click(screen.getByRole('button', { name: pt.addPlayer }));
  }
}

function startLiveTournament() {
  organizer = render(<App />);
  fireEvent.click(screen.getByRole('button', { name: pt.totalMode }));
  fireEvent.change(screen.getByLabelText(pt.targetValue), { target: { value: '6' } });
  addPlayers(['Lucas M.', 'Rafael S.', 'Camila R.', 'Bruno T.', 'Mariana L.', 'Diego P.', 'Fernanda C.', 'Thiago A.']);
  fireEvent.click(screen.getByRole('button', { name: /Preparar torneio/ }));
  fireEvent.click(screen.getByRole('button', { name: /Iniciar torneio/ }));
}

function startGroupedTournament() {
  organizer = render(<App />);
  fireEvent.change(screen.getByLabelText('Escolher modelo'), { target: { value: 'tpl-demo-2plus1' } });
  fireEvent.click(screen.getByRole('button', { name: pt.prepareTournament }));
  fireEvent.click(screen.getByRole('button', { name: /Iniciar torneio/ }));
}

function liveMatches(): HTMLElement[] {
  return [...document.querySelectorAll('[data-match]')].filter((node) => node.closest('[data-round-out="1"]') === null) as HTMLElement[];
}

function pickScore(match: HTMLElement, team: 'A' | 'B', value: string) {
  const field = within(match).getByRole('button', { name: 'Placar da dupla ' + team });
  fireEvent.pointerDown(field, { pointerType: 'mouse', pointerId: 1, button: 0, clientX: 40, clientY: 40 });
  const picker = screen.getByRole('listbox', { name: 'Escolher placar' });
  fireEvent.click(within(picker).getByRole('option', { name: value }));
}

function scoreCurrentRound() {
  for (const match of liveMatches()) {
    pickScore(match, 'A', '6');
  }
}

/** Advances every group that is ready for its next round. */
function advanceGroups() {
  const buttons = screen.getAllByRole('button', { name: new RegExp('^' + pt.groupNextRound + ' \\(') });
  for (const button of buttons) {
    fireEvent.click(button);
  }
}

function playGroupedRounds(count: number) {
  for (let index = 0; index < count; index += 1) {
    scoreCurrentRound();
    advanceGroups();
  }
}

function openPastRounds() {
  fireEvent.click(screen.getByRole('button', { name: new RegExp(pt.pastRounds) }));
}

function pastSection(): HTMLElement {
  return (screen.getByRole('button', { name: new RegExp(pt.pastRounds) }).closest('section') as HTMLElement);
}

function pastRows(root: ParentNode = document): HTMLElement[] {
  return [...root.querySelectorAll('[data-past-match]')] as HTMLElement[];
}

function pastMatchIds(root: ParentNode = document): string[] {
  return pastRows(root).map((row) => row.getAttribute('data-past-match')!);
}

function groupOf(matchId: string): string | null {
  return savedEngine().matches.find((match) => match.id === matchId)!.groupId;
}

describe('past rounds grouped by group with group filter pills', () => {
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

  it('shows All plus one pill per group and lists past rounds under each group heading', () => {
    startGroupedTournament();
    const groups = savedEngine().groups;
    expect(groups.length).toBeGreaterThan(1);
    playGroupedRounds(2);
    openPastRounds();

    const pills = pastSection().querySelector('[data-past-group-pills]') as HTMLElement;
    expect(pills).not.toBeNull();
    const pillButtons = [...pills.querySelectorAll('button')];
    expect(pillButtons.map((button) => button.textContent)).toEqual([pt.allFilter, ...groups.map((group) => group.name)]);
    expect(pillButtons[0]!.className).toContain('is-active');

    const sections = [...pastSection().querySelectorAll('[data-past-group]')] as HTMLElement[];
    expect(sections.map((section) => section.getAttribute('data-past-group'))).toEqual(groups.map((group) => group.id));
    for (const section of sections) {
      const groupId = section.getAttribute('data-past-group')!;
      expect(section.querySelector('[data-past-group-heading]')!.textContent).toBe(groups.find((group) => group.id === groupId)!.name);
      const ids = pastMatchIds(section);
      expect(ids.length).toBeGreaterThan(0);
      expect(ids.every((id) => groupOf(id) === groupId)).toBe(true);
      // Rounds inside a group are listed newest first.
      const rounds = [...section.querySelectorAll('[data-past-match]')].map((row) => savedEngine().matches.find((m) => m.id === row.getAttribute('data-past-match'))!.roundNumber);
      expect(rounds).toEqual([...rounds].sort((a, b) => b - a));
      expect(new Set(rounds).size).toBe(2);
    }
    // No past match is lost by the regrouping.
    const expected = savedEngine().matches.filter((match) => match.roundNumber < 3).map((match) => match.id).sort();
    expect(pastMatchIds(pastSection()).sort()).toEqual(expected);
  });

  it('filters past rounds to one group when its pill is clicked and shows all groups again with All', () => {
    startGroupedTournament();
    const groups = savedEngine().groups;
    playGroupedRounds(2);
    openPastRounds();
    const allCount = pastMatchIds(pastSection()).length;

    const target = groups[1]!;
    fireEvent.click(pastSection().querySelector('[data-past-group-pill="' + target.id + '"]')!);
    expect(pastSection().querySelector('[data-past-group-pill="' + target.id + '"]')!.className).toContain('is-active');
    expect(pastSection().querySelector('[data-past-group-pill="all"]')!.className).not.toContain('is-active');
    let sections = [...pastSection().querySelectorAll('[data-past-group]')];
    expect(sections.map((section) => section.getAttribute('data-past-group'))).toEqual([target.id]);
    expect(pastMatchIds(pastSection()).every((id) => groupOf(id) === target.id)).toBe(true);
    expect(pastMatchIds(pastSection()).length).toBeLessThan(allCount);

    fireEvent.click(pastSection().querySelector('[data-past-group-pill="all"]')!);
    sections = [...pastSection().querySelectorAll('[data-past-group]')];
    expect(sections).toHaveLength(groups.length);
    expect(pastMatchIds(pastSection())).toHaveLength(allCount);
  });

  it('keeps the flat round list without group pills for a tournament without groups', () => {
    startLiveTournament();
    scoreCurrentRound();
    fireEvent.click(screen.getByRole('button', { name: pt.nextRound + ' →' }));
    openPastRounds();
    expect(document.querySelector('[data-past-group-pills]')).toBeNull();
    expect(document.querySelector('[data-past-group]')).toBeNull();
    expect(pastRows().length).toBeGreaterThan(0);
  });

  it('keeps past score editing and void/restore working inside grouped past rounds', () => {
    startGroupedTournament();
    playGroupedRounds(1);
    openPastRounds();

    const row = pastRows(pastSection())[0]!;
    const id = row.getAttribute('data-past-match')!;
    const groupId = groupOf(id)!;
    fireEvent.click(pastSection().querySelector('[data-past-group-pill="' + groupId + '"]')!);
    const filteredRow = pastSection().querySelector('[data-past-match="' + id + '"]') as HTMLElement;
    fireEvent.click(within(filteredRow).getByRole('button', { name: pt.editPastScore }));
    const editor = document.querySelector('[data-past-editor]') as HTMLElement;
    expect(editor).not.toBeNull();
    fireEvent.click(within(editor).getByRole('button', { name: pt.cancelPastEdit }));

    const voidRow = pastSection().querySelector('[data-past-match="' + id + '"]') as HTMLElement;
    fireEvent.click(voidRow.querySelector('[data-void-match]')!);
    fireEvent.click(document.querySelector('[data-void-confirm-yes="' + id + '"]')!);
    expect(savedEngine().matches.find((match) => match.id === id)!.voided).toBe(true);
    expect(pastSection().querySelector('[data-past-match="' + id + '"] [data-voided-badge]')).not.toBeNull();
    fireEvent.click(pastSection().querySelector('[data-past-match="' + id + '"] [data-restore-match]')!);
    expect(savedEngine().matches.find((match) => match.id === id)!.voided).toBeUndefined();
  });

  it('combines the spectator player filter with the group filter in past rounds', () => {
    startGroupedTournament();
    playGroupedRounds(2);
    const slug = storedSlug();
    organizer?.unmount();
    window.history.replaceState({}, '', '/t/' + slug);
    render(<App />);
    expect(document.querySelector('[data-spectator="1"]')).not.toBeNull();

    const engine = savedEngine();
    const past = engine.matches.filter((match) => match.roundNumber < 3);
    const sample = past[0]!;
    const player = engine.players.find((item) => item.id === sample.teamA[0])!;
    fireEvent.change(screen.getByLabelText(pt.filterPlayer), { target: { value: player.name } });

    // The spectator filter expands past rounds automatically and keeps the group pills.
    expect(pastSection().querySelector('[data-past-group-pills]')).not.toBeNull();
    const shown = pastMatchIds(pastSection());
    expect(shown.length).toBeGreaterThan(0);
    for (const id of shown) {
      const match = engine.matches.find((item) => item.id === id)!;
      const names = [...match.teamA, ...match.teamB].map((pid) => engine.players.find((item) => item.id === pid)!.name);
      expect(names).toContain(player.name);
    }
    // Groups and rounds without a matching past match are hidden.
    for (const section of [...pastSection().querySelectorAll('[data-past-group]')]) {
      expect(pastRows(section).length).toBeGreaterThan(0);
    }

    const playerGroup = player.groupId!;
    const otherGroup = engine.groups.find((group) => group.id !== playerGroup)!;
    fireEvent.click(pastSection().querySelector('[data-past-group-pill="' + otherGroup.id + '"]')!);
    const otherShown = pastMatchIds(pastSection());
    expect(otherShown.every((id) => groupOf(id) === otherGroup.id)).toBe(true);
    fireEvent.click(pastSection().querySelector('[data-past-group-pill="' + playerGroup + '"]')!);
    expect(pastMatchIds(pastSection()).every((id) => groupOf(id) === playerGroup)).toBe(true);
    expect(pastMatchIds(pastSection()).length).toBeGreaterThan(0);
    expect(document.querySelector('[data-past-edit]')).toBeNull();
  });
});
