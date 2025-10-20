// service-worker.js
// Härled bas-stig från scope och säkerställ avslutande slash
const scopePath = new URL(self.registration.scope).pathname;
const BASE = scopePath.endsWith('/') ? scopePath : scopePath + '/';

const CACHE_NAME = 'savedit-v17';

const PRECACHE = [
  `${BASE}`,
  `${BASE}index.html`,
  `${BASE}manifest.webmanifest`,
  `${BASE}icons/icon-192.png`,
  `${BASE}icons/icon-512.png`,
  `${BASE}icons/maskable-512.png`
  // lägg ev. fler byggfiler här, t.ex. `${BASE}assets/app.abc123.js`
];

// --- Install: förladda
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(PRECACHE)));
  self.skipWaiting();
});

// --- Activate: rensa gamla cachar
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((names) =>
      Promise.all(names.filter((n) => n !== CACHE_NAME).map((n) => caches.delete(n)))
    )
  );
  self.clients.claim();
});

// --- Notification click (TOP-LEVEL, inte inuti fetch!)
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const all = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    const url = self.registration.scope; // app-rot
    for (const c of all) {
      if (c.url.startsWith(url)) { await c.focus(); return; }
    }
    await clients.openWindow(url);
  })());
});

// Hjälp: same-origin
const isSameOrigin = (url) => {
  try { return new URL(url, self.location.origin).origin === self.location.origin; }
  catch { return false; }
};

// --- Fetch: network-first för navigering, cache-first för övriga
self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);

  if (req.method !== 'GET') return;
  if (!isSameOrigin(url) || !url.pathname.startsWith(BASE)) return;

  // Navigeringar (SPA) → network-first med index.html-fallback
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          caches.open(CACHE_NAME).then((c) => c.put(req, res.clone()));
          return res;
        })
        .catch(() => caches.match(`${BASE}index.html`))
    );
    return;
  }

  // Övriga GET → cache-first, annars hämta och cacha
  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (res && res.status === 200 && (res.type === 'basic' || res.type === 'cors')) {
          caches.open(CACHE_NAME).then((c) => c.put(req, res.clone()));
        }
        return res;
      }).catch(() => caches.match(`${BASE}index.html`));
    })
  );
});
