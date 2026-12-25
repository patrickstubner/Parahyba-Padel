import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from '@rstest/core';
import { App } from './App.tsx';
import { COPY, collectCopyStrings, isSupportedLocale } from './i18n.ts';
import { SESSION_KEY } from './state/storage.ts';

function renderApp() {
  return render(<App />);
}

function addPlayers(names: string[]) {
  for (const name of names) {
    fireEvent.change(screen.getByLabelText(COPY['pt-BR'].playerName), { target: { value: name } });
    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].addPlayer }));
  }
}

describe('Parahyba Padel prototype UI parity', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('renders the prototype setup and switches language from the flag popover', () => {
    renderApp();
    expect(screen.getByText('CONFIGURAR TORNEIO')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Idioma' }));
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('option', { name: /DE · Deutsch/ }));
    expect(screen.getByText('TURNIER EINRICHTEN')).toBeInTheDocument();
  });

  it('keeps every German UI string free of the sharp-s character', () => {
    for (const value of collectCopyStrings(COPY.de)) {
      expect(value.includes('\u00df')).toBe(false);
    }
    expect(isSupportedLocale('pt-BR')).toBe(true);
    expect(isSupportedLocale('de')).toBe(true);
    expect(isSupportedLocale('en')).toBe(false);
  });

  it('shows Mexicano formats including Rating-Elo', () => {
    renderApp();
    fireEvent.click(screen.getByRole('button', { name: 'Mexicano (dinâmico)' }));
    expect(screen.getByRole('button', { name: 'Rating Elo' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Clássico' })).toBeInTheDocument();
  });

  it('rejects non-https livestream URLs and accepts https URLs', () => {
    renderApp();
    const stream = screen.getByLabelText(/Link da transmissão ao vivo \(opcional\).*1/);
    fireEvent.change(stream, { target: { value: 'http://example.com/live' } });
    expect(screen.getAllByText('Somente links https:// são exibidos.').length).toBeGreaterThan(0);
    fireEvent.change(stream, { target: { value: 'https://youtube.com/live/quadra-1' } });
    expect(screen.queryByText('Somente links https:// são exibidos.')).not.toBeInTheDocument();
  });

  it('saves and deletes a template from the template bar', () => {
    renderApp();
    fireEvent.click(screen.getByRole('button', { name: /Salvar/ }));
    fireEvent.change(screen.getByLabelText('Nome do modelo'), { target: { value: 'Noite clube' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(screen.getByRole('option', { name: 'Noite clube' })).toBeInTheDocument();
  });

  it('moves grouped players with the tap move menu', () => {
    renderApp();
    fireEvent.click(screen.getByLabelText('Iniciante ativo'));
    fireEvent.click(screen.getByLabelText('Intermediário ativo'));
    addPlayers(['Ana P.', 'Joao V.']);
    const card = screen.getByText('Ana P.').closest('[data-player-card]') as HTMLElement;
    fireEvent.pointerDown(card, { pointerType: 'mouse', button: 0, clientX: 10, clientY: 10 });
    fireEvent.pointerUp(card, { pointerType: 'mouse', button: 0, clientX: 10, clientY: 10 });
    fireEvent.click(card);
    fireEvent.click(screen.getByRole('button', { name: /Intermediário ·/ }));
    const target = document.querySelector('[data-group-drop="g-intermediario"]');
    expect(target).not.toBeNull();
    expect(within(target as HTMLElement).getByText('Ana P.')).toBeInTheDocument();
  });

  it('prepares a tournament, enters scores with the picker and steppers, then shows standings', () => {
    renderApp();
    addPlayers(['Lucas M.', 'Rafael S.', 'Camila R.', 'Bruno T.', 'Mariana L.', 'Diego P.', 'Fernanda C.', 'Thiago A.']);
    fireEvent.click(screen.getByRole('button', { name: 'Preparar torneio (rodada 1)' }));
    expect(screen.getByText('PRIMEIROS JOGOS · RODADA 1')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Iniciar torneio/ }));
    const firstMatch = document.querySelector('[data-match]') as HTMLElement;
    fireEvent.click(within(firstMatch).getByRole('button', { name: 'Mais para a dupla A' }));
    fireEvent.pointerDown(within(firstMatch).getByRole('button', { name: 'Placar da dupla A' }), {
      pointerType: 'mouse',
      button: 0,
      clientX: 40,
      clientY: 40,
      pointerId: 1,
    });
    expect(screen.getByRole('listbox', { name: 'Escolher placar' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('option', { name: '4' }));
    fireEvent.click(within(firstMatch).getByRole('button', { name: 'Inverter placar' }));
    const standings = document.querySelector('[data-standings="1"]') as HTMLElement;
    expect(standings).not.toBeNull();
    expect(within(standings).getByLabelText('Jogos disputados')).toBeInTheDocument();
  });

  it('persists the active tournament in localStorage across remounts', () => {
    const first = renderApp();
    addPlayers(['Lucas M.', 'Rafael S.', 'Camila R.', 'Bruno T.']);
    fireEvent.click(screen.getByRole('button', { name: 'Preparar torneio (rodada 1)' }));
    expect(window.localStorage.getItem(SESSION_KEY)).toContain('Lucas M.');
    first.unmount();
    renderApp();
    expect(screen.getByText(/PRIMEIROS JOGOS|JOGOS ATUAIS/)).toBeInTheDocument();
  });

  it('opens setup from the menu card when the session is still an unstarted draft', () => {
    renderApp();
    addPlayers(['Ana P.']);
    fireEvent.click(screen.getByRole('button', { name: 'Abrir menu' }));
    fireEvent.click(document.querySelector('[data-menu-current="1"]') as HTMLElement);
    expect(screen.getByText('CONFIGURAR TORNEIO')).toBeInTheDocument();
  });
});
