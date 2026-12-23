/** requestAnimationFrame loop. Frame times are evened out, because browsers report them with jitter that shows up as a
 *  shiver in anything moving steadily. Long frames are split into short steps, so physics is the same at any frame rate. */
export class GameLoop {
  constructor(update, render) { this.u = update; this.r = render; this.last = 0; this.avg = 1 / 60; this.debt = 0; this.running = false; this.f = (t) => { if (!this.running) return; this.id = requestAnimationFrame(this.f); this.raw = Math.max(0, (t - this.last) / 1000); this.last = t; const dt = this.even(this.raw); this.step(dt); this.r(dt, this.raw); }; }
  /** Returns the running average, and pays back the difference from real time little by little. */
  even(raw) { if (raw > 0.12 || Math.abs(raw - this.avg) > this.avg * 0.6) { this.avg += (Math.min(raw, 0.12) - this.avg) * 0.25; this.debt = 0; return Math.min(0.12, raw); } this.avg += (raw - this.avg) * 0.08; this.debt += raw - this.avg; const pay = this.debt * 0.1; this.debt -= pay; return Math.max(0, this.avg + pay); }
  step(dt) { const n = Math.max(1, Math.ceil(dt / 0.034)); for (let i = 0; i < n; i++) this.u(dt / n); }
  start() { if (this.running) return; this.running = true; this.last = performance.now(); this.id = requestAnimationFrame(this.f); } stop() { this.running = false; cancelAnimationFrame(this.id); }
}
