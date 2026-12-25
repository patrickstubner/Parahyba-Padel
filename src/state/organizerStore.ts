import { loadSession, parseSession, saveSession, SESSION_KEY, type AppSession } from './storage.ts';
import {
  MIGRATION_META_KEY,
  readMeta,
  readSessionRecord,
  writeMeta,
  writeSessionRecord,
} from './idb.ts';
import { enqueueSessionMutation, pendingMutationCount } from './syncQueue.ts';

export async function migrateLocalStorageSession(fallback: AppSession): Promise<AppSession> {
  const local = loadSession(fallback);
  const migrated = await readMeta(MIGRATION_META_KEY);
  const idbSession = await readSessionRecord();
  const localRaw = readLocalStorageSessionRaw();
  if (idbSession && (migrated === true || !localRaw)) {
    const parsed = parseSession(idbSession, fallback);
    if (migrated !== true) {
      await writeMeta(MIGRATION_META_KEY, true);
    }
    saveSession(parsed);
    return parsed;
  }
  await writeSessionRecord(local);
  await writeMeta(MIGRATION_META_KEY, true);
  return local;
}

export async function persistOrganizerSession(
  session: AppSession,
  options?: { enqueue?: boolean; online?: boolean },
): Promise<number> {
  saveSession(session);
  await writeSessionRecord(session);
  const shouldEnqueue = options?.enqueue !== false;
  if (shouldEnqueue) {
    const tournamentId = session.tournament?.id ?? 'draft';
    const revision = session.tournament?.version ?? 1;
    await enqueueSessionMutation({
      tournamentId,
      revision,
      payload: {
        tournamentId,
        revision,
        view: session.view,
        locale: session.locale,
      },
    });
  }
  return pendingMutationCount();
}

export function readLocalStorageSessionRaw(): string | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return null;
    }
    return window.localStorage.getItem(SESSION_KEY);
  } catch {
    return null;
  }
}
