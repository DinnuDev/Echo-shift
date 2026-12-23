import * as T from 'three';
import { U, skyMaterial } from './Materials.js';
/** Lighting rig: an HDR environment built from the chapter's palette, one shadowed key light, and a small fixed pool of
 *  point lights that move to wherever they matter, so shaders never recompile mid-game. */
export class Environment {
  constructor(renderer, scene) {
    this.r = renderer; this.scene = scene; this.hemi = new T.HemisphereLight('#fff', '#000', 0.6); this.key = new T.DirectionalLight('#fff', 2); this.key.shadow.bias = -0.0006; this.key.shadow.normalBias = 0.035; const c = this.key.shadow.camera; c.left = c.bottom = -13; c.right = c.top = 13; c.near = 1; c.far = 50;
    scene.add(this.hemi, this.key, this.key.target); this.pool = Array.from({ length: 5 }, () => { const l = new T.PointLight('#fff', 0, 14, 1.7); scene.add(l); return l; }); this.sources = [];
    this.sky = new T.Mesh(new T.SphereGeometry(220, 32, 20), skyMaterial('#000', '#000', '#000')); this.sky.frustumCulled = false; scene.add(this.sky); this.pm = new T.PMREMGenerator(renderer);
  }
  set(th) {
    this.theme = th; U.uAccent.value.set(th.accent); U.uSun.value.set(...th.key[2]).normalize(); U.uSunC.value.set(th.key[0]); this.hemi.color.set(th.hemi[0]); this.hemi.groundColor.set(th.hemi[1]); this.hemi.intensity = th.hemi[2]; this.key.color.set(th.key[0]); this.key.intensity = th.key[1]; this.dir = new T.Vector3(...th.key[2]).normalize();
    this.scene.fog = new T.FogExp2(th.fog[0], th.fog[1]); this.scene.background = new T.Color(th.fog[0]); U.uMoss.value.set(th.moss ?? '#4d8a4a'); this.sky.material.dispose(); this.sky.material = skyMaterial(...th.sky, { stars: th.stars, planet: th.planet?.[0], planetColor: th.planet?.[1], sun: th.key[2], sunColor: th.key[0] });
    const s = new T.Scene(); s.add(new T.Mesh(new T.SphereGeometry(10, 24, 16), skyMaterial(...(th.env ?? th.sky))));
    const panel = (col, k, p, w, h) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(col).multiplyScalar(k), side: T.DoubleSide })); m.position.set(...p); m.lookAt(0, 0, 0); s.add(m); };
    panel(th.key[0], 14, [2, 7, 3], 3.2, 3.2); panel(th.accent, 6, [-7, 1.5, -2], 1, 5); panel(th.accent, 5, [6, 0.5, -5], 0.8, 6); panel(th.key[0], 5, [0, 3, 8], 6, 0.7);
    this.rt?.dispose(); this.rt = this.pm.fromScene(s, 0.03); this.scene.environment = this.rt.texture; this.scene.environmentIntensity = th.envI ?? 0.55; s.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); this.sources = [];
  }
  add(x, y, z, color, intensity = 20, dist = 14) { const l = { p: new T.Vector3(x, y, z), color: new T.Color(color ?? this.theme.accent), intensity, dist }; this.sources.push(l); return l; }
  update(focus, cam) {
    this.sky.position.copy(cam); const k = this.key, snap = 26 / (k.shadow.mapSize.x || 1024); k.target.position.set(Math.round(focus.x / snap) * snap, Math.round(focus.y), Math.round(focus.z / snap) * snap); k.position.copy(k.target.position).addScaledVector(this.dir, 24);
    for (const s of this.sources) s.d = s.p.distanceToSquared(focus) / (s.intensity + 1); this.sources.sort((a, b) => a.d - b.d); this.pool.forEach((l, i) => { const s = this.sources[i]; if (!s) { l.intensity = 0; return; } l.position.copy(s.p); l.color.copy(s.color); l.distance = s.dist; l.intensity = s.intensity * Math.min(1, Math.max(0, 1.6 - Math.sqrt(s.p.distanceToSquared(focus)) / 34)); });
  }
}
