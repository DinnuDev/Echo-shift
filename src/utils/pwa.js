/** Service worker registration, offline status, install prompt and updates. Quietly does nothing where unsupported. */
export function registerPWA(ui) {
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ui.installEvent = e; if (!ui.menu.el.hidden) ui.menu.show(); });
  if (!('serviceWorker' in navigator) || !import.meta.env.PROD || globalThis.__ECHO_ASSETS) return;
  navigator.serviceWorker.addEventListener('message', (e) => { if (e.data === 'offline-ready') { ui.offlineReady = true; ui.netStatus(); } });
  navigator.serviceWorker.register(import.meta.env.BASE_URL + 'service-worker.js').then((reg) => {
    navigator.serviceWorker.ready.then((r) => r.active?.postMessage('status')); let going = false; const offer = (w) => ui.offerUpdate(() => { going = true; w.postMessage('activate'); }); if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
    reg.addEventListener('updatefound', () => { const w = reg.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w); }); }); navigator.serviceWorker.addEventListener('controllerchange', () => { if (going) location.reload(); }); // only ever reload when the player asked
  }).catch((e) => console.info('Offline play is unavailable:', e.message));
}
