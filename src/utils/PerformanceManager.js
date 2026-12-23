import { clamp } from './util.js';
// detail: metres within which the dense models are drawn (0 = never fetch them). grade: final colour pass.
export const PRESETS = {
  lowest: { simple: true, bloom: false, shadows: 0, reflections: 0, particles: 0.15, pixelRatio: 0.38, msaa: 0, detail: 0 }, // for computers drawing without a graphics card
  low: { bloom: false, shadows: 0, reflections: 0, particles: 0.4, pixelRatio: 1, msaa: 0, detail: 0 }, medium: { bloom: true, shadows: 1024, reflections: 0, particles: 0.7, pixelRatio: 1.25, msaa: 0, detail: 0, grade: true },
  high: { bloom: true, shadows: 2048, reflections: 512, particles: 1, pixelRatio: 1.5, msaa: 4, detail: 15, grade: true, ao: true },
  ultra: { bloom: true, shadows: 4096, reflections: 1024, particles: 1.6, pixelRatio: 2, msaa: 4, detail: 34, grade: true, ao: true },
};
/** True when the browser draws 3D on the processor, because it has no graphics card to use or acceleration is off. */
export function isSoftware(name) { return /swiftshader|llvmpipe|softpipe|basic render|software/i.test(name ?? ''); }
export function rendererName(d = globalThis.document) { try { const c = d.createElement('canvas'), g = c.getContext('webgl2') ?? c.getContext('webgl'), x = g.getExtension('WEBGL_debug_renderer_info'), n = String(g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER)); g.getExtension('WEBGL_lose_context')?.loseContext(); return n; } catch { return ''; } }
export function autoPreset(w = globalThis, gpu = '') { if (isSoftware(gpu)) return 'lowest'; const n = w.navigator ?? {}, phone = !w.matchMedia?.('(any-pointer: fine)')?.matches; if (phone) return (n.deviceMemory ?? 6) <= 3 || (n.hardwareConcurrency ?? 6) <= 4 ? 'low' : 'medium'; return (n.hardwareConcurrency ?? 8) <= 2 ? 'medium' : 'high'; }
/** Trades resolution for frame rate. Reacts to a sustained average, with a gap between "too slow" and "fast enough" so it never oscillates. */
export class PerformanceManager {
  constructor(apply, target = 55, onStruggle = null) { this.apply = apply; this.target = target; this.onStruggle = onStruggle; this.auto = true; this.fps = 0; this.reset(); }
  reset(scale = 1) { this.scale = scale; this.t = 0; this.n = 0; this.good = 0; this.bad = 0; }
  frame(dt) {
    if (dt > 5) return; // the tab was asleep; anything shorter is a genuinely slow frame and must count
    this.t += dt; this.n++; if (this.t < 1.5) return; this.fps = this.n / this.t; this.t = 0; this.n = 0; if (!this.auto) return; const o = this.scale;
    if (this.fps < this.target * 0.82) { this.scale = clamp(this.scale - (this.fps < this.target * 0.45 ? 0.25 : 0.12), 0.5, 1); this.good = 0; } else if (this.fps > this.target * 0.98) { if (++this.good > 5) { this.scale = clamp(this.scale + 0.06, 0.5, 1); this.good = 0; } }
    if (o !== this.scale) this.apply(this.scale);
    this.bad = this.fps < 25 && this.scale <= 0.5 ? this.bad + 1 : 0; if (this.bad >= 3) { this.bad = 0; this.onStruggle?.(); } // resolution alone isn't enough: drop a whole quality level
  }
}
