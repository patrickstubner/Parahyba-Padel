import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from '@rstest/core';
import { App } from './App.tsx';
import { COPY, collectCopyStrings, isSupportedLocale } from './i18n.ts';
import { SESSION_KEY } from './state/storage.ts';

function renderApp() {
  return render(<App />);
}

function startDemo() {
  fireEvent.click(screen.getAllByRole('button', { name: /Demo/i })[0]!);
}

describe('Parahyba Padel setup and live UI', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('renders the PT-BR default setup and switches cleanly to DE', () => {
    renderApp();

    expect(screen.getByRole('heading', { name: 'Configurar torneio' })).toBeInTheDocument();
    expect(screen.getByLabelText('Idioma')).toHaveValue('pt-BR');

    fireEvent.change(screen.getByLabelText('Idioma'), { target: { value: 'de' } });

    expect(screen.getByRole('heading', { name: 'Turnier einrichten' })).toBeInTheDocument();
    expect(screen.getByLabelText('Sprache')).toHaveValue('de');
  });

  it('keeps every German UI string free of the sharp-s character', () => {
    for (const value of collectCopyStrings(COPY.de)) {
      expect(value.includes('\u00df')).toBe(false);
    }
    expect(isSupportedLocale('pt-BR')).toBe(true);
    expect(isSupportedLocale('de')).toBe(true);
    expect(isSupportedLocale('en')).toBe(false);
  });

  it('switches tournament formats including Mexicano Super 8', () => {
    renderApp();

    fireEvent.click(screen.getByRole('button', { name: 'Mexicano' }));
    expect(screen.getByRole('button', { name: 'Super 8 (8 jogadores)' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Americano individual' }));
    expect(screen.getByRole('button', { name: 'Americano individual' })).toHaveClass('is-active');
  });

  it('rejects non-https livestream URLs and accepts https URLs', () => {
    renderApp();
    const stream = screen.getByLabelText('Link da transmissão (opcional, https://) 1');

    fireEvent.change(stream, { target: { value: 'http://example.com/live' } });
    expect(screen.getAllByText('Somente links https:// são aceitos.').length).toBeGreaterThan(0);

    fireEvent.change(stream, { target: { value: 'https://youtube.com/live/quadra-1' } });
    expect(screen.queryByText('Somente links https:// são aceitos.')).not.toBeInTheDocument();
  });

  it('moves players with the tap fallback across groups', () => {
    renderApp();
    fireEvent.click(screen.getByLabelText('Grupos (opcional)'));
    fireEvent.change(screen.getByLabelText('Nome do jogador'), { target: { value: 'Ana P.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar jogador' }));
    fireEvent.change(screen.getByLabelText('Nome do jogador'), { target: { value: 'Joao V.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar jogador' }));

    fireEvent.click(screen.getByRole('button', { name: 'Mover jogador: Ana P.' }));
    fireEvent.click(screen.getByRole('button', { name: 'Mover para o grupo: Intermediário' }));

    const target = document.querySelector('[data-group-drop="g2"]');
    expect(target).not.toBeNull();
    expect(within(target as HTMLElement).getByText('Ana P.')).toBeInTheDocument();
  });

  it('supports drag-and-drop player cards between groups', () => {
    renderApp();
    fireEvent.click(screen.getByLabelText('Grupos (opcional)'));
    fireEvent.change(screen.getByLabelText('Nome do jogador'), { target: { value: 'Ana P.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar jogador' }));

    const card = document.querySelector('[data-player-card]') as HTMLElement;
    const target = document.querySelector('[data-group-drop="g2"]') as HTMLElement;
    const store: Record<string, string> = {};
    const dataTransfer = {
      setData: (key: string, value: string) => {
        store[key] = value;
      },
      getData: (key: string) => store[key] ?? '',
    };

    fireEvent.dragStart(card, { dataTransfer });
    fireEvent.dragOver(target, { dataTransfer });
    fireEvent.drop(target, { dataTransfer });

    expect(within(target).getByText('Ana P.')).toBeInTheDocument();
  });

  it('starts the demo, enters scores with steppers, typing, and swap, then shows standings', () => {
    renderApp();
    startDemo();

    expect(screen.getByRole('heading', { name: 'Dia do torneio' })).toBeInTheDocument();
    const firstMatch = document.querySelector('[data-match]') as HTMLElement;
    expect(firstMatch).not.toBeNull();

    fireEvent.click(within(firstMatch).getByRole('button', { name: 'Aumentar placar Placar de A' }));
    expect(within(firstMatch).getByLabelText('Placar de A')).toHaveValue('1');
    expect(within(firstMatch).getByLabelText('Placar de B')).toHaveValue('5');

    fireEvent.change(within(firstMatch).getByLabelText('Placar de A'), { target: { value: '4' } });
    expect(within(firstMatch).getByLabelText('Placar de A')).toHaveValue('4');
    expect(within(firstMatch).getByLabelText('Placar de B')).toHaveValue('2');

    fireEvent.click(within(firstMatch).getByRole('button', { name: 'Inverter placar' }));
    expect(within(firstMatch).getByLabelText('Placar de A')).toHaveValue('2');
    expect(within(firstMatch).getByLabelText('Placar de B')).toHaveValue('4');

    const standings = document.querySelector('[data-standings="1"]') as HTMLElement;
    expect(standings).not.toBeNull();
    expect(within(standings).getByLabelText('Jogos')).toBeInTheDocument();
    expect(within(standings).getAllByText('1').length).toBeGreaterThan(0);
  });

  it('persists the active tournament in localStorage across remounts', () => {
    const first = renderApp();
    startDemo();
    expect(window.localStorage.getItem(SESSION_KEY)).toContain('Demo Team-Americano');
    first.unmount();

    renderApp();
    expect(screen.getByRole('heading', { name: 'Dia do torneio' })).toBeInTheDocument();
    expect(screen.getByText('Lucas M.')).toBeInTheDocument();
  });

  it('asks before replacing an active tournament and keeps it when cancelled', () => {
    renderApp();
    startDemo();
    expect(screen.getByRole('heading', { name: 'Dia do torneio' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Abrir menu' }));
    fireEvent.click(screen.getByRole('button', { name: /Configurar torneio/ }));
    fireEvent.change(screen.getByLabelText('Nome do torneio'), { target: { value: 'Outro torneio' } });
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar torneio' }));

    expect(screen.getByText('Já existe um torneio ativo. Confirme para substituí-lo.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Manter torneio atual' }));
    expect(screen.queryByText('Já existe um torneio ativo. Confirme para substituí-lo.')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Abrir menu' }));
    fireEvent.click(screen.getByRole('button', { name: /Atual · Em andamento/i }));
    expect(screen.getByRole('heading', { name: 'Dia do torneio' })).toBeInTheDocument();
    expect(screen.getAllByText('Demo Team-Americano').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'Abrir menu' }));
    fireEvent.click(screen.getByRole('button', { name: /Configurar torneio/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar torneio' }));
    fireEvent.click(screen.getByRole('button', { name: 'Substituir torneio' }));
    expect(screen.getByRole('heading', { name: 'Dia do torneio' })).toBeInTheDocument();
    expect(screen.getAllByText('Outro torneio').length).toBeGreaterThan(0);
  });

  it('assigns a late joiner to the smallest group', () => {
    renderApp();
    fireEvent.click(screen.getByRole('button', { name: 'Usar modelo: Americano 2 grupos' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remover jogador: Thiago A.' }));
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar torneio' }));

    fireEvent.change(screen.getByLabelText('Jogador atrasado'), { target: { value: 'Novo P.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Incluir a partir da próxima rodada' }));

    const saved = JSON.parse(window.localStorage.getItem(SESSION_KEY) ?? '{}') as {
      tournament: { engine: { players: Array<{ name: string; groupId: string | null }> } };
    };
    const late = saved.tournament.engine.players.find((player) => player.name === 'Novo P.');
    expect(late?.groupId).toBe('g2');

    const advanced = document.querySelector('[data-round-block="g2"]') as HTMLElement;
    fireEvent.click(within(advanced).getByRole('button', { name: 'Próxima rodada do grupo' }));
    expect(within(advanced).getByText(/Rodada 1/)).toBeInTheDocument();
  });

  it('shows inline feedback when Super 8 blocks a late joiner', () => {
    renderApp();
    fireEvent.click(screen.getByRole('button', { name: 'Usar modelo: Mexicano noite (2 quadras)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Super 8 (8 jogadores)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar torneio' }));
    fireEvent.change(screen.getByLabelText('Jogador atrasado'), { target: { value: 'Novo P.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Incluir a partir da próxima rodada' }));
    expect(screen.getByText('Não foi possível incluir o jogador atrasado.')).toBeInTheDocument();
  });

  it('opens setup from the menu card when the session is still an unstarted draft', () => {
    renderApp();
    fireEvent.click(screen.getByRole('button', { name: 'Usar modelo: Americano 2 grupos' }));
    fireEvent.click(screen.getByRole('button', { name: 'Abrir menu' }));
    fireEvent.click(document.querySelector('[data-menu-current="1"]') as HTMLElement);
    expect(screen.getByRole('heading', { name: 'Configurar torneio' })).toBeInTheDocument();
  });
});
