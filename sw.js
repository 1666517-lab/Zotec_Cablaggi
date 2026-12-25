/* Funzionamento senza rete. Cambia il numero di versione quando pubblichi modifiche all'app. */
const V = 'quadro-13';
const BASE = ['./', 'index.html', 'stile.css', 'app.js', 'strumenti.js', 'progetti.json', 'manuali.json'];
const EXTRA = ['manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'pdfjs.js', 'pdfjs-worker.js', 'openjpeg.wasm', 'jbig2.wasm'];

self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(V), fresh = u => new Request(u, {cache: 'reload'});
  await c.addAll(BASE.map(fresh));
  await Promise.all(EXTRA.map(u => c.add(fresh(u)).catch(() => {})));
  const list = await (await c.match('progetti.json')).json();
  await c.addAll(list.map(p => fresh(p.file)));
  await self.skipWaiting();
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('quadro-') && k !== V) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const path = new URL(e.request.url).pathname;
  if (path.endsWith('.pdf')) {   // i manuali restano in un archivio a parte, che gli aggiornamenti non cancellano
    e.respondWith(caches.open('manuali-v1').then(c => c.match(e.request, {ignoreVary: true})).then(hit => hit || fetch(e.request)));
    return;
  }
  e.respondWith(caches.open(V).then(async c => {
    const hit = await c.match(e.request, {ignoreSearch: true});
    const net = fetch(e.request, {cache: 'no-cache'}).then(async r => { if (r.ok) await c.put(e.request, r.clone()); return r });
    if (hit) { e.waitUntil(net.catch(() => {})); return hit }
    return net;
  }));
});
