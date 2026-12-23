import * as T from 'three';
import { assets } from '../utils/assets.js';
/** Uniforms shared by the whole world. uPulse is the travelling sound wave that lights every surface it crosses. */
export const U = { uTime: { value: 0 }, uAccent: { value: new T.Color('#7ee2d0') }, uPulse: { value: new T.Vector4(0, -999, 0, 0) }, uPulseI: { value: 0 }, uLife: { value: 0.35 }, uMoss: { value: new T.Color('#4d8a4a') }, uFeet: { value: new T.Vector3(0, -999, 0) }, uSun: { value: new T.Vector3(0, 1, 0) }, uSunC: { value: new T.Color('#fff') } };
const VERT_DECL = 'varying vec3 vW;\n', VERT = `#include <project_vertex>
  { vec4 w0 = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    w0 = instanceMatrix * w0;
  #endif
    vW = (modelMatrix * w0).xyz; }`;
const ECHO = `varying vec3 vW; uniform vec4 uPulse; uniform float uPulseI, uTime, uLife; uniform vec3 uAccent;
  vec3 echo(){ float d = distance(vW, uPulse.xyz), x = uPulse.w - d; if (x <= 0.0 || uPulseI < 0.002) return vec3(0.0); float ring = smoothstep(0.0, 0.12, x) * exp(-x * 1.1) * uPulseI;
    float lines = smoothstep(0.75, 1.0, sin(d * 9.0)) + smoothstep(0.86, 1.0, sin(vW.y * 12.0)) * 0.6; return uAccent * ring * (0.35 + 1.5 * lines); }\n`;
export function echoPatch(m, extra) {
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, U, extra?.uniforms); s.vertexShader = VERT_DECL + (extra?.vertDecl ?? '') + s.vertexShader.replace('#include <project_vertex>', VERT + (extra?.vert ?? '')); s.fragmentShader = ECHO + (extra?.fragDecl ?? '') + s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight += echo();\n#include <opaque_fragment>'); extra?.patch?.(s); };
  m.customProgramCacheKey = () => 'echo' + (extra?.key ?? ''); return m;
}
let lib = null, fine = true;
/** The second layer of close-up relief is skipped on the lightest settings. */
export function setFine(on) { fine = on; if (lib) for (const m of [lib.stone, lib.metal]) { on ? (m.defines.FINE = '') : delete m.defines.FINE; m.needsUpdate = true; } }
const fineOn = (m) => { if (fine) m.defines.FINE = ''; return m; };
export function materials() {
  if (lib) return lib; const t = assets.tex;
  const chan = (m, c) => echoPatch(m, { key: c, patch: (s) => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
    #ifdef FINE
    float nearK = 1.0 - smoothstep(4.0, 16.0, length(vViewPosition)); vec3 fineN = texture2D(normalMap, vNormalMapUv * ${c === 'r' ? '4.3' : '3.1'}).xyz * 2.0 - 1.0; ${c === 'r' ? 'float drift = texture2D(map, vMapUv * 0.17).g; diffuseColor.rgb *= 0.62 + 0.46 * drift + nearK * 0.35 * (texture2D(map, vMapUv * 4.3).g - 0.86);' : ''}
    #endif`)
    .replace('#include <normal_fragment_maps>', T.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;', 'mapN.xy *= normalScale;\n#ifdef FINE\nmapN.xy += fineN.xy * nearK * 0.55;\n#endif')).replace('#include <roughnessmap_fragment>', `float roughnessFactor = roughness; vec3 packed0 = texture2D(roughnessMap, vRoughnessMapUv).rgb; roughnessFactor *= packed0.${c};`).replace('#include <metalnessmap_fragment>', c === 'g' ? 'float metalnessFactor = metalness * packed0.b;' : '#include <metalnessmap_fragment>'); } });
  const stone = chan(new T.MeshStandardMaterial({ map: t.stone_a, normalMap: t.stone_n, roughnessMap: t.rough, vertexColors: true, color: '#8d9a98', normalScale: new T.Vector2(1.1, 1.1), envMapIntensity: 0.75 }), 'r');
  const metal = chan(new T.MeshStandardMaterial({ map: t.metal_a, normalMap: t.metal_n, roughnessMap: t.rough, vertexColors: true, metalness: 1, color: '#d9b67c', envMapIntensity: 1.5 }), 'g');
  const glow = new T.MeshBasicMaterial({ color: '#fff', vertexColors: true });
  const leaf = echoPatch(new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.62, envMapIntensity: 0.55 }), { key: 'leaf', vertDecl: 'uniform float uTime; uniform vec3 uFeet;\n', fragDecl: 'uniform vec3 uSun, uSunC;\n', patch: (s) => { // sways more the further it is from its root, and lets a little light through
    s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 root = vec3(0.0);
      #ifdef USE_INSTANCING
        root = instanceMatrix[3].xyz;
      #endif
      float bend = min(abs(position.y), 1.3); bend *= bend * 0.05; float flut = smoothstep(0.5, 2.5, abs(position.y)) * 0.014; vec3 fp = position * 7.0 + root; transformed += sin(uTime * 2.6 + fp.zxy) * flut; // a slow sway, and a flutter in every leaf
      #ifdef USE_INSTANCING
        { vec3 wp = (instanceMatrix * vec4(position, 1.0)).xyz; vec2 away = wp.xz - uFeet.xz; float l = length(away); float k = (1.0 - smoothstep(0.1, 0.75, l)) * step(abs(root.y - uFeet.y), 0.5) * min(max(position.y, 0.0), 0.55); // growth parts around her feet
          transformed += (transpose(mat3(instanceMatrix)) * vec3(away.x / max(l, 0.05) * k * 0.85, -k * 0.45, away.y / max(l, 0.05) * k * 0.85)) / dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz); }
      #endif
      transformed.x += sin(uTime * 1.5 + root.x * 0.7 + root.z * 0.5 + position.y) * bend; transformed.z += cos(uTime * 1.2 + root.z * 0.8) * bend * 0.7;`);
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = gl_FrontFacing ? 1.0 : -1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;').replace('outgoingLight += echo();', 'float thru = pow(clamp(dot(-normalize(vViewPosition), (viewMatrix * vec4(uSun, 0.0)).xyz), 0.0, 1.0), 3.0); outgoingLight += echo() + diffuseColor.rgb * (0.1 + uSunC * 0.2 * thru * vec3(1.15, 1.1, 0.6));'); } });
  fineOn(stone); fineOn(metal); lib = { stone, metal, glow, leaf }; return lib;
}
/** A round floor with bronze inlay, engraved grooves and glyphs that light up as the chamber comes back to life. */
export function floorMaterial({ disc = true, tile = 0.3, color = '#7d8785' } = {}) {
  const t = assets.tex, own = { uDisc: { value: t.disc }, uRefl: { value: null }, uReflM: { value: new T.Matrix4() }, uReflI: { value: 0 }, uTile: { value: tile }, uMoss: U.uMoss };
  const m = new T.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0, envMapIntensity: 0.9 }); fineOn(m); m.userData.u = own;
  return echoPatch(m, { key: 'floor' + disc, uniforms: { ...own, uSA: { value: t.stone_a }, uSN: { value: t.stone_n } }, vertDecl: 'varying vec2 vD; varying vec4 vR; uniform mat4 uReflM;\n', vert: '\n vD = uv; vR = uReflM * vec4(transformed, 1.0);',
    fragDecl: 'varying vec2 vD; varying vec4 vR; uniform sampler2D uDisc, uRefl, uSA, uSN; uniform float uReflI, uTile; uniform vec3 uMoss; vec3 gD; vec3 gN; float gM, gTuft; float mh(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); } float mn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mh(i), mh(i + vec2(1, 0)), f.x), mix(mh(i + vec2(0, 1)), mh(i + vec2(1, 1)), f.x), f.y); }\n',
    patch: (s) => { s.fragmentShader = s.fragmentShader
      .replace('#include <map_fragment>', `vec2 st = vW.xz * uTile; gN = texture2D(uSN, st * 1.0).xyz * 2.0 - 1.0; gD = ${disc ? 'texture2D(uDisc, vD).rgb' : 'vec3(0.0)'}; diffuseColor.rgb *= texture2D(uSA, st).rgb * (1.0 - 0.75 * gD.g); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.55, 0.27), gD.r); float rim = length(vD - 0.5) * 2.0; float grow = mn(vW.xz * 0.55) * 0.62 + mn(vW.xz * 2.3) * 0.26 + ${disc ? 'smoothstep(0.35, 1.0, rim) * 0.42' : '0.12'}; \n#ifdef FINE\nfloat tuft = mn(vW.xz * 23.0) * 0.6 + mn(vW.xz * 61.0) * 0.4;\n#else\nfloat tuft = mn(vW.xz * 23.0);\n#endif\n gM = smoothstep(0.63, 0.74, grow + (tuft - 0.5) * 0.13 - gD.r * 0.05); float deep = smoothstep(0.66, 0.95, grow); gTuft = tuft * gM;
        \n#ifdef FINE\ndiffuseColor.rgb *= mix(0.72, 1.12, mn(vW.xz * 0.9 + 7.0));\n#endif\n diffuseColor.rgb = mix(diffuseColor.rgb, uMoss * (0.3 + 0.75 * tuft) * mix(vec3(1.15, 1.1, 0.8), vec3(0.8, 0.95, 0.9), deep), gM * 0.94); gD *= 1.0 - gM;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(roughness + 0.12 * gN.x, 0.3, gD.r), 1.0, gM);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gD.r;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize(normal + (viewMatrix * vec4(gN.x, 0.0, gN.y, 0.0)).xyz * 0.3 * (1.0 - gM));\n#ifdef FINE\n { float hh = gD.r * 0.006 - gD.g * 0.012 + gTuft * 0.035; vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float dt0 = dot(sx, r1); vec3 gr = sign(dt0) * (dFdx(hh) * r1 + dFdy(hh) * r2); normal = normalize(abs(dt0) * normal - gr * (1.0 - smoothstep(6.0, 22.0, length(vViewPosition)))); }\n#endif')
      .replace('outgoingLight += echo();', `outgoingLight = min(outgoingLight, vec3(0.9)); outgoingLight += echo();
        float rr = length(vD - 0.5) * 2.0; outgoingLight += uAccent * gD.b * (0.25 + uLife * 2.2 * (0.6 + 0.4 * sin(rr * 16.0 - uTime * 1.6)));
        if (uReflI > 0.0) { vec2 ruv = vR.xy / vR.w + gN.xy * 0.012; vec3 rc = (texture2D(uRefl, ruv).rgb * 2.0 + texture2D(uRefl, ruv + vec2(0.004, 0.006)).rgb + texture2D(uRefl, ruv - vec2(0.004, 0.006)).rgb) * 0.25; float fr = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 3.0); outgoingLight += min(rc, vec3(3.0)) * uReflI * (1.0 - gM) * (0.1 + 0.75 * fr) * (0.65 + 0.6 * gD.r); }`); } });
}
/** A soft edge light, so AURA reads clearly against any background. */
export function rimPatch(m, k = 0.35) { m.onBeforeCompile = (s) => { Object.assign(s.uniforms, U); s.fragmentShader = 'uniform vec3 uAccent, uSunC;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `outgoingLight += mix(uAccent, uSunC, 0.5) * pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 3.2) * ${k.toFixed(2)};\n#include <opaque_fragment>`); }; m.customProgramCacheKey = () => 'rim' + k; return m; }
export const glowMat = (color, k = 1.8, opt = {}) => new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(k), ...opt });
export function hologramMaterial(color, opt = {}) {
  return new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { uTime: U.uTime, c: { value: new T.Color(color) }, a: { value: opt.a ?? 1 } },
    vertexShader: 'varying vec3 n, v; varying vec3 w; void main(){ vec4 m = modelMatrix * vec4(position,1.); w = m.xyz; n = normalize(mat3(modelMatrix) * normal); v = normalize(cameraPosition - w); gl_Position = projectionMatrix * viewMatrix * m; }',
    fragmentShader: 'uniform float uTime, a; uniform vec3 c; varying vec3 n, v, w; void main(){ float f = pow(1. - abs(dot(normalize(n), normalize(v))), 1.6); float s = .6 + .4 * sin(w.y * 70. - uTime * 5.); float g = step(.985, fract(sin(floor(w.y * 14. + uTime * 3.)) * 437.5)); gl_FragColor = vec4(c * (f * 1.6 + .22) * (s + g), a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
}
export function shaftMaterial(color, k = 0.16) {
  return new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { uTime: U.uTime, c: { value: new T.Color(color) }, k: { value: k } },
    vertexShader: 'varying vec2 u; varying vec3 n, v; void main(){ u = uv; vec4 m = modelMatrix * vec4(position,1.); n = normalize(mat3(modelMatrix)*normal); v = normalize(cameraPosition - m.xyz); gl_Position = projectionMatrix * viewMatrix * m; }',
    fragmentShader: 'uniform float uTime, k; uniform vec3 c; varying vec2 u; varying vec3 n, v; void main(){ float e = pow(abs(dot(normalize(n), normalize(v))), 1.7); float b = .7 + .3 * sin(u.x * 50. + uTime * .3) * sin(u.x * 23. - uTime * .2); gl_FragColor = vec4(c * e * b * k * smoothstep(0., .35, u.y) * (.35 + .65 * u.y), 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
}
/** Painted sky: three-colour gradient, soft cloud shelves, sun glow, stars, and a ringed planet. */
export function skyMaterial(top, mid, low, o = {}) {
  const { stars = 0, planet = 0, planetColor = '#fff', sun = [0, 1, 0], sunColor = '#fff' } = o;
  return new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: { uTime: U.uTime, a: { value: new T.Color(top) }, b: { value: new T.Color(mid) }, d: { value: new T.Color(low) }, s: { value: stars }, pk: { value: planet }, pc: { value: new T.Color(planetColor) }, pd: { value: new T.Vector3(0.5, 0.34, -0.8).normalize() }, sd: { value: new T.Vector3(...sun).normalize() }, sc: { value: new T.Color(sunColor) } },
    vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); gl_Position.z = gl_Position.w * .99999; }',
    fragmentShader: `uniform float uTime, s, pk; uniform vec3 a, b, d, pc, pd, sd, sc; varying vec3 p;
    float h(vec3 q){ return fract(sin(dot(q, vec3(12.98,78.23,37.71))) * 43758.5); } float n(vec3 q){ vec3 i=floor(q), f=fract(q); f=f*f*(3.-2.*f); return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
    void main(){ vec3 q = normalize(p); float y = q.y; vec3 c = y > 0. ? mix(b, a, pow(min(1., y * 1.25), .62)) : mix(b, d, pow(-y, .5));
      if (s > 0.) { vec3 g = floor(q * 190.); c += s * step(.9972, h(g)) * h(g + 3.) * (.5 + .5 * sin(uTime * 2. + h(g) * 40.)) * smoothstep(.05, .5, y); }
      if (pk > 0.) { vec3 r = normalize(cross(vec3(0,1,0), pd)), u = cross(pd, r); float f = dot(q, pd); if (f > 0.) { vec2 v = vec2(dot(q, r), dot(q, u)) / f / pk; float l = length(v); vec2 w = vec2(v.x * .94 + v.y * .34, (v.y * .94 - v.x * .34) * 4.6); float rl = length(w); float ring = smoothstep(1.32, 1.36, rl) * smoothstep(2.15, 2.1, rl) * (.55 + .45 * step(.5, fract(rl * 4.3))) * (1. - smoothstep(1.66, 1.69, rl) * smoothstep(1.76, 1.73, rl)); bool front = w.y < 0.;
        float disc = smoothstep(1., .985, l); vec3 N = vec3(v, sqrt(max(0., 1. - l * l))); float lit = clamp(dot(N, normalize(vec3(-.55, .6, .5))), 0., 1.); float band = .88 + .12 * sin((v.y * .94 - v.x * .34) * 17. + sin(v.x * 3.) * .8); vec3 pcol = mix(c * .8, pc * band, .42 + .56 * lit); if (!front) c = mix(c, pc, ring * .5); c = mix(c, pcol, disc * .9); if (front) c = mix(c, pc * 1.04, ring * .62); } }
      float sg = max(0., dot(q, sd)); c += sc * (pow(sg, 5.) * .12 + pow(sg, 90.) * .4);
      vec3 cq = vec3(q.x * 3.2 + uTime * .004, y * 11., q.z * 3.2); float cl = n(cq) * .52 + n(cq * 2.3) * .26 + n(cq * 5.1) * .14 + n(cq * 11.) * .08; float shelf = smoothstep(.44, .7, cl) * smoothstep(-.32, -.02, y) * smoothstep(.5, .1, y); float lit = smoothstep(.0, .22, cl - n(cq * 2.3 + vec3(.0, .55, .0)) * .26 - .3); c = mix(c, mix(b * .82, mix(b, vec3(1.), .55), lit), shelf * .55);
      gl_FragColor = vec4(min(c, vec3(.96)), 1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
}
