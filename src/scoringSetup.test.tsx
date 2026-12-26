import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from '@rstest/core';
import { App } from './App.tsx';
import { COPY } from './i18n.ts';
import { parseTargetDraft, scoringDefaultsForUnit } from './state/draftOps.ts';
import { applyTemplate, emptyDraft, TEMPLATES } from './state/templates.ts';

const pt = COPY['pt-BR'];

function targetInput(): HTMLInputElement {
  return screen.getByLabelText(pt.targetValue) as HTMLInputElement;
}

function prepareButton(): HTMLButtonElement {
  return document.querySelector('[data-prepare-btn="1"]') as HTMLButtonElement;
}

function addPlayers(names: string[]) {
  for (const name of names) {
    fireEvent.change(screen.getByLabelText(pt.playerName), { target: { value: name } });
    fireEvent.click(screen.getByRole('button', { name: pt.addPlayer }));
  }
}

function pill(name: string): HTMLElement {
  return screen.getByRole('button', { name });
}

describe('scoring target input and mode defaults', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('starts a new tournament with Games, win target (first to) 3', () => {
    const draft = emptyDraft('2026-12-26');
    expect(draft.scoreUnit).toBe('games');
    expect(draft.scoreMode).toBe('target');
    expect(draft.targetValue).toBe(3);
    render(<App />);
    expect(targetInput().value).toBe('3');
    expect(pill(pt.gamesDefault).className).toContain('is-active');
    expect(pill(pt.targetMode).className).toContain('is-active');
  });

  it('defines Games -> first to 3 and Points -> total 21', () => {
    expect(scoringDefaultsForUnit('games')).toEqual({ scoreMode: 'target', targetValue: 3 });
    expect(scoringDefaultsForUnit('points')).toEqual({ scoreMode: 'total', targetValue: 21 });
  });

  it('parses the target draft text without snapping empty input to 1', () => {
    expect(parseTargetDraft('')).toBeNull();
    expect(parseTargetDraft('0')).toBeNull();
    expect(parseTargetDraft('00')).toBeNull();
    expect(parseTargetDraft('1')).toBe(1);
    expect(parseTargetDraft('21')).toBe(21);
    expect(parseTargetDraft('99')).toBe(99);
    expect(parseTargetDraft('abc')).toBeNull();
  });

  it('lets the user clear the target completely and type 21 without snapping back to 1', () => {
    render(<App />);
    const input = targetInput();
    fireEvent.change(input, { target: { value: '' } });
    expect(targetInput().value).toBe('');
    fireEvent.change(targetInput(), { target: { value: '2' } });
    expect(targetInput().value).toBe('2');
    fireEvent.change(targetInput(), { target: { value: '21' } });
    expect(targetInput().value).toBe('21');
    fireEvent.change(targetInput(), { target: { value: '2' } });
    fireEvent.change(targetInput(), { target: { value: '' } });
    expect(targetInput().value).toBe('');
    fireEvent.change(targetInput(), { target: { value: '3' } });
    fireEvent.change(targetInput(), { target: { value: '32' } });
    expect(targetInput().value).toBe('32');
  });

  it('keeps the target a required field: empty blocks preparing the tournament', () => {
    render(<App />);
    addPlayers(['Lucas M.', 'Rafael S.', 'Camila R.', 'Bruno T.']);
    expect(targetInput().required).toBe(true);
    expect(targetInput().min).toBe('1');
    fireEvent.change(targetInput(), { target: { value: '' } });
    expect(screen.getByText(pt.targetRequired)).toBeInTheDocument();
    expect(targetInput()).toHaveAttribute('aria-invalid', 'true');
    // The button stays clickable so mobile users can tap it and be guided to the missing field.
    expect(prepareButton().disabled).toBe(false);
    fireEvent.click(prepareButton());
    expect(screen.queryByText('PRIMEIROS JOGOS · RODADA 1')).toBeNull();
    expect(document.querySelector('[data-setup-summary="1"]')).not.toBeNull();
    fireEvent.change(targetInput(), { target: { value: '0' } });
    expect(targetInput().value).toBe('0');
    fireEvent.click(prepareButton());
    expect(screen.queryByText('PRIMEIROS JOGOS · RODADA 1')).toBeNull();
    fireEvent.change(targetInput(), { target: { value: '5' } });
    expect(document.querySelector('[data-target-required="1"]')).toBeNull();
    expect(prepareButton().disabled).toBe(false);
    fireEvent.click(prepareButton());
    expect(screen.getByText('PRIMEIROS JOGOS · RODADA 1')).toBeInTheDocument();
  });

  it('shows the required hint in German with Swiss ss', () => {
    expect(COPY.de.targetRequired).toContain('Pflichtfeld');
    expect(COPY.de.targetRequired).not.toContain('\u00df');
    expect(pt.targetRequired).toContain('obrigatório');
  });

  it('switches to Points -> total 21 and back to Games -> first to 3', () => {
    render(<App />);
    fireEvent.click(pill(pt.points));
    expect(pill(pt.totalMode).className).toContain('is-active');
    expect(targetInput().value).toBe('21');
    fireEvent.click(pill(pt.gamesDefault));
    expect(pill(pt.targetMode).className).toContain('is-active');
    expect(targetInput().value).toBe('3');
  });

  it('allows free editing of sub-mode and value after switching', () => {
    render(<App />);
    fireEvent.click(pill(pt.points));
    fireEvent.click(pill(pt.targetMode));
    expect(pill(pt.targetMode).className).toContain('is-active');
    expect(targetInput().value).toBe('21');
    fireEvent.change(targetInput(), { target: { value: '' } });
    expect(targetInput().value).toBe('');
    fireEvent.change(targetInput(), { target: { value: '15' } });
    expect(targetInput().value).toBe('15');
    // Clicking the already active unit does not reset the edited values.
    fireEvent.click(pill(pt.points));
    expect(pill(pt.targetMode).className).toContain('is-active');
    expect(targetInput().value).toBe('15');
    fireEvent.click(pill(pt.gamesDefault));
    fireEvent.click(pill(pt.totalMode));
    fireEvent.change(targetInput(), { target: { value: '6' } });
    expect(pill(pt.totalMode).className).toContain('is-active');
    expect(targetInput().value).toBe('6');
  });

  it('restores the unit default when switching units after clearing the field', () => {
    render(<App />);
    fireEvent.change(targetInput(), { target: { value: '' } });
    fireEvent.click(pill(pt.points));
    expect(targetInput().value).toBe('21');
    fireEvent.change(targetInput(), { target: { value: '' } });
    fireEvent.click(pill(pt.gamesDefault));
    expect(targetInput().value).toBe('3');
  });

  it('keeps the scoring values configured in templates', () => {
    for (const template of TEMPLATES) {
      const applied = applyTemplate(template, 'pt-BR', emptyDraft('2026-12-26'));
      expect(applied.scoreUnit).toBe(template.scoreUnit);
      expect(applied.scoreMode).toBe(template.scoreMode);
      expect(applied.targetValue).toBe(template.targetValue);
    }
    render(<App />);
    const template = TEMPLATES[0];
    if (!template) {
      throw new Error('Expected at least one template');
    }
    fireEvent.change(targetInput(), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText(pt.chooseTemplate), { target: { value: template.id } });
    expect(targetInput().value).toBe(String(template.targetValue));
    expect(pill(template.scoreMode === 'total' ? pt.totalMode : pt.targetMode).className).toContain('is-active');
  });
});
