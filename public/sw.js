/* Service worker minimo de la PWA del escaner (alcance /scan).
 *
 * Solo cachea el shell estatico para que la app instalada abra
 * rapido y no truene sin red al arrancar. NUNCA cachea respuestas
 * de la API: son datos de la empresa y siempre van a la red.
 */
const CACHE = 'inventser-escaner-v1';
const SHELL = ['/scan', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png'];

self.addEventListener('install', (evento) => {
  evento.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    caches.keys()
      .then((claves) => Promise.all(claves.filter((c) => c !== CACHE).map((c) => caches.delete(c))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (evento) => {
  const url = new URL(evento.request.url);

  // API y metodos que no sean GET: siempre red, sin cache.
  if (evento.request.method !== 'GET' || url.pathname.startsWith('/api/')) return;

  // Navegacion a /scan: red primero, cache como respaldo sin conexion.
  if (evento.request.mode === 'navigate') {
    evento.respondWith(
      fetch(evento.request)
        .then((respuesta) => {
          const copia = respuesta.clone();
          caches.open(CACHE).then((cache) => cache.put('/scan', copia));
          return respuesta;
        })
        .catch(() => caches.match('/scan')),
    );
    return;
  }

  // Estaticos de Next e iconos: cache primero (llevan hash en el nombre).
  if (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/')) {
    evento.respondWith(
      caches.match(evento.request).then((enCache) => enCache || fetch(evento.request).then((respuesta) => {
        const copia = respuesta.clone();
        caches.open(CACHE).then((cache) => cache.put(evento.request, copia));
        return respuesta;
      })),
    );
  }
});
