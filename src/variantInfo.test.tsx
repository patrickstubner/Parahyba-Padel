import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, rs } from '@rstest/core';
import { App } from './App.tsx';
import { COPY, LOCALES } from './i18n.ts';
import { de } from './i18n/de.ts';

const pt = COPY['pt-BR'];

function addPlayers(count: number) {
  for (let i = 1; i <= count; i += 1) {
    fireEvent.change(screen.getByLabelText(pt.playerName), { target: { value: `Jogador ${i}` } });
    fireEvent.click(screen.getByRole('button', { name: pt.addPlayer }));
  }
}

function placeholders(value: string): string[] {
  return (value.match(/\{[^{}]*\}/g) ?? []).sort();
}

describe('prototype variant explanations', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.history.replaceState({}, '', '/');
    rs.stubGlobal(
      'fetch',
      rs.fn(async () => new Response(JSON.stringify({ error: 'not_found' }), { status: 404 })),
    );
  });

  it('shows the detailed Mexicano logic for every variant and the comparison cards in setup', () => {
    render(<App />);
    fireEvent.click(document.querySelector('[data-algo-info-btn="setup"]')!);
    const box = document.querySelector('[data-algo-info="1"]') as HTMLElement;
    expect(box).not.toBeNull();
    expect(box.textContent).toContain(pt.algoInfoTitle);

    const variants = [
      ['classic', pt.mexClassicHow1, pt.mexClassicGap],
      ['rotation', pt.mexRotationHow3, pt.mexRotationGap],
      ['swiss', pt.mexSwissHow2, pt.mexSwissGap],
      ['elo', pt.mexEloHow2, pt.mexEloGap],
      ['super8', pt.mexSuper8How1, pt.mexSuper8Gap],
      ['rei', pt.mexReiHow2, pt.mexReiGap],
      ['super_mexicano', pt.mexSuperMexHow2, pt.mexSuperMexGap],
      ['team', pt.mexTeamHow1, pt.mexTeamGap],
    ] as const;
    for (const [id, how, gap] of variants) {
      fireEvent.click(document.querySelector(`[data-algo-info-tab="${id}"]`)!);
      const body = document.querySelector(`[data-algo-info-variant="${id}"]`) as HTMLElement;
      expect(body).not.toBeNull();
      expect(body.textContent).toContain(pt.viHowPaired);
      expect(body.textContent).toContain(how);
      expect(body.textContent).toContain(pt.viShortExample);
      expect(body.textContent).toContain(gap);
      expect(body.textContent).toContain(pt.viHonestNote);
      expect((body.querySelector('[data-algo-strength="1"]') as HTMLElement).textContent).toContain(pt.strengths);
      expect((body.querySelector('[data-algo-weakness="1"]') as HTMLElement).textContent).toContain('• ');
    }

    // Default Mexicano variant is Classic, so its tab carries the "currently selected" marker.
    fireEvent.click(document.querySelector('[data-algo-info-tab="classic"]')!);
    expect(document.querySelector('[data-algo-info-variant="classic"]')!.textContent).toContain(pt.viCurrentlySelected);
    fireEvent.click(document.querySelector('[data-algo-info-tab="rei"]')!);
    expect(document.querySelector('[data-algo-info-variant="rei"]')!.textContent).not.toContain(pt.viCurrentlySelected);

    fireEvent.click(document.querySelector('[data-algo-info-tab="compare"]')!);
    const cards = document.querySelectorAll('[data-algo-compare-card]');
    expect(cards.length).toBe(8);
    expect(document.querySelector('[data-algo-compare="1"]')!.textContent).toContain(pt.mexCmpPartner);
    expect(document.querySelector('[data-algo-compare="1"]')!.textContent).toContain(pt.viCompareNote);
    expect(document.querySelectorAll('[data-algo-compare="1"] [data-compare-badge="good"]').length).toBeGreaterThan(0);
    expect(document.querySelectorAll('[data-algo-compare="1"] [data-compare-badge="bad"]').length).toBeGreaterThan(0);

    fireEvent.click(document.querySelector('[data-algo-info-close-bottom="1"]')!);
    expect(document.querySelector('[data-algo-info="1"]')).toBeNull();
  });

  it('shows the detailed Americano variants and their comparison in setup', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: pt.americanoFixed }));
    fireEvent.click(document.querySelector('[data-am-info-btn="setup"]')!);
    expect(document.querySelector('[data-am-info="1"]')).not.toBeNull();

    const variants = [
      ['team', pt.amTeamHow1, pt.amTeamGap],
      ['individual', pt.amIndividualHow2, pt.amIndividualGap],
      ['mixed', pt.amMixedHow1, pt.amMixedGap],
    ] as const;
    for (const [id, how, gap] of variants) {
      fireEvent.click(document.querySelector(`[data-am-info-tab="${id}"]`)!);
      const body = document.querySelector(`[data-am-info-body="${id}"]`) as HTMLElement;
      expect(body).not.toBeNull();
      expect(body.textContent).toContain(pt.viHowPairedScored);
      expect(body.textContent).toContain(how);
      expect(body.textContent).toContain(gap);
      expect(body.querySelector('[data-am-strength="1"]')).not.toBeNull();
      expect(body.querySelector('[data-am-weakness="1"]')).not.toBeNull();
    }
    fireEvent.click(document.querySelector('[data-am-info-tab="team"]')!);
    expect(document.querySelector('[data-am-info-body="team"]')!.textContent).toContain(pt.viCurrentlySelected);

    fireEvent.click(document.querySelector('[data-am-info-tab="compare"]')!);
    expect(document.querySelectorAll('[data-am-compare-card]').length).toBe(3);
    expect(document.querySelector('[data-am-compare="1"]')!.textContent).toContain(pt.amCmpFormat);
  });

  it('opens the live Mexicano info on the selected variant and shows the Mexicano rules text', () => {
    render(<App />);
    fireEvent.click(document.querySelector('[data-algo-option="swiss"]')!);
    addPlayers(6);
    fireEvent.click(screen.getByRole('button', { name: /Preparar torneio/ }));
    fireEvent.click(screen.getByRole('button', { name: /Iniciar torneio/ }));

    expect(document.querySelector('[data-algo-live="1"]')).not.toBeNull();
    fireEvent.click(document.querySelector('[data-algo-live="1"] [data-algo-info-btn]')!);
    const selected = document.querySelector('[data-algo-info-tab="swiss"]') as HTMLElement;
    expect(selected.getAttribute('aria-pressed')).toBe('true');
    expect(document.querySelector('[data-algo-info-variant="swiss"]')!.textContent).toContain(pt.viCurrentlySelected);

    fireEvent.click(screen.getByText(new RegExp(pt.howWePlay)));
    const rules = document.querySelector('[data-how-we-play="1"]') as HTMLElement;
    expect(rules).not.toBeNull();
    expect(rules.getAttribute('data-how-we-play-variant')).toBe('balanced');
    expect(rules.textContent).toContain(pt.mexSwissHow2);
    expect(rules.textContent).not.toContain(pt.mexClassicHow2);
    expect(rules.textContent).toContain(pt.rulesMexFairness);
    expect(rules.textContent).toContain(pt.rulesBothPlayers);
    expect(rules.textContent).not.toContain('{');
  });

  it('shows the Americano rules text and the team schedule note live', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: pt.americanoFixed }));
    addPlayers(8);
    fireEvent.click(screen.getByRole('button', { name: /Preparar torneio/ }));
    fireEvent.click(screen.getByRole('button', { name: /Iniciar torneio/ }));

    expect(document.querySelector('[data-am-live="1"]')).not.toBeNull();
    expect(document.querySelector('[data-am-live-schedule="1"]')!.textContent).toContain(pt.fullRound.trim());
    fireEvent.click(document.querySelector('[data-am-info-btn="live"]')!);
    expect(document.querySelector('[data-am-info-body="team"]')!.textContent).toContain(pt.amTeamHow2);

    fireEvent.click(screen.getByText(new RegExp(pt.howWePlay)));
    const rules = document.querySelector('[data-how-we-play="1"]') as HTMLElement;
    expect(rules.getAttribute('data-how-we-play-variant')).toBe('team');
    expect(rules.textContent).toContain(pt.amTeamHow1);
    expect(rules.textContent).not.toContain(pt.rulesAmPartners);
    expect(rules.textContent).not.toContain('{');
  });

  it('supports Super Mexicano in setup, shows 1-court hint, renders live bonus badges and standings column, and switches live', () => {
    render(<App />);
    // Default setup has 2 courts -> selecting Super Mexicano does NOT show the 1-court hint.
    fireEvent.click(document.querySelector('[data-algo-option="super_mexicano"]')!);
    expect(document.querySelector('[data-super-mexicano-one-court-hint="1"]')).toBeNull();

    // Switching to 1 court shows the 1-court hint in Setup.
    fireEvent.click(screen.getByRole('button', { name: '−' }));
    expect(document.querySelector('[data-super-mexicano-one-court-hint="1"]')?.textContent).toContain(pt.superMexicanoOneCourtHint);

    // Back to 2 courts with 8 players and start the tournament.
    fireEvent.click(screen.getByRole('button', { name: '+' }));
    expect(document.querySelector('[data-super-mexicano-one-court-hint="1"]')).toBeNull();
    addPlayers(8);
    fireEvent.click(screen.getByRole('button', { name: /Preparar torneio/ }));
    fireEvent.click(screen.getByRole('button', { name: /Iniciar torneio/ }));

    // Court headers show +2 and +1 bonus badges; standings show Bonus column and note.
    expect(document.querySelector('[data-super-mexicano-bonus-badge="2"]')).not.toBeNull();
    expect(document.querySelector('[data-super-mexicano-bonus-badge="1"]')).not.toBeNull();
    expect(document.querySelector('[data-col-bonus="1"]')?.textContent).toContain(pt.bonusShort);
    expect(document.querySelector('[data-super-mexicano-note="1"]')?.textContent).toContain(pt.superMexicanoBonusNote);

    // "How we play here" explains Super Mexicano.
    fireEvent.click(screen.getByText(new RegExp(pt.howWePlay)));
    const rules = document.querySelector('[data-how-we-play="1"]') as HTMLElement;
    expect(rules.getAttribute('data-how-we-play-variant')).toBe('super_mexicano');
    expect(rules.textContent).toContain(pt.mexSuperMexHow2);

    // Switching live to Classic hides the bonus column and badges; switching back restores them.
    fireEvent.click(document.querySelector('[data-algo-live="1"] [data-algo-option="classic"]')!);
    expect(document.querySelector('[data-col-bonus="1"]')).toBeNull();
    expect(document.querySelector('[data-super-mexicano-bonus-badge="2"]')).toBeNull();
    fireEvent.click(document.querySelector('[data-algo-live="1"] [data-algo-option="super_mexicano"]')!);
    expect(document.querySelector('[data-col-bonus="1"]')).not.toBeNull();
    expect(document.querySelector('[data-super-mexicano-bonus-badge="2"]')).not.toBeNull();
  });
});

describe('variant explanation translations', () => {
  const keys = Object.keys(pt).filter((key) => /^(vi|mex[A-Z]|am[A-Z]|lvl|rules)/.test(key)) as Array<keyof typeof pt>;

  it('translates every new variant key in all 11 languages with matching placeholders', () => {
    expect(LOCALES.length).toBe(11);
    expect(keys.length).toBeGreaterThanOrEqual(140);
    for (const locale of LOCALES) {
      const copy = COPY[locale];
      expect(Object.keys(copy).sort()).toEqual(Object.keys(pt).sort());
      for (const key of keys) {
        const value = copy[key];
        expect(value.trim().length).toBeGreaterThan(0);
        expect(placeholders(value)).toEqual(placeholders(pt[key]));
        if (locale !== 'en' && locale !== 'pt-BR' && pt[key].length > 40) {
          expect(value).not.toBe(COPY.en[key]);
        }
      }
    }
  });

  it('keeps Swiss German spelling and never says "Super Admin"', () => {
    expect(JSON.stringify(de)).not.toContain('ß');
    for (const locale of LOCALES) {
      expect(JSON.stringify(COPY[locale])).not.toContain('Super Admin');
    }
  });
});
