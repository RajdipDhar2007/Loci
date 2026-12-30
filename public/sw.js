/* Pages come from the network first, everything else from the cache first. File names carry a hash, so old copies never mix with new ones. */
const C = 'loci-2';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith('loci-') && n !== C).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
const keep = (q, r) => { if (r.ok) { const c = r.clone(); caches.open(C).then((h) => h.put(q, c)); } return r; };
self.addEventListener('fetch', (e) => {
  const q = e.request; if (q.method !== 'GET' || new URL(q.url).origin !== location.origin) return;
  if (q.mode === 'navigate') e.respondWith(fetch(q).then((r) => keep(q, r)).catch(() => caches.match(q, { ignoreSearch: true, ignoreVary: true }).then((r) => r || caches.match('./', { ignoreVary: true }))));
  else e.respondWith(caches.match(q, { ignoreVary: true }).then((r) => r || fetch(q).then((n) => keep(q, n))));
});
