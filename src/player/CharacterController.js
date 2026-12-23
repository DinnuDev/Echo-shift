import { Vector3 } from 'three';
import { clamp, damp, smooth, spring, springAngle } from '../utils/util.js';
export const BODY = { r: 0.32, h: 1.7, walk: 2.4, jog: 4.3, sprint: 6.4, jump: 6.3, gravity: 16.5, reach: 1.05 };
/** Kinematic movement. Speed and heading follow critically damped springs, so starting, stopping and turning are smooth but
 *  prompt. Also: coyote time, jump buffering, variable jump height, a light touch at the top of a jump, ledge climbing,
 *  and moving-platform carry. */
export class CharacterController {
  constructor(world) {
    this.w = world; this.p = new Vector3(); this.v = new Vector3(); this.a = { x: { v: 0 }, z: { v: 0 }, yaw: { v: 0 } }; this.yaw = Math.PI; this.grounded = true; this.coyote = 0; this.buffer = 0; this.frozen = false; this.on = null; this.airTime = 0; this.canGlide = false; this.gliding = false; this.lean = 0; this.pitch = 0; this.events = {};
    this.stepY = 0; this.rush = 0; this.skid = 0; this.climb = null; this.roll = 0;
  }
  teleport(x, y, z, yaw = this.yaw) { this.p.set(x, y, z); this.v.set(0, 0, 0); this.yaw = yaw; this.grounded = true; this.on = null; this.airTime = 0; this.climb = null; this.stepY = this.rush = this.skid = this.roll = 0; for (const k in this.a) this.a[k].v = 0; }
  update(dt, { move, camYaw, run, jump, jumpHeld }) {
    const p = this.p, v = this.v, A = this.a; this.stepY = damp(this.stepY, 0, 13, dt); this.skid = Math.max(0, this.skid - dt); this.roll = Math.max(0, this.roll - dt);
    if (this.frozen) { v.set(0, 0, 0); A.x.v = A.z.v = A.yaw.v = 0; this.climb = null; this.pitch = damp(this.pitch, 0, 8, dt); return; } if (this.climb) { this.climbing(dt); return; }
    const sp = Math.min(1, Math.hypot(move.x, move.y)), s = Math.sin(camYaw), c = Math.cos(camYaw), l = Math.hypot(move.x, move.y) || 1, dx = (-s * move.y + c * move.x) / l, dz = (-c * move.y - s * move.x) / l;
    this.rush = run && sp > 0.55 && this.grounded ? Math.min(1, this.rush + dt * 2.6) : damp(this.rush, 0, run ? 0.5 : 5, dt); const top = BODY.jog + (BODY.sprint - BODY.jog) * smooth(this.rush), goal = sp < 0.08 ? 0 : sp < 0.55 ? BODY.walk * (sp / 0.55) : BODY.walk + (top - BODY.walk) * ((sp - 0.55) / 0.45), speed = this.speed;
    if (goal && this.grounded && speed > 3.6 && this.skid <= 0 && (v.x * dx + v.z * dz) / speed < -0.35) { this.skid = 0.26; this.rush *= 0.3; this.events.skid?.(); } // a hard change of direction: plant and push off
    const T = this.grounded ? (this.skid > 0 ? 0.13 : goal ? 0.085 + speed * 0.006 : 0.1) : goal ? 0.24 : 0.5, fx = v.x, fz = v.z; v.x = spring(v.x, dx * goal, A.x, T, dt); v.z = spring(v.z, dz * goal, A.z, T, dt);
    if (goal > 0.1) this.yaw = springAngle(this.yaw, Math.atan2(dx, dz), A.yaw, this.grounded ? 0.075 + speed * 0.006 : 0.14, dt); else A.yaw.v = damp(A.yaw.v, 0, 14, dt);
    const ax = (v.x - fx) / dt, az = (v.z - fz) / dt, sy = Math.sin(this.yaw), cy = Math.cos(this.yaw), g0 = this.grounded ? 1 : 0; this.lean = damp(this.lean, clamp((ax * cy - az * sy) * 0.011, -0.24, 0.24) * g0, 9, dt); this.pitch = damp(this.pitch, clamp((ax * sy + az * cy) * 0.012, -0.24, 0.2) * g0, 9, dt);
    if (this.on?.vel && this.grounded) { p.x += this.on.vel.x * dt; p.z += this.on.vel.z * dt; } p.x += v.x * dt; p.z += v.z * dt; this.w.collide(p, BODY.r, BODY.h);
    this.coyote = this.grounded ? 0.13 : this.coyote - dt; this.buffer = jump ? 0.16 : this.buffer - dt; if (this.buffer > 0 && this.coyote > 0) { v.y = BODY.jump; this.grounded = false; this.coyote = this.buffer = 0; this.on = null; this.roll = 0; this.events.jump?.(); }
    if (!this.grounded) { const crest = jumpHeld && Math.abs(v.y) < 1.1 ? 0.72 : 1; if (v.y > 0 && !jumpHeld) v.y -= BODY.gravity * dt * 0.9; v.y -= BODY.gravity * crest * dt; this.gliding = this.canGlide && jumpHeld && v.y < -1.2; if (this.gliding) v.y = damp(v.y, -1.5, 9, dt); v.y = Math.max(v.y, -22); this.airTime += dt; if (goal > 1 && v.y < 2.2 && this.airTime > 0.12 && this.ledge(dx, dz)) return; }
    const was = p.y; p.y += v.y * dt; if (v.y > 0) { const cy2 = this.w.ceiling(p, BODY.h); if (cy2 !== null) { p.y = Math.min(p.y, cy2 - BODY.h); v.y = 0; } }
    const g = this.w.groundAt(p.x, Math.max(was, p.y), p.z, this.grounded ? 0.45 : 0.12);
    if (this.grounded) { if (g.y > -1e8 && g.y > p.y - 0.5) { if (g.on === this.on || !this.on?.vel) this.stepY = clamp(this.stepY + p.y - g.y, -0.45, 0.45); p.y = g.y; this.on = g.on; v.y = 0; } else { this.grounded = false; this.airTime = 0; this.on = null; } }
    else if (v.y <= 0 && p.y <= g.y) { p.y = g.y; this.on = g.on; this.grounded = true; this.gliding = false; const hit = -v.y; if (hit > 8.6 && speed > 2.5) this.roll = 0.5; else if (hit > 7) { v.x *= 0.55; v.z *= 0.55; } this.events.land?.(hit, this.airTime); v.y = 0; this.airTime = 0; }
  }
  /** Just short of a platform? Catch its edge and pull up, instead of falling by a hand's width. */
  ledge(dx, dz) {
    const p = this.p; for (const f of this.w.floors) { const h = f.y - p.y; if (!f.on || h < 0.1 || h > BODY.reach || !this.w.constructor.inside(f, p.x + dx * 0.62, p.z + dz * 0.62, -0.05) || this.w.constructor.inside(f, p.x, p.z, -0.35)) continue;
      const t = new Vector3(p.x + dx * 0.95, f.y, p.z + dz * 0.95), q = t.clone(); this.w.collide(q, BODY.r, BODY.h); if (q.distanceToSquared(t) > 0.04) continue;
      this.climb = { f, t: 0, T: 0.3 + h * 0.16, h, from: p.clone(), ox: q.x - f.x, oz: q.z - f.z, dx, dz }; this.v.set(0, 0, 0); this.gliding = false; this.yaw = Math.atan2(dx, dz); this.a.yaw.v = 0; this.events.climb?.(); return true; } return false;
  }
  climbing(dt) { const c = this.climb, p = this.p; c.t += dt / c.T; const k = Math.min(1, c.t), up = smooth(k * 1.45), on = smooth((k - 0.3) / 0.7); p.set(c.from.x + (c.f.x + c.ox - c.from.x) * on, c.from.y + (c.f.y - c.from.y) * up, c.from.z + (c.f.z + c.oz - c.from.z) * on); this.lean = damp(this.lean, 0, 9, dt); if (k < 1) return; this.climb = null; this.grounded = true; this.on = c.f; this.airTime = 0; this.v.set(c.dx * 2.2, 0, c.dz * 2.2); this.a.x.v = this.a.z.v = 0; }
  get speed() { return Math.hypot(this.v.x, this.v.z); }
}
