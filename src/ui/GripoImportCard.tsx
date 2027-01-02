import { formatGroupName } from '../lib/groupDisplayName.ts';
import { inferGroupGenderCategoryFromName } from '../engine/gender.ts';
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import type { CopyBundle } from '../i18n.ts';
import { foldName } from '../lib/foldName.ts';
import {
  applyGripoImport,
  GRIPO_MAX_NAME_LENGTH,
  normalizeImportedName,
  parseRosterFile,
  parseTextRoster,
  previewGroupColors,
  type GripoImportErrorCode,
  type GripoImportMode,
  type ParsedRoster,
} from '../lib/gripoImport.ts';
import { validateScanFile } from '../lib/ocr/file.ts';
import { recognizePlayerListImage } from '../lib/ocr/recognize.ts';
import type { PlayerGender } from '../engine/types.ts';
import type { SetupDraft } from '../state/templates.ts';
import type { GroupColorId } from '../lib/groupColors.ts';
import { GroupColorDot } from './GroupBadge.tsx';

interface GripoImportCardProps {
  copy: CopyBundle;
  draft: SetupDraft;
  maxPlayersCap: number | null;
  onApply: (draft: SetupDraft) => void;
  onToast: (message: string) => void;
}

interface EditablePlayer {
  id: string;
  name: string;
  /** Unchecked players stay visible (dimmed) so a mistaken click can be undone. */
  checked: boolean;
}

interface EditableGroup {
  id: string;
  name: string;
  checked: boolean;
  players: EditablePlayer[];
}

interface EditablePreview {
  groups: EditableGroup[];
  ungrouped: EditablePlayer[];
  reserves: EditablePlayer[];
  playerGenders?: Record<string, PlayerGender>;
  duplicateCount: number;
  skippedLines: number;
  truncated: boolean;
}

type ImportView = 'idle' | 'paste' | 'ocr-reading' | 'preview';

let uidSeq = 0;
function nextUid(prefix: string): string {
  uidSeq += 1;
  return `${prefix}-${uidSeq}`;
}

function toEditablePreview(roster: ParsedRoster): EditablePreview {
  return {
    groups: roster.groups.map((g) => ({
      id: nextUid('gg'),
      name: g.name,
      checked: true,
      players: g.players.map((name) => ({ id: nextUid('gp'), name, checked: true })),
    })),
    ungrouped: roster.ungrouped.map((name) => ({ id: nextUid('gu'), name, checked: true })),
    reserves: roster.reserves.map((name) => ({ id: nextUid('gr'), name, checked: false })),
    ...(roster.playerGenders ? { playerGenders: roster.playerGenders } : {}),
    duplicateCount: roster.duplicateCount,
    skippedLines: roster.skippedLines,
    truncated: roster.truncated,
  };
}

function errorText(copy: CopyBundle, code: GripoImportErrorCode): string {
  switch (code) {
    case 'empty_input':
      return copy.gripoErrEmpty;
    case 'file_too_large':
      return copy.gripoErrTooLarge;
    case 'legacy_xls':
      return copy.gripoErrLegacyXls;
    case 'invalid_xlsx':
      return copy.gripoErrInvalidXlsx;
    case 'unsupported_file':
      return copy.gripoErrUnsupported;
    case 'no_players_found':
      return copy.gripoErrNoPlayers;
  }
}

export function GripoImportCard({ copy, draft, maxPlayersCap, onApply, onToast }: GripoImportCardProps) {
  const [view, setView] = useState<ImportView>('idle');
  const [pasteText, setPasteText] = useState('');
  const [ocrRawText, setOcrRawText] = useState<string | null>(null);
  const [editingOcr, setEditingOcr] = useState(false);
  const [preview, setPreview] = useState<EditablePreview | null>(null);
  const [mode, setMode] = useState<GripoImportMode>('merge');
  const [ungroupedTarget, setUngroupedTarget] = useState<string>('');
  const [playersOnly, setPlayersOnly] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const ocrInputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  function resetAll() {
    abortRef.current?.abort();
    abortRef.current = null;
    setView('idle');
    setPasteText('');
    setOcrRawText(null);
    setEditingOcr(false);
    setPreview(null);
    setMode('merge');
    setUngroupedTarget('');
    setPlayersOnly(false);
    setError(null);
  }

  function openPreview(roster: ParsedRoster, fromOcrText: string | null = null) {
    const editable = toEditablePreview(roster);
    setPreview(editable);
    setOcrRawText(fromOcrText);
    setEditingOcr(false);
    setPlayersOnly(false);
    setError(null);
    setUngroupedTarget(editable.groups[0]?.name ?? draft.groups.find((g) => g.active)?.name ?? '');
    setView('preview');
  }

  async function onSpreadsheetChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }
    setError(null);
    const result = await parseRosterFile(file);
    if (!result.ok) {
      setError(errorText(copy, result.code));
      return;
    }
    openPreview(result.roster);
  }

  async function onOcrFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }
    setError(null);
    const invalid = await validateScanFile(file);
    if (invalid === 'size') {
      setError(copy.scanFileSize);
      return;
    }
    if (invalid) {
      setError(copy.scanFileType);
      return;
    }
    const controller = new AbortController();
    abortRef.current = controller;
    setView('ocr-reading');
    try {
      const text = await recognizePlayerListImage(file, { signal: controller.signal });
      if (controller.signal.aborted) {
        return;
      }
      const parsed = parseTextRoster(text);
      if (!parsed.ok) {
        setOcrRawText(text);
        setPasteText(text);
        setError(errorText(copy, parsed.code));
        setView('paste');
        return;
      }
      openPreview(parsed.roster, text);
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') {
        return;
      }
      setError(copy.scanOcrFailed);
      setView('idle');
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
    }
  }

  function parsePasteInput() {
    setError(null);
    const result = parseTextRoster(pasteText);
    if (!result.ok) {
      setError(errorText(copy, result.code));
      return;
    }
    openPreview(result.roster, ocrRawText !== null ? pasteText : null);
  }

  function reparseOcrText() {
    if (ocrRawText === null) return;
    setError(null);
    const result = parseTextRoster(ocrRawText);
    if (!result.ok) {
      setError(errorText(copy, result.code));
      return;
    }
    openPreview(result.roster, ocrRawText);
  }

  const groupMeta = useMemo(() => {
    if (!preview) {
      return new Map<string, { color: GroupColorId; exists: boolean }>();
    }
    return previewGroupColors(
      draft.groups,
      preview.groups.map((g) => g.name),
      mode,
    );
  }, [draft.groups, preview, mode]);

  const existingPlayerKeys = useMemo(() => {
    if (mode === 'replace') {
      return new Set<string>();
    }
    return new Set(draft.players.map((p) => foldName(p.name)));
  }, [draft.players, mode]);

  const previewStats = useMemo(() => {
    if (!preview) {
      return { groups: 0, players: 0, newPlayers: 0, dupAgainstDraft: 0 };
    }
    const seen = new Set<string>(existingPlayerKeys);
    let players = 0;
    let newPlayers = 0;
    let dupAgainstDraft = 0;
    let nonEmptyGroups = 0;

    for (const group of preview.groups) {
      let groupValid = 0;
      if (!group.checked) continue;
      for (const p of group.players) {
        if (!p.checked) continue;
        const clean = normalizeImportedName(p.name);
        if (!clean) continue;
        players += 1;
        groupValid += 1;
        const key = foldName(clean);
        if (seen.has(key)) {
          dupAgainstDraft += 1;
        } else {
          seen.add(key);
          newPlayers += 1;
        }
      }
      if (!playersOnly && groupValid > 0 && normalizeImportedName(group.name)) {
        nonEmptyGroups += 1;
      }
    }

    for (const p of [...preview.ungrouped, ...preview.reserves]) {
      if (!p.checked) continue;
      const clean = normalizeImportedName(p.name);
      if (!clean) continue;
      players += 1;
      const key = foldName(clean);
      if (seen.has(key)) {
        dupAgainstDraft += 1;
      } else {
        seen.add(key);
        newPlayers += 1;
      }
    }

    return { groups: nonEmptyGroups, players, newPlayers, dupAgainstDraft };
  }, [preview, existingPlayerKeys, playersOnly]);

  const targetGroupChoices = useMemo(() => {
    if (!preview) return [];
    const map = new Map<string, string>();
    if (mode === 'merge') {
      for (const g of draft.groups) {
        if (g.active) {
          map.set(foldName(g.name), g.name);
        }
      }
    }
    for (const g of preview.groups) {
      const clean = normalizeImportedName(g.name);
      if (!playersOnly && g.checked && clean && g.players.some((p) => p.checked)) {
        const k = foldName(clean);
        if (!map.has(k)) {
          map.set(k, clean);
        }
      }
    }
    return [...map.values()];
  }, [draft.groups, preview, mode, playersOnly]);

  function importGroupDisplayName(name: string): string {
    const key = foldName(normalizeImportedName(name));
    const existing = mode === 'merge' ? draft.groups.find((group) => group.active && foldName(group.name) === key) : undefined;
    return formatGroupName(name, existing ? existing.genderCategory : inferGroupGenderCategoryFromName(name), copy);
  }

  function confirmApply() {
    if (!preview) return;
    const checkedGroups = preview.groups
      .filter((g) => g.checked)
      .map((g) => ({
        name: g.name,
        players: g.players.filter((p) => p.checked).map((p) => p.name),
      }))
      .filter((g) => g.players.length > 0);
    const checkedUngrouped = preview.ungrouped.filter((p) => p.checked).map((p) => p.name);
    const checkedReserves = preview.reserves.filter((p) => p.checked).map((p) => p.name);
    const plan = playersOnly
      ? {
          groups: [],
          ungrouped: [...checkedGroups.flatMap((g) => g.players), ...checkedUngrouped, ...checkedReserves],
          ...(preview.playerGenders ? { playerGenders: preview.playerGenders } : {}),
          ungroupedTargetGroupName: null,
        }
      : {
          groups: checkedGroups,
          ungrouped: [...checkedUngrouped, ...checkedReserves],
          ...(preview.playerGenders ? { playerGenders: preview.playerGenders } : {}),
          ungroupedTargetGroupName:
            targetGroupChoices.length > 0 ? ungroupedTarget || targetGroupChoices[0] || null : null,
        };
    const applied = applyGripoImport(draft, plan, mode, maxPlayersCap);
    onApply(applied.draft);
    onToast(
      copy.gripoImportedToast
        .replace('{players}', String(applied.playersAdded))
        .replace('{groups}', String(applied.groupsCreated)),
    );
    resetAll();
  }

  function updateGroupName(groupId: string, value: string) {
    setPreview((curr) =>
      curr
        ? {
            ...curr,
            groups: curr.groups.map((g) => (g.id === groupId ? { ...g, name: value } : g)),
          }
        : curr,
    );
  }

  function toggleGroup(groupId: string, checked: boolean) {
    setPreview((curr) =>
      curr
        ? {
            ...curr,
            groups: curr.groups.map((g) => (g.id === groupId ? { ...g, checked } : g)),
          }
        : curr,
    );
  }

  function updateGroupPlayer(groupId: string, playerId: string, value: string) {
    setPreview((curr) =>
      curr
        ? {
            ...curr,
            groups: curr.groups.map((g) =>
              g.id === groupId
                ? { ...g, players: g.players.map((p) => (p.id === playerId ? { ...p, name: value } : p)) }
                : g,
            ),
          }
        : curr,
    );
  }

  function toggleGroupPlayer(groupId: string, playerId: string, checked: boolean) {
    setPreview((curr) =>
      curr
        ? {
            ...curr,
            groups: curr.groups.map((g) =>
              g.id === groupId
                ? { ...g, players: g.players.map((p) => (p.id === playerId ? { ...p, checked } : p)) }
                : g,
            ),
          }
        : curr,
    );
  }

  function updateUngroupedPlayer(playerId: string, value: string) {
    setPreview((curr) =>
      curr
        ? {
            ...curr,
            ungrouped: curr.ungrouped.map((p) => (p.id === playerId ? { ...p, name: value } : p)),
          }
        : curr,
    );
  }

  function toggleUngroupedPlayer(playerId: string, checked: boolean) {
    setPreview((curr) =>
      curr
        ? {
            ...curr,
            ungrouped: curr.ungrouped.map((p) => (p.id === playerId ? { ...p, checked } : p)),
          }
        : curr,
    );
  }

  function updateReservePlayer(playerId: string, value: string) {
    setPreview((curr) =>
      curr
        ? {
            ...curr,
            reserves: curr.reserves.map((p) => (p.id === playerId ? { ...p, name: value } : p)),
          }
        : curr,
    );
  }

  function toggleReservePlayer(playerId: string, checked: boolean) {
    setPreview((curr) =>
      curr
        ? {
            ...curr,
            reserves: curr.reserves.map((p) => (p.id === playerId ? { ...p, checked } : p)),
          }
        : curr,
    );
  }

  return (
    <div className="pp-gripo-card" data-gripo-import="1">
      <div className="pp-gripo-head">
        <div className="pp-gripo-title">{copy.gripoImportTitle}</div>
        <div className="pp-hint">{copy.gripoImportHint}</div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        data-gripo-file-input="1"
        accept=".csv,.tsv,.txt,.xlsx,.xls,text/csv,text/tab-separated-values,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
        style={{ display: 'none' }}
        onChange={(event) => {
          void onSpreadsheetChange(event);
        }}
      />
      <input
        ref={ocrInputRef}
        type="file"
        data-gripo-ocr-input="1"
        accept="image/*"
        style={{ display: 'none' }}
        onChange={(event) => {
          void onOcrFileChange(event);
        }}
      />

      <div className="pp-gripo-actions">
        <button
          type="button"
          className="pp-pill pp-gripo-action-btn"
          data-gripo-file-btn="1"
          disabled={view === 'ocr-reading'}
          onClick={() => {
            setError(null);
            fileInputRef.current?.click();
          }}
        >
          {'📄 ' + copy.gripoFileBtn}
        </button>
        <button
          type="button"
          className={view === 'paste' ? 'pp-pill pp-gripo-action-btn is-active' : 'pp-pill pp-gripo-action-btn'}
          data-gripo-paste-btn="1"
          disabled={view === 'ocr-reading'}
          onClick={() => {
            setError(null);
            setView((curr) => (curr === 'paste' ? 'idle' : 'paste'));
          }}
        >
          {'📋 ' + copy.gripoPasteBtn}
        </button>
        <button
          type="button"
          className="pp-pill pp-gripo-action-btn"
          data-gripo-ocr-btn="1"
          disabled={view === 'ocr-reading'}
          onClick={() => {
            setError(null);
            ocrInputRef.current?.click();
          }}
        >
          {'📷 ' + copy.gripoOcrBtn}
        </button>
      </div>

      {error ? (
        <div className="pp-alert" role="alert" data-gripo-error="1" style={{ marginTop: 10 }}>
          {error}
        </div>
      ) : null}

      {view === 'ocr-reading' ? (
        <div className="pp-gripo-reading" data-gripo-reading="1">
          <span>{copy.gripoOcrReading}</span>
          <button type="button" className="pp-pill" onClick={resetAll}>
            {copy.cancel}
          </button>
        </div>
      ) : null}

      {view === 'paste' ? (
        <div className="pp-gripo-paste" data-gripo-paste-panel="1">
          <textarea
            className="pp-input pp-gripo-textarea"
            rows={6}
            value={pasteText}
            aria-label={copy.gripoPasteBtn}
            placeholder={copy.gripoPastePlaceholder}
            onChange={(event) => setPasteText(event.target.value)}
          />
          <div className="pp-gripo-footer">
            <button type="button" className="pp-btn" data-gripo-parse-btn="1" onClick={parsePasteInput}>
              {copy.gripoParseBtn}
            </button>
            <button type="button" className="pp-pill" onClick={resetAll}>
              {copy.cancel}
            </button>
          </div>
        </div>
      ) : null}

      {view === 'preview' && preview ? (
        <div className="pp-gripo-preview" data-gripo-preview="1">
          <div className="pp-gripo-preview-head">
            <div className="pp-gripo-preview-title">{copy.gripoPreviewTitle}</div>
            {ocrRawText !== null ? (
              <button
                type="button"
                className="pp-pill"
                data-gripo-edit-ocr-btn="1"
                onClick={() => setEditingOcr((open) => !open)}
              >
                {copy.gripoEditOcrText}
              </button>
            ) : null}
          </div>

          {editingOcr && ocrRawText !== null ? (
            <div className="pp-gripo-paste" style={{ marginBottom: 10 }}>
              <textarea
                className="pp-input pp-gripo-textarea"
                rows={5}
                value={ocrRawText}
                aria-label={copy.gripoEditOcrText}
                onChange={(event) => setOcrRawText(event.target.value)}
              />
              <div className="pp-gripo-footer">
                <button type="button" className="pp-btn" onClick={reparseOcrText}>
                  {copy.gripoReparseBtn}
                </button>
              </div>
            </div>
          ) : null}

          <div className="pp-gripo-summary" data-gripo-summary="1">
            {previewStats.groups > 0 ? (
              <span className="pp-gripo-chip">{copy.gripoSummaryGroups.replace('{n}', String(previewStats.groups))}</span>
            ) : null}
            <span className="pp-gripo-chip is-accent">
              {copy.gripoSummaryPlayers.replace('{n}', String(previewStats.newPlayers))}
            </span>
            {preview.duplicateCount + previewStats.dupAgainstDraft > 0 ? (
              <span className="pp-gripo-chip">
                {copy.gripoSummaryDups.replace('{n}', String(preview.duplicateCount + previewStats.dupAgainstDraft))}
              </span>
            ) : null}
            {preview.skippedLines > 0 ? (
              <span className="pp-gripo-chip">
                {copy.gripoSummarySkipped.replace('{n}', String(preview.skippedLines))}
              </span>
            ) : null}
          </div>

          {preview.truncated ? (
            <div className="pp-hint" style={{ marginBottom: 8 }}>
              {copy.gripoTruncatedNote}
            </div>
          ) : null}

          <div className="pp-pills" style={{ marginBottom: 10 }} role="group" aria-label={copy.gripoPreviewTitle}>
            <button
              type="button"
              data-gripo-mode="merge"
              className={mode === 'merge' ? 'pp-pill is-active' : 'pp-pill'}
              onClick={() => setMode('merge')}
            >
              {copy.gripoModeMerge}
            </button>
            <button
              type="button"
              data-gripo-mode="replace"
              className={mode === 'replace' ? 'pp-pill is-active' : 'pp-pill'}
              onClick={() => setMode('replace')}
            >
              {copy.gripoModeReplace}
            </button>
          </div>

          {preview.groups.length > 0 ? (
            <label className="pp-gripo-players-only" data-gripo-players-only="1">
              <input
                type="checkbox"
                className="pp-gripo-check"
                checked={playersOnly}
                onChange={(event) => setPlayersOnly(event.target.checked)}
              />
              <span>{copy.gripoPlayersOnly}</span>
            </label>
          ) : null}

          <div className="pp-gripo-groups">
            {preview.groups.map((group) => {
              const key = foldName(normalizeImportedName(group.name));
              const meta = groupMeta.get(key);
              return (
                <div
                  key={group.id}
                  className={group.checked ? 'pp-gripo-group-box' : 'pp-gripo-group-box is-excluded'}
                  data-gripo-preview-group="1"
                >
                  <div className="pp-gripo-group-row">
                    <input
                      type="checkbox"
                      className="pp-gripo-check"
                      data-gripo-group-check="1"
                      checked={group.checked}
                      aria-label={copy.gripoIncludeGroup.replace('{name}', group.name)}
                      onChange={(event) => toggleGroup(group.id, event.target.checked)}
                    />
                    {meta && !playersOnly ? <GroupColorDot color={meta.color} /> : null}
                    <input
                      className="pp-input pp-gripo-group-input"
                      value={group.name}
                      maxLength={GRIPO_MAX_NAME_LENGTH}
                      aria-label={copy.groupName + group.name}
                      onChange={(event) => updateGroupName(group.id, event.target.value)}
                    />
                    {playersOnly ? null : (
                      <span className={meta?.exists ? 'pp-gripo-tag' : 'pp-gripo-tag is-new'}>
                        {meta?.exists ? copy.gripoGroupExisting : copy.gripoGroupNew}
                      </span>
                    )}
                  </div>
                  <div className="pp-gripo-players">
                    {group.players.map((player) => {
                      const included = group.checked && player.checked;
                      return (
                        <div
                          key={player.id}
                          className={included ? 'pp-gripo-player-row' : 'pp-gripo-player-row is-excluded'}
                        >
                          <input
                            type="checkbox"
                            className="pp-gripo-check"
                            data-gripo-player-check="1"
                            checked={included}
                            disabled={!group.checked}
                            aria-label={copy.gripoIncludePlayer.replace('{name}', player.name)}
                            onChange={(event) => toggleGroupPlayer(group.id, player.id, event.target.checked)}
                          />
                          <input
                            className="pp-input pp-gripo-player-input"
                            value={player.name}
                            maxLength={GRIPO_MAX_NAME_LENGTH}
                            aria-label={copy.playerName}
                            onChange={(event) => updateGroupPlayer(group.id, player.id, event.target.value)}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            {preview.ungrouped.length > 0 ? (
              <div className="pp-gripo-group-box" data-gripo-preview-ungrouped="1">
                <div className="pp-gripo-group-row">
                  <span className="pp-gripo-ungrouped-label">{copy.gripoUngroupedLabel}</span>
                </div>
                {!playersOnly && targetGroupChoices.length > 0 ? (
                  <label className="pp-gripo-target-select">
                    <span className="pp-hint">{copy.gripoUngroupedTarget}</span>
                    <select
                      className="pp-input"
                      value={ungroupedTarget || targetGroupChoices[0] || ''}
                      aria-label={copy.gripoUngroupedTarget}
                      onChange={(event) => setUngroupedTarget(event.target.value)}
                    >
                      {targetGroupChoices.map((gName) => (
                        <option key={gName} value={gName}>
                          {importGroupDisplayName(gName)}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : null}
                <div className="pp-gripo-players">
                  {preview.ungrouped.map((player) => (
                    <div
                      key={player.id}
                      className={player.checked ? 'pp-gripo-player-row' : 'pp-gripo-player-row is-excluded'}
                    >
                      <input
                        type="checkbox"
                        className="pp-gripo-check"
                        data-gripo-player-check="1"
                        checked={player.checked}
                        aria-label={copy.gripoIncludePlayer.replace('{name}', player.name)}
                        onChange={(event) => toggleUngroupedPlayer(player.id, event.target.checked)}
                      />
                      <input
                        className="pp-input pp-gripo-player-input"
                        value={player.name}
                        maxLength={GRIPO_MAX_NAME_LENGTH}
                        aria-label={copy.playerName}
                        onChange={(event) => updateUngroupedPlayer(player.id, event.target.value)}
                      />
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {preview.reserves.length > 0 ? (
              <div className="pp-gripo-group-box pp-gripo-reserves-box" data-gripo-preview-reserves="1">
                <div className="pp-gripo-reserves-head">
                  <span className="pp-gripo-ungrouped-label">{copy.gripoReservesLabel}</span>
                  <span className="pp-hint">{copy.gripoReservesHint}</span>
                </div>
                {!playersOnly &&
                preview.ungrouped.length === 0 &&
                targetGroupChoices.length > 0 &&
                preview.reserves.some((p) => p.checked) ? (
                  <label className="pp-gripo-target-select">
                    <span className="pp-hint">{copy.gripoUngroupedTarget}</span>
                    <select
                      className="pp-input"
                      value={ungroupedTarget || targetGroupChoices[0] || ''}
                      aria-label={copy.gripoUngroupedTarget}
                      onChange={(event) => setUngroupedTarget(event.target.value)}
                    >
                      {targetGroupChoices.map((gName) => (
                        <option key={gName} value={gName}>
                          {importGroupDisplayName(gName)}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : null}
                <div className="pp-gripo-players">
                  {preview.reserves.map((player) => (
                    <div
                      key={player.id}
                      className={player.checked ? 'pp-gripo-player-row' : 'pp-gripo-player-row is-excluded'}
                    >
                      <input
                        type="checkbox"
                        className="pp-gripo-check"
                        data-gripo-reserve-check="1"
                        checked={player.checked}
                        aria-label={copy.gripoIncludePlayer.replace('{name}', player.name)}
                        onChange={(event) => toggleReservePlayer(player.id, event.target.checked)}
                      />
                      <input
                        className="pp-input pp-gripo-player-input"
                        value={player.name}
                        maxLength={GRIPO_MAX_NAME_LENGTH}
                        aria-label={copy.playerName}
                        onChange={(event) => updateReservePlayer(player.id, event.target.value)}
                      />
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>

          <div className="pp-gripo-footer">
            <button
              type="button"
              className="pp-btn"
              data-gripo-apply-btn="1"
              disabled={previewStats.newPlayers === 0}
              onClick={confirmApply}
            >
              {copy.gripoApplyBtn.replace('{n}', String(previewStats.newPlayers))}
            </button>
            <button type="button" className="pp-pill" data-gripo-cancel-btn="1" onClick={resetAll}>
              {copy.cancel}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
