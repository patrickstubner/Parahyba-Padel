export const SW_CACHE_PREFIX = 'parahyba-shell-';
export const SW_CACHE_VERSION = 'v0.1.0';
export const SW_CACHE_NAME = `${SW_CACHE_PREFIX}${SW_CACHE_VERSION}`;
export const SW_TESSERACT_CACHE = 'parahyba-tesseract-v1';
export const SW_SHELL_URLS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/maskable-512.png',
  '/icons/apple-touch-icon-180.png',
] as const;

export type SwCacheStrategy = 'network-only' | 'cache-first' | 'navigation' | 'runtime';

export interface SwRequestLike {
  method: string;
  url: string;
  mode?: string;
}

export function parseRequestUrl(url: string, origin: string): URL | null {
  try {
    return new URL(url, origin);
  } catch {
    return null;
  }
}

export function isSameOriginGet(request: SwRequestLike, origin: string): boolean {
  if (request.method !== 'GET') {
    return false;
  }
  const parsed = parseRequestUrl(request.url, origin);
  return parsed !== null && parsed.origin === origin;
}

export function isApiPath(pathname: string): boolean {
  return pathname === '/api' || pathname.startsWith('/api/');
}

export function isLiveSyncPath(pathname: string): boolean {
  return pathname === '/ws' || pathname.startsWith('/ws/');
}

export function isTesseractPath(pathname: string): boolean {
  return pathname === '/tesseract' || pathname.startsWith('/tesseract/');
}

export function shouldInterceptRequest(request: SwRequestLike, origin: string): boolean {
  return isSameOriginGet(request, origin);
}

export function cacheStrategyFor(request: SwRequestLike, origin: string): SwCacheStrategy | null {
  if (!shouldInterceptRequest(request, origin)) {
    return null;
  }
  const parsed = parseRequestUrl(request.url, origin);
  if (!parsed) {
    return null;
  }
  if (isApiPath(parsed.pathname) || isLiveSyncPath(parsed.pathname)) {
    return 'network-only';
  }
  if (request.mode === 'navigate') {
    return 'navigation';
  }
  if (isTesseractPath(parsed.pathname)) {
    return 'cache-first';
  }
  return 'runtime';
}

export function shouldPrecacheUrl(url: string): boolean {
  const parsed = parseRequestUrl(url, 'https://parahyba.local');
  if (!parsed) {
    return false;
  }
  if (isApiPath(parsed.pathname) || isLiveSyncPath(parsed.pathname) || isTesseractPath(parsed.pathname)) {
    return false;
  }
  return (SW_SHELL_URLS as readonly string[]).includes(parsed.pathname);
}

export function cachesToDelete(existing: string[], currentCache: string, previousCache: string | null): string[] {
  return existing.filter((name) => {
    if (!name.startsWith(SW_CACHE_PREFIX) && name !== SW_TESSERACT_CACHE) {
      return false;
    }
    if (name === currentCache || name === SW_TESSERACT_CACHE) {
      return false;
    }
    if (previousCache && name === previousCache) {
      return false;
    }
    return name.startsWith(SW_CACHE_PREFIX);
  });
}

export function previousShellCache(existing: string[], currentCache: string): string | null {
  const shells = existing.filter((name) => name.startsWith(SW_CACHE_PREFIX) && name !== currentCache).sort();
  return shells.length > 0 ? (shells[shells.length - 1] ?? null) : null;
}

export function shouldSkipWaitingDuringTournament(): boolean {
  return false;
}

export function shouldReloadOnControllerChange(): boolean {
  return false;
}
