import { describe, expect, it } from '@rstest/core';
import { publishLiveSyncSnapshot, scheduleLiveSyncPublish } from '../../functions/lib/liveSyncPublish.ts';
import { liveSyncSignaturePayload } from '../../functions/lib/liveSyncAuth.ts';
import { createMemoryD1 } from './helpers/sqlite-d1.ts';
import type { D1Database, Env, LiveSyncBinding, PagesContext } from '../../functions/types.ts';
import type { DatabaseSync } from 'node:sqlite';

const SECRET = 'live-sync-internal-secret-32-bytes!!';

interface Captured {
  url: string;
  method: string;
  headers: Headers;
  body: string;
}

function binding(captured: Captured[], fail = false): LiveSyncBinding {
  return {
    async fetch(input: RequestInfo | URL) {
      if (fail) {
        throw new Error('worker down');
      }
      const request = input as Request;
      captured.push({ url: request.url, method: request.method, headers: request.headers, body: await request.text() });
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    },
  };
}

function insertTournament(
  sqlite: DatabaseSync,
  row: { id: string; slug: string; status: string; isTest?: number; isPrivate?: number },
): void {
  sqlite
    .prepare(
      `INSERT INTO tournaments (id, slug, title, event_date, format, status, version, is_test, created_at, is_private_test)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(row.id, row.slug, 'Club Open', '2026-12-26', 'americano', row.status, 3, row.isTest ?? 0, '2026-12-26T12:00:00.000Z', row.isPrivate ?? 0);
}

async function hmacHex(secret: string, data: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(data));
  return [...new Uint8Array(signature)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

describe('live-sync publish from Pages Functions', () => {
  it('publishes the public snapshot of a live tournament with Bearer and HMAC auth', async () => {
    const { d1, sqlite } = createMemoryD1();
    insertTournament(sqlite, { id: 't-live', slug: 'club-open', status: 'live' });
    const captured: Captured[] = [];
    const env: Env = { DB: d1 as D1Database, LIVE_SYNC: binding(captured), LIVE_SYNC_INTERNAL_SECRET: SECRET };
    await publishLiveSyncSnapshot(env, 'club-open');
    expect(captured).toHaveLength(1);
    const call = captured[0]!;
    expect(call.method).toBe('POST');
    expect(new URL(call.url).pathname).toBe('/internal/t/club-open/publish');
    expect(call.headers.get('Authorization')).toBe(`Bearer ${SECRET}`);
    expect(call.headers.get('X-Live-Sync-Signature')).toBe(
      await hmacHex(SECRET, liveSyncSignaturePayload('POST', '/internal/t/club-open/publish', call.body)),
    );
    const body = JSON.parse(call.body) as { status: string; version: number; updatedAt: string; snapshot: { slug: string } | null };
    expect(body.status).toBe('live');
    expect(body.version).toBe(3);
    expect(body.updatedAt).toBe('2026-12-26T12:00:00.000Z');
    expect(body.snapshot?.slug).toBe('club-open');
  });

  it('publishes a draft as unpublished so the room disconnects spectators', async () => {
    const { d1, sqlite } = createMemoryD1();
    insertTournament(sqlite, { id: 't-draft', slug: 'draft-open', status: 'draft' });
    const captured: Captured[] = [];
    await publishLiveSyncSnapshot({ DB: d1 as D1Database, LIVE_SYNC: binding(captured), LIVE_SYNC_INTERNAL_SECRET: SECRET }, 'draft-open');
    expect(captured).toHaveLength(1);
    const body = JSON.parse(captured[0]!.body) as { status: string; snapshot: unknown };
    expect(body.status).toBe('draft');
    expect(body.snapshot).toBeNull();
  });

  it('keeps private test drafts connected and never pushes club test tournaments', async () => {
    const { d1, sqlite } = createMemoryD1();
    insertTournament(sqlite, { id: 't-private', slug: 'private-open', status: 'draft', isPrivate: 1 });
    insertTournament(sqlite, { id: 't-test', slug: 'test-open', status: 'live', isTest: 1 });
    const captured: Captured[] = [];
    const env: Env = { DB: d1 as D1Database, LIVE_SYNC: binding(captured), LIVE_SYNC_INTERNAL_SECRET: SECRET };
    await publishLiveSyncSnapshot(env, 'private-open');
    await publishLiveSyncSnapshot(env, 'test-open');
    expect(captured).toHaveLength(1);
    const body = JSON.parse(captured[0]!.body) as { status: string; snapshot: { slug: string } | null };
    expect(body.status).toBe('live');
    expect(body.snapshot?.slug).toBe('private-open');
  });

  it('does nothing without the binding or a strong secret, and swallows Worker failures', async () => {
    const { d1, sqlite } = createMemoryD1();
    insertTournament(sqlite, { id: 't-live', slug: 'club-open', status: 'live' });
    const captured: Captured[] = [];
    await publishLiveSyncSnapshot({ DB: d1 as D1Database, LIVE_SYNC_INTERNAL_SECRET: SECRET }, 'club-open');
    await publishLiveSyncSnapshot({ DB: d1 as D1Database, LIVE_SYNC: binding(captured), LIVE_SYNC_INTERNAL_SECRET: 'short' }, 'club-open');
    await publishLiveSyncSnapshot({ DB: d1 as D1Database, LIVE_SYNC: binding(captured), LIVE_SYNC_INTERNAL_SECRET: SECRET }, '../bad');
    expect(captured).toHaveLength(0);
    await expect(
      publishLiveSyncSnapshot({ DB: d1 as D1Database, LIVE_SYNC: binding(captured, true), LIVE_SYNC_INTERNAL_SECRET: SECRET }, 'club-open'),
    ).resolves.toBeUndefined();
  });

  it('uses waitUntil when the Pages context provides it', async () => {
    const { d1, sqlite } = createMemoryD1();
    insertTournament(sqlite, { id: 't-live', slug: 'club-open', status: 'live' });
    const captured: Captured[] = [];
    const pending: Promise<unknown>[] = [];
    const context: PagesContext = {
      request: new Request('https://example.test/api/tournaments'),
      env: { DB: d1 as D1Database, LIVE_SYNC: binding(captured), LIVE_SYNC_INTERNAL_SECRET: SECRET },
      waitUntil: (promise) => {
        pending.push(promise);
      },
    };
    await scheduleLiveSyncPublish(context, 'club-open');
    expect(pending).toHaveLength(1);
    await Promise.all(pending);
    expect(captured).toHaveLength(1);

    const inline: Captured[] = [];
    await scheduleLiveSyncPublish(
      {
        request: new Request('https://example.test/api/tournaments'),
        env: { DB: d1 as D1Database, LIVE_SYNC: binding(inline), LIVE_SYNC_INTERNAL_SECRET: SECRET },
      },
      'club-open',
    );
    expect(inline).toHaveLength(1);
  });
});
