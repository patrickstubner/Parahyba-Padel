import { afterEach, describe, expect, it } from '@rstest/core';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { useState } from 'react';
import { applyScore, createTournament, generateRound } from './engine/index.ts';
import type { TournamentDay, TournamentInput } from './engine/types.ts';
import { COPY } from './i18n.ts';
import { buildResultsGraphicContent } from './lib/resultsGraphic.ts';
import type { StoredTournament } from './state/storage.ts';
import { emptyDraft, type SetupDraft } from './state/templates.ts';
import { flyerContentFromDraft } from './ui/FlyerGeneratorCard.tsx';
import { LiveScreen } from './ui/LiveScreen.tsx';
import { PreStartPreview } from './ui/PreStartPreview.tsx';
import { SetupScreen } from './ui/SetupScreen.tsx';
import { TvScreen } from './ui/TvScreen.tsx';

afterEach(cleanup);

function buildTwoDayTournament(): StoredTournament {
  const input: TournamentInput = {
    format: 'mexicano',
    americanoVariant: 'team',
    mexicanoOption: 'team',
    scoreUnit: 'games',
    scoreMode: 'total',
    targetValue: 6,
    maxRounds: null,
    groups: [],
    players: [
      { id: 'p1', name: 'Ana Silva', groupId: null },
      { id: 'p2', name: 'Bia Costa', groupId: null },
      { id: 'p3', name: 'Caio Lima', groupId: null },
      { id: 'p4', name: 'Davi Melo', groupId: null },
      { id: 'p5', name: 'Eva Rocha', groupId: null },
      { id: 'p6', name: 'Filipe Cruz', groupId: null },
      { id: 'p7', name: 'Gabi Nunes', groupId: null },
      { id: 'p8', name: 'Hugo Alves', groupId: null },
    ],
    courts: [
      { number: 1, name: 'Quadra 1', closed: false, priority: 1 },
      { number: 2, name: 'Quadra 2', closed: false, priority: 2 },
    ],
    courtPriorities: {},
  };
  const created = createTournament(input);
  if (!created.ok) throw new Error(created.error.message);

  // Round 1 (Day 1, 09:00-09:30 fits 1 round of ~22 min)
  const r1 = generateRound(created.value);
  if (!r1.ok) throw new Error(r1.error.message);
  let state = r1.value.state;
  const [m1, m2] = r1.value.round.matches;
  const s1 = applyScore(state, m1!.id, 6, 0);
  if (!s1.ok) throw new Error(s1.error.message);
  state = s1.value;
  const s2 = applyScore(state, m2!.id, 4, 2);
  if (!s2.ok) throw new Error(s2.error.message);
  state = s2.value;

  // Round 2 (Day 2, starts 10:00)
  const r2 = generateRound(state);
  if (!r2.ok) throw new Error(r2.error.message);
  state = r2.value.state;
  for (const match of r2.value.round.matches) {
    const isAnaTeamA = match.teamA.includes('p1');
    const res = applyScore(state, match.id, isAnaTeamA ? 1 : 5, isAnaTeamA ? 5 : 1);
    if (!res.ok) throw new Error(res.error.message);
    state = res.value;
  }

  const scheduleDays: TournamentDay[] = [
    { dayNumber: 1, date: '2027-02-06', startTime: '09:00', endTime: '09:30' },
    { dayNumber: 2, date: '2027-02-07', startTime: '10:00', endTime: '13:00' },
  ];

  return {
    id: 'weekend-open',
    slug: 'weekend-open',
    title: 'Weekend Team Open',
    eventDate: '2027-02-06',
    completedAt: null,
    livestreams: {},
    engine: state,
    phase: 'live',
    startTime: '09:00',
    endTime: '09:30',
    scheduleDays,
    randomRounds: [],
    groupRandomRounds: {},
    queuedMatchIds: [],
    version: 2,
    isTest: false,
  };
}

function SetupHarness({ initial }: { initial: SetupDraft }) {
  const [draft, setDraft] = useState(initial);
  return (
    <SetupScreen
      copy={COPY.en}
      locale="en"
      draft={draft}
      templates={[]}
      selectedTemplate=""
      startBlock=""
      mergeOpen={false}
      mergeSel={[]}
      mergeName=""
      onChange={setDraft}
      onSelectTemplate={() => {}}
      onSaveTemplate={() => {}}
      onDeleteTemplate={() => {}}
      onPrepare={() => {}}
      onToast={() => {}}
      onMergeToggle={() => {}}
      onMergeAll={() => {}}
      onMergeName={() => {}}
      onMergeConfirm={() => {}}
      onMergeWithout={() => {}}
      onMergeClose={() => {}}
    />
  );
}

describe('Multi-day tournaments UI (Issue #115)', () => {
  it('lets organizers add, edit, validate, and remove extra tournament days in Setup', () => {
    const draft = emptyDraft('2027-02-06');
    const { container } = render(<SetupHarness initial={draft} />);

    // Single-day initially: no extra day editor
    expect(container.querySelector('[data-multiday-editor="1"]')).toBeNull();
    const addBtn = container.querySelector<HTMLButtonElement>('[data-add-tournament-day="1"]');
    expect(addBtn).not.toBeNull();

    // Add Day 2 -> defaults to next calendar day (2027-02-07)
    fireEvent.click(addBtn!);
    const day2Date = container.querySelector<HTMLInputElement>('[data-multiday-date="2"]');
    expect(day2Date?.value).toBe('2027-02-07');
    expect(container.querySelector('[data-multiday-summary="1"]')?.textContent).toContain('2');

    // Add Day 3 -> defaults to 2027-02-08
    fireEvent.click(container.querySelector<HTMLButtonElement>('[data-add-tournament-day="1"]')!);
    expect(container.querySelector<HTMLInputElement>('[data-multiday-date="3"]')?.value).toBe('2027-02-08');
    expect(container.querySelector('[data-multiday-summary="1"]')?.textContent).toContain('3');

    // Remove Day 2 -> Day 3 renumbers cleanly to Day 2
    fireEvent.click(container.querySelector<HTMLButtonElement>('[data-remove-tournament-day="2"]')!);
    expect(container.querySelector('[data-multiday-row="3"]')).toBeNull();
    expect(container.querySelector<HTMLInputElement>('[data-multiday-date="2"]')?.value).toBe('2027-02-08');

    // Remove remaining extra day -> returns cleanly to single-day setup
    fireEvent.click(container.querySelector<HTMLButtonElement>('[data-remove-tournament-day="2"]')!);
    expect(container.querySelector('[data-multiday-editor="1"]')).toBeNull();
  });

  it('uses the same date and time field layout for every day and edits each day independently', () => {
    const c = COPY.en;
    const { container } = render(<SetupHarness initial={emptyDraft('2027-02-06')} />);
    fireEvent.click(container.querySelector<HTMLButtonElement>('[data-add-tournament-day="1"]')!);
    fireEvent.click(container.querySelector<HTMLButtonElement>('[data-add-tournament-day="1"]')!);

    const groups = [...container.querySelectorAll('.pp-datetime')];
    expect(groups).toHaveLength(3);
    groups.forEach((group, index) => {
      const fields = [...group.children];
      expect(fields.map((field) => field.querySelector('input')?.type)).toEqual(['date', 'time', 'time']);
      expect(fields.map((field) => field.querySelector('.pp-label')?.textContent)).toEqual([
        c.dateCalendar,
        c.startTime,
        c.endTimeOptional,
      ]);
      expect(fields[0]?.classList.contains('pp-datetime-date')).toBe(true);
      const dayLabel = c.multiDayDayLabel.replace('{n}', String(index + 1));
      expect(fields.map((field) => field.querySelector('input')?.getAttribute('aria-label'))).toEqual(
        [c.dateCalendar, c.startTime, c.endTimeOptional].map((label) =>
          index === 0 ? label : dayLabel + ' · ' + label,
        ),
      );
    });

    const values = [
      ['2027-02-06', '09:00', '18:00'],
      ['2027-02-07', '10:00', '17:00'],
      ['2027-02-08', '11:00', '16:00'],
    ];
    groups.forEach((group, index) => {
      [...group.querySelectorAll('input')].forEach((input, field) => {
        fireEvent.change(input, { target: { value: values[index]![field]! } });
      });
    });
    const readValues = () =>
      [...container.querySelectorAll('.pp-datetime')].map((group) =>
        [...group.querySelectorAll('input')].map((input) => input.value),
      );
    expect(readValues()).toEqual(values);

    fireEvent.change(groups[0]!.querySelectorAll('input')[2]!, { target: { value: '' } });
    expect(readValues()[0]).toEqual(['2027-02-06', '09:00', '']);
    expect(readValues().slice(1)).toEqual(values.slice(1));
    expect(container.querySelectorAll('[data-remove-tournament-day]')).toHaveLength(2);
    expect(container.querySelector('[data-setup-datetime="1"]')).toBe(groups[0]);

    const css = readFileSync('src/App.css', 'utf8');
    expect(css).toMatch(/\.pp-datetime\s*\{\s*display:\s*grid;\s*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\);/);
    expect(css).toMatch(/\.pp-datetime\s*>\s*\.pp-datetime-date\s*\{\s*grid-column:\s*1\s*\/\s*-1;/);
    const gridDefinitions = [...css.matchAll(/\.pp-datetime\s*\{([^}]*)\}/g)]
      .map((match) => match[1]!)
      .filter((block) => block.includes('grid-template'));
    expect(gridDefinitions).toHaveLength(1);
  });

  it('shows current day badge, planned day+time on rounds, and switches Standings between Overall and Day 1 / Day 2', () => {
    const tournament = buildTwoDayTournament();
    const { container } = render(
      <LiveScreen
        copy={COPY.en}
        locale="en"
        tournament={tournament}
        pendingScores={{}}
        spectator
        onTournament={() => {}}
        onPending={() => {}}
        onSetup={() => {}}
        onToast={() => {}}
      />,
    );

    // Header badge shows Day 2 of 2 (since currentRound is Round 2 on Day 2)
    const dayBadge = container.querySelector('[data-multiday-badge="1"]');
    expect(dayBadge?.textContent).toContain('Day 2 of 2');

    // Current round header displays planned Day 2 + time (~10:00)
    const roundSlot = container.querySelector('[data-round-day-slot="2"]');
    expect(roundSlot?.textContent).toContain('Day 2');
    expect(roundSlot?.textContent).toContain('10:00');

    // Standings defaults to Overall cumulative standings (each team played 2 matches)
    const dayPills = container.querySelector('[data-standings-day-pills="1"]');
    expect(dayPills).not.toBeNull();
    const playedCellsOverall = [...container.querySelectorAll('[data-standings="1"] [data-cell-played="1"]')].map(
      (cell) => cell.textContent?.trim(),
    );
    expect(playedCellsOverall).toEqual(['2', '2', '2', '2']);

    // Switch to Day 1 -> each team played 1 match and Ana/Bia lead with 6 points
    fireEvent.click(container.querySelector<HTMLButtonElement>('[data-standings-day="1"]')!);
    const firstRowDay1 = container.querySelector('[data-standings="1"] tbody tr');
    expect(firstRowDay1?.textContent).toContain('Ana Silva / Bia Costa');
    expect(firstRowDay1?.textContent).toContain('6');
    const playedCellsDay1 = [...container.querySelectorAll('[data-standings="1"] [data-cell-played="1"]')].map(
      (cell) => cell.textContent?.trim(),
    );
    expect(playedCellsDay1).toEqual(['1', '1', '1', '1']);

    // Switch to Day 2 -> Ana/Bia scored only 1 point on Day 2 so another team leads Day 2
    fireEvent.click(container.querySelector<HTMLButtonElement>('[data-standings-day="2"]')!);
    const firstRowDay2 = container.querySelector('[data-standings="1"] tbody tr');
    expect(firstRowDay2?.textContent).not.toContain('Ana Silva / Bia Costa');
  });

  it('hides multi-day badges and day standings tabs on single-day tournaments', () => {
    const singleDay: StoredTournament = { ...buildTwoDayTournament(), scheduleDays: undefined };
    const { container } = render(
      <LiveScreen
        copy={COPY.en}
        locale="en"
        tournament={singleDay}
        pendingScores={{}}
        spectator
        onTournament={() => {}}
        onPending={() => {}}
        onSetup={() => {}}
        onToast={() => {}}
      />,
    );
    expect(container.querySelector('[data-multiday-badge="1"]')).toBeNull();
    expect(container.querySelector('[data-standings-day-pills="1"]')).toBeNull();
  });

  it('renders multi-day schedule breakdown on PreStartPreview, TV mode day badge, and flyer/results date ranges', () => {
    const tournament = buildTwoDayTournament();

    const pre = render(
      <PreStartPreview
        copy={COPY.en}
        locale="en"
        tournament={{ ...tournament, phase: 'upcoming' }}
      />,
    );
    expect(pre.container.querySelector('[data-pre-start-multiday="1"]')).not.toBeNull();
    expect(pre.container.querySelector('[data-pre-start-day="1"]')?.textContent).toContain('Day 1');
    expect(pre.container.querySelector('[data-pre-start-day="2"]')?.textContent).toContain('Day 2');
    pre.unmount();

    const tv = render(<TvScreen copy={COPY.en} tournament={tournament} />);
    expect(tv.container.querySelector('[data-tv-day-badge="1"]')?.textContent).toContain('Day 2 of 2');
    expect(tv.container.textContent).toContain(COPY.en.multiDayStandingsOverallLabel);
    expect(tv.container.querySelector('[data-tv-next-eta="1"]')?.textContent).toContain('Day 2');
    tv.unmount();

    const draft: SetupDraft = {
      ...emptyDraft('2027-02-06'),
      title: 'Weekend Team Open',
      scheduleDays: [{ dayNumber: 2, date: '2027-02-07', startTime: '10:00', endTime: '13:00' }],
    };
    const flyer = flyerContentFromDraft(COPY.en, 'en', draft, '');
    expect(flyer.dateText).toContain('6');
    expect(flyer.dateText).toContain('7');

    const results = buildResultsGraphicContent({
      copy: COPY.en,
      locale: 'en',
      title: tournament.title,
      eventDate: tournament.eventDate,
      scheduleDays: tournament.scheduleDays,
      state: tournament.engine,
      showStandings: true,
      publicLink: null,
    });
    expect(results.dateText).toContain('6');
    expect(results.dateText).toContain('7');
  });
});
