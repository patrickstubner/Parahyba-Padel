import { describe, expect, it } from '@rstest/core';
import {
  createTournament,
  isMexicanoAlgoInput,
  normalizeMexicanoOption,
  validateScorePair,
  validateTargetValue,
} from '../../../src/engine/index.ts';
import { americanoInput, makePlayers, mexicanoInput } from './helpers.ts';

describe('engine validation', () => {
  it('defaults Team-Americano, games, total, and target 6', () => {
    const created = createTournament(americanoInput());
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(created.value.config.americanoVariant).toBe('team');
    expect(created.value.config.scoreUnit).toBe('games');
    expect(created.value.config.scoreMode).toBe('total');
    expect(created.value.config.targetValue).toBe(6);
    expect(created.value.players.every((player) => player.groupId === null)).toBe(true);
  });

  it('rejects duplicate player ids and invalid names', () => {
    const duplicate = createTournament(
      americanoInput({
        players: [
          { id: 'p1', name: 'Ana' },
          { id: 'p1', name: 'Bruno' },
          { id: 'p3', name: 'Carla' },
          { id: 'p4', name: 'Diego' },
        ],
      }),
    );
    expect(duplicate.ok).toBe(false);
    if (duplicate.ok) return;
    expect(duplicate.error.code).toBe('DUPLICATE_PLAYER_ID');

    const invalid = createTournament(americanoInput({ players: [{ id: 'bad id', name: 'Ana' }, ...makePlayers(3, null, 'x')] }));
    expect(invalid.ok).toBe(false);
    if (invalid.ok) return;
    expect(invalid.error.code).toBe('INVALID_PLAYER');
  });

  it('rejects player counts below 4 and odd Team-Americano fields', () => {
    const few = createTournament(americanoInput({ players: makePlayers(3) }));
    expect(few.ok).toBe(false);
    if (!few.ok) expect(few.error.code).toBe('INVALID_PLAYER_COUNT');

    const odd = createTournament(americanoInput({ players: makePlayers(5) }));
    expect(odd.ok).toBe(false);
    if (!odd.ok) expect(odd.error.code).toBe('INVALID_PLAYER_COUNT');
  });

  it('requires exactly 8 players for Super 8', () => {
    const short = createTournament(mexicanoInput({ mexicanoOption: 'super8', players: makePlayers(7), courtCount: 2 }));
    expect(short.ok).toBe(false);
    if (!short.ok) expect(short.error.code).toBe('SUPER8_REQUIRES_EIGHT');

    const long = createTournament(mexicanoInput({ mexicanoOption: 'super8', players: makePlayers(9), courtCount: 2 }));
    expect(long.ok).toBe(false);
    if (!long.ok) expect(long.error.code).toBe('SUPER8_REQUIRES_EIGHT');

    const exact = createTournament(mexicanoInput({ mexicanoOption: 'super8', players: makePlayers(8), courtCount: 2 }));
    expect(exact.ok).toBe(true);
  });

  it('validates target bounds and score pairs', () => {
    expect(validateTargetValue(0).ok).toBe(false);
    expect(validateTargetValue(100).ok).toBe(false);
    expect(validateTargetValue(1).ok).toBe(true);
    expect(validateTargetValue(99).ok).toBe(true);

    expect(validateScorePair(-1, 7, 'total', 6).ok).toBe(false);
    expect(validateScorePair(4, 3, 'total', 6).ok).toBe(false);
    expect(validateScorePair(4, 2, 'total', 6).ok).toBe(true);
    expect(validateScorePair(6, 4, 'target', 6).ok).toBe(true);
    expect(validateScorePair(5, 4, 'target', 6).ok).toBe(false);
    expect(validateScorePair(7, 1, 'target', 6).ok).toBe(false);
    expect(validateScorePair(1.5, 4.5, 'total', 6).ok).toBe(false);
  });

  it('accepts prototype Mexicano aliases', () => {
    for (const option of ['classic', 'rotation', 'swiss', 'rei'] as const) {
      const created = createTournament(mexicanoInput({ mexicanoOption: option }));
      expect(created.ok).toBe(true);
    }
  });

  it('rejects Object.prototype keys as Mexicano options', () => {
    for (const option of ['__proto__', 'constructor', 'toString', 'valueOf']) {
      expect(normalizeMexicanoOption(option)).toBeNull();
      expect(isMexicanoAlgoInput(option)).toBe(false);
      const created = createTournament(mexicanoInput({ mexicanoOption: option as 'ranked' }));
      expect(created.ok).toBe(false);
      if (!created.ok) expect(created.error.code).toBe('INVALID_INPUT');
    }
  });
});
