import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from '@rstest/core';
import { App } from './App.tsx';
import { COPY } from './i18n.ts';

function addPlayers(names: string[]) {
  for (const name of names) {
    fireEvent.change(screen.getByLabelText(COPY['pt-BR'].playerName), { target: { value: name } });
    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].addPlayer }));
  }
}

function startNamedTournament(title: string) {
  fireEvent.change(screen.getByLabelText('Nome do torneio'), { target: { value: title } });
  addPlayers(['Lucas M.', 'Rafael S.', 'Camila R.', 'Bruno T.']);
  fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].prepareTournament }));
}

describe('tournament overview', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.history.replaceState({}, '', '/');
  });

  it('opens the overview from the menu, lists a tournament, and deletes it only after confirmation', async () => {
    render(<App />);
    startNamedTournament('Primeiro Open');
    fireEvent.click(screen.getByRole('button', { name: 'Abrir menu' }));
    fireEvent.click(screen.getByRole('button', { name: /Torneios/ }));
    expect(await screen.findByText('Primeiro Open')).toBeInTheDocument();
    expect(screen.queryByText(COPY['pt-BR'].overviewSoon)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].overviewDelete }));
    expect(screen.getByText('Excluir o torneio «Primeiro Open»? Esta ação não pode ser desfeita.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].overviewDeleteNo }));
    expect(screen.getByText('Primeiro Open')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].overviewDelete }));
    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].overviewDeleteYes }));
    await waitFor(() => {
      expect(screen.queryByText('Primeiro Open')).not.toBeInTheDocument();
    });
  });

  it('creates a second tournament, switches between them, and keeps Super-Admin login off the header', async () => {
    render(<App />);
    startNamedTournament('Primeiro Open');
    fireEvent.click(screen.getByRole('button', { name: 'Abrir menu' }));
    fireEvent.click(screen.getByRole('button', { name: /Torneios/ }));
    expect(await screen.findByText('Primeiro Open')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].overviewCreate }));
    startNamedTournament('Segundo Open');
    fireEvent.click(screen.getByRole('button', { name: 'Substituir torneio' }));
    expect(screen.getAllByText('Segundo Open').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'Abrir menu' }));
    fireEvent.click(screen.getByRole('button', { name: /Torneios/ }));
    expect(await screen.findByText('Primeiro Open')).toBeInTheDocument();
    expect(screen.getByText('Segundo Open')).toBeInTheDocument();

    const firstCard = screen.getByText('Primeiro Open').closest('[data-overview-item]') as HTMLElement;
    fireEvent.click(firstCard.querySelector('[data-overview-open]') as HTMLElement);
    expect(screen.getAllByText('Primeiro Open').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'Abrir menu' }));
    fireEvent.click(document.querySelector('[data-menu-admin="1"]') as HTMLElement);
    expect(screen.getByText(COPY['pt-BR'].adminTitle)).toBeInTheDocument();
    expect(document.querySelector('[data-app-header="1"]')?.textContent ?? '').not.toContain(COPY['pt-BR'].adminSecretLabel);
  });
});
