import { afterEach, describe, expect, it, rs } from '@rstest/core';
import { APP_VERSION } from '../../src/version.ts';
import { loadSystemStatus, localStatusSnapshot, measureLocalStorageBytes, parseStatusPayload } from '../../src/lib/systemStatus.ts';
import packageJson from '../../package.json';

describe('system status loading and fallback', () => {
  afterEach(() => {
    rs.unstubAllGlobals();
    window.localStorage.clear();
  });

  it('uses package.json as the single version source of truth', () => {
    expect(APP_VERSION).toBe(packageJson.version);
  });

  it('measures local browser storage and builds a silent local fallback', () => {
    window.localStorage.setItem('parahyba-padel-session-v1', '{"ok":true}');
    expect(measureLocalStorageBytes(window.localStorage)).toBeGreaterThan(0);
    const snapshot = localStatusSnapshot(window.localStorage);
    expect(snapshot.source).toBe('local');
    expect(snapshot.usage.localStorageBytes).toBeGreaterThan(0);
    expect(snapshot.limits.d1ReadsPerDay).toBe(5_000_000);
    expect(snapshot.usage.d1ReadsToday).toBeNull();
  });

  it('parses a valid /api/status payload and ignores unsafe shapes', () => {
    const parsed = parseStatusPayload({
      version: '0.1.0',
      database: 'ok',
      limits: { d1Bytes: 100, d1ReadsPerDay: 10, d1WritesPerDay: 10, workerRequestsPerDay: 10, cloudinaryCreditsPer30Days: 25 },
      usage: { d1Bytes: 20, d1ReadsToday: 4, d1WritesToday: 1, workerRequestsToday: 2, cloudinaryCredits: 0 },
    });
    expect(parsed?.source).toBe('server');
    expect(parsed?.usage.d1Bytes).toBe(20);
    expect(parseStatusPayload('nope')).toBeNull();
    expect(parseStatusPayload({ usage: { d1Bytes: -4 } })?.usage.d1Bytes).toBeNull();
  });

  it('falls back locally when /api/status is unavailable', async () => {
    window.localStorage.setItem('demo', 'value');
    rs.stubGlobal(
      'fetch',
      rs.fn(async () => {
        throw new Error('offline');
      }),
    );
    const offline = await loadSystemStatus(fetch, window.localStorage);
    expect(offline.source).toBe('local');
    expect(offline.usage.localStorageBytes).toBeGreaterThan(0);

    rs.stubGlobal(
      'fetch',
      rs.fn(async () => new Response('missing', { status: 404, headers: { 'Content-Type': 'text/plain' } })),
    );
    const missing = await loadSystemStatus(fetch, window.localStorage);
    expect(missing.source).toBe('local');
  });

  it('uses the server snapshot when /api/status returns JSON', async () => {
    rs.stubGlobal(
      'fetch',
      rs.fn(
        async () =>
          new Response(
            JSON.stringify({
              version: '0.1.0',
              database: 'ok',
              limits: {
                d1Bytes: 524288000,
                d1ReadsPerDay: 5000000,
                d1WritesPerDay: 100000,
                workerRequestsPerDay: 100000,
                cloudinaryCreditsPer30Days: 25,
              },
              usage: { d1Bytes: 4096, d1ReadsToday: null, d1WritesToday: null, workerRequestsToday: null, cloudinaryCredits: 0 },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json; charset=utf-8' } },
          ),
      ),
    );
    const snapshot = await loadSystemStatus(fetch, window.localStorage);
    expect(snapshot.source).toBe('server');
    expect(snapshot.usage.d1Bytes).toBe(4096);
    expect(snapshot.database).toBe('ok');
  });
});
