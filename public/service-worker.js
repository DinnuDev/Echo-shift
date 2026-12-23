/* Precaches the whole game, so every chapter works offline after the first visit.
   The dense models (-hi.glb) are large and only used on computers, so they are kept the first time they are asked for.
   __VERSION__ and __FILES__ are filled in at build time from the real output, so a new build always gets a new cache. */
const VERSION = 'echo-shift-__VERSION__', FILES = __FILES__;
const tell = async () => { const c = await caches.open(VERSION), n = (await c.keys()).length; if (n >= FILES.length) for (const w of await self.clients.matchAll({ includeUncontrolled: true })) w.postMessage('offline-ready'); };
self.addEventListener('install', (e) => e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))));
self.addEventListener('activate', (e) => e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith('echo-shift-') && k !== VERSION) await caches.delete(k); await self.clients.claim(); await tell(); })()));
self.addEventListener('message', (e) => { if (e.data === 'activate') self.skipWaiting(); if (e.data === 'status') e.waitUntil(tell()); });
self.addEventListener('fetch', (e) => { const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return; e.respondWith((async () => { const c = await caches.open(VERSION), hit = await c.match(e.request, { ignoreSearch: true, ignoreVary: true }) ?? (e.request.mode === 'navigate' ? await c.match('./') : null); if (hit) return hit; const r = await fetch(e.request); if (r.ok && r.status === 200 && /-hi\.glb$/.test(u.pathname)) e.waitUntil(c.put(e.request, r.clone()).catch(() => {})); return r; })()); });
