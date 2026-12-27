import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it } from '@rstest/core';
import { useOfflineSync } from './state/useOfflineSync.ts';
import { migrateLocalStorageSession } from './state/organizerStore.ts';
import { readSessionRecord } from './state/idb.ts';
import { SESSION_KEY, type AppSession } from './state/storage.ts';
import { emptyDraft } from './state/templates.ts';
import { installFakeIndexedDb, uninstallFakeIndexedDb } from '../tests/helpers/fakeIndexedDb.ts';

function baseSession(locale: AppSession['locale']): AppSession {
  return { version: 1, locale, view: 'setup', draft: emptyDraft('2026-12-26'), tournament: null, pendingScores: {} };
}

function Harness({ initial }: { initial: AppSession }) {
  const [session, setSession] = useState(initial);
  useOfflineSync({
    enabled: true,
    session,
    online: true,
    fallback: initial,
    onHydrate: (next) => setSession(next),
  });
  return (
    <div>
      <span data-testid="locale">{session.locale}</span>
      <button type="button" onClick={() => setSession((current) => ({ ...current, locale: 'de' }))}>
        switch
      </button>
    </div>
  );
}

async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
}

async function idbLocale(): Promise<unknown> {
  const record = (await readSessionRecord()) as { locale?: unknown } | null;
  return record?.locale;
}

describe('offline sync persistence right after page load', () => {
  beforeEach(() => {
    window.localStorage.clear();
    installFakeIndexedDb();
  });

  afterEach(() => {
    cleanup();
    uninstallFakeIndexedDb();
  });

  it('persists the first language change after hydration to IndexedDB so it survives a reload', async () => {
    const initial = baseSession('pt-BR');
    // Seed both stores with the saved session, as after an earlier visit.
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(initial));
    await migrateLocalStorageSession(initial);
    expect(await idbLocale()).toBe('pt-BR');

    render(<Harness initial={initial} />);
    // Let IndexedDB hydration finish before the first change.
    await settle();
    expect(screen.getByTestId('locale')).toHaveTextContent('pt-BR');

    fireEvent.click(screen.getByRole('button', { name: 'switch' }));
    expect(screen.getByTestId('locale')).toHaveTextContent('de');
    await waitFor(async () => {
      expect(await idbLocale()).toBe('de');
    });
    expect((JSON.parse(window.localStorage.getItem(SESSION_KEY) ?? '{}') as { locale?: unknown }).locale).toBe('de');

    // Simulate a reload: hydration reads IndexedDB and must return the new language.
    cleanup();
    const reloaded = await migrateLocalStorageSession(baseSession('en'));
    expect(reloaded.locale).toBe('de');
  });

  it('persists a language change made while IndexedDB is still loading', async () => {
    const initial = baseSession('pt-BR');
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(initial));
    await migrateLocalStorageSession(initial);

    render(<Harness initial={initial} />);
    // Change immediately, before hydration can finish.
    fireEvent.click(screen.getByRole('button', { name: 'switch' }));
    await waitFor(async () => {
      expect(await idbLocale()).toBe('de');
    });
    expect(screen.getByTestId('locale')).toHaveTextContent('de');

    cleanup();
    const reloaded = await migrateLocalStorageSession(baseSession('en'));
    expect(reloaded.locale).toBe('de');
  });
});
