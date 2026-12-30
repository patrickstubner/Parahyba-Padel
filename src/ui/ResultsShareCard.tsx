import { useEffect, useMemo, useRef, useState } from 'react';
import type { CopyBundle, Locale } from '../i18n.ts';
import { spectatorPath } from '../lib/appRoute.ts';
import {
  DEFAULT_FLYER_TEMPLATE,
  FLYER_TEMPLATE_IDS,
  loadSavedFlyerTemplate,
  saveFlyerTemplate,
  type FlyerTemplateId,
} from '../lib/flyerGenerator.ts';
import {
  buildResultsGraphicContent,
  renderResultsGraphicPng,
  resultsFileName,
} from '../lib/resultsGraphic.ts';
import type { StoredTournament } from '../state/storage.ts';

interface ResultsShareCardProps {
  copy: CopyBundle;
  locale: Locale;
  tournament: StoredTournament;
  /** True on public spectator routes (never writes localStorage). */
  readOnly: boolean;
}

type ShareState = 'idle' | 'unsupported' | 'failed';

function canShareFiles(file: File): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
    return false;
  }
  if (typeof navigator.canShare !== 'function') {
    return false;
  }
  try {
    return navigator.canShare({ files: [file] });
  } catch {
    return false;
  }
}

function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * Collapsible 9:16 podium / results graphic card for finished tournaments.
 * Uses only public read-only tournament data; never embeds private test keys into QR codes
 * and never writes localStorage when rendered in spectator mode.
 */
export function ResultsShareCard({ copy, locale, tournament, readOnly }: ResultsShareCardProps) {
  const [open, setOpen] = useState(false);
  const [template, setTemplate] = useState<FlyerTemplateId>(() =>
    readOnly ? DEFAULT_FLYER_TEMPLATE : loadSavedFlyerTemplate(),
  );
  const isGrouped = tournament.engine.groups.length > 0;
  const [showStandings, setShowStandings] = useState(!isGrouped);
  const canAttachPublicLink =
    tournament.isPrivateTest !== true &&
    tournament.isTest !== true &&
    Boolean(tournament.slug) &&
    tournament.slug !== 'torneio';
  const [showQr, setShowQr] = useState(canAttachPublicLink);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [failed, setFailed] = useState(false);
  const [shareState, setShareState] = useState<ShareState>('idle');
  const renderSeq = useRef(0);

  const publicLink = useMemo(() => {
    if (!canAttachPublicLink || !showQr) return null;
    if (typeof window === 'undefined' || !window.location?.origin) return null;
    return `${window.location.origin}${spectatorPath(tournament.slug)}`;
  }, [canAttachPublicLink, showQr, tournament.slug]);

  const content = useMemo(
    () =>
      buildResultsGraphicContent({
        copy,
        locale,
        title: tournament.title,
        eventDate: tournament.eventDate,
        scheduleDays: tournament.scheduleDays,
        state: tournament.engine,
        showStandings,
        publicLink,
      }),
    [copy, locale, publicLink, showStandings, tournament.engine, tournament.eventDate, tournament.scheduleDays, tournament.title],
  );
  const contentKey = JSON.stringify(content);

  useEffect(() => {
    if (!open) {
      return;
    }
    const seq = ++renderSeq.current;
    const timer = window.setTimeout(() => {
      renderResultsGraphicPng(content, template)
        .then((png) => {
          if (seq !== renderSeq.current) {
            return;
          }
          const url = URL.createObjectURL(png);
          setBlob(png);
          setFailed(false);
          setPreviewUrl((previous) => {
            if (previous) {
              URL.revokeObjectURL(previous);
            }
            return url;
          });
        })
        .catch(() => {
          if (seq === renderSeq.current) {
            setFailed(true);
          }
        });
    }, 100);
    return () => window.clearTimeout(timer);
    // contentKey captures every rendered field.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, contentKey, template]);

  useEffect(() => {
    return () => {
      // eslint-disable-next-line react-hooks/exhaustive-deps
      renderSeq.current++;
      setPreviewUrl((previous) => {
        if (previous) {
          URL.revokeObjectURL(previous);
        }
        return null;
      });
    };
  }, []);

  function chooseTemplate(next: FlyerTemplateId) {
    setTemplate(next);
    if (!readOnly) {
      saveFlyerTemplate(next);
    }
  }

  const templateNames: Record<FlyerTemplateId, string> = {
    classic: copy.flyerTemplateClassic,
    angled: copy.flyerTemplateAngled,
    court: copy.flyerTemplateCourt,
    coastal: copy.flyerTemplateCoastal,
    arena3d: copy.flyerTemplateArena3d,
    grandslam: copy.flyerTemplateGrandSlam,
    palmcourt: copy.flyerTemplatePalmCourt,
  };

  const fileName = resultsFileName(tournament.title || copy.flyerUntitled);
  const shareSupported = blob !== null && canShareFiles(new File([blob], fileName, { type: 'image/png' }));

  function handleDownload() {
    if (blob) {
      downloadBlob(blob, fileName);
    }
  }

  async function handleShare() {
    if (!blob) {
      return;
    }
    const file = new File([blob], fileName, { type: 'image/png' });
    if (!canShareFiles(file)) {
      setShareState('unsupported');
      return;
    }
    try {
      await navigator.share({
        files: [file],
        title: content.title,
        text: [content.title, content.kicker].filter(Boolean).join(' · '),
      });
      setShareState('idle');
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        return;
      }
      setShareState('failed');
    }
  }

  return (
    <section className="pp-card pp-flyer-card" data-results-share-card="1">
      <details
        className="pp-flyer-details"
        open={open}
        onToggle={(event) => setOpen((event.currentTarget as HTMLDetailsElement).open)}
      >
        <summary className="pp-flyer-summary" data-results-share-toggle="1">
          <span className="pp-section-title" style={{ margin: 0 }}>
            {'📸 ' + copy.resultsShareTitle}
          </span>
        </summary>
        <div className="pp-flyer-body">
          <p className="pp-hint" style={{ marginTop: 10 }}>
            {copy.resultsShareLead}
          </p>
          <div className="pp-flyer-layout">
            <div className="pp-flyer-controls">
              <div>
                <div className="pp-label">{copy.flyerTemplateLabel}</div>
                <div className="pp-pills" data-results-templates="1">
                  {FLYER_TEMPLATE_IDS.map((id) => (
                    <button
                      key={id}
                      type="button"
                      className={template === id ? 'pp-pill is-active' : 'pp-pill'}
                      data-results-template={id}
                      aria-pressed={template === id}
                      onClick={() => chooseTemplate(id)}
                    >
                      {templateNames[id]}
                    </button>
                  ))}
                </div>
              </div>

              {!isGrouped ? (
                <label className="pp-check-row" style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8 }}>
                  <input
                    type="checkbox"
                    checked={showStandings}
                    data-results-show-standings="1"
                    onChange={(event) => setShowStandings(event.target.checked)}
                  />
                  <span>{copy.resultsShareShowStandings}</span>
                </label>
              ) : null}

              {canAttachPublicLink ? (
                <label className="pp-check-row" style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6 }}>
                  <input
                    type="checkbox"
                    checked={showQr}
                    data-results-show-qr="1"
                    onChange={(event) => setShowQr(event.target.checked)}
                  />
                  <span>{copy.resultsShareShowQr}</span>
                </label>
              ) : null}

              <div className="pp-flyer-actions" style={{ marginTop: 12 }}>
                <button
                  type="button"
                  className="pp-btn"
                  data-results-download="1"
                  disabled={!blob}
                  onClick={handleDownload}
                >
                  {copy.flyerDownload}
                </button>
                {shareSupported ? (
                  <button
                    type="button"
                    className="pp-pill is-active"
                    data-results-share="1"
                    onClick={() => void handleShare()}
                  >
                    {copy.flyerShare}
                  </button>
                ) : null}
              </div>

              {shareState === 'unsupported' ? (
                <p className="pp-hint" style={{ marginTop: 8 }}>
                  {copy.flyerShareUnsupported}
                </p>
              ) : null}
              {shareState === 'failed' ? (
                <p className="pp-hint" style={{ marginTop: 8 }}>
                  {copy.flyerShareFailed}
                </p>
              ) : null}
              {failed ? (
                <p className="pp-alert" style={{ marginTop: 8 }}>
                  {copy.flyerError}
                </p>
              ) : null}
            </div>

            <div className="pp-flyer-preview-wrap" data-results-preview-wrap="1">
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt={copy.resultsSharePreviewAlt}
                  className="pp-flyer-preview"
                  data-results-preview-img="1"
                />
              ) : (
                <div className="pp-flyer-preview pp-flyer-placeholder" aria-hidden="true" />
              )}
            </div>
          </div>
        </div>
      </details>
    </section>
  );
}
