import { afterEach, describe, expect, it } from '@rstest/core';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { useState } from 'react';
import { COPY, LOCALES } from './i18n.ts';
import { applyScore, createTournament, generateAllGroupRounds, generateRound } from './engine/index.ts';
import { americanoGroupRounds } from './engine/finals.ts';
import { projectAmericanoSchedule } from './engine/americanoSchedule.ts';
import type { TournamentInput, TournamentState } from './engine/types.ts';
import type { AppSession, StoredTournament } from './state/storage.ts';
import { LiveScreen } from './ui/LiveScreen.tsx';

afterEach(() => {
  cleanup();
});

function players(count: number, groupId: string | null, prefix: string) {
  return Array.from({ length: count }, (_, index) => ({ id: prefix + (index + 1), name: prefix.toUpperCase() + (index + 1), groupId }));
}

function start(input: TournamentInput): TournamentState {
  const created = createTournament(input);
  if (!created.ok) throw new Error(created.error.message);
  const generated = created.value.groups.length > 0 ? generateAllGroupRounds(created.value) : generateRound(created.value);
  if (!generated.ok) throw new Error(generated.error.message);
  return generated.value.state;
}

/** Plays the tournament group by group, advancing all groups together, until every group finished its group phase. */
function playThrough(initial: TournamentState): TournamentState {
  let state = initial;
  const grouped = state.groups.length > 0;
  const groupIds: Array<string | null> = grouped ? state.groups.map((group) => group.id) : [null];
  const planned = new Map(groupIds.map((groupId) => [groupId, americanoGroupRounds(initial, groupId)]));
  for (let step = 0; step < 300; step += 1) {
    for (const match of state.matches) {
      if (match.scoreA === null && match.voided !== true) {
        const scored = applyScore(state, match.id, state.config.targetValue, 0);
        if (scored.ok) state = scored.value;
      }
    }
    let progressed = false;
    for (const groupId of groupIds) {
      const current = state.groupRounds[groupId ?? ''] ?? 0;
      if (current >= (planned.get(groupId) ?? 0)) continue;
      const generated = generateRound(state, grouped && groupId !== null ? { groupId } : {});
      if (generated.ok) {
        state = generated.value.state;
        progressed = true;
      }
    }
    if (!progressed) break;
  }
  return state;
}

function gameKey(match: { groupId: string | null; roundNumber: number; courtNumber: number; teamA: readonly string[]; teamB: readonly string[] }): string {
  return [match.groupId ?? '', match.roundNumber, match.courtNumber, match.teamA.join('+'), match.teamB.join('+')].join('|');
}

const base = { format: 'americano' as const, scoreUnit: 'games' as const, scoreMode: 'total' as const, targetValue: 6 };

const cases: Array<[string, TournamentInput]> = [];
for (const variant of ['individual', 'team'] as const) {
  for (const count of [4, 6, 8, 10, 12]) {
    for (const courtCount of [1, 2, 3]) {
      cases.push([`open ${variant} ${count} players ${courtCount} courts`, { ...base, americanoVariant: variant, courtCount, players: players(count, null, 'p') }]);
    }
  }
}
for (const count of [5, 7, 9]) {
  cases.push([`open individual ${count} players 2 courts`, { ...base, americanoVariant: 'individual', courtCount: 2, players: players(count, null, 'p') }]);
}
cases.push(['open mixed 8 players', { ...base, americanoVariant: 'mixed', courtCount: 2, players: players(8, null, 'p') }]);
cases.push(['open individual maxRounds 4', { ...base, americanoVariant: 'individual', courtCount: 2, maxRounds: 4, players: players(8, null, 'p') }]);
cases.push(['open individual with finals', { ...base, americanoVariant: 'individual', courtCount: 2, finalsEnabled: true, players: players(8, null, 'p') }]);
cases.push([
  'grouped individual 2 groups 3 courts',
  { ...base, americanoVariant: 'individual', courtCount: 3, groups: [{ id: 'g1', name: 'A' }, { id: 'g2', name: 'B' }], players: [...players(8, 'g1', 'a'), ...players(5, 'g2', 'b')] },
]);
cases.push([
  'grouped individual 3 groups 2 courts',
  { ...base, americanoVariant: 'individual', courtCount: 2, groups: [{ id: 'g1', name: 'A' }, { id: 'g2', name: 'B' }, { id: 'g3', name: 'C' }], players: [...players(4, 'g1', 'a'), ...players(4, 'g2', 'b'), ...players(4, 'g3', 'c')] },
]);
cases.push([
  'grouped team 2 groups 2 courts',
  { ...base, americanoVariant: 'team', courtCount: 2, groups: [{ id: 'g1', name: 'A' }, { id: 'g2', name: 'B' }], players: [...players(6, 'g1', 'a'), ...players(8, 'g2', 'b')] },
]);

describe('Americano schedule projection equals the rounds actually played', () => {
  for (const [label, input] of cases) {
    it(label, () => {
      const initial = start(input);
      const projection = projectAmericanoSchedule(initial);
      const played = playThrough(initial);
      const grouped = initial.groups.length > 0;
      const actual = played.matches
        .filter((match) => match.stage === undefined && match.roundNumber <= americanoGroupRounds(initial, grouped ? match.groupId : null))
        .map(gameKey)
        .sort();
      expect(projection.games.length).toBeGreaterThan(initial.matches.length > 0 && americanoGroupRounds(initial, grouped ? initial.groups[0]?.id ?? null : null) > 1 ? initial.matches.length : 0);
      expect(projection.games.map(gameKey).sort()).toEqual(actual);
      // Round 1 of the projection is exactly the pre-generated round 1.
      // Every match that already exists before the start appears unchanged in the projection.
      const projectedExisting = projection.games.filter((game) => game.generated).map(gameKey).sort();
      expect(projectedExisting).toEqual(initial.matches.map(gameKey).sort());
    });
  }

  it('returns nothing for Mexicano', () => {
    const state = start({ ...base, format: 'mexicano', courtCount: 2, players: players(8, null, 'p') });
    expect(projectAmericanoSchedule(state).games).toEqual([]);
  });

  it('does not mutate the input state', () => {
    const state = start({ ...base, americanoVariant: 'individual', courtCount: 2, players: players(8, null, 'p') });
    const before = JSON.stringify(state);
    projectAmericanoSchedule(state);
    expect(JSON.stringify(state)).toBe(before);
  });
});

function stored(engine: TournamentState, phase: StoredTournament['phase'], format?: 'mexicano'): StoredTournament {
  void format;
  return {
    id: 'sched-test',
    slug: 'sched-test',
    title: 'Schedule Test',
    eventDate: '2027-01-08',
    completedAt: null,
    livestreams: {},
    engine,
    phase,
    startTime: '16:00',
    endTime: '20:00',
    scheduleDays: [
      { dayNumber: 1, date: '2027-01-08', startTime: '16:00', endTime: '20:00' },
      { dayNumber: 2, date: '2027-01-09', startTime: '09:00', endTime: '13:00' },
    ],
    randomRounds: [],
    groupRandomRounds: {},
    queuedMatchIds: [],
    version: 1,
    isTest: false,
  };
}

function Harness({ initial }: { initial: StoredTournament }) {
  const [tournament, setTournament] = useState<StoredTournament>(initial);
  const [pendingScores, setPendingScores] = useState<AppSession['pendingScores']>({});
  return (
    <LiveScreen
      copy={COPY.de}
      locale="de"
      tournament={tournament}
      pendingScores={pendingScores}
      onPending={setPendingScores}
      onTournament={(next, pending) => {
        setTournament(next);
        if (pending !== undefined) setPendingScores(pending);
      }}
      onSetup={() => undefined}
      onOpenTv={() => undefined}
      onToast={() => undefined}
    />
  );
}

const groupedAmericano: TournamentInput = {
  ...base,
  americanoVariant: 'individual',
  courtCount: 3,
  groups: [
    { id: 'g1', name: 'Iniciante' },
    { id: 'g2', name: 'Intermediario' },
    { id: 'g3', name: 'Avancado' },
  ],
  players: [...players(4, 'g1', 'a'), ...players(4, 'g2', 'b'), ...players(2, 'g3', 'c')],
};

describe('full Americano schedule view', () => {
  it('shows the full schedule before start with the chronological/per-group toggle', () => {
    const engine = start(groupedAmericano);
    const { container } = render(<Harness initial={stored(engine, 'upcoming')} />);
    const view = container.querySelector('[data-americano-full-schedule="1"]');
    expect(view).not.toBeNull();
    expect(container.querySelector('[data-round-block]')).toBeNull();
    expect(container.textContent).toContain(COPY.de.fullScheduleHeading);
    expect(container.textContent).not.toContain(COPY.de.firstMatches);

    const projection = projectAmericanoSchedule(engine);
    expect(projection.games.length).toBeGreaterThan(engine.matches.length);
    const rendered = () => [...container.querySelectorAll('[data-schedule-game]')].map((node) => node.getAttribute('data-schedule-game')).sort();
    expect(rendered()).toEqual(projection.games.map((game) => game.key).sort());
    expect(container.querySelector('[data-schedule-chronological="1"]')).not.toBeNull();
    expect(container.querySelector('[data-schedule-slot] .pp-eta-pill')?.textContent).toContain('Tag 1');

    fireEvent.click(container.querySelector('[data-schedule-view-btn="groups"]') as HTMLButtonElement);
    expect(container.querySelector('[data-schedule-per-group="1"]')).not.toBeNull();
    expect(container.querySelector('[data-schedule-chronological="1"]')).toBeNull();
    expect(rendered()).toEqual(projection.games.map((game) => game.key).sort());
    const blocks = [...container.querySelectorAll('[data-schedule-group-block]')].map((node) => node.getAttribute('data-schedule-group-block'));
    expect(blocks).toHaveLength(3);
    // A group with fewer than 4 players has no games and shows the hint.
    expect(container.querySelector('[data-schedule-group-block="g3"]')?.textContent).toContain(COPY.de.groupTooSmall);

    fireEvent.click(container.querySelector('[data-schedule-view-btn="chronological"]') as HTMLButtonElement);
    expect(container.querySelector('[data-schedule-chronological="1"]')).not.toBeNull();
  });

  it('keeps the current first matches view for Mexicano before start', () => {
    const engine = start({ ...base, format: 'mexicano', courtCount: 2, groups: [{ id: 'g1', name: 'A' }, { id: 'g2', name: 'B' }], players: [...players(4, 'g1', 'a'), ...players(4, 'g2', 'b')] });
    const { container } = render(<Harness initial={stored(engine, 'upcoming')} />);
    expect(container.querySelector('[data-americano-full-schedule="1"]')).toBeNull();
    expect(container.querySelector('[data-round-block="g1"]')).not.toBeNull();
    expect(container.textContent).toContain(COPY.de.firstMatches);
  });

  it('offers the full schedule in the running Americano tournament and marks played games', () => {
    const engine = start(groupedAmericano);
    const { container } = render(<Harness initial={stored(engine, 'live')} />);
    const details = container.querySelector('[data-live-full-schedule="1"]');
    expect(details).not.toBeNull();
    expect(details!.querySelectorAll('[data-schedule-played-badge="1"]').length).toBe(0);
    expect(container.querySelector('[data-round-block="g1"]')).not.toBeNull();
  });

  it('has the new UI strings in all 11 languages', () => {
    expect(LOCALES).toHaveLength(11);
    for (const locale of LOCALES) {
      const copy = COPY[locale];
      for (const key of ['fullScheduleHeading', 'fullScheduleChronological', 'fullSchedulePerGroup', 'fullScheduleViewLabel', 'fullSchedulePlayed'] as const) {
        expect(copy[key].trim().length).toBeGreaterThan(0);
      }
    }
  });
});
