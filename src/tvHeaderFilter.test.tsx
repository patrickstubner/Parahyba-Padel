import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, rs } from '@rstest/core';
import { App } from './App.tsx';
import { COPY } from './i18n.ts';
import { SESSION_KEY } from './state/storage.ts';

const pt = COPY['pt-BR'];

interface Group {
  id: string;
  name: string;
}

interface Engine {
  matches: Array<{ id: string; groupId: string | null; courtNumber: number | null; roundNumber: number }>;
  groups: Group[];
  players: Array<{ id: string; name: string; groupId: string | null }>;
  groupRounds: Record<string, number>;
}

function readSession(): { tournament: { engine: Engine } } {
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

/** Setup order Intermediário, Iniciante, Avançado (alphabetical would be different). */
function arrangeThreeGroupsAgainstAlphabet() {
  writeEngine((engine) => {
    const byId = new Map(engine.groups.map((group) => [group.id, group]));
    engine.groups = [byId.get('g-intermediario')!, byId.get('g-iniciante')!, byId.get('g-avancado')!];
  });
}

/** Adds a fourth group "Master" at the end of the setup order by splitting off players of the last group. */
function addFourthGroup() {
  writeEngine((engine) => {
    const last = engine.groups[engine.groups.length - 1]!;
    engine.groups = [...engine.groups, { id: 'g-master', name: 'Master' }];
    const members = engine.players.filter((player) => player.groupId === last.id);
    for (const player of members.slice(0, 2)) {
      player.groupId = 'g-master';
    }
    engine.groupRounds = { ...engine.groupRounds, 'g-master': engine.groupRounds[last.id] ?? 1 };
  });
}

function openTv() {
  render(<App />);
  fireEvent.click(document.querySelector('[data-tournament-tv="1"]') as HTMLElement);
  const tv = document.querySelector('[data-tv-mode="1"]') as HTMLElement;
  expect(tv).not.toBeNull();
  return tv;
}

function visibleStandingsGroups(tv: HTMLElement): string[] {
  return [...tv.querySelectorAll('[data-tv-standings-group]')].map((node) => node.getAttribute('data-tv-standings-group') ?? '');
}

describe('TV mode header and page-wide group filter', () => {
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

  it('removes the separate TV mode status row and shows the live-sync indicator in the header actions', async () => {
    startThreeGroups();
    const tv = openTv();
    expect(tv.textContent).not.toContain(pt.tvHeading);
    const header = document.querySelector('[data-app-header="1"]') as HTMLElement;
    const actions = header.querySelector('.pp-header-actions') as HTMLElement;
    await waitFor(() => expect(document.querySelectorAll('[data-live-sync]').length).toBe(1));
    const indicators = document.querySelectorAll('[data-live-sync]');
    expect(actions.contains(indicators[0]!)).toBe(true);
    expect(actions.querySelector('[data-header-live-sync="1"] [data-live-sync]')).not.toBeNull();
    // The indicator sits before the language selector inside the header actions.
    const langWrap = actions.querySelector('.pp-lang-wrap') as HTMLElement;
    expect(indicators[0]!.compareDocumentPosition(langWrap) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(tv.querySelector('[data-live-sync]')).toBeNull();
  });

  it('does not show the header live-sync indicator outside TV mode', () => {
    startThreeGroups();
    render(<App />);
    expect(document.querySelector('[data-header-live-sync="1"]')).toBeNull();
  });

  it('renders the group filter directly below the header, outside the standings card, only with more than one group', () => {
    startThreeGroups();
    arrangeThreeGroupsAgainstAlphabet();
    const tv = openTv();
    const filter = tv.querySelector('[data-tv-group-filter="1"]') as HTMLElement;
    expect(filter).not.toBeNull();
    expect(tv.firstElementChild).toBe(filter);
    expect(filter.closest('.pp-card')).toBeNull();
    const standingsCard = tv.querySelector('.pp-card') as HTMLElement;
    expect(standingsCard.querySelector('button')).toBeNull();
    expect(standingsCard.querySelector('select')).toBeNull();
  });

  it('hides the group filter for tournaments without groups', () => {
    startOpen();
    const tv = openTv();
    expect(tv.querySelector('[data-tv-group-filter="1"]')).toBeNull();
    expect(tv.querySelector('select')).toBeNull();
  });

  it('offers pills and the compact controls for up to three groups, in setup order, and filters the whole page', () => {
    startThreeGroups();
    arrangeThreeGroupsAgainstAlphabet();
    const tv = openTv();
    const filter = tv.querySelector('[data-tv-group-filter="1"]') as HTMLElement;
    expect(filter.classList.contains('is-compact')).toBe(false);
    const pills = [...filter.querySelectorAll('[data-tv-group-pills="1"] button')].map((button) => button.textContent ?? '');
    expect(pills).toEqual([pt.allGroups, 'Intermediário', 'Iniciante', 'Avançado']);
    const options = [...filter.querySelectorAll('[data-tv-group-select="1"] option')].map((option) => option.textContent ?? '');
    expect(options).toEqual([pt.tvChooseGroup, 'Intermediário', 'Iniciante', 'Avançado']);
    expect(visibleStandingsGroups(tv)).toEqual(['g-intermediario', 'g-iniciante', 'g-avancado']);

    const iniciantePill = [...filter.querySelectorAll('[data-tv-group-pills="1"] button')].find((button) => button.textContent === 'Iniciante') as HTMLElement;
    fireEvent.click(iniciantePill);
    expect(visibleStandingsGroups(tv)).toEqual(['g-iniciante']);
    const liveGroups = [...tv.querySelectorAll('[data-tv-live-group]')].map((node) => node.textContent ?? '');
    expect(liveGroups.length).toBeGreaterThan(0);
    for (const label of liveGroups) {
      expect(label).toContain('Iniciante');
    }
    // Pill and compact controls stay in sync.
    expect((filter.querySelector('[data-tv-group-select="1"]') as HTMLSelectElement).value).toBe('g-iniciante');
    expect((filter.querySelector('[data-tv-group-all="1"]') as HTMLElement).classList.contains('is-active')).toBe(false);

    fireEvent.click(filter.querySelector('[data-tv-group-all="1"]') as HTMLElement);
    expect(visibleStandingsGroups(tv)).toEqual(['g-intermediario', 'g-iniciante', 'g-avancado']);
    expect((filter.querySelector('[data-tv-group-select="1"]') as HTMLSelectElement).value).toBe('');
  });

  it('uses the compact "All groups" button plus single-group dropdown for more than three groups', () => {
    startThreeGroups();
    arrangeThreeGroupsAgainstAlphabet();
    addFourthGroup();
    const tv = openTv();
    const filter = tv.querySelector('[data-tv-group-filter="1"]') as HTMLElement;
    expect(filter.classList.contains('is-compact')).toBe(true);
    const allButton = filter.querySelector('[data-tv-group-all="1"]') as HTMLButtonElement;
    const select = filter.querySelector('[data-tv-group-select="1"]') as HTMLSelectElement;
    expect(allButton.textContent).toBe(pt.allGroups);
    expect(allButton.classList.contains('is-active')).toBe(true);
    expect(select.value).toBe('');
    expect(select.options[0]!.textContent).toBe(pt.tvChooseGroup);
    expect([...select.options].slice(1).map((option) => option.textContent)).toEqual(['Intermediário', 'Iniciante', 'Avançado', 'Master']);
    expect(visibleStandingsGroups(tv)).toEqual(['g-intermediario', 'g-iniciante', 'g-avancado', 'g-master']);

    fireEvent.change(select, { target: { value: 'g-avancado' } });
    expect(visibleStandingsGroups(tv)).toEqual(['g-avancado']);
    expect(allButton.classList.contains('is-active')).toBe(false);
    expect(select.classList.contains('is-active')).toBe(true);

    // One click on "All groups" returns to all groups.
    fireEvent.click(allButton);
    expect(visibleStandingsGroups(tv)).toEqual(['g-intermediario', 'g-iniciante', 'g-avancado', 'g-master']);
    expect(allButton.classList.contains('is-active')).toBe(true);
    expect(select.value).toBe('');

    // Choosing the neutral placeholder also returns to all groups.
    fireEvent.change(select, { target: { value: 'g-master' } });
    expect(visibleStandingsGroups(tv)).toEqual(['g-master']);
    fireEvent.change(select, { target: { value: '' } });
    expect(visibleStandingsGroups(tv)).toEqual(['g-intermediario', 'g-iniciante', 'g-avancado', 'g-master']);
  });
});
