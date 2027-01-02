import { useMemo, useState } from 'react';
import type { CopyBundle } from '../i18n.ts';
import { projectAmericanoSchedule, type AmericanoScheduleGame } from '../engine/americanoSchedule.ts';
import { computeAmericanoRoundEtas } from '../engine/index.ts';
import { OPEN_GROUP_KEY } from '../engine/types.ts';
import { sortGroupBlocksByCourtSetup } from '../lib/displayOrder.ts';
import { groupColorOf } from '../lib/groupColors.ts';
import { isMultiDaySchedule } from '../lib/scheduleDays.ts';
import type { StoredTournament } from '../state/storage.ts';
import { GroupBadge } from './GroupBadge.tsx';

type ScheduleViewMode = 'chronological' | 'groups';

interface AmericanoScheduleViewProps {
  copy: CopyBundle;
  tournament: StoredTournament;
  /** Show the played marker (running tournament). */
  showPlayed?: boolean;
}

interface SlotInfo {
  label: string | null;
  order: number;
}

interface TimedGame extends AmericanoScheduleGame {
  slot: SlotInfo;
}

function playerName(tournament: StoredTournament, playerId: string): string {
  return tournament.engine.players.find((player) => player.id === playerId)?.name ?? playerId;
}

/**
 * Full Americano schedule (issue #154, phase 1) with a toggle between a chronological view
 * (by time slot and court, across groups) and a per-group view (each group's games in time order).
 * Games come from `projectAmericanoSchedule`, which replays the engine's own round generation.
 */
export function AmericanoScheduleView({ copy, tournament, showPlayed = false }: AmericanoScheduleViewProps) {
  const [mode, setMode] = useState<ScheduleViewMode>('chronological');
  const state = tournament.engine;
  const grouped = state.groups.length > 0;
  const multiDay = isMultiDaySchedule(tournament.scheduleDays);

  const projection = useMemo(() => projectAmericanoSchedule(state), [state]);

  const games = useMemo<TimedGame[]>(() => {
    const groupIds: Array<string | null> = grouped ? state.groups.map((group) => group.id) : [null];
    const slotsByGroup = new Map<string, Record<number, SlotInfo>>();
    for (const groupId of groupIds) {
      const rounds = [...new Set(projection.games.filter((game) => (grouped ? game.groupId === groupId : true)).map((game) => game.roundNumber))];
      const eta = computeAmericanoRoundEtas({
        state,
        groupId,
        eventDate: tournament.eventDate,
        startTime: tournament.startTime,
        endTime: tournament.endTime,
        scheduleDays: tournament.scheduleDays,
        phase: tournament.phase === 'upcoming' ? 'upcoming' : 'live',
        roundNumbers: rounds,
        startedAt: tournament.startedAt,
        roundCompletedAt: tournament.roundCompletedAt,
      });
      const map: Record<number, SlotInfo> = {};
      for (const round of rounds) {
        const slot = eta.slots?.[round];
        const time = eta.times[round];
        if (multiDay && slot) {
          map[round] = {
            label: `${copy.multiDayDayLabel.replace('{n}', String(slot.dayNumber))} · ${copy.etaApproxTime.replace('{time}', slot.time)}`,
            order: slot.epochMs,
          };
        } else if (time) {
          map[round] = { label: copy.etaApproxTime.replace('{time}', time), order: round };
        } else {
          map[round] = { label: null, order: round };
        }
      }
      slotsByGroup.set(groupId ?? OPEN_GROUP_KEY, map);
    }
    return projection.games.map((game) => ({
      ...game,
      slot: slotsByGroup.get((grouped ? game.groupId : null) ?? OPEN_GROUP_KEY)?.[game.roundNumber] ?? { label: null, order: game.roundNumber },
    }));
  }, [
    copy.etaApproxTime,
    copy.multiDayDayLabel,
    grouped,
    multiDay,
    projection.games,
    state,
    tournament.endTime,
    tournament.eventDate,
    tournament.phase,
    tournament.roundCompletedAt,
    tournament.scheduleDays,
    tournament.startTime,
    tournament.startedAt,
  ]);

  const courtName = (courtNumber: number): string =>
    (state.courts.find((court) => court.number === courtNumber)?.name ?? `${copy.courtWord} ${courtNumber}`).toUpperCase();

  const renderGame = (game: TimedGame, showGroup: boolean, showSlot: boolean) => {
    const group = game.groupId ? state.groups.find((item) => item.id === game.groupId) : undefined;
    return (
      <article
        key={game.key}
        className="pp-match pp-full-schedule-game"
        data-schedule-game={game.key}
        data-full-schedule-round={game.roundNumber}
        data-full-schedule-court={game.courtNumber}
        data-full-schedule-group={game.groupId ?? ''}
        data-schedule-played={game.played ? '1' : '0'}
      >
        <div className="pp-court">
          <span className="pp-court-pill">{courtName(game.courtNumber)}</span>
          <span className="pp-badge">
            {copy.roundLabel} {game.roundNumber}
          </span>
          {showSlot && game.slot.label ? <span className="pp-eta-pill">{game.slot.label}</span> : null}
          {showPlayed && game.played ? (
            <span className="pp-badge" data-schedule-played-badge="1">
              {'✓ ' + copy.fullSchedulePlayed}
            </span>
          ) : null}
          {showGroup && group ? (
            <span style={{ marginLeft: 'auto', minWidth: 0 }}>
              <GroupBadge copy={copy} name={group.name} genderCategory={group.genderCategory} color={groupColorOf(state.groups, group.id)} className="pp-group-badge-court" />
            </span>
          ) : null}
        </div>
        <div className="pp-teams">
          <div>
            <div style={{ fontWeight: 800, fontSize: 14 }}>{playerName(tournament, game.teamA[0])}</div>
            <div style={{ fontWeight: 800, fontSize: 14, color: '#C9D8F5' }}>{playerName(tournament, game.teamA[1])}</div>
          </div>
          <span style={{ color: '#FF9B1A', fontWeight: 900, fontSize: 13 }}>{copy.vs}</span>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontWeight: 800, fontSize: 14 }}>{playerName(tournament, game.teamB[0])}</div>
            <div style={{ fontWeight: 800, fontSize: 14, color: '#C9D8F5' }}>{playerName(tournament, game.teamB[1])}</div>
          </div>
        </div>
      </article>
    );
  };

  const chronologicalSlots = useMemo(() => {
    const buckets = new Map<string, { order: number; round: number; label: string | null; games: TimedGame[] }>();
    for (const game of games) {
      const key = game.slot.label ? `t:${game.slot.order}:${game.slot.label}` : `r:${game.roundNumber}`;
      const bucket = buckets.get(key) ?? { order: game.slot.label ? game.slot.order : game.roundNumber, round: game.roundNumber, label: game.slot.label, games: [] };
      bucket.round = Math.min(bucket.round, game.roundNumber);
      bucket.games.push(game);
      buckets.set(key, bucket);
    }
    return [...buckets.entries()]
      .map(([key, bucket]) => ({ key, ...bucket, games: [...bucket.games].sort((a, b) => a.courtNumber - b.courtNumber || a.roundNumber - b.roundNumber) }))
      .sort((a, b) => a.order - b.order || a.round - b.round);
  }, [games]);

  const groupBlocks = useMemo(() => {
    if (!grouped) {
      return [{ id: null as string | null, games: [...games].sort((a, b) => a.roundNumber - b.roundNumber || a.courtNumber - b.courtNumber) }];
    }
    const ordered = sortGroupBlocksByCourtSetup(
      state.groups,
      (group) => games.filter((game) => game.groupId === group.id),
      state.courts,
    );
    return ordered.map((group) => ({
      id: group.id as string | null,
      games: games.filter((game) => game.groupId === group.id).sort((a, b) => a.roundNumber - b.roundNumber || a.courtNumber - b.courtNumber),
    }));
  }, [games, grouped, state.courts, state.groups]);

  const hasTimes = games.some((game) => game.slot.label !== null);

  return (
    <div className="pp-full-schedule" data-americano-full-schedule="1" data-schedule-mode={mode}>
      <div className="pp-full-schedule-toggle" role="group" aria-label={copy.fullScheduleViewLabel}>
        {(['chronological', 'groups'] as const).map((value) => (
          <button
            key={value}
            type="button"
            className={mode === value ? 'pp-full-schedule-toggle-btn is-active' : 'pp-full-schedule-toggle-btn'}
            aria-pressed={mode === value}
            data-schedule-view-btn={value}
            onClick={() => setMode(value)}
          >
            {value === 'chronological' ? copy.fullScheduleChronological : copy.fullSchedulePerGroup}
          </button>
        ))}
      </div>

      {games.length === 0 ? (
        <div className="pp-hint" data-schedule-empty="1">
          {copy.scheduleNoMoreGroup}
        </div>
      ) : mode === 'chronological' ? (
        <div className="pp-full-schedule-list" data-schedule-chronological="1">
          {chronologicalSlots.map((slot) => (
            <div key={slot.key} className="pp-full-schedule-slot" data-schedule-slot={slot.key}>
              <div className="pp-full-schedule-slot-head">
                <span className="pp-eta-pill">{slot.label ?? `${copy.roundLabel} ${slot.round}`}</span>
              </div>
              <div className="pp-full-schedule-games">{slot.games.map((game) => renderGame(game, grouped, false))}</div>
            </div>
          ))}
        </div>
      ) : (
        <div className="pp-full-schedule-list" data-schedule-per-group="1">
          {groupBlocks.map((block) => {
            const group = block.id ? state.groups.find((item) => item.id === block.id) : undefined;
            return (
              <div key={block.id ?? 'open'} className="pp-full-schedule-group" data-schedule-group-block={block.id ?? 'open'}>
                {group ? (
                  <div className="pp-full-schedule-slot-head">
                    <GroupBadge copy={copy} name={group.name} genderCategory={group.genderCategory} color={groupColorOf(state.groups, group.id)} />
                  </div>
                ) : null}
                {block.games.length > 0 ? (
                  <div className="pp-full-schedule-games">{block.games.map((game) => renderGame(game, false, true))}</div>
                ) : (
                  <div className="pp-hint" style={{ padding: '6px 2px' }}>
                    {copy.groupTooSmall}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {hasTimes ? (
        <div className="pp-hint" data-schedule-eta-note="1" style={{ marginTop: 6 }}>
          {copy.etaApproxNote}
        </div>
      ) : null}
      {projection.finalsPending ? (
        <div className="pp-hint" data-schedule-finals-note="1" style={{ marginTop: 6 }}>
          {copy.scheduleFinalsDynamicNote}
        </div>
      ) : null}
    </div>
  );
}
