/**
 * Durable log of organizer overrides of the multi-group rest rule.
 * Stored with the tournament (locally and in the snapshot column `multi_group_overrides`).
 */
export type MultiGroupOverrideKind = 'round' | 'substitution' | 'gender_substitution';

export interface MultiGroupOverride {
  /** ISO timestamp of the override. */
  at: string;
  /** Who confirmed the override (organizer display name; the server replaces it with the authenticated actor). */
  by: string;
  kind: MultiGroupOverrideKind;
  groupId: string | null;
  roundNumber: number | null;
  matchIds: string[];
  /** Name of the person whose rest was skipped. */
  person: string;
  /** Gender substitution only: the substitute player record this override authorizes. */
  substitutePlayerId?: string;
  /** Gender substitution only: the player record that was replaced. */
  replacedPlayerId?: string;
  /** Gender substitution only: gender of the substitute at the time of the override. */
  substituteGender?: 'male' | 'female';
}

export const MAX_MULTI_GROUP_OVERRIDES = 200;

const KINDS = new Set<string>(['round', 'substitution', 'gender_substitution']);

function cleanId(value: unknown): string | null {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(value) ? value : null;
}

function cleanText(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > max) return null;
  return trimmed;
}

/** Validates and normalizes an override log from storage, the API or the database. Invalid entries are dropped. */
export function sanitizeMultiGroupOverrides(value: unknown): MultiGroupOverride[] {
  let list: unknown = value;
  if (typeof value === 'string') {
    try {
      list = JSON.parse(value);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(list)) return [];
  const result: MultiGroupOverride[] = [];
  for (const raw of list.slice(-MAX_MULTI_GROUP_OVERRIDES)) {
    if (typeof raw !== 'object' || raw === null) continue;
    const item = raw as Record<string, unknown>;
    const at = cleanText(item.at, 40);
    const by = cleanText(item.by, 120);
    const person = cleanText(item.person, 80);
    if (!at || !by || !person || typeof item.kind !== 'string' || !KINDS.has(item.kind)) continue;
    if (Number.isNaN(Date.parse(at))) continue;
    const groupId = item.groupId === null || item.groupId === undefined ? null : cleanText(item.groupId, 80);
    if (item.groupId !== null && item.groupId !== undefined && groupId === null) continue;
    const roundNumber =
      item.roundNumber === null || item.roundNumber === undefined
        ? null
        : typeof item.roundNumber === 'number' && Number.isInteger(item.roundNumber) && item.roundNumber >= 1 && item.roundNumber <= 999
          ? item.roundNumber
          : undefined;
    if (roundNumber === undefined) continue;
    const matchIds = Array.isArray(item.matchIds)
      ? item.matchIds.filter((id): id is string => typeof id === 'string' && id.length > 0 && id.length <= 120).slice(0, 32)
      : [];
    const entry: MultiGroupOverride = { at, by, kind: item.kind as MultiGroupOverrideKind, groupId, roundNumber, matchIds, person };
    if (item.kind === 'gender_substitution') {
      const substitutePlayerId = cleanId(item.substitutePlayerId);
      const replacedPlayerId = cleanId(item.replacedPlayerId);
      if (substitutePlayerId && replacedPlayerId) {
        entry.substitutePlayerId = substitutePlayerId;
        entry.replacedPlayerId = replacedPlayerId;
        if (item.substituteGender === 'male' || item.substituteGender === 'female') {
          entry.substituteGender = item.substituteGender;
        }
      }
    }
    result.push(entry);
  }
  return result;
}

export function serializeMultiGroupOverridesForDb(list: readonly MultiGroupOverride[]): string | null {
  return list.length > 0 ? JSON.stringify(list) : null;
}
