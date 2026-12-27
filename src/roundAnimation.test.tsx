import { act, fireEvent, render } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, rs } from '@rstest/core';
import { applyScore, createTournament, generateRound } from './engine/index.ts';
import type { TournamentState } from './engine/types.ts';
import { COPY } from './i18n.ts';
import type { StoredTournament } from './state/storage.ts';
import { LiveScreen, ROUND_TRANSITION_MS } from './ui/LiveScreen.tsx';

const copy = COPY['pt-BR'];
const GROUPS = [
  { id: 'g1', name: 'Grupo A' },
  { id: 'g2', name: 'Grupo B' },
  { id: 'g3', name: 'Grupo C' },
];

function unwrap<T>(result: { ok: true; value: T } | { ok: false }): T {
  if (!result.ok) {
    throw new Error('engine call failed');
  }
  return result.value;
}

/** Three groups with four players each, every group in round 1 with its single match already scored. */
function threeGroupState(): TournamentState {
  const players = GROUPS.flatMap((group) =>
    [1, 2, 3, 4].map((n) => ({ id: `${group.id}p${n}`, name: `${group.name} jogador ${n}`, groupId: group.id })),
  );
  let state = unwrap(createTournament({ format: 'americano', courtCount: 3, groups: GROUPS, players }));
  for (const group of GROUPS) {
    state = unwrap(generateRound(state, { groupId: group.id })).state;
  }
  for (const match of state.matches) {
    state = unwrap(applyScore(state, match.id, 4, 2));
  }
  return state;
}

function stored(engine: TournamentState): StoredTournament {
  return {
    id: 'round-animation',
    slug: 'round-animation',
    title: 'Round animation',
    eventDate: '2026-12-26',
    completedAt: null,
    livestreams: {},
    engine,
    phase: 'live',
    startTime: '',
    endTime: '',
    randomRounds: [],
    groupRandomRounds: {},
    queuedMatchIds: [],
    version: 1,
    isTest: false,
  };
}

function Harness({ initial }: { initial: TournamentState }) {
  const [tournament, setTournament] = useState(() => stored(initial));
  return (
    <LiveScreen
      copy={copy}
      locale="pt-BR"
      tournament={tournament}
      pendingScores={{}}
      onPending={() => undefined}
      onTournament={(next) => setTournament(next)}
      onSetup={() => undefined}
      onToast={() => undefined}
    />
  );
}

function block(groupId: string): HTMLElement {
  return document.querySelector(`[data-round-block="${groupId}"]`) as HTMLElement;
}

function stage(groupId: string): HTMLElement {
  return block(groupId).querySelector('.pp-round-stage') as HTMLElement;
}

function outgoing(groupId: string): Element | null {
  return stage(groupId).querySelector('.pp-round-out');
}

function incoming(groupId: string): Element | null {
  return stage(groupId).querySelector('.pp-round-in');
}

function advanceGroup(groupId: string, name: string) {
  const button = block(groupId).querySelector('button.pp-btn') as HTMLElement;
  expect(button).toHaveTextContent(`${copy.groupNextRound} (${name})`);
  fireEvent.click(button);
}

function advanceTime(ms: number) {
  act(() => {
    rs.advanceTimersByTime(ms);
  });
}

function expectStill(groupId: string) {
  expect(outgoing(groupId)).toBeNull();
  expect(incoming(groupId)).toBeNull();
  expect(stage(groupId).querySelector('[class*="pp-round-"]')).toBeNull();
}

describe('per-group round transition animation', () => {
  beforeEach(() => {
    rs.useFakeTimers();
  });

  afterEach(() => {
    rs.useRealTimers();
  });

  it('animates only group 1 when group 1 advances', () => {
    render(<Harness initial={threeGroupState()} />);
    expect(document.querySelectorAll('[data-round-block]')).toHaveLength(3);
    const otherStagesBefore = [stage('g2').innerHTML, stage('g3').innerHTML];
    const otherIncomingBefore = [stage('g2').firstElementChild, stage('g3').firstElementChild];

    advanceGroup('g1', 'Grupo A');

    expect(outgoing('g1')).not.toBeNull();
    expect(incoming('g1')).not.toBeNull();
    expect(block('g1')).toHaveTextContent(`${copy.roundLabel} 2`);
    expectStill('g2');
    expectStill('g3');
    expect(block('g2')).toHaveTextContent(`${copy.roundLabel} 1`);
    expect(block('g3')).toHaveTextContent(`${copy.roundLabel} 1`);
    // Other groups are not re-mounted.
    expect(stage('g2').firstElementChild).toBe(otherIncomingBefore[0]);
    expect(stage('g3').firstElementChild).toBe(otherIncomingBefore[1]);
    expect([stage('g2').innerHTML, stage('g3').innerHTML]).toEqual(otherStagesBefore);
  });

  it('animates only group 2 when group 2 advances', () => {
    render(<Harness initial={threeGroupState()} />);
    advanceGroup('g2', 'Grupo B');
    expect(outgoing('g2')).not.toBeNull();
    expect(incoming('g2')).not.toBeNull();
    expectStill('g1');
    expectStill('g3');
  });

  it('keeps independent transitions when two groups advance close together', () => {
    render(<Harness initial={threeGroupState()} />);
    advanceGroup('g1', 'Grupo A');
    advanceTime(300);
    advanceGroup('g3', 'Grupo C');

    expect(outgoing('g1')).not.toBeNull();
    expect(outgoing('g3')).not.toBeNull();
    expectStill('g2');

    // Group 1 finishes on its own timer while group 3 is still animating.
    advanceTime(ROUND_TRANSITION_MS - 300);
    expect(outgoing('g1')).toBeNull();
    expect(incoming('g1')).toBeNull();
    expect(outgoing('g3')).not.toBeNull();
    expect(incoming('g3')).not.toBeNull();
    expectStill('g2');

    advanceTime(300);
    expectStill('g1');
    expectStill('g2');
    expectStill('g3');
  });

  it('cleans up the transition state after the timer completes and keeps the incoming wrapper mounted', () => {
    render(<Harness initial={threeGroupState()} />);
    advanceGroup('g1', 'Grupo A');
    const wrapper = incoming('g1');
    expect(wrapper).not.toBeNull();

    advanceTime(ROUND_TRANSITION_MS - 1);
    expect(outgoing('g1')).not.toBeNull();
    advanceTime(1);
    expectStill('g1');
    // The wrapper that carried the incoming animation is the same node afterwards (no re-mount at the end).
    expect(stage('g1').firstElementChild).toBe(wrapper);
    const heading = document.querySelector('[data-round-block="g1"] .pp-group-badge');
    expect(heading?.textContent).toBe('Grupo A');
    expect(heading?.parentElement?.textContent).toBe(`Grupo A · ${copy.roundLabel} 2`);
  });

  it('shows the outgoing snapshot of the advanced group only', () => {
    render(<Harness initial={threeGroupState()} />);
    const before = stage('g1').textContent;
    advanceGroup('g1', 'Grupo A');
    expect(outgoing('g1')?.textContent).toBe(before);
    expect(document.querySelectorAll('.pp-round-out')).toHaveLength(1);
    expect(document.querySelectorAll('.pp-round-in')).toHaveLength(1);
  });
});
