/** requestAnimationFrame loop. Long frames are split into short simulation steps, so physics is the same at any frame rate. */
export class GameLoop {
  constructor(update, render) { this.u = update; this.r = render; this.last = 0; this.running = false; this.f = (t) => { if (!this.running) return; this.id = requestAnimationFrame(this.f); const dt = Math.min(0.12, Math.max(0, (t - this.last) / 1000)); this.raw = (t - this.last) / 1000; this.last = t; this.step(dt); this.r(dt, this.raw); }; }
  step(dt) { const n = Math.max(1, Math.ceil(dt / 0.034)); for (let i = 0; i < n; i++) this.u(dt / n); }
  start() { if (this.running) return; this.running = true; this.last = performance.now(); this.id = requestAnimationFrame(this.f); } stop() { this.running = false; cancelAnimationFrame(this.id); }
}
