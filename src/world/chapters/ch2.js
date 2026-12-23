import * as T from 'three';
import { Chapter } from '../ChapterManager.js';
import { assets } from '../../utils/assets.js';
import { materials, glowMat } from '../Materials.js';
import { LungPuzzle, ForkPuzzle, RhythmPuzzle } from '../../puzzles/ResonancePuzzle.js';
import { damp } from '../../utils/util.js';
const N = -Math.PI / 2, S = Math.PI / 2;
export const THEME = { accent: '#c8f06a', stone: '#7b7c72', metal: '#f0d2a0', floor: '#7a7a70', leaf: '#3f8f3a', moss: '#34602c', hemi: ['#b4d0a8', '#33342a', 0.62], key: ['#ffe2a0', 3.0, [0.5, 0.75, 0.4]], fog: ['#6d9080', 0.0118], sky: ['#1d5a5c', '#d6cf90', '#34604e'], planet: [0.26, '#f0f2cc'], envI: 0.45 };
/** The Silent Chamber: a floor that exists only when you make a sound, and three instruments that want an answer. */
export default class SilentChamber extends Chapter {
  build() {
    const w = this.w, g = this.g; this.listens = true; w.theme(THEME); g.audio.score('ch2'); g.hasCore = true;
    w.room({ x: 0, z: 0, r: 7, walls: ['wallB'], doors: [N] }); this.statue(-3.6, -2.8, 0, 0.9, [0, 3]); this.statue(3.6, -2.8, 0, 0.9, [0, 3]); w.light(0, 4, 0, '#ffe9c4', 20);
    w.rectMesh(0, 0, -8, 5, 2.4); w.floorRect(0, -8, 5, 2.4); w.boundRect(0, -8, 3.4, 7); w.boundRect(0, -21.5, 22, 25); w.rectMesh(0, 0, -35, 5, 2.4); w.floorRect(0, -35, 5, 2.4); w.boundRect(0, -35.5, 3.4, 7);
    w.horizon(10, -95); for (const [x, z] of [[-9, -13], [9, -19], [-9.5, -27], [9, -31]]) { w.place('column', x, -9, z, 0, [1.4, 1.5, 1.4]); w.place('isle', x * 1.9, -7, z, z, 0.55); w.light(x * 0.8, -2, z, THEME.accent, 10, 12); } w.dust(0, -4, -21, 24, 12, 28, 260, 0.05, THEME.accent);
    // the unseen path
    const path = [[0, -10.6], [-2.7, -13.4], [0.4, -16], [3.6, -18.2], [1.3, -21.4], [-2.2, -23.4], [-0.6, -27], [2.4, -29.4], [0.4, -32.4]]; this.plates = path.map(([x, z]) => { const gr = new T.Group(); gr.position.set(x, 0, z); gr.scale.setScalar(1.55); for (const [k, geo] of Object.entries(assets.kit.island)) { const m = new T.Mesh(geo, k === 'glow' ? glowMat(THEME.accent, 2) : materials()[k]); m.userData.shared = k !== 'glow'; if (k === 'glow') gr.userData.glow = m.material; gr.add(m); } const rim = new T.Mesh(new T.TorusGeometry(1, 0.012, 6, 60).rotateX(Math.PI / 2), glowMat(THEME.accent, 0.5, { transparent: true, opacity: 0.12 })); gr.add(rim); w.root.add(gr); w.floorCircle(x, z, 1.55); return { gr, x, z, t: 0, held: false, v: 0, rim }; });
    w.onTick((dt) => { for (const p of this.plates) { p.t -= dt; if (Math.hypot(g.body.p.x - p.x, g.body.p.z - p.z) < 1.6 && g.body.grounded) p.held = true; p.v = damp(p.v, p.t > 0 || p.held || g.s.assist ? 1 : 0, 5, dt); const vis = p.v > 0.04; p.gr.children.forEach((c) => { if (c !== p.rim) c.visible = vis; }); p.rim.visible = !vis; p.gr.position.y = (p.v - 1) * 0.35; p.gr.userData.glow.color.set(THEME.accent).multiplyScalar(p.v * (p.t > 0 && p.t < 1.4 ? 1 + Math.sin(p.t * 20) : 2)); } });
    // the hall of instruments
    w.room({ x: 0, z: -49, r: 13, walls: ['wallB', 'wallA', 'wallB'], doors: [S, N], columns: 8 }); w.light(0, 6, -49, '#ffe9c4', 44, 24); const face = (x, z, cx, cz) => Math.atan2(cx - x, cz - z);
    const lr = face(-6.6, -51, 0, -47), fr = face(6.8, -51, 0, -47); w.place('cage', -6.6, 0, -51, lr); w.solidCyl(-6.6, -51, 1.25, 5); w.light(-6.6, 3, -51, THEME.accent, 14, 9); const lung = this.station(LungPuzzle, { pos: [-6.6, 0, -51], ry: lr, label: 'Breathe with the Lung', promptY: 2, onSolve: () => this.instruments() }, 'hall', 3.2);
    this.forks = [-2, 0, 2].map((o) => { const x = 6.8 + Math.cos(fr) * o, z = -51 - Math.sin(fr) * o; w.place('fork', x, 0, z, fr); w.solidCyl(x, z, 0.6, 3.6); return [x, z]; }); w.light(6.8, 4, -51, '#ffd9a0', 14, 10); const forks = this.station(ForkPuzzle, { pos: [6.8, 0, -51], ry: fr, label: 'Tune the Forks', promptY: 2, onSolve: () => this.instruments() }, 'hall', 3.4); this.lung = lung; this.fork = forks;
    const d2 = w.door(0, -62, N); w.corridor(0, -62, 0, -69, 'wallB'); w.light(0, 3, -65.5, THEME.accent, 12, 9); w.room({ x: 0, z: -80, r: 11, walls: ['wallB', 'wallA'], doors: [S], columns: 6 }); w.place('drum', 0, 0, -74); w.solidCyl(0, -74, 0.85, 0.9); w.light(0, 4, -75, '#ffd9a0', 24, 14); for (const s of [-1, 1]) { w.place('drum', s * 2.6, 0, -73, 0, 0.7); w.solidCyl(s * 2.6, -73, 0.6, 0.6); } const drum = this.station(RhythmPuzzle, { pos: [0, 0, -74], label: 'Answer the Heartbeat', promptY: 1.7 }, 'drum', 2.7); const heart = this.heart(0, -83); this.heartObj = heart;
    this.shard('b1', 4.8, 0, 2.2); this.shard('b2', -9.6, 0, -44.5); this.shard('b3', 7.4, 0, -81); for (const m of [[-2.7, -13.4], [1.3, -21.4], [0, -44], [-4, -77]]) this.mote(m[0], 0, m[1]); this.flock = this.murmurs(0, 1.6, -21, 6, 14); this.murmurs(0, 5.4, -49, 6, 8); w.flush();
    this.steps = [
      { id: 'cross', objective: 'Clap to reveal the path, and cross the silence', hint: 'clap', target: [0, 1.8, -35], spawn: [0, 3, 0], enter: () => { this.say('start2'); } },
      { id: 'hall', objective: 'Restore the Lung and the three Forks', hint: 'puzzle', target: () => (!lung.solved ? [-6.6, 3, -51] : [6.8, 4, -51]), spawn: [0, -38.5, 0], enter: () => { this.say('hall2'); lung.arm(); forks.arm(); if (this.g.save.flags?.lung) lung.finishNow(); if (this.g.save.flags?.fork) forks.finishNow(); }, done: (now) => { lung.finishNow(); forks.finishNow(); d2.open(now); this.life = 0.6; if (!now) g.audio.play('door', new T.Vector3(0, 2, -62)); } },
      { id: 'drum', objective: 'Give the city its heartbeat back', hint: 'puzzle', target: [0, 2.4, -74], spawn: [0, -59, 0], enter: () => { drum.arm(); }, done: () => { drum.finishNow(); this.life = 0.8; } },
      { id: 'heart', objective: 'Wake the second resonance chamber', hint: 'hold', target: [0, 3, -83], spawn: [2.4, -76, 0], enter: () => { heart.item.on = true; } },
    ];
  }
  instruments() { this.g.flag({ lung: this.lung.solved, fork: this.fork.solved }); if (this.lung.solved && this.fork.solved) this.finish('hall'); }
  reveal(p, r = 13) { for (const q of this.plates) if (Math.hypot(q.x - p.x, q.z - p.z) < r) q.t = 4.6; this.flock.scare = 1; }
  onClap(p) { this.reveal(p); } onPulse(p) { this.reveal(p, 22); }
  update(dt) { super.update(dt); if (this.at('cross') && this.g.body.p.z < -36.5) this.finish('cross'); if (this.at('drum') && !this.said && this.g.body.p.z < -66) { this.said = true; this.say('drum2'); } }
}
