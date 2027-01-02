import { groupDisplayName } from '../lib/groupDisplayName.ts';
import { resolveGroupColors } from '../lib/groupColors.ts';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { CopyBundle, Locale } from '../i18n.ts';
import { howWePlayRules } from '../lib/howWePlay.ts';
import {
  FLYER_TEMPLATE_IDS,
  MAX_FLYER_NOTE_LENGTH,
  flyerFileName,
  loadSavedFlyerTemplate,
  sanitizeFlyerNote,
  saveFlyerTemplate,
  type FlyerTemplateId,
  formatFlyerMultiDayDate,
  formatFlyerTime,
  renderFlyerPng,
  validateFlyerLink,
  type FlyerContent,
} from '../lib/flyerGenerator.ts';
import type { PublicSponsor } from '../lib/sponsors.ts';
import { activeGroups } from '../state/draftOps.ts';
import { mexicanoAlgoToOption, type SetupDraft } from '../state/templates.ts';

interface FlyerGeneratorCardProps {
  copy: CopyBundle;
  locale: Locale;
  draft: SetupDraft;
  /** Synced tournament spectator link (when a prepared tournament exists). */
  tournamentShareUrl?: string | null;
  /** Reason the tournament link cannot be copied/used yet (offline or unsynced). */
  tournamentShareBlockedReason?: string | null;
  onShareBlocked?: (reason: string) => void;
  /** Active sponsors for this tournament; included automatically unless toggled off. */
  sponsors?: readonly PublicSponsor[];
}

type ShareState = 'idle' | 'unsupported' | 'failed';

/** Builds the localized flyer texts from the current setup draft (players are not required). */
export function flyerContentFromDraft(
  copy: CopyBundle,
  locale: Locale,
  draft: SetupDraft,
  link: string,
  note = '',
  sponsors?: readonly PublicSponsor[],
): FlyerContent {
  const checked = validateFlyerLink(link);
  const cleanNote = sanitizeFlyerNote(note);
  const rules = howWePlayRules(copy, {
    format: draft.format,
    americanoVariant: draft.americanoVariant,
    mexicanoOption: draft.mexicanoAlgo ? mexicanoAlgoToOption(draft.mexicanoAlgo) : draft.mexicanoOption,
    useElo: draft.mexicanoAlgo ? draft.mexicanoAlgo === 'elo' : draft.useElo,
  });
  const dateText = formatFlyerMultiDayDate(draft.eventDate, draft.scheduleDays, locale) || copy.flyerDateMissing;
  const timeText = formatFlyerTime(draft.startTime, draft.endTime, locale);
  const sponsorItems = (sponsors ?? []).map((item) => ({ name: item.name, url: item.url }));
  return {
    title: draft.title.trim() || copy.flyerUntitled,
    dateText,
    timeText,
    formatText: rules.title,
    groups: activeGroups(draft).map((group) => groupDisplayName(group, copy)),
    groupColors: (() => {
      const active = activeGroups(draft);
      const colors = resolveGroupColors(draft.groups);
      return active.map((group) => colors.get(group.id));
    })(),
    groupsHeading: copy.flyerGroupsHeading,
    link: checked.status === 'valid' ? { url: checked.url, display: checked.display } : null,
    scanHint: copy.flyerScanHint,
    footer: copy.flyerFooter,
    brand: 'PARAHYBA PADEL',
    ...(cleanNote ? { note: cleanNote } : {}),
    labels: {
      date: copy.flyerDateLabel,
      time: copy.flyerTimeLabel,
      venue: copy.flyerVenueLabel,
      format: copy.flyerFormatLabel,
    },
    ...(sponsorItems.length > 0 ? { sponsors: sponsorItems, sponsorsHeading: copy.sponsorsHeading } : {}),
  };
}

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

/** Collapsible setup card: live 9:16 flyer preview with PNG download and Web Share. */
export function FlyerGeneratorCard({
  copy,
  locale,
  draft,
  tournamentShareUrl = null,
  tournamentShareBlockedReason = null,
  onShareBlocked,
  sponsors = [],
}: FlyerGeneratorCardProps) {
  const [open, setOpen] = useState(false);
  const [link, setLink] = useState('');
  const [note, setNote] = useState('');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [failed, setFailed] = useState(false);
  const [shareState, setShareState] = useState<ShareState>('idle');
  const [template, setTemplate] = useState<FlyerTemplateId>(() => loadSavedFlyerTemplate());
  // Groups are left off the flyer by default; the organizer opts in with the toggle.
  const [showGroups, setShowGroups] = useState(false);
  // Active sponsors are included on the flyer by default; organizer can leave them off for one export.
  const [showSponsors, setShowSponsors] = useState(true);
  const renderSeq = useRef(0);
  const lastInsertedShareUrl = useRef<string | null>(null);

  useEffect(() => {
    const inserted = lastInsertedShareUrl.current;
    if (inserted && inserted !== tournamentShareUrl) {
      setLink((current) => (current === inserted ? '' : current));
      lastInsertedShareUrl.current = null;
    }
  }, [tournamentShareUrl]);

  const linkCheck = validateFlyerLink(link);
  const linkInvalid = linkCheck.status === 'invalid';
  const activeSponsors = useMemo(() => (showSponsors ? sponsors : []), [showSponsors, sponsors]);
  const draftContent = useMemo(
    () => flyerContentFromDraft(copy, locale, draft, link, note, activeSponsors),
    [copy, locale, draft, link, note, activeSponsors],
  );
  const hasActiveGroups = draftContent.groups.length > 0;
  const groupsVisible = showGroups && hasActiveGroups;
  // Without groups, every template lays out date, time and format on its own and skips the groups heading and badges.
  const content = useMemo<FlyerContent>(
    () => (groupsVisible ? draftContent : { ...draftContent, groups: [], groupColors: [] }),
    [draftContent, groupsVisible],
  );
  const contentKey = JSON.stringify(content);

  useEffect(() => {
    if (!open) {
      return;
    }
    const seq = ++renderSeq.current;
    const timer = window.setTimeout(() => {
      renderFlyerPng(content, template)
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
    }, 120);
    return () => window.clearTimeout(timer);
    // contentKey captures every value that changes the rendered flyer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, contentKey, template]);

  useEffect(() => {
    return () => {
      // Invalidate any render still in flight when the card unmounts.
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
    saveFlyerTemplate(next);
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

  const fileName = flyerFileName(draft.title.trim() || copy.flyerUntitled);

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
      await navigator.share({ files: [file], title: content.title, text: [content.title, content.dateText].filter(Boolean).join(' · ') });
      setShareState('idle');
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        return;
      }
      setShareState('failed');
    }
  }

  return (
    <section className="pp-card pp-flyer-card" data-flyer-card="1">
      <details
        className="pp-flyer-details"
        open={open}
        onToggle={(event) => setOpen((event.currentTarget as HTMLDetailsElement).open)}
      >
        <summary className="pp-flyer-summary" data-flyer-toggle="1">
          <span className="pp-section-title" style={{ margin: 0 }}>
            {copy.flyerTitle}
          </span>
        </summary>
        <div className="pp-flyer-body">
          <p className="pp-hint" style={{ marginTop: 10 }}>
            {copy.flyerLead}
          </p>
          <div className="pp-flyer-layout">
            <div className="pp-flyer-controls">
              <div className="pp-flyer-link-row">
                <label className="pp-label" htmlFor="pp-flyer-link" style={{ margin: 0 }}>
                  {copy.flyerLinkLabel}
                </label>
                {tournamentShareUrl ? (
                  <button
                    type="button"
                    className="pp-pill"
                    data-flyer-use-tournament-link="1"
                    onClick={() => {
                      if (tournamentShareBlockedReason) {
                        onShareBlocked?.(tournamentShareBlockedReason);
                        return;
                      }
                      lastInsertedShareUrl.current = tournamentShareUrl;
                      setLink(tournamentShareUrl);
                    }}
                  >
                    {'🔗 ' + copy.flyerUseTournamentLink}
                  </button>
                ) : null}
              </div>
              <input
                id="pp-flyer-link"
                className={linkInvalid ? 'pp-input is-invalid' : 'pp-input'}
                type="url"
                inputMode="url"
                autoComplete="off"
                spellCheck={false}
                maxLength={600}
                value={link}
                placeholder={copy.flyerLinkPlaceholder}
                aria-invalid={linkInvalid}
                aria-describedby={linkInvalid ? 'pp-flyer-link-error' : 'pp-flyer-link-hint'}
                data-flyer-link="1"
                onChange={(event) => setLink(event.target.value)}
              />
              <div className="pp-hint" id="pp-flyer-link-hint" style={{ marginTop: 6 }}>
                {copy.flyerLinkHint}
              </div>
              {linkInvalid ? (
                <div className="pp-alert" id="pp-flyer-link-error" role="alert" data-flyer-link-error="1">
                  {copy.flyerLinkInvalid}
                </div>
              ) : null}
              <div className="pp-flyer-note-wrap">
                <div className="pp-flyer-note-row">
                  <label className="pp-label" htmlFor="pp-flyer-note" style={{ margin: 0 }}>
                    {copy.flyerNoteLabel}
                  </label>
                  {note.length > 0 ? (
                    <span className="pp-flyer-note-count" aria-live="polite">
                      {note.length}/{MAX_FLYER_NOTE_LENGTH}
                    </span>
                  ) : null}
                </div>
                <textarea
                  id="pp-flyer-note"
                  className="pp-input pp-flyer-note-input"
                  rows={3}
                  maxLength={MAX_FLYER_NOTE_LENGTH}
                  value={note}
                  placeholder={copy.flyerNotePlaceholder}
                  aria-describedby="pp-flyer-note-hint"
                  data-flyer-note="1"
                  onChange={(event) => setNote(event.target.value)}
                />
                <div className="pp-hint" id="pp-flyer-note-hint" style={{ marginTop: 6 }}>
                  {copy.flyerNoteHint}
                </div>
              </div>
              <div className="pp-flyer-templates" role="radiogroup" aria-labelledby="pp-flyer-template-label" data-flyer-templates="1">
                <div className="pp-label" id="pp-flyer-template-label">
                  {copy.flyerTemplateLabel}
                </div>
                <div className="pp-flyer-template-grid">
                  {FLYER_TEMPLATE_IDS.map((id) => (
                    <button
                      key={id}
                      type="button"
                      role="radio"
                      aria-checked={id === template}
                      className={id === template ? 'pp-flyer-template is-selected' : 'pp-flyer-template'}
                      data-flyer-template={id}
                      onClick={() => chooseTemplate(id)}
                    >
                      <span className="pp-flyer-template-swatch" data-flyer-swatch={id} aria-hidden="true" />
                      <span className="pp-flyer-template-name">{templateNames[id]}</span>
                    </button>
                  ))}
                </div>
              </div>
              {hasActiveGroups ? (
                <label className="pp-flyer-groups-toggle" htmlFor="pp-flyer-show-groups" data-flyer-groups-toggle="1">
                  <input
                    id="pp-flyer-show-groups"
                    type="checkbox"
                    checked={showGroups}
                    data-flyer-show-groups="1"
                    onChange={(event) => setShowGroups(event.target.checked)}
                  />
                  <span>{copy.flyerShowGroups}</span>
                </label>
              ) : null}
              {sponsors.length > 0 ? (
                <label className="pp-flyer-groups-toggle" htmlFor="pp-flyer-show-sponsors" data-flyer-sponsors-toggle="1">
                  <input
                    id="pp-flyer-show-sponsors"
                    type="checkbox"
                    checked={showSponsors}
                    data-flyer-show-sponsors="1"
                    onChange={(event) => setShowSponsors(event.target.checked)}
                  />
                  <span>{copy.flyerIncludeSponsors}</span>
                </label>
              ) : null}
              <dl className="pp-flyer-facts" data-flyer-facts="1">
                <dt>{copy.tournamentName}</dt>
                <dd>{content.title}</dd>
                <dt>{copy.dateCalendar}</dt>
                <dd>{[content.dateText, content.timeText].filter(Boolean).join(' · ')}</dd>
                <dt>{copy.formatLabel}</dt>
                <dd>{content.formatText}</dd>
                {content.groups.length > 0 ? (
                  <>
                    <dt>{copy.flyerGroupsHeading}</dt>
                    <dd>{content.groups.join(', ')}</dd>
                  </>
                ) : null}
              </dl>
              <div className="pp-flyer-actions">
                <button type="button" className="pp-btn" data-flyer-download="1" disabled={!blob} onClick={handleDownload}>
                  {copy.flyerDownload}
                </button>
                {shareSupported ? (
                  <button type="button" className="pp-pill pp-flyer-share" data-flyer-share="1" onClick={() => void handleShare()}>
                    {copy.flyerShare}
                  </button>
                ) : null}
              </div>
              {shareState !== 'idle' ? (
                <div className="pp-hint" role="status" data-flyer-share-note="1">
                  {shareState === 'unsupported' ? copy.flyerShareUnsupported : copy.flyerShareFailed}
                </div>
              ) : null}
              {failed ? (
                <div className="pp-alert" role="alert" data-flyer-error="1">
                  {copy.flyerError}
                </div>
              ) : null}
            </div>
            <div className="pp-flyer-preview-wrap">
              {previewUrl ? (
                <img className="pp-flyer-preview" src={previewUrl} alt={copy.flyerPreviewAlt} data-flyer-preview="1" width={1080} height={1920} />
              ) : (
                <div className="pp-flyer-preview pp-flyer-preview-empty" data-flyer-preview-empty="1" aria-live="polite">
                  {failed ? copy.flyerError : copy.flyerGenerating}
                </div>
              )}
            </div>
          </div>
        </div>
      </details>
    </section>
  );
}
