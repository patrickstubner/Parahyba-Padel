import { isClientInviteToken } from './inviteToken.ts';

let organizerTournamentSlug: string | null = null;

/**
 * Names the tournament for organizer management by its signed-in creator (private test tournaments,
 * whose creator has no tournament-scoped organizer session). Sent as the X-Tournament-Slug header.
 */
export function setOrganizerTournamentSlug(slug: string | null): void {
  organizerTournamentSlug = slug && /^[a-z0-9-]{1,80}$/.test(slug) ? slug : null;
}

function withSlugHeader(headers: Record<string, string> = {}): Record<string, string> {
  return organizerTournamentSlug ? { ...headers, 'X-Tournament-Slug': organizerTournamentSlug } : { ...headers };
}

export type OrganizerRole = 'owner' | 'co_organizer';
export type OrganizerStatus = 'open' | 'active' | 'revoked' | 'expired';

export interface OrganizerRecord {
  id: string;
  name: string;
  note: string;
  role: OrganizerRole;
  status: OrganizerStatus;
}

export interface InviteSecrets {
  organizerId: string;
  linkToken: string;
  qrToken: string;
  linkExpiresAt: string;
  qrExpiresAt: string;
}

export interface InvitePreview {
  tournamentTitle: string;
  tournamentSlug: string;
  name: string;
  role: OrganizerRole;
  kind: 'link' | 'qr';
}

export type ApiAvailability = 'unknown' | 'ready' | 'unavailable';

const JSON_HEADERS = { 'Content-Type': 'application/json', Accept: 'application/json' };

async function parseJson(response: Response): Promise<Record<string, unknown> | null> {
  try {
    const value: unknown = await response.json();
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      return null;
    }
    return value as Record<string, unknown>;
  } catch {
    return null;
  }
}

function asOrganizer(value: unknown): OrganizerRecord | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }
  const row = value as Record<string, unknown>;
  if (typeof row.id !== 'string' || typeof row.name !== 'string') {
    return null;
  }
  const role = row.role === 'owner' ? 'owner' : 'co_organizer';
  const status =
    row.status === 'active' || row.status === 'revoked' || row.status === 'expired' || row.status === 'open' ? row.status : 'open';
  return {
    id: row.id,
    name: row.name,
    note: typeof row.note === 'string' ? row.note : '',
    role,
    status,
  };
}

export async function probeOrganizerApi(): Promise<boolean> {
  try {
    const response = await fetch('/api/health', { method: 'GET', credentials: 'same-origin', cache: 'no-store' });
    const contentType = response.headers.get('Content-Type') ?? '';
    if (!contentType.toLowerCase().includes('application/json')) {
      return false;
    }
    const body = await parseJson(response);
    return body?.status === 'ok' || body?.status === 'degraded' || response.status === 503;
  } catch {
    return false;
  }
}

export async function fetchSession(): Promise<{ organizer: OrganizerRecord; slug: string; title: string } | null> {
  try {
    const response = await fetch('/api/auth/session', { method: 'GET', credentials: 'include', cache: 'no-store' });
    if (!response.ok) {
      return null;
    }
    const body = await parseJson(response);
    const organizer = asOrganizer(body?.organizer);
    const tournament = body?.tournament;
    if (!organizer || typeof tournament !== 'object' || tournament === null) {
      return null;
    }
    const slug = (tournament as { slug?: unknown }).slug;
    const title = (tournament as { title?: unknown }).title;
    if (typeof slug !== 'string' || typeof title !== 'string') {
      return null;
    }
    return { organizer, slug, title };
  } catch {
    return null;
  }
}

export async function ensureOrganizerSession(input: { slug: string; title: string; ownerName: string }): Promise<boolean> {
  try {
    const response = await fetch('/api/organizers/ensure', {
      method: 'POST',
      credentials: 'include',
      cache: 'no-store',
      headers: withSlugHeader(JSON_HEADERS),
      body: JSON.stringify(input),
    });
    return response.ok;
  } catch {
    return false;
  }
}

export async function listOrganizers(): Promise<OrganizerRecord[] | null> {
  try {
    const response = await fetch('/api/organizers', { method: 'GET', credentials: 'include', cache: 'no-store', headers: withSlugHeader({ Accept: 'application/json' }) });
    if (!response.ok) {
      return null;
    }
    const body = await parseJson(response);
    if (!Array.isArray(body?.organizers)) {
      return null;
    }
    return body.organizers.map(asOrganizer).filter((row): row is OrganizerRecord => row !== null);
  } catch {
    return null;
  }
}

export async function createInvite(name: string, note: string): Promise<{ organizer: OrganizerRecord; secrets: InviteSecrets } | { error: string }> {
  try {
    const response = await fetch('/api/organizers', {
      method: 'POST',
      credentials: 'include',
      cache: 'no-store',
      headers: withSlugHeader(JSON_HEADERS),
      body: JSON.stringify({ name, note }),
    });
    const body = await parseJson(response);
    if (response.status === 429) {
      return { error: 'rate_limited' };
    }
    if (response.status === 409) {
      return { error: 'already_invited' };
    }
    const organizer = asOrganizer(body?.organizer);
    if (!response.ok || !organizer || !isClientInviteToken(body?.linkToken) || !isClientInviteToken(body?.qrToken)) {
      return { error: 'unavailable' };
    }
    return {
      organizer,
      secrets: {
        organizerId: organizer.id,
        linkToken: body.linkToken,
        qrToken: body.qrToken,
        linkExpiresAt: typeof body.linkExpiresAt === 'string' ? body.linkExpiresAt : '',
        qrExpiresAt: typeof body.qrExpiresAt === 'string' ? body.qrExpiresAt : '',
      },
    };
  } catch {
    return { error: 'unavailable' };
  }
}

export async function revokeOrganizer(id: string): Promise<boolean> {
  try {
    const response = await fetch(`/api/organizers/${encodeURIComponent(id)}/revoke`, {
      method: 'POST',
      credentials: 'include',
      cache: 'no-store',
      headers: withSlugHeader(JSON_HEADERS),
      body: '{}',
    });
    return response.ok;
  } catch {
    return false;
  }
}

export async function replaceInvite(id: string): Promise<{ organizer: OrganizerRecord; secrets: InviteSecrets } | null> {
  try {
    const response = await fetch(`/api/organizers/${encodeURIComponent(id)}/replace`, {
      method: 'POST',
      credentials: 'include',
      cache: 'no-store',
      headers: withSlugHeader(JSON_HEADERS),
      body: '{}',
    });
    const body = await parseJson(response);
    const organizer = asOrganizer(body?.organizer);
    if (!response.ok || !organizer || !isClientInviteToken(body?.linkToken) || !isClientInviteToken(body?.qrToken)) {
      return null;
    }
    return {
      organizer,
      secrets: {
        organizerId: organizer.id,
        linkToken: body.linkToken,
        qrToken: body.qrToken,
        linkExpiresAt: typeof body.linkExpiresAt === 'string' ? body.linkExpiresAt : '',
        qrExpiresAt: typeof body.qrExpiresAt === 'string' ? body.qrExpiresAt : '',
      },
    };
  } catch {
    return null;
  }
}

export async function refreshQr(id: string): Promise<{ qrToken: string; qrExpiresAt: string } | null> {
  try {
    const response = await fetch(`/api/organizers/${encodeURIComponent(id)}/qr`, {
      method: 'POST',
      credentials: 'include',
      cache: 'no-store',
      headers: withSlugHeader(JSON_HEADERS),
      body: '{}',
    });
    const body = await parseJson(response);
    if (!response.ok || !isClientInviteToken(body?.qrToken)) {
      return null;
    }
    return { qrToken: body.qrToken, qrExpiresAt: typeof body.qrExpiresAt === 'string' ? body.qrExpiresAt : '' };
  } catch {
    return null;
  }
}

export async function previewInvite(token: string): Promise<InvitePreview | { reason: string }> {
  try {
    const response = await fetch('/api/auth/invite/preview', {
      method: 'POST',
      credentials: 'include',
      cache: 'no-store',
      headers: withSlugHeader(JSON_HEADERS),
      body: JSON.stringify({ token }),
    });
    const body = await parseJson(response);
    if (!response.ok) {
      return { reason: typeof body?.reason === 'string' ? body.reason : 'invalid' };
    }
    const tournament = body?.tournament as { slug?: unknown; title?: unknown } | undefined;
    const organizer = body?.organizer as { name?: unknown; role?: unknown } | undefined;
    if (!tournament || typeof tournament.slug !== 'string' || typeof tournament.title !== 'string' || typeof organizer?.name !== 'string') {
      return { reason: 'invalid' };
    }
    return {
      tournamentSlug: tournament.slug,
      tournamentTitle: tournament.title,
      name: organizer.name,
      role: organizer.role === 'owner' ? 'owner' : 'co_organizer',
      kind: body?.kind === 'qr' ? 'qr' : 'link',
    };
  } catch {
    return { reason: 'unavailable' };
  }
}

export async function redeemInvite(token: string): Promise<InvitePreview | { reason: string }> {
  try {
    const response = await fetch('/api/auth/invite/redeem', {
      method: 'POST',
      credentials: 'include',
      cache: 'no-store',
      headers: withSlugHeader(JSON_HEADERS),
      body: JSON.stringify({ token }),
    });
    const body = await parseJson(response);
    if (!response.ok) {
      return { reason: typeof body?.reason === 'string' ? body.reason : response.status === 429 ? 'rate_limited' : 'invalid' };
    }
    const tournament = body?.tournament as { slug?: unknown; title?: unknown } | undefined;
    const organizer = body?.organizer as { name?: unknown; role?: unknown } | undefined;
    if (!tournament || typeof tournament.slug !== 'string' || typeof tournament.title !== 'string' || typeof organizer?.name !== 'string') {
      return { reason: 'invalid' };
    }
    return {
      tournamentSlug: tournament.slug,
      tournamentTitle: tournament.title,
      name: organizer.name,
      role: organizer.role === 'owner' ? 'owner' : 'co_organizer',
      kind: 'link',
    };
  } catch {
    return { reason: 'unavailable' };
  }
}

export async function logoutOrganizer(): Promise<void> {
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include',
      cache: 'no-store',
      headers: withSlugHeader(JSON_HEADERS),
      body: '{}',
    });
  } catch {
    // Static hosting has no logout endpoint.
  }
}

export function randomClientToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}
