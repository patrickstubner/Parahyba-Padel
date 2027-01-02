import { groupCategoryFromCheckboxes, groupDisplayName, groupDisplayNameById } from '../lib/groupDisplayName.ts';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { CopyBundle, Locale } from '../i18n.ts';
import { teamAmericanoMeta } from '../engine/americano.ts';
import { effectiveFinalsMode, minTeamsForFinalsMode } from '../engine/finals.ts';
import { AMERICANO_FINALS_MODES, MAX_COURTS, MAX_TARGET, MIN_TARGET } from '../engine/types.ts';
import { sanitizeGroupGenderCategory, validateGroupGenderMembers } from '../engine/gender.ts';
import type { AmericanoFinalsMode, GroupGenderCategory, TournamentDay } from '../engine/types.ts';
import { finalsModeLabel } from './finalsLabels.ts';
import { validateLivestreamUrl } from '../lib/livestream.ts';
import { MAX_TOURNAMENT_DAYS, hasInvalidScheduleDays, nextCalendarDate } from '../lib/scheduleDays.ts';
import { revealSetupElement } from '../lib/setupScroll.ts';
import {
  activeGroups,
  addGroupToDraft,
  assignDefaultGroups,

  deactivateGroupWithReassignment,
  isFixedTeamDraft,
  parseTargetDraft,
  reorderGroup,
  renameDraftGroup,
  scoringDefaultsForUnit,
  setGroupColor,
  setGroupGenderCategory,
  setCourtCount,
} from '../state/draftOps.ts';
import { applyMexicanoAlgo, applyTemplate, templateDisplayName, type SetupDraft, type TournamentTemplate } from '../state/templates.ts';
import { AlgoChips, AlgoInfo, AmChips, AmInfo } from './InfoDialogs.tsx';
import { FlyerGeneratorCard } from './FlyerGeneratorCard.tsx';
import { GripoImportCard } from './GripoImportCard.tsx';
import { GroupBadge, GroupColorPicker } from './GroupBadge.tsx';
import { groupColorOf, resolveGroupColors } from '../lib/groupColors.ts';
import { GroupDeactivateDialog } from './GroupDeactivateDialog.tsx';
import { MergeDialog } from './MergeDialog.tsx';
import { PlayerBoard } from './PlayerBoard.tsx';
import { TeamPairingTool } from './TeamPairingTool.tsx';
import { TemplateBar } from './TemplateBar.tsx';
import { TournamentDayFields } from './TournamentDayFields.tsx';
import type { PublicSponsor } from '../lib/sponsors.ts';
import type { ReactNode } from 'react';

interface SetupScreenProps {
  copy: CopyBundle;
  locale: Locale;
  draft: SetupDraft;
  templates: TournamentTemplate[];
  selectedTemplate: string;
  startBlock: string;
  mergeOpen: boolean;
  mergeSel: string[];
  mergeName: string;
  onChange: (draft: SetupDraft) => void;
  onSelectTemplate: (id: string) => void;
  onSaveTemplate: (name: string) => void;
  onDeleteTemplate: () => void;
  onPrepare: () => void;
  onToast: (message: string) => void;
  onMergeToggle: (id: string) => void;
  onMergeAll: () => void;
  onMergeName: (value: string) => void;
  /** Show the private test tournament checkbox (signed-in users with an account email only). */
  showPrivateTestOption?: boolean;
  privateTest?: boolean;
  onPrivateTest?: (value: boolean) => void;
  onMergeConfirm: () => void;
  onMergeWithout: () => void;
  onMergeClose: () => void;
  coOrganizersSlot?: ReactNode;
  sponsorsSlot?: ReactNode;
  activeSponsors?: readonly PublicSponsor[];
  /** An active tournament exists: show the replace/keep confirmation next to the prepare button. */
  overwriteOpen?: boolean;
  onOverwriteConfirm?: () => void;
  onOverwriteCancel?: () => void;
  tournamentShareUrl?: string | null;
  tournamentShareBlockedReason?: string | null;
  onShareBlocked?: (reason: string) => void;
}

type SetupIssueField = 'scheduleDays' | 'target' | 'livestream' | 'players';

interface SetupIssue {
  field: SetupIssueField;
  message: string;
}

function parseLimit(value: string): number | null {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function formatDate(iso: string): string {
  const parts = iso.split('-');
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : iso;
}

export function SetupScreen(props: SetupScreenProps) {
  const { copy, locale, draft, templates, selectedTemplate, startBlock, mergeOpen } = props;
  const [newGroup, setNewGroup] = useState('');
  // Group whose deactivation waits for the player reassignment dialog (null when closed).
  const [deactivatingGroupId, setDeactivatingGroupId] = useState<string | null>(null);
  const cancelDeactivation = useCallback(() => setDeactivatingGroupId(null), []);
  const [prioOpen, setPrioOpen] = useState(false);
  const [algoInfo, setAlgoInfo] = useState(false);
  const [amInfo, setAmInfo] = useState(false);
  // Local text draft so the scoring target can be cleared completely while editing.
  const [targetText, setTargetText] = useState(() => String(draft.targetValue));
  const lastTarget = useRef({ value: draft.targetValue, unit: draft.scoreUnit, template: selectedTemplate });
  useEffect(() => {
    const previous = lastTarget.current;
    if (previous.value !== draft.targetValue || previous.unit !== draft.scoreUnit || previous.template !== selectedTemplate) {
      lastTarget.current = { value: draft.targetValue, unit: draft.scoreUnit, template: selectedTemplate };
      setTargetText(String(draft.targetValue));
    }
  }, [draft.targetValue, draft.scoreUnit, selectedTemplate]);
  const targetDraftValue = parseTargetDraft(targetText);
  const targetInvalid = targetDraftValue === null;
  const rootRef = useRef<HTMLDivElement>(null);
  const overwriteRef = useRef<HTMLElement>(null);
  const mergeRef = useRef<HTMLDivElement>(null);
  const startBlockRef = useRef<HTMLDivElement>(null);
  // Becomes true after a blocked prepare/confirm click, so field hints appear only once the user tried to start.
  const [attempted, setAttempted] = useState(false);
  const overwriteOpen = props.overwriteOpen === true;
  function changeTargetText(raw: string) {
    const digits = raw.replace(/\D/g, '').slice(0, 2);
    setTargetText(digits);
    const parsed = parseTargetDraft(digits);
    if (parsed !== null) {
      lastTarget.current = { ...lastTarget.current, value: parsed };
      props.onChange({ ...draft, targetValue: parsed });
    }
  }
  function switchScoreUnit(unit: SetupDraft['scoreUnit']) {
    if (draft.scoreUnit === unit) {
      return;
    }
    const defaults = scoringDefaultsForUnit(unit);
    lastTarget.current = { value: defaults.targetValue, unit, template: selectedTemplate };
    setTargetText(String(defaults.targetValue));
    props.onChange({ ...draft, scoreUnit: unit, ...defaults });
  }
  const groups = activeGroups(draft);
  const setupGroupColors = resolveGroupColors(draft.groups);
  const minLimit = parseLimit(draft.minPlayers);
  const maxLimit = parseLimit(draft.maxPlayers);
  const super8On = draft.format === 'mexicano' && draft.mexicanoAlgo === 'super8';
  const super8Bad = super8On && (groups.length >= 2 ? groups.some((group) => draft.players.filter((player) => player.groupId === group.id).length !== 8) : draft.players.length !== 8);
  const maxReached = (maxLimit !== null && draft.players.length >= maxLimit) || (super8On && groups.length < 2 && draft.players.length >= 8);
  const belowMin = minLimit !== null && draft.players.length < minLimit;
  const counterWarn = maxReached || belowMin;
  const unit = draft.scoreUnit === 'points' ? copy.points : copy.gamesUnit;
  const targetLabel =
    (draft.scoreMode === 'total' ? copy.totalPrefix : copy.untilPrefix) +
    draft.targetValue +
    ' ' +
    unit +
    (draft.scoreMode === 'target' ? copy.toWin : '');
  const schedule = `${formatDate(draft.eventDate)} · ${draft.startTime}h${draft.endTime ? copy.scheduleUntil + draft.endTime + 'h' : ''}`;
  const parsedMax = Number.parseInt(draft.maxRounds, 10);
  const openFinalsTeamCount = Math.floor(draft.players.length / 2);
  const effectiveOpenFinals = effectiveFinalsMode(draft.finalsMode, openFinalsTeamCount);
  const anyGroupFinalsEnabled = groups.some((group) => (group.finalsEnabled ?? draft.finalsEnabled) === true);
  function updateGroupFinals(groupId: string, patch: { finalsEnabled?: boolean; finalsMode?: AmericanoFinalsMode }) {
    props.onChange({
      ...draft,
      groups: draft.groups.map((group) => (group.id === groupId ? { ...group, ...patch } : group)),
    });
  }
  const teamMeta = teamAmericanoMeta(draft.players.length, Math.max(1, draft.courts.length), Number.isFinite(parsedMax) && parsedMax > 0 ? parsedMax : null);
  const mixedA = draft.players.filter((player) => player.mixedPool === 'A').length;
  const mixedB = draft.players.filter((player) => player.mixedPool === 'B').length;
  const prioRelevant = groups.length >= 2 && draft.courts.length > 1;

  const livestreamBadIndex = draft.courts.findIndex((court) => court.livestreamUrl.trim().length > 0 && !validateLivestreamUrl(court.livestreamUrl).ok);
  const smallGroupsBlock =
    groups.length >= 2 && groups.some((group) => draft.players.filter((player) => player.groupId === group.id).length < 4);
  const fixedTeams = isFixedTeamDraft(draft);
  const teamOdd = fixedTeams && !smallGroupsBlock && (groups.length === 0
    ? draft.players.length >= 4 && draft.players.length % 2 === 1
    : groups.some((group) => {
        const count = draft.players.filter((player) => player.groupId === group.id).length;
        return count >= 4 && count % 2 === 1;
      }));

  const extraDays: TournamentDay[] = draft.scheduleDays ?? [];
  const scheduleDaysBad = hasInvalidScheduleDays(draft.eventDate, extraDays);

  function addTournamentDay() {
    if (1 + extraDays.length >= MAX_TOURNAMENT_DAYS) {
      return;
    }
    const prev = extraDays[extraDays.length - 1];
    const nextDate = nextCalendarDate(prev?.date || draft.eventDate);
    const nextDay: TournamentDay = {
      dayNumber: extraDays.length + 2,
      date: nextDate,
      startTime: prev?.startTime || draft.startTime || '09:00',
      endTime: prev?.endTime ?? draft.endTime ?? '',
    };
    props.onChange({ ...draft, scheduleDays: [...extraDays, nextDay] });
  }

  function updateTournamentDay(index: number, patch: Partial<Pick<TournamentDay, 'date' | 'startTime' | 'endTime'>>) {
    const updated = extraDays.map((day, idx) =>
      idx === index ? { ...day, ...patch, dayNumber: idx + 2 } : { ...day, dayNumber: idx + 2 },
    );
    props.onChange({ ...draft, scheduleDays: updated });
  }

  function removeTournamentDay(index: number) {
    const remaining = extraDays
      .filter((_, idx) => idx !== index)
      .map((day, idx) => ({ ...day, dayNumber: idx + 2 }));
    props.onChange({ ...draft, scheduleDays: remaining.length > 0 ? remaining : undefined });
  }

  // Required conditions in document order; the first one is scrolled into view and focused.
  function collectIssues(): SetupIssue[] {
    const issues: SetupIssue[] = [];
    if (scheduleDaysBad) {
      issues.push({ field: 'scheduleDays', message: copy.multiDayInvalid });
    }
    if (targetInvalid) {
      issues.push({ field: 'target', message: copy.targetRequired });
    }
    if (livestreamBadIndex >= 0) {
      issues.push({ field: 'livestream', message: copy.livestreamInvalid });
    }
    if (super8Bad) {
      issues.push({ field: 'players', message: copy.super8NeedEight });
    } else if (draft.players.length < 4) {
      issues.push({ field: 'players', message: copy.startNeedFour + draft.players.length + '.' });
    } else if (teamOdd) {
      issues.push({ field: 'players', message: copy.evenTeams });
    } else if (groups.length > 0) {
      for (const group of groups) {
        const members = draft.players.filter((player) => player.groupId === group.id);
        const check = validateGroupGenderMembers(group.genderCategory, members, fixedTeams);
        if (check.impossiblePairing) {
          const message =
            check.blockReason === 'wrong_gender'
              ? copy.groupGenderStartBlockedWrong.replace('{group}', groupDisplayName(group, copy))
              : check.blockReason === 'mixed_fixed_teams'
                ? copy.groupGenderStartBlockedMixedFixed.replace('{group}', groupDisplayName(group, copy))
                : copy.groupGenderStartBlockedMixedMin.replace('{group}', groupDisplayName(group, copy));
          issues.push({ field: 'players', message });
          break;
        }
      }
    }
    return issues;
  }
  const issues = collectIssues();
  const firstIssue = attempted ? issues[0] : undefined;
  const playersIssue = attempted ? issues.find((issue) => issue.field === 'players') : undefined;

  function fieldElement(field: SetupIssueField): HTMLElement | null {
    const root = rootRef.current;
    if (!root) {
      return null;
    }
    if (field === 'scheduleDays') {
      return root.querySelector<HTMLElement>('[data-multiday-editor="1"] input') ?? root.querySelector<HTMLElement>('[data-multiday-editor="1"]');
    }
    if (field === 'target') {
      return root.querySelector<HTMLElement>('[data-target-input="1"]');
    }
    if (field === 'livestream') {
      return root.querySelector<HTMLElement>('[data-livestream-input][aria-invalid="true"]');
    }
    const input = root.querySelector<HTMLInputElement>('[data-player-board="1"] input[data-player-name-input="1"]');
    if (input && !input.disabled) {
      return input;
    }
    return root.querySelector<HTMLElement>('[data-player-board="1"]');
  }

  /** Returns true when the draft can start; otherwise marks, scrolls to and focuses the first invalid field. */
  function validateBeforeStart(): boolean {
    const current = collectIssues();
    const first = current[0];
    if (!first) {
      setAttempted(false);
      return true;
    }
    setAttempted(true);
    revealSetupElement(fieldElement(first.field), { focus: true });
    return false;
  }

  useEffect(() => {
    if (overwriteOpen) {
      revealSetupElement(overwriteRef.current, { focus: true });
    }
  }, [overwriteOpen]);

  useEffect(() => {
    if (mergeOpen) {
      revealSetupElement(mergeRef.current, { focus: true });
    }
  }, [mergeOpen]);

  useEffect(() => {
    if (startBlock) {
      revealSetupElement(startBlockRef.current, { focus: true });
    }
  }, [startBlock]);

  return (
    <div ref={rootRef}>
      <section className="pp-card">
        <div className="pp-section-title">{copy.setupTitle}</div>
        <TemplateBar
          copy={copy}
          locale={locale}
          templates={templates}
          selectedId={selectedTemplate}
          onSelect={(id) => {
            const template = templates.find((item) => item.id === id);
            if (!template) {
              props.onSelectTemplate('');
              return;
            }
            props.onChange(applyTemplate(template, locale, draft));
            props.onSelectTemplate(id);
            props.onToast(copy.templateLoaded + templateDisplayName(template, locale) + copy.playersUnchanged);
          }}
          onSave={props.onSaveTemplate}
          onDelete={props.onDeleteTemplate}
        />

        <div className="pp-setup-grid">
          <div>
            <div className="pp-label">{copy.tournamentName}</div>
            <input className="pp-input" value={draft.title} maxLength={80} aria-label={copy.tournamentName} onChange={(event) => props.onChange({ ...draft, title: event.target.value })} />
          </div>
        </div>
        {extraDays.length > 0 ? (
          <div className="pp-multiday-day-head">
            <span className="pp-multiday-day-pill">{copy.multiDayDayLabel.replace('{n}', '1')}</span>
          </div>
        ) : null}
        <TournamentDayFields
          copy={copy}
          date={draft.eventDate}
          startTime={draft.startTime}
          endTime={draft.endTime}
          onChange={(change) =>
            props.onChange({
              ...draft,
              ...(change.date !== undefined ? { eventDate: change.date } : {}),
              ...(change.startTime !== undefined ? { startTime: change.startTime } : {}),
              ...(change.endTime !== undefined ? { endTime: change.endTime } : {}),
            })
          }
        />
        {extraDays.length > 0 ? (
          <div className="pp-multiday-list" data-multiday-editor="1">
            {extraDays.map((day, index) => {
              const dayNum = index + 2;
              const dayLabel = copy.multiDayDayLabel.replace('{n}', String(dayNum));
              return (
                <div key={`day-${dayNum}`} className="pp-multiday-row" data-multiday-row={dayNum}>
                  <div className="pp-multiday-day-head">
                    <span className="pp-multiday-day-pill">{dayLabel}</span>
                    <button
                      type="button"
                      className="pp-pill pp-multiday-remove"
                      data-remove-tournament-day={dayNum}
                      aria-label={`${copy.multiDayRemove} (${dayLabel})`}
                      onClick={() => removeTournamentDay(index)}
                    >
                      {'× ' + copy.multiDayRemove}
                    </button>
                  </div>
                  <TournamentDayFields
                    copy={copy}
                    date={day.date}
                    startTime={day.startTime}
                    endTime={day.endTime}
                    extraDay={{ number: dayNum, label: dayLabel }}
                    onChange={(change) => updateTournamentDay(index, change)}
                  />
                </div>
              );
            })}
          </div>
        ) : null}
        <div className="pp-multiday-actions">
          {1 + extraDays.length < MAX_TOURNAMENT_DAYS ? (
            <button
              type="button"
              className="pp-pill pp-multiday-add-btn"
              data-add-tournament-day="1"
              onClick={addTournamentDay}
            >
              {copy.multiDayAdd}
            </button>
          ) : null}
          {extraDays.length > 0 ? (
            <span className="pp-hint pp-multiday-summary" data-multiday-summary="1">
              {copy.multiDaySummary.replace('{days}', String(1 + extraDays.length))}
            </span>
          ) : null}
        </div>
        {attempted && scheduleDaysBad ? (
          <div className="pp-alert" data-multiday-invalid="1" style={{ marginBottom: 12 }}>
            {copy.multiDayInvalid}
          </div>
        ) : null}
        <div className="pp-hint" style={{ marginBottom: 20 }}>
          {copy.planned}
          {schedule}
        </div>

        <div style={{ marginBottom: 20 }}>
          <div className="pp-label">{copy.formatLabel}</div>
          <div className="pp-pills">
            <button type="button" className={draft.format === 'americano' ? 'pp-pill is-active' : 'pp-pill'} onClick={() => props.onChange({ ...draft, format: 'americano' })}>
              {copy.americanoFixed}
            </button>
            <button type="button" className={draft.format === 'mexicano' ? 'pp-pill is-active' : 'pp-pill'} onClick={() => props.onChange({ ...draft, format: 'mexicano' })}>
              {copy.mexicanoDynamic}
            </button>
          </div>
          {draft.format === 'mexicano' ? (
            <div data-algo-setup="1" style={{ marginTop: 12 }}>
              <div className="pp-label">{copy.mexicanoFormats}</div>
              <AlgoChips copy={copy} value={draft.mexicanoAlgo} onChange={(algo) => props.onChange(applyMexicanoAlgo(draft, algo))} onInfo={() => setAlgoInfo((open) => !open)} />
              {draft.mexicanoAlgo === 'super_mexicano' && draft.courts.length < 2 ? (
                <div className="pp-hint" data-super-mexicano-one-court-hint="1" style={{ marginTop: 6 }}>
                  {copy.superMexicanoOneCourtHint}
                </div>
              ) : null}
              {draft.mexicanoAlgo === 'team' &&
              (groups.length === 0
                ? draft.players.length % 2 === 1
                : groups.some((group) => draft.players.filter((player) => player.groupId === group.id).length % 2 === 1)) ? (
                <div className="pp-alert" data-mex-team-odd-warn="1" style={{ marginTop: 8 }}>
                  {groups.length === 0
                    ? `${copy.oddPlayers}${draft.players[draft.players.length - 1]?.name ?? ''}${copy.noPartner}`
                    : copy.evenTeams}
                </div>
              ) : null}
              {algoInfo ? <AlgoInfo copy={copy} current={draft.mexicanoAlgo} onClose={() => setAlgoInfo(false)} /> : null}
            </div>
          ) : (
            <div data-am-setup="1" style={{ marginTop: 12 }}>
              <div className="pp-label">{copy.americanoVariant}</div>
              <AmChips copy={copy} value={draft.americanoVariant} onChange={(variant) => props.onChange({ ...draft, americanoVariant: variant })} onInfo={() => setAmInfo((open) => !open)} />
              {draft.americanoVariant === 'team' ? (
                <div data-am-team-panel="1" style={{ marginTop: 8, padding: '8px 10px', borderRadius: 10, border: '1px solid rgba(247, 136, 18, 0.4)', display: 'grid', gap: 6 }}>
                  <div className="pp-inline">
                    <span className="pp-label" style={{ margin: 0 }}>
                      {copy.maxRounds}
                    </span>
                    <input className="pp-input" style={{ width: 68 }} type="number" min={1} max={30} value={draft.maxRounds} aria-label={copy.maxRounds} onChange={(event) => props.onChange({ ...draft, maxRounds: event.target.value })} />
                    {draft.maxRounds ? (
                      <button type="button" className="pp-pill" onClick={() => props.onChange({ ...draft, maxRounds: '' })}>
                        {copy.allRounds}
                      </button>
                    ) : null}
                  </div>
                  {teamMeta.teams >= 2 ? (
                    <div data-am-schedule-status="1" className="pp-hint" style={{ color: teamMeta.isPartial ? '#FF9B1A' : '#D8F028', fontWeight: 800 }}>
                      {teamMeta.isPartial
                        ? `${copy.partialPlan}${teamMeta.plannedRounds}${copy.ofWord}${teamMeta.fullRounds}`
                        : `${copy.fullRound}${teamMeta.fullRounds}`}
                    </div>
                  ) : null}
                  {teamMeta.oddExtra ? (
                    <div className="pp-alert" data-am-odd-warn="1">
                      {copy.oddPlayers}
                      {draft.players[draft.players.length - 1]?.name}
                      {copy.noPartner}
                    </div>
                  ) : null}
                  {groups.length === 0 && draft.players.length >= 2 ? (
                    <div data-am-teams-preview="1" className="pp-hint">
                      <strong style={{ color: '#fff' }}>{copy.fixedPairs}</strong>
                      {Array.from({ length: Math.floor(draft.players.length / 2) }, (_, index) => {
                        const a = draft.players[index * 2];
                        const b = draft.players[index * 2 + 1];
                        return a && b ? `T${index + 1}: ${a.name} / ${b.name}` : '';
                      })
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                  ) : null}
                </div>
              ) : null}
              {draft.americanoVariant === 'mixed' ? (
                <div data-am-mixed-panel="1" style={{ marginTop: 8, padding: '8px 10px', borderRadius: 10, border: '1px solid rgba(247, 136, 18, 0.4)' }}>
                  <div style={{ color: '#D8F028', fontWeight: 800, fontSize: 12 }}>
                    {copy.poolA}
                    {mixedA} · {copy.poolB}
                    {mixedB} · {copy.poolToggleHint}
                  </div>
                  {mixedA < 2 || mixedB < 2 ? <div className="pp-alert">{copy.mixedMin}</div> : null}
                  {mixedA >= 2 && mixedB >= 2 && mixedA !== mixedB ? <div className="pp-alert">{copy.mixedUneven}</div> : null}
                </div>
              ) : null}
              <div data-am-finals-panel="1" style={{ marginTop: 10, padding: '10px 12px', borderRadius: 10, border: '1px solid rgba(247, 136, 18, 0.4)', background: 'rgba(10, 31, 86, 0.45)', display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 8, minWidth: 0 }}>
                {groups.length > 0 ? (
                  <>
                    <div style={{ fontWeight: 800, fontSize: 13, color: '#FFFFFF' }}>{copy.finalsPerGroupTitle}</div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 8, minWidth: 0 }}>
                      {groups.map((group) => {
                        const groupPlayers = draft.players.filter((player) => player.groupId === group.id).length;
                        const groupTeams = Math.floor(groupPlayers / 2);
                        const enabled = group.finalsEnabled ?? draft.finalsEnabled;
                        const selectedMode = group.finalsMode ?? draft.finalsMode;
                        const effectiveGroupMode = effectiveFinalsMode(selectedMode, groupTeams);
                        return (
                          <div
                            key={group.id}
                            data-am-group-finals={group.id}
                            style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 6, minWidth: 0, padding: '8px 10px', borderRadius: 8, background: 'rgba(7, 25, 71, 0.65)', border: '1px solid rgba(255, 255, 255, 0.12)' }}
                          >
                            <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, minWidth: 0, cursor: 'pointer', fontWeight: 800, fontSize: 13, color: '#FFFFFF' }}>
                              <span style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: '1 1 auto' }}>
                                <input
                                  type="checkbox"
                                  data-am-finals-toggle={group.id}
                                  checked={enabled}
                                  style={{ flexShrink: 0 }}
                                  onChange={(event) => updateGroupFinals(group.id, { finalsEnabled: event.target.checked })}
                                />
                                <span style={{ minWidth: 0, overflowWrap: 'anywhere', wordBreak: 'break-word' }}>{groupDisplayName(group, copy)}</span>
                              </span>
                              <span className="pp-hint" style={{ fontSize: 11, flexShrink: 0 }}>
                                {groupTeams} {copy.team}
                              </span>
                            </label>
                            <select
                              className="pp-select"
                              data-am-finals-select={group.id}
                              aria-label={`${copy.finalsModeLabel} (${groupDisplayName(group, copy)})`}
                              value={selectedMode}
                              disabled={!enabled}
                              onChange={(event) => updateGroupFinals(group.id, { finalsMode: event.target.value as AmericanoFinalsMode })}
                              style={{ opacity: enabled ? 1 : 0.55 }}
                            >
                              {AMERICANO_FINALS_MODES.map((mode) => {
                                const needed = minTeamsForFinalsMode(mode);
                                const insufficient = groupPlayers > 0 && groupTeams < needed;
                                const label = finalsModeLabel(copy, mode);
                                return (
                                  <option key={mode} value={mode} disabled={insufficient}>
                                    {insufficient ? `${label} (${copy.finalsMinTeams.replace('{n}', String(needed))})` : label}
                                  </option>
                                );
                              })}
                            </select>
                            {enabled && groupPlayers >= 4 && groupTeams < minTeamsForFinalsMode(selectedMode) && effectiveGroupMode ? (
                              <div className="pp-alert" data-am-finals-fallback={group.id}>
                                {copy.finalsFallbackNote
                                  .replace('{teams}', String(groupTeams))
                                  .replace('{mode}', finalsModeLabel(copy, effectiveGroupMode))}
                              </div>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                    {anyGroupFinalsEnabled ? (
                      <div className="pp-hint" data-am-finals-seeding="1">
                        {draft.americanoVariant === 'team' ? copy.finalsSeedingTeam : copy.finalsSeedingIndividual}
                      </div>
                    ) : null}
                  </>
                ) : (
                  <>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontWeight: 800, fontSize: 13, color: '#FFFFFF' }}>
                      <input
                        type="checkbox"
                        data-am-finals-toggle="1"
                        checked={draft.finalsEnabled}
                        onChange={(event) => props.onChange({ ...draft, finalsEnabled: event.target.checked })}
                      />
                      <span>{copy.finalsToggleLabel}</span>
                    </label>
                    <select
                      className="pp-select"
                      data-am-finals-select="1"
                      aria-label={copy.finalsModeLabel}
                      value={draft.finalsMode}
                      disabled={!draft.finalsEnabled}
                      onChange={(event) => props.onChange({ ...draft, finalsMode: event.target.value as AmericanoFinalsMode })}
                      style={{ opacity: draft.finalsEnabled ? 1 : 0.55 }}
                    >
                      {AMERICANO_FINALS_MODES.map((mode) => {
                        const needed = minTeamsForFinalsMode(mode);
                        const insufficient = draft.players.length > 0 && openFinalsTeamCount < needed;
                        const label = finalsModeLabel(copy, mode);
                        return (
                          <option key={mode} value={mode} disabled={insufficient}>
                            {insufficient ? `${label} (${copy.finalsMinTeams.replace('{n}', String(needed))})` : label}
                          </option>
                        );
                      })}
                    </select>
                    {draft.finalsEnabled ? (
                      <>
                        <div className="pp-hint" data-am-finals-seeding="1">
                          {draft.americanoVariant === 'team' ? copy.finalsSeedingTeam : copy.finalsSeedingIndividual}
                        </div>
                        {draft.players.length >= 4 && openFinalsTeamCount < minTeamsForFinalsMode(draft.finalsMode) && effectiveOpenFinals ? (
                          <div className="pp-alert" data-am-finals-fallback="1">
                            {copy.finalsFallbackNote
                              .replace('{teams}', String(openFinalsTeamCount))
                              .replace('{mode}', finalsModeLabel(copy, effectiveOpenFinals))}
                          </div>
                        ) : null}
                      </>
                    ) : null}
                  </>
                )}
              </div>
              {amInfo ? <AmInfo copy={copy} current={draft.americanoVariant} onClose={() => setAmInfo(false)} /> : null}
            </div>
          )}
        </div>

        <div style={{ marginBottom: 20 }}>
          <div className="pp-label">{copy.scoreUnitLabel}</div>
          <div className="pp-pills" style={{ marginBottom: 8 }}>
            <button type="button" className={draft.scoreUnit === 'games' ? 'pp-pill is-active' : 'pp-pill'} onClick={() => switchScoreUnit('games')}>
              {copy.gamesDefault}
            </button>
            <button type="button" className={draft.scoreUnit === 'points' ? 'pp-pill is-active' : 'pp-pill'} onClick={() => switchScoreUnit('points')}>
              {copy.points}
            </button>
          </div>
          <div className="pp-pills">
            <button type="button" className={draft.scoreMode === 'total' ? 'pp-pill is-active' : 'pp-pill'} onClick={() => props.onChange({ ...draft, scoreMode: 'total' })}>
              {copy.totalMode}
            </button>
            <button type="button" className={draft.scoreMode === 'target' ? 'pp-pill is-active' : 'pp-pill'} onClick={() => props.onChange({ ...draft, scoreMode: 'target' })}>
              {copy.targetMode}
            </button>
            <input
              style={{ width: 84 }}
              type="number"
              min={MIN_TARGET}
              max={MAX_TARGET}
              required
              value={targetText}
              aria-label={copy.targetValue}
              aria-required="true"
              aria-invalid={targetInvalid}
              aria-describedby={targetInvalid ? 'pp-target-required' : undefined}
              className={targetInvalid ? 'pp-input is-invalid' : 'pp-input'}
              data-target-input="1"
              onChange={(event) => changeTargetText(event.target.value)}
            />
            <span style={{ fontSize: 13, fontWeight: 800, color: '#D8F028' }}>{targetLabel}</span>
          </div>
          {targetInvalid ? (
            <div id="pp-target-required" className="pp-alert" data-target-required="1" role="alert" style={{ marginTop: 8 }}>
              {copy.targetRequired}
            </div>
          ) : null}
          <div data-setup-score-note="1" className="pp-hint" style={{ marginTop: 10 }}>
            {draft.scoreMode === 'total'
              ? `${copy.scoreNoteTotal}${draft.targetValue} ${unit}${copy.scoreNoteTotalSuffix}`
              : `${copy.scoreNoteTarget}${draft.targetValue} ${unit}${copy.scoreNoteTargetSuffix}`}
          </div>
        </div>

        <GripoImportCard
          copy={copy}
          draft={draft}
          maxPlayersCap={super8On && groups.length < 2 ? 8 : maxLimit}
          onApply={props.onChange}
          onToast={props.onToast}
        />

        <div style={{ marginBottom: 20 }}>
          <div className="pp-label">{copy.groupsLabel}</div>
          <div style={{ display: 'grid', gap: 6, marginBottom: 8 }}>
            {draft.groups.map((group) => {
              const currentCategory: GroupGenderCategory = sanitizeGroupGenderCategory(group.genderCategory);
              return (
              <div key={group.id} className="pp-group-item">
                <div className="pp-group-row">
                <input
                  type="checkbox"
                  checked={group.active}
                  data-group-active-toggle={group.id}
                  aria-label={groupDisplayName(group, copy) + copy.groupActive}
                  onChange={(event) => {
                    if (!group.active) {
                      // Reactivating: keep the existing automatic distribution of unassigned players.
                      props.onChange(
                        assignDefaultGroups({
                          ...draft,
                          groups: draft.groups.map((item) => (item.id === group.id ? { ...item, active: true } : item)),
                        }),
                      );
                      return;
                    }
                    const members = draft.players.filter((player) => player.groupId === group.id).length;
                    if (members > 0) {
                      // Keep the group active until the organizer confirms the reassignment.
                      event.target.checked = true;
                      setDeactivatingGroupId(group.id);
                      return;
                    }
                    props.onChange(deactivateGroupWithReassignment(draft, group.id, {}));
                  }}
                />
                <input className="pp-input" value={group.name} aria-label={copy.groupName + group.name} maxLength={80} onChange={(event) => props.onChange(renameDraftGroup(draft, group.id, event.target.value))} />
                <GroupColorPicker
                  copy={copy}
                  groupId={group.id}
                  groupName={groupDisplayName(group, copy)}
                  color={setupGroupColors.get(group.id) ?? 'emerald'}
                  groups={draft.groups}
                  onSelect={(color) => props.onChange(setGroupColor(draft, group.id, color))}
                />
                <span className="pp-group-order">
                  <button
                    type="button"
                    className="pp-icon-btn pp-group-order-btn"
                    data-group-move-up={group.id}
                    disabled={draft.groups.indexOf(group) === 0}
                    aria-label={copy.moveGroupUp.replace('{name}', groupDisplayName(group, copy))}
                    onClick={() => props.onChange(reorderGroup(draft, group.id, -1))}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="pp-icon-btn pp-group-order-btn"
                    data-group-move-down={group.id}
                    disabled={draft.groups.indexOf(group) === draft.groups.length - 1}
                    aria-label={copy.moveGroupDown.replace('{name}', groupDisplayName(group, copy))}
                    onClick={() => props.onChange(reorderGroup(draft, group.id, 1))}
                  >
                    ↓
                  </button>
                </span>
                </div>
                {group.active && currentCategory !== 'all' ? (
                  <div className="pp-group-display-name" data-group-display-name={group.id}>
                    {groupDisplayName(group, copy)}
                  </div>
                ) : null}
                {group.active ? (
                  <>
                    <div
                      className="pp-group-gender-checkboxes"
                      role="group"
                      aria-label={`${group.name}: ${copy.groupGenderLabel}`}
                      aria-describedby={`pp-group-gender-help-${group.id}`}
                      data-group-gender-checkboxes={group.id}
                    >
                      {(['women', 'men'] as const).map((gender) => {
                        const women = currentCategory === 'women' || currentCategory === 'mixed';
                        const men = currentCategory === 'men' || currentCategory === 'mixed';
                        const checked = gender === 'women' ? women : men;
                        return (
                          <label
                            key={gender}
                            className={checked ? 'pp-gender-checkbox is-active' : 'pp-gender-checkbox'}
                            data-group-gender-option={`${group.id}:${gender}`}
                          >
                            <input
                              type="checkbox"
                              value={gender}
                              checked={checked}
                              data-group-gender-checkbox={`${group.id}:${gender}`}
                              onChange={(event) => {
                                const next = event.target.checked;
                                const category =
                                  gender === 'women'
                                    ? groupCategoryFromCheckboxes(next, men)
                                    : groupCategoryFromCheckboxes(women, next);
                                const changed = setGroupGenderCategory(draft, group.id, category);
                                props.onChange(
                                  changed.players.some((player) => player.groupId === null) ? assignDefaultGroups(changed) : changed,
                                );
                              }}
                            />
                            <span>{gender === 'women' ? copy.groupGenderWomen : copy.groupGenderMen}</span>
                          </label>
                        );
                      })}
                    </div>
                    <div
                      id={`pp-group-gender-help-${group.id}`}
                      className="pp-group-gender-explanation"
                      data-group-gender-explanation={group.id}
                    >
                      {copy.groupGenderExplanation}
                    </div>
                  </>
                ) : null}
              </div>
              );
            })}
          </div>
          <div className="pp-inline" style={{ marginBottom: 8 }}>
            <input className="pp-input" style={{ flex: 1 }} value={newGroup} placeholder={copy.newGroup} aria-label={copy.newGroupName} onChange={(event) => setNewGroup(event.target.value)} />
            <button
              type="button"
              className="pp-pill"
              style={{ border: '1.5px solid #D8F028', color: '#D8F028' }}
              onClick={() => {
                props.onChange(addGroupToDraft(draft, newGroup));
                setNewGroup('');
              }}
            >
              {copy.addGroup}
            </button>
          </div>
          <div className="pp-hint">{groups.length > 0 ? copy.groupedHint + groups.map((group) => groupDisplayName(group, copy)).join(', ') : copy.openGroupsHint}</div>
        </div>

        <div style={{ marginBottom: 20 }}>
          <div className="pp-label">{copy.courtsLabel}</div>
          <div className="pp-inline" style={{ marginBottom: 8 }}>
            <button type="button" className="pp-icon-btn" onClick={() => props.onChange(setCourtCount(draft, draft.courts.length - 1))}>
              −
            </button>
            <span style={{ fontWeight: 900, minWidth: 70, textAlign: 'center' }}>
              {draft.courts.length} {draft.courts.length === 1 ? copy.courtSingularLower : copy.courtPluralLower}
            </span>
            <button type="button" className="pp-icon-btn" disabled={draft.courts.length >= MAX_COURTS} onClick={() => props.onChange(setCourtCount(draft, draft.courts.length + 1))}>
              +
            </button>
            <span className="pp-hint">{copy.courtRange}</span>
          </div>
          <div style={{ display: 'grid', gap: 8 }}>
            {draft.courts.map((court, index) => {
              const invalid = court.livestreamUrl.trim().length > 0 && !validateLivestreamUrl(court.livestreamUrl).ok;
              return (
                <div key={court.number} className="pp-court-grid">
                  <input
                    className="pp-input"
                    value={court.name}
                    aria-label={copy.courtName + court.number}
                    onChange={(event) =>
                      props.onChange({
                        ...draft,
                        courts: draft.courts.map((item, itemIndex) => (itemIndex === index ? { ...item, name: event.target.value } : item)),
                      })
                    }
                  />
                  <div>
                    <input
                      className={invalid ? 'pp-input is-invalid' : 'pp-input'}
                      value={court.livestreamUrl}
                      data-livestream-input="1"
                      aria-invalid={invalid}
                      placeholder={copy.livestreamPlaceholder}
                      aria-label={copy.livestreamPlaceholder + ' ' + court.number}
                      onChange={(event) =>
                        props.onChange({
                          ...draft,
                          courts: draft.courts.map((item, itemIndex) => (itemIndex === index ? { ...item, livestreamUrl: event.target.value } : item)),
                        })
                      }
                    />
                    {invalid ? <div style={{ fontSize: 11, color: '#FDA4AF' }}>{copy.livestreamInvalid}</div> : null}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {prioRelevant ? (
          <div data-court-priorities="1" style={{ marginBottom: 14, border: '1.5px solid rgba(247, 136, 18, 0.4)', borderRadius: 12, padding: '8px 10px' }}>
            <button type="button" className="pp-section-toggle" data-prio-toggle="1" aria-expanded={prioOpen} onClick={() => setPrioOpen((open) => !open)}>
              <span style={{ color: '#FF9B1A', fontSize: 13 }}>{copy.courtPriorities}</span>
              <span style={{ color: '#D8F028' }}>{prioOpen ? '▲' : '▼'}</span>
            </button>
            {prioOpen ? (
              <div style={{ marginTop: 8, display: 'grid', gap: 8 }}>
                <div className="pp-hint">{copy.courtPriorityHint}</div>
                {groups.map((group) => {
                  const slots = draft.courts.length - 1;
                  const list = draft.courtPriorities[group.id] ?? [];
                  const chosen = list.filter((court) => court >= 1);
                  let auto: number | null = null;
                  for (let court = 1; court <= draft.courts.length; court += 1) {
                    if (!chosen.includes(court)) {
                      auto = court;
                      break;
                    }
                  }
                  return (
                    <div key={group.id} style={{ background: '#071947', borderRadius: 10, padding: '7px 8px' }}>
                      <div style={{ marginBottom: 6 }}><GroupBadge copy={copy} name={group.name} genderCategory={group.genderCategory} color={groupColorOf(draft.groups, group.id)} /></div>
                      <div className="pp-inline">
                        {Array.from({ length: slots }, (_, slot) => (
                          <label key={slot} className="pp-inline" style={{ fontSize: 12, fontWeight: 800 }}>
                            {`Prio ${slot + 1}`}
                            <select
                              className="pp-select"
                              style={{ width: 'auto' }}
                              data-prio-select={`${group.id}-${slot + 1}`}
                              value={list[slot] ?? 0}
                              aria-label={`${groupDisplayName(group, copy)} Prio ${slot + 1}`}
                              onChange={(event) => {
                                const value = Number(event.target.value);
                                const next = [...Array.from({ length: slots }, (_, index) => list[index] ?? 0)];
                                const old = next[slot] ?? 0;
                                if (value > 0) {
                                  const other = next.findIndex((court, index) => court === value && index !== slot);
                                  if (other !== -1) {
                                    next[other] = old;
                                  }
                                }
                                next[slot] = value;
                                props.onChange({ ...draft, courtPriorities: { ...draft.courtPriorities, [group.id]: next } });
                              }}
                            >
                              <option value={0}>{copy.prioNone}</option>
                              {draft.courts.map((court) => (
                                <option key={court.number} value={court.number}>
                                  {court.name}
                                </option>
                              ))}
                            </select>
                          </label>
                        ))}
                        <span className="pp-hint">
                          {`Prio ${draft.courts.length}: ${copy.prioAuto}`}
                          {chosen.length >= slots && auto !== null ? ` (${draft.courts.find((court) => court.number === auto)?.name ?? ''})` : ''}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : null}
          </div>
        ) : null}
      </section>

      {props.sponsorsSlot ?? null}

      <FlyerGeneratorCard
        copy={copy}
        locale={locale}
        draft={draft}
        tournamentShareUrl={props.tournamentShareUrl}
        tournamentShareBlockedReason={props.tournamentShareBlockedReason}
        onShareBlocked={props.onShareBlocked}
        sponsors={props.activeSponsors}
      />

      <section className="pp-card">
        <div style={{ marginBottom: 10 }}>
          <div style={{ fontSize: 16, fontWeight: 900, fontStyle: 'italic', color: '#FF9B1A' }}>
            {copy.participantsTitle} · {draft.courts.length} {draft.courts.length === 1 ? copy.courtWord : copy.courtsWord}
          </div>
          {groups.length > 0 ? <div className="pp-hint" style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{groups.map((group) => groupDisplayName(group, copy)).join(', ')}</div> : null}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8, maxWidth: 420, marginBottom: 12 }}>
          <div>
            <div className="pp-label">{copy.minPlayers}</div>
            <input className="pp-input" inputMode="numeric" value={draft.minPlayers} readOnly={super8On} aria-label={copy.minPlayers} placeholder="4" onChange={(event) => props.onChange({ ...draft, minPlayers: event.target.value.replace(/\D/g, '').slice(0, 2) })} />
          </div>
          <div>
            <div className="pp-label">{copy.maxPlayers}</div>
            <input className="pp-input" inputMode="numeric" value={draft.maxPlayers} readOnly={super8On} aria-label={copy.maxPlayers} placeholder="16" onChange={(event) => props.onChange({ ...draft, maxPlayers: event.target.value.replace(/\D/g, '').slice(0, 2) })} />
          </div>
        </div>
        <div className={counterWarn ? 'pp-counter is-warn' : 'pp-counter is-ok'} data-player-counter="1">
          <div style={{ fontSize: 15, fontWeight: 900, color: counterWarn ? '#FF9B1A' : '#D8F028' }}>
            {maxLimit === null
              ? `${draft.players.length}${copy.playersRegistered}${belowMin ? `${copy.stillNeed}${(minLimit ?? 0) - draft.players.length}${copy.untilMinimum}` : ''}`
              : `${draft.players.length}${copy.ofPlayers}${maxLimit}${copy.playersRegistered}${draft.players.length > maxLimit ? copy.maxExceededShort : maxReached ? copy.maxReached : ` · ${maxLimit - draft.players.length}${copy.freeSlots}`}${belowMin ? `${copy.stillNeed}${(minLimit ?? 0) - draft.players.length}${copy.untilMinimum}` : ''}`}
          </div>
          {maxLimit !== null || minLimit !== null ? (
            <div className="pp-progress">
              <span style={{ width: `${Math.min(100, Math.round((draft.players.length / Math.max(1, maxLimit ?? minLimit ?? 1)) * 100))}%`, background: counterWarn ? '#F78812' : '#D8F028' }} />
            </div>
          ) : null}
        </div>
        <PlayerBoard
          copy={copy}
          nameInputInvalid={playersIssue !== undefined}
          draft={draft}
          maxReached={maxReached}
          remainingSlots={
            super8On && groups.length < 2
              ? Math.max(0, 8 - draft.players.length)
              : maxLimit !== null
                ? Math.max(0, maxLimit - draft.players.length)
                : null
          }
          maxReachedMessage={super8On && groups.length < 2 ? copy.super8NeedEight : copy.maxReachedHint}
          onChange={props.onChange}
          onToast={props.onToast}
        />
        <TeamPairingTool copy={copy} draft={draft} onChange={props.onChange} />
        {playersIssue ? (
          <div className="pp-alert" data-players-required="1" role="alert">
            {playersIssue.message}
          </div>
        ) : null}
        {startBlock ? (
          <div className="pp-alert" data-start-block="1" role="alert" tabIndex={-1} ref={startBlockRef}>
            {startBlock}
          </div>
        ) : null}
        {mergeOpen ? (
          <div ref={mergeRef} tabIndex={-1} data-merge-anchor="1">
          <MergeDialog
            copy={copy}
            draft={draft}
            selected={props.mergeSel}
            mergeName={props.mergeName}
            onToggle={props.onMergeToggle}
            onToggleAll={props.onMergeAll}
            onName={props.onMergeName}
            onConfirm={() => {
              if (validateBeforeStart()) {
                props.onMergeConfirm();
              }
            }}
            onWithout={() => {
              if (validateBeforeStart()) {
                props.onMergeWithout();
              }
            }}
            onClose={props.onMergeClose}
          />
          </div>
        ) : null}
        {super8Bad ? (
          <div className="pp-alert" data-super8-warn="1">
            {copy.super8NeedEight}
          </div>
        ) : null}
        {props.showPrivateTestOption ? (
          <label className="pp-private-test-option" data-private-test-option="1">
            <input
              type="checkbox"
              data-private-test-toggle="1"
              checked={props.privateTest === true}
              onChange={(event) => props.onPrivateTest?.(event.target.checked)}
            />
            <span>{copy.privateTestOption}</span>
          </label>
        ) : null}
        {overwriteOpen ? (
          <section className="pp-overwrite-confirm" data-overwrite-confirm="1" role="alertdialog" aria-label={copy.overwriteWarning} tabIndex={-1} ref={overwriteRef}>
            <p>{copy.overwriteWarning}</p>
            <div className="pp-inline">
              <button
                type="button"
                className="pp-btn"
                data-overwrite-confirm-btn="1"
                onClick={() => {
                  if (validateBeforeStart()) {
                    props.onOverwriteConfirm?.();
                  }
                }}
              >
                {copy.confirmOverwrite}
              </button>
              <button type="button" className="pp-pill" data-overwrite-cancel-btn="1" onClick={() => props.onOverwriteCancel?.()}>
                {copy.cancelOverwrite}
              </button>
            </div>
          </section>
        ) : null}
        {firstIssue ? (
          <div className="pp-alert" data-setup-summary="1" role="alert">
            {copy.setupFixHint + firstIssue.message}
          </div>
        ) : null}
        <button
          type="button"
          className="pp-btn pp-btn-wide"
          data-prepare-btn="1"
          onClick={() => {
            if (validateBeforeStart()) {
              props.onPrepare();
            }
          }}
        >
          {copy.prepareTournament}
        </button>
      </section>

      {deactivatingGroupId !== null && draft.groups.some((group) => group.id === deactivatingGroupId && group.active) ? (
        <GroupDeactivateDialog
          copy={copy}
          groupName={groupDisplayNameById(draft.groups, deactivatingGroupId, copy) ?? ''}
          players={draft.players.filter((player) => player.groupId === deactivatingGroupId).map((player) => ({ id: player.id, name: player.name }))}
          targets={draft.groups
            .filter((group) => group.active && group.id !== deactivatingGroupId)
            .map((group) => ({ id: group.id, name: groupDisplayName(group, copy) }))}
          onCancel={cancelDeactivation}
          onConfirm={(assignments) => {
            props.onChange(deactivateGroupWithReassignment(draft, deactivatingGroupId, assignments));
            setDeactivatingGroupId(null);
          }}
        />
      ) : null}

      {props.coOrganizersSlot ?? null}
    </div>
  );
}
