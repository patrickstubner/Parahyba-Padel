import { err, ok, type Result } from './errors.ts';
import type { Match, ScoreMode } from './types.ts';
import { MAX_TARGET, MIN_TARGET } from './types.ts';

/** True when the organizer annulled the match. */
export function isVoidedMatch(match: Match): boolean {
  return match.voided === true;
}

/**
 * True when a match of the current round no longer needs a result before advancing:
 * it has a recorded result, or it was annulled.
 */
export function isSettledMatch(match: Match): boolean {
  return isVoidedMatch(match) || match.status === 'done' || isPlayedMatch(match);
}

export function isPlayedMatch(match: Match): boolean {
  if (match.voided === true) {
    return false;
  }
  if (match.scoreA === null || match.scoreB === null) {
    return false;
  }
  return !(match.scoreA === 0 && match.scoreB === 0);
}

export function validateTargetValue(value: unknown): Result<number> {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < MIN_TARGET || value > MAX_TARGET) {
    return err('INVALID_TARGET', `target_value must be an integer from ${MIN_TARGET} to ${MAX_TARGET}`);
  }
  return ok(value);
}

export function validateScorePair(
  scoreA: unknown,
  scoreB: unknown,
  scoreMode: ScoreMode,
  targetValue: number,
): Result<{ scoreA: number; scoreB: number }> {
  if (typeof scoreA !== 'number' || typeof scoreB !== 'number' || !Number.isInteger(scoreA) || !Number.isInteger(scoreB)) {
    return err('INVALID_SCORE', 'scores must be integers');
  }
  if (scoreA < 0 || scoreB < 0) {
    return err('INVALID_SCORE', 'scores must be non-negative');
  }

  if (scoreA === 0 && scoreB === 0) {
    return ok({ scoreA, scoreB });
  }

  if (scoreMode === 'total') {
    if (scoreA > targetValue || scoreB > targetValue) {
      return err('INVALID_SCORE', 'total-mode scores cannot exceed the target value');
    }
    if (scoreA + scoreB !== targetValue) {
      return err('INVALID_SCORE', 'total-mode scores must add up to the target value');
    }
    return ok({ scoreA, scoreB });
  }

  if (scoreA > targetValue || scoreB > targetValue) {
    return err('INVALID_SCORE', 'target-mode scores cannot exceed the target value');
  }
  if (scoreA !== targetValue && scoreB !== targetValue) {
    return err('INVALID_SCORE', 'target-mode requires at least one team to reach the target');
  }
  return ok({ scoreA, scoreB });
}

export function drawsPossible(scoreMode: ScoreMode, targetValue: number): boolean {
  return scoreMode === 'total' && targetValue % 2 === 0;
}
