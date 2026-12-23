import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { materials } from './Materials.js';
import { WorldManager } from './WorldManager.js';
import { clamp, smooth } from '../utils/util.js';
/** A square hall that turns around the player in quarter steps. Everything in it, collision included, turns as one. */
export class GravityTube {
  constructor(game, x, y, z) { this.g = game; this.w = game.world; this.group = new T.Group(); this.group.position.set(x, y, z); this.w.root.add(this.group); this.boxes = []; this.k = 0; this.anim = null; this.armed = true; this.enabled = false; this.pts = []; }
  box(cx, cy, cz, w, h, d, thin) { const s = { type: 'b', on: true, thin }; this.w.solids.push(s); this.boxes.push({ s, c: [cx, cy, cz], h: [w / 2, h / 2, d / 2] }); }
  /** One merged mesh for the whole hall: world-scale texture, corners darkened, bronze edging on every block. */
  bake() {
    const stone = [], metal = [], finish = (g, dark, tone = 1) => { const p = g.attributes.position, uv = new Float32Array(p.count * 2), col = new Uint8Array(p.count * 3), n = g.attributes.normal; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), [u, v] = Math.abs(n.getX(i)) > 0.5 ? [z, y] : Math.abs(n.getY(i)) > 0.5 ? [x, z] : [x, y]; uv[i * 2] = (u * 0.42) / 40 + 0.5; uv[i * 2 + 1] = (v * 0.42) / 40 + 0.5; const near = Math.max(0, 1 - (4.1 - Math.min(Math.abs(x), Math.abs(y))) / 1.6), k = dark ? 235 - 130 * near * (Math.abs(x) > 3.9 || Math.abs(y) > 3.9 ? 1 : 0.4) : 230; col.fill(Math.min(255, k * tone * 0.8), i * 3, i * 3 + 3); } g.setAttribute('uv', new T.BufferAttribute(uv, 2)); g.setAttribute('color', new T.BufferAttribute(col, 3, true)); return g; };
    for (const { c, h } of this.boxes) { const D = h.map((v) => v * 2), N = D.map((v) => Math.max(1, Math.round(v / 1.9))); const cut = (...d) => new RoundedBoxGeometry(...d, 2, Math.min(0.035, ...d.map((v) => v * 0.3))), flat = (g) => (g.index ? g.toNonIndexed() : g); if (Math.max(...N) === 1) stone.push(finish(cut(...D).translate(...c), true)); else { stone.push(finish(flat(new T.BoxGeometry(...D.map((v) => v - 0.09))).translate(...c), true, 0.45)); // cut paving: separate stones over a dark core
      for (let a = 0; a < N[0]; a++) for (let b = 0; b < N[1]; b++) for (let e = 0; e < N[2]; e++) { const t = [a, b, e], w = D.map((v, i) => v / N[i] - 0.035); stone.push(finish(cut(...w).translate(...c.map((v, i) => v - h[i] + ((t[i] + 0.5) * D[i]) / N[i])), true, 0.82 + 0.34 * (((a * 7 + b * 13 + e * 5) * 0.37) % 1))); } } if (h[0] > 0.7 || h[1] > 0.7) continue; for (const a of [-1, 1]) for (const b of [-1, 1]) metal.push(finish(new T.BoxGeometry(0.07, 0.07, h[2] * 2 + 0.05).translate(c[0] + a * h[0], c[1] + b * h[1], c[2]), false)); }
    for (let z = 4; z < this.len; z += 4) for (let f = 0; f < 4; f++) for (const o of [-2.6, 2.6]) { const [x, y] = this.rot(o, -3.98, f), g = new T.BoxGeometry(f & 1 ? 0.05 : 0.12, f & 1 ? 0.12 : 0.05, 3.1).translate(x, y, -z + 2); if (!this.holes?.some(([hf, a, b]) => hf === f && z > a && z < b + 4)) metal.push(finish(g, false)); }
    for (const [list, mat] of [[stone, 'stone'], [metal, 'metal']]) { const m = new T.Mesh(mergeGeometries(list), materials()[mat]); m.userData.sharedMat = true; m.castShadow = m.receiveShadow = true; this.group.add(m); } this.place();
  }
  rot(x, y, k) { k = ((k % 4) + 4) % 4; return k === 0 ? [x, y] : k === 1 ? [-y, x] : k === 2 ? [-x, -y] : [y, -x]; }
  place() { const g = this.group.position; for (const { s, c, h } of this.boxes) { const [x, y] = this.rot(c[0], c[1], this.k), odd = this.k & 1, w = odd ? h[1] : h[0], v = odd ? h[0] : h[1]; Object.assign(s, { x0: g.x + x - w, x1: g.x + x + w, y0: g.y + y - v, y1: g.y + y + v, z0: g.z + c[2] - h[2], z1: g.z + c[2] + h[2] }); } this.group.rotation.z = (this.k * Math.PI) / 2; }
  inside(p) { const g = this.group.position; return p.z < g.z + 0.5 && p.z > g.z - this.len && Math.abs(p.x - g.x) < 4.2; }
  /** dir +1 turns the right-hand wall into the floor, just as turning the phone clockwise would. */
  turn(dir) { const b = this.g.body; if (this.anim || !this.enabled || !this.inside(b.p)) return false; const g = this.group.position; this.anim = { t: 0, from: this.k, to: this.k - dir, x: b.p.x - g.x, y: b.p.y + 0.85 - g.y }; b.frozen = true; this.g.audio.play('gravity'); this.g.haptics.play('pulse'); this.g.camera.shake = 0.7; return true; }
  set(k) { this.k = k; this.anim = null; this.place(); }
  update(dt, f) {
    const tw = f.deviceTwist; if (Math.abs(tw) < 0.3) this.armed = true; if (this.armed && Math.abs(tw) > 0.6 && this.turn(Math.sign(tw))) this.armed = false; if (!this.anim) return; const a = this.anim, b = this.g.body, g = this.group.position; a.t += dt / 0.62; const e = smooth(a.t), th = (a.from + (a.to - a.from) * e) * (Math.PI / 2), d = th - (a.from * Math.PI) / 2; this.group.rotation.z = th; b.p.x = g.x + a.x * Math.cos(d) - a.y * Math.sin(d); b.p.y = g.y + a.x * Math.sin(d) + a.y * Math.cos(d) - 0.85;
    if (a.t >= 1) { this.k = a.to; this.anim = null; this.place(); b.p.x = clamp(b.p.x, g.x - 3.6, g.x + 3.6); b.p.y = clamp(b.p.y, g.y - 3.98, g.y + 4 - 1.78); b.v.set(0, 0, 0); b.grounded = false; b.frozen = false; this.w.collide(b.p, 0.32, 1.7); }
  }
}
export { WorldManager };
