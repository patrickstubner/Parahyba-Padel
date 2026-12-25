/* Parahyba Padel service worker: same-origin GET only, never cache /api/*, lazy /tesseract/*. */
const CACHE_PREFIX = 'parahyba-shell-';
const CACHE_VERSION = 'v0.1.0';
const CACHE_NAME = CACHE_PREFIX + CACHE_VERSION;
const TESSERACT_CACHE = 'parahyba-tesseract-v1';
const SHELL_URLS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/maskable-512.png',
  '/icons/apple-touch-icon-180.png',
];

function isApiPath(pathname) {
  return pathname === '/api' || pathname.startsWith('/api/');
}

function isLiveSyncPath(pathname) {
  return pathname === '/ws' || pathname.startsWith('/ws/');
}

function isTesseractPath(pathname) {
  return pathname === '/tesseract' || pathname.startsWith('/tesseract/');
}

function isCacheableResponse(response) {
  return Boolean(response && response.ok && response.type === 'basic');
}

async function putCache(cacheName, request, response) {
  if (!isCacheableResponse(response)) {
    return;
  }
  const cache = await caches.open(cacheName);
  await cache.put(request, response.clone());
}

async function cacheFirst(request, cacheName) {
  const cached = await caches.match(request);
  if (cached) {
    return cached;
  }
  const response = await fetch(request);
  await putCache(cacheName, request, response);
  return response;
}

async function runtimeCache(request) {
  const cached = await caches.match(request);
  if (cached) {
    return cached;
  }
  const response = await fetch(request);
  await putCache(CACHE_NAME, request, response);
  return response;
}

async function navigationFallback() {
  return (await caches.match('/index.html')) || (await caches.match('/')) || Response.error();
}

async function handleNavigation(request) {
  try {
    const response = await fetch(request);
    if (isCacheableResponse(response)) {
      const cache = await caches.open(CACHE_NAME);
      await cache.put('/index.html', response.clone());
    }
    return response;
  } catch {
    return navigationFallback();
  }
}

async function precacheAppShell() {
  const cache = await caches.open(CACHE_NAME);
  const shellUrls = SHELL_URLS.filter((url) => !url.startsWith('/tesseract') && !url.startsWith('/api'));
  await cache.addAll(shellUrls);
  const indexResponse = await fetch('/index.html');
  if (!isCacheableResponse(indexResponse)) {
    return;
  }
  const html = await indexResponse.clone().text();
  await cache.put('/index.html', indexResponse);
  const hashedAssets = [...html.matchAll(/(?:src|href)="(\/static\/[^"]+)"/g)].map((match) => match[1]);
  if (hashedAssets.length > 0) {
    await cache.addAll(hashedAssets);
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(precacheAppShell());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      const previous = keys
        .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
        .sort()
        .pop();
      return Promise.all(
        keys.map((name) => {
          if (name === CACHE_NAME || name === TESSERACT_CACHE || name === previous) {
            return Promise.resolve(false);
          }
          if (name.startsWith(CACHE_PREFIX)) {
            return caches.delete(name);
          }
          return Promise.resolve(false);
        }),
      );
    }),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') {
    return;
  }
  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }
  if (url.origin !== self.location.origin) {
    return;
  }
  if (isApiPath(url.pathname) || isLiveSyncPath(url.pathname)) {
    event.respondWith(fetch(request));
    return;
  }
  if (request.mode === 'navigate') {
    event.respondWith(handleNavigation(request));
    return;
  }
  if (isTesseractPath(url.pathname)) {
    event.respondWith(cacheFirst(request, TESSERACT_CACHE));
    return;
  }
  event.respondWith(runtimeCache(request));
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') {
    return;
  }
});
