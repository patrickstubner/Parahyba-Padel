import { useState, type FormEvent } from 'react';
import type { CopyBundle } from '../i18n.ts';
import {
  MAX_SPONSOR_NAME_LENGTH,
  MAX_SPONSOR_TAGLINE_LENGTH,
  resolveActiveSponsors,
  sponsorHref,
  type ManagedSponsor,
} from '../lib/sponsors.ts';
import { PhotoPrepareFailure, prepareSponsorLogo } from '../photos/compress.ts';
import { SponsorBar } from './SponsorBar.tsx';

interface SetupSponsorsPanelProps {
  copy: CopyBundle;
  clubSponsors: ManagedSponsor[];
  tournamentSponsors: ManagedSponsor[];
  visibilityOverrides: Record<string, boolean>;
  canAddTournamentSponsor: boolean;
  onToggleVisibility: (sponsorId: string, visible: boolean) => void;
  onAddTournamentSponsor: (input: {
    name: string;
    tagline: string;
    linkUrl: string;
    file: File;
    prepared?: { blob: Blob; width: number; height: number; compressedBytes: number };
  }) => Promise<{ ok: true } | { ok: false; message: string }>;
  onDeleteTournamentSponsor: (sponsorId: string) => void;
  onOpenClubSponsors?: () => void;
}

/**
 * Collapsible Setup card for one-click per-tournament sponsor show/hide and optional
 * tournament-specific sponsors, with a live preview of the active sponsor bar.
 */
export function SetupSponsorsPanel({
  copy,
  clubSponsors,
  tournamentSponsors,
  visibilityOverrides,
  canAddTournamentSponsor,
  onToggleVisibility,
  onAddTournamentSponsor,
  onDeleteTournamentSponsor,
  onOpenClubSponsors,
}: SetupSponsorsPanelProps) {
  const [open, setOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [name, setName] = useState('');
  const [tagline, setTagline] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeSponsors = resolveActiveSponsors(clubSponsors, tournamentSponsors, visibilityOverrides);
  const totalCount = clubSponsors.length + tournamentSponsors.length;

  function isSponsorVisible(sponsor: ManagedSponsor): boolean {
    if (Object.hasOwn(visibilityOverrides, sponsor.id)) {
      return Boolean(visibilityOverrides[sponsor.id]);
    }
    return typeof sponsor.visibleForTournament === 'boolean' ? sponsor.visibleForTournament : sponsor.defaultVisible;
  }

  async function handleAdd(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const cleanName = name.trim();
    if (!cleanName) {
      setError(copy.sponsorNameRequired);
      return;
    }
    const cleanLink = linkUrl.trim();
    if (cleanLink && !sponsorHref(cleanLink)) {
      setError(copy.sponsorLinkInvalid);
      return;
    }
    if (!file) {
      setError(copy.sponsorLogoRequired);
      return;
    }
    setBusy(true);
    try {
      const prepared = await prepareSponsorLogo(file);
      const res = await onAddTournamentSponsor({
        name: cleanName,
        tagline: tagline.trim(),
        linkUrl: cleanLink,
        file,
        prepared,
      });
      if (!res.ok) {
        setError(res.message);
        return;
      }
      setName('');
      setTagline('');
      setLinkUrl('');
      setFile(null);
      setAddOpen(false);
    } catch (err) {
      if (err instanceof PhotoPrepareFailure) {
        setError(err.code === 'unsupported_type' ? copy.sponsorLogoInvalidType : copy.sponsorLogoTooLarge);
      } else {
        setError(copy.sponsorSaveFailed);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="pp-card" data-setup-sponsors-card="1">
      <button
        type="button"
        className="pp-section-toggle"
        data-setup-sponsors-toggle="1"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        <span style={{ color: '#FF9B1A', fontSize: 15, fontWeight: 900, fontStyle: 'italic' }}>
          {'🤝 ' + copy.sponsorsSetupTitle}
          {activeSponsors.length > 0 ? ` (${activeSponsors.length})` : ''}
        </span>
        <span style={{ color: '#D8F028' }}>{open ? '▲' : '▼'}</span>
      </button>

      {open ? (
        <div className="pp-setup-sponsors-body">
          <div className="pp-hint">{copy.sponsorsSetupHint}</div>

          {totalCount === 0 ? (
            <div className="pp-hint" data-setup-sponsors-empty="1">
              {copy.sponsorsNoneYet}
            </div>
          ) : (
            <div className="pp-setup-sponsors-list">
              {[...tournamentSponsors, ...clubSponsors].map((sponsor) => {
                const visible = isSponsorVisible(sponsor);
                return (
                  <div key={sponsor.id} className="pp-setup-sponsor-row" data-setup-sponsor-row={sponsor.id}>
                    <label className="pp-setup-sponsor-check">
                      <input
                        type="checkbox"
                        data-sponsor-toggle={sponsor.id}
                        checked={visible}
                        onChange={(event) => onToggleVisibility(sponsor.id, event.target.checked)}
                      />
                      <img className="pp-setup-sponsor-thumb" src={sponsor.url} alt={sponsor.name} />
                      <span className="pp-setup-sponsor-label">
                        <strong>{sponsor.name}</strong>
                        <span className="pp-sponsor-scope-pill">
                          {sponsor.scope === 'tournament' ? copy.sponsorScopeTournament : copy.sponsorScopeClub}
                        </span>
                      </span>
                    </label>
                    {sponsor.scope === 'tournament' ? (
                      <button
                        type="button"
                        className="pp-pill"
                        data-tournament-sponsor-delete={sponsor.id}
                        onClick={() => onDeleteTournamentSponsor(sponsor.id)}
                      >
                        {copy.overviewDelete}
                      </button>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}

          <div className="pp-inline" style={{ marginTop: 6 }}>
            {canAddTournamentSponsor ? (
              <button
                type="button"
                className="pp-pill"
                data-add-tournament-sponsor-btn="1"
                onClick={() => setAddOpen((current) => !current)}
              >
                {addOpen ? copy.cancel : '+ ' + copy.sponsorAddTournament}
              </button>
            ) : null}
            {onOpenClubSponsors ? (
              <button
                type="button"
                className="pp-pill"
                data-open-club-sponsors-btn="1"
                onClick={onOpenClubSponsors}
              >
                {copy.sponsorsManageNav} ›
              </button>
            ) : null}
          </div>

          {addOpen ? (
            <form className="pp-sponsor-form" data-sponsor-form="tournament" onSubmit={(event) => void handleAdd(event)}>
              <div className="pp-sponsor-form-grid">
                <label className="pp-sponsor-field">
                  <span className="pp-hint">{copy.sponsorNameLabel}</span>
                  <input
                    className="pp-input"
                    value={name}
                    maxLength={MAX_SPONSOR_NAME_LENGTH}
                    placeholder={copy.sponsorNamePlaceholder}
                    onChange={(event) => setName(event.target.value)}
                  />
                </label>
                <label className="pp-sponsor-field">
                  <span className="pp-hint">{copy.sponsorTaglineLabel}</span>
                  <input
                    className="pp-input"
                    value={tagline}
                    maxLength={MAX_SPONSOR_TAGLINE_LENGTH}
                    placeholder={copy.sponsorTaglinePlaceholder}
                    onChange={(event) => setTagline(event.target.value)}
                  />
                </label>
                <label className="pp-sponsor-field">
                  <span className="pp-hint">{copy.sponsorLinkLabel}</span>
                  <input
                    className="pp-input"
                    type="url"
                    value={linkUrl}
                    placeholder="https://..."
                    onChange={(event) => setLinkUrl(event.target.value)}
                  />
                </label>
                <label className="pp-sponsor-field">
                  <span className="pp-hint">{copy.sponsorLogoLabel}</span>
                  <input
                    className="pp-input"
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(event) => setFile(event.target.files?.[0] ?? null)}
                  />
                </label>
              </div>
              {error ? (
                <div className="pp-alert" role="alert">
                  {error}
                </div>
              ) : null}
              <button type="submit" className="pp-btn" disabled={busy}>
                {copy.sponsorAddAction}
              </button>
            </form>
          ) : null}

          {activeSponsors.length > 0 ? (
            <div style={{ marginTop: 8 }}>
              <SponsorBar copy={copy} sponsors={activeSponsors} compact />
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
