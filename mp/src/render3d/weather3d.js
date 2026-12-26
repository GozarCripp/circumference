// render3d/weather3d.js — spells of weather: rain, thunderstorms, snow, sandstorms, swamp fog, falling ash. Display and sound only.
// What the sky does is a pure function of the shared turn, the biome and the run's seed, so everyone in a room has the same
// weather and hears the same thunder without a message. All that flies or splashes is one draw call, moved by the shader.
// Fairness: the haze never starts nearer than it does on a fair day, so whatever is close enough to hurt you stays clear.
import * as THREE from '../../../vendor/three.module.min.js';
import { G } from '../core/state.js';
import { biome, h2, terr } from '../world/world.js';
import { STILL } from '../render/fx.js';
import { thunder } from '../audio/ambient.js';
import { U } from './mats.js';
import { standY, WATER_LAYER } from './world3d.js';

// ---- when ------------------------------------------------------------------------------------------------------------------
const SLOT = 560, RAMP = 80, BOLT = 28;                // turns (4 a second): at most one spell a slot; to build up or clear; at most one bolt
const BY = [['rain', 'storm'], ['fog', 'fog', 'rain'], ['rain', 'storm'], ['snow'], ['sand'], ['ash']];
const sm = k => { k = Math.min(1, Math.max(0, k)); return k * k * (3 - 2 * k); };
/** The weather over biome b at a turn: { kind, k: 0 fair .. 1 at its worst }. */
export function spell(turn, b) {
  const n = Math.floor(turn / SLOT), len = 240 + 200 * h2(n, b, 801), at = turn - n * SLOT - h2(n, b, 802) * (SLOT - len), L = BY[b] || BY[0];
  return { kind: L[Math.floor(h2(n, b, 803) * L.length)], k: h2(n, b, 804) < .45 ? sm(at / RAMP) * sm((len - at) / RAMP) : 0 };
}
/** Does lightning strike on this turn? How far off, 0..1, or -1. */
export function bolt(turn, b) { const n = Math.floor(turn / BOLT); return h2(n, b, 805) < .7 && turn - n * BOLT === Math.floor(h2(n, b, 806) * 16) ? h2(n, b, 807) : -1; }
/** Its light, s seconds after: two soft swells, the second longer. */
export const flash = s => (s < 0 ? 0 : sm(s / .07) * Math.exp(-Math.max(0, s - .07) * 11) + .8 * sm((s - .22) / .08) * Math.exp(-Math.max(0, s - .3) * 4.5));

// ---- what: fall and wind in tiles a second; size: length and width; big: soft banks [width, height, strength]; low: hugs the ground up to there
const KIND = {
  rain: { fall: 11, wind: 1.6, swirl: 0, size: [.24, .006], round: 0, col: 0xc4d4e4, a: .4, big: [0, 0, 0], low: 0, sky: 0x8c98a6, dim: .65, gust: .5, far: 34, mist: .12, wet: .8, splash: .7, hiss: .7, howl: .12 },
  storm: { fall: 13, wind: 4.4, swirl: 0, size: [.32, .007], round: 0, col: 0xc4d4e4, a: .5, big: [0, 0, 0], low: 0, sky: 0x4c5666, dim: .85, gust: 1.3, far: 28, mist: .2, wet: 1, splash: 1, hiss: 1, howl: .35 },
  snow: { fall: 1.5, wind: 2.6, swirl: .55, size: [.034, .034], round: 1, col: 0xf4f8ff, a: .9, big: [2.4, 1, .16], low: 0, sky: 0xb4c0d0, dim: .7, gust: .8, far: 26, mist: .3, wet: 0, splash: 0, hiss: 0, howl: .4 },
  sand: { fall: .3, wind: 9, swirl: .2, size: [.26, .009], round: 0, col: 0xf0c888, a: .75, big: [3.2, .55, .6], low: 1.5, sky: 0xc89c62, dim: .75, gust: 1.5, far: 24, mist: .45, wet: 0, splash: 0, hiss: .3, howl: .55 },
  fog: { fall: 0, wind: .35, swirl: .3, size: [0, 0], round: 1, col: 0xb8c8bc, a: 0, big: [3.4, 1, .6], low: .9, sky: 0x9caea0, dim: .6, gust: 0, far: 24, mist: .85, wet: .35, splash: 0, hiss: 0, howl: 0 },
  ash: { fall: .7, wind: .7, swirl: .5, size: [.036, .024], round: 1, col: 0x7c706a, a: .9, big: [0, 0, 0], low: 0, sky: 0x4a3a3a, dim: .6, gust: .2, far: 27, mist: .2, wet: 0, splash: 0, hiss: 0, howl: .15 },
};
/** Now, eased. k: strength; flash: lightning, 0..1; wet: the ground, which dries slowly; hiss, howl: for the ear. */
export const W = { kind: 'rain', k: 0, flash: 0, wet: 0, hiss: 0, howl: 0, dim: 0, sky: new THREE.Color() };

// ---- the one draw call -------------------------------------------------------------------------------------------------------
const SPLASH = 140, LIFE = .38, COUNT = { high: 2600, medium: 1600, low: 1200 };       // splashes come first in the buffer, then what flies
const VERT = `attribute float part; attribute vec4 spot;
uniform vec3 cam, run, vel, big; uniform vec2 uHero, size; uniform sampler2D roof; uniform float uTime, uCurve, swirl, rnd, low, ground, k; varying vec2 v; varying float a, vPart, vS, vZ;
void main(){ v = position.xy; vPart = part; vS = spot.w; vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]), p; a = 0.; vZ = 1.;
  if (part < 1.5) {
    float l = (uTime - spot.w) / ${LIFE}; p = spot.xyz; vec2 d = p.xz - uHero; p.y += .025 - uCurve * dot(d, d); vS = l;
    if (l < 1. && l >= 0.) { a = 1. - l; p += part < .5 ? vec3(v.x, 0., v.y) * (.04 + .17 * l) : right * v.x * .1 + vec3(0., 1., 0.) * (v.y + 1.) * .09; } }
  else {
    const vec3 B = vec3(15., 8., 15.); vec3 q = spot.xyz * B + run * (.75 + .5 * spot.w);
    q += swirl * vec3(sin(uTime * 1.1 + spot.w * 40. + q.y), .3 * sin(uTime * 1.7 + spot.w * 70.), cos(uTime * .9 + spot.w * 55. + q.y * .7));
    q = mod(q - cam + B * .5, B) - B * .5 + cam;
    if (low > 0.) q.y = ground - .1 + spot.y * spot.y * low;
    float d = distance(q, cam), on = smoothstep(0., .12, k * 1.12 - fract(spot.w * 37.)); a = on * (1. - smoothstep(4.5, 7.5, d));
    if (part < 2.5) { a *= smoothstep(.9, 2.6, d); if (low == 0. && q.y < ground + 2.4) a *= 1. - .92 * smoothstep(.3, .6, texture2D(roof, (q.xz + .5) / 32.).r);      // dry under the trees, but for what drips through
       vec2 s = vec2(size.x, max(size.y, d * .0013)); vec3 w = normalize(vel);
      p = q + (rnd > .5 ? right * v.x * s.y + up * v.y * s.x * (.5 + .5 * cos(uTime * 3. + spot.w * 90.) * step(size.y, size.x - .001)) : normalize(cross(w, q - cam) + 1e-4) * v.x * s.y + w * v.y * s.x); }
    else { a *= smoothstep(2.6, 4.6, d) * big.z; p = q + right * v.x * big.x * .5 + vec3(0., 1., 0.) * v.y * big.y * .5; } }                              // a bank of it never hangs between you and the hero
  vec4 m = viewMatrix * vec4(p, 1.); vZ = -m.z; gl_Position = a > .003 ? projectionMatrix * m : vec4(0., 0., 2., 1.); }`;
const FRAG = `uniform vec3 col; uniform vec2 uRes; uniform vec3 vel; uniform sampler2D uBack; uniform float uTime, uRefr, op, rnd; varying vec2 v; varying float a, vPart, vS, vZ;
float h(vec2 q){ return fract(sin(dot(q, vec2(12.99, 78.23))) * 43758.5); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + 1.), f.x), f.y); }
void main(){ float o = a, r = length(v);
  if (vPart < .5) o *= .6 * smoothstep(.25, .1, abs(r - .75));
  else if (vPart < 1.5) { float y = v.y * .5 + .5, j = 3.4 * vS * (1. - vS); o *= smoothstep(.2, .06, min(distance(vec2(v.x, y), vec2(vS * .9, j)), min(distance(vec2(v.x, y), vec2(-vS * .7, j * .8)), distance(vec2(v.x, y), vec2(vS * .15, j * 1.1))))); }
  else if (vPart < 2.5) o *= op * (rnd > .5 ? smoothstep(1., .45, r) : (1. - abs(v.x)) * smoothstep(1., .2, abs(v.y)));
  else { o *= smoothstep(1., .1, r) * smoothstep(.2, .75, n(v * vec2(1.6, 1.9) + vec2(vS * 90. - uTime * .25, vS * 31.)));
    if (uRefr > 0.) o *= clamp((texture2D(uBack, gl_FragCoord.xy / uRes).a - vZ) * 1.4, 0., 1.); }                                                       // no hard line where it meets the land
  gl_FragColor = vec4(col, o);
  #include <colorspace_fragment>
}`;
let mesh = null, u = null, next = 0, due = 0, was = 0, turnWas = -1, struck = -1e9, far = 0, boom = 0, warm = 3;
// leaves overhead: a square of tiles that wraps round, 1 under a crown and less beside it
const ROOF = new THREE.DataTexture(new Uint8Array(1024), 32, 32, THREE.RedFormat), cell = (x, y) => (y & 31) * 32 + (x & 31); let roofAt = '';
ROOF.wrapS = ROOF.wrapT = THREE.RepeatWrapping; ROOF.magFilter = ROOF.minFilter = THREE.LinearFilter;
export function leaves(cx, cy, roof = ROOF.image.data) {
  roof.fill(0);
  for (let y = -11; y <= 11; y++) for (let x = -11; x <= 11; x++) if (terr(cx + x, cy + y).key === 'tree') for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const c = cell(cx + x + i, cy + y + j); roof[c] = Math.max(roof[c], [255, 170, 80][Math.abs(i) + Math.abs(j)]); }
  return roof;
}
const RANGE = { start: 0, count: SPLASH * 4 }, TINT = new THREE.Color(), HERE = {};
export function initWeather(scene) {
  const N = SPLASH + COUNT.high, spot = Float32Array.from({ length: N * 4 }, Math.random), part = Float32Array.from({ length: N }, (_, i) => (i < SPLASH ? i % 2 : (i - SPLASH) % 24 ? 2 : 3));
  for (let i = 0; i < SPLASH; i++) spot[i * 4 + 3] = -9;
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('part', new THREE.InstancedBufferAttribute(part, 1)); g.setAttribute('spot', new THREE.InstancedBufferAttribute(spot, 4).setUsage(THREE.DynamicDrawUsage));
  const f = value => ({ value }), v3 = () => f(new THREE.Vector3());
  u = { roof: f(ROOF), cam: v3(), run: v3(), vel: v3(), big: v3(), size: f(new THREE.Vector2()), col: f(new THREE.Color()), swirl: f(0), rnd: f(0), low: f(0), ground: f(0), k: f(0), op: f(0), uTime: U.uTime, uHero: U.uHero, uCurve: U.uCurve, uBack: U.uBack, uRes: U.uRes, uRefr: U.uRefr };
  mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  mesh.frustumCulled = false; mesh.renderOrder = 4; mesh.layers.set(WATER_LAYER); mesh.visible = false; scene.add(mesh);          // with the water, or the water would paint over it
}
/** Every frame, after the light is set. camera: where it looks from; z: the hero's height; night: 0..1; tier: graphics setting. */
export function updateWeather(now, camera, z, yaw, night, tier) {
  const dt = Math.min(.25, Math.max(0, (now - was) / 1000)), x = U.uHero.value.x, y = U.uHero.value.y, b = biome(Math.round(x), Math.round(y)), T = G.turn; was = now;
  const s = G.dg ? HERE : spell(T, b), same = s.kind === W.kind, to = G.dg ? 0 : same ? s.k : 0;
  if (G.dg) W.k = W.wet = 0; else W.k += (to - W.k) * (1 - Math.exp(-dt / 1.4));
  if (!same && W.k < .01 && s.kind) { W.kind = s.kind; W.k = 0; u.run.value.set(0, 0, 0); }                          // over a border one weather clears before the next begins
  const K = KIND[W.kind], k = W.k, t = now / 1000;
  W.wet += (K.wet * k - W.wet) * (1 - Math.exp(-dt / (K.wet * k > W.wet ? 6 : 25)));
  // lightning, by the shared turn; the sound walks
  if (T !== turnWas) { if (W.kind === 'storm' && k > .5) for (let q = Math.max(turnWas + 1, T - 4); q <= T; q++) { const d = bolt(q, b); if (d >= 0) { struck = now; far = d; boom = now + 500 + 3200 * d; } } turnWas = T; }
  if (boom && now >= boom) { boom = 0; if (!G.dg) thunder(far); }
  W.flash = STILL || G.dg ? 0 : flash((now - struck) / 1000) * (1 - .6 * far) * Math.min(1, k * 1.5);
  W.dim = K.dim * k; W.hiss = K.hiss * k; W.howl = K.howl * k;
  W.sky.set(K.sky).multiplyScalar(1 - .82 * night).lerp(TINT.set(0xcfd4ff), .5 * W.flash);
  U.uWet.value = W.wet; mesh.visible = k > .01 || warm-- > 0;                                                // drawn, empty, in the first frames: or the first rain would stop for its shader
  if (!mesh.visible) { U.uGust.value = 0; return; }
  const puff = .8 + .2 * Math.sin(t * .9) + .12 * Math.sin(t * 2.3 + 1), wind = K.wind * (.5 + .5 * k) * puff, C = camera.position, e = Math.min(1, 1100 * dt);
  U.uGust.value = K.gust * k * puff; U.uWind.value += .5 * K.gust * k; U.uMist.value = Math.max(U.uMist.value, K.mist * k); U.uSunCol.value.multiplyScalar(1 - .8 * W.dim);
  u.vel.value.set(wind, -K.fall, .15 * wind); u.run.value.addScaledVector(u.vel.value, dt); u.cam.value.copy(C); u.big.value.set(...K.big); u.size.value.set(...K.size);
  u.col.value.set(K.col).multiplyScalar(.95 - .72 * night + .5 * W.flash); u.swirl.value = K.swirl; u.rnd.value = K.round; u.low.value = K.low; u.ground.value = z; u.k.value = k; u.op.value = K.a;
  mesh.geometry.instanceCount = SPLASH + COUNT[tier];
  const X0 = Math.round(C.x), Y0 = Math.round(C.z), here = X0 + ',' + Y0 + ',' + (T >> 2); if (here !== roofAt) { roofAt = here; leaves(X0, Y0); ROOF.needsUpdate = true; }
  // a few drops that land where you look, on the real height of the ground
  due = Math.min(12, due + SPLASH * (tier === 'low' ? .4 : 1) / LIFE * K.splash * k * dt); if (due < 1) return;
  const at = mesh.geometry.attributes.spot;
  for (; due >= 1; due--) { const a = yaw + (Math.random() - .5) * 1.9, d = 1.2 + 8 * Math.sqrt(Math.random()), X = C.x - Math.sin(a) * d, Y = C.z - Math.cos(a) * d; if (ROOF.image.data[cell(Math.round(X), Math.round(Y))] > 128 && Math.random() < .9) continue; at.setXYZW(next, X, Math.max(-.05, standY(Math.round(X), Math.round(Y))), Y, t); next = (next + 1) % SPLASH; }
  at.updateRanges.push(RANGE); at.needsUpdate = true;
}
/** The day under this weather: greyer, dimmer, closer; and lit for a moment by lightning. */
export function weatherLight(sky, zen, sun, hemi, fog, night) {
  if (W.k < .01) return;
  sky.lerp(W.sky, W.dim); zen.lerp(W.sky, W.dim); sun.intensity *= 1 - .8 * W.dim; hemi.color.lerp(W.sky, .4 * W.dim); hemi.intensity *= 1 - .3 * W.dim * (1 - night); hemi.intensity += 2.2 * W.flash;
  fog.far += (Math.min(fog.far, KIND[W.kind].far) - fog.far) * W.k;
}
