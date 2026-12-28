import { useCallback, useEffect, useState } from 'react';
import type { CopyBundle, Locale } from '../i18n.ts';
import { fetchRemoteTournaments } from '../lib/tournamentApi.ts';
import { deletePhoto, fetchGallery, photoThumbnailUrl, updatePhoto, type GalleryPhoto } from '../lib/photoApi.ts';
import { PhotoMeta, formatTakenAt } from './PhotoGallery.tsx';

interface PhotoManagePageProps {
  copy: CopyBundle;
  locale: Locale;
  onBack: () => void;
}

interface ManagedGroup {
  slug: string;
  title: string;
  eventDate: string;
  photos: GalleryPhoto[];
}

export function PhotoManagePage({ copy, locale, onBack }: PhotoManagePageProps) {
  const [groups, setGroups] = useState<ManagedGroup[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [freed, setFreed] = useState<{ count: number; bytes: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [failedThumbs, setFailedThumbs] = useState<ReadonlySet<string>>(() => new Set());

  const load = useCallback(async () => {
    const result = await loadGroups();
    setFailed(result.failed);
    setGroups(result.groups);
  }, []);

  async function loadGroups(): Promise<{ failed: boolean; groups: ManagedGroup[] }> {
    const tournaments = await fetchRemoteTournaments();
    if (!tournaments) {
      return { failed: true, groups: [] };
    }
    const next: ManagedGroup[] = [];
    for (const t of tournaments) {
      try {
        const gallery = await fetchGallery(t.slug);
        if (gallery.canManage) {
          next.push({ slug: t.slug, title: t.title || gallery.title, eventDate: t.eventDate, photos: gallery.photos });
        }
      } catch {
        // Tournaments the caller cannot manage are skipped.
      }
    }
    return { failed: false, groups: next };
  }

  useEffect(() => {
    let cancelled = false;
    void loadGroups().then((result) => {
      if (cancelled) return;
      setFailed(result.failed);
      setGroups(result.groups);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const all = (groups ?? []).flatMap((g) => g.photos.map((p) => ({ slug: g.slug, photo: p })));
  const chosen = all.filter((item) => selected.includes(item.photo.id));
  const chosenBytes = chosen.reduce((sum, item) => sum + (item.photo.bytes ?? 0), 0);
  const mb = (bytes: number) => (bytes / (1024 * 1024)).toFixed(2).replace('.', ',') + ' MB';
  const allSelected = all.length > 0 && all.every((item) => selected.includes(item.photo.id));

  const toggle = (id: string) => setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  const toggleGroup = (g: ManagedGroup) => {
    const ids = g.photos.map((p) => p.id);
    const every = ids.length > 0 && ids.every((id) => selected.includes(id));
    setSelected((prev) => (every ? prev.filter((id) => !ids.includes(id)) : [...prev, ...ids.filter((id) => !prev.includes(id))]));
  };

  async function deleteSelected() {
    setBusy(true);
    setError(null);
    let count = 0;
    let bytes = 0;
    for (const item of chosen) {
      try {
        await deletePhoto(item.slug, item.photo.id);
        count += 1;
        bytes += item.photo.bytes ?? 0;
      } catch {
        setError(copy.photoErrDelete);
      }
    }
    setBusy(false);
    setConfirm(false);
    setSelected([]);
    if (count > 0) setFreed({ count, bytes });
    await load();
  }

  async function toggleGps(slug: string, photo: GalleryPhoto) {
    try {
      await updatePhoto(slug, photo.id, { showGpsPublic: !photo.showGpsPublic });
      await load();
    } catch {
      setError(copy.photoErrUpload);
    }
  }

  return (
    <div data-app-page="photos" className="pp-photo-manage">
      <div className="pp-app-back">
        <button type="button" className="pp-pill" data-app-back="1" onClick={onBack}>
          {copy.photoBackToStatus}
        </button>
      </div>
      <section className="pp-card">
        <div className="pp-photo-title">{copy.photoManageTitle}</div>
        <p className="pp-photo-sub">{copy.photoManageIntro}</p>
        {freed ? (
          <p className="pp-photo-freed" data-freed-banner="1">
            {copy.photoFreed.replace('{n}', String(freed.count)).replace('{size}', mb(freed.bytes))}
          </p>
        ) : null}
        {failed ? <p className="pp-hint">{copy.photoLoadFailed}</p> : null}
        {groups === null ? <p className="pp-hint">{copy.photoLoading}</p> : null}
        {groups !== null && !failed && all.length === 0 ? <p className="pp-hint" data-photos-empty="1">{copy.photoManageEmpty}</p> : null}
        {all.length > 0 ? (
          <label className="pp-photo-select-all">
            <input
              type="checkbox"
              data-photos-select-all="1"
              checked={allSelected}
              onChange={() => setSelected(allSelected ? [] : all.map((item) => item.photo.id))}
            />
            {copy.photoSelectAll}
          </label>
        ) : null}
        <div className="pp-photo-manage-groups">
          {(groups ?? []).filter((g) => g.photos.length > 0).map((g) => {
            const ids = g.photos.map((p) => p.id);
            const every = ids.every((id) => selected.includes(id));
            const bytes = g.photos.reduce((sum, p) => sum + (p.bytes ?? 0), 0);
            const date = g.eventDate.split('-').reverse().join('.');
            return (
              <div key={g.slug} className="pp-photo-manage-group" data-manage-tournament={g.slug}>
                <div className="pp-photo-manage-group-head">
                  <label>
                    <input type="checkbox" data-manage-tournament-check={g.slug} checked={every} onChange={() => toggleGroup(g)} />
                    <span>{g.title}</span>
                  </label>
                  <span className="pp-photo-sub">{date + ' · ' + g.photos.length + ' ' + copy.photoCountLabel + ' · ' + mb(bytes)}</span>
                </div>
                <div className="pp-photo-manage-grid">
                  {g.photos.map((p, index) => {
                    const on = selected.includes(p.id);
                    const thumbSrc = failedThumbs.has(p.id) ? p.url : photoThumbnailUrl(p.url);
                    return (
                      <div key={p.id} className={'pp-photo-manage-item' + (on ? ' is-selected' : '')} data-manage-photo={p.id}>
                        <label className="pp-photo-manage-thumb">
                          <img
                            src={thumbSrc}
                            alt={p.caption ?? copy.photoAlt.replace('{n}', String(index + 1))}
                            loading="lazy"
                            decoding="async"
                            onError={() => {
                              if (thumbSrc !== p.url) {
                                setFailedThumbs((prev) => {
                                  if (prev.has(p.id)) return prev;
                                  const next = new Set(prev);
                                  next.add(p.id);
                                  return next;
                                });
                              }
                            }}
                          />
                          <input
                            type="checkbox"
                            data-manage-photo-check={p.id}
                            checked={on}
                            onChange={() => toggle(p.id)}
                            aria-label={copy.photoSelectOne.replace('{name}', g.title + ' ' + String(index + 1))}
                          />
                        </label>
                        <div className="pp-photo-manage-label">{copy.photoItemLabel.replace('{n}', String(index + 1))}</div>
                        {p.takenAt ? <div className="pp-photo-sub">{'📅 ' + (formatTakenAt(p.takenAt, locale) ?? '')}</div> : null}
                        <PhotoMeta copy={copy} locale={locale} photo={{ ...p, takenAt: null }} manager />
                        {typeof p.gpsLat === 'number' ? (
                          <label className="pp-photo-gps-toggle">
                            <input type="checkbox" checked={p.showGpsPublic} onChange={() => void toggleGps(g.slug, p)} data-photo-gps-toggle={p.id} />
                            <span>{copy.photoGpsToggle}</span>
                          </label>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
        {all.length > 0 ? (
          <div className="pp-photo-manage-actions">
            <button
              type="button"
              className="pp-pill is-active"
              data-photos-delete="1"
              disabled={chosen.length === 0 || busy}
              onClick={() => setConfirm(true)}
            >
              {copy.photoDeleteSelected + ' (' + chosen.length + ')'}
            </button>
            <span className="pp-photo-sub" data-photos-selection="1">{chosen.length + ' ' + copy.photoSelected + ' · ' + mb(chosenBytes)}</span>
          </div>
        ) : null}
        {confirm && chosen.length > 0 ? (
          <div className="pp-photo-confirm" role="alertdialog" data-photos-confirm="1">
            <div>{copy.photoDeleteConfirmMany.replace('{n}', String(chosen.length)).replace('{size}', mb(chosenBytes))}</div>
            <div className="pp-photo-confirm-buttons">
              <button type="button" className="pp-pill is-active" data-photos-confirm-yes="1" disabled={busy} onClick={() => void deleteSelected()}>
                {copy.photoDeleteYes}
              </button>
              <button type="button" className="pp-pill" data-photos-confirm-no="1" onClick={() => setConfirm(false)}>
                {copy.photoCancel}
              </button>
            </div>
          </div>
        ) : null}
        {error ? <p className="pp-photo-error" role="alert">{error}</p> : null}
      </section>
    </div>
  );
}
