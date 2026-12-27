import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, rs } from '@rstest/core';
import { App } from './App.tsx';
import { COPY } from './i18n.ts';
import { SESSION_KEY } from './state/storage.ts';
import type { Match } from './engine/types.ts';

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

function storedMatches(): Match[] {
  const saved = JSON.parse(window.localStorage.getItem(SESSION_KEY) ?? '{}') as { tournament?: { engine?: { matches?: Match[] } } };
  return saved.tournament?.engine?.matches ?? [];
}

function storedRound(): number {
  const saved = JSON.parse(window.localStorage.getItem(SESSION_KEY) ?? '{}') as { tournament?: { engine?: { groupRounds?: Record<string, number> } } };
  return saved.tournament?.engine?.groupRounds?.[''] ?? 0;
}

function liveMatches(): HTMLElement[] {
  // Only the incoming/current round block; the outgoing animation snapshot also carries data-match briefly.
  return [...document.querySelectorAll('[data-live-matches="1"] [data-match]')].filter(
    (node) => node.closest('[data-round-out="1"]') === null,
  ) as HTMLElement[];
}

/** Picks a score for one team through the score picker (mouse press opens it immediately). */
function pickScore(match: HTMLElement, team: 'A' | 'B', value: string) {
  const field = within(match).getByRole('button', { name: 'Placar da dupla ' + team });
  fireEvent.pointerDown(field, { pointerType: 'mouse', pointerId: 1, button: 0, clientX: 40, clientY: 40 });
  const picker = screen.getByRole('listbox', { name: 'Escolher placar' });
  fireEvent.click(within(picker).getByRole('option', { name: value }));
}

/** Scores every current match 6 : 0 for team A. */
function scoreCurrentRound() {
  for (const match of liveMatches()) {
    pickScore(match, 'A', '6');
  }
}

function goToNextRound() {
  fireEvent.click(screen.getByRole('button', { name: `${pt.nextRound} →` }));
}

function openPastRounds() {
  fireEvent.click(screen.getByRole('button', { name: new RegExp(pt.pastRounds) }));
}

function pastRows(): HTMLElement[] {
  return [...document.querySelectorAll('[data-past-match]')] as HTMLElement[];
}

function playRoundOneAndAdvance() {
  startLiveTournament();
  scoreCurrentRound();
  goToNextRound();
  openPastRounds();
}

function editFirstPastRow() {
  const row = pastRows()[0]!;
  fireEvent.click(within(row).getByRole('button', { name: pt.editPastScore }));
  return document.querySelector('[data-past-editor]') as HTMLElement;
}

function swapInEditor(editor: HTMLElement) {
  fireEvent.click(within(editor).getByRole('button', { name: pt.swapScore }));
}

describe('editing past-round scores', () => {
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
    rs.useRealTimers();
    window.history.replaceState({}, '', '/');
  });

  it('lets the organizer correct a past score and offers to recalculate the unstarted next round', () => {
    playRoundOneAndAdvance();
    expect(storedRound()).toBe(2);
    expect(pastRows().length).toBeGreaterThan(0);
    const roundTwoBefore = storedMatches().filter((match) => match.roundNumber === 2);

    const editor = editFirstPastRow();
    expect(editor).not.toBeNull();
    swapInEditor(editor);
    fireEvent.click(within(editor).getByRole('button', { name: pt.savePastScore }));

    const past = storedMatches().filter((match) => match.roundNumber === 1);
    expect(past.some((match) => match.scoreA === 0 && match.scoreB === 6)).toBe(true);
    expect(document.querySelector('[data-past-editor]')).toBeNull();

    const prompt = document.querySelector('[data-recalc-prompt]') as HTMLElement;
    expect(prompt).not.toBeNull();
    expect(within(prompt).getByText(pt.recalcPromptTitle)).toBeInTheDocument();
    expect(within(prompt).getByRole('button', { name: pt.recalcNextRound })).toBeInTheDocument();
    expect(within(prompt).getByRole('button', { name: pt.keepCurrentRound })).toBeInTheDocument();

    fireEvent.click(within(prompt).getByRole('button', { name: pt.recalcNextRound }));
    expect(document.querySelector('[data-recalc-prompt]')).toBeNull();
    expect(storedRound()).toBe(2);
    const roundTwoAfter = storedMatches().filter((match) => match.roundNumber === 2);
    expect(roundTwoAfter).toHaveLength(roundTwoBefore.length);
    expect(roundTwoAfter.every((match) => match.scoreA === null && match.scoreB === null)).toBe(true);
    expect(storedMatches().filter((match) => match.roundNumber === 1).some((match) => match.scoreA === 0 && match.scoreB === 6)).toBe(true);
  });

  it('keeps the displayed next round when the organizer chooses to keep it', () => {
    playRoundOneAndAdvance();
    const roundTwoBefore = storedMatches().filter((match) => match.roundNumber === 2);
    const editor = editFirstPastRow();
    swapInEditor(editor);
    fireEvent.click(within(editor).getByRole('button', { name: pt.savePastScore }));
    const prompt = document.querySelector('[data-recalc-prompt]') as HTMLElement;
    fireEvent.click(within(prompt).getByRole('button', { name: pt.keepCurrentRound }));
    expect(document.querySelector('[data-recalc-prompt]')).toBeNull();
    expect(storedMatches().filter((match) => match.roundNumber === 2)).toEqual(roundTwoBefore);
    expect(storedMatches().filter((match) => match.roundNumber === 1).some((match) => match.scoreA === 0 && match.scoreB === 6)).toBe(true);
  });

  it('discards editor changes on cancel', () => {
    playRoundOneAndAdvance();
    const before = storedMatches();
    const editor = editFirstPastRow();
    swapInEditor(editor);
    fireEvent.click(within(editor).getByRole('button', { name: pt.cancelPastEdit }));
    expect(document.querySelector('[data-past-editor]')).toBeNull();
    expect(storedMatches()).toEqual(before);
  });

  it('does not offer recalculation when the current round already has a score', () => {
    playRoundOneAndAdvance();
    const current = liveMatches()[0]!;
    pickScore(current, 'A', '1');
    const roundTwoBefore = storedMatches().filter((match) => match.roundNumber === 2);
    const editor = editFirstPastRow();
    swapInEditor(editor);
    fireEvent.click(within(editor).getByRole('button', { name: pt.savePastScore }));
    expect(storedMatches().filter((match) => match.roundNumber === 1).some((match) => match.scoreA === 0 && match.scoreB === 6)).toBe(true);
    expect(document.querySelector('[data-recalc-prompt]')).toBeNull();
    expect(storedMatches().filter((match) => match.roundNumber === 2)).toEqual(roundTwoBefore);
  });

  it('updates the standings right after a past score is corrected', () => {
    playRoundOneAndAdvance();
    const standingsBefore = document.querySelector('[data-standings="1"]')?.textContent ?? '';
    const editor = editFirstPastRow();
    swapInEditor(editor);
    fireEvent.click(within(editor).getByRole('button', { name: pt.savePastScore }));
    const standingsAfter = document.querySelector('[data-standings="1"]')?.textContent ?? '';
    expect(standingsAfter).not.toBe(standingsBefore);
  });

  it('asks for confirmation before saving a past score after the tournament day', () => {
    rs.useFakeTimers();
    rs.setSystemTime(new Date(2026, 11, 26, 15, 0));
    playRoundOneAndAdvance();
    rs.setSystemTime(new Date(2026, 11, 28, 12, 0));
    const before = storedMatches();
    const editor = editFirstPastRow();
    swapInEditor(editor);
    fireEvent.click(within(editor).getByRole('button', { name: pt.savePastScore }));
    const dialog = document.querySelector('[data-late-score-confirm="1"]') as HTMLElement;
    expect(dialog).not.toBeNull();
    expect(storedMatches()).toEqual(before);

    fireEvent.click(within(dialog).getByRole('button', { name: pt.lateScoreCancel }));
    expect(document.querySelector('[data-late-score-confirm="1"]')).toBeNull();
    expect(storedMatches()).toEqual(before);
    expect(document.querySelector('[data-past-editor]')).not.toBeNull();

    fireEvent.click(within(document.querySelector('[data-past-editor]') as HTMLElement).getByRole('button', { name: pt.savePastScore }));
    fireEvent.click(screen.getByRole('button', { name: pt.lateScoreConfirm }));
    expect(document.querySelector('[data-late-score-confirm="1"]')).toBeNull();
    expect(storedMatches().filter((match) => match.roundNumber === 1).some((match) => match.scoreA === 0 && match.scoreB === 6)).toBe(true);
    expect(document.querySelector('[data-past-editor]')).toBeNull();
  });

  it('allows editing past scores after a finished tournament is reopened', () => {
    playRoundOneAndAdvance();
    fireEvent.click(screen.getByRole('button', { name: pt.moreActions }));
    fireEvent.click(screen.getByRole('button', { name: new RegExp(pt.finishTournament) }));
    expect(document.querySelector('[data-past-edit]')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: pt.reopenTournament }));
    const toggle = screen.getByRole('button', { name: new RegExp(pt.pastRounds) });
    if (toggle.getAttribute('aria-expanded') !== 'true') {
      fireEvent.click(toggle);
    }
    expect(document.querySelectorAll('[data-past-edit]').length).toBeGreaterThan(0);
  });

  it('keeps past rounds read-only for spectators', () => {
    startLiveTournament();
    scoreCurrentRound();
    goToNextRound();
    const saved = JSON.parse(window.localStorage.getItem(SESSION_KEY) ?? '{}') as { tournament?: { slug?: string; id?: string } };
    const slug = saved.tournament?.slug ?? saved.tournament?.id ?? '';
    organizer?.unmount();
    window.history.replaceState({}, '', `/t/${slug}`);
    render(<App />);
    expect(document.querySelector('[data-spectator="1"]')).not.toBeNull();
    for (const button of screen.queryAllByRole('button', { name: new RegExp(pt.pastRounds) })) {
      fireEvent.click(button);
    }
    expect(document.querySelectorAll('[data-past-match]').length).toBeGreaterThan(0);
    expect(document.querySelector('[data-past-edit]')).toBeNull();
    expect(document.querySelector('[data-past-editor]')).toBeNull();
  });
});
