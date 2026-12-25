import { validateScorePair } from '../engine/scoring.ts';
import type { ScoreMode } from '../engine/types.ts';

export interface ScoreDraft {
  scoreA: number | null;
  scoreB: number | null;
}

export function clampScore(value: number, targetValue: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.max(0, Math.min(targetValue, Math.trunc(value)));
}

export function parseScoreInput(raw: string, targetValue: number): number | null {
  const digits = raw.replace(/\D/g, '');
  if (digits === '') {
    return null;
  }
  return clampScore(Number.parseInt(digits, 10), targetValue);
}

export function applyDraftDelta(
  draft: ScoreDraft,
  team: 'A' | 'B',
  delta: number,
  scoreMode: ScoreMode,
  targetValue: number,
): ScoreDraft {
  const current = team === 'A' ? (draft.scoreA ?? 0) : (draft.scoreB ?? 0);
  const next = clampScore(current + delta, targetValue);
  if (scoreMode === 'total') {
    return team === 'A'
      ? { scoreA: next, scoreB: targetValue - next }
      : { scoreA: targetValue - next, scoreB: next };
  }
  return team === 'A' ? { ...draft, scoreA: next } : { ...draft, scoreB: next };
}

export function applyDraftValue(
  draft: ScoreDraft,
  team: 'A' | 'B',
  value: number | null,
  scoreMode: ScoreMode,
  targetValue: number,
): ScoreDraft {
  if (value === null) {
    return team === 'A' ? { ...draft, scoreA: null } : { ...draft, scoreB: null };
  }
  const next = clampScore(value, targetValue);
  if (scoreMode === 'total') {
    return team === 'A'
      ? { scoreA: next, scoreB: targetValue - next }
      : { scoreA: targetValue - next, scoreB: next };
  }
  return team === 'A' ? { ...draft, scoreA: next } : { ...draft, scoreB: next };
}

export function swapDraft(draft: ScoreDraft): ScoreDraft {
  return { scoreA: draft.scoreB, scoreB: draft.scoreA };
}

export function draftIsComplete(
  draft: ScoreDraft,
  scoreMode: ScoreMode,
  targetValue: number,
): boolean {
  if (draft.scoreA === null || draft.scoreB === null) {
    return false;
  }
  return validateScorePair(draft.scoreA, draft.scoreB, scoreMode, targetValue).ok;
}
