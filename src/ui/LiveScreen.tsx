import type { GroupGenderCategory, Player as LivePlayer } from '../engine/types.ts';
import { groupFixedPairing, isStrictMixedGroup } from '../engine/gender.ts';
import { groupDisplayName, groupDisplayNameById } from '../lib/groupDisplayName.ts';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { CopyBundle, Locale } from '../i18n.ts';
import {
  addLateJoiner,
  applyScore,
  availableCourtsForGroupRound,
  closeGroupRound,
  computeAmericanoRoundEtas,
  computeMultiDayRoundSchedule,
  eligiblePlayers,
  estimateMexicanoCatchUp,
  setPlayerPresence,
  temporarilyDisabledPlayers,
  computeStandings,
  computeTeamStandings,
  canRecalculateCurrentRound,
  finalsStatus,
  finishTournament,
  generateRound,
  multiGroupRestOverrideAvailable,
  recalculateCurrentRound,
  moveMatchCourt,
  groupCategoryOf,
  isGenderAllowedInGroup,
  movePlayerToGroup,
  sanitizeGroupGenderCategory,
  renamePlayer,
  substitutePlayer,
  substitutionCandidates,
  replacedRecordOf,
  reopenTournament,
  restoreMatch,
  voidMatch,
  setCourtClosed,
  switchMexicanoOption,
  upcomingAmericanoSchedule,
  teamAmericanoMeta,
  isFixedTeamConfig,
  isPlayedMatch,
  isSettledMatch,
  setEngineGroupColor,
  stableMultiDayPlannedRounds,
  superMexicanoCourtBonus,
} from '../engine/index.ts';
import { computeEloRatings } from '../engine/mexicano.ts';
import type { PlayerGender } from '../engine/types.ts';
import { knockoutStageLabel } from './finalsLabels.ts';
import type { Match, MixedPool, TournamentDay, TournamentState } from '../engine/types.ts';
import type { RoundScheduleSlot, SubstitutionSource } from '../engine/index.ts';
import { OPEN_GROUP_KEY } from '../engine/types.ts';
import { formatShortScheduleDate } from '../lib/flyerGenerator.ts';
import { foldName, nameMatchesFilter } from '../lib/foldName.ts';
import { livestreamHref } from '../lib/livestream.ts';
import { isMultiDaySchedule } from '../lib/scheduleDays.ts';
import { nextPlayerId } from '../state/ids.ts';
import { moveItemById } from '../state/draftOps.ts';
import { applyDraftValue, type ScoreDraft } from '../state/scoreDraft.ts';
import type { StoredTournament, TournamentPhase } from '../state/storage.ts';
import {
  MAX_MULTI_GROUP_OVERRIDES,
  type MultiGroupOverride,
  type MultiGroupOverrideKind,
} from '../lib/multiGroupOverrides.ts';
import { applyMexicanoAlgo, type MexicanoAlgo } from '../state/templates.ts';
import { howWePlayRules } from '../lib/howWePlay.ts';
import { AlgoChips, AlgoInfo, AmInfo, algoName, amName, type EloGroup } from './InfoDialogs.tsx';
import { placePicker, ScorePicker, type ScorePickerState } from './ScorePicker.tsx';
import { ScoreTriggerButton } from './ScoreTriggerButton.tsx';
import { LateScoreConfirmDialog } from './LateScoreConfirmDialog.tsx';
import { isAfterTournamentDate } from '../lib/tournamentDate.ts';
import { StandingsTable } from './StandingsTable.tsx';
import { sortGroupBlocksByCourtSetup, sortMatchesByCourtSetup } from '../lib/displayOrder.ts';
import { TvIcon } from './TvIcon.tsx';
import { ViewerFilter, ViewerFilterEmpty } from './ViewerFilter.tsx';
import type { ReactNode } from 'react';
import { ScanPanel, type ScanImportItem } from './ScanPanel.tsx';
import { LiveSyncIndicator } from './LiveSyncIndicator.tsx';
import { AmericanoScheduleView } from './AmericanoScheduleView.tsx';
import { applyAmericanoScheduleMove, type ScheduleMoveRequest } from '../engine/americanoSchedule.ts';
import { GroupBadge, GroupBadgeFor, GroupColorDot, GroupColorPicker } from './GroupBadge.tsx';
import { groupColorOf, resolveGroupColors, type GroupColorId } from '../lib/groupColors.ts';
import type { LiveSyncStatus } from '../lib/liveSync.ts';
import { ResultsShareCard } from './ResultsShareCard.tsx';

interface LiveScreenProps {
  copy: CopyBundle;
  locale: Locale;
  tournament: StoredTournament;
  pendingScores: Record<string, ScoreDraft>;
  readOnly?: boolean;
  spectator?: boolean;
  /** Display name of the signed-in organizer, recorded in the multi-group override log. */
  organizerName?: string | null;
  liveSyncStatus?: LiveSyncStatus;
  viewerFilter?: string;
  shareHref?: string;
  /** Reason the share link cannot be copied yet (offline or unsynced draft). */
  shareBlockedReason?: string | null;
  onShareBlocked?: (reason: string) => void;
  /** Private test tournaments: TV link that carries the secret view key. */
  tvShareHref?: string;
  onViewerFilter?: (value: string) => void;
  onPending: (pending: Record<string, ScoreDraft>) => void;
  onTournament: (tournament: StoredTournament, pending?: Record<string, ScoreDraft>) => void;
  onSetup: () => void;
  onOpenTv?: () => void;
  onToast: (message: string) => void;
  coOrganizersSlot?: ReactNode;
  photosSlot?: ReactNode;
}


function formatEventDate(iso: string): string {
  const parts = iso.split('-');
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : iso;
}

/** Maps the stored Mexicano option (plus the Elo flag) to the prototype's variant id. */
function currentMexicanoAlgo(config: TournamentState['config']): MexicanoAlgo {
  if (config.useElo) return 'elo';
  if (config.mexicanoOption === 'rematch_avoidance') return 'rotation';
  if (config.mexicanoOption === 'balanced') return 'swiss';
  if (config.mexicanoOption === 'court_priority') return 'rei';
  if (config.mexicanoOption === 'super8') return 'super8';
  if (config.mexicanoOption === 'super_mexicano') return 'super_mexicano';
  if (config.mexicanoOption === 'team') return 'team';
  return 'classic';
}


/** Current Elo ratings per group (or for the whole field), sorted from highest to lowest. */
function eloGroupsOf(state: TournamentState, copy: CopyBundle): EloGroup[] {
  if (!state.matches.some((match) => isPlayedMatch(match))) {
    return [];
  }
  const pools: Array<{ label: string; players: TournamentState['players'] }> =
    state.groups.length > 0
      ? state.groups.map((group) => ({ label: groupDisplayName(group, copy), players: state.players.filter((player) => player.groupId === group.id) }))
      : [{ label: '', players: state.players }];
  return pools
    .map((pool) => {
      const ids = pool.players.map((player) => player.id);
      const ratings = computeEloRatings(ids, state.matches);
      const rows = pool.players
        .filter((player) => player.active)
        .map((player) => ({ id: player.id, name: player.name, rating: Math.round(ratings.get(player.id) ?? 1000) }))
        .sort((a, b) => b.rating - a.rating || a.name.localeCompare(b.name));
      return { label: pool.label, rows };
    })
    .filter((group) => group.rows.length > 0);
}

function playerName(state: TournamentState, playerId: string): string {
  return state.players.find((player) => player.id === playerId)?.name ?? playerId;
}

/** Round transition length: covers the 520 ms outgoing and 620 ms incoming animations. */
export const ROUND_TRANSITION_MS = 700;

function currentRound(state: TournamentState, groupId: string | null): number {
  return state.groupRounds[groupId ?? OPEN_GROUP_KEY] ?? 0;
}

function currentMatches(state: TournamentState, groupId: string | null): Match[] {
  if (groupId !== null && state.waitingGroups?.includes(groupId)) {
    return [];
  }
  const round = currentRound(state, groupId);
  return state.matches.filter(
    (match) => match.roundNumber === round && (groupId === null ? match.groupId === null : match.groupId === groupId),
  );
}

function draftFor(match: Match, pending: Record<string, ScoreDraft>): ScoreDraft {
  if (pending[match.id]) {
    return pending[match.id]!;
  }
  return {
    scoreA: match.scoreA,
    scoreB: match.scoreB,
  };
}

function isOpenMatch(match: Match, draft: ScoreDraft): boolean {
  const a = draft.scoreA ?? match.scoreA ?? 0;
  const b = draft.scoreB ?? match.scoreB ?? 0;
  return match.status !== 'done' && a === 0 && b === 0;
}

function smallestGroupId(state: TournamentState): string {
  if (state.groups.length === 0) {
    return '';
  }
  let best = state.groups[0]!;
  let bestSize = state.players.filter((player) => player.active && player.groupId === best.id).length;
  for (const group of state.groups.slice(1)) {
    const size = state.players.filter((player) => player.active && player.groupId === group.id).length;
    if (size < bestSize) {
      best = group;
      bestSize = size;
    }
  }
  return best.id;
}

function withRoundCompletion(
  base: StoredTournament,
  nextState: TournamentState,
  groupId: string | null,
  roundNumber: number,
  completedAtMs: number = Date.now(),
): StoredTournament {
  if (nextState.config.format !== 'americano' || roundNumber < 1) {
    return base;
  }
  const key = groupId ?? OPEN_GROUP_KEY;
  if (base.roundCompletedAt?.[key]?.[roundNumber]) {
    return base;
  }
  const existingGroup = base.roundCompletedAt?.[key] ?? {};
  return {
    ...base,
    roundCompletedAt: {
      ...(base.roundCompletedAt ?? {}),
      [key]: { ...existingGroup, [roundNumber]: completedAtMs },
    },
  };
}

/**
 * Drops round completion timestamps for rounds that no longer exist (for example an unplayed
 * final round rolled back after a knockout match was voided) or whose matches are not all settled.
 */
function pruneRoundCompletion(base: StoredTournament): StoredTournament {
  if (!base.roundCompletedAt) {
    return base;
  }
  const engine = base.engine;
  let changed = false;
  const next: Record<string, Record<number, number>> = {};
  for (const [key, rounds] of Object.entries(base.roundCompletedAt)) {
    const kept: Record<number, number> = {};
    for (const [roundKey, ts] of Object.entries(rounds)) {
      const roundNumber = Number(roundKey);
      const current = engine.groupRounds[key] ?? 0;
      const roundMatches = engine.matches.filter(
        (item) => (item.groupId ?? OPEN_GROUP_KEY) === key && item.roundNumber === roundNumber,
      );
      const settled =
        roundMatches.length > 0 &&
        roundMatches.every((item) => item.voided === true || item.status === 'done');
      if (roundNumber <= current && settled) {
        kept[roundNumber] = ts;
      } else {
        changed = true;
      }
    }
    next[key] = kept;
  }
  return changed ? { ...base, roundCompletedAt: next } : base;
}

function mixedLiveEntries(
  state: TournamentState,
  groupId: string | null,
  members: readonly LivePlayer[],
): Array<{ key: string; ids: string[]; label: string }> {
  const byId = new Map(members.map((player) => [player.id, player]));
  const { pairs, unpaired } = groupFixedPairing(state, groupId, members.map((player) => player.id));
  const entries = pairs.map(([a, b]) => ({
    key: a,
    ids: [a, b],
    label: (byId.get(a)?.name ?? a) + ' / ' + (byId.get(b)?.name ?? b),
  }));
  // Unpaired players remain visible so the organizer can manage them individually.
  for (const id of unpaired) {
    entries.push({ key: id, ids: [id], label: byId.get(id)?.name ?? id });
  }
  return entries;
}

export function LiveScreen({
  copy,
  locale,
  tournament,
  pendingScores,
  readOnly = false,
  spectator = false,
  organizerName = null,
  liveSyncStatus = 'idle',
  viewerFilter = '',
  shareHref,
  shareBlockedReason = null,
  onShareBlocked,
  tvShareHref,
  onViewerFilter,
  onPending,
  onTournament,
  onSetup,
  onOpenTv,
  onToast,
  coOrganizersSlot,
  photosSlot,
}: LiveScreenProps) {
  const [liveScheduleOpen, setLiveScheduleOpen] = useState(false);
  const state = tournament.engine;
  const phase: TournamentPhase = tournament.phase;
  const [moreOpen, setMoreOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [modeOpen, setModeOpen] = useState(false);
  const [lateName, setLateName] = useState('');
  const [lateGender, setLateGender] = useState<'' | PlayerGender>('');
  const [lateGroup, setLateGroup] = useState(() => smallestGroupId(state));
  const [lateScanOpen, setLateScanOpen] = useState(false);
  const [courtMoveFor, setCourtMoveFor] = useState<string | null>(null);
  const [courtMsg, setCourtMsg] = useState('');
  const [picker, setPicker] = useState<ScorePickerState | null>(null);
  const [algoInfo, setAlgoInfo] = useState(false);
  const [amInfo, setAmInfo] = useState(false);
  const [copied, setCopied] = useState(false);
  const [tvCopied, setTvCopied] = useState(false);
  /**
   * Round transition state per round block (group id, or OPEN_GROUP_KEY for open tournaments).
   * `matches` holds the outgoing snapshot while the transition runs and is null afterwards;
   * `token` stays so the incoming wrapper keeps its identity and is not re-mounted when the transition ends.
   */
  const [leavingByGroup, setLeavingByGroup] = useState<Record<string, { matches: Match[] | null; token: number }>>({});
  const leavingTimers = useRef<Record<string, number>>({});
  const leavingTokens = useRef(0);

  useEffect(() => {
    const timers = leavingTimers.current;
    return () => {
      for (const timer of Object.values(timers)) {
        window.clearTimeout(timer);
      }
    };
  }, []);

  /** Starts the round transition for one round block only; other groups keep their own state. */
  function startLeaving(groupId: string | null, matches: Match[]) {
    const key = groupId ?? OPEN_GROUP_KEY;
    leavingTokens.current += 1;
    const token = leavingTokens.current;
    setLeavingByGroup((prev) => ({ ...prev, [key]: { matches, token } }));
    const previousTimer = leavingTimers.current[key];
    if (previousTimer !== undefined) {
      window.clearTimeout(previousTimer);
    }
    leavingTimers.current[key] = window.setTimeout(() => {
      delete leavingTimers.current[key];
      setLeavingByGroup((prev) => {
        if (prev[key]?.token !== token) {
          return prev;
        }
        return { ...prev, [key]: { matches: null, token } };
      });
    }, ROUND_TRANSITION_MS);
  }
  const grouped = state.groups.length > 0;
  const liveTeamMeta =
    state.config.format === 'americano' && state.config.americanoVariant === 'team' && !grouped
      ? teamAmericanoMeta(state.players.filter((player) => player.active).length, Math.max(1, state.courts.filter((court) => !court.closed).length), state.config.maxRounds)
      : null;
  const openLeaving = leavingByGroup[OPEN_GROUP_KEY];
  const openOutgoing = openLeaving?.matches ?? null;
  const scoresEditable = !readOnly && phase === 'live';
  const filterOn = spectator && foldName(viewerFilter).length > 0;

  function matchVisible(match: Match): boolean {
    if (!filterOn) {
      return true;
    }
    return [match.teamA[0], match.teamA[1], match.teamB[0], match.teamB[1]].some((playerId) => nameMatchesFilter(playerName(state, playerId), viewerFilter));
  }

  function renderName(playerId: string) {
    const name = playerName(state, playerId);
    if (!spectator) {
      return name;
    }
    const hit = nameMatchesFilter(name, viewerFilter);
    return (
      <span
        data-player-name={name}
        data-player-hit={hit ? '1' : undefined}
        role="button"
        tabIndex={0}
        title={copy.filterNameTitle + name}
        onClick={() => onViewerFilter?.(name)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            onViewerFilter?.(name);
          }
        }}
        style={{
          cursor: 'pointer',
          color: hit ? '#D8F028' : undefined,
          textDecoration: hit ? 'underline' : undefined,
          textDecorationColor: hit ? '#FF9B1A' : undefined,
          textUnderlineOffset: 2,
        }}
      >
        {name}
      </span>
    );
  }
  const unit = state.config.scoreUnit === 'points' ? copy.points : copy.gamesUnit;
  const howWePlay = howWePlayRules(copy, state.config);
  const targetLabel =
    (state.config.scoreMode === 'total' ? copy.totalPrefix : copy.untilPrefix) +
    state.config.targetValue +
    ' ' +
    unit +
    (state.config.scoreMode === 'target' ? copy.toWin : '');

  const [lateScoreChange, setLateScoreChange] = useState<{ matchId: string; draft: ScoreDraft; toast?: string; pastEdit?: boolean } | null>(null);
  /** Past-round match currently open in the inline editor (organizer only). */
  const [pastEdit, setPastEdit] = useState<{ matchId: string; draft: ScoreDraft } | null>(null);
  /** Shown after a past-round correction when the current round of that group is still 0 : 0. */
  const [recalcPrompt, setRecalcPrompt] = useState<{ matchId: string; groupId: string | null } | null>(null);
  const pastEditable = !readOnly && !spectator && phase === 'live';
  /** Organizer-only void/restore and group-move controls. */
  const organizerControls = pastEditable;
  const [voidConfirmFor, setVoidConfirmFor] = useState<string | null>(null);
  /** Round held back by the rest rule while nothing else can progress: organizer override prompt. */
  const [restOverridePrompt, setRestOverridePrompt] = useState<{ groupId: string; random: boolean; name: string } | null>(null);
  /** Substitution held back by the rest rule: organizer override offered in the substitution panel. */
  const [subRestPrompt, setSubRestPrompt] = useState<string | null>(null);
  const [rosterOpen, setRosterOpen] = useState(false);
  const [moveFor, setMoveFor] = useState<string | null>(null);
  const [moveTarget, setMoveTarget] = useState('');
  const [voidOldMatches, setVoidOldMatches] = useState(true);
  /** Organizer-only injury substitution panel (roster entry key). */
  const [subFor, setSubFor] = useState<string | null>(null);
  const [subInjured, setSubInjured] = useState('');
  const [subSource, setSubSource] = useState<SubstitutionSource>('walk_in');
  const [subName, setSubName] = useState('');
  const [subPool, setSubPool] = useState<MixedPool | ''>('');
  const [subCandidate, setSubCandidate] = useState('');
  const [subDone, setSubDone] = useState<{ key: string; substituteId: string; message: string; overlap: boolean } | null>(null);
  const [catchUpNowMs, setCatchUpNowMs] = useState<number>(() => Date.now());
  const hasDisabledMexicano =
    phase === 'live' &&
    !readOnly &&
    state.config.format === 'mexicano' &&
    temporarilyDisabledPlayers(state).length > 0;

  useEffect(() => {
    if (!hasDisabledMexicano) {
      return;
    }
    const immediate = window.setTimeout(() => setCatchUpNowMs(Date.now()), 0);
    const timer = window.setInterval(() => setCatchUpNowMs(Date.now()), 30_000);
    return () => {
      window.clearTimeout(immediate);
      window.clearInterval(timer);
    };
  }, [hasDisabledMexicano]);
  const [subError, setSubError] = useState<string | null>(null);
  const [subAllowAnyGender, setSubAllowAnyGender] = useState(false);
  const [subGender, setSubGender] = useState<'' | PlayerGender>('');
  /** Roster entry whose inline edit panel is open (only one at a time). */
  const [editFor, setEditFor] = useState<string | null>(null);
  /** Draft names in the rename inputs of the open edit panel, keyed by player id. */
  const [renameDrafts, setRenameDrafts] = useState<Record<string, string>>({});
  const [renameError, setRenameError] = useState<{ playerId: string; message: string } | null>(null);

  function toggleVoid(match: Match) {
    const voided = match.voided === true;
    const result = voided ? restoreMatch(state, match.id) : voidMatch(state, match.id);
    setVoidConfirmFor(null);
    if (!result.ok) {
      onToast(multiGroupErrorText(result.error.code, result.error.message) ?? knockoutErrorText(result.error.code) ?? copy.errorGeneric);
      return;
    }
    const keptIds = new Set(result.value.matches.map((item) => item.id));
    const cleaned = Object.fromEntries(
      Object.entries(pendingScores).filter(([id]) => id !== match.id && keptIds.has(id)),
    );
    onTournament(pruneRoundCompletion({ ...tournament, engine: result.value }), cleaned);
    if (pastEdit?.matchId === match.id) {
      setPastEdit(null);
    }
    onToast(voided ? copy.matchRestoredToast : copy.matchVoidedToast);
  }

  function renderVoidControl(match: Match) {
    if (!organizerControls) {
      return null;
    }
    if (match.voided === true) {
      return (
        <div className="pp-void-actions">
          <button type="button" className="pp-pill pp-void-btn" data-restore-match={match.id} onClick={() => toggleVoid(match)}>
            {copy.restoreMatchAction}
          </button>
        </div>
      );
    }
    if (voidConfirmFor === match.id) {
      return (
        <div className="pp-void-actions pp-void-confirm" role="status" data-void-confirm={match.id}>
          <span className="pp-hint pp-void-question">{copy.confirmVoidMatch}</span>
          <button type="button" className="pp-pill" data-void-cancel={match.id} onClick={() => setVoidConfirmFor(null)}>
            {copy.cancelVoidMatch}
          </button>
          <button type="button" className="pp-pill pp-void-btn" data-void-confirm-yes={match.id} onClick={() => toggleVoid(match)}>
            {copy.voidMatchAction}
          </button>
        </div>
      );
    }
    return (
      <div className="pp-void-actions">
        <button type="button" className="pp-pill pp-void-btn" data-void-match={match.id} onClick={() => setVoidConfirmFor(match.id)}>
          {copy.voidMatchAction}
        </button>
      </div>
    );
  }

  function voidedBadge(match: Match) {
    if (match.voided !== true) {
      return null;
    }
    return (
      <span className="pp-voided-badge" data-voided-badge={match.id}>
        {copy.voidedBadge}
      </span>
    );
  }

  const teamMode = isFixedTeamConfig(state.config);

  function rosterEntries(groupId: string | null): Array<{ key: string; ids: string[]; label: string }> {
    const members = state.players.filter((player) => player.active && player.groupId === groupId);
    if (teamMode) {
      if (isStrictMixedGroup(state, groupId)) {
        return mixedLiveEntries(state, groupId, members);
      }
      const entries: Array<{ key: string; ids: string[]; label: string }> = [];
      for (let i = 0; i + 1 < members.length; i += 2) {
        const a = members[i]!;
        const b = members[i + 1]!;
        entries.push({ key: a.id, ids: [a.id, b.id], label: a.name + ' / ' + b.name });
      }
      return entries;
    }
    return members.map((player) => ({ key: player.id, ids: [player.id], label: player.name }));
  }

  function absentEntries(groupId: string | null): Array<{ key: string; ids: string[]; label: string }> {
    const members = temporarilyDisabledPlayers(state, groupId);
    if (teamMode) {
      if (isStrictMixedGroup(state, groupId)) {
        return mixedLiveEntries(state, groupId, members);
      }
      const entries: Array<{ key: string; ids: string[]; label: string }> = [];
      for (let i = 0; i + 1 < members.length; i += 2) {
        const a = members[i]!;
        const b = members[i + 1]!;
        entries.push({ key: a.id, ids: [a.id, b.id], label: a.name + ' / ' + b.name });
      }
      if (members.length % 2 === 1) {
        const last = members[members.length - 1]!;
        entries.push({ key: last.id, ids: [last.id], label: last.name });
      }
      return entries;
    }
    return members.map((player) => ({ key: player.id, ids: [player.id], label: player.name }));
  }

  function togglePresence(playerId: string, label: string, present: boolean) {
    const result = setPlayerPresence(state, playerId, present);
    if (!result.ok) {
      const code = result.error.code;
      onToast(
        code === 'PRESENCE_TOO_FEW_PLAYERS'
          ? copy.presenceTooFewPlayers
          : code === 'PRESENCE_FINALS_STARTED'
            ? copy.presenceFinalsStarted
            : code === 'SUPER8_REQUIRES_EIGHT'
              ? copy.super8NeedEight
              : copy.presenceFailed,
      );
      return;
    }
    const keptIds = new Set(result.value.state.matches.map((match) => match.id));
    const removed = new Set(state.matches.filter((match) => !keptIds.has(match.id)).map((match) => match.id));
    const cleaned = Object.fromEntries(Object.entries(pendingScores).filter(([id]) => !removed.has(id)));
    onTournament({ ...tournament, engine: result.value.state }, cleaned);
    setMoveFor(null);
    setSubFor(null);
    setEditFor(null);
    onToast((present ? copy.playerEnabledToast : copy.playerDisabledToast).replace('{name}', label));
  }

  function hasScoredSourceMatch(ids: string[], groupId: string): boolean {
    const set = new Set(ids);
    return state.matches.some(
      (match) =>
        match.groupId === groupId &&
        match.stage === undefined &&
        match.voided !== true &&
        !((match.scoreA ?? 0) === 0 && (match.scoreB ?? 0) === 0) &&
        [...match.teamA, ...match.teamB].some((id) => set.has(id)),
    );
  }

  function openMove(key: string, ids: string[], groupId: string) {
    if (moveFor === key) {
      setMoveFor(null);
      return;
    }
    const movedPlayers = ids
      .map((id) => state.players.find((player) => player.id === id))
      .filter((player): player is NonNullable<typeof player> => player !== undefined);
    const other = state.groups.find(
      (group) =>
        group.id !== groupId &&
        movedPlayers.every((player) => isGenderAllowedInGroup(player.gender, group.genderCategory)),
    );
    setMoveTarget(other?.id ?? '');
    setVoidOldMatches(hasScoredSourceMatch(ids, groupId));
    setMoveFor(key);
  }

  function confirmMove(playerId: string, memberIds: string[]) {
    const moved = movePlayerToGroup(state, playerId, moveTarget, { voidSourceMatches: voidOldMatches });
    if (!moved.ok) {
      const code = moved.error.code;
      onToast(
        code === 'GROUP_MOVE_TOO_FEW_PLAYERS'
          ? copy.groupMoveTooFewPlayers
          : code === 'GROUP_MOVE_FINALS_STARTED'
            ? copy.groupMoveFinalsStarted
            : code === 'GROUP_GENDER_MISMATCH'
              ? copy.groupGenderWrongHint.replace('{count}', '1')
              : copy.groupMoveFailed,
      );
      return;
    }
    const keptIds = new Set(moved.value.state.matches.map((match) => match.id));
    const removed = new Set(state.matches.filter((match) => !keptIds.has(match.id)).map((match) => match.id));
    const cleaned = Object.fromEntries(Object.entries(pendingScores).filter(([id]) => !removed.has(id)));
    onTournament({ ...tournament, engine: moved.value.state }, cleaned);
    const groupName = groupDisplayNameById(state.groups, moveTarget, copy) ?? moveTarget;
    const names = memberIds.map((id) => playerName(state, id)).join(' / ');
    onToast(copy.playerMovedToast.replace('{name}', names).replace('{group}', groupName));
    setMoveFor(null);
    setEditFor(null);
  }

  const mixedMode = state.config.format === 'americano' && state.config.americanoVariant === 'mixed';
  const canMoveGroups = state.groups.length >= 2;

  function groupLabel(groupId: string | null): string {
    return groupDisplayNameById(state.groups, groupId, copy) ?? '';
  }

  /** Name of the player record that this substitute replaced, if the record is a substitute. */
  function replacedNameOf(playerId: string): string | null {
    const replacedId = replacedRecordOf(state, playerId);
    if (replacedId === null) {
      return null;
    }
    const replaced = state.players.find((player) => player.id === replacedId);
    return replaced ? replaced.name : null;
  }

  function openSubstitute(key: string, ids: string[]) {
    setMoveFor(null);
    setSubError(null);
    if (subFor === key) {
      setSubFor(null);
      return;
    }
    setSubInjured(ids[0] ?? '');
    setSubSource('walk_in');
    setSubName('');
    setSubPool('');
    setSubCandidate('');
    setSubFor(key);
  }

  function substitutionErrorText(code: string): string {
    if (code === 'SUBSTITUTION_CONFLICT') return copy.substitutionConflict;
    if (code === 'SUBSTITUTION_INVALID') return copy.substitutionInvalid;
    if (code === 'GROUP_GENDER_MISMATCH') return copy.substituteGenderMismatchError;
    if (code === 'INVALID_PLAYER') return copy.substitutionInvalidName;
    return copy.substitutionFailed;
  }

  function confirmSubstitute(key: string, overrideRest = false) {
    const injured = state.players.find((player) => player.id === subInjured);
    if (!injured) {
      return;
    }
    const replacement =
      subSource === 'walk_in'
        ? {
            kind: 'walk_in' as const,
            name: subName,
            ...(mixedMode && subPool ? { mixedPool: subPool } : {}),
            ...(subGender ? { gender: subGender } : {}),
          }
        : { kind: subSource, playerId: subCandidate };
    const allowAnyGender = organizerControls && subAllowAnyGender;
    const result = substitutePlayer(state, injured.id, replacement, {
      allowMultiGroupRestOverride: overrideRest,
      allowAnyGenderOverride: allowAnyGender,
    });
    if (!result.ok) {
      if (result.error.code === 'MULTI_GROUP_PLAYER_BUSY' || result.error.code === 'MULTI_GROUP_PLAYER_REST') {
        const name = blockedPersonName(result.error.message);
        if (result.error.code === 'MULTI_GROUP_PLAYER_REST' && organizerControls && !overrideRest) {
          setSubRestPrompt(name);
          setSubError(null);
          return;
        }
        setSubRestPrompt(null);
        setSubError(copy.multiGroupBusy.replace('{name}', name));
        return;
      }
      setSubError(substitutionErrorText(result.error.code));
      return;
    }
    setSubError(null);
    setSubRestPrompt(null);
    let nextTournament: StoredTournament = { ...tournament, engine: result.value.state };
    if (overrideRest) {
      nextTournament = recordOverride(
        nextTournament,
        'substitution',
        injured.groupId,
        null,
        result.value.replacedMatchIds,
        result.value.substituteName,
      );
    }
    if (result.value.genderOverrideUsed) {
      nextTournament = recordOverride(
        nextTournament,
        'gender_substitution',
        injured.groupId,
        null,
        result.value.replacedMatchIds,
        result.value.substituteName,
        {
          substitutePlayerId: result.value.substitutePlayerId,
          replacedPlayerId: result.value.injuredPlayerId,
          substituteGender: result.value.state.players.find((player) => player.id === result.value.substitutePlayerId)
            ?.gender,
        },
      );
    }
    onTournament(nextTournament);
    setSubAllowAnyGender(false);
    setSubGender('');
    const message = copy.substitutedToast.replace('{injured}', injured.name).replace('{substitute}', result.value.substituteName);
    onToast(message);
    setSubDone({ key, substituteId: result.value.substitutePlayerId, message, overlap: result.value.overlapWarning });
    setSubFor(null);
    setEditFor(null);
  }

  function renderSubstitutePanel(key: string, ids: string[]) {
    const injured = state.players.find((player) => player.id === subInjured && player.active) ?? state.players.find((player) => player.id === ids[0]);
    if (!injured) {
      return null;
    }
    const injuredGroupCategory = groupCategoryOf(state.groups, injured.groupId);
    const isGenderedSubGroup = injuredGroupCategory !== 'all';
    const allowAnyGender = organizerControls && subAllowAnyGender;
    const candidates = substitutionCandidates(state, injured.id, { allowAnyGenderOverride: allowAnyGender });
    const sourceCandidates = candidates.filter((candidate) => candidate.source === subSource);
    const chosen = sourceCandidates.find((candidate) => candidate.playerId === subCandidate);
    const showOverlap = subSource !== 'walk_in' && chosen !== undefined && (subSource === 'other_team' || chosen.activeElsewhere);
    const inheritedPool = state.mixedPools[injured.id] ?? 'A';
    return (
      <div className="pp-move-panel pp-sub-panel" data-sub-panel={key}>
        {ids.length > 1 ? (
          <label className="pp-move-target">
            <span className="pp-hint">{copy.substituteInjured}</span>
            <select
              className="pp-select"
              data-sub-injured={key}
              value={injured.id}
              aria-label={copy.substituteInjured}
              onChange={(event) => {
                setSubInjured(event.target.value);
                setSubCandidate('');
                setSubError(null);
              }}
            >
              {ids.map((id) => (
                <option key={id} value={id}>
                  {playerName(state, id)}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <div className="pp-hint" data-sub-injured-label={key}>
            {copy.substituteInjured}: <strong>{injured.name}</strong>
          </div>
        )}
        <fieldset className="pp-sub-sources">
          <legend className="pp-hint">{copy.substituteSource}</legend>
          {(
            [
              ['walk_in', copy.substituteWalkIn],
              ['eliminated', copy.substituteEliminated],
              ['other_team', copy.substituteOtherTeam],
            ] as Array<[SubstitutionSource, string]>
          ).map(([source, label]) => (
            <label key={source} className="pp-move-void">
              <input
                type="radio"
                name={'sub-source-' + key}
                data-sub-source={source}
                checked={subSource === source}
                onChange={() => {
                  setSubSource(source);
                  setSubCandidate('');
                  setSubError(null);
                }}
              />
              <span>{label}</span>
            </label>
          ))}
        </fieldset>
        {subSource === 'walk_in' ? (
          <>
            <label className="pp-move-target">
              <span className="pp-hint">{copy.substituteNameLabel}</span>
              <input
                className="pp-input"
                type="text"
                maxLength={80}
                data-sub-name={key}
                value={subName}
                aria-label={copy.substituteNameLabel}
                onChange={(event) => {
                  setSubName(event.target.value);
                  setSubError(null);
                }}
              />
            </label>
            {isGenderedSubGroup ? (
              <label className="pp-move-target">
                <span className="pp-hint">{copy.playerGenderLabel}</span>
                <select
                  className="pp-select"
                  data-sub-gender={key}
                  value={subGender}
                  aria-label={copy.playerGenderLabel}
                  onChange={(event) => {
                    const val = event.target.value;
                    setSubGender(val === 'male' || val === 'female' ? val : '');
                    setSubError(null);
                  }}
                >
                  <option value="">{copy.playerGenderUnset}</option>
                  <option value="male">{copy.playerGenderMale}</option>
                  <option value="female">{copy.playerGenderFemale}</option>
                </select>
              </label>
            ) : null}
            {mixedMode && !isGenderedSubGroup ? (
              <label className="pp-move-target">
                <span className="pp-hint">{copy.substitutePool}</span>
                <select
                  className="pp-select"
                  data-sub-pool={key}
                  value={subPool || inheritedPool}
                  aria-label={copy.substitutePool}
                  onChange={(event) => setSubPool(event.target.value === 'B' ? 'B' : 'A')}
                >
                  <option value="A">{copy.poolA.replace(/:\s*$/, '')}</option>
                  <option value="B">{copy.poolB.replace(/:\s*$/, '')}</option>
                </select>
              </label>
            ) : null}
          </>
        ) : sourceCandidates.length === 0 ? (
          <div className="pp-hint" data-sub-none={key}>
            {copy.substituteNone}
          </div>
        ) : (
          <label className="pp-move-target">
            <span className="pp-hint">{copy.substitutePick}</span>
            <select
              className="pp-select"
              data-sub-candidate={key}
              value={subCandidate}
              aria-label={copy.substitutePick}
              onChange={(event) => {
                setSubCandidate(event.target.value);
                setSubError(null);
              }}
            >
              <option value="">{copy.substitutePick}</option>
              {sourceCandidates.map((candidate) => (
                <option key={candidate.playerId} value={candidate.playerId}>
                  {candidate.name + (state.groups.length > 1 && candidate.groupId ? ' (' + groupLabel(candidate.groupId) + ')' : '')}
                </option>
              ))}
            </select>
          </label>
        )}
        {isGenderedSubGroup && organizerControls ? (
          <div style={{ display: 'grid', gap: 6 }}>
            <label className="pp-move-void">
              <input
                type="checkbox"
                data-sub-allow-any-gender={key}
                checked={subAllowAnyGender}
                onChange={(event) => {
                  setSubAllowAnyGender(event.target.checked);
                  setSubError(null);
                }}
              />
              <span>{copy.substituteAllowAnyGender}</span>
            </label>
            {subAllowAnyGender ? (
              <div className="pp-sub-warning" role="status" data-sub-any-gender-warning={key}>
                {'⚠ ' + copy.substituteAllowAnyGenderWarning}
              </div>
            ) : null}
          </div>
        ) : null}
        {showOverlap ? (
          <div className="pp-sub-warning" role="status" data-sub-overlap={key}>
            {'⚠ ' + copy.substituteOverlapWarning}
          </div>
        ) : null}
        {subError ? (
          <div className="pp-sub-error" role="alert" data-sub-error={key}>
            {subError}
          </div>
        ) : null}
        {subRestPrompt && organizerControls ? (
          <div className="pp-recalc-prompt" role="alertdialog" data-sub-rest-override={key}>
            <div className="pp-recalc-title">{copy.multiGroupOverrideTitle}</div>
            <div className="pp-recalc-body">{copy.multiGroupSubOverrideBody.replace('{name}', subRestPrompt)}</div>
            <div className="pp-recalc-body">{'⚠ ' + copy.multiGroupSubOverrideWarning}</div>
            <div className="pp-past-actions">
              <button type="button" className="pp-pill" data-sub-rest-cancel={key} onClick={() => setSubRestPrompt(null)}>
                {copy.multiGroupOverrideCancel}
              </button>
              <button type="button" className="pp-btn pp-past-save" data-sub-rest-confirm={key} onClick={() => confirmSubstitute(key, true)}>
                {copy.multiGroupSubOverrideConfirm}
              </button>
            </div>
          </div>
        ) : null}
        <div className="pp-past-actions">
          <button type="button" className="pp-pill" data-sub-cancel={key} onClick={() => setSubFor(null)}>
            {copy.cancelSubstitute}
          </button>
          <button
            type="button"
            className="pp-btn pp-past-save"
            data-sub-confirm={key}
            disabled={subSource === 'walk_in' ? subName.trim().length === 0 : !chosen}
            onClick={() => confirmSubstitute(key)}
          >
            {copy.confirmSubstitute}
          </button>
        </div>
      </div>
    );
  }

  function openEdit(key: string, ids: string[]) {
    setMoveFor(null);
    setSubFor(null);
    setRenameError(null);
    if (editFor === key) {
      setEditFor(null);
      return;
    }
    const drafts: Record<string, string> = {};
    for (const id of ids) {
      drafts[id] = playerName(state, id);
    }
    setRenameDrafts(drafts);
    setEditFor(key);
  }

  function saveRename(playerId: string) {
    const draft = renameDrafts[playerId] ?? '';
    const result = renamePlayer(state, playerId, draft);
    if (!result.ok) {
      const code = result.error.code;
      setRenameError({
        playerId,
        message:
          code === 'EMPTY_NAME'
            ? copy.renameEmptyName
            : code === 'DUPLICATE_NAME'
              ? copy.renameDuplicateName
              : code === 'NAME_TOO_LONG'
                ? copy.renameTooLong
                : copy.renameFailed,
      });
      return;
    }
    setRenameError(null);
    if (!result.changed) {
      setEditFor(null);
      return;
    }
    const previous = playerName(state, playerId);
    onTournament({ ...tournament, engine: result.value });
    setEditFor(null);
    onToast(copy.playerRenamedToast.replace('{old}', previous).replace('{name}', draft.trim()));
  }

  function renderRenameFields(key: string, ids: string[]) {
    return (
      <div className="pp-rename-section" data-rename-section={key}>
        {ids.map((id) => {
          const current = playerName(state, id);
          const draft = renameDrafts[id] ?? current;
          const inputId = 'pp-rename-' + key + '-' + id;
          const error = renameError && renameError.playerId === id ? renameError.message : null;
          return (
            <div key={id} className="pp-rename-field">
              <label className="pp-hint" htmlFor={inputId}>
                {ids.length > 1 ? copy.renamePlayerLabel + ': ' + current : copy.renamePlayerLabel}
              </label>
              <div className="pp-rename-row">
                <input
                  id={inputId}
                  className="pp-input"
                  type="text"
                  maxLength={80}
                  data-rename-input={id}
                  value={draft}
                  placeholder={copy.renamePlayerPlaceholder}
                  aria-invalid={error ? true : undefined}
                  onChange={(event) => {
                    const value = event.target.value;
                    setRenameDrafts((drafts) => ({ ...drafts, [id]: value }));
                    if (renameError?.playerId === id) {
                      setRenameError(null);
                    }
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      saveRename(id);
                    }
                  }}
                />
                <button type="button" className="pp-btn pp-past-save pp-rename-save" data-rename-save={id} onClick={() => saveRename(id)}>
                  {copy.renamePlayerSave}
                </button>
              </div>
              {error ? (
                <div className="pp-sub-error" role="alert" data-rename-error={id}>
                  {error}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    );
  }

  function renderEditButton(key: string, ids: string[]) {
    const open = editFor === key;
    return (
      <button
        type="button"
        className={'pp-pill pp-edit-btn' + (open ? ' is-open' : '')}
        data-edit-player-btn={key}
        aria-expanded={open}
        onClick={() => openEdit(key, ids)}
      >
        {open ? copy.rosterEditClose : '✏️ ' + copy.rosterEditAction}
      </button>
    );
  }

  function renderRosterEntry(entry: { key: string; ids: string[]; label: string }, groupId: string | null) {
    const replaced = entry.ids.map((id) => ({ id, name: replacedNameOf(id) })).filter((item) => item.name !== null);
    return (
      <div key={entry.key} className="pp-roster-row" data-roster-entry={entry.key}>
        <div className="pp-roster-line">
          <span className="pp-roster-name">
            {entry.label}
            {replaced.map((item) => (
              <span key={item.id} className="pp-sub-note" data-sub-note={item.id}>
                {' ' + copy.substitutedFor.replace('{name}', item.name ?? '')}
              </span>
            ))}
          </span>
          <span className="pp-roster-actions">{renderEditButton(entry.key, entry.ids)}</span>
        </div>
        {editFor === entry.key ? (
          <div className="pp-edit-panel" data-edit-panel={entry.key}>
            {renderRenameFields(entry.key, entry.ids)}
            <div className="pp-edit-actions">
              {canMoveGroups && groupId !== null ? (
                <button
                  type="button"
                  className="pp-pill"
                  data-move-group-btn={entry.key}
                  aria-expanded={moveFor === entry.key}
                  onClick={() => {
                    setSubFor(null);
                    openMove(entry.key, entry.ids, groupId);
                  }}
                >
                  {'⇄ ' + copy.moveGroupAction}
                </button>
              ) : null}
              <button
                type="button"
                className="pp-pill"
                data-disable-player-btn={entry.key}
                onClick={() => togglePresence(entry.ids[0]!, entry.label, false)}
              >
                {'⏸ ' + copy.presenceDisableAction}
              </button>
              <button
                type="button"
                className="pp-pill"
                data-sub-btn={entry.key}
                aria-expanded={subFor === entry.key}
                onClick={() => openSubstitute(entry.key, entry.ids)}
              >
                {'⛑ ' + copy.substituteAction}
              </button>
            </div>
            {subFor === entry.key ? renderSubstitutePanel(entry.key, entry.ids) : null}
            {moveFor === entry.key && canMoveGroups ? renderMovePanel(entry.key, entry.ids, groupId) : null}
          </div>
        ) : null}
        {subDone && (subDone.key === entry.key || entry.ids.includes(subDone.substituteId)) ? (
          <div className="pp-sub-status" role="status" data-sub-status={entry.key}>
            {subDone.message}
            {subDone.overlap ? ' ' + copy.substituteOverlapWarning : ''}
          </div>
        ) : null}
      </div>
    );
  }

  function renderMovePanel(key: string, ids: string[], groupId: string | null) {
    return (
          <div className="pp-move-panel" data-move-panel={key}>
            <label className="pp-move-target">
              <span className="pp-hint">{copy.moveGroupTarget}</span>
              <select
                className="pp-select"
                data-move-target={key}
                value={moveTarget}
                aria-label={copy.moveGroupTarget}
                onChange={(event) => setMoveTarget(event.target.value)}
              >
                {state.groups
                  .filter((item) => item.id !== groupId)
                  .map((item) => {
                    const movedPlayers = ids
                      .map((id) => state.players.find((player) => player.id === id))
                      .filter((player): player is NonNullable<typeof player> => player !== undefined);
                    const allowed = movedPlayers.every((player) => isGenderAllowedInGroup(player.gender, item.genderCategory));
                    const reason =
                      item.genderCategory === 'men'
                        ? copy.groupGenderDisallowedMen
                        : item.genderCategory === 'women'
                          ? copy.groupGenderDisallowedWomen
                          : '';
                    return (
                      <option key={item.id} value={item.id} disabled={!allowed}>
                        {allowed || !reason ? groupDisplayName(item, copy) : `${groupDisplayName(item, copy)} (${reason})`}
                      </option>
                    );
                  })}
              </select>
            </label>
            <label className="pp-move-void">
              <input
                type="checkbox"
                data-move-void-old={key}
                checked={voidOldMatches}
                onChange={(event) => setVoidOldMatches(event.target.checked)}
              />
              <span>{copy.voidOldGroupMatches}</span>
            </label>
            <div className="pp-past-actions">
              <button type="button" className="pp-pill" data-move-cancel={key} onClick={() => setMoveFor(null)}>
                {copy.cancelMoveGroup}
              </button>
              <button type="button" className="pp-btn pp-past-save" data-move-confirm={key} disabled={!moveTarget} onClick={() => confirmMove(ids[0]!, ids)}>
                {copy.confirmMoveGroup}
              </button>
            </div>
          </div>
    );
  }

  function renderMexicanoCatchUp(playerId: string) {
    const est = estimateMexicanoCatchUp(state, playerId, {
      eventDate: tournament.eventDate,
      startTime: tournament.startTime,
      endTime: tournament.endTime,
      startedAt: tournament.startedAt,
      roundCompletedAt: tournament.roundCompletedAt,
      nowMs: catchUpNowMs,
    });
    if (!est) {
      return null;
    }
    const statusClass =
      est.status === 'already_caught_up'
        ? 'is-even'
        : est.status === 'feasible'
          ? 'is-feasible'
          : est.status === 'tight_or_after_end'
            ? 'is-tight'
            : 'is-unreachable';
    const fitBadge = (fits: boolean | null) =>
      fits === null ? null : (
        <span className={fits ? 'pp-catchup-tag is-ok' : 'pp-catchup-tag is-warn'}>
          {fits ? '✓ ' + copy.catchUpFitsEnd : '⚠ ' + copy.catchUpAfterEnd}
        </span>
      );
    return (
      <div className={'pp-catchup-box ' + statusClass} data-mexicano-catchup={playerId} data-catchup-status={est.status}>
        <div className="pp-catchup-title">{copy.catchUpTitle}</div>
        {est.status === 'already_caught_up' && est.gap === 0 ? (
          <div className="pp-catchup-line">{copy.catchUpAlreadyEven}</div>
        ) : est.status === 'unreachable_no_sitouts' ? (
          <div className="pp-catchup-line">{copy.catchUpNoSitOuts.replace('{gap}', String(est.gap))}</div>
        ) : (
          <>
            <div className="pp-catchup-line">
              <span>
                {est.roundsToMinusOne === 0
                  ? copy.catchUpMinusOneReached
                  : copy.catchUpToMinusOne
                      .replace('{rounds}', String(est.roundsToMinusOne ?? 0))
                      .replace('{time}', est.etaMinusOneTime ?? '--:--')}
              </span>
              {est.roundsToMinusOne !== null && est.roundsToMinusOne > 0 ? fitBadge(est.fitsBeforeEndTimeMinusOne) : null}
            </div>
            <div className="pp-catchup-line">
              <span>
                {est.roundsToEven === null
                  ? copy.catchUpEvenUnreachable
                  : est.roundsToEven === 0
                    ? copy.catchUpAlreadyEven
                    : copy.catchUpToEven
                        .replace('{rounds}', String(est.roundsToEven))
                        .replace('{time}', est.etaEvenTime ?? '--:--')}
              </span>
              {est.roundsToEven !== null && est.roundsToEven > 0 ? fitBadge(est.fitsBeforeEndTimeEven) : null}
            </div>
          </>
        )}
      </div>
    );
  }

  /** Moves a group one position up or down; the new order is saved with the tournament and published. */
  function moveGroupInOrder(groupId: string | null, direction: -1 | 1) {
    if (!groupId || readOnly) {
      return;
    }
    const groups = moveItemById(state.groups, groupId, direction);
    if (groups.every((group, index) => group === state.groups[index])) {
      return;
    }
    onTournament({ ...tournament, engine: { ...state, groups } });
  }

  /** Changes the color of a live group; the color is saved with the tournament and published. */
  function changeGroupColor(groupId: string | null, color: GroupColorId) {
    if (!groupId || readOnly) {
      return;
    }
    const updated = setEngineGroupColor(state, groupId, color);
    if (!updated.ok) {
      return;
    }
    onTournament({ ...tournament, engine: updated.value });
  }

  function renderMultiGroupOverrideLog() {
    const entries = tournament.multiGroupOverrides ?? [];
    if (!organizerControls || entries.length === 0) {
      return null;
    }
    const groupName = (groupId: string | null) =>
      groupId === null ? '' : (groupDisplayNameById(state.groups, groupId, copy) ?? groupId);
    const formatTime = (iso: string) => {
      const date = new Date(iso);
      if (Number.isNaN(date.getTime())) return iso;
      try {
        return new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'short' }).format(date);
      } catch {
        return date.toLocaleString();
      }
    };
    return (
      <section className="pp-card" data-multi-group-override-log="1">
        <div className="pp-recalc-title">{copy.multiGroupOverrideLogTitle}</div>
        <ul className="pp-hint" style={{ margin: '6px 0 0', paddingLeft: 18 }}>
          {[...entries].reverse().map((entry, index) => {
            const by = entry.by === 'super-admin' ? 'Admin' : entry.by;
            const text =
              entry.kind === 'round'
                ? copy.multiGroupOverrideLogRound
                    .replace('{time}', formatTime(entry.at))
                    .replace('{by}', by)
                    .replace('{round}', String(entry.roundNumber ?? ''))
                    .replace('{group}', groupName(entry.groupId))
                    .replace('{name}', entry.person)
                : copy.multiGroupOverrideLogSubstitution
                    .replace('{time}', formatTime(entry.at))
                    .replace('{by}', by)
                    .replace('{group}', groupName(entry.groupId))
                    .replace('{name}', entry.person);
            return (
              <li key={entry.at + '-' + index} data-multi-group-override-entry={entry.kind}>
                {text}
              </li>
            );
          })}
        </ul>
      </section>
    );
  }

  function renderRoster() {
    if (!organizerControls) {
      return null;
    }
    const sections: Array<{ id: string | null; name: string; genderCategory?: GroupGenderCategory }> =
      state.groups.length > 0 ? state.groups.map((group) => ({ id: group.id, name: group.name, genderCategory: group.genderCategory })) : [{ id: null, name: '' }];
    const totalAbsent = sections.reduce((sum, group) => sum + absentEntries(group.id).length, 0);
    return (
      <section className="pp-card pp-roster" data-roster="1">
        <button type="button" className="pp-section-toggle" data-roster-toggle="1" aria-expanded={rosterOpen} onClick={() => setRosterOpen((open) => !open)}>
          <span style={{ color: '#FF9B1A' }}>
            {copy.rosterGroupsTitle}
            {totalAbsent > 0 ? ' · ' + copy.absentSectionTitle.replace('{count}', String(totalAbsent)) : ''}
          </span>
          <span style={{ color: '#D8F028' }}>{rosterOpen ? '▲' : '▼'}</span>
        </button>
        {rosterOpen
          ? sections.map((group) => {
              const absent = absentEntries(group.id);
              return (
                <div key={group.id ?? 'open'} className="pp-roster-group" data-roster-group={group.id ?? 'open'}>
                  {group.name ? (
                    <div className="pp-roster-group-head">
                      <div className="pp-roster-group-name">
                        <GroupBadge copy={copy} name={group.name} color={groupColorOf(state.groups, group.id)} genderCategory={state.groups.find((g) => g.id === group.id)?.genderCategory} />
                      </div>
                      {!readOnly && group.id ? (
                        <GroupColorPicker
                          copy={copy}
                          groupId={group.id}
                          groupName={groupDisplayName(group, copy)}
                          color={resolveGroupColors(state.groups).get(group.id) ?? 'emerald'}
                          groups={state.groups}
                          onSelect={(color) => changeGroupColor(group.id, color)}
                        />
                      ) : null}
                      {state.groups.length > 1 ? (
                        <span className="pp-group-order">
                          <button
                            type="button"
                            className="pp-icon-btn pp-group-order-btn"
                            data-group-move-up={group.id ?? ''}
                            disabled={sections.indexOf(group) === 0}
                            aria-label={copy.moveGroupUp.replace('{name}', groupDisplayName(group, copy))}
                            onClick={() => moveGroupInOrder(group.id, -1)}
                          >
                            ↑
                          </button>
                          <button
                            type="button"
                            className="pp-icon-btn pp-group-order-btn"
                            data-group-move-down={group.id ?? ''}
                            disabled={sections.indexOf(group) === sections.length - 1}
                            aria-label={copy.moveGroupDown.replace('{name}', groupDisplayName(group, copy))}
                            onClick={() => moveGroupInOrder(group.id, 1)}
                          >
                            ↓
                          </button>
                        </span>
                      ) : null}
                    </div>
                  ) : null}
                  {rosterEntries(group.id).map((entry) => renderRosterEntry(entry, group.id))}
                  {absent.length > 0 ? (
                    <div className="pp-absent-section" data-absent-section={group.id ?? 'open'}>
                      <div className="pp-absent-title">
                        {copy.absentSectionTitle.replace('{count}', String(absent.length))}
                      </div>
                      {absent.map((entry) => (
                        <div key={entry.key} className="pp-roster-row pp-absent-row" data-absent-entry={entry.key}>
                          <div className="pp-roster-line">
                            <span className="pp-roster-name pp-absent-name">{entry.label}</span>
                            <span className="pp-roster-actions">{renderEditButton(entry.key, entry.ids)}</span>
                          </div>
                          {renderMexicanoCatchUp(entry.ids[0]!)}
                          {editFor === entry.key ? (
                            <div className="pp-edit-panel" data-edit-panel={entry.key}>
                              {renderRenameFields(entry.key, entry.ids)}
                              <div className="pp-edit-actions">
                                <button
                                  type="button"
                                  className="pp-pill pp-enable-btn"
                                  data-enable-player-btn={entry.key}
                                  onClick={() => togglePresence(entry.ids[0]!, entry.label, true)}
                                >
                                  {'▶ ' + copy.presenceEnableAction}
                                </button>
                              </div>
                            </div>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              );
            })
          : null}
      </section>
    );
  }

  /** Ask for confirmation before changing a score after the tournament day. */
  function requestScores(match: Match, draft: ScoreDraft, toast?: string) {
    const current = draftFor(match, pendingScores);
    const unchanged = current.scoreA === draft.scoreA && current.scoreB === draft.scoreB;
    if (!unchanged && isAfterTournamentDate(tournament.eventDate, undefined, tournament.scheduleDays)) {
      setLateScoreChange({ matchId: match.id, draft, toast });
      return;
    }
    commitScores(match, draft);
    if (toast) {
      onToast(toast);
    }
  }

  function knockoutErrorText(code: string): string | null {
    if (code === 'KNOCKOUT_TIE_NOT_ALLOWED') return copy.finalsTieNotAllowed;
    if (code === 'KNOCKOUT_RESET_NOT_ALLOWED') return copy.finalsResetNotAllowed;
    if (code === 'KNOCKOUT_DOWNSTREAM_STARTED') return copy.finalsDownstreamLocked;
    return null;
  }

  function multiGroupErrorText(code: string, message: string): string | null {
    if (code === 'MULTI_GROUP_REOPEN_CLASH') return copy.multiGroupReopenClash.replace('{name}', blockedPersonName(message));
    if (code === 'MULTI_GROUP_PLAYER_BUSY') return copy.multiGroupBusy.replace('{name}', blockedPersonName(message));
    return null;
  }

  function commitScores(match: Match, draft: ScoreDraft) {
    const nextPending = { ...pendingScores, [match.id]: draft };
    if (draft.scoreA !== null && draft.scoreB !== null) {
      const applied = applyScore(state, match.id, draft.scoreA, draft.scoreB);
      if (applied.ok) {
        const cleaned = { ...nextPending };
        delete cleaned[match.id];
        let nextTournament: StoredTournament = { ...tournament, engine: applied.value };
        const roundMatches = applied.value.matches.filter(
          (item) => item.roundNumber === match.roundNumber && item.groupId === match.groupId,
        );
        if (roundMatches.length > 0 && roundMatches.every((item) => item.status === 'done')) {
          nextTournament = withRoundCompletion(nextTournament, applied.value, match.groupId, match.roundNumber);
        }
        onTournament(nextTournament, cleaned);
        return;
      }
      const knockoutMessage = knockoutErrorText(applied.error.code);
      if (knockoutMessage) {
        onToast(knockoutMessage);
      }
      const multiGroupMessage = multiGroupErrorText(applied.error.code, applied.error.message);
      if (multiGroupMessage) {
        onToast(multiGroupMessage);
        return;
      }
    }
    onPending(nextPending);
  }

  function openPastEdit(match: Match) {
    setRecalcPrompt(null);
    setPastEdit({ matchId: match.id, draft: { scoreA: match.scoreA ?? 0, scoreB: match.scoreB ?? 0 } });
  }

  function updatePastDraft(draft: ScoreDraft) {
    if (pastEdit) {
      setPastEdit({ matchId: pastEdit.matchId, draft });
    }
  }

  /** Applies a corrected past-round score and offers to regenerate the unstarted current round. */
  function commitPastScore(match: Match, draft: ScoreDraft) {
    if (draft.scoreA === null || draft.scoreB === null) {
      return;
    }
    const applied = applyScore(state, match.id, draft.scoreA, draft.scoreB);
    if (!applied.ok) {
      onToast(multiGroupErrorText(applied.error.code, applied.error.message) ?? knockoutErrorText(applied.error.code) ?? copy.pastScoreInvalid);
      return;
    }
    const cleaned = { ...pendingScores };
    delete cleaned[match.id];
    onTournament({ ...tournament, engine: applied.value }, cleaned);
    setPastEdit(null);
    const groupId = grouped ? match.groupId : null;
    const currentIsKnockout = currentMatches(applied.value, groupId).some((item) => item.stage !== undefined);
    const laterKnockoutUnplayed =
      match.stage === undefined &&
      currentMatches(state, groupId).every((item) => (item.scoreA ?? 0) === 0 && (item.scoreB ?? 0) === 0) &&
      applied.value.matches
        .filter((item) => (grouped ? item.groupId === groupId : item.groupId === null) && item.roundNumber > match.roundNumber && item.stage !== undefined)
        .every((item) => (item.scoreA ?? 0) === 0 && (item.scoreB ?? 0) === 0);
    if (currentIsKnockout && match.roundNumber < currentRound(applied.value, groupId) && (match.stage !== undefined || laterKnockoutUnplayed)) {
      // The engine already rebuilt the unplayed later final round, so no keep/recalculate choice is offered.
      setRecalcPrompt(null);
      const before = currentMatches(state, groupId).map((item) => item.id + ':' + item.teamA.join('|') + ':' + item.teamB.join('|')).join(';');
      const after = currentMatches(applied.value, groupId).map((item) => item.id + ':' + item.teamA.join('|') + ':' + item.teamB.join('|')).join(';');
      onToast(before !== after ? copy.finalsBracketUpdated : copy.pastScoreSaved);
      return;
    }
    onToast(copy.pastScoreSaved);
    if (phase === 'live' && canRecalculateCurrentRound(applied.value, groupId)) {
      setRecalcPrompt({ matchId: match.id, groupId });
    } else {
      setRecalcPrompt(null);
    }
  }

  function savePastEdit(match: Match) {
    if (!pastEdit || pastEdit.matchId !== match.id) {
      return;
    }
    const draft = pastEdit.draft;
    if (draft.scoreA === null || draft.scoreB === null) {
      onToast(copy.pastScoreInvalid);
      return;
    }
    const checked = applyScore(state, match.id, draft.scoreA, draft.scoreB);
    if (!checked.ok) {
      onToast(multiGroupErrorText(checked.error.code, checked.error.message) ?? knockoutErrorText(checked.error.code) ?? copy.pastScoreInvalid);
      return;
    }
    const unchanged = (match.scoreA ?? 0) === draft.scoreA && (match.scoreB ?? 0) === draft.scoreB;
    if (unchanged) {
      setPastEdit(null);
      return;
    }
    if (isAfterTournamentDate(tournament.eventDate, undefined, tournament.scheduleDays)) {
      setLateScoreChange({ matchId: match.id, draft, pastEdit: true });
      return;
    }
    commitPastScore(match, draft);
  }

  function recalculateNextRound(groupId: string | null) {
    const round = currentRound(state, groupId);
    const random = groupId
      ? (tournament.groupRandomRounds[groupId] ?? []).includes(round)
      : tournament.randomRounds.includes(round);
    const previous = currentMatches(state, groupId);
    const recalculated = recalculateCurrentRound(state, groupId, { random });
    setRecalcPrompt(null);
    if (!recalculated.ok) {
      onToast(copy.errorGeneric);
      return;
    }
    const removedIds = new Set(previous.map((match) => match.id));
    const cleaned = Object.fromEntries(Object.entries(pendingScores).filter(([id]) => !removedIds.has(id)));
    startLeaving(groupId, previous);
    onTournament(
      {
        ...tournament,
        engine: recalculated.value.state,
        queuedMatchIds: tournament.queuedMatchIds.filter((id) => !removedIds.has(id)),
      },
      cleaned,
    );
    onToast(copy.roundRecalculated);
  }

  function renderPastEditor(match: Match) {
    if (!pastEdit || pastEdit.matchId !== match.id) {
      return null;
    }
    const draft = pastEdit.draft;
    const scoreA = draft.scoreA ?? 0;
    const scoreB = draft.scoreB ?? 0;
    const openPicker = (team: 'A' | 'B', value: number) => (rect: DOMRect, touchHold?: boolean) =>
      setPicker({
        matchId: match.id,
        team,
        value,
        ...placePicker(rect.left + rect.width / 2, rect.top + rect.height / 2, state.config.targetValue),
        openedByTouchHold: touchHold === true,
      });
    return (
      <div className="pp-past-editor" data-past-editor={match.id}>
        <div className="pp-scorerow">
          <span style={{ display: 'flex' }}>
            <span className="pp-step">
              <ScoreTriggerButton label={copy.scoreTeam + 'A'} value={scoreA} onOpen={openPicker('A', scoreA)} />
            </span>
          </span>
          <button
            type="button"
            className="pp-swap"
            aria-label={copy.swapScore}
            onClick={() => updatePastDraft({ scoreA: draft.scoreB, scoreB: draft.scoreA })}
          >
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth={2.2} aria-hidden="true">
              <path d="M4 7h15" />
              <path d="M15.5 3.5 19 7l-3.5 3.5" />
              <path d="M20 17H5" />
              <path d="M8.5 13.5 5 17l3.5 3.5" />
            </svg>
          </button>
          <span style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <span className="pp-step">
              <ScoreTriggerButton label={copy.scoreTeam + 'B'} value={scoreB} onOpen={openPicker('B', scoreB)} />
            </span>
          </span>
        </div>
        <div className="pp-past-actions">
          <button type="button" className="pp-pill" data-past-cancel={match.id} onClick={() => setPastEdit(null)}>
            {copy.cancelPastEdit}
          </button>
          <button type="button" className="pp-btn pp-past-save" data-past-save={match.id} onClick={() => savePastEdit(match)}>
            {copy.savePastScore}
          </button>
        </div>
      </div>
    );
  }

  function renderRecalcPrompt(match: Match) {
    if (!recalcPrompt || recalcPrompt.matchId !== match.id || !pastEditable) {
      return null;
    }
    if (!canRecalculateCurrentRound(state, recalcPrompt.groupId)) {
      return null;
    }
    const groupId = recalcPrompt.groupId;
    return (
      <div className="pp-recalc-prompt" role="status" data-recalc-prompt={match.id}>
        <div className="pp-recalc-title">{copy.recalcPromptTitle}</div>
        <div className="pp-recalc-body">{copy.recalcPromptBody}</div>
        <div className="pp-past-actions">
          <button
            type="button"
            className="pp-pill"
            data-recalc-keep="1"
            onClick={() => {
              setRecalcPrompt(null);
              onToast(copy.roundKept);
            }}
          >
            {copy.keepCurrentRound}
          </button>
          <button type="button" className="pp-btn pp-past-save" data-recalc-yes="1" onClick={() => recalculateNextRound(groupId)}>
            {copy.recalcNextRound}
          </button>
        </div>
      </div>
    );
  }

  function finishRoundIntoWaiting(groupId: string, leavingMatches: Match[]) {
    const closed = closeGroupRound(state, groupId);
    if (!closed.ok) {
      onToast(copy.errorGeneric);
      return;
    }
    startLeaving(groupId, leavingMatches);
    const finishedRound = currentRound(state, groupId);
    const nextTournament = withRoundCompletion(
      {
        ...tournament,
        engine: closed.value,
      },
      closed.value,
      groupId,
      finishedRound,
    );
    onTournament(nextTournament, {});
    const name = groupLabel(groupId);
    onToast(name ? `${name}: ${copy.groupWaitingCourt}` : copy.groupWaitingCourt);
  }

  function blockedPersonName(message: string): string {
    return message.replace(/^multi-group (busy|rest|reopen): /, '');
  }

  function handleMultiGroupBlock(code: string, message: string, groupId: string | null, random: boolean) {
    const name = blockedPersonName(message);
    if (code === 'MULTI_GROUP_PLAYER_BUSY') {
      setRestOverridePrompt(null);
      onToast(copy.multiGroupBusy.replace('{name}', name));
      return;
    }
    if (organizerControls && groupId !== null && multiGroupRestOverrideAvailable(state, groupId)) {
      setRestOverridePrompt({ groupId, random, name });
      return;
    }
    setRestOverridePrompt(null);
    onToast(copy.multiGroupRest.replace('{name}', name));
  }

  function recordOverride(
    target: StoredTournament,
    kind: MultiGroupOverrideKind,
    groupId: string | null,
    roundNumber: number | null,
    matchIds: string[],
    person: string,
    substitution?: Pick<MultiGroupOverride, 'substitutePlayerId' | 'replacedPlayerId' | 'substituteGender'>,
  ): StoredTournament {
    const entry: MultiGroupOverride = {
      at: new Date().toISOString(),
      by: organizerName?.trim() || copy.multiGroupOverrideOrganizerFallback,
      kind,
      groupId,
      roundNumber,
      matchIds,
      person,
      ...(substitution?.substitutePlayerId && substitution.replacedPlayerId
        ? {
            substitutePlayerId: substitution.substitutePlayerId,
            replacedPlayerId: substitution.replacedPlayerId,
            ...(substitution.substituteGender ? { substituteGender: substitution.substituteGender } : {}),
          }
        : {}),
    };
    return { ...target, multiGroupOverrides: [...(target.multiGroupOverrides ?? []), entry].slice(-MAX_MULTI_GROUP_OVERRIDES) };
  }

  /** Organizer override: starts the held-back round despite the rest rule. The clash rule still applies. */
  function confirmRestOverride() {
    const prompt = restOverridePrompt;
    setRestOverridePrompt(null);
    if (!prompt || !organizerControls) {
      return;
    }
    const groupId = prompt.groupId;
    const leavingMatches = currentMatches(state, groupId);
    const generated = generateRound(state, { groupId, random: prompt.random, allowMultiGroupRestOverride: true });
    if (!generated.ok) {
      if (generated.error.code === 'MULTI_GROUP_PLAYER_BUSY' || generated.error.code === 'MULTI_GROUP_PLAYER_REST') {
        onToast(copy.multiGroupBusy.replace('{name}', blockedPersonName(generated.error.message)));
        return;
      }
      onToast(copy.errorGeneric);
      return;
    }
    startLeaving(groupId, leavingMatches);
    const finishedRound = currentRound(state, groupId);
    const nextTournament = withRoundCompletion(
      {
        ...tournament,
        engine: generated.value.state,
        groupRandomRounds: prompt.random
          ? { ...tournament.groupRandomRounds, [groupId]: [...(tournament.groupRandomRounds[groupId] ?? []), generated.value.round.roundNumber] }
          : tournament.groupRandomRounds,
      },
      generated.value.state,
      groupId,
      finishedRound,
    );
    onTournament(
      recordOverride(
        nextTournament,
        'round',
        groupId,
        generated.value.round.roundNumber,
        generated.value.round.matches.map((match) => match.id),
        prompt.name,
      ),
      {},
    );
    onToast(copy.multiGroupOverrideDone.replace('{name}', prompt.name));
  }

  function renderRestOverridePrompt(groupId: string) {
    if (!restOverridePrompt || restOverridePrompt.groupId !== groupId || !organizerControls) {
      return null;
    }
    const groupName = groupDisplayNameById(state.groups, groupId, copy) ?? groupId;
    return (
      <div className="pp-recalc-prompt" role="alertdialog" data-multi-group-override={groupId}>
        <div className="pp-recalc-title">{copy.multiGroupOverrideTitle}</div>
        <div className="pp-recalc-body">
          {copy.multiGroupOverrideBody.replace('{name}', restOverridePrompt.name).replace('{group}', groupName)}
        </div>
        <div className="pp-recalc-body">{'⚠ ' + copy.multiGroupOverrideWarning}</div>
        <div className="pp-past-actions">
          <button type="button" className="pp-pill" data-multi-group-override-cancel={groupId} onClick={() => setRestOverridePrompt(null)}>
            {copy.multiGroupOverrideCancel}
          </button>
          <button type="button" className="pp-btn pp-past-save" data-multi-group-override-confirm={groupId} onClick={confirmRestOverride}>
            {copy.multiGroupOverrideStart}
          </button>
        </div>
      </div>
    );
  }

  function advance(groupId: string | null, random = false) {
    setRestOverridePrompt(null);
    if (recalcPrompt && recalcPrompt.groupId === (grouped ? groupId : null)) {
      setRecalcPrompt(null);
    }
    const leavingMatches = currentMatches(state, groupId);
    if (
      grouped &&
      groupId !== null &&
      leavingMatches.length > 0 &&
      leavingMatches.every(isSettledMatch) &&
      availableCourtsForGroupRound(state, groupId).length === 0
    ) {
      finishRoundIntoWaiting(groupId, leavingMatches);
      return;
    }
    const generated = generateRound(state, grouped ? { groupId, random } : { random });
    if (!generated.ok) {
      if (generated.error.code === 'MULTI_GROUP_PLAYER_BUSY' || generated.error.code === 'MULTI_GROUP_PLAYER_REST') {
        handleMultiGroupBlock(generated.error.code, generated.error.message, groupId, random);
        return;
      }
      if (generated.error.code === 'INVALID_COURT' && grouped && groupId !== null) {
        if (leavingMatches.length > 0 && leavingMatches.every(isSettledMatch)) {
          finishRoundIntoWaiting(groupId, leavingMatches);
          return;
        }
        onToast(copy.noFreeCourt);
        return;
      }
      const fs = finalsStatus(state, groupId);
      onToast(fs.inFinals && !fs.finalsComplete ? copy.finalsPendingScores : copy.errorGeneric);
      return;
    }
    startLeaving(groupId, leavingMatches);
    const finishedRound = currentRound(state, groupId);
    const nextTournament = withRoundCompletion(
      {
        ...tournament,
        engine: generated.value.state,
        randomRounds: random && !grouped ? [...tournament.randomRounds, generated.value.round.roundNumber] : tournament.randomRounds,
        groupRandomRounds:
          random && groupId
            ? { ...tournament.groupRandomRounds, [groupId]: [...(tournament.groupRandomRounds[groupId] ?? []), generated.value.round.roundNumber] }
            : tournament.groupRandomRounds,
      },
      generated.value.state,
      groupId,
      finishedRound,
    );
    onTournament(nextTournament, {});
    onToast((random ? copy.randomRound : copy.nextRound) + copy.roundGenerated);
  }

  const preview = useMemo(() => {
    if (phase !== 'live' || grouped) {
      return [] as Match[];
    }
    const generated = generateRound(state);
    return generated.ok ? generated.value.round.matches : [];
  }, [grouped, phase, state]);

  const pastRounds = useMemo(() => {
    const maxRound = Math.max(0, ...Object.values(state.groupRounds));
    const byRound = new Map<number, Match[]>();
    for (const match of state.matches) {
      if (match.roundNumber >= maxRound && !grouped) {
        continue;
      }
      if (!grouped && match.roundNumber >= currentRound(state, null)) {
        continue;
      }
      if (grouped) {
        const isWaiting = match.groupId !== null && (state.waitingGroups?.includes(match.groupId) ?? false);
        const round = currentRound(state, match.groupId);
        if (isWaiting ? match.roundNumber > round : match.roundNumber >= round) {
          continue;
        }
      }
      const list = byRound.get(match.roundNumber) ?? [];
      list.push(match);
      byRound.set(match.roundNumber, list);
    }
    return [...byRound.entries()].sort((a, b) => b[0] - a[0]);
  }, [grouped, state]);

  const multiGroupPast = state.groups.length > 1;
  // Filter selection is tied to the tournament id, so switching tournaments falls back to "All".
  const [pastGroupFilter, setPastGroupFilter] = useState<{ tournamentId: string; groupId: string }>({ tournamentId: '', groupId: 'all' });
  const selectedPastGroup = pastGroupFilter.tournamentId === tournament.id ? pastGroupFilter.groupId : 'all';
  const activePastGroupFilter =
    selectedPastGroup !== 'all' && state.groups.some((group) => group.id === selectedPastGroup) ? selectedPastGroup : 'all';

  const multiDay = isMultiDaySchedule(tournament.scheduleDays);

  const multiDaySchedules = useMemo(() => {
    const byGroup = new Map<string, ReturnType<typeof computeMultiDayRoundSchedule>>();
    if (!multiDay) {
      return byGroup;
    }
    const keys = grouped ? state.groups.map((group) => group.id) : [OPEN_GROUP_KEY];
    for (const key of keys) {
      const gid = key === OPEN_GROUP_KEY ? null : key;
      const cur = currentRound(state, gid);
      const groupMatches = state.matches.filter((match) => (gid === null ? match.groupId === null : match.groupId === gid));
      const maxMatchRound = groupMatches.reduce((max, match) => Math.max(max, match.roundNumber), 0);
      const planned = stableMultiDayPlannedRounds(state, gid);
      const maxR = Math.max(1, cur + 1, maxMatchRound, planned ?? 0);
      const roundNumbers = Array.from({ length: maxR }, (_, idx) => idx + 1);
      byGroup.set(
        key,
        computeMultiDayRoundSchedule({
          config: state.config,
          state,
          groupId: gid,
          eventDate: tournament.eventDate,
          startTime: tournament.startTime,
          endTime: tournament.endTime,
          scheduleDays: tournament.scheduleDays,
          phase,
          currentRound: cur || 1,
          roundNumbers,
          startedAt: tournament.startedAt,
          roundCompletedAt: tournament.roundCompletedAt,
        }),
      );
    }
    return byGroup;
  }, [
    grouped,
    multiDay,
    phase,
    state,
    tournament.endTime,
    tournament.eventDate,
    tournament.roundCompletedAt,
    tournament.scheduleDays,
    tournament.startTime,
    tournament.startedAt,
  ]);

  function slotForRound(groupId: string | null, roundNumber: number): RoundScheduleSlot | null {
    if (!multiDay) return null;
    const key = groupId ?? OPEN_GROUP_KEY;
    return multiDaySchedules.get(key)?.slots[roundNumber] ?? null;
  }

  function formatRoundSlotLabel(slot: RoundScheduleSlot | null): string | null {
    if (!slot) return null;
    return `${copy.multiDayDayLabel.replace('{n}', String(slot.dayNumber))} · ${copy.etaApproxTime.replace('{time}', slot.time)}`;
  }

  const dayRoundsForGroup = useMemo(() => {
    if (!multiDay) return undefined;
    return (groupId: string | null): ReadonlyMap<number, ReadonlySet<number>> => {
      const result = new Map<number, Set<number>>();
      const schedule = multiDaySchedules.get(groupId ?? OPEN_GROUP_KEY);
      if (!schedule) return result;
      for (const slot of Object.values(schedule.slots)) {
        let set = result.get(slot.dayNumber);
        if (!set) {
          set = new Set<number>();
          result.set(slot.dayNumber, set);
        }
        set.add(slot.roundNumber);
      }
      return result;
    };
  }, [multiDay, multiDaySchedules]);

  const multiDayHeaderBadge = useMemo(() => {
    if (!multiDay || multiDaySchedules.size === 0) return null;
    let activeDay = 1;
    let totalDays = tournament.scheduleDays?.length ?? 0;
    let dayList: readonly TournamentDay[] | undefined = tournament.scheduleDays;
    for (const schedule of multiDaySchedules.values()) {
      if (schedule.days.length >= 2) {
        totalDays = schedule.days.length;
        dayList = schedule.days;
        activeDay = Math.max(activeDay, schedule.currentDay);
      }
    }
    if (totalDays < 2) return null;
    const dayObj = dayList?.find((day) => day.dayNumber === activeDay) ?? dayList?.[0];
    const shortDate = dayObj ? formatShortScheduleDate(dayObj.date, locale) : '';
    const base = copy.multiDayOfTotal.replace('{day}', String(activeDay)).replace('{total}', String(totalDays));
    return shortDate ? `${base} · ${shortDate}` : base;
  }, [copy.multiDayOfTotal, locale, multiDay, multiDaySchedules, tournament.scheduleDays]);

  function renderPastRound(round: number, list: Match[], keyPrefix = '', groupId: string | null = null) {
    const slotText = formatRoundSlotLabel(slotForRound(groupId, round));
    return (
              <div key={keyPrefix + round} style={{ marginTop: 10 }}>
                <div style={{ color: '#D8F028', fontWeight: 800, fontSize: 12, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <span>
                    {copy.roundLabel} {round}
                  </span>
                  {slotText ? (
                    <span className="pp-eta-pill" data-past-round-slot={round}>
                      {slotText}
                    </span>
                  ) : null}
                </div>
                {sortMatchesByCourtSetup(list, state.courts).map((match) => (
                  <div key={match.id} className={match.voided === true ? 'pp-past-match is-voided' : 'pp-past-match'} data-past-match={match.id} data-voided={match.voided === true ? '1' : undefined}>
                    <div className="pp-past-row">
                      <span className="pp-past-names">
                        {match.stage ? (
                          <span className="pp-stage-pill" style={{ marginRight: 6 }}>
                            {knockoutStageLabel(copy, match.stage, match.placementRank)}
                          </span>
                        ) : null}
                        {renderName(match.teamA[0])} & {renderName(match.teamA[1])} vs. {renderName(match.teamB[0])} & {renderName(match.teamB[1])}
                      </span>
                      {voidedBadge(match)}
                      <strong className={match.voided === true ? 'pp-past-score pp-voided-score' : 'pp-past-score'}>
                        {match.scoreA ?? 0} : {match.scoreB ?? 0}
                      </strong>
                      {pastEditable && match.voided !== true ? (
                        <button
                          type="button"
                          className="pp-past-edit"
                          data-past-edit={match.id}
                          aria-label={copy.editPastScore}
                          title={copy.editPastScore}
                          aria-expanded={pastEdit?.matchId === match.id}
                          onClick={() => (pastEdit?.matchId === match.id ? setPastEdit(null) : openPastEdit(match))}
                        >
                          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M12 20h9" />
                            <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
                          </svg>
                        </button>
                      ) : null}
                    </div>
                    {pastEditable && match.voided !== true ? renderPastEditor(match) : null}
                    {renderVoidControl(match)}
                    {renderRecalcPrompt(match)}
                  </div>
                ))}
              </div>
    );
  }

  function renderPastRoundsList() {
    const visibleRounds = pastRounds
      .map(([round, list]) => [round, list.filter(matchVisible)] as [number, Match[]])
      .filter(([, list]) => list.length > 0);
    if (!multiGroupPast) {
      const singleGroupId = grouped ? (state.groups[0]?.id ?? null) : null;
      return visibleRounds.map(([round, list]) => renderPastRound(round, list, '', singleGroupId));
    }
    const knownGroupIds = new Set(state.groups.map((group) => group.id));
    const sections: Array<{ key: string; name: string | null; rounds: Array<[number, Match[]]> }> = [];
    for (const group of state.groups) {
      if (activePastGroupFilter !== 'all' && activePastGroupFilter !== group.id) {
        continue;
      }
      const rounds = visibleRounds
        .map(([round, list]) => [round, list.filter((match) => match.groupId === group.id)] as [number, Match[]])
        .filter(([, list]) => list.length > 0);
      if (rounds.length > 0) {
        sections.push({ key: group.id, name: groupDisplayName(group, copy), rounds });
      }
    }
    if (activePastGroupFilter === 'all') {
      // Keep past matches whose group no longer exists (or has no group) visible under "All".
      const orphanRounds = visibleRounds
        .map(([round, list]) => [round, list.filter((match) => match.groupId === null || !knownGroupIds.has(match.groupId))] as [number, Match[]])
        .filter(([, list]) => list.length > 0);
      if (orphanRounds.length > 0) {
        sections.push({ key: '__other__', name: null, rounds: orphanRounds });
      }
    }
    return (
      <>
        <div className="pp-pills" data-past-group-pills="1" role="group" aria-label={copy.pastRounds} style={{ marginTop: 10, marginBottom: 2 }}>
          <button
            type="button"
            className={activePastGroupFilter === 'all' ? 'pp-pill is-active' : 'pp-pill'}
            aria-pressed={activePastGroupFilter === 'all'}
            data-past-group-pill="all"
            onClick={() => setPastGroupFilter({ tournamentId: tournament.id, groupId: 'all' })}
          >
            {copy.allFilter}
          </button>
          {state.groups.map((group) => (
            <button
              key={group.id}
              type="button"
              className={activePastGroupFilter === group.id ? 'pp-pill is-active' : 'pp-pill'}
              aria-pressed={activePastGroupFilter === group.id}
              data-past-group-pill={group.id}
              title={groupDisplayName(group, copy)}
              onClick={() => setPastGroupFilter({ tournamentId: tournament.id, groupId: group.id })}
            >
              <GroupColorDot color={groupColorOf(state.groups, group.id)} />
              {groupDisplayName(group, copy)}
            </button>
          ))}
        </div>
        {sections.map((section) => (
          <div
            key={section.key}
            data-past-group={section.key}
            style={{ border: '1.5px solid rgba(247, 136, 18, 0.4)', borderRadius: 12, padding: '4px 8px 8px', marginTop: 10 }}
          >
            {section.name !== null ? (
              <div data-past-group-heading={section.key} style={{ fontWeight: 900, marginTop: 4, overflowWrap: 'anywhere' }}>
                <GroupBadge copy={copy} name={section.name} color={groupColorOf(state.groups, section.key)} genderCategory={state.groups.find((g) => g.id === section.key)?.genderCategory} />
              </div>
            ) : null}
            {section.rounds.map(([round, list]) =>
              renderPastRound(round, list, section.key + '-', section.key === '__other__' ? null : section.key),
            )}
          </div>
        ))}
      </>
    );
  }

  const openFinals = useMemo(() => (grouped ? null : finalsStatus(state, null)), [grouped, state]);

  const americanoSchedules = useMemo(() => {
    if (!filterOn || phase === 'finished' || state.config.format !== 'americano') {
      return [] as Array<{
        playerId: string;
        name: string;
        groupId: string | null;
        finalsEnabled: boolean;
        rounds: ReturnType<typeof upcomingAmericanoSchedule>;
        etas: Record<number, string>;
        slots?: Record<number, RoundScheduleSlot>;
      }>;
    }
    return state.players
      .filter((player) => player.active && nameMatchesFilter(player.name, viewerFilter))
      .map((player) => {
        const playerGroupId = grouped ? player.groupId : null;
        const rounds = upcomingAmericanoSchedule(state, player.id);
        const eta = computeAmericanoRoundEtas({
          state,
          groupId: playerGroupId,
          eventDate: tournament.eventDate,
          startTime: tournament.startTime,
          endTime: tournament.endTime,
          scheduleDays: tournament.scheduleDays,
          phase,
          roundNumbers: rounds.map((item) => item.roundNumber),
          startedAt: tournament.startedAt,
          roundCompletedAt: tournament.roundCompletedAt,
        });
        return {
          playerId: player.id,
          name: player.name,
          groupId: playerGroupId,
          finalsEnabled: finalsStatus(state, playerGroupId).enabled,
          rounds,
          etas: eta.times,
          slots: eta.slots,
        };
      });
  }, [
    filterOn,
    grouped,
    phase,
    state,
    tournament.endTime,
    tournament.eventDate,
    tournament.roundCompletedAt,
    tournament.scheduleDays,
    tournament.startTime,
    tournament.startedAt,
    viewerFilter,
  ]);

  const previewNextEta = useMemo(() => {
    if (phase !== 'live' || grouped) {
      return null as string | null;
    }
    const nextNum = currentRound(state, null) + 1;
    if (multiDay) {
      const slot = multiDaySchedules.get(OPEN_GROUP_KEY)?.slots[nextNum] ?? null;
      return slot ? `${copy.multiDayDayLabel.replace('{n}', String(slot.dayNumber))} · ${copy.etaApproxTime.replace('{time}', slot.time)}` : null;
    }
    if (state.config.format !== 'americano') {
      return null as string | null;
    }
    const eta = computeAmericanoRoundEtas({
      state,
      groupId: null,
      eventDate: tournament.eventDate,
      startTime: tournament.startTime,
      endTime: tournament.endTime,
      scheduleDays: tournament.scheduleDays,
      phase,
      roundNumbers: [nextNum],
      startedAt: tournament.startedAt,
      roundCompletedAt: tournament.roundCompletedAt,
    });
    const time = eta.times[nextNum];
    return time ? copy.etaApproxTime.replace('{time}', time) : null;
  }, [
    copy.etaApproxTime,
    copy.multiDayDayLabel,
    grouped,
    multiDay,
    multiDaySchedules,
    phase,
    state,
    tournament.endTime,
    tournament.eventDate,
    tournament.roundCompletedAt,
    tournament.scheduleDays,
    tournament.startTime,
    tournament.startedAt,
  ]);

  const podium = useMemo(() => {
    if (isFixedTeamConfig(state.config)) {
      return computeTeamStandings(state).slice(0, 3);
    }
    return computeStandings(state).slice(0, 3);
  }, [state]);

  function isCurrentMatch(match: Match): boolean {
    if (match.groupId !== null && state.waitingGroups?.includes(match.groupId)) {
      return false;
    }
    return match.roundNumber === currentRound(state, match.groupId);
  }

  function courtTaken(match: Match, courtNumber: number): boolean {
    return state.matches.some(
      (other) =>
        other.id !== match.id &&
        other.courtNumber === courtNumber &&
        isCurrentMatch(other) &&
        isOpenMatch(other, draftFor(other, pendingScores)) &&
        !tournament.queuedMatchIds.includes(other.id),
    );
  }

  function renderMatch(match: Match) {
    const draft = draftFor(match, pendingScores);
    const court = state.courts.find((item) => item.number === match.courtNumber);
    const stream = livestreamHref(tournament.livestreams[String(match.courtNumber)]);
    const blocked = court?.closed === true;
    const waiting =
      tournament.queuedMatchIds.includes(match.id) &&
      isOpenMatch(match, draft) &&
      courtTaken(match, match.courtNumber);
    const scoreA = draft.scoreA ?? 0;
    const scoreB = draft.scoreB ?? 0;
    return (
      <article key={match.id} className={match.voided === true ? 'pp-match is-voided' : 'pp-match'} data-match={match.id} data-voided={match.voided === true ? '1' : undefined}>
        <div className="pp-court" data-court-header={match.id}>
          <span className="pp-court-pill">{(court?.name ?? `Quadra ${match.courtNumber}`).toUpperCase()}</span>
          {voidedBadge(match)}
          {match.stage ? (
            <span className="pp-stage-pill" data-match-stage={match.stage}>
              {knockoutStageLabel(copy, match.stage, match.placementRank)}
            </span>
          ) : null}
          {state.config.format === 'mexicano' && state.config.mexicanoOption === 'court_priority' && match.courtNumber === 1 ? (
            <span className="pp-badge">{copy.reiBadge}</span>
          ) : null}
          {(() => {
            const bonus = superMexicanoCourtBonus(state, match);
            return bonus > 0 ? (
              <span
                className="pp-badge"
                data-super-mexicano-bonus-badge={bonus}
                title={copy.bonusPoints}
              >
                {`⭐ +${bonus}`}
              </span>
            ) : null;
          })()}
          <span style={{ marginLeft: 'auto', display: 'inline-flex', gap: 6, alignItems: 'center' }}>
            {match.groupId ? (
              <GroupBadgeFor copy={copy} groups={state.groups} groupId={match.groupId} className="pp-group-badge-court" />
            ) : null}
            {scoresEditable && state.courts.length > 1 && isOpenMatch(match, draft) && !blocked ? (
              <button type="button" className="pp-pill" data-court-move-btn={match.id} onClick={() => setCourtMoveFor((current) => (current === match.id ? null : match.id))}>
                {'⇄ ' + copy.moveCourt}
              </button>
            ) : null}
            {stream ? (
              <a className="pp-stream" href={stream} target="_blank" rel="noopener noreferrer">
                {copy.liveShort}
              </a>
            ) : null}
          </span>
        </div>
        {phase === 'live' && isOpenMatch(match, draft) && (blocked || waiting || courtMoveFor === match.id) ? (
          <div className="pp-alert" data-court-notice={match.id}>
            {blocked ? <div data-court-blocked={match.id}>{'⚠ ' + copy.courtBlockedNotice}</div> : null}
            {waiting ? <div data-court-waiting={match.id}>{'⏳ ' + copy.courtWaiting + (court?.name ?? '')}</div> : null}
            {scoresEditable && (blocked || courtMoveFor === match.id) ? (
              <div className="pp-inline" style={{ marginTop: 6 }}>
                <span className="pp-hint">{copy.moveTo}</span>
                {state.courts
                  .filter((item) => !item.closed && item.number !== match.courtNumber)
                  .map((item) => {
                    const occupied = courtTaken(match, item.number);
                    return (
                      <button
                        key={item.number}
                        type="button"
                        className="pp-pill"
                        data-court-move-to={item.number}
                        onClick={() => {
                          const moved = moveMatchCourt(state, match.id, item.number);
                          if (moved.ok) {
                            const nextQueued = occupied
                              ? [...new Set([...tournament.queuedMatchIds, match.id])]
                              : tournament.queuedMatchIds.filter((id) => id !== match.id);
                            onTournament({ ...tournament, engine: moved.value, queuedMatchIds: nextQueued });
                            setCourtMoveFor(null);
                            onToast((occupied ? copy.matchWaits : copy.matchMoved) + item.name);
                          }
                        }}
                      >
                        {occupied ? `${item.name} · ${copy.afterMatch}` : item.name}
                      </button>
                    );
                  })}
              </div>
            ) : null}
          </div>
        ) : null}
        <div className="pp-teams">
          <div>
            <div style={{ fontWeight: 800, fontSize: 14 }}>{renderName(match.teamA[0])}</div>
            <div style={{ fontWeight: 800, fontSize: 14, color: '#C9D8F5' }}>{renderName(match.teamA[1])}</div>
          </div>
          {scoresEditable && match.voided !== true ? (
            <span style={{ color: '#FF9B1A', fontWeight: 900, fontSize: 13 }}>{copy.vs}</span>
          ) : (
            <span className={match.voided === true ? 'pp-voided-score' : undefined}>
              {phase === 'upcoming' ? '·' : scoreA} : {phase === 'upcoming' ? '·' : scoreB}
            </span>
          )}
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontWeight: 800, fontSize: 14 }}>{renderName(match.teamB[0])}</div>
            <div style={{ fontWeight: 800, fontSize: 14, color: '#C9D8F5' }}>{renderName(match.teamB[1])}</div>
          </div>
        </div>
        {scoresEditable && match.voided !== true ? (
          <div className="pp-scorerow">
            <span style={{ display: 'flex' }}>
              <span className="pp-step">
                <ScoreTriggerButton
                  label={copy.scoreTeam + 'A'}
                  value={scoreA}
                  onOpen={(rect, touchHold) =>
                    setPicker({
                      matchId: match.id,
                      team: 'A',
                      value: scoreA,
                      ...placePicker(rect.left + rect.width / 2, rect.top + rect.height / 2, state.config.targetValue),
                      openedByTouchHold: touchHold === true,
                    })
                  }
                />
              </span>
            </span>
            <button
              type="button"
              className="pp-swap"
              aria-label={copy.swapScore}
              onClick={() => {
                requestScores(match, { scoreA: draft.scoreB, scoreB: draft.scoreA }, copy.scoreSwapped);
              }}
            >
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth={2.2} aria-hidden="true">
                <path d="M4 7h15" />
                <path d="M15.5 3.5 19 7l-3.5 3.5" />
                <path d="M20 17H5" />
                <path d="M8.5 13.5 5 17l3.5 3.5" />
              </svg>
            </button>
            <span style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <span className="pp-step">
                <ScoreTriggerButton
                  label={copy.scoreTeam + 'B'}
                  value={scoreB}
                  onOpen={(rect, touchHold) =>
                    setPicker({
                      matchId: match.id,
                      team: 'B',
                      value: scoreB,
                      ...placePicker(rect.left + rect.width / 2, rect.top + rect.height / 2, state.config.targetValue),
                      openedByTouchHold: touchHold === true,
                    })
                  }
                />
              </span>
            </span>
          </div>
        ) : null}
        {scoresEditable && match.voided === true ? <div className="pp-hint pp-void-hint">{copy.matchVoidedEditHint}</div> : null}
        {renderVoidControl(match)}
      </article>
    );
  }

  return (
    <div className="pp-live">
      <div className="pp-status">
        <span style={{ display: 'inline-flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, fontSize: 12, fontWeight: 800, color: '#C9D8F5' }}>
          <span style={{ width: 8, height: 8, borderRadius: 999, background: phase === 'live' ? '#D8F028' : '#FF9B1A' }} />
          {phase === 'upcoming' ? copy.phaseUpcoming : phase === 'live' ? copy.phaseLive : copy.phaseFinished}
          {multiDayHeaderBadge ? (
            <span className="pp-multiday-badge" data-multiday-badge="1">
              {'📅 ' + multiDayHeaderBadge}
            </span>
          ) : null}
          {spectator ? <span style={{ color: '#C9D8F5', fontWeight: 600 }}>{' · ' + copy.readOnly}</span> : null}
          {phase === 'finished' && !spectator ? <span>{' · 🔒 ' + copy.resultsLocked}</span> : null}
          {spectator ? <LiveSyncIndicator copy={copy} status={liveSyncStatus} /> : null}
        </span>
        <span className="pp-inline">
          <button
            type="button"
            data-tournament-tv="1"
            aria-label={copy.tvModeOpen}
            title={copy.tvModeOpen}
            onClick={() => onOpenTv?.()}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              background: 'rgba(10, 31, 86, 0.8)',
              border: '1.5px solid #FF9B1A',
              color: '#FFFFFF',
              fontWeight: 800,
              fontSize: 12,
              borderRadius: 999,
              padding: '4px 10px',
              minHeight: 28,
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              flexShrink: 0,
            }}
          >
            <TvIcon size={15} />
            <span>{copy.tvMode}</span>
          </button>
          <button
            type="button"
            className="pp-link-btn"
            data-share-link="1"
            style={{ color: '#D8F028' }}
            onClick={() => {
              if (shareBlockedReason || !shareHref) {
                const reason = shareBlockedReason ?? copy.shareLinkUnsynced;
                if (onShareBlocked) {
                  onShareBlocked(reason);
                } else {
                  onToast(reason);
                }
                return;
              }
              void navigator.clipboard?.writeText(shareHref);
              setCopied(true);
              window.setTimeout(() => setCopied(false), 2400);
            }}
          >
            {'🔗 ' + (copied ? copy.linkCopied : copy.shareLink)}
          </button>
          {tvShareHref ? (
            <button
              type="button"
              className="pp-link-btn"
              data-tv-share-link="1"
              style={{ color: '#D8F028' }}
              onClick={() => {
                if (shareBlockedReason) {
                  if (onShareBlocked) {
                    onShareBlocked(shareBlockedReason);
                  } else {
                    onToast(shareBlockedReason);
                  }
                  return;
                }
                void navigator.clipboard?.writeText(tvShareHref);
                setTvCopied(true);
                window.setTimeout(() => setTvCopied(false), 2400);
              }}
            >
              {'📺 ' + (tvCopied ? copy.linkCopied : copy.tvShareLink)}
            </button>
          ) : null}
        </span>
      </div>

      {spectator ? (
        <ViewerFilter
          copy={copy}
          value={viewerFilter}
          names={state.players.map((player) => player.name)}
          matchCount={
            new Set(
              [
                ...state.matches.filter((match) => match.roundNumber === currentRound(state, match.groupId) && matchVisible(match)),
                ...preview.filter(matchVisible),
                ...pastRounds.flatMap(([, list]) => list.filter(matchVisible)),
              ].map((match) => match.id),
            ).size +
            americanoSchedules.reduce((sum, entry) => sum + entry.rounds.filter((item) => !item.bye).length, 0)
          }
          onChange={(value) => onViewerFilter?.(value)}
        />
      ) : null}

      {filterOn && phase !== 'finished' && state.config.format === 'americano' && americanoSchedules.length > 0 ? (
        <section className="pp-card" data-americano-schedule="1" style={{ marginBottom: 12 }}>
          {americanoSchedules.map((entry) => (
            <div key={entry.playerId} style={{ marginBottom: americanoSchedules.length > 1 ? 10 : 0 }}>
              <div style={{ fontSize: 14, fontWeight: 900, color: '#D8F028', marginBottom: 6 }}>
                {copy.scheduleHeading.replace('{name}', entry.name)}
              </div>
              {entry.rounds.length > 0 ? (
                <div style={{ display: 'grid', gap: 6 }}>
                  {entry.rounds.map((item) => {
                    const court = item.courtNumber ? state.courts.find((c) => c.number === item.courtNumber) : null;
                    const etaSlot = entry.slots?.[item.roundNumber] ?? null;
                    const etaTime = entry.etas[item.roundNumber];
                    const etaLabel = etaSlot
                      ? formatRoundSlotLabel(etaSlot)
                      : etaTime
                        ? copy.etaApproxTime.replace('{time}', etaTime)
                        : null;
                    return (
                      <div key={`${entry.playerId}-r${item.roundNumber}`} className="pp-schedule-row" data-schedule-round={item.roundNumber}>
                        <span className="pp-badge">
                          {copy.roundLabel} {item.roundNumber}
                        </span>
                        {etaLabel ? (
                          <span className="pp-eta-pill" data-schedule-eta={item.roundNumber}>
                            {etaLabel}
                          </span>
                        ) : null}
                        {item.bye ? (
                          <span style={{ color: '#C9D8F5', fontStyle: 'italic', fontSize: 13 }}>{copy.scheduleBye}</span>
                        ) : (
                          <>
                            <span className="pp-court-pill" style={{ fontSize: 11 }}>
                              {(court?.name ?? `${copy.courtWord} ${item.courtNumber}`).toUpperCase()}
                            </span>
                            <span style={{ fontSize: 13, fontWeight: 700 }}>
                              <span style={{ color: '#C9D8F5' }}>{copy.schedulePartner}:</span>{' '}
                              <strong style={{ color: '#FFFFFF' }}>{item.partnerId ? playerName(state, item.partnerId) : ''}</strong>
                              {' · '}
                              <span style={{ color: '#FF9B1A', fontWeight: 900 }}>{copy.vs}</span>{' '}
                              {item.opponentIds ? `${playerName(state, item.opponentIds[0])} & ${playerName(state, item.opponentIds[1])}` : ''}
                            </span>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="pp-hint">{copy.scheduleNoMoreGroup}</div>
              )}
              {Object.keys(entry.etas).length > 0 ? (
                <div className="pp-hint" data-schedule-eta-note="1" style={{ marginTop: 6 }}>
                  {copy.etaApproxNote}
                </div>
              ) : null}
              {entry.finalsEnabled ? (
                <div className="pp-hint" style={{ marginTop: 6 }}>
                  {copy.scheduleFinalsDynamicNote}
                </div>
              ) : null}
            </div>
          ))}
        </section>
      ) : null}

      {filterOn && phase !== 'finished' && state.config.format === 'mexicano' ? (
        <div className="pp-hint" data-mexicano-dynamic-hint="1" style={{ marginBottom: 10, padding: '6px 10px', borderRadius: 10, background: 'rgba(10, 31, 86, 0.55)', border: '1px solid rgba(255,255,255,0.12)' }}>
          {copy.mexicanoScheduleHint}
        </div>
      ) : null}

      {phase === 'finished' ? (
        <>
          <section className="pp-card pp-podium">
            <div className="pp-section-title">{'🏆 ' + copy.podium}</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
              {podium.map((row, index) => (
                <div key={row.playerId} style={{ background: index === 0 ? 'linear-gradient(180deg, rgba(247,136,18,0.28), rgba(10,31,86,0.9))' : '#0A1F56', border: index === 0 ? '2px solid #D8F028' : '1.5px solid rgba(247, 136, 18, 0.55)', borderRadius: 14, padding: '12px 8px', textAlign: 'center' }}>
                  <div style={{ fontWeight: 900, color: index === 0 ? '#D8F028' : '#FF9B1A' }}>{index + 1}º</div>
                  <div style={{ fontWeight: 900, marginTop: 4 }}>{row.name}</div>
                </div>
              ))}
            </div>
          </section>
          <ResultsShareCard copy={copy} locale={locale} tournament={tournament} readOnly={readOnly} />
        </>
      ) : null}

      <div className="pp-split">
        {phase !== 'finished' ? (
          <section className="pp-card pp-matches" data-live-matches="1">
            <div className="pp-mhead" style={{ display: 'flex', justifyContent: 'space-between', gap: 10, marginBottom: 12 }}>
              <div style={{ fontSize: 18, fontWeight: 900, fontStyle: 'italic', display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                <span>
                  {phase === 'upcoming' ? (state.config.format === 'americano' ? copy.fullScheduleHeading : copy.firstMatches) : copy.currentMatches}
                  {!grouped && !(phase === 'upcoming' && state.config.format === 'americano') ? ` · ${copy.roundLabel} ${phase === 'upcoming' ? 1 : currentRound(state, null)}` : ''}
                </span>
                {!grouped && formatRoundSlotLabel(slotForRound(null, phase === 'upcoming' ? 1 : currentRound(state, null))) ? (
                  <span
                    className="pp-eta-pill"
                    data-round-day-slot={phase === 'upcoming' ? 1 : currentRound(state, null)}
                    style={{ fontStyle: 'normal' }}
                  >
                    {formatRoundSlotLabel(slotForRound(null, phase === 'upcoming' ? 1 : currentRound(state, null)))}
                  </span>
                ) : null}
                {!grouped && openFinals?.inFinals && openFinals.currentStage ? (
                  <span className="pp-stage-pill" data-finals-stage-badge="1">
                    {'🏆 ' + knockoutStageLabel(copy, openFinals.currentStage)}
                  </span>
                ) : null}
                {!grouped && tournament.randomRounds.includes(currentRound(state, null)) ? (
                  <span className="pp-badge">
                    {'🎲 ' + copy.randomBadge}
                  </span>
                ) : null}
              </div>
              <span className="pp-hint">{targetLabel}</span>
            </div>
            {phase === 'live' && !readOnly && state.courts.length >= 2 ? (
              <div data-court-bar="org" style={{ marginBottom: 10, padding: '8px 10px', borderRadius: 12, border: '1px solid rgba(255,255,255,0.14)', background: 'rgba(7, 25, 71, 0.6)' }}>
                <div style={{ fontSize: 12, fontWeight: 800, color: '#FF9B1A', marginBottom: 6 }}>{copy.blockCourts}</div>
                <div className="pp-pills">
                  {state.courts.map((court) => (
                    <button
                      key={court.number}
                      type="button"
                      className="pp-pill"
                      data-court-toggle={court.number}
                      onClick={() => {
                        const next = setCourtClosed(state, court.number, !court.closed);
                        if (!next.ok) {
                          setCourtMsg(copy.keepOneCourt);
                          return;
                        }
                        setCourtMsg('');
                        onTournament({ ...tournament, engine: next.value });
                        onToast(court.name + (court.closed ? copy.courtFreed : copy.courtClosedToast));
                      }}
                      style={court.closed ? { background: 'rgba(247, 136, 18, 0.28)', border: '1.5px solid #FF9B1A', color: '#FF9B1A' } : { border: '1.5px solid rgba(216, 240, 40, 0.55)', color: '#D8F028' }}
                    >
                      {(court.closed ? '🚫 ' : '✓ ') + court.name + (court.closed ? ' · ' + copy.courtBlocked : '')}
                    </button>
                  ))}
                </div>
                {courtMsg ? <div className="pp-alert">{courtMsg}</div> : null}
                <div className="pp-hint" style={{ marginTop: 6, fontSize: 11, lineHeight: 1.4 }}>
                  {copy.blockCourtsHint}
                </div>
              </div>
            ) : null}

            {phase === 'upcoming' && state.config.format === 'americano' ? (
              <AmericanoScheduleView
                copy={copy}
                tournament={tournament}
                canEdit={!readOnly && !spectator}
                onMoveGame={(request: ScheduleMoveRequest) => {
                  if (readOnly || spectator) return;
                  const moved = applyAmericanoScheduleMove(state, request);
                  if (!moved.ok) return;
                  onTournament({ ...tournament, engine: moved.value.state, version: tournament.version + 1 });
                  onToast(copy.scheduleMoveDoneToast);
                }}
              />
            ) : grouped ? (
              <div style={{ display: 'grid', gap: 12 }}>
                {sortGroupBlocksByCourtSetup(
                  state.groups,
                  (group) => currentMatches(state, group.id),
                  state.courts,
                ).map((group) => {
                  const allGroupMatches = currentMatches(state, group.id);
                  const matches = sortMatchesByCourtSetup(allGroupMatches.filter(matchVisible), state.courts);
                  const groupLeaving = leavingByGroup[group.id];
                  const groupOutgoing = groupLeaving?.matches ?? null;
                  const done = allGroupMatches.filter(isSettledMatch).length;
                  const ready = allGroupMatches.length === 0 || allGroupMatches.every(isSettledMatch);
                  const groupFinals = finalsStatus(state, group.id);
                  const hasFreeCourt = availableCourtsForGroupRound(state, group.id).length > 0;
                  const eligibleCount = eligiblePlayers(state.players, currentRound(state, group.id) + 1, group.id).length;
                  const canCloseWaiting = allGroupMatches.length > 0 && ready && !hasFreeCourt;
                  const waitingForCourt = allGroupMatches.length === 0 && !hasFreeCourt && eligibleCount >= 4;
                  const emptyNotice =
                    allGroupMatches.length === 0
                      ? eligibleCount < 4
                        ? copy.groupTooSmall
                        : !hasFreeCourt
                          ? copy.noFreeCourt
                          : ''
                      : '';
                  return (
                    <div key={group.id} data-round-block={group.id} style={{ border: '1.5px solid rgba(247, 136, 18, 0.4)', borderRadius: 12, padding: 8, minWidth: 0 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginBottom: 8, minWidth: 0 }}>
                        <span style={{ fontWeight: 900, color: '#FF9B1A', display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', minWidth: 0, maxWidth: '100%' }}>
                          <span style={{ minWidth: 0, maxWidth: '100%' }}>
                            <GroupBadge copy={copy} name={group.name} color={groupColorOf(state.groups, group.id)} genderCategory={group.genderCategory} /> · {copy.roundLabel} {currentRound(state, group.id)}
                          </span>
                          {formatRoundSlotLabel(slotForRound(group.id, currentRound(state, group.id))) ? (
                            <span className="pp-eta-pill" data-group-round-day-slot={group.id}>
                              {formatRoundSlotLabel(slotForRound(group.id, currentRound(state, group.id)))}
                            </span>
                          ) : null}
                          {groupFinals.inFinals && groupFinals.currentStage ? (
                            <span className="pp-stage-pill" data-group-finals-stage={group.id}>
                              {'🏆 ' + knockoutStageLabel(copy, groupFinals.currentStage)}
                            </span>
                          ) : null}
                        </span>
                        <span className="pp-badge">
                          {waitingForCourt ? copy.groupWaitingCourt : `${done}/${allGroupMatches.length} ${copy.groupDone}`}
                        </span>
                      </div>
                      <div className="pp-round-stage">
                        {groupLeaving && groupOutgoing ? (
                          <div key={`out-${groupLeaving.token}`} className="pp-round-out" style={{ position: 'absolute', left: 0, right: 0, top: 0, pointerEvents: 'none' }}>
                            {sortMatchesByCourtSetup(groupOutgoing, state.courts).map((match) => renderMatch(match))}
                          </div>
                        ) : null}
                        <div key={groupLeaving ? `in-${groupLeaving.token}` : 'current'} className={groupOutgoing ? 'pp-round-in' : undefined}>
                          {filterOn && matches.length === 0 ? (
                            <ViewerFilterEmpty copy={copy} section={'group-' + group.id} query={viewerFilter} />
                          ) : emptyNotice ? (
                            <div className="pp-hint" data-group-empty-notice={group.id} style={{ padding: '6px 2px' }}>
                              {emptyNotice}
                            </div>
                          ) : (
                            matches.map((match) => renderMatch(match))
                          )}
                        </div>
                      </div>
                      {phase === 'live' && !readOnly && (allGroupMatches.length > 0 || eligibleCount >= 4) ? (
                        <div className="pp-inline" style={{ marginTop: 8 }}>
                          {groupFinals.finalsComplete ? (
                            <span className="pp-hint" style={{ color: '#D8F028', fontWeight: 800 }}>
                              {'🏆 ' + copy.finalsCompleteNotice}
                            </span>
                          ) : waitingForCourt ? (
                            <button type="button" className="pp-pill" data-group-waiting={group.id} disabled style={{ flex: 1 }}>
                              {copy.groupWaitingCourt}
                            </button>
                          ) : canCloseWaiting ? (
                            <button type="button" className="pp-btn" data-group-finish={group.id} style={{ flex: 1 }} onClick={() => advance(group.id)}>
                              {`${copy.groupFinishRound} (${groupDisplayName(group, copy)})`}
                            </button>
                          ) : ready ? (
                            <button type="button" className="pp-btn" data-group-next={group.id} style={{ flex: 1 }} onClick={() => advance(group.id)}>
                              {allGroupMatches.length === 0
                                ? `${copy.groupStartRound} (${groupDisplayName(group, copy)}) →`
                                : groupFinals.enabled && !groupFinals.inFinals && groupFinals.nextStage
                                  ? `🏆 ${copy.finalsStartNext} (${groupDisplayName(group, copy)}) →`
                                  : groupFinals.inFinals && groupFinals.nextStage
                                    ? `🏆 ${knockoutStageLabel(copy, groupFinals.nextStage)} (${groupDisplayName(group, copy)}) →`
                                    : `${copy.groupNextRound} (${groupDisplayName(group, copy)}) →`}
                            </button>
                          ) : (
                            <button type="button" className="pp-pill" disabled style={{ flex: 1 }}>
                              {allGroupMatches.length - done === 1 ? copy.oneMatchOpen : `${copy.mergeNeedPlayers}${allGroupMatches.length - done}${copy.matchesOpen}`}
                            </button>
                          )}
                          {state.config.format === 'mexicano' && ready && hasFreeCourt && !groupFinals.finalsComplete && eligibleCount >= 4 ? (
                            <button type="button" className="pp-pill" style={{ border: '1.5px solid #D8F028', color: '#D8F028' }} onClick={() => advance(group.id, true)}>
                              🎲
                            </button>
                          ) : null}
                        </div>
                      ) : null}
                      {renderRestOverridePrompt(group.id)}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="pp-mgrid">
                <div className="pp-round-stage" data-round-stage="1">
                  {openLeaving && openOutgoing ? (
                    <div key={`out-${openLeaving.token}`} className="pp-round-out" data-round-out="1" style={{ position: 'absolute', left: 0, right: 0, top: 0, pointerEvents: 'none' }}>
                      <div className="pp-mgrid">{sortMatchesByCourtSetup(openOutgoing, state.courts).map((match) => renderMatch(match))}</div>
                    </div>
                  ) : null}
                  <div key={openLeaving ? `in-${openLeaving.token}` : 'current'} className={openOutgoing ? 'pp-round-in' : undefined} data-round-in={openOutgoing ? '1' : undefined}>
                    <div className="pp-mgrid">
                      {filterOn && currentMatches(state, null).filter(matchVisible).length === 0 ? (
                        <ViewerFilterEmpty copy={copy} section="current" query={viewerFilter} />
                      ) : (
                        sortMatchesByCourtSetup(currentMatches(state, null).filter(matchVisible), state.courts).map((match) => renderMatch(match))
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {scoresEditable ? (
              <div className="pp-hint" style={{ marginTop: 8, textAlign: 'center', fontSize: 11 }}>
                {state.config.scoreMode === 'total' ? `${copy.scoreHintTotal}${state.config.targetValue}${copy.scoreHintTotalSuffix}` : `${copy.scoreHintTarget}${state.config.targetValue}.`}
                {' ⇄ ' + copy.swapSides}
              </div>
            ) : null}

            {!readOnly && phase === 'live' && openFinals?.finalsComplete ? (
              <div className="pp-alert" data-finals-complete-notice="1" style={{ marginTop: 10, borderColor: '#D8F028', color: '#D8F028' }}>
                {'🏆 ' + copy.finalsCompleteNotice}
              </div>
            ) : null}
            {!readOnly ? (
            <>
            <div className="pp-inline" style={{ marginTop: 12 }}>
              {phase === 'upcoming' ? (
                <>
                  <button
                    type="button"
                    className="pp-btn"
                    style={{ flex: 1 }}
                    onClick={() => {
                      onTournament({ ...tournament, phase: 'live', startedAt: tournament.startedAt ?? Date.now() });
                      onToast(copy.tournamentStarted);
                    }}
                  >
                    {'▶ ' + copy.startTournament}
                  </button>
                  <button type="button" className="pp-pill" onClick={onSetup}>
                    {copy.settingsPlayers}
                  </button>
                </>
              ) : null}
              {phase === 'live' && !grouped ? (
                <>
                  {openFinals?.finalsComplete ? (
                    <button
                      type="button"
                      className="pp-btn"
                      data-finals-finish-btn="1"
                      style={{ flex: 1 }}
                      onClick={() => {
                        const finished = finishTournament(state);
                        if (finished.ok) {
                          onTournament({ ...tournament, engine: finished.value, phase: 'finished', completedAt: new Date().toISOString() }, {});
                          onToast(copy.tournamentFinished);
                        }
                      }}
                    >
                      {'🏁 ' + copy.finishTournament}
                    </button>
                  ) : (
                    <button type="button" className="pp-btn" data-next-round-btn="1" style={{ flex: 1 }} onClick={() => advance(null)}>
                      {openFinals?.enabled && !openFinals.inFinals && openFinals.nextStage
                        ? `🏆 ${copy.finalsStartNext} (${knockoutStageLabel(copy, openFinals.nextStage)}) →`
                        : openFinals?.inFinals && openFinals.nextStage
                          ? `🏆 ${knockoutStageLabel(copy, openFinals.nextStage)} →`
                          : `${copy.nextRound} →`}
                    </button>
                  )}
                  {state.config.format === 'mexicano' ? (
                    <button type="button" className="pp-pill" style={{ border: '1.5px solid #D8F028', color: '#D8F028' }} onClick={() => advance(null, true)}>
                      {'🎲 ' + copy.randomRound}
                    </button>
                  ) : null}
                  <button type="button" className={moreOpen ? 'pp-pill is-active' : 'pp-pill'} aria-label={copy.moreActions} onClick={() => setMoreOpen((open) => !open)}>
                    ⋯
                  </button>
                </>
              ) : null}
              {phase === 'live' && grouped ? (
                <button type="button" className={moreOpen ? 'pp-pill is-active' : 'pp-pill'} aria-label={copy.moreActions} onClick={() => setMoreOpen((open) => !open)}>
                  ⋯
                </button>
              ) : null}
            </div>
            {phase === 'live' && moreOpen && !readOnly ? (
              <div style={{ marginTop: 10, borderTop: '1px solid rgba(255,255,255,0.1)', paddingTop: 10 }}>
                <div style={{ fontSize: 13, fontWeight: 800, color: '#FF9B1A' }}>{copy.lateJoin}</div>
                <div className="pp-inline" style={{ marginTop: 8 }}>
                  <input className="pp-input" style={{ flex: 1 }} value={lateName} aria-label={copy.lateJoin} placeholder={copy.playerName} onChange={(event) => setLateName(event.target.value)} />
                  {grouped ? (
                    <select className="pp-select" value={lateGroup} onChange={(event) => setLateGroup(event.target.value)} aria-label={copy.groupsLabel}>
                      {state.groups.map((group) => (
                        <option key={group.id} value={group.id}>
                          {groupDisplayName(group, copy)}
                        </option>
                      ))}
                    </select>
                  ) : null}
                  {grouped && sanitizeGroupGenderCategory(state.groups.find((group) => group.id === lateGroup)?.genderCategory) !== 'all' ? (
                    <select
                      className="pp-select"
                      data-late-gender="1"
                      value={lateGender}
                      aria-label={copy.playerGenderLabel}
                      onChange={(event) => {
                        const val = event.target.value;
                        setLateGender(val === 'male' || val === 'female' ? val : '');
                      }}
                    >
                      <option value="">{copy.playerGenderUnset}</option>
                      <option value="male">{copy.playerGenderMale}</option>
                      <option value="female">{copy.playerGenderFemale}</option>
                    </select>
                  ) : null}
                  <button
                    type="button"
                    className="pp-btn"
                    onClick={() => {
                      const added = addLateJoiner(state, {
                        id: nextPlayerId(state.players.map((player) => player.id)),
                        name: lateName,
                        groupId: grouped ? lateGroup : null,
                        ...(lateGender ? { gender: lateGender } : {}),
                      });
                      if (!added.ok) {
                        onToast(
                          added.error.code === 'LATE_JOIN_BLOCKED'
                            ? copy.lateJoinBlocked + copy.super8NeedEight
                            : added.error.code === 'GROUP_GENDER_MISMATCH'
                              ? copy.groupGenderWrongHint.replace('{count}', '1')
                              : copy.errorGeneric,
                        );
                        return;
                      }
                      onTournament({ ...tournament, engine: added.value });
                      onToast(lateName + copy.lateAdded + unit + copy.fromNextRound);
                      setLateName('');
                      setLateGender('');
                      setLateGroup(smallestGroupId(added.value));
                    }}
                  >
                    {copy.addPlayer}
                  </button>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
                  <button
                    type="button"
                    className="pp-pill"
                    style={{ border: '1.5px solid #D8F028', color: '#D8F028' }}
                    onClick={() => setLateScanOpen(true)}
                  >
                    {'📷 ' + copy.scanPhoto}
                  </button>
                </div>
                {lateScanOpen ? (
                  <div style={{ marginTop: 10 }}>
                    <ScanPanel
                      copy={copy}
                      late
                      existingNames={state.players.map((player) => player.name)}
                      groups={grouped ? state.groups.map((group) => ({ id: group.id, name: groupDisplayName(group, copy) })) : []}
                      remainingSlots={null}
                      onImport={(items: ScanImportItem[]) => {
                        let next = state;
                        let added = 0;
                        let skipped = 0;
                        for (const item of items) {
                          if (next.players.some((player) => player.name.toLowerCase() === item.name.toLowerCase())) {
                            skipped += 1;
                            continue;
                          }
                          const result = addLateJoiner(next, {
                            id: nextPlayerId(next.players.map((player) => player.id)),
                            name: item.name,
                            groupId: grouped ? item.groupId : null,
                          });
                          if (!result.ok) {
                            skipped += 1;
                            continue;
                          }
                          next = result.value;
                          added += 1;
                        }
                        if (added > 0) {
                          onTournament({ ...tournament, engine: next });
                          setLateGroup(smallestGroupId(next));
                        }
                        return { added, skipped };
                      }}
                      onClose={() => setLateScanOpen(false)}
                      onToast={onToast}
                    />
                  </div>
                ) : null}
                <div style={{ marginTop: 12 }}>
                  <button
                    type="button"
                    className="pp-pill"
                    style={{ border: '1.5px solid #FF9B1A', color: '#FF9B1A' }}
                    onClick={() => {
                      const finished = finishTournament(state);
                      if (finished.ok) {
                        onTournament({ ...tournament, engine: finished.value, phase: 'finished', completedAt: new Date().toISOString() });
                        onToast(copy.tournamentFinished);
                      }
                    }}
                  >
                    {'🏁 ' + copy.finishTournament}
                  </button>
                </div>
              </div>
            ) : null}
            </>
            ) : null}
            {phase === 'live' && state.config.format === 'americano' ? (
              <details
                className="pp-subtle pp-full-schedule-details"
                data-live-full-schedule="1"
                style={{ marginTop: 12 }}
                open={liveScheduleOpen}
                onToggle={(event) => setLiveScheduleOpen(event.currentTarget.open)}
              >
                <summary style={{ cursor: 'pointer', fontSize: 13, fontWeight: 800, color: '#FF9B1A' }}>{copy.fullScheduleHeading}</summary>
                {liveScheduleOpen ? (
                  <div style={{ marginTop: 8 }}>
                    <AmericanoScheduleView
                      copy={copy}
                      tournament={tournament}
                      showPlayed
                      canEdit={!readOnly && !spectator}
                      onMoveGame={(request: ScheduleMoveRequest) => {
                        if (readOnly || spectator) return;
                        const moved = applyAmericanoScheduleMove(state, request);
                        if (!moved.ok) return;
                        onTournament({ ...tournament, engine: moved.value.state, version: tournament.version + 1 });
                        onToast(copy.scheduleMoveDoneToast);
                      }}
                    />
                  </div>
                ) : null}
              </details>
            ) : null}
          </section>
        ) : (
          <section className="pp-card pp-matches pp-land-only">
            <div style={{ fontSize: 18, fontWeight: 900, fontStyle: 'italic', marginBottom: 12 }}>
              {copy.lastMatches} · {copy.roundLabel} {currentRound(state, grouped ? state.groups[0]?.id ?? null : null)}
            </div>
            <div className="pp-mgrid">
              {filterOn && state.matches.filter((match) => match.roundNumber === currentRound(state, match.groupId) && matchVisible(match)).length === 0 ? (
                <ViewerFilterEmpty copy={copy} section="last" query={viewerFilter} />
              ) : (
                state.matches.filter((match) => match.roundNumber === currentRound(state, match.groupId) && matchVisible(match)).map((match) => renderMatch(match))
              )}
            </div>
          </section>
        )}

        <StandingsTable
          copy={copy}
          state={state}
          phase={phase}
          scheduleDays={tournament.scheduleDays}
          dayRoundsForGroup={dayRoundsForGroup}
        />
      </div>

      {phase === 'live' && !readOnly && state.config.format === 'mexicano' ? (
        <div data-algo-live="1" style={{ marginTop: 10, padding: '8px 10px', borderRadius: 12, border: '1px solid rgba(255,255,255,0.14)', background: 'rgba(7, 25, 71, 0.6)' }}>
          <div style={{ fontSize: 12, fontWeight: 800, color: '#FF9B1A', marginBottom: 6 }}>
            {copy.mexicanoLogic}: {algoName(copy, currentMexicanoAlgo(state.config))} · {copy.appliesNextRound}
          </div>
          <AlgoChips
            copy={copy}
            value={currentMexicanoAlgo(state.config)}
            onChange={(algo: MexicanoAlgo) => {
              const mapped = applyMexicanoAlgo(
                {
                  title: '',
                  eventDate: '',
                  startTime: '',
                  endTime: '',
                  format: 'mexicano',
                  americanoVariant: 'team',
                  finalsEnabled: false,
                  finalsMode: 'final_only',
                  mexicanoAlgo: algo,
                  mexicanoOption: 'ranked',
                  useElo: false,
                  scoreUnit: 'games',
                  scoreMode: 'total',
                  targetValue: 6,
                  maxRounds: '',
                  minPlayers: '',
                  maxPlayers: '',
                  grouped: false,
                  groups: [],
                  players: [],
                  courts: [],
                  courtPriorities: {},
                },
                algo,
              );
              const switched = switchMexicanoOption(state, mapped.useElo ? 'elo' : mapped.mexicanoOption);
              if (switched.ok) {
                onTournament({ ...tournament, engine: switched.value });
              } else if (switched.error.code === 'INVALID_PLAYER_COUNT') {
                onToast(copy.evenTeams);
              } else if (switched.error.code === 'SUPER8_REQUIRES_EIGHT') {
                onToast(copy.super8NeedEight);
              }
            }}
            onInfo={() => setAlgoInfo((open) => !open)}
          />
          {currentMexicanoAlgo(state.config) === 'super_mexicano' && state.courts.filter((court) => !court.closed).length < 2 ? (
            <div className="pp-hint" data-live-super-mexicano-one-court-hint="1" style={{ marginTop: 6 }}>
              {copy.superMexicanoOneCourtHint}
            </div>
          ) : null}
          {algoInfo ? <AlgoInfo copy={copy} current={currentMexicanoAlgo(state.config)} eloGroups={eloGroupsOf(state, copy)} onClose={() => setAlgoInfo(false)} /> : null}
        </div>
      ) : null}

      {phase === 'live' && !readOnly && state.config.format === 'americano' ? (
        <div data-am-live="1" style={{ marginTop: 10, padding: '8px 10px', borderRadius: 12, border: '1px solid rgba(255,255,255,0.14)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <div style={{ fontSize: 12, fontWeight: 800, color: '#FF9B1A', minWidth: 0 }}>
              {copy.americanoVariant}: {amName(copy, state.config.americanoVariant)}
              {liveTeamMeta && liveTeamMeta.teams >= 2 ? (
                <span data-am-live-schedule="1" style={{ color: liveTeamMeta.isPartial ? '#FF9B1A' : '#D8F028', marginLeft: 8 }}>
                  {'· ' +
                    (liveTeamMeta.isPartial
                      ? `${copy.partialPlan}${liveTeamMeta.plannedRounds}${copy.ofWord}${liveTeamMeta.fullRounds}`
                      : `${copy.fullRound}${liveTeamMeta.fullRounds}`)}
                </span>
              ) : null}
            </div>
            <button
              type="button"
              className="pp-pill pp-variant-info-btn"
              data-am-info-btn="live"
              aria-label={copy.viAmInfoExplain}
              title={copy.viAmInfoExplain}
              onClick={() => setAmInfo((open) => !open)}
            >
              i
            </button>
          </div>
          {amInfo ? <AmInfo copy={copy} current={state.config.americanoVariant} onClose={() => setAmInfo(false)} /> : null}
        </div>
      ) : null}

      {phase === 'live' && !grouped && (preview.length > 0 || !openFinals?.inFinals) ? (
        <details className="pp-subtle" open={filterOn || undefined} key={filterOn ? 'filter-preview' : 'preview'}>
          <summary style={{ cursor: 'pointer', fontSize: 13, fontWeight: 800, color: '#FF9B1A', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span>
              {copy.previewRound} {currentRound(state, null) + 1}
            </span>
            {previewNextEta ? (
              <span className="pp-eta-pill" data-preview-eta="1">
                {previewNextEta}
              </span>
            ) : null}
          </summary>
          <div style={{ marginTop: 8 }}>
            {filterOn && preview.filter(matchVisible).length === 0 ? (
              <ViewerFilterEmpty copy={copy} section="upcoming" query={viewerFilter} />
            ) : (
              preview.filter(matchVisible).map((match) => (
                <div key={match.id} style={{ background: 'rgba(10, 31, 86, 0.6)', borderRadius: 8, padding: '7px 10px', marginBottom: 5, fontSize: 13 }}>
                  <span style={{ color: '#D8F028', fontWeight: 800, marginRight: 6 }}>{state.courts.find((court) => court.number === match.courtNumber)?.name}</span>
                  {match.stage ? (
                    <span className="pp-stage-pill" style={{ marginRight: 6 }}>
                      {knockoutStageLabel(copy, match.stage, match.placementRank)}
                    </span>
                  ) : null}
                  {renderName(match.teamA[0])} & {renderName(match.teamA[1])} <span style={{ color: '#FF9B1A' }}>vs</span> {renderName(match.teamB[0])} & {renderName(match.teamB[1])}
                </div>
              ))
            )}
          </div>
        </details>
      ) : null}

      {phase === 'live' && pastRounds.length > 0 ? (
        <section className="pp-card">
          <button type="button" className="pp-section-toggle" onClick={() => setHistoryOpen((open) => !open)} aria-expanded={historyOpen}>
            <span style={{ color: '#FF9B1A' }}>
              {copy.pastRounds} ({pastRounds.length})
            </span>
            <span style={{ color: '#D8F028' }}>{historyOpen ? '▲' : '▼'}</span>
          </button>
          {historyOpen || filterOn ? renderPastRoundsList() : null}
          {filterOn &&
          pastRounds
            .flatMap(([, list]) => list.filter(matchVisible))
            .filter(
              (match) =>
                !multiGroupPast ||
                activePastGroupFilter === 'all' ||
                match.groupId === activePastGroupFilter,
            ).length === 0 ? (
            <ViewerFilterEmpty copy={copy} section="past" query={viewerFilter} />
          ) : null}
        </section>
      ) : null}

      {phase === 'finished' ? (
        <section className="pp-card">
          <button type="button" className="pp-section-toggle" onClick={() => setHistoryOpen((open) => !open)}>
            <span style={{ color: '#FF9B1A' }}>{copy.allRoundsLocked} 🔒</span>
            <span style={{ color: '#D8F028' }}>{historyOpen ? '▲' : '▼'}</span>
          </button>
        </section>
      ) : null}

      {phase === 'finished' && !readOnly ? (
        <div style={{ textAlign: 'center', marginBottom: 14 }}>
          <button
            type="button"
            className="pp-link-btn"
            style={{ color: '#C9D8F5', textDecoration: 'underline' }}
            onClick={() => {
              const reopened = reopenTournament(state);
              if (reopened.ok) {
                onTournament({ ...tournament, engine: reopened.value, phase: 'live', completedAt: null });
                onToast(copy.tournamentReopened);
              }
            }}
          >
            {copy.reopenTournament}
          </button>
        </div>
      ) : null}

      <section className="pp-card">
        <button type="button" className="pp-section-toggle" onClick={() => setModeOpen((open) => !open)}>
          <span style={{ color: '#FF9B1A' }}>
            ⓘ {copy.howWePlay}: {howWePlay.title}
          </span>
          <span style={{ color: '#D8F028' }}>{modeOpen ? '▲' : '▼'}</span>
        </button>
        {modeOpen ? (
          <div className="pp-rules-panel" data-how-we-play="1" data-how-we-play-variant={howWePlay.variant}>
            <div className="pp-rules-variant" data-how-we-play-title="1">
              {howWePlay.title}
            </div>
            {howWePlay.lines.map((line, index) => (
              <div key={index} data-how-we-play-line="1">
                {line}
              </div>
            ))}
            <div>
              {(state.config.scoreMode === 'total' ? copy.rulesScoreTotal : copy.rulesScoreTarget)
                .replace('{target}', String(state.config.targetValue))
                .replace('{unit}', unit)}{' '}
              {state.config.scoreUnit === 'points' ? copy.rulesPointBall : copy.rulesGameCount} {copy.rulesBothPlayers}
            </div>
            <div>
              {(state.config.format === 'americano' ? copy.rulesAmWinner : copy.rulesMexWinner).replace('{unit}', unit)}
            </div>
            <div className="pp-rules-meta">
              {(grouped ? state.groups.map((group) => groupDisplayName(group, copy)).join(', ') : copy.openGroupsHint) +
                ' · ' +
                formatEventDate(tournament.eventDate) +
                (tournament.startTime ? ' · ' + tournament.startTime + 'h' : '') +
                (tournament.endTime ? copy.scheduleUntil + tournament.endTime + 'h' : '')}
            </div>
            {grouped ? <div className="pp-rules-meta">{copy.rulesGroupsOnly}</div> : null}
          </div>
        ) : null}
      </section>

      {renderRoster()}
      {renderMultiGroupOverrideLog()}

      {photosSlot ?? null}

      {!readOnly && !spectator ? coOrganizersSlot ?? null : null}

      {lateScoreChange && !readOnly ? (
        <LateScoreConfirmDialog
          copy={copy}
          onCancel={() => setLateScoreChange(null)}
          onConfirm={() => {
            const pending = lateScoreChange;
            setLateScoreChange(null);
            const match = state.matches.find((item) => item.id === pending.matchId);
            if (match && pending.pastEdit) {
              commitPastScore(match, pending.draft);
            } else if (match) {
              commitScores(match, pending.draft);
              if (pending.toast) {
                onToast(pending.toast);
              }
            }
          }}
        />
      ) : null}

      {picker && !readOnly ? (
        <ScorePicker
          copy={copy}
          picker={picker}
          targetValue={state.config.targetValue}
          onCommit={(value) => {
            const match = state.matches.find((item) => item.id === picker.matchId);
            if (match && pastEdit && pastEdit.matchId === match.id) {
              setPastEdit({
                matchId: match.id,
                draft: applyDraftValue(pastEdit.draft, picker.team, value, state.config.scoreMode, state.config.targetValue),
              });
            } else if (match) {
              const draft = draftFor(match, pendingScores);
              requestScores(
                match,
                applyDraftValue(draft, picker.team, value, state.config.scoreMode, state.config.targetValue),
              );
            }
            setPicker(null);
          }}
          onClose={() => setPicker(null)}
        />
      ) : null}
    </div>
  );
}

export function advanceRound(state: TournamentState, groupId: string | null): TournamentState | null {
  const generated = generateRound(state, state.groups.length > 0 ? { groupId } : {});
  return generated.ok ? generated.value.state : null;
}
