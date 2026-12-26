import { parsePublicTournament, type PublicTournamentPayload } from './publicTournament.ts';
import { isValidSlug } from '../../functions/lib/validation.ts';

export const TOURNAMENT_REFRESH_MS = 15_000;

export type TournamentFetchResult =
  | { kind: 'updated'; payload: PublicTournamentPayload; etag: string }
  | { kind: 'not-modified'; etag: string }
  | { kind: 'missing' }
  | { kind: 'unavailable' };

export function tournamentEtag(version: number): string {
  return `"${version}"`;
}

export function etagMatches(header: string | null, version: number): boolean {
  if (!header) {
    return false;
  }
  const expected = tournamentEtag(version);
  return header
    .split(',')
    .map((part) => part.trim())
    .some((part) => part === expected || part === `W/${expected}` || part === String(version));
}

export function tournamentApiPath(slug: string): string {
  return `/api/t/${encodeURIComponent(slug)}`;
}

export async function fetchTournamentSnapshot(
  slug: string,
  etag: string | null,
  fetchImpl: typeof fetch = fetch,
  testKey: string | null = null,
): Promise<TournamentFetchResult> {
  if (!isValidSlug(slug)) {
    return { kind: 'unavailable' };
  }
  try {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (etag) {
      headers['If-None-Match'] = etag;
    }
    if (testKey && /^[A-Za-z0-9_-]{43}$/.test(testKey)) {
      headers['X-Test-Key'] = testKey;
    }
    const response = await fetchImpl(tournamentApiPath(slug), {
      method: 'GET',
      headers,
      credentials: 'same-origin',
    });
    if (response.status === 304) {
      return { kind: 'not-modified', etag: etag ?? response.headers.get('ETag') ?? '' };
    }
    if (response.status === 404) {
      return { kind: 'missing' };
    }
    if (!response.ok) {
      return { kind: 'unavailable' };
    }
    const payload = parsePublicTournament(await response.json());
    if (!payload) {
      return { kind: 'unavailable' };
    }
    return {
      kind: 'updated',
      payload,
      etag: response.headers.get('ETag') ?? tournamentEtag(payload.version),
    };
  } catch {
    return { kind: 'unavailable' };
  }
}
