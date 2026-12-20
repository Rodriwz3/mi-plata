// Service worker: guarda una copia de la app para que abra sin internet.
// Solo maneja archivos de la app; la cotización del Banco Central va directo a internet.

const CACHE = 'mi-plata-v11';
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
  './sonidos.js',
  './sonidos/toque.mp3',
  './sonidos/tecla.mp3',
  './sonidos/borrar-tecla.mp3',
  './sonidos/pestana.mp3',
  './sonidos/abrir.mp3',
  './sonidos/cerrar.mp3',
  './sonidos/monedas.mp3',
  './sonidos/monedas2.mp3',
  './sonidos/cerrojo.mp3',
  './sonidos/clic-metal.mp3',
  './sonidos/puerta-cierra.mp3',
  './sonidos/puerta-abre.mp3',
  './sonidos/crujido.mp3',
  './sonidos/ok.mp3',
  './sonidos/pagado.mp3',
  './sonidos/festejo.mp3',
  './sonidos/error.mp3',
  './sonidos/borrar.mp3',
  './sonidos/boing.mp3',
  './sonidos/pop.mp3',
  './sonidos/vuelta.mp3',
  './sonidos/paso1.mp3',
  './sonidos/paso2.mp3',
  './sonidos/brillo.mp3',
  './coin/clasico-saluda.webp',
  './coin/clasico-salta.webp',
  './coin/clasico-piensa.webp',
  './coin/clasico-preocupado.webp',
  './coin/sombrero-saluda.webp',
  './coin/sombrero-salta.webp',
  './coin/sombrero-piensa.webp',
  './coin/sombrero-preocupado.webp',
  './coin/gorrita-saluda.webp',
  './coin/gorrita-salta.webp',
  './coin/gorrita-piensa.webp',
  './coin/gorrita-preocupado.webp',
  './coin/facha-saluda.webp',
  './coin/facha-salta.webp',
  './coin/facha-piensa.webp',
  './coin/facha-preocupado.webp',
  './coin/clasico-baila.webp',
  './coin/clasico-duerme.webp',
  './coin/clasico-pulgar.webp',
  './coin/clasico-corre.webp',
  './coin/sombrero-baila.webp',
  './coin/sombrero-duerme.webp',
  './coin/sombrero-pulgar.webp',
  './coin/sombrero-corre.webp',
  './coin/gorrita-baila.webp',
  './coin/gorrita-duerme.webp',
  './coin/gorrita-pulgar.webp',
  './coin/gorrita-corre.webp',
  './coin/facha-baila.webp',
  './coin/facha-duerme.webp',
  './coin/facha-pulgar.webp',
  './coin/facha-corre.webp',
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
