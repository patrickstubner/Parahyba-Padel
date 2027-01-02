import { groupDisplayName } from '../lib/groupDisplayName.ts';
import { useState } from 'react';
import type { CopyBundle } from '../i18n.ts';
import { computeDayStandings, computeStandings, computeTeamDayStandings, computeTeamStandings, isFixedTeamConfig } from '../engine/index.ts';
import { drawsPossible } from '../engine/scoring.ts';
import type { StandingRow, TournamentDay, TournamentState } from '../engine/types.ts';
import type { TournamentPhase } from '../state/storage.ts';
import { GroupBadge, GroupColorDot } from './GroupBadge.tsx';
import { groupColorOf } from '../lib/groupColors.ts';

interface StandingsTableProps {
  copy: CopyBundle;
  state: TournamentState;
  phase: TournamentPhase;
  scheduleDays?: readonly TournamentDay[];
  dayRoundsForGroup?: (groupId: string | null) => ReadonlyMap<number, ReadonlySet<number>>;
}

function rowsFor(
  state: TournamentState,
  groupId?: string | null,
  dayRounds?: ReadonlySet<number> | null,
): StandingRow[] {
  if (dayRounds) {
    if (isFixedTeamConfig(state.config)) {
      return computeTeamDayStandings(state, dayRounds, groupId);
    }
    return computeDayStandings(state, dayRounds, groupId);
  }
  if (isFixedTeamConfig(state.config)) {
    return computeTeamStandings(state, groupId);
  }
  return computeStandings(state, groupId);
}

export function StandingsTable({ copy, state, phase, scheduleDays, dayRoundsForGroup }: StandingsTableProps) {
  const grouped = state.groups.length > 0;
  const [filter, setFilter] = useState('all');
  const [dayFilter, setDayFilter] = useState<'all' | number>('all');
  const multiDay = Array.isArray(scheduleDays) && scheduleDays.length >= 2;
  const activeDayFilter =
    multiDay && typeof dayFilter === 'number' && scheduleDays.some((day) => day.dayNumber === dayFilter)
      ? dayFilter
      : 'all';
  const showDraw =
    drawsPossible(state.config.scoreMode, state.config.targetValue) ||
    state.matches.some((match) => match.scoreA !== null && match.scoreA === match.scoreB && (match.scoreA ?? 0) > 0);
  const teamMode = isFixedTeamConfig(state.config);
  const showBonus =
    state.config.format === 'mexicano' &&
    state.config.mexicanoOption === 'super_mexicano' &&
    !state.config.useElo;
  const unit = state.config.scoreUnit === 'points' ? copy.points : copy.gamesUnit;
  const baseTitle = grouped
    ? `${phase === 'finished' ? copy.finalTables : phase === 'upcoming' ? copy.startTables : copy.liveTables} · ${copy.perGroup}`
    : phase === 'finished'
      ? copy.finalTable
      : phase === 'upcoming'
        ? copy.startTable
        : copy.liveTable;
  const title = multiDay
    ? `${baseTitle} · ${activeDayFilter === 'all' ? copy.multiDayOverall : copy.multiDayDayLabel.replace('{n}', String(activeDayFilter))}`
    : baseTitle;
  const groups = grouped ? (filter === 'all' ? state.groups : state.groups.filter((group) => group.id === filter)) : [{ id: '', name: '' }];

  const zero = (rows: StandingRow[]) =>
    phase === 'upcoming'
      ? rows.map((row) => ({ ...row, points: 0, realPoints: 0, bonus: 0, diff: 0, wins: 0, draws: 0, losses: 0, played: 0, compensation: 0 }))
      : rows;

  return (
    <section className="pp-card pp-stand" data-standings="1">
      <div style={{ fontSize: 16, fontWeight: 900, fontStyle: 'italic', color: '#FF9B1A', marginBottom: showBonus ? 4 : 8 }}>{title}</div>
      {showBonus ? (
        <div className="pp-hint" data-super-mexicano-note="1" style={{ marginBottom: 8 }}>
          {copy.superMexicanoBonusNote}
        </div>
      ) : null}
      {multiDay ? (
        <div className="pp-pills" data-standings-day-pills="1" role="group" aria-label={copy.multiDayStandingsOverallLabel} style={{ marginBottom: 8 }}>
          <button
            type="button"
            className={activeDayFilter === 'all' ? 'pp-pill is-active' : 'pp-pill'}
            data-standings-day="all"
            aria-pressed={activeDayFilter === 'all'}
            onClick={() => setDayFilter('all')}
          >
            {copy.multiDayOverall}
          </button>
          {scheduleDays.map((day) => (
            <button
              key={day.dayNumber}
              type="button"
              className={activeDayFilter === day.dayNumber ? 'pp-pill is-active' : 'pp-pill'}
              data-standings-day={day.dayNumber}
              aria-pressed={activeDayFilter === day.dayNumber}
              onClick={() => setDayFilter(day.dayNumber)}
            >
              {copy.multiDayDayLabel.replace('{n}', String(day.dayNumber))}
            </button>
          ))}
        </div>
      ) : null}
      {grouped ? (
        <div className="pp-pills" data-group-pills="1" style={{ marginBottom: 8 }}>
          <button type="button" className={filter === 'all' ? 'pp-pill is-active' : 'pp-pill'} onClick={() => setFilter('all')}>
            {copy.allFilter}
          </button>
          {state.groups.map((group) => (
            <button key={group.id} type="button" className={filter === group.id ? 'pp-pill is-active' : 'pp-pill'} title={groupDisplayName(group, copy)} onClick={() => setFilter(group.id)}>
              <GroupColorDot color={groupColorOf(state.groups, group.id)} />
              {groupDisplayName(group, copy)}
            </button>
          ))}
        </div>
      ) : null}
      {groups.map((group) => {
        const dayRounds =
          activeDayFilter === 'all'
            ? null
            : (dayRoundsForGroup?.(grouped ? group.id : null).get(activeDayFilter) ?? new Set<number>());
        const rows = zero(rowsFor(state, grouped ? group.id : undefined, dayRounds));
        const dayEmpty = activeDayFilter !== 'all' && phase !== 'upcoming' && rows.every((row) => row.played === 0);
        return (
          <div key={group.id || 'open'} style={grouped ? { border: '1.5px solid rgba(247, 136, 18, 0.4)', borderRadius: 10, overflow: 'hidden', marginBottom: 8 } : undefined}>
            {grouped ? (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, minWidth: 0, padding: '5px 8px', background: 'rgba(247, 136, 18, 0.12)' }}>
                <GroupBadge copy={copy} name={group.name} genderCategory={group.genderCategory} color={groupColorOf(state.groups, group.id)} testId={group.id} />
                <span style={{ background: '#F78812', color: '#051338', fontWeight: 900, fontSize: 11, padding: '1px 8px', borderRadius: 999, flexShrink: 0 }}>
                  {state.players.filter((player) => player.groupId === group.id).length} {copy.playersWord}
                </span>
              </div>
            ) : null}
            {dayEmpty ? (
              <div className="pp-hint" data-standings-day-empty={activeDayFilter} style={{ padding: '6px 8px 2px' }}>
                {copy.multiDayNoMatchesYet}
              </div>
            ) : null}
            <div
              className={
                'pp-stand-scroll' + (grouped ? (filter === 'all' ? ' pp-gscroll' : ' pp-gscroll pp-gscroll-single') : '')
              }
            >
              <table>
                <thead>
                  <tr style={{ color: '#C9D8F5' }}>
                    <th>#</th>
                    <th>{teamMode ? copy.team : copy.player}</th>
                    <th className="pp-num">{unit}</th>
                    {showBonus ? (
                      <th className="pp-num" data-col-bonus="1" title={copy.bonusPoints} aria-label={copy.bonusPoints}>
                        {copy.bonusShort}
                      </th>
                    ) : null}
                    <th className="pp-num">+/−</th>
                    <th className="pp-num" title={copy.wins} aria-label={copy.wins}>
                      {copy.winsShort}
                    </th>
                    {showDraw ? (
                      <th className="pp-num" title={copy.draws} aria-label={copy.draws}>
                        {copy.drawsShort}
                      </th>
                    ) : null}
                    <th className="pp-num" title={copy.losses} aria-label={copy.losses}>
                      {copy.lossesShort}
                    </th>
                    <th className="pp-num" data-col-played="1" title={copy.played} aria-label={copy.played}>
                      {copy.playedShort}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.playerId} style={{ background: phase !== 'upcoming' && row.rank <= 3 ? 'rgba(247, 136, 18, 0.1)' : 'transparent' }}>
                      <td style={{ fontWeight: 800, color: row.rank === 1 && phase !== 'upcoming' ? '#D8F028' : '#FF9B1A' }}>{row.rank}.</td>
                      <td className="pp-ellipsis">{row.name}</td>
                      <td className="pp-num" style={{ fontWeight: 900 }}>
                        {row.points}
                        {phase !== 'upcoming' && row.compensation > 0 ? (
                          <span style={{ marginLeft: 3, fontSize: '0.78em', color: '#FF9B1A' }}>(+{row.compensation})</span>
                        ) : null}
                      </td>
                      {showBonus ? (
                        <td
                          className="pp-num"
                          data-cell-bonus="1"
                          style={{ fontWeight: row.bonus > 0 ? 800 : 500, color: row.bonus > 0 ? '#D8F028' : '#C9D8F5' }}
                        >
                          {row.bonus > 0 ? `+${row.bonus}` : '0'}
                        </td>
                      ) : null}
                      <td className="pp-num">{row.diff > 0 ? `+${row.diff}` : row.diff}</td>
                      <td className="pp-num">{row.wins}</td>
                      {showDraw ? <td className="pp-num">{row.draws}</td> : null}
                      <td className="pp-num">{row.losses}</td>
                      <td className="pp-num" data-cell-played="1">
                        {row.played}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        );
      })}
    </section>
  );
}
