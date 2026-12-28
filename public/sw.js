// Lets the browser install devnote as an app, and shows a clear page when there is no connection.
// Nothing else is cached: the app and your data always come fresh from the server.
const CACHE = 'devnote-offline-2';
// Addresses are relative to this file, so they work at the top of a site and inside a folder.
const PAGE = new URL('offline.html', self.location).href;
const ICON = new URL('icons/icon-192.png', self.location).href;

self.addEventListener('install', (event) => {
  // Saves go straight to the network, past this worker. One sent while the page is closing is lost
  // if it has to go through here. (Chrome and Edge; other browsers ignore this line.)
  event.addRoutes?.({ condition: { requestMethod: 'post' }, source: 'network' });
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll([PAGE, ICON])).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((names) => Promise.all(names.filter((n) => n.startsWith('devnote-') && n !== CACHE).map((n) => caches.delete(n))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  // Everything else, logging in and your data included, is left to the browser.
  if (request.mode === 'navigate') event.respondWith(fetch(request).catch(() => caches.match(PAGE)));
  else if (request.url === ICON) event.respondWith(fetch(request).catch(() => caches.match(ICON)));
});
