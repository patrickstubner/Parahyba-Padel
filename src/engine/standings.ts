import { compareIds } from './ids.ts';
import { byeCompensationPoints } from './options.ts';
import { isPlayedMatch } from './scoring.ts';
import type { Player, StandingRow, TeamStandingRow, TournamentState } from './types.ts';

interface Acc {
  points: number;
  diff: number;
  wins: number;
  draws: number;
  losses: number;
  played: number;
}

function emptyAcc(): Acc {
  return { points: 0, diff: 0, wins: 0, draws: 0, losses: 0, played: 0 };
}

function applyResult(acc: Acc, scored: number, conceded: number): void {
  acc.points += scored;
  acc.diff += scored - conceded;
  acc.played += 1;
  if (scored > conceded) acc.wins += 1;
  else if (scored === conceded) acc.draws += 1;
  else acc.losses += 1;
}

function sortStandings<T extends StandingRow>(rows: T[]): T[] {
  return rows
    .sort(
      (a, b) =>
        b.points - a.points ||
        b.diff - a.diff ||
        b.wins - a.wins ||
        a.name.localeCompare(b.name, 'en') ||
        compareIds(a.playerId, b.playerId),
    )
    .map((row, index) => ({ ...row, rank: index + 1 }));
}

function groupKeyOf(player: Player, grouped: boolean): string {
  return grouped ? (player.groupId ?? '') : '';
}

export function computeStandings(state: TournamentState, groupId?: string | null): StandingRow[] {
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

  for (const match of state.matches) {
    if (!isPlayedMatch(match) || match.scoreA === null || match.scoreB === null) {
      continue;
    }
    for (const playerId of match.teamA) {
      const acc = map.get(playerId);
      if (acc) applyResult(acc, match.scoreA, match.scoreB);
    }
    for (const playerId of match.teamB) {
      const acc = map.get(playerId);
      if (acc) applyResult(acc, match.scoreB, match.scoreA);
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
      points: acc.points + compensation,
      realPoints: acc.points,
      diff: acc.diff,
      wins: acc.wins,
      draws: acc.draws,
      losses: acc.losses,
      played: acc.played,
      compensation,
    };
  });

  return sortStandings(rows);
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

export function computeTeamStandings(state: TournamentState, groupId?: string | null): TeamStandingRow[] {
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
    for (const ids of fixedTeamsOf(list)) {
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

  const map = new Map<string, Acc>();
  for (const team of teamDefs) {
    map.set(team.key, emptyAcc());
  }

  for (const match of state.matches) {
    if (!isPlayedMatch(match) || match.scoreA === null || match.scoreB === null) {
      continue;
    }
    const keyA = teamOfPlayer.get(match.teamA[0]);
    const keyB = teamOfPlayer.get(match.teamB[0]);
    if (keyA) {
      const acc = map.get(keyA);
      if (acc) applyResult(acc, match.scoreA, match.scoreB);
    }
    if (keyB) {
      const acc = map.get(keyB);
      if (acc) applyResult(acc, match.scoreB, match.scoreA);
    }
  }

  const rows: TeamStandingRow[] = teamDefs.map((team) => {
    const acc = map.get(team.key) ?? emptyAcc();
    return {
      rank: 0,
      playerId: team.key,
      name: team.label,
      groupId: team.groupId,
      playerIds: team.ids,
      points: acc.points,
      realPoints: acc.points,
      diff: acc.diff,
      wins: acc.wins,
      draws: acc.draws,
      losses: acc.losses,
      played: acc.played,
      compensation: 0,
    };
  });

  return sortStandings(rows);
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
