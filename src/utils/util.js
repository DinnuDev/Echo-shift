export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)); // frame-rate independent smoothing
export const smooth = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
export const wrapPi = (a) => { a = (a + Math.PI) % (Math.PI * 2); return a < 0 ? a + Math.PI : a - Math.PI; };
export const dampAngle = (a, b, k, dt) => a + wrapPi(b - a) * (1 - Math.exp(-k * dt));
export const TAU = Math.PI * 2;
export class Emitter {
  #m = new Map();
  on(e, f) { if (!this.#m.has(e)) this.#m.set(e, new Set()); this.#m.get(e).add(f); return () => this.#m.get(e)?.delete(f); }
  emit(e, ...a) { this.#m.get(e)?.forEach((f) => f(...a)); }
  clear() { this.#m.clear(); }
}
