import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { CopyBundle } from '../i18n.ts';
import {
  createSponsorWithUpload,
  deleteSponsorApi,
  fetchClubSponsors,
  reorderClubSponsorsApi,
  updateSponsorApi,
  type SponsorApiError,
} from '../lib/sponsorApi.ts';
import {
  FICTIONAL_PREVIEW_SPONSORS,
  MAX_SPONSOR_NAME_LENGTH,
  MAX_SPONSOR_TAGLINE_LENGTH,
  createPreviewSponsorBadgeBlob,
  resolveActiveSponsors,
  sponsorHref,
  type ManagedSponsor,
} from '../lib/sponsors.ts';
import { PhotoPrepareFailure, prepareSponsorLogo } from '../photos/compress.ts';
import { SponsorBar } from './SponsorBar.tsx';
import { TvSponsorFooter } from './TvSponsorFooter.tsx';

interface SponsorManagePageProps {
  copy: CopyBundle;
  isSuperAdmin: boolean;
  /** Local preview sponsors kept in App state when backend migration 0011 is pending / offline. */
  previewSponsors: ManagedSponsor[];
  onPreviewSponsorsChange: (sponsors: ManagedSponsor[]) => void;
  onSponsorsChanged?: () => void;
  onBack: () => void;
  onToast: (message: string) => void;
}

function errorMessage(copy: CopyBundle, error: SponsorApiError | string): string {
  if (error === 'invalid_sponsor_link') return copy.sponsorLinkInvalid;
  if (error === 'invalid_sponsor_name') return copy.sponsorNameRequired;
  if (error === 'unsupported_type') return copy.sponsorLogoInvalidType;
  if (error === 'too_large' || error === 'compressed_too_large' || error === 'dimensions_too_large') {
    return copy.sponsorLogoTooLarge;
  }
  if (error === 'cloudinary_not_configured') return copy.photoNotConfigured;
  if (error === 'unauthorized') return copy.sponsorAdminOnly;
  return copy.sponsorSaveFailed;
}

export function SponsorManagePage({
  copy,
  isSuperAdmin,
  previewSponsors,
  onPreviewSponsorsChange,
  onSponsorsChanged,
  onBack,
  onToast,
}: SponsorManagePageProps) {
  const [loading, setLoading] = useState(true);
  const [remoteMode, setRemoteMode] = useState<'remote' | 'preview' | 'readonly'>('remote');
  const [canManageClub, setCanManageClub] = useState(isSuperAdmin);
  const [cloudinaryConfigured, setCloudinaryConfigured] = useState(true);
  const [remoteSponsors, setRemoteSponsors] = useState<ManagedSponsor[]>([]);
  const [reloadSeq, setReloadSeq] = useState(0);

  // Form state (used for add and edit)
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [tagline, setTagline] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [defaultVisible, setDefaultVisible] = useState(true);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(() => {
    setReloadSeq((n) => n + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function run() {
      const result = await fetchClubSponsors();
      if (cancelled) return;
      if (result.ok) {
        setRemoteMode(result.data.canManageClub ? 'remote' : 'readonly');
        setCanManageClub(result.data.canManageClub);
        setCloudinaryConfigured(result.data.cloudinaryConfigured);
        setRemoteSponsors(result.data.sponsors);
        setLoading(false);
        return;
      }
      if (result.error === 'migration_pending' || result.error === 'unavailable') {
        setRemoteMode('preview');
        setCanManageClub(true);
        setCloudinaryConfigured(true);
        setLoading(false);
        return;
      }
      setRemoteMode('readonly');
      setCanManageClub(false);
      setRemoteSponsors([]);
      setLoading(false);
    }
    void run();
    return () => {
      cancelled = true;
    };
  }, [reloadSeq]);

  const sponsors = remoteMode === 'preview' ? previewSponsors : remoteSponsors;

  function resetForm() {
    setEditingId(null);
    setName('');
    setTagline('');
    setLinkUrl('');
    setDefaultVisible(true);
    setLogoFile(null);
    setFormError(null);
  }

  function startEdit(sponsor: ManagedSponsor) {
    setEditingId(sponsor.id);
    setName(sponsor.name);
    setTagline(sponsor.tagline ?? '');
    setLinkUrl(sponsor.linkUrl ?? '');
    setDefaultVisible(sponsor.defaultVisible);
    setLogoFile(null);
    setFormError(null);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    const cleanName = name.trim();
    if (!cleanName) {
      setFormError(copy.sponsorNameRequired);
      return;
    }
    const cleanLink = linkUrl.trim();
    if (cleanLink && !sponsorHref(cleanLink)) {
      setFormError(copy.sponsorLinkInvalid);
      return;
    }
    if (!editingId && !logoFile) {
      setFormError(copy.sponsorLogoRequired);
      return;
    }

    setBusy(true);
    try {
      if (remoteMode === 'preview') {
        let logoData: { url: string; width: number; height: number; bytes: number } | null = null;
        if (logoFile) {
          const prepared = await prepareSponsorLogo(logoFile);
          logoData = {
            url: URL.createObjectURL(prepared.blob),
            width: prepared.width,
            height: prepared.height,
            bytes: prepared.compressedBytes,
          };
        }
        if (editingId) {
          const next = previewSponsors.map((item) =>
            item.id === editingId
              ? {
                  ...item,
                  name: cleanName,
                  tagline: tagline.trim() || null,
                  linkUrl: cleanLink ? sponsorHref(cleanLink) : null,
                  defaultVisible,
                  ...(logoData ?? {}),
                }
              : item,
          );
          onPreviewSponsorsChange(next);
          onToast(copy.sponsorSaved);
          resetForm();
          return;
        }
        const created: ManagedSponsor = {
          id: `local-${Date.now()}`,
          scope: 'club',
          tournamentId: null,
          name: cleanName,
          tagline: tagline.trim() || null,
          linkUrl: cleanLink ? sponsorHref(cleanLink) : null,
          url: logoData!.url,
          width: logoData!.width,
          height: logoData!.height,
          bytes: logoData!.bytes,
          sortOrder: previewSponsors.length,
          defaultVisible,
          createdAt: new Date().toISOString(),
        };
        onPreviewSponsorsChange([...previewSponsors, created]);
        onToast(copy.sponsorSaved);
        resetForm();
        return;
      }

      if (editingId) {
        const updated = await updateSponsorApi({
          scope: 'club',
          id: editingId,
          name: cleanName,
          tagline: tagline.trim(),
          linkUrl: cleanLink,
          defaultVisible,
          file: logoFile,
        });
        if (!updated.ok) {
          setFormError(errorMessage(copy, updated.error));
          return;
        }
        setRemoteSponsors((prev) => prev.map((item) => (item.id === editingId ? updated.sponsor : item)));
        onSponsorsChanged?.();
        onToast(copy.sponsorSaved);
        resetForm();
      } else {
        const created = await createSponsorWithUpload({
          scope: 'club',
          name: cleanName,
          tagline: tagline.trim(),
          linkUrl: cleanLink,
          defaultVisible,
          file: logoFile!,
        });
        if (!created.ok) {
          setFormError(errorMessage(copy, created.error));
          return;
        }
        setRemoteSponsors((prev) => [...prev, created.sponsor]);
        onSponsorsChanged?.();
        onToast(copy.sponsorSaved);
        resetForm();
      }
    } catch (err) {
      if (err instanceof PhotoPrepareFailure) {
        setFormError(errorMessage(copy, err.code));
      } else {
        setFormError(copy.sponsorSaveFailed);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleReorder(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= sponsors.length) return;
    const next = [...sponsors];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved!);
    const reindexed = next.map((item, idx) => ({ ...item, sortOrder: idx }));

    if (remoteMode === 'preview') {
      onPreviewSponsorsChange(reindexed);
      return;
    }
    setRemoteSponsors(reindexed);
    const res = await reorderClubSponsorsApi(reindexed.map((item) => item.id));
    if (!res.ok) {
      onToast(errorMessage(copy, res.error));
      load();
      return;
    }
    onSponsorsChanged?.();
  }

  async function handleDelete(sponsor: ManagedSponsor) {
    if (remoteMode === 'preview') {
      const next = previewSponsors.filter((item) => item.id !== sponsor.id).map((item, idx) => ({ ...item, sortOrder: idx }));
      onPreviewSponsorsChange(next);
      if (editingId === sponsor.id) resetForm();
      onToast(copy.sponsorDeleted);
      return;
    }
    setBusy(true);
    const res = await deleteSponsorApi({ scope: 'club', id: sponsor.id });
    setBusy(false);
    if (!res.ok) {
      onToast(errorMessage(copy, res.error));
      return;
    }
    setRemoteSponsors((prev) => prev.filter((item) => item.id !== sponsor.id));
    if (editingId === sponsor.id) resetForm();
    onSponsorsChanged?.();
    onToast(copy.sponsorDeleted);
  }

  async function handleLoadExamples() {
    setBusy(true);
    try {
      const generated: ManagedSponsor[] = [];
      for (let i = 0; i < FICTIONAL_PREVIEW_SPONSORS.length; i += 1) {
        const spec = FICTIONAL_PREVIEW_SPONSORS[i]!;
        const badge = await createPreviewSponsorBadgeBlob(spec.name, spec.accent, spec.bg);
        if (!badge) continue;
        generated.push({
          id: spec.id,
          scope: 'club',
          tournamentId: null,
          name: spec.name,
          tagline: spec.tagline,
          linkUrl: spec.linkUrl,
          url: badge.url,
          width: badge.width,
          height: badge.height,
          bytes: badge.bytes,
          sortOrder: i,
          defaultVisible: true,
          createdAt: new Date().toISOString(),
        });
      }
      onPreviewSponsorsChange(generated);
      onToast(copy.sponsorPreviewLoaded);
    } finally {
      setBusy(false);
    }
  }

  const activePreview = resolveActiveSponsors(sponsors, []);

  return (
    <section className="pp-card" data-sponsor-manage-page="1">
      <div className="pp-page-head">
        <div>
          <div className="pp-section-title" style={{ marginBottom: 4 }}>
            {copy.sponsorsManageTitle}
          </div>
          <div className="pp-hint">{copy.sponsorsManageHint}</div>
        </div>
        <button type="button" className="pp-pill" onClick={onBack}>
          {copy.sysBack}
        </button>
      </div>

      {remoteMode === 'preview' ? (
        <div className="pp-sponsor-notice" data-sponsor-preview-notice="1">
          <div>{copy.sponsorPreviewModeHint}</div>
          <button
            type="button"
            className="pp-pill is-active"
            data-sponsor-load-examples="1"
            disabled={busy}
            onClick={() => void handleLoadExamples()}
          >
            {copy.sponsorLoadExamples}
          </button>
        </div>
      ) : null}

      {remoteMode === 'readonly' ? (
        <div className="pp-alert" data-sponsor-admin-only="1">
          {copy.sponsorAdminOnly}
        </div>
      ) : null}

      {remoteMode === 'remote' && !cloudinaryConfigured ? (
        <div className="pp-alert">{copy.photoNotConfigured}</div>
      ) : null}

      {canManageClub && (remoteMode === 'preview' || cloudinaryConfigured) ? (
        <form className="pp-sponsor-form" data-sponsor-form="club" onSubmit={(event) => void handleSubmit(event)}>
          <div className="pp-label">{editingId ? copy.sponsorEditHeading : copy.sponsorAddHeading}</div>
          <div className="pp-sponsor-form-grid">
            <label className="pp-sponsor-field">
              <span className="pp-hint">{copy.sponsorNameLabel}</span>
              <input
                className="pp-input"
                data-sponsor-name-input="1"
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
                data-sponsor-tagline-input="1"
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
                data-sponsor-link-input="1"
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
                data-sponsor-logo-input="1"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(event) => setLogoFile(event.target.files?.[0] ?? null)}
              />
            </label>
          </div>
          <label className="pp-inline" style={{ fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={defaultVisible}
              onChange={(event) => setDefaultVisible(event.target.checked)}
            />
            <span>{copy.sponsorDefaultVisible}</span>
          </label>
          {formError ? (
            <div className="pp-alert" data-sponsor-form-error="1" role="alert">
              {formError}
            </div>
          ) : null}
          <div className="pp-inline">
            <button type="submit" className="pp-btn" data-sponsor-submit="1" disabled={busy}>
              {editingId ? copy.sponsorSaveChanges : copy.sponsorAddAction}
            </button>
            {editingId ? (
              <button type="button" className="pp-pill" onClick={resetForm}>
                {copy.cancel}
              </button>
            ) : null}
          </div>
        </form>
      ) : null}

      {loading ? (
        <div className="pp-hint" style={{ marginTop: 10 }}>
          {copy.photoLoading}
        </div>
      ) : sponsors.length === 0 ? (
        <div className="pp-hint" data-sponsor-empty="1" style={{ marginTop: 10 }}>
          {copy.sponsorsNoneYet}
        </div>
      ) : (
        <div className="pp-sponsor-manage-list" data-sponsor-list="club">
          {sponsors.map((sponsor, index) => (
            <div key={sponsor.id} className="pp-sponsor-manage-row" data-sponsor-row={sponsor.id}>
              <img className="pp-sponsor-manage-thumb" src={sponsor.url} alt={sponsor.name} />
              <div className="pp-sponsor-manage-info">
                <strong>{sponsor.name}</strong>
                {sponsor.tagline ? <span className="pp-hint">{sponsor.tagline}</span> : null}
                {sponsor.linkUrl ? <span className="pp-sponsor-manage-url">{sponsor.linkUrl}</span> : null}
              </div>
              {canManageClub ? (
                <div className="pp-sponsor-manage-actions">
                  <button
                    type="button"
                    className="pp-icon-btn"
                    data-sponsor-up={sponsor.id}
                    disabled={index === 0 || busy}
                    aria-label={copy.moveUp}
                    onClick={() => void handleReorder(index, -1)}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="pp-icon-btn"
                    data-sponsor-down={sponsor.id}
                    disabled={index === sponsors.length - 1 || busy}
                    aria-label={copy.moveDown}
                    onClick={() => void handleReorder(index, 1)}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className="pp-pill"
                    data-sponsor-edit={sponsor.id}
                    disabled={busy}
                    onClick={() => startEdit(sponsor)}
                  >
                    {copy.sponsorEditBtn}
                  </button>
                  <button
                    type="button"
                    className="pp-pill"
                    data-sponsor-delete={sponsor.id}
                    disabled={busy}
                    onClick={() => void handleDelete(sponsor)}
                  >
                    {copy.overviewDelete}
                  </button>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      )}

      {activePreview.length > 0 ? (
        <div className="pp-sponsor-preview-wrap" data-sponsor-live-preview="1">
          <div className="pp-label">{copy.sponsorPreviewHeading}</div>
          <SponsorBar copy={copy} sponsors={activePreview} compact />
          <div style={{ marginTop: 8 }}>
            <TvSponsorFooter copy={copy} sponsors={activePreview} preview />
          </div>
        </div>
      ) : null}
    </section>
  );
}
