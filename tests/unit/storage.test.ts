import { describe, expect, it } from '@rstest/core';
import { emptyDraft } from '../../src/state/templates.ts';
import { parseSession, type AppSession } from '../../src/state/storage.ts';

function fallbackSession(): AppSession {
  return {
    version: 1,
    locale: 'pt-BR',
    view: 'setup',
    draft: emptyDraft('2026-12-25'),
    tournament: null,
    pendingScores: {},
  };
}

describe('session storage validation', () => {
  it('falls back when the draft payload is empty or malformed', () => {
    const fallback = fallbackSession();
    expect(parseSession({ version: 1, locale: 'pt-BR', view: 'setup', draft: {} }, fallback)).toEqual(fallback);
  });

  it('falls back when a stored match is missing teamA', () => {
    const fallback = fallbackSession();
    const parsed = parseSession(
      {
        version: 1,
        locale: 'pt-BR',
        view: 'live',
        draft: fallback.draft,
        tournament: {
          id: 't1',
          title: 'Broken',
          eventDate: '2026-12-25',
          completedAt: null,
          livestreams: {},
          engine: {
            config: { format: 'americano' },
            status: 'live',
            courts: [],
            groups: [],
            players: [],
            matches: [{ id: 'm1', teamB: ['p1', 'p2'], roundNumber: 1, courtNumber: 1 }],
            groupRounds: { '': 1 },
          },
        },
      },
      fallback,
    );
    expect(parsed).toEqual(fallback);
  });

  it('skips prototype-polluting keys in pendingScores', () => {
    const fallback = fallbackSession();
    const parsed = parseSession(
      {
        version: 1,
        locale: 'de',
        view: 'live',
        draft: fallback.draft,
        tournament: null,
        pendingScores: {
          ['__proto__']: { scoreA: 6, scoreB: 0 },
          constructor: { scoreA: 1, scoreB: 5 },
          prototype: { scoreA: 2, scoreB: 4 },
          'open-r1-c1': { scoreA: 3, scoreB: 3 },
        },
      },
      fallback,
    );
    expect(parsed.pendingScores).toEqual({ 'open-r1-c1': { scoreA: 3, scoreB: 3 } });
    expect(Object.prototype).not.toHaveProperty('scoreA');
    expect(Object.getOwnPropertyNames(parsed.pendingScores)).toEqual(['open-r1-c1']);
  });
});
