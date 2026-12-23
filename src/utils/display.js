import { isInstalled } from './pwa.js';
/** Landscape by default on phones and tablets. Browsers only allow the lock in full screen or in the installed app, and
 *  only from a tap; iPhones don't allow it at all, so there the game simply plays in whichever way it is held. */
export class DisplayManager {
  constructor(settings, win = globalThis) { this.s = settings; this.w = win; this.locked = false; }
  get handheld() { return !!this.w.matchMedia?.('(pointer: coarse)')?.matches; }
  get portrait() { return this.w.innerHeight > this.w.innerWidth; }
  async lock() { const o = this.w.screen?.orientation; if (!o?.lock) return false; try { await o.lock('landscape'); this.locked = true; } catch { this.locked = false; } return this.locked; }
  /** Call from a tap. Resolves to true when the screen is held in landscape. */
  async enter() {
    if (!this.handheld || this.s.orientation !== 'landscape') return false; const d = this.w.document, el = d.documentElement;
    if (!isInstalled(this.w) && !d.fullscreenElement && el.requestFullscreen) { try { await el.requestFullscreen({ navigationUI: 'hide' }); } catch { /* refused: carry on in the page */ } }
    return this.lock();
  }
  /** The installed app may lock straight away, before any tap. */
  boot() { return this.handheld && isInstalled(this.w) && this.s.orientation === 'landscape' ? this.lock() : Promise.resolve(false); }
  release() { this.locked = false; try { this.w.screen?.orientation?.unlock?.(); } catch { /* nothing was locked */ } if (this.w.document.fullscreenElement) this.w.document.exitFullscreen?.()?.catch?.(() => {}); }
}
