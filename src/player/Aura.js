import * as T from 'three';
import { assets } from '../utils/assets.js';
import { CharacterAnimation } from './CharacterAnimation.js';
import { CharacterController } from './CharacterController.js';
import { U, glowMat } from '../world/Materials.js';
import { damp } from '../utils/util.js';
const V = new T.Vector3(), A = new T.Vector3(), B = new T.Vector3();
class Ribbon { // a strip of cloth: verlet points pinned at one end
  constructor(scene, mat, side, n = 9, len = 0.085, w = 0.075) { this.n = n; this.len = len; this.w = w; this.side = side; this.pts = Array.from({ length: n }, () => ({ p: new T.Vector3(), o: new T.Vector3() })); const g = new T.BufferGeometry(); this.pos = new Float32Array(n * 6); g.setAttribute('position', new T.BufferAttribute(this.pos, 3)); const ix = []; for (let i = 0; i < n - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setIndex(ix); this.m = new T.Mesh(g, mat); this.m.frustumCulled = false; this.m.castShadow = true; scene.add(this.m); }
  reset(p) { this.pts.forEach((q, i) => { q.p.copy(p); q.p.y -= i * this.len; q.o.copy(q.p); }); }
  update(dt, root, right, back, wind) { const P = this.pts; if (P[0].p.distanceToSquared(root) > 4) this.reset(root); P[0].p.copy(root); const h = Math.min(dt, 0.033) ** 2; for (let i = 1; i < this.n; i++) { const q = P[i]; V.subVectors(q.p, q.o).multiplyScalar(0.94); q.o.copy(q.p); q.p.add(V); q.p.y -= 7 * h; q.p.addScaledVector(back, (1.6 + Math.sin(wind * 2.3 + i * 0.7 + this.side) * 1.8) * h); q.p.addScaledVector(right, Math.sin(wind * 1.7 + i * 0.9 + this.side * 2) * 2.4 * h); }
    for (let k = 0; k < 4; k++) for (let i = 1; i < this.n; i++) { V.subVectors(P[i].p, P[i - 1].p); const d = V.length() || 1e-5; V.multiplyScalar((d - this.len) / d); if (i > 1) { P[i - 1].p.addScaledVector(V, 0.5); P[i].p.addScaledVector(V, -0.5); } else P[i].p.sub(V); V.subVectors(P[i].p, root); const inb = V.dot(back); if (inb < 0.02 * i) P[i].p.addScaledVector(back, 0.02 * i - inb); }
    for (let i = 0; i < this.n; i++) { const w = this.w * (1 - (i / this.n) * 0.45), a = i * 6; const p = P[i].p, t = Math.sin(wind * 2 + i) * 0.012; this.pos[a] = p.x - right.x * w; this.pos[a + 1] = p.y - t; this.pos[a + 2] = p.z - right.z * w; this.pos[a + 3] = p.x + right.x * w; this.pos[a + 4] = p.y + t; this.pos[a + 5] = p.z + right.z * w; } this.m.geometry.attributes.position.needsUpdate = true; this.m.geometry.computeVertexNormals(); }
}
/** The explorer: skinned model, cloth, and the Echo Core that hovers beside her. */
export class Aura {
  constructor(scene, world) {
    this.scene = scene; this.group = new T.Group(); this.model = assets.aura; this.group.add(this.model); scene.add(this.group); const bones = {}; const t = assets.tex;
    const mats = { suit: new T.MeshStandardMaterial({ color: '#2b4a55', roughness: 0.7, metalness: 0.15, vertexColors: true }), plate: new T.MeshPhysicalMaterial({ color: '#d9d2c4', roughness: 0.5, metalness: 0.08, clearcoat: 0.3, clearcoatRoughness: 0.35, vertexColors: true }), trim: new T.MeshStandardMaterial({ color: '#ffc46a', roughness: 0.3, metalness: 1, envMapIntensity: 1.6, vertexColors: true }), coat: new T.MeshStandardMaterial({ color: '#ff7a24', roughness: 0.8, vertexColors: true, side: T.DoubleSide, shadowSide: T.BackSide }), glass: new T.MeshPhysicalMaterial({ color: '#0b1719', roughness: 0.07, metalness: 0.4, clearcoat: 1, envMapIntensity: 2.4 }), light: glowMat('#bff5ea', 2.2) };
    this.mats = mats; this.model.traverse((o) => { if (o.isBone) bones[o.name] = o; if (o.isMesh) { const k = o.name.replace('aura_', ''); o.material = mats[k] ?? mats.suit; o.castShadow = k !== 'light'; o.receiveShadow = true; o.frustumCulled = false; } });
    this.bones = bones; this.anim = new CharacterAnimation(bones); this.body = new CharacterController(world); this.ribbons = [-1, 1].map((s) => new Ribbon(scene, new T.MeshStandardMaterial({ color: '#f06a1c', roughness: 0.8, side: T.DoubleSide }), s, s > 0 ? 9 : 7, 0.075, 0.05));
    this.core = new T.Group(); this.orb = new T.Mesh(new T.IcosahedronGeometry(0.07, 3), glowMat('#fff', 2)); this.rings = [0.12, 0.16].map((r, i) => { const m = new T.Mesh(new T.TorusGeometry(r, 0.007, 8, 40, 4.4), new T.MeshStandardMaterial({ color: '#d9b67c', metalness: 1, roughness: 0.25 })); m.rotation.x = i; this.core.add(m); return m; }); this.core.add(this.orb); scene.add(this.core); this.core.visible = false; this.charge = 0; this.energy = 1; this.focus = false; this.wake = false; this.t = 0; this.coreGoal = null;
  }
  tint(c) { this.orb.material.color.set(c).lerp(new T.Color('#fff'), 0.35).multiplyScalar(2.2); this.mats.light.color.set(c).lerp(new T.Color('#fff'), 0.4).multiplyScalar(2); }
  setVisible(v) { this.group.visible = v; this.ribbons.forEach((r) => (r.m.visible = v)); }
  update(dt, twist = 0) {
    this.t += dt; const b = this.body, g = this.group; g.position.copy(b.p); g.rotation.y = b.yaw; const stepped = this.anim.update(dt, { speed: b.speed, grounded: b.grounded, vy: b.v.y, focus: this.focus, charge: this.charge, wake: this.wake, twist, lean: b.lean }); g.updateMatrixWorld(true);
    const s = Math.sin(b.yaw), c = Math.cos(b.yaw); A.set(c, 0, -s); B.set(-s, 0, -c); const root = this.bones.chest.getWorldPosition(new T.Vector3()); root.y += 0.21; root.addScaledVector(B, 0.095); for (const r of this.ribbons) r.update(dt, V.copy(root).addScaledVector(A, r.side * 0.045).clone(), A, B, this.t);
    const goal = this.coreGoal ?? (this.focus || this.charge > 0 ? new T.Vector3(b.p.x + s * 0.52, b.p.y + 1.28, b.p.z + c * 0.52) : new T.Vector3(b.p.x - c * 0.55 - s * 0.15, b.p.y + 1.5 + Math.sin(this.t * 2) * 0.05, b.p.z + s * 0.55 - c * 0.15)); const k = this.core.position; if (k.distanceToSquared(goal) > 100) k.copy(goal); k.x = damp(k.x, goal.x, 8, dt); k.y = damp(k.y, goal.y, 8, dt); k.z = damp(k.z, goal.z, 8, dt);
    const sp = 1 + this.charge * 7; this.rings[0].rotation.y += dt * 1.6 * sp; this.rings[1].rotation.z += dt * 1.1 * sp; this.rings[1].rotation.x += dt * 0.7 * sp; const e = (0.7 + 0.3 * this.energy) * (1 + this.charge * 0.8 + Math.sin(this.t * 4) * 0.04); this.orb.scale.setScalar(e); return stepped;
  }
}
