import * as T from 'three';
import { THEME } from './ch1.js';
import { U, glowMat } from '../Materials.js';
/** The scene behind the main menu: AURA on a terrace, facing the Engine's rings across the void. */
export class MenuScene {
  constructor(game) { this.g = game; }
  build() {
    const w = this.g.world; w.theme({ ...THEME, fog: ['#7fb0b0', 0.0058], sky: ['#17708c', '#f2bd8c', '#4f8f8c'], key: ['#ffd29a', 3.6, [-0.5, 0.6, 0.6]] }); this.g.audio.score('menu'); w.floorMesh(0, 0.01, 0, 6); w.place('island', 0, -0.05, 0, 0, [6.2, 4, 6.2]); w.floorCircle(0, 0, 6); for (const s of [-1, 1]) { w.place('statue', s * 4.6, 0, -1.6, Math.atan2(-s * 4.6, -14), 1.15); w.place('column', s * 4.3, 0, 2.6, 0, [1, 0.5 + (s > 0 ? 0.25 : 0), 1]); } w.rubble(0, 0, 5.2, 10); w.garden({ x: 0, z: 0, r: 6, inner: 0.62, doors: [-Math.PI / 2, Math.PI / 2] }); w.horizon(-30, -110); for (const [x, z, s] of [[-13, -20, 1], [15, -24, 1.3], [-22, -44, 1.8]]) w.place('isle', x, -5, z, z, s);
    this.rings = [9, 11.5, 14.5].map((r, i) => { const q = w.prop('ring', 0, 6, -34, 0, r, '#7fe0d0'); q.rotation.set(0.5 * i, 0.4 + 0.5 * i, 0); return q; }); w.mesh(new T.IcosahedronGeometry(3.1, 5), glowMat('#ffd9a8', 2.2), 0, 6, -34); w.shaft(0, -34, 120, 2, 3, 0.5, '#ffd9a8').position.y = 40; for (let i = 0; i < 18; i++) { const a = -2.7 + i * 0.135, r = 60 + (i % 4) * 15; w.place('spire', Math.cos(a) * r, -26 - (i % 3) * 6, Math.sin(a) * r, i, 1.1 + (i % 3) * 0.5); } for (let i = 0; i < 26; i++) w.place('rock' + (i % 3), Math.sin(i * 5) * 24, -4 + (i % 8) * 2.6, -14 - (i % 9) * 4, i, 0.7 + (i % 4) * 0.8);
    w.dust(0, -3, -12, 40, 18, 40, 320, 0.06, '#ffd9a8'); w.light(0, 5, -8, '#ffd0a0', 60, 26); w.light(-3, 2.5, 3, '#7fe0d0', 10, 10); w.flush(); const b = this.g.body; b.teleport(-0.2, 0.01, -1.2, Math.PI); this.g.aura.tint('#7fe0d0'); this.g.aura.core.visible = true; this.t = 0;
  }
  update(dt) { this.t += dt; const g = this.g, c = g.cam3, t = this.t, tall = c.aspect < 0.9, k = g.s.reducedMotion ? 0 : 1; this.rings.forEach((r, i) => { r.rotation.x += dt * 0.05 * (i % 2 ? 1 : -1); r.rotation.y += dt * 0.035; }); const x = tall ? 0.1 : -1.9; c.position.set(x + Math.sin(t * 0.12) * 0.5 * k, 1.75 + Math.sin(t * 0.17) * 0.16 * k, tall ? 5.2 : 3.6); c.lookAt(x * 0.55, tall ? 2.6 : 2.15, -10); const fov = tall ? 58 : 46; if (c.fov !== fov) { c.fov = fov; c.updateProjectionMatrix(); } g.aura.core.position.set(0.42, 1.52 + Math.sin(U.uTime.value * 1.5) * 0.05, -1.1); g.aura.coreGoal = null; }
}
