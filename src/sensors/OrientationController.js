import { OneEuro, deadzone, gravityFrom, quatFrom, relativeTilt, relativeTwist } from './signal.js';
import { clamp } from '../utils/util.js';
/** Turns raw orientation events into calibrated tilt (-1..1) and twist (radians). The handler only stores numbers. */
export class OrientationController {
  constructor(settings, win = globalThis) {
    this.s = settings; this.w = win; this.raw = null; this.lastEvent = 0; this.neutral = null; this.on = false;
    this.fx = new OneEuro(); this.fy = new OneEuro(); this.ft = new OneEuro(1.8, 0.8); this.tilt = { x: 0, y: 0 }; this.twist = 0;
    this.handler = (e) => { if (e.beta === null || e.gamma === null || e.beta === undefined) return; this.raw = [e.alpha ?? 0, e.beta, e.gamma]; this.lastEvent = this.w.performance.now(); };
  }
  start() { if (!this.on) { this.on = true; this.w.addEventListener('deviceorientation', this.handler); } }
  stop() { this.on = false; this.w.removeEventListener('deviceorientation', this.handler); this.raw = null; this.tilt = { x: 0, y: 0 }; this.twist = 0; }
  get live() { return !!this.raw && this.w.performance.now() - this.lastEvent < 1200; }
  /** Makes the way the phone is held right now the resting position. */
  calibrate() { if (!this.raw) return false; this.neutral = { g: gravityFrom(this.raw[1], this.raw[2]), q: quatFrom(...this.raw) }; this.fx.reset(); this.fy.reset(); this.ft.reset(); return true; }
  update(dt) {
    if (!this.raw || !this.live) { this.tilt.x *= 0.85; this.tilt.y *= 0.85; return; }
    if (!this.neutral) this.calibrate();
    const angle = this.w.screen?.orientation?.angle ?? this.w.orientation ?? 0;
    const [tx, ty] = relativeTilt(gravityFrom(this.raw[1], this.raw[2]), this.neutral.g, angle), range = 0.5 / this.s.motionSensitivity; // about 28° for full input
    this.tilt.x = deadzone(clamp(this.fx.next(tx / range, dt), -1, 1), this.s.tiltDeadzone); this.tilt.y = deadzone(clamp(this.fy.next(ty / range, dt), -1, 1), this.s.tiltDeadzone);
    this.twist = this.ft.next(relativeTwist(quatFrom(...this.raw), this.neutral.q), dt);
  }
}
