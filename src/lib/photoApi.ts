import { isPrivateViewKey } from './privateTestKey.ts';

export interface GalleryPhoto {
  id: string;
  url: string;
  caption: string | null;
  width: number | null;
  height: number | null;
  bytes: number | null;
  takenAt: string | null;
  showGpsPublic: boolean;
  createdAt: string;
  cameraModel?: string | null;
  gpsLat?: number;
  gpsLng?: number;
}

export interface GalleryResponse {
  slug: string;
  title: string;
  canManage: boolean;
  cloudinaryConfigured: boolean;
  photos: GalleryPhoto[];
}

export type PhotoApiError =
  | 'unauthorized'
  | 'not_found'
  | 'cloudinary_not_configured'
  | 'rate_limited'
  | 'invalid'
  | 'network'
  | 'upload_failed'
  | 'delete_failed';

export class PhotoApiFailure extends Error {
  constructor(readonly code: PhotoApiError) {
    super(code);
  }
}

const CLOUDINARY_DELIVERY = /^https:\/\/res\.cloudinary\.com\/[A-Za-z0-9_-]{1,64}\/image\/upload\//;

export function isCloudinaryDeliveryUrl(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 512 && CLOUDINARY_DELIVERY.test(value);
}

function parsePhoto(raw: unknown): GalleryPhoto | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== 'string' || !isCloudinaryDeliveryUrl(r.url)) return null;
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const photo: GalleryPhoto = {
    id: r.id,
    url: r.url,
    caption: typeof r.caption === 'string' ? r.caption : null,
    width: num(r.width),
    height: num(r.height),
    bytes: num(r.bytes),
    takenAt: typeof r.takenAt === 'string' ? r.takenAt : null,
    showGpsPublic: r.showGpsPublic === true,
    createdAt: typeof r.createdAt === 'string' ? r.createdAt : '',
  };
  if ('cameraModel' in r) photo.cameraModel = typeof r.cameraModel === 'string' ? r.cameraModel : null;
  const lat = num(r.gpsLat);
  const lng = num(r.gpsLng);
  if (lat !== null && lng !== null) {
    photo.gpsLat = lat;
    photo.gpsLng = lng;
  }
  return photo;
}

async function readJson(response: Response): Promise<Record<string, unknown> | null> {
  try {
    const value: unknown = await response.json();
    return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function errorFor(status: number, body: Record<string, unknown> | null): PhotoApiError {
  if (body?.error === 'cloudinary_not_configured') return 'cloudinary_not_configured';
  if (status === 401 || status === 403) return 'unauthorized';
  if (status === 404) return 'not_found';
  if (status === 429) return 'rate_limited';
  if (status === 400 || status === 409) return 'invalid';
  return 'network';
}

function base(slug: string): string {
  return `/api/t/${encodeURIComponent(slug)}/photos`;
}

export async function fetchGallery(slug: string, testKey?: string | null): Promise<GalleryResponse> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (isPrivateViewKey(testKey)) headers['X-Test-Key'] = testKey;
  let response: Response;
  try {
    response = await fetch(base(slug), { method: 'GET', credentials: 'same-origin', headers, cache: 'no-store' });
  } catch {
    throw new PhotoApiFailure('network');
  }
  const body = await readJson(response);
  if (!response.ok || !body) throw new PhotoApiFailure(errorFor(response.status, body));
  const photos = Array.isArray(body.photos) ? body.photos.map(parsePhoto).filter((p): p is GalleryPhoto => p !== null) : [];
  return {
    slug: typeof body.slug === 'string' ? body.slug : slug,
    title: typeof body.title === 'string' ? body.title : '',
    canManage: body.canManage === true,
    cloudinaryConfigured: body.cloudinaryConfigured === true,
    photos,
  };
}

interface SignedUpload {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  folder: string;
  publicId: string;
  allowedFormats: string;
  signature: string;
  uploadUrl: string;
}

async function requestSignature(slug: string): Promise<SignedUpload> {
  let response: Response;
  try {
    response = await fetch(`${base(slug)}/sign`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: '{}',
    });
  } catch {
    throw new PhotoApiFailure('network');
  }
  const body = await readJson(response);
  if (!response.ok || !body) throw new PhotoApiFailure(errorFor(response.status, body));
  const s = body as unknown as SignedUpload;
  if (
    typeof s.cloudName !== 'string' || typeof s.apiKey !== 'string' || typeof s.signature !== 'string' ||
    typeof s.folder !== 'string' || typeof s.publicId !== 'string' || typeof s.timestamp !== 'number' ||
    !/^[A-Za-z0-9_-]{1,64}$/.test(s.cloudName)
  ) {
    throw new PhotoApiFailure('invalid');
  }
  return s;
}

export interface UploadMetadata {
  takenAt: string | null;
  cameraModel: string | null;
  gpsLat: number | null;
  gpsLng: number | null;
  width: number;
  height: number;
}

/** Signs, uploads the compressed WebP straight to Cloudinary, then records metadata in D1. */
export async function uploadPhoto(slug: string, blob: Blob, meta: UploadMetadata): Promise<GalleryPhoto | null> {
  const signed = await requestSignature(slug);
  const form = new FormData();
  form.append('file', blob, `${signed.publicId}.webp`);
  form.append('api_key', signed.apiKey);
  form.append('timestamp', String(signed.timestamp));
  form.append('signature', signed.signature);
  form.append('folder', signed.folder);
  form.append('public_id', signed.publicId);
  form.append('allowed_formats', signed.allowedFormats || 'webp');
  let uploaded: Record<string, unknown> | null;
  try {
    const response = await fetch(`https://api.cloudinary.com/v1_1/${signed.cloudName}/image/upload`, { method: 'POST', body: form });
    uploaded = await readJson(response);
    if (!response.ok || !uploaded) throw new PhotoApiFailure('upload_failed');
  } catch (error) {
    if (error instanceof PhotoApiFailure) throw error;
    throw new PhotoApiFailure('upload_failed');
  }
  const url = uploaded.secure_url;
  if (!isCloudinaryDeliveryUrl(url)) throw new PhotoApiFailure('upload_failed');
  let response: Response;
  try {
    response = await fetch(base(slug), {
      method: 'POST',
      credentials: 'same-origin',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url,
        publicId: signed.publicId,
        mimeType: 'image/webp',
        width: typeof uploaded.width === 'number' ? uploaded.width : meta.width,
        height: typeof uploaded.height === 'number' ? uploaded.height : meta.height,
        bytes: typeof uploaded.bytes === 'number' ? uploaded.bytes : blob.size,
        takenAt: meta.takenAt,
        cameraModel: meta.cameraModel,
        gpsLat: meta.gpsLat,
        gpsLng: meta.gpsLng,
      }),
    });
  } catch {
    throw new PhotoApiFailure('network');
  }
  const body = await readJson(response);
  if (!response.ok) throw new PhotoApiFailure(errorFor(response.status, body));
  return body ? parsePhoto(body.photo) : null;
}

export async function updatePhoto(slug: string, id: string, patch: { showGpsPublic?: boolean; caption?: string | null }): Promise<void> {
  let response: Response;
  try {
    response = await fetch(`${base(slug)}/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      credentials: 'same-origin',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
  } catch {
    throw new PhotoApiFailure('network');
  }
  if (!response.ok) throw new PhotoApiFailure(errorFor(response.status, await readJson(response)));
}

export async function deletePhoto(slug: string, id: string): Promise<void> {
  let response: Response;
  try {
    response = await fetch(`${base(slug)}/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    });
  } catch {
    throw new PhotoApiFailure('network');
  }
  if (!response.ok) throw new PhotoApiFailure(errorFor(response.status, await readJson(response)));
}
