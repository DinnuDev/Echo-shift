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
/** Critically damped spring: reaches its goal in roughly 2T seconds with no overshoot and no sudden change of speed. s.v holds its velocity. */
export function spring(x, goal, s, T, dt) { const w = 2 / T, q = w * dt, e = 1 / (1 + q + 0.48 * q * q + 0.235 * q * q * q), d = x - goal, t = (s.v + w * d) * dt; s.v = (s.v - w * t) * e; return goal + (d + t) * e; }
export const springAngle = (a, b, s, T, dt) => spring(a, a + wrapPi(b - a), s, T, dt);
