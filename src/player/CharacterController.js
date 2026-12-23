import { Vector3 } from 'three';
import { clamp, damp, dampAngle } from '../utils/util.js';
export const BODY = { r: 0.32, h: 1.7, walk: 2.4, jog: 4.3, sprint: 6.2, jump: 6.3, gravity: 16.5 };
/** Kinematic movement with coyote time, jump buffering, variable jump height and moving-platform carry. */
export class CharacterController {
  constructor(world) { this.w = world; this.p = new Vector3(); this.v = new Vector3(); this.yaw = Math.PI; this.grounded = true; this.coyote = 0; this.buffer = 0; this.frozen = false; this.on = null; this.airTime = 0; this.canGlide = false; this.gliding = false; this.lean = 0; this.events = {}; }
  teleport(x, y, z, yaw = this.yaw) { this.p.set(x, y, z); this.v.set(0, 0, 0); this.yaw = yaw; this.grounded = true; this.on = null; this.airTime = 0; }
  update(dt, { move, camYaw, run, jump, jumpHeld }) {
    const p = this.p, v = this.v; if (this.frozen) { v.set(0, 0, 0); return; } let sp = Math.min(1, Math.hypot(move.x, move.y)); const s = Math.sin(camYaw), c = Math.cos(camYaw), dx = -s * move.y + c * move.x, dz = -c * move.y - s * move.x, top = run ? BODY.sprint : BODY.jog, goal = sp < 0.08 ? 0 : sp < 0.55 ? BODY.walk * (sp / 0.55) : top * ((sp - 0.55) / 0.45) * 0.44 + top * 0.56;
    const l = Math.hypot(dx, dz) || 1, k = this.grounded ? (goal ? 13 : 16) : 5; v.x = damp(v.x, (dx / l) * goal, k, dt); v.z = damp(v.z, (dz / l) * goal, k, dt); if (goal > 0.1) { const t = Math.atan2(dx, dz), o = this.yaw; this.yaw = dampAngle(this.yaw, t, 13, dt); this.lean = damp(this.lean, clamp((this.yaw - o) / dt / 14, -0.22, 0.22) * (goal > 3 ? 1 : 0.3), 8, dt); } else this.lean = damp(this.lean, 0, 8, dt);
    if (this.on?.vel && this.grounded) { p.x += this.on.vel.x * dt; p.z += this.on.vel.z * dt; } p.x += v.x * dt; p.z += v.z * dt; this.w.collide(p, BODY.r, BODY.h);
    this.coyote = this.grounded ? 0.12 : this.coyote - dt; this.buffer = jump ? 0.14 : this.buffer - dt; if (this.buffer > 0 && this.coyote > 0) { v.y = BODY.jump; this.grounded = false; this.coyote = this.buffer = 0; this.on = null; this.events.jump?.(); }
    if (!this.grounded) { if (v.y > 0 && !jumpHeld) v.y -= BODY.gravity * dt * 0.9; v.y -= BODY.gravity * dt; this.gliding = this.canGlide && jumpHeld && v.y < -1.2; if (this.gliding) v.y = damp(v.y, -1.5, 9, dt); v.y = Math.max(v.y, -22); this.airTime += dt; }
    const was = p.y; p.y += v.y * dt; if (v.y > 0) { const cy = this.w.ceiling(p, BODY.h); if (cy !== null) { p.y = Math.min(p.y, cy - BODY.h); v.y = 0; } }
    const g = this.w.groundAt(p.x, Math.max(was, p.y), p.z, this.grounded ? 0.45 : 0.12);
    if (this.grounded) { if (g.y > -1e8 && g.y > p.y - 0.5) { p.y = g.y; this.on = g.on; v.y = 0; } else { this.grounded = false; this.airTime = 0; this.on = null; } } else if (v.y <= 0 && p.y <= g.y) { p.y = g.y; this.on = g.on; this.grounded = true; this.gliding = false; this.events.land?.(-v.y, this.airTime); v.y = 0; this.airTime = 0; }
  }
  get speed() { return Math.hypot(this.v.x, this.v.z); }
}
