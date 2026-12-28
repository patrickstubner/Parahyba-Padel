import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import type { CopyBundle, Locale } from '../i18n.ts';
import {
  PhotoApiFailure,
  deletePhoto,
  fetchGallery,
  photoThumbnailUrl,
  updatePhoto,
  uploadPhoto,
  type GalleryPhoto,
  type GalleryResponse,
} from '../lib/photoApi.ts';
import { PhotoPrepareFailure, formatPhotoSize, preparePhotoForUpload } from '../photos/compress.ts';

interface PhotoGalleryProps {
  copy: CopyBundle;
  locale: Locale;
  slug: string;
  /** Organizer context: shows upload panel and management controls when the server confirms canManage. */
  organizer: boolean;
  testKey?: string | null;
  onToast?: (message: string) => void;
}

export function formatTakenAt(value: string | null, locale: Locale): string | null {
  if (!value) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value);
  if (!m) return null;
  void locale;
  return `${m[3]}.${m[2]}.${m[1]} ${m[4]}:${m[5]}`;
}

export function gpsMapUrl(lat: number, lng: number): string {
  return `https://www.openstreetmap.org/?mlat=${lat.toFixed(6)}&mlon=${lng.toFixed(6)}#map=17/${lat.toFixed(6)}/${lng.toFixed(6)}`;
}

function errorText(copy: CopyBundle, error: unknown): string {
  if (error instanceof PhotoPrepareFailure) {
    switch (error.code) {
      case 'unsupported_type':
        return copy.photoErrType;
      case 'too_large':
        return copy.photoErrTooLarge;
      case 'dimensions_too_large':
        return copy.photoErrDimensions;
      case 'compressed_too_large':
        return copy.photoErrCompressed;
      default:
        return copy.photoErrRead;
    }
  }
  if (error instanceof PhotoApiFailure) {
    switch (error.code) {
      case 'cloudinary_not_configured':
        return copy.photoNotConfigured;
      case 'unauthorized':
        return copy.photoErrUnauthorized;
      case 'rate_limited':
        return copy.photoErrRate;
      default:
        return copy.photoErrUpload;
    }
  }
  return copy.photoErrUpload;
}

export function PhotoMeta({ copy, locale, photo, manager }: { copy: CopyBundle; locale: Locale; photo: GalleryPhoto; manager: boolean }) {
  const taken = formatTakenAt(photo.takenAt, locale);
  const hasGps = typeof photo.gpsLat === 'number' && typeof photo.gpsLng === 'number';
  if (!taken && !hasGps && !(manager && photo.cameraModel)) return null;
  return (
    <div className="pp-photo-meta" data-photo-meta="1">
      {taken ? <div data-photo-date="1">{'📅 ' + copy.photoTaken + ' ' + taken}</div> : null}
      {hasGps ? (
        <div data-photo-gps="1">
          {'📍 '}
          <a href={gpsMapUrl(photo.gpsLat as number, photo.gpsLng as number)} target="_blank" rel="noopener noreferrer">
            {'GPS ' + (photo.gpsLat as number).toFixed(5) + ', ' + (photo.gpsLng as number).toFixed(5)}
          </a>
          {manager && !photo.showGpsPublic ? <span className="pp-photo-hidden">{' · ' + copy.photoGpsHidden}</span> : null}
        </div>
      ) : null}
      {manager && photo.cameraModel ? <div data-photo-camera="1">{'📷 ' + photo.cameraModel}</div> : null}
    </div>
  );
}

export function PhotoGallery({ copy, locale, slug, organizer, testKey = null, onToast }: PhotoGalleryProps) {
  const [data, setData] = useState<GalleryResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<GalleryPhoto | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [failedThumbs, setFailedThumbs] = useState<ReadonlySet<string>>(() => new Set());
  const inputRef = useRef<HTMLInputElement | null>(null);

  const reload = useCallback(async () => {
    try {
      const next = await fetchGallery(slug, testKey);
      setData(next);
      setLoadError(null);
    } catch (error) {
      setData(null);
      if (error instanceof PhotoApiFailure && error.code === 'not_found') {
        setLoadError(null);
      } else {
        setLoadError(copy.photoLoadFailed);
      }
    }
  }, [slug, testKey, copy.photoLoadFailed]);

  useEffect(() => {
    let cancelled = false;
    void fetchGallery(slug, testKey).then(
      (next) => {
        if (cancelled) return;
        setData(next);
        setLoadError(null);
      },
      (error: unknown) => {
        if (cancelled) return;
        setData(null);
        setLoadError(error instanceof PhotoApiFailure && error.code === 'not_found' ? null : copy.photoLoadFailed);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [slug, testKey, copy.photoLoadFailed]);

  useEffect(() => {
    if (!lightbox) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setLightbox(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightbox]);

  const canManage = organizer && data?.canManage === true;

  async function onFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (files.length === 0) return;
    setBusy(true);
    setUploadError(null);
    let done = 0;
    const notes: string[] = [];
    for (let i = 0; i < files.length; i += 1) {
      const file = files[i];
      if (!file) continue;
      setProgress(copy.photoProgress.replace('{n}', String(i + 1)).replace('{total}', String(files.length)));
      try {
        const prepared = await preparePhotoForUpload(file);
        await uploadPhoto(slug, prepared.blob, {
          takenAt: prepared.exif.takenAt,
          cameraModel: prepared.exif.cameraModel,
          gpsLat: prepared.exif.gpsLat,
          gpsLng: prepared.exif.gpsLng,
          width: prepared.width,
          height: prepared.height,
        });
        done += 1;
        const meta = prepared.exif.gpsLat !== null ? copy.photoMetaDateGps : prepared.exif.takenAt ? copy.photoMetaDate : copy.photoMetaNone;
        notes.push(
          copy.photoCompressed
            .replace('{before}', formatPhotoSize(prepared.originalBytes, locale))
            .replace('{after}', formatPhotoSize(prepared.compressedBytes, locale)) + ' · ' + meta,
        );
      } catch (error) {
        setUploadError(errorText(copy, error));
        if (error instanceof PhotoApiFailure && (error.code === 'cloudinary_not_configured' || error.code === 'unauthorized')) break;
      }
    }
    setProgress(null);
    setBusy(false);
    if (done > 0) {
      setNote(notes[notes.length - 1] ?? null);
      onToast?.(copy.photoUploaded.replace('{n}', String(done)));
      await reload();
    }
  }

  async function toggleGps(photo: GalleryPhoto) {
    try {
      await updatePhoto(slug, photo.id, { showGpsPublic: !photo.showGpsPublic });
      await reload();
    } catch {
      setUploadError(copy.photoErrUpload);
    }
  }

  async function remove(photo: GalleryPhoto) {
    try {
      await deletePhoto(slug, photo.id);
      setConfirmId(null);
      onToast?.(copy.photoDeleted);
      await reload();
    } catch {
      setUploadError(copy.photoErrDelete);
    }
  }

  if (!data && !loadError) return null;
  if (!data) {
    return organizer ? (
      <section className="pp-card pp-photo-gallery" data-photo-gallery="1">
        <p className="pp-hint">{loadError}</p>
      </section>
    ) : null;
  }
  if (!canManage && data.photos.length === 0) return null;

  return (
    <section className="pp-card pp-photo-gallery" data-photo-gallery="1">
      <div className="pp-photo-head">
        <div>
          <div className="pp-photo-title">{copy.photoGalleryTitle + ' (' + data.photos.length + ')'}</div>
          <div className="pp-photo-sub">{canManage ? copy.photoGalleryOrganizerHint : copy.photoGalleryPublicHint}</div>
        </div>
        {canManage ? (
          <label className={'pp-pill is-active pp-photo-upload-label' + (busy || !data.cloudinaryConfigured ? ' is-disabled' : '')} data-photo-upload-label="1">
            {'📷 ' + copy.photoAdd}
            <input
              ref={inputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              data-photo-upload="1"
              disabled={busy || !data.cloudinaryConfigured}
              onChange={(event) => void onFiles(event)}
              className="sr-only"
            />
          </label>
        ) : null}
      </div>

      {canManage ? (
        <div className="pp-photo-lgpd" data-photo-lgpd="1" role="note">
          <strong>{copy.photoLgpdTitle}</strong> {copy.photoLgpdNotice}
        </div>
      ) : null}
      {canManage && !data.cloudinaryConfigured ? (
        <p className="pp-photo-setup" data-photo-not-configured="1">{copy.photoNotConfigured}</p>
      ) : null}
      {canManage ? (
        <div className="pp-photo-note" data-photo-compress-note="1" aria-live="polite">
          {progress ? progress : note ? '✓ ' + note : copy.photoCompressHint}
        </div>
      ) : null}
      {uploadError ? <p className="pp-photo-error" role="alert" data-photo-error="1">{uploadError}</p> : null}

      {data.photos.length === 0 ? (
        <p className="pp-hint">{copy.photoEmpty}</p>
      ) : (
        <div className="pp-photo-grid">
          {data.photos.map((photo, index) => {
            const thumbSrc = failedThumbs.has(photo.id) ? photo.url : photoThumbnailUrl(photo.url);
            return (
              <figure key={photo.id} className="pp-photo-card" data-photo-card={photo.id}>
                <button type="button" className="pp-photo-thumb" onClick={() => setLightbox(photo)} aria-label={copy.photoOpen.replace('{n}', String(index + 1))}>
                  <img
                    src={thumbSrc}
                    alt={photo.caption ?? copy.photoAlt.replace('{n}', String(index + 1))}
                    loading="lazy"
                    decoding="async"
                    onError={() => {
                      if (thumbSrc !== photo.url) {
                        setFailedThumbs((prev) => {
                          if (prev.has(photo.id)) return prev;
                          const next = new Set(prev);
                          next.add(photo.id);
                          return next;
                        });
                      }
                    }}
                  />
                  {photo.bytes ? <span className="pp-photo-size">{'WebP · ' + Math.max(1, Math.round(photo.bytes / 1024)) + ' KB'}</span> : null}
                </button>
              {photo.caption ? <figcaption className="pp-photo-caption">{photo.caption}</figcaption> : null}
              <PhotoMeta copy={copy} locale={locale} photo={photo} manager={canManage} />
              {canManage ? (
                <div className="pp-photo-actions">
                  {typeof photo.gpsLat === 'number' ? (
                    <label className="pp-photo-gps-toggle">
                      <input type="checkbox" checked={photo.showGpsPublic} onChange={() => void toggleGps(photo)} data-photo-gps-toggle={photo.id} />
                      <span>{copy.photoGpsToggle}</span>
                    </label>
                  ) : null}
                  {confirmId === photo.id ? (
                    <div className="pp-photo-confirm" role="alertdialog" data-photo-confirm={photo.id}>
                      <span>{copy.photoDeleteConfirmOne}</span>
                      <button type="button" className="pp-pill is-active" data-photo-delete-yes={photo.id} onClick={() => void remove(photo)}>{copy.photoDeleteYes}</button>
                      <button type="button" className="pp-pill" onClick={() => setConfirmId(null)}>{copy.photoCancel}</button>
                    </div>
                  ) : (
                    <button type="button" className="pp-pill" data-photo-delete={photo.id} onClick={() => setConfirmId(photo.id)}>{copy.photoDelete}</button>
                  )}
                </div>
              ) : null}
            </figure>
            );
          })}
        </div>
      )}

      {lightbox ? (
        <div className="pp-photo-lightbox" role="dialog" aria-modal="true" aria-label={copy.photoLightbox} data-photo-lightbox="1" onClick={() => setLightbox(null)}>
          <img src={lightbox.url} alt={lightbox.caption ?? copy.photoLightbox} onClick={(event) => event.stopPropagation()} />
          <button type="button" className="pp-pill" data-photo-lightbox-close="1" onClick={() => setLightbox(null)}>{copy.photoClose}</button>
        </div>
      ) : null}
    </section>
  );
}
