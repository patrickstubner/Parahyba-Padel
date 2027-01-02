import { COPY, LOCALES, type CopyBundle } from '../i18n.ts';
import type { GroupGenderCategory } from '../engine/types.ts';

export interface DisplayableGroup {
  name: string;
  genderCategory?: GroupGenderCategory;
}

type TaggedCategory = Exclude<GroupGenderCategory, 'all'>;

const ALIASES: Record<TaggedCategory, string[]> = {
  men: ['m', 'masc', 'masculino', 'hombres', 'homens', 'maenner'],
  women: ['f', 'w', 'fem', 'feminino', 'mulheres'],
  mixed: ['mix', 'mixed', 'misto', 'mista', 'gemischt'],
};

function labelOf(copy: CopyBundle, category: TaggedCategory): string {
  if (category === 'men') return copy.groupGenderMen;
  if (category === 'women') return copy.groupGenderWomen;
  return copy.groupGenderMixed;
}

/** Display-only group name. The stored name is never changed. */
export function formatGroupName(name: string, category: GroupGenderCategory | undefined, copy: CopyBundle): string {
  if (category !== 'men' && category !== 'women' && category !== 'mixed') return name;
  const base = name.trimEnd();
  if (!base) return name;
  const label = labelOf(copy, category);
  const trailing = /\(\s*([^()]*?)\s*\)$/.exec(base);
  if (trailing) {
    const tag = (trailing[1] ?? '').toLocaleLowerCase();
    const equivalent = [
      label.toLocaleLowerCase(),
      ...ALIASES[category],
      ...LOCALES.map((locale) => labelOf(COPY[locale], category).toLocaleLowerCase()),
    ];
    if (equivalent.includes(tag)) return name;
  }
  return `${base} (${label})`;
}

export function groupDisplayName(group: DisplayableGroup, copy: CopyBundle): string {
  return formatGroupName(group.name, group.genderCategory, copy);
}

export function groupDisplayNameById(
  groups: readonly (DisplayableGroup & { id: string })[],
  groupId: string | null | undefined,
  copy: CopyBundle,
): string | undefined {
  const group = groups.find((item) => item.id === groupId);
  return group ? groupDisplayName(group, copy) : undefined;
}

export function groupCategoryFromCheckboxes(women: boolean, men: boolean): GroupGenderCategory {
  if (women && men) return 'mixed';
  if (women) return 'women';
  if (men) return 'men';
  return 'all';
}
