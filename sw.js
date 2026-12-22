/**
 * NEXUS – Service Worker (sw.js)
 * GitHub Pages alt dizin (subpath) uyumlu, tam çevrimdışı önbellekleme.
 */
const CACHE_VERSION = 'nexus-v3.0.0';

const CORE_ASSETS = [
  './',
  './index.html',
  './tv.html',
  './manifest.json',
  './assets/css/style.css',
  './assets/css/responsive.css',
  './assets/css/tv.css',
  './assets/js/provinces.js',
  './assets/js/database.js',
  './assets/js/supabase-sync.js',
  './assets/js/app.js',
  './assets/js/news.js',
  './assets/js/assistant.js',
  './assets/js/dashboard.js',
  './assets/js/finance.js',
  './assets/js/tasks.js',
  './assets/js/calendar.js',
  './assets/js/home.js',
  './assets/js/vehicle.js',
  './assets/js/notes.js',
  './assets/js/documents.js',
  './assets/js/network.js',
  './assets/js/settings.js',
  './assets/js/tv.js',
  './assets/icons/icon.svg',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/icon-maskable-512.png',
  './assets/icons/apple-touch-icon.png',
  './assets/icons/favicon-32.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then((cache) => cache.addAll(CORE_ASSETS))
      .then(() => self.skipWaiting())
      .catch((err) => console.warn('[NEXUS SW] Install cache partial:', err))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Canlı hava durumu API istekleri: Network-first, hata olursa sessizce geç
  if (url.hostname.includes('open-meteo.com')) {
    event.respondWith(
      fetch(req).catch(() => caches.match(req))
    );
    return;
  }

  // Sayfa navigasyonları (index.html / tv.html): Network-first, offline'da önbellek
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_VERSION).then((cache) => cache.put(req, copy));
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match('./index.html')))
    );
    return;
  }

  // Aynı origin statik dosyaları ve CDN kütüphaneleri: Stale-While-Revalidate
  event.respondWith(
    caches.match(req).then((cached) => {
      const networkFetch = fetch(req)
        .then((res) => {
          if (res && (res.status === 200 || res.type === 'opaque')) {
            const copy = res.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || networkFetch;
    })
  );
});
