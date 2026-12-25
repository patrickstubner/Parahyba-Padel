import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from '@rstest/core';
import {
  cacheStrategyFor,
  cachesToDelete,
  isApiPath,
  previousShellCache,
  shouldInterceptRequest,
  shouldPrecacheUrl,
  shouldReloadOnControllerChange,
  shouldSkipWaitingDuringTournament,
  SW_CACHE_NAME,
  SW_SHELL_URLS,
  SW_TESSERACT_CACHE,
} from '../../src/lib/swPolicy.ts';

const ORIGIN = 'https://parahyba.local';

describe('service worker caching policy', () => {
  it('intercepts same-origin GET requests only', () => {
    expect(shouldInterceptRequest({ method: 'GET', url: `${ORIGIN}/static/js/app.js` }, ORIGIN)).toBe(true);
    expect(shouldInterceptRequest({ method: 'POST', url: `${ORIGIN}/api/sync` }, ORIGIN)).toBe(false);
    expect(shouldInterceptRequest({ method: 'GET', url: 'https://cdn.example/app.js' }, ORIGIN)).toBe(false);
  });

  it('never caches /api/* and uses network-only for those paths', () => {
    expect(isApiPath('/api/status')).toBe(true);
    expect(cacheStrategyFor({ method: 'GET', url: `${ORIGIN}/api/t/club-open` }, ORIGIN)).toBe('network-only');
    expect(cacheStrategyFor({ method: 'GET', url: `${ORIGIN}/api/health` }, ORIGIN)).toBe('network-only');
    expect(cacheStrategyFor({ method: 'GET', url: `${ORIGIN}/ws/t/club-open` }, ORIGIN)).toBe('network-only');
    expect(shouldPrecacheUrl('/api/status')).toBe(false);
    expect(shouldPrecacheUrl('/ws/t/club-open')).toBe(false);
  });

  it('caches tesseract assets lazily and keeps them out of the install precache list', () => {
    expect(cacheStrategyFor({ method: 'GET', url: `${ORIGIN}/tesseract/worker.min.js` }, ORIGIN)).toBe('cache-first');
    expect(SW_SHELL_URLS.some((url) => url.startsWith('/tesseract'))).toBe(false);
    expect(shouldPrecacheUrl('/tesseract/lang/por.traineddata.gz')).toBe(false);
  });

  it('falls back to the cached app shell for navigations and cleans versioned caches', () => {
    expect(cacheStrategyFor({ method: 'GET', url: `${ORIGIN}/t/club-open`, mode: 'navigate' }, ORIGIN)).toBe('navigation');
    const existing = [SW_CACHE_NAME, 'parahyba-shell-v0.0.9', 'parahyba-shell-v0.0.8', SW_TESSERACT_CACHE, 'other'];
    const previous = previousShellCache(existing, SW_CACHE_NAME);
    expect(previous).toBe('parahyba-shell-v0.0.9');
    expect(cachesToDelete(existing, SW_CACHE_NAME, previous)).toEqual(['parahyba-shell-v0.0.8']);
  });

  it('does not force skipWaiting or reload during an active tournament session', () => {
    expect(shouldSkipWaitingDuringTournament()).toBe(false);
    expect(shouldReloadOnControllerChange()).toBe(false);
  });

  it('ships a service worker that encodes the same cache guards', () => {
    const source = readFileSync(join(process.cwd(), 'public/sw.js'), 'utf8');
    expect(source).toContain("request.method !== 'GET'");
    expect(source).toContain('url.origin !== self.location.origin');
    expect(source).toContain("pathname.startsWith('/api/')");
    expect(source).toContain('event.respondWith(fetch(request))');
    expect(source).toContain("pathname.startsWith('/tesseract/')");
    expect(source).toContain("SHELL_URLS.filter((url) => !url.startsWith('/tesseract') && !url.startsWith('/api'))");
    expect(source).toContain('\\/static\\/');
    expect(source).toContain("caches.match('/index.html')");
    expect(source).toContain('parahyba-shell-');
    expect(source).not.toContain('skipWaiting(');
    expect(source).not.toContain('/tesseract/worker.min.js');
  });
});
