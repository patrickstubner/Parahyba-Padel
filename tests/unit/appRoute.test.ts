import { describe, expect, it } from '@rstest/core';
import { parseAppRoute } from '../../src/lib/appRoute.ts';
import { parsePublicTournament, storedTournamentFromPublic } from '../../src/lib/publicTournament.ts';

describe('spectator routes and public payload mapping', () => {
  it('treats invalid /t/ paths as a spectator not-found route', () => {
    expect(parseAppRoute('/t/club-open')).toEqual({ kind: 'spectator', slug: 'club-open' });
    expect(parseAppRoute('/t/NOT VALID')).toEqual({ kind: 'spectator-missing' });
    expect(parseAppRoute('/tv/club-open')).toEqual({ kind: 'tv', slug: 'club-open' });
    expect(parseAppRoute('/tv/NOT VALID')).toEqual({ kind: 'tv-missing' });
    expect(parseAppRoute('/t/')).toEqual({ kind: 'app' });
    expect(parseAppRoute('/')).toEqual({ kind: 'app' });
    expect(parseAppRoute('/admin')).toEqual({ kind: 'admin' });
  });

  it('preserves variant fields from the public payload and defaults only when absent', () => {
    const base = {
      slug: 'club-open',
      title: 'Club Open',
      eventDate: '2026-12-25',
      format: 'mexicano',
      status: 'live',
      version: 2,
      scoreUnit: 'games',
      scoreMode: 'total',
      targetValue: 6,
      startTime: null,
      endTime: null,
      groups: [],
      courts: [{ number: 1, name: 'Quadra 1', livestreamUrl: null }],
      players: [
        { id: 'p1', name: 'Ana', groupId: null, active: true, joinedFromRound: 1 },
        { id: 'p2', name: 'Bob', groupId: null, active: true, joinedFromRound: 1 },
        { id: 'p3', name: 'Mia', groupId: null, active: true, joinedFromRound: 1 },
        { id: 'p4', name: 'Leo', groupId: null, active: true, joinedFromRound: 1 },
      ],
      matches: [],
      groupRounds: { '': 1 },
    };
    const preserved = parsePublicTournament({ ...base, mexicanoOption: 'super8', useElo: true, americanoVariant: 'individual' });
    expect(preserved?.mexicanoOption).toBe('super8');
    expect(storedTournamentFromPublic(preserved!).engine.config.mexicanoOption).toBe('super8');
    expect(storedTournamentFromPublic(preserved!).engine.config.useElo).toBe(true);
    expect(storedTournamentFromPublic(preserved!).engine.config.americanoVariant).toBe('individual');

    const fallback = parsePublicTournament(base);
    expect(storedTournamentFromPublic(fallback!).engine.config.mexicanoOption).toBe('ranked');
    expect(storedTournamentFromPublic(fallback!).engine.config.americanoVariant).toBe('team');
  });
});
