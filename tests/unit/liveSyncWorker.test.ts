import { afterEach, beforeEach, describe, expect, it } from '@rstest/core';
import { handleLiveSyncRequest } from '../../workers/live-sync/src/index.ts';
import { signInternalPublish } from '../../workers/live-sync/src/auth.ts';
import { reconnectDelayMs } from '../../src/lib/liveSync.ts';
import { MAX_CLIENT_MESSAGE_BYTES, MAX_PUBLISH_BYTES } from '../../workers/live-sync/src/protocol.ts';
import { createMemoryD1 } from './helpers/sqlite-d1.ts';
import { createNamespace, installWebSocketPair, liveSyncEnv } from './helpers/live-sync-harness.ts';
import type { DatabaseSync } from 'node:sqlite';

const SECRET = 'live-sync-internal-secret-32bytes!!';

function seed(sqlite: DatabaseSync, slug: string, status: string, version = 2, isTest = 0) {
  sqlite
    .prepare(
      `INSERT INTO tournaments (
        id, slug, title, event_date, format, score_unit, score_mode, target_value, status, version, is_test, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(`${slug}-id`, slug, 'Club Open', '2026-12-25', 'americano', 'games', 'total', 6, status, version, isTest, '2026-12-25T00:00:00Z');
}

function snapshot(slug: string, version: number) {
  return {
    slug,
    title: 'Club Open',
    eventDate: '2026-12-25',
    format: 'americano',
    status: 'live',
    version,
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
}

describe('live-sync companion Worker', () => {
  let restorePair: () => void;

  beforeEach(() => {
    restorePair = installWebSocketPair();
  });

  afterEach(() => {
    restorePair();
  });

  it('upgrades a published tournament and broadcasts to multiple spectator sockets', async () => {
    const { d1, sqlite } = createMemoryD1();
    seed(sqlite, 'club-open', 'live', 2);
    const envRef: { current: ReturnType<typeof liveSyncEnv> | null } = { current: null };
    const { namespace, rooms } = createNamespace({} as never);
    const env = liveSyncEnv(d1, SECRET, namespace);
    envRef.current = env;
    void envRef;

    const first = await handleLiveSyncRequest(
      new Request('https://live.example/ws/t/club-open', { headers: { Upgrade: 'websocket' } }),
      env,
    );
    const second = await handleLiveSyncRequest(
      new Request('https://live.example/ws/t/club-open', { headers: { Upgrade: 'websocket' } }),
      env,
    );
    expect(first.status === 101 || first.headers.get('X-Parahyba-WebSocket') === 'upgraded').toBe(true);
    expect(second.status === 101 || second.headers.get('X-Parahyba-WebSocket') === 'upgraded').toBe(true);
    const room = rooms.get('club-open');
    expect(room?.state.sockets).toHaveLength(2);
    expect(room?.state.autoResponse).toEqual({ request: 'ping', response: 'pong' });

    const publish = await handleLiveSyncRequest(
      new Request('https://live.example/internal/t/club-open/publish', {
        method: 'POST',
        headers: { Authorization: `Bearer ${SECRET}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: 'live',
          version: 3,
          updatedAt: '2026-12-25T12:00:00Z',
          snapshot: snapshot('club-open', 3),
        }),
      }),
      env,
    );
    expect(publish.status).toBe(200);
    expect(publish.headers.get('Cache-Control')).toBe('no-store');
    for (const socket of room?.state.sockets ?? []) {
      const update = JSON.parse(socket.sent.at(-1) ?? '{}') as { type: string; version: number; slug: string };
      expect(update).toMatchObject({ type: 'update', slug: 'club-open', version: 3 });
    }
  });

  it('rejects draft, unknown, test, and invalid slugs before upgrade', async () => {
    const { d1, sqlite } = createMemoryD1();
    seed(sqlite, 'club-draft', 'draft', 1);
    seed(sqlite, 'hidden-test', 'live', 1, 1);
    const { namespace } = createNamespace({} as never);
    const env = liveSyncEnv(d1, SECRET, namespace);

    const draft = await handleLiveSyncRequest(new Request('https://live.example/ws/t/club-draft', { headers: { Upgrade: 'websocket' } }), env);
    expect(draft.status).toBe(404);
    const missing = await handleLiveSyncRequest(new Request('https://live.example/ws/t/no-such', { headers: { Upgrade: 'websocket' } }), env);
    expect(missing.status).toBe(404);
    const hidden = await handleLiveSyncRequest(new Request('https://live.example/ws/t/hidden-test', { headers: { Upgrade: 'websocket' } }), env);
    expect(hidden.status).toBe(404);
    const invalid = await handleLiveSyncRequest(new Request('https://live.example/ws/t/NOT_VALID', { headers: { Upgrade: 'websocket' } }), env);
    expect(invalid.status).toBe(400);
  });

  it('ignores spectator mutation messages and keeps the socket read-only', async () => {
    const { d1, sqlite } = createMemoryD1();
    seed(sqlite, 'club-open', 'live', 2);
    const { namespace, rooms } = createNamespace({} as never);
    const env = liveSyncEnv(d1, SECRET, namespace);
    await handleLiveSyncRequest(new Request('https://live.example/ws/t/club-open', { headers: { Upgrade: 'websocket' } }), env);
    const socket = rooms.get('club-open')?.state.sockets[0];
    expect(socket).toBeDefined();
    await rooms.get('club-open')?.room.webSocketMessage(socket as never, JSON.stringify({ type: 'score', scoreA: 6, scoreB: 1 }));
    expect(JSON.parse(socket?.sent.at(-1) ?? '{}')).toEqual({ type: 'error', error: 'read_only' });
    expect(socket?.closed).toBeNull();
  });

  it('fails closed on missing, short, or wrong internal publish secrets', async () => {
    const { d1, sqlite } = createMemoryD1();
    seed(sqlite, 'club-open', 'live', 2);
    const { namespace } = createNamespace({} as never);
    const body = JSON.stringify({ status: 'live', version: 3, updatedAt: '2026-12-25T12:00:00Z', snapshot: snapshot('club-open', 3) });

    const missing = await handleLiveSyncRequest(
      new Request('https://live.example/internal/t/club-open/publish', {
        method: 'POST',
        headers: { Authorization: `Bearer ${SECRET}`, 'Content-Type': 'application/json' },
        body,
      }),
      liveSyncEnv(d1, undefined, namespace),
    );
    expect(missing.status).toBe(503);

    const short = await handleLiveSyncRequest(
      new Request('https://live.example/internal/t/club-open/publish', {
        method: 'POST',
        headers: { Authorization: 'Bearer too-short', 'Content-Type': 'application/json' },
        body,
      }),
      liveSyncEnv(d1, 'too-short', namespace),
    );
    expect(short.status).toBe(503);

    const wrong = await handleLiveSyncRequest(
      new Request('https://live.example/internal/t/club-open/publish', {
        method: 'POST',
        headers: { Authorization: 'Bearer wrong-secret-that-is-32-bytes-long', 'Content-Type': 'application/json' },
        body,
      }),
      liveSyncEnv(d1, SECRET, namespace),
    );
    expect(wrong.status).toBe(401);
    expect(wrong.headers.get('Cache-Control')).toBe('no-store');
  });

  it('disconnects spectator sockets when a tournament is unpublished to draft', async () => {
    const { d1, sqlite } = createMemoryD1();
    seed(sqlite, 'club-open', 'live', 2);
    const { namespace, rooms } = createNamespace({} as never);
    const env = liveSyncEnv(d1, SECRET, namespace);
    await handleLiveSyncRequest(new Request('https://live.example/ws/t/club-open', { headers: { Upgrade: 'websocket' } }), env);
    const socket = rooms.get('club-open')?.state.sockets[0];
    const response = await handleLiveSyncRequest(
      new Request('https://live.example/internal/t/club-open/publish', {
        method: 'POST',
        headers: { Authorization: `Bearer ${SECRET}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'draft', version: 4, updatedAt: '2026-12-25T13:00:00Z', snapshot: null }),
      }),
      env,
    );
    expect(response.status).toBe(200);
    expect(socket?.closed).toEqual({ code: 4001, reason: 'unpublished' });
  });

  it('rejects a publish HMAC signed for another tournament slug', async () => {
    const { d1, sqlite } = createMemoryD1();
    seed(sqlite, 'tourney-a', 'live', 2);
    seed(sqlite, 'tourney-b', 'live', 2);
    const { namespace, rooms } = createNamespace({} as never);
    const env = liveSyncEnv(d1, SECRET, namespace);
    await handleLiveSyncRequest(new Request('https://live.example/ws/t/tourney-b', { headers: { Upgrade: 'websocket' } }), env);
    const socket = rooms.get('tourney-b')?.state.sockets[0];
    const body = JSON.stringify({ status: 'draft', version: 4, updatedAt: '2026-12-25T13:00:00Z', snapshot: null });
    const signature = await signInternalPublish(SECRET, 'POST', '/internal/t/tourney-a/publish', body);

    const replay = await handleLiveSyncRequest(
      new Request('https://live.example/internal/t/tourney-b/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Live-Sync-Signature': signature },
        body,
      }),
      env,
    );
    expect(replay.status === 401 || replay.status === 403).toBe(true);
    expect(socket?.closed).toBeNull();

    const accepted = await handleLiveSyncRequest(
      new Request('https://live.example/internal/t/tourney-a/publish', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Live-Sync-Signature': signature,
        },
        body,
      }),
      env,
    );
    expect(accepted.status).toBe(200);
  });

  it('rejects oversized publish bodies by UTF-8 byte length and oversized binary socket frames before decode', async () => {
    const { d1, sqlite } = createMemoryD1();
    seed(sqlite, 'club-open', 'live', 2);
    const { namespace, rooms } = createNamespace({} as never);
    const env = liveSyncEnv(d1, SECRET, namespace);
    const oversized = `${'á'.repeat(MAX_PUBLISH_BYTES)}`;
    expect(oversized.length).toBeLessThanOrEqual(MAX_PUBLISH_BYTES);
    expect(new TextEncoder().encode(oversized).byteLength).toBeGreaterThan(MAX_PUBLISH_BYTES);
    const tooBig = await handleLiveSyncRequest(
      new Request('https://live.example/internal/t/club-open/publish', {
        method: 'POST',
        headers: { Authorization: `Bearer ${SECRET}`, 'Content-Type': 'application/json' },
        body: oversized,
      }),
      env,
    );
    expect(tooBig.status).toBe(400);

    await handleLiveSyncRequest(new Request('https://live.example/ws/t/club-open', { headers: { Upgrade: 'websocket' } }), env);
    const socket = rooms.get('club-open')?.state.sockets[0];
    const frame = new Uint8Array(MAX_CLIENT_MESSAGE_BYTES + 1).buffer;
    await rooms.get('club-open')?.room.webSocketMessage(socket as never, frame);
    expect(socket?.closed).toEqual({ code: 1009, reason: 'too_large' });
  });

  it('clears room_state on disconnect so a reused slug cannot replay a stale snapshot', async () => {
    const { d1, sqlite } = createMemoryD1();
    seed(sqlite, 'club-open', 'live', 2);
    const { namespace, rooms } = createNamespace({} as never);
    const env = liveSyncEnv(d1, SECRET, namespace);
    await handleLiveSyncRequest(new Request('https://live.example/ws/t/club-open', { headers: { Upgrade: 'websocket' } }), env);
    const publish = await handleLiveSyncRequest(
      new Request('https://live.example/internal/t/club-open/publish', {
        method: 'POST',
        headers: { Authorization: `Bearer ${SECRET}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: 'live',
          version: 4,
          updatedAt: '2026-12-25T12:00:00Z',
          snapshot: snapshot('club-open', 4),
        }),
      }),
      env,
    );
    expect(publish.status).toBe(200);
    const firstSocket = rooms.get('club-open')?.state.sockets[0];
    expect(JSON.parse(firstSocket?.sent.at(-1) ?? '{}')).toMatchObject({ type: 'update', version: 4 });

    const disconnect = await handleLiveSyncRequest(
      new Request('https://live.example/internal/t/club-open/disconnect', {
        method: 'POST',
        headers: { Authorization: `Bearer ${SECRET}` },
      }),
      env,
    );
    expect(disconnect.status).toBe(200);
    expect(firstSocket?.closed).toEqual({ code: 4001, reason: 'deleted' });

    const room = rooms.get('club-open');
    const stateRows = (room?.state.storage.sql.exec('SELECT slug, version, snapshot FROM room_state WHERE id = ?', 1).toArray() ?? []) as Array<{
      slug: string;
    }>;
    expect(stateRows).toEqual([]);

    await handleLiveSyncRequest(new Request('https://live.example/ws/t/club-open', { headers: { Upgrade: 'websocket' } }), env);
    const reused = rooms.get('club-open')?.state.sockets.find((socket) => socket.readyState === 1);
    expect(reused?.sent ?? []).toEqual([]);
  });

  it('computes jittered exponential reconnect delays within the capped window', () => {
    expect(reconnectDelayMs(0, () => 0)).toBe(250);
    expect(reconnectDelayMs(0, () => 1)).toBe(500);
    expect(reconnectDelayMs(20, () => 1)).toBe(30_000);
    const samples = Array.from({ length: 20 }, (_, index) => reconnectDelayMs(3, () => (index % 10) / 10));
    expect(Math.min(...samples)).toBeGreaterThanOrEqual(2_000);
    expect(Math.max(...samples)).toBeLessThanOrEqual(4_000);
  });
});
