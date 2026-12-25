import { describe, expect, it } from '@rstest/core';
import { onRequest } from '../../functions/_middleware.ts';
import { SECURITY_HEADERS } from '../../functions/lib/headers.ts';

describe('Pages middleware', () => {
  it('passes WebSocket 101 upgrades through without reconstructing the response', async () => {
    const upgrade = {
      status: 101,
      statusText: 'Switching Protocols',
      headers: new Headers({ Upgrade: 'websocket' }),
      body: null,
      webSocket: { readyState: 1 },
    } as unknown as Response;

    const result = await onRequest({
      next: async () => upgrade,
    });

    expect(result).toBe(upgrade);
    expect(result.status).toBe(101);
    expect((result as Response & { webSocket?: unknown }).webSocket).toEqual({ readyState: 1 });
  });

  it('still applies security headers to ordinary Function responses', async () => {
    const result = await onRequest({
      next: async () => new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json' } }),
    });
    expect(result.status).toBe(200);
    expect(result.headers.get('Content-Security-Policy')).toBe(SECURITY_HEADERS['Content-Security-Policy']);
    expect(await result.json()).toEqual({ ok: true });
  });
});
