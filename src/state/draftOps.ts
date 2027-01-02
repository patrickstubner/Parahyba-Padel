import { createTournament, generateAllGroupRounds, generateRound } from '../engine/index.ts';
import { gendersByPerson, pairMixedPlayers } from '../engine/gender.ts';
import { genderOfPerson, inferGroupGenderCategoryFromName, isGroupGenderCategory, isPersonAllowedInGroup, isPlayerGender, linkedPersonRoot, personOf, sanitizeGroupGenderCategory } from '../engine/index.ts';
import type { Result } from '../engine/errors.ts';
import type { GroupFinalsConfig, GroupGenderCategory, PlayerGender, ScoreMode, ScoreUnit, TournamentInput, TournamentState } from '../engine/types.ts';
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
    // Never fall back to an opposite-gender group: without an allowed group the player stays unassigned.
    const candidates = active.filter((group) => isPersonAllowedInGroup(draft.players, player.id, group.genderCategory));
    let best = candidates[0]?.id ?? null;
    for (const group of candidates) {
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


/**
 * Group ids (active groups only) in which the person behind `playerId` has a setup entry.
 * Linked per-group entries share the root id (`<root>__mg<n>`).
 */
export function personGroupIds(draft: SetupDraft, playerId: string): string[] {
  const person = personOf(playerId);
  const active = new Set(activeGroups(draft).map((group) => group.id));
  const result: string[] = [];
  for (const player of draft.players) {
    if (personOf(player.id) !== person || !player.groupId || !active.has(player.groupId)) {
      continue;
    }
    if (!result.includes(player.groupId)) {
      result.push(player.groupId);
    }
  }
  return result;
}

export type ApplyPlayerGroupsResult =
  | { ok: true; draft: SetupDraft }
  | { ok: false; reason: 'none_selected' | 'limit' | 'unknown_player' | 'gender_mismatch' };

function nextLinkedId(root: string, existing: readonly string[]): string {
  const used = new Set(existing);
  let n = 1;
  while (used.has(`${root}__mg${n}`)) {
    n += 1;
  }
  return `${root}__mg${n}`;
}

/**
 * Sets the groups of the person behind `playerId` to exactly `groupIds`.
 * Existing entries in groups that stay selected are kept (same id and position).
 * Newly selected groups get a linked entry with the same name, appended to that group.
 * Entries in deselected groups are removed. At least one group must stay selected.
 * `maxPlayers` limits the total number of entries (copies count as entries).
 */
export function applyPlayerGroups(
  draft: SetupDraft,
  playerId: string,
  groupIds: readonly string[],
  maxPlayers: number | null = null,
): ApplyPlayerGroupsResult {
  const source = draft.players.find((player) => player.id === playerId);
  if (!source) {
    return { ok: false, reason: 'unknown_player' };
  }
  const active = activeGroups(draft);
  const wanted = active.filter((group) => groupIds.includes(group.id)).map((group) => group.id);
  if (wanted.length === 0) {
    return { ok: false, reason: 'none_selected' };
  }
  const person = personOf(playerId);
  const entries = draft.players.filter((player) => personOf(player.id) === person);
  const keptGroups = new Set<string>();
  const removeIds = new Set<string>();
  for (const groupId of wanted) {
    const existingEntry = entries.find((entry) => entry.groupId === groupId);
    const targetGroup = active.find((group) => group.id === groupId);
    if (existingEntry && targetGroup && !isPersonAllowedInGroup(draft.players, existingEntry.id, targetGroup.genderCategory)) {
      return { ok: false, reason: 'gender_mismatch' };
    }
  }
  for (const entry of entries) {
    if (entry.groupId && wanted.includes(entry.groupId) && !keptGroups.has(entry.groupId)) {
      keptGroups.add(entry.groupId);
    } else {
      removeIds.add(entry.id);
    }
  }
  const additions = wanted.filter((groupId) => !keptGroups.has(groupId));
  for (const groupId of additions) {
    const targetGroup = active.find((group) => group.id === groupId);
    if (targetGroup && !isPersonAllowedInGroup(draft.players, source.id, targetGroup.genderCategory)) {
      return { ok: false, reason: 'gender_mismatch' };
    }
  }
  const total = draft.players.length - removeIds.size + additions.length;
  if (maxPlayers !== null && additions.length > 0 && total > maxPlayers && total > draft.players.length) {
    return { ok: false, reason: 'limit' };
  }
  let players = draft.players.filter((player) => !removeIds.has(player.id));
  const root = linkedPersonRoot(person);
  for (const groupId of additions) {
    // Reuse the root id when no record holds it any more, otherwise create a linked id.
    const ids = players.map((player) => player.id);
    const id = players.some((player) => player.id === root) ? nextLinkedId(root, ids) : root;
    const template = entries.find((entry) => !removeIds.has(entry.id)) ?? source;
    players = [
      ...players,
      {
        id,
        name: template.name,
        groupId,
        mixedPool: template.gender === 'male' ? 'A' : template.gender === 'female' ? 'B' : players.length % 2 === 0 ? 'A' : 'B',
        ...(genderOfPerson(draft.players, template.id) ? { gender: genderOfPerson(draft.players, template.id) } : {}),
      },
    ];
  }
  return { ok: true, draft: { ...draft, players } };
}

/**
 * Drops extra entries when the same person ended up twice in one group (for example after
 * a group was removed or deactivated and its players were reassigned). The first entry stays.
 */
export function dropDuplicatePersonEntries(draft: SetupDraft): SetupDraft {
  const seen = new Set<string>();
  const players = draft.players.filter((player) => {
    const key = `${personOf(player.id)}|${player.groupId ?? ''}`;
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
  return players.length === draft.players.length ? draft : { ...draft, players };
}

export function removePlayerFromDraft(draft: SetupDraft, playerId: string): SetupDraft {
  return { ...draft, players: draft.players.filter((player) => player.id !== playerId) };
}

/** True when moving `playerId` into `targetGroupId` is permitted by the group's gender category. */
export function canMovePlayerToGroup(draft: SetupDraft, playerId: string, targetGroupId: string | null): boolean {
  if (!targetGroupId) return true;
  const player = draft.players.find((item) => item.id === playerId);
  if (!player) return false;
  const targetGroup = draft.groups.find((group) => group.id === targetGroupId);
  if (!targetGroup) return false;
  return isPersonAllowedInGroup(draft.players, player.id, targetGroup.genderCategory);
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
  if (grouped && targetGroupId !== null && targetGroupId !== player.groupId) {
    if (!canMovePlayerToGroup(draft, playerId, targetGroupId)) {
      return draft;
    }
    if (remaining.some((item) => item.groupId === targetGroupId && personOf(item.id) === personOf(player.id))) {
      // The same person already has an entry in the target group.
      return draft;
    }
  }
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

/** True when the setup draft uses fixed two-player teams (Team Americano or Team Mexicano). */
export function isFixedTeamDraft(draft: Pick<SetupDraft, 'format' | 'americanoVariant' | 'mexicanoAlgo' | 'useElo'>): boolean {
  if (draft.format === 'americano') {
    return draft.americanoVariant === 'team';
  }
  return draft.mexicanoAlgo === 'team' && !draft.useElo;
}

function scopeIndicesForGroup(draft: SetupDraft, groupId: string | null): number[] {
  const grouped = activeGroups(draft).length > 0;
  const indices: number[] = [];
  for (let i = 0; i < draft.players.length; i += 1) {
    const player = draft.players[i]!;
    if (!grouped || player.groupId === groupId) {
      indices.push(i);
    }
  }
  return indices;
}

function teamPairSignature(players: readonly SetupPlayer[]): string {
  const pairs: string[] = [];
  for (let i = 0; i + 1 < players.length; i += 2) {
    const a = players[i]!.id;
    const b = players[i + 1]!.id;
    pairs.push(a < b ? `${a}:${b}` : `${b}:${a}`);
  }
  if (players.length % 2 === 1) {
    pairs.push(`_${players[players.length - 1]!.id}`);
  }
  return pairs.sort().join('|');
}

/** True for an active setup group whose category is Mixed. */
export function isMixedDraftGroup(draft: Pick<SetupDraft, 'groups'>, groupId: string | null | undefined): boolean {
  return Boolean(groupId) && draft.groups.some((group) => group.active && group.id === groupId && group.genderCategory === 'mixed');
}

/** Mixed groups use the gender of the real person, including linked multi-group entries, as creation does. */
export function draftGroupMembersWithGender(draft: SetupDraft, groupId: string | null): SetupPlayer[] {
  const members = draft.players.filter((player) => (activeGroups(draft).length > 0 ? player.groupId === groupId : true));
  if (!isMixedDraftGroup(draft, groupId)) return members;
  const genders = gendersByPerson(draft.players);
  return members.map((player) => {
    if (player.gender) return player;
    const known = [...(genders.get(personOf(player.id)) ?? [])];
    return known.length === 1 && known[0] ? { ...player, gender: known[0] } : player;
  });
}

function mixedSetupPairs(players: readonly SetupPlayer[]): { pairs: Array<[SetupPlayer, SetupPlayer]>; unpaired: SetupPlayer[] } {
  return pairMixedPlayers(players, (player) =>
    player.gender === 'male' ? 'A' : player.gender === 'female' ? 'B' : undefined,
  );
}

/** Fixed teams exactly as the engine will form them for this setup group. */
export function draftFixedPairing(
  draft: SetupDraft,
  groupId: string | null,
): { pairs: Array<[SetupPlayer, SetupPlayer]>; unpaired: SetupPlayer[] } {
  const players = draftGroupMembersWithGender(draft, groupId);
  if (isMixedDraftGroup(draft, groupId)) {
    const result = mixedSetupPairs(players);
    const original = new Map(draft.players.map((player) => [player.id, player]));
    const restore = (player: SetupPlayer): SetupPlayer => original.get(player.id) ?? player;
    return {
      pairs: result.pairs.map(([a, b]) => [restore(a), restore(b)]),
      unpaired: result.unpaired.map(restore),
    };
  }
  const pairs: Array<[SetupPlayer, SetupPlayer]> = [];
  for (let i = 0; i + 1 < players.length; i += 2) {
    pairs.push([players[i]!, players[i + 1]!]);
  }
  return { pairs, unpaired: players.length % 2 === 1 ? [players[players.length - 1]!] : [] };
}

function writeGroupPlayers(draft: SetupDraft, groupId: string | null, players: readonly SetupPlayer[]): SetupDraft {
  const indices = scopeIndicesForGroup(draft, groupId);
  const nextPlayers = [...draft.players];
  indices.forEach((idx, i) => {
    nextPlayers[idx] = players[i]!;
  });
  return { ...draft, players: nextPlayers };
}

/** True when a manual edit in a Mixed group would pair two players who are not one man and one woman. */
export function isInvalidMixedManualPair(draft: SetupDraft, playerIdA: string, playerIdB: string): boolean {
  const a = draft.players.find((player) => player.id === playerIdA);
  const b = draft.players.find((player) => player.id === playerIdB);
  if (!a || !b || a.id === b.id || a.groupId !== b.groupId || !isMixedDraftGroup(draft, a.groupId)) {
    return false;
  }
  const ga = genderOfPerson(draft.players, a.id);
  const gb = genderOfPerson(draft.players, b.id);
  return !((ga === 'male' && gb === 'female') || (ga === 'female' && gb === 'male'));
}

function pairMixedDraftManually(draft: SetupDraft, a: SetupPlayer, b: SetupPlayer): SetupDraft {
  if (isInvalidMixedManualPair(draft, a.id, b.id)) return draft;
  const { pairs, unpaired } = draftFixedPairing(draft, a.groupId);
  const indexA = pairs.findIndex((pair) => pair.some((player) => player.id === a.id));
  const indexB = pairs.findIndex((pair) => pair.some((player) => player.id === b.id));
  if (indexA >= 0 && indexA === indexB) return draft;

  const nextPairs = pairs.map((pair): [SetupPlayer, SetupPlayer] => [pair[0], pair[1]]);
  let nextUnpaired = [...unpaired];
  if (indexA >= 0 && indexB >= 0) {
    // A and B become partners; their former partners form the other team.
    const formerA = nextPairs[indexA]!.find((player) => player.id !== a.id)!;
    const formerB = nextPairs[indexB]!.find((player) => player.id !== b.id)!;
    nextPairs[indexA] = [a, b];
    nextPairs[indexB] = [formerA, formerB];
  } else if (indexA >= 0 || indexB >= 0) {
    const paired = indexA >= 0 ? a : b;
    const reserve = indexA >= 0 ? b : a;
    const index = indexA >= 0 ? indexA : indexB;
    const former = nextPairs[index]!.find((player) => player.id !== paired.id)!;
    nextPairs[index] = [paired, reserve];
    nextUnpaired = nextUnpaired.map((player) => (player.id === reserve.id ? former : player));
  } else {
    nextPairs.push([a, b]);
    nextUnpaired = nextUnpaired.filter((player) => player.id !== a.id && player.id !== b.id);
  }
  return writeGroupPlayers(draft, a.groupId, [...nextPairs.flat(), ...nextUnpaired]);
}

/**
 * Pairs two players in the same group (or ungrouped list) as fixed partners via one symmetric swap
 * in player list order. Works for both even and odd player counts; no-op if already partners or
 * in different groups.
 */
export function pairOrSwapTeamPlayers(draft: SetupDraft, playerIdA: string, playerIdB: string): SetupDraft {
  if (playerIdA === playerIdB) {
    return draft;
  }
  const playerA = draft.players.find((item) => item.id === playerIdA);
  const playerB = draft.players.find((item) => item.id === playerIdB);
  if (!playerA || !playerB) {
    return draft;
  }
  const grouped = activeGroups(draft).length > 0;
  if (grouped && playerA.groupId !== playerB.groupId) {
    return draft;
  }
  if (grouped && isMixedDraftGroup(draft, playerA.groupId)) {
    return pairMixedDraftManually(draft, playerA, playerB);
  }
  const indices = scopeIndicesForGroup(draft, grouped ? playerA.groupId : null);
  const posA = indices.findIndex((idx) => draft.players[idx]?.id === playerIdA);
  const posB = indices.findIndex((idx) => draft.players[idx]?.id === playerIdB);
  if (posA < 0 || posB < 0 || Math.floor(posA / 2) === Math.floor(posB / 2)) {
    return draft;
  }
  const partnerPosA = posA % 2 === 0 ? posA + 1 : posA - 1;
  let swapIdx1: number;
  let swapIdx2: number;
  if (partnerPosA < indices.length) {
    swapIdx1 = indices[partnerPosA]!;
    swapIdx2 = indices[posB]!;
  } else {
    const partnerPosB = posB % 2 === 0 ? posB + 1 : posB - 1;
    swapIdx1 = indices[partnerPosB]!;
    swapIdx2 = indices[posA]!;
  }
  const nextPlayers = [...draft.players];
  const temp = nextPlayers[swapIdx1]!;
  nextPlayers[swapIdx1] = nextPlayers[swapIdx2]!;
  nextPlayers[swapIdx2] = temp;
  return { ...draft, players: nextPlayers };
}

/**
 * Randomly shuffles players within a group (or the full list when ungrouped) to form new fixed pairs.
 * Leaves players in other groups completely untouched.
 */
export function shuffleTeamPairs(draft: SetupDraft, groupId: string | null, rng?: () => number): SetupDraft {
  if (isMixedDraftGroup(draft, groupId)) {
    const indices = scopeIndicesForGroup(draft, groupId);
    if (indices.length < 3) return draft;
    const random = rng ?? Math.random;
    const shuffleCopy = <T,>(items: readonly T[]): T[] => {
      const result = [...items];
      for (let i = result.length - 1; i > 0; i -= 1) {
        const j = Math.min(i, Math.max(0, Math.floor(random() * (i + 1))));
        const tmp = result[i]!;
        result[i] = result[j]!;
        result[j] = tmp;
      }
      return result;
    };
    const members = draftGroupMembersWithGender(draft, groupId);
    const original = new Map(draft.players.map((player) => [player.id, player]));
    const men = members.filter((player) => player.gender === 'male');
    const women = members.filter((player) => player.gender === 'female');
    const unknown = members.filter((player) => player.gender !== 'male' && player.gender !== 'female');
    const signature = (pairs: ReadonlyArray<readonly SetupPlayer[]>): string =>
      pairs.map((pair) => pair.map((player) => player.id).sort().join(':')).sort().join('|');
    const before = signature(draftFixedPairing(draft, groupId).pairs);
    const attempts = rng === undefined && indices.length >= 4 ? 4 : 1;
    let ordered: SetupPlayer[] = [];
    for (let attempt = 0; attempt < attempts; attempt += 1) {
      const shuffledMen = shuffleCopy(men);
      const shuffledWomen = shuffleCopy(women);
      const count = Math.min(shuffledMen.length, shuffledWomen.length);
      const pairs: Array<[SetupPlayer, SetupPlayer]> = [];
      for (let i = 0; i < count; i += 1) {
        const man = shuffledMen[i]!;
        const woman = shuffledWomen[i]!;
        pairs.push(random() < 0.5 ? [man, woman] : [woman, man]);
      }
      ordered = [
        ...pairs.flat(),
        ...shuffledMen.slice(count),
        ...shuffledWomen.slice(count),
        ...unknown,
      ].map((player) => original.get(player.id)!);
      if (signature(pairs) !== before) break;
    }
    return writeGroupPlayers(draft, groupId, ordered);
  }
  const indices = scopeIndicesForGroup(draft, groupId);
  if (indices.length < 3) {
    return draft;
  }
  const original = indices.map((idx) => draft.players[idx]!);
  const beforeSig = teamPairSignature(original);
  const random = rng ?? Math.random;
  const maxAttempts = rng === undefined && indices.length >= 4 ? 4 : 1;
  let shuffled = [...original];
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    shuffled = [...original];
    for (let i = shuffled.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      const tmp = shuffled[i]!;
      shuffled[i] = shuffled[j]!;
      shuffled[j] = tmp;
    }
    if (teamPairSignature(shuffled) !== beforeSig) {
      break;
    }
  }
  const nextPlayers = [...draft.players];
  for (let i = 0; i < indices.length; i += 1) {
    nextPlayers[indices[i]!] = shuffled[i]!;
  }
  return { ...draft, players: nextPlayers };
}

/**
 * Restores players within a group (or ungrouped list) to a previously captured ID order.
 * Players added after the snapshot stay at the end in their current relative order.
 */
export function restoreTeamOrder(draft: SetupDraft, savedIds: readonly string[], groupId: string | null): SetupDraft {
  const indices = scopeIndicesForGroup(draft, groupId);
  if (indices.length < 2) {
    return draft;
  }
  const rank = new Map(savedIds.map((id, index) => [id, index]));
  const members = indices.map((idx, pos) => ({ player: draft.players[idx]!, pos }));
  const sorted = [...members].sort((a, b) => {
    const rankA = rank.get(a.player.id);
    const rankB = rank.get(b.player.id);
    if (rankA !== undefined && rankB !== undefined) {
      return rankA - rankB;
    }
    if (rankA !== undefined) return -1;
    if (rankB !== undefined) return 1;
    return a.pos - b.pos;
  });
  const unchanged = sorted.every((entry, idx) => entry.player.id === draft.players[indices[idx]!]?.id);
  if (unchanged) {
    return draft;
  }
  const nextPlayers = [...draft.players];
  for (let i = 0; i < indices.length; i += 1) {
    nextPlayers[indices[i]!] = sorted[i]!.player;
  }
  return { ...draft, players: nextPlayers };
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
  const inferredCategory = inferGroupGenderCategoryFromName(clean);
  const group = {
    id: nextGroupId(draft.groups.map((item) => item.id)),
    name: clean,
    active: true,
    finalsEnabled: false,
    finalsMode: 'final_only' as const,
    color: nextGroupColor(draft.groups),
    ...(inferredCategory !== 'all' ? { genderCategory: inferredCategory } : {}),
  };
  return assignDefaultGroups({ ...draft, grouped: true, groups: [...withGroupColors(draft.groups), group] });
}

/** Sets the gender category of a setup group. */
export function setGroupGenderCategory(
  draft: SetupDraft,
  groupId: string,
  category: GroupGenderCategory,
): SetupDraft {
  if (!isGroupGenderCategory(category) || !draft.groups.some((group) => group.id === groupId)) {
    return draft;
  }
  return {
    ...draft,
    groups: draft.groups.map((group) => {
      if (group.id !== groupId) return group;
      if (category === 'all') {
        const rest = { ...group };
        delete rest.genderCategory;
        return rest;
      }
      return { ...group, genderCategory: category };
    }),
  };
}

/** Sets or clears a player's gender across all linked multi-group entries of the same person. */
export function setPlayerGender(
  draft: SetupDraft,
  playerId: string,
  gender: PlayerGender | undefined,
): SetupDraft {
  if (gender !== undefined && !isPlayerGender(gender)) {
    return draft;
  }
  const source = draft.players.find((player) => player.id === playerId);
  if (!source) {
    return draft;
  }
  const person = personOf(playerId);
  return {
    ...draft,
    players: draft.players.map((player) => {
      if (personOf(player.id) !== person) return player;
      if (!gender) {
        const rest = { ...player };
        delete rest.gender;
        return rest;
      }
      return {
        ...player,
        gender,
        mixedPool: gender === 'male' ? 'A' : 'B',
      };
    }),
  };
}

/** True when at least one active group uses a gendered category (men, women, or mixed). */
export function hasGenderedGroups(draft: Pick<SetupDraft, 'groups'>): boolean {
  return draft.groups.some((group) => group.active && sanitizeGroupGenderCategory(group.genderCategory) !== 'all');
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
  return dropDuplicatePersonEntries(assignDefaultGroups(next));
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
    const targetGroup = groups.find((item) => item.id === target);
    const valid =
      typeof target === 'string' &&
      target !== groupId &&
      allowedTargets.has(target) &&
      isPersonAllowedInGroup(draft.players, player.id, targetGroup?.genderCategory);
    return { ...player, groupId: valid ? target : null };
  });
  return dropDuplicatePersonEntries({
    ...draft,
    groups,
    grouped: groups.some((item) => item.active) ? draft.grouped : false,
    players,
  });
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
        ? withGroupColors(groupedList).map((group) => {
            const category = sanitizeGroupGenderCategory(group.genderCategory);
            return {
              id: group.id,
              name: group.name,
              ...(group.color ? { color: group.color } : {}),
              ...(category !== 'all' ? { genderCategory: category } : {}),
            };
          })
        : [],
    players: draft.players.map((player) => ({
      id: player.id,
      name: player.name,
      groupId: grouped ? player.groupId : null,
      ...(player.gender ? { gender: player.gender } : {}),
    })),
    courts: draft.courts.map((court) => ({
      number: court.number,
      name: sanitizeName(court.name) || `Quadra ${court.number}`,
      closed: false,
      priority: court.priority,
    })),
    courtPriorities: grouped ? draft.courtPriorities : {},
    mixedPools: (draft.format === 'americano' && draft.americanoVariant === 'mixed') || groupedList.some((g) => g.genderCategory === 'mixed') ? mixedPools : undefined,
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
