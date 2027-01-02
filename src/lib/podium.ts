import { isFixedTeamConfig } from '../engine/options.ts';
import { isPlayedMatch } from '../engine/scoring.ts';
import { computeStandings, computeTeamStandings } from '../engine/standings.ts';
import type { GroupGenderCategory, TournamentState } from '../engine/types.ts';
import { resolveGroupColors, sanitizeGroupColor, type GroupColorId } from './groupColors.ts';

export interface PodiumEntry {
  groupId: string | null;
  groupName: string | null;
  groupColor?: GroupColorId;
  genderCategory?: GroupGenderCategory;
  /** Top 1..3 display names (player name or fixed team "Player A & Player B"). */
  places: string[];
}

const MAX_PODIUM_GROUPS = 24;
const MAX_PODIUM_PLACES = 3;
const MAX_LABEL_LENGTH = 120;

/**
 * Computes top 1..3 podium entries for a tournament using the exact same standings engine
 * as the live view (honoring fixed teams, voided matches, substitutions, and knockout finals).
 * Returns an empty list if no non-voided match has been played yet.
 */
export function podiumForTournamentState(state: TournamentState): PodiumEntry[] {
  const fixedTeam = isFixedTeamConfig(state.config);

  if (state.groups.length === 0) {
    if (!state.matches.some((match) => isPlayedMatch(match))) {
      return [];
    }
    const rows = fixedTeam ? computeTeamStandings(state) : computeStandings(state);
    const places = rows
      .filter((row) => row.played > 0)
      .slice(0, MAX_PODIUM_PLACES)
      .map((row) => row.name);
    return places.length > 0 ? [{ groupId: null, groupName: null, places }] : [];
  }

  const colors = resolveGroupColors(state.groups);
  const entries: PodiumEntry[] = [];
  for (const group of state.groups) {
    const hasPlayed = state.matches.some((match) => match.groupId === group.id && isPlayedMatch(match));
    if (!hasPlayed) {
      continue;
    }
    const rows = fixedTeam ? computeTeamStandings(state, group.id) : computeStandings(state, group.id);
    const places = rows
      .filter((row) => row.played > 0)
      .slice(0, MAX_PODIUM_PLACES)
      .map((row) => row.name);
    if (places.length === 0) {
      continue;
    }
    const color = colors.get(group.id);
    entries.push({
      groupId: group.id,
      groupName: group.name,
      ...(color ? { groupColor: color } : {}),
      ...(group.genderCategory && group.genderCategory !== 'all' ? { genderCategory: group.genderCategory } : {}),
      places,
    });
  }
  return entries;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Validates and normalizes podium entries received from JSON / API payloads. */
export function parsePodiumEntries(value: unknown): PodiumEntry[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const out: PodiumEntry[] = [];
  for (const raw of value.slice(0, MAX_PODIUM_GROUPS)) {
    if (!isRecord(raw) || !Array.isArray(raw.places)) {
      continue;
    }
    const places = raw.places
      .slice(0, MAX_PODIUM_PLACES)
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      .map((item) => item.trim().slice(0, MAX_LABEL_LENGTH));
    if (places.length === 0) {
      continue;
    }
    const groupId = typeof raw.groupId === 'string' && raw.groupId.length > 0 ? raw.groupId.slice(0, 80) : null;
    const groupName =
      typeof raw.groupName === 'string' && raw.groupName.trim().length > 0
        ? raw.groupName.trim().slice(0, MAX_LABEL_LENGTH)
        : null;
    const groupColor = sanitizeGroupColor(raw.groupColor);
    const genderCategory =
      raw.genderCategory === 'men' || raw.genderCategory === 'women' || raw.genderCategory === 'mixed'
        ? raw.genderCategory
        : undefined;
    out.push({
      groupId,
      groupName,
      ...(groupColor ? { groupColor } : {}),
      ...(genderCategory ? { genderCategory } : {}),
      places,
    });
  }
  return out;
}
