import { describe, expect, it } from '@rstest/core';
import { onRequestGet } from '../../functions/ws/t/[slug].ts';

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
});
