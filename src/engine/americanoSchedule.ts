import { americanoGroupRounds, baseAmericanoGroupRounds, finalsStatus, resolveGroupFinalsConfig } from './finals.ts';
import { applyScore, generateRound } from './engine.ts';
import { err, ok, type Result } from './errors.ts';
import { isSettledMatch } from './scoring.ts';
import { currentHolderOf, personOf } from './substitutePlayer.ts';
import type { AmericanoScheduleOverride, Match, TournamentState } from './types.ts';
import { OPEN_GROUP_KEY } from './types.ts';

/**
 * One game of the full Americano schedule.
 *
 * Games are addressed by `key` (= stable engine match id) and carry their effective
 * `roundNumber` (time slot) and `courtNumber`, incorporating any persisted `scheduleOverrides`.
 */
export interface AmericanoScheduleGame {
  /** Stable key: the engine match id (group, round and court at base generation time). */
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

export type ScheduleMoveStrategy = 'swap' | 'push_later';

export interface ScheduleMoveRequest {
  matchId: string;
  targetRound: number;
  targetCourt: number;
  strategy: ScheduleMoveStrategy;
}

export interface ShiftedGamePreview {
  game: AmericanoScheduleGame;
  fromRound: number;
  fromCourt: number;
  toRound: number;
  toCourt: number;
}

export type ScheduleConflict =
  | {
      kind: 'player_double_booked';
      roundNumber: number;
      personId: string;
      playerId: string;
      matchIds: [string, string];
    }
  | {
      kind: 'court_double_booked';
      roundNumber: number;
      courtNumber: number;
      matchIds: [string, string];
    };

export type ScheduleMovePlanError =
  | 'not_americano'
  | 'game_not_found'
  | 'game_played'
  | 'invalid_target'
  | 'same_slot'
  | 'target_played'
  | 'past_round'
  | 'conflict';

export type ScheduleMovePlan =
  | {
      ok: true;
      moved: ShiftedGamePreview;
      displaced: ShiftedGamePreview[];
      occupied: boolean;
      strategy: ScheduleMoveStrategy;
      resultingGames: AmericanoScheduleGame[];
      conflicts: [];
      nextOverrides: AmericanoScheduleOverride[];
    }
  | {
      ok: false;
      reason: 'conflict';
      moved: ShiftedGamePreview;
      displaced: ShiftedGamePreview[];
      occupied: boolean;
      strategy: ScheduleMoveStrategy;
      resultingGames: AmericanoScheduleGame[];
      conflicts: ScheduleConflict[];
    }
  | {
      ok: false;
      reason: Exclude<ScheduleMovePlanError, 'conflict'>;
    };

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

function sortGames(games: AmericanoScheduleGame[]): AmericanoScheduleGame[] {
  return games.sort(
    (a, b) =>
      a.roundNumber - b.roundNumber ||
      a.courtNumber - b.courtNumber ||
      (a.groupId ?? '').localeCompare(b.groupId ?? '') ||
      a.matchId.localeCompare(b.matchId),
  );
}

interface ResolvedOverride {
  entry: AmericanoScheduleOverride;
  teamA: [string, string];
  teamB: [string, string];
}

/**
 * Resolves an override's teams through currentHolderOf (following substitutions)
 * and verifies every player is active and still belongs to the override's group.
 * Stale overrides (inactive or out-of-group players) return null and are ignored.
 */
function resolveOverride(state: TournamentState, entry: AmericanoScheduleOverride): ResolvedOverride | null {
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
 * Projects the full group-phase schedule of an Americano tournament,
 * always simulating the base plan and layering valid `state.scheduleOverrides` on top.
 *
 * Returns an empty projection for Mexicano.
 */
export function projectAmericanoSchedule(state: TournamentState): AmericanoScheduleProjection {
  if (state.config.format !== 'americano') {
    return { games: [], finalsPending: false };
  }
  const grouped = state.groups.length > 0;
  const groupIds: Array<string | null> = grouped ? state.groups.map((group) => group.id) : [null];
  const basePlanned = new Map<string | null, number>();
  const effectivePlanned = new Map<string | null, number>();
  let finalsPending = false;
  for (const groupId of groupIds) {
    basePlanned.set(groupId, baseAmericanoGroupRounds(state, groupId));
    effectivePlanned.set(groupId, americanoGroupRounds(state, groupId));
    if (resolveGroupFinalsConfig(state, groupId).enabled) {
      finalsPending = true;
    }
  }

  const validOverrides = new Map<string, ResolvedOverride>();
  for (const entry of state.scheduleOverrides ?? []) {
    const resolved = resolveOverride(state, entry);
    if (resolved) {
      validOverrides.set(entry.matchId, resolved);
    }
  }

  const seenIds = new Set<string>();
  const games: AmericanoScheduleGame[] = [];
  const inEffectiveScope = (match: Match): boolean =>
    match.stage === undefined && match.roundNumber <= (effectivePlanned.get(grouped ? match.groupId : null) ?? 0);

  for (const match of state.matches) {
    if (inEffectiveScope(match)) {
      seenIds.add(match.id);
      games.push(toGame(match, true));
    }
  }

  // Always simulate the base plan so partial or stale override lists never drop remaining future games.
  let sim: TournamentState = {
    ...state,
    status: state.status === 'completed' ? 'live' : state.status,
    scheduleOverrides: undefined,
  };
  const done = new Set<string | null>();
  for (let step = 0; step < MAX_SIMULATION_STEPS && done.size < groupIds.length; step += 1) {
    sim = settleOpenMatches(sim);
    let progressed = false;
    for (const groupId of groupIds) {
      if (done.has(groupId)) {
        continue;
      }
      const current = currentRoundOf(sim, groupId);
      const limit = basePlanned.get(groupId) ?? 0;
      if (limit < 1 || current >= limit) {
        done.add(groupId);
        continue;
      }
      if (finalsStatus(sim, groupId).inFinals) {
        done.add(groupId);
        continue;
      }
      const generated = generateRound(sim, {
        ...(grouped && groupId !== null ? { groupId } : {}),
        ignoreScheduleOverrides: true,
      });
      if (!generated.ok) {
        continue;
      }
      sim = generated.value.state;
      progressed = true;
      for (const match of generated.value.round.matches) {
        if (seenIds.has(match.id) || match.stage !== undefined) {
          continue;
        }
        const resolved = validOverrides.get(match.id);
        const effective: Match = resolved
          ? {
              ...match,
              roundNumber: resolved.entry.roundNumber,
              courtNumber: resolved.entry.courtNumber,
              teamA: [resolved.teamA[0], resolved.teamA[1]],
              teamB: [resolved.teamB[0], resolved.teamB[1]],
            }
          : match;
        if (inEffectiveScope(effective)) {
          seenIds.add(match.id);
          games.push(toGame(effective, false));
        }
      }
    }
    if (!progressed) {
      break;
    }
  }

  // Include valid overridden matches whose original round already passed (e.g. moved out of Round 1 to a future round).
  for (const resolved of validOverrides.values()) {
    const { entry } = resolved;
    if (seenIds.has(entry.matchId)) {
      continue;
    }
    seenIds.add(entry.matchId);
    games.push({
      key: entry.matchId,
      matchId: entry.matchId,
      groupId: entry.groupId,
      roundNumber: entry.roundNumber,
      courtNumber: entry.courtNumber,
      teamA: [resolved.teamA[0], resolved.teamA[1]],
      teamB: [resolved.teamB[0], resolved.teamB[1]],
      played: false,
      generated: false,
    });
  }

  sortGames(games);
  return { games, finalsPending };
}

/**
 * Detects players (or same-person entries across groups) scheduled in two games in the same time slot,
 * and two games assigned to the same court in the same time slot.
 */
export function detectScheduleConflicts(games: readonly AmericanoScheduleGame[]): ScheduleConflict[] {
  const conflicts: ScheduleConflict[] = [];
  const byRound = new Map<number, AmericanoScheduleGame[]>();
  for (const game of games) {
    const list = byRound.get(game.roundNumber) ?? [];
    list.push(game);
    byRound.set(game.roundNumber, list);
  }
  const seenPlayerPairs = new Set<string>();
  const seenCourtPairs = new Set<string>();
  for (const [roundNumber, roundGames] of byRound.entries()) {
    const ownerByPerson = new Map<string, { playerId: string; matchId: string }>();
    const ownerByCourt = new Map<number, string>();
    for (const game of roundGames) {
      const existingCourtOwner = ownerByCourt.get(game.courtNumber);
      if (existingCourtOwner && existingCourtOwner !== game.matchId) {
        const pairKey = [roundNumber, game.courtNumber, ...[existingCourtOwner, game.matchId].sort()].join('|');
        if (!seenCourtPairs.has(pairKey)) {
          seenCourtPairs.add(pairKey);
          conflicts.push({
            kind: 'court_double_booked',
            roundNumber,
            courtNumber: game.courtNumber,
            matchIds: [existingCourtOwner, game.matchId],
          });
        }
      } else {
        ownerByCourt.set(game.courtNumber, game.matchId);
      }

      for (const playerId of [...game.teamA, ...game.teamB]) {
        const pid = personOf(playerId);
        const existing = ownerByPerson.get(pid);
        if (existing && existing.matchId !== game.matchId) {
          const pairKey = [roundNumber, pid, ...[existing.matchId, game.matchId].sort()].join('|');
          if (!seenPlayerPairs.has(pairKey)) {
            seenPlayerPairs.add(pairKey);
            conflicts.push({
              kind: 'player_double_booked',
              roundNumber,
              personId: pid,
              playerId,
              matchIds: [existing.matchId, game.matchId],
            });
          }
        } else {
          ownerByPerson.set(pid, { playerId, matchId: game.matchId });
        }
      }
    }
  }
  return conflicts.sort((a, b) => {
    if (a.roundNumber !== b.roundNumber) return a.roundNumber - b.roundNumber;
    if (a.kind !== b.kind) return a.kind.localeCompare(b.kind);
    if (a.kind === 'player_double_booked' && b.kind === 'player_double_booked') {
      return a.personId.localeCompare(b.personId);
    }
    if (a.kind === 'court_double_booked' && b.kind === 'court_double_booked') {
      return a.courtNumber - b.courtNumber;
    }
    return 0;
  });
}

function minMovableRoundForGroup(state: TournamentState, groupId: string | null): number {
  const current = currentRoundOf(state, state.groups.length > 0 ? groupId : null);
  return Math.max(1, current);
}

function toOverride(game: AmericanoScheduleGame, roundNumber: number, courtNumber: number): AmericanoScheduleOverride {
  return {
    matchId: game.matchId,
    groupId: game.groupId,
    roundNumber,
    courtNumber,
    teamA: [game.teamA[0], game.teamA[1]],
    teamB: [game.teamB[0], game.teamB[1]],
  };
}

/**
 * Computes a dry-run preview of moving an unplayed Americano game to (targetRound, targetCourt).
 * Does not mutate state. Rejects moves that double-book a player or a court in the same round.
 */
export function planAmericanoScheduleMove(state: TournamentState, request: ScheduleMoveRequest): ScheduleMovePlan {
  if (state.config.format !== 'americano') {
    return { ok: false, reason: 'not_americano' };
  }
  const { matchId, targetRound, targetCourt, strategy } = request;
  if (!Number.isInteger(targetRound) || targetRound < 1 || targetRound > 999) {
    return { ok: false, reason: 'invalid_target' };
  }
  const court = state.courts.find((item) => item.number === targetCourt && !item.closed);
  if (!court) {
    return { ok: false, reason: 'invalid_target' };
  }

  const projection = projectAmericanoSchedule(state);
  const movedGame = projection.games.find((game) => game.matchId === matchId);
  if (!movedGame) {
    return { ok: false, reason: 'game_not_found' };
  }
  if (movedGame.played) {
    return { ok: false, reason: 'game_played' };
  }
  if (movedGame.roundNumber === targetRound && movedGame.courtNumber === targetCourt) {
    return { ok: false, reason: 'same_slot' };
  }
  if (targetRound < minMovableRoundForGroup(state, movedGame.groupId)) {
    return { ok: false, reason: 'past_round' };
  }

  const occupant = projection.games.find(
    (game) => game.matchId !== matchId && game.roundNumber === targetRound && game.courtNumber === targetCourt,
  );
  if (occupant?.played) {
    return { ok: false, reason: 'target_played' };
  }

  const moved: ShiftedGamePreview = {
    game: movedGame,
    fromRound: movedGame.roundNumber,
    fromCourt: movedGame.courtNumber,
    toRound: targetRound,
    toCourt: targetCourt,
  };

  const displaced: ShiftedGamePreview[] = [];
  if (occupant) {
    if (strategy === 'swap') {
      if (movedGame.roundNumber < minMovableRoundForGroup(state, occupant.groupId)) {
        return { ok: false, reason: 'past_round' };
      }
      displaced.push({
        game: occupant,
        fromRound: occupant.roundNumber,
        fromCourt: occupant.courtNumber,
        toRound: movedGame.roundNumber,
        toCourt: movedGame.courtNumber,
      });
    } else {
      // Push later: shift only the contiguous chain on targetCourt starting at targetRound by +1 slot.
      const onCourtByRound = new Map<number, AmericanoScheduleGame>();
      for (const game of projection.games) {
        if (game.matchId !== matchId && game.courtNumber === targetCourt) {
          onCourtByRound.set(game.roundNumber, game);
        }
      }
      let cursor = targetRound;
      while (onCourtByRound.has(cursor)) {
        const entry = onCourtByRound.get(cursor)!;
        if (entry.played) {
          return { ok: false, reason: 'target_played' };
        }
        if (cursor + 1 > 999) {
          return { ok: false, reason: 'invalid_target' };
        }
        displaced.push({
          game: entry,
          fromRound: entry.roundNumber,
          fromCourt: entry.courtNumber,
          toRound: cursor + 1,
          toCourt: targetCourt,
        });
        cursor += 1;
      }
    }
  }

  const changeById = new Map<string, ShiftedGamePreview>();
  changeById.set(moved.game.matchId, moved);
  for (const item of displaced) {
    changeById.set(item.game.matchId, item);
  }

  const resultingGames = sortGames(
    projection.games.map((game) => {
      const change = changeById.get(game.matchId);
      return change ? { ...game, roundNumber: change.toRound, courtNumber: change.toCourt } : { ...game };
    }),
  );

  const conflicts = detectScheduleConflicts(resultingGames);
  if (conflicts.length > 0) {
    return {
      ok: false,
      reason: 'conflict',
      moved,
      displaced,
      occupied: occupant !== undefined,
      strategy,
      resultingGames,
      conflicts,
    };
  }

  // Lock every unplayed game's exact position and teams so later rounds never drift when played out of order.
  const nextOverrideMap = new Map<string, AmericanoScheduleOverride>();
  for (const game of resultingGames) {
    if (!game.played) {
      nextOverrideMap.set(game.matchId, toOverride(game, game.roundNumber, game.courtNumber));
    }
  }
  const nextOverrides = [...nextOverrideMap.values()].sort((a, b) => a.matchId.localeCompare(b.matchId));

  return {
    ok: true,
    moved,
    displaced,
    occupied: occupant !== undefined,
    strategy,
    resultingGames,
    conflicts: [],
    nextOverrides,
  };
}

/**
 * Applies a confirmed Americano game move to `TournamentState`.
 * Persists `scheduleOverrides` and synchronizes already-generated unplayed matches in `state.matches`
 * so that the displayed schedule and the played rounds stay 100% identical.
 */
export function applyAmericanoScheduleMove(
  state: TournamentState,
  request: ScheduleMoveRequest,
): Result<{ state: TournamentState; plan: Extract<ScheduleMovePlan, { ok: true }> }> {
  const plan = planAmericanoScheduleMove(state, request);
  if (!plan.ok) {
    return err('INVALID_STATE', 'cannot move game: ' + plan.reason);
  }
  if (plan.conflicts.length > 0) {
    return err('INVALID_STATE', 'cannot move game: conflict');
  }

  const grouped = state.groups.length > 0;
  const affectedIds = new Set<string>([plan.moved.game.matchId, ...plan.displaced.map((item) => item.game.matchId)]);
  const isWithinCurrentRound = (groupId: string | null, roundNumber: number): boolean => {
    const current = currentRoundOf(state, grouped ? groupId : null);
    return current > 0 && roundNumber <= current;
  };

  // Preserve all settled matches, knockout matches, and untouched unplayed matches.
  const keptMatches: Match[] = [];
  for (const match of state.matches) {
    if (isSettledMatch(match) || match.stage !== undefined || !affectedIds.has(match.id)) {
      keptMatches.push(match);
    }
  }

  // Insert every affected game whose new round is already active (<= currentRound).
  const keptIds = new Set(keptMatches.map((m) => m.id));
  for (const game of plan.resultingGames) {
    if (!affectedIds.has(game.matchId) || game.played || keptIds.has(game.matchId)) {
      continue;
    }
    if (isWithinCurrentRound(game.groupId, game.roundNumber)) {
      keptMatches.push({
        id: game.matchId,
        groupId: game.groupId,
        roundNumber: game.roundNumber,
        courtNumber: game.courtNumber,
        teamA: [game.teamA[0], game.teamA[1]],
        teamB: [game.teamB[0], game.teamB[1]],
        scoreA: null,
        scoreB: null,
        status: 'live',
      });
      keptIds.add(game.matchId);
    }
  }

  keptMatches.sort(
    (a, b) =>
      a.roundNumber - b.roundNumber ||
      a.courtNumber - b.courtNumber ||
      (a.groupId ?? '').localeCompare(b.groupId ?? '') ||
      a.id.localeCompare(b.id),
  );

  const nextState: TournamentState = {
    ...state,
    matches: keptMatches,
    scheduleOverrides: plan.nextOverrides.length > 0 ? plan.nextOverrides : undefined,
  };

  return ok({ state: nextState, plan });
}
