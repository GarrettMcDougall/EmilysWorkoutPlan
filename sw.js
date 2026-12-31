// Raise this number before every push, or phones will keep the old version.
const VERSION = '1.1.0';

const PREFIX = 'blocklog-';
const CACHE = PREFIX + VERSION;
const FILES = [
  './',
  './index.html',
  './app.css',
  './manifest.webmanifest',
  './js/badge-art.js',
  './js/badges.js',
  './js/engine.js',
  './js/files.js',
  './js/schema.js',
  './js/store.js',
  './js/timer.js',
  './js/ui.js',
  './blocks/block-01.json',
  './fonts/playfair-display-latin-wght-normal.woff2',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/leopard.svg',
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE).then(cache => cache.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))),
  );
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    // Other sites on the same github.io address share this storage, so only remove our own.
    for (const key of await caches.keys()) {
      if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (event.data === 'apply-update') self.skipWaiting();
  if (event.data === 'version') event.ports[0]?.postMessage(VERSION);
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(request.mode === 'navigate' ? './index.html' : request, { ignoreSearch: true });
    return hit || fetch(request);
  })());
});
