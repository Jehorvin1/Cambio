/* CAMBIO: hace que la app abra sin internet y que se actualice sola cuando subís una versión nueva.
   La tasa de cambio NO pasa por aquí: siempre se pide a internet. */
const APP = 'cambio-app';
const RAIZ = new URL('./', self.location).href;
const EXTRAS = ['manifest.json', 'icono-192.png', 'icono-512.png', 'icono-borde-512.png'];

// Pide la página y confirma que de verdad es esta app (no otra subida por error, ni el aviso de una red wifi)
async function pedir() {
  const r = await fetch(RAIZ, { cache: 'no-cache' });
  if (!r.ok || r.redirected) throw new Error('no-app');
  if (!(await r.clone().text()).includes('name="app-id" content="cambio"')) throw new Error('no-app');
  return r;
}
async function extras(c) {
  await Promise.all(EXTRAS.map(async x => {
    try { const r = await fetch(x, { cache: 'no-cache' }); if (r.ok) await c.put(new URL(x, RAIZ).href, r); } catch (e) {}
  }));
}
// Guarda la página si es distinta a la que ya estaba, y dice si cambió
async function guardar(c, r) {
  const vieja = await c.match(RAIZ);
  if (vieja && (await vieja.text()) === (await r.clone().text())) return false;
  await c.put(RAIZ, r); await extras(c);
  return !!vieja;
}
const ventanas = async () => (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).filter(w => w.url.startsWith(RAIZ));
const avisar = async () => (await ventanas()).forEach(w => w.postMessage('version-nueva'));

self.addEventListener('install', ev => ev.waitUntil((async () => {
  const c = await caches.open(APP);
  const cambio = await guardar(c, await pedir());
  await extras(c);
  await self.skipWaiting();
  if (cambio) await avisar();
})()));

// Solo borra la copia vieja de ESTA app: las demás apps del mismo usuario de GitHub guardan aquí las suyas
self.addEventListener('activate', ev => ev.waitUntil((async () => {
  const habiaVieja = await caches.delete('cambio-v1');
  await self.clients.claim();
  if (habiaVieja) (await ventanas()).forEach(w => { w.navigate(w.url).catch(() => {}); });
})()));

self.addEventListener('fetch', ev => {
  const q = ev.request;
  if (q.method !== 'GET' || !q.url.startsWith(RAIZ)) return;
  if (q.mode === 'navigate') { ev.respondWith(abrir(ev)); return; }
  if (EXTRAS.includes(q.url.slice(RAIZ.length).split(/[?#]/)[0])) ev.respondWith(guardado(q.url));
});

// Abre al instante lo que ya está en el teléfono y, si hay internet, revisa si hay una versión nueva
async function abrir(ev) {
  const c = await caches.open(APP), g = await c.match(RAIZ);
  if (!g) { try { const r = await pedir(); await c.put(RAIZ, r.clone()); return r; } catch (e) { return fetch(ev.request); } }
  ev.waitUntil((async () => { try { if (await guardar(c, await pedir())) await avisar(); } catch (e) {} })());
  return g;
}
async function guardado(url) {
  const c = await caches.open(APP), g = await c.match(url, { ignoreSearch: true });
  if (g) return g;
  const r = await fetch(url);
  if (r.ok) await c.put(url, r.clone());
  return r;
}
