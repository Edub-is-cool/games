// Knockout Party service worker: makes the game an installable app (PWA) that also opens offline.
// Network first, so a new version always shows up when you're online; the cached copy is only used
// when there's no connection. Built files with a hash in their name (assets/) never change, so they
// come straight from the cache, and old ones are cleared out when a new version of the page arrives.
const CACHE = 'kp-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; // PeerJS and other sites go straight to the network
  const hashed = url.pathname.includes('/assets/');
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (hashed) {
      const hit = await cache.match(req);
      if (hit) return hit;
    }
    try {
      const res = await fetch(req);
      if (res.ok) {
        await cache.put(req, res.clone());
        if (req.mode === 'navigate') prune(cache, await res.clone().text());
      }
      return res;
    } catch (err) {
      const hit = await cache.match(req, { ignoreSearch: true });
      if (hit) return hit;
      throw err;
    }
  })());
});

// Drop cached built files the current page no longer uses (each version's bundle is a few MB).
async function prune(cache, html) {
  for (const key of await cache.keys()) {
    const path = new URL(key.url).pathname;
    if (!path.includes('/assets/')) continue;
    const name = path.slice(path.lastIndexOf('/') + 1);
    if (!html.includes(name)) await cache.delete(key);
  }
}
