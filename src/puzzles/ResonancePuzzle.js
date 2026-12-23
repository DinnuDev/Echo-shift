import { block } from '../utils/shapes.js';
import * as T from 'three';
import { Puzzle } from './PuzzleManager.js';
import { arcRing } from './GravityPuzzle.js';
import { glowMat } from '../world/Materials.js';
import { matchRhythm, semitoneGap } from '../sensors/signal.js';
import { clamp, damp } from '../utils/util.js';

/** The Lung: louder lifts the light, softer lowers it. Keep it level with the drifting ring. */
export class LungPuzzle extends Puzzle {
  constructor(g, o) { super(g, { uses: ['level'], need: 4.5, title: 'The Lung', ...o }); const c = this.w.th.accent; this.h = 0; this.light = this.add(new T.IcosahedronGeometry(0.2, 3), glowMat('#fff', 2.2), 0, 1, 0); this.halo = this.add(new T.TorusGeometry(0.34, 0.012, 8, 40).rotateX(Math.PI / 2), glowMat(c, 1.6), 0, 1, 0); this.band = new T.Group(); this.group.add(this.band); for (const y of [-1, 1]) this.add(new T.TorusGeometry(0.62, 0.02, 8, 56).rotateX(Math.PI / 2), glowMat('#ffe9c4', 1.8), 0, y * 0.33, 0, this.band); this.arc = arcRing(1.55, 0.03, c); this.arc.position.set(0, 2.5, 0); this.group.add(this.arc); }
  focus() { return { pos: this.local(0.5, 2.7, 5.4), look: this.local(0, 2.35, 0), fov: 46 }; }
  enter() { if (this.g.fusion.sound.live === false) this.g.fusion.manual.on = true; }
  idle(dt) { if (this.g.puzzles.active !== this && !this.solved) { this.h = damp(this.h, 0, 2, dt); this.light.position.y = this.halo.position.y = 1 + this.h * 2.8 + Math.sin(this.t) * 0.04; } }
  update(dt, f) { const goal = 0.5 + Math.sin(this.t * 0.55) * 0.24 + Math.sin(this.t * 0.21) * 0.1; this.goal = goal; this.h = damp(this.h, f.sound.level, 7, dt); this.band.position.y = 1 + goal * 2.8; this.light.position.y = this.halo.position.y = 1 + this.h * 2.8; const ok = Math.abs(this.h - goal) < 0.12 * this.tol; this.progress = clamp(this.progress + (ok ? dt / this.need : -dt * 0.05)); this.light.scale.setScalar(ok ? 1.4 : 1); this.band.children.forEach((b) => b.material.color.set(ok ? this.w.th.accent : '#ffe9c4').multiplyScalar(ok ? 3 : 1.3)); this.arc.userData.set(this.progress); if (ok) this.g.haptics.play('charge'); this.g.audio.setDrone(150 + this.h * 170, f.sound.live && !f.manual.on ? 0 : this.h); if (this.progress >= 1) this.g.puzzles.solve(this); }
  settle() { super.settle(); this.light.position.y = this.halo.position.y = 3; this.arc.userData.set(1); }
}
/** The Forks: match each fork's pitch. Octaves don't matter, so any voice can do it. The two waves show how close you are. */
export class ForkPuzzle extends Puzzle {
  constructor(g, o) { super(g, { uses: ['pitch'], targets: [196, 262, 330], title: 'The Three Forks', ...o }); this.i = 0; this.held = 0; const c = this.w.th.accent, line = (col) => { const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(new Float32Array(160 * 3), 3)); const l = new T.Line(geo, new T.LineBasicMaterial({ color: new T.Color(col).multiplyScalar(2.4) })); l.frustumCulled = false; l.position.set(0, 4.4, 0.4); l.visible = false; this.group.add(l); return l; }; this.want = line('#ffe9c4'); this.have = line(c); this.halos = this.targets.map((_, i) => { const a = arcRing(0.62, 0.03, c); a.position.set((i - 1) * 2, 2.6, 0.1); this.group.add(a); return a; }); }
  focus() { return { pos: this.local(0, 3.2, 7.2), look: this.local(0, 2.9, 0), fov: 48 }; }
  enter() { this.want.visible = this.have.visible = true; if (!this.g.fusion.sound.live) { this.g.fusion.manual.on = true; this.g.fusion.manual.level = 0.6; } this.ref(); }
  exit() { this.want.visible = this.have.visible = false; }
  ref() { const hz = this.targets[this.i]; if (hz) { this.g.sensors.mic.ignore(1.5); this.g.audio.tone(hz, 1.3, { type: 'triangle', gain: 0.22, pos: this.pos }); this.g.audio.tone(hz * 2, 1, { gain: 0.05, pos: this.pos }); } }
  wave(l, cycles, amp, k) { const p = l.geometry.attributes.position; for (let i = 0; i < 160; i++) { const x = i / 159; p.setXYZ(i, (x - 0.5) * 5.4, Math.sin(x * Math.PI * 2 * cycles + this.t * k) * amp * Math.sin(x * Math.PI), 0); } p.needsUpdate = true; }
  update(dt, f) { const tgt = this.targets[this.i], hz = f.sound.hz, on = hz > 0 && f.sound.level > 0.06, gap = on ? semitoneGap(hz, tgt) : 9; this.gap = gap; const cyc = (h) => h / 42; this.wave(this.want, cyc(tgt), 0.42, 0); this.wave(this.have, on ? cyc(tgt * 2 ** (gap / 12)) : 1, on ? 0.18 + 0.3 * f.sound.level : 0.02, on ? gap * 1.4 : 0.5); const ok = Math.abs(gap) < 0.6 * this.tol; this.held = clamp(this.held + (ok ? dt : -dt * 1.5), 0, 1.2); this.halos.forEach((h, i) => h.userData.set(i < this.i ? 1 : i === this.i ? this.held / 1.2 : 0)); if (ok) this.g.haptics.play('charge'); this.g.audio.setDrone(hz, f.manual.on ? 0.7 : 0); this.g.ui.tune(gap, on);
    if (this.held >= 1.2) { this.i++; this.held = 0; this.g.audio.play('collect', this.pos); this.g.haptics.play('activate'); if (this.i < this.targets.length) this.ref(); } this.progress = (this.i + this.held / 1.2) / this.targets.length; if (this.i >= this.targets.length) this.g.puzzles.solve(this); }
  settle() { super.settle(); this.i = this.targets.length; this.halos.forEach((h) => h.userData.set(1)); }
}
/** The Heartbeat: watch and hear a pattern, then give it back. Your tempo is your own; only the spacing counts. */
export const RHYTHMS = [[0.6, 0.6, 0.6], [0.6, 0.3, 0.3, 0.6], [0.3, 0.3, 0.6, 0.3, 0.6]];
export class RhythmPuzzle extends Puzzle {
  constructor(g, o) { super(g, { uses: ['beat'], rounds: RHYTHMS, title: 'The Heartbeat', ...o }); this.round = 0; this.flash = 0; const c = this.w.th.accent; this.skin = this.add(new T.CylinderGeometry(0.6, 0.6, 0.02, 48), glowMat(c, 0.5), 0, 0.9, 0); this.dots = Array.from({ length: 6 }, (_, i) => this.add(new T.OctahedronGeometry(0.09), glowMat('#ffe9c4', 0.6), 0, 2.3, 0)); this.waves = [0, 1, 2].map(() => { const m = this.add(new T.TorusGeometry(1, 0.012, 6, 64).rotateX(Math.PI / 2), glowMat(c, 2, { transparent: true }), 0, 0.95, 0); m.visible = false; return { m, t: 9 }; }); }
  focus() { return { pos: this.local(0, 2.6, 3.9), look: this.local(0, 1.5, 0), fov: 46 }; }
  enter() { this.listen(); }
  listen() { this.mode = 'show'; this.clock = -0.7; this.k = 0; this.times = []; const n = this.rounds[this.round].length + 1; this.dots.forEach((d, i) => { d.visible = i < n; }); let x = 0; const g = this.rounds[this.round], tot = g.reduce((a, b) => a + b, 0); for (let i = 0; i < n; i++) { this.dots[i].position.x = (x / tot - 0.5) * 2; x += g[i] ?? 0; } this.g.ui.beatText('Listen'); }
  beat(mine) { this.flash = 1; const w = this.waves.find((v) => v.t > 1) ?? this.waves[0]; w.t = 0; this.g.audio.tone(mine ? 150 : 98, 0.4, { gain: 0.4, to: mine ? 90 : 50, wet: 0.3 }); this.g.audio.noise(0.05, { f: 900, gain: 0.15 }); this.g.haptics.play('tick'); if (!mine) this.g.sensors.mic.ignore(0.35); }
  update(dt, f) {
    const gaps = this.rounds[this.round]; this.clock += dt; if (this.mode === 'show') { let at = 0; for (let i = 0; i < this.k; i++) at += gaps[i]; if (this.clock >= at) { this.beat(false); this.lit = this.k; this.k++; if (this.k > gaps.length) { this.mode = 'gap'; this.clock = 0; } } } else if (this.mode === 'gap') { if (this.clock > 0.55) { this.mode = 'play'; this.clock = 0; this.g.ui.beatText('Your turn'); this.lit = -1; } }
    else if (this.mode === 'play') { if (f.events.clap || f.events.pulse) { this.times.push(this.clock); this.beat(true); this.lit = this.times.length - 1; } const last = this.times.at(-1), full = this.times.length === gaps.length + 1; if (full && this.clock - last > 0.28 || (this.times.length && this.clock - last > 1.9)) { if (matchRhythm(this.times, gaps, 0.3 * this.tol).ok) { this.round++; this.g.audio.play('collect'); this.g.haptics.play('activate'); if (this.round >= this.rounds.length) { this.progress = 1; this.g.puzzles.solve(this); return; } } else { this.g.audio.play('wrong'); this.g.haptics.play('wrong'); this.g.ui.beatText('Not quite. Listen again'); } this.listen(); } }
    this.progress = this.round / this.rounds.length; this.dots.forEach((d, i) => { const on = this.mode === 'play' ? i <= this.lit : i === this.lit && this.flash > 0.1; d.material.color.set(on ? this.w.th.accent : '#ffe9c4').multiplyScalar(on ? 3.4 : 0.5); d.scale.setScalar(damp(d.scale.x, on ? 1.5 : 1, 14, dt)); });
  }
  idle(dt) { this.flash = damp(this.flash, 0, 6, dt); this.skin.material.color.set(this.w.th.accent).multiplyScalar((this.solved ? 0.6 : 0.3) + this.flash * 1.6); for (const w of this.waves) { w.t += dt * 1.6; w.m.visible = w.t < 1; w.m.scale.setScalar(0.5 + w.t * 1.6); w.m.material.opacity = 1 - w.t; } }
  settle() { super.settle(); this.round = this.rounds.length; this.dots.forEach((d) => (d.visible = false)); }
  exit() { this.g.ui.beatText(''); }
}
/** Four Voices: repeat a growing melody. Each voice has its own tone, place, number and shape. */
export class SequencePuzzle extends Puzzle {
  constructor(g, o) { super(g, { uses: ['tones'], song: [0, 2, 1, 3, 2], lengths: [3, 4, 5], tones: [220, 277, 330, 415], title: 'Four Voices', ...o }); this.round = 0; const c = this.w.th.accent, geos = [new T.TetrahedronGeometry(0.34), block(0.42, 0.42, 0.42), new T.OctahedronGeometry(0.34), new T.TorusGeometry(0.26, 0.09, 10, 32)]; this.pads = geos.map((geo, i) => { const m = this.add(geo, glowMat(c, 0.7), (i - 1.5) * 1.35, 2.2 + (i % 3 ? 0.35 : 0), 0.0); m.userData.f = 0; return m; }); this.spots = arcRing(3.2, 0.03, c); this.spots.position.set(0, 2.3, -0.5); this.group.add(this.spots); }
  focus() { return { pos: this.local(0, 2.7, 6.6), look: this.local(0, 2.2, 0), fov: 46 }; }
  enter() { this.show(); }
  show() { this.mode = 'show'; this.clock = -0.8; this.k = 0; this.g.ui.beatText('Listen'); }
  sing(i) { this.pads[i].userData.f = 1; this.g.audio.tone(this.tones[i], 0.7, { type: 'triangle', gain: 0.25, pos: this.pads[i].getWorldPosition(new T.Vector3()) }); this.g.haptics.play('tick'); this.g.ui.toneFlash(i); }
  press(i) { if (this.mode !== 'play' || this.solved) return; this.sing(i); if (i === this.song[this.k]) { if (++this.k >= this.lengths[this.round]) { this.round++; if (this.round >= this.lengths.length) { this.g.puzzles.solve(this); return; } this.g.audio.play('collect'); this.show(); this.clock = -1.3; } } else { this.g.audio.play('wrong'); this.g.haptics.play('wrong'); this.show(); this.clock = -1.2; this.g.ui.beatText('Not that voice. Listen again'); } }
  update(dt) { this.clock += dt; if (this.mode === 'show' && this.clock >= this.k * 0.62) { if (this.k < this.lengths[this.round]) this.sing(this.song[this.k++]); else { this.mode = 'play'; this.k = 0; this.g.ui.beatText('Your turn'); } } this.progress = (this.round + (this.mode === 'play' ? this.k / this.lengths[this.round] : 0)) / this.lengths.length; this.spots.userData.set(this.progress); }
  tap(ray) { const h = ray.intersectObjects(this.pads)[0]; if (h) this.press(this.pads.indexOf(h.object)); }
  idle(dt) { this.pads.forEach((p, i) => { p.userData.f = damp(p.userData.f, 0, 5, dt); p.rotation.y += dt * (0.5 + p.userData.f * 5); p.rotation.x = Math.sin(this.t + i) * 0.3; p.scale.setScalar(1 + p.userData.f * 0.45); p.material.color.set(this.w.th.accent).multiplyScalar((this.solved ? 1.8 : 0.55) + p.userData.f * 3); }); }
  settle() { super.settle(); this.spots.userData.set(1); }
  exit() { this.g.ui.beatText(''); }
}
/** Synchrony: strike as the runner crosses the gate. Clap, tap, press or shake: all count the same. */
export class SyncPuzzle extends Puzzle {
  constructor(g, o) { super(g, { uses: ['beat'], hits: 9, y: 3.4, R: 1.8, title: 'Synchrony', ...o }); this.a = 0; this.n = 0; this.hub = new T.Group(); this.hub.position.y = this.y; this.group.add(this.hub); const c = this.w.th.accent; const veil = this.add(new T.CircleGeometry(this.R * 1.45, 64), new T.MeshBasicMaterial({ color: '#0b0708', transparent: true, opacity: 0.9 }), 0, 0, -0.25, this.hub); veil.renderOrder = -1; this.add(new T.TorusGeometry(this.R, 0.035, 10, 90), glowMat(c, 0.6), 0, 0, 0, this.hub); this.gates = [0, 1, 2].map((i) => { const a = Math.PI / 2 - (i * Math.PI * 2) / 3, m = this.add(block(0.1, 0.62, 0.1), glowMat('#ffe9c4', 2), Math.cos(a) * this.R, Math.sin(a) * this.R, 0, this.hub); m.rotation.z = a - Math.PI / 2; m.userData = { a, f: 0 }; return m; }); this.run = this.add(new T.IcosahedronGeometry(0.16, 3), glowMat('#fff', 2.6), 0, 0, 0, this.hub); this.arc = arcRing(this.R * 0.7, 0.04, c); this.hub.add(this.arc); this.judged = -1; }
  focus() { return { pos: this.local(0, this.y - 0.4, 7.6), look: this.local(0, this.y - 0.1, 0), fov: 46 }; }
  enter() { this.a = -1; this.judged = -1; }
  get speed() { return (1.35 + this.n * 0.11) * (this.g.s.assist ? 0.65 : 1); }
  update(dt, f) { this.a += this.speed * dt; const seg = (Math.PI * 2) / 3, near = Math.round(this.a / seg), off = (this.a - near * seg) / this.speed, win = 0.17 * this.tol; this.off = off; this.near = near; if ((f.events.clap || f.events.pulse) && near >= 0 && this.judged !== near) { if (Math.abs(off) < win) { this.judged = near; this.n++; const g = this.gates[((near % 3) + 3) % 3]; g.userData.f = 1; this.g.audio.tone([220, 262, 330, 392, 440, 523, 587, 659, 784][this.n - 1] ?? 784, 0.9, { type: 'triangle', gain: 0.25 }); this.g.haptics.play('activate'); this.g.camera.shake = 0.5; } else this.miss(); } if (near >= 1 && off > win && this.judged < near) { this.judged = near; if (this.n > 0) this.miss(); }
    const ra = Math.PI / 2 - this.a; this.run.position.set(Math.cos(ra) * this.R, Math.sin(ra) * this.R, 0); this.progress = this.n / this.hits; this.arc.userData.set(this.progress); if (this.n >= this.hits) this.g.puzzles.solve(this); }
  miss() { this.n = Math.max(0, this.n - 1); this.g.audio.play('wrong'); this.g.haptics.play('wrong'); }
  idle(dt) { for (const g of this.gates) { g.userData.f = damp(g.userData.f, 0, 4, dt); g.scale.setScalar(1 + g.userData.f); g.material.color.set(g.userData.f > 0.1 ? this.w.th.accent : '#ffe9c4').multiplyScalar(1.6 + g.userData.f * 3); } }
  exit() { this.g.ui.beatText(''); }
}
