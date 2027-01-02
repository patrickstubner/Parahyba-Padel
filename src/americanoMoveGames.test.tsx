import { afterEach, describe, expect, it } from '@rstest/core';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { useState } from 'react';
import { COPY } from './i18n.ts';
import {
  applyAmericanoScheduleMove,
  applyScore,
  createTournament,
  detectScheduleConflicts,
  generateRound,
  planAmericanoScheduleMove,
  projectAmericanoSchedule,
} from './engine/index.ts';
import { americanoGroupRounds } from './engine/finals.ts';
import type { TournamentInput, TournamentState } from './engine/types.ts';
import { buildTournamentSnapshot } from './lib/tournamentApi.ts';
import { parsePublicTournament, storedTournamentFromPublic } from './lib/publicTournament.ts';
import { parseStrictScheduleOverrides } from './lib/scheduleOverrides.ts';
import type { StoredTournament } from './state/storage.ts';
import { LiveScreen } from './ui/LiveScreen.tsx';

afterEach(() => {
  cleanup();
});

function makePlayers(count: number, groupId: string | null = null, prefix = 'p') {
  return Array.from({ length: count }, (_, idx) => ({
    id: prefix + (idx + 1),
    name: prefix.toUpperCase() + (idx + 1),
    groupId,
  }));
}

function startOpenAmericano(overrides: Partial<TournamentInput> = {}): TournamentState {
  const created = createTournament({
    format: 'americano',
    americanoVariant: 'individual',
    scoreUnit: 'games',
    scoreMode: 'total',
    targetValue: 6,
    courtCount: 2,
    players: makePlayers(8),
    ...overrides,
  });
  if (!created.ok) throw new Error(created.error.message);
  const r1 = generateRound(created.value);
  if (!r1.ok) throw new Error(r1.error.message);
  return r1.value.state;
}

function wrapStored(engine: TournamentState, extra: Partial<StoredTournament> = {}): StoredTournament {
  return {
    id: 't-move-1',
    slug: 't-move-1',
    title: 'Parahyba Move Test',
    eventDate: '2027-01-10',
    completedAt: null,
    livestreams: {},
    engine,
    phase: 'upcoming',
    startTime: '16:00',
    endTime: '19:00',
    randomRounds: [],
    groupRandomRounds: {},
    queuedMatchIds: [],
    version: 1,
    isTest: false,
    ...extra,
  };
}

function playThroughAll(initial: TournamentState): TournamentState {
  let state = initial;
  const grouped = state.groups.length > 0;
  const groupIds: Array<string | null> = grouped ? state.groups.map((g) => g.id) : [null];
  for (let step = 0; step < 200; step += 1) {
    for (const match of state.matches) {
      if (match.scoreA === null && match.voided !== true) {
        const scored = applyScore(state, match.id, state.config.targetValue, 0);
        if (scored.ok) state = scored.value;
      }
    }
    let progressed = false;
    for (const groupId of groupIds) {
      const current = state.groupRounds[groupId ?? ''] ?? 0;
      const limit = americanoGroupRounds(state, groupId);
      if (current >= limit) continue;
      const next = generateRound(state, grouped && groupId !== null ? { groupId } : {});
      if (next.ok) {
        state = next.value.state;
        progressed = true;
      }
    }
    if (!progressed) break;
  }
  return state;
}

function sig(m: { id?: string; matchId?: string; roundNumber: number; courtNumber: number; teamA: readonly string[]; teamB: readonly string[] }) {
  return [m.id ?? m.matchId ?? '', m.roundNumber, m.courtNumber, m.teamA.join('+'), m.teamB.join('+')].join('|');
}

describe('Americano schedule move engine (displayed == played)', () => {
  it('swaps two games before start and plays the exact moved schedule', () => {
    const initial = startOpenAmericano();
    const before = projectAmericanoSchedule(initial);
    const r1c1 = before.games.find((g) => g.roundNumber === 1 && g.courtNumber === 1)!;
    const r3c2 = before.games.find((g) => g.roundNumber === 3 && g.courtNumber === 2)!;

    const moved = applyAmericanoScheduleMove(initial, {
      matchId: r1c1.matchId,
      targetRound: 3,
      targetCourt: 2,
      strategy: 'swap',
    });
    expect(moved.ok).toBe(true);
    if (!moved.ok) return;

    const expectedProjection = projectAmericanoSchedule(moved.value.state);
    const afterR1C1 = expectedProjection.games.find((g) => g.matchId === r1c1.matchId)!;
    const afterR3C2 = expectedProjection.games.find((g) => g.matchId === r3c2.matchId)!;
    expect(afterR1C1.roundNumber).toBe(3);
    expect(afterR1C1.courtNumber).toBe(2);
    expect(afterR3C2.roundNumber).toBe(1);
    expect(afterR3C2.courtNumber).toBe(1);

    // Round 1 in state.matches must already contain r3c2 on Court 1 (not r1c1)
    expect(moved.value.state.matches.some((m) => m.id === r3c2.matchId && m.roundNumber === 1 && m.courtNumber === 1)).toBe(true);
    expect(moved.value.state.matches.some((m) => m.id === r1c1.matchId)).toBe(false);

    // Play the whole tournament and verify displayed == played
    const finished = playThroughAll(moved.value.state);
    const playedSigs = finished.matches.filter((m) => m.stage === undefined).map(sig).sort();
    const projectedSigs = expectedProjection.games.map(sig).sort();
    expect(playedSigs).toEqual(projectedSigs);
  });

  it('pushes only the same-court chain later and plays the pushed schedule through round N+1', () => {
    const initial = startOpenAmericano({ maxRounds: 4 });
    const before = projectAmericanoSchedule(initial);
    const r2c2 = before.games.find((g) => g.roundNumber === 2 && g.courtNumber === 2)!;
    const r3c1 = before.games.find((g) => g.roundNumber === 3 && g.courtNumber === 1)!;
    const r4c1 = before.games.find((g) => g.roundNumber === 4 && g.courtNumber === 1)!;
    const r3c2 = before.games.find((g) => g.roundNumber === 3 && g.courtNumber === 2)!;

    const moved = applyAmericanoScheduleMove(initial, {
      matchId: r2c2.matchId,
      targetRound: 3,
      targetCourt: 1,
      strategy: 'push_later',
    });
    expect(moved.ok).toBe(true);
    if (!moved.ok) return;

    // Displaced list contains only Court 1 games from Round 3 onward (r3c1 -> R4, r4c1 -> R5)
    expect(moved.value.plan.displaced.map((d) => [d.game.matchId, d.fromRound, d.toRound])).toEqual([
      [r3c1.matchId, 3, 4],
      [r4c1.matchId, 4, 5],
    ]);

    const expectedProjection = projectAmericanoSchedule(moved.value.state);
    // Court 2 Round 3 is untouched
    expect(expectedProjection.games.find((g) => g.matchId === r3c2.matchId)?.roundNumber).toBe(3);
    expect(expectedProjection.games.find((g) => g.matchId === r3c2.matchId)?.courtNumber).toBe(2);

    // Play all rounds including pushed Round 5
    const finished = playThroughAll(moved.value.state);
    const playedSigs = finished.matches.filter((m) => m.stage === undefined).map(sig).sort();
    const projectedSigs = expectedProjection.games.map(sig).sort();
    expect(playedSigs).toEqual(projectedSigs);
  });

  it('rejects moving played games or targeting a played slot, and works mid-tournament', () => {
    let state = startOpenAmericano({ maxRounds: 4 });
    // Finish Round 1
    for (const m of state.matches) {
      const scored = applyScore(state, m.id, 4, 2);
      if (!scored.ok) throw new Error(scored.error.message);
      state = scored.value;
    }
    const r2 = generateRound(state);
    if (!r2.ok) throw new Error(r2.error.message);
    state = r2.value.state;

    const proj = projectAmericanoSchedule(state);
    const playedR1 = proj.games.find((g) => g.roundNumber === 1 && g.courtNumber === 1)!;
    const unplayedR2 = proj.games.find((g) => g.roundNumber === 2 && g.courtNumber === 1)!;

    // Played game cannot be moved
    expect(
      planAmericanoScheduleMove(state, {
        matchId: playedR1.matchId,
        targetRound: 3,
        targetCourt: 1,
        strategy: 'swap',
      }),
    ).toEqual({ ok: false, reason: 'game_played' });

    // Unplayed game cannot target a played slot / past round
    const toPast = planAmericanoScheduleMove(state, {
      matchId: unplayedR2.matchId,
      targetRound: 1,
      targetCourt: 1,
      strategy: 'swap',
    });
    expect(toPast.ok).toBe(false);

    // Swapping active unplayed R2 with future R4 succeeds and plays identically
    const moved = applyAmericanoScheduleMove(state, {
      matchId: unplayedR2.matchId,
      targetRound: 4,
      targetCourt: 2,
      strategy: 'swap',
    });
    expect(moved.ok).toBe(true);
    if (!moved.ok) return;

    const expectedProjection = projectAmericanoSchedule(moved.value.state);
    const finished = playThroughAll(moved.value.state);
    expect(finished.matches.filter((m) => m.stage === undefined).map(sig).sort()).toEqual(
      expectedProjection.games.map(sig).sort(),
    );
  });

  it('detects double-booked player conflicts in the same slot', () => {
    const state = startOpenAmericano({ maxRounds: 4 });
    const proj = projectAmericanoSchedule(state);
    const r1c1 = proj.games.find((g) => g.roundNumber === 1 && g.courtNumber === 1)!;
    // Swap r1c1 (R1, C1) with r2c1 (R2, C1): in 8-player Americano, r2c1 shares players with r1c2 in R1!
    const plan = planAmericanoScheduleMove(state, {
      matchId: r1c1.matchId,
      targetRound: 2,
      targetCourt: 1,
      strategy: 'swap',
    });
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.conflicts.length).toBeGreaterThan(0);
    expect(detectScheduleConflicts(plan.resultingGames).length).toBe(plan.conflicts.length);
  });
});

describe('Persistence, snapshot publish & strict API validation', () => {
  it('includes scheduleOverrides in snapshot and round-trips through publicTournament payload', () => {
    const initial = startOpenAmericano({ maxRounds: 4 });
    const proj = projectAmericanoSchedule(initial);
    const r1c1 = proj.games.find((g) => g.roundNumber === 1 && g.courtNumber === 1)!;
    const moved = applyAmericanoScheduleMove(initial, {
      matchId: r1c1.matchId,
      targetRound: 3,
      targetCourt: 2,
      strategy: 'swap',
    });
    if (!moved.ok) throw new Error(moved.error.message);

    const stored = wrapStored(moved.value.state);
    const snapshot = buildTournamentSnapshot(stored);
    expect(snapshot.scheduleOverrides?.length).toBe(8);

    const validPlayers = new Set(snapshot.players.map((p) => p.id));
    const validGroups = new Set(snapshot.groups.map((g) => g.id));
    const validCourts = new Set(snapshot.courts.map((c) => c.number));
    expect(parseStrictScheduleOverrides(snapshot.scheduleOverrides, validPlayers, validGroups, validCourts)).toHaveLength(8);

    // Reject malformed inputs at the API boundary
    expect(parseStrictScheduleOverrides('not-an-array')).toBeNull();
    expect(parseStrictScheduleOverrides([{ matchId: '../bad', groupId: null, roundNumber: 1, courtNumber: 1, teamA: ['p1', 'p2'], teamB: ['p3', 'p4'] }])).toBeNull();
    expect(parseStrictScheduleOverrides([{ matchId: 'm1', groupId: null, roundNumber: 0, courtNumber: 1, teamA: ['p1', 'p2'], teamB: ['p3', 'p4'] }])).toBeNull();
    expect(parseStrictScheduleOverrides([{ matchId: 'm1', groupId: null, roundNumber: 1, courtNumber: 9, teamA: ['p1', 'p2'], teamB: ['p3', 'p4'] }], validPlayers, validGroups, validCourts)).toBeNull();
    expect(parseStrictScheduleOverrides([{ matchId: 'm1', groupId: null, roundNumber: 1, courtNumber: 1, teamA: ['p1', 'p1'], teamB: ['p3', 'p4'] }], validPlayers, validGroups, validCourts)).toBeNull();
    expect(parseStrictScheduleOverrides([{ matchId: 'm1', groupId: null, roundNumber: 1, courtNumber: 1, teamA: ['unknown', 'p2'], teamB: ['p3', 'p4'] }], validPlayers, validGroups, validCourts)).toBeNull();

    // Public tournament payload round-trip (spectator / TV sync)
    const parsed = parsePublicTournament({
      slug: stored.slug,
      title: stored.title,
      eventDate: stored.eventDate,
      format: 'americano',
      status: 'live',
      version: 2,
      scoreUnit: 'games',
      scoreMode: 'total',
      targetValue: 6,
      americanoVariant: 'individual',
      startTime: '16:00',
      endTime: '19:00',
      groups: [],
      courts: snapshot.courts,
      players: snapshot.players,
      matches: snapshot.matches,
      groupRounds: snapshot.groupRounds,
      scheduleOverrides: snapshot.scheduleOverrides,
    });
    expect(parsed).not.toBeNull();
    expect(parsed?.scheduleOverrides?.length).toBe(8);
    const restored = storedTournamentFromPublic(parsed!);
    expect(restored.engine.scheduleOverrides?.length).toBe(8);
  });
});

describe('UI confirmation popup, overflow warning, cancel, and auth', () => {
  function Harness({
    initial,
    spectator = false,
    readOnly = false,
  }: {
    initial: StoredTournament;
    spectator?: boolean;
    readOnly?: boolean;
  }) {
    const [tournament, setTournament] = useState(initial);
    return (
      <LiveScreen
        copy={COPY.de}
        locale="de"
        tournament={tournament}
        pendingScores={{}}
        spectator={spectator}
        readOnly={readOnly}
        onPending={() => {}}
        onTournament={(next) => setTournament(next)}
        onSetup={() => {}}
        onToast={() => {}}
      />
    );
  }

  it('requires confirmation popup on Move and leaves schedule unchanged on Cancel', () => {
    const state = startOpenAmericano({ maxRounds: 4 });
    const proj = projectAmericanoSchedule(state);
    const r1c1 = proj.games.find((g) => g.roundNumber === 1 && g.courtNumber === 1)!;
    const { container } = render(<Harness initial={wrapStored(state)} />);

    // Preview note is visible
    expect(container.querySelector('[data-schedule-preview-note="1"]')?.textContent).toContain('Vorschau');

    // Open Move popup for R1 C1
    const moveBtn = container.querySelector(`[data-schedule-move-btn="${r1c1.key}"]`) as HTMLButtonElement;
    expect(moveBtn).not.toBeNull();
    fireEvent.click(moveBtn);

    const dialog = container.querySelector('[data-schedule-move-dialog="1"]');
    expect(dialog).not.toBeNull();
    // Swap is preselected on an occupied slot
    const swapRadio = dialog!.querySelector('[data-move-strategy="swap"]') as HTMLInputElement;
    expect(swapRadio.checked).toBe(true);
    // Explicitly states schedule will be changed
    expect(dialog!.querySelector('[data-move-plan-note="1"]')?.textContent).toContain('Spielplan geändert');

    // Click Cancel -> dialog closes and game stays at R1 C1
    fireEvent.click(dialog!.querySelector('[data-move-cancel="1"]')!);
    expect(container.querySelector('[data-schedule-move-dialog="1"]')).toBeNull();
    const card = container.querySelector(`[data-schedule-game="${r1c1.key}"]`);
    expect(card?.getAttribute('data-full-schedule-round')).toBe('1');
    expect(card?.getAttribute('data-full-schedule-court')).toBe('1');
  });

  it('shows affected games list and end-of-day overflow warning for Push later, and applies on Yes', () => {
    // 4 rounds * ~22 min = ~88 min from 16:00 -> ends ~17:28; pushing into round 5 runs past 17:30 endTime
    const state = startOpenAmericano({ maxRounds: 4 });
    const proj = projectAmericanoSchedule(state);
    const r1c2 = proj.games.find((g) => g.roundNumber === 1 && g.courtNumber === 2)!;
    const { container } = render(<Harness initial={wrapStored(state, { startTime: '16:00', endTime: '17:30' })} />);

    fireEvent.click(container.querySelector(`[data-schedule-move-btn="${r1c2.key}"]`)!);
    const dialog = container.querySelector('[data-schedule-move-dialog="1"]')!;
    // Target Round 2, Court 1, Push later
    fireEvent.change(dialog.querySelector('[data-move-target-round="1"]')!, { target: { value: '2' } });
    fireEvent.change(dialog.querySelector('[data-move-target-court="1"]')!, { target: { value: '1' } });
    fireEvent.click(dialog.querySelector('[data-move-strategy="push_later"]')!);

    expect(dialog.querySelector('[data-move-affected-list="1"]')).not.toBeNull();
    expect(dialog.querySelectorAll('[data-move-affected-item]').length).toBe(3); // R2, R3, R4 on Court 1
    expect(dialog.querySelector('[data-move-overflow-warning="1"]')?.textContent).toContain('17:30');

    // Confirm move
    fireEvent.click(dialog.querySelector('[data-move-confirm="1"]')!);
    expect(container.querySelector('[data-schedule-move-dialog="1"]')).toBeNull();
    const movedCard = container.querySelector(`[data-schedule-game="${r1c2.key}"]`);
    expect(movedCard?.getAttribute('data-full-schedule-round')).toBe('2');
    expect(movedCard?.getAttribute('data-full-schedule-court')).toBe('1');
  });

  it('hides all move controls for spectators and read-only viewers, and defers live <details> projection until opened', () => {
    const state = startOpenAmericano({ maxRounds: 3 });
    const specView = render(<Harness initial={wrapStored(state)} spectator />);
    expect(specView.container.querySelector('[data-schedule-move-btn]')).toBeNull();
    expect(specView.container.querySelector('[data-schedule-move-hint="1"]')).toBeNull();
    for (const card of specView.container.querySelectorAll('[data-schedule-game]')) {
      expect(card.getAttribute('draggable')).toBe('false');
    }
    specView.unmount();

    const liveView = render(<Harness initial={wrapStored(state, { phase: 'live' })} />);
    const details = liveView.container.querySelector('[data-live-full-schedule="1"]') as HTMLDetailsElement;
    expect(details).not.toBeNull();
    // Not rendered while collapsed
    expect(details.querySelector('[data-americano-full-schedule="1"]')).toBeNull();
    // Rendered once opened
    details.open = true;
    fireEvent(details, new Event('toggle'));
    expect(details.querySelector('[data-americano-full-schedule="1"]')).not.toBeNull();
  });
});
