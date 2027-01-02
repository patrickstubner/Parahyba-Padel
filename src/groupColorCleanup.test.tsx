import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, rs } from '@rstest/core';
import { COPY, LOCALES } from './i18n.ts';
import {
  GROUP_COLOR_IDS,
  GROUP_COLOR_STYLES,
  PRIMARY_GROUP_COLORS,
  isGroupColorId,
  resolveGroupColors,
  sanitizeGroupColor,
  withNewGroupColors,
  type GroupColorId,
} from './lib/groupColors.ts';
import { sanitizeStoredGroupColor } from '../functions/lib/groupColors.ts';
import { parseSession } from './state/storage.ts';
import { setGroupColor } from './state/draftOps.ts';
import { applyTemplate, emptyDraft, loadTemplates, persistTemplates, snapshotTemplate } from './state/templates.ts';
import { parsePodiumEntries } from './lib/podium.ts';
import { GROUP_COLOR_NAME_KEYS, GroupColorPicker } from './ui/GroupBadge.tsx';
import { readFileSync } from 'node:fs';

const css = readFileSync('src/App.css', 'utf8');

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

type Lab = [number, number, number];

function linear(hex: string): number[] {
  return [1, 3, 5].map((offset) => {
    const v = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
}

function lab(hex: string): Lab {
  const [r, g, b] = linear(hex) as [number, number, number];
  const f = (t: number) => (t > (6 / 29) ** 3 ? Math.cbrt(t) : t / (3 * (6 / 29) ** 2) + 4 / 29);
  const x = f((0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047);
  const y = f(0.2126729 * r + 0.7151522 * g + 0.072175 * b);
  const z = f((0.0193339 * r + 0.119192 * g + 0.9503041 * b) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

function ciede2000(first: Lab, second: Lab): number {
  const [l1, a1, b1] = first;
  const [l2, a2, b2] = second;
  const rad = Math.PI / 180;
  const hue = (y: number, x: number) => ((Math.atan2(y, x) / rad) + 360) % 360;
  const c1 = Math.hypot(a1, b1);
  const c2 = Math.hypot(a2, b2);
  const cm = (c1 + c2) / 2;
  const g = 0.5 * (1 - Math.sqrt(cm ** 7 / (cm ** 7 + 25 ** 7)));
  const ap1 = (1 + g) * a1;
  const ap2 = (1 + g) * a2;
  const cp1 = Math.hypot(ap1, b1);
  const cp2 = Math.hypot(ap2, b2);
  const h1 = hue(b1, ap1);
  const h2 = hue(b2, ap2);
  let dh = h2 - h1;
  if (dh > 180) dh -= 360;
  if (dh < -180) dh += 360;
  if (cp1 * cp2 === 0) dh = 0;
  const dl = l2 - l1;
  const dc = cp2 - cp1;
  const dH = 2 * Math.sqrt(cp1 * cp2) * Math.sin((dh * rad) / 2);
  const lm = (l1 + l2) / 2;
  const cpm = (cp1 + cp2) / 2;
  let hm = h1 + h2;
  if (cp1 * cp2 !== 0) {
    if (Math.abs(h1 - h2) <= 180) hm = (h1 + h2) / 2;
    else hm = h1 + h2 < 360 ? (h1 + h2 + 360) / 2 : (h1 + h2 - 360) / 2;
  }
  const t = 1 - 0.17 * Math.cos((hm - 30) * rad) + 0.24 * Math.cos(2 * hm * rad)
    + 0.32 * Math.cos((3 * hm + 6) * rad) - 0.2 * Math.cos((4 * hm - 63) * rad);
  const sl = 1 + (0.015 * (lm - 50) ** 2) / Math.sqrt(20 + (lm - 50) ** 2);
  const sc = 1 + 0.045 * cpm;
  const sh = 1 + 0.015 * cpm * t;
  const rt = -2 * Math.sqrt(cpm ** 7 / (cpm ** 7 + 25 ** 7))
    * Math.sin(60 * Math.exp(-(((hm - 275) / 25) ** 2)) * rad);
  return Math.sqrt((dl / sl) ** 2 + (dc / sc) ** 2 + (dH / sh) ** 2 + rt * (dc / sc) * (dH / sh));
}

function contrast(a: string, b: string): number {
  const luminance = (hex: string) => {
    const [r, g, b2] = linear(hex) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * b2;
  };
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

const added: GroupColorId[] = ['rust', 'raspberry', 'purple', 'denim', 'pine', 'moss'];
const retired = [
  ['rose', 'raspberry'],
  ['coral', 'rust'],
  ['indigo', 'purple'],
  ['teal', 'pine'],
] as const;

describe('unified 30-color group palette', () => {
  it('adds six perceptually distinct colors as the last row with readable text', () => {
    expect(ciede2000([50, 2.6772, -79.7751], [50, 0, -82.7485])).toBeCloseTo(2.0425, 3);
    expect(PRIMARY_GROUP_COLORS.slice(-6)).toEqual(added);
    for (const id of added) {
      const style = GROUP_COLOR_STYLES[id];
      for (const other of GROUP_COLOR_IDS) {
        if (other === id) continue;
        const delta = ciede2000(lab(style.bg), lab(GROUP_COLOR_STYLES[other].bg));
        expect(delta, id + ' / ' + other).toBeGreaterThanOrEqual(24);
      }
      expect(contrast(style.bg, style.fg), id).toBeGreaterThanOrEqual(4.5);
      expect(css).toContain('.pp-group-badge[data-group-color="' + id + '"]');
      expect(css).toContain('.pp-group-swatch-legend-number[data-group-color="' + id + '"] { color: ' + style.fg + '; }');
    }
  });

  it('maps retired stored colors consistently and discards unknown values', () => {
    for (const [old, current] of retired) {
      expect(isGroupColorId(old)).toBe(false);
      expect(sanitizeGroupColor(old)).toBe(current);
      expect(sanitizeStoredGroupColor(old)).toBe(current);
      expect(css).not.toContain('data-group-color="' + old + '"');
      const draft = emptyDraft('2027-01-02');
      const target = draft.groups[0]!;
      expect(setGroupColor(draft, target.id, old as unknown as GroupColorId)).toBe(draft);
    }
    for (const bad of ['__proto__', 'constructor', 'toString', 'ROSE', '#923300', '', [], {}, null, undefined, 1]) {
      expect(sanitizeGroupColor(bad)).toBeUndefined();
      expect(sanitizeStoredGroupColor(bad)).toBeNull();
    }
    const groups = retired.map(([old], index) => ({ id: 'g' + index, color: old }));
    expect(withNewGroupColors(groups).map((group) => group.color)).toEqual(retired.map(([, current]) => current));
    expect(parsePodiumEntries(retired.map(([old], index) => ({
      groupId: 'g' + index,
      groupName: 'Group ' + index,
      groupColor: old,
      places: ['Player'],
    }))).map((entry) => entry.groupColor)).toEqual(retired.map(([, current]) => current));
  });

  it('restores saved sessions and templates with retired colors', () => {
    const groups = retired.map(([old], index) => ({
      id: 'g' + index,
      name: 'Group ' + (index + 1),
      color: old as unknown as GroupColorId,
      active: true,
    }));
    const draft = { ...emptyDraft('2027-01-02'), grouped: true, groups };
    const session = { version: 1, locale: 'en', view: 'setup', draft, tournament: null };
    const expected = retired.map(([, current]) => current);
    expect(parseSession(session, session as never).draft.groups.map((group) => group.color)).toEqual(expected);
    const template = snapshotTemplate('Old colors', 'custom-old-colors', draft);
    persistTemplates([template]);
    expect(applyTemplate(loadTemplates()[0]!, 'en', emptyDraft('2027-01-02')).groups.map((group) => group.color)).toEqual(expected);

    const remapped = resolveGroupColors([...groups, { id: 'other', color: 'amber' }]);
    expect([...remapped.values()]).toEqual([...expected, 'amber']);
  });

  it('shows only one unified picker and removes retired translations in every language', () => {
    const groups = [
      { id: 'a', name: 'A', color: 'rose' as unknown as GroupColorId },
      { id: 'b', name: 'B', color: 'amber' as const },
    ];
    for (const locale of LOCALES) {
      const copy = COPY[locale] as unknown as Record<string, unknown>;
      for (const key of ['groupColorRose', 'groupColorCoral', 'groupColorIndigo', 'groupColorTeal', 'groupColorPrevious']) {
        expect(copy[key], locale + ' ' + key).toBeUndefined();
      }
      const names = GROUP_COLOR_IDS.map((id) => COPY[locale][GROUP_COLOR_NAME_KEYS[id]]);
      expect(new Set(names).size, locale).toBe(30);
      const onSelect = rs.fn();
      const view = render(<GroupColorPicker copy={COPY[locale]} groupId="b" groupName="B" color="amber" groups={groups} onSelect={onSelect} />);
      fireEvent.click(view.container.querySelector('[data-group-color-btn]')!);
      expect(view.container.querySelectorAll('.pp-group-swatch-grid')).toHaveLength(1);
      const swatches = [...view.container.querySelectorAll('[data-group-swatch]')];
      expect(swatches.map((node) => node.getAttribute('data-group-swatch'))).toEqual([...PRIMARY_GROUP_COLORS]);
      const raspberry = view.container.querySelector('[data-group-swatch="raspberry"]')!;
      expect(raspberry.querySelector('.pp-group-swatch-used')?.textContent).toBe('1');
      expect(view.container.querySelector('[data-group-color-legend]')?.textContent).toContain('A');
      fireEvent.click(view.container.querySelector('[data-group-swatch="moss"]')!);
      expect(onSelect).toHaveBeenCalledWith('moss');
      view.unmount();
    }
    expect(css).not.toContain('pp-group-swatch-previous');
  });
});
