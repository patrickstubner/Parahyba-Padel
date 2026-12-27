import { afterEach, beforeEach, describe, expect, it } from '@rstest/core';
import { onRequestGet as wsProxyGet } from '../../functions/ws/t/[slug].ts';
import { handleLiveSyncRequest } from '../../workers/live-sync/src/index.ts';
import { signInternalPublish } from '../../workers/live-sync/src/auth.ts';
import { createMemoryD1 } from './helpers/sqlite-d1.ts';
import { createNamespace, installWebSocketPair, liveSyncEnv, type FakeWebSocket } from './helpers/live-sync-harness.ts';
import type { DatabaseSync } from 'node:sqlite';

const SECRET = 'live-sync-internal-secret-32bytes!!';
const SLUG = 'group-order-live';
const TOURNAMENT_ID = 'group-order-live-id';

const SETUP_ORDER = [
  { id: 'g-iniciante', name: 'Iniciante' },
  { id: 'g-intermediario', name: 'Intermediário' },
  { id: 'g-avancado', name: 'Avançado' },
];
// Alphabetical order cached by the Durable Object before the setup-order fix.
const STALE_ORDER = [SETUP_ORDER[2]!, SETUP_ORDER[0]!, SETUP_ORDER[1]!];

function seed(sqlite: DatabaseSync) {
  sqlite
    .prepare(
      `INSERT INTO tournaments (
        id, slug, title, event_date, format, score_unit, score_mode, target_value, status, version, is_test, is_private_test, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(TOURNAMENT_ID, SLUG, 'Group Order', '2026-12-27', 'mexicano', 'games', 'total', 6, 'live', 12, 0, 0, '2026-12-27T00:00:00Z');
  for (const group of SETUP_ORDER) {
    sqlite
      .prepare('INSERT INTO groups (id, tournament_id, name, court_count) VALUES (?, ?, ?, ?)')
      .run(`${TOURNAMENT_ID}__${group.id}`, TOURNAMENT_ID, group.name, 1);
  }
}

function cachedSnapshot(groups: Array<{ id: string; name: string }>, version: number) {
  return {
    slug: SLUG,
    title: 'Group Order',
    eventDate: '2026-12-27',
    format: 'mexicano',
    status: 'live',
    version,
    scoreUnit: 'games',
    scoreMode: 'total',
    targetValue: 6,
    startTime: null,
    endTime: null,
    groups,
    courts: [],
    players: [],
    matches: [],
    groupRounds: {},
  };
}

async function publishToRoom(env: ReturnType<typeof liveSyncEnv>, groups: Array<{ id: string; name: string }>, version: number) {
  const pathname = `/internal/t/${SLUG}/publish`;
  const body = JSON.stringify({ status: 'live', version, updatedAt: '2026-12-27T00:00:00Z', snapshot: cachedSnapshot(groups, version) });
  const signature = await signInternalPublish(SECRET, 'POST', pathname, body);
  return handleLiveSyncRequest(
    new Request(`https://live.example${pathname}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${SECRET}`, 'X-Live-Sync-Signature': signature },
      body,
    }),
    env,
  );
}

function groupNames(message: string | undefined): string[] {
  const parsed = JSON.parse(message ?? '{}') as { snapshot?: { groups?: Array<{ name: string }> } };
  return (parsed.snapshot?.groups ?? []).map((group) => group.name);
}

describe('live-sync stale Durable Object snapshot refresh', () => {
  let restorePair: () => void;

  beforeEach(() => {
    restorePair = installWebSocketPair();
  });

  afterEach(() => {
    restorePair();
  });

  it('re-publishes the current D1 snapshot before a spectator upgrade so the replayed cache matches D1', async () => {
    const { d1, sqlite } = createMemoryD1();
    seed(sqlite);
    const { namespace, rooms } = createNamespace({} as never);
    const workerEnv = liveSyncEnv(d1, SECRET, namespace);

    // The room cached the alphabetical group order at version 12 before the ordering fix.
    expect((await publishToRoom(workerEnv, STALE_ORDER, 12)).status).toBe(200);

    const calls: string[] = [];
    const pagesEnv = {
      DB: d1,
      LIVE_SYNC_INTERNAL_SECRET: SECRET,
      LIVE_SYNC: {
        async fetch(input: RequestInfo | URL) {
          const request = input as Request;
          calls.push(`${request.method} ${new URL(request.url).pathname}`);
          return handleLiveSyncRequest(request, workerEnv);
        },
      },
    };

    const response = await wsProxyGet({
      request: new Request(`https://example.test/ws/t/${SLUG}`, { headers: { Upgrade: 'websocket' } }),
      env: pagesEnv,
      params: { slug: SLUG },
    });
    expect(response.status === 101 || response.headers.get('X-Parahyba-WebSocket') === 'upgraded').toBe(true);
    expect(calls[0]).toBe(`POST /internal/t/${SLUG}/publish`);
    expect(calls[1]).toBe(`GET /ws/t/${SLUG}`);

    const room = rooms.get(SLUG);
    const socket = room?.state.sockets.at(-1) as FakeWebSocket | undefined;
    expect(groupNames(socket?.sent[0])).toEqual(['Iniciante', 'Intermediário', 'Avançado']);
    const replayed = JSON.parse(socket?.sent[0] ?? '{}') as { version: number };
    expect(replayed.version).toBe(12);
  });

  it('still upgrades when the refresh publish fails', async () => {
    const { d1, sqlite } = createMemoryD1();
    seed(sqlite);
    let upgrades = 0;
    const response = await wsProxyGet({
      request: new Request(`https://example.test/ws/t/${SLUG}`, { headers: { Upgrade: 'websocket' } }),
      env: {
        DB: d1,
        LIVE_SYNC_INTERNAL_SECRET: SECRET,
        LIVE_SYNC: {
          async fetch(input: RequestInfo | URL) {
            const request = input as Request;
            if (request.method === 'POST') {
              throw new Error('worker down');
            }
            upgrades += 1;
            return new Response(null, { status: 204 });
          },
        },
      },
      params: { slug: SLUG },
    });
    expect(response.status).toBe(204);
    expect(upgrades).toBe(1);
  });

  it('lets a republish with the same version replace the cached room snapshot', async () => {
    const { d1, sqlite } = createMemoryD1();
    seed(sqlite);
    const { namespace, rooms } = createNamespace({} as never);
    const workerEnv = liveSyncEnv(d1, SECRET, namespace);
    await publishToRoom(workerEnv, STALE_ORDER, 12);
    await publishToRoom(workerEnv, SETUP_ORDER, 12);
    await handleLiveSyncRequest(new Request(`https://live.example/ws/t/${SLUG}`, { headers: { Upgrade: 'websocket' } }), workerEnv);
    const socket = rooms.get(SLUG)?.state.sockets.at(-1) as FakeWebSocket | undefined;
    expect(groupNames(socket?.sent[0])).toEqual(['Iniciante', 'Intermediário', 'Avançado']);
  });
});
