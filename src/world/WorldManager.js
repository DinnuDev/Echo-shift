import * as T from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { assets } from '../utils/assets.js';
import { materials, floorMaterial, glowMat, shaftMaterial, U } from './Materials.js';
import { clamp, damp, smooth, TAU } from '../utils/util.js';

let dot = null; const softDot = () => { if (!dot) { const n = 32, d = new Uint8Array(n * n * 4); for (let i = 0; i < n * n; i++) { const r = Math.hypot((i % n) - 15.5, Math.floor(i / n) - 15.5) / 15.5; d.fill(255, i * 4, i * 4 + 3); d[i * 4 + 3] = 255 * Math.max(0, 1 - r) ** 1.4; } dot = new T.DataTexture(d, n, n); dot.needsUpdate = true; } return dot; };
const M = new T.Matrix4(), Q = new T.Quaternion(), V = new T.Vector3(), S = new T.Vector3(), E = new T.Euler();
/** Everything physical in a chapter: instanced architecture, floors, walkable bounds, solids, props, particles. */
export class WorldManager {
  constructor(scene, env, quality) { this.scene = scene; this.env = env; this.q = quality; this.reset(); }
  reset() {
    if (this.root) { this.scene.remove(this.root); this.root.traverse((o) => { if (o.isInstancedMesh) o.dispose(); if (o.geometry && !o.userData.shared && !o.userData.kit) o.geometry.dispose(); if (o.material && !o.userData.shared && !o.userData.sharedMat) [].concat(o.material).forEach((m) => m.dispose()); if (o.getRenderTarget) o.dispose(); }); }
    this.root = new T.Group(); this.scene.add(this.root); this.batch = new Map(); this.cells = []; this.props = []; this.lodT = 0; this.floors = []; this.solids = []; this.bounds = []; this.items = []; this.tick = []; this.mirrors = []; this.killY = -14; this.gardens = null; this.seed = 97; this.camCeil = 1e9; this.pulses = null; this.dustFx = null;
  }
  theme(th) { this.th = th; this.env.set(th); const m = materials(); m.stone.color.set(th.stone ?? '#8d9a98').multiplyScalar(1.275); m.metal.color.set(th.metal ?? '#d9b67c').multiplyScalar(1.275); m.leaf.color.set(th.leaf ?? '#4fae7a').multiplyScalar(1.275); m.glow.color.set(th.accent).multiplyScalar((th.glow ?? 1.7) * 1.275); }
  onTick(f) { this.tick.push(f); return f; }
  /** Static scenery: collected here, drawn as instances. */
  place(name, x, y, z, ry = 0, s = 1) { if (this.q.simple && /vine|bloom/.test(name)) return this; const k = typeof s === 'number' ? [s, s, s] : s, m = new T.Matrix4().compose(V.set(x, y, z), Q.setFromEuler(E.set(0, ry, 0)), S.set(...k)); if (!this.batch.has(name)) this.batch.set(name, []); this.batch.get(name).push(m); return this; }
  placeMatrix(name, m) { if (!this.batch.has(name)) this.batch.set(name, []); this.batch.get(name).push(m.clone()); }
  flush(parent = this.root) {
    if (parent === this.root) { for (const g of this.gardens ?? []) this.garden(g); this.gardens = null; }
    for (const [name, list] of this.batch) { // split into spatial cells, so distant ones can be culled or drawn with the light models
      const far = /spire|isle/.test(name), size = far ? 60 : this.q.detail ? 17 : 26, cells = new Map(); for (const m of list) { V.setFromMatrixPosition(m); const k = `${Math.round(V.x / size)},${Math.round(V.z / size)}`; (cells.get(k) ?? cells.set(k, []).get(k)).push(m); }
      for (const cell of cells.values()) { const c = { name, list: cell, parent, far, lo: this.draw(name, cell, parent, assets.kit[name]), hi: null, near: false, sphere: new T.Sphere() }; for (const im of c.lo) c.sphere.radius ? c.sphere.union(im.boundingSphere) : c.sphere.copy(im.boundingSphere); this.cells.push(c); }
    } this.batch.clear(); if (parent === this.root) this.upgrade();
  }
  draw(name, cell, parent, kit) { return Object.entries(kit).map(([k, geo]) => { const im = new T.InstancedMesh(geo, materials()[k], cell.length); cell.forEach((m, i) => im.setMatrixAt(i, m)); im.computeBoundingSphere(); im.castShadow = k !== 'glow' && !/spire|isle|grass|fern|vine|shroom|bloom/.test(name); im.receiveShadow = k !== 'glow'; im.userData.shared = true; parent.add(im); return im; }); }
  /** Once the dense models have arrived: puts them into the cells and props that already exist. */
  upgrade() {
    if (!assets.hi || !this.q.detail) return; for (const c of this.cells) if (!c.hi && !c.far && assets.hi[c.name]) { c.hi = this.draw(c.name, c.list, c.parent, assets.hi[c.name]); c.hi.forEach((m) => (m.visible = false)); }
    for (const r of this.props) if (assets.hi[r.name]?.[r.k]) r.m.geometry = assets.hi[r.name][r.k]; this.lodT = 0;
  }
  /** Dense models near the player, light ones beyond, with a gap between the two limits so nothing flickers. */
  lod(p) { const d = assets.hi ? this.q.detail : 0; for (const c of this.cells) { if (!c.hi) continue; const g = c.sphere.center.distanceTo(p) - c.sphere.radius, n = d > 0 && g < d + (c.near ? 3 : 0); if (n === c.near) continue; c.near = n; c.hi.forEach((m) => (m.visible = n)); c.lo.forEach((m) => (m.visible = !n)); } }
  /** Mirrors only ever need the light models. */
  light4mirror(on) { for (const c of this.cells) if (c.near) { c.hi.forEach((m) => (m.visible = !on)); c.lo.forEach((m) => (m.visible = on)); } }
  /** A movable copy of a kit piece. glow: pass a colour to give it its own light material. */
  prop(name, x = 0, y = 0, z = 0, ry = 0, s = 1, glow = null) {
    const g = new T.Group(); g.position.set(x, y, z); g.rotation.y = ry; Array.isArray(s) ? g.scale.set(...s) : g.scale.setScalar(s); g.userData.glow = null;
    const kit = (this.q.detail && assets.hi?.[name]) || assets.kit[name]; for (const [k, geo] of Object.entries(kit)) { let mat = materials()[k]; if (k === 'glow' && glow !== null) { mat = glowMat(glow); g.userData.glow = mat; } const m = new T.Mesh(geo, mat); m.castShadow = k !== 'glow'; m.receiveShadow = k !== 'glow'; m.userData.shared = k !== 'glow' || glow === null; m.userData.kit = true; this.props.push({ m, name, k }); g.add(m); }
    this.root.add(g); return g;
  }
  mesh(geo, mat, x = 0, y = 0, z = 0) { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); this.root.add(m); return m; }
  light(...a) { return this.env.add(...a); }
  // ---- walkable shapes
  floorCircle(x, z, r, y = 0, o = {}) { const f = { type: 'c', x, z, r, y, on: true, ...o }; this.floors.push(f); return f; }
  floorRect(x, z, w, d, y = 0, o = {}) { const f = { type: 'r', x, z, w: w / 2, d: d / 2, y, on: true, ...o }; this.floors.push(f); return f; }
  boundCircle(x, z, r) { this.bounds.push({ type: 'c', x, z, r }); }
  boundRect(x, z, w, d) { this.bounds.push({ type: 'r', x, z, w: w / 2, d: d / 2 }); }
  solidCyl(x, z, r, h = 3, y = 0) { const s = { type: 'c', x, z, r, y0: y, y1: y + h, on: true }; this.solids.push(s); return s; }
  solidBox(x, y, z, w, h, d) { const s = { type: 'b', x0: x - w / 2, x1: x + w / 2, y0: y - h / 2, y1: y + h / 2, z0: z - d / 2, z1: z + d / 2, on: true }; this.solids.push(s); return s; }
  static inside(f, x, z, pad = 0) { return f.type === 'c' ? Math.hypot(x - f.x, z - f.z) <= f.r + pad : Math.abs(x - f.x) <= f.w + pad && Math.abs(z - f.z) <= f.d + pad; }
  groundAt(x, y, z, step = 0.45) {
    let best = -1e9, on = null; for (const f of this.floors) if (f.on && f.y <= y + step && f.y > best && WorldManager.inside(f, x, z, 0.12)) { best = f.y; on = f; }
    for (const s of this.solids) if (s.on && s.y1 <= y + step && s.y1 > best && (s.type === 'c' ? Math.hypot(x - s.x, z - s.z) < s.r + 0.1 : x > s.x0 - 0.14 && x < s.x1 + 0.14 && z > s.z0 - 0.14 && z < s.z1 + 0.14)) { best = s.y1; on = s; } return { y: best, on };
  }
  collide(p, r, h) {
    for (let it = 0; it < 2; it++) for (const s of this.solids) {
      if (!s.on || p.y + 0.42 > s.y1 || p.y + h < s.y0) continue; let dx, dz, rr = r;
      if (s.type === 'c') { dx = p.x - s.x; dz = p.z - s.z; rr = r + s.r; } else { const cx = clamp(p.x, s.x0, s.x1), cz = clamp(p.z, s.z0, s.z1); dx = p.x - cx; dz = p.z - cz; if (dx === 0 && dz === 0) { const e = [p.x - s.x0, s.x1 - p.x, p.z - s.z0, s.z1 - p.z], i = e.indexOf(Math.min(...e)); if (i === 0) p.x = s.x0 - r; if (i === 1) p.x = s.x1 + r; if (i === 2) p.z = s.z0 - r; if (i === 3) p.z = s.z1 + r; continue; } }
      const d = Math.hypot(dx, dz); if (d < rr && d > 1e-6) { p.x += (dx / d) * (rr - d); p.z += (dz / d) * (rr - d); }
    }
    if (this.bounds.length && !this.bounds.some((b) => WorldManager.inside(b, p.x, p.z, -r))) { // slide along the nearest edge of the walkable area
      let bd = 1e9, bx = p.x, bz = p.z; for (const b of this.bounds) { let x, z; if (b.type === 'c') { const d = Math.hypot(p.x - b.x, p.z - b.z) || 1, k = Math.min(1, (b.r - r) / d); x = b.x + (p.x - b.x) * k; z = b.z + (p.z - b.z) * k; } else { x = clamp(p.x, b.x - b.w + r, b.x + b.w - r); z = clamp(p.z, b.z - b.d + r, b.z + b.d - r); } const d = Math.hypot(x - p.x, z - p.z); if (d < bd) { bd = d; bx = x; bz = z; } } p.x = bx; p.z = bz; }
  }
  ceiling(p, h) { for (const s of this.solids) if (s.on && s.type === 'b' && s.y0 < p.y + h && s.y0 > p.y + h * 0.5 && p.x > s.x0 && p.x < s.x1 && p.z > s.z0 && p.z < s.z1) return s.y0; return null; }
  /** Camera collision: march from the player outward and stop before leaving the room or entering something solid. */
  clearDistance(from, dir, max) {
    const step = 0.22; for (let d = 0.5; d < max; d += step) { const x = from.x + dir.x * d, y = from.y + dir.y * d, z = from.z + dir.z * d; if (y > this.camCeil) return d - step; if (this.bounds.length && !this.bounds.some((b) => WorldManager.inside(b, x, z, 0.28))) return Math.max(0.6, d - step);
      for (const s of this.solids) if (s.on && !s.thin && y > s.y0 - 0.15 && y < s.y1 + 0.15 && (s.type === 'c' ? (s.r > 0.7 || s.tree) && Math.hypot(x - s.x, z - s.z) < s.r + 0.15 : x > s.x0 - 0.15 && x < s.x1 + 0.15 && z > s.z0 - 0.15 && z < s.z1 + 0.15)) return Math.max(0.6, d - step); } return max;
  }
  // ---- architecture
  floorMesh(x, y, z, r, o = {}) {
    const geo = new T.CircleGeometry(r, 72), mat = floorMaterial({ disc: true, color: this.th.floor ?? '#7d8785', ...o }); let m;
    if (this.q.reflections && !o.noMirror) { m = new Reflector(geo, { textureWidth: this.q.reflections, textureHeight: this.q.reflections, multisample: 0, clipBias: 0.002 }); const orig = m.onBeforeRender, ts = m.material.uniforms.textureMatrix.value; m.material.dispose(); m.material = mat; const u = mat.userData.u; u.uReflM.value = ts; u.uRefl.value = m.getRenderTarget().texture; m.onBeforeRender = (...a) => { if (u.uReflI.value > 0.01) { this.light4mirror(true); orig.apply(m, a); this.light4mirror(false); } }; this.mirrors.push({ m, u, x, y, z, r }); } else m = new T.Mesh(geo, mat);
    m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; this.root.add(m); return m;
  }
  rectMesh(x, y, z, w, d, o = {}) { const m = new T.Mesh(new T.BoxGeometry(w, 0.3, d), floorMaterial({ disc: false, color: this.th.floor ?? '#7d8785', ...o })); m.position.set(x, y - 0.15, z); m.receiveShadow = true; this.root.add(m); return m; }
  /** A round chamber. doors are angles (radians, 0 = +X, PI/2 = +Z). */
  room({ x = 0, z = 0, r = 10, walls = ['wallA'], doors = [], dome = true, columns = 0, view = 3, wild = 1 }) {
    const n = Math.max(8, Math.round((TAU * r) / 4.35)), step = TAU / n, near = (a, t) => doors.some((d) => Math.abs(Math.atan2(Math.sin(a - d), Math.cos(a - d))) < t), half = Math.asin(Math.min(1, 2.7 / r));
    const pad = Math.asin(Math.min(1, 2.5 / r)), ds = doors.map((d) => ((d % TAU) + TAU) % TAU).sort((a, b) => a - b), arcs = ds.length ? ds.map((d, i) => [d + pad, (ds[i + 1] ?? ds[0] + TAU) - pad]) : [[0, TAU]]; let pc = 0;
    for (const [a0, a1] of arcs) { const m = Math.max(1, Math.round(((a1 - a0) * r) / 4.35)), st = (a1 - a0) / m, pw = 2 * r * Math.tan(st / 2); // bays fill each arc between doors exactly
      for (let i = 0; i < m; i++) { const a = a0 + (i + 0.5) * st; const open = view && (i + 1) % view === 0; if (open) { this.place('parapet', x + Math.cos(a) * r, 0, z + Math.sin(a) * r, -a - Math.PI / 2, [pw / 4, 1, 1]); continue; } this.place(walls[pc++ % walls.length], x + Math.cos(a) * r, 0, z + Math.sin(a) * r, -a - Math.PI / 2, [pw / 4 + 0.02, 1, 1]); if (this.rnd() < 0.55) this.place('vine', x + Math.cos(a) * (r - 0.5), 6.35 - this.rnd() * 0.5, z + Math.sin(a) * (r - 0.5), -a - Math.PI / 2, 0.9 + this.rnd() * 0.8); } for (let i = ds.length ? 0 : 1; i <= m; i++) { const a = a0 + i * st + (ds.length ? (i === 0 ? 0.35 / r : i === m ? -0.35 / r : 0) : 0); this.place('pier', x + Math.cos(a) * (r - 0.1), 0, z + Math.sin(a) * (r - 0.1), -a - Math.PI / 2); } }
    for (const d of doors) this.place('doorFrame', x + Math.cos(d) * r, 0, z + Math.sin(d) * r, -d - Math.PI / 2); this.place('island', x, -0.14, z, 0.4, [r * 1.13, r * 0.62, r * 1.13]);
    this.floorMesh(x, 0, z, r); this.floorCircle(x, z, r); this.boundCircle(x, z, r - 0.75);
    if (columns) for (let i = 0; i < columns; i++) { const a = ((i + 0.5) / columns) * TAU; if (near(a, half + 0.1)) continue; const cx = x + Math.cos(a) * (r - 2.2), cz = z + Math.sin(a) * (r - 2.2); this.place('column', cx, 0, cz); this.solidCyl(cx, cz, 0.55, 7); }
    if (dome) for (let i = 0; i < n; i++) { if ((i * 7) % 5 === 0) continue; const a = i * step; this.place('rib', x, 6.9, z, -a, [r, r * 0.5, r * 0.8]); } // what is left of the vault: sprung ribs against the sky
    if (dome) this.shaft(x, z, 15, r * 0.3, r * 0.62, 0.07); (this.gardens ??= []).push({ x, z, r, doors, wild }); return n;
  }
  rnd() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }
  /** Overgrowth. Planted last, so nothing sprouts on a door, a machine, or a path. */
  plant(kind, x, z, y, s, clear = 0.5) { if (this.solids.some((q) => (q.type === 'c' ? Math.hypot(x - q.x, z - q.z) < q.r + clear : x > q.x0 - clear && x < q.x1 + clear && z > q.z0 - clear && z < q.z1 + clear) && q.y1 > y) || this.items.some((q) => Math.hypot(x - q.p.x, z - q.p.z) < clear + 1.1 && Math.abs(q.p.y - y) < 4)) return false; this.place(kind, x, y, z, this.rnd() * 6.28, s * (0.8 + this.rnd() * 0.45)); return true; }
  garden({ x, z, r, y = 0, doors = [], wild = 1, inner = 0.6, trees = true }) {
    const q = Math.min(1, this.q.particles) * wild, spot = (lo, hi) => { for (let t = 0; t < 8; t++) { const a = this.rnd() * TAU, d = r * lo + (r * hi - r * lo) * Math.sqrt(this.rnd()); if (!doors.some((o) => Math.abs(Math.atan2(Math.sin(a - o), Math.cos(a - o))) < 2.6 / Math.max(d, 1))) return [x + Math.cos(a) * d, z + Math.sin(a) * d]; } return null; };
    const keep = this.seed; this.seed = 1 + Math.round(Math.abs(x * 733 + z * 1471 + r * 5147)); // trees block paths, so they stand in the same places at every quality
    for (let i = 0; trees && i < Math.round(r * 0.36 * wild); i++) { const c = spot(0.8, 0.87); if (c && this.plant(i % 2 ? 'tree1' : 'tree', c[0], c[1], y, 1.05, 1.1)) this.solidCyl(c[0], c[1], 0.28, 3, y).tree = true; }
    this.seed = keep;
    const clump = Math.round(r * 3.4 * q); for (let i = 0; i < clump; i++) { const c = spot(inner, 0.92); if (!c) continue; for (let k = 0; k < 9; k++) this.plant('grass', c[0] + (this.rnd() - 0.5) * 1.5, c[1] + (this.rnd() - 0.5) * 1.5, y, 1.05, 0.05); if (this.rnd() < 0.4) this.plant('fern', c[0], c[1], y, 1, 0.3); if (this.rnd() < 0.45) this.plant('bloom', c[0] + 0.3, c[1] - 0.4, y, 1, 0.3); if (this.rnd() < 0.2) this.plant('shroom', c[0] + 0.4, c[1], y, 0.75, 0.3); if (this.rnd() < 0.1) this.plant('crystal', c[0] - 0.5, c[1], y, 0.65, 0.4); }
  }
  /** Drifting gardens and spires all round, for depth. */
  horizon(z0, z1) { if (this.q.simple) return; for (let i = 0; i < 26; i++) { const s = i % 2 ? 1 : -1, z = z0 + (z1 - z0) * this.rnd() + (this.rnd() - 0.5) * 60, x = s * (34 + this.rnd() * 95); this.place(i % 4 === 3 ? 'spire' : 'isle', x, i % 4 === 3 ? -34 - this.rnd() * 12 : -14 + this.rnd() * 34, z, this.rnd() * 6, i % 4 === 3 ? 1.1 + this.rnd() * 0.7 : 0.8 + this.rnd() * 1.5); } for (const e of [z0 + 60, z1 - 60]) for (let i = 0; i < 7; i++) this.place('isle', (this.rnd() - 0.5) * 150, -12 + this.rnd() * 30, e + (this.rnd() - 0.5) * 40, i, 1 + this.rnd() * 1.6); }
  shaft(x, z, h, r0, r1, k = 0.15, color) { const g = new T.CylinderGeometry(r0, r1, h, 40, 1, true), m = this.mesh(g, shaftMaterial(color ?? this.th.key[0], k), x, h / 2, z); m.renderOrder = 5; return m; }
  /** Straight vaulted passage along X or Z between two points. */
  corridor(x0, z0, x1, z1, wall = 'wallA') {
    const L = Math.hypot(x1 - x0, z1 - z0), ang = Math.atan2(x1 - x0, z1 - z0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0), n = Math.max(1, Math.round(L / 4)), seg = L / n, W = 2.6;
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, px = x0 + (x1 - x0) * t, pz = z0 + (z1 - z0) * t; for (const s of [-1, 1]) { this.place('parapet', px + Math.cos(ang) * s * W, 0, pz - Math.sin(ang) * s * W, ang - (s * Math.PI) / 2, [seg / 4, 1, 1]); if (this.rnd() < 0.7) this.place('vine', px + Math.cos(ang) * s * 2.25, 1.6, pz - Math.sin(ang) * s * 2.25, ang - (s * Math.PI) / 2, 0.55); } this.place('rock' + (i % 3), px, -1.75, pz, i, [5, 3.4, 5]); }
    for (let i = 1; i < n + (n < 2 ? 1 : 0); i++) { const t = n < 2 ? 0.5 : i / n; this.place('arch', x0 + (x1 - x0) * t, 0, z0 + (z1 - z0) * t, ang); }
    this.rectMesh(cx, 0, cz, alongX ? L : 5.2, alongX ? 5.2 : L); for (const s of [-1, 1]) { const strip = this.mesh(new T.BoxGeometry(alongX ? L : 0.05, 0.03, alongX ? 0.05 : L), materials().glow, cx + (alongX ? 0 : s * 1.75), 0.01, cz + (alongX ? s * 1.75 : 0)); strip.userData.shared = true; }
    this.floorRect(cx, cz, alongX ? L + 3 : 5, alongX ? 5 : L + 3); this.boundRect(cx, cz, alongX ? L + 3.4 : 3.4, alongX ? 3.4 : L + 3.4);
  }
  /** A two-leaf round door. ang is the wall angle it sits at. */
  door(x, z, ang) {
    const ry = -ang - Math.PI / 2, top = this.prop('doorTop', x, 1.55, z, ry, 1, this.th.accent), bot = this.prop('doorBottom', x, 1.55, z, ry, 1, this.th.accent), ax = Math.abs(Math.cos(ang)) > 0.7, solid = this.solidBox(x, 1.7, z, ax ? 0.7 : 4, 3.6, ax ? 4 : 0.7); let t = 0, open = false; const d = { solid, open: (now) => { if (now) t = 1; if (!open) { open = true; } }, get isOpen() { return open; } };
    this.onTick((dt) => { t = clamp(t + (open ? dt : -dt) * 0.55, 0, 1); const e = smooth(t); top.position.y = 1.55 + e * 2.3; bot.position.y = 1.55 - e * 2.4; top.visible = bot.visible = t < 1; solid.on = t < 0.62; const g = 1.2 + (open ? Math.sin(t * Math.PI) * 5 : 0.5 * Math.sin(U.uTime.value * 2)); for (const l of [top, bot]) l.userData.glow.color.set(this.th.accent).multiplyScalar(g); }); return d;
  }
  dust(x, y, z, sx, sy, sz, n = 220, size = 0.045, color = null) {
    n = Math.round(n * this.q.particles); const p = new Float32Array(n * 3), r = new Float32Array(n); for (let i = 0; i < n; i++) { p[i * 3] = (Math.random() - 0.5) * sx; p[i * 3 + 1] = Math.random() * sy; p[i * 3 + 2] = (Math.random() - 0.5) * sz; r[i] = Math.random(); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('r', new T.BufferAttribute(r, 1));
    const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uTime: U.uTime, s: { value: size * 700 }, c: { value: new T.Color(color ?? this.th.key[0]) }, h: { value: sy } }, vertexShader: 'attribute float r; uniform float uTime, s, h; varying float a; void main(){ vec3 p = position; p.y = mod(p.y + uTime * (.05 + r * .12), h); p.x += sin(uTime * .2 + r * 40.) * .6; p.z += cos(uTime * .17 + r * 30.) * .6; vec4 m = modelViewMatrix * vec4(p, 1.); a = (.25 + .75 * r) * (.6 + .4 * sin(uTime + r * 60.)) * smoothstep(0., .1, p.y / h) * smoothstep(1., .8, p.y / h); gl_PointSize = min(9., s * (.4 + r) / -m.z); gl_Position = projectionMatrix * m; }', fragmentShader: 'uniform vec3 c; varying float a; void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(c * a * smoothstep(.5, .0, d) * .8, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }); const o = new T.Points(g, m); o.position.set(x, y, z); o.frustumCulled = false; this.root.add(o); return o;
  }
  /** A soft puff of ground dust, for steps, turns and landings. */
  puff(p, n = 6, speed = 1, dx = 0, dz = 0) {
    if (this.q.simple) return; const N = 90; if (!this.dustFx) { const g = new T.BufferGeometry(), d = (this.dustFx = { i: 0, pos: new Float32Array(N * 3).fill(-999), vel: new Float32Array(N * 3), a: new Float32Array(N * 2) }); g.setAttribute('position', new T.BufferAttribute(d.pos, 3)); g.setAttribute('a', new T.BufferAttribute(d.a, 2));
      const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { c: { value: new T.Color(this.th.fog[0]).lerp(new T.Color(this.th.key[0]), 0.55) }, h: { value: innerHeight } }, vertexShader: 'attribute vec2 a; uniform float h; varying float v; void main(){ vec4 m = modelViewMatrix * vec4(position, 1.); v = a.x; gl_PointSize = min(160., (.16 + (1. - a.x) * .5) * a.y * h / -m.z); gl_Position = projectionMatrix * m; }', fragmentShader: 'uniform vec3 c; varying float v; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(c, smoothstep(1., .0, d) * smoothstep(0., .5, v) * .2);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }), o = new T.Points(g, m); o.frustumCulled = false; o.renderOrder = 4; this.root.add(o);
      this.onTick((dt) => { let any = false; for (let i = 0; i < N; i++) if (d.a[i * 2] > 0) { any = true; d.a[i * 2] -= dt * 1.5; const k = i * 3; for (let q = 0; q < 3; q++) { d.pos[k + q] += d.vel[k + q] * dt; d.vel[k + q] *= Math.exp(-3 * dt); } if (d.a[i * 2] <= 0) d.pos[k + 1] = -999; } if (any) g.attributes.position.needsUpdate = g.attributes.a.needsUpdate = true; }); }
    const d = this.dustFx; for (let j = 0; j < n; j++) { const i = (d.i = (d.i + 1) % N), k = i * 3, a = Math.random() * TAU, v = speed * (0.4 + Math.random() * 0.8); d.pos[k] = p.x + Math.cos(a) * 0.08; d.pos[k + 1] = p.y + 0.06; d.pos[k + 2] = p.z + Math.sin(a) * 0.08; d.vel[k] = Math.cos(a) * v + dx; d.vel[k + 1] = 0.25 + Math.random() * 0.4 * speed; d.vel[k + 2] = Math.sin(a) * v + dz; d.a[i * 2] = 0.6 + Math.random() * 0.4; d.a[i * 2 + 1] = 0.7 + Math.random() * 0.6; }
  }
  rubble(x, z, r, n = 10) { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, d = r * (0.8 + Math.random() * 0.18), s = 0.2 + Math.random() * Math.random() * 1.1; this.place('rock' + (i % 3), x + Math.cos(a) * d, s * 0.12, z + Math.sin(a) * d, Math.random() * 6, s); } }
  /** Pooled burst particles used for every pickup, activation and pulse. */
  burst(p, color = null, n = 26, speed = 3) {
    if (!this.pulses) { const N = 420, g = new T.BufferGeometry(); this.bp = { N, i: 0, pos: new Float32Array(N * 3).fill(-999), vel: new Float32Array(N * 3), life: new Float32Array(N), col: new Float32Array(N * 3) }; g.setAttribute('position', new T.BufferAttribute(this.bp.pos, 3)); g.setAttribute('color', new T.BufferAttribute(this.bp.col, 3)); this.pulses = new T.Points(g, new T.PointsMaterial({ size: 0.13, map: softDot(), vertexColors: true, transparent: true, blending: T.AdditiveBlending, depthWrite: false })); this.pulses.frustumCulled = false; this.root.add(this.pulses);
      this.onTick((dt) => { const b = this.bp; let any = false; for (let i = 0; i < N; i++) if (b.life[i] > 0) { any = true; b.life[i] -= dt; const k = i * 3; for (let j = 0; j < 3; j++) { b.pos[k + j] += b.vel[k + j] * dt; b.vel[k + j] *= 1 - 2.2 * dt; b.col[k + j] *= 1 - 1.5 * dt; } if (b.life[i] <= 0) b.pos[k + 1] = -999; } if (any) { g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true; } }); }
    const b = this.bp, c = new T.Color(color ?? this.th.accent).multiplyScalar(2.2); for (let j = 0; j < Math.round(n * this.q.particles); j++) { const i = (b.i = (b.i + 1) % b.N), k = i * 3; V.randomDirection().multiplyScalar(speed * (0.4 + Math.random())); b.pos[k] = p.x; b.pos[k + 1] = p.y; b.pos[k + 2] = p.z; b.vel[k] = V.x; b.vel[k + 1] = V.y + 0.6; b.vel[k + 2] = V.z; b.life[i] = 0.6 + Math.random() * 0.8; b.col[k] = c.r; b.col[k + 1] = c.g; b.col[k + 2] = c.b; }
  }
  /** Tapered energy beam between two points; returns an object whose ends can move. */
  beam(color = null, r = 0.035) { const m = this.mesh(new T.CylinderGeometry(1, 1, 1, 10, 1, true), glowMat(color ?? this.th.accent, 2.6, { transparent: true, blending: T.AdditiveBlending, depthWrite: false })); m.visible = false; m.userData.set = (a, b, k = 1) => { m.visible = true; V.subVectors(b, a); const l = V.length(); m.position.copy(a).addScaledVector(V, 0.5); m.quaternion.setFromUnitVectors(T.Object3D.DEFAULT_UP, V.normalize()); m.scale.set(r * k, l, r * k); }; return m; }
  item(o) { const it = { r: 1.9, on: true, hold: 0, ...o }; this.items.push(it); return it; }
  update(dt, focus, cam) {
    for (const f of this.tick) f(dt); U.uFeet.value.copy(focus); if ((this.lodT -= dt) <= 0) { this.lodT = 0.25; this.lod(focus); } let near = null, nd = 1e9; for (const m of this.mirrors) { const d = Math.hypot(focus.x - m.x, focus.z - m.z) - m.r; if (d < nd) { nd = d; near = m; } } for (const m of this.mirrors) m.u.uReflI.value = damp(m.u.uReflI.value, m === near && nd < 4 && cam.y > m.y + 0.02 ? 1 : 0, 5, dt); this.env.update(focus, cam);
  }
}
