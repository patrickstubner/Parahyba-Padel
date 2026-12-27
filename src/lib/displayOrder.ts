import type { Court, Match } from '../engine/types.ts';

/**
 * Position of a match's court in the court setup order (state.courts).
 * Matches without a court, or on a court that no longer exists, sort last.
 */
export function courtSetupIndex(courts: readonly Court[], courtNumber: number | null | undefined): number {
  if (courtNumber === null || courtNumber === undefined) {
    return Number.POSITIVE_INFINITY;
  }
  const index = courts.findIndex((court) => court.number === courtNumber);
  return index === -1 ? Number.POSITIVE_INFINITY : index;
}

function compareIndex(a: number, b: number): number {
  if (a === b) {
    return 0;
  }
  return a < b ? -1 : 1;
}

/** Stable sort of matches by their court's position in the setup order. */
export function sortMatchesByCourtSetup<T extends Pick<Match, 'courtNumber'>>(matches: readonly T[], courts: readonly Court[]): T[] {
  return matches
    .map((match, index) => ({ match, index, court: courtSetupIndex(courts, match.courtNumber) }))
    .sort((a, b) => compareIndex(a.court, b.court) || a.index - b.index)
    .map((entry) => entry.match);
}

/**
 * Stable sort of group round blocks by the lowest court setup index among the
 * block's matches. Blocks without a court go last; ties keep the group setup order.
 */
export function sortGroupBlocksByCourtSetup<G>(
  groups: readonly G[],
  matchesOf: (group: G) => readonly Pick<Match, 'courtNumber'>[],
  courts: readonly Court[],
): G[] {
  return groups
    .map((group, index) => {
      const indexes = matchesOf(group).map((match) => courtSetupIndex(courts, match.courtNumber));
      const lowest = indexes.length === 0 ? Number.POSITIVE_INFINITY : Math.min(...indexes);
      return { group, index, lowest };
    })
    .sort((a, b) => compareIndex(a.lowest, b.lowest) || a.index - b.index)
    .map((entry) => entry.group);
}
