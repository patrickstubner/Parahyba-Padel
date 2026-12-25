import type { Locale } from '../i18n.ts';
import { isSupportedLocale } from '../i18n.ts';
import type { TournamentState } from '../engine/types.ts';
import type { ScoreDraft } from './scoreDraft.ts';
import type { SetupDraft } from './templates.ts';

export const SESSION_KEY = 'parahyba-padel-session-v1';

export type AppView = 'setup' | 'live' | 'standings';

export interface StoredTournament {
  id: string;
  title: string;
  eventDate: string;
  completedAt: string | null;
  livestreams: Record<string, string>;
  engine: TournamentState;
}

export interface AppSession {
  version: 1;
  locale: Locale;
  view: AppView;
  draft: SetupDraft;
  tournament: StoredTournament | null;
  pendingScores: Record<string, ScoreDraft>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isView(value: unknown): value is AppView {
  return value === 'setup' || value === 'live' || value === 'standings';
}

function isEngineState(value: unknown): value is TournamentState {
  if (!isRecord(value) || !isRecord(value.config)) {
    return false;
  }
  return (
    Array.isArray(value.players) &&
    Array.isArray(value.matches) &&
    Array.isArray(value.courts) &&
    Array.isArray(value.groups) &&
    isRecord(value.groupRounds)
  );
}

export function parseSession(raw: unknown, fallback: AppSession): AppSession {
  if (!isRecord(raw) || raw.version !== 1) {
    return fallback;
  }
  const locale = typeof raw.locale === 'string' && isSupportedLocale(raw.locale) ? raw.locale : fallback.locale;
  const view = isView(raw.view) ? raw.view : fallback.view;
  const draft = isRecord(raw.draft) ? (raw.draft as unknown as SetupDraft) : fallback.draft;
  let tournament: StoredTournament | null = null;
  if (isRecord(raw.tournament) && typeof raw.tournament.id === 'string' && isEngineState(raw.tournament.engine)) {
    tournament = {
      id: raw.tournament.id,
      title: typeof raw.tournament.title === 'string' ? raw.tournament.title : fallback.draft.title,
      eventDate: typeof raw.tournament.eventDate === 'string' ? raw.tournament.eventDate : fallback.draft.eventDate,
      completedAt: typeof raw.tournament.completedAt === 'string' ? raw.tournament.completedAt : null,
      livestreams: isRecord(raw.tournament.livestreams)
        ? Object.fromEntries(
            Object.entries(raw.tournament.livestreams).filter((entry): entry is [string, string] => typeof entry[1] === 'string'),
          )
        : {},
      engine: raw.tournament.engine,
    };
  }
  const pendingScores: Record<string, ScoreDraft> = {};
  if (isRecord(raw.pendingScores)) {
    for (const [matchId, draftScore] of Object.entries(raw.pendingScores)) {
      if (!isRecord(draftScore)) continue;
      const scoreA = typeof draftScore.scoreA === 'number' ? draftScore.scoreA : null;
      const scoreB = typeof draftScore.scoreB === 'number' ? draftScore.scoreB : null;
      pendingScores[matchId] = { scoreA, scoreB };
    }
  }
  return { version: 1, locale, view, draft, tournament, pendingScores };
}

export function loadSession(fallback: AppSession): AppSession {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return fallback;
    }
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) {
      return fallback;
    }
    return parseSession(JSON.parse(raw) as unknown, fallback);
  } catch {
    return fallback;
  }
}

export function saveSession(session: AppSession): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return;
    }
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // Ignore quota or private-mode failures; the in-memory session still works.
  }
}
