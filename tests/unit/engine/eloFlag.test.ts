import { describe, expect, it } from '@rstest/core';
import { generateAllGroupRounds, switchMexicanoOption } from '../../../src/engine/index.ts';
import { makePlayers, mustCreate, mustRound } from './helpers.ts';

describe('Rating-Elo flag across round generation', () => {
  it('keeps useElo true after round 1 and later rounds are generated', () => {
    const created = mustCreate({
      format: 'mexicano',
      mexicanoOption: 'elo',
      scoreUnit: 'games',
      scoreMode: 'total',
      targetValue: 6,
      players: makePlayers(8),
      courts: [{ number: 1 }, { number: 2 }],
    });
    expect(created.config.useElo).toBe(true);

    const round1 = mustRound(created).state;
    expect(round1.config.useElo).toBe(true);
    expect(round1.matches.filter((match) => match.roundNumber === 1).length).toBe(2);

    const round2 = mustRound(round1).state;
    expect(round2.config.useElo).toBe(true);
  });

  it('keeps useElo true after round 1 in a grouped Rating-Elo tournament', () => {
    const created = mustCreate({
      format: 'mexicano',
      mexicanoOption: 'elo',
      scoreUnit: 'games',
      scoreMode: 'total',
      targetValue: 6,
      groups: [
        { id: 'gA', name: 'A' },
        { id: 'gB', name: 'B' },
      ],
      players: [...makePlayers(8, 'gA', 'a'), ...makePlayers(8, 'gB', 'b')],
      courts: [{ number: 1 }, { number: 2 }, { number: 3 }, { number: 4 }],
    });
    const generated = generateAllGroupRounds(created);
    expect(generated.ok).toBe(true);
    if (generated.ok) {
      expect(generated.value.state.config.useElo).toBe(true);
    }
  });

  it('still lets the organizer switch away from and back to Rating-Elo', () => {
    const round1 = mustRound(
      mustCreate({
        format: 'mexicano',
        mexicanoOption: 'elo',
        players: makePlayers(8),
        courts: [{ number: 1 }, { number: 2 }],
      }),
    ).state;
    const classic = switchMexicanoOption(round1, 'ranked');
    expect(classic.ok && classic.value.config.useElo).toBe(false);
    if (!classic.ok) return;
    expect(mustRound(classic.value).state.config.useElo).toBe(false);

    const elo = switchMexicanoOption(classic.value, 'elo');
    expect(elo.ok && elo.value.config.useElo).toBe(true);
    if (!elo.ok) return;
    expect(mustRound(elo.value).state.config.useElo).toBe(true);
  });
});
