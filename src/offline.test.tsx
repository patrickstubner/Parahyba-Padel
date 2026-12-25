import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from '@rstest/core';
import { App } from './App.tsx';
import { COPY } from './i18n.ts';
import { SESSION_KEY } from './state/storage.ts';
import { setStorageWritesEnabled } from './state/storageGate.ts';
import { resetIdbRuntimeForTests } from './state/idb.ts';
import { installFakeIndexedDb, uninstallFakeIndexedDb } from '../tests/helpers/fakeIndexedDb.ts';

function addPlayers(names: string[]) {
  for (const name of names) {
    fireEvent.change(screen.getByLabelText(COPY['pt-BR'].playerName), { target: { value: name } });
    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].addPlayer }));
  }
}

function setOnline(value: boolean) {
  Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => value });
}

describe('offline banner and public-route storage isolation', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.history.replaceState({}, '', '/');
    setStorageWritesEnabled(true);
    resetIdbRuntimeForTests();
    setOnline(true);
  });

  afterEach(() => {
    setOnline(true);
    window.history.replaceState({}, '', '/');
    setStorageWritesEnabled(true);
  });

  it('shows the prototype online status and never renders the offline test toggle', () => {
    render(<App />);
    expect(screen.getByText(COPY['pt-BR'].onlineSynced)).toBeInTheDocument();
    expect(screen.queryByText('Testar offline')).not.toBeInTheDocument();
    expect(screen.queryByText('Offline testen')).not.toBeInTheDocument();
    expect(screen.queryByText('Voltar para online')).not.toBeInTheDocument();
  });

  it('updates the organizer banner from real offline and online events', async () => {
    render(<App />);
    await act(async () => {
      setOnline(false);
      window.dispatchEvent(new Event('offline'));
    });
    expect(document.querySelector('[data-offline-indicator="1"]')).not.toBeNull();
    expect(screen.getByText(/Offline · /)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: COPY['pt-BR'].syncNow })).toBeInTheDocument();

    await act(async () => {
      setOnline(true);
      window.dispatchEvent(new Event('online'));
    });
    expect(document.querySelector('[data-offline-indicator="1"]')).toBeNull();
    expect(screen.getByText(/Online · /)).toBeInTheDocument();
  });

  it('does not write localStorage on /t/:slug or /tv/:slug', () => {
    const view = render(<App />);
    addPlayers(['Lucas M.', 'Rafael S.', 'Camila R.', 'Bruno T.']);
    fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].prepareTournament }));
    fireEvent.click(screen.getByRole('button', { name: /Iniciar torneio/ }));
    const saved = window.localStorage.getItem(SESSION_KEY);
    const slug = (JSON.parse(saved ?? '{}') as { tournament?: { slug?: string } }).tournament?.slug ?? '';
    view.unmount();

    const writes: string[] = [];
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function setItem(key: string, value: string) {
      writes.push(key);
      return original.call(this, key, value);
    };
    installFakeIndexedDb();
    const idbOpens: string[] = [];
    const originalOpen = indexedDB.open.bind(indexedDB);
    indexedDB.open = ((name: string, version?: number) => {
      idbOpens.push(name);
      return originalOpen(name, version);
    }) as typeof indexedDB.open;

    try {
      window.history.replaceState({}, '', `/t/${slug}`);
      const spectator = render(<App />);
      fireEvent.click(screen.getByRole('button', { name: 'Idioma' }));
      fireEvent.click(screen.getByRole('option', { name: /DE · Deutsch/ }));
      spectator.unmount();

      window.history.replaceState({}, '', `/tv/${slug}`);
      const tv = render(<App />);
      expect(document.querySelector('[data-public-tv="1"]')).not.toBeNull();
      tv.unmount();
    } finally {
      Storage.prototype.setItem = original;
      uninstallFakeIndexedDb();
    }

    expect(writes).toEqual([]);
    expect(idbOpens).toEqual([]);
    expect(window.localStorage.getItem(SESSION_KEY)).toBe(saved);
  });
});
