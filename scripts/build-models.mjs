// Finishes the models that build_blender.py makes: adds the sculpted figures, bakes ambient occlusion into
// the per-stone tints, skins AURA, and writes meshopt-compressed GLB files. Original work throughout.
import { readFileSync, writeFileSync, statSync } from 'node:fs';
import * as T from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MeshBVH } from 'three-mesh-bvh';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, meshopt, prune } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { polygonise, smin, smax, cone, ell, torusY, torusZ, len } from './sdf.mjs';

globalThis.FileReader = class { readAsArrayBuffer(b) { b.arrayBuffer().then((r) => { this.result = r; this.onloadend?.(); }); } readAsDataURL(b) { b.arrayBuffer().then((r) => { this.result = 'data:;base64,' + Buffer.from(r).toString('base64'); this.onloadend?.(); }); } };
const PI = Math.PI; const raw = JSON.parse(readFileSync(new URL('../.cache/raw.json', import.meta.url))); // rnd = (() => { let s = 11; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();


/* ---------- geometry from Blender ---------- */
const f32 = (b) => { const u = Buffer.from(b, 'base64'); return new Float32Array(u.buffer.slice(u.byteOffset, u.byteOffset + u.length)); };
function fromRaw(q) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(f32(q.p), 3)); g.setAttribute('normal', new T.BufferAttribute(f32(q.n), 3)); g.setAttribute('tint', new T.BufferAttribute(f32(q.c), 3)); g.userData.bind = q.bind; return g; }
const at = (g, p = [0, 0, 0], r = [0, 0, 0]) => { g = g.clone(); g.applyMatrix4(new T.Matrix4().compose(new T.Vector3(...p), new T.Quaternion().setFromEuler(new T.Euler(...r)), new T.Vector3(1, 1, 1))); return g; };
const tor = (R, r, n = 40) => new T.TorusGeometry(R, r, 5, n); const cyl = (a, b, h, n) => new T.CylinderGeometry(a, b, h, n, 1); const box = (w, h, d) => new T.BoxGeometry(w, h, d);
const shard = (w, h, d) => { const s = new T.Shape([[-w, 0], [w, 0], [w * 2.4, h * 0.65], [0, h], [-w * 2.4, h * 0.65]].map((p) => new T.Vector2(...p))); return new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 1 }).translate(0, 0, -d / 2); };
/** Reduces a sculpt to large planes and gives every plane one flat normal: cut stone rather than clay. */
function facet(g, target) { const [idx] = MeshoptSimplifier.simplify(new Uint32Array(g.index.array), g.attributes.position.array, 3, target * 3, 0.05); const h = new T.BufferGeometry(); h.setAttribute('position', g.attributes.position); h.setIndex(new T.BufferAttribute(idx, 1)); const o = h.toNonIndexed(); o.computeVertexNormals(); return o; }
await MeshoptSimplifier.ready;
const kit = {}; for (const [name, ms] of Object.entries(raw)) if (name !== 'aura') kit[name] = { parts: Object.fromEntries(Object.entries(ms).map(([k, l]) => [k, l.map(fromRaw)])) };
const piece = (name, parts) => { kit[name] = { parts }; };
{ // Statue of a Listener: robed, faceless, hand cupped to the ear, the other holding a disc
  const f = (x, y, z) => { const t = Math.max(0, Math.min(1, y / 2.4)); const a = Math.atan2(z, x); const fold = Math.sin(a * 11 + y * 1.2) * 0.02 * (1 - t) * (y < 2.2 ? 1 : 0);
    let d = (Math.hypot(x / 1.15, z / 0.85) - (0.56 - 0.3 * Math.pow(t, 0.8)) - fold) * 0.8; d = smax(d, y - 2.45, 0.2); d = smax(d, -y, 0.03);
    d = smin(d, ell(x, y, z, [0, 2.3, 0], [0.4, 0.3, 0.24]), 0.2); d = smin(d, ell(x, y, z, [0, 2.86, 0.03], [0.2, 0.3, 0.23]), 0.12);
    const hood = smax(ell(x, y, z, [0, 2.9, -0.03], [0.27, 0.38, 0.3]), -ell(x, y, z, [0, 2.84, 0.24], [0.2, 0.32, 0.24]), 0.03); d = smin(d, hood, 0.04);
    d = smin(d, smin(cone(x, y, z, [0.34, 2.32, 0], [0.62, 1.95, 0.16], 0.12, 0.09), cone(x, y, z, [0.62, 1.95, 0.16], [0.33, 2.72, 0.16], 0.1, 0.05), 0.05), 0.06);
    d = smin(d, smin(cone(x, y, z, [-0.34, 2.3, 0], [-0.5, 1.75, 0.14], 0.12, 0.1), cone(x, y, z, [-0.5, 1.75, 0.14], [-0.1, 1.7, 0.46], 0.11, 0.06), 0.05), 0.06); return d; };
  piece('statue', { stone: [at(facet(polygonise(f, [-0.9, -0.1, -0.8], [0.9, 3.5, 0.8], 0.045), 900), [0, 0.6, 0]), ...raw.plinth.stone.map(fromRaw)], metal: [at(cyl(0.3, 0.3, 0.05, 10), [-0.05, 2.4, 0.56], [PI / 2 - 0.35, 0, 0])], glow: [at(tor(0.2, 0.014, 20), [-0.05, 2.41, 0.6], [-0.35, 0, 0])] });
}
{ // The Unison: a colossal hollow mask, what remains of ten thousand voices
  const f = (x, y, z) => { const ax = Math.abs(x); let d = ell(x, y, z, [0, 0, 0], [1.05, 1.6, 0.75]); d = smax(d, -ell(x, y, z, [0, 0, -0.35], [0.95, 1.5, 0.75]), 0.05);
    d = smin(d, cone(x, y, z, [0, 0.75, 0.66], [0, -0.35, 0.84], 0.06, 0.13), 0.12); d = smin(d, cone(ax, y, z, [0.12, 0.62, 0.68], [0.75, 0.78, 0.36], 0.09, 0.05), 0.1);
    d = smax(d, -ell(ax, y, z, [0.42, 0.36, 0.7], [0.27, 0.12, 0.5]), 0.04); d = smax(d, -ell(x, y, z, [0, -0.82, 0.7], [0.2, 0.3, 0.5]), 0.05);
    for (let i = 0; i < 3; i++) d = smax(d, -(torusZ(x, y * 0.72, z, [0, 0.05, 0.45 - i * 0.22], 0.78 + i * 0.1, 0.018)), 0.02); return d; };
  piece('mask', { stone: [facet(polygonise(f, [-1.3, -1.9, -1.1], [1.3, 1.9, 1.2], 0.04), 2200)], metal: [at(shard(0.08, 1.7, 0.09), [0, 1.35, 0.2]), ...[-1, 1].flatMap((s) => [0.5, 0.95].map((a) => at(shard(0.06, 1.4, 0.08), [s * Math.sin(a) * 1.02, 1.5 * Math.cos(a), 0.1], [0, 0, -s * a])))], glow: [] }, { noGround: true });
  const m = (x, y, z) => { const ax = Math.abs(x); let d = ell(x, y, z, [0, 0, 0.02], [0.09, 0.055, 0.17]); d = smin(d, ell(ax, y, z, [0.17, 0.012 * Math.sin(ax * 9), -0.02], [0.2, 0.013, 0.1 - ax * 0.12]), 0.05); d = smin(d, cone(x, y, z, [0, 0, -0.14], [0, 0.01, -0.42], 0.022, 0.005), 0.04); return d; };
  piece('murmur', { stone: [], metal: [], glow: [facet(polygonise(m, [-0.42, -0.1, -0.48], [0.42, 0.1, 0.24], 0.03), 260)] }, { noGround: true });
}

/* ---------- baking and packing ---------- */
function prep(list) {
  if (!list?.length) return null;
  const out = list.map((g) => { g = g.index ? g.toNonIndexed() : g.clone(); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'tint'].includes(k)) g.deleteAttribute(k); if (!g.attributes.tint) g.setAttribute('tint', new T.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3)); g.morphAttributes = {}; return g; });
  const g = mergeGeometries(out);
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2); // world-scale box projection
  for (let i = 0; i < p.count; i += 3) { let a = 0, b = 0, c = 0; for (let j = 0; j < 3; j++) { a += Math.abs(n.getX(i + j)); b += Math.abs(n.getY(i + j)); c += Math.abs(n.getZ(i + j)); }
    for (let j = i; j < i + 3; j++) { const x = p.getX(j), y = p.getY(j), z = p.getZ(j); const [u, v] = a > b && a > c ? [z, y] : b > c ? [x, z] : [x, y]; uv[j * 2] = (u * 0.42) / 40 + 0.5; uv[j * 2 + 1] = (v * 0.42) / 40 + 0.5; } }
  g.setAttribute('uv', new T.BufferAttribute(uv, 2)); return g;
}
const MATS = ['stone', 'metal', 'glow', 'leaf'], NO_GROUND = new Set(['doorTop', 'doorBottom', 'pylonHead', 'island', 'ring', 'spire', 'isle', 'mask', 'murmur', 'vine', 'rib']);
const TINT_RANGE = 200; // leaves headroom, so a tint of 1.27 still fits in a byte
const DIRS = Array.from({ length: 40 }, (_, i) => { const y = 1 - (i + 0.5) / 40, r = Math.sqrt(1 - y * y), a = i * 2.39996; return new T.Vector3(Math.cos(a) * r, y, Math.sin(a) * r); });
function bakeAO(geos, ground, reach) {
  const solid = Object.values(geos).filter(Boolean).map((g) => { const h = new T.BufferGeometry(); h.setAttribute('position', g.attributes.position.clone()); return h; });
  if (ground) { const pl = new T.PlaneGeometry(20, 20).rotateX(-PI / 2).toNonIndexed(); const h = new T.BufferGeometry(); h.setAttribute('position', pl.attributes.position); solid.push(h); }
  const bvh = new MeshBVH(mergeGeometries(solid)); const ray = new T.Ray(), N = new T.Vector3(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), cache = new Map();
  for (const g of Object.values(geos)) { if (!g) continue; const p = g.attributes.position, n = g.attributes.normal, col = new Uint8Array(p.count * 4);
    for (let i = 0; i < p.count; i++) { N.fromBufferAttribute(n, i); const key = [p.getX(i), p.getY(i), p.getZ(i), N.x, N.y, N.z].map((v) => v.toFixed(2)).join(); let ao = cache.get(key);
      if (ao === undefined) { q.setFromUnitVectors(up, N); let occ = 0, w = 0; for (const d of DIRS) { ray.direction.copy(d).applyQuaternion(q); ray.origin.fromBufferAttribute(p, i).addScaledVector(N, 0.012); const h = bvh.raycastFirst(ray, T.DoubleSide); if (h && h.distance < reach) occ += d.y * (1 - h.distance / reach); w += d.y; } ao = Math.pow(1 - occ / w, 1.35); cache.set(key, ao); }
      const v = 0.3 + 0.7 * ao, t = g.attributes.tint; for (let c = 0; c < 3; c++) col[i * 4 + c] = Math.min(255, Math.round(TINT_RANGE * v * t.array[i * 3 + c])); col[i * 4 + 3] = 255; } g.deleteAttribute('tint');
    g.setAttribute('color', new T.BufferAttribute(col, 4, true)); }
}
async function pack(scene, file) {
  const buf = await new GLTFExporter().parseAsync(scene, { binary: true, onlyVisible: false });
  await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
  const doc = await io.readBinary(new Uint8Array(buf));
  await doc.transform(weld(), prune({ keepAttributes: true, keepLeaves: true, keepExtras: true }), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizeTexcoord: 16, quantizePosition: 14, quantizeNormal: 8 }));
  writeFileSync(new URL('../public/models/' + file, import.meta.url), await io.writeBinary(doc));
  console.log(file, (statSync(new URL('../public/models/' + file, import.meta.url)).size / 1024).toFixed(0) + ' KB');
}
const mats = Object.fromEntries(['stone', 'metal', 'glow', 'leaf', 'suit', 'plate', 'coat', 'glass', 'light', 'trim'].map((n) => [n, new T.MeshStandardMaterial({ name: n })]));
{
  const scene = new T.Scene(); let tris = 0;
  for (const [name, { parts }] of Object.entries(kit)) {
    const geos = {}; for (const k of MATS) geos[k] = prep(parts[k]);
    bakeAO(geos, !NO_GROUND.has(name), ['spire', 'isle'].includes(name) ? 5 : 1.1);
    for (const [k, g] of Object.entries(geos)) if (g) { const m = new T.Mesh(g, mats[k]); m.name = `${name}_${k}`; scene.add(m); tris += g.attributes.position.count / 3; }
  }
  console.log('kit triangles', tris); await pack(scene, 'kit.glb');
}

/* ---------- AURA ---------- */
{
  const J = { hips: [0, 0.93, 0], spine: [0, 1.08, 0], chest: [0, 1.24, 0], head: [0, 1.5, 0.01] };
  for (const [s, k] of [['L', 1], ['R', -1]]) Object.assign(J, { ['armU' + s]: [0.17 * k, 1.385, -0.005], ['armF' + s]: [0.315 * k, 1.165, -0.01], ['hand' + s]: [0.445 * k, 0.975, 0.01], ['legU' + s]: [0.088 * k, 0.9, 0], ['legL' + s]: [0.1 * k, 0.49, 0.008], ['foot' + s]: [0.106 * k, 0.09, -0.015] });
  const parent = { spine: 'hips', chest: 'spine', head: 'chest' }; for (const s of 'LR') Object.assign(parent, { ['armU' + s]: 'chest', ['armF' + s]: 'armU' + s, ['hand' + s]: 'armF' + s, ['legU' + s]: 'hips', ['legL' + s]: 'legU' + s, ['foot' + s]: 'legL' + s });
  const tips = { hips: [0, 1.02, 0], spine: J.chest, chest: [0, 1.4, 0], head: [0, 1.72, 0.01] }; for (const s of 'LR') { const k = s === 'L' ? 1 : -1; Object.assign(tips, { ['armU' + s]: J['armF' + s], ['armF' + s]: J['hand' + s], ['hand' + s]: [0.5 * k, 0.89, 0.03], ['legU' + s]: J['legL' + s], ['legL' + s]: J['foot' + s], ['foot' + s]: [0.115 * k, 0.03, 0.15] }); }
  const names = Object.keys(J), bones = {}; for (const n of names) { bones[n] = new T.Bone(); bones[n].name = n; } for (const n of names) { const p = parent[n]; bones[n].position.set(...J[n].map((v, i) => v - (p ? J[p][i] : 0))); if (p) bones[p].add(bones[n]); }
  const group = new T.Group(); group.name = 'AURA'; group.add(bones.hips); group.updateMatrixWorld(true); const skel = new T.Skeleton(names.map((n) => bones[n]));
  const seg = (p, a, b) => { const d = b.map((v, i) => v - a[i]), t = Math.max(0, Math.min(1, p.reduce((s, v, i) => s + (v - a[i]) * d[i], 0) / d.reduce((s, v) => s + v * v, 0))); return Math.hypot(...p.map((v, i) => v - a[i] - d[i] * t)); };
  // Each part names its bone. "auto" parts blend across joints by distance; the coat follows hips and thighs.
  const weights = (v, bind) => { if (!['auto', 'coat'].includes(bind)) return [[names.indexOf(bind), 1]];
    const w = names.map((n, j) => { if ((n.endsWith('L') && v[0] < -0.02) || (n.endsWith('R') && v[0] > 0.02)) return [j, 0]; if (bind === 'coat' && !/^(hips|spine|legU)/.test(n)) return [j, 0]; let d = seg(v, J[n], tips[n]); if (bind === 'coat' && n.startsWith('legU')) d *= v[1] < 0.95 ? 0.75 : 2; if (/^arm/.test(n) && Math.abs(v[0]) < 0.13) d *= 2.2; return [j, 1 / Math.pow(d + 0.012, 5)]; }).sort((a, b) => b[1] - a[1]).slice(0, 4); const t = w.reduce((s, x) => s + x[1], 0); return w.map(([j, x]) => [j, x / t]); };
  const flat = {}; for (const [k, list] of Object.entries(raw.aura)) { const gs = list.map(fromRaw), g = prep(gs), si = [], sw = []; for (const q of gs) { const p = q.attributes.position; for (let i = 0; i < p.count; i++) { const w = weights([p.getX(i), p.getY(i), p.getZ(i)], q.userData.bind); for (let c = 0; c < 4; c++) { si.push(w[c]?.[0] ?? 0); sw.push(w[c]?.[1] ?? 0); } } } g.userData.skin = [si, sw]; flat[k] = g; } bakeAO(flat, false, 0.16);
  for (const [k, g] of Object.entries(flat)) { g.setAttribute('skinIndex', new T.BufferAttribute(new Uint16Array(g.userData.skin[0]), 4)); g.setAttribute('skinWeight', new T.BufferAttribute(new Float32Array(g.userData.skin[1]), 4)); g.userData = {}; const m = new T.SkinnedMesh(g, mats[k]); m.name = 'aura_' + k; group.add(m); m.bind(skel, new T.Matrix4()); console.log(' aura', k, g.attributes.position.count / 3); }
  const scene = new T.Scene(); scene.add(group); await pack(scene, 'aura.glb');
}
