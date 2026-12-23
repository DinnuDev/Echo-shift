import { block } from '../utils/shapes.js';
import * as T from 'three';
import { Puzzle } from './PuzzleManager.js';
import { arcRing } from './GravityPuzzle.js';
import { glowMat, hologramMaterial } from '../world/Materials.js';
import { clamp, damp } from '../utils/util.js';

export const GLYPH = [6, 3, 0, 4, 2, 5, 8]; // node numbers on a 3x3 grid, read left to right, top to bottom
export const samePath = (a, b) => a.length === b.length && (a.every((v, i) => v === b[i]) || a.every((v, i) => v === b[b.length - 1 - i]));
/** Adds a node to a drawn path, filling in a node that the stroke passed straight over. */
export function addNode(path, n) { if (path.includes(n)) return path; const l = path.at(-1); if (l !== undefined) { const mx = ((l % 3) + (n % 3)) / 2, my = (Math.floor(l / 3) + Math.floor(n / 3)) / 2; if (Number.isInteger(mx) && Number.isInteger(my)) { const m = my * 3 + mx; if (m !== l && m !== n && !path.includes(m)) path.push(m); } } path.push(n); return path; }
export function drawGlyph(g, size, path, { dots = '#ffffff55', line = '#fff', w = 0.05 } = {}) { const c = (n) => [size * (0.2 + 0.3 * (n % 3)), size * (0.2 + 0.3 * Math.floor(n / 3))]; g.clearRect(0, 0, size, size); g.fillStyle = dots; for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(...c(i), size * 0.03, 0, 7); g.fill(); } g.strokeStyle = line; g.lineWidth = size * w; g.lineCap = g.lineJoin = 'round'; g.beginPath(); path.forEach((n, i) => (i ? g.lineTo(...c(n)) : g.moveTo(...c(n)))); g.stroke(); if (path.length) { g.beginPath(); g.fillStyle = line; g.arc(...c(path[0]), size * 0.06, 0, 7); g.fill(); } }

/** The Obelisk hides a word too small to read. Pinch, or scroll, to look closer. */
export class InspectPuzzle extends Puzzle {
  constructor(g, o) { super(g, { uses: ['zoom'], title: 'The Small Word', ...o }); this.z = 1; const cv = document.createElement('canvas'); cv.width = cv.height = 256; drawGlyph(cv.getContext('2d'), 256, GLYPH); const t = new T.CanvasTexture(cv); this.word = this.add(new T.PlaneGeometry(0.16, 0.16), new T.MeshBasicMaterial({ map: t, transparent: true, color: new T.Color(this.w.th.accent).multiplyScalar(2.2) }), 0, 1.75, 0.345); this.held = 0; }
  focus() { return { pos: this.local(0, 1.75, 0.3 + 2.9 / this.z), look: this.local(0, 1.75, 0.3), fov: 42 }; }
  enter() { this.z = 1; }
  update(dt, f) { this.z = clamp(this.z * f.zoom * (1 + f.twistRate * 0 + (this.g.input.keyVector().y * 0.9) * dt), 1, 6); this.g.camera.setFocus(this.focus()); this.word.material.opacity = clamp((this.z - 2) / 2); const near = this.z > 4.2; this.held += near ? dt : 0; this.progress = clamp((this.z - 1) / 3.2) * 0.7 + clamp(this.held / 1.2) * 0.3; if (this.held > 1.2) { this.g.learnGlyph(); this.g.puzzles.solve(this); } }
}
/** The Written Door: draw the word on the lattice, with a finger, a mouse, or the keys 1 to 9. */
export class TracePuzzle extends Puzzle {
  constructor(g, o) { super(g, { uses: ['trace'], title: 'The Written Door', ...o }); this.path = []; }
  focus() { return { pos: this.local(0, 1.9, 5), look: this.local(0, 1.7, 0), fov: 46 }; }
  enter() { this.path = []; }
  node(n) { const l = this.path.length; addNode(this.path, n); if (this.path.length > l) { this.g.audio.tone(260 + this.path.length * 55, 0.25, { gain: 0.12 }); this.g.haptics.play('tick'); } this.progress = this.path.length / GLYPH.length; if (this.path.length >= GLYPH.length) this.check(); }
  check() { if (this.solved || !this.path.length) return; if (samePath(this.path, GLYPH)) this.g.puzzles.solve(this); else { this.g.audio.play('wrong'); this.g.haptics.play('wrong'); this.g.ui.traceWrong(); this.path = []; this.progress = 0; } }
}
/** The Scattered Sign: fragments that only make sense from one direction. */
export class HologramPuzzle extends Puzzle {
  constructor(g, o) { super(g, { uses: ['orbit', 'tilt', 'twist'], y: 2.35, title: 'The Scattered Sign', ...o }); this.hub = new T.Group(); this.hub.position.y = this.y; this.group.add(this.hub); this.spin = new T.Group(); this.hub.add(this.spin); const mat = (this.mat = hologramMaterial(this.w.th.accent, { a: 1 })), seg = (a0, a1, r, z) => { const m = this.add(new T.TorusGeometry(r, 0.05, 10, 24, a1 - a0), mat, 0, 0, z, this.spin); m.rotation.z = a0; }, bar = (x, y, w, h, z) => this.add(block(w, h, 0.09), mat, x, y, z, this.spin);
    seg(0.2, 1.9, 1.05, 0.8); seg(2.2, 3.9, 1.05, -0.7); seg(4.2, 6.1, 1.05, 0.15); seg(0.6, 2.5, 0.66, -0.95); seg(3.1, 5.6, 0.66, 0.6); bar(0, 0.28, 0.1, 0.5, 0.95); bar(0, -0.3, 0.1, 0.46, -0.4); bar(-0.28, 0, 0.44, 0.1, 0.3); bar(0.3, 0, 0.44, 0.1, -0.85); // depth offsets do the scattering
    this.q = new T.Quaternion().setFromEuler(new T.Euler(0.75, -1.15, 0.5)); this.spin.quaternion.copy(this.q); this.arc = arcRing(1.3, 0.02, this.w.th.accent); this.arc.position.z = -0.2; this.hub.add(this.arc); this.held = 0; }
  focus() { return { pos: this.local(0, this.y + 0.02, 5), look: this.local(0, this.y, 0), fov: 44 }; }
  turn(x, y, z) { this.q.premultiply(new T.Quaternion().setFromEuler(new T.Euler(x, y, z))).normalize(); }
  get error() { return 2 * Math.acos(clamp(Math.abs(this.q.w))); }
  update(dt, f) { this.turn(-f.tilt.y * 1.1 * dt, f.tilt.x * 1.1 * dt, -f.twistDelta); const e = this.error, ok = e < 0.19 * this.tol, still = Math.hypot(f.tilt.x, f.tilt.y) < 0.1 && Math.abs(f.twistDelta) < 0.01; if (e < 0.32 && still) this.q.slerp(new T.Quaternion(), 1 - Math.exp(-3 * dt)); this.held = clamp(this.held + (ok ? dt : -dt * 2), 0, 0.8); this.arc.userData.set(this.held / 0.8); this.progress = clamp(1 - e / 2.4) * 0.8 + (this.held / 0.8) * 0.2; if (ok) this.g.haptics.play('charge'); if (this.held >= 0.8) this.g.puzzles.solve(this); }
  idle(dt) { if (this.solved) this.q.slerp(new T.Quaternion(), 0.1); this.spin.quaternion.copy(this.q); if (this.g.puzzles.active !== this && !this.solved) this.turn(0, dt * 0.12, 0); }
  settle() { super.settle(); this.q.identity(); this.arc.userData.set(1); }
}
/** The Watching Eye wants light. Steer the Core's beam onto it, or, if you like, shine a real torch at your camera. */
export class LightPuzzle extends Puzzle {
  constructor(g, o) { super(g, { uses: ['tilt', 'orbit', 'camera'], need: 3.2, title: 'The Watching Eye', ...o }); const c = this.w.th.accent; this.p = { x: -1.3, y: -0.4 }; this.iris = this.add(new T.IcosahedronGeometry(0.17, 3), glowMat(c, 0.8), 0, 2, 0.08); this.spot = this.add(new T.CircleGeometry(0.34, 40), new T.MeshBasicMaterial({ color: new T.Color('#fff1cf').multiplyScalar(1.6), transparent: true, opacity: 0.4, blending: T.AdditiveBlending, depthWrite: false }), 0, 2, 0.4); this.spot.visible = false; this.arc = arcRing(0.76, 0.03, c); this.arc.position.set(0, 2, 0.12); this.group.add(this.arc); this.ray = this.w.beam('#fff1cf', 0.025); this.ray.material.opacity = 0.16; }
  focus() { return { pos: this.local(0.5, 2.2, 5), look: this.local(0, 1.9, 0), fov: 44 }; }
  enter() { this.spot.visible = true; } exit() { this.spot.visible = this.ray.visible = false; }
  update(dt, f) { const cam = this.g.sensors.cam.spot, torch = cam && cam.contrast > 0.38 && cam.max > 0.8; if (torch) { this.p.x = damp(this.p.x, cam.x * 1.4, 7, dt); this.p.y = damp(this.p.y, cam.y * 1.1, 7, dt); } else { this.p.x = clamp(this.p.x + f.tilt.x * 1.5 * dt, -1.7, 1.7); this.p.y = clamp(this.p.y + f.tilt.y * 1.5 * dt, -1.1, 1.3); }
    const ix = Math.sin(this.t * 0.45) * 0.42, iy = Math.sin(this.t * 0.62) * 0.2; this.ix = ix; this.iy = iy; this.iris.position.set(ix * 0.6, 2 + iy * 0.6, 0.1); this.spot.position.set(this.p.x, 2 + this.p.y, 0.42); const on = Math.hypot(this.p.x - ix * 0.6, this.p.y - iy * 0.6) < 0.36 * this.tol; this.progress = clamp(this.progress + (on ? dt / this.need : -dt * 0.08)); this.arc.userData.set(this.progress); this.iris.scale.setScalar(1 + this.progress * 0.9); this.iris.material.color.set(this.w.th.accent).multiplyScalar(on ? 3.4 : 0.9); if (on) this.g.haptics.play('charge'); this.ray.userData.set(this.g.aura.core.position, this.spot.getWorldPosition(new T.Vector3()), 1); if (this.progress >= 1) this.g.puzzles.solve(this); }
  drag(dx, dy) { this.p.x = clamp(this.p.x + dx * 0.006, -1.7, 1.7); this.p.y = clamp(this.p.y - dy * 0.006, -1.1, 1.3); }
  settle() { super.settle(); this.arc.userData.set(1); this.iris.material.color.set(this.w.th.accent).multiplyScalar(3); this.iris.scale.setScalar(1.8); }
}
