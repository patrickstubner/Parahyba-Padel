import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, rs } from '@rstest/core';
import { useState } from 'react';
import { COPY } from './i18n.ts';
import { applyScore, createTournament, generateRound } from './engine/index.ts';
import type { TournamentState } from './engine/types.ts';
import { emptyDraft, type SetupDraft } from './state/templates.ts';
import type { StoredTournament } from './state/storage.ts';
import { SetupScreen } from './ui/SetupScreen.tsx';
import { LiveScreen } from './ui/LiveScreen.tsx';
import { TvScreen } from './ui/TvScreen.tsx';

const en = COPY.en;

function makePlayers(names: string[]) {
  return names.map((name, idx) => ({ id: `p${idx + 1}`, name }));
}

function makeStoredTournament(engine: TournamentState): StoredTournament {
  return {
    id: 't-1',
    slug: 'parahyba-open',
    title: 'Parahyba Open',
    eventDate: '2026-12-26',
    completedAt: null,
    livestreams: {},
    engine,
    phase: 'live',
    startTime: '16:30',
    endTime: '',
    randomRounds: [],
    groupRandomRounds: {},
    queuedMatchIds: [],
    version: 1,
    isTest: false,
  };
}

function SetupHarness({ initial }: { initial: SetupDraft }) {
  const [draft, setDraft] = useState(initial);
  return (
    <SetupScreen
      copy={en}
      locale="en"
      draft={draft}
      templates={[]}
      selectedTemplate=""
      startBlock=""
      mergeOpen={false}
      mergeSel={[]}
      mergeName=""
      onChange={setDraft}
      onSelectTemplate={() => undefined}
      onSaveTemplate={() => undefined}
      onDeleteTemplate={() => undefined}
      onPrepare={() => undefined}
      onToast={() => undefined}
      onMergeToggle={() => undefined}
      onMergeAll={() => undefined}
      onMergeName={() => undefined}
      onMergeConfirm={() => undefined}
      onMergeWithout={() => undefined}
      onMergeClose={() => undefined}
    />
  );
}

afterEach(() => {
  cleanup();
});

describe('Americano Setup finals UI, spectator schedule filter, LiveScreen & TvScreen', () => {
  it('SetupScreen: finals toggle is OFF by default with disabled dropdown, enabling unlocks all 5 modes and disables ineligible brackets', () => {
    const draft: SetupDraft = {
      ...emptyDraft('2026-12-26'),
      format: 'americano',
      americanoVariant: 'team',
      players: Array.from({ length: 8 }, (_, idx) => ({
        id: `p${idx + 1}`,
        name: `Player ${idx + 1}`,
        groupId: null,
        mixedPool: idx % 2 === 0 ? 'A' : 'B',
      })),
    };

    const { container } = render(<SetupHarness initial={draft} />);
    const toggle = container.querySelector<HTMLInputElement>('[data-am-finals-toggle="1"]')!;
    const select = container.querySelector<HTMLSelectElement>('[data-am-finals-select="1"]')!;

    expect(toggle.checked).toBe(false);
    expect(select.disabled).toBe(true);

    // Enable finals -> dropdown unlocks
    fireEvent.click(toggle);
    expect(toggle.checked).toBe(true);
    expect(select.disabled).toBe(false);

    const options = Array.from(select.options);
    expect(options.map((o) => o.value)).toEqual([
      'final_only',
      'all_placements',
      'semifinals_final',
      'quarterfinals_final',
      'round_of_16_final',
    ]);
    // 8 players = 4 teams -> final_only, all_placements, semifinals_final enabled; QF (8) & R16 (16) disabled
    expect(options[0]!.disabled).toBe(false);
    expect(options[1]!.disabled).toBe(false);
    expect(options[2]!.disabled).toBe(false);
    expect(options[3]!.disabled).toBe(true);
    expect(options[4]!.disabled).toBe(true);

    fireEvent.change(select, { target: { value: 'semifinals_final' } });
    expect(select.value).toBe('semifinals_final');
  });

  it('Spectator player filter shows upcoming scheduled matches in Americano (accent-insensitive) and dynamic hint in Mexicano', () => {
    const amCreated = createTournament({
      format: 'americano',
      americanoVariant: 'individual',
      players: makePlayers(['João Silva', 'Ana Lima', 'Bruno Costa', 'Carla Dias', 'Diego Melo', 'Eva Rocha', 'Fábio Reis', 'Gabi Luz']),
      courtCount: 2,
      scoreMode: 'target',
      targetValue: 6,
      maxRounds: 4,
    });
    if (!amCreated.ok) throw new Error(amCreated.error.message);
    const amR1 = generateRound(amCreated.value);
    if (!amR1.ok) throw new Error(amR1.error.message);

    const { container, rerender } = render(
      <LiveScreen
        copy={en}
        locale="en"
        tournament={makeStoredTournament(amR1.value.state)}
        pendingScores={{}}
        spectator={true}
        viewerFilter="joao"
        liveSyncStatus="live"
        onTournament={() => undefined}
        onPending={() => undefined}
        onSetup={() => undefined}
        onOpenTv={() => undefined}
        onViewerFilter={() => undefined}
        onToast={() => undefined}
      />,
    );

    const scheduleCard = container.querySelector('[data-americano-schedule="1"]');
    expect(scheduleCard).not.toBeNull();
    expect(scheduleCard?.textContent).toContain('João Silva');
    const roundRows = container.querySelectorAll('[data-schedule-round]');
    expect(roundRows.length).toBe(3); // rounds 2, 3, 4

    // Mexicano shows dynamic hint instead of pre-scheduled future matches
    const mexCreated = createTournament({
      format: 'mexicano',
      players: makePlayers(['João Silva', 'Ana Lima', 'Bruno Costa', 'Carla Dias', 'Diego Melo', 'Eva Rocha', 'Fábio Reis', 'Gabi Luz']),
      courtCount: 2,
      scoreMode: 'target',
      targetValue: 6,
    });
    if (!mexCreated.ok) throw new Error(mexCreated.error.message);
    const mexR1 = generateRound(mexCreated.value);
    if (!mexR1.ok) throw new Error(mexR1.error.message);

    rerender(
      <LiveScreen
        copy={en}
        locale="en"
        tournament={makeStoredTournament(mexR1.value.state)}
        pendingScores={{}}
        spectator={true}
        viewerFilter="joao"
        liveSyncStatus="live"
        onTournament={() => undefined}
        onPending={() => undefined}
        onSetup={() => undefined}
        onOpenTv={() => undefined}
        onViewerFilter={() => undefined}
        onToast={() => undefined}
      />,
    );

    expect(container.querySelector('[data-americano-schedule="1"]')).toBeNull();
    expect(container.querySelector('[data-mexicano-dynamic-hint="1"]')?.textContent).toContain('Mexicano');
  });

  it('LiveScreen transitions from Americano group phase to Final round and TvScreen highlights the active Final stage', () => {
    const created = createTournament({
      format: 'americano',
      americanoVariant: 'team',
      finalsEnabled: true,
      finalsMode: 'final_only',
      players: makePlayers(['Alpha 1', 'Alpha 2', 'Beta 1', 'Beta 2', 'Gamma 1', 'Gamma 2', 'Delta 1', 'Delta 2']),
      courtCount: 2,
      scoreMode: 'target',
      targetValue: 6,
      maxRounds: 1,
    });
    if (!created.ok) throw new Error(created.error.message);
    const r1 = generateRound(created.value);
    if (!r1.ok) throw new Error(r1.error.message);
    let state = r1.value.state;
    const s1 = applyScore(state, r1.value.round.matches[0]!.id, 6, 1);
    if (!s1.ok) throw new Error(s1.error.message);
    const s2 = applyScore(s1.value, r1.value.round.matches[1]!.id, 6, 3);
    if (!s2.ok) throw new Error(s2.error.message);
    state = s2.value;

    const onTournament = rs.fn();
    const { container, rerender } = render(
      <LiveScreen
        copy={en}
        locale="en"
        tournament={makeStoredTournament(state)}
        pendingScores={{}}
        spectator={false}
        liveSyncStatus="live"
        onTournament={onTournament}
        onPending={() => undefined}
        onSetup={() => undefined}
        onOpenTv={() => undefined}
        onToast={() => undefined}
      />,
    );

    const nextBtn = container.querySelector<HTMLButtonElement>('[data-next-round-btn="1"]')!;
    expect(nextBtn.textContent).toContain(en.finalsStartNext);
    fireEvent.click(nextBtn);

    expect(onTournament).toHaveBeenCalledTimes(1);
    const nextTournament = onTournament.mock.calls[0]![0] as StoredTournament;
    const finalMatch = nextTournament.engine.matches.find((m) => m.stage === 'final');
    expect(finalMatch).toBeDefined();

    // Render LiveScreen in the Final round -> stage badge visible
    rerender(
      <LiveScreen
        copy={en}
        locale="en"
        tournament={nextTournament}
        pendingScores={{}}
        spectator={false}
        liveSyncStatus="live"
        onTournament={onTournament}
        onPending={() => undefined}
        onSetup={() => undefined}
        onOpenTv={() => undefined}
        onToast={() => undefined}
      />,
    );
    expect(container.querySelector('[data-finals-stage-badge="1"]')?.textContent).toContain(en.stageFinal);
    expect(container.querySelector('[data-match-stage="final"]')?.textContent).toContain(en.stageFinal);

    // Render TvScreen in the Final round -> stage badge prominent, no filter, no back button
    cleanup();
    const tv = render(
      <TvScreen
        copy={en}
        tournament={nextTournament}
        liveSyncStatus="live"
      />,
    );
    expect(tv.container.querySelector('[data-tv-stage-badge="1"]')?.textContent).toContain(en.stageFinal);
    expect(tv.container.querySelector('[data-tv-match-stage="final"]')?.textContent).toContain(en.stageFinal);
    expect(tv.container.querySelector('[data-viewer-filter="1"]')).toBeNull();
    expect(tv.container.querySelectorAll('button').length).toBe(0);
  });
});
