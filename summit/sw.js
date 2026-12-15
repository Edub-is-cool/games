// Summit service worker: makes the app work offline.
// CONTENT_VERSION is rewritten by the program's sync script whenever the docs change.
// Bump SHELL_VERSION when index.html / app.js / style.css change in a way that must reach installed apps right away.
const CONTENT_VERSION = '7cf04d396e';
const SHELL_VERSION = '2';
const CACHE = `summit-${SHELL_VERSION}-${CONTENT_VERSION}`;
const SHELL = [
  './', 'index.html', 'style.css', 'app.js', 'questions.js', 'bgm.js', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-32.png',
  'content/index.json',
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(SHELL);
    const index = await (await fetch('content/index.json', { cache: 'no-store' })).json();
    await cache.addAll(index.docs.map(d => 'content/' + d.path));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith('summit-') && k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

// Stale-while-revalidate: answer from the cache right away, refresh it in the background.
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(req, { ignoreSearch: true });
    const network = fetch(req).then(res => {
      if (res.ok) cache.put(req, res.clone());
      return res;
    }).catch(() => null);
    if (cached) { event.waitUntil(network); return cached; }
    const res = await network;
    if (res) return res;
    if (req.mode === 'navigate') return (await cache.match('index.html')) || Response.error();
    return Response.error();
  })());
});
