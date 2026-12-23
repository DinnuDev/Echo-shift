import { Quaternion, Euler } from 'three';
import { clamp, damp } from '../utils/util.js';
const Q = new Quaternion(), E = new Euler();
/** Procedural animation. Each action is a pose function; poses are blended by weight, then eased onto the bones. */
export class CharacterAnimation {
  constructor(bones) { this.b = bones; this.phase = 0; this.w = { walk: 0, run: 0, air: 0, act: 0, focus: 0, wake: 0 }; this.land = 0; this.actT = 0; this.t = 0; this.rest = {}; this.cur = {}; for (const k in bones) { this.rest[k] = bones[k].quaternion.clone(); this.cur[k] = [0, 0, 0]; } this.hipY = bones.hips.position.y; this.bob = 0; this.steps = 0; }
  act() { this.actT = 0.85; }
  update(dt, { speed, grounded, vy, focus, charge, wake, twist = 0, lean = 0 }) {
    this.t += dt; const W = this.w, run = clamp((speed - 2.8) / 2.4), mv = clamp(speed / 1.2); W.air = damp(W.air, grounded ? 0 : 1, 14, dt); W.walk = damp(W.walk, mv * (1 - run), 10, dt); W.run = damp(W.run, mv * run, 10, dt); this.actT = Math.max(0, this.actT - dt); W.act = damp(W.act, this.actT > 0 ? 1 : 0, 12, dt); W.focus = damp(W.focus, focus || charge > 0 ? 1 : 0, 6, dt); W.wake = damp(W.wake, wake ? 1 : 0, wake ? 60 : 1.6, dt); this.land = damp(this.land, 0, 9, dt);
    const was = Math.floor(this.phase / Math.PI); this.phase += dt * (3.4 + speed * 1.45) * mv; const stepped = grounded && mv > 0.4 && Math.floor(this.phase / Math.PI) !== was;
    const t = this.t, p = this.phase, s = Math.sin(p), c = Math.cos(p), g = 1 - W.air, wa = W.walk * g, ru = W.run * g, breath = Math.sin(t * 1.7), pose = {}, add = (k, x, y = 0, z = 0, w = 1) => { const q = (pose[k] ??= [0, 0, 0]); q[0] += x * w; q[1] += y * w; q[2] += z * w; };
    for (const [L, m] of [['L', 1], ['R', -1]]) { // m mirrors sideways angles
      const sn = s * m, cs = c * m; add('armU' + L, 0.06 + breath * 0.02, 0, -0.47 * m); add('armF' + L, -0.22 - breath * 0.02, 0, 0); add('hand' + L, 0, 0, -0.08 * m); add('legU' + L, 0, 0, 0.035 * m);
      add('legU' + L, -0.46 * sn - 0.04, 0, 0, wa); add('legL' + L, 0.1 + 0.75 * Math.max(0, cs * 0.94 - sn * 0.34), 0, 0, wa); add('foot' + L, 0.2 * sn - 0.05, 0, 0, wa); add('armU' + L, 0.42 * sn, 0, 0, wa); add('armF' + L, -0.2 - 0.14 * sn, 0, 0, wa);
      add('legU' + L, -0.88 * sn - 0.2, 0, 0, ru); add('legL' + L, 0.28 + 1.35 * Math.max(0, cs * 0.92 - sn * 0.38), 0, 0, ru); add('foot' + L, 0.35 * sn, 0, 0, ru); add('armU' + L, 0.8 * sn + 0.1, 0, 0.1 * m, ru); add('armF' + L, -1.25 - 0.3 * sn, 0, 0, ru);
      const up = clamp(vy / 5, -1, 1), lead = m > 0 ? 1 : 0.35; add('legU' + L, -0.7 * lead - 0.25 * up, 0, 0.05 * m, W.air); add('legL' + L, 0.95 * lead + 0.3 * up, 0, 0, W.air); add('foot' + L, 0.4, 0, 0, W.air); add('armU' + L, -0.25 * up, 0, 0.75 * m, W.air); add('armF' + L, -0.5, 0, 0, W.air);
      add('legU' + L, -0.75, 0, 0.06 * m, this.land); add('legL' + L, 1.35, 0, 0, this.land); add('foot' + L, -0.6, 0, 0, this.land); add('legU' + L, -1.15, 0, 0.12 * m, W.wake); add('legL' + L, 2.0, 0, 0, W.wake); add('armU' + L, -0.5, 0, 0.1 * m, W.wake); add('armF' + L, -0.6, 0, 0, W.wake);
      add('armU' + L, -1.05 + breath * 0.05 - 0.25 * charge, 0.25 * m, 0.42 * m + twist * 0.5, W.focus * g); add('armF' + L, -0.85 + breath * 0.04, 0, -0.45 * m, W.focus * g); add('hand' + L, -0.4, 0, 0, W.focus * g); // hands raised around the Core
    }
    const reach = Math.sin(clamp(1 - this.actT / 0.85) * Math.PI); add('armUR', -1.35 * reach, 0, -0.3 * reach, W.act); add('armFR', -0.35 * reach, 0, 0, W.act); add('chest', 0.1 * reach, 0.35 * reach, 0, W.act);
    add('spine', breath * 0.012); add('chest', breath * 0.02 + 0.02, 0.0); add('head', -0.03 + Math.sin(t * 0.6) * 0.03, Math.sin(t * 0.37) * 0.16 * (1 - mv)); add('hips', 0, 0.09 * s, 0.03 * s, wa); add('chest', 0.04, -0.12 * s, 0, wa); add('hips', 0.2, 0.14 * s, 0.04 * s, ru); add('spine', 0.1, -0.08 * s, 0, ru); add('chest', 0.06, -0.22 * s, 0, ru); add('head', -0.26, 0.1 * s, 0, ru); add('spine', 0.35, 0, 0, this.land); add('spine', 0.55, 0, 0, W.wake); add('head', 0.5, 0, 0, W.wake); add('hips', 0, 0, -lean, 1); add('head', 0.12, 0, 0, W.focus);
    const k = 1 - Math.exp(-24 * dt); for (const n in this.b) { const q = this.cur[n], r = pose[n] ?? [0, 0, 0]; for (let i = 0; i < 3; i++) q[i] += (r[i] - q[i]) * k; this.b[n].quaternion.copy(this.rest[n]).multiply(Q.setFromEuler(E.set(q[0], q[1], q[2]))); }
    this.bob = damp(this.bob, -this.land * 0.17 - W.wake * 0.42 + wa * (Math.abs(c) * 0.03 - 0.02) + ru * (Math.abs(c) * 0.075 - 0.06) + breath * 0.004, 24, dt); this.b.hips.position.y = this.hipY + this.bob; return stepped;
  }
}
