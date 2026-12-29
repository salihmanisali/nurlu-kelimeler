const STATIC_CACHE = 'nurlu-kelimeler-static-v3';
const API_CACHE = 'nurlu-kelimeler-api-v1';

const STATIC_ASSETS = [
    '/',
    '/index.html',
    '/style.css?v=3',
    '/app.js?v=3',
    '/manifest.json',
    '/icons/icon-192.png',
    '/icons/icon-512.png',
    '/icons/apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(STATIC_CACHE)
            .then((cache) => cache.addAll(STATIC_ASSETS))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(
                keys
                    .filter((key) => key !== STATIC_CACHE && key !== API_CACHE)
                    .map((key) => caches.delete(key))
            ))
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (event) => {
    const { request } = event;
    if (request.method !== 'GET') return;

    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return;

    // Yönetim paneli, canlı 2 kişilik oda API'leri ve H2 konsolu asla önbelleklenmez
    if (
        url.pathname.startsWith('/api/admin') ||
        url.pathname.startsWith('/api/rooms') ||
        url.pathname.startsWith('/admin') ||
        url.pathname.startsWith('/h2-console')
    ) {
        return;
    }

    // Paket ve kelime API'leri: Network-First (çevrimdışıyken önbellekten döner)
    if (url.pathname.startsWith('/api/packs') || url.pathname.startsWith('/api/words')) {
        event.respondWith(
            fetch(request)
                .then((response) => {
                    if (response.ok) {
                        const clone = response.clone();
                        caches.open(API_CACHE).then((cache) => cache.put(request, clone));
                    }
                    return response;
                })
                .catch(() => caches.match(request))
        );
        return;
    }

    // Sayfa gezinmeleri: Network-First, çevrimdışıyken /index.html fallback
    if (request.mode === 'navigate') {
        event.respondWith(
            fetch(request)
                .then((response) => {
                    if (response.ok) {
                        const clone = response.clone();
                        caches.open(STATIC_CACHE).then((cache) => cache.put(request, clone));
                    }
                    return response;
                })
                .catch(() => caches.match(request).then((cached) => cached || caches.match('/index.html')))
        );
        return;
    }

    // Statik dosyalar (CSS, JS, ikonlar, manifest): Stale-While-Revalidate
    event.respondWith(
        caches.match(request).then((cached) => {
            const networkFetch = fetch(request)
                .then((response) => {
                    if (response.ok) {
                        const clone = response.clone();
                        caches.open(STATIC_CACHE).then((cache) => cache.put(request, clone));
                    }
                    return response;
                })
                .catch(() => cached);
            return cached || networkFetch;
        })
    );
});
