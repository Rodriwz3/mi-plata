// Service worker: guarda una copia de la app para que abra sin internet.
// Solo maneja archivos de la app; la cotización del Banco Central va directo a internet.

const CACHE = 'mi-plata-v6';
const ARCHIVOS = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './dinero.js',
  './cotizacion.js',
  './iconos.js',
  './charla.js',
  './bichito.js',
  './manifest.webmanifest',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

self.addEventListener('install', (evento) => {
  evento.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ARCHIVOS)));
  self.skipWaiting();
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    caches.keys()
      .then((claves) => Promise.all(claves.filter((c) => c !== CACHE).map((c) => caches.delete(c))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (evento) => {
  const pedido = evento.request;
  if (pedido.method !== 'GET' || new URL(pedido.url).origin !== self.location.origin) return;
  // "Primero la red": si hay internet usa lo último; si no, la copia guardada.
  evento.respondWith(
    fetch(pedido)
      .then((respuesta) => {
        if (respuesta.ok) {
          const copia = respuesta.clone();
          caches.open(CACHE).then((cache) => cache.put(pedido, copia));
        }
        return respuesta;
      })
      .catch(async () => (await caches.match(pedido))
        ?? (pedido.mode === 'navigate' ? caches.match('./index.html') : Response.error())),
  );
});
