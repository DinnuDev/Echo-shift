import { block } from '../../utils/shapes.js';
import * as T from 'three';
import { Chapter } from '../ChapterManager.js';
import { glowMat, hologramMaterial } from '../Materials.js';
import { InspectPuzzle, TracePuzzle, HologramPuzzle, LightPuzzle } from '../../puzzles/FrequencyPuzzle.js';
import { SequencePuzzle } from '../../puzzles/ResonancePuzzle.js';
import { damp } from '../../utils/util.js';
const N = -Math.PI / 2, W = Math.PI, E = 0;
export const THEME = { accent: '#6fd6ff', stone: '#6e7688', metal: '#f0d4a4', floor: '#6c7486', leaf: '#1f9a9a', moss: '#1f5a66', hemi: ['#94b4ec', '#20263e', 0.68], key: ['#dce8ff', 2.7, [0.45, 0.85, -0.3]], fog: ['#3a5a8a', 0.0108], sky: ['#0e1746', '#4f8cc4', '#182c5c'], planet: [0.32, '#d4e8ff'], stars: 1, envI: 0.5 };
/** The Frequency: a library written in light. Look closer, draw, turn, illuminate, repeat. */
export default class Frequency extends Chapter {
  build() {
    const w = this.w, g = this.g; g.hasCore = true; w.theme(THEME); g.audio.score('ch4'); w.killY = -10;
    w.room({ x: 0, z: 0, r: 12, walls: ['wallA', 'wallB'], doors: [W, E, N], columns: 8 }); w.light(0, 6, 0, '#d5e6ff', 34, 22); this.statue(4.5, 7.2, 0, 1, [0, 0]); this.statue(-4.5, 7.2, 0, 1, [0, 0]); w.dust(0, 0, 0, 22, 9, 22, 260, 0.05, THEME.accent);
    const holo = hologramMaterial(THEME.accent); for (let i = 0; i < 9; i++) { const a = i * 0.7 + 0.35, r = 7.4, m = w.mesh(new T.CylinderGeometry(0.34, 0.34, 2.4 + (i % 3), 24, 1, true), holo, Math.cos(a) * r, 5.6 + (i % 2) * 0.7, Math.sin(a) * r); m.userData.k = i; w.onTick((dt) => { m.rotation.y += dt * (0.3 + i * 0.05); m.position.y += Math.sin(performance.now() / 900 + i) * 0.0015; }); }
    w.place('obelisk', -5.2, 0, -5.4, Math.atan2(5.2, 5.4)); w.solidCyl(-5.2, -5.4, 0.95, 4); w.light(-4.4, 3, -4.4, THEME.accent, 10, 8); const ob = this.station(InspectPuzzle, { pos: [-5.2, 0, -5.4], ry: Math.atan2(5.2, 5.4), label: 'Look closer at the obelisk', promptY: 2 }, 'word', 2.6);
    const dW = w.door(-12, 0, W), dN = w.door(0, -12, N), trace = this.station(TracePuzzle, { pos: [-11.2, 0, 0], ry: Math.PI / 2, label: 'Draw the word', promptY: 1.7 }, 'door', 2.6);
    w.corridor(-12, 0, -19, 0, 'wallA'); w.light(-15.5, 3, 0, '#ffd9a0', 12, 9); w.room({ x: -27, z: 0, r: 8, walls: ['wallA', 'wallC'], doors: [E] }); w.place('eye', -31, 0, 0, Math.PI / 2, 1.2); w.solidCyl(-31, 0, 0.95, 3); w.light(-28.5, 4, 0, '#d5e6ff', 16, 12); const eye = this.station(LightPuzzle, { pos: [-31, 0.35, 0], ry: Math.PI / 2, label: 'Light the Watching Eye', promptY: 1.8, onSolve: () => this.wing() }, 'wings', 3);
    // hidden bridge
    w.rectMesh(12.8, 0, 0, 2.6, 5); w.floorRect(12.8, 0, 2.6, 5); w.rectMesh(24.2, 0, 0, 2.6, 5); w.floorRect(24.2, 0, 2.6, 5); w.boundRect(18.4, 0, 18, 3.4); w.boundRect(18.4, 0, 9.4, 12); w.horizon(20, -50); for (const s of [-1, 1]) { w.place('isle', 18.4, -9, s * 17, s, 0.8); w.place('column', 18.4, -6, s * 4.6, 0, 1.1); } w.light(18.4, 1, 0, THEME.accent, 14, 14);
    const br = this.w.floorRect(18.4, 0, 9.2, 2.4, 0, { on: false, unsafe: true }), tiles = Array.from({ length: 8 }, (_, i) => { const m = w.mesh(block(1.04, 0.1, 2.3), hologramMaterial(THEME.accent), 14.4 + i * 1.15, -0.05, 0), e = w.mesh(block(1.04, 0.02, 0.04), glowMat(THEME.accent, 2.2), 14.4 + i * 1.15, 0, 1.13); return { m, e, v: 0, i }; }); this.bridge = 0; w.onTick((dt) => { if (this.bridge > 0 && g.body.on !== br) this.bridge -= dt; const on = this.bridge > 0; br.on = on; for (const t of tiles) { t.v = damp(t.v, on ? 1 : 0, on ? 9 - t.i * 0.8 : 5, dt); t.m.visible = t.e.visible = t.v > 0.03; t.m.position.y = -0.05 - (1 - t.v) * 1.4; t.e.position.y = -(1 - t.v) * 1.4; t.m.material.uniforms.a.value = t.v; } });
    w.room({ x: 33.4, z: 0, r: 8, walls: ['wallB', 'wallA'], doors: [W] }); w.boundRect(25.6, 0, 6, 3.4); w.place('pedestal', 36, 0, 0, 0, 1.5); w.solidCyl(36, 0, 0.85, 2); w.light(33, 5, 0, '#d5e6ff', 18, 13); const sign = this.station(HologramPuzzle, { pos: [36, 0, 0], ry: -Math.PI / 2, y: 2.95, label: 'Turn the Scattered Sign', promptY: 1.9, onSolve: () => this.wing() }, 'wings', 3); this.eye = eye; this.sign = sign;
    // four voices at the hub's centre
    w.place('pedestal', 0, 0, -1.5, 0, 1.2); w.solidCyl(0, -1.5, 0.7, 1.4); const seq = this.station(SequencePuzzle, { pos: [0, 0, -1.5], label: 'Answer the Four Voices', promptY: 1.7 }, 'voices', 2.6);
    w.corridor(0, -12, 0, -19); w.light(0, 3, -15.5, THEME.accent, 12, 9); w.room({ x: 0, z: -28, r: 9, walls: ['wallA', 'wallB'], doors: [-N], columns: 6 }); const heart = this.heart(0, -29.5); this.heartObj = heart;
    this.shard('d1', 8.2, 0, 4.6); this.shard('d2', -28, 0, 5.4); this.shard('d3', 32, 0, -5.2); for (const m of [[0, 5], [-24, 0], [29.5, 0], [3, -24]]) this.mote(m[0], 0, m[1]); this.murmurs(0, 4.4, 0, 5, 9); w.flush();
    this.steps = [
      { id: 'word', objective: 'Look closely at the obelisk', hint: 'puzzle', target: [-5.2, 2.6, -5.4], spawn: [0, 6.5, 0], enter: () => { this.say('start4'); ob.arm(); }, done: () => { ob.finishNow(); g.learnGlyph(true); } },
      { id: 'door', objective: 'Draw the word you found on the western door', hint: 'puzzle', target: [-11, 2.4, 0], spawn: [-4, -1.6, Math.PI / 2], enter: () => trace.arm(), done: (now) => { trace.finishNow(); dW.open(now); this.life = 0.5; if (!now) g.audio.play('door', new T.Vector3(-12, 2, 0)); } },
      { id: 'wings', objective: 'Restore both wings: the Eye to the west, the Sign to the east', hint: 'pulse', target: () => (!eye.solved ? [-31, 3.2, 0] : this.bridge > 0 || g.body.p.x > 23 ? [36, 3.4, 0] : [14, 2, 0]), spawn: [-9, 0, Math.PI / 2], enter: () => { this.say('eye4'); eye.arm(); sign.arm(); if (g.save.flags?.eye) eye.finishNow(); if (g.save.flags?.sign) sign.finishNow(); }, done: () => { eye.finishNow(); sign.finishNow(); this.life = 0.75; } },
      { id: 'voices', objective: 'Return to the centre and answer the four voices', hint: 'puzzle', target: [0, 3.4, -1.5], spawn: [5, 0, Math.PI / 2], enter: () => { this.say('seq4'); seq.arm(); }, done: (now) => { seq.finishNow(); dN.open(now); this.life = 0.85; if (!now) g.audio.play('door', new T.Vector3(0, 2, -12)); } },
      { id: 'heart', objective: 'Wake the fourth resonance chamber', hint: 'hold', target: [0, 3, -29.5], spawn: [0, -9, 0], enter: () => { heart.item.on = true; } },
    ];
  }
  wing() { this.g.flag({ eye: this.eye.solved, sign: this.sign.solved }); if (this.eye.solved && this.sign.solved) this.finish('wings'); }
  onPulse(p) { if (Math.hypot(p.x - 18.4, p.z) < 14) { if (this.bridge <= 0) this.g.audio.play('activate'); this.bridge = this.g.s.assist ? 20 : 9; } }
  update(dt) { super.update(dt); if (!this.said && this.at('wings') && this.g.body.p.x > 26) { this.said = true; this.say('holo4'); } }
}
