import { personOf } from './substitutePlayer.ts';
import type { TournamentState } from './types.ts';

export type RenamePlayerErrorCode = 'EMPTY_NAME' | 'NAME_TOO_LONG' | 'DUPLICATE_NAME' | 'INVALID_PLAYER';

export interface RenamePlayerError {
  code: RenamePlayerErrorCode;
  message: string;
}

export type RenamePlayerResult =
  | { ok: true; value: TournamentState; changed: boolean }
  | { ok: false; error: RenamePlayerError };

/** Maximum player name length, matching the engine's player-name validation. */
export const MAX_PLAYER_NAME_LENGTH = 80;

function fail(code: RenamePlayerErrorCode, message: string): RenamePlayerResult {
  return { ok: false, error: { code, message } };
}

/** Case-insensitive comparison key used for duplicate-name checks (same rule as setup). */
function nameKey(name: string): string {
  return name.trim().toLowerCase();
}

/**
 * Finds the player record to rename. The argument is matched as a player id first; if no record
 * has that id, it is matched against player names (exact match first, then case-insensitive).
 */
function resolvePlayer(state: TournamentState, playerIdOrName: string) {
  const byId = state.players.find((player) => player.id === playerIdOrName);
  if (byId) {
    return byId;
  }
  const exact = state.players.filter((player) => player.name === playerIdOrName);
  if (exact.length === 1) {
    return exact[0]!;
  }
  const folded = state.players.filter((player) => nameKey(player.name) === nameKey(playerIdOrName));
  return folded.length === 1 ? folded[0]! : null;
}

/**
 * Renames a player everywhere in the tournament.
 *
 * Player names are stored only on player records (`players[].name`); matches, standings, groups,
 * mixed pools and substitution lineage reference players by id, and Team Americano pair labels are
 * composed from the member records at render time. Updating the record (and every alias record of
 * the same real person created by substitutions) therefore updates every view consistently while
 * leaving scores, standings, stats and match history untouched.
 *
 * Rules:
 * - `newName` is trimmed; an empty result is rejected with `EMPTY_NAME`, more than 80 characters
 *   with `NAME_TOO_LONG`.
 * - Renaming to the exact current name is a no-op (`changed: false`, same state reference).
 * - A case-insensitive collision with another real person is rejected with `DUPLICATE_NAME`;
 *   case-only renames of the same player (e.g. "carol c" -> "Carol C") are allowed.
 * - Unknown or ambiguous players are rejected with `INVALID_PLAYER`.
 */
export function renamePlayer(state: TournamentState, playerIdOrName: string, newName: string): RenamePlayerResult {
  if (typeof playerIdOrName !== 'string' || playerIdOrName.length === 0) {
    return fail('INVALID_PLAYER', 'unknown player');
  }
  const target = resolvePlayer(state, playerIdOrName);
  if (!target) {
    return fail('INVALID_PLAYER', 'unknown or ambiguous player ' + playerIdOrName);
  }
  if (typeof newName !== 'string') {
    return fail('EMPTY_NAME', 'the player name must not be empty');
  }
  const trimmed = newName.trim();
  if (trimmed.length === 0) {
    return fail('EMPTY_NAME', 'the player name must not be empty');
  }
  if (trimmed.length > MAX_PLAYER_NAME_LENGTH) {
    return fail('NAME_TOO_LONG', 'the player name must be at most ' + MAX_PLAYER_NAME_LENGTH + ' characters');
  }
  if (trimmed === target.name) {
    return { ok: true, value: state, changed: false };
  }

  const person = personOf(target.id);
  const key = nameKey(trimmed);
  const collision = state.players.some(
    (player) => player.id !== target.id && personOf(player.id) !== person && nameKey(player.name) === key,
  );
  if (collision) {
    return fail('DUPLICATE_NAME', 'another player already has this name');
  }

  // Update the target record and every alias record of the same real person (substitution records
  // copy the person's name), so the person keeps one consistent name across the tournament.
  const players = state.players.map((player) =>
    player.id === target.id || personOf(player.id) === person ? { ...player, name: trimmed } : player,
  );
  return { ok: true, value: { ...state, players }, changed: true };
}

