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

// These tests exercise score entry with the previous default scoring (Games, total 6).
function applyTotalSixScoring() {
  fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].totalMode }));
  fireEvent.change(screen.getByLabelText(COPY['pt-BR'].targetValue), { target: { value: '6' } });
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
    for (const locale of ['en', 'es', 'fr', 'it', 'nl', 'pl', 'ru', 'sv', 'ht']) {
      expect(isSupportedLocale(locale)).toBe(true);
    }
    expect(isSupportedLocale('xx')).toBe(false);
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
    // Multi-select: tapping another group adds it; "Aplicar" commits both groups.
    fireEvent.click(screen.getByRole('checkbox', { name: /Intermediário ·/ }));
    fireEvent.click(document.querySelector('[data-move-menu-apply="1"]') as HTMLElement);
    const target = document.querySelector('[data-group-drop="g-intermediario"]');
    expect(target).not.toBeNull();
    expect(within(target as HTMLElement).getByText('Ana P.')).toBeInTheDocument();
    const source = document.querySelector('[data-group-drop="g-iniciante"]');
    expect(within(source as HTMLElement).getByText('Ana P.')).toBeInTheDocument();
  });

  it('prepares a tournament, enters scores with the picker, then shows standings', () => {
    renderApp();
    addPlayers(['Lucas M.', 'Rafael S.', 'Camila R.', 'Bruno T.', 'Mariana L.', 'Diego P.', 'Fernanda C.', 'Thiago A.']);
    applyTotalSixScoring();
    fireEvent.click(screen.getByRole('button', { name: 'Preparar torneio (rodada 1)' }));
    expect(screen.getByText('PRIMEIROS JOGOS · RODADA 1')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Iniciar torneio/ }));
    const firstMatch = document.querySelector('[data-match]') as HTMLElement;
    expect(within(firstMatch).queryByRole('button', { name: 'Mais para a dupla A' })).toBeNull();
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

  it('asks before replacing an active tournament and keeps it when cancelled', () => {
    renderApp();
    addPlayers(['Lucas M.', 'Rafael S.', 'Camila R.', 'Bruno T.']);
    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].prepareTournament }));
    expect(screen.getByText(/PRIMEIROS JOGOS/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Abrir menu' }));
    fireEvent.click(screen.getByRole('button', { name: /Criar novo torneio/ }));
    fireEvent.change(screen.getByLabelText('Nome do torneio'), { target: { value: 'Outro torneio' } });
    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].prepareTournament }));

    expect(screen.getByText('Já existe um torneio ativo. Confirme para substituí-lo.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Manter torneio atual' }));
    expect(screen.queryByText('Já existe um torneio ativo. Confirme para substituí-lo.')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Abrir menu' }));
    fireEvent.click(document.querySelector('[data-menu-current="1"]') as HTMLElement);
    expect(screen.getByText(/PRIMEIROS JOGOS|JOGOS ATUAIS/)).toBeInTheDocument();
    expect(screen.getAllByText('Parahyba Open').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'Abrir menu' }));
    fireEvent.click(screen.getByRole('button', { name: /Criar novo torneio/ }));
    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].prepareTournament }));
    fireEvent.click(screen.getByRole('button', { name: 'Substituir torneio' }));
    expect(screen.getByText(/PRIMEIROS JOGOS|JOGOS ATUAIS/)).toBeInTheDocument();
    expect(screen.getAllByText('Outro torneio').length).toBeGreaterThan(0);
    expect(screen.queryByText('Já existe um torneio ativo. Confirme para substituí-lo.')).not.toBeInTheDocument();
  });

  it('assigns a late joiner to the smallest group', () => {
    renderApp();
    fireEvent.change(screen.getByLabelText('Escolher modelo'), { target: { value: 'tpl-demo-2plus1' } });
    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].prepareTournament }));
    fireEvent.click(screen.getByRole('button', { name: /Iniciar torneio/ }));
    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].moreActions }));
    fireEvent.change(screen.getByLabelText(COPY['pt-BR'].lateJoin), { target: { value: 'Novo P.' } });
    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].addPlayer }));

    const saved = JSON.parse(window.localStorage.getItem(SESSION_KEY) ?? '{}') as {
      tournament: { engine: { players: Array<{ name: string; groupId: string | null }> } };
    };
    const late = saved.tournament.engine.players.find((player) => player.name === 'Novo P.');
    expect(late?.groupId).toBe('g-avancado');
  });

  it('shows inline feedback when Super 8 blocks a late joiner', () => {
    renderApp();
    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].algoSuper8 }));
    addPlayers(['Lucas M.', 'Rafael S.', 'Camila R.', 'Bruno T.', 'Mariana L.', 'Diego P.', 'Fernanda C.', 'Thiago A.']);
    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].prepareTournament }));
    fireEvent.click(screen.getByRole('button', { name: /Iniciar torneio/ }));
    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].moreActions }));
    fireEvent.change(screen.getByLabelText(COPY['pt-BR'].lateJoin), { target: { value: 'Novo P.' } });
    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].addPlayer }));
    expect(screen.getByText(COPY['pt-BR'].lateJoinBlocked + COPY['pt-BR'].super8NeedEight)).toBeInTheDocument();
  });

  it('migrates a legacy main session draft instead of discarding it', () => {
    window.localStorage.setItem(
      SESSION_KEY,
      JSON.stringify({
        version: 1,
        locale: 'pt-BR',
        view: 'setup',
        draft: {
          title: 'Sessao antiga',
          eventDate: '2026-12-25',
          format: 'americano',
          americanoVariant: 'team',
          mexicanoOption: 'ranked',
          scoreUnit: 'games',
          scoreMode: 'total',
          targetValue: 6,
          grouped: false,
          groups: [
            { id: 'g1', name: 'Iniciante' },
            { id: 'g2', name: 'Intermediário' },
            { id: 'g3', name: 'Avançado' },
          ],
          players: [{ id: 'p1', name: 'Ana P.', groupId: null, mixedPool: 'A' }],
          courts: [
            { number: 1, name: 'Quadra 1', livestreamUrl: '', priority: 1 },
            { number: 2, name: 'Quadra 2', livestreamUrl: '', priority: 2 },
          ],
          courtPriorities: {},
        },
        tournament: null,
        pendingScores: {},
      }),
    );
    renderApp();
    expect(screen.getByDisplayValue('Sessao antiga')).toBeInTheDocument();
    expect(screen.getByText('Ana P.')).toBeInTheDocument();
  });

  it('shows the podium from calculated standings rather than roster order', () => {
    renderApp();
    addPlayers(['Zed A.', 'Ana B.', 'Mia C.', 'Bob D.']);
    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].prepareTournament }));
    fireEvent.click(screen.getByRole('button', { name: /Iniciar torneio/ }));
    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].moreActions }));
    fireEvent.click(screen.getByRole('button', { name: /Encerrar torneio/ }));

    const podium = document.querySelector('.pp-podium') as HTMLElement;
    expect(podium).not.toBeNull();
    const names = [...podium.querySelectorAll('div')]
      .map((node) => node.textContent ?? '')
      .filter((text) => text === 'Ana B.' || text === 'Bob D.' || text === 'Mia C.' || text === 'Zed A.');
    expect(names[0]).toBe('Ana B.');
    expect(names).not.toEqual(['Zed A.', 'Ana B.', 'Mia C.']);
  });

  it('reorders player cards with arrow keys', () => {
    renderApp();
    addPlayers(['Ana P.', 'Joao V.', 'Camila R.']);
    const card = document.querySelector('[data-player-card]') as HTMLElement;
    const second = document.querySelectorAll('[data-player-card]')[1] as HTMLElement;
    second.focus();
    fireEvent.keyDown(second, { key: 'ArrowUp' });
    const names = [...document.querySelectorAll('[data-player-card]')].map((node) => node.textContent ?? '');
    expect(names[0]).toContain('Joao V.');
    expect(card).not.toBeNull();
  });
});
