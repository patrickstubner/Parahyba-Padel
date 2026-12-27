import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, rs } from '@rstest/core';
import { App } from './App.tsx';
import { COPY } from './i18n.ts';
import { SESSION_KEY } from './state/storage.ts';
import { sortGroupBlocksByCourtSetup, sortMatchesByCourtSetup } from './lib/displayOrder.ts';
import type { Court, Match } from './engine/types.ts';

const pt = COPY['pt-BR'];

interface Engine {
  matches: Match[];
  groups: Array<{ id: string; name: string }>;
  courts: Court[];
  groupRounds: Record<string, number>;
  players: Array<{ name: string; groupId: string | null }>;
}

function readSession(): { tournament: { engine: Engine; slug?: string; id: string } } {
  return JSON.parse(window.localStorage.getItem(SESSION_KEY) ?? '{}');
}

function writeEngine(mutate: (engine: Engine) => void) {
  const saved = readSession();
  mutate(saved.tournament.engine);
  window.localStorage.setItem(SESSION_KEY, JSON.stringify(saved));
}

function addPlayers(count: number) {
  for (let index = 0; index < count; index += 1) {
    fireEvent.change(screen.getByLabelText(pt.playerName), { target: { value: 'Jogador ' + (index + 1) } });
    fireEvent.click(screen.getByRole('button', { name: pt.addPlayer }));
  }
}

function startThreeGroups() {
  const view = render(<App />);
  fireEvent.change(screen.getByLabelText('Escolher modelo'), { target: { value: 'tpl-ame-3g' } });
  addPlayers(12);
  fireEvent.click(screen.getByRole('button', { name: pt.prepareTournament }));
  fireEvent.click(screen.getByRole('button', { name: /Iniciar torneio/ }));
  view.unmount();
}

function startOpen() {
  const view = render(<App />);
  addPlayers(8);
  fireEvent.click(screen.getByRole('button', { name: pt.prepareTournament }));
  fireEvent.click(screen.getByRole('button', { name: /Iniciar torneio/ }));
  view.unmount();
}

/**
 * Setup order Intermediário, Iniciante, Avançado (alphabetical would be Avançado, Iniciante, Intermediário).
 * Courts: Intermediário on Quadra 2, Iniciante on Quadra 3, Avançado on Quadra 1.
 */
function arrangeGroupsAgainstAlphabetAndCourts() {
  writeEngine((engine) => {
    const byId = new Map(engine.groups.map((group) => [group.id, group]));
    engine.groups = [byId.get('g-intermediario')!, byId.get('g-iniciante')!, byId.get('g-avancado')!];
    const courtOf: Record<string, number> = { 'g-intermediario': 2, 'g-iniciante': 3, 'g-avancado': 1 };
    engine.matches = engine.matches.map((match) => ({ ...match, courtNumber: courtOf[match.groupId ?? ''] ?? match.courtNumber }));
  });
}

function currentBlockOrder(): Array<{ group: string | null; courts: string[] }> {
  const section = document.querySelector('[data-live-matches="1"]') as HTMLElement;
  return [...section.querySelectorAll('[data-round-block]')].map((block) => ({
    group: block.getAttribute('data-round-block'),
    courts: [...block.querySelectorAll('.pp-court-pill')].map((pill) => pill.textContent ?? ''),
  }));
}

function standingsPillNames(): string[] {
  const pills = document.querySelector('[data-group-pills="1"]') as HTMLElement;
  return [...pills.querySelectorAll('button')].map((button) => button.textContent ?? '');
}

function standingsTableNames(): string[] {
  const standings = document.querySelector('[data-standings="1"]') as HTMLElement;
  return [...standings.querySelectorAll('div > span:first-child')]
    .filter((span) => (span as HTMLElement).style.color === 'rgb(255, 155, 26)')
    .map((span) => span.textContent ?? '');
}

const SETUP_ORDER = ['Intermediário', 'Iniciante', 'Avançado'];

describe('court and group setup order', () => {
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

  it('sorts matches and group blocks stably by court setup index', () => {
    const courts = [
      { number: 7, name: 'Quadra 1', closed: false, priority: 1 },
      { number: 3, name: 'Quadra 2', closed: false, priority: 2 },
    ];
    const matches = [
      { id: 'a', courtNumber: 3 },
      { id: 'b', courtNumber: 99 },
      { id: 'c', courtNumber: 7 },
      { id: 'd', courtNumber: null as unknown as number },
      { id: 'e', courtNumber: 3 },
    ];
    expect(sortMatchesByCourtSetup(matches, courts).map((match) => match.id)).toEqual(['c', 'a', 'e', 'b', 'd']);
    const groups = [{ id: 'g1' }, { id: 'g2' }, { id: 'g3' }, { id: 'g4' }];
    const courtsOf: Record<string, number[]> = { g1: [3], g2: [], g3: [7], g4: [3] };
    const sorted = sortGroupBlocksByCourtSetup(groups, (group) => courtsOf[group.id]!.map((courtNumber) => ({ courtNumber })), courts);
    expect(sorted.map((group) => group.id)).toEqual(['g3', 'g1', 'g4', 'g2']);
  });

  it('orders multi-group current matches by court setup order in the organizer view', () => {
    startThreeGroups();
    arrangeGroupsAgainstAlphabetAndCourts();
    render(<App />);
    const blocks = currentBlockOrder();
    expect(blocks.map((block) => block.group)).toEqual(['g-avancado', 'g-intermediario', 'g-iniciante']);
    expect(blocks.map((block) => block.courts[0])).toEqual(['QUADRA 1', 'QUADRA 2', 'QUADRA 3']);
  });

  it('orders multi-group current matches by court setup order in the spectator view and keeps groups in setup order', () => {
    startThreeGroups();
    arrangeGroupsAgainstAlphabetAndCourts();
    const saved = readSession();
    window.history.replaceState({}, '', '/t/' + (saved.tournament.slug ?? saved.tournament.id));
    render(<App />);
    expect(document.querySelector('[data-spectator="1"]')).not.toBeNull();
    const blocks = currentBlockOrder();
    expect(blocks.map((block) => block.courts[0])).toEqual(['QUADRA 1', 'QUADRA 2', 'QUADRA 3']);
    expect(standingsPillNames()).toEqual([pt.allFilter, ...SETUP_ORDER]);
    expect(standingsTableNames()).toEqual(SETUP_ORDER);
  });

  it('sorts matches of a single-group multi-court round by court setup order', () => {
    startOpen();
    writeEngine((engine) => {
      expect(engine.matches.length).toBeGreaterThan(1);
      // Reverse the stored order so the last court is stored first.
      engine.matches = [...engine.matches].reverse().map((match, index, all) => ({ ...match, courtNumber: all.length - index }));
      engine.matches = [...engine.matches].sort((a, b) => b.courtNumber - a.courtNumber);
    });
    render(<App />);
    const section = document.querySelector('[data-live-matches="1"]') as HTMLElement;
    const pills = [...section.querySelectorAll('.pp-court-pill')].map((pill) => pill.textContent);
    expect(pills.length).toBeGreaterThan(1);
    expect(pills).toEqual([...pills].sort());
    expect(pills[0]).toBe('QUADRA 1');
  });

  it('orders TV mode live matches by court setup order and TV group pills by setup order', () => {
    startThreeGroups();
    arrangeGroupsAgainstAlphabetAndCourts();
    render(<App />);
    fireEvent.click(document.querySelector('[data-tournament-tv="1"]') as HTMLElement);
    const tv = document.querySelector('[data-tv-mode="1"]') as HTMLElement;
    expect(tv).not.toBeNull();
    const liveCard = [...tv.querySelectorAll('.pp-match')];
    const courts = liveCard.map((match) => (match.querySelector('span')?.textContent ?? '').trim());
    expect(courts).toEqual(['QUADRA 1', 'QUADRA 2', 'QUADRA 3']);
    const pills = [...tv.querySelectorAll('[data-tv-group-pills="1"] button.pp-pill')].map((button) => button.textContent ?? '');
    expect(pills).toEqual([pt.allGroups, ...SETUP_ORDER]);
  });

  it('keeps past rounds grouped in group setup order and sorts matches inside a past round by court', () => {
    startThreeGroups();
    arrangeGroupsAgainstAlphabetAndCourts();
    render(<App />);
    // Score every current match 6:0 and advance every group.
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
    fireEvent.click(screen.getByRole('button', { name: new RegExp(pt.pastRounds) }));
    const pills = document.querySelector('[data-past-group-pills]') as HTMLElement;
    expect([...pills.querySelectorAll('button')].map((button) => button.textContent)).toEqual([pt.allFilter, ...SETUP_ORDER]);
    const sections = [...document.querySelectorAll('[data-past-group-heading]')].map((heading) => heading.textContent);
    expect(sections).toEqual(SETUP_ORDER);
    const engine = readSession().tournament.engine;
    const pastIds = [...document.querySelectorAll('[data-past-match]')].map((row) => row.getAttribute('data-past-match'));
    expect(pastIds.length).toBe(3);
    // Each past group section holds its round-1 match.
    for (const section of [...document.querySelectorAll('[data-past-group]')]) {
      const ids = [...section.querySelectorAll('[data-past-match]')].map((row) => row.getAttribute('data-past-match'));
      const courts = ids.map((id) => engine.matches.find((match) => match.id === id)!.courtNumber);
      expect(courts).toEqual([...courts].sort((a, b) => a - b));
    }
  });

  it('sorts matches inside a past round of an open tournament by court setup order', () => {
    startOpen();
    const live = render(<App />);
    for (const match of [...document.querySelectorAll('[data-live-matches="1"] [data-match]')] as HTMLElement[]) {
      const field = [...match.querySelectorAll('button')].find((button) => button.getAttribute('aria-label') === 'Placar da dupla A');
      if (!field) continue;
      fireEvent.pointerDown(field, { pointerType: 'mouse', pointerId: 1, button: 0, clientX: 40, clientY: 40 });
      const picker = screen.getByRole('listbox', { name: 'Escolher placar' });
      fireEvent.click(within(picker).getByRole('option', { name: '3' }));
    }
    fireEvent.click(screen.getByRole('button', { name: pt.nextRound + ' →' }));
    live.unmount();
    // Store the finished round with its courts reversed.
    writeEngine((engine) => {
      const round1 = engine.matches.filter((match) => match.roundNumber === 1);
      expect(round1.length).toBeGreaterThan(1);
      engine.matches = [
        ...[...round1].reverse().map((match, index) => ({ ...match, courtNumber: round1.length - index })),
        ...engine.matches.filter((match) => match.roundNumber !== 1),
      ];
    });
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: new RegExp(pt.pastRounds) }));
    const engine = readSession().tournament.engine;
    const ids = [...document.querySelectorAll('[data-past-match]')].map((row) => row.getAttribute('data-past-match'));
    const courts = ids.map((id) => engine.matches.find((match) => match.id === id)!.courtNumber);
    expect(courts.length).toBeGreaterThan(1);
    expect(courts).toEqual([...courts].sort((a, b) => a - b));
    expect(courts[0]).toBe(1);
  });

  it('shows separate TV standings tables per group in setup order when all groups are selected', () => {
    startThreeGroups();
    arrangeGroupsAgainstAlphabetAndCourts();
    render(<App />);
    fireEvent.click(document.querySelector('[data-tournament-tv="1"]') as HTMLElement);
    const tv = document.querySelector('[data-tv-mode="1"]') as HTMLElement;
    const tables = [...tv.querySelectorAll('[data-tv-standings-group]')];
    expect(tables.map((table) => table.getAttribute('data-tv-standings-group'))).toEqual(['g-intermediario', 'g-iniciante', 'g-avancado']);
    expect([...tv.querySelectorAll('[data-tv-standings-group-name]')].map((name) => name.textContent)).toEqual(SETUP_ORDER);
    const engine = readSession().tournament.engine;
    for (const table of tables) {
      const groupId = table.getAttribute('data-tv-standings-group');
      const names = engine.players.filter((player: { name: string; groupId: string | null }) => player.groupId === groupId).map((player: { name: string }) => player.name);
      const rows = [...table.querySelectorAll('tbody tr')];
      expect(rows.length).toBeGreaterThan(0);
      expect(rows.length).toBeLessThanOrEqual(names.length);
      for (const row of rows) {
        const label = row.querySelectorAll('td')[1]?.textContent ?? '';
        for (const part of label.split(' / ')) {
          expect(names).toContain(part);
        }
      }
    }
    // Selecting one group pill shows only that group's table.
    fireEvent.click([...tv.querySelectorAll('[data-tv-group-pills="1"] button.pp-pill')].find((button) => button.textContent === 'Iniciante') as HTMLElement);
    const single = [...tv.querySelectorAll('[data-tv-standings-group]')];
    expect(single.map((table) => table.getAttribute('data-tv-standings-group'))).toEqual(['g-iniciante']);
  });

  it('keeps one TV standings table for tournaments without groups', () => {
    startOpen();
    render(<App />);
    fireEvent.click(document.querySelector('[data-tournament-tv="1"]') as HTMLElement);
    const tv = document.querySelector('[data-tv-mode="1"]') as HTMLElement;
    expect(tv.querySelectorAll('[data-tv-standings-group]').length).toBe(1);
    expect(tv.querySelectorAll('[data-tv-standings-group-name]').length).toBe(0);
    expect(tv.querySelectorAll('table').length).toBe(1);
    expect(tv.textContent).toContain(pt.roundLabel);
  });

  it('shows court, group and the group-specific round on every TV live and next-up card without a global round number', () => {
    startThreeGroups();
    arrangeGroupsAgainstAlphabetAndCourts();
    // Intermediário and Avançado on round 3, Iniciante on round 6.
    const rounds: Record<string, number> = { 'g-intermediario': 3, 'g-avancado': 3, 'g-iniciante': 6 };
    writeEngine((engine) => {
      engine.matches = engine.matches.map((match) => ({ ...match, roundNumber: rounds[match.groupId ?? ''] ?? match.roundNumber }));
      engine.groupRounds = { ...engine.groupRounds, ...rounds };
    });
    render(<App />);
    fireEvent.click(document.querySelector('[data-tournament-tv="1"]') as HTMLElement);
    const tv = document.querySelector('[data-tv-mode="1"]') as HTMLElement;
    const engine = readSession().tournament.engine;
    const nameOf = (groupId: string | null) => engine.groups.find((group) => group.id === groupId)?.name ?? '';

    // Top TV badge and section headers carry no single global round number.
    // The separate TV mode status row (with its heading) is gone.
    expect(tv.textContent).not.toContain(pt.tvHeading);
    const standingsHeading = tv.querySelector('.pp-card > div') as HTMLElement;
    expect(standingsHeading.textContent).not.toContain(pt.roundLabel);
    const nextHeading = tv.querySelector('[data-tv-next-heading="1"]') as HTMLElement;
    expect(nextHeading.textContent?.trim()).toBe(pt.tvNext);

    const liveCards = [...tv.querySelectorAll('.pp-match')] as HTMLElement[];
    expect(liveCards.length).toBe(3);
    const liveCourts = liveCards.map((card) => card.querySelector('[data-tv-live-court]')?.textContent ?? '');
    expect(liveCourts).toEqual(['QUADRA 1', 'QUADRA 2', 'QUADRA 3']);
    for (const card of liveCards) {
      const id = card.querySelector('[data-tv-live-court]')!.getAttribute('data-tv-live-court')!;
      const match = engine.matches.find((item) => item.id === id)!;
      expect(card.querySelector('[data-tv-live-group]')?.textContent).toContain(nameOf(match.groupId));
      expect(card.querySelector('[data-tv-live-round]')?.textContent).toContain(`${pt.roundLabel} ${rounds[match.groupId ?? '']}`);
    }
    expect(liveCards.map((card) => (card.querySelector('[data-tv-live-round]')?.textContent ?? '').trim())).toEqual([
      `· ${pt.roundLabel} 3`,
      `· ${pt.roundLabel} 3`,
      `· ${pt.roundLabel} 6`,
    ]);

    const nextCards = [...tv.querySelectorAll('[data-tv-next-match]')] as HTMLElement[];
    expect(nextCards.length).toBe(3);
    const courtIndex = (card: HTMLElement) => {
      const label = card.querySelector('[data-tv-next-court]')?.textContent ?? '';
      return engine.courts.findIndex((court) => court.name.toUpperCase() === label);
    };
    const indexes = nextCards.map(courtIndex);
    expect(indexes).toEqual([...indexes].sort((a, b) => a - b));
    expect(nextCards.map((card) => card.querySelector('[data-tv-next-court]')?.textContent)).toEqual(['QUADRA 1', 'QUADRA 2', 'QUADRA 3']);
    for (const card of nextCards) {
      const group = (card.querySelector('[data-tv-next-group]')?.textContent ?? '').replace(/^·\s*/, '');
      const groupId = engine.groups.find((item) => item.name === group)!.id;
      expect(SETUP_ORDER).toContain(group);
      expect((card.querySelector('[data-tv-next-round]')?.textContent ?? '').trim()).toBe(`· ${pt.roundLabel} ${rounds[groupId]! + 1}`);
    }
    const byCourt = Object.fromEntries(
      nextCards.map((card) => [
        card.querySelector('[data-tv-next-court]')?.textContent ?? '',
        `${(card.querySelector('[data-tv-next-group]')?.textContent ?? '').replace(/^·\s*/, '')} ${(card.querySelector('[data-tv-next-round]')?.textContent ?? '').replace(/^·\s*/, '')}`,
      ]),
    );
    expect(Object.values(byCourt).sort()).toEqual(
      [`Avançado ${pt.roundLabel} 4`, `Iniciante ${pt.roundLabel} 7`, `Intermediário ${pt.roundLabel} 4`].sort(),
    );
  });
});
