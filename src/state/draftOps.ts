import { createTournament, generateAllGroupRounds, generateRound } from '../engine/index.ts';
import type { Result } from '../engine/errors.ts';
import type { GroupFinalsConfig, ScoreMode, ScoreUnit, TournamentInput, TournamentState } from '../engine/types.ts';
import { MAX_COURTS, MAX_TARGET, MIN_TARGET } from '../engine/types.ts';
import { livestreamHref } from '../lib/livestream.ts';
import { nextGroupId, nextPlayerId } from './ids.ts';
import { isGroupColorId, nextGroupColor, withGroupColors, type GroupColorId } from '../lib/groupColors.ts';
import type { SetupCourt, SetupDraft, SetupPlayer } from './templates.ts';
import { mexicanoAlgoToOption } from './templates.ts';

export function sanitizeName(value: string): string {
  return value.replace(/\s+/g, ' ').trim().slice(0, 80);
}

export function clampTarget(value: number): number {
  if (!Number.isInteger(value)) {
    return 6;
  }
  return Math.max(MIN_TARGET, Math.min(MAX_TARGET, value));
}

/**
 * Starting scoring defaults when the counting unit is chosen:
 * Games -> first to 3 games (win target), Points -> total of 21 points.
 * The sub-mode and the value stay freely editable afterwards.
 */
export function scoringDefaultsForUnit(unit: ScoreUnit): { scoreMode: ScoreMode; targetValue: number } {
  return unit === 'points' ? { scoreMode: 'total', targetValue: 21 } : { scoreMode: 'target', targetValue: 3 };
}

/** Parse the scoring target draft text; null when empty or outside MIN_TARGET..MAX_TARGET. */
export function parseTargetDraft(text: string): number | null {
  if (!/^\d{1,2}$/.test(text)) {
    return null;
  }
  const value = Number.parseInt(text, 10);
  return value >= MIN_TARGET && value <= MAX_TARGET ? value : null;
}

export function activeGroups(draft: SetupDraft) {
  return draft.groups.filter((group) => group.active);
}

export function assignDefaultGroups(draft: SetupDraft): SetupDraft {
  const active = activeGroups(draft);
  if (active.length === 0) {
    return {
      ...draft,
      grouped: false,
      players: draft.players.map((player) => ({ ...player, groupId: null })),
    };
  }
  const counts = new Map(active.map((group) => [group.id, 0]));
  const players = draft.players.map((player) => {
    if (player.groupId && counts.has(player.groupId)) {
      counts.set(player.groupId, (counts.get(player.groupId) ?? 0) + 1);
      return player;
    }
    let best = active[0]?.id ?? null;
    for (const group of active) {
      if ((counts.get(group.id) ?? 0) < (counts.get(best ?? '') ?? 0)) {
        best = group.id;
      }
    }
    if (best) {
      counts.set(best, (counts.get(best) ?? 0) + 1);
    }
    return { ...player, groupId: best };
  });
  return { ...draft, players };
}

export function addPlayerToDraft(draft: SetupDraft, name: string): SetupDraft {
  const clean = sanitizeName(name);
  if (!clean) {
    return draft;
  }
  const player: SetupPlayer = {
    id: nextPlayerId(draft.players.map((item) => item.id)),
    name: clean,
    groupId: null,
    mixedPool: draft.players.length % 2 === 0 ? 'A' : 'B',
  };
  return assignDefaultGroups({ ...draft, players: [...draft.players, player] });
}

export function removePlayerFromDraft(draft: SetupDraft, playerId: string): SetupDraft {
  return { ...draft, players: draft.players.filter((player) => player.id !== playerId) };
}

export function movePlayerInDraft(
  draft: SetupDraft,
  playerId: string,
  targetGroupId: string | null,
  targetIndex?: number,
): SetupDraft {
  const player = draft.players.find((item) => item.id === playerId);
  if (!player) {
    return draft;
  }
  const remaining = draft.players.filter((item) => item.id !== playerId);
  const grouped = activeGroups(draft).length > 0;
  const nextPlayer = { ...player, groupId: grouped ? targetGroupId : null };
  if (typeof targetIndex !== 'number') {
    return { ...draft, players: [...remaining, nextPlayer] };
  }
  const groupMembers = remaining.filter((item) => (grouped ? item.groupId === nextPlayer.groupId : true));
  const others = remaining.filter((item) => (grouped ? item.groupId !== nextPlayer.groupId : false));
  const insertAt = Math.max(0, Math.min(targetIndex, groupMembers.length));
  const nextMembers = [...groupMembers.slice(0, insertAt), nextPlayer, ...groupMembers.slice(insertAt)];
  return { ...draft, grouped, players: grouped ? [...others, ...nextMembers] : nextMembers };
}

export function reorderPlayer(draft: SetupDraft, playerId: string, direction: -1 | 1): SetupDraft {
  const player = draft.players.find((item) => item.id === playerId);
  if (!player) {
    return draft;
  }
  const grouped = activeGroups(draft).length > 0;
  const members = draft.players.filter((item) => (grouped ? item.groupId === player.groupId : true));
  const index = members.findIndex((item) => item.id === playerId);
  const swapWith = members[index + direction];
  if (index < 0 || !swapWith) {
    return draft;
  }
  return movePlayerInDraft(draft, playerId, player.groupId, index + direction);
}

/**
 * Moves one entry of an ordered list one position up (-1) or down (+1).
 * Returns a new array; out-of-range moves and unknown ids return a shallow copy unchanged.
 */
export function moveItemById<T extends { id: string }>(items: readonly T[], id: string, direction: -1 | 1): T[] {
  const index = items.findIndex((item) => item.id === id);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= items.length) {
    return [...items];
  }
  const next = [...items];
  const moved = next[index]!;
  next[index] = next[target]!;
  next[target] = moved;
  return next;
}

/** Moves a setup group one position up or down in the group list (display order everywhere). */
export function reorderGroup(draft: SetupDraft, groupId: string, direction: -1 | 1): SetupDraft {
  if (!draft.groups.some((group) => group.id === groupId)) {
    return draft;
  }
  return { ...draft, groups: moveItemById(draft.groups, groupId, direction) };
}

export function addGroupToDraft(draft: SetupDraft, name: string): SetupDraft {
  const clean = sanitizeName(name);
  if (!clean) {
    return draft;
  }
  const group = {
    id: nextGroupId(draft.groups.map((item) => item.id)),
    name: clean,
    active: true,
    finalsEnabled: false,
    finalsMode: 'final_only' as const,
    color: nextGroupColor(draft.groups),
  };
  return assignDefaultGroups({ ...draft, grouped: true, groups: [...draft.groups, group] });
}

/** Sets the color of a setup group. Unknown groups or colors outside the palette are ignored. */
export function setGroupColor(draft: SetupDraft, groupId: string, color: GroupColorId): SetupDraft {
  if (!isGroupColorId(color) || !draft.groups.some((group) => group.id === groupId)) {
    return draft;
  }
  return {
    ...draft,
    groups: withGroupColors(draft.groups).map((group) => (group.id === groupId ? { ...group, color } : group)),
  };
}

export function renameDraftGroup(draft: SetupDraft, groupId: string, name: string): SetupDraft {
  const clean = sanitizeName(name);
  if (!clean) {
    return draft;
  }
  return {
    ...draft,
    groups: draft.groups.map((group) => (group.id === groupId ? { ...group, name: clean } : group)),
  };
}

export function removeDraftGroup(draft: SetupDraft, groupId: string): SetupDraft {
  const groups = draft.groups.filter((group) => group.id !== groupId);
  const next = {
    ...draft,
    groups,
    grouped: groups.some((group) => group.active),
    players: draft.players.map((player) => (player.groupId === groupId ? { ...player, groupId: null } : player)),
  };
  return assignDefaultGroups(next);
}

export type GroupReassignment = Readonly<Record<string, string | null | undefined>>;

/**
 * Deactivates a setup group and moves the players that were in it to the chosen targets.
 * A target is kept only when it is another group that is still active; null, undefined,
 * the deactivated group itself, inactive or unknown groups leave the player without a group.
 * Players of the deactivated group without an entry are left without a group.
 * Other players are never touched. Does not auto-distribute unassigned players.
 */
export function deactivateGroupWithReassignment(
  draft: SetupDraft,
  groupId: string,
  assignments: GroupReassignment,
): SetupDraft {
  const group = draft.groups.find((item) => item.id === groupId);
  if (!group || !group.active) {
    return draft;
  }
  const groups = draft.groups.map((item) => (item.id === groupId ? { ...item, active: false } : item));
  const allowedTargets = new Set(groups.filter((item) => item.active).map((item) => item.id));
  const players = draft.players.map((player) => {
    if (player.groupId !== groupId) {
      return player;
    }
    const target = Object.hasOwn(assignments, player.id) ? assignments[player.id] : null;
    const valid = typeof target === 'string' && target !== groupId && allowedTargets.has(target);
    return { ...player, groupId: valid ? target : null };
  });
  return {
    ...draft,
    groups,
    grouped: groups.some((item) => item.active) ? draft.grouped : false,
    players,
  };
}

export function setCourtCount(draft: SetupDraft, count: number): SetupDraft {
  const nextCount = Math.max(1, Math.min(MAX_COURTS, count));
  const courts: SetupCourt[] = Array.from({ length: nextCount }, (_, index) => {
    const existing = draft.courts[index];
    return (
      existing ?? {
        number: index + 1,
        name: `Quadra ${index + 1}`,
        livestreamUrl: '',
        priority: index + 1,
      }
    );
  }).map((court, index) => ({ ...court, number: index + 1, priority: court.priority || index + 1 }));
  return { ...draft, courts };
}

export function livestreamsFromDraft(draft: SetupDraft): Record<string, string> {
  const livestreams: Record<string, string> = {};
  for (const court of draft.courts) {
    const href = livestreamHref(court.livestreamUrl);
    if (href) {
      livestreams[String(court.number)] = href;
    }
  }
  return livestreams;
}

export function draftHasInvalidLivestream(draft: SetupDraft): boolean {
  return draft.courts.some((court) => court.livestreamUrl.trim().length > 0 && livestreamHref(court.livestreamUrl) === null);
}

export function toTournamentInput(draft: SetupDraft): TournamentInput {
  const groupedList = activeGroups(draft);
  const grouped = groupedList.length > 0;
  const mixedPools: Record<string, 'A' | 'B'> = {};
  for (const player of draft.players) {
    mixedPools[player.id] = player.mixedPool;
  }
  const groupFinals: Record<string, GroupFinalsConfig> | undefined =
    grouped && draft.format === 'americano'
      ? Object.fromEntries(
          groupedList.map((group) => [
            group.id,
            {
              enabled: typeof group.finalsEnabled === 'boolean' ? group.finalsEnabled : draft.finalsEnabled,
              mode: group.finalsMode ?? draft.finalsMode,
            },
          ]),
        )
      : undefined;
  return {
    format: draft.format,
    americanoVariant: draft.americanoVariant,
    finalsEnabled:
      draft.format === 'americano' &&
      (groupFinals ? Object.values(groupFinals).some((entry) => entry.enabled) : draft.finalsEnabled),
    finalsMode: draft.finalsMode,
    ...(groupFinals ? { groupFinals } : {}),
    mexicanoOption: draft.useElo ? 'elo' : mexicanoAlgoToOption(draft.mexicanoAlgo),
    scoreUnit: draft.scoreUnit,
    scoreMode: draft.scoreMode,
    targetValue: draft.targetValue,
    maxRounds: (() => {
      const n = Number.parseInt(draft.maxRounds, 10);
      return Number.isFinite(n) && n > 0 ? n : null;
    })(),
    groups: grouped
        ? withGroupColors(groupedList).map((group) => ({
            id: group.id,
            name: group.name,
            ...(group.color ? { color: group.color } : {}),
          }))
        : [],
    players: draft.players.map((player) => ({
      id: player.id,
      name: player.name,
      groupId: grouped ? player.groupId : null,
    })),
    courts: draft.courts.map((court) => ({
      number: court.number,
      name: sanitizeName(court.name) || `Quadra ${court.number}`,
      closed: false,
      priority: court.priority,
    })),
    courtPriorities: grouped ? draft.courtPriorities : {},
    mixedPools: draft.format === 'americano' && draft.americanoVariant === 'mixed' ? mixedPools : undefined,
  };
}

export function startTournamentFromDraft(draft: SetupDraft): Result<TournamentState> {
  const created = createTournament(toTournamentInput(assignDefaultGroups(draft)));
  if (!created.ok) {
    return created;
  }
  if (created.value.groups.length > 0) {
    const generated = generateAllGroupRounds(created.value);
    return generated.ok ? { ok: true, value: generated.value.state } : generated;
  }
  const generated = generateRound(created.value);
  return generated.ok ? { ok: true, value: generated.value.state } : generated;
}
