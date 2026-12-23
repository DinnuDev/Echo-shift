import { ShakeDetector } from './signal.js';
/** Accelerometer: shake detection only. Falls back to high-passing gravity out when the browser can't. */
export class MotionController {
  constructor(settings, onShake, win = globalThis) {
    this.s = settings; this.w = win; this.lastEvent = 0; this.on = false; this.magnitude = 0; this.lp = null; this.detector = new ShakeDetector();
    this.handler = (e) => {
      let a = e.acceleration, x, y, z;
      if (a && a.x !== null && a.x !== undefined) ({ x, y, z } = a);
      else { a = e.accelerationIncludingGravity; if (!a || a.x === null || a.x === undefined) return; this.lp ??= [a.x, a.y, a.z]; [x, y, z] = [a.x, a.y, a.z].map((v, i) => { this.lp[i] += (v - this.lp[i]) * 0.12; return v - this.lp[i]; }); }
      const t = this.w.performance.now(); this.lastEvent = t; this.magnitude = Math.max(Math.hypot(x, y, z), this.magnitude * 0.92);
      this.detector.threshold = this.s.shakeThreshold; this.detector.cooldown = this.s.shakeCooldown; if (this.detector.push(x, y, z, t)) onShake();
    };
  }
  start() { if (!this.on) { this.on = true; this.w.addEventListener('devicemotion', this.handler); } }
  stop() { this.on = false; this.w.removeEventListener('devicemotion', this.handler); this.magnitude = 0; }
  get live() { return this.w.performance.now() - this.lastEvent < 1200 && this.lastEvent > 0; }
}
