import { personOf } from './substitutePlayer.ts';
import { isSettledMatch } from './scoring.ts';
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

/** True when the multi-group rules can matter at all (several groups exist). */
export function multiGroupRulesApply(state: Pick<TournamentState, 'groups'>): boolean {
  return state.groups.length > 1;
}

export function matchPersons(match: Pick<Match, 'teamA' | 'teamB'>): Set<string> {
  return new Set([...match.teamA, ...match.teamB].map((id) => linkedPersonOf(id)));
}

/** Unfinished: neither scored nor annulled. Such a match is (or can still be) played. */
export function isUnfinishedMatch(match: Match): boolean {
  return !isSettledMatch(match);
}

function hasRealScore(match: Match): boolean {
  if (match.scoreA === null || match.scoreB === null) {
    return false;
  }
  return !(match.scoreA === 0 && match.scoreB === 0);
}

/**
 * A finished match that counts for the rest rule: it was actually played (has a real score).
 * An annulled match that was never played does not count, neither as the person's last match
 * nor as the other match that gives the rest. An annulled match that had been played counts.
 */
export function isCountedFinishedMatch(match: Match): boolean {
  return isSettledMatch(match) && hasRealScore(match);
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
 * settled gets the next sequence number; a match that is reopened (0 : 0) or restored from an
 * annulment back to 0 : 0 loses its number. Matches that were already settled keep their
 * number, so score corrections do not reorder.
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

function groupKey(groupId: string | null): string {
  return groupId ?? '';
}

/**
 * Current round of every group, derived from the matches themselves (the highest round number
 * present in the group). This works on the server too, where `groupRounds` is not stored.
 */
function currentRounds(matches: readonly Match[]): Map<string, number> {
  const rounds = new Map<string, number>();
  for (const match of matches) {
    const key = groupKey(match.groupId);
    rounds.set(key, Math.max(rounds.get(key) ?? 0, match.roundNumber));
  }
  return rounds;
}

/**
 * Unfinished matches that are on court now: unfinished matches of the current round of their
 * group. An unfinished match of an earlier round (a past round left at 0 : 0) is not on court.
 */
export function onCourtMatches(matches: readonly Match[]): Match[] {
  const rounds = currentRounds(matches);
  return matches.filter(
    (match) => isUnfinishedMatch(match) && match.roundNumber === (rounds.get(groupKey(match.groupId)) ?? 0),
  );
}

export interface PersonClash {
  person: string;
  matchIds: string[];
}

/**
 * Rule (a): persons who are in two or more unfinished on-court matches at the same time.
 * `ignoreMatchIds` leaves out matches that the caller is about to replace.
 */
export function personClashes(matches: readonly Match[], ignoreMatchIds: ReadonlySet<string> = new Set()): PersonClash[] {
  const byPerson = new Map<string, string[]>();
  for (const match of matches) {
    if (!isUnfinishedMatch(match) || ignoreMatchIds.has(match.id)) {
      continue;
    }
    for (const person of matchPersons(match)) {
      const list = byPerson.get(person) ?? [];
      if (!list.includes(match.id)) {
        list.push(match.id);
      }
      byPerson.set(person, list);
    }
  }
  return [...byPerson.entries()]
    .filter(([, ids]) => ids.length > 1)
    .map(([person, matchIds]) => ({ person, matchIds }));
}

/** True when `person` is in an unfinished on-court match other than the ignored ones. */
/**
 * An unfinished match that contains \`person\`, ignoring \`ignoreMatchIds\`. When
 * \`exceptGroupId\` is given, unfinished matches of that same group are ignored: generating the
 * next round of a group while its current round is still open is governed by the normal round
 * flow, not by the multi-group rules.
 */
export function unfinishedMatchOfPerson(
  matches: readonly Match[],
  person: string,
  ignoreMatchIds: ReadonlySet<string> = new Set(),
  exceptGroupId: string | null | undefined = undefined,
): Match | null {
  return (
    matches.find(
      (match) =>
        isUnfinishedMatch(match) &&
        !ignoreMatchIds.has(match.id) &&
        (exceptGroupId === undefined || match.groupId !== exceptGroupId) &&
        matchPersons(match).has(person),
    ) ?? null
  );
}

/**
 * Rest rule for one person who is about to play in `groupId`.
 *
 * Looks at the person's counted finished matches. The last one is the one with the highest
 * finish sequence. Legacy fallback: finished matches without `finish_seq` (tournaments played
 * before migration 0013, or saved while it was missing) count as finished before every match
 * that has a sequence number. If the person's last counted match has no sequence number and no
 * counted match in the tournament has one either, the live order is unknown; then the rest
 * counts as done when at least one other counted match exists, so legacy data never blocks
 * forever.
 *
 * Returns true when the person still needs rest before playing in `groupId`.
 */
export function personNeedsRest(matches: readonly Match[], person: string, groupId: string | null): boolean {
  const finished = matches.filter((match) => isCountedFinishedMatch(match) && matchPersons(match).has(person));
  if (finished.length === 0) {
    return false;
  }
  let last = finished[0]!;
  for (const match of finished) {
    if ((match.finishSeq ?? 0) >= (last.finishSeq ?? 0)) {
      last = match;
    }
  }
  if (last.groupId === groupId) {
    return false;
  }
  const others = matches.filter((match) => isCountedFinishedMatch(match) && !matchPersons(match).has(person));
  if (typeof last.finishSeq === 'number') {
    const lastSeq = last.finishSeq;
    return !others.some((match) => typeof match.finishSeq === 'number' && match.finishSeq > lastSeq);
  }
  const sequenced = matches.some((match) => isCountedFinishedMatch(match) && typeof match.finishSeq === 'number');
  if (sequenced) {
    // Every sequenced match finished after the legacy ones.
    return !others.some((match) => typeof match.finishSeq === 'number');
  }
  // No sequence numbers at all: order unknown, legacy fallback.
  return others.length === 0;
}

export type MultiGroupBlock =
  | { kind: 'busy'; person: string; name: string; otherGroupId: string | null }
  | { kind: 'rest'; person: string; name: string; otherGroupId: string | null };

export function personName(state: Pick<TournamentState, 'players'>, person: string): string {
  return state.players.find((player) => linkedPersonOf(player.id) === person)?.name ?? person;
}

function lastCountedGroup(matches: readonly Match[], person: string): string | null {
  const finished = matches.filter((match) => isCountedFinishedMatch(match) && matchPersons(match).has(person));
  let last: Match | undefined;
  for (const match of finished) {
    if (!last || (match.finishSeq ?? 0) >= (last.finishSeq ?? 0)) {
      last = match;
    }
  }
  return last ? last.groupId : null;
}

/**
 * Checks whether the freshly generated matches of `groupId` would break the multi-group rules:
 * 1. A person must never be on court in two unfinished matches at the same time.
 * 2. Between a person's match in one group and their next match in another group, at least one
 *    other match (not involving that person) must have finished in the live sequence.
 * `options.restExempt`: persons already scheduled in the round that is being regenerated; they
 * were allowed into that round before, so only rule 1 is checked for them.
 * Returns the first blocking reason, or null when the round may start.
 */
export function multiGroupBlockForRound(
  state: TournamentState,
  groupId: string | null,
  newMatches: readonly Match[],
  options: { restExempt?: ReadonlySet<string>; allowRestOverride?: boolean } = {},
): MultiGroupBlock | null {
  if (!multiGroupRulesApply(state)) {
    return null;
  }
  const scheduled = new Set<string>();
  for (const match of newMatches) {
    for (const person of matchPersons(match)) {
      scheduled.add(person);
    }
  }
  // Rule (a) against the matches already on court, and inside the new round itself.
  const seen = new Map<string, number>();
  for (const match of newMatches) {
    for (const person of matchPersons(match)) {
      seen.set(person, (seen.get(person) ?? 0) + 1);
    }
  }
  for (const person of scheduled) {
    const busy = unfinishedMatchOfPerson(state.matches, person, new Set(), groupId);
    if (busy) {
      return { kind: 'busy', person, name: personName(state, person), otherGroupId: busy.groupId };
    }
    if ((seen.get(person) ?? 0) > 1) {
      return { kind: 'busy', person, name: personName(state, person), otherGroupId: groupId };
    }
  }
  if (options.allowRestOverride === true) {
    return null;
  }
  for (const person of scheduled) {
    if (options.restExempt?.has(person)) {
      continue;
    }
    if (personNeedsRest(state.matches, person, groupId)) {
      return { kind: 'rest', person, name: personName(state, person), otherGroupId: lastCountedGroup(state.matches, person) };
    }
  }
  return null;
}

/**
 * Checks a substitution that puts `substitutePerson` into `replacedMatches` (the unplayed
 * matches of the injured player). Rule (a): blocked when the substitute is in another
 * unfinished on-court match. Rule (b): blocked when the
 * substitute still needs rest before playing in the injured player's group.
 */
export function multiGroupBlockForSubstitution(
  state: TournamentState,
  substitutePerson: string,
  injuredGroupId: string | null,
  replacedMatches: readonly Match[],
): MultiGroupBlock | null {
  if (!multiGroupRulesApply(state) || replacedMatches.length === 0) {
    return null;
  }
  const replacedIds = new Set(replacedMatches.map((match) => match.id));
  const name = personName(state, substitutePerson);
  const busy = unfinishedMatchOfPerson(state.matches, substitutePerson, replacedIds);
  if (busy) {
    return { kind: 'busy', person: substitutePerson, name, otherGroupId: busy.groupId };
  }
  // The replaced matches become on court only if they belong to the current round of their group
  // after the substitution; an earlier-round unplayed match is not on court.
  const rounds = currentRounds(state.matches);
  const entersCourt = replacedMatches.some(
    (match) => isUnfinishedMatch(match) && match.roundNumber === (rounds.get(groupKey(match.groupId)) ?? 0),
  );
  if (!entersCourt) {
    return null;
  }
  if (personNeedsRest(state.matches, substitutePerson, injuredGroupId)) {
    return {
      kind: 'rest',
      person: substitutePerson,
      name,
      otherGroupId: lastCountedGroup(state.matches, substitutePerson),
    };
  }
  return null;
}

/**
 * Checks reopening a match (reset to 0 : 0, or restoring an annulled 0 : 0 match). Returns the
 * person who would end up in two unfinished on-court matches, or null when reopening is safe.
 */
export function reopenClash(state: TournamentState, matchId: string): PersonClash | null {
  if (!multiGroupRulesApply(state)) {
    return null;
  }
  const target = state.matches.find((match) => match.id === matchId);
  if (!target || isUnfinishedMatch(target)) {
    return null;
  }
  const reopened = state.matches.map((match) =>
    match.id === matchId ? ({ ...match, status: 'scheduled', scoreA: 0, scoreB: 0, voided: false } as Match) : match,
  );
  const persons = matchPersons(target);
  const clash = personClashes(reopened).find((item) => persons.has(item.person));
  return clash ?? null;
}

/**
 * Person who is in more unfinished on-court matches after a change than before, or null.
 * Used as a final check on roster changes (move between groups, late arrival / re-enable).
 */
export function introducedClash(before: TournamentState, after: TournamentState): string | null {
  if (!multiGroupRulesApply(after)) {
    return null;
  }
  const previous = new Map(personClashes(before.matches).map((clash) => [clash.person, clash.matchIds.length]));
  for (const clash of personClashes(after.matches)) {
    if (clash.matchIds.length > (previous.get(clash.person) ?? 1)) {
      return clash.person;
    }
  }
  return null;
}
