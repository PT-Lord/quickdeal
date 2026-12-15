/* QuickDeal Pro 6.1 service worker.
   Versioned app shell: engine, UI and styles are cached together under one version,
   so an old engine is never mixed with a new UI. Network first (with a short timeout
   for page loads on weak connections), cache as offline fallback.
   Release checklist: bump VERSION here and the ?v= query strings in index.html. */
const VERSION = '6.1.1';
const CACHE = `quickdeal-${VERSION}`;
const ASSETS = [
  './', './index.html', `./style.css?v=${VERSION}`, `./engine.js?v=${VERSION}`, `./app.js?v=${VERSION}`,
  './manifest.webmanifest', './icon.svg', './icon-192.png', './icon-512.png', './apple-touch-icon.png'
];
const NAV_TIMEOUT_MS = 3500;

self.addEventListener('install', event => {
  // cache: 'reload' bypasses the browser HTTP cache, so the shell is always this version's files.
  event.waitUntil(caches.open(CACHE)
    .then(cache => cache.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('quickdeal-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  const isNav = req.mode === 'navigate';
  const fromCache = () => caches.match(req, { ignoreSearch: isNav })
    .then(hit => hit || (isNav ? caches.match('./index.html') : Response.error()));
  const network = fetch(req).then(res => {
    if (res.ok && res.type === 'basic') {
      const copy = res.clone();
      const put = caches.open(CACHE).then(cache => cache.put(req, copy));
      try { event.waitUntil(put); } catch { /* response already sent (timeout path): let the write finish on its own */ }
    }
    return res;
  });
  if (!isNav) { event.respondWith(network.catch(fromCache)); return; }
  // Page loads: if the network is slow, show the cached app instead of a blank screen.
  const timeout = new Promise(resolve => setTimeout(resolve, NAV_TIMEOUT_MS)).then(() => caches.match(req, { ignoreSearch: true }));
  event.respondWith(
    Promise.race([network.catch(() => null), timeout])
      .then(res => res || network.catch(() => null))
      .then(res => res || fromCache())
  );
});
