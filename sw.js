// Survival Field Guide service worker: offline cache + automatic updates.
const VERSION = '2026.12.13.1858';
const SHELL = 'shell-' + VERSION;
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL)
    .then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('shell-') && k !== SHELL).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Photos: keep forever once downloaded.
  if (url.hostname.endsWith('wikimedia.org')) {
    e.respondWith(caches.open('photos').then(async c => {
      const hit = await c.match(req.url);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) c.put(req.url, res.clone());
      return res;
    }));
    return;
  }

  // Photo list from Wikipedia: try the network, fall back to the saved copy.
  if (url.hostname === 'en.wikipedia.org') {
    e.respondWith(caches.open('api').then(async c => {
      try { const res = await fetch(req); if (res.ok) c.put(req.url, res.clone()); return res; }
      catch (err) { const hit = await c.match(req.url); if (hit) return hit; throw err; }
    }));
    return;
  }

  // The app itself: serve from the offline cache first.
  if (url.origin === self.location.origin) {
    e.respondWith(caches.open(SHELL).then(async c => {
      const hit = await c.match(req.mode === 'navigate' ? 'index.html' : req, { ignoreSearch: true });
      return hit || fetch(req);
    }));
  }
});
