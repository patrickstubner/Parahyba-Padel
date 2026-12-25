import { describe, expect, it } from '@rstest/core';
import { applyDraftDelta, applyDraftValue, parseScoreInput, swapDraft } from '../../src/state/scoreDraft.ts';

describe('score draft helpers', () => {
  it('auto-fills the opponent in total mode', () => {
    expect(applyDraftDelta({ scoreA: null, scoreB: null }, 'A', 1, 'total', 6)).toEqual({ scoreA: 1, scoreB: 5 });
    expect(applyDraftValue({ scoreA: 1, scoreB: 5 }, 'A', 4, 'total', 6)).toEqual({ scoreA: 4, scoreB: 2 });
  });

  it('parses typed digits and swaps sides', () => {
    expect(parseScoreInput('4a', 6)).toBe(4);
    expect(parseScoreInput('', 6)).toBeNull();
    expect(swapDraft({ scoreA: 4, scoreB: 2 })).toEqual({ scoreA: 2, scoreB: 4 });
  });
});
