/** Installing, playing offline, and staying up to date. Quietly does nothing where unsupported. */
export const isInstalled = (w = globalThis) => !!w.navigator?.standalone || ['fullscreen', 'standalone', 'minimal-ui'].some((m) => w.matchMedia?.(`(display-mode: ${m})`)?.matches && !w.document?.fullscreenElement);
export const isAppleTouch = (n = globalThis.navigator) => /iPhone|iPad|iPod/.test(n?.userAgent ?? '') || (n?.platform === 'MacIntel' && n?.maxTouchPoints > 1);

/** The browser may offer installation before the game has loaded, so main.js calls this first of all. */
export const install = { event: null, onChange: null };
export function watchInstall(w = globalThis) {
  w.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); install.event = e; install.onChange?.(); });
  w.addEventListener('appinstalled', () => { install.event = null; install.done = true; install.onChange?.(); });
}

/** Holds a new version until the player is at the menu, then applies it. Nobody is ever interrupted mid-game. */
export class Updater {
  constructor(isIdle, apply) { this.isIdle = isIdle; this.apply = apply; this.pending = null; }
  found(update) { this.pending = update; this.tick(); }
  tick() { if (!this.pending || !this.isIdle()) return false; const u = this.pending; this.pending = null; this.apply(u); return true; }
}

export function registerPWA(ui) {
  install.onChange = () => { if (!ui.menu.el.hidden) ui.menu.show(); }; if (install.event) install.onChange(); const sw = navigator.serviceWorker;
  if (!sw || !import.meta.env.PROD || globalThis.__ECHO_ASSETS) return;
  sw.addEventListener('message', (e) => { if (e.data === 'offline-ready') { ui.offlineReady = true; ui.netStatus(); } });
  const g = ui.g, had = !!sw.controller; let going = false; const reload = () => { try { sessionStorage.setItem('echo-updated', '1'); } catch { /* cosmetic only */ } location.reload(); };
  const updater = new Updater(() => g.state.is('menu') && !ui.modal, (w) => { going = true; w === 'reload' ? reload() : w.postMessage('activate'); }); setInterval(() => updater.tick(), 1500);
  sw.addEventListener('controllerchange', () => { if (going) reload(); else if (had) updater.found('reload'); }); // the second case is another tab having updated first
  sw.register(import.meta.env.BASE_URL + 'service-worker.js', { updateViaCache: 'none' }).then((reg) => {
    sw.ready.then((r) => r.active?.postMessage('status')); if (reg.waiting && sw.controller) updater.found(reg.waiting);
    reg.addEventListener('updatefound', () => { const w = reg.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed' && sw.controller) updater.found(w); }); });
    let last = performance.now(); const check = () => { if (navigator.onLine && performance.now() - last > 60000) { last = performance.now(); reg.update().catch(() => {}); } }; setInterval(check, 15 * 60000); document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); }); addEventListener('online', check);
  }).catch((e) => console.info('Offline play is unavailable:', e.message));
}
