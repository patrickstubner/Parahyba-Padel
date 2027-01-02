import { describe, expect, it } from '@rstest/core';
import {
  GROUP_COLOR_IDS,
  LEGACY_GROUP_COLOR_ORDER,
  GROUP_COLOR_STYLES,
  groupColorOf,
  isGroupColorId,
  nextGroupColor,
  resolveGroupColors,
  sanitizeGroupColor,
  withGroupColors,
} from './lib/groupColors.ts';
import { GROUP_COLOR_IDS as SERVER_GROUP_COLOR_IDS, sanitizeStoredGroupColor } from '../functions/lib/groupColors.ts';
import { addGroupToDraft, setGroupColor, toTournamentInput } from './state/draftOps.ts';
import { applyTemplate, emptyDraft, TEMPLATES, type SetupDraft } from './state/templates.ts';
import { parseSession, SESSION_KEY } from './state/storage.ts';
import { setEngineGroupColor } from './engine/index.ts';
import { buildTournamentSnapshot } from './lib/tournamentApi.ts';
import { COPY, LOCALES } from './i18n.ts';
import { GROUP_COLOR_NAME_KEYS } from './ui/GroupBadge.tsx';

function luminance(hex: string): number {
  const channels = [1, 3, 5].map((offset) => Number.parseInt(hex.slice(offset, offset + 2), 16) / 255);
  const linear = channels.map((value) => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  return 0.2126 * linear[0]! + 0.7152 * linear[1]! + 0.0722 * linear[2]!;
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

describe('group color palette', () => {
  it('offers distinct palette ids with WCAG AA badge contrast', () => {
    expect(GROUP_COLOR_IDS).toHaveLength(30);
    expect(new Set(GROUP_COLOR_IDS).size).toBe(30);
    expect([...SERVER_GROUP_COLOR_IDS]).toEqual([...GROUP_COLOR_IDS]);
    for (const id of GROUP_COLOR_IDS) {
      const style = GROUP_COLOR_STYLES[id];
      expect(contrast(style.bg, style.fg), id).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('accepts only palette ids', () => {
    expect(isGroupColorId('emerald')).toBe(true);
    for (const bad of ['#ff0000', 'red; background:url(x)', '', null, undefined, 3, 'EMERALD']) {
      expect(isGroupColorId(bad)).toBe(false);
      expect(sanitizeGroupColor(bad)).toBeUndefined();
      expect(sanitizeStoredGroupColor(bad)).toBeNull();
    }
  });

  it('has a localized color name for every palette color in all 11 languages', () => {
    expect(LOCALES).toHaveLength(11);
    for (const locale of LOCALES) {
      expect(COPY[locale].groupColorFor).toContain('{name}');
      for (const id of GROUP_COLOR_IDS) {
        expect(COPY[locale][GROUP_COLOR_NAME_KEYS[id]].trim().length, `${locale} ${id}`).toBeGreaterThan(0);
      }
    }
  });
});

describe('automatic group colors', () => {
  it('gives every group a different palette color by position', () => {
    const groups = Array.from({ length: 14 }, (_, index) => ({ id: `g${index}` }));
    const colors = [...resolveGroupColors(groups).values()];
    expect(colors).toEqual([...LEGACY_GROUP_COLOR_ORDER]);
  });

  it('keeps valid stored colors and replaces invalid ones deterministically', () => {
    const groups = [
      { id: 'a', color: 'rose' },
      { id: 'b', color: 'url(javascript:alert(1))' },
      { id: 'c' },
    ];
    const resolved = resolveGroupColors(groups);
    expect(resolved.get('a')).toBe('raspberry');
    expect(resolved.get('b')).toBe('sky');
    expect(resolved.get('c')).toBe('violet');
    expect(new Set(resolved.values()).size).toBe(3);
    // Same input always yields the same fallback.
    expect([...resolveGroupColors(groups).entries()]).toEqual([...resolved.entries()]);
  });

  it('avoids colors already used by other groups when falling back', () => {
    const resolved = resolveGroupColors([{ id: 'a' }, { id: 'b', color: 'sky' }]);
    expect(resolved.get('a')).toBe('emerald');
    expect(resolved.get('b')).toBe('sky');
    const shifted = resolveGroupColors([{ id: 'a', color: 'sky' }, { id: 'b' }]);
    expect(shifted.get('b')).not.toBe('sky');
  });

  it('cycles only when there are more groups than colors', () => {
    const groups = Array.from({ length: 16 }, (_, index) => ({ id: `g${index}` }));
    const colors = [...resolveGroupColors(groups).values()];
    expect(new Set(colors.slice(0, 14)).size).toBe(14);
    expect(colors).toHaveLength(16);
  });

  it('picks the first unused color for a newly added group', () => {
    expect(nextGroupColor([])).toBe('amber');
    expect(nextGroupColor([{ id: 'a' }, { id: 'b' }])).toBe('amber');
    expect(nextGroupColor([{ id: 'a', color: 'amber' }, { id: 'b', color: 'emerald' }])).toBe('blue');
  });

  it('materializes colors without changing already colored groups', () => {
    const groups = [{ id: 'a', color: 'pine' as const }, { id: 'b' }];
    const colored = withGroupColors(groups);
    expect(colored.map((group) => group.color)).toEqual(['pine', 'sky']);
    expect(withGroupColors(colored)).toBe(colored);
    expect(groupColorOf(colored, 'b')).toBe('sky');
    expect(groupColorOf(colored, 'missing')).toBeNull();
    expect(groupColorOf(colored, null)).toBeNull();
  });
});

function baseDraft(): SetupDraft {
  const template = TEMPLATES.find((item) => item.id === 'tpl-ame-3g')!;
  return applyTemplate(template, 'en', emptyDraft('2026-12-27'));
}

describe('setup draft group colors', () => {
  it('assigns distinct colors when a template with groups is applied', () => {
    const draft = baseDraft();
    const colors = draft.groups.map((group) => group.color);
    expect(colors.length).toBeGreaterThan(1);
    expect(colors.every((color) => isGroupColorId(color))).toBe(true);
    expect(new Set(colors).size).toBe(colors.length);
  });

  it('gives an added group the first unused color and lets the organizer change it', () => {
    let draft = baseDraft();
    const before = new Set(draft.groups.map((group) => group.color));
    draft = addGroupToDraft(draft, 'Nova');
    const added = draft.groups[draft.groups.length - 1]!;
    expect(added.color).toBeDefined();
    expect(before.has(added.color)).toBe(false);

    const changed = setGroupColor(draft, added.id, 'red');
    expect(changed.groups.find((group) => group.id === added.id)?.color).toBe('red');
    expect(setGroupColor(draft, added.id, 'pink' as never)).toBe(draft);
    expect(setGroupColor(draft, 'unknown', 'red')).toBe(draft);
  });

  it('carries setup colors into the tournament input', () => {
    let draft = baseDraft();
    const first = draft.groups[0]!;
    draft = setGroupColor(draft, first.id, 'fuchsia');
    const input = toTournamentInput(draft);
    expect(input.groups?.[0]?.color).toBe('fuchsia');
    expect(input.groups?.every((group) => isGroupColorId(group.color))).toBe(true);
  });
});

describe('stored sessions and snapshots', () => {
  it('adds deterministic colors to older saved sessions without colors', () => {
    const session = {
      version: 1,
      locale: 'en',
      view: 'setup',
      draft: { ...emptyDraft('2026-12-27'), grouped: true, groups: [{ id: 'g1', name: 'A', active: true }, { id: 'g2', name: 'B', active: true, color: 'gold' }] },
      tournament: null,
    };
    const fallback = { view: 'setup', locale: 'en', draft: emptyDraft('2026-12-27'), tournament: null } as never;
    const parsed = parseSession(session, fallback);
    expect(parsed.draft.groups.map((group) => group.color)).toEqual(['emerald', 'gold']);
  });

  it('changes a live group color only for known groups and palette colors', () => {
    const state = {
      groups: [{ id: 'g1', name: 'A' }, { id: 'g2', name: 'B' }],
    } as never;
    const changed = setEngineGroupColor(state, 'g2', 'violet');
    expect(changed.ok).toBe(true);
    if (changed.ok) {
      expect(changed.value.groups.map((group) => group.color)).toEqual(['emerald', 'violet']);
    }
    expect(setEngineGroupColor(state, 'nope', 'violet').ok).toBe(false);
    expect(setEngineGroupColor(state, 'g1', '#fff' as never).ok).toBe(false);
  });

  it('publishes valid group colors in the snapshot payload', () => {
    const tournament = {
      id: 't1',
      title: 'Colors',
      eventDate: '2026-12-27',
      phase: 'live',
      livestreams: {},
      version: 1,
      engine: {
        config: { format: 'americano', americanoVariant: 'individual', scoreUnit: 'games', scoreMode: 'total', targetValue: 6 },
        status: 'live',
        courts: [{ number: 1, name: 'Quadra 1' }],
        courtPriorities: {},
        groups: [{ id: 'g1', name: 'A', color: 'coral' }, { id: 'g2', name: 'B', color: 'bogus' }, { id: 'g3', name: 'C' }],
        players: [],
        matches: [],
        groupRounds: {},
      },
    } as never;
    const payload = buildTournamentSnapshot(tournament);
    expect(payload.groups.map((group) => group.color)).toEqual(['rust', undefined, undefined]);
    void SESSION_KEY;
  });
});
