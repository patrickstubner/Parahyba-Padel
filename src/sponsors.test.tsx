import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it, rs } from '@rstest/core';
import { COPY } from './i18n.ts';
import { createTournament, generateRound } from './engine/index.ts';
import { drawFlyer, FLYER_TEMPLATE_IDS, type FlyerContent } from './lib/flyerGenerator.ts';
import { resolveActiveSponsors, sponsorHref, type ManagedSponsor, type PublicSponsor } from './lib/sponsors.ts';
import type { StoredTournament } from './state/storage.ts';
import { emptyDraft } from './state/templates.ts';
import { FlyerGeneratorCard } from './ui/FlyerGeneratorCard.tsx';
import { SetupSponsorsPanel } from './ui/SetupSponsorsPanel.tsx';
import { SponsorBar } from './ui/SponsorBar.tsx';
import { TvScreen } from './ui/TvScreen.tsx';

const pt = COPY['pt-BR'];
const en = COPY.en;

const FICTIONAL_SPONSORS: PublicSponsor[] = [
  {
    id: 's1',
    name: 'Praia Norte Sports',
    url: 'https://res.cloudinary.com/demo/image/upload/v1/parahyba-padel/sponsors/club/a1b2c3d4.webp',
    tagline: 'Raquetes & acessórios',
    linkUrl: 'https://praianortesports.example',
    width: 400,
    height: 150,
  },
  {
    id: 's2',
    name: 'Acai Point JP',
    url: 'https://res.cloudinary.com/demo/image/upload/v1/parahyba-padel/sponsors/club/e5f6a7b8.webp',
    tagline: null,
    linkUrl: null,
    width: 300,
    height: 120,
  },
];

function mockFlyerCanvas() {
  const calls: Array<{ op: string; args: unknown[] }> = [];
  const ctx = {
    save: () => calls.push({ op: 'save', args: [] }),
    restore: () => calls.push({ op: 'restore', args: [] }),
    translate: () => {},
    rotate: () => {},
    scale: () => {},
    setLineDash: () => {},
    beginPath: () => {},
    closePath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    quadraticCurveTo: () => {},
    bezierCurveTo: () => {},
    arcTo: () => {},
    arc: () => {},
    ellipse: () => {},
    rect: () => {},
    roundRect: () => {},
    clip: () => {},
    fill: () => {},
    stroke: () => {},
    clearRect: () => {},
    fillRect: (...args: unknown[]) => calls.push({ op: 'fillRect', args }),
    strokeRect: () => {},
    fillText: (...args: unknown[]) => calls.push({ op: 'fillText', args }),
    drawImage: (...args: unknown[]) => calls.push({ op: 'drawImage', args }),
    measureText: (text: string) => ({ width: text.length * 14 }),
    createLinearGradient: () => ({ addColorStop: () => {} }),
    createRadialGradient: () => ({ addColorStop: () => {} }),
    font: '',
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    shadowColor: '',
    shadowBlur: 0,
    globalAlpha: 1,
  } as unknown as CanvasRenderingContext2D;
  return { ctx, calls };
}

describe('Sponsors UI, TV footer, Setup panel, and Flyer row (Issue #121)', () => {
  it('renders nothing when no sponsors are active', () => {
    const { container } = render(<SponsorBar copy={pt} sponsors={[]} />);
    expect(container.querySelector('[data-sponsor-bar="1"]')).toBeNull();
  });

  it('renders quiet spectator SponsorBar with alt text, safe https links, and no rotation under reduced motion', () => {
    rs.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }));
    render(<SponsorBar copy={pt} sponsors={FICTIONAL_SPONSORS} />);
    const bar = document.querySelector('[data-sponsor-bar="1"]') as HTMLElement;
    expect(bar).not.toBeNull();
    expect(bar.getAttribute('data-sponsor-rotating')).toBe('0');
    expect(bar.textContent).toContain(pt.sponsorsHeading);
    expect(bar.textContent).toContain('Praia Norte Sports');
    expect(bar.textContent).toContain('Raquetes & acessórios');

    const img = bar.querySelector('img[alt="Praia Norte Sports"]') as HTMLImageElement;
    expect(img).not.toBeNull();
    const link = bar.querySelector('a[data-sponsor-item="s1"]') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('https://praianortesports.example/');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    expect(bar.querySelector('a[data-sponsor-item="s2"]')).toBeNull();
    expect(sponsorHref('http://not-https.example')).toBeNull();
    expect(sponsorHref(`java${'script:'}alert(1)`)).toBeNull();
  });

  it('renders TV sponsor footer with local QR code when active and leaves TV clean when empty', () => {
    const created = createTournament({
      format: 'mexicano',
      scoreUnit: 'games',
      scoreMode: 'total',
      targetValue: 6,
      courts: [{ number: 1, name: 'Quadra 1' }],
      players: [
        { id: 'p1', name: 'Ana', groupId: null },
        { id: 'p2', name: 'Bruno', groupId: null },
        { id: 'p3', name: 'Carla', groupId: null },
        { id: 'p4', name: 'Diego', groupId: null },
      ],
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const r1 = generateRound(created.value);
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;

    const baseTournament: StoredTournament = {
      id: 't1',
      slug: 't1',
      title: 'Parahyba Open',
      eventDate: '2099-12-31',
      startTime: '18:00',
      endTime: '',
      completedAt: null,
      livestreams: {},
      engine: r1.value.state,
      phase: 'live',
      randomRounds: [],
      groupRandomRounds: {},
      queuedMatchIds: [],
      version: 1,
      isTest: false,
    };

    const emptyView = render(<TvScreen copy={en} tournament={baseTournament} sponsors={[]} />);
    expect(document.querySelector('[data-tv-sponsor-footer="1"]')).toBeNull();
    expect(document.querySelector('[data-tv-mode="1"]')?.classList.contains('pp-tv-has-sponsors')).toBe(false);
    emptyView.unmount();

    render(<TvScreen copy={en} tournament={baseTournament} sponsors={FICTIONAL_SPONSORS} />);
    const footer = document.querySelector('[data-tv-sponsor-footer="1"]') as HTMLElement;
    expect(footer).not.toBeNull();
    expect(document.querySelector('[data-tv-mode="1"]')?.classList.contains('pp-tv-has-sponsors')).toBe(true);
    expect(footer.textContent).toContain('Praia Norte Sports');
    expect(footer.querySelector('[data-tv-sponsor-qr="1"]')).not.toBeNull();
  });

  it('draws the Patrocínio / Apoio sponsor row below FOOTER_Y on all four flyer templates without colliding with QR', () => {
    const content: FlyerContent = {
      title: 'Parahyba Open',
      dateText: '29/12/2026',
      timeText: '18:00h',
      formatText: 'Mexicano · Clássico',
      groups: [],
      groupsHeading: 'Grupos',
      link: { url: 'https://parahyba-padel.pages.dev/t/open', display: 'parahyba-padel.pages.dev/t/open' },
      scanHint: 'Escaneie para acompanhar ao vivo',
      footer: 'PARAHYBA PADEL · JOÃO PESSOA',
      brand: 'PARAHYBA PADEL',
      sponsorsHeading: pt.sponsorsHeading,
      sponsors: FICTIONAL_SPONSORS.map((s) => ({ name: s.name, url: s.url })),
    };

    const mockLogos = new Map<string, CanvasImageSource & { width: number; height: number }>([
      [FICTIONAL_SPONSORS[0]!.url, { width: 400, height: 150 } as unknown as CanvasImageSource & { width: number; height: number }],
      [FICTIONAL_SPONSORS[1]!.url, { width: 300, height: 120 } as unknown as CanvasImageSource & { width: number; height: number }],
    ]);

    for (const template of FLYER_TEMPLATE_IDS) {
      const { ctx, calls } = mockFlyerCanvas();
      drawFlyer(ctx, content, { template, sponsorLogos: mockLogos });
      const headingCall = calls.find(
        (c) => c.op === 'fillText' && typeof c.args[0] === 'string' && c.args[0].includes('PATROC'),
      );
      expect(headingCall, `sponsor heading on template ${template}`).toBeTruthy();
      // Heading y must be well below FOOTER_Y (1458 + 28 = 1486) and QR card (1120 + 306 = 1426).
      expect(Number(headingCall!.args[2])).toBeGreaterThan(1500);
      const logoDraws = calls.filter((c) => c.op === 'drawImage' && Number(c.args[2]) > 1540);
      expect(logoDraws.length).toBe(2);
    }

    // When no logos loaded (or no sponsors), nothing sponsor-related is drawn.
    const { ctx: emptyCtx, calls: emptyCalls } = mockFlyerCanvas();
    drawFlyer(emptyCtx, { ...content, sponsors: [] }, { template: 'classic', sponsorLogos: mockLogos });
    expect(emptyCalls.some((c) => c.op === 'fillText' && typeof c.args[0] === 'string' && c.args[0].includes('PATROC'))).toBe(
      false,
    );
  });

  it('toggles sponsors cleanly in SetupSponsorsPanel and FlyerGeneratorCard', () => {
    const club: ManagedSponsor[] = FICTIONAL_SPONSORS.map((s, i) => ({
      ...s,
      scope: 'club',
      tournamentId: null,
      bytes: 10000,
      sortOrder: i,
      defaultVisible: true,
      createdAt: '2026-12-29T00:00:00Z',
    }));
    expect(resolveActiveSponsors(club, [], { s2: false }).map((s) => s.id)).toEqual(['s1']);

    const toggled: Array<[string, boolean]> = [];
    const { unmount } = render(
      <SetupSponsorsPanel
        copy={en}
        clubSponsors={club}
        tournamentSponsors={[]}
        visibilityOverrides={{}}
        canAddTournamentSponsor
        onToggleVisibility={(id, v) => toggled.push([id, v])}
        onAddTournamentSponsor={async () => ({ ok: true })}
        onDeleteTournamentSponsor={() => {}}
      />,
    );
    fireEvent.click(document.querySelector('[data-setup-sponsors-toggle="1"]')!);
    fireEvent.click(document.querySelector('[data-sponsor-toggle="s1"]')!);
    expect(toggled).toEqual([['s1', false]]);
    unmount();

    render(<FlyerGeneratorCard copy={en} locale="en" draft={emptyDraft('2099-12-31')} sponsors={FICTIONAL_SPONSORS} />);
    fireEvent.click(document.querySelector('[data-flyer-toggle="1"]')!);
    const checkbox = document.querySelector('[data-flyer-show-sponsors="1"]') as HTMLInputElement;
    expect(checkbox).not.toBeNull();
    expect(checkbox.checked).toBe(true);
    fireEvent.click(checkbox);
    expect(checkbox.checked).toBe(false);
  });
});
