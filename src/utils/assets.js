import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
const FILES = { kit: 'models/kit.glb', aura: 'models/aura.glb', stone_a: 'textures/stone_a.webp', stone_n: 'textures/stone_n.webp', metal_a: 'textures/metal_a.webp', metal_n: 'textures/metal_n.webp', rough: 'textures/rough.webp', disc: 'textures/disc.webp' };
export const assets = { kit: {}, tex: {}, aura: null };
async function bytes(path) {
  const inl = globalThis.__ECHO_ASSETS?.[path]; // single-file build carries its assets inside the page
  if (inl) return Uint8Array.from(atob(inl), (c) => c.charCodeAt(0)).buffer;
  const r = await fetch(import.meta.env.BASE_URL + path); if (!r.ok) throw new Error(`Could not load ${path} (${r.status})`); return r.arrayBuffer();
}
/** Quantised attributes back to floats, with the node transform baked in, so pieces can be instanced freely. */
function unpack(mesh) {
  const g = new T.BufferGeometry(), src = mesh.geometry;
  for (const k of ['position', 'normal', 'uv', 'color']) { const a = src.attributes[k]; if (!a) continue; const n = k === 'uv' ? 2 : 3, out = k === 'color' ? new Uint8Array(a.count * 3) : new Float32Array(a.count * n), get = ['getX', 'getY', 'getZ'];
    for (let i = 0; i < a.count; i++) for (let j = 0; j < n; j++) out[i * n + j] = k === 'color' ? a[get[j]](i) * 255 : a[get[j]](i); g.setAttribute(k, new T.BufferAttribute(out, n, k === 'color')); }
  g.setIndex(src.index); mesh.updateWorldMatrix(true, false); g.applyMatrix4(mesh.matrixWorld); g.computeBoundingSphere(); return g;
}
export async function loadAssets(progress, maxAniso = 4) {
  const names = Object.keys(FILES); let n = 0; const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  await Promise.all(names.map(async (k) => {
    const b = await bytes(FILES[k]);
    if (k === 'kit' || k === 'aura') { const g = await loader.parseAsync(b, ''); if (k === 'aura') assets.aura = g.scene; else g.scene.traverse((o) => { if (o.isMesh) { const m = o.name.match(/^(.+)_(stone|metal|glow|leaf)$/); if (m) (assets.kit[m[1]] ??= {})[m[2]] = unpack(o); } }); }
    else { const t = new T.Texture(await createImageBitmap(new Blob([b], { type: 'image/webp' }), { imageOrientation: 'flipY' })); t.flipY = false; t.wrapS = t.wrapT = T.RepeatWrapping; if (k !== 'disc') t.repeat.set(40, 40); t.anisotropy = maxAniso; if (k.endsWith('_a')) t.colorSpace = T.SRGBColorSpace; t.needsUpdate = true; assets.tex[k] = t; }
    progress?.(++n / names.length);
  })); return assets;
}
