import { useMemo, useState } from 'react';
import type { CopyBundle } from '../i18n.ts';
import { addLateJoiner, applyScore, generateRound, mergeGroups } from '../engine/index.ts';
import type { Match, TournamentState } from '../engine/types.ts';
import { OPEN_GROUP_KEY } from '../engine/types.ts';
import { livestreamHref } from '../lib/livestream.ts';
import { nextPlayerId } from '../state/ids.ts';
import {
  applyDraftDelta,
  applyDraftValue,
  draftIsComplete,
  parseScoreInput,
  swapDraft,
  type ScoreDraft,
} from '../state/scoreDraft.ts';
import type { StoredTournament } from '../state/storage.ts';
import { StandingsTable } from './StandingsTable.tsx';

interface LiveScreenProps {
  copy: CopyBundle;
  tournament: StoredTournament;
  pendingScores: Record<string, ScoreDraft>;
  showStandings: boolean;
  roundAnimKey: number;
  onPending: (pending: Record<string, ScoreDraft>) => void;
  onEngine: (state: TournamentState, pending?: Record<string, ScoreDraft>) => void;
  onAdvance: (groupId: string | null) => void;
}

function playerName(state: TournamentState, playerId: string): string {
  return state.players.find((player) => player.id === playerId)?.name ?? playerId;
}

function currentRound(state: TournamentState, groupId: string | null): number {
  return state.groupRounds[groupId ?? OPEN_GROUP_KEY] ?? 0;
}

function currentMatches(state: TournamentState, groupId: string | null): Match[] {
  const round = currentRound(state, groupId);
  return state.matches.filter(
    (match) => match.roundNumber === round && (groupId === null ? match.groupId === null : match.groupId === groupId),
  );
}

function draftFor(match: Match, pending: Record<string, ScoreDraft>): ScoreDraft {
  return pending[match.id] ?? { scoreA: match.scoreA, scoreB: match.scoreB };
}

export function LiveScreen({
  copy,
  tournament,
  pendingScores,
  showStandings,
  roundAnimKey,
  onPending,
  onEngine,
  onAdvance,
}: LiveScreenProps) {
  const state = tournament.engine;
  const [lateName, setLateName] = useState('');
  const [mergeIds, setMergeIds] = useState<string[]>([]);
  const [actionError, setActionError] = useState('');
  const groups = state.groups.length > 0 ? state.groups : [{ id: '', name: '' }];

  const sittingOut = useMemo(() => {
    const playing = new Set(
      state.matches
        .filter((match) => match.roundNumber === currentRound(state, match.groupId))
        .flatMap((match) => [...match.teamA, ...match.teamB]),
    );
    return state.players.filter((player) => player.active && !playing.has(player.id));
  }, [state]);

  function commitDraft(match: Match, draft: ScoreDraft) {
    const nextPending = { ...pendingScores, [match.id]: draft };
    if (draftIsComplete(draft, state.config.scoreMode, state.config.targetValue) && draft.scoreA !== null && draft.scoreB !== null) {
      const applied = applyScore(state, match.id, draft.scoreA, draft.scoreB);
      if (applied.ok) {
        const cleaned = { ...nextPending };
        delete cleaned[match.id];
        onEngine(applied.value, cleaned);
        return;
      }
    }
    onPending(nextPending);
  }

  return (
    <div className="pp-live">
      <div className="pp-split">
        {showStandings ? <StandingsTable copy={copy} state={state} /> : null}
        <section className="pp-card pp-matches" data-live-matches="1">
          <h1 className="pp-title">{copy.liveTitle}</h1>
          <p className="pp-hint">{tournament.title}</p>
          {groups.map((group) => {
            const groupId = group.id || null;
            const matches = currentMatches(state, groupId);
            const round = currentRound(state, groupId);
            const ready = matches.length === 0 || matches.every((match) => match.status === 'done');
            return (
              <div key={group.id || 'open'} className="pp-round-block" data-round-block={group.id || 'open'}>
                <div className="pp-section-head">
                  <h2 className="pp-section-title">
                    {group.id ? `${group.name} · ` : ''}
                    {copy.roundLabel} {round}
                  </h2>
                  <button
                    type="button"
                    className="pp-btn"
                    disabled={!ready}
                    onClick={() => onAdvance(groupId)}
                  >
                    {group.id ? copy.nextGroupRound : copy.nextRound}
                  </button>
                </div>
                {matches.length > 0 && !ready ? <p className="pp-hint">{copy.finishHint}</p> : null}
                <div key={`${group.id}-${round}-${roundAnimKey}`} className="pp-round-in">
                  {matches.map((match) => {
                    const draft = draftFor(match, pendingScores);
                    const court = state.courts.find((item) => item.number === match.courtNumber);
                    const stream = livestreamHref(tournament.livestreams[String(match.courtNumber)]);
                    return (
                      <article key={match.id} className="pp-match" data-match={match.id}>
                        <div className="pp-court">
                          <span className="pp-court-pill">{court?.name ?? `Quadra ${match.courtNumber}`}</span>
                          {stream ? (
                            <a className="pp-live-link" href={stream} target="_blank" rel="noopener noreferrer">
                              {copy.liveBadge}
                            </a>
                          ) : null}
                        </div>
                        <div className="pp-teams">
                          <div>
                            <div>{playerName(state, match.teamA[0])}</div>
                            <div className="pp-muted">{playerName(state, match.teamA[1])}</div>
                          </div>
                          <span className="pp-vs">{copy.vs}</span>
                          <div className="pp-right">
                            <div>{playerName(state, match.teamB[0])}</div>
                            <div className="pp-muted">{playerName(state, match.teamB[1])}</div>
                          </div>
                        </div>
                        <div className="pp-scorerow">
                          <ScoreControl
                            copy={copy}
                            label={`${copy.scoreFor} A`}
                            value={draft.scoreA}
                            onDelta={(delta) =>
                              commitDraft(
                                match,
                                applyDraftDelta(draft, 'A', delta, state.config.scoreMode, state.config.targetValue),
                              )
                            }
                            onType={(raw) =>
                              commitDraft(
                                match,
                                applyDraftValue(
                                  draft,
                                  'A',
                                  parseScoreInput(raw, state.config.targetValue),
                                  state.config.scoreMode,
                                  state.config.targetValue,
                                ),
                              )
                            }
                          />
                          <button
                            type="button"
                            className="pp-swap"
                            aria-label={copy.swapScore}
                            onClick={() => commitDraft(match, swapDraft(draft))}
                          >
                            ⇄
                          </button>
                          <ScoreControl
                            copy={copy}
                            label={`${copy.scoreFor} B`}
                            value={draft.scoreB}
                            onDelta={(delta) =>
                              commitDraft(
                                match,
                                applyDraftDelta(draft, 'B', delta, state.config.scoreMode, state.config.targetValue),
                              )
                            }
                            onType={(raw) =>
                              commitDraft(
                                match,
                                applyDraftValue(
                                  draft,
                                  'B',
                                  parseScoreInput(raw, state.config.targetValue),
                                  state.config.scoreMode,
                                  state.config.targetValue,
                                ),
                              )
                            }
                          />
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>
            );
          })}
          {sittingOut.length > 0 ? (
            <p className="pp-hint">
              {copy.sittingOut}: {sittingOut.map((player) => player.name).join(', ')}
            </p>
          ) : null}
        </section>
      </div>

      <section className="pp-card">
        <h2 className="pp-section-title">{copy.lateJoiner}</h2>
        <div className="pp-inline">
          <input
            className="pp-input"
            value={lateName}
            maxLength={80}
            aria-label={copy.lateJoiner}
            onChange={(event) => setLateName(event.target.value)}
          />
          <button
            type="button"
            className="pp-btn"
            onClick={() => {
              const added = addLateJoiner(state, {
                id: nextPlayerId(state.players.map((player) => player.id)),
                name: lateName,
              });
              if (added.ok) {
                setActionError('');
                onEngine(added.value);
                setLateName('');
              } else {
                setActionError(added.error.code === 'LATE_JOIN_BLOCKED' ? copy.lateJoinBlocked : copy.errorGeneric);
              }
            }}
          >
            {copy.addLateJoiner}
          </button>
        </div>
        {actionError ? <p className="pp-error">{actionError}</p> : null}
      </section>

      {state.groups.length >= 2 ? (
        <section className="pp-card">
          <h2 className="pp-section-title">{copy.mergeGroups}</h2>
          {state.groups.map((group) => (
            <label key={group.id} className="pp-check">
              <input
                type="checkbox"
                checked={mergeIds.includes(group.id)}
                onChange={(event) =>
                  setMergeIds((current) =>
                    event.target.checked ? [...current, group.id] : current.filter((id) => id !== group.id),
                  )
                }
              />
              <span>{group.name}</span>
            </label>
          ))}
          <button
            type="button"
            className="pp-btn"
            onClick={() => {
              const merged = mergeGroups(state, mergeIds);
              if (merged.ok) {
                setActionError('');
                onEngine(merged.value);
                setMergeIds([]);
              } else {
                setActionError(copy.mergeFailed);
              }
            }}
          >
            {copy.mergeSelected}
          </button>
          {actionError ? <p className="pp-error">{actionError}</p> : null}
        </section>
      ) : null}
    </div>
  );
}

function ScoreControl({
  copy,
  label,
  value,
  onDelta,
  onType,
}: {
  copy: CopyBundle;
  label: string;
  value: number | null;
  onDelta: (delta: number) => void;
  onType: (raw: string) => void;
}) {
  return (
    <div className="pp-step">
      <button type="button" className="pp-icon-btn" aria-label={`${copy.decreaseScore} ${label}`} onClick={() => onDelta(-1)}>
        −
      </button>
      <input
        className="pp-score-input"
        inputMode="numeric"
        aria-label={label}
        value={value ?? ''}
        onChange={(event) => onType(event.target.value)}
      />
      <button type="button" className="pp-icon-btn" aria-label={`${copy.increaseScore} ${label}`} onClick={() => onDelta(1)}>
        +
      </button>
    </div>
  );
}

export function advanceRound(state: TournamentState, groupId: string | null): TournamentState | null {
  const generated = generateRound(state, state.groups.length > 0 ? { groupId } : {});
  return generated.ok ? generated.value.state : null;
}
