import { describe, expect, it } from '@rstest/core';
import { onRequestGet } from '../../functions/ws/t/[slug].ts';
import { createMemoryD1 } from './helpers/sqlite-d1.ts';

describe('Pages live-sync WebSocket proxy', () => {
  it('returns 503 without contacting a Worker when LIVE_SYNC is unbound', async () => {
    const response = await onRequestGet({
      request: new Request('https://example.test/ws/t/club-open', { headers: { Upgrade: 'websocket' } }),
      env: {},
      params: { slug: 'club-open' },
    });
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: 'unavailable' });
    expect(response.headers.get('Cache-Control')).toBe('no-store');
  });

  it('rejects invalid slugs and non-upgrade requests', async () => {
    const invalid = await onRequestGet({
      request: new Request('https://example.test/ws/t/NOT_VALID', { headers: { Upgrade: 'websocket' } }),
      env: {},
      params: { slug: 'NOT_VALID' },
    });
    expect(invalid.status).toBe(400);

    const noUpgrade = await onRequestGet({
      request: new Request('https://example.test/ws/t/club-open'),
      env: { LIVE_SYNC: { fetch: async () => new Response('nope') } },
      params: { slug: 'club-open' },
    });
    expect(noUpgrade.status).toBe(426);
  });

  it('rejects cross-origin WebSocket upgrades and accepts same-origin or missing Origin', async () => {
    let forwarded = 0;
    const env = {
      LIVE_SYNC: {
        fetch: async () => {
          forwarded += 1;
          return new Response(null, { status: 204 });
        },
      },
    };

    const cross = await onRequestGet({
      request: new Request('https://example.test/ws/t/club-open', {
        headers: { Upgrade: 'websocket', Origin: 'https://evil.example' },
      }),
      env,
      params: { slug: 'club-open' },
    });
    expect(cross.status).toBe(403);
    expect(cross.headers.get('Cache-Control')).toBe('no-store');
    expect(await cross.json()).toEqual({ error: 'forbidden' });
    expect(forwarded).toBe(0);

    const same = await onRequestGet({
      request: new Request('https://example.test/ws/t/club-open', {
        headers: { Upgrade: 'websocket', Origin: 'https://example.test' },
      }),
      env,
      params: { slug: 'club-open' },
    });
    expect(same.status).toBe(204);

    const missing = await onRequestGet({
      request: new Request('https://example.test/ws/t/club-open', {
        headers: { Upgrade: 'websocket' },
      }),
      env,
      params: { slug: 'club-open' },
    });
    expect(missing.status).toBe(204);
    expect(forwarded).toBe(2);
  });

  it('returns 404 for is_test tournaments without forwarding the upgrade', async () => {
    const { d1, sqlite } = createMemoryD1();
    sqlite
      .prepare(
        `INSERT INTO tournaments (
          id, slug, title, event_date, format, status, version, is_test, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run('test-1', 'hidden-test', 'Hidden Test', '2026-12-25', 'americano', 'live', 1, 1, '2026-12-25T00:00:00Z');
    let forwarded = 0;
    const response = await onRequestGet({
      request: new Request('https://example.test/ws/t/hidden-test', { headers: { Upgrade: 'websocket' } }),
      env: {
        DB: d1,
        LIVE_SYNC: {
          fetch: async () => {
            forwarded += 1;
            return new Response(null, { status: 204 });
          },
        },
      },
      params: { slug: 'hidden-test' },
    });
    expect(response.status).toBe(404);
    expect(forwarded).toBe(0);
  });
});
