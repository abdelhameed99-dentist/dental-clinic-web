// WEB-10: lets the website open fast and without the internet, and be installed as an app. The clinic's records are never here: they live
// in the browser's database.
// WEB-21: every file a page asks for with its version (?v=..., written by desktop-web/build.js) is kept under that exact address: it never
// changes, so it is served from the store. A file without a version (fonts, pictures, the database and speech libraries) is asked from the
// site first, and the kept copy is used only without the internet. So a page never gets old and new files mixed, whichever copy of this
// helper runs it. The page itself is always asked from the site first; a new version of this helper takes over at once (the page's own
// files never change under it, see above) and removes the old versions' files.
const VERSION = '0.8.0-mxzcpgg0';
const CACHE = `dental-crm-${VERSION}`;
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', './index.html'].map((p) => new Request(p, { cache: 'no-cache' }))))); });
// a new version that stays "waiting" behind the old one is told by the page to take over now (desktop-web/boot.js)
self.addEventListener('message', (e) => { if (e.data === 'skipWaiting') self.skipWaiting(); });
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('dental-crm-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
// AI-05g: the site's own files are given the headers that let the page use every processor core (cross-origin isolation), which the
// speech model needs to be quick; GitHub Pages cannot send them itself. Only the site's own files: other sites are asked with CORS.
const ISOLATE = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp', 'Cross-Origin-Resource-Policy': 'same-origin' };
async function isolated(r) {
  if (!r || r.type === 'opaqueredirect' || r.status === 0) return r;
  const h = new Headers(r.headers);
  for (const [k, v] of Object.entries(ISOLATE)) h.set(k, v);
  // the whole body is read first: a response that this helper streams keeps it busy until the page has read all of it, and a busy helper
  // cannot hand over to a new version (WEB-21: the new one waited through reloads)
  const body = r.status === 204 || r.status === 304 ? null : await r.arrayBuffer();
  return new Response(body, { status: r.status, statusText: r.statusText, headers: h });
}
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== self.location.origin) return;   // Google and everything else go straight to the network
  if (e.request.headers.has('range')) return;                                     // parts of a file (sound, video): the browser asks the site itself
  if (/\/version\.json$/.test(u.pathname)) return;                                // the newest version's name: always the site's
  const page = e.request.mode === 'navigate', versioned = u.searchParams.has('v');
  e.respondWith(caches.open(CACHE).then(async (c) => isolated(await (async () => {
    const kept = await c.match(e.request, { ignoreSearch: page });
    if (versioned && kept) return kept;
    // asked past the browser's own short-term store, or a new version could get a file of the old one (GitHub Pages lets it keep them 10 minutes)
    try {
      const r = await fetch(u.href, { cache: 'no-cache' });
      if (r.ok) await c.put(e.request, r.clone());
      return r;
    } catch (err) {
      const any = kept || (page ? await c.match('./index.html') : null);
      if (any) return any;
      throw err;
    }
  })())));
});
