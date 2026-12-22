// WEB-10: lets the website open fast and without the internet, and be installed as an app. Every file of the site is kept by the browser;
// a new version of the site (a new build) replaces them all. The clinic's records are never here: they live in the browser's database.
const VERSION = '0.8.0-mxz7wcag';
const CACHE = `dental-crm-${VERSION}`;
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', './index.html'].map((p) => new Request(p, { cache: 'no-cache' })))))); });
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== self.location.origin) return;   // Google and everything else go straight to the network
  // the page itself: the newest when online, the kept one when not; the other files: the kept one, fetched once
  const page = e.request.mode === 'navigate';
  e.respondWith(caches.open(CACHE).then(async (c) => {
    const kept = await c.match(e.request, { ignoreSearch: page });
    // asked past the browser's own short-term store, or a new version could keep a file of the old one (GitHub Pages lets it keep them 10 minutes)
    const fresh = fetch(u.href, { cache: 'no-cache' }).then((r) => { if (r.ok) c.put(e.request, r.clone()); return r; });
    if (page) return fresh.catch(() => kept || c.match('./index.html'));
    return kept || fresh;
  }));
});
