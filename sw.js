/* WorkBook Service Worker
 * Offline app-shell cache. The application itself is a single HTML file.
 */
'use strict';

const CACHE_PREFIX = 'workbook-app-shell-';
const CACHE_NAME = CACHE_PREFIX + 'v1';
const SCOPE_URL = self.registration.scope;
const INDEX_URL = new URL('index.html', SCOPE_URL).href;
const SHELL_URLS = [
  INDEX_URL,
  new URL('manifest.webmanifest', SCOPE_URL).href
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    const appResponse = await fetch(INDEX_URL, { cache: 'reload' });
    if (!appResponse.ok) throw new Error('WorkBook app shell could not be cached');
    await cache.put(INDEX_URL, appResponse);

    const manifestUrl = SHELL_URLS[1];
    try {
      const manifestResponse = await fetch(manifestUrl, { cache: 'reload' });
      if (manifestResponse.ok) await cache.put(manifestUrl, manifestResponse);
    } catch (_) {
      // The app shell is essential; the manifest is optional for offline use.
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.map(key => {
      if (key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME) {
        return caches.delete(key);
      }
    }));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response && response.ok) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(INDEX_URL, response.clone());
        }
        return response;
      } catch (_) {
        const cached = await caches.match(INDEX_URL);
        return cached || Response.error();
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cached = await caches.match(request);
    if (cached) return cached;

    try {
      const response = await fetch(request);
      if (response && response.ok) {
        const cache = await caches.open(CACHE_NAME);
        await cache.put(request, response.clone());
      }
      return response;
    } catch (_) {
      return cached || Response.error();
    }
  })());
});

self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
