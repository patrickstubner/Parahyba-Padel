import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, rs } from '@rstest/core';
import { App } from './App.tsx';
import { COPY } from './i18n.ts';
import { SESSION_KEY } from './state/storage.ts';
import type { Match, Player } from './engine/types.ts';

const pt = COPY['pt-BR'];
let organizer: ReturnType<typeof render> | null = null;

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

interface SavedEngine {
  matches: Match[];
  players: Player[];
  groups: Array<{ id: string; name: string }>;
}

function savedEngine(): SavedEngine {
  const saved = JSON.parse(window.localStorage.getItem(SESSION_KEY) ?? '{}') as { tournament?: { engine?: SavedEngine } };
  return saved.tournament!.engine!;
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

describe('voiding matches and moving players between groups', () => {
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

  it('voids a live match after inline confirmation and restores it with one tap', () => {
    startLiveTournament();
    const card = liveMatches()[0]!;
    const id = card.getAttribute('data-match')!;
    fireEvent.click(card.querySelector('[data-void-match]')!);
    expect(document.querySelector('[data-void-confirm="' + id + '"]')).not.toBeNull();
    expect(savedEngine().matches.find((m) => m.id === id)!.voided).toBeUndefined();
    fireEvent.click(document.querySelector('[data-void-confirm-yes="' + id + '"]')!);
    expect(savedEngine().matches.find((m) => m.id === id)!.voided).toBe(true);
    const voidedCard = document.querySelector('[data-match="' + id + '"]')!;
    expect(voidedCard.querySelector('[data-voided-badge]')).not.toBeNull();
    expect(voidedCard.querySelector('.pp-voided-score')).not.toBeNull();
    fireEvent.click(voidedCard.querySelector('[data-restore-match]')!);
    expect(savedEngine().matches.find((m) => m.id === id)!.voided).toBeUndefined();
    expect(document.querySelector('[data-match="' + id + '"] [data-voided-badge]')).toBeNull();
  });

  it('cancels the inline void confirmation without changing the match', () => {
    startLiveTournament();
    const card = liveMatches()[0]!;
    const id = card.getAttribute('data-match')!;
    fireEvent.click(card.querySelector('[data-void-match]')!);
    fireEvent.click(document.querySelector('[data-void-cancel="' + id + '"]')!);
    expect(document.querySelector('[data-void-confirm]')).toBeNull();
    expect(savedEngine().matches.find((m) => m.id === id)!.voided).toBeUndefined();
  });

  it('voids a past-round match and shows the voided badge there', () => {
    startLiveTournament();
    for (const match of liveMatches()) {
      pickScore(match, 'A', '6');
    }
    fireEvent.click(screen.getByRole('button', { name: pt.nextRound + ' →' }));
    fireEvent.click(screen.getByRole('button', { name: new RegExp(pt.pastRounds) }));
    const row = document.querySelector('[data-past-match]') as HTMLElement;
    const id = row.getAttribute('data-past-match')!;
    fireEvent.click(row.querySelector('[data-void-match]')!);
    fireEvent.click(document.querySelector('[data-void-confirm-yes="' + id + '"]')!);
    expect(savedEngine().matches.find((m) => m.id === id)!.voided).toBe(true);
    const voidedRow = document.querySelector('[data-past-match="' + id + '"]')!;
    expect(voidedRow.querySelector('[data-voided-badge]')).not.toBeNull();
    expect(voidedRow.querySelector('[data-past-edit]')).toBeNull();
    fireEvent.click(voidedRow.querySelector('[data-restore-match]')!);
    expect(savedEngine().matches.find((m) => m.id === id)!.voided).toBeUndefined();
  });

  it('hides void controls from spectators but shows the voided badge', () => {
    startLiveTournament();
    const card = liveMatches()[0]!;
    const id = card.getAttribute('data-match')!;
    fireEvent.click(card.querySelector('[data-void-match]')!);
    fireEvent.click(document.querySelector('[data-void-confirm-yes="' + id + '"]')!);
    const saved = JSON.parse(window.localStorage.getItem(SESSION_KEY) ?? '{}') as { tournament?: { slug?: string; id?: string } };
    const slug = saved.tournament?.slug ?? saved.tournament?.id ?? '';
    organizer?.unmount();
    window.history.replaceState({}, '', '/t/' + slug);
    render(<App />);
    expect(document.querySelector('[data-spectator="1"]')).not.toBeNull();
    expect(document.querySelector('[data-void-match]')).toBeNull();
    expect(document.querySelector('[data-restore-match]')).toBeNull();
    expect(document.querySelector('[data-roster]')).toBeNull();
    expect(document.querySelector('[data-match="' + id + '"] [data-voided-badge]')).not.toBeNull();
  });

  it('moves a player to another group and voids their old matches in one step', () => {
    startGroupedTournament();
    const before = savedEngine();
    expect(before.groups.length).toBeGreaterThanOrEqual(2);
    for (const match of liveMatches()) {
      pickScore(match, 'A', '6');
    }
    fireEvent.click(document.querySelector('[data-roster-toggle]')!);
    const entry = document.querySelector('[data-roster-entry]') as HTMLElement;
    const key = entry.getAttribute('data-roster-entry')!;
    const player = before.players.find((p) => p.id === key)!;
    fireEvent.click(entry.querySelector('[data-edit-player-btn]')!);
    fireEvent.click(entry.querySelector('[data-move-group-btn]')!);
    const checkbox = document.querySelector('[data-move-void-old="' + key + '"]') as HTMLInputElement;
    expect(checkbox.checked).toBe(true);
    const select = document.querySelector('[data-move-target="' + key + '"]') as HTMLSelectElement;
    const target = select.value;
    expect(target).not.toBe(player.groupId);
    fireEvent.click(document.querySelector('[data-move-confirm="' + key + '"]')!);
    const after = savedEngine();
    const movedPlayer = after.players.find((p) => p.id === key)!;
    expect(movedPlayer.groupId).toBe(target);
    const oldMatches = after.matches.filter(
      (m) => m.groupId === player.groupId && [...m.teamA, ...m.teamB].includes(key),
    );
    expect(oldMatches.length).toBeGreaterThan(0);
    expect(oldMatches.every((m) => m.voided === true)).toBe(true);
    expect(screen.getByText(/Tabela de jogos e classificação recalculadas/)).toBeInTheDocument();
  });

  it('shows a localized error when a move would leave fewer than 4 players in the old group', () => {
    startGroupedTournament();
    fireEvent.click(document.querySelector('[data-roster-toggle]')!);
    const engine = savedEngine();
    const sizes = engine.groups.map((g) => ({ id: g.id, size: engine.players.filter((p) => p.active && p.groupId === g.id).length }));
    const small = sizes.find((g) => g.size <= 5);
    expect(small).toBeDefined();
    if (!small) return;
    const entry = document.querySelector('[data-roster-group="' + small.id + '"] [data-roster-entry]') as HTMLElement;
    const key = entry.getAttribute('data-roster-entry')!;
    fireEvent.click(entry.querySelector('[data-edit-player-btn]')!);
    fireEvent.click(entry.querySelector('[data-move-group-btn]')!);
    fireEvent.click(document.querySelector('[data-move-confirm="' + key + '"]')!);
    expect(screen.getByText(pt.groupMoveTooFewPlayers)).toBeInTheDocument();
    expect(savedEngine().players.find((p) => p.id === key)!.groupId).toBe(small.id);
  });
});
