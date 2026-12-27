/**
 * Curated group color palette. Groups store only a palette id (never raw CSS),
 * so colors are always resolved through this allowlist.
 */
export const GROUP_COLOR_IDS = [
  'emerald',
  'sky',
  'amber',
  'violet',
  'rose',
  'cyan',
  'lime',
  'coral',
  'indigo',
  'teal',
  'fuchsia',
  'gold',
  'slate',
  'red',
] as const;

export type GroupColorId = (typeof GROUP_COLOR_IDS)[number];

const GROUP_COLOR_SET: ReadonlySet<string> = new Set(GROUP_COLOR_IDS);

export function isGroupColorId(value: unknown): value is GroupColorId {
  return typeof value === 'string' && GROUP_COLOR_SET.has(value);
}

/** Returns the palette id when valid, otherwise undefined. */
export function sanitizeGroupColor(value: unknown): GroupColorId | undefined {
  return isGroupColorId(value) ? value : undefined;
}

export interface GroupColorSource {
  id: string;
  color?: unknown;
}

export function paletteColorAt(index: number): GroupColorId {
  const size = GROUP_COLOR_IDS.length;
  const safe = Number.isInteger(index) && index >= 0 ? index : 0;
  return GROUP_COLOR_IDS[safe % size] ?? 'emerald';
}

/**
 * Resolves the color of every group:
 * - a valid stored palette id is kept,
 * - otherwise the palette color at the group's position is used when free,
 * - otherwise the first unused palette color,
 * - otherwise (more groups than colors) the palette cycles by position.
 */
export function resolveGroupColors(groups: readonly GroupColorSource[]): Map<string, GroupColorId> {
  const resolved = new Map<string, GroupColorId>();
  const used = new Set<GroupColorId>();
  const pending: Array<{ id: string; index: number }> = [];
  groups.forEach((group, index) => {
    const stored = sanitizeGroupColor(group.color);
    if (stored) {
      resolved.set(group.id, stored);
      used.add(stored);
    } else {
      pending.push({ id: group.id, index });
    }
  });
  for (const item of pending) {
    const preferred = paletteColorAt(item.index);
    let chosen: GroupColorId = preferred;
    if (used.has(preferred)) {
      const free = GROUP_COLOR_IDS.find((color) => !used.has(color));
      chosen = free ?? preferred;
    }
    resolved.set(item.id, chosen);
    used.add(chosen);
  }
  return resolved;
}

export function groupColorOf(groups: readonly GroupColorSource[], groupId: string | null | undefined): GroupColorId | null {
  if (!groupId) {
    return null;
  }
  return resolveGroupColors(groups).get(groupId) ?? null;
}

/** Color for a newly added group: the first palette color not used by the existing groups. */
export function nextGroupColor(groups: readonly GroupColorSource[]): GroupColorId {
  const used = new Set(resolveGroupColors(groups).values());
  return GROUP_COLOR_IDS.find((color) => !used.has(color)) ?? paletteColorAt(groups.length);
}

/** Returns the groups with every color materialized to a valid palette id (same array when nothing changes). */
export function withGroupColors<T extends GroupColorSource>(groups: readonly T[]): T[] {
  const resolved = resolveGroupColors(groups);
  let changed = false;
  const next = groups.map((group) => {
    const color = resolved.get(group.id);
    if (!color || group.color === color) {
      return group;
    }
    changed = true;
    return { ...group, color };
  });
  return changed ? next : (groups as T[]);
}

export interface GroupColorStyle {
  /** Badge background. */
  bg: string;
  /** Badge text color, chosen for WCAG AA contrast (>= 4.5:1) against bg. */
  fg: string;
}

/**
 * Visual styles for the palette. Every text/background pair meets WCAG AA for normal text.
 */
export const GROUP_COLOR_STYLES: Readonly<Record<GroupColorId, GroupColorStyle>> = {
  emerald: { bg: '#12B886', fg: '#04140E' },
  sky: { bg: '#4DABF7', fg: '#041526' },
  amber: { bg: '#FCC419', fg: '#2B1D00' },
  violet: { bg: '#B197FC', fg: '#1B1033' },
  rose: { bg: '#F783AC', fg: '#2B0A16' },
  cyan: { bg: '#22D3EE', fg: '#042027' },
  lime: { bg: '#D8F028', fg: '#051338' },
  coral: { bg: '#FF8787', fg: '#2B0B0B' },
  indigo: { bg: '#748FFC', fg: '#0B1030' },
  teal: { bg: '#2DD4BF', fg: '#04201C' },
  fuchsia: { bg: '#E879F9', fg: '#2A0A30' },
  gold: { bg: '#F5C542', fg: '#2A1E00' },
  slate: { bg: '#CBD5E1', fg: '#0F172A' },
  red: { bg: '#FF6B6B', fg: '#2A0707' },
};

export function groupColorStyle(color: GroupColorId): GroupColorStyle {
  return GROUP_COLOR_STYLES[color];
}
