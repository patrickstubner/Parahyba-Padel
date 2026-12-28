import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, rs } from '@rstest/core';
import { COPY } from './i18n.ts';
import { PhotoGallery } from './ui/PhotoGallery.tsx';
import { PhotoManagePage } from './ui/PhotoManagePage.tsx';
import { SystemStatusPage } from './ui/SystemStatusPage.tsx';

const URL_A = 'https://res.cloudinary.com/parahyba/image/upload/v1/parahyba-padel/t1/aaaaaaaa.webp';
const URL_B = 'https://res.cloudinary.com/parahyba/image/upload/v1/parahyba-padel/t1/bbbbbbbb.webp';

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

const managerPhoto = {
  id: 'photo-a',
  url: URL_A,
  caption: null,
  width: 1600,
  height: 1200,
  bytes: 204800,
  takenAt: '2026-12-19T18:30:05',
  showGpsPublic: false,
  createdAt: '2026-12-19T21:00:00.000Z',
  cameraModel: 'Apple iPhone 15',
  gpsLat: -7.115,
  gpsLng: -34.88,
};

afterEach(() => {
  rs.unstubAllGlobals();
});

describe('photo gallery UI', () => {
  it('renders the public gallery without GPS or management controls', async () => {
    rs.stubGlobal(
      'fetch',
      rs.fn(async () =>
        json({
          slug: 't1',
          title: 'T1',
          canManage: false,
          cloudinaryConfigured: true,
          photos: [{ ...managerPhoto, cameraModel: undefined, gpsLat: undefined, gpsLng: undefined }],
        }),
      ),
    );
    render(<PhotoGallery copy={COPY['pt-BR']} locale="pt-BR" slug="t1" organizer={false} />);
    await waitFor(() => expect(document.querySelector('[data-photo-card="photo-a"]')).not.toBeNull());
    expect(screen.getByText(COPY['pt-BR'].photoGalleryTitle + ' (1)')).toBeInTheDocument();
    expect(document.querySelector('[data-photo-upload]')).toBeNull();
    expect(document.querySelector('[data-photo-lgpd]')).toBeNull();
    expect(document.querySelector('[data-photo-gps]')).toBeNull();
    expect(document.querySelector('[data-photo-delete]')).toBeNull();
    expect(document.querySelector('[data-photo-date="1"]')?.textContent).toContain('19.12.2026 18:30');
    fireEvent.click(document.querySelector('.pp-photo-thumb') as HTMLElement);
    expect(document.querySelector('[data-photo-lightbox="1"]')).not.toBeNull();
  });

  it('shows the LGPD notice in German with ss (never eszett) and in PT-BR for organizers', async () => {
    for (const locale of ['de', 'pt-BR'] as const) {
      rs.stubGlobal(
        'fetch',
        rs.fn(async () => json({ slug: 't1', title: 'T1', canManage: true, cloudinaryConfigured: true, photos: [managerPhoto] })),
      );
      const view = render(<PhotoGallery copy={COPY[locale]} locale={locale} slug="t1" organizer />);
      await waitFor(() => expect(document.querySelector('[data-photo-lgpd="1"]')).not.toBeNull());
      const notice = document.querySelector('[data-photo-lgpd="1"]')?.textContent ?? '';
      expect(notice).toContain(COPY[locale].photoLgpdTitle);
      expect(notice).toContain('LGPD');
      expect(notice).not.toContain('\u00df');
      expect(document.querySelector('[data-photo-upload]')).not.toBeNull();
      expect(document.querySelector('[data-photo-gps="1"]')).not.toBeNull();
      expect(screen.getByText('· ' + COPY[locale].photoGpsHidden)).toBeInTheDocument();
      view.unmount();
    }
    expect(COPY.de.photoLgpdNotice).not.toContain('\u00df');
    const german = Object.entries(COPY.de).filter(([key]) => key.startsWith('photo'));
    for (const [, value] of german) expect(String(value)).not.toContain('\u00df');
  });

  it('stays hidden for spectators when the photos endpoint fails with 404, non-JSON, or a network error', async () => {
    const failures: Array<() => Promise<Response>> = [
      async () => json({ error: 'not_found' }, 404),
      async () => new Response('<html>not json</html>', { status: 200, headers: { 'Content-Type': 'text/html' } }),
      async () => new Response('unavailable', { status: 503 }),
      async () => {
        throw new TypeError('Failed to fetch');
      },
    ];
    for (const fail of failures) {
      rs.stubGlobal('fetch', rs.fn(fail));
      const view = render(<PhotoGallery copy={COPY['pt-BR']} locale="pt-BR" slug="t1" organizer={false} />);
      await waitFor(() => expect(rs.mocked(globalThis.fetch)).toHaveBeenCalled());
      await waitFor(() => expect(document.querySelector('[data-photo-gallery="1"]')).toBeNull());
      expect(screen.queryByText(COPY['pt-BR'].photoLoadFailed)).toBeNull();
      view.unmount();
    }
  });

  it('shows the unconfigured fallback notice and disables upload when Cloudinary is missing', async () => {
    rs.stubGlobal(
      'fetch',
      rs.fn(async () => json({ slug: 't1', title: 'T1', canManage: true, cloudinaryConfigured: false, photos: [] })),
    );
    render(<PhotoGallery copy={COPY.de} locale="de" slug="t1" organizer />);
    await waitFor(() => expect(document.querySelector('[data-photo-not-configured="1"]')).not.toBeNull());
    expect(screen.getByText(COPY.de.photoNotConfigured)).toBeInTheDocument();
    expect((document.querySelector('[data-photo-upload]') as HTMLInputElement).disabled).toBe(true);
  });

  it('toggles GPS visibility for a photo from the gallery', async () => {
    const calls: { url: string; method: string; body: string }[] = [];
    let showGps = false;
    rs.stubGlobal(
      'fetch',
      rs.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = init?.method ?? 'GET';
        calls.push({ url, method, body: String(init?.body ?? '') });
        if (method === 'PATCH') {
          showGps = true;
          return json({ ok: true });
        }
        return json({ slug: 't1', title: 'T1', canManage: true, cloudinaryConfigured: true, photos: [{ ...managerPhoto, showGpsPublic: showGps }] });
      }),
    );
    render(<PhotoGallery copy={COPY.de} locale="de" slug="t1" organizer />);
    await waitFor(() => expect(document.querySelector('[data-photo-gps-toggle="photo-a"]')).not.toBeNull());
    const toggle = document.querySelector('[data-photo-gps-toggle="photo-a"]') as HTMLInputElement;
    expect(toggle.checked).toBe(false);
    fireEvent.click(toggle);
    await waitFor(() => expect((document.querySelector('[data-photo-gps-toggle="photo-a"]') as HTMLInputElement).checked).toBe(true));
    const patch = calls.find((c) => c.method === 'PATCH');
    expect(patch?.url).toBe('/api/t/t1/photos/photo-a');
    expect(JSON.parse(patch?.body ?? '{}')).toEqual({ showGpsPublic: true });
  });

  it('deletes a single photo after confirmation', async () => {
    let deleted = false;
    const deletes: string[] = [];
    rs.stubGlobal(
      'fetch',
      rs.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        if (init?.method === 'DELETE') {
          deletes.push(String(input));
          deleted = true;
          return json({ ok: true });
        }
        return json({ slug: 't1', title: 'T1', canManage: true, cloudinaryConfigured: true, photos: deleted ? [] : [managerPhoto] });
      }),
    );
    render(<PhotoGallery copy={COPY.de} locale="de" slug="t1" organizer />);
    await waitFor(() => expect(document.querySelector('[data-photo-delete="photo-a"]')).not.toBeNull());
    fireEvent.click(document.querySelector('[data-photo-delete="photo-a"]') as HTMLElement);
    expect(document.querySelector('[data-photo-confirm="photo-a"]')).not.toBeNull();
    fireEvent.click(document.querySelector('[data-photo-delete-yes="photo-a"]') as HTMLElement);
    await waitFor(() => expect(deletes).toEqual(['/api/t/t1/photos/photo-a']));
    await waitFor(() => expect(document.querySelector('[data-photo-card="photo-a"]')).toBeNull());
  });
});

describe('photo management page UI', () => {
  it('lists manageable tournament photos, toggles GPS, and deletes the selection after confirmation', async () => {
    const deleted = new Set<string>();
    let gpsOn = false;
    const patches: string[] = [];
    rs.stubGlobal(
      'fetch',
      rs.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = init?.method ?? 'GET';
        if (url === '/api/tournaments') {
          return json({
            tournaments: [
              { id: 't1', slug: 't1', title: 'Copa A', eventDate: '2026-12-19', format: 'americano', status: 'completed', playerCount: 8, groupCount: 0 },
              { id: 't2', slug: 't2', title: 'Foreign', eventDate: '2026-12-20', format: 'americano', status: 'live', playerCount: 8, groupCount: 0 },
            ],
          });
        }
        if (method === 'DELETE') {
          deleted.add(url.split('/').pop() ?? '');
          return json({ ok: true });
        }
        if (method === 'PATCH') {
          patches.push(String(init?.body ?? ''));
          gpsOn = true;
          return json({ ok: true });
        }
        if (url === '/api/t/t2/photos') {
          return json({ slug: 't2', title: 'Foreign', canManage: false, cloudinaryConfigured: true, photos: [{ ...managerPhoto, id: 'photo-x', url: URL_B }] });
        }
        const photos = [
          { ...managerPhoto, showGpsPublic: gpsOn },
          { ...managerPhoto, id: 'photo-b', url: URL_B, gpsLat: undefined, gpsLng: undefined },
        ].filter((p) => !deleted.has(p.id));
        return json({ slug: 't1', title: 'Copa A', canManage: true, cloudinaryConfigured: true, photos });
      }),
    );
    const onBack = rs.fn();
    render(<PhotoManagePage copy={COPY.de} locale="de" onBack={onBack} />);
    await waitFor(() => expect(document.querySelector('[data-manage-photo="photo-a"]')).not.toBeNull());
    expect(screen.getByText(COPY.de.photoManageTitle)).toBeInTheDocument();
    expect(document.querySelector('[data-manage-tournament="t1"]')).not.toBeNull();
    expect(document.querySelector('[data-manage-tournament="t2"]')).toBeNull();
    expect(document.querySelector('[data-manage-photo="photo-x"]')).toBeNull();

    fireEvent.click(document.querySelector('[data-photo-gps-toggle="photo-a"]') as HTMLElement);
    await waitFor(() => expect(patches).toEqual([JSON.stringify({ showGpsPublic: true })]));
    await waitFor(() => expect((document.querySelector('[data-photo-gps-toggle="photo-a"]') as HTMLInputElement).checked).toBe(true));

    fireEvent.click(document.querySelector('[data-manage-photo-check="photo-b"]') as HTMLElement);
    expect(document.querySelector('[data-photos-selection="1"]')?.textContent).toContain('1 ' + COPY.de.photoSelected);
    fireEvent.click(document.querySelector('[data-photos-delete="1"]') as HTMLElement);
    expect(document.querySelector('[data-photos-confirm="1"]')).not.toBeNull();
    fireEvent.click(document.querySelector('[data-photos-confirm-yes="1"]') as HTMLElement);
    await waitFor(() => expect(document.querySelector('[data-freed-banner="1"]')).not.toBeNull());
    expect([...deleted]).toEqual(['photo-b']);
    await waitFor(() => expect(document.querySelector('[data-manage-photo="photo-b"]')).toBeNull());
    expect(document.querySelector('[data-manage-photo="photo-a"]')).not.toBeNull();

    fireEvent.click(document.querySelector('[data-app-back="1"]') as HTMLElement);
    expect(onBack).toHaveBeenCalled();
  });

  it('shows an empty state when there are no manageable photos', async () => {
    rs.stubGlobal('fetch', rs.fn(async () => json({ tournaments: [] })));
    render(<PhotoManagePage copy={COPY['pt-BR']} locale="pt-BR" onBack={() => undefined} />);
    await waitFor(() => expect(document.querySelector('[data-photos-empty="1"]')).not.toBeNull());
  });
});

describe('system status photo management entry', () => {
  it('renders the manage photos button on the Cloudinary card and calls onManagePhotos', async () => {
    rs.stubGlobal('fetch', rs.fn(async () => {
      throw new Error('offline');
    }));
    const onManagePhotos = rs.fn();
    render(<SystemStatusPage copy={COPY.de} locale="de" onBack={() => undefined} onManagePhotos={onManagePhotos} />);
    await waitFor(() => expect(document.querySelector('[data-sys-card="cloudinary"]')).not.toBeNull());
    const button = document.querySelector('[data-sys-card="cloudinary"] [data-sys-manage-photos="1"]') as HTMLElement;
    expect(button).not.toBeNull();
    expect(button.textContent).toContain(COPY.de.photoManageNav);
    fireEvent.click(button);
    expect(onManagePhotos).toHaveBeenCalledTimes(1);
  });
});

describe('gallery thumbnail URLs and fallbacks', () => {
  it('derives lighter 400x300 Cloudinary thumbnail URLs and rejects unexpected or malformed hosts', async () => {
    const { PHOTO_THUMB_TRANSFORM, photoThumbnailUrl } = await import('./lib/photoApi.ts');

    expect(photoThumbnailUrl(URL_A)).toBe(
      `https://res.cloudinary.com/parahyba/image/upload/${PHOTO_THUMB_TRANSFORM}/v1/parahyba-padel/t1/aaaaaaaa.webp`,
    );
    // Versionless legacy upload path is supported too.
    expect(photoThumbnailUrl('https://res.cloudinary.com/parahyba/image/upload/parahyba-padel/t1/legacy.webp')).toBe(
      `https://res.cloudinary.com/parahyba/image/upload/${PHOTO_THUMB_TRANSFORM}/parahyba-padel/t1/legacy.webp`,
    );
    // Idempotent if already transformed.
    const already = `https://res.cloudinary.com/parahyba/image/upload/${PHOTO_THUMB_TRANSFORM}/v1/parahyba-padel/t1/aaaaaaaa.webp`;
    expect(photoThumbnailUrl(already)).toBe(already);

    // Malformed, non-Cloudinary, credentialed, custom-port, query/hash, or traversal URLs stay untouched.
    const unsafe = [
      'http://res.cloudinary.com/parahyba/image/upload/v1/parahyba-padel/t1/a.webp',
      'https://evil.example/parahyba/image/upload/v1/parahyba-padel/t1/a.webp',
      'https://res.cloudinary.com.evil.example/parahyba/image/upload/v1/parahyba-padel/t1/a.webp',
      'https://user:pass@res.cloudinary.com/parahyba/image/upload/v1/parahyba-padel/t1/a.webp',
      'https://res.cloudinary.com:8443/parahyba/image/upload/v1/parahyba-padel/t1/a.webp',
      'https://res.cloudinary.com/parahyba/image/upload/v1/../secret/a.webp',
      'https://res.cloudinary.com/parahyba/image/upload/v1/parahyba-padel/t1/a.webp?foo=1',
      'https://res.cloudinary.com/parahyba/image/upload/w_200,h_200/v1/parahyba-padel/t1/a.webp',
      'data:image/svg+xml,<svg/>',
      'ftp://res.cloudinary.com/parahyba/image/upload/v1/parahyba-padel/t1/a.webp',
      'not a url',
    ];
    for (const candidate of unsafe) {
      expect(photoThumbnailUrl(candidate)).toBe(candidate);
    }
  });

  it('uses thumbnail URL in the gallery grid, falls back to original on error, and keeps the full URL in the lightbox', async () => {
    const { PHOTO_THUMB_TRANSFORM } = await import('./lib/photoApi.ts');
    rs.stubGlobal(
      'fetch',
      rs.fn(async () =>
        json({
          slug: 't1',
          title: 'T1',
          canManage: false,
          cloudinaryConfigured: true,
          photos: [managerPhoto],
        }),
      ),
    );
    render(<PhotoGallery copy={COPY['pt-BR']} locale="pt-BR" slug="t1" organizer={false} />);
    await waitFor(() => expect(document.querySelector('[data-photo-card="photo-a"]')).not.toBeNull());

    const thumbImg = document.querySelector('.pp-photo-thumb img') as HTMLImageElement;
    expect(thumbImg.getAttribute('src')).toBe(
      `https://res.cloudinary.com/parahyba/image/upload/${PHOTO_THUMB_TRANSFORM}/v1/parahyba-padel/t1/aaaaaaaa.webp`,
    );

    // Lightbox must always use the full stored photo URL.
    fireEvent.click(document.querySelector('.pp-photo-thumb') as HTMLElement);
    const lightboxImg = document.querySelector('[data-photo-lightbox="1"] img') as HTMLImageElement;
    expect(lightboxImg.getAttribute('src')).toBe(URL_A);
    fireEvent.click(document.querySelector('[data-photo-lightbox-close="1"]') as HTMLElement);

    // If thumbnail fails to load, the grid tile falls back to the original stored URL.
    fireEvent.error(thumbImg);
    expect(thumbImg.getAttribute('src')).toBe(URL_A);
  });

  it('uses thumbnail URL on the photo management page and falls back to original on error', async () => {
    const { PHOTO_THUMB_TRANSFORM } = await import('./lib/photoApi.ts');
    rs.stubGlobal(
      'fetch',
      rs.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url === '/api/tournaments') {
          return json({
            tournaments: [
              { id: 't1', slug: 't1', title: 'Copa A', eventDate: '2026-12-19', format: 'americano', status: 'completed', playerCount: 8, groupCount: 0 },
            ],
          });
        }
        return json({ slug: 't1', title: 'Copa A', canManage: true, cloudinaryConfigured: true, photos: [managerPhoto] });
      }),
    );
    render(<PhotoManagePage copy={COPY.en} locale="en" onBack={() => undefined} />);
    await waitFor(() => expect(document.querySelector('[data-manage-photo="photo-a"]')).not.toBeNull());

    const manageImg = document.querySelector('.pp-photo-manage-thumb img') as HTMLImageElement;
    expect(manageImg.getAttribute('src')).toBe(
      `https://res.cloudinary.com/parahyba/image/upload/${PHOTO_THUMB_TRANSFORM}/v1/parahyba-padel/t1/aaaaaaaa.webp`,
    );

    fireEvent.error(manageImg);
    expect(manageImg.getAttribute('src')).toBe(URL_A);
  });
});
