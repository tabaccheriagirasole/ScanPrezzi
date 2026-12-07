/* Service worker di ScanPrezzi: rende l'app installabile e utilizzabile anche offline.
   Se aggiorni i file su GitHub e vuoi forzare il refresh della cache, cambia VERSION. */
const VERSION = 'scanprezzi-v1';
const SHELL = [
  './',
  './scan_prezzi.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './apple-touch-icon.png'
];

// Librerie esterne usate dall'app (Tailwind, scanner, Firebase SDK, font)
function isStaticCdn(url) {
  return (
    url.hostname === 'cdn.tailwindcss.com' ||
    url.hostname === 'unpkg.com' ||
    url.hostname === 'fonts.googleapis.com' ||
    url.hostname === 'fonts.gstatic.com' ||
    (url.hostname === 'www.gstatic.com' && url.pathname.startsWith('/firebasejs/'))
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(VERSION).then((cache) =>
      Promise.allSettled(SHELL.map((url) => cache.add(url)))
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function cacheable(response) {
  return response && (response.ok || response.type === 'opaque');
}

// Risponde dalla cache e intanto aggiorna in background
function staleWhileRevalidate(request) {
  return caches.open(VERSION).then((cache) =>
    cache.match(request).then((cached) => {
      const network = fetch(request).then((response) => {
        if (cacheable(response)) cache.put(request, response.clone());
        return response;
      }).catch(() => cached);
      return cached || network;
    })
  );
}

// Prova la rete, se offline usa la copia salvata
function networkFirst(request, fallbackUrl) {
  return fetch(request).then((response) => {
    if (cacheable(response)) {
      const copy = response.clone();
      caches.open(VERSION).then((cache) => cache.put(request, copy));
    }
    return response;
  }).catch(() =>
    caches.match(request).then((cached) => cached || caches.match(fallbackUrl))
  );
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  if (url.origin === self.location.origin) {
    if (request.mode === 'navigate') {
      event.respondWith(networkFirst(request, './scan_prezzi.html'));
    } else {
      event.respondWith(staleWhileRevalidate(request));
    }
    return;
  }

  if (isStaticCdn(url)) {
    event.respondWith(staleWhileRevalidate(request));
  }
  // Tutto il resto (Firestore, login Google, ecc.) passa direttamente dalla rete
});
