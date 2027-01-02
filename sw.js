// Rete prima (gli aggiornamenti arrivano subito), copia sul telefono se offline. Per aggiornare cambia VERSION.
const VERSION = 'spesa-1.2.0';
const FILES = ['./', 'index.html', 'style.css', 'manifest.webmanifest', 'js/app.js', 'js/model.js', 'js/colors.js', 'js/store.js', 'js/sync.js', 'js/scan.js', 'js/swipe.js', 'js/vendor/zxing-reader.js', 'js/vendor/zxing_reader.wasm', 'fonts/archivo.woff2', 'icons/icon.svg', 'icons/apple-touch-icon.png'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith('spesa-') && x !== VERSION).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.endsWith('version.json')) return;
  const cached = () => caches.open(VERSION).then((c) => c.match(e.request, { ignoreSearch: true })).then((r) => r || Response.error());
  // File grandi che non cambiano: subito dalla copia.
  if (/\/(vendor|fonts)\//.test(u.pathname)) { e.respondWith(caches.open(VERSION).then((c) => c.match(e.request)).then((r) => r || fetch(e.request))); return; }
  // Nei negozi la rete spesso c'è ma non risponde: dopo 2,5 secondi si usa la copia.
  e.respondWith(new Promise((ok) => {
    const t = setTimeout(() => cached().then((r) => { if (r.type !== 'error') ok(r); }), 2500);
    fetch(e.request.url, { cache: 'no-cache' }).then((r) => { clearTimeout(t); if (r.ok) { const k = r.clone(); caches.open(VERSION).then((c) => c.put(e.request, k)); } ok(r); }).catch(() => { clearTimeout(t); cached().then(ok); });
  }));
});
