import { baseAmericanoGroupRounds } from './finals.ts';
import { personOf } from './personId.ts';
import { currentHolderOf } from './substitutePlayer.ts';
import type { AmericanoScheduleOverride, TournamentState } from './types.ts';
import { OPEN_GROUP_KEY } from './types.ts';
import { openCourts } from './validation.ts';

export interface ResolvedScheduleOverride {
  entry: AmericanoScheduleOverride;
  teamA: [string, string];
  teamB: [string, string];
}

export interface ReconcileScheduleOverridesOptions {
  /**
   * When true (used by substitutePlayer), valid overrides for the group are preserved
   * with their player ids rewritten through currentHolderOf.
   * When false/omitted (default, used on roster changes: presence, late joiners, group moves),
   * future-round overrides are discarded so the base scheduler re-plans with the new roster,
   * while moved games whose origin round has already passed are preserved in a conflict-free
   * slot (or their empty origin round is rewound if the moved game became invalid).
   */
  preserveMovedSchedule?: boolean;
}

const ORIGIN_ROUND_PATTERN = /-r(\d+)-c\d+(?:-r\d+)?$/;
const MAX_SLOT_SEARCH = 400;

function originRoundOfMatchId(matchId: string): number | null {
  const match = ORIGIN_ROUND_PATTERN.exec(matchId);
  if (!match || !match[1]) {
    return null;
  }
  const round = Number(match[1]);
  return Number.isInteger(round) && round >= 1 ? round : null;
}

/**
 * Resolves an override's teams through currentHolderOf (following substitutions)
 * and verifies every player is active and still belongs to the override's group.
 * Stale overrides (inactive or out-of-group players) return null and are ignored.
 */
export function resolveScheduleOverride(
  state: TournamentState,
  entry: AmericanoScheduleOverride,
): ResolvedScheduleOverride | null {
  const grouped = state.groups.length > 0;
  if (grouped && (entry.groupId === null || !state.groups.some((group) => group.id === entry.groupId))) {
    return null;
  }
  if (!grouped && entry.groupId !== null) {
    return null;
  }
  const a0 = currentHolderOf(state, entry.teamA[0]);
  const a1 = currentHolderOf(state, entry.teamA[1]);
  const b0 = currentHolderOf(state, entry.teamB[0]);
  const b1 = currentHolderOf(state, entry.teamB[1]);
  const ids = [a0, a1, b0, b1];
  if (new Set(ids).size !== 4 || new Set(ids.map((id) => personOf(id))).size !== 4) {
    return null;
  }
  for (const id of ids) {
    const player = state.players.find((item) => item.id === id);
    if (!player || !player.active) {
      return null;
    }
    if (grouped && player.groupId !== entry.groupId) {
      return null;
    }
  }
  return {
    entry,
    teamA: [a0, a1],
    teamB: [b0, b1],
  };
}

/**
 * Reconciles persisted `scheduleOverrides` for a single group after a roster or substitution change.
 * Must run BEFORE recomputing the current round so stale overrides never interfere with round regeneration.
 */
export function reconcileScheduleOverrides(
  state: TournamentState,
  groupId: string | null,
  options: ReconcileScheduleOverridesOptions = {},
): TournamentState {
  const overrides = state.scheduleOverrides;
  if (!overrides || overrides.length === 0) {
    return state;
  }

  const grouped = state.groups.length > 0;
  const targetGroupId = grouped ? groupId : null;
  const belongsToTarget = (entry: AmericanoScheduleOverride): boolean =>
    grouped ? entry.groupId === targetGroupId : entry.groupId === null;

  const otherOverrides: AmericanoScheduleOverride[] = [];
  const groupOverrides: AmericanoScheduleOverride[] = [];
  for (const entry of overrides) {
    if (belongsToTarget(entry)) {
      groupOverrides.push(entry);
    } else {
      otherOverrides.push(entry);
    }
  }

  if (groupOverrides.length === 0) {
    return state;
  }

  if (options.preserveMovedSchedule === true) {
    const keptGroup: AmericanoScheduleOverride[] = [];
    for (const entry of groupOverrides) {
      const resolved = resolveScheduleOverride(state, entry);
      if (resolved) {
        keptGroup.push({
          ...entry,
          teamA: resolved.teamA,
          teamB: resolved.teamB,
        });
      }
    }
    const combined = [...otherOverrides, ...keptGroup].sort((a, b) => a.matchId.localeCompare(b.matchId));
    return {
      ...state,
      scheduleOverrides: combined.length > 0 ? combined : undefined,
    };
  }

  const groupKey = targetGroupId ?? OPEN_GROUP_KEY;
  const currentRound = state.groupRounds[groupKey] ?? 0;
  const existingMatchIds = new Set(state.matches.map((match) => match.id));
  const baseLimit = baseAmericanoGroupRounds(state, targetGroupId);
  const minSafeRound = Math.max(currentRound, baseLimit) + 1;
  const openCourtNumbers = openCourts(state.courts).map((court) => court.number);
  const openCourtSet = new Set(openCourtNumbers);

  const occupiedCourts = new Map<number, Set<number>>();
  const occupiedPersons = new Map<number, Set<string>>();
  const markOccupied = (entry: AmericanoScheduleOverride): void => {
    let courts = occupiedCourts.get(entry.roundNumber);
    if (!courts) {
      courts = new Set<number>();
      occupiedCourts.set(entry.roundNumber, courts);
    }
    courts.add(entry.courtNumber);
    let persons = occupiedPersons.get(entry.roundNumber);
    if (!persons) {
      persons = new Set<string>();
      occupiedPersons.set(entry.roundNumber, persons);
    }
    for (const id of [...entry.teamA, ...entry.teamB]) {
      persons.add(personOf(id));
    }
  };
  for (const entry of otherOverrides) {
    markOccupied(entry);
  }

  const keptGroup: AmericanoScheduleOverride[] = [];
  let droppedOrphanedCurrentRound = false;

  for (const entry of groupOverrides) {
    const originRound = originRoundOfMatchId(entry.matchId);
    const isOrphanedPastGame =
      !existingMatchIds.has(entry.matchId) && originRound !== null && originRound <= currentRound;
    if (!isOrphanedPastGame) {
      continue;
    }

    const resolved = resolveScheduleOverride(state, entry);
    if (!resolved) {
      if (originRound === currentRound) {
        droppedOrphanedCurrentRound = true;
      }
      continue;
    }

    const persons = [...resolved.teamA, ...resolved.teamB].map((id) => personOf(id));
    const desiredCourt = openCourtSet.has(entry.courtNumber)
      ? entry.courtNumber
      : (openCourtNumbers[0] ?? entry.courtNumber);

    const slotIsFree = (round: number, court: number): boolean =>
      !occupiedCourts.get(round)?.has(court) &&
      !persons.some((pid) => occupiedPersons.get(round)?.has(pid));

    let chosenRound = entry.roundNumber;
    let chosenCourt = desiredCourt;
    if (!(chosenRound >= minSafeRound && slotIsFree(chosenRound, chosenCourt))) {
      let placed = false;
      const candidateCourts = [desiredCourt, ...openCourtNumbers.filter((c) => c !== desiredCourt)];
      const maxRound = Math.min(999, minSafeRound + MAX_SLOT_SEARCH);
      for (let round = minSafeRound; round <= maxRound && !placed; round += 1) {
        if (persons.some((pid) => occupiedPersons.get(round)?.has(pid))) {
          continue;
        }
        for (const court of candidateCourts) {
          if (!occupiedCourts.get(round)?.has(court)) {
            chosenRound = round;
            chosenCourt = court;
            placed = true;
            break;
          }
        }
      }
      if (!placed) {
        if (originRound === currentRound) {
          droppedOrphanedCurrentRound = true;
        }
        continue;
      }
    }

    const keptEntry: AmericanoScheduleOverride = {
      ...entry,
      roundNumber: chosenRound,
      courtNumber: chosenCourt,
      teamA: resolved.teamA,
      teamB: resolved.teamB,
    };
    keptGroup.push(keptEntry);
    markOccupied(keptEntry);
  }

  let nextGroupRounds = state.groupRounds;
  if (droppedOrphanedCurrentRound && currentRound > 0) {
    const hasCurrentRoundMatch = state.matches.some(
      (match) =>
        (grouped ? match.groupId === targetGroupId : match.groupId === null) &&
        match.stage === undefined &&
        match.roundNumber === currentRound,
    );
    const hasKeptCurrentRoundOrphan = keptGroup.some(
      (entry) => originRoundOfMatchId(entry.matchId) === currentRound,
    );
    if (!hasCurrentRoundMatch && !hasKeptCurrentRoundOrphan) {
      let highestRemainingRound = 0;
      for (const match of state.matches) {
        if (
          (grouped ? match.groupId === targetGroupId : match.groupId === null) &&
          match.stage === undefined &&
          match.roundNumber > highestRemainingRound
        ) {
          highestRemainingRound = match.roundNumber;
        }
      }
      nextGroupRounds = {
        ...state.groupRounds,
        [groupKey]: highestRemainingRound,
      };
    }
  }

  const combined = [...otherOverrides, ...keptGroup].sort((a, b) => a.matchId.localeCompare(b.matchId));
  return {
    ...state,
    groupRounds: nextGroupRounds,
    scheduleOverrides: combined.length > 0 ? combined : undefined,
  };
}
