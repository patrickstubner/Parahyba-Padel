import type { Court, CourtPlan, Match } from './types.ts';

export function allocateCourts(sizes: number[], courts: number): number[] {
  const demand = sizes.map((size) => Math.floor(size / 4));
  const share = sizes.map(() => 0);
  let left = courts;
  demand.forEach((needed, index) => {
    if (needed > 0 && left > 0) {
      share[index] = 1;
      left -= 1;
    }
  });
  while (left > 0) {
    let best = -1;
    demand.forEach((needed, index) => {
      const currentShare = share[index] ?? 0;
      const bestShare = best === -1 ? 0 : (share[best] ?? 0);
      const bestDemand = best === -1 ? 0 : (demand[best] ?? 0);
      if (currentShare < needed && (best === -1 || needed - currentShare > bestDemand - bestShare)) {
        best = index;
      }
    });
    if (best === -1) break;
    share[best] = (share[best] ?? 0) + 1;
    left -= 1;
  }
  return share;
}

export function priorityOrder(courts: readonly Court[], preferred: readonly number[] | undefined): number[] {
  const open = courts.filter((court) => !court.closed);
  const openNumbers = new Set(open.map((court) => court.number));
  const chosen = (preferred ?? []).filter((court, index, all) => openNumbers.has(court) && all.indexOf(court) === index);
  const rest = open
    .filter((court) => !chosen.includes(court.number))
    .sort((a, b) => a.priority - b.priority || a.number - b.number)
    .map((court) => court.number);
  return [...chosen, ...rest];
}

/**
 * Assign matches to courts by optional group priorities.
 * Courts are never rotated: the same priority order is used every round.
 */
export function assignCourtsByPriority(
  matches: Match[],
  groups: string[],
  playerGroups: Record<string, string>,
  courts: readonly Court[],
  priorities: Record<string, number[]>,
  occupiedCourts: readonly number[] = [],
): Match[] {
  const occupied = new Set(occupiedCourts);
  const open = courts.filter((court) => !court.closed && !occupied.has(court.number));
  const courtCount = open.length;
  if (courtCount === 0) {
    return matches;
  }

  const groupOfMatch = (match: Match): string => {
    const group = playerGroups[match.teamA[0]];
    return group && groups.includes(group) ? group : (groups[0] ?? '');
  };

  const byGroup: Record<string, Match[]> = {};
  for (const group of groups) {
    byGroup[group] = [];
  }
  for (const match of matches) {
    const group = groupOfMatch(match);
    const list = byGroup[group] ?? [];
    list.push(match);
    byGroup[group] = list;
  }

  const orderOf = (group: string): number[] =>
    priorityOrder(courts, priorities[group]).filter((court) => !occupied.has(court));
  const free = new Set(open.map((court) => court.number));
  const assigned = new Map<string, number>();
  const placed: Record<string, number> = {};
  for (const group of groups) {
    placed[group] = 0;
  }

  for (let pass = 0; pass < courtCount && free.size > 0; pass += 1) {
    for (const group of groups) {
      const todo = byGroup[group] ?? [];
      const already = placed[group] ?? 0;
      if (already >= todo.length || free.size === 0) continue;
      const order = orderOf(group);
      const preferred = order[pass];
      const candidates = [preferred, ...order].filter(
        (court, index, all): court is number => court !== undefined && all.indexOf(court) === index,
      );
      const court = candidates.find((value) => free.has(value));
      if (court === undefined) continue;
      const match = todo[already];
      if (!match) continue;
      assigned.set(match.id, court);
      placed[group] = already + 1;
      free.delete(court);
    }
  }

  return matches.map((match) => {
    const court = assigned.get(match.id);
    return court === undefined ? match : { ...match, courtNumber: court };
  });
}

/**
 * Place higher-ranked matches on higher-priority courts without rotating courts.
 * `plans` are already ordered strongest-first.
 */
export function assignRankedCourts(plans: CourtPlan[], courtNumbers: readonly number[]): Array<CourtPlan & { courtNumber: number }> {
  return plans.map((plan, index) => ({
    ...plan,
    courtNumber: courtNumbers[index] ?? courtNumbers[courtNumbers.length - 1] ?? index + 1,
  }));
}

export function remapClosedCourts(matches: Match[], courts: readonly Court[]): Match[] {
  const open = courts.filter((court) => !court.closed).map((court) => court.number);
  if (open.length === 0) {
    return matches;
  }
  return matches.map((match) => ({
    ...match,
    courtNumber: open[match.courtNumber - 1] ?? match.courtNumber,
  }));
}
