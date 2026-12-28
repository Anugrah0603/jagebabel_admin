// JageBabel Static Asset Offline Cache Service Worker (Cache API)
const CACHE_NAME = 'jagebabel-static-v1';
const STATIC_EXTENSIONS = /\.(?:png|jpg|jpeg|webp|avif|svg|ico|woff2?)$/i;

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      cache.addAll([
        '/assets/logo 2.png',
        '/assets/jagebabel-app-icon.png',
      ]).catch(() => undefined)
    )
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key.startsWith('jagebabel-static-') && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Cache-first hanya untuk aset statis lokal (/assets/*) dan gambar publik Supabase Storage
  const isLocalAsset = url.origin === self.location.origin && url.pathname.startsWith('/assets/');
  const isSupabaseMedia =
    url.hostname.endsWith('.supabase.co') &&
    url.pathname.includes('/storage/v1/object/public/') &&
    STATIC_EXTENSIONS.test(url.pathname);

  if (!isLocalAsset && !isSupabaseMedia) return;

  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((networkRes) => {
        if (networkRes && networkRes.status === 200) {
          const clone = networkRes.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => undefined);
        }
        return networkRes;
      });
    })
  );
});
