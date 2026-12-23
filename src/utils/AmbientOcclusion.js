import * as T from 'three';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
const VERT = 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }';
/** Contact shading: darkens creases and the ground right under things. It works at half size from the depth that the main
 *  pass has already drawn, so it costs no extra geometry, then is smoothed without bleeding across edges. */
export class AmbientOcclusionPass extends Pass {
  constructor(cam, radius = 0.6) {
    super(); this.cam = cam; this.rt = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, format: T.RGFormat, minFilter: T.NearestFilter, magFilter: T.NearestFilter, depthBuffer: false });
    this.ao = new T.ShaderMaterial({ uniforms: { tD: { value: null }, inv: { value: new T.Matrix4() }, proj: { value: new T.Matrix4() }, R: { value: radius }, px: { value: new T.Vector2() } }, vertexShader: VERT, depthTest: false, depthWrite: false, fragmentShader: `uniform sampler2D tD; uniform mat4 inv, proj; uniform float R; uniform vec2 px; varying vec2 u;
      vec3 at(vec2 q){ vec4 p = inv * vec4(vec3(q, texture2D(tD, q).x) * 2. - 1., 1.); return p.xyz / p.w; }
      void main(){ float d = texture2D(tD, u).x; if (d > .99995) { gl_FragColor = vec4(1., 1000., 0., 1.); return; } vec3 p = at(u); vec3 r = at(u + vec2(px.x, 0.)) - p, l = p - at(u - vec2(px.x, 0.)), t = at(u + vec2(0., px.y)) - p, b = p - at(u - vec2(0., px.y)); vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(t.z) < abs(b.z) ? t : b));
        float a0 = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), k = min(.5 * R * proj[1][1] / -p.z, .16), occ = 0.; vec2 asp = vec2(proj[0][0] / proj[1][1], 1.);
        for (int i = 0; i < 11; i++) { float f = (float(i) + .6) / 11., a = a0 + float(i) * 2.399963; vec3 v = at(u + vec2(cos(a), sin(a)) * asp * k * f) - p; float q = length(v) + 1e-4; occ += max(0., dot(n, v) / q - .12) * max(0., 1. - q * q / (R * R * 1.6)); }
        float ao = clamp(1. - occ / 11. * 2.6, 0., 1.); gl_FragColor = vec4(mix(ao, 1., smoothstep(30., 60., -p.z)), -p.z, 0., 1.); }` });
    this.mix = new T.ShaderMaterial({ uniforms: { tC: { value: null }, tA: { value: this.rt.texture }, sz: { value: new T.Vector2() } }, vertexShader: VERT, depthTest: false, depthWrite: false, fragmentShader: `uniform sampler2D tC, tA; uniform vec2 sz; varying vec2 u;
      void main(){ vec4 c = texture2D(tC, u); float z = texture2D(tA, u).y, s = 0., w = 0.; for (int x = -2; x <= 2; x++) for (int y = -2; y <= 2; y++) { vec2 a = texture2D(tA, u + vec2(x, y) * sz).xy; float k = exp(-abs(a.y - z) * 9. / (1. + z * .1)) + 1e-4; s += a.x * k; w += k; }
        float ao = s / w, l = max(c.r, max(c.g, c.b)); ao = mix(ao, 1., smoothstep(.9, 1.8, l)); gl_FragColor = vec4(c.rgb * mix(vec3(ao), vec3(1.), c.rgb * .35 * (1. - ao)), c.a); }` });
    this.q1 = new FullScreenQuad(this.ao); this.q2 = new FullScreenQuad(this.mix);
  }
  setSize(w, h) { const a = Math.max(1, w >> 1), b = Math.max(1, h >> 1); this.rt.setSize(a, b); this.mix.uniforms.sz.value.set(1 / a, 1 / b); this.ao.uniforms.px.value.set(1 / w, 1 / h); }
  render(r, write, read) { const U = this.ao.uniforms; U.tD.value = read.depthTexture; U.inv.value.copy(this.cam.projectionMatrixInverse); U.proj.value.copy(this.cam.projectionMatrix); r.setRenderTarget(this.rt); this.q1.render(r); this.mix.uniforms.tC.value = read.texture; r.setRenderTarget(this.renderToScreen ? null : write); this.q2.render(r); }
  dispose() { this.rt.dispose(); this.ao.dispose(); this.mix.dispose(); this.q1.dispose(); this.q2.dispose(); }
}
