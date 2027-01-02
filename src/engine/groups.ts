import { err, ok, type Result } from './errors.ts';
import { isNonEmptyName } from './ids.ts';
import { isPersonAllowedInGroup } from './gender.ts';
import type { Group, Player, TournamentState } from './types.ts';
import { GROUP_NAME_SEPARATOR, OPEN_GROUP_KEY } from './types.ts';
import { isGroupColorId, withGroupColors, type GroupColorId } from '../lib/groupColors.ts';

export function renameGroup(state: TournamentState, groupId: string, name: string): Result<TournamentState> {
  if (!isNonEmptyName(name)) {
    return err('INVALID_GROUP', 'group name must be a non-empty string');
  }
  const group = state.groups.find((item) => item.id === groupId);
  if (!group) {
    return err('INVALID_GROUP', `unknown group ${groupId}`);
  }
  return ok({
    ...state,
    groups: state.groups.map((item) => (item.id === groupId ? { ...item, name: name.trim() } : item)),
  });
}

/** Sets the color of a live group. Unknown groups or colors outside the palette leave the state unchanged. */
export function setGroupColor(state: TournamentState, groupId: string, color: GroupColorId): Result<TournamentState> {
  if (!isGroupColorId(color)) {
    return err('INVALID_GROUP', 'unknown group color');
  }
  if (!state.groups.some((group) => group.id === groupId)) {
    return err('INVALID_GROUP', 'unknown group ' + groupId);
  }
  return ok({
    ...state,
    groups: withGroupColors(state.groups).map((group) => (group.id === groupId ? { ...group, color } : group)),
  });
}

export function suggestedMergedName(groups: readonly Group[]): string {
  return groups.map((group) => group.name).join(GROUP_NAME_SEPARATOR);
}

export function mergeGroups(
  state: TournamentState,
  groupIds: readonly string[],
  customName?: string,
): Result<TournamentState> {
  const unique = [...new Set(groupIds)];
  if (unique.length < 2) {
    return err('GROUP_MERGE_INVALID', 'select at least two groups to merge');
  }

  const selected = unique.map((id) => state.groups.find((group) => group.id === id));
  if (selected.some((group) => group === undefined)) {
    return err('GROUP_MERGE_INVALID', 'merge references an unknown group');
  }
  const groups = selected as Group[];
  const target = groups[0];
  if (!target) {
    return err('GROUP_MERGE_INVALID', 'merge target is missing');
  }

  const mergedName =
    customName !== undefined && customName.trim().length > 0 ? customName.trim() : suggestedMergedName(groups);
  if (!isNonEmptyName(mergedName)) {
    return err('INVALID_GROUP', 'merged group name must be a non-empty string');
  }

  const selectedIds = new Set(groups.map((group) => group.id));
  const members = state.players.filter((player) => player.groupId !== null && selectedIds.has(player.groupId));
  const memberIds = new Set(members.map((player) => player.id));
  const firstIndex = state.players.findIndex((player) => memberIds.has(player.id));
  const before = firstIndex < 0 ? state.players.filter((player) => !memberIds.has(player.id)) : state.players.slice(0, firstIndex).filter((player) => !memberIds.has(player.id));
  const after = firstIndex < 0 ? [] : state.players.slice(firstIndex).filter((player) => !memberIds.has(player.id));
  const nextPlayers: Player[] = [
    ...before,
    ...members.map((player) => ({ ...player, groupId: target.id })),
    ...after,
  ];

  const all = groups.length === state.groups.length;
  // Merging into a remaining single-gender group must not move opposite-gender players into it.
  if (!all && (target.genderCategory === 'men' || target.genderCategory === 'women')) {
    const movedIn = members.filter((player) => player.groupId !== target.id);
    if (movedIn.some((player) => !isPersonAllowedInGroup(state.players, player.id, target.genderCategory))) {
      return err('GROUP_GENDER_MISMATCH', 'merged groups contain players whose gender is not allowed in ' + target.name);
    }
  }

  const nextPriorities = { ...state.courtPriorities };
  for (const group of groups) {
    if (group.id !== target.id) {
      delete nextPriorities[group.id];
    }
  }

  if (all) {
    const targetFinals = state.config.groupFinals?.[target.id];
    const nextConfig = state.config.groupFinals
      ? {
          ...state.config,
          finalsEnabled: targetFinals ? targetFinals.enabled : state.config.finalsEnabled,
          finalsMode: targetFinals ? targetFinals.mode : state.config.finalsMode,
          groupFinals: undefined,
        }
      : state.config;
    return ok({
      ...state,
      config: nextConfig,
      groups: [],
      players: nextPlayers.map((player) => ({ ...player, groupId: null })),
      courtPriorities: {},
      groupRounds: { [OPEN_GROUP_KEY]: Math.max(0, ...Object.values(state.groupRounds)) },
      waitingGroups: undefined,
      matches: state.matches.map((match) => ({ ...match, groupId: null })),
    });
  }

  const nextGroups = state.groups
    .filter((group) => !selectedIds.has(group.id) || group.id === target.id)
    .map((group) => (group.id === target.id ? { ...group, name: mergedName } : group));

  const mergedRound = Math.max(0, ...groups.map((group) => state.groupRounds[group.id] ?? 0));
  const nextRounds: Record<string, number> = {};
  for (const group of nextGroups) {
    nextRounds[group.id] = group.id === target.id ? mergedRound : (state.groupRounds[group.id] ?? 0);
  }

  const nextWaiting = (state.waitingGroups ?? []).filter((id) => !selectedIds.has(id));

  const nextConfig = state.config.groupFinals
    ? (() => {
        const cleaned: Record<string, { enabled: boolean; mode: NonNullable<TournamentState['config']['finalsMode']> }> = {};
        for (const group of nextGroups) {
          const entry = state.config.groupFinals?.[group.id];
          if (entry) {
            cleaned[group.id] = entry;
          }
        }
        return {
          ...state.config,
          finalsEnabled: Object.values(cleaned).some((item) => item.enabled),
          groupFinals: Object.keys(cleaned).length > 0 ? cleaned : undefined,
        };
      })()
    : state.config;

  return ok({
    ...state,
    config: nextConfig,
    groups: nextGroups,
    players: nextPlayers,
    courtPriorities: nextPriorities,
    groupRounds: nextRounds,
    ...(nextWaiting.length > 0 ? { waitingGroups: nextWaiting } : { waitingGroups: undefined }),
    matches: state.matches.map((match) =>
      match.groupId !== null && selectedIds.has(match.groupId) ? { ...match, groupId: target.id } : match,
    ),
  });
}
