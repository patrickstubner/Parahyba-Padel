import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, rs } from '@rstest/core';
import { App } from './App.tsx';
import { COPY, LOCALES } from './i18n.ts';
import { parseSession, SESSION_KEY, type AppSession } from './state/storage.ts';
import { howWePlayRules, howWePlayVariant } from './lib/howWePlay.ts';
import type { TournamentConfig } from './engine/types.ts';

const pt = COPY['pt-BR'];

function addPlayers(count: number) {
  for (let i = 1; i <= count; i += 1) {
    fireEvent.change(screen.getByLabelText(pt.playerName), { target: { value: 'Jogador ' + i } });
    fireEvent.click(screen.getByRole('button', { name: pt.addPlayer }));
  }
}

function startMexicano(algo: string, players = 8) {
  const view = render(<App />);
  fireEvent.click(document.querySelector('[data-algo-option="' + algo + '"]')!);
  addPlayers(players);
  fireEvent.click(screen.getByRole('button', { name: pt.prepareTournament }));
  fireEvent.click(screen.getByRole('button', { name: /Iniciar torneio/ }));
  return view;
}

function startAmericano(variant: string) {
  const view = render(<App />);
  fireEvent.click(screen.getByRole('button', { name: pt.americanoFixed }));
  fireEvent.click(document.querySelector('[data-am-option="' + variant + '"]')!);
  addPlayers(8);
  fireEvent.click(screen.getByRole('button', { name: pt.prepareTournament }));
  fireEvent.click(screen.getByRole('button', { name: /Iniciar torneio/ }));
  return view;
}

function openCard(): HTMLElement {
  fireEvent.click(screen.getByText(new RegExp(pt.howWePlay)));
  const rules = document.querySelector('[data-how-we-play="1"]') as HTMLElement;
  expect(rules).not.toBeNull();
  return rules;
}

function heading(): string {
  return (screen.getByText(new RegExp(pt.howWePlay)).textContent ?? '').trim();
}

function expectScoring(rules: HTMLElement) {
  const config = JSON.parse(window.localStorage.getItem(SESSION_KEY) ?? '{}').tournament.engine.config as TournamentConfig;
  const unit = config.scoreUnit === 'points' ? pt.points : pt.gamesUnit;
  const score = (config.scoreMode === 'total' ? pt.rulesScoreTotal : pt.rulesScoreTarget)
    .replace('{target}', String(config.targetValue))
    .replace('{unit}', unit);
  expect(rules.textContent).toContain(score);
  expect(rules.textContent).toContain(config.scoreUnit === 'points' ? pt.rulesPointBall : pt.rulesGameCount);
  expect(rules.textContent).toContain(pt.rulesBothPlayers);
  expect(rules.textContent).not.toContain('{');
}

const CLASSIC_LINES = [pt.mexClassicHow2, pt.mexClassicHow3];

describe('how we play here shows the active tournament variant', () => {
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

  const mexicanoCases = [
    { algo: 'classic', variant: 'ranked', name: pt.algoClassic, lines: [pt.mexClassicHow1, pt.mexClassicHow2, pt.mexClassicHow3] },
    { algo: 'swiss', variant: 'balanced', name: pt.algoSwiss, lines: [pt.mexSwissHow1, pt.mexSwissHow2, pt.mexSwissHow3] },
    { algo: 'rotation', variant: 'rematch_avoidance', name: pt.algoRotation, lines: [pt.mexRotationHow1, pt.mexRotationHow2, pt.mexRotationHow3] },
    { algo: 'rei', variant: 'court_priority', name: pt.algoRei, lines: [pt.mexReiHow1, pt.mexReiHow2, pt.mexReiHow3, pt.mexReiHow4] },
    { algo: 'super8', variant: 'super8', name: pt.algoSuper8, lines: [pt.mexSuper8How1, pt.mexSuper8How2, pt.mexSuper8How3] },
    { algo: 'elo', variant: 'elo', name: pt.algoElo, lines: [pt.mexEloHow1, pt.mexEloHow2, pt.mexEloHow3, pt.rulesEloHidden] },
  ] as const;

  for (const testCase of mexicanoCases) {
    it('explains Mexicano ' + testCase.variant + ' with its own rules and name', () => {
      startMexicano(testCase.algo);
      expect(heading()).toContain('Mexicano · ' + testCase.name);
      const rules = openCard();
      expect(rules.getAttribute('data-how-we-play-variant')).toBe(testCase.variant);
      expect(rules.querySelector('[data-how-we-play-title="1"]')!.textContent).toBe('Mexicano · ' + testCase.name);
      for (const line of testCase.lines) {
        expect(rules.textContent).toContain(line);
      }
      if (testCase.variant !== 'ranked') {
        for (const line of CLASSIC_LINES) {
          expect(rules.textContent).not.toContain(line);
        }
      }
      if (testCase.variant === 'elo') {
        expect(rules.textContent).not.toContain(pt.mexEloHow4);
      } else {
        expect(rules.textContent).not.toContain(pt.rulesEloHidden);
        expect(rules.textContent).not.toContain(pt.mexEloHow1);
      }
      if (testCase.variant === 'super8') {
        expect(rules.textContent).not.toContain(pt.rulesMexRandom.replace('Random', pt.randomBadge));
      } else {
        expect(rules.textContent).toContain(pt.rulesMexRandom.replace('Random', pt.randomBadge));
      }
      expect(rules.textContent).toContain(pt.rulesMexWinner.replace('{unit}', pt.gamesUnit));
      expectScoring(rules);
    });
  }

  it('explains the random Mexicano option with random pairings instead of the classic ranked rules', () => {
    const view = startMexicano('classic');
    view.unmount();
    const saved = JSON.parse(window.localStorage.getItem(SESSION_KEY) ?? '{}');
    saved.tournament.engine.config.mexicanoOption = 'random';
    saved.tournament.engine.config.useElo = false;
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(saved));
    render(<App />);
    expect(heading()).toContain('Mexicano · ' + pt.rulesRandomName);
    const rules = openCard();
    expect(rules.getAttribute('data-how-we-play-variant')).toBe('random');
    expect(rules.textContent).toContain(pt.rulesRandomHow1);
    expect(rules.textContent).toContain(pt.rulesRandomHow2);
    for (const line of CLASSIC_LINES) {
      expect(rules.textContent).not.toContain(line);
    }
    expectScoring(rules);
  });

  it('shows the Swiss mix rules for a balanced tournament in the spectator view', () => {
    const view = startMexicano('swiss');
    view.unmount();
    const saved = JSON.parse(window.localStorage.getItem(SESSION_KEY) ?? '{}');
    window.history.replaceState({}, '', '/t/' + (saved.tournament.slug ?? saved.tournament.id));
    render(<App />);
    const rules = openCard();
    expect(rules.getAttribute('data-how-we-play-variant')).toBe('balanced');
    expect(rules.textContent).toContain(pt.mexSwissHow2);
    expect(rules.textContent).not.toContain(pt.mexClassicHow2);
  });

  const americanoCases = [
    { variant: 'team', name: pt.teamAmericano, lines: [pt.amTeamHow1, pt.amTeamHow2, pt.amTeamHow3], absent: [pt.amIndividualHow1, pt.amMixedHow1] },
    { variant: 'individual', name: pt.individualAmericano, lines: [pt.amIndividualHow1, pt.amIndividualHow2, pt.amIndividualHow3], absent: [pt.amTeamHow1, pt.amMixedHow1] },
    { variant: 'mixed', name: pt.mixedAmericano, lines: [pt.amMixedHow1, pt.amMixedHow2, pt.amMixedHow3], absent: [pt.amTeamHow1, pt.amIndividualHow1] },
  ] as const;

  for (const testCase of americanoCases) {
    it('explains Americano ' + testCase.variant + ' with its own rules and name', () => {
      startAmericano(testCase.variant);
      expect(heading()).toContain('Americano · ' + testCase.name);
      const rules = openCard();
      expect(rules.getAttribute('data-how-we-play-variant')).toBe(testCase.variant);
      for (const line of testCase.lines) {
        expect(rules.textContent).toContain(line);
      }
      for (const line of testCase.absent) {
        expect(rules.textContent).not.toContain(line);
      }
      expect(rules.textContent).not.toContain(pt.rulesMexFairness);
      expect(rules.textContent).toContain(pt.rulesAmWinner.replace('{unit}', pt.gamesUnit));
      expectScoring(rules);
    });
  }
});

describe('random Mexicano option persistence', () => {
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
  });

  it('keeps mexicanoOption random when a stored session is parsed and reloaded', () => {
    const view = startMexicano('classic');
    view.unmount();
    const saved = JSON.parse(window.localStorage.getItem(SESSION_KEY) ?? '{}') as AppSession;
    saved.tournament!.engine.config.mexicanoOption = 'random';
    const parsed = parseSession(saved, { ...saved, tournament: null });
    expect(parsed.tournament?.engine.config.mexicanoOption).toBe('random');
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(saved));
    render(<App />);
    const stored = JSON.parse(window.localStorage.getItem(SESSION_KEY) ?? '{}') as AppSession;
    expect(stored.tournament?.engine.config.mexicanoOption).toBe('random');
    const rules = openCard();
    expect(rules.getAttribute('data-how-we-play-variant')).toBe('random');
    expect(rules.textContent).toContain(pt.rulesRandomHow1);
  });
});

describe('how we play variant resolution', () => {
  const base = { format: 'mexicano', americanoVariant: 'team', mexicanoOption: 'ranked', useElo: false } as const;

  it('maps every Mexicano option and the Elo flag', () => {
    expect(howWePlayVariant({ ...base, mexicanoOption: 'ranked' })).toBe('ranked');
    expect(howWePlayVariant({ ...base, mexicanoOption: 'balanced' })).toBe('balanced');
    expect(howWePlayVariant({ ...base, mexicanoOption: 'rematch_avoidance' })).toBe('rematch_avoidance');
    expect(howWePlayVariant({ ...base, mexicanoOption: 'court_priority' })).toBe('court_priority');
    expect(howWePlayVariant({ ...base, mexicanoOption: 'super8' })).toBe('super8');
    expect(howWePlayVariant({ ...base, mexicanoOption: 'super_mexicano' })).toBe('super_mexicano');
    expect(howWePlayVariant({ ...base, mexicanoOption: 'team' })).toBe('mexicano_team');
    expect(howWePlayVariant({ ...base, mexicanoOption: 'random' })).toBe('random');
    expect(howWePlayVariant({ ...base, mexicanoOption: 'ranked', useElo: true })).toBe('elo');
    expect(howWePlayVariant({ ...base, mexicanoOption: 'balanced', useElo: true })).toBe('elo');
    // The engine ignores Elo for Super 8 and random pairings.
    expect(howWePlayVariant({ ...base, mexicanoOption: 'super8', useElo: true })).toBe('super8');
    expect(howWePlayVariant({ ...base, mexicanoOption: 'random', useElo: true })).toBe('random');
  });

  it('maps every Americano variant', () => {
    expect(howWePlayVariant({ ...base, format: 'americano', americanoVariant: 'team' })).toBe('team');
    expect(howWePlayVariant({ ...base, format: 'americano', americanoVariant: 'individual' })).toBe('individual');
    expect(howWePlayVariant({ ...base, format: 'americano', americanoVariant: 'mixed' })).toBe('mixed');
  });

  it('returns non-empty translated lines for every variant in all 11 languages', () => {
    const configs: Array<Parameters<typeof howWePlayRules>[1]> = [
      { ...base, mexicanoOption: 'ranked' },
      { ...base, mexicanoOption: 'balanced' },
      { ...base, mexicanoOption: 'rematch_avoidance' },
      { ...base, mexicanoOption: 'court_priority' },
      { ...base, mexicanoOption: 'super8' },
      { ...base, mexicanoOption: 'super_mexicano' },
      { ...base, mexicanoOption: 'team' },
      { ...base, mexicanoOption: 'random' },
      { ...base, useElo: true },
      { ...base, format: 'americano', americanoVariant: 'team' },
      { ...base, format: 'americano', americanoVariant: 'individual' },
      { ...base, format: 'americano', americanoVariant: 'mixed' },
    ];
    expect(LOCALES.length).toBe(11);
    for (const locale of LOCALES) {
      const titles = new Set<string>();
      for (const config of configs) {
        const rules = howWePlayRules(COPY[locale], config);
        expect(rules.lines.length).toBeGreaterThan(1);
        for (const line of rules.lines) {
          expect(line.trim().length).toBeGreaterThan(0);
        }
        expect(rules.title).toContain(' · ');
        titles.add(rules.title);
      }
      expect(titles.size).toBe(configs.length);
    }
  });
});
