import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, rs } from '@rstest/core';
import { useState } from 'react';
import { COPY } from './i18n.ts';
import { applyScore, createTournament, generateRound } from './engine/index.ts';
import type { TournamentState } from './engine/types.ts';
import { emptyDraft, type SetupDraft } from './state/templates.ts';
import type { StoredTournament } from './state/storage.ts';
import type { ScoreDraft } from './state/scoreDraft.ts';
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
    eventDate: '2099-12-31',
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
      'round_of_32_final',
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

function unwrap<T>(r: { ok: true; value: T } | { ok: false; error: { message: string } }): T {
  if (!r.ok) throw new Error(r.error.message);
  return r.value;
}

/** Team Americano, semifinals_final: group round + scored semis, Final generated (optionally scored). */
function semisWithFinal(scoreFinal: boolean): { state: TournamentState; sfId: string; sfWinner: [string, string]; sfLoser: [string, string] } {
  const created = unwrap(
    createTournament({
      format: 'americano',
      americanoVariant: 'team',
      finalsEnabled: true,
      finalsMode: 'semifinals_final',
      players: makePlayers(['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'D1', 'D2']),
      courtCount: 2,
      scoreMode: 'target',
      targetValue: 6,
      maxRounds: 1,
    }),
  );
  const r1 = unwrap(generateRound(created));
  let state = r1.state;
  for (const m of r1.round.matches) state = unwrap(applyScore(state, m.id, 6, 2));
  const sf = unwrap(generateRound(state));
  state = sf.state;
  for (const m of sf.round.matches) state = unwrap(applyScore(state, m.id, 6, 2));
  const fin = unwrap(generateRound(state));
  state = fin.state;
  if (scoreFinal) {
    for (const m of fin.round.matches) state = unwrap(applyScore(state, m.id, 6, 3));
  }
  const sfMatch = sf.round.matches[0]!;
  return { state, sfId: sfMatch.id, sfWinner: sfMatch.teamA, sfLoser: sfMatch.teamB };
}


function LiveHarness({ state, onTournament, onToast }: { state: TournamentState; onTournament: (t: StoredTournament) => void; onToast: (m: string) => void }) {
  const [pending, setPending] = useState<Record<string, ScoreDraft>>({});
  const [tournament, setTournament] = useState(() => makeStoredTournament(state));
  return (
    <LiveScreen
      copy={en}
      locale="en"
      tournament={tournament}
      pendingScores={pending}
      spectator={false}
      liveSyncStatus="live"
      onTournament={(next, nextPending) => {
        onTournament(next);
        setTournament(next);
        if (nextPending) setPending(nextPending);
      }}
      onPending={setPending}
      onSetup={() => undefined}
      onOpenTv={() => undefined}
      onToast={onToast}
    />
  );
}

function renderLive(state: TournamentState, onTournament: (t: StoredTournament) => void, onToast: (m: string) => void) {
  return render(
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
      onToast={onToast}
    />,
  );
}

function openPastEditor(matchId: string): HTMLElement {
  fireEvent.click(screen.getByRole('button', { name: new RegExp(en.pastRounds) }));
  fireEvent.click(document.querySelector('[data-past-edit="' + matchId + '"]') as HTMLElement);
  return document.querySelector('[data-past-editor="' + matchId + '"]') as HTMLElement;
}

function pickInEditor(editor: HTMLElement, team: 'A' | 'B', value: string) {
  const field = within(editor).getByRole('button', { name: en.scoreTeam + team });
  fireEvent.pointerDown(field, { pointerType: 'mouse', pointerId: 1, button: 0, clientX: 40, clientY: 40 });
  const picker = screen.getByRole('listbox', { name: en.pickScore });
  fireEvent.click(within(picker).getByRole('option', { name: value }));
}

describe('Knockout correction UI (PR #48 review)', () => {
  it('rebuilds the unplayed Final after flipping a past Semifinal and offers no keep/recalculate choice', () => {
    const s = semisWithFinal(false);
    const onTournament = rs.fn();
    const onToast = rs.fn();
    renderLive(s.state, onTournament, onToast);
    const editor = openPastEditor(s.sfId);
    fireEvent.click(within(editor).getByRole('button', { name: en.swapScore }));
    fireEvent.click(within(editor).getByRole('button', { name: en.savePastScore }));

    expect(onTournament).toHaveBeenCalledTimes(1);
    const next = onTournament.mock.calls[0]![0] as StoredTournament;
    const finalMatch = next.engine.matches.find((m) => m.stage === 'final')!;
    expect([finalMatch.teamA, finalMatch.teamB]).toContainEqual(s.sfLoser);
    expect([finalMatch.teamA, finalMatch.teamB]).not.toContainEqual(s.sfWinner);
    expect(document.querySelector('[data-recalc-prompt]')).toBeNull();
    expect(onToast).toHaveBeenCalledWith(en.finalsBracketUpdated);
  });

  it('shows the downstream-locked message when flipping a Semifinal after the Final has scores', () => {
    const s = semisWithFinal(true);
    const onTournament = rs.fn();
    const onToast = rs.fn();
    renderLive(s.state, onTournament, onToast);
    const editor = openPastEditor(s.sfId);
    fireEvent.click(within(editor).getByRole('button', { name: en.swapScore }));
    fireEvent.click(within(editor).getByRole('button', { name: en.savePastScore }));
    expect(onTournament).not.toHaveBeenCalled();
    expect(onToast).toHaveBeenCalledWith(en.finalsDownstreamLocked);
  });

  it('shows the reset message when a decided past Semifinal is set back to 0:0', () => {
    const s = semisWithFinal(false);
    const onTournament = rs.fn();
    const onToast = rs.fn();
    renderLive(s.state, onTournament, onToast);
    const editor = openPastEditor(s.sfId);
    pickInEditor(editor, 'A', '0');
    pickInEditor(editor, 'B', '0');
    fireEvent.click(within(editor).getByRole('button', { name: en.savePastScore }));
    expect(onTournament).not.toHaveBeenCalled();
    expect(onToast).toHaveBeenCalledWith(en.finalsResetNotAllowed);
  });

  it('shows finalsTieNotAllowed for a tie in a past knockout match and in the live knockout entry', () => {
    const s = semisWithFinal(false);
    const onTournament = rs.fn();
    const onToast = rs.fn();
    const view = renderLive(s.state, onTournament, onToast);
    const editor = openPastEditor(s.sfId);
    pickInEditor(editor, 'B', '6');
    fireEvent.click(within(editor).getByRole('button', { name: en.savePastScore }));
    expect(onToast).toHaveBeenCalledWith(en.finalsTieNotAllowed);
    expect(onTournament).not.toHaveBeenCalled();

    view.unmount();
    onToast.mockClear();
    render(<LiveHarness state={s.state} onTournament={onTournament} onToast={onToast} />);
    const liveFinal = document.querySelector('[data-live-matches="1"] [data-match-stage="final"]')!.closest('[data-match]') as HTMLElement;
    const fieldA = within(liveFinal).getByRole('button', { name: en.scoreTeam + 'A' });
    fireEvent.pointerDown(fieldA, { pointerType: 'mouse', pointerId: 1, button: 0, clientX: 40, clientY: 40 });
    fireEvent.pointerDown(fieldA, { pointerType: 'mouse', pointerId: 1, button: 0, clientX: 40, clientY: 40 });
    fireEvent.click(within(screen.getByRole('listbox', { name: en.pickScore })).getByRole('option', { name: '6' }));
    const fieldB = within(liveFinal).getByRole('button', { name: en.scoreTeam + 'B' });
    fireEvent.pointerDown(fieldB, { pointerType: 'mouse', pointerId: 1, button: 0, clientX: 40, clientY: 40 });
    fireEvent.click(within(screen.getByRole('listbox', { name: en.pickScore })).getByRole('option', { name: '6' }));
    expect(onToast).toHaveBeenCalledWith(en.finalsTieNotAllowed);
    expect(onTournament).not.toHaveBeenCalled();
  });

  it('renders per-group finals toggles & mode eligibility in SetupScreen when groups are active', () => {
    const base = emptyDraft('2026-12-27');
    const draft = {
      ...base,
      format: 'americano' as const,
      americanoVariant: 'team' as const,
      grouped: true,
      groups: [
        { id: 'g1', name: 'Group A', active: true, finalsEnabled: true, finalsMode: 'semifinals_final' as const },
        { id: 'g2', name: 'Group B', active: true, finalsEnabled: false, finalsMode: 'final_only' as const },
      ],
      players: [
        ...Array.from({ length: 8 }, (_, i) => ({ id: `a${i}`, name: `A${i}`, groupId: 'g1', mixedPool: 'A' as const })),
        ...Array.from({ length: 4 }, (_, i) => ({ id: `b${i}`, name: `B${i}`, groupId: 'g2', mixedPool: 'A' as const })),
      ],
    };

    render(<SetupHarness initial={draft} />);

    const toggleA = document.querySelector<HTMLInputElement>('[data-am-finals-toggle="g1"]')!;
    const selectA = document.querySelector<HTMLSelectElement>('[data-am-finals-select="g1"]')!;
    const toggleB = document.querySelector<HTMLInputElement>('[data-am-finals-toggle="g2"]')!;
    const selectB = document.querySelector<HTMLSelectElement>('[data-am-finals-select="g2"]')!;

    expect(toggleA.checked).toBe(true);
    expect(selectA.disabled).toBe(false);
    expect(toggleB.checked).toBe(false);
    expect(selectB.disabled).toBe(true);

    // Group A has 4 teams -> semifinals_final enabled, quarterfinals_final & round_of_32_final disabled
    const optASf = selectA.querySelector<HTMLOptionElement>('option[value="semifinals_final"]')!;
    const optAR32 = selectA.querySelector<HTMLOptionElement>('option[value="round_of_32_final"]')!;
    expect(optASf.disabled).toBe(false);
    expect(optAR32.disabled).toBe(true);

    // Group B has 2 teams -> semifinals_final disabled
    const optBSf = selectB.querySelector<HTMLOptionElement>('option[value="semifinals_final"]')!;
    expect(optBSf.disabled).toBe(true);
  });

  it('displays approximate start times (~HH:MM) in Americano player schedule and omits them for Mexicano', () => {
    const created = createTournament({
      format: 'americano',
      americanoVariant: 'team',
      finalsEnabled: false,
      players: makePlayers(['Ana', 'Bia', 'Caio', 'Dani', 'Edu', 'Fabi', 'Gabi', 'Hugo']),
      courtCount: 2,
      scoreMode: 'target',
      targetValue: 3,
    });
    if (!created.ok) throw new Error('create failed');
    const r1 = generateRound(created.value);
    if (!r1.ok) throw new Error('r1 failed');
    const tournament = makeStoredTournament(r1.value.state);
    const { rerender } = render(
      <LiveScreen
        copy={en}
        locale="en"
        tournament={tournament}
        pendingScores={{}}
        spectator={true}
        viewerFilter="Ana"
        liveSyncStatus="live"
        onTournament={() => undefined}
        onPending={() => undefined}
        onSetup={() => undefined}
        onOpenTv={() => undefined}
        onToast={() => undefined}
      />,
    );

    const etaBadge = document.querySelector('[data-schedule-eta="2"]');
    expect(etaBadge).not.toBeNull();
    expect(etaBadge?.textContent).toMatch(/~\d{2}:\d{2}/);
    expect(document.querySelector('[data-schedule-eta-note="1"]')?.textContent).toContain('approximate');
    expect(document.querySelector('[data-preview-eta="1"]')?.textContent).toMatch(/~\d{2}:\d{2}/);

    // Mexicano must not show Americano ETAs
    const mexCreated = createTournament({
      format: 'mexicano',
      players: Array.from({ length: 8 }, (_, i) => ({ id: `m${i + 1}`, name: i === 0 ? 'Ana' : `M${i + 1}` })),
      courtCount: 2,
    });
    if (!mexCreated.ok) throw new Error('mex create failed');
    const mexGen = generateRound(mexCreated.value);
    if (!mexGen.ok) throw new Error('mex gen failed');
    const mexTournament: StoredTournament = {
      ...tournament,
      id: 'mex-eta-1',
      slug: 'mex-eta-1',
      engine: mexGen.value.state,
    };

    rerender(
      <LiveScreen
        copy={en}
        locale="en"
        tournament={mexTournament}
        pendingScores={{}}
        spectator={true}
        viewerFilter="Ana"
        liveSyncStatus="live"
        onTournament={() => undefined}
        onPending={() => undefined}
        onSetup={() => undefined}
        onOpenTv={() => undefined}
        onToast={() => undefined}
      />,
    );
    expect(document.querySelector('[data-schedule-eta]')).toBeNull();
    expect(document.querySelector('[data-preview-eta="1"]')).toBeNull();
  });
});
