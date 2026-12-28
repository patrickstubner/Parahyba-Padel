import { areStorageWritesEnabled } from './storageGate.ts';
import { deleteTournamentRecord, listTournamentRecords, writeTournamentRecord } from './idb.ts';
import { parseSession, type StoredTournament } from './storage.ts';
import { emptyDraft } from './templates.ts';
import { podiumForTournamentState, type PodiumEntry } from '../lib/podium.ts';

export const CATALOG_KEY = 'parahyba-padel-tournaments-v1';

export type OverviewStatus = 'draft' | 'live' | 'completed' | 'archived';

export interface OverviewTournament {
  id: string;
  slug: string;
  title: string;
  eventDate: string;
  format: 'americano' | 'mexicano';
  status: OverviewStatus;
  playerCount: number;
  groupCount: number;
  isTest: boolean;
  isPrivateTest?: boolean;
  createdByEmail?: string | null;
  privateViewKey?: string | null;
  podium?: PodiumEntry[];
  local: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function tournamentStatus(tournament: StoredTournament): OverviewStatus {
  if (tournament.phase === 'finished' || tournament.engine.status === 'completed' || tournament.completedAt) {
    return 'completed';
  }
  if (tournament.phase === 'live') {
    return 'live';
  }
  return 'draft';
}

export function toOverviewTournament(tournament: StoredTournament): OverviewTournament {
  const status = tournamentStatus(tournament);
  const podium =
    status === 'completed' || status === 'archived' ? podiumForTournamentState(tournament.engine) : [];
  return {
    id: tournament.id,
    slug: tournament.slug,
    title: tournament.title,
    eventDate: tournament.eventDate,
    format: tournament.engine.config.format === 'mexicano' ? 'mexicano' : 'americano',
    status,
    playerCount: tournament.engine.players.length,
    groupCount: tournament.engine.groups.length,
    isTest: tournament.isTest === true || tournament.isPrivateTest === true,
    isPrivateTest: tournament.isPrivateTest === true,
    createdByEmail: tournament.createdByEmail ?? null,
    privateViewKey: tournament.privateViewKey ?? null,
    ...(podium.length > 0 ? { podium } : {}),
    local: true,
  };
}

function parseStoredTournament(value: unknown): StoredTournament | null {
  const parsed = parseSession(
    {
      version: 1,
      locale: 'pt-BR',
      view: 'live',
      draft: emptyDraft('2026-12-25'),
      tournament: value,
      pendingScores: {},
    },
    {
      version: 1,
      locale: 'pt-BR',
      view: 'setup',
      draft: emptyDraft('2026-12-25'),
      tournament: null,
      pendingScores: {},
    },
  );
  return parsed.tournament;
}

function readLocalCatalog(): StoredTournament[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return [];
    }
    const raw = window.localStorage.getItem(CATALOG_KEY);
    if (!raw) {
      return [];
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.map(parseStoredTournament).filter((item): item is StoredTournament => item !== null);
  } catch {
    return [];
  }
}

function writeLocalCatalog(tournaments: StoredTournament[]): void {
  try {
    if (!areStorageWritesEnabled() || typeof window === 'undefined' || !window.localStorage) {
      return;
    }
    window.localStorage.setItem(CATALOG_KEY, JSON.stringify(tournaments));
  } catch {
    // Ignore quota or private-mode failures.
  }
}

export async function loadLocalTournaments(): Promise<StoredTournament[]> {
  const fromIdb = (await listTournamentRecords()).map(parseStoredTournament).filter((item): item is StoredTournament => item !== null);
  if (fromIdb.length > 0) {
    return fromIdb;
  }
  return readLocalCatalog();
}

export async function saveLocalTournament(tournament: StoredTournament): Promise<void> {
  if (!areStorageWritesEnabled()) {
    return;
  }
  await writeTournamentRecord(tournament.id, tournament);
  const current = await loadLocalTournaments();
  const next = [tournament, ...current.filter((item) => item.id !== tournament.id)];
  writeLocalCatalog(next);
}

export async function deleteLocalTournament(id: string): Promise<void> {
  if (!areStorageWritesEnabled()) {
    return;
  }
  await deleteTournamentRecord(id);
  writeLocalCatalog((await loadLocalTournaments()).filter((item) => item.id !== id));
}

export function mergeOverviewLists(local: OverviewTournament[], remote: OverviewTournament[], includeTest: boolean): OverviewTournament[] {
  const byId = new Map<string, OverviewTournament>();
  for (const item of remote) {
    if (!includeTest && item.isTest) {
      continue;
    }
    byId.set(item.id, item);
  }
  for (const item of local) {
    if (!includeTest && item.isTest) {
      continue;
    }
    const existing = byId.get(item.id);
    if (existing) {
      const isFinished = item.status === 'completed' || item.status === 'archived';
      const mergedPodium = isFinished
        ? item.podium && item.podium.length > 0
          ? item.podium
          : existing.podium
        : undefined;
      const next: OverviewTournament = { ...existing, ...item, local: true };
      if (mergedPodium && mergedPodium.length > 0) {
        next.podium = mergedPodium;
      } else {
        delete next.podium;
      }
      byId.set(item.id, next);
    } else {
      byId.set(item.id, item);
    }
  }
  return [...byId.values()].sort((left, right) => right.eventDate.localeCompare(left.eventDate) || left.title.localeCompare(right.title));
}

export function isOverviewTournament(value: unknown): value is OverviewTournament {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.slug === 'string' &&
    typeof value.title === 'string' &&
    typeof value.eventDate === 'string' &&
    (value.format === 'americano' || value.format === 'mexicano') &&
    (value.status === 'draft' || value.status === 'live' || value.status === 'completed' || value.status === 'archived') &&
    typeof value.playerCount === 'number' &&
    typeof value.groupCount === 'number' &&
    typeof value.isTest === 'boolean'
  );
}
