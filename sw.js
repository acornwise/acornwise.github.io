// Service Worker: Cache immutable Pyodide & Monaco CDN assets for instant reloads
const CACHE_NAME = 'acornwise-runtime-v1';
const CACHEABLE_PREFIXES = [
    'https://cdn.jsdelivr.net/pyodide/v0.27.7/',
    'https://cdnjs.cloudflare.com/ajax/libs/monaco-editor/0.48.0/'
];

self.addEventListener('install', (event) => {
    self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches
            .keys()
            .then((keys) =>
                Promise.all(
                    keys
                        .filter((k) => k.startsWith('acornwise-runtime-') && k !== CACHE_NAME)
                        .map((k) => caches.delete(k))
                )
            )
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') return;

    const url = req.url;
    if (!CACHEABLE_PREFIXES.some((prefix) => url.startsWith(prefix))) {
        return;
    }

    event.respondWith(
        caches.open(CACHE_NAME).then(async (cache) => {
            const cached = await cache.match(req);
            if (cached) return cached;

            const response = await fetch(req);
            if (response && (response.ok || response.type === 'opaque')) {
                cache.put(req, response.clone());
            }
            return response;
        })
    );
});
