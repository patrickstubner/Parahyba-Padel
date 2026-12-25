import { describe, expect, it } from '@rstest/core';
import { liveSyncSocketUrl, parseLiveSyncMessage, reconnectDelayMs } from '../../src/lib/liveSync.ts';

const snapshot = {
  slug: 'club-open',
  title: 'Club Open',
  eventDate: '2026-12-25',
  format: 'americano',
  status: 'live',
  version: 4,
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

describe('live-sync client helpers', () => {
  it('builds a same-origin spectator socket URL and rejects invalid slugs', () => {
    expect(liveSyncSocketUrl('club-open', { protocol: 'https:', host: 'parahyba-padel.pages.dev' })).toBe(
      'wss://parahyba-padel.pages.dev/ws/t/club-open',
    );
    expect(liveSyncSocketUrl('NOT VALID', { protocol: 'https:', host: 'parahyba-padel.pages.dev' })).toBeNull();
  });

  it('parses pushed tournament updates and ignores mutations or foreign slugs', () => {
    const parsed = parseLiveSyncMessage(
      JSON.stringify({ type: 'update', slug: 'club-open', version: 4, updatedAt: '2026-12-25T12:00:00Z', snapshot }),
      'club-open',
    );
    expect(parsed?.snapshot?.version).toBe(4);
    expect(parseLiveSyncMessage(JSON.stringify({ type: 'score', slug: 'club-open' }), 'club-open')).toBeNull();
    expect(
      parseLiveSyncMessage(JSON.stringify({ type: 'update', slug: 'other', version: 4, updatedAt: '2026-12-25T12:00:00Z', snapshot }), 'club-open'),
    ).toBeNull();
  });

  it('keeps reconnect jitter inside half to full exponential delay', () => {
    expect(reconnectDelayMs(1, () => 0)).toBe(500);
    expect(reconnectDelayMs(1, () => 1)).toBe(1000);
  });
});
