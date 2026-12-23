// Pure signal processing. No browser APIs in here, so every function is unit-testable.
import { clamp } from '../utils/util.js';

export function deadzone(v, dz) { const a = Math.abs(v); return a <= dz ? 0 : (Math.sign(v) * (a - dz)) / (1 - dz); }

/** One-euro filter: heavy smoothing at rest, light smoothing when moving fast, so tilt is steady but not laggy. */
export class OneEuro {
  constructor(minCutoff = 1.4, beta = 0.6) { this.min = minCutoff; this.beta = beta; this.x = null; this.dx = 0; }
  static a(c, dt) { const r = 1 / (2 * Math.PI * c); return 1 / (1 + r / dt); }
  next(v, dt) {
    if (!Number.isFinite(v)) return this.x ?? 0;
    if (this.x === null || dt <= 0) { this.x = v; return v; }
    this.dx += OneEuro.a(1, dt) * ((v - this.x) / dt - this.dx);
    this.x += OneEuro.a(this.min + this.beta * Math.abs(this.dx), dt) * (v - this.x);
    return this.x;
  }
  reset() { this.x = null; this.dx = 0; }
}

/** Fires only on several fast direction reversals inside a short window, so walking, bumps and one-off jolts don't count. */
export class ShakeDetector {
  constructor({ threshold = 13, reversals = 3, window = 750, cooldown = 1100 } = {}) { Object.assign(this, { threshold, reversals, window, cooldown }); this.hits = []; this.last = null; this.lastFire = -1e9; }
  push(x, y, z, t) {
    const m = Math.hypot(x, y, z); if (!Number.isFinite(m) || m < this.threshold) return false;
    if (t - this.lastFire < this.cooldown) return false;
    const d = [x / m, y / m, z / m], l = this.last;
    if (!l || t - l.t > this.window) { this.hits = [t]; this.last = { d, t }; return false; }
    if (d[0] * l.d[0] + d[1] * l.d[1] + d[2] * l.d[2] < -0.3) { this.hits.push(t); this.last = { d, t }; }
    this.hits = this.hits.filter((h) => t - h <= this.window);
    if (this.hits.length > this.reversals) { this.hits = []; this.last = null; this.lastFire = t; return true; }
    return false;
  }
}

/** Gravity direction in the device frame from orientation angles (degrees). Unaffected by turning your body. */
export function gravityFrom(beta, gamma) { const b = (beta * Math.PI) / 180, g = (gamma * Math.PI) / 180; return [Math.cos(b) * Math.sin(g), -Math.sin(b), -Math.cos(b) * Math.cos(g)]; }
export function quatFrom(alpha, beta, gamma) { // ZXY order, per the DeviceOrientation spec
  const r = Math.PI / 360, [ca, sa, cb, sb, cg, sg] = [Math.cos(alpha * r), Math.sin(alpha * r), Math.cos(beta * r), Math.sin(beta * r), Math.cos(gamma * r), Math.sin(gamma * r)];
  return [ca * sb * cg - sa * cb * sg, ca * cb * sg + sa * sb * cg, ca * sb * sg + sa * cb * cg, ca * cb * cg - sa * sb * sg];
}
/** Tilt (x right, y away from you) relative to a neutral pose, each in radians, corrected for screen rotation. */
export function relativeTilt(g, g0, screenAngle = 0) {
  const pitch = (v) => Math.atan2(-v[1], Math.hypot(v[0], v[2]) * (v[2] <= 0 ? 1 : -1));
  let x = Math.asin(clamp(g[0], -1, 1)) - Math.asin(clamp(g0[0], -1, 1)), y = -(pitch(g) - pitch(g0));
  if (y > Math.PI) y -= 2 * Math.PI; if (y < -Math.PI) y += 2 * Math.PI;
  const a = (screenAngle * Math.PI) / 180; return [x * Math.cos(a) - y * Math.sin(a), y * Math.cos(a) + x * Math.sin(a)].map((v) => v + 0);
}
/** Signed clockwise twist (radians) of the device about its screen normal, relative to a neutral quaternion. */
export function relativeTwist(q, q0) {
  const [x, y, z, w] = q, a = -q0[0], b = -q0[1], c = -q0[2], d = q0[3];
  const rz = d * z + a * y - b * x + c * w, rw = d * w - a * x - b * y - c * z;
  let t = 2 * Math.atan2(rz, rw); if (t > Math.PI) t -= 2 * Math.PI; if (t < -Math.PI) t += 2 * Math.PI; return -t;
}

export function rms(buf) { let s = 0; for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i]; return Math.sqrt(s / buf.length); }

/** McLeod-style pitch detection. Returns {hz, clarity}; clarity near 1 means a steady tone rather than noise. */
export function detectPitch(buf, rate, lo = 75, hi = 900) {
  const n = buf.length, maxLag = Math.min(n >> 1, Math.floor(rate / lo)), minLag = Math.max(2, Math.floor(rate / hi));
  if (rms(buf) < 0.0015) return { hz: 0, clarity: 0 };
  const d = new Float32Array(maxLag + 1), W = n - maxLag; let past = false, peak = 0;
  for (let l = 1; l <= maxLag; l++) { let ac = 0, m = 0; for (let i = 0; i < W; i += 2) { const a = buf[i], b = buf[i + l]; ac += a * b; m += a * a + b * b; } d[l] = m ? (2 * ac) / m : 0; }
  const peaks = [];
  for (let l = 1; l < maxLag; l++) { if (d[l] < 0) past = true; if (past && l >= minLag && d[l] > 0.4 && d[l] >= d[l - 1] && d[l] > d[l + 1]) { peaks.push(l); peak = Math.max(peak, d[l]); } }
  const l = peaks.find((p) => d[p] >= peak * 0.92); if (!l) return { hz: 0, clarity: 0 };
  const a = d[l - 1], b = d[l], c = d[l + 1], shift = (a - c) / (2 * (a - 2 * b + c) || 1);
  return { hz: rate / (l + shift), clarity: b };
}

/** Learns the room: the floor falls fast and rises slowly, so a sustained hum isn't mistaken for background. */
export class NoiseGate {
  constructor(floor = 0.004) { this.floor = floor; this.level = 0; }
  next(r, dt, sens = 1) {
    this.floor += (r - this.floor) * (r < this.floor ? 1 - Math.exp(-dt * 6) : 1 - Math.exp(-dt * 0.02));
    this.floor = clamp(this.floor, 0.0008, 0.06);
    const db = 20 * Math.log10(Math.max(r, 1e-6) / (this.floor * 1.8)), target = clamp((db * sens) / 30);
    this.level += (target - this.level) * (1 - Math.exp(-dt * (target > this.level ? 22 : 9))); return this.level;
  }
}
/** A clap is a sudden loud jump that is noisy (not pitched) and dies away at once. */
export class ClapDetector {
  constructor({ cooldown = 0.14 } = {}) { this.avg = 0.004; this.cool = 0; this.cooldown = cooldown; }
  next({ peak, highRatio, clarity = 0 }, dt, sens = 1) {
    this.cool -= dt; const jump = peak / (this.avg + 1e-4), fire = this.cool <= 0 && peak > 0.1 / sens && jump > 4.5 / sens && highRatio > 0.16 && clarity < 0.9;
    this.avg += (peak - this.avg) * (1 - Math.exp(-dt * 7)); if (fire) this.cool = this.cooldown; return fire;
  }
}
/** Distance between two pitches in semitones, ignoring octaves, so any voice can match any target. */
export function semitoneGap(hz, target) { if (!(hz > 0)) return 12; let s = (12 * Math.log2(hz / target)) % 12; if (s > 6) s -= 12; if (s < -6) s += 12; return s; }
/** Compares tap times with a pattern of beat gaps. Tempo is normalised: only the proportions matter. */
export function matchRhythm(times, gaps, tol = 0.28) {
  if (times.length !== gaps.length + 1) return { ok: false, error: 1 };
  const g = times.slice(1).map((t, i) => t - times[i]), sum = (a) => a.reduce((x, y) => x + y, 0), s = sum(gaps) / (sum(g) || 1);
  if (s < 0.5 || s > 2) return { ok: false, error: 1 };
  const error = Math.max(...g.map((v, i) => Math.abs(v * s - gaps[i]) / gaps[i])); return { ok: error <= tol, error };
}
/** Largest bright spot in a small greyscale frame. x and y are -1..1, contrast is spot minus average. */
export function brightSpot(px, w, h) {
  let max = 0, sum = 0; for (const v of px) { sum += v; if (v > max) max = v; } const avg = sum / px.length, thr = avg + (max - avg) * 0.75; let x = 0, y = 0, n = 0;
  for (let i = 0; i < px.length; i++) if (px[i] >= thr) { x += i % w; y += Math.floor(i / w); n++; }
  return { x: n ? (x / n / (w - 1)) * 2 - 1 : 0, y: n ? 1 - (y / n / (h - 1)) * 2 : 0, contrast: (max - avg) / 255, max: max / 255, area: n / px.length };
}
