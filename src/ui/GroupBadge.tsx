import { createContext, useContext, useId, useState } from 'react';
import { COPY, DEFAULT_LOCALE } from '../i18n.ts';
import { formatGroupName } from '../lib/groupDisplayName.ts';
import type { CopyBundle } from '../i18n.ts';
import type { GroupGenderCategory } from '../engine/types.ts';
import {
  PRIMARY_GROUP_COLORS,
  PREVIOUS_GROUP_COLORS,
  groupColorOf,
  otherGroupColorUsers,
  type GroupColorId,
  type GroupColorSource,
} from '../lib/groupColors.ts';

export type GroupColorNameKey =
  | 'groupColorEmerald'
  | 'groupColorSky'
  | 'groupColorAmber'
  | 'groupColorViolet'
  | 'groupColorRose'
  | 'groupColorCyan'
  | 'groupColorLime'
  | 'groupColorCoral'
  | 'groupColorIndigo'
  | 'groupColorTeal'
  | 'groupColorFuchsia'
  | 'groupColorGold'
  | 'groupColorSlate'
  | 'groupColorRed'
  | 'groupColorBrown'
  | 'groupColorPeach'
  | 'groupColorCream'
  | 'groupColorOlive'
  | 'groupColorGreen'
  | 'groupColorMint'
  | 'groupColorPetrol'
  | 'groupColorBlue'
  | 'groupColorOrchid'
  | 'groupColorMagenta'
  | 'groupColorMauve'
  | 'groupColorGray'
  | 'groupColorTan'
  | 'groupColorForest';

export const GROUP_COLOR_NAME_KEYS: Readonly<Record<GroupColorId, GroupColorNameKey>> = {
  emerald: 'groupColorEmerald',
  sky: 'groupColorSky',
  amber: 'groupColorAmber',
  violet: 'groupColorViolet',
  rose: 'groupColorRose',
  cyan: 'groupColorCyan',
  lime: 'groupColorLime',
  coral: 'groupColorCoral',
  indigo: 'groupColorIndigo',
  teal: 'groupColorTeal',
  fuchsia: 'groupColorFuchsia',
  gold: 'groupColorGold',
  slate: 'groupColorSlate',
  red: 'groupColorRed',
  brown: 'groupColorBrown',
  peach: 'groupColorPeach',
  cream: 'groupColorCream',
  olive: 'groupColorOlive',
  green: 'groupColorGreen',
  mint: 'groupColorMint',
  petrol: 'groupColorPetrol',
  blue: 'groupColorBlue',
  orchid: 'groupColorOrchid',
  magenta: 'groupColorMagenta',
  mauve: 'groupColorMauve',
  gray: 'groupColorGray',
  tan: 'groupColorTan',
  forest: 'groupColorForest',
};

export function groupColorName(copy: CopyBundle, color: GroupColorId): string {
  return copy[GROUP_COLOR_NAME_KEYS[color]];
}

export const GroupNameCopyContext = createContext<CopyBundle | null>(null);

interface GroupBadgeProps {
  /** Translation bundle of the rendering screen; falls back to the app language. */
  copy?: CopyBundle;
  name: string;
  color: GroupColorId | null;
  genderCategory?: GroupGenderCategory;
  className?: string;
  /** Optional data attribute name used by tests, e.g. "data-group-badge". */
  testId?: string;
}

/** Colored pill with the group name, used everywhere a group is shown. */
export function GroupBadge({ copy: ownCopy, name, color, genderCategory, className, testId }: GroupBadgeProps) {
  const classes = ['pp-group-badge', className].filter(Boolean).join(' ');
  const appCopy = useContext(GroupNameCopyContext);
  const copy = ownCopy ?? appCopy ?? COPY[DEFAULT_LOCALE];
  const displayName = formatGroupName(name, genderCategory, copy);
  return (
    <span className={classes} data-group-color={color ?? undefined} data-group-gender={genderCategory && genderCategory !== 'all' ? genderCategory : undefined} data-group-badge={testId ?? '1'} title={displayName}>
      <span>{displayName}</span>
    </span>
  );
}

interface GroupBadgeForProps {
  copy?: CopyBundle;
  groups: readonly (GroupColorSource & { name: string; genderCategory?: GroupGenderCategory })[];
  groupId: string | null | undefined;
  className?: string;
  testId?: string;
}

/** Badge for a group id, resolving the color from the tournament groups (deterministic fallback for older data). */
export function GroupBadgeFor({ copy, groups, groupId, className, testId }: GroupBadgeForProps) {
  if (!groupId) {
    return null;
  }
  const group = groups.find((item) => item.id === groupId);
  if (!group) {
    return null;
  }
  return <GroupBadge copy={copy} name={group.name} color={groupColorOf(groups, groupId)} genderCategory={group.genderCategory} className={className} testId={testId} />;
}

/** Small colored dot used inside filter pills and dropdown-free compact controls. */
export function GroupColorDot({ color }: { color: GroupColorId | null }) {
  if (!color) {
    return null;
  }
  return <span className="pp-group-dot" data-group-color={color} aria-hidden="true" />;
}

interface GroupColorPickerProps {
  copy: CopyBundle;
  groupId: string;
  groupName: string;
  color: GroupColorId;
  groups: readonly (GroupColorSource & { name: string; genderCategory?: GroupGenderCategory })[];
  onSelect: (color: GroupColorId) => void;
}

/** Compact color button that expands a radiogroup of palette swatches. */
export function GroupColorPicker({ copy, groupId, groupName, color, groups, onSelect }: GroupColorPickerProps) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const legendId = useId();
  const label = copy.groupColorFor.replace('{name}', groupName);
  const used = otherGroupColorUsers(groups, groupId);
  const colorUserName = (user: { id: string; name: string; number: number }): string =>
    user.name ? formatGroupName(user.name, groups.find((group) => group.id === user.id)?.genderCategory, copy) : String(user.number);
  const others = [...used.entries()]
    .flatMap(([usedColor, users]) => users.map((user) => ({ ...user, color: usedColor })))
    .sort((a, b) => a.number - b.number);

  function swatch(option: GroupColorId) {
    const users = used.get(option) ?? [];
    const selected = option === color;
    const names = users.map((user) => colorUserName(user)).join(', ');
    const usage = users.length > 0 ? copy.groupColorUsedBy.replace('{groups}', () => names) : '';
    const description = groupColorName(copy, option) + (usage ? ' – ' + usage : '');
    const first = users[0];
    return (
      <button
        key={option}
        type="button"
        role="radio"
        aria-checked={selected}
        aria-label={description}
        title={description}
        className={'pp-group-swatch' + (selected ? ' is-selected' : '') + (first ? ' is-used' : ' is-unused')}
        data-group-swatch={option}
        data-group-color={option}
        onClick={() => {
          onSelect(option);
          setOpen(false);
        }}
      >
        {first ? (
          <span className="pp-group-swatch-used" aria-hidden="true">
            {first.number}
            {users.length > 1 ? '+' + (users.length - 1) : ''}
          </span>
        ) : selected ? (
          <span className="pp-group-swatch-check" aria-hidden="true">✓</span>
        ) : null}
      </button>
    );
  }

  return (
    <span className="pp-group-color">
      <button
        type="button"
        className="pp-group-color-btn"
        data-group-color-btn={groupId}
        data-group-color={color}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={label + ': ' + groupColorName(copy, color)}
        title={label}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="pp-group-color-btn-swatch" data-group-color={color} aria-hidden="true" />
      </button>
      {open ? (
        <span
          id={panelId}
          className="pp-group-swatches"
          role="radiogroup"
          aria-label={label}
          aria-describedby={others.length > 0 ? legendId : undefined}
          data-group-swatches={groupId}
        >
          {others.length > 0 ? (
            <span id={legendId} className="pp-group-swatch-heading">{copy.groupColorUsedLegend}</span>
          ) : null}
          <span className="pp-group-swatch-grid">{PRIMARY_GROUP_COLORS.map(swatch)}</span>
          <span className="pp-group-swatch-heading pp-group-swatch-previous">{copy.groupColorPrevious}</span>
          <span className="pp-group-swatch-grid">{PREVIOUS_GROUP_COLORS.map(swatch)}</span>
          {others.length > 0 ? (
            <span className="pp-group-swatch-legend" data-group-color-legend="1">
              {others.map((user) => (
                <span key={user.id} className="pp-group-swatch-legend-item">
                  <span className="pp-group-swatch-legend-number" data-group-color={user.color} aria-hidden="true">{user.number}</span>
                  <span className="pp-group-swatch-legend-name">{colorUserName(user)}</span>
                </span>
              ))}
            </span>
          ) : null}
        </span>
      ) : null}
    </span>
  );
}
