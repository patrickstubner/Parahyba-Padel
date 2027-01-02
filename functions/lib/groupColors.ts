/**
 * Server-side allowlist of group color palette ids (mirrors src/lib/groupColors.ts).
 * Only these ids are stored in D1; retired ids are converted to current ones.
 * Anything else is treated as "no color".
 */
export const GROUP_COLOR_IDS = [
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

const RETIRED_GROUP_COLORS: ReadonlyMap<string, GroupColorId> = new Map([
  ['rose', 'raspberry'],
  ['coral', 'rust'],
  ['indigo', 'purple'],
  ['teal', 'pine'],
]);

/** Returns the current palette id, converting retired ids on read or publish, otherwise null. */
export function sanitizeStoredGroupColor(value: unknown): GroupColorId | null {
  if (typeof value !== 'string') return null;
  if (GROUP_COLOR_SET.has(value)) return value as GroupColorId;
  return RETIRED_GROUP_COLORS.get(value) ?? null;
}
