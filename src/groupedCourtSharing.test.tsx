import { afterEach, describe, expect, it } from '@rstest/core';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { COPY } from './i18n.ts';
import { createTournament, generateAllGroupRounds } from './engine/index.ts';
import { parseSession, type AppSession, type StoredTournament } from './state/storage.ts';
import { emptyDraft } from './state/templates.ts';
import { LiveScreen } from './ui/LiveScreen.tsx';
import { TvScreen } from './ui/TvScreen.tsx';

afterEach(() => {
  cleanup();
});

function makePlayers(count: number, groupId: string, prefix: string) {
  return Array.from({ length: count }, (_, index) => ({
    id: `${prefix}${index + 1}`,
    name: `${prefix.toUpperCase()}${index + 1}`,
    groupId,
  }));
}

function buildGroupedTournament(courtCount: number): StoredTournament {
  const created = createTournament({
    format: 'mexicano',
    scoreUnit: 'games',
    scoreMode: 'total',
    targetValue: 6,
    courtCount,
    groups: [
      { id: 'g-adv', name: 'Avancado' },
      { id: 'g-int', name: 'Intermediario' },
      { id: 'g-ini', name: 'Iniciantes' },
    ],
    players: [
      ...makePlayers(4, 'g-adv', 'a'),
      ...makePlayers(4, 'g-int', 'm'),
      ...makePlayers(8, 'g-ini', 'i'),
    ],
  });
  if (!created.ok) {
    throw new Error(created.error.message);
  }
  const started = generateAllGroupRounds(created.value);
  if (!started.ok) {
    throw new Error(started.error.message);
  }
  return {
    id: 'test-grouped-courts',
    slug: 'test-grouped-courts',
    title: 'Parahyba Grouped Courts',
    eventDate: '2099-12-31',
    completedAt: null,
    livestreams: {},
    engine: started.value.state,
    phase: 'live',
    startTime: '18:00',
    endTime: '21:00',
    randomRounds: [],
    groupRandomRounds: {},
    queuedMatchIds: [],
    version: 1,
    isTest: false,
  };
}

function LiveHarness({ initial, onState }: { initial: StoredTournament; onState?: (next: StoredTournament) => void }) {
  const [tournament, setTournament] = useState<StoredTournament>(initial);
  const [pendingScores, setPendingScores] = useState<AppSession['pendingScores']>({});
  const [toasts, setToasts] = useState<string[]>([]);

  return (
    <div>
      <div data-testid="last-toast">{toasts[toasts.length - 1] ?? ''}</div>
      <LiveScreen
        copy={COPY.de}
        locale="de"
        tournament={tournament}
        pendingScores={pendingScores}
        onPending={setPendingScores}
        onTournament={(next, pending) => {
          setTournament(next);
          if (pending !== undefined) {
            setPendingScores(pending);
          }
          onState?.(next);
        }}
        onSetup={() => undefined}
        onOpenTv={() => undefined}
        onToast={(msg) => setToasts((prev) => [...prev, msg])}
      />
    </div>
  );
}

function scoreGroupFirstMatch(groupId: string, scoreA: number) {
  const groupBlock = document.querySelector(`[data-round-block="${groupId}"]`) as HTMLElement | null;
  expect(groupBlock).not.toBeNull();
  const trigger = groupBlock!.querySelector('[data-pick-trigger="1"]') as HTMLButtonElement | null;
  expect(trigger).not.toBeNull();
  fireEvent.pointerDown(trigger!, { pointerType: 'mouse', button: 0 });
  const option = document.querySelector(`[data-pick-val="${scoreA}"]`) as HTMLButtonElement | null;
  expect(option).not.toBeNull();
  fireEvent.click(option!);
}

describe('grouped court locking and round closing UI', () => {
  it('handles blocking Court 3 with 3 groups: caps Iniciantes to 1 court, allows finishing Intermediario into waiting, and resumes when Court 3 reopens', () => {
    const initial = buildGroupedTournament(3);
    let latest: StoredTournament = initial;
    render(<LiveHarness initial={initial} onState={(next) => { latest = next; }} />);

    // Enter scores for all 3 Round 1 matches.
    scoreGroupFirstMatch('g-adv', 4);
    scoreGroupFirstMatch('g-int', 4);
    scoreGroupFirstMatch('g-ini', 4);

    // Block Court 3.
    const court3Btn = document.querySelector('[data-court-toggle="3"]') as HTMLButtonElement | null;
    expect(court3Btn).not.toBeNull();
    fireEvent.click(court3Btn!);
    expect(latest.engine.courts.find((court) => court.number === 3)?.closed).toBe(true);

    // Advance Iniciantes (8 players): must only take 1 open court, NOT 2!
    const iniNext = document.querySelector('[data-group-next="g-ini"]') as HTMLButtonElement | null;
    expect(iniNext).not.toBeNull();
    fireEvent.click(iniNext!);
    const iniRound2Matches = latest.engine.matches.filter((match) => match.groupId === 'g-ini' && match.roundNumber === 2);
    expect(iniRound2Matches).toHaveLength(1);
    expect([1, 2]).toContain(iniRound2Matches[0]?.courtNumber);

    // Advance Avancado: takes the remaining open court.
    const advNext = document.querySelector('[data-group-next="g-adv"]') as HTMLButtonElement | null;
    expect(advNext).not.toBeNull();
    fireEvent.click(advNext!);
    const advRound2Matches = latest.engine.matches.filter((match) => match.groupId === 'g-adv' && match.roundNumber === 2);
    expect(advRound2Matches).toHaveLength(1);
    expect(advRound2Matches[0]?.courtNumber).not.toBe(iniRound2Matches[0]?.courtNumber);

    // Intermediario still has its finished Round 1 match and 0 free courts:
    // the button MUST remain clickable as "Runde abschliessen (Intermediario)" without a random dice button.
    const intBlock = document.querySelector('[data-round-block="g-int"]') as HTMLElement | null;
    expect(intBlock).not.toBeNull();
    const finishBtn = within(intBlock!).getByRole('button', { name: `${COPY.de.groupFinishRound} (Intermediario)` });
    expect(finishBtn).not.toBeDisabled();
    expect(within(intBlock!).queryByRole('button', { name: '🎲' })).toBeNull();

    // Clicking "Runde abschliessen (Intermediario)" moves Round 1 to Past Rounds and puts Intermediario into waiting.
    fireEvent.click(finishBtn);
    expect(latest.engine.waitingGroups).toEqual(['g-int']);
    expect(latest.engine.groupRounds['g-int']).toBe(1);
    expect(screen.getByTestId('last-toast').textContent).toBe(`Intermediario: ${COPY.de.groupWaitingCourt}`);
    expect(screen.getByTestId('last-toast').textContent).not.toBe(COPY.de.errorGeneric);

    const waitingBlock = document.querySelector('[data-round-block="g-int"]') as HTMLElement | null;
    expect(waitingBlock).not.toBeNull();
    expect(within(waitingBlock!).getByText(COPY.de.noFreeCourt)).toBeTruthy();
    const waitingBtn = document.querySelector('[data-group-waiting="g-int"]') as HTMLButtonElement | null;
    expect(waitingBtn).not.toBeNull();
    expect(waitingBtn?.disabled).toBe(true);
    expect(waitingBtn?.textContent).toBe(COPY.de.groupWaitingCourt);

    // Closed Round 1 match of Intermediario is now in Past Rounds.
    const pastToggle = screen.getByRole('button', { name: new RegExp(COPY.de.pastRounds) });
    fireEvent.click(pastToggle);
    const intR1Id = initial.engine.matches.find((match) => match.groupId === 'g-int')!.id;
    expect(document.querySelector(`[data-past-match="${intR1Id}"]`)).not.toBeNull();

    // TvScreen also omits Intermediario's closed Round 1 match from active live matches.
    const tv = render(<TvScreen copy={COPY.de} tournament={latest} />);
    expect(tv.container.textContent).not.toContain('M1 & M2');
    tv.unmount();

    // Unlocking Court 3 immediately enables "Runde starten (Intermediario) →" and generates Round 2 on Court 3.
    fireEvent.click(document.querySelector('[data-court-toggle="3"]') as HTMLButtonElement);
    const startIntBtn = document.querySelector('[data-group-next="g-int"]') as HTMLButtonElement | null;
    expect(startIntBtn).not.toBeNull();
    expect(startIntBtn?.textContent).toBe(`${COPY.de.groupStartRound} (Intermediario) →`);
    fireEvent.click(startIntBtn!);
    expect(latest.engine.waitingGroups).toBeUndefined();
    expect(latest.engine.groupRounds['g-int']).toBe(2);
    const intRound2 = latest.engine.matches.filter((match) => match.groupId === 'g-int' && match.roundNumber === 2);
    expect(intRound2).toHaveLength(1);
    expect(intRound2[0]?.courtNumber).toBe(3);
  });

  it('shows waiting state for a 3rd group when starting with 3 groups on 2 courts, and unlocks as soon as a court finishes', () => {
    const initial = buildGroupedTournament(2);
    render(<LiveHarness initial={initial} />);

    // Iniciantes could not start in Round 1 because Courts 1 & 2 are busy.
    const iniBlock = document.querySelector('[data-round-block="g-ini"]') as HTMLElement | null;
    expect(iniBlock).not.toBeNull();
    expect(within(iniBlock!).getByText(COPY.de.noFreeCourt)).toBeTruthy();
    const waitingBtn = document.querySelector('[data-group-waiting="g-ini"]') as HTMLButtonElement | null;
    expect(waitingBtn).not.toBeNull();
    expect(waitingBtn?.disabled).toBe(true);

    // Scoring Court 1's match immediately frees a court for Iniciantes to start Round 1.
    const court1Group = initial.engine.matches.find((match) => match.courtNumber === 1)!.groupId!;
    scoreGroupFirstMatch(court1Group, 4);
    const startBtn = document.querySelector('[data-group-next="g-ini"]') as HTMLButtonElement | null;
    expect(startBtn).not.toBeNull();
    expect(startBtn?.textContent).toBe(`${COPY.de.groupStartRound} (Iniciantes) →`);
  });

  it('queues a match moved from a blocked court onto an occupied court, lets the finished court-2 group close its round without stealing Court 2, and resumes once the queued match finishes', () => {
    const initial = buildGroupedTournament(3);
    let latest: StoredTournament = initial;
    render(<LiveHarness initial={initial} onState={(next) => { latest = next; }} />);

    // Identify which group is on Court 1, Court 2, and Court 3 initially.
    const court2GroupId = initial.engine.matches.find((match) => match.courtNumber === 2)!.groupId!;
    const court3Match = initial.engine.matches.find((match) => match.courtNumber === 3)!;
    const court3GroupId = court3Match.groupId!;
    const court2GroupName = initial.engine.groups.find((group) => group.id === court2GroupId)!.name;

    // Block Court 3 while all 3 matches are still 0 : 0.
    fireEvent.click(document.querySelector('[data-court-toggle="3"]') as HTMLButtonElement);
    expect(document.querySelector(`[data-court-blocked="${court3Match.id}"]`)).not.toBeNull();

    // Move Court 3's open match onto occupied Court 2 -> button must indicate "· danach".
    const notice = document.querySelector(`[data-court-notice="${court3Match.id}"]`) as HTMLElement;
    const moveToCourt2 = within(notice).getByRole('button', { name: `Court 2 · ${COPY.de.afterMatch}` });
    fireEvent.click(moveToCourt2);

    // Moved match is now queued on Court 2 and displays "⏳ Wartet auf Court 2".
    expect(latest.queuedMatchIds).toContain(court3Match.id);
    expect(document.querySelector(`[data-court-waiting="${court3Match.id}"]`)?.textContent).toBe(`⏳ ${COPY.de.courtWaiting}Court 2`);
    expect(screen.getByTestId('last-toast').textContent).toBe(`${COPY.de.matchWaits}Court 2`);

    // Court 2's running group finishes its match (4 : 2):
    // - the queued match is now live on Court 2, so its "⏳ Wartet auf Quadra 2" notice clears;
    // - Court 2's finished group sees 0 free courts (Court 1 busy, Court 2 now held by moved match, Court 3 blocked),
    //   so its button is clickable as "Runde abschliessen (<group>)".
    scoreGroupFirstMatch(court2GroupId, 4);
    expect(document.querySelector(`[data-court-waiting="${court3Match.id}"]`)).toBeNull();

    const finishCourt2Group = document.querySelector(`[data-group-finish="${court2GroupId}"]`) as HTMLButtonElement | null;
    expect(finishCourt2Group).not.toBeNull();
    expect(finishCourt2Group?.disabled).toBe(false);
    expect(finishCourt2Group?.textContent).toBe(`${COPY.de.groupFinishRound} (${court2GroupName})`);

    // Clicking "Runde abschliessen" closes Court 2's finished round into Past Rounds without overwriting Court 2.
    fireEvent.click(finishCourt2Group!);
    expect(latest.engine.waitingGroups).toEqual([court2GroupId]);
    expect(latest.engine.groupRounds[court2GroupId]).toBe(1);
    const activeCourt2Matches = latest.engine.matches.filter(
      (match) => match.courtNumber === 2 && match.status !== 'done',
    );
    expect(activeCourt2Matches.map((match) => match.id)).toEqual([court3Match.id]);

    // Once the moved match on Court 2 finishes (4 : 2), the waiting group immediately gets "Runde starten →".
    scoreGroupFirstMatch(court3GroupId, 4);
    const startWaitingBtn = document.querySelector(`[data-group-next="${court2GroupId}"]`) as HTMLButtonElement | null;
    expect(startWaitingBtn).not.toBeNull();
    expect(startWaitingBtn?.textContent).toBe(`${COPY.de.groupStartRound} (${court2GroupName}) →`);
  });

  it('preserves valid waitingGroups and strips invalid entries in parseSession', () => {
    const initial = buildGroupedTournament(3);
    const fallback: AppSession = {
      version: 1,
      locale: 'de',
      view: 'setup',
      draft: emptyDraft('2026-12-28'),
      tournament: null,
      pendingScores: {},
    };
    const raw: unknown = {
      ...fallback,
      view: 'live',
      tournament: {
        ...initial,
        engine: {
          ...initial.engine,
          waitingGroups: ['g-int', 'g-int', 'unknown-group', 42],
        },
      },
    };
    const parsed = parseSession(raw, fallback);
    expect(parsed.tournament?.engine.waitingGroups).toEqual(['g-int']);
  });
});
