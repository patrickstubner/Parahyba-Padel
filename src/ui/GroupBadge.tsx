import { useId, useState } from 'react';
import type { CopyBundle } from '../i18n.ts';
import { GROUP_COLOR_IDS, groupColorOf, type GroupColorId, type GroupColorSource } from '../lib/groupColors.ts';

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
  | 'groupColorRed';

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
};

export function groupColorName(copy: CopyBundle, color: GroupColorId): string {
  return copy[GROUP_COLOR_NAME_KEYS[color]];
}

interface GroupBadgeProps {
  name: string;
  color: GroupColorId | null;
  className?: string;
  /** Optional data attribute name used by tests, e.g. "data-group-badge". */
  testId?: string;
}

/** Colored pill with the group name, used everywhere a group is shown. */
export function GroupBadge({ name, color, className, testId }: GroupBadgeProps) {
  const classes = ['pp-group-badge', className].filter(Boolean).join(' ');
  return (
    <span className={classes} data-group-color={color ?? undefined} data-group-badge={testId ?? '1'} title={name}>
      {name}
    </span>
  );
}

interface GroupBadgeForProps {
  groups: readonly (GroupColorSource & { name: string })[];
  groupId: string | null | undefined;
  className?: string;
  testId?: string;
}

/** Badge for a group id, resolving the color from the tournament groups (deterministic fallback for older data). */
export function GroupBadgeFor({ groups, groupId, className, testId }: GroupBadgeForProps) {
  if (!groupId) {
    return null;
  }
  const group = groups.find((item) => item.id === groupId);
  if (!group) {
    return null;
  }
  return <GroupBadge name={group.name} color={groupColorOf(groups, groupId)} className={className} testId={testId} />;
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
  onSelect: (color: GroupColorId) => void;
}

/** Compact color button that expands a radiogroup of the 14 palette swatches. */
export function GroupColorPicker({ copy, groupId, groupName, color, onSelect }: GroupColorPickerProps) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const label = copy.groupColorFor.replace('{name}', groupName);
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
        <span id={panelId} className="pp-group-swatches" role="radiogroup" aria-label={label} data-group-swatches={groupId}>
          {GROUP_COLOR_IDS.map((option) => (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={option === color}
              aria-label={groupColorName(copy, option)}
              title={groupColorName(copy, option)}
              className={option === color ? 'pp-group-swatch is-selected' : 'pp-group-swatch'}
              data-group-swatch={option}
              data-group-color={option}
              onClick={() => {
                onSelect(option);
                setOpen(false);
              }}
            />
          ))}
        </span>
      ) : null}
    </span>
  );
}
