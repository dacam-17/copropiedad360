// Permite instalar la app en el celular y abrirla aunque la señal esté débil.
// Los datos siempre se piden en vivo a Supabase; aquí solo se guardan los archivos de la app.
const CACHE = 'c360-v15';
const ARCHIVOS = ['./', 'index.html', 'styles.css', 'app.js', 'modulos.js', 'porteria.js', 'mantenimiento.js', 'rondas.js', 'llamados.js', 'identidad.js', 'carga.js', 'oficina.js', 'config.js', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;   // Supabase y fuentes van directo
  e.respondWith(
    fetch(e.request).then(r => { const copia = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copia)); return r; })
      .catch(() => caches.match(e.request).then(r => r || caches.match('index.html')))
  );
});
