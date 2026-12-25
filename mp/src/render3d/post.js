// render3d/post.js — post-processing: bloom (bright pass, two blurs, add back), color grading and a vignette.
import * as THREE from '../../../vendor/three.module.min.js';
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), sc = new THREE.Scene();
sc.add(quad); quad.frustumCulled = false;
const VS = 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const mk = (fs, uniforms) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 v; uniform sampler2D t;\n' + fs, uniforms: { t: { value: null }, ...uniforms }, depthTest: false, depthWrite: false });
const bright = mk('void main(){ vec3 c = texture2D(t, v).rgb; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(min(c, vec3(4.)) * smoothstep(.85, 1.5, l), 1.); }');
const blur = mk('uniform vec2 d; void main(){ vec3 c = texture2D(t, v).rgb * .227; c += (texture2D(t, v + d * 1.385).rgb + texture2D(t, v - d * 1.385).rgb) * .316; c += (texture2D(t, v + d * 3.231).rgb + texture2D(t, v - d * 3.231).rgb) * .0703; gl_FragColor = vec4(c, 1.); }', { d: { value: new THREE.Vector2() } });
const grade = mk(`uniform sampler2D b1, b2; uniform vec3 shadow, light; uniform float hurt;
void main(){ vec3 c = texture2D(t, v).rgb + texture2D(b1, v).rgb * .55 + texture2D(b2, v).rgb * .6;
  c = (c * (2.51 * c * .8 + .03)) / (c * (2.43 * c * .8 + .59) + .14) * 1.12;                       // filmic curve: bright things roll off instead of clipping
  float l = dot(c, vec3(.3, .59, .11));
  c = mix(vec3(l), c, 1.18); c *= mix(shadow, light, smoothstep(.0, .6, l));                          // split toning: cool shadows, warm lights
  vec2 q = v - .5; float vg = smoothstep(.95, .25, length(q * vec2(1., .9)));
  c *= mix(.62, 1., vg); c = mix(c, vec3(.55, .02, .08), hurt * (1. - vg));
  gl_FragColor = vec4(c, 1.);
  #include <colorspace_fragment>
}`, { b1: { value: null }, b2: { value: null }, shadow: { value: new THREE.Color() }, light: { value: new THREE.Color() }, hurt: { value: 0 } });
let main = null, a = [], b = [], w = 0, h = 0;
const rt = (x, y, depth) => new THREE.WebGLRenderTarget(Math.max(1, x | 0), Math.max(1, y | 0), { type: THREE.HalfFloatType, depthBuffer: depth, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
export function sizePost(gl) {
  const s = gl.getDrawingBufferSize(new THREE.Vector2()); if (s.x === w && s.y === h) return;
  w = s.x; h = s.y; for (const r of [main, ...a, ...b]) if (r) r.dispose();
  main = rt(w, h, true); a = [rt(w / 4, h / 4), rt(w / 4, h / 4)]; b = [rt(w / 12, h / 12), rt(w / 12, h / 12)];
}
function pass(gl, mat, from, to) { mat.uniforms.t.value = from; quad.material = mat; gl.setRenderTarget(to); gl.render(sc, cam); }
export function renderPost(gl, scene, camera, night, hurt) {
  sizePost(gl);
  gl.setRenderTarget(main); gl.render(scene, camera);
  pass(gl, bright, main.texture, a[0]);
  let src = a[0];
  for (const r of [a, b]) { const tw = r[0].width, th = r[0].height; blur.uniforms.d.value.set(1 / tw, 0); pass(gl, blur, src.texture, r[1]); blur.uniforms.d.value.set(0, 1 / th); pass(gl, blur, r[1].texture, r[0]); src = r[0]; }
  const u = grade.uniforms; u.b1.value = a[0].texture; u.b2.value = b[0].texture; u.hurt.value = hurt;
  u.shadow.value.setRGB(.9 - .1 * night, .95, 1.1 + .1 * night); u.light.value.setRGB(1.05, 1.01, .94);
  pass(gl, grade, main.texture, null);
}
