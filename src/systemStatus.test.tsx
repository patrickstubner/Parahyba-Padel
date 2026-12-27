import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, rs } from '@rstest/core';
import { App } from './App.tsx';
import { COPY } from './i18n.ts';
import { APP_VERSION } from './version.ts';
import { VERSION_HISTORY, changelogText } from './lib/versionHistory.ts';
import { SystemStatusPage } from './ui/SystemStatusPage.tsx';

function openMenu() {
  fireEvent.click(screen.getByRole('button', { name: COPY['pt-BR'].openMenu }));
}

describe('system status and version history UI', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.localStorage.setItem('quota-demo', 'abc');
  });

  afterEach(() => {
    rs.unstubAllGlobals();
  });

  it('opens version history from the menu footer and returns with back', () => {
    render(<App />);
    openMenu();
    fireEvent.click(screen.getByRole('button', { name: `${COPY['pt-BR'].versionLabel} ${APP_VERSION}${COPY['pt-BR'].versionsOpenAriaSuffix}` }));
    expect(screen.getByText(COPY['pt-BR'].versionsPageTitle)).toBeInTheDocument();
    expect(screen.getByText(`${COPY['pt-BR'].versionsCurrentPrefix}${APP_VERSION}`)).toBeInTheDocument();
    expect(document.querySelector('[data-changelog-page="1"]')).not.toBeNull();
    expect(screen.getByText(changelogText(VERSION_HISTORY[0]!, 'pt-BR').title)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: `← ${COPY['pt-BR'].versionsBack}` }));
    expect(screen.getByText('CONFIGURAR TORNEIO')).toBeInTheDocument();
  });

  it('opens system status from the menu and falls back locally without error noise', async () => {
    rs.stubGlobal(
      'fetch',
      rs.fn(async () => {
        throw new Error('static host');
      }),
    );
    render(<App />);
    openMenu();
    fireEvent.click(document.querySelector('[data-menu-sys="1"]') as HTMLElement);
    expect(screen.getByText(COPY['pt-BR'].sysPageTitle)).toBeInTheDocument();
    await waitFor(() => {
      expect(document.querySelector('[data-sys-source="local"]')).not.toBeNull();
    });
    expect(screen.getByText(COPY['pt-BR'].sysLocalBadge)).toBeInTheDocument();
    expect(screen.getByText(COPY['pt-BR'].sysLocalTitle)).toBeInTheDocument();
    expect(screen.queryByText(/static host|failed|erro/i)).not.toBeInTheDocument();
    expect(document.querySelector('[data-sys-toggle]')).toBeNull();
    const reset = document.querySelector('[data-sys-card="d1-queries"] [data-sys-reset="1"]');
    expect(reset?.textContent ?? '').toMatch(/hora local /);
    expect(reset?.textContent ?? '').toMatch(/Diário às /);
  });

  it('shows warning states and safe https action links when usage approaches the caps', async () => {
    rs.stubGlobal(
      'fetch',
      rs.fn(
        async () =>
          new Response(
            JSON.stringify({
              version: APP_VERSION,
              database: 'ok',
              limits: {
                d1Bytes: 100,
                d1ReadsPerDay: 100,
                d1WritesPerDay: 100,
                workerRequestsPerDay: 100,
                cloudinaryCreditsPer30Days: 25,
              },
              usage: {
                d1Bytes: 90,
                d1ReadsToday: 70,
                d1WritesToday: 70,
                workerRequestsToday: 88,
                cloudinaryCredits: 20,
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
      ),
    );
    render(<SystemStatusPage copy={COPY.de} locale="de" onBack={() => undefined} />);
    await waitFor(() => {
      expect(document.querySelector('[data-sys-card="d1-storage"]')).toHaveAttribute('data-sys-level', 'red');
    });
    expect(document.querySelector('[data-sys-card="d1-queries"]')).toHaveAttribute('data-sys-level', 'orange');
    expect(document.querySelector('[data-sys-card="workers"]')).toHaveAttribute('data-sys-level', 'red');
    expect(screen.getAllByText(/Empfehlung:/).length).toBeGreaterThan(0);
    const links = [...document.querySelectorAll('[data-sys-action]')] as HTMLAnchorElement[];
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) {
      expect(link.getAttribute('href')?.startsWith('https://')).toBe(true);
      expect(link.getAttribute('rel')).toBe('noopener noreferrer');
      expect(link.getAttribute('target')).toBe('_blank');
    }
    const reset = document.querySelector('[data-sys-card="workers"] [data-sys-reset="1"]');
    expect(reset?.textContent ?? '').toContain('Ortszeit');
    expect(reset?.textContent ?? '').toContain('Täglich um');
  });

  it('keeps German version history free of sharp-s and includes umlauts', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Idioma' }));
    fireEvent.click(screen.getByRole('option', { name: /DE · Deutsch/ }));
    fireEvent.click(screen.getByRole('button', { name: COPY.de.openMenu }));
    fireEvent.click(screen.getByRole('button', { name: `${COPY.de.versionLabel} ${APP_VERSION}${COPY.de.versionsOpenAriaSuffix}` }));
    expect(screen.getByText(COPY.de.versionsPageTitle)).toBeInTheDocument();
    const text = document.body.textContent ?? '';
    expect(text.includes('\u00df')).toBe(false);
    expect(VERSION_HISTORY.some((entry) => /[äöüÄÖÜ]/.test((() => { const t = changelogText(entry, 'de'); return t.title + t.items.join(''); })()))).toBe(true);
  });
});
