importScripts('version.js');

const PREFIJO = 'jm-app-';
const CACHE = PREFIJO + self.APP_VERSION;
const ARCHIVOS = [
  './', 'version.js', 'estilo.css', 'manifest.webmanifest',
  'js/app.js', 'js/config.js', 'js/almacen.js', 'js/sesion.js', 'js/reproductor.js', 'js/actualizar.js',
  'js/pantalla.js', 'js/ronda.js', 'js/escaner.js', 'js/remember.js', 'js/hitster.js',
  'datos/prueba.json', 'datos/cartas.json', 'datos/hitster.json',
  'iconos/icono-192.png', 'iconos/icono-512.png', 'iconos/icono-maskable-512.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS.map(a => new Request(a, { cache: 'reload' })))));
});

self.addEventListener('activate', e => {
  // Solo se borran versiones viejas de los archivos de esta app.
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.startsWith(PREFIJO) && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('message', e => { if (e.data === 'activar') self.skipWaiting(); });

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || !url.href.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const guardado = await cache.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true });
    return guardado || fetch(e.request);
  })());
});
