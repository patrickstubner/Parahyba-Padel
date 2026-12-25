import { isOverviewTournament, type OverviewTournament } from '../state/tournamentCatalog.ts';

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

function asRemote(value: unknown): OverviewTournament | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }
  const row = value as Record<string, unknown>;
  const mapped = {
    id: row.id,
    slug: row.slug,
    title: row.title,
    eventDate: row.eventDate,
    format: row.format,
    status: row.status,
    playerCount: row.playerCount,
    groupCount: row.groupCount,
    isTest: row.isTest === true,
    local: false,
  };
  return isOverviewTournament(mapped) ? mapped : null;
}

export async function fetchRemoteTournaments(): Promise<OverviewTournament[] | null> {
  try {
    const response = await fetch('/api/tournaments', {
      method: 'GET',
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) {
      return null;
    }
    const body = await parseJson(response);
    if (!Array.isArray(body?.tournaments)) {
      return null;
    }
    return body.tournaments.map(asRemote).filter((item): item is OverviewTournament => item !== null);
  } catch {
    return null;
  }
}

export async function createRemoteTournament(input: {
  id: string;
  slug: string;
  title: string;
  eventDate: string;
  format: 'americano' | 'mexicano';
  isTest: boolean;
}): Promise<boolean> {
  try {
    const response = await fetch('/api/tournaments', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(input),
    });
    return response.ok || response.status === 409;
  } catch {
    return false;
  }
}

export async function deleteRemoteTournament(id: string, adminTestOnly: boolean): Promise<boolean> {
  const path = adminTestOnly ? `/api/admin/tournaments/${encodeURIComponent(id)}` : `/api/tournaments/${encodeURIComponent(id)}`;
  try {
    const response = await fetch(path, {
      method: 'DELETE',
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    });
    if (response.status === 404) {
      return true;
    }
    const contentType = response.headers.get('Content-Type') ?? '';
    if (!response.ok || !contentType.toLowerCase().includes('application/json')) {
      return false;
    }
    const body = await parseJson(response);
    return body?.ok === true;
  } catch {
    return false;
  }
}
