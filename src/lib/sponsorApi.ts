import { prepareSponsorLogo, type PreparedSponsorLogo } from '../photos/compress.ts';
import { isSafeSponsorLogoUrl, sponsorHref, type ManagedSponsor } from './sponsors.ts';

export type SponsorApiError =
  | 'unauthorized'
  | 'not_found'
  | 'cloudinary_not_configured'
  | 'migration_pending'
  | 'invalid_sponsor_name'
  | 'invalid_sponsor_tagline'
  | 'invalid_sponsor_link'
  | 'invalid_logo_url'
  | 'sponsor_limit_reached'
  | 'rate_limited'
  | 'upload_failed'
  | 'unavailable';

export interface ClubSponsorsResponse {
  canManageClub: boolean;
  cloudinaryConfigured: boolean;
  sponsors: ManagedSponsor[];
}

export interface TournamentSponsorsResponse {
  slug: string;
  canManage: boolean;
  canManageClub: boolean;
  cloudinaryConfigured: boolean;
  clubSponsors: ManagedSponsor[];
  tournamentSponsors: ManagedSponsor[];
}

interface SignedUpload {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  folder: string;
  publicId: string;
  allowedFormats: 'webp';
  signature: string;
  uploadUrl: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseManagedSponsor(raw: unknown): ManagedSponsor | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || typeof raw.name !== 'string' || !isSafeSponsorLogoUrl(raw.url)) {
    return null;
  }
  const scope = raw.scope === 'tournament' ? 'tournament' : 'club';
  return {
    id: raw.id,
    scope,
    tournamentId: typeof raw.tournamentId === 'string' ? raw.tournamentId : null,
    name: raw.name,
    tagline: typeof raw.tagline === 'string' ? raw.tagline : null,
    linkUrl: sponsorHref(typeof raw.linkUrl === 'string' ? raw.linkUrl : null),
    url: raw.url,
    width: typeof raw.width === 'number' ? raw.width : null,
    height: typeof raw.height === 'number' ? raw.height : null,
    bytes: typeof raw.bytes === 'number' ? raw.bytes : null,
    sortOrder: typeof raw.sortOrder === 'number' ? raw.sortOrder : 0,
    defaultVisible: raw.defaultVisible !== false,
    ...(typeof raw.visibleForTournament === 'boolean' ? { visibleForTournament: raw.visibleForTournament } : {}),
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : '',
  };
}

function mapHttpError(status: number, body: unknown): SponsorApiError {
  const code = isRecord(body) && typeof body.error === 'string' ? body.error : '';
  if (code === 'sponsors_migration_pending') return 'migration_pending';
  if (code === 'cloudinary_not_configured') return 'cloudinary_not_configured';
  if (code === 'invalid_sponsor_name') return 'invalid_sponsor_name';
  if (code === 'invalid_sponsor_tagline') return 'invalid_sponsor_tagline';
  if (code === 'invalid_sponsor_link') return 'invalid_sponsor_link';
  if (code === 'invalid_logo_url') return 'invalid_logo_url';
  if (code === 'sponsor_limit_reached') return 'sponsor_limit_reached';
  if (status === 401 || status === 403) return 'unauthorized';
  if (status === 404) return 'not_found';
  if (status === 429) return 'rate_limited';
  return 'unavailable';
}

async function readJsonSafe(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

export async function fetchClubSponsors(
  fetchImpl: typeof fetch = fetch,
): Promise<{ ok: true; data: ClubSponsorsResponse } | { ok: false; error: SponsorApiError }> {
  try {
    const response = await fetchImpl('/api/sponsors', { credentials: 'same-origin' });
    const body = await readJsonSafe(response);
    if (!response.ok || !isRecord(body)) {
      return { ok: false, error: mapHttpError(response.status, body) };
    }
    const sponsors = Array.isArray(body.sponsors)
      ? body.sponsors.map(parseManagedSponsor).filter((item): item is ManagedSponsor => item !== null)
      : [];
    return {
      ok: true,
      data: {
        canManageClub: body.canManageClub === true,
        cloudinaryConfigured: body.cloudinaryConfigured === true,
        sponsors,
      },
    };
  } catch {
    return { ok: false, error: 'unavailable' };
  }
}

export async function fetchTournamentSponsors(
  slug: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ ok: true; data: TournamentSponsorsResponse } | { ok: false; error: SponsorApiError }> {
  try {
    const response = await fetchImpl(`/api/t/${encodeURIComponent(slug)}/sponsors`, { credentials: 'same-origin' });
    const body = await readJsonSafe(response);
    if (!response.ok || !isRecord(body)) {
      return { ok: false, error: mapHttpError(response.status, body) };
    }
    const clubSponsors = Array.isArray(body.clubSponsors)
      ? body.clubSponsors.map(parseManagedSponsor).filter((item): item is ManagedSponsor => item !== null)
      : [];
    const tournamentSponsors = Array.isArray(body.tournamentSponsors)
      ? body.tournamentSponsors.map(parseManagedSponsor).filter((item): item is ManagedSponsor => item !== null)
      : [];
    return {
      ok: true,
      data: {
        slug: typeof body.slug === 'string' ? body.slug : slug,
        canManage: body.canManage === true,
        canManageClub: body.canManageClub === true,
        cloudinaryConfigured: body.cloudinaryConfigured === true,
        clubSponsors,
        tournamentSponsors,
      },
    };
  } catch {
    return { ok: false, error: 'unavailable' };
  }
}

async function uploadPreparedLogoToCloudinary(
  signUrl: string,
  prepared: PreparedSponsorLogo,
  fetchImpl: typeof fetch = fetch,
): Promise<{ ok: true; url: string; publicId: string } | { ok: false; error: SponsorApiError }> {
  const signRes = await fetchImpl(signUrl, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  });
  const signBody = await readJsonSafe(signRes);
  if (!signRes.ok || !isRecord(signBody) || typeof signBody.uploadUrl !== 'string' || typeof signBody.signature !== 'string') {
    return { ok: false, error: mapHttpError(signRes.status, signBody) };
  }
  const signed = signBody as unknown as SignedUpload;
  const form = new FormData();
  form.append('file', prepared.blob, `${signed.publicId}.webp`);
  form.append('api_key', signed.apiKey);
  form.append('timestamp', String(signed.timestamp));
  form.append('folder', signed.folder);
  form.append('public_id', signed.publicId);
  form.append('allowed_formats', signed.allowedFormats);
  form.append('signature', signed.signature);

  const cloudRes = await fetchImpl(signed.uploadUrl, { method: 'POST', body: form });
  const cloudBody = await readJsonSafe(cloudRes);
  if (!cloudRes.ok || !isRecord(cloudBody) || typeof cloudBody.secure_url !== 'string') {
    return { ok: false, error: 'upload_failed' };
  }
  return { ok: true, url: cloudBody.secure_url, publicId: signed.publicId };
}

export interface SaveSponsorInput {
  scope: 'club' | 'tournament';
  slug?: string;
  name: string;
  tagline: string;
  linkUrl: string;
  defaultVisible?: boolean;
  file: File;
}

export async function createSponsorWithUpload(
  input: SaveSponsorInput,
  fetchImpl: typeof fetch = fetch,
): Promise<{ ok: true; sponsor: ManagedSponsor } | { ok: false; error: SponsorApiError }> {
  const prepared = await prepareSponsorLogo(input.file);
  const base = input.scope === 'club' ? '/api/sponsors' : `/api/t/${encodeURIComponent(input.slug ?? '')}/sponsors`;
  const uploaded = await uploadPreparedLogoToCloudinary(`${base}/sign`, prepared, fetchImpl);
  if (!uploaded.ok) return uploaded;

  const res = await fetchImpl(base, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: input.name,
      tagline: input.tagline,
      linkUrl: input.linkUrl,
      defaultVisible: input.defaultVisible !== false,
      url: uploaded.url,
      publicId: uploaded.publicId,
      width: prepared.width,
      height: prepared.height,
      bytes: prepared.compressedBytes,
      mimeType: 'image/webp',
    }),
  });
  const body = await readJsonSafe(res);
  if (!res.ok || !isRecord(body)) {
    return { ok: false, error: mapHttpError(res.status, body) };
  }
  const sponsor = parseManagedSponsor(body.sponsor);
  if (!sponsor) return { ok: false, error: 'unavailable' };
  return { ok: true, sponsor };
}

export async function updateSponsorApi(
  args: {
    scope: 'club' | 'tournament';
    slug?: string;
    id: string;
    name?: string;
    tagline?: string;
    linkUrl?: string;
    defaultVisible?: boolean;
    file?: File | null;
  },
  fetchImpl: typeof fetch = fetch,
): Promise<{ ok: true; sponsor: ManagedSponsor } | { ok: false; error: SponsorApiError }> {
  const base = args.scope === 'club' ? '/api/sponsors' : `/api/t/${encodeURIComponent(args.slug ?? '')}/sponsors`;
  const patch: Record<string, unknown> = {};
  if (args.name !== undefined) patch.name = args.name;
  if (args.tagline !== undefined) patch.tagline = args.tagline;
  if (args.linkUrl !== undefined) patch.linkUrl = args.linkUrl;
  if (args.defaultVisible !== undefined) patch.defaultVisible = args.defaultVisible;

  if (args.file) {
    const prepared = await prepareSponsorLogo(args.file);
    const uploaded = await uploadPreparedLogoToCloudinary(`${base}/sign`, prepared, fetchImpl);
    if (!uploaded.ok) return uploaded;
    patch.url = uploaded.url;
    patch.publicId = uploaded.publicId;
    patch.width = prepared.width;
    patch.height = prepared.height;
    patch.bytes = prepared.compressedBytes;
    patch.mimeType = 'image/webp';
  }

  const res = await fetchImpl(`${base}/${encodeURIComponent(args.id)}`, {
    method: 'PATCH',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  const body = await readJsonSafe(res);
  if (!res.ok || !isRecord(body)) {
    return { ok: false, error: mapHttpError(res.status, body) };
  }
  const sponsor = parseManagedSponsor(body.sponsor);
  if (!sponsor) return { ok: false, error: 'unavailable' };
  return { ok: true, sponsor };
}

export async function deleteSponsorApi(
  args: { scope: 'club' | 'tournament'; slug?: string; id: string },
  fetchImpl: typeof fetch = fetch,
): Promise<{ ok: true } | { ok: false; error: SponsorApiError }> {
  const base = args.scope === 'club' ? '/api/sponsors' : `/api/t/${encodeURIComponent(args.slug ?? '')}/sponsors`;
  try {
    const res = await fetchImpl(`${base}/${encodeURIComponent(args.id)}`, {
      method: 'DELETE',
      credentials: 'same-origin',
    });
    const body = await readJsonSafe(res);
    if (!res.ok) return { ok: false, error: mapHttpError(res.status, body) };
    return { ok: true };
  } catch {
    return { ok: false, error: 'unavailable' };
  }
}

export async function reorderClubSponsorsApi(
  ids: readonly string[],
  fetchImpl: typeof fetch = fetch,
): Promise<{ ok: true } | { ok: false; error: SponsorApiError }> {
  try {
    const res = await fetchImpl('/api/sponsors/reorder', {
      method: 'PUT',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids }),
    });
    const body = await readJsonSafe(res);
    if (!res.ok) return { ok: false, error: mapHttpError(res.status, body) };
    return { ok: true };
  } catch {
    return { ok: false, error: 'unavailable' };
  }
}

export async function setTournamentSponsorVisibilityApi(
  slug: string,
  sponsorId: string,
  visible: boolean,
  fetchImpl: typeof fetch = fetch,
): Promise<{ ok: true } | { ok: false; error: SponsorApiError }> {
  try {
    const res = await fetchImpl(`/api/t/${encodeURIComponent(slug)}/sponsors/visibility`, {
      method: 'PUT',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sponsorId, visible }),
    });
    const body = await readJsonSafe(res);
    if (!res.ok) return { ok: false, error: mapHttpError(res.status, body) };
    return { ok: true };
  } catch {
    return { ok: false, error: 'unavailable' };
  }
}
