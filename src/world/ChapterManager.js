import * as T from 'three';
import { U, glowMat, hologramMaterial, materials } from './Materials.js';
import { assets } from '../utils/assets.js';
import { damp, smooth } from '../utils/util.js';
import { CHAPTERS, LINES, SHARDS } from '../game/story.js';

/** Shared chapter machinery: ordered steps with checkpoints, props that every chapter uses, and the closing sequence. */
export class Chapter {
  constructor(game, index) { this.g = game; this.w = game.world; this.index = index; this.steps = []; this.i = 0; this.life = 0.3; this.listens = false; this.data = {}; }
  say(k) { return this.g.ui.dialogue(LINES[k]); }
  begin(step) { this.i = Math.min(step, this.steps.length - 1); for (let j = 0; j < this.i; j++) this.steps[j].done?.(true); this.g.place(this.steps[this.i].spawn); this.steps[this.i].enter?.(this.i > 0); this.announce(); }
  announce() { const s = this.steps[this.i]; this.g.ui.objective(s.objective, this.i, this.steps.length, s.hint); }
  /** Finishes step id, saves a checkpoint, and moves on. Calls for any other step are ignored. */
  finish(id) { const s = this.steps[this.i]; if (s?.id !== id || this.over) return; s.done?.(false); if (this.i === this.steps.length - 1) return; this.i++; this.g.checkpoint(this.i); this.steps[this.i].enter?.(false); this.announce(); }
  at(id) { return this.steps[this.i]?.id === id; }
  get target() { const t = this.steps[this.i]?.target; return typeof t === 'function' ? t.call(this) : t; }
  /** A puzzle standing in the world, with its interaction prompt. */
  station(P, o, step, r = 2.3) { const p = this.g.puzzles.register(new P(this.g, { ...o, onSolve: () => { item.on = false; o.onSolve ? o.onSolve() : this.finish(step); } })); const item = this.w.item({ p: p.pos.clone().setY(p.pos.y + (o.promptY ?? 1.6)), r, label: o.label ?? p.title, on: false, act: () => this.g.puzzles.open(p) }); p.item = item; p.arm = () => { if (!p.solved) item.on = true; }; p.finishNow = () => { p.settle(); item.on = false; }; return p; }
  shard(id, x, y, z) { if (this.g.save.shards.includes(id)) return; const m = this.w.mesh(new T.OctahedronGeometry(0.17), hologramMaterial('#ffe9c4', { a: 1 }), x, y + 1.1, z), core = this.w.mesh(new T.OctahedronGeometry(0.06), glowMat('#ffe9c4', 2.6), x, y + 1.1, z); let got = false; const s = { id, m, core }; (this.shards ??= []).push(s); this.w.onTick((dt) => { if (got) return; m.rotation.y += dt * 1.3; core.position.y = m.position.y = y + 1.1 + Math.sin(U.uTime.value * 1.8 + x) * 0.1; if (m.position.distanceTo(this.g.body.p.clone().setY(this.g.body.p.y + 1)) < 1.15) { got = true; m.visible = core.visible = false; this.g.collectShard(id, SHARDS[id], m.position); } }); }
  mote(x, y, z) { const m = this.w.mesh(new T.IcosahedronGeometry(0.09, 2), glowMat(this.w.th.accent, 2.4), x, y + 1, z); let t = 0; this.w.onTick((dt) => { t -= dt; m.visible = t <= 0; m.position.y = y + 1 + Math.sin(U.uTime.value * 2.2 + z) * 0.12; if (t <= 0 && this.g.energy < 0.98 && Math.hypot(m.position.x - this.g.body.p.x, m.position.z - this.g.body.p.z) < 0.95 && Math.abs(this.g.body.p.y - y) < 1.6) { t = 25; this.g.gainEnergy(0.3, m.position); } }); }
  murmurs(x, y, z, r, n = 9) { const geo = assets.kit.murmur.glow, mat = hologramMaterial(this.w.th.accent, { a: 1 }), im = new T.InstancedMesh(geo, mat, n), d = new T.Object3D(), c = new T.Vector3(x, y, z), P = Array.from({ length: n }, (_, i) => ({ a: (i / n) * 6.28, r: r * (0.5 + Math.random() * 0.5), h: Math.random() * 2, s: 0.35 + Math.random() * 0.3, f: 0 })); im.frustumCulled = false; this.w.root.add(im); const o = { scare: 0, c }; this.w.onTick((dt) => { o.scare = damp(o.scare, 0, 0.7, dt); const t = U.uTime.value; P.forEach((q, i) => { q.a += dt * q.s * (1 + o.scare * 5); const rr = q.r * (1 + o.scare * 0.8), b = Math.sin(t * 3 + i * 2); d.position.set(c.x + Math.cos(q.a) * rr, c.y + q.h + Math.sin(t * 0.8 + i) * 0.4 + o.scare, c.z + Math.sin(q.a) * rr); d.rotation.set(Math.sin(t + i) * 0.15, -q.a, b * 0.35); d.scale.set(1.1, 1 + b * 0.6, 1.1); d.updateMatrix(); im.setMatrixAt(i, d.matrix); }); im.instanceMatrix.needsUpdate = true; }); return o; }
  statue(x, z, y = 0, s = 1, face = [0, 0]) { this.w.place('statue', x, y, z, Math.atan2(face[0] - x, face[1] - z), s); this.w.solidCyl(x, z, 0.8 * s, 3, y); }
  /** The chamber heart. Charging it ends the chapter. */
  heart(x, z, y = 0) {
    const w = this.w, th = w.th; w.place('heart', x, y, z); w.solidCyl(x, z, 1.75, 1.2, y); w.solidCyl(x, z, 0.8, 3, y).thin = true; const hub = new T.Group(); hub.position.set(x, y + 3, z); w.root.add(hub); const rings = [1.5, 1.2, 0.9].map((r, i) => { const g = w.prop('ring', 0, 0, 0, 0, r, th.accent); hub.add(g); g.rotation.set(i, i * 0.7, 0); return g; }), orb = new T.Mesh(new T.IcosahedronGeometry(0.42, 4), glowMat(th.accent, 0.35)); hub.add(orb); const beam = w.shaft(x, z, 26, 0.6, 0.9, 0.0001, th.accent); beam.position.y = y + 13 + 3; const light = w.light(x, y + 3, z, th.accent, 6, 20); let on = 0; const h = { p: new T.Vector3(x, y, z), lit: false, value: 0 };
    w.onTick((dt) => { on = damp(on, h.lit ? 1 : this.g.holdItem === h.item ? this.g.holdT * 0.5 : 0, h.lit ? 1.1 : 5, dt); h.value = on; rings.forEach((r, i) => { r.rotation.x += dt * (0.12 + on * 1.5) * (i % 2 ? 1 : -1); r.rotation.y += dt * (0.08 + on * 1.1); r.userData.glow.color.set(th.accent).multiplyScalar(0.4 + on * 2.2); }); orb.material.color.set(th.accent).multiplyScalar(0.35 + on * 3.2); orb.scale.setScalar(0.7 + on * 0.75 + Math.sin(U.uTime.value * 3) * 0.04); light.intensity = 6 + on * 60; beam.material.uniforms.k.value = on * 1.1; });
    h.item = w.item({ p: new T.Vector3(x, y + 1.4, z), r: 3.3, label: 'Hold to wake the chamber', holdTime: 2.4, on: false, act: () => { h.lit = true; h.item.on = false; this.finale(h); } }); return h;
  }
  async finale(h, line = 'end' + (this.index + 1)) {
    this.over = true; const g = this.g, p = h.p; g.cinematic(true); g.audio.play('chapter'); g.haptics.play('success'); g.echo(p.clone().setY(p.y + 3), 1.6); this.life = 1; g.world.burst(p.clone().setY(p.y + 3), null, 160, 7);
    const d = new T.Vector3().subVectors(g.body.p, p).setY(0).normalize(), s = new T.Vector3(-d.z, 0, d.x), up = (v, y) => v.clone().setY(p.y + y); g.body.yaw = Math.atan2(-d.x, -d.z);
    const cam = g.camera.play([{ from: up(p.clone().addScaledVector(d, 6).addScaledVector(s, 2.6), 1.1), to: up(p.clone().addScaledVector(d, 6.6).addScaledVector(s, 0.6), 2.2), look: up(p, 2.6), lookTo: up(p, 3.4), t: 5.5, fov: 48 }, { from: up(g.body.p.clone().addScaledVector(d, -1.6).addScaledVector(s, 0.9), 1.5), to: up(g.body.p.clone().addScaledVector(d, -1.9).addScaledVector(s, 0.5), 1.7), look: up(g.body.p, 1.55), t: 5.5, fov: 36 }]); const talk = this.say(line); await Promise.all([cam, talk]); g.chapterDone(this.index);
  }
  onPulse() {} onClap() {} update(dt) { U.uLife.value = damp(U.uLife.value, this.life, 0.9, dt); }
  /** Falling, or running out of energy, returns you here. */
  respawn() { const s = this.g.safe; return s ? [s.x, s.z, s.yaw, s.y] : this.steps[this.i].spawn; }
}
export { CHAPTERS, smooth, materials };
