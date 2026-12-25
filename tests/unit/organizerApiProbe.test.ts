import { afterEach, describe, expect, it, rs } from '@rstest/core';
import { probeOrganizerApi } from '../../src/lib/organizerApi.ts';

describe('organizer API probe', () => {
  afterEach(() => {
    rs.unstubAllGlobals();
  });

  it('treats an HTML SPA fallback as Functions unavailable', async () => {
    rs.stubGlobal(
      'fetch',
      rs.fn(async () => new Response('<!doctype html><title>app</title>', { status: 200, headers: { 'Content-Type': 'text/html' } })),
    );
    expect(await probeOrganizerApi()).toBe(false);
  });

  it('accepts a JSON health payload', async () => {
    rs.stubGlobal(
      'fetch',
      rs.fn(async () => new Response(JSON.stringify({ status: 'ok', database: 'ok' }), { status: 200, headers: { 'Content-Type': 'application/json' } })),
    );
    expect(await probeOrganizerApi()).toBe(true);
  });
});
