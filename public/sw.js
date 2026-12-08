const CACHE_NAME = 'dongheng-static-v4';

function scopedUrl(relPath) {
  return new URL(relPath, self.registration.scope).toString();
}

const PRECACHE_REL_PATHS = [
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'images/body/body_front.jpg',
  'images/body/body_back.jpg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_REL_PATHS.map(scopedUrl)).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const scopePath = new URL(self.registration.scope).pathname;
  if (!url.pathname.startsWith(scopePath)) return;
  const relPath = url.pathname.slice(scopePath.length);

  // API & dynamic user uploads always go directly to network to avoid stale clinical records
  if (relPath.startsWith('api/') || relPath.startsWith('uploads/')) {
    return;
  }

  // Strict Immutable Cache-First for on-demand MediaPipe WASM / .task binaries (0KB revalidation when cached)
  if (relPath.startsWith('mediapipe/')) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) {
          return cached;
        }
        const response = await fetch(request);
        if (response && response.ok) {
          cache.put(request, response.clone());
        }
        return response;
      })
    );
    return;
  }

  // Cache-First with background refresh for static 3D illustrations and PWA icons
  if (relPath.startsWith('images/') || relPath.startsWith('icons/')) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request);
        const networkPromise = fetch(request)
          .then((response) => {
            if (response && response.ok) {
              cache.put(request, response.clone());
            }
            return response;
          })
          .catch(() => cached);
        return cached || networkPromise;
      })
    );
  }
});
