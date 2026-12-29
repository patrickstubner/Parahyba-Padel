import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, rs } from '@rstest/core';
import { useState } from 'react';
import { App } from './App.tsx';
import { COPY } from './i18n.ts';
import {
  isFixedTeamDraft,
  pairOrSwapTeamPlayers,
  restoreTeamOrder,
  shuffleTeamPairs,
} from './state/draftOps.ts';
import { emptyDraft, type SetupDraft } from './state/templates.ts';
import { SetupScreen } from './ui/SetupScreen.tsx';
import { StandingsTable } from './ui/StandingsTable.tsx';
import { TvScreen } from './ui/TvScreen.tsx';
import { createTournament, generateRound, applyScore } from './engine/index.ts';
import type { StoredTournament } from './state/storage.ts';

const en = COPY.en;
const pt = COPY['pt-BR'];

function makeDraft(overrides: Partial<SetupDraft> = {}): SetupDraft {
  return {
    ...emptyDraft('2099-12-31'),
    players: [
      { id: 'p1', name: 'Ana', groupId: null, mixedPool: 'A' },
      { id: 'p2', name: 'Bruno', groupId: null, mixedPool: 'B' },
      { id: 'p3', name: 'Carla', groupId: null, mixedPool: 'A' },
      { id: 'p4', name: 'Diego', groupId: null, mixedPool: 'B' },
    ],
    ...overrides,
  };
}

function SetupHarness({ initial }: { initial: SetupDraft }) {
  const [draft, setDraft] = useState(initial);
  const [prepared, setPrepared] = useState(0);
  return (
    <div>
      <span data-prepared-count={prepared} />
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
        onSelectTemplate={() => {}}
        onSaveTemplate={() => {}}
        onDeleteTemplate={() => {}}
        onPrepare={() => setPrepared((c) => c + 1)}
        onMergeToggle={() => {}}
        onMergeAll={() => {}}
        onMergeName={() => {}}
        onMergeConfirm={() => {}}
        onMergeWithout={() => {}}
        onMergeClose={() => {}}
        onToast={() => {}}
      />
    </div>
  );
}

describe('fixed-team draftOps helpers', () => {
  it('detects fixed-team drafts for both Team Americano and Team Mexicano', () => {
    expect(isFixedTeamDraft(makeDraft({ format: 'americano', americanoVariant: 'team' }))).toBe(true);
    expect(isFixedTeamDraft(makeDraft({ format: 'americano', americanoVariant: 'individual' }))).toBe(false);
    expect(isFixedTeamDraft(makeDraft({ format: 'mexicano', mexicanoAlgo: 'team', useElo: false }))).toBe(true);
    expect(isFixedTeamDraft(makeDraft({ format: 'mexicano', mexicanoAlgo: 'classic', useElo: false }))).toBe(false);
  });

  it('pairs two players cleanly via one symmetric swap (even, odd trailing player, same-team no-op, cross-group no-op)', () => {
    const base = makeDraft({ format: 'mexicano', mexicanoAlgo: 'team' });
    // Pair Ana (0) with Carla (2) -> swaps Bruno (1) and Carla (2) => [Ana, Carla, Bruno, Diego].
    const swapped = pairOrSwapTeamPlayers(base, 'p1', 'p3');
    expect(swapped.players.map((p) => p.id)).toEqual(['p1', 'p3', 'p2', 'p4']);

    // Already partners -> exact same reference (no-op).
    expect(pairOrSwapTeamPlayers(swapped, 'p1', 'p3')).toBe(swapped);

    // Odd player count: trailing unpaired p5 paired with p1 -> [p1, p5, p3, p4, p2].
    const odd = makeDraft({
      format: 'mexicano',
      mexicanoAlgo: 'team',
      players: [...base.players, { id: 'p5', name: 'Eva', groupId: null, mixedPool: 'A' }],
    });
    const pairedOdd = pairOrSwapTeamPlayers(odd, 'p5', 'p1');
    expect(pairedOdd.players.map((p) => p.id)).toEqual(['p1', 'p5', 'p3', 'p4', 'p2']);

    // Grouped: cross-group pairing is ignored, same-group swap keeps other groups untouched.
    const grouped = makeDraft({
      format: 'americano',
      americanoVariant: 'team',
      grouped: true,
      groups: [
        { id: 'ga', name: 'Group A', active: true },
        { id: 'gb', name: 'Group B', active: true },
      ],
      players: [
        { id: 'a1', name: 'A1', groupId: 'ga', mixedPool: 'A' },
        { id: 'b1', name: 'B1', groupId: 'gb', mixedPool: 'A' },
        { id: 'a2', name: 'A2', groupId: 'ga', mixedPool: 'B' },
        { id: 'b2', name: 'B2', groupId: 'gb', mixedPool: 'B' },
        { id: 'a3', name: 'A3', groupId: 'ga', mixedPool: 'A' },
        { id: 'a4', name: 'A4', groupId: 'ga', mixedPool: 'B' },
      ],
    });
    expect(pairOrSwapTeamPlayers(grouped, 'a1', 'b1')).toBe(grouped);
    const swappedGroup = pairOrSwapTeamPlayers(grouped, 'a1', 'a3');
    expect(swappedGroup.players.filter((p) => p.groupId === 'ga').map((p) => p.id)).toEqual(['a1', 'a3', 'a2', 'a4']);
    expect(swappedGroup.players.filter((p) => p.groupId === 'gb').map((p) => p.id)).toEqual(['b1', 'b2']);
  });

  it('shuffles fixed pairs within one group and restores captured list order while keeping newly added players', () => {
    const base = makeDraft({ format: 'mexicano', mexicanoAlgo: 'team' });
    const savedIds = base.players.map((p) => p.id);
    const shuffled = shuffleTeamPairs(base, null, () => 0);
    expect(shuffled.players.map((p) => p.id)).not.toEqual(savedIds);

    const withNewPlayer: SetupDraft = {
      ...shuffled,
      players: [...shuffled.players, { id: 'p5', name: 'Eva', groupId: null, mixedPool: 'A' }],
    };
    const restored = restoreTeamOrder(withNewPlayer, savedIds, null);
    expect(restored.players.map((p) => p.id)).toEqual(['p1', 'p2', 'p3', 'p4', 'p5']);
  });
});

describe('Setup TeamPairingTool UI and Team Mexicano flows', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.history.replaceState({}, '', '/');
    rs.stubGlobal(
      'fetch',
      rs.fn(async () => new Response(JSON.stringify({ error: 'not_found' }), { status: 404 })),
    );
  });

  it('lets organizers tap-pair, random-pair, and reset pairs in Team Americano while updating T1/T2 badges and preview immediately', () => {
    render(<SetupHarness initial={makeDraft({ format: 'americano', americanoVariant: 'team' })} />);

    // Pairing tool is visible and shows default pairs (1+2, 3+4).
    const tool = document.querySelector('[data-team-pairing-tool="1"]') as HTMLElement;
    expect(tool).not.toBeNull();
    expect(document.querySelector('[data-team-pair-row="open-1"]')!.textContent).toContain('Ana');
    expect(document.querySelector('[data-team-pair-row="open-1"]')!.textContent).toContain('Bruno');
    expect(document.querySelector('[data-am-teams-preview="1"]')!.textContent).toContain('T1: Ana / Bruno');

    // Reset is disabled before any edits.
    const resetBtn = document.querySelector('[data-team-pair-reset="open"]') as HTMLButtonElement;
    expect(resetBtn.disabled).toBe(true);

    // Tap Ana, then tap Carla -> T1 becomes Ana & Carla, T2 becomes Bruno & Diego.
    fireEvent.click(document.querySelector('[data-team-pair-player="p1"]')!);
    expect(document.querySelector('[data-team-pair-prompt="open"]')!.textContent).toContain('Ana');
    fireEvent.click(document.querySelector('[data-team-pair-player="p3"]')!);

    expect(document.querySelector('[data-team-pair-row="open-1"]')!.textContent).toContain('Ana');
    expect(document.querySelector('[data-team-pair-row="open-1"]')!.textContent).toContain('Carla');
    expect(document.querySelector('[data-team-pair-row="open-2"]')!.textContent).toContain('Bruno');
    expect(document.querySelector('[data-team-pair-row="open-2"]')!.textContent).toContain('Diego');
    expect(document.querySelector('[data-am-teams-preview="1"]')!.textContent).toContain('T1: Ana / Carla');

    // PlayerBoard cards reflect the updated order & T1/T2 badges immediately.
    const cards = Array.from(document.querySelectorAll('[data-player-card]')).map((el) => el.getAttribute('data-player-card'));
    expect(cards).toEqual(['p1', 'p3', 'p2', 'p4']);

    // Reset restores original list order (Ana & Bruno, Carla & Diego) and disables Reset again.
    expect(resetBtn.disabled).toBe(false);
    fireEvent.click(resetBtn);
    expect(document.querySelector('[data-am-teams-preview="1"]')!.textContent).toContain('T1: Ana / Bruno');
    expect(resetBtn.disabled).toBe(true);

    // Random pairs button shuffles pairs and enables Reset.
    fireEvent.click(document.querySelector('[data-team-pair-random="open"]')!);
    expect(resetBtn.disabled).toBe(false);
    fireEvent.click(resetBtn);
    expect(document.querySelector('[data-am-teams-preview="1"]')!.textContent).toContain('T1: Ana / Bruno');
  });

  it('shows TeamPairingTool for Team Mexicano, warns and blocks start on odd counts, and hides tool on Classic Mexicano', () => {
    render(
      <SetupHarness
        initial={makeDraft({
          format: 'mexicano',
          mexicanoAlgo: 'classic',
          players: [
            { id: 'p1', name: 'Ana', groupId: null, mixedPool: 'A' },
            { id: 'p2', name: 'Bruno', groupId: null, mixedPool: 'B' },
            { id: 'p3', name: 'Carla', groupId: null, mixedPool: 'A' },
            { id: 'p4', name: 'Diego', groupId: null, mixedPool: 'B' },
            { id: 'p5', name: 'Eva', groupId: null, mixedPool: 'A' },
          ],
        })}
      />,
    );

    // Classic Mexicano does not show TeamPairingTool.
    expect(document.querySelector('[data-team-pairing-tool="1"]')).toBeNull();

    // Switch to Team Mexicano -> shows odd warning, trailing unpaired row, and blocks Prepare.
    fireEvent.click(document.querySelector('[data-algo-option="team"]')!);
    expect(document.querySelector('[data-team-pairing-tool="1"]')).not.toBeNull();
    expect(document.querySelector('[data-mex-team-odd-warn="1"]')).not.toBeNull();
    expect(document.querySelector('[data-team-pair-unpaired="open"]')!.textContent).toContain('Eva');

    fireEvent.click(document.querySelector('[data-prepare-btn="1"]')!);
    expect(document.querySelector('[data-prepared-count]')!.getAttribute('data-prepared-count')).toBe('0');
    expect(document.querySelector('[data-players-required="1"]')!.textContent).toContain(en.evenTeams);

    // Remove the 5th player -> odd warning clears and Prepare succeeds!
    const removeButtons = document.querySelectorAll('[data-remove-player="1"]');
    fireEvent.click(removeButtons[removeButtons.length - 1]!);
    expect(document.querySelector('[data-mex-team-odd-warn="1"]')).toBeNull();
    fireEvent.click(document.querySelector('[data-prepare-btn="1"]')!);
    expect(document.querySelector('[data-prepared-count]')!.getAttribute('data-prepared-count')).toBe('1');
  });

  it('renders team standings in StandingsTable and Club TV for Team Mexicano', () => {
    const created = createTournament({
      format: 'mexicano',
      mexicanoOption: 'team',
      scoreUnit: 'games',
      scoreMode: 'total',
      targetValue: 6,
      courts: [{ number: 1, name: 'Quadra 1' }],
      players: [
        { id: 'p1', name: 'Ana', groupId: null },
        { id: 'p2', name: 'Carla', groupId: null },
        { id: 'p3', name: 'Bruno', groupId: null },
        { id: 'p4', name: 'Diego', groupId: null },
      ],
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const r1 = generateRound(created.value);
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    const scored = applyScore(r1.value.state, r1.value.round.matches[0]!.id, 4, 2);
    expect(scored.ok).toBe(true);
    if (!scored.ok) return;

    const stored: StoredTournament = {
      id: 'tm-1',
      slug: 'tm-1',
      title: 'Team Mex Cup',
      eventDate: '2099-12-31',
      startTime: '18:00',
      endTime: '',
      completedAt: null,
      livestreams: {},
      engine: scored.value,
      phase: 'live',
      randomRounds: [],
      groupRandomRounds: {},
      queuedMatchIds: [],
      version: 1,
      isTest: false,
    };

    const { unmount } = render(<StandingsTable copy={en} state={scored.value} phase="live" />);
    const tableText = document.querySelector('[data-standings="1"]')!.textContent ?? '';
    expect(tableText).toContain(en.team);
    expect(tableText).toContain('Ana / Carla');
    expect(tableText).toContain('Bruno / Diego');
    unmount();

    render(<TvScreen copy={en} tournament={stored} />);
    expect(document.body.textContent).toContain('Ana / Carla');
    expect(document.body.textContent).toContain('Bruno / Diego');
  });

  it('starts a Team Mexicano tournament end-to-end from App with custom paired teams', () => {
    render(<App />);
    fireEvent.click(document.querySelector('[data-algo-option="team"]')!);
    for (const name of ['Ana', 'Bruno', 'Carla', 'Diego']) {
      fireEvent.change(screen.getByLabelText(pt.playerName), { target: { value: name } });
      fireEvent.click(screen.getByRole('button', { name: pt.addPlayer }));
    }
    // Pair Ana with Carla via the Team Pairing Tool before preparing!
    fireEvent.click(document.querySelector('[data-team-pair-player="p1"]')!);
    fireEvent.click(document.querySelector('[data-team-pair-player="p3"]')!);

    fireEvent.click(document.querySelector('[data-prepare-btn="1"]')!);
    const startBtn = document.querySelector('[data-start-btn="1"]');
    if (startBtn) {
      fireEvent.click(startBtn);
    }
    const standings = document.querySelector('[data-standings="1"]')!.textContent ?? '';
    expect(standings).toContain('Ana / Carla');
    expect(standings).toContain('Bruno / Diego');
  });
});
