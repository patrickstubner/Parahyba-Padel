import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, rs } from '@rstest/core';
import { App } from './App.tsx';
import { COPY } from './i18n.ts';
import { drawFlyer, FLYER_TEMPLATE_IDS, type FlyerContent } from './lib/flyerGenerator.ts';

const pt = COPY['pt-BR'];

interface Recorded {
  texts: string[];
  images: number;
  canvases: Array<{ width: number; height: number }>;
}

let recorded: Recorded;
let downloads: string[];

function makeContext(canvas: HTMLCanvasElement) {
  const gradient = { addColorStop: () => undefined };
  const ctx: Record<string, unknown> = {
    canvas,
    font: '10px sans-serif',
    measureText: (text: string) => {
      const size = Number(/(\d+)px/.exec(String(ctx.font))?.[1] ?? 16);
      return { width: Array.from(text).length * size * 0.52 };
    },
    fillText: (text: string) => {
      recorded.texts.push(text);
    },
    drawImage: () => {
      recorded.images++;
    },
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
  };
  for (const name of [
    'fillRect', 'strokeRect', 'beginPath', 'closePath', 'moveTo', 'lineTo', 'arcTo', 'arc', 'fill', 'stroke', 'save', 'restore',
    'translate', 'rotate', 'scale', 'clip', 'setTransform', 'setLineDash', 'quadraticCurveTo', 'bezierCurveTo', 'rect', 'ellipse',
  ]) {
    ctx[name] = () => undefined;
  }
  return ctx as unknown as CanvasRenderingContext2D;
}

const originalGetContext = HTMLCanvasElement.prototype.getContext;
const originalToBlob = HTMLCanvasElement.prototype.toBlob;
const originalCreate = URL.createObjectURL;
const originalRevoke = URL.revokeObjectURL;
const originalAnchorClick = HTMLAnchorElement.prototype.click;
const originalImage = globalThis.Image;

class FailingImage {
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  set src(_value: string) {
    queueMicrotask(() => this.onerror?.());
  }
}

beforeEach(() => {
  window.localStorage.clear();
  recorded = { texts: [], images: 0, canvases: [] };
  downloads = [];
  globalThis.Image = FailingImage as unknown as typeof Image;
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement) {
    recorded.canvases.push({ width: this.width, height: this.height });
    return makeContext(this);
  } as unknown as typeof HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.toBlob = function (callback: BlobCallback, type?: string) {
    callback(new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], { type: type ?? 'image/png' }));
  };
  let counter = 0;
  URL.createObjectURL = rs.fn(() => `blob:flyer-${++counter}`);
  URL.revokeObjectURL = rs.fn();
  HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
    downloads.push(this.download);
  };
});

afterEach(() => {
  HTMLCanvasElement.prototype.getContext = originalGetContext;
  HTMLCanvasElement.prototype.toBlob = originalToBlob;
  URL.createObjectURL = originalCreate;
  URL.revokeObjectURL = originalRevoke;
  HTMLAnchorElement.prototype.click = originalAnchorClick;
  globalThis.Image = originalImage;
  Reflect.deleteProperty(navigator, 'share');
  Reflect.deleteProperty(navigator, 'canShare');
});

function openFlyer() {
  const card = document.querySelector('[data-flyer-card="1"]') as HTMLElement;
  expect(card).not.toBeNull();
  const details = card.querySelector('details') as HTMLDetailsElement;
  details.open = true;
  fireEvent(details, new Event('toggle'));
  return card;
}

async function previewImage(): Promise<HTMLImageElement> {
  return await waitFor(() => {
    const img = document.querySelector('img[data-flyer-preview="1"]') as HTMLImageElement | null;
    expect(img).not.toBeNull();
    return img as HTMLImageElement;
  });
}

describe('tournament flyer generator in setup', () => {
  it('is available in setup before any players are added and renders a 1080x1920 preview', async () => {
    render(<App />);
    const card = document.querySelector('[data-flyer-card="1"]') as HTMLElement;
    expect(card).not.toBeNull();
    expect(card.textContent).toContain(pt.flyerTitle);
    // Collapsed by default and placed before the participants section.
    expect((card.querySelector('details') as HTMLDetailsElement).open).toBe(false);
    const participants = screen.getByText(new RegExp(pt.participantsTitle));
    expect(card.compareDocumentPosition(participants) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    openFlyer();
    const img = await previewImage();
    expect(img.getAttribute('src')).toMatch(/^blob:/);
    expect(img.getAttribute('alt')).toBe(pt.flyerPreviewAlt);
    expect(recorded.canvases.some((c) => c.width === 1080 && c.height === 1920)).toBe(true);
    expect(recorded.texts).toContain(pt.flyerFooter);
    expect(document.querySelector('[data-flyer-download="1"]')).not.toBeDisabled();
    // No share button when the browser cannot share files.
    expect(document.querySelector('[data-flyer-share="1"]')).toBeNull();
  });

  it('uses a localized placeholder for an empty tournament name', async () => {
    render(<App />);
    fireEvent.change(screen.getByLabelText(pt.tournamentName), { target: { value: '' } });
    openFlyer();
    await previewImage();
    expect(recorded.texts.join(' ').toLocaleUpperCase()).toContain(pt.flyerUntitled.toLocaleUpperCase());
  });

  async function addGroups(names: string[]) {
    const groupInput = screen.getByLabelText(pt.newGroupName);
    for (const name of names) {
      fireEvent.change(groupInput, { target: { value: name } });
      fireEvent.click(screen.getByRole('button', { name: pt.addGroup }));
    }
  }

  function groupsToggle(): HTMLInputElement | null {
    return document.querySelector('input[data-flyer-show-groups="1"]') as HTMLInputElement | null;
  }

  it('hides the groups toggle while the tournament has no active groups', async () => {
    render(<App />);
    openFlyer();
    await previewImage();
    expect(groupsToggle()).toBeNull();
  });

  it('leaves the active groups off the flyer by default (showGroups = false)', async () => {
    render(<App />);
    await addGroups(['Iniciante', 'Avançado']);
    openFlyer();
    await previewImage();
    const toggle = groupsToggle();
    expect(toggle).not.toBeNull();
    expect(toggle?.checked).toBe(false);
    expect(screen.getByLabelText(pt.flyerShowGroups)).toBe(toggle);
    // The toggle sits directly below the template picker.
    const picker = document.querySelector('[data-flyer-templates="1"]') as HTMLElement;
    const label = document.querySelector('[data-flyer-groups-toggle="1"]') as HTMLElement;
    expect(picker.compareDocumentPosition(label) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(recorded.texts).not.toContain('Iniciante');
    expect(recorded.texts).not.toContain('Avançado');
    expect(recorded.texts).not.toContain(pt.flyerGroupsHeading.toLocaleUpperCase());
  });

  it('draws the colored group badges after the groups toggle is switched on', async () => {
    render(<App />);
    await addGroups(['Iniciante', 'Avançado']);
    openFlyer();
    await previewImage();
    const toggle = groupsToggle() as HTMLInputElement;
    fireEvent.click(toggle);
    expect(toggle.checked).toBe(true);
    await waitFor(() => {
      expect(recorded.texts).toContain('Iniciante');
      expect(recorded.texts).toContain('Avançado');
      expect(recorded.texts).toContain(pt.flyerGroupsHeading.toLocaleUpperCase());
    });
    recorded.texts = [];
    fireEvent.click(toggle);
    expect(toggle.checked).toBe(false);
    await waitFor(() => {
      expect(document.querySelector('img[data-flyer-preview="1"]')).not.toBeNull();
    });
    await new Promise((resolve) => setTimeout(resolve, 250));
    expect(recorded.texts.length).toBeGreaterThan(0);
    expect(recorded.texts).not.toContain('Iniciante');
    expect(recorded.texts).not.toContain(pt.flyerGroupsHeading.toLocaleUpperCase());
  });

  it('draws the active groups from setup when the groups toggle is on', async () => {
    render(<App />);
    await addGroups(['Iniciante', 'Avançado']);
    openFlyer();
    await previewImage();
    fireEvent.click(groupsToggle() as HTMLInputElement);
    await waitFor(() => {
      expect(recorded.texts).toContain('Iniciante');
      expect(recorded.texts).toContain('Avançado');
    });
  });

  it('rejects javascript: and data: links and renders a QR code for a valid https link', async () => {
    render(<App />);
    openFlyer();
    await previewImage();
    const input = document.querySelector('[data-flyer-link="1"]') as HTMLInputElement;

    for (const bad of [['java', 'script:alert(1)'].join(''), 'data:text/html,hello', 'ftp://example.com']) {
      fireEvent.change(input, { target: { value: bad } });
      expect(document.querySelector('[data-flyer-link-error="1"]')?.textContent).toBe(pt.flyerLinkInvalid);
      expect(input.getAttribute('aria-invalid')).toBe('true');
    }

    recorded.texts = [];
    fireEvent.change(input, { target: { value: 'https://chat.whatsapp.com/AbCdEf123' } });
    expect(document.querySelector('[data-flyer-link-error="1"]')).toBeNull();
    await waitFor(() => {
      expect(recorded.texts).toContain('chat.whatsapp.com/AbCdEf123');
      // The scan hint is word-wrapped, so compare against the joined lines.
      expect(recorded.texts.join(' ')).toContain(pt.flyerScanHint);
    });
  });

  it('downloads the PNG with a slug file name', async () => {
    render(<App />);
    fireEvent.change(screen.getByLabelText(pt.tournamentName), { target: { value: 'Copa Verão' } });
    openFlyer();
    await previewImage();
    fireEvent.click(document.querySelector('[data-flyer-download="1"]') as HTMLButtonElement);
    expect(downloads).toEqual(['parahyba-padel-copa-verao-flyer.png']);
  });

  it('shares the PNG file through the Web Share API when supported', async () => {
    const share = rs.fn(async () => undefined);
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: rs.fn(() => true) });
    Object.defineProperty(navigator, 'share', { configurable: true, value: share });
    render(<App />);
    openFlyer();
    await previewImage();
    const button = await waitFor(() => {
      const el = document.querySelector('[data-flyer-share="1"]') as HTMLButtonElement | null;
      expect(el).not.toBeNull();
      return el as HTMLButtonElement;
    });
    fireEvent.click(button);
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
    const payload = (share.mock.calls[0] as unknown as [{ files: File[]; title: string }])[0];
    expect(payload.files).toHaveLength(1);
    expect(payload.files[0]?.type).toBe('image/png');
    expect(payload.files[0]?.name).toMatch(/^parahyba-padel-.*-flyer\.png$/);
  });

  it('hides sharing when files cannot be shared', async () => {
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: rs.fn(() => false) });
    Object.defineProperty(navigator, 'share', { configurable: true, value: rs.fn(async () => undefined) });
    render(<App />);
    openFlyer();
    await previewImage();
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(document.querySelector('[data-flyer-share="1"]')).toBeNull();
    expect(document.querySelector('[data-flyer-download="1"]')).not.toBeDisabled();
  });
});

describe('drawFlyer', () => {
  const base: FlyerContent = {
    title: 'Copa Parahyba',
    dateText: 'domingo, 10 de janeiro de 2027',
    timeText: '19:00',
    formatText: 'Mexicano · Swiss mix',
    groups: [],
    groupsHeading: 'Grupos',
    link: null,
    scanHint: 'Escaneie',
    footer: 'Parahyba Padel',
    brand: 'PARAHYBA PADEL',
  };

  it('draws with and without link, groups and logo', () => {
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1920;
    const ctx = makeContext(canvas);
    drawFlyer(ctx, base);
    // The pro headline is uppercase and drawn in two tones (separate fillText calls per part).
    expect(recorded.texts.join(' ').toLocaleUpperCase()).toContain('COPA PARAHYBA');
    expect(recorded.texts).toContain('Mexicano · Swiss mix');
    expect(recorded.texts).toContain('PARAHYBA PADEL');
    recorded.texts = [];
    drawFlyer(ctx, {
      ...base,
      groups: ['Iniciante', 'Intermediário', 'Avançado'],
      link: { url: 'https://example.com/inscricao', display: 'example.com/inscricao' },
    });
    expect(recorded.texts).toContain('Intermediário');
    expect(recorded.texts).toContain('example.com/inscricao');
    expect(recorded.texts).toContain('Escaneie');
  });
});

describe('optional groups on every flyer template', () => {
  const withGroups: FlyerContent = {
    title: 'Copa Parahyba',
    dateText: 'domingo, 10 de janeiro de 2027',
    timeText: '19:00',
    formatText: 'Mexicano',
    groups: ['Iniciante', 'Intermediário', 'Avançado'],
    groupsHeading: 'Grupos',
    link: { url: 'https://example.com/inscricao', display: 'example.com/inscricao' },
    scanHint: 'Escaneie',
    footer: 'Parahyba Padel',
    brand: 'PARAHYBA PADEL',
  };

  function render(content: FlyerContent, template: string): string[] {
    recorded.texts = [];
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1920;
    drawFlyer(makeContext(canvas), content, { template });
    return [...recorded.texts];
  }

  it('draws no groups heading and no group badges when the group list is empty', () => {
    for (const template of FLYER_TEMPLATE_IDS) {
      const texts = render({ ...withGroups, groups: [], groupColors: [] }, template);
      for (const group of withGroups.groups) {
        expect(texts, template).not.toContain(group);
      }
      expect(texts, template).not.toContain('GRUPOS');
      expect(texts.join(' '), template).toContain('19:00');
    }
  });

  it('draws the group badges and heading when groups are passed', () => {
    for (const template of FLYER_TEMPLATE_IDS) {
      const texts = render(withGroups, template);
      expect(texts, template).toContain('Intermediário');
      expect(texts, template).toContain('GRUPOS');
    }
  });
});
