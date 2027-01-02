import type { MultiGroupOverride } from '../../src/lib/multiGroupOverrides.ts';

interface PlayerRecord {
  id: string;
  groupId: string | null;
  active: boolean;
  gender: 'male' | 'female' | null;
}

interface MatchRecord {
  id: string;
  groupId: string | null;
  teamA: readonly [string, string];
  teamB: readonly [string, string];
}

const SUBSTITUTE = /^sub-(\d+)--([A-Za-z0-9_-]+)--(.+)$/;

export const OVERRIDE_LOG_KEY = (entry: MultiGroupOverride): string => {
  const base: unknown[] = [entry.at, entry.kind, entry.groupId, entry.roundNumber, [...entry.matchIds].sort(), entry.person];
  if (entry.substitutePlayerId !== undefined || entry.replacedPlayerId !== undefined) {
    base.push(entry.substitutePlayerId ?? null, entry.replacedPlayerId ?? null);
  }
  return JSON.stringify(base);
};

function replacedBy(players: readonly PlayerRecord[], id: string): string | null {
  const match = SUBSTITUTE.exec(id);
  if (!match || !match[3]) return null;
  const token = match[3];
  const ref = /^s(\d+)$/.exec(token);
  if (!ref || !ref[1]) return token;
  const seq = Number(ref[1]);
  const found = players.find((player) => {
    const parts = SUBSTITUTE.exec(player.id);
    return parts?.[1] !== undefined && Number(parts[1]) === seq;
  });
  return found ? found.id : token;
}

/** True when `candidate` is `substitute` or a later substitute that took over the same place. */
function isSameSlot(players: readonly PlayerRecord[], candidate: string, substitute: string): boolean {
  let current: string | null = candidate;
  const seen = new Set<string>();
  while (current !== null && !seen.has(current)) {
    if (current === substitute) return true;
    seen.add(current);
    current = replacedBy(players, current);
  }
  return false;
}

/**
 * An opposite-gender player is allowed only when a gender_substitution log entry names this exact
 * substitute, the record it replaced, the group, and the matches of that substitution.
 */
export function hasSpecificGenderSubstitution(
  snapshot: { players: readonly PlayerRecord[]; matches: readonly MatchRecord[] },
  player: PlayerRecord,
  overrides: readonly MultiGroupOverride[],
  stored: readonly MultiGroupOverride[],
): boolean {
  if (!SUBSTITUTE.test(player.id) || !player.groupId) return false;
  const storedKeys = new Set(stored.map(OVERRIDE_LOG_KEY));
  const replacedId = replacedBy(snapshot.players, player.id);
  return overrides.some((entry) => {
    if (
      entry.kind !== 'gender_substitution' ||
      entry.groupId !== player.groupId ||
      entry.substitutePlayerId !== player.id ||
      !entry.replacedPlayerId ||
      entry.replacedPlayerId !== replacedId ||
      entry.replacedPlayerId === player.id
    ) {
      return false;
    }
    const replaced = snapshot.players.find((item) => item.id === entry.replacedPlayerId);
    if (!replaced || replaced.active) return false;
    if (entry.substituteGender && player.gender && entry.substituteGender !== player.gender) return false;

    const alreadyStored = storedKeys.has(OVERRIDE_LOG_KEY(entry));
    if (entry.matchIds.length === 0) {
      // A substitution between rounds can have no unplayed matches to replace.
      return true;
    }
    let found = 0;
    for (const id of entry.matchIds) {
      const match = snapshot.matches.find((item) => item.id === id);
      if (!match) continue;
      found += 1;
      if (match.groupId !== entry.groupId) {
        // A later group merge moves matches together with their group; never accept it for a new entry.
        if (!alreadyStored) return false;
        continue;
      }
      if (!alreadyStored) {
        const ids = [...match.teamA, ...match.teamB];
        if (!ids.some((id) => isSameSlot(snapshot.players, id, player.id))) return false;
      }
    }
    return alreadyStored || found > 0;
  });
}
