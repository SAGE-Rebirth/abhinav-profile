/*
 * GitHub Pages gives every file the same ten-minute cache and no way to change it.
 * This worker fixes that: hashed files are kept for good, pages are fetched fresh and
 * fall back to the last copy when offline.
 */
const VERSION = '__VERSION__';
const ASSETS = new Set(__ASSETS__);
const SCOPE = new URL(self.registration.scope).pathname;
const KEEP = `site:${SCOPE}:assets`;
const PAGES = `site:${SCOPE}:pages:${VERSION}`;

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        // Only this site's own caches: other projects share the github.io origin.
        if (name.startsWith(`site:${SCOPE}:`) && name !== KEEP && name !== PAGES) await caches.delete(name);
      }
      const cache = await caches.open(KEEP);
      for (const request of await cache.keys()) {
        if (!ASSETS.has(new URL(request.url).pathname.slice(SCOPE.length))) await cache.delete(request);
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin || !url.pathname.startsWith(SCOPE)) return;
  const path = url.pathname.slice(SCOPE.length);
  if (path.startsWith('dev/')) return; // the dev build has its own worker

  if (ASSETS.has(path)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(KEEP);
        const hit = await cache.match(request);
        if (hit) return hit;
        const res = await fetch(request);
        if (res.ok) event.waitUntil(cache.put(request, res.clone()));
        return res;
      })(),
    );
  } else if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(PAGES);
        try {
          // Ask the server each time: the browser's own cache could still hold the previous release.
          const res = await fetch(request, { cache: 'no-cache' });
          if (res.ok) event.waitUntil(cache.put(url.pathname, res.clone()));
          return res;
        } catch {
          return (await cache.match(url.pathname)) ?? Response.error();
        }
      })(),
    );
  }
});
