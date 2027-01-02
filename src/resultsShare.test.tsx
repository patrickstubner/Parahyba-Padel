import { parsePodiumEntries, podiumForTournamentState } from './lib/podium.ts';
import { fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, rs } from '@rstest/core';
import {
  applyScore,
  createTournament,
  finishTournament,
  generateAllGroupRounds,
  generateRound,
  substitutePlayer,
  voidMatch,
} from './engine/index.ts';
import { COPY } from './i18n.ts';
import { FLYER_TEMPLATE_IDS } from './lib/flyerGenerator.ts';
import {
  RESULTS_GRAPHIC_HEIGHT,
  RESULTS_GRAPHIC_WIDTH,
  RESULTS_QR_QUIET_MODULES,
  buildResultsGraphicContent,
  drawResultsGraphic,
  extractResultsGroups,
  resultsFileName,
} from './lib/resultsGraphic.ts';
import type { StoredTournament } from './state/storage.ts';
import { ResultsShareCard } from './ui/ResultsShareCard.tsx';

function mockCanvasContext(): CanvasRenderingContext2D {
  const grad = { addColorStop: rs.fn() };
  return {
    save: rs.fn(),
    restore: rs.fn(),
    beginPath: rs.fn(),
    closePath: rs.fn(),
    moveTo: rs.fn(),
    lineTo: rs.fn(),
    quadraticCurveTo: rs.fn(),
    arc: rs.fn(),
    arcTo: rs.fn(),
    clip: rs.fn(),
    fill: rs.fn(),
    stroke: rs.fn(),
    fillRect: rs.fn(),
    strokeRect: rs.fn(),
    fillText: rs.fn(),
    drawImage: rs.fn(),
    createLinearGradient: rs.fn(() => grad),
    createRadialGradient: rs.fn(() => grad),
    measureText: rs.fn((text: string) => ({ width: text.length * 14 })),
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'top',
    globalAlpha: 1,
  } as unknown as CanvasRenderingContext2D;
}

describe('9:16 Instagram Story podium / results graphic', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    rs.unstubAllGlobals();
  });

  it('matches live podium for fixed-team Americano with substitutions and voided matches', () => {
    const created = createTournament({
      format: 'americano',
      americanoVariant: 'team',
      scoreUnit: 'games',
      scoreMode: 'total',
      targetValue: 6,
      seed: 7,
      courts: [{ number: 1, name: 'Quadra 1' }],
      players: [
        { id: 'p1', name: 'Ana' },
        { id: 'p2', name: 'Bia' },
        { id: 'p3', name: 'Caio' },
        { id: 'p4', name: 'Davi' },
        { id: 'p5', name: 'Eva' },
        { id: 'p6', name: 'Fred' },
      ],
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const r1 = generateRound(created.value);
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    const [m1] = r1.value.state.matches;
    if (!m1) return;

    const sub = substitutePlayer(r1.value.state, m1.teamA[0], { kind: 'walk_in', name: 'Aline' });
    expect(sub.ok).toBe(true);
    if (!sub.ok) return;

    const scored1 = applyScore(sub.value.state, m1.id, 5, 1);
    expect(scored1.ok).toBe(true);
    if (!scored1.ok) return;

    const r2 = generateRound(scored1.value);
    expect(r2.ok).toBe(true);
    if (!r2.ok) return;
    const m2 = r2.value.state.matches.find((m) => m.roundNumber === 2);
    let state = r2.value.state;
    if (m2) {
      const scored2 = applyScore(state, m2.id, 0, 6);
      expect(scored2.ok).toBe(true);
      if (!scored2.ok) return;
      const voided = voidMatch(scored2.value, m2.id);
      expect(voided.ok).toBe(true);
      if (!voided.ok) return;
      state = voided.value;
    }

    const finished = finishTournament(state);
    expect(finished.ok).toBe(true);
    if (!finished.ok) return;

    const groups = extractResultsGroups(finished.value);
    expect(groups).toHaveLength(1);
    expect(groups[0]?.podium[0]?.name).toContain('Aline');
    expect(groups[0]?.podium[0]?.points).toBe(5);
  });

  it('draws 1080x1920 results graphics cleanly across all 4 templates for ungrouped and grouped tournaments', () => {
    expect(RESULTS_GRAPHIC_WIDTH).toBe(1080);
    expect(RESULTS_GRAPHIC_HEIGHT).toBe(1920);
    expect(RESULTS_QR_QUIET_MODULES).toBeGreaterThanOrEqual(4);
    expect(resultsFileName('Parahyba Open #12!')).toBe('parahyba-padel-parahyba-open-12-results.png');

    // Grouped Mexicano tournament.
    const grouped = createTournament({
      format: 'mexicano',
      mexicanoOption: 'ranked',
      scoreUnit: 'games',
      scoreMode: 'total',
      targetValue: 6,
      seed: 13,
      courts: [
        { number: 1, name: 'Quadra 1' },
        { number: 2, name: 'Quadra 2' },
      ],
      groups: [
        { id: 'g1', name: 'Grupo Ouro', color: 'amber' },
        { id: 'g2', name: 'Grupo Prata', color: 'pine' },
      ],
      players: [
        { id: 'a1', name: 'Ana Silva', groupId: 'g1' },
        { id: 'a2', name: 'Bruno Lima', groupId: 'g1' },
        { id: 'a3', name: 'Carla Souza', groupId: 'g1' },
        { id: 'a4', name: 'Diego Melo', groupId: 'g1' },
        { id: 'b1', name: 'Eva Costa', groupId: 'g2' },
        { id: 'b2', name: 'Fabio Reis', groupId: 'g2' },
        { id: 'b3', name: 'Gabi Nunes', groupId: 'g2' },
        { id: 'b4', name: 'Hugo Dias', groupId: 'g2' },
      ],
    });
    expect(grouped.ok).toBe(true);
    if (!grouped.ok) return;
    const gr1 = generateAllGroupRounds(grouped.value);
    expect(gr1.ok).toBe(true);
    if (!gr1.ok) return;
    let state = gr1.value.state;
    for (const match of state.matches) {
      const scored = applyScore(state, match.id, 4, 2);
      expect(scored.ok).toBe(true);
      if (scored.ok) state = scored.value;
    }
    const done = finishTournament(state);
    expect(done.ok).toBe(true);
    if (!done.ok) return;

    const groupedContent = buildResultsGraphicContent({
      copy: COPY['pt-BR'],
      locale: 'pt-BR',
      title: 'Parahyba Open Dezembro',
      eventDate: '2026-12-28',
      state: done.value,
      showStandings: true,
      publicLink: 'https://parahyba-padel.pages.dev/t/parahyba-open',
    });
    expect(groupedContent.groups).toHaveLength(2);
    expect(groupedContent.groups[0]?.groupColor).toBe('amber');
    const categorized = {
      ...done.value,
      groups: done.value.groups.map((group, index) => ({
        ...group,
        name: 'Category group ' + String(index + 1),
        genderCategory: index === 0 ? ('women' as const) : ('mixed' as const),
      })),
    };
    const categorizedResults = buildResultsGraphicContent({
      copy: COPY.de,
      locale: 'de',
      title: 'Results',
      eventDate: '2026-12-28',
      state: categorized,
      showStandings: true,
      publicLink: null,
    });
    expect(categorizedResults.groups.map((group) => group.groupName)).toEqual(['Category group 1 (Frauen)', 'Category group 2 (Mixed)']);
    const podium = podiumForTournamentState(categorized);
    expect(podium.map((entry) => [entry.groupName, entry.genderCategory])).toEqual([
      ['Category group 1', 'women'],
      ['Category group 2', 'mixed'],
    ]);
    expect(parsePodiumEntries(podium)).toEqual(podium);
    expect(categorized.groups[0]?.name).toBe('Category group 1');
    expect(groupedContent.link?.url).toBe('https://parahyba-padel.pages.dev/t/parahyba-open');

    // Open ungrouped tournament with standings table & invalid link rejected.
    const open = createTournament({
      format: 'mexicano',
      scoreUnit: 'games',
      scoreMode: 'total',
      targetValue: 6,
      seed: 3,
      courts: [{ number: 1, name: 'Quadra 1' }],
      players: [
        { id: 'p1', name: 'Ana' },
        { id: 'p2', name: 'Bia' },
        { id: 'p3', name: 'Caio' },
        { id: 'p4', name: 'Davi' },
      ],
    });
    expect(open.ok).toBe(true);
    if (!open.ok) return;
    const or1 = generateRound(open.value);
    expect(or1.ok).toBe(true);
    if (!or1.ok) return;
    const oscored = applyScore(or1.value.state, or1.value.state.matches[0]!.id, 5, 1);
    expect(oscored.ok).toBe(true);
    if (!oscored.ok) return;

    const openContent = buildResultsGraphicContent({
      copy: COPY.en,
      locale: 'en',
      title: 'Saturday Cup',
      eventDate: '2026-12-28',
      state: oscored.value,
      showStandings: true,
      publicLink: 'data:text/html,bad',
    });
    expect(openContent.link).toBeNull();

    for (const template of FLYER_TEMPLATE_IDS) {
      const ctx1 = mockCanvasContext();
      expect(() => drawResultsGraphic(ctx1, groupedContent, { template })).not.toThrow();
      const ctx2 = mockCanvasContext();
      expect(() => drawResultsGraphic(ctx2, openContent, { template })).not.toThrow();
    }
  });

  it('hides QR toggle for private test tournaments and avoids localStorage writes in readOnly spectator mode', () => {
    const created = createTournament({
      format: 'mexicano',
      scoreUnit: 'games',
      scoreMode: 'total',
      targetValue: 6,
      seed: 1,
      courts: [{ number: 1, name: 'Quadra 1' }],
      players: [
        { id: 'p1', name: 'Ana' },
        { id: 'p2', name: 'Bia' },
        { id: 'p3', name: 'Caio' },
        { id: 'p4', name: 'Davi' },
      ],
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const tournament: StoredTournament = {
      id: 'priv-1',
      slug: 'priv-1',
      title: 'Private Test Cup',
      eventDate: '2026-12-28',
      startTime: '16:30',
      endTime: '',
      phase: 'finished',
      isTest: true,
      isPrivateTest: true,
      privateViewKey: 'secret-key-never-in-qr',
      engine: created.value,
      livestreams: {},
      randomRounds: [],
      groupRandomRounds: {},
      queuedMatchIds: [],
      completedAt: '2026-12-28T19:00:00Z',
      version: 1,
    };

    const { container } = render(
      <ResultsShareCard copy={COPY.en} locale="en" tournament={tournament} readOnly={true} />,
    );
    expect(container.querySelector('[data-results-share-card="1"]')).not.toBeNull();
    // Private test tournaments never expose a QR/public link toggle.
    expect(container.querySelector('[data-results-show-qr="1"]')).toBeNull();
    // Clicking template button in readOnly spectator mode must not touch localStorage.
    fireEvent.click(container.querySelector('[data-results-template="coastal"]')!);
    expect(window.localStorage.length).toBe(0);
    // Share button stays hidden when navigator.canShare is unavailable.
    expect(container.querySelector('[data-results-share="1"]')).toBeNull();
  });
});
