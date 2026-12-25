import { describe, expect, it } from '@rstest/core';
import { onRequestGet, onRequestHead } from '../../functions/api/health.ts';
import { SECURITY_HEADERS } from '../../functions/lib/headers.ts';
import type { D1Database } from '../../functions/types.ts';
import { createMemoryD1 } from './helpers/sqlite-d1.ts';

describe('/api/health', () => {
  it('returns ok when D1 answers a parameterized ping', async () => {
    const { d1 } = createMemoryD1();
    const response = await onRequestGet({
      request: new Request('https://example.test/api/health'),
      env: { DB: d1 },
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: 'ok', database: 'ok' });
    expect(response.headers.get('Content-Security-Policy')).toBe(SECURITY_HEADERS['Content-Security-Policy']);
    expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(response.headers.get('Cache-Control')).toBe('no-store');
  });

  it('returns degraded without leaking internals when D1 is missing or failing', async () => {
    const unbound = await onRequestGet({
      request: new Request('https://example.test/api/health'),
      env: {},
    });
    expect(unbound.status).toBe(503);
    expect(await unbound.json()).toEqual({ status: 'degraded', database: 'unbound' });

    const failingDb: D1Database = {
      prepare() {
        throw new Error('secret d1 failure');
      },
    };
    const failed = await onRequestGet({
      request: new Request('https://example.test/api/health'),
      env: { DB: failingDb },
    });
    expect(failed.status).toBe(503);
    const body = await failed.text();
    expect(body).toBe(JSON.stringify({ status: 'degraded', database: 'unavailable' }));
    expect(body).not.toContain('secret d1 failure');
  });

  it('supports HEAD without a body', async () => {
    const { d1 } = createMemoryD1();
    const response = await onRequestHead({
      request: new Request('https://example.test/api/health', { method: 'HEAD' }),
      env: { DB: d1 },
    });
    expect(response.status).toBe(200);
    expect(await response.text()).toBe('');
  });
});
