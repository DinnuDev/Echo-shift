import * as T from 'three';
import { clamp, damp, dampAngle, smooth } from '../utils/util.js';
const V = new T.Vector3(), D = new T.Vector3();
/** Follow camera with collision, plus two overrides: a fixed "focus" framing for puzzles and keyframed cinematics. */
export class ThirdPersonCamera {
  constructor(cam, world, settings) { this.cam = cam; this.w = world; this.s = settings; this.yaw = 0; this.pitch = 0.16; this.dist = 4.6; this.want = 4.6; this.pivot = new T.Vector3(); this.pos = new T.Vector3(0, 3, 6); this.look = new T.Vector3(); this.clear = 4.6; this.idle = 9; this.shake = 0; this.focus = null; this.cine = null; this.blend = 0; this.t = 0; this.roll = 0; }
  orbit(dx, dy) { const k = 0.0042 * this.s.cameraSensitivity; this.yaw -= dx * k; this.pitch = clamp(this.pitch + dy * k * (this.s.invertY ? -1 : 1), -0.5, 1.15); this.idle = 0; }
  zoom(f) { this.want = clamp(this.want / f, 2.4, 7.5); }
  setFocus(f) { this.focus = f; } // {pos, look, fov?}
  /** shots: [{ from, to?, look, lookTo?, t }]. Resolves when finished or skipped. */
  play(shots) { this.stopCine(); if (this.s.reducedMotion) shots = shots.map((s) => ({ ...s, to: undefined, lookTo: undefined })); return new Promise((res) => { this.cine = { shots, i: 0, t: 0, res }; }); }
  stopCine() { const c = this.cine; this.cine = null; c?.res(); }
  snap(yaw, p) { this.yaw = yaw; this.pitch = 0.16; this.pivot.copy(p).y += 1.35; this.clear = 1; this.blend = 0; this.pos.set(p.x + Math.sin(yaw) * 4, p.y + 2, p.z + Math.cos(yaw) * 4); }
  update(dt, body, assist) {
    this.t += dt; this.idle += dt; V.copy(body.p); V.y += 1.35; const far = this.pivot.distanceToSquared(V) > 90; this.pivot.x = far ? V.x : damp(this.pivot.x, V.x, 14, dt); this.pivot.z = far ? V.z : damp(this.pivot.z, V.z, 14, dt); this.pivot.y = far ? V.y : damp(this.pivot.y, V.y, 8, dt);
    if (assist && this.idle > 1.1 && body.speed > 1.5) { const back = body.yaw + Math.PI, d = Math.abs(Math.atan2(Math.sin(back - this.yaw), Math.cos(back - this.yaw))); if (d < 2.4) this.yaw = dampAngle(this.yaw, back, 1.1 * Math.sin(Math.min(d, 1.57)), dt); this.pitch = damp(this.pitch, 0.18, 0.5, dt); }
    const cp = Math.cos(this.pitch); D.set(Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp); this.dist = damp(this.dist, this.want, 6, dt); const c = this.w.clearDistance(this.pivot, D, this.dist); this.clear = c < this.clear ? damp(this.clear, c, 30, dt) : damp(this.clear, c, 3.5, dt); let y = this.pivot.y + D.y * this.clear; const p = V.set(this.pivot.x + D.x * this.clear, y, this.pivot.z + D.z * this.clear), g = this.w.groundAt(p.x, body.p.y + 1, p.z, 0.3).y; if (g > -1e8 && p.y < g + 0.28) p.y = g + 0.28;
    let look = D.copy(this.pivot), fov = this.s.fov + clamp(body.speed - 4.5, 0, 2) * 2; const C = this.cine;
    if (C) { const s = C.shots[C.i]; C.t += dt; const k = smooth(C.t / s.t); this.pos.copy(s.from).lerp(s.to ?? s.from, k); this.look.copy(s.look).lerp(s.lookTo ?? s.look, k); fov = s.fov ?? 42; this.blend = 1; if (C.t >= s.t) { C.i++; C.t = 0; if (C.i >= C.shots.length) { this.cine = null; C.res(); } } }
    else { const f = this.focus; if (f) { p.copy(f.pos); look = f.look; fov = f.fov ?? 46; if (this.cam.aspect < 0.8) { p.lerp(look, -0.55); } } const rate = f || this.blend > 0.02 ? 4.2 : 40; this.blend = damp(this.blend, f ? 1 : 0, 4, dt); this.pos.x = damp(this.pos.x, p.x, rate, dt); this.pos.y = damp(this.pos.y, p.y, rate, dt); this.pos.z = damp(this.pos.z, p.z, rate, dt); this.look.x = damp(this.look.x, look.x, rate * 1.2, dt); this.look.y = damp(this.look.y, look.y, rate * 1.2, dt); this.look.z = damp(this.look.z, look.z, rate * 1.2, dt); }
    const lift = this.focus && !C ? 1 : 0; this.lift = damp(this.lift ?? 0, lift, 5, dt); if (this.lift > 0.002) { const w = innerWidth, hh = innerHeight, short = hh <= 480; this.cam.setViewOffset(w, hh, short ? w * 0.2 * this.lift : 0, short ? 0 : hh * 0.14 * this.lift, w, hh); } else if (this.cam.view?.enabled) this.cam.clearViewOffset(); this.shake = damp(this.shake, 0, 5, dt); const k = this.s.reducedMotion ? 0 : this.shake; this.cam.position.copy(this.pos); if (k > 0.001) this.cam.position.add(V.set(Math.sin(this.t * 53), Math.sin(this.t * 61 + 1), Math.sin(this.t * 47 + 2)).multiplyScalar(k * 0.12)); this.cam.lookAt(this.look); if (this.roll) this.cam.rotateZ(this.roll); if (this.cam.aspect < 0.8) fov += 13; if (Math.abs(this.cam.fov - fov) > 0.05) { this.cam.fov = damp(this.cam.fov, fov, 5, dt); this.cam.updateProjectionMatrix(); }
  }
}
