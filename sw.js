// Service worker di SpesaSmart: mette in cache i file dell'app per l'uso offline.
// A ogni pubblicazione aumentare il numero della cache (e VERSIONE_APP in js/app.js):
// il browser vedrà un sw.js diverso, installerà la nuova versione e l'app
// mostrerà il banner "Nuova versione disponibile".

const CACHE = 'spesasmart-v3';

// Percorsi relativi: l'app è servita da un sottopercorso (https://<utente>.github.io/<repo>/).
const FILE = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/style.css',
  'js/app.js',
  'js/db.js',
  'js/logica.js',
  'js/ui.js',
  'js/lista.js',
  'js/storico.js',
  'js/impostazioni.js',
  'js/demo.js',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
];

self.addEventListener('install', (evento) => {
  // cache: 'reload' evita di copiare file vecchi dalla cache HTTP del browser.
  evento.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(FILE.map((f) => new Request(f, { cache: 'reload' })))));
  // Nessun skipWaiting qui: la nuova versione si attiva quando l'utente tocca il banner.
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    caches.keys()
      .then((nomi) => Promise.all(nomi
        .filter((n) => n.startsWith('spesasmart-') && n !== CACHE)
        .map((n) => caches.delete(n))))
      .then(() => self.clients.claim()));
});

self.addEventListener('message', (evento) => {
  if (evento.data === 'skipWaiting') self.skipWaiting();
});

self.addEventListener('fetch', (evento) => {
  const richiesta = evento.request;
  if (richiesta.method !== 'GET' || new URL(richiesta.url).origin !== self.location.origin) return;
  evento.respondWith((async () => {
    const inCache = await caches.match(richiesta, { ignoreSearch: true, cacheName: CACHE });
    if (inCache) return inCache;
    try {
      return await fetch(richiesta);
    } catch (errore) {
      if (richiesta.mode === 'navigate') {
        const pagina = await caches.match('index.html', { cacheName: CACHE });
        if (pagina) return pagina;
      }
      throw errore;
    }
  })());
});
