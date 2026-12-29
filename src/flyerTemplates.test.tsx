import { fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, rs } from '@rstest/core';
import { App } from './App.tsx';
import { COPY, LOCALES } from './i18n.ts';
import {
  DEFAULT_FLYER_TEMPLATE,
  FLYER_COLORS,
  FLYER_QR_QUIET_MODULES,
  FLYER_TEMPLATE_IDS,
  FLYER_TEMPLATE_STORAGE_KEY,
  MAX_FLYER_NOTE_LENGTH,
  drawFlyer,
  drawQr,
  isFlyerTemplateId,
  loadSavedFlyerTemplate,
  sanitizeFlyerNote,
  sanitizeFlyerTemplate,
  saveFlyerTemplate,
  type FlyerContent,
} from './lib/flyerGenerator.ts';
import { qrEncode } from './lib/qrEncode.ts';

const pt = COPY['pt-BR'];

interface Call {
  op: string;
  args: unknown[];
}

let texts: string[] = [];
let calls: Call[] = [];
let downloads: string[] = [];
/** Template marker recorded when each PNG blob is created (the angled template rotates its title banner). */
let blobMarkers: string[] = [];
let downloadedMarkers: string[] = [];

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
      texts.push(text);
    },
    drawImage: () => undefined,
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
  };
  for (const name of [
    'fillRect', 'strokeRect', 'beginPath', 'closePath', 'moveTo', 'lineTo', 'arcTo', 'arc', 'fill', 'stroke', 'save', 'restore',
    'translate', 'scale', 'rotate', 'clip', 'setTransform',
  ]) {
    ctx[name] = (...args: unknown[]) => {
      calls.push({ op: name, args });
    };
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
  texts = [];
  calls = [];
  downloads = [];
  blobMarkers = [];
  downloadedMarkers = [];
  globalThis.Image = FailingImage as unknown as typeof Image;
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement) {
    // Each flyer render starts with a fresh context, so reset the recorded calls.
    calls = [];
    return makeContext(this);
  } as unknown as typeof HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.toBlob = function (callback: BlobCallback, type?: string) {
    blobMarkers.push(calls.some((call) => call.op === 'rotate') ? 'angled' : 'not-angled');
    callback(new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], { type: type ?? 'image/png' }));
  };
  let counter = 0;
  URL.createObjectURL = rs.fn(() => `blob:flyer-${++counter}`);
  URL.revokeObjectURL = rs.fn();
  HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
    downloads.push(this.download);
    downloadedMarkers.push(blobMarkers[blobMarkers.length - 1] ?? 'none');
  };
});

afterEach(() => {
  HTMLCanvasElement.prototype.getContext = originalGetContext;
  HTMLCanvasElement.prototype.toBlob = originalToBlob;
  URL.createObjectURL = originalCreate;
  URL.revokeObjectURL = originalRevoke;
  HTMLAnchorElement.prototype.click = originalAnchorClick;
  globalThis.Image = originalImage;
});

const base: FlyerContent = {
  title: 'Parahyba Mexicano',
  dateText: 'sábado, 16 de janeiro de 2027',
  timeText: '18:00 – 22:00',
  formatText: 'Mexicano · Rei da Quadra',
  groups: ['Iniciante', 'Intermediário', 'Avançado'],
  groupColors: ['emerald', 'amber', 'violet'],
  groupsHeading: 'Grupos',
  link: { url: 'https://parahyba-padel.pages.dev/t/parahyba-mexicano', display: 'parahyba-padel.pages.dev/t/parahyba-mexicano' },
  scanHint: 'Escaneie para informações e inscrição',
  footer: 'Parahyba Padel',
  brand: 'PARAHYBA PADEL',
  venue: 'Parahyba Padel Club, João Pessoa',
  labels: { date: 'Data', time: 'Horário', format: 'Formato', venue: 'Local' },
};

function draw(content: FlyerContent, template?: unknown): void {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1920;
  drawFlyer(makeContext(canvas), content, { template });
}

describe('flyer template allowlist', () => {
  it('accepts exactly the seven template ids', () => {
    expect([...FLYER_TEMPLATE_IDS]).toEqual(['classic', 'angled', 'court', 'coastal', 'arena3d', 'grandslam', 'palmcourt']);
    for (const id of FLYER_TEMPLATE_IDS) {
      expect(isFlyerTemplateId(id)).toBe(true);
      expect(sanitizeFlyerTemplate(id)).toBe(id);
    }
  });

  it('falls back to classic for invalid values', () => {
    for (const bad of ['', 'CLASSIC', 'neon', '<script>', '__proto__', 'constructor', 42, null, undefined, {}, ['court'], 'court ']) {
      expect(isFlyerTemplateId(bad)).toBe(false);
      expect(sanitizeFlyerTemplate(bad)).toBe('classic');
    }
    expect(DEFAULT_FLYER_TEMPLATE).toBe('classic');
  });

  it('stores only allowlisted ids and ignores invalid stored values', () => {
    expect(loadSavedFlyerTemplate()).toBe('classic');
    saveFlyerTemplate('coastal');
    expect(window.localStorage.getItem(FLYER_TEMPLATE_STORAGE_KEY)).toBe('coastal');
    expect(loadSavedFlyerTemplate()).toBe('coastal');
    window.localStorage.setItem(FLYER_TEMPLATE_STORAGE_KEY, '<img src=x onerror=alert(1)>');
    expect(loadSavedFlyerTemplate()).toBe('classic');
    saveFlyerTemplate('evil' as never);
    expect(window.localStorage.getItem(FLYER_TEMPLATE_STORAGE_KEY)).toBe('<img src=x onerror=alert(1)>');
  });
});

describe('drawFlyer templates', () => {
  for (const template of FLYER_TEMPLATE_IDS) {
    it(`renders the ${template} template with groups, venue and QR link`, () => {
      draw(base, template);
      const joined = texts.join(' ');
      // The display link is wrapped across lines, so join the lines without spaces.
      expect(texts.join('')).toContain('parahyba-padel.pages.dev/t/parahyba-mexicano');
      expect(joined.toLocaleUpperCase()).toContain('PARAHYBA');
      expect(joined).toContain('Intermediário');
      expect(joined).toContain('Parahyba Padel Club, João Pessoa');
      expect(texts).toContain('Parahyba Padel');
    });

    it(`renders the ${template} template without link, groups, venue or time`, () => {
      draw({ ...base, link: null, groups: [], venue: undefined, timeText: '', dateText: '' }, template);
      expect(texts).toContain('Parahyba Padel');
      expect(texts.join(' ')).not.toContain('parahyba-padel.pages.dev');
    });

    it(`renders the ${template} template with a long title, subtitle and eight groups`, () => {
      draw(
        {
          ...base,
          title: 'Campeonato Parahyba de Padel Aberto de Verão 2027 - Etapa Especial',
          subtitle: 'Inscrições abertas até 10 de janeiro',
          groups: ['Iniciante A', 'Iniciante B', 'Intermediário A', 'Intermediário B', 'Avançado A', 'Avançado B', 'Misto', 'Feminino'],
          groupColors: ['emerald', 'sky', 'amber', 'violet', 'rose', 'cyan', 'not-a-color', '#ff0000'],
        },
        template,
      );
      expect(texts.join(' ')).toContain('Inscrições abertas até 10 de janeiro');
      expect(texts).toContain('Iniciante A');
    });
  }

  it('draws the angled title on a tilted banner and unknown templates as classic', () => {
    draw(base, 'angled');
    const rotations = calls.filter((call) => call.op === 'rotate').map((call) => Number(call.args[0]));
    expect(rotations.some((angle) => angle < -0.08 && angle > -0.13)).toBe(true);
    expect(texts).toContain('MEXICANO');

    texts = [];
    calls = [];
    draw(base, 'classic');
    const classicTexts = [...texts];
    texts = [];
    calls = [];
    draw(base, 'unknown-template');
    expect(texts).toEqual(classicTexts);
    expect(calls.some((call) => call.op === 'rotate')).toBe(false);
  });

  it('clips the club logo to a circular badge', () => {
    for (const template of FLYER_TEMPLATE_IDS) {
      calls = [];
      draw(base, template);
      expect(calls.some((call) => call.op === 'clip'), template).toBe(true);
      expect(calls.some((call) => call.op === 'arc'), template).toBe(true);
    }
  });
});

function openFlyer() {
  const card = document.querySelector('[data-flyer-card="1"]') as HTMLElement;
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

describe('flyer template picker in setup', () => {
  it('shows four radio options with classic selected by default', async () => {
    render(<App />);
    const card = openFlyer();
    await previewImage();
    const group = card.querySelector('[data-flyer-templates="1"]') as HTMLElement;
    expect(group.getAttribute('role')).toBe('radiogroup');
    const labelId = group.getAttribute('aria-labelledby') ?? '';
    expect(document.getElementById(labelId)?.textContent).toBe(pt.flyerTemplateLabel);
    const radios = Array.from(group.querySelectorAll('[role="radio"]')) as HTMLButtonElement[];
    expect(radios.map((radio) => radio.getAttribute('data-flyer-template'))).toEqual([
      'classic',
      'angled',
      'court',
      'coastal',
      'arena3d',
      'grandslam',
      'palmcourt',
    ]);
    expect(radios.map((radio) => radio.getAttribute('aria-checked'))).toEqual([
      'true',
      'false',
      'false',
      'false',
      'false',
      'false',
      'false',
    ]);
    expect(radios.map((radio) => radio.textContent)).toEqual([
      pt.flyerTemplateClassic,
      pt.flyerTemplateAngled,
      pt.flyerTemplateCourt,
      pt.flyerTemplateCoastal,
      pt.flyerTemplateArena3d,
      pt.flyerTemplateGrandSlam,
      pt.flyerTemplatePalmCourt,
    ]);
  });

  it('switches the template, regenerates the preview, saves the choice and uses it for download', async () => {
    render(<App />);
    openFlyer();
    const first = await previewImage();
    const firstSrc = first.getAttribute('src');
    texts = [];
    fireEvent.click(document.querySelector('[data-flyer-template="angled"]') as HTMLButtonElement);
    expect(document.querySelector('[data-flyer-template="angled"]')?.getAttribute('aria-checked')).toBe('true');
    expect(document.querySelector('[data-flyer-template="classic"]')?.getAttribute('aria-checked')).toBe('false');
    expect(window.localStorage.getItem(FLYER_TEMPLATE_STORAGE_KEY)).toBe('angled');
    await waitFor(() => {
      const img = document.querySelector('img[data-flyer-preview="1"]') as HTMLImageElement | null;
      expect(img?.getAttribute('src')).not.toBe(firstSrc);
      // The angled template prints the title in uppercase on the tilted banner.
      expect(texts.some((text) => text === text.toLocaleUpperCase() && text.length > 3 && /[A-Z]/.test(text) && text !== 'PARAHYBA PADEL')).toBe(true);
    });
    // Switch to classic first so the download check starts from a non-angled blob.
    fireEvent.click(document.querySelector('[data-flyer-template="classic"]') as HTMLButtonElement);
    await waitFor(() => expect(blobMarkers[blobMarkers.length - 1]).toBe('not-angled'));
    fireEvent.click(document.querySelector('[data-flyer-template="angled"]') as HTMLButtonElement);
    await waitFor(() => expect(blobMarkers[blobMarkers.length - 1]).toBe('angled'));
    await waitFor(() => expect(document.querySelector('[data-flyer-download="1"]')).not.toBeDisabled());
    fireEvent.click(document.querySelector('[data-flyer-download="1"]') as HTMLButtonElement);
    expect(downloads).toHaveLength(1);
    // The downloaded PNG is the blob rendered with the selected angled template.
    expect(downloadedMarkers).toEqual(['angled']);
  });

  it('restores a saved template and ignores an invalid saved value', async () => {
    window.localStorage.setItem(FLYER_TEMPLATE_STORAGE_KEY, 'grandslam');
    const view = render(<App />);
    openFlyer();
    await previewImage();
    expect(document.querySelector('[data-flyer-template="grandslam"]')?.getAttribute('aria-checked')).toBe('true');
    view.unmount();

    window.localStorage.setItem(FLYER_TEMPLATE_STORAGE_KEY, 'neon');
    render(<App />);
    openFlyer();
    await previewImage();
    expect(document.querySelector('[data-flyer-template="classic"]')?.getAttribute('aria-checked')).toBe('true');
  });

  it('has template names in all 11 languages', () => {
    expect(LOCALES).toHaveLength(11);
    for (const locale of LOCALES) {
      const copy = COPY[locale];
      for (const key of [
        'flyerTemplateLabel',
        'flyerTemplateClassic',
        'flyerTemplateAngled',
        'flyerTemplateCourt',
        'flyerTemplateCoastal',
        'flyerTemplateArena3d',
        'flyerTemplateGrandSlam',
        'flyerTemplatePalmCourt',
        'flyerDateLabel',
        'flyerTimeLabel',
        'flyerVenueLabel',
        'flyerFormatLabel',
      ] as const) {
        expect(copy[key].trim().length, `${locale} ${key}`).toBeGreaterThan(0);
      }
    }
  });
});

describe('flyer QR quiet zone geometry (Issue #109)', () => {
  it('enforces at least 4 modules of white quiet zone on all four sides of drawQr for short, medium, and long URLs', () => {
    expect(FLYER_QR_QUIET_MODULES).toBeGreaterThanOrEqual(4);
    const urls = [
      'https://padel.br',
      'https://parahyba-padel.pages.dev/t/parahyba-mexicano',
      'https://parahyba-padel.pages.dev/t/copa-parahyba-verao-2027-edicao-especial?utm_source=instagram&ref=club',
    ];

    for (const url of urls) {
      const matrix = qrEncode(url);
      expect(matrix).not.toBeNull();
      if (!matrix) continue;
      const boxX = 138;
      const boxY = 1136;
      const boxSize = 274;
      const moduleRects: Array<{ x: number; y: number; w: number; h: number }> = [];
      let whiteFillShadowBlur: number | null = null;
      let filledWhiteBeforeModules = false;

      const spyCtx: Record<string, unknown> = {
        fillStyle: '',
        shadowBlur: 30,
        shadowColor: 'rgba(255, 138, 0, 0.55)',
        save: () => undefined,
        restore: () => undefined,
        beginPath: () => undefined,
        closePath: () => undefined,
        moveTo: () => undefined,
        lineTo: () => undefined,
        arcTo: () => undefined,
        fill: () => {
          if (spyCtx.fillStyle === FLYER_COLORS.white) {
            whiteFillShadowBlur = Number(spyCtx.shadowBlur);
            if (moduleRects.length === 0) {
              filledWhiteBeforeModules = true;
            }
          }
        },
        fillRect: (rx: number, ry: number, rw: number, rh: number) => {
          if (spyCtx.fillStyle === FLYER_COLORS.navy) {
            moduleRects.push({ x: rx, y: ry, w: rw, h: rh });
          }
        },
      };

      drawQr(spyCtx as unknown as CanvasRenderingContext2D, matrix, boxX, boxY, boxSize);

      expect(filledWhiteBeforeModules, url).toBe(true);
      expect(whiteFillShadowBlur, url).toBe(0);
      expect(moduleRects.length, url).toBeGreaterThan(0);

      const cellW = moduleRects[0]!.w;
      const cellH = moduleRects[0]!.h;
      expect(cellW, url).toBe(cellH);
      for (const rect of moduleRects) {
        expect(rect.w).toBe(cellW);
        expect(rect.h).toBe(cellH);
      }

      const minX = Math.min(...moduleRects.map((r) => r.x));
      const minY = Math.min(...moduleRects.map((r) => r.y));
      const maxX = Math.max(...moduleRects.map((r) => r.x + r.w));
      const maxY = Math.max(...moduleRects.map((r) => r.y + r.h));

      // ISO/IEC 18004 requires >= 4 modules of quiet zone on every side.
      expect(minX - boxX, `${url} left quiet`).toBeGreaterThanOrEqual(4 * cellW);
      expect(minY - boxY, `${url} top quiet`).toBeGreaterThanOrEqual(4 * cellH);
      expect(boxX + boxSize - maxX, `${url} right quiet`).toBeGreaterThanOrEqual(4 * cellW);
      expect(boxY + boxSize - maxY, `${url} bottom quiet`).toBeGreaterThanOrEqual(4 * cellH);
    }
  });

  it('draws a clear white 4-module quiet zone inside the QR card on all four pro templates and none without a link', () => {
    for (const template of FLYER_TEMPLATE_IDS) {
      const qrRects: Array<{ x: number; y: number; w: number; h: number }> = [];
      let whiteCardBounds: { minX: number; maxX: number; minY: number; maxY: number } | null = null;
      let pathPoints: Array<[number, number]> = [];
      const gradient = { addColorStop: () => undefined };
      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 1920;

      const spyCtx: Record<string, unknown> = {
        canvas,
        font: '10px sans-serif',
        fillStyle: '',
        strokeStyle: '',
        shadowBlur: 0,
        measureText: (text: string) => ({ width: Array.from(text).length * 10 }),
        fillText: () => undefined,
        drawImage: () => undefined,
        createLinearGradient: () => gradient,
        createRadialGradient: () => gradient,
        beginPath: () => {
          pathPoints = [];
        },
        closePath: () => undefined,
        moveTo: (x: number, y: number) => {
          pathPoints.push([x, y]);
        },
        lineTo: (x: number, y: number) => {
          pathPoints.push([x, y]);
        },
        arcTo: (x1: number, y1: number, x2: number, y2: number) => {
          pathPoints.push([x1, y1], [x2, y2]);
        },
        fill: () => {
          if (spyCtx.fillStyle === FLYER_COLORS.white && pathPoints.length >= 4) {
            const xs = pathPoints.map((pt) => pt[0]);
            const ys = pathPoints.map((pt) => pt[1]);
            const minX = Math.min(...xs);
            const maxX = Math.max(...xs);
            const minY = Math.min(...ys);
            const maxY = Math.max(...ys);
            // Identify the square white QR background in the QR card vertical band.
            if (Math.abs((maxX - minX) - (maxY - minY)) <= 2 && minY >= 1100 && maxX - minX >= 200) {
              whiteCardBounds = { minX, maxX, minY, maxY };
            }
          }
        },
        fillRect: (rx: number, ry: number, rw: number, rh: number) => {
          if (spyCtx.fillStyle === FLYER_COLORS.navy && ry >= 1100 && rw === rh && rw <= 20) {
            qrRects.push({ x: rx, y: ry, w: rw, h: rh });
          }
        },
      };
      for (const name of ['strokeRect', 'arc', 'stroke', 'save', 'restore', 'translate', 'scale', 'rotate', 'clip', 'setTransform']) {
        spyCtx[name] = () => undefined;
      }

      drawFlyer(spyCtx as unknown as CanvasRenderingContext2D, base, { template });

      expect(whiteCardBounds, `${template} white QR card`).not.toBeNull();
      expect(qrRects.length, `${template} QR modules`).toBeGreaterThan(50);
      const bounds = whiteCardBounds!;
      const cell = qrRects[0]!.w;
      const minX = Math.min(...qrRects.map((r) => r.x));
      const minY = Math.min(...qrRects.map((r) => r.y));
      const maxX = Math.max(...qrRects.map((r) => r.x + r.w));
      const maxY = Math.max(...qrRects.map((r) => r.y + r.h));

      expect(minX - bounds.minX, `${template} left quiet`).toBeGreaterThanOrEqual(4 * cell);
      expect(minY - bounds.minY, `${template} top quiet`).toBeGreaterThanOrEqual(4 * cell);
      expect(bounds.maxX - maxX, `${template} right quiet`).toBeGreaterThanOrEqual(4 * cell);
      expect(bounds.maxY - maxY, `${template} bottom quiet`).toBeGreaterThanOrEqual(4 * cell);

      // For the slanted Torneio template (slant = 26, card x = 84), the white QR box must clear the slanted left edge (<= 110).
      if (template === 'angled') {
        expect(bounds.minX).toBeGreaterThanOrEqual(120);
      }

      // Flyer without link draws no QR modules.
      qrRects.length = 0;
      whiteCardBounds = null;
      drawFlyer(spyCtx as unknown as CanvasRenderingContext2D, { ...base, link: null }, { template });
      expect(qrRects).toHaveLength(0);
      expect(whiteCardBounds).toBeNull();
    }
  });
});

describe('custom flyer note textarea and rendering on all templates', () => {
  it('sanitizes custom flyer text while keeping intentional line breaks and enforcing max length', () => {
    expect(sanitizeFlyerNote(null)).toBe('');
    expect(sanitizeFlyerNote('   \n  \r\n  ')).toBe('');
    expect(sanitizeFlyerNote('  Inscrição R$ 80\u0000\r\n\r\n\r\n  Chopp & BBQ inclusos  \n')).toBe(
      'Inscrição R$ 80\n\nChopp & BBQ inclusos',
    );
    expect(sanitizeFlyerNote('A'.repeat(MAX_FLYER_NOTE_LENGTH + 80)).length).toBe(MAX_FLYER_NOTE_LENGTH);
  });

  it('draws the custom multi-line note across all seven templates with and without groups', () => {
    const note = 'Inscrição R$ 80 · Chopp incluso\nPremiação 1º, 2º e 3º lugar';
    for (const template of FLYER_TEMPLATE_IDS) {
      texts = [];
      draw({ ...base, note }, template);
      const joined = texts.join('\n');
      expect(joined, `${template} line 1`).toContain('Inscrição R$ 80');
      expect(joined, `${template} line 2`).toContain('Premiação 1º, 2º e 3º lugar');

      texts = [];
      draw({ ...base, groups: [], note }, template);
      const joinedNoGroups = texts.join('\n');
      expect(joinedNoGroups, `${template} no-groups line 1`).toContain('Inscrição R$ 80');
      expect(joinedNoGroups, `${template} no-groups line 2`).toContain('Premiação 1º, 2º e 3º lugar');
    }
  });

  it('updates the live flyer preview when typing in the custom note textarea and provides copy in all 11 languages', async () => {
    for (const locale of LOCALES) {
      const copy = COPY[locale];
      expect(copy.flyerNoteLabel.trim().length, `${locale} flyerNoteLabel`).toBeGreaterThan(0);
      expect(copy.flyerNotePlaceholder.trim().length, `${locale} flyerNotePlaceholder`).toBeGreaterThan(0);
      expect(copy.flyerNoteHint.trim().length, `${locale} flyerNoteHint`).toBeGreaterThan(0);
    }

    render(<App />);
    const card = openFlyer();
    const first = await previewImage();
    const firstSrc = first.getAttribute('src');
    const textarea = card.querySelector('textarea[data-flyer-note="1"]') as HTMLTextAreaElement;
    expect(textarea).not.toBeNull();
    texts = [];
    fireEvent.change(textarea, { target: { value: 'Startgeld CHF 25\nApéro & Preise inklusive' } });
    await waitFor(() => {
      const img = document.querySelector('img[data-flyer-preview="1"]') as HTMLImageElement | null;
      expect(img?.getAttribute('src')).not.toBe(firstSrc);
      expect(texts.join('\n')).toContain('Startgeld CHF 25');
      expect(texts.join('\n')).toContain('Apéro & Preise inklusive');
    });
  });
});


