// render3d/post.js — post-processing. The scene is drawn without water, copied with its depth, then the water is drawn over
// it bending that copy. The same copy gives contact shadows (SSAO) and sun shafts. Then bloom, colour grading, vignette.
import * as THREE from '../../../vendor/three.module.min.js';
import { U } from './mats.js';
import { WATER_LAYER } from './world3d.js';
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), sc = new THREE.Scene();
sc.add(quad); quad.frustumCulled = false;
const VS = 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const mk = (fs, uniforms) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 v; uniform sampler2D t;\n' + fs, uniforms: { t: { value: null }, ...uniforms }, depthTest: false, depthWrite: false });
const bright = mk('void main(){ vec3 c = texture2D(t, v).rgb; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(min(c, vec3(4.)) * smoothstep(.85, 1.5, l), 1.); }');
const blur = mk('uniform vec2 d; void main(){ vec3 c = texture2D(t, v).rgb * .227; c += (texture2D(t, v + d * 1.385).rgb + texture2D(t, v - d * 1.385).rgb) * .316; c += (texture2D(t, v + d * 3.231).rgb + texture2D(t, v - d * 3.231).rgb) * .0703; gl_FragColor = vec4(c, 1.); }', { d: { value: new THREE.Vector2() } });
const copy = mk('uniform highp sampler2D dep; uniform vec2 nf; void main(){ float z = texture2D(dep, v).r * 2. - 1.; gl_FragColor = vec4(texture2D(t, v).rgb, 2. * nf.x * nf.y / (nf.y + nf.x - z * (nf.y - nf.x))); }', { dep: { value: null }, nf: { value: new THREE.Vector2(.08, 140) } });
const shaft = mk('uniform vec2 sun; void main(){ vec2 d = (sun - v) / 18., p = v; float s = 0., w = 1.; for (int i = 0; i < 18; i++) { p += d; vec4 q = texture2D(t, p); s += step(100., q.a) * w * step(0., p.y) * step(p.y, 1.) * step(0., p.x) * step(p.x, 1.); w *= .93; } gl_FragColor = vec4(vec3(s / 10.4), 1.); }', { sun: { value: new THREE.Vector2() } });
const grade = mk(`uniform sampler2D b1, b2, ray; uniform highp sampler2D dep; uniform vec3 shadow, light, rayCol; uniform vec2 px; uniform float hurt, taps;
float lum(vec3 c){ return dot(c, vec3(.3, .59, .11)); }
vec3 smooth_(vec2 u){                                                                                 // soften stair-steps along edges (FXAA)
  vec3 m = texture2D(t, u).rgb, a = texture2D(t, u + px * vec2(-.7, -.7)).rgb, b = texture2D(t, u + px * vec2(.7, -.7)).rgb, c = texture2D(t, u + px * vec2(-.7, .7)).rgb, d = texture2D(t, u + px * vec2(.7, .7)).rgb;
  float la = lum(a), lb = lum(b), lc = lum(c), ld = lum(d), lo = min(min(la, lb), min(lc, ld)), hi = max(max(la, lb), max(lc, ld)); if (hi - lo < .06 * (hi + .15)) return m;
  vec2 g = vec2(-((la + lb) - (lc + ld)), (la + lc) - (lb + ld)); g = clamp(g / (min(abs(g.x), abs(g.y)) + .1 * (hi + .05)), -4., 4.) * px;
  return mix(m, .5 * (texture2D(t, u - g * .17).rgb + texture2D(t, u + g * .17).rgb), .85); }
float contact(vec2 u){                                                                                // is this point tucked in beside something nearer?
  float d = texture2D(dep, u).a; if (d > 26.) return 1.; float o = 0., r = clamp(.33 / d, .004, .09);
  for (int i = 0; i < 6; i++) { if (float(i) >= taps) break; float a = .3 + float(i) * 1.047 * .5, k = r * (.35 + .13 * float(i)); vec2 e = vec2(cos(a), sin(a) * px.y / px.x) * k; float p = texture2D(dep, u + e).a, q = texture2D(dep, u - e).a, m = 2. / (1. / p + 1. / q), x = d - m; o += smoothstep(.015, .16, x) * (1. - smoothstep(.45, 1.2, x)); }
  return 1. - .78 / taps * o * smoothstep(26., 12., d); }
void main(){ vec3 c = smooth_(v) * contact(v) + rayCol * texture2D(ray, v).r + texture2D(b1, v).rgb * .55 + texture2D(b2, v).rgb * .6;
  c = (c * (2.51 * c * .8 + .03)) / (c * (2.43 * c * .8 + .59) + .14) * 1.12;                       // filmic curve: bright things roll off instead of clipping
  float l = dot(c, vec3(.3, .59, .11));
  c = mix(vec3(l), c, 1.18); c *= mix(shadow, light, smoothstep(.0, .6, l));                          // split toning: cool shadows, warm lights
  vec2 q = v - .5; float vg = smoothstep(.95, .25, length(q * vec2(1., .9)));
  c *= mix(.62, 1., vg); c = mix(c, vec3(.55, .02, .08), hurt * (1. - vg));
  gl_FragColor = vec4(c, 1.);
  #include <colorspace_fragment>
}`, { b1: { value: null }, b2: { value: null }, shadow: { value: new THREE.Color() }, light: { value: new THREE.Color() }, hurt: { value: 0 }, taps: { value: 6 }, ray: { value: null }, dep: { value: null }, rayCol: { value: new THREE.Color() }, px: { value: new THREE.Vector2() } });
let main = null, back = null, rays = null, a = [], b = [], w = 0, h = 0;
const SUN = new THREE.Vector3(), LOOK = new THREE.Vector3();
const rt = (x, y, depth) => new THREE.WebGLRenderTarget(Math.max(1, x | 0), Math.max(1, y | 0), { type: THREE.HalfFloatType, depthBuffer: depth, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
export function sizePost(gl) {
  const s = gl.getDrawingBufferSize(new THREE.Vector2()); if (s.x === w && s.y === h) return;
  w = s.x; h = s.y; for (const r of [main, back, rays, ...a, ...b]) if (r) r.dispose();
  main = rt(w, h, true); main.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); back = rt(w / 2, h / 2); rays = rt(w / 6, h / 6); a = [rt(w / 4, h / 4), rt(w / 4, h / 4)]; b = [rt(w / 12, h / 12), rt(w / 12, h / 12)];
}
function pass(gl, mat, from, to) { mat.uniforms.t.value = from; quad.material = mat; gl.setRenderTarget(to); gl.render(sc, cam); }
export function renderPost(gl, scene, camera, night, hurt, best) {
  sizePost(gl);
  const g = grade.uniforms;
  camera.layers.set(0); gl.setRenderTarget(main); gl.render(scene, camera);
  copy.uniforms.dep.value = main.depthTexture; copy.uniforms.nf.value.set(camera.near, camera.far); pass(gl, copy, main.texture, back);
  U.uBack.value = back.texture; U.uRes.value.set(w, h); U.uProj.value.copy(camera.projectionMatrix); U.uRefr.value = 1;
  const auto = gl.autoClear, sh = gl.shadowMap.autoUpdate;
  gl.autoClear = gl.shadowMap.autoUpdate = false; camera.layers.set(WATER_LAYER); gl.setRenderTarget(main); gl.render(scene, camera); camera.layers.set(0); gl.autoClear = auto; gl.shadowMap.autoUpdate = sh;
  // sun shafts, when the sun is somewhere in front of us
  const facing = camera.getWorldDirection(LOOK).dot(U.uSun.value), on = night < .8 && facing > .05;
  if (on) { SUN.copy(U.uSun.value).multiplyScalar(60).add(camera.position).project(camera); shaft.uniforms.sun.value.set(SUN.x * .5 + .5, SUN.y * .5 + .5); pass(gl, shaft, back.texture, rays); }
  g.taps.value = best ? 6 : 3; g.rayCol.value.copy(U.uSunCol.value).multiplyScalar(on ? .3 * Math.min(1, facing * 1.6) : 0); g.ray.value = rays.texture; g.dep.value = back.texture; g.px.value.set(1 / w, 1 / h);
  pass(gl, bright, main.texture, a[0]);
  let src = a[0];
  for (const r of [a, b]) { const tw = r[0].width, th = r[0].height; blur.uniforms.d.value.set(1 / tw, 0); pass(gl, blur, src.texture, r[1]); blur.uniforms.d.value.set(0, 1 / th); pass(gl, blur, r[1].texture, r[0]); src = r[0]; }
  const u = grade.uniforms; u.b1.value = a[0].texture; u.b2.value = b[0].texture; u.hurt.value = hurt;
  u.shadow.value.setRGB(.9 - .1 * night, .95, 1.1 + .1 * night); u.light.value.setRGB(1.05, 1.01, .94);
  pass(gl, grade, main.texture, null);
}
