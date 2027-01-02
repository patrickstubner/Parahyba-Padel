/**
 * Server-side allowlist of group color palette ids (mirrors src/lib/groupColors.ts).
 * Only these ids are stored in D1; anything else is treated as "no color".
 */
export const GROUP_COLOR_IDS = [
  'emerald',
  'sky',
  'violet',
  'amber',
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
] as const;

export type GroupColorId = (typeof GROUP_COLOR_IDS)[number];

const GROUP_COLOR_SET: ReadonlySet<string> = new Set(GROUP_COLOR_IDS);

/** Returns the palette id when valid, otherwise null. */
export function sanitizeStoredGroupColor(value: unknown): GroupColorId | null {
  return typeof value === 'string' && GROUP_COLOR_SET.has(value) ? (value as GroupColorId) : null;
}
