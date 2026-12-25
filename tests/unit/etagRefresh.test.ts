import { describe, expect, it, rs } from '@rstest/core';
import { etagMatches, fetchTournamentSnapshot, tournamentEtag } from '../../src/lib/etagRefresh.ts';

const payload = {
  slug: 'club-open',
  title: 'Club Open',
  eventDate: '2026-12-25',
  format: 'americano',
  status: 'live',
  version: 3,
  scoreUnit: 'games',
  scoreMode: 'total',
  targetValue: 6,
  startTime: '16:30',
  endTime: null,
  groups: [],
  courts: [{ number: 1, name: 'Quadra 1', livestreamUrl: null }],
  players: [
    { id: 'p1', name: 'João', groupId: null, active: true, joinedFromRound: 1 },
    { id: 'p2', name: 'Ana', groupId: null, active: true, joinedFromRound: 1 },
    { id: 'p3', name: 'Mia', groupId: null, active: true, joinedFromRound: 1 },
    { id: 'p4', name: 'Bob', groupId: null, active: true, joinedFromRound: 1 },
  ],
  matches: [],
  groupRounds: { '': 1 },
};

describe('ETag tournament refresh', () => {
  it('builds a quoted tournament ETag and matches If-None-Match values', () => {
    expect(tournamentEtag(3)).toBe('"3"');
    expect(etagMatches('"3"', 3)).toBe(true);
    expect(etagMatches('W/"3"', 3)).toBe(true);
    expect(etagMatches('"4"', 3)).toBe(false);
  });

  it('does not send If-None-Match on the first request', async () => {
    const fetchImpl = rs.fn(async (_url: string, init?: RequestInit) => {
      expect((init?.headers as Record<string, string>)['If-None-Match']).toBeUndefined();
      return new Response(JSON.stringify(payload), { status: 200, headers: { ETag: '"3"', 'Content-Type': 'application/json' } });
    });
    const result = await fetchTournamentSnapshot('club-open', null, fetchImpl as unknown as typeof fetch);
    expect(result.kind).toBe('updated');
  });

  it('sends If-None-Match and treats 304 as not modified', async () => {
    const fetchImpl = rs.fn(async (_url: string, init?: RequestInit) => {
      expect((init?.headers as Record<string, string>)['If-None-Match']).toBe('"3"');
      return new Response(null, { status: 304, headers: { ETag: '"3"' } });
    });
    const result = await fetchTournamentSnapshot('club-open', '"3"', fetchImpl as unknown as typeof fetch);
    expect(result).toEqual({ kind: 'not-modified', etag: '"3"' });
  });

  it('returns updated payload on 200 and unavailable on network failure without throwing', async () => {
    const ok = rs.fn(async () => new Response(JSON.stringify(payload), { status: 200, headers: { ETag: '"3"', 'Content-Type': 'application/json' } }));
    const updated = await fetchTournamentSnapshot('club-open', null, ok as unknown as typeof fetch);
    expect(updated.kind).toBe('updated');
    if (updated.kind === 'updated') {
      expect(updated.payload.slug).toBe('club-open');
      expect(updated.etag).toBe('"3"');
    }

    const failing = rs.fn(async () => {
      throw new Error('offline');
    });
    await expect(fetchTournamentSnapshot('club-open', null, failing as unknown as typeof fetch)).resolves.toEqual({ kind: 'unavailable' });
  });
});
