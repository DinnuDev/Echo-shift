import { clamp } from './util.js';
export const PRESETS = {
  low: { bloom: false, shadows: 0, reflections: 0, particles: 0.4, pixelRatio: 1, msaa: 0 }, medium: { bloom: true, shadows: 1024, reflections: 0, particles: 0.7, pixelRatio: 1.25, msaa: 0 },
  high: { bloom: true, shadows: 1536, reflections: 512, particles: 1, pixelRatio: 1.5, msaa: 4 }, ultra: { bloom: true, shadows: 2048, reflections: 1024, particles: 1.4, pixelRatio: 2, msaa: 4 },
};
export function autoPreset(w = globalThis) { const n = w.navigator ?? {}, phone = !w.matchMedia?.('(any-pointer: fine)')?.matches; if (phone) return (n.deviceMemory ?? 6) <= 3 || (n.hardwareConcurrency ?? 6) <= 4 ? 'low' : 'medium'; return (n.hardwareConcurrency ?? 8) <= 2 ? 'medium' : 'high'; }
/** Trades resolution for frame rate. Reacts to a sustained average, with a gap between "too slow" and "fast enough" so it never oscillates. */
export class PerformanceManager {
  constructor(apply, target = 55) { this.apply = apply; this.target = target; this.scale = 1; this.t = 0; this.n = 0; this.fps = 60; this.good = 0; this.auto = true; }
  frame(dt) { if (dt > 0.4) return; this.t += dt; this.n++; if (this.t < 1.5) return; this.fps = this.n / this.t; this.t = 0; this.n = 0; if (!this.auto) return; const o = this.scale;
    if (this.fps < this.target * 0.82) { this.scale = clamp(this.scale - 0.12, 0.5, 1); this.good = 0; } else if (this.fps > this.target * 0.98) { if (++this.good > 5) { this.scale = clamp(this.scale + 0.06, 0.5, 1); this.good = 0; } } if (o !== this.scale) this.apply(this.scale); }
}
