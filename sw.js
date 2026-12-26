const VERSION = '20261225-2';
const CACHE_PREFIX = `hexa-${self.registration.scope}-`;
const CACHE_NAME = `${CACHE_PREFIX}${VERSION}`;
const SHELL = [
    './index.html',
    `./styles.css?v=${VERSION}`,
    `./game.js?v=${VERSION}`,
    `./app.js?v=${VERSION}`,
    `./pwa.js?v=${VERSION}`,
    './site.webmanifest',
    './favicon.svg',
    './apple-touch-icon.png?v=20261224-1',
    './android-chrome-192x192.png',
    './android-chrome-512x512.png'
].map(path => new URL(path, self.registration.scope).href);
const INDEX_URL = SHELL[0];

self.addEventListener('install', event => {
    event.waitUntil(caches.open(CACHE_NAME).then(cache =>
        cache.addAll(SHELL.map(url => new Request(url, { cache: 'reload' })))
    ));
});

self.addEventListener('activate', event => {
    event.waitUntil(caches.keys().then(names => Promise.all(
        names.filter(name => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
            .map(name => caches.delete(name))
    )));
});

self.addEventListener('fetch', event => {
    const { request } = event;
    if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
    const url = request.mode === 'navigate' ? INDEX_URL : request.url;
    if (!SHELL.includes(url)) return;
    event.respondWith(caches.open(CACHE_NAME).then(async cache => {
        const response = await cache.match(url);
        return response || fetch(request);
    }));
});
