import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, rs } from '@rstest/core';
import { COPY, LOCALES } from './i18n.ts';
import {
  DEFAULT_GROUP_COLOR_ORDER,
  GROUP_COLOR_IDS,
  GROUP_COLOR_STYLES,
  LEGACY_GROUP_COLOR_ORDER,
  PREVIOUS_GROUP_COLORS,
  PRIMARY_GROUP_COLORS,
  nextGroupColor,
  otherGroupColorUsers,
  resolveGroupColors,
  withGroupColors,
  withNewGroupColors,
  type GroupColorId,
} from './lib/groupColors.ts';
import { addGroupToDraft } from './state/draftOps.ts';
import { applyTemplate, emptyDraft, loadTemplates, persistTemplates, snapshotTemplate, type SetupDraft } from './state/templates.ts';
import { parseSession } from './state/storage.ts';
import { GroupBadge, GroupColorPicker } from './ui/GroupBadge.tsx';
import { sanitizeStoredGroupColor } from '../functions/lib/groupColors.ts';

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

function oklab(hex: string): [number, number, number] {
  const [r, g, b] = [1, 3, 5].map((offset) => {
    const value = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function distance(a: GroupColorId, b: GroupColorId): number {
  const x = oklab(GROUP_COLOR_STYLES[a].bg);
  const y = oklab(GROUP_COLOR_STYLES[b].bg);
  return 100 * Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
}

const expectedDefaults: GroupColorId[] = ['amber', 'blue', 'magenta', 'forest', 'cyan', 'orchid', 'green', 'cream', 'brown'];

const originalStyles: Partial<Record<GroupColorId, string>> = {
  emerald: '#12B886',
  sky: '#4DABF7',
  violet: '#B197FC',
  amber: '#FCC419',
  rose: '#F783AC',
  cyan: '#22D3EE',
  lime: '#D8F028',
  coral: '#FF8787',
  indigo: '#748FFC',
  teal: '#2DD4BF',
  fuchsia: '#E879F9',
  gold: '#FD7E14',
  slate: '#CBD5E1',
  red: '#FF6B6B',
};

describe('expanded group color palette', () => {
  it('offers at least 20 distinct main colors and retains every previous color', () => {
    expect(PRIMARY_GROUP_COLORS.length).toBeGreaterThanOrEqual(20);
    const shown = [...PRIMARY_GROUP_COLORS, ...PREVIOUS_GROUP_COLORS];
    expect(new Set(shown).size).toBe(shown.length);
    expect([...shown].sort()).toEqual([...GROUP_COLOR_IDS].sort());
    expect(new Set(GROUP_COLOR_IDS.map((id) => GROUP_COLOR_STYLES[id].bg)).size).toBe(GROUP_COLOR_IDS.length);
    for (const id of GROUP_COLOR_IDS) {
      expect(sanitizeStoredGroupColor(id)).toBe(id);
    }
    for (let i = 0; i < PRIMARY_GROUP_COLORS.length; i += 1) {
      for (const b of PRIMARY_GROUP_COLORS.slice(i + 1)) {
        const a = PRIMARY_GROUP_COLORS[i]!;
        expect(distance(a, b), a + ' / ' + b).toBeGreaterThanOrEqual(8);
      }
    }
  });

  it('renders and restores saved groups with their original colors', () => {
    const groups = LEGACY_GROUP_COLOR_ORDER.map((color, index) => ({
      id: 'g' + index,
      name: 'Group ' + (index + 1),
      color,
      active: true,
    }));
    const session = {
      version: 1,
      locale: 'en',
      view: 'setup',
      draft: { ...emptyDraft('2027-01-02'), grouped: true, groups },
      tournament: null,
    };
    const parsed = parseSession(session, session as never);
    expect(parsed.draft.groups.map((group) => group.color)).toEqual([...LEGACY_GROUP_COLOR_ORDER]);
    const view = render(<>{parsed.draft.groups.map((group) => <GroupBadge key={group.id} name={group.name} color={group.color ?? null} />)}</>);
    expect([...view.container.querySelectorAll('.pp-group-badge')].map((node) => node.getAttribute('data-group-color'))).toEqual([...LEGACY_GROUP_COLOR_ORDER]);
    for (const [id, hex] of Object.entries(originalStyles)) {
      expect(GROUP_COLOR_STYLES[id as GroupColorId].bg).toBe(hex);
    }
    const uncolored = Array.from({ length: 16 }, (_, index) => ({ id: 'old' + index }));
    expect([...resolveGroupColors(uncolored).values()]).toEqual([
      ...LEGACY_GROUP_COLOR_ORDER,
      ...LEGACY_GROUP_COLOR_ORDER.slice(0, 2),
    ]);
  });
});

describe('default colors for new groups', () => {
  it('assigns a distinct sequence to nine manually added groups', () => {
    let draft: SetupDraft = { ...emptyDraft('2027-01-02'), groups: [] };
    for (let index = 0; index < 9; index += 1) {
      draft = addGroupToDraft(draft, 'Group ' + (index + 1));
    }
    const colors = draft.groups.map((group) => group.color!);
    expect(colors).toEqual(expectedDefaults);
    const oldFirstNine = LEGACY_GROUP_COLOR_ORDER.slice(0, 9);
    let minimum = Infinity;
    let oldMinimum = Infinity;
    for (let i = 0; i < 9; i += 1) {
      for (let j = i + 1; j < 9; j += 1) {
        minimum = Math.min(minimum, distance(colors[i]!, colors[j]!));
        oldMinimum = Math.min(oldMinimum, distance(oldFirstNine[i]!, oldFirstNine[j]!));
      }
    }
    expect(minimum).toBeGreaterThanOrEqual(16);
    expect(minimum).toBeGreaterThan(oldMinimum);
  });

  it('uses the same defaults for new drafts and built-in templates', () => {
    expect(emptyDraft('2027-01-02').groups.map((group) => group.color)).toEqual(expectedDefaults.slice(0, 3));
    for (const template of loadTemplates()) {
      const draft = applyTemplate(template, 'en', emptyDraft('2027-01-02'));
      expect(draft.groups.map((group) => group.color)).toEqual(expectedDefaults.slice(0, template.groupDefs.length));
    }
    expect(withNewGroupColors([{ id: 'a' }, { id: 'b', color: 'amber' }, { id: 'c' }]).map((group) => group.color)).toEqual(['blue', 'amber', 'magenta']);
  });

  it('preserves existing colors when adding groups or applying a saved template', () => {
    const draft = {
      ...emptyDraft('2027-01-02'),
      groups: [
        { id: 'a', name: 'A', active: true },
        { id: 'b', name: 'B', active: true, color: 'amber' as const },
      ],
    };
    const added = addGroupToDraft(draft, 'C');
    expect(added.groups.map((group) => group.color)).toEqual(['emerald', 'amber', 'blue']);

    persistTemplates([snapshotTemplate('Saved', 'custom-template', draft)]);
    const loaded = loadTemplates()[0]!;
    expect(applyTemplate(loaded, 'en', emptyDraft('2027-01-02')).groups.map((group) => group.color)).toEqual(['emerald', 'amber']);
    const stored = snapshotTemplate('Stored', 'custom-stored', { ...draft, groups: withGroupColors(draft.groups) });
    expect(applyTemplate(stored, 'en', emptyDraft('2027-01-02')).groups.map((group) => group.color)).toEqual(['emerald', 'amber']);
  });

  it('skips used colors, fills freed colors, and cycles only after all colors are used', () => {
    const groups: Array<{ id: string; color: GroupColorId }> = [];
    for (let index = 0; index < GROUP_COLOR_IDS.length; index += 1) {
      groups.push({ id: 'g' + index, color: nextGroupColor(groups) });
    }
    expect(groups.slice(0, PRIMARY_GROUP_COLORS.length).map((group) => group.color)).toEqual([...DEFAULT_GROUP_COLOR_ORDER]);
    expect(groups.slice(PRIMARY_GROUP_COLORS.length).map((group) => group.color)).toEqual([...PREVIOUS_GROUP_COLORS]);
    expect(new Set(groups.map((group) => group.color)).size).toBe(GROUP_COLOR_IDS.length);
    expect(nextGroupColor(groups)).toBe(DEFAULT_GROUP_COLOR_ORDER[groups.length % DEFAULT_GROUP_COLOR_ORDER.length]);
    expect(nextGroupColor(groups.filter((group) => group.color !== 'magenta'))).toBe('magenta');
  });
});

describe('used color marking', () => {
  const groups: Array<{ id: string; name: string; color: GroupColorId; active: boolean }> = [
    { id: 'a', name: 'Iniciante(M)', color: 'amber', active: true },
    { id: 'b', name: 'Iniciante(F)', color: 'blue', active: true },
    { id: 'c', name: 'Iniciante(Mix)', color: 'amber', active: false },
    { id: 'd', name: 'Intermediário(M)', color: 'coral', active: true },
    { id: 'e', name: 'Current', color: 'green', active: true },
  ];

  function swatch(container: HTMLElement, color: GroupColorId): HTMLButtonElement {
    return container.querySelector('[data-group-swatch="' + color + '"]') as HTMLButtonElement;
  }

  it('marks colors used by other groups and names every group using them', () => {
    const onSelect = rs.fn();
    const copy = COPY.en;
    const view = render(<GroupColorPicker copy={copy} groupId="e" groupName="Current" color="green" groups={groups} onSelect={onSelect} />);
    fireEvent.click(view.container.querySelector('[data-group-color-btn]')!);

    const amber = swatch(view.container, 'amber');
    const expected = copy.groupColorAmber + ' – used by Iniciante(M), Iniciante(Mix)';
    expect(amber.getAttribute('aria-label')).toBe(expected);
    expect(amber.getAttribute('title')).toBe(expected);
    expect(amber.classList.contains('is-used')).toBe(true);
    expect(amber.querySelector('.pp-group-swatch-used')?.textContent).toBe('1+1');
    expect(amber.disabled).toBe(false);
    expect(amber.getAttribute('aria-disabled')).not.toBe('true');

    const previous = swatch(view.container, 'coral');
    expect(previous.querySelector('.pp-group-swatch-used')?.textContent).toBe('4');
    expect(previous.getAttribute('title')).toContain('used by Intermediário(M)');

    for (const id of ['green', 'red'] as const) {
      const item = swatch(view.container, id);
      expect(item.querySelector('.pp-group-swatch-used')).toBeNull();
      expect(item.classList.contains('is-used')).toBe(false);
      expect(item.getAttribute('aria-label')).not.toContain('used by');
    }
    const selected = swatch(view.container, 'green');
    expect(selected.getAttribute('aria-checked')).toBe('true');
    expect(selected.classList.contains('is-selected')).toBe(true);

    const legend = view.container.querySelector('[data-group-color-legend]')!;
    expect(legend.textContent).toContain('Iniciante(F)');
    expect(legend.textContent).not.toContain('Current');

    fireEvent.click(amber);
    expect(onSelect).toHaveBeenCalledWith('amber');
    expect(view.container.querySelector('[data-group-swatches]')).toBeNull();
  });

  it('keeps the selected ring on a shared color and updates when groups change', () => {
    const copy = COPY.en;
    const onSelect = rs.fn();
    const view = render(<GroupColorPicker copy={copy} groupId="a" groupName="Iniciante(M)" color="amber" groups={groups} onSelect={onSelect} />);
    fireEvent.click(view.container.querySelector('[data-group-color-btn]')!);
    const shared = swatch(view.container, 'amber');
    expect(shared.classList.contains('is-selected')).toBe(true);
    expect(shared.classList.contains('is-used')).toBe(true);
    expect(shared.getAttribute('aria-checked')).toBe('true');
    expect(shared.querySelector('.pp-group-swatch-used')?.textContent).toBe('3');

    const changed = groups.map((group): typeof group => (group.id === 'c' ? { ...group, name: 'Renamed', color: 'red' } : group));
    view.rerender(<GroupColorPicker copy={copy} groupId="a" groupName="Iniciante(M)" color="amber" groups={changed} onSelect={onSelect} />);
    expect(swatch(view.container, 'amber').classList.contains('is-used')).toBe(false);
    expect(swatch(view.container, 'amber').classList.contains('is-selected')).toBe(true);
    expect(swatch(view.container, 'red').getAttribute('aria-label')).toContain('used by Renamed');
  });

  it('shows only the current tournament groups and resolves older uncolored groups', () => {
    expect(otherGroupColorUsers([{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }], 'b').get('emerald'))
      .toEqual([{ id: 'a', name: 'A', number: 1 }]);
    const view = render(<GroupColorPicker copy={COPY.en} groupId="x" groupName="Only" color="amber" groups={[{ id: 'x', name: 'Only', color: 'amber' }]} onSelect={rs.fn()} />);
    fireEvent.click(view.container.querySelector('[data-group-color-btn]')!);
    expect(view.container.querySelectorAll('.pp-group-swatch-used')).toHaveLength(0);
    expect(view.container.querySelector('[data-group-color-legend]')).toBeNull();
  });

  it('renders group names as plain text and translates usage in every language', () => {
    const unsafe = '<img src=x onerror=alert(1)> $&';
    for (const locale of LOCALES) {
      const copy = COPY[locale];
      expect(copy.groupColorUsedBy).toContain('{groups}');
      const view = render(
        <GroupColorPicker
          copy={copy}
          groupId="x"
          groupName="Current"
          color="green"
          groups={[{ id: 'y', name: unsafe, color: 'forest' }]}
          onSelect={rs.fn()}
        />,
      );
      fireEvent.click(view.container.querySelector('[data-group-color-btn]')!);
      const item = swatch(view.container, 'forest');
      expect(item.getAttribute('aria-label')).toContain(copy.groupColorUsedBy.replace('{groups}', () => unsafe));
      expect(item.getAttribute('title')).toBe(item.getAttribute('aria-label'));
      expect(view.container.querySelector('img')).toBeNull();
      expect(view.container.querySelector('[data-group-color-legend]')?.textContent).toContain(unsafe);
      view.unmount();
    }
  });
});
