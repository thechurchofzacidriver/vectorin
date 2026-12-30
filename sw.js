/* Vectorin Service Worker — deletes ONLY caches prefixed with "vectorin-" */
const CACHE_NAME = 'vectorin-v1.4.0';
const ASSETS = [
  './',
  './index.html',
  './guide.html',
  './manifest.json',
  './vectorin-dsp.js',
  './observatory.js',
  './vectorin.css'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key.startsWith('vectorin-') && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

// network first so updates reach users; cache is the offline fallback
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(fetch(event.request).then((res) => {
    if (res && res.status === 200 && res.type === 'basic') { const copy = res.clone(); caches.open(CACHE_NAME).then((c) => c.put(event.request, copy)); }
    return res;
  }).catch(() => caches.match(event.request, { ignoreSearch: true }).then((c) => c || caches.match('./index.html'))));
});
