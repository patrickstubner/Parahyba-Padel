import { groupDisplayName, groupDisplayNameById } from '../lib/groupDisplayName.ts';
import { useMemo, useState } from 'react';
import type { CopyBundle } from '../i18n.ts';
import {
  computeAmericanoRoundEtas,
  computeMultiDayRoundSchedule,
  computeStandings,
  computeTeamStandings,
  finalsStatus,
  generateAllGroupRounds,
  generateRound,
  isFixedTeamConfig,
  stableMultiDayPlannedRounds,
} from '../engine/index.ts';
import { knockoutStageLabel } from './finalsLabels.ts';
import { GroupBadge, GroupColorDot } from './GroupBadge.tsx';
import { groupColorOf } from '../lib/groupColors.ts';
import { isMultiDaySchedule } from '../lib/scheduleDays.ts';
import type { Match, StandingRow, TournamentState } from '../engine/types.ts';
import { OPEN_GROUP_KEY } from '../engine/types.ts';
import { livestreamHref } from '../lib/livestream.ts';
import type { StoredTournament } from '../state/storage.ts';
import { sortMatchesByCourtSetup } from '../lib/displayOrder.ts';
import type { PublicSponsor } from '../lib/sponsors.ts';
import { TvSponsorFooter } from './TvSponsorFooter.tsx';

interface TvScreenProps {
  copy: CopyBundle;
  tournament: StoredTournament;
  sponsors?: readonly PublicSponsor[];
}

function playerName(state: TournamentState, playerId: string): string {
  return state.players.find((player) => player.id === playerId)?.name ?? playerId;
}

function currentRound(state: TournamentState, groupId: string | null): number {
  return state.groupRounds[groupId ?? OPEN_GROUP_KEY] ?? 0;
}

function rowsFor(state: TournamentState, groupId?: string | null): StandingRow[] {
  if (isFixedTeamConfig(state.config)) {
    return computeTeamStandings(state, groupId);
  }
  return computeStandings(state, groupId);
}

export function TvScreen({ copy, tournament, sponsors }: TvScreenProps) {
  const tvSponsors = sponsors ?? tournament.sponsors ?? [];
  const state = tournament.engine;
  const grouped = state.groups.length > 0;
  const multiGroup = state.groups.length > 1;
  const [groupFilter, setGroupFilter] = useState('all');
  const round = currentRound(state, grouped ? (groupFilter !== 'all' ? groupFilter : state.groups[0]?.id ?? null) : null);
  const unit = state.config.scoreUnit === 'points' ? copy.points : copy.gamesUnit;
  const teamMode = isFixedTeamConfig(state.config);
  const groupLabel = grouped && groupFilter !== 'all' ? (groupDisplayNameById(state.groups, groupFilter, copy) ?? copy.allGroups) : grouped ? copy.allGroups : '';

  const liveMatches = state.matches.filter((match) => {
    const matchRound = currentRound(state, match.groupId);
    if (match.roundNumber !== matchRound) {
      return false;
    }
    if (match.groupId !== null && state.waitingGroups?.includes(match.groupId)) {
      return false;
    }
    if (grouped && groupFilter !== 'all') {
      return match.groupId === groupFilter;
    }
    return true;
  });

  const activeStage = useMemo(() => {
    const stages = liveMatches.map((match) => match.stage).filter((stage): stage is NonNullable<Match['stage']> => stage !== undefined);
    if (stages.length === 0) return null;
    if (stages.includes('final')) return 'final';
    if (stages.includes('semifinal')) return 'semifinal';
    if (stages.includes('quarterfinal')) return 'quarterfinal';
    if (stages.includes('round_of_16')) return 'round_of_16';
    if (stages.includes('round_of_32')) return 'round_of_32';
    if (stages.includes('third_place')) return 'third_place';
    return 'placement';
  }, [liveMatches]);

  const tvFinals = useMemo(
    () => finalsStatus(state, grouped ? (groupFilter !== 'all' ? groupFilter : (state.groups[0]?.id ?? null)) : null),
    [groupFilter, grouped, state],
  );

  const standings = useMemo(() => {
    if (!grouped || groupFilter === 'all') {
      return rowsFor(state);
    }
    return rowsFor(state, groupFilter);
  }, [groupFilter, grouped, state]);

  const multiDay = isMultiDaySchedule(tournament.scheduleDays);

  const tvMultiDay = useMemo(() => {
    if (!multiDay) {
      return null;
    }
    const targetGroupId = grouped ? (groupFilter !== 'all' ? groupFilter : (state.groups[0]?.id ?? null)) : null;
    const nextRoundNum = (round || 1) + 1;
    const maxMatchRound = state.matches
      .filter((match) => (targetGroupId === null ? match.groupId === null : match.groupId === targetGroupId))
      .reduce((max, match) => Math.max(max, match.roundNumber), 0);
    const planned = stableMultiDayPlannedRounds(state, targetGroupId);
    const maxR = Math.max(1, nextRoundNum, maxMatchRound, planned ?? 0);
    const roundNumbers = Array.from({ length: maxR }, (_, idx) => idx + 1);
    return computeMultiDayRoundSchedule({
      config: state.config,
      state,
      groupId: targetGroupId,
      eventDate: tournament.eventDate,
      startTime: tournament.startTime,
      endTime: tournament.endTime,
      scheduleDays: tournament.scheduleDays,
      phase: tournament.phase,
      currentRound: round || 1,
      roundNumbers,
      startedAt: tournament.startedAt,
      roundCompletedAt: tournament.roundCompletedAt,
    });
  }, [
    groupFilter,
    grouped,
    multiDay,
    round,
    state,
    tournament.endTime,
    tournament.eventDate,
    tournament.phase,
    tournament.roundCompletedAt,
    tournament.scheduleDays,
    tournament.startTime,
    tournament.startedAt,
  ]);

  const tvNextEta = useMemo(() => {
    if (tournament.phase !== 'live' || multiGroup) {
      return null as string | null;
    }
    const nextRoundNum = (round || 1) + 1;
    if (tvMultiDay) {
      const slot = tvMultiDay.slots[nextRoundNum];
      if (!slot) return null;
      return `${copy.multiDayDayLabel.replace('{n}', String(slot.dayNumber))} · ${copy.etaApproxTime.replace('{time}', slot.time)}`;
    }
    if (state.config.format !== 'americano') {
      return null as string | null;
    }
    const targetGroupId = grouped ? (groupFilter !== 'all' ? groupFilter : (state.groups[0]?.id ?? null)) : null;
    const eta = computeAmericanoRoundEtas({
      state,
      groupId: targetGroupId,
      eventDate: tournament.eventDate,
      startTime: tournament.startTime,
      endTime: tournament.endTime,
      scheduleDays: tournament.scheduleDays,
      phase: tournament.phase,
      roundNumbers: [nextRoundNum],
      startedAt: tournament.startedAt,
      roundCompletedAt: tournament.roundCompletedAt,
    });
    const time = eta.times[nextRoundNum];
    return time ? copy.etaApproxTime.replace('{time}', time) : null;
  }, [
    copy.etaApproxTime,
    copy.multiDayDayLabel,
    groupFilter,
    grouped,
    multiGroup,
    round,
    state,
    tournament.endTime,
    tournament.eventDate,
    tournament.phase,
    tournament.roundCompletedAt,
    tournament.scheduleDays,
    tournament.startTime,
    tournament.startedAt,
    tvMultiDay,
  ]);

  const standingsGroups: Array<{ id: string; name: string } | null> = multiGroup
    ? groupFilter === 'all'
      ? state.groups
      : state.groups.filter((group) => group.id === groupFilter)
    : [null];

  const groupNameOf = (groupId: string | null): string | null =>
    multiGroup && groupId !== null ? (groupDisplayNameById(state.groups, groupId, copy) ?? null) : null;

  const preview = useMemo(() => {
    if (tournament.phase !== 'live') {
      return [] as Match[];
    }
    if (!grouped) {
      const generated = generateRound(state);
      return generated.ok ? generated.value.round.matches : [];
    }
    const generated = generateAllGroupRounds(state);
    if (!generated.ok) {
      return [] as Match[];
    }
    const matches = generated.value.rounds.flatMap((item) => item.matches);
    if (groupFilter === 'all') {
      return matches;
    }
    return matches.filter((match) => match.groupId === groupFilter);
  }, [groupFilter, grouped, state, tournament.phase]);

  const tvDayBadgeText =
    tvMultiDay && tvMultiDay.days.length >= 2
      ? copy.multiDayOfTotal
          .replace('{day}', String(tvMultiDay.currentDay))
          .replace('{total}', String(tvMultiDay.days.length))
      : null;

  return (
    <div data-tv-mode="1" className={tvSponsors.length > 0 ? 'pp-tv-has-sponsors' : undefined}>
      {multiGroup ? (
        <div
          className={state.groups.length > 3 ? 'pp-tv-group-filter is-compact' : 'pp-tv-group-filter'}
          data-tv-group-filter="1"
          role="group"
          aria-label={copy.tvGroupFilterLabel}
        >
          <div className="pp-tv-group-pills" data-tv-group-pills="1">
            <button
              type="button"
              className={groupFilter === 'all' ? 'pp-pill is-active' : 'pp-pill'}
              aria-pressed={groupFilter === 'all'}
              onClick={() => setGroupFilter('all')}
            >
              {copy.allGroups}
            </button>
            {state.groups.map((group) => (
              <button
                key={group.id}
                type="button"
                className={groupFilter === group.id ? 'pp-pill is-active' : 'pp-pill'}
                aria-pressed={groupFilter === group.id}
                title={groupDisplayName(group, copy)}
                onClick={() => setGroupFilter(group.id)}
              >
                <GroupColorDot color={groupColorOf(state.groups, group.id)} />
                {groupDisplayName(group, copy)}
              </button>
            ))}
          </div>
          <div className="pp-tv-group-compact" data-tv-group-compact="1">
            <button
              type="button"
              className={groupFilter === 'all' ? 'pp-pill is-active' : 'pp-pill'}
              data-tv-group-all="1"
              aria-pressed={groupFilter === 'all'}
              onClick={() => setGroupFilter('all')}
            >
              {copy.allGroups}
            </button>
            <select
              className={groupFilter === 'all' ? 'pp-select pp-tv-group-select' : 'pp-select pp-tv-group-select is-active'}
              data-tv-group-select="1"
              aria-label={copy.tvGroupFilterLabel}
              value={groupFilter === 'all' ? '' : groupFilter}
              onChange={(event) => {
                const value = event.target.value;
                if (value === '') {
                  setGroupFilter('all');
                  return;
                }
                if (state.groups.some((group) => group.id === value)) {
                  setGroupFilter(value);
                }
              }}
            >
              <option value="">{copy.tvChooseGroup}</option>
              {state.groups.map((group) => (
                <option key={group.id} value={group.id}>
                  {groupDisplayName(group, copy)}
                </option>
              ))}
            </select>
          </div>
          {tvDayBadgeText ? (
            <span className="pp-multiday-badge" data-tv-day-badge="1">
              {'📅 ' + tvDayBadgeText}
            </span>
          ) : null}
          {activeStage ? (
            <span className="pp-stage-pill" data-tv-stage-badge="1">
              {'🏆 ' + knockoutStageLabel(copy, activeStage)}
            </span>
          ) : null}
        </div>
      ) : tvDayBadgeText || activeStage || tournament.randomRounds.includes(round) ? (
        <div className="pp-tv-badges" data-tv-badges="1">
          {tvDayBadgeText ? (
            <span className="pp-multiday-badge" data-tv-day-badge="1">
              {'📅 ' + tvDayBadgeText}
            </span>
          ) : null}
          {activeStage ? (
            <span className="pp-stage-pill" data-tv-stage-badge="1">
              {'🏆 ' + knockoutStageLabel(copy, activeStage)}
            </span>
          ) : null}
          {tournament.randomRounds.includes(round) ? (
            <span className="pp-badge" data-tv-random-badge="1">
              {'🎲 ' + copy.randomBadge}
            </span>
          ) : null}
        </div>
      ) : null}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(360px, 100%), 1fr))', gap: 16, alignItems: 'start' }}>
        <div className="pp-card" style={{ marginBottom: 0 }}>
          <div style={{ fontSize: 19, fontWeight: 900, fontStyle: 'italic', color: '#FF9B1A', marginBottom: state.config.format === 'mexicano' && state.config.mexicanoOption === 'super_mexicano' && !state.config.useElo ? 4 : 10 }}>
            {tvDayBadgeText ? copy.multiDayStandingsOverallLabel : copy.tvStandings}
            {groupLabel ? ` · ${groupLabel.toUpperCase()}` : ''}
          </div>
          {state.config.format === 'mexicano' && state.config.mexicanoOption === 'super_mexicano' && !state.config.useElo ? (
            <div className="pp-hint" data-tv-super-mexicano-note="1" style={{ marginBottom: 10 }}>
              {copy.superMexicanoBonusNote}
            </div>
          ) : null}
          {standingsGroups.map((group) => {
            const rows = group ? rowsFor(state, group.id) : standings;
            const showTvBonus =
              state.config.format === 'mexicano' &&
              state.config.mexicanoOption === 'super_mexicano' &&
              !state.config.useElo;
            return (
              <div
                key={group?.id ?? 'open'}
                data-tv-standings-group={group?.id ?? 'open'}
                style={group ? { border: '1.5px solid rgba(247, 136, 18, 0.4)', borderRadius: 10, overflow: 'hidden', marginBottom: 10 } : undefined}
              >
                {group ? (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, minWidth: 0, padding: '6px 10px', background: 'rgba(247, 136, 18, 0.12)' }}>
                    <span data-tv-standings-group-name={group.id} style={{ fontWeight: 900, fontSize: 14, minWidth: 0, maxWidth: '100%' }}>
                      <GroupBadge copy={copy} name={group.name} genderCategory={state.groups.find((item) => item.id === group.id)?.genderCategory} color={groupColorOf(state.groups, group.id)} />
                    </span>
                    <span style={{ background: '#F78812', color: '#051338', fontWeight: 900, fontSize: 11, padding: '1px 8px', borderRadius: 999, flexShrink: 0 }}>
                      {state.players.filter((player) => player.groupId === group.id).length} {copy.playersWord}
                    </span>
                  </div>
                ) : null}
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 16 }}>
                <thead>
                  <tr style={{ color: '#C9D8F5', borderBottom: '1.5px solid #F78812', textAlign: 'left', fontSize: 13 }}>
                    <th style={{ padding: '8px 6px' }}>{copy.rankPos}</th>
                    <th style={{ padding: '8px 6px' }}>{teamMode ? copy.team : copy.player}</th>
                    <th style={{ padding: '8px 6px', textAlign: 'right' }}>{unit.toUpperCase()}</th>
                    {showTvBonus ? (
                      <th style={{ padding: '8px 6px', textAlign: 'right' }} data-tv-col-bonus="1" title={copy.bonusPoints} aria-label={copy.bonusPoints}>
                        {copy.bonusShort.toUpperCase()}
                      </th>
                    ) : null}
                    <th style={{ padding: '8px 6px', textAlign: 'right' }}>+/-</th>
                    <th style={{ padding: '8px 6px', textAlign: 'right' }}>{copy.winsShort}</th>
                    <th style={{ padding: '8px 6px', textAlign: 'right' }}>{copy.lossesShort}</th>
                    <th style={{ padding: '8px 6px', textAlign: 'right' }}>{copy.playedShort}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr
                      key={row.playerId}
                      style={{
                        borderBottom: '1px solid rgba(255,255,255,0.1)',
                        background: row.rank === 1 ? 'rgba(216, 240, 40, 0.14)' : row.rank <= 3 ? 'rgba(247, 136, 18, 0.1)' : 'transparent',
                      }}
                    >
                      <td style={{ padding: '10px 6px', fontWeight: 900, color: row.rank === 1 ? '#D8F028' : '#FF9B1A' }}>{row.rank}.</td>
                      <td style={{ padding: '10px 6px', fontWeight: 800 }}>{row.name}</td>
                      <td style={{ padding: '10px 6px', textAlign: 'right', fontWeight: 900, fontSize: 18, fontVariantNumeric: 'tabular-nums' }}>{row.points}</td>
                      {showTvBonus ? (
                        <td
                          data-tv-cell-bonus="1"
                          style={{
                            padding: '10px 6px',
                            textAlign: 'right',
                            fontWeight: row.bonus > 0 ? 800 : 500,
                            color: row.bonus > 0 ? '#D8F028' : '#C9D8F5',
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          {row.bonus > 0 ? `+${row.bonus}` : '0'}
                        </td>
                      ) : null}
                      <td
                        style={{
                          padding: '10px 6px',
                          textAlign: 'right',
                          fontWeight: 700,
                          color: row.diff > 0 ? '#D8F028' : row.diff < 0 ? '#FDA4AF' : '#C9D8F5',
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        {row.diff > 0 ? `+${row.diff}` : row.diff}
                      </td>
                      <td style={{ padding: '10px 6px', textAlign: 'right', color: '#C9D8F5' }}>{row.wins}</td>
                      <td style={{ padding: '10px 6px', textAlign: 'right', color: '#C9D8F5' }}>{row.losses}</td>
                      <td style={{ padding: '10px 6px', textAlign: 'right', color: '#C9D8F5' }}>{row.played}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            );
          })}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="pp-card" style={{ marginBottom: 0 }}>
            <div style={{ fontSize: 18, fontWeight: 900, fontStyle: 'italic', color: '#D8F028', marginBottom: 10 }}>
              {copy.tvLiveMatches}
              {multiGroup ? '' : ` · ${copy.roundLabel} ${round || 1}`}
            </div>
            {sortMatchesByCourtSetup(liveMatches, state.courts).map((match) => {
              const stream = livestreamHref(tournament.livestreams[String(match.courtNumber)]);
              const court = state.courts.find((item) => item.number === match.courtNumber);
              return (
                <div key={match.id} className={match.voided === true ? 'pp-match is-voided' : 'pp-match'} data-tv-voided={match.voided === true ? '1' : undefined} style={{ padding: '14px 16px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 6, fontSize: 12, fontWeight: 900, color: '#FF9B1A', marginBottom: 6 }}>
                    <span data-tv-live-court={match.id}>{(court?.name ?? `${copy.courtWord} ${match.courtNumber}`).toUpperCase()}</span>
                    {groupNameOf(match.groupId) ? (
                      <span data-tv-live-group={match.id} style={{ minWidth: 0, maxWidth: '100%' }}><GroupBadge copy={copy} name={groupNameOf(match.groupId) ?? ''} color={groupColorOf(state.groups, match.groupId)} /></span>
                    ) : null}
                    {multiGroup ? (
                      <span data-tv-live-round={match.id} style={{ color: '#D8F028' }}>
                        · {copy.roundLabel} {match.roundNumber}
                      </span>
                    ) : null}
                    {match.voided === true ? (
                      <span className="pp-voided-badge" data-voided-badge={match.id}>
                        {copy.voidedBadge}
                      </span>
                    ) : null}
                    {match.stage ? (
                      <span className="pp-stage-pill" data-tv-match-stage={match.stage}>
                        {knockoutStageLabel(copy, match.stage, match.placementRank)}
                      </span>
                    ) : null}
                    {stream ? (
                      <a className="pp-stream" href={stream} target="_blank" rel="noopener noreferrer" style={{ marginLeft: 8 }}>
                        {copy.liveShort}
                      </a>
                    ) : null}
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', alignItems: 'center', gap: 10 }}>
                    <div style={{ fontSize: 16, fontWeight: 800 }}>
                      {playerName(state, match.teamA[0])} <span style={{ color: '#C9D8F5' }}>&</span> {playerName(state, match.teamA[1])}
                    </div>
                    <div
                      style={{
                        background: '#051338',
                        border: '1.5px solid #F78812',
                        borderRadius: 10,
                        padding: '6px 14px',
                        fontSize: 24,
                        fontWeight: 900,
                        color: '#D8F028',
                        fontVariantNumeric: 'tabular-nums',
                        ...(match.voided === true ? { textDecoration: 'line-through', opacity: 0.55 } : {}),
                      }}
                    >
                      {match.scoreA ?? 0} : {match.scoreB ?? 0}
                    </div>
                    <div style={{ fontSize: 16, fontWeight: 800, textAlign: 'right' }}>
                      {playerName(state, match.teamB[0])} <span style={{ color: '#C9D8F5' }}>&</span> {playerName(state, match.teamB[1])}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pp-card" style={{ marginBottom: 0, borderColor: 'rgba(216, 240, 40, 0.7)' }}>
            <div style={{ fontSize: 18, fontWeight: 900, fontStyle: 'italic', color: '#FF9B1A', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span data-tv-next-heading="1">
                {copy.tvNext}
                {multiGroup ? '' : ` · ${copy.roundLabel} ${(round || 1) + 1}`}
              </span>
              {tvNextEta ? (
                <span className="pp-eta-pill" data-tv-next-eta="1">
                  {tvNextEta}
                </span>
              ) : null}
            </div>
            {preview.length === 0 && activeStage ? (
              <div style={{ fontSize: 14, color: '#C9D8F5', fontWeight: 700, padding: '6px 2px' }}>
                {tvFinals.finalsComplete ? copy.finalsCompleteNotice : copy.tvWaitingStageResults}
              </div>
            ) : null}
            {sortMatchesByCourtSetup(preview, state.courts).map((match) => {
              const stream = livestreamHref(tournament.livestreams[String(match.courtNumber)]);
              const court = state.courts.find((item) => item.number === match.courtNumber);
              return (
                <div
                  key={match.id}
                  data-tv-next-match={match.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 8,
                    background: '#0A1F56',
                    borderRadius: 10,
                    padding: '11px 14px',
                    marginBottom: 8,
                    fontSize: 15,
                  }}
                >
                  <span data-tv-next-court={match.id} style={{ background: '#D8F028', color: '#051338', fontWeight: 900, fontSize: 12, padding: '3px 9px', borderRadius: 999 }}>
                    {(court?.name ?? `${copy.courtWord} ${match.courtNumber}`).toUpperCase()}
                  </span>
                  {groupNameOf(match.groupId) ? (
                    <span data-tv-next-group={match.id} style={{ minWidth: 0, maxWidth: '100%' }}><GroupBadge copy={copy} name={groupNameOf(match.groupId) ?? ''} color={groupColorOf(state.groups, match.groupId)} /></span>
                  ) : null}
                  <span data-tv-next-round={match.id} style={{ fontWeight: 900, fontSize: 12, color: '#FF9B1A' }}>
                    · {copy.roundLabel} {match.roundNumber}
                  </span>
                  {match.stage ? (
                    <span className="pp-stage-pill" data-tv-preview-stage={match.stage}>
                      {knockoutStageLabel(copy, match.stage, match.placementRank)}
                    </span>
                  ) : null}
                  {stream ? (
                    <a className="pp-stream" href={stream} target="_blank" rel="noopener noreferrer">
                      {copy.liveShort}
                    </a>
                  ) : null}
                  <div style={{ fontWeight: 800 }}>
                    {playerName(state, match.teamA[0])} & {playerName(state, match.teamA[1])}
                    <span style={{ color: '#FF9B1A', margin: '0 8px' }}>{copy.against}</span>
                    {playerName(state, match.teamB[0])} & {playerName(state, match.teamB[1])}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <TvSponsorFooter copy={copy} sponsors={tvSponsors} />
    </div>
  );
}
