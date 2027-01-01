'use strict';
// Cache application files only. User-opened JSON never enters Cache Storage.
const CACHE = 'penceful-shell-v41';
const FILES = [
  './',
  './index.html',
  './style.css',
  './document.js',
  './budget.js',
  './yearly.js',
  './audit.js',
  './budget-ui.js',
  './app.js',
];
const shellURLs = new Set(FILES.map((path) => new URL(path, self.registration.scope).href));
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('penceful-shell-') && key !== CACHE)
            .map((key) => caches.delete(key)),
        ),
      ),
  );
});
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET' || !shellURLs.has(event.request.url)) return;
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const saved = await cache.match(event.request);
      return saved || fetch(event.request);
    }),
  );
});
