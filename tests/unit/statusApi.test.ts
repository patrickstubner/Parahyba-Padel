import { describe, expect, it } from '@rstest/core';
import { onRequestGet, onRequestHead } from '../../functions/api/status.ts';
import { SECURITY_HEADERS } from '../../functions/lib/headers.ts';
import { nextUtcMidnightIso } from '../../functions/lib/status.ts';
import type { D1Database } from '../../functions/types.ts';
import { createMemoryD1 } from './helpers/sqlite-d1.ts';
import packageJson from '../../package.json';

describe('/api/status', () => {
  it('returns free-tier caps, version, and D1 size without secrets', async () => {
    const { d1 } = createMemoryD1();
    const response = await onRequestGet({
      request: new Request('https://example.test/api/status'),
      env: { DB: d1 },
    });
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      status: string;
      version: string;
      database: string;
      resetAtUtc: string;
      usage: { d1Bytes: number | null };
      limits: { d1ReadsPerDay: number };
    };
    expect(body.status).toBe('ok');
    expect(body.version).toBe(packageJson.version);
    expect(body.database).toBe('ok');
    expect(body.resetAtUtc).toBe(nextUtcMidnightIso());
    expect(body.limits.d1ReadsPerDay).toBe(5_000_000);
    expect(body.usage.d1Bytes === null || body.usage.d1Bytes >= 0).toBe(true);
    expect(JSON.stringify(body)).not.toMatch(/account|token|secret|api[_-]?key/i);
    expect(response.headers.get('Content-Security-Policy')).toBe(SECURITY_HEADERS['Content-Security-Policy']);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
  });

  it('returns degraded metrics without leaking internals when D1 is missing or failing', async () => {
    const unbound = await onRequestGet({
      request: new Request('https://example.test/api/status'),
      env: {},
    });
    expect(unbound.status).toBe(200);
    expect(await unbound.json()).toMatchObject({ status: 'degraded', database: 'unbound', usage: { d1Bytes: null } });

    const failingDb: D1Database = {
      prepare() {
        throw new Error('secret d1 failure');
      },
    };
    const failed = await onRequestGet({
      request: new Request('https://example.test/api/status'),
      env: { DB: failingDb },
    });
    const text = await failed.text();
    expect(text).not.toContain('secret d1 failure');
    expect(JSON.parse(text)).toMatchObject({ status: 'degraded', database: 'unavailable' });
  });

  it('supports HEAD without a body', async () => {
    const { d1 } = createMemoryD1();
    const response = await onRequestHead({
      request: new Request('https://example.test/api/status', { method: 'HEAD' }),
      env: { DB: d1 },
    });
    expect(response.status).toBe(200);
    expect(await response.text()).toBe('');
  });
});
