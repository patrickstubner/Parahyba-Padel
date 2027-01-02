import { groupFixedPairing, isStrictMixedGroup } from './gender.ts';
import { compareIds } from './ids.ts';
import { byeCompensationPoints, isFixedTeamConfig } from './options.ts';
import { isPlayedMatch } from './scoring.ts';
import { currentHolderOf, teamKeyLineage } from './substitutePlayer.ts';
import type { Match, Player, StandingRow, TeamStandingRow, TournamentState } from './types.ts';

interface Acc {
  points: number;
  bonus: number;
  diff: number;
  wins: number;
  draws: number;
  losses: number;
  played: number;
}

function emptyAcc(): Acc {
  return { points: 0, bonus: 0, diff: 0, wins: 0, draws: 0, losses: 0, played: 0 };
}

function applyResult(acc: Acc, scored: number, conceded: number, bonus = 0): void {
  acc.points += scored;
  acc.bonus += bonus;
  acc.diff += scored - conceded;
  acc.played += 1;
  if (scored > conceded) acc.wins += 1;
  else if (scored === conceded) acc.draws += 1;
  else acc.losses += 1;
}

/**
 * Returns the Super Mexicano court-win bonus (+2 on the round's top court, +1 on the 2nd court,
 * 0 on lower courts or whenever fewer than 2 courts play in that round/group).
 * Pure and deterministic: respects group court priorities and court setup priority order.
 */
export function superMexicanoCourtBonus(state: TournamentState, match: Match): number {
  if (state.config.format !== 'mexicano' || state.config.mexicanoOption !== 'super_mexicano' || state.config.useElo) {
    return 0;
  }
  const roundCourtSet = new Set<number>();
  for (const item of state.matches) {
    if (item.groupId === match.groupId && item.roundNumber === match.roundNumber) {
      roundCourtSet.add(item.courtNumber);
    }
  }
  if (roundCourtSet.size < 2) {
    return 0;
  }
  const preferred = match.groupId ? (state.courtPriorities[match.groupId] ?? []) : [];
  const prefIndex = new Map<number, number>();
  preferred.forEach((courtNumber, index) => {
    if (!prefIndex.has(courtNumber)) {
      prefIndex.set(courtNumber, index);
    }
  });
  const courtMeta = new Map(state.courts.map((court) => [court.number, court]));
  const orderedCourts = [...roundCourtSet].sort((a, b) => {
    const pa = prefIndex.get(a);
    const pb = prefIndex.get(b);
    if (pa !== undefined && pb !== undefined && pa !== pb) return pa - pb;
    if (pa !== undefined) return -1;
    if (pb !== undefined) return 1;
    const ca = courtMeta.get(a);
    const cb = courtMeta.get(b);
    const prioDiff = (ca?.priority ?? a) - (cb?.priority ?? b);
    return prioDiff !== 0 ? prioDiff : a - b;
  });
  const rank = orderedCourts.indexOf(match.courtNumber);
  if (rank === 0) return 2;
  if (rank === 1) return 1;
  return 0;
}

function placementValuesForStage(match: Match): { winner: number; loser: number } | null {
  switch (match.stage) {
    case 'final':
      return { winner: 1, loser: 2 };
    case 'third_place':
      return { winner: 3, loser: 4 };
    case 'placement': {
      const rank = match.placementRank ?? 5;
      return { winner: rank, loser: rank + 1 };
    }
    case 'semifinal':
      return { winner: 1.5, loser: 3.5 };
    case 'quarterfinal':
      return { winner: 4.5, loser: 5.5 };
    case 'round_of_16':
      return { winner: 8.5, loser: 9.5 };
    case 'round_of_32':
      return { winner: 16.5, loser: 17.5 };
    default:
      return null;
  }
}

function knockoutPlacementByPlayer(matches: readonly Match[]): Map<string, number> {
  const placements = new Map<string, number>();
  const koMatches = matches
    .filter(
      (match) =>
        match.stage !== undefined &&
        isPlayedMatch(match) &&
        match.scoreA !== null &&
        match.scoreB !== null &&
        match.scoreA !== match.scoreB,
    )
    .sort((a, b) => a.roundNumber - b.roundNumber);

  for (const match of koMatches) {
    const values = placementValuesForStage(match);
    if (!values || match.scoreA === null || match.scoreB === null) continue;
    const winTeam = match.scoreA > match.scoreB ? match.teamA : match.teamB;
    const loseTeam = match.scoreA > match.scoreB ? match.teamB : match.teamA;
    for (const id of winTeam) placements.set(id, values.winner);
    for (const id of loseTeam) placements.set(id, values.loser);
  }
  return placements;
}

function knockoutPlacementByTeam(
  matches: readonly Match[],
  teamOfPlayer: ReadonlyMap<string, string>,
): Map<string, number> {
  const placements = new Map<string, number>();
  const koMatches = matches
    .filter(
      (match) =>
        match.stage !== undefined &&
        isPlayedMatch(match) &&
        match.scoreA !== null &&
        match.scoreB !== null &&
        match.scoreA !== match.scoreB,
    )
    .sort((a, b) => a.roundNumber - b.roundNumber);

  for (const match of koMatches) {
    const values = placementValuesForStage(match);
    if (!values || match.scoreA === null || match.scoreB === null) continue;
    const winTeam = match.scoreA > match.scoreB ? match.teamA : match.teamB;
    const loseTeam = match.scoreA > match.scoreB ? match.teamB : match.teamA;
    const winKey = teamOfPlayer.get(winTeam[0]);
    const loseKey = teamOfPlayer.get(loseTeam[0]);
    if (winKey) placements.set(winKey, values.winner);
    if (loseKey) placements.set(loseKey, values.loser);
  }
  return placements;
}

function sortStandings<T extends StandingRow>(rows: T[], placements?: ReadonlyMap<string, number>): T[] {
  return rows
    .sort((a, b) => {
      if (placements && placements.size > 0) {
        const pa = placements.get(a.playerId) ?? Number.POSITIVE_INFINITY;
        const pb = placements.get(b.playerId) ?? Number.POSITIVE_INFINITY;
        if (pa !== pb) return pa - pb;
      }
      return (
        b.points - a.points ||
        b.diff - a.diff ||
        b.wins - a.wins ||
        a.name.localeCompare(b.name, 'en') ||
        compareIds(a.playerId, b.playerId)
      );
    })
    .map((row, index) => ({ ...row, rank: index + 1 }));
}

function groupKeyOf(player: Player, grouped: boolean): string {
  return grouped ? (player.groupId ?? '') : '';
}

function computeStandingsInternal(
  state: TournamentState,
  groupId: string | null | undefined,
  includeKnockout: boolean,
  roundFilter?: ReadonlySet<number>,
): StandingRow[] {
  const grouped = state.groups.length > 0;
  const players = state.players.filter((player) => {
    if (!player.active) return false;
    if (groupId === undefined) return true;
    if (groupId === null) return player.groupId === null;
    return player.groupId === groupId;
  });

  const map = new Map<string, Acc>();
  for (const player of players) {
    map.set(player.id, emptyAcc());
  }

  // When standings are computed for one group, only matches played in that group count,
  // so results of a player who moved groups stay with the group where they were played.
  const scopeMatches =
    grouped && groupId !== undefined
      ? state.matches.filter((match) => (groupId === null ? match.groupId === null : match.groupId === groupId))
      : state.matches;
  const stageMatches = includeKnockout
    ? scopeMatches
    : scopeMatches.filter((match) => match.stage === undefined);
  const relevantMatches = roundFilter
    ? stageMatches.filter((match) => roundFilter.has(match.roundNumber))
    : stageMatches;

  for (const match of relevantMatches) {
    if (!isPlayedMatch(match) || match.scoreA === null || match.scoreB === null) {
      continue;
    }
    const winBonus = match.scoreA !== match.scoreB ? superMexicanoCourtBonus(state, match) : 0;
    const bonusA = match.scoreA > match.scoreB ? winBonus : 0;
    const bonusB = match.scoreB > match.scoreA ? winBonus : 0;
    for (const playerId of match.teamA) {
      const acc = map.get(playerId);
      if (acc) applyResult(acc, match.scoreA, match.scoreB, bonusA);
    }
    for (const playerId of match.teamB) {
      const acc = map.get(playerId);
      if (acc) applyResult(acc, match.scoreB, match.scoreA, bonusB);
    }
  }

  const byePts = byeCompensationPoints(state.config.format, state.config.targetValue);
  const maxPlayed = new Map<string, number>();
  if (byePts > 0) {
    for (const player of players) {
      const acc = map.get(player.id);
      if (!acc) continue;
      const key = groupKeyOf(player, grouped);
      maxPlayed.set(key, Math.max(maxPlayed.get(key) ?? 0, acc.played));
    }
  }

  const rows: StandingRow[] = players.map((player) => {
    const acc = map.get(player.id) ?? emptyAcc();
    const compensation =
      byePts > 0 ? Math.max(0, (maxPlayed.get(groupKeyOf(player, grouped)) ?? 0) - acc.played) * byePts : 0;
    return {
      rank: 0,
      playerId: player.id,
      name: player.name,
      groupId: player.groupId,
      points: acc.points + acc.bonus + compensation,
      realPoints: acc.points,
      bonus: acc.bonus,
      diff: acc.diff,
      wins: acc.wins,
      draws: acc.draws,
      losses: acc.losses,
      played: acc.played,
      compensation,
    };
  });

  const placements = includeKnockout ? knockoutPlacementByPlayer(relevantMatches) : undefined;
  return sortStandings(rows, placements);
}

export function computeStandings(state: TournamentState, groupId?: string | null): StandingRow[] {
  return computeStandingsInternal(state, groupId, true);
}

export function computeGroupStandings(state: TournamentState, groupId?: string | null): StandingRow[] {
  return computeStandingsInternal(state, groupId, false);
}

export function computeDayStandings(
  state: TournamentState,
  roundNumbers: ReadonlySet<number>,
  groupId?: string | null,
): StandingRow[] {
  return computeStandingsInternal(state, groupId, true, roundNumbers);
}

export function fixedTeamsOf(playerIds: readonly string[]): Array<[string, string]> {
  const teams: Array<[string, string]> = [];
  for (let i = 0; i + 1 < playerIds.length; i += 2) {
    const a = playerIds[i];
    const b = playerIds[i + 1];
    if (a && b) {
      teams.push([a, b]);
    }
  }
  return teams;
}

/**
 * Public and TV data omit player gender. New snapshots publish Mixed teams as adjacent players.
 * If the latest round shows different teams (an older published order), restore teams from matches.
 */
function publicMixedTeams(state: TournamentState, groupId: string, list: string[]): Array<[string, string]> {
  const published = fixedTeamsOf(list);
  const matches = state.matches.filter((match) => match.groupId === groupId);
  if (matches.length === 0) return published;

  const active = new Set(list);
  const keyOf = (a: string, b: string) => (a < b ? a + '|' + b : b + '|' + a);
  const publishedKeys = new Set(published.map(([a, b]) => keyOf(a, b)));
  const currentSide = (side: readonly [string, string]): [string, string] => [
    currentHolderOf(state, side[0]),
    currentHolderOf(state, side[1]),
  ];
  const latestRound = Math.max(...matches.map((match) => match.roundNumber));
  const conflicts = matches
    .filter((match) => match.roundNumber === latestRound)
    .flatMap((match) => [currentSide(match.teamA), currentSide(match.teamB)])
    .some(([a, b]) => active.has(a) && active.has(b) && !publishedKeys.has(keyOf(a, b)));
  if (!conflicts) return published;

  const position = new Map(list.map((id, index) => [id, index]));
  const used = new Set<string>();
  const teams: Array<[string, string]> = [];
  const add = (a: string, b: string) => {
    if (a === b || !active.has(a) || !active.has(b) || used.has(a) || used.has(b)) return;
    used.add(a);
    used.add(b);
    teams.push((position.get(a) ?? 0) <= (position.get(b) ?? 0) ? [a, b] : [b, a]);
  };
  const newest = matches
    .map((match, index) => ({ match, index }))
    .sort((a, b) => b.match.roundNumber - a.match.roundNumber || b.index - a.index);
  for (const { match } of newest) {
    for (const side of [match.teamA, match.teamB]) {
      const [a, b] = currentSide(side);
      add(a, b);
    }
  }
  for (const [a, b] of published) add(a, b);
  return teams.sort((a, b) => (position.get(a[0]) ?? 0) - (position.get(b[0]) ?? 0));
}

function computeTeamStandingsInternal(
  state: TournamentState,
  groupId: string | null | undefined,
  includeKnockout: boolean,
  roundFilter?: ReadonlySet<number>,
): TeamStandingRow[] {
  const grouped = state.groups.length > 0;
  const groups = grouped
    ? groupId
      ? state.groups.filter((group) => group.id === groupId)
      : state.groups
    : [{ id: '', name: '' }];

  const teamDefs: Array<{ key: string; label: string; ids: [string, string]; groupId: string | null }> = [];
  const teamOfPlayer = new Map<string, string>();
  const nameOf = new Map(state.players.map((player) => [player.id, player.name]));

  for (const group of groups) {
    const list = state.players
      .filter((player) => player.active && (grouped ? player.groupId === group.id : true))
      .map((player) => player.id);
    const teams =
      grouped && isStrictMixedGroup(state, group.id)
        ? isFixedTeamConfig(state.config) && !state.players.some((player) => player.groupId === group.id && player.gender)
          ? publicMixedTeams(state, group.id, list)
          : groupFixedPairing(state, group.id, list).pairs
        : fixedTeamsOf(list);
    for (const ids of teams) {
      const key = ids[0] < ids[1] ? `${ids[0]}|${ids[1]}` : `${ids[1]}|${ids[0]}`;
      const label = `${nameOf.get(ids[0]) ?? ids[0]} / ${nameOf.get(ids[1]) ?? ids[1]}`;
      teamDefs.push({
        key,
        label,
        ids,
        groupId: grouped ? group.id : null,
      });
      teamOfPlayer.set(ids[0], key);
      teamOfPlayer.set(ids[1], key);
    }
  }
  const teamKeyOfPlayer = teamKeyLineage(state, teamOfPlayer);
  const teamKeyOfSide = (side: readonly string[]): string | undefined => {
    for (const id of side) {
      const key = teamKeyOfPlayer.get(id);
      if (key) return key;
    }
    return undefined;
  };

  const map = new Map<string, Acc>();
  for (const team of teamDefs) {
    map.set(team.key, emptyAcc());
  }

  // When standings are computed for one group, only matches played in that group count,
  // so results of a player who moved groups stay with the group where they were played.
  const scopeMatches =
    grouped && groupId !== undefined
      ? state.matches.filter((match) => (groupId === null ? match.groupId === null : match.groupId === groupId))
      : state.matches;
  const stageMatches = includeKnockout
    ? scopeMatches
    : scopeMatches.filter((match) => match.stage === undefined);
  const relevantMatches = roundFilter
    ? stageMatches.filter((match) => roundFilter.has(match.roundNumber))
    : stageMatches;

  for (const match of relevantMatches) {
    if (!isPlayedMatch(match) || match.scoreA === null || match.scoreB === null) {
      continue;
    }
    const keyA = teamKeyOfSide(match.teamA);
    const keyB = teamKeyOfSide(match.teamB);
    if (keyA) {
      const acc = map.get(keyA);
      if (acc) applyResult(acc, match.scoreA, match.scoreB);
    }
    if (keyB) {
      const acc = map.get(keyB);
      if (acc) applyResult(acc, match.scoreB, match.scoreA);
    }
  }

  const byePts = byeCompensationPoints(state.config.format, state.config.targetValue);
  const maxPlayed = new Map<string, number>();
  if (byePts > 0) {
    for (const team of teamDefs) {
      const acc = map.get(team.key);
      if (!acc) continue;
      const key = grouped ? (team.groupId ?? '') : '';
      maxPlayed.set(key, Math.max(maxPlayed.get(key) ?? 0, acc.played));
    }
  }

  const rows: TeamStandingRow[] = teamDefs.map((team) => {
    const acc = map.get(team.key) ?? emptyAcc();
    const compensation =
      byePts > 0 ? Math.max(0, (maxPlayed.get(grouped ? (team.groupId ?? '') : '') ?? 0) - acc.played) * byePts : 0;
    return {
      rank: 0,
      playerId: team.key,
      name: team.label,
      groupId: team.groupId,
      playerIds: team.ids,
      points: acc.points + compensation,
      realPoints: acc.points,
      bonus: 0,
      diff: acc.diff,
      wins: acc.wins,
      draws: acc.draws,
      losses: acc.losses,
      played: acc.played,
      compensation,
    };
  });

  const placements = includeKnockout ? knockoutPlacementByTeam(relevantMatches, teamKeyOfPlayer) : undefined;
  return sortStandings(rows, placements);
}

export function computeTeamStandings(state: TournamentState, groupId?: string | null): TeamStandingRow[] {
  return computeTeamStandingsInternal(state, groupId, true);
}

export function computeGroupTeamStandings(state: TournamentState, groupId?: string | null): TeamStandingRow[] {
  return computeTeamStandingsInternal(state, groupId, false);
}

export function computeTeamDayStandings(
  state: TournamentState,
  roundNumbers: ReadonlySet<number>,
  groupId?: string | null,
): TeamStandingRow[] {
  return computeTeamStandingsInternal(state, groupId, true, roundNumbers);
}

export function playedCountMap(standings: readonly StandingRow[]): Map<string, number> {
  return new Map(standings.map((row) => [row.playerId, row.played]));
}

export function rankIndexMap(standings: readonly StandingRow[]): Map<string, number> {
  return new Map(standings.map((row, index) => [row.playerId, index]));
}

export function pointsMap(standings: readonly StandingRow[]): Map<string, number> {
  return new Map(standings.map((row) => [row.playerId, row.points]));
}
