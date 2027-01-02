/**
 * Curated group color palette. Groups store only a palette id (never raw CSS),
 * so colors are always resolved through this allowlist.
 * The original 14 positions are retained for tournaments saved before colors were stored,
 * with retired colors replaced by current ones.
 */
export const LEGACY_GROUP_COLOR_ORDER = [
  'emerald',
  'sky',
  'violet',
  'amber',
  'raspberry',
  'cyan',
  'lime',
  'rust',
  'purple',
  'pine',
  'fuchsia',
  'gold',
  'slate',
  'red',
] as const;

export const GROUP_COLOR_IDS = [
  ...LEGACY_GROUP_COLOR_ORDER,
  'brown',
  'peach',
  'cream',
  'olive',
  'green',
  'mint',
  'petrol',
  'blue',
  'orchid',
  'magenta',
  'mauve',
  'gray',
  'tan',
  'forest',
  'denim',
  'moss',
] as const;

export type GroupColorId = (typeof GROUP_COLOR_IDS)[number];

const GROUP_COLOR_SET: ReadonlySet<string> = new Set(GROUP_COLOR_IDS);

export function isGroupColorId(value: unknown): value is GroupColorId {
  return typeof value === 'string' && GROUP_COLOR_SET.has(value);
}

/** Retired stored ids are read as distinct colors from the current palette; no database migration is needed. */
const RETIRED_GROUP_COLORS: ReadonlyMap<string, GroupColorId> = new Map([
  ['rose', 'raspberry'],
  ['coral', 'rust'],
  ['indigo', 'purple'],
  ['teal', 'pine'],
]);

/** Returns the current palette id, converting retired stored ids, otherwise undefined. */
export function sanitizeGroupColor(value: unknown): GroupColorId | undefined {
  if (isGroupColorId(value)) return value;
  return typeof value === 'string' ? RETIRED_GROUP_COLORS.get(value) : undefined;
}

export interface GroupColorSource {
  id: string;
  color?: unknown;
}

/** Position-based fallback for existing groups without a stored color. */
export function paletteColorAt(index: number): GroupColorId {
  const size = LEGACY_GROUP_COLOR_ORDER.length;
  const safe = Number.isInteger(index) && index >= 0 ? index : 0;
  return LEGACY_GROUP_COLOR_ORDER[safe % size] ?? 'emerald';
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
      const free = LEGACY_GROUP_COLOR_ORDER.find((color) => !used.has(color));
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

/** Main picker palette, arranged from warm to cool colors and then neutrals. */
export const PRIMARY_GROUP_COLORS = [
  'red',
  'gold',
  'brown',
  'peach',
  'tan',
  'amber',
  'cream',
  'olive',
  'lime',
  'green',
  'forest',
  'emerald',
  'mint',
  'petrol',
  'cyan',
  'sky',
  'blue',
  'violet',
  'fuchsia',
  'orchid',
  'magenta',
  'mauve',
  'gray',
  'slate',
  'rust',
  'raspberry',
  'purple',
  'denim',
  'pine',
  'moss',
] as const satisfies readonly string[];

/** Assignment order for new groups, starting with the most visually distinct colors. */
export const DEFAULT_GROUP_COLOR_ORDER: readonly GroupColorId[] = [
  'amber',
  'blue',
  'magenta',
  'forest',
  'cyan',
  'orchid',
  'green',
  'cream',
  'brown',
  'violet',
  'slate',
  'gray',
  'gold',
  'lime',
  'petrol',
  'olive',
  'fuchsia',
  'mauve',
  'sky',
  'peach',
  'tan',
  'red',
  'emerald',
  'mint',
  'rust',
  'raspberry',
  'purple',
  'denim',
  'pine',
  'moss',
];

/** Color for a newly added group. Prefer unused palette colors. */
export function nextGroupColor(groups: readonly GroupColorSource[]): GroupColorId {
  const used = new Set(resolveGroupColors(groups).values());
  const free = DEFAULT_GROUP_COLOR_ORDER.find((color) => !used.has(color));
  if (free) return free;
  const index = groups.length;
  return DEFAULT_GROUP_COLOR_ORDER[index % DEFAULT_GROUP_COLOR_ORDER.length] ?? 'amber';
}

/** Assigns the new default colors to groups created together in a new tournament. */
export function withNewGroupColors<T extends GroupColorSource>(groups: readonly T[]): T[] {
  // Reserve explicit colors first so automatically assigned colors do not duplicate them.
  const assigned: GroupColorSource[] = groups.flatMap((group) => {
    const color = sanitizeGroupColor(group.color);
    return color ? [{ id: group.id, color }] : [];
  });
  return groups.map((group) => {
    if (isGroupColorId(group.color)) return group;
    const remapped = sanitizeGroupColor(group.color);
    if (remapped) return { ...group, color: remapped };
    const color = nextGroupColor(assigned);
    assigned.push({ id: group.id, color });
    return { ...group, color };
  });
}

export interface GroupColorUser {
  id: string;
  name: string;
  /** One-based position in the tournament's group list. */
  number: number;
}

/** Groups other than the current one that use each color, including inactive groups. */
export function otherGroupColorUsers(
  groups: readonly (GroupColorSource & { name: string })[],
  currentGroupId: string,
): Map<GroupColorId, GroupColorUser[]> {
  const resolved = resolveGroupColors(groups);
  const result = new Map<GroupColorId, GroupColorUser[]>();
  groups.forEach((group, index) => {
    if (group.id === currentGroupId) return;
    const color = resolved.get(group.id);
    if (!color) return;
    const users = result.get(color) ?? [];
    users.push({ id: group.id, name: group.name, number: index + 1 });
    result.set(color, users);
  });
  return result;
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
  cyan: { bg: '#22D3EE', fg: '#042027' },
  lime: { bg: '#D8F028', fg: '#051338' },
  fuchsia: { bg: '#E879F9', fg: '#2A0A30' },
  gold: { bg: '#FD7E14', fg: '#2A1200' },
  slate: { bg: '#CBD5E1', fg: '#0F172A' },
  red: { bg: '#FF6B6B', fg: '#2A0707' },
  brown: { bg: '#B58545', fg: '#051338' },
  peach: { bg: '#FFC9A3', fg: '#051338' },
  cream: { bg: '#FBF8CC', fg: '#051338' },
  olive: { bg: '#91A51D', fg: '#051338' },
  green: { bg: '#57D936', fg: '#051338' },
  mint: { bg: '#C0F5EE', fg: '#051338' },
  petrol: { bg: '#329EAE', fg: '#051338' },
  blue: { bg: '#4B86FF', fg: '#000000' },
  orchid: { bg: '#F8B0FE', fg: '#051338' },
  magenta: { bg: '#FF53A8', fg: '#051338' },
  mauve: { bg: '#C77F91', fg: '#051338' },
  gray: { bg: '#9FA3A8', fg: '#051338' },
  tan: { bg: '#CDB58C', fg: '#051338' },
  forest: { bg: '#2E9E59', fg: '#000000' },
  rust: { bg: '#923300', fg: '#FFFFFF' },
  raspberry: { bg: '#A80054', fg: '#FFFFFF' },
  purple: { bg: '#9F03EE', fg: '#FFFFFF' },
  denim: { bg: '#3C5087', fg: '#FFFFFF' },
  pine: { bg: '#0B6154', fg: '#FFFFFF' },
  moss: { bg: '#616415', fg: '#FFFFFF' },
};

export function groupColorStyle(color: GroupColorId): GroupColorStyle {
  return GROUP_COLOR_STYLES[color];
}
