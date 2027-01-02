import { americanoGroupRounds, finalsStatus, resolveGroupFinalsConfig } from './finals.ts';
import { applyScore, generateRound } from './engine.ts';
import { isSettledMatch } from './scoring.ts';
import type { Match, TournamentState } from './types.ts';
import { OPEN_GROUP_KEY } from './types.ts';

/**
 * One game of the full Americano schedule.
 *
 * Phase 2 (moving games, issue #154) can address a game by `key` and override
 * `courtNumber` and the time slot without changing the engine data.
 */
export interface AmericanoScheduleGame {
  /** Stable key: the engine match id (group, round and court at generation time). */
  key: string;
  matchId: string;
  groupId: string | null;
  roundNumber: number;
  courtNumber: number;
  teamA: [string, string];
  teamB: [string, string];
  /** True when the match already has a result or was voided. */
  played: boolean;
  /** True when the match already exists in the engine state; false for projected future rounds. */
  generated: boolean;
}

export interface AmericanoScheduleProjection {
  games: AmericanoScheduleGame[];
  /** True when at least one group has final rounds, whose pairings depend on the standings. */
  finalsPending: boolean;
}

const MAX_SIMULATION_STEPS = 400;

function currentRoundOf(state: TournamentState, groupId: string | null): number {
  return state.groupRounds[groupId ?? OPEN_GROUP_KEY] ?? 0;
}

function toGame(match: Match, generated: boolean): AmericanoScheduleGame {
  return {
    key: match.id,
    matchId: match.id,
    groupId: match.groupId,
    roundNumber: match.roundNumber,
    courtNumber: match.courtNumber,
    teamA: [match.teamA[0], match.teamA[1]],
    teamB: [match.teamB[0], match.teamB[1]],
    played: isSettledMatch(match),
    generated,
  };
}

/** Marks every unfinished match as played with a valid neutral result, like a finished round. */
function settleOpenMatches(state: TournamentState): TournamentState {
  let next = state;
  const target = state.config.targetValue;
  for (const match of state.matches) {
    if (isSettledMatch(match)) {
      continue;
    }
    const scored = applyScore(next, match.id, target, 0);
    if (scored.ok) {
      next = scored.value;
    }
  }
  return next;
}

/**
 * Projects the full group-phase schedule of an Americano tournament.
 *
 * Rounds that already exist in the state are taken unchanged. Future rounds are produced by
 * replaying the engine itself on a copy: every open match is settled, then each group (in the
 * configured group order) generates its next round exactly as the organizer's "next round"
 * action does. Because the same `generateRound` runs, pairings, byes, court allocation between
 * groups and court priorities are identical to normal play in which the groups advance together.
 * Each group stops after its planned Americano group-phase rounds (`americanoGroupRounds`).
 * Final rounds are not projected because their pairings depend on the standings.
 *
 * Returns an empty projection for Mexicano.
 */
export function projectAmericanoSchedule(state: TournamentState): AmericanoScheduleProjection {
  if (state.config.format !== 'americano') {
    return { games: [], finalsPending: false };
  }
  const grouped = state.groups.length > 0;
  const groupIds: Array<string | null> = grouped ? state.groups.map((group) => group.id) : [null];
  const planned = new Map<string | null, number>();
  let finalsPending = false;
  for (const groupId of groupIds) {
    planned.set(groupId, americanoGroupRounds(state, groupId));
    if (resolveGroupFinalsConfig(state, groupId).enabled) {
      finalsPending = true;
    }
  }

  const existingIds = new Set(state.matches.map((match) => match.id));
  const games: AmericanoScheduleGame[] = [];
  const inScope = (match: Match): boolean =>
    match.stage === undefined && match.roundNumber <= (planned.get(grouped ? match.groupId : null) ?? 0);
  for (const match of state.matches) {
    if (inScope(match)) {
      games.push(toGame(match, true));
    }
  }

  let sim: TournamentState = { ...state, status: state.status === 'completed' ? 'live' : state.status };
  const done = new Set<string | null>();
  for (let step = 0; step < MAX_SIMULATION_STEPS && done.size < groupIds.length; step += 1) {
    sim = settleOpenMatches(sim);
    let progressed = false;
    for (const groupId of groupIds) {
      if (done.has(groupId)) {
        continue;
      }
      const current = currentRoundOf(sim, groupId);
      const limit = planned.get(groupId) ?? 0;
      if (limit < 1 || current >= limit) {
        done.add(groupId);
        continue;
      }
      if (finalsStatus(sim, groupId).inFinals) {
        done.add(groupId);
        continue;
      }
      const generated = generateRound(sim, grouped && groupId !== null ? { groupId } : {});
      if (!generated.ok) {
        // Blocked for now (for example by the multi-group rest rule); retry after other groups advance.
        continue;
      }
      sim = generated.value.state;
      progressed = true;
      for (const match of generated.value.round.matches) {
        if (!existingIds.has(match.id) && inScope(match)) {
          games.push(toGame(match, false));
        }
      }
    }
    if (!progressed) {
      break;
    }
  }

  games.sort(
    (a, b) =>
      a.roundNumber - b.roundNumber ||
      a.courtNumber - b.courtNumber ||
      (a.groupId ?? '').localeCompare(b.groupId ?? ''),
  );
  return { games, finalsPending };
}
