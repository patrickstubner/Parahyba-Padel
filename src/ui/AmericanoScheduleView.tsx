import { useId, useMemo, useState } from 'react';
import type { CopyBundle } from '../i18n.ts';
import {
  detectScheduleConflicts,
  planAmericanoScheduleMove,
  projectAmericanoSchedule,
  type AmericanoScheduleGame,
  type ScheduleMoveRequest,
  type ScheduleMoveStrategy,
} from '../engine/americanoSchedule.ts';
import {
  computeAmericanoRoundEtas,
  parseScheduledEndMs,
  parseScheduledStartMs,
} from '../engine/index.ts';
import { OPEN_GROUP_KEY } from '../engine/types.ts';
import { sortGroupBlocksByCourtSetup } from '../lib/displayOrder.ts';
import { groupColorOf } from '../lib/groupColors.ts';
import { effectiveScheduleDays, isMultiDaySchedule } from '../lib/scheduleDays.ts';
import type { StoredTournament } from '../state/storage.ts';
import { GroupBadge } from './GroupBadge.tsx';

type ScheduleViewMode = 'chronological' | 'groups';

interface AmericanoScheduleViewProps {
  copy: CopyBundle;
  tournament: StoredTournament;
  /** Show the played marker (running tournament). */
  showPlayed?: boolean;
  /** Organizer edit permission (false for spectators, read-only, or finished tournaments). */
  canEdit?: boolean;
  /** Called only after the organizer confirms a move in the confirmation popup. */
  onMoveGame?: (request: ScheduleMoveRequest) => void;
}

interface SlotInfo {
  label: string | null;
  order: number;
  epochMs: number | null;
  dayNumber: number;
}

interface TimedGame extends AmericanoScheduleGame {
  slot: SlotInfo;
}

interface MoveModalState {
  matchId: string;
  targetRound: number;
  targetCourt: number;
  strategy: ScheduleMoveStrategy;
}

function playerName(tournament: StoredTournament, playerId: string): string {
  return tournament.engine.players.find((player) => player.id === playerId)?.name ?? playerId;
}

function shortGameLabel(tournament: StoredTournament, game: Pick<AmericanoScheduleGame, 'teamA' | 'teamB'>, vsWord: string): string {
  const a = `${playerName(tournament, game.teamA[0])} & ${playerName(tournament, game.teamA[1])}`;
  const b = `${playerName(tournament, game.teamB[0])} & ${playerName(tournament, game.teamB[1])}`;
  return `${a} ${vsWord} ${b}`;
}

/**
 * Full Americano schedule (issue #154) with chronological/per-group toggle and
 * organizer-only game moving (drag-and-drop + Move button) with mandatory confirmation popup.
 */
export function AmericanoScheduleView({
  copy,
  tournament,
  showPlayed = false,
  canEdit = false,
  onMoveGame,
}: AmericanoScheduleViewProps) {
  const [mode, setMode] = useState<ScheduleViewMode>('chronological');
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [modal, setModal] = useState<MoveModalState | null>(null);
  const titleId = useId();
  const bodyId = useId();

  const state = tournament.engine;
  const grouped = state.groups.length > 0;
  const multiDay = isMultiDaySchedule(tournament.scheduleDays);
  const editable = Boolean(canEdit && onMoveGame && tournament.phase !== 'finished');
  const openCourts = useMemo(() => state.courts.filter((court) => !court.closed), [state.courts]);

  const projection = useMemo(() => projectAmericanoSchedule(state), [state]);
  const currentConflicts = useMemo(() => detectScheduleConflicts(projection.games), [projection.games]);
  const conflictingMatchIds = useMemo(() => {
    const ids = new Set<string>();
    for (const conflict of currentConflicts) {
      ids.add(conflict.matchIds[0]);
      ids.add(conflict.matchIds[1]);
    }
    return ids;
  }, [currentConflicts]);

  const maxRound = useMemo(
    () => projection.games.reduce((acc, game) => Math.max(acc, game.roundNumber), 1),
    [projection.games],
  );

  // Compute slot labels and epochMs for rounds 1..(maxRound + 4) so pushed-later previews also have times.
  const roundMeta = useMemo(() => {
    const extraRounds = Array.from({ length: maxRound + 4 }, (_, idx) => idx + 1);
    const groupIds: Array<string | null> = grouped ? state.groups.map((group) => group.id) : [null];
    const slotsByGroup = new Map<string, Record<number, SlotInfo>>();
    let roundMinutes = 20;

    for (const groupId of groupIds) {
      const eta = computeAmericanoRoundEtas({
        state,
        groupId,
        eventDate: tournament.eventDate,
        startTime: tournament.startTime,
        endTime: tournament.endTime,
        scheduleDays: tournament.scheduleDays,
        phase: tournament.phase === 'upcoming' ? 'upcoming' : 'live',
        roundNumbers: extraRounds,
        startedAt: tournament.startedAt,
        roundCompletedAt: tournament.roundCompletedAt,
      });
      roundMinutes = eta.roundMinutes;
      const startMs = parseScheduledStartMs(tournament.eventDate, tournament.startTime);
      const map: Record<number, SlotInfo> = {};
      for (const round of extraRounds) {
        const slot = eta.slots?.[round];
        const time = eta.times[round];
        if (multiDay && slot) {
          map[round] = {
            label: `${copy.multiDayDayLabel.replace('{n}', String(slot.dayNumber))} · ${copy.etaApproxTime.replace('{time}', slot.time)}`,
            order: slot.epochMs,
            epochMs: slot.epochMs,
            dayNumber: slot.dayNumber,
          };
        } else if (time) {
          const computedEpoch = startMs !== null ? startMs + (round - 1) * eta.roundMinutes * 60_000 : null;
          map[round] = {
            label: copy.etaApproxTime.replace('{time}', time),
            order: round,
            epochMs: computedEpoch,
            dayNumber: 1,
          };
        } else {
          map[round] = { label: null, order: round, epochMs: null, dayNumber: 1 };
        }
      }
      slotsByGroup.set(groupId ?? OPEN_GROUP_KEY, map);
    }
    return { slotsByGroup, roundMinutes };
  }, [
    copy.etaApproxTime,
    copy.multiDayDayLabel,
    grouped,
    maxRound,
    multiDay,
    state,
    tournament.endTime,
    tournament.eventDate,
    tournament.phase,
    tournament.roundCompletedAt,
    tournament.scheduleDays,
    tournament.startTime,
    tournament.startedAt,
  ]);

  const slotInfoFor = (groupId: string | null, roundNumber: number): SlotInfo => {
    const key = (grouped ? groupId : null) ?? OPEN_GROUP_KEY;
    const found = roundMeta.slotsByGroup.get(key)?.[roundNumber];
    if (found) {
      return found;
    }
    const firstMap = roundMeta.slotsByGroup.values().next().value as Record<number, SlotInfo> | undefined;
    return firstMap?.[roundNumber] ?? { label: null, order: roundNumber, epochMs: null, dayNumber: 1 };
  };

  const slotDisplay = (groupId: string | null, roundNumber: number): string => {
    const info = slotInfoFor(groupId, roundNumber);
    return info.label ? `${copy.roundLabel} ${roundNumber} (${info.label})` : `${copy.roundLabel} ${roundNumber}`;
  };

  const games = useMemo<TimedGame[]>(
    () =>
      projection.games.map((game) => ({
        ...game,
        slot: slotInfoFor(game.groupId, game.roundNumber),
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [projection.games, roundMeta],
  );

  const courtName = (courtNumber: number): string =>
    (state.courts.find((court) => court.number === courtNumber)?.name ?? `${copy.courtWord} ${courtNumber}`).toUpperCase();

  const openMovePicker = (game: AmericanoScheduleGame) => {
    if (!editable || game.played) {
      return;
    }
    // Pre-select a sensible different slot so the preview is immediately visible.
    const altCourt = openCourts.find((c) => c.number !== game.courtNumber)?.number;
    const targetCourt = altCourt ?? game.courtNumber;
    const targetRound = altCourt !== undefined ? game.roundNumber : game.roundNumber + 1;
    setModal({
      matchId: game.matchId,
      targetRound,
      targetCourt,
      strategy: 'swap',
    });
  };

  const openDropConfirm = (sourceMatchId: string, targetRound: number, targetCourt: number) => {
    if (!editable) {
      return;
    }
    const source = projection.games.find((g) => g.matchId === sourceMatchId);
    if (!source || source.played) {
      return;
    }
    if (source.roundNumber === targetRound && source.courtNumber === targetCourt) {
      return;
    }
    const occupant = projection.games.find(
      (g) => g.matchId !== sourceMatchId && g.roundNumber === targetRound && g.courtNumber === targetCourt,
    );
    if (occupant?.played) {
      return;
    }
    setModal({
      matchId: sourceMatchId,
      targetRound,
      targetCourt,
      strategy: 'swap',
    });
  };

  const modalGame = modal ? projection.games.find((g) => g.matchId === modal.matchId) ?? null : null;
  const movePlan = useMemo(() => {
    if (!modal) {
      return null;
    }
    return planAmericanoScheduleMove(state, modal);
  }, [modal, state]);

  // Detect if any moved/displaced game finishes past the configured end time of its day.
  const overflowEndTime = useMemo<string | null>(() => {
    if (!movePlan || !movePlan.ok) {
      return null;
    }
    const days = effectiveScheduleDays(
      tournament.eventDate,
      tournament.startTime,
      tournament.endTime,
      tournament.scheduleDays,
    );
    const roundMs = roundMeta.roundMinutes * 60_000;
    const touched = [movePlan.moved, ...movePlan.displaced];
    for (const item of touched) {
      const info = slotInfoFor(item.game.groupId, item.toRound);
      if (info.epochMs === null) {
        continue;
      }
      const day = days.find((d) => d.dayNumber === info.dayNumber) ?? days[days.length - 1];
      if (!day || !day.endTime) {
        continue;
      }
      const dayEndMs = parseScheduledEndMs(day.date, day.endTime, day.startTime);
      if (dayEndMs !== null && info.epochMs + roundMs > dayEndMs) {
        return day.endTime;
      }
    }
    return null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [movePlan, roundMeta, tournament.endTime, tournament.eventDate, tournament.scheduleDays, tournament.startTime]);

  const minSelectableRound = modalGame
    ? Math.max(1, state.groupRounds[(grouped ? modalGame.groupId : null) ?? OPEN_GROUP_KEY] ?? 1)
    : 1;
  const selectableRounds = useMemo(() => {
    const upper = Math.max(maxRound + 1, minSelectableRound);
    return Array.from({ length: upper - minSelectableRound + 1 }, (_, i) => minSelectableRound + i);
  }, [maxRound, minSelectableRound]);

  const renderGame = (game: TimedGame, showGroup: boolean, showSlot: boolean) => {
    const group = game.groupId ? state.groups.find((item) => item.id === game.groupId) : undefined;
    const movable = editable && !game.played;
    const isDragging = draggedId === game.matchId;
    const isDropTarget = dragOverId === game.matchId && draggedId !== null && draggedId !== game.matchId && !game.played;
    const hasConflict = conflictingMatchIds.has(game.matchId);
    const cardClass = [
      'pp-match',
      'pp-full-schedule-game',
      movable ? 'is-movable' : '',
      isDragging ? 'is-dragging' : '',
      isDropTarget ? 'is-drop-target' : '',
      hasConflict ? 'is-conflict' : '',
    ]
      .filter(Boolean)
      .join(' ');

    return (
      <article
        key={game.key}
        className={cardClass}
        data-schedule-game={game.key}
        data-full-schedule-round={game.roundNumber}
        data-full-schedule-court={game.courtNumber}
        data-full-schedule-group={game.groupId ?? ''}
        data-schedule-played={game.played ? '1' : '0'}
        draggable={movable}
        onDragStart={
          movable
            ? (event) => {
                setDraggedId(game.matchId);
                event.dataTransfer.effectAllowed = 'move';
                event.dataTransfer.setData('text/plain', game.matchId);
              }
            : undefined
        }
        onDragOver={
          movable
            ? (event) => {
                if (draggedId && draggedId !== game.matchId) {
                  event.preventDefault();
                  event.dataTransfer.dropEffect = 'move';
                  if (dragOverId !== game.matchId) {
                    setDragOverId(game.matchId);
                  }
                }
              }
            : undefined
        }
        onDragLeave={
          movable
            ? () => {
                if (dragOverId === game.matchId) {
                  setDragOverId(null);
                }
              }
            : undefined
        }
        onDrop={
          movable
            ? (event) => {
                event.preventDefault();
                const sourceId = draggedId ?? event.dataTransfer.getData('text/plain');
                setDraggedId(null);
                setDragOverId(null);
                if (sourceId && sourceId !== game.matchId) {
                  openDropConfirm(sourceId, game.roundNumber, game.courtNumber);
                }
              }
            : undefined
        }
        onDragEnd={
          movable
            ? () => {
                setDraggedId(null);
                setDragOverId(null);
              }
            : undefined
        }
      >
        <div className="pp-court">
          {movable ? (
            <span className="pp-schedule-grip" aria-hidden="true">
              ⋮⋮
            </span>
          ) : null}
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
          {hasConflict ? (
            <span className="pp-badge pp-schedule-conflict-badge" data-schedule-conflict-badge="1">
              {'! ' + copy.scheduleConflictBadge}
            </span>
          ) : null}
          {showGroup && group ? (
            <span style={{ marginLeft: 'auto', minWidth: 0 }}>
              <GroupBadge
                copy={copy}
                name={group.name}
                genderCategory={group.genderCategory}
                color={groupColorOf(state.groups, group.id)}
                className="pp-group-badge-court"
              />
            </span>
          ) : null}
          {movable ? (
            <button
              type="button"
              className="pp-schedule-move-btn"
              data-schedule-move-btn={game.key}
              style={!showGroup || !group ? { marginLeft: 'auto' } : undefined}
              onClick={() => openMovePicker(game)}
            >
              {copy.scheduleMoveBtn}
            </button>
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
      const bucket = buckets.get(key) ?? {
        order: game.slot.label ? game.slot.order : game.roundNumber,
        round: game.roundNumber,
        label: game.slot.label,
        games: [],
      };
      bucket.round = Math.min(bucket.round, game.roundNumber);
      bucket.games.push(game);
      buckets.set(key, bucket);
    }
    return [...buckets.entries()]
      .map(([key, bucket]) => ({
        key,
        ...bucket,
        games: [...bucket.games].sort((a, b) => a.courtNumber - b.courtNumber || a.roundNumber - b.roundNumber),
      }))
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

      {editable && games.some((g) => !g.played) ? (
        <div className="pp-hint" data-schedule-move-hint="1" style={{ marginBottom: 6 }}>
          {copy.scheduleMoveDragHint}
        </div>
      ) : null}

      {currentConflicts.length > 0 ? (
        <div className="pp-alert" data-schedule-conflict-banner="1">
          {copy.scheduleConflictBanner}
        </div>
      ) : null}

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
      <div className="pp-hint" data-schedule-preview-note="1" style={{ marginTop: 4 }}>
        {copy.schedulePreviewShiftNote}
      </div>
      {projection.finalsPending ? (
        <div className="pp-hint" data-schedule-finals-note="1" style={{ marginTop: 4 }}>
          {copy.scheduleFinalsDynamicNote}
        </div>
      ) : null}

      {modal && modalGame ? (
        <div
          className="pp-group-deactivate-backdrop"
          data-schedule-move-backdrop="1"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setModal(null);
            }
          }}
        >
          <div
            className="pp-group-deactivate-dialog pp-schedule-move-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={bodyId}
            data-schedule-move-dialog="1"
          >
            <div className="pp-group-deactivate-head">
              <h2 id={titleId}>{copy.scheduleMoveTitle}</h2>
              <button
                type="button"
                className="pp-icon-btn pp-group-deactivate-close"
                data-move-close="1"
                aria-label={copy.close}
                onClick={() => setModal(null)}
              >
                ×
              </button>
            </div>

            <p id={bodyId} className="pp-schedule-move-plan-note" data-move-plan-note="1">
              {copy.scheduleMoveChangesPlanNote}
            </p>

            <div className="pp-schedule-move-pickers">
              <label className="pp-schedule-move-field">
                <span>{copy.scheduleMoveTargetSlot}</span>
                <select
                  className="pp-select"
                  data-move-target-round="1"
                  value={modal.targetRound}
                  onChange={(event) =>
                    setModal((prev) =>
                      prev ? { ...prev, targetRound: Number.parseInt(event.target.value, 10) || prev.targetRound } : null,
                    )
                  }
                >
                  {selectableRounds.map((round) => (
                    <option key={round} value={round}>
                      {slotDisplay(modalGame.groupId, round)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="pp-schedule-move-field">
                <span>{copy.scheduleMoveTargetCourt}</span>
                <select
                  className="pp-select"
                  data-move-target-court="1"
                  value={modal.targetCourt}
                  onChange={(event) =>
                    setModal((prev) =>
                      prev ? { ...prev, targetCourt: Number.parseInt(event.target.value, 10) || prev.targetCourt } : null,
                    )
                  }
                >
                  {openCourts.map((court) => (
                    <option key={court.number} value={court.number}>
                      {courtName(court.number)}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="pp-schedule-move-summary" data-move-summary="1">
              {copy.scheduleMoveSummary
                .replace('{game}', shortGameLabel(tournament, modalGame, copy.vs))
                .replace('{court}', courtName(modal.targetCourt))
                .replace('{time}', slotDisplay(modalGame.groupId, modal.targetRound))}
            </div>

            {movePlan && (movePlan.ok || movePlan.reason === 'conflict') && movePlan.occupied ? (
              <div className="pp-schedule-move-occupied" data-move-occupied="1">
                <div className="pp-schedule-move-occupied-title">{copy.scheduleMoveOccupiedPrompt}</div>

                <label className="pp-schedule-move-option">
                  <input
                    type="radio"
                    name="schedule-move-strategy"
                    value="swap"
                    data-move-strategy="swap"
                    checked={modal.strategy === 'swap'}
                    onChange={() => setModal((prev) => (prev ? { ...prev, strategy: 'swap' } : null))}
                  />
                  <div>
                    <div className="pp-schedule-move-option-title">{copy.scheduleMoveOptionSwap}</div>
                    <div className="pp-schedule-move-option-desc">
                      {copy.scheduleMoveOptionSwapDesc
                        .replace(
                          '{other}',
                          movePlan.displaced[0] ? shortGameLabel(tournament, movePlan.displaced[0].game, copy.vs) : '',
                        )
                        .replace('{court}', courtName(modalGame.courtNumber))
                        .replace('{time}', slotDisplay(modalGame.groupId, modalGame.roundNumber))}
                    </div>
                  </div>
                </label>

                <label className="pp-schedule-move-option">
                  <input
                    type="radio"
                    name="schedule-move-strategy"
                    value="push_later"
                    data-move-strategy="push_later"
                    checked={modal.strategy === 'push_later'}
                    onChange={() => setModal((prev) => (prev ? { ...prev, strategy: 'push_later' } : null))}
                  />
                  <div>
                    <div className="pp-schedule-move-option-title">{copy.scheduleMoveOptionPush}</div>
                    <div className="pp-schedule-move-option-desc">
                      {copy.scheduleMoveOptionPushDesc.replace('{court}', courtName(modal.targetCourt))}
                    </div>
                  </div>
                </label>

                {modal.strategy === 'push_later' && movePlan.displaced.length > 0 ? (
                  <div className="pp-schedule-move-affected" data-move-affected-list="1">
                    <div className="pp-schedule-move-affected-head">
                      {copy.scheduleMoveAffectedHeading.replace('{n}', String(movePlan.displaced.length))}
                    </div>
                    <ul>
                      {movePlan.displaced.map((item) => (
                        <li key={item.game.matchId} data-move-affected-item={item.game.matchId}>
                          <strong>{shortGameLabel(tournament, item.game, copy.vs)}</strong>
                          <span>
                            {slotDisplay(item.game.groupId, item.fromRound)} → {slotDisplay(item.game.groupId, item.toRound)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            ) : null}

            {overflowEndTime ? (
              <div className="pp-alert pp-schedule-move-warn" data-move-overflow-warning="1">
                {copy.scheduleMoveOverflowWarn.replace('{end}', overflowEndTime)}
              </div>
            ) : null}

            {movePlan && !movePlan.ok && movePlan.reason === 'conflict' ? (
              <div className="pp-alert pp-schedule-move-error" role="alert" data-move-conflict-error="1">
                {movePlan.conflicts.map((c) =>
                  c.kind === 'player_double_booked' ? (
                    <div key={`p:${c.roundNumber}:${c.personId}`}>
                      {copy.scheduleMoveConflictWarn
                        .replace('{player}', playerName(tournament, c.playerId))
                        .replace('{round}', String(c.roundNumber))}
                    </div>
                  ) : (
                    <div key={`c:${c.roundNumber}:${c.courtNumber}`}>
                      {copy.scheduleMoveCourtConflict
                        .replace('{court}', courtName(c.courtNumber))
                        .replace('{round}', String(c.roundNumber))}
                    </div>
                  ),
                )}
              </div>
            ) : null}

            <div className="pp-group-deactivate-actions">
              <button
                type="button"
                className="pp-pill"
                data-move-cancel="1"
                onClick={() => setModal(null)}
              >
                {copy.cancel}
              </button>
              <button
                type="button"
                className="pp-btn"
                data-move-confirm="1"
                disabled={!movePlan || !movePlan.ok}
                onClick={() => {
                  if (movePlan && movePlan.ok && onMoveGame) {
                    onMoveGame(modal);
                    setModal(null);
                  }
                }}
              >
                {copy.scheduleMoveConfirm}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
