import { personOf } from './substitutePlayer.ts';
import type { CourtPlan, MixedPool } from './types.ts';
import { isMixedPair } from './gender.ts';

function planPlayers(plan: CourtPlan): string[] {
  return [...plan.teamA, ...plan.teamB];
}

function hasDuplicatePerson(ids: readonly string[]): boolean {
  const persons = ids.map((id) => personOf(id));
  return new Set(persons).size !== persons.length;
}

function sharesPerson(a: readonly string[], b: readonly string[]): boolean {
  const persons = new Set(a.map((id) => personOf(id)));
  return b.some((id) => persons.has(personOf(id)));
}

/** True when any plan puts the same real person twice in one match. */
export function plansHaveDuplicatePerson(plans: readonly CourtPlan[]): boolean {
  return plans.some((plan) => hasDuplicatePerson(planPlayers(plan)));
}

function teamsOf(ids: readonly string[]): Array<[string, string]> {
  const teams: Array<[string, string]> = [];
  for (let i = 0; i + 1 < ids.length; i += 2) {
    teams.push([ids[i]!, ids[i + 1]!]);
  }
  return teams;
}

/** Pairs units (teams or players) so that no produced match repeats a person. */
function pairTeams(teams: Array<[string, string]>, limit: number): CourtPlan[] {
  const used = new Set<number>();
  const result: CourtPlan[] = [];
  for (let i = 0; i < teams.length && result.length < limit; i += 1) {
    if (used.has(i)) continue;
    for (let j = i + 1; j < teams.length; j += 1) {
      if (used.has(j)) continue;
      const a = teams[i]!;
      const b = teams[j]!;
      if (sharesPerson(a, b)) continue;
      used.add(i);
      used.add(j);
      result.push({ teamA: a, teamB: b });
      break;
    }
  }
  return result;
}

function pairPlayers(players: string[], limit: number): CourtPlan[] {
  const result: CourtPlan[] = [];
  const free = [...players];
  while (result.length < limit && free.length >= 4) {
    let found: number[] | null = null;
    outer: for (let a = 0; a < free.length; a += 1) {
      for (let b = a + 1; b < free.length; b += 1) {
        for (let c = b + 1; c < free.length; c += 1) {
          for (let d = c + 1; d < free.length; d += 1) {
            if (!hasDuplicatePerson([free[a]!, free[b]!, free[c]!, free[d]!])) {
              found = [a, b, c, d];
              break outer;
            }
          }
        }
      }
    }
    if (!found) break;
    const four = found.map((index) => free[index]!);
    result.push({ teamA: [four[0]!, four[1]!], teamB: [four[2]!, four[3]!] });
    for (const index of [...found].sort((x, y) => y - x)) {
      free.splice(index, 1);
    }
  }
  return result;
}

/**
 * Removes group-phase pairings that would put the same real person twice in one match (possible
 * when an active player substitutes on another team). Conflicting matches are re-paired among
 * themselves and the participants who sit out this round when an alternative exists; otherwise the
 * conflicting match is dropped and its participants sit out that round.
 * Plans without such conflicts are returned unchanged.
 */
/** Repairs conflicting individual matches while keeping every team mixed (one man and one woman). */
function pairMixedPlayers(players: string[], limit: number, pools: Readonly<Record<string, MixedPool>>): CourtPlan[] {
  const result: CourtPlan[] = [];
  let free = [...players];
  while (result.length < limit) {
    const a = free.filter((id) => pools[id] === 'A');
    const b = free.filter((id) => pools[id] === 'B');
    let found: [string, string, string, string] | null = null;
    search: for (let i = 0; i < a.length; i += 1) {
      for (let j = i + 1; j < a.length; j += 1) {
        for (let k = 0; k < b.length; k += 1) {
          for (let l = k + 1; l < b.length; l += 1) {
            const four: [string, string, string, string] = [a[i]!, b[k]!, a[j]!, b[l]!];
            if (!hasDuplicatePerson(four)) {
              found = four;
              break search;
            }
          }
        }
      }
    }
    if (!found) break;
    const [m1, f1, m2, f2] = found;
    result.push({ teamA: [m1, f1], teamB: [m2, f2] });
    const used = new Set<string>(found);
    free = free.filter((id) => !used.has(id));
  }
  return result;
}

export function avoidDuplicatePersons(
  plans: CourtPlan[],
  pool: readonly string[],
  teamMode: boolean,
  strictMixedPools?: Readonly<Record<string, MixedPool>>,
): CourtPlan[] {
  if (plans.length === 0 || !plansHaveDuplicatePerson(plans)) {
    return plans;
  }
  const playing = new Set(plans.flatMap(planPlayers));
  const sittingOut = pool.filter((id) => !playing.has(id));
  const good = plans.filter((plan) => !hasDuplicatePerson(planPlayers(plan)));
  const bad = plans.filter((plan) => hasDuplicatePerson(planPlayers(plan)));
  if (teamMode) {
    const sittingTeams = strictMixedPools
      ? teamsOf([...pool]).filter(([a, b]) => !playing.has(a) && !playing.has(b)).filter((team) => isMixedPair(team, strictMixedPools))
      : teamsOf(sittingOut);
    const flexible: Array<[string, string]> = [...bad.flatMap((plan) => [plan.teamA, plan.teamB]), ...sittingTeams];
    return [...good, ...pairTeams(flexible, bad.length)];
  }
  const flexible = [...bad.flatMap(planPlayers), ...sittingOut];
  if (strictMixedPools) {
    return [...good, ...pairMixedPlayers(flexible, bad.length, strictMixedPools)];
  }
  return [...good, ...pairPlayers(flexible, bad.length)];
}

const SWAPPABLE_STAGES: ReadonlySet<string> = new Set(['round_of_32', 'round_of_16', 'quarterfinal', 'semifinal']);

/** Swaps are only allowed between two matches of the same multi-match elimination stage. */
function canSwapStages(a: CourtPlan, b: CourtPlan): boolean {
  return a.stage !== undefined && a.stage === b.stage && SWAPPABLE_STAGES.has(a.stage);
}

/**
 * Knockout repair: keeps the bracket shape by swapping sides between matches of the same round
 * until no match contains the same person twice. If no swap resolves a conflict, the match is kept.
 */
export function avoidDuplicatePersonsInKnockout(plans: CourtPlan[]): CourtPlan[] {
  if (!plansHaveDuplicatePerson(plans)) {
    return plans;
  }
  const next = plans.map((plan) => ({ ...plan }));
  for (let pass = 0; pass < next.length * 4 + 4; pass += 1) {
    const badIndex = next.findIndex((plan) => hasDuplicatePerson(planPlayers(plan)));
    if (badIndex < 0) break;
    const bad = next[badIndex]!;
    let swapped = false;
    for (let other = 0; other < next.length && !swapped; other += 1) {
      if (other === badIndex) continue;
      const candidate = next[other]!;
      if (!canSwapStages(bad, candidate)) continue;
      for (const badSide of ['teamA', 'teamB'] as const) {
        for (const side of ['teamA', 'teamB'] as const) {
          const newBad: CourtPlan = { ...bad, [badSide]: candidate[side] };
          const newOther: CourtPlan = { ...candidate, [side]: bad[badSide] };
          if (!hasDuplicatePerson(planPlayers(newBad)) && !hasDuplicatePerson(planPlayers(newOther))) {
            next[badIndex] = newBad;
            next[other] = newOther;
            swapped = true;
            break;
          }
        }
        if (swapped) break;
      }
    }
    if (!swapped) break;
  }
  return next;
}

function sameUnit(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id) => b.includes(id));
}

function unitIndex(units: ReadonlyArray<readonly string[]>, unit: readonly string[]): number {
  return units.findIndex((candidate) => sameUnit(candidate, unit));
}

/**
 * Initial knockout round repair for conflicts that swapping cannot resolve (for example a
 * single-match `final_only` final). The lower-ranked side of a conflicting match is replaced by
 * the next-best ranked pair from the standings that is not already in this round and does not
 * share a person with the opposing side. Returns null when no such replacement exists.
 */
export function replaceConflictingKnockoutSeeds(
  plans: CourtPlan[],
  rankedPairs: ReadonlyArray<[string, string]>,
): CourtPlan[] | null {
  const next = plans.map((plan) => ({ ...plan }));
  for (let guard = 0; guard < next.length + 1; guard += 1) {
    const badIndex = next.findIndex((plan) => hasDuplicatePerson(planPlayers(plan)));
    if (badIndex < 0) {
      return next;
    }
    const bad = next[badIndex]!;
    const indexA = unitIndex(rankedPairs, bad.teamA);
    const indexB = unitIndex(rankedPairs, bad.teamB);
    if (indexA < 0 || indexB < 0) {
      return null;
    }
    const lowerSide: 'teamA' | 'teamB' = indexA > indexB ? 'teamA' : 'teamB';
    const higher = lowerSide === 'teamA' ? bad.teamB : bad.teamA;
    const lowerIndex = Math.max(indexA, indexB);
    const used = next.flatMap((plan) => [plan.teamA, plan.teamB]);
    let replacement: [string, string] | null = null;
    for (let i = lowerIndex + 1; i < rankedPairs.length; i += 1) {
      const candidate = rankedPairs[i]!;
      if (used.some((unit) => sameUnit(unit, candidate))) continue;
      if (sharesPerson(candidate, higher) || hasDuplicatePerson(candidate)) continue;
      replacement = candidate;
      break;
    }
    if (!replacement) {
      return null;
    }
    next[badIndex] = { ...bad, [lowerSide]: replacement };
  }
  return plansHaveDuplicatePerson(next) ? null : next;
}
