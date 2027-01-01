import { personOf } from './substitutePlayer.ts';
import { isSettledMatch, isVoidedMatch } from './scoring.ts';
import type { Match, TournamentState } from './types.ts';

/**
 * Linked per-group entries of the same real person.
 *
 * A player record belongs to exactly one group (`players.group_id`). When the organizer
 * assigns one person to several setup groups, each additional group gets its own player
 * record whose id is `<rootId>__mg<n>`. The root id identifies the person, so the link
 * survives reloads and server sync without a schema change, and renames keep working.
 */
const LINK_SUFFIX = /__mg\d+$/;

/** Root record id that identifies the person behind a (possibly linked) player record. */
export function linkedPersonRoot(recordId: string): string {
  const stripped = recordId.replace(LINK_SUFFIX, '');
  return stripped.length > 0 ? stripped : recordId;
}

/** Real person behind a player record, following substitution aliases and multi-group links. */
export function linkedPersonOf(playerId: string): string {
  return personOf(playerId);
}

/** True when at least one person has records in two or more groups. */
export function hasMultiGroupPersons(state: Pick<TournamentState, 'players'>): boolean {
  const groupsByPerson = new Map<string, Set<string | null>>();
  for (const player of state.players) {
    const person = linkedPersonOf(player.id);
    const set = groupsByPerson.get(person) ?? new Set<string | null>();
    set.add(player.groupId);
    groupsByPerson.set(person, set);
    if (set.size > 1) {
      return true;
    }
  }
  return false;
}

function matchPersons(match: Match): Set<string> {
  return new Set([...match.teamA, ...match.teamB].map((id) => linkedPersonOf(id)));
}

function isOpenMatch(match: Match): boolean {
  return !isSettledMatch(match);
}

/** Highest finish sequence number recorded on any match (0 when none). */
export function maxFinishSeq(matches: readonly Match[]): number {
  let max = 0;
  for (const match of matches) {
    if (typeof match.finishSeq === 'number' && match.finishSeq > max) {
      max = match.finishSeq;
    }
  }
  return max;
}

/**
 * Records the live completion order of matches. Every match that changed from unsettled to
 * settled gets the next sequence number; a match that is reopened (0 : 0) loses its number.
 * Matches that were already settled keep their number, so score corrections do not reorder.
 */
export function stampFinishSequence(before: readonly Match[], after: readonly Match[]): Match[] {
  const beforeById = new Map(before.map((match) => [match.id, match]));
  let next = maxFinishSeq(after);
  let changed = false;
  const result = after.map((match) => {
    const previous = beforeById.get(match.id);
    const settledNow = isSettledMatch(match);
    const settledBefore = previous ? isSettledMatch(previous) : false;
    if (settledNow && !settledBefore && match.finishSeq === undefined) {
      next += 1;
      changed = true;
      return { ...match, finishSeq: next };
    }
    if (!settledNow && match.finishSeq !== undefined) {
      changed = true;
      const { finishSeq: _drop, ...rest } = match;
      void _drop;
      return rest;
    }
    return match;
  });
  return changed ? result : [...after];
}

export type MultiGroupBlock =
  | { kind: 'busy'; person: string; name: string; otherGroupId: string | null }
  | { kind: 'rest'; person: string; name: string; otherGroupId: string | null };

/**
 * Checks whether the freshly generated matches of `groupId` would break the multi-group rules:
 * 1. A person must never be on court in two groups at the same time: blocked while any of the
 *    person's matches in another group is still unsettled.
 * 2. Between a person's match in one group and their next match in another group, at least one
 *    other match (not involving that person) must have finished in the live sequence.
 * Returns the first blocking reason, or null when the round may start.
 */
export function multiGroupBlockForRound(
  state: TournamentState,
  groupId: string | null,
  newMatches: readonly Match[],
): MultiGroupBlock | null {
  if (state.groups.length === 0 || !hasMultiGroupPersons(state)) {
    return null;
  }
  const scheduled = new Set<string>();
  for (const match of newMatches) {
    for (const person of matchPersons(match)) {
      scheduled.add(person);
    }
  }
  const nameOf = (person: string) =>
    state.players.find((player) => linkedPersonOf(player.id) === person)?.name ?? person;

  for (const person of scheduled) {
    const records = state.players.filter((player) => linkedPersonOf(player.id) === person);
    const groups = new Set(records.map((player) => player.groupId));
    if (groups.size < 2) {
      continue;
    }
    const involved = state.matches.filter((match) => matchPersons(match).has(person) && !isVoidedMatch(match));
    const busy = involved.find((match) => isOpenMatch(match) && match.groupId !== groupId);
    if (busy) {
      return { kind: 'busy', person, name: nameOf(person), otherGroupId: busy.groupId };
    }
    const finished = involved.filter((match) => isSettledMatch(match));
    if (finished.length === 0) {
      continue;
    }
    // Last finished match of this person in the live sequence. Matches without a recorded
    // sequence (older data) count as finished before every recorded one.
    let last = finished[0]!;
    for (const match of finished) {
      if ((match.finishSeq ?? 0) >= (last.finishSeq ?? 0)) {
        last = match;
      }
    }
    if (last.groupId === groupId) {
      continue;
    }
    const lastSeq = last.finishSeq ?? 0;
    const restDone = state.matches.some(
      (match) =>
        isSettledMatch(match) &&
        typeof match.finishSeq === 'number' &&
        match.finishSeq > lastSeq &&
        !matchPersons(match).has(person),
    );
    if (!restDone) {
      return { kind: 'rest', person, name: nameOf(person), otherGroupId: last.groupId };
    }
  }
  return null;
}
