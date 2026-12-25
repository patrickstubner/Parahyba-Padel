import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import type { CopyBundle } from '../i18n.ts';
import { validateScanFile } from '../lib/ocr/file.ts';
import { classifyScanLine, parseOcrText, scanRowStatus, selectedScanNames, type ScanCandidate } from '../lib/ocr/parse.ts';
import { recognizePlayerListImage } from '../lib/ocr/recognize.ts';

export interface ScanGroupOption {
  id: string;
  name: string;
}

export interface ScanImportItem {
  name: string;
  groupId: string | null;
}

interface ScanPanelProps {
  copy: CopyBundle;
  late?: boolean;
  existingNames: string[];
  groups: ScanGroupOption[];
  remainingSlots: number | null;
  maxReachedMessage?: string;
  onImport: (items: ScanImportItem[]) => { added: number; skipped: number };
  onClose: () => void;
  onToast: (message: string) => void;
}

type ScanPhase = 'choose' | 'reading' | 'review';

export function ScanPanel(props: ScanPanelProps) {
  const { copy, late, existingNames, groups, remainingSlots } = props;
  const [phase, setPhase] = useState<ScanPhase>('choose');
  const [rows, setRows] = useState<ScanCandidate[]>([]);
  const [fileName, setFileName] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');
  const [uploaded, setUploaded] = useState(false);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [error, setError] = useState('');
  const previewRef = useRef('');
  const abortRef = useRef<AbortController | null>(null);
  const defaultGroupId = groups[0]?.id ?? null;

  function revokePreview() {
    if (previewRef.current) {
      URL.revokeObjectURL(previewRef.current);
      previewRef.current = '';
    }
    setPreviewUrl('');
  }

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (previewRef.current) {
        URL.revokeObjectURL(previewRef.current);
        previewRef.current = '';
      }
    };
  }, []);

  function resetToChoose() {
    abortRef.current?.abort();
    abortRef.current = null;
    setPhase('choose');
    setRows([]);
    setFileName('');
    setUploaded(false);
    setError('');
    revokePreview();
  }

  function showReview(text: string, nextFileName: string, fromUpload: boolean) {
    const parsed = parseOcrText(text, existingNames, defaultGroupId);
    setRows(parsed);
    setFileName(nextFileName);
    setUploaded(fromUpload);
    setPhase('review');
    if (parsed.length === 0) {
      setError(copy.scanEmpty);
      setPasteOpen(true);
    } else {
      setError('');
    }
  }

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }
    const invalid = await validateScanFile(file);
    if (invalid === 'size') {
      setError(copy.scanFileSize);
      return;
    }
    if (invalid) {
      setError(copy.scanFileType);
      return;
    }
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    revokePreview();
    const objectUrl = URL.createObjectURL(file);
    previewRef.current = objectUrl;
    setPreviewUrl(objectUrl);
    setUploaded(true);
    setFileName(file.name || copy.scanChosenImage);
    setError('');
    setPhase('reading');
    try {
      const text = await recognizePlayerListImage(file, { signal: controller.signal });
      if (controller.signal.aborted) {
        return;
      }
      showReview(text, file.name || copy.scanChosenImage, true);
    } catch (caught) {
      if (controller.signal.aborted || (caught instanceof DOMException && caught.name === 'AbortError')) {
        return;
      }
      setPhase('choose');
      setPasteOpen(true);
      setError(copy.scanOcrFailed);
    }
  }

  function handlePaste() {
    const text = pasteText.trim();
    if (!text) {
      setError(copy.scanEmpty);
      return;
    }
    showReview(text, copy.scanPastedList, false);
  }

  function updateRow(id: string, patch: Partial<ScanCandidate>) {
    setRows((current) => current.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  }

  function selectAll(checked: boolean) {
    setRows((current) =>
      current.map((row) => ({
        ...row,
        checked: checked ? classifyScanLine(row.name, existingNames) === 'ok' : false,
      })),
    );
  }

  function applySelection() {
    const selected = selectedScanNames(rows, existingNames);
    if (selected.length === 0) {
      props.onToast(copy.scanNone);
      return;
    }
    let items = selected;
    let skipped = 0;
    if (remainingSlots !== null && items.length > remainingSlots) {
      skipped = items.length - remainingSlots;
      items = items.slice(0, Math.max(0, remainingSlots));
      if (items.length === 0) {
        props.onToast(props.maxReachedMessage || copy.scanNone);
        return;
      }
    }
    const result = props.onImport(items);
    const added = result.added;
    if (added === 0) {
      props.onToast(copy.scanNone);
      return;
    }
    const skippedTotal = skipped + result.skipped;
    props.onToast(
      added +
        (added === 1 ? copy.scanAddedOne : copy.scanAddedMany) +
        (late ? copy.scanLateNote : '.') +
        (skippedTotal > 0 ? ' ' + skippedTotal + copy.scanSkipped : ''),
    );
    props.onClose();
  }

  const selectedCount = rows.filter((row) => row.checked && scanRowStatus(row, rows, existingNames) === 'ok').length;

  return (
    <div
      role="dialog"
      aria-label={copy.scanDialog}
      data-scan-panel="1"
      style={{
        background: '#051338',
        border: '1.5px solid #D8F028',
        borderRadius: 14,
        padding: '12px 14px',
        marginBottom: 12,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8 }}>
        <div style={{ fontSize: 14, fontWeight: 900, color: '#D8F028' }}>
          {'📷 ' + copy.scanTitle + (late ? copy.scanLateSuffix : '')}
        </div>
        <button type="button" className="pp-pill" onClick={props.onClose} aria-label={copy.close} style={{ padding: '3px 10px' }}>
          ✕
        </button>
      </div>

      {phase === 'choose' ? (
        <div>
          <div style={{ fontSize: 12, color: '#C9D8F5', marginBottom: 10, lineHeight: 1.45 }}>{copy.scanHint}</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <label className="pp-btn" style={{ display: 'inline-flex', alignItems: 'center', cursor: 'pointer' }}>
              {copy.scanChoose}
              <input type="file" accept="image/*" onChange={(event) => void handleFile(event)} style={{ display: 'none' }} />
            </label>
            <button type="button" className="pp-pill" onClick={() => setPasteOpen((open) => !open)}>
              {copy.scanPaste}
            </button>
          </div>
        </div>
      ) : null}

      {(phase === 'reading' || phase === 'review') && uploaded ? (
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 10, background: '#0A1F56', borderRadius: 10, padding: 8 }}>
          {previewUrl ? (
            <img
              src={previewUrl}
              alt={copy.scanPreviewAlt}
              style={{ width: 64, height: 64, objectFit: 'cover', borderRadius: 8, border: '1px solid rgba(216, 240, 40, 0.6)', flexShrink: 0 }}
            />
          ) : (
            <span style={{ fontSize: 28 }}>{'🖼'}</span>
          )}
          <div style={{ fontSize: 12, color: '#C9D8F5', lineHeight: 1.4 }}>
            <div style={{ fontWeight: 800, color: '#FFFFFF', wordBreak: 'break-all' }}>{fileName}</div>
            {copy.scanPreviewCaption}
          </div>
        </div>
      ) : null}

      {phase === 'reading' ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 0', fontSize: 13, fontWeight: 700 }}>
          <span style={{ width: 14, height: 14, borderRadius: 999, background: '#D8F028', display: 'inline-block' }} />
          {copy.scanReading} <span style={{ color: '#C9D8F5', fontWeight: 500 }}>{fileName}</span>
        </div>
      ) : null}

      {error ? (
        <div className="pp-alert" role="alert" style={{ marginTop: 10 }}>
          {error}
        </div>
      ) : null}

      {pasteOpen && phase !== 'reading' ? (
        <div style={{ marginTop: 10 }}>
          <div className="pp-hint" style={{ marginBottom: 6 }}>
            {copy.scanPasteHint}
          </div>
          <textarea
            className="pp-input"
            value={pasteText}
            aria-label={copy.scanPaste}
            rows={5}
            onChange={(event) => setPasteText(event.target.value)}
            style={{ width: '100%', resize: 'vertical', minHeight: 96 }}
          />
          <button type="button" className="pp-btn" style={{ marginTop: 8 }} onClick={handlePaste}>
            {copy.scanPasteApply}
          </button>
        </div>
      ) : null}

      {phase === 'review' ? (
        <div>
          <div style={{ fontSize: 12, color: '#C9D8F5', marginBottom: 8, lineHeight: 1.45 }}>
            {copy.scanFoundPrefix + rows.length + copy.scanFoundSuffix}
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
            <button type="button" className="pp-pill" onClick={() => selectAll(true)}>
              {copy.scanSelectAll}
            </button>
            <button type="button" className="pp-pill" onClick={() => selectAll(false)}>
              {copy.scanDeselectAll}
            </button>
            <button type="button" className="pp-pill" onClick={() => setPasteOpen((open) => !open)}>
              {copy.scanPaste}
            </button>
          </div>
          <div style={{ display: 'grid', gap: 6, marginBottom: 10 }}>
            {rows.map((row) => {
              const status = scanRowStatus(row, rows, existingNames);
              return (
                <div
                  key={row.id}
                  data-scan-row={status}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    flexWrap: 'wrap',
                    background: status === 'ok' ? '#0A1F56' : 'rgba(10, 31, 86, 0.45)',
                    border: status === 'ok' ? '1px solid rgba(247, 136, 18, 0.45)' : '1px dashed rgba(201, 216, 245, 0.35)',
                    borderRadius: 10,
                    padding: '6px 9px',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={row.checked}
                    onChange={() => updateRow(row.id, { checked: !row.checked })}
                    aria-label={row.name}
                    style={{ width: 18, height: 18, accentColor: '#D8F028' }}
                  />
                  <input
                    type="text"
                    value={row.name}
                    maxLength={80}
                    onChange={(event: ChangeEvent<HTMLInputElement>) => updateRow(row.id, { name: event.target.value })}
                    aria-label={copy.scanRecognizedName}
                    style={{
                      flex: 1,
                      minWidth: 130,
                      padding: '6px 9px',
                      borderRadius: 8,
                      border: '1px solid rgba(247, 136, 18, 0.5)',
                      background: '#071947',
                      color: status === 'ok' ? '#FFFFFF' : '#C9D8F5',
                      fontSize: 13,
                      fontWeight: 700,
                    }}
                  />
                  {status !== 'ok' ? (
                    <span style={{ fontSize: 11, fontWeight: 800, color: status === 'dup' ? '#FF9B1A' : '#FDA4AF', whiteSpace: 'nowrap' }}>
                      {status === 'dup' ? copy.scanDup : copy.scanNoise}
                    </span>
                  ) : null}
                  {groups.length > 0 && status === 'ok' ? (
                    <select
                      value={groups.some((group) => group.id === row.groupId) ? (row.groupId ?? groups[0]?.id) : groups[0]?.id}
                      onChange={(event: ChangeEvent<HTMLSelectElement>) => updateRow(row.id, { groupId: event.target.value })}
                      aria-label={row.name + copy.scanGroup}
                      style={{
                        background: '#071947',
                        color: '#D8F028',
                        border: '1px solid rgba(216, 240, 40, 0.6)',
                        borderRadius: 8,
                        fontSize: 11,
                        fontWeight: 700,
                        padding: '4px 5px',
                      }}
                    >
                      {groups.map((group) => (
                        <option key={group.id} value={group.id}>
                          {group.name}
                        </option>
                      ))}
                    </select>
                  ) : null}
                </div>
              );
            })}
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <button type="button" className="pp-btn" onClick={applySelection}>
              {copy.scanApply} ({selectedCount})
            </button>
            <button type="button" className="pp-pill" onClick={resetToChoose}>
              {copy.scanOther}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
