// render3d/fire3d.js — every open fire: torches, braziers, campfires and the coal traps under the floor grates. One draw call.
// The flames are computed, not modelled: noise rises through a tapering shape and is coloured by how hot it is. The physics kept:
// - a fire of width D pulses about 1.5 / sqrt(D) times a second: a torch flutters, a big fire rolls;
// - colour is heat: deep red where it cools, orange, then yellow-white in the core;
// - coal smoulders. A pocket of gas or a drip of grease makes it flare: up within a tenth of a second, then it dies away slowly.
import * as THREE from '../../../vendor/three.module.min.js';
import { VENT } from '../world/dungeon.js';
import { U, hashc } from './mats.js';

const CAP = 256, EMBERS = 9, PUFFS = 4;
/** width of the fire bed, height of a full flame, sparks, smoke. */
const KIND = { torch: [.17, .72, .35, .1], brazier: [.4, 1.15, .7, .3], campfire: [.42, 1.15, .8, .45], vent: [.78, 2.7, 1, 1] };

const ease = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
const wander = (seed, t) => { const i = Math.floor(t), k = ease(0, 1, t - i); return hashc(seed, i, 71) * (1 - k) + hashc(seed, i + 1, 71) * k; };
/** A pocket of gas or grease: 0 mostly, now and then a quick rise to at most 1 and a slow fall. t in seconds. */
export function pocket(seed, t) {
  const every = 4 + 5 * hashc(seed, 3, 72), n = Math.floor(t / every), at = t - n * every - hashc(seed, n, 73) * (every - 2.4);
  return at < 0 || hashc(seed, n, 74) < .35 ? 0 : (.45 + .55 * hashc(seed, n, 75)) * ease(0, .1, at) * (1 - ease(.1, 2.3, at)) ** 1.6;
}
/** How high a steady fire stands, about 1. */
export const steady = (seed, t) => .78 + .22 * wander(seed, t * 1.7) + .6 * pocket(seed, t);
/** A coal trap at `phase` ticks after it last went off: { flame 0..1, coal 0..1, smoke 0..1 }. It burns the hero at phase 0 only,
 *  so it must stand full then, warn clearly from 8 on, and be plainly dying from 1 on. */
export function vent(phase, seed, t) {
  const warn = ease(7.5, 11.6, phase), roar = phase > 6 ? ease(11.35, 12, phase) : 1 - ease(.7, 3.2, phase) ** .7;
  const lick = (.05 + .17 * pocket(seed, t)) * (1 - warn) + warn * (.12 + .1 * wander(seed, t * 6));      // small, never mistaken for the blast
  return { flame: Math.max(roar, lick), coal: Math.max(ease(7.5, 10.4, phase), roar, 1 - ease(1, 7, phase), .16 + .1 * wander(seed + 5, t * .8)), smoke: phase < 7 ? ease(.4, 1.6, phase) * (1 - ease(3, 7, phase)) : .15 * warn };
}

// ---- the fires in view, and the clock of the traps ------------------------------------------------------------------------------
let mesh = null, fires = [], turnWas = -1, turnAt = 0, phase = 0;
export const seedOf = (x, y) => Math.floor(hashc(Math.round(x), Math.round(y), 70) * 9999);
/** The world was rebuilt. list: [x, y, height, kind]. */
export function setFires(list) { fires = list.slice(0, CAP).map(([x, y, z, kind]) => ({ x, y, z, kind, seed: seedOf(x, y) })); }
/** Brightness of the light a fire throws, so that light and flame move together. */
export function glow(kind, x, y, now) { const s = seedOf(x, y); return kind === 'vent' ? vent(phase, s, now / 1000).flame : steady(s, now / 1000); }

const VERT = `attribute vec2 part; attribute vec4 at, burn, kind;
uniform vec2 uHero; uniform float uTime, uCurve; varying vec2 v; varying vec4 vB, vK; varying float vPart, vLife, vNear;
float h1(float n){ return fract(sin(n * 91.7) * 4375.5); }
void main(){
  v = position.xy; vB = burn; vK = kind; vPart = part.x; vLife = 0.;
  float D = kind.x, H = kind.y * burn.x, s = at.w * .013 + part.y * 7.3;
  vec3 base = at.xyz, right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), cup = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 p = base;
  if (part.x < .5) { vec3 up = normalize(mix(vec3(0., 1., 0.), cup, .4)); p += right * v.x * (D * .95 + H * .1) + up * (v.y * (H + D * .5) - D * .12); }
  else if (part.x < 1.5) p += vec3(v.x * .42, 0., (v.y - .5) * .84) * step(.6, D);                                  // the coal bed
  else if (part.x < 2.5) {                                                                                          // a spark
    float rate = .55 + .5 * h1(s), n = uTime * rate + h1(s + 2.); vLife = fract(n); s += floor(n) * 3.1;
    float a = h1(s) * 6.28 + vLife * 3. * (h1(s + 1.) - .5), r = D * .35 * h1(s + 4.) + vLife * vLife * (.25 + D * .6);
    p += vec3(cos(a) * r, vLife * (kind.y * .35 + H) * (.7 + .8 * h1(s + 5.)), sin(a) * r);
    float size = (.012 + .012 * h1(s + 6.)) * smoothstep(0., .1, vLife) * (1. - vLife) * smoothstep(h1(s + 7.) * .9, h1(s + 7.) * .9 + .2, burn.x * kind.z);
    p += (right * v.x + cup * (v.y * 2. - 1.) * 1.5) * size; }
  else {                                                                                                            // a puff of smoke
    float n = uTime * .32 + part.y * .25 + h1(at.w); vLife = fract(n); s += floor(n) * 2.7;
    p.y += H * .55 + vLife * (.6 + D * 1.6); p.x += (h1(s) - .5) * D + vLife * .25; p.z += (h1(s + 1.) - .5) * D;
    p += (right * v.x + cup * (v.y * 2. - 1.)) * (D * .3 + vLife * D * .8); }
  vec2 d = p.xz - uHero; p.y -= uCurve * dot(d, d);
  vec3 c = base; d = c.xz - uHero; c.y += D - uCurve * dot(d, d);
  vNear = part.x > .5 && part.x < 1.5 ? 1. : smoothstep(1.2, 3., distance(cameraPosition, c));                       // a fire at the lens must not blind you
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;
const FRAG = `uniform float uTime; varying vec2 v; varying vec4 vB, vK; varying float vPart, vLife, vNear;
float h2(vec2 q){ q = mod(q, 289.); return fract(sin(dot(q, vec2(12.99, 78.23))) * 43758.5); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1., 0.)), f.x), mix(h2(i + vec2(0., 1.)), h2(i + vec2(1., 1.)), f.x), f.y); }
vec3 heat(float t){ return mix(mix(vec3(.55, .035, .0), vec3(2.1, .5, .04), smoothstep(0., .45, t)), vec3(2.6, 1.35, .3), smoothstep(.5, 1., t)); }
void main(){
  float s = vB.w; vec4 o;
  if (vPart < .5) {
    float D = vK.x, tall = max(.6, vK.y * vB.x / D), run = uTime * 2.6 / sqrt(D); vec2 q = vec2(v.x * 1.1, v.y * tall * .8);
    float bend = n2(vec2(s, v.y * 1.8 - run * .35)) - .5, x = v.x + bend * v.y * .8;
    float n = n2(q + vec2(s, -run)) * .62 + n2(q * 2.3 + vec2(s + 9., -run * 1.7)) * .38;
    float body = .72 * pow(max(0., 1. - v.y), .75) * smoothstep(-.08, .16, v.y) - abs(x) + (n - .5) * (.35 + 1.5 * v.y);
    float a = smoothstep(.0, .2, body) * (1. - smoothstep(.8, 1., v.y)) * smoothstep(1., .75, abs(v.x)) * smoothstep(0., .1, v.y);
    float t = clamp(body * 1.7, 0., 1.) * (1. - .45 * v.y);
    vec3 c = heat(t); c = mix(c, vec3(.12, .5, 1.5) * (.4 + t), vB.z * (1. - smoothstep(.1, .5, v.y)) * .75);                  // burning gas is blue at the foot
    o = vec4(c * a * smoothstep(.0, .12, vB.x), a * .72);
  } else if (vPart < 1.5) {                                                                                                  // lumps of coal, the cracks between them hottest
    vec2 q = vec2(v.x, v.y * 2.) * 2.6 + s, i = floor(q); float d1 = 9., d2 = 9., id = 0.;
    for (int y = -1; y <= 1; y++) for (int k = -1; k <= 1; k++) { vec2 g = i + vec2(k, y); float d = length(g + .15 + .7 * vec2(h2(g), h2(g + 7.)) - q); if (d < d1) { d2 = d1; d1 = d; id = h2(g + 3.); } else if (d < d2) d2 = d; }
    float air = .55 + .45 * sin(uTime * (.7 + id) + id * 40.), c = vB.y * (.45 + .75 * smoothstep(.3, .0, d2 - d1)) * (.55 + .6 * id * air);
    o = vec4(vec3(.022, .018, .02) * (.6 + id) + heat(min(c, 1.) * .4) * smoothstep(.06, .75, c), 1.);
  } else if (vPart < 2.5) { float r = length(vec2(v.x, v.y * 2. - 1.)); o = vec4(heat(1. - vLife * .8) * 1.3 * smoothstep(1., .3, r), 0.); }
  else { vec2 q = vec2(v.x, v.y * 2. - 1.); float a = smoothstep(1., .1, length(q) + .7 * (n2(q * 1.8 + s + vLife) - .4)) * smoothstep(0., .2, vLife) * (1. - vLife) * .4 * vK.w; o = vec4(vec3(.07, .055, .05) * a, a); }
  gl_FragColor = o * vNear;
  #include <colorspace_fragment>
}`;
export function initFire(scene) {
  // one of each: flame, coal bed, sparks, puffs; every quad runs x -1..1, y 0..1
  const pos = [], part = [], idx = []; for (const [k, n] of [[1, 1], [0, 1], [2, EMBERS], [3, PUFFS]]) for (let i = 0; i < n; i++) { const o = pos.length / 3; for (const [x, y] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { pos.push(x, y, 0); part.push(k, i); } idx.push(o, o + 1, o + 2, o, o + 2, o + 3); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('part', new THREE.Float32BufferAttribute(part, 2)); g.setIndex(idx);
  for (const [k, n] of [['at', 4], ['burn', 4], ['kind', 4]]) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(CAP * n), n).setUsage(THREE.DynamicDrawUsage));
  mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { uTime: U.uTime, uHero: U.uHero, uCurve: U.uCurve }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));      // light adds, smoke covers
  mesh.frustumCulled = false; mesh.renderOrder = 3; scene.add(mesh);
}
/** Every frame. turn: the game's tick, which the traps keep time by. */
export function updateFire(now, turn) {
  if (turn !== turnWas) { turnWas = turn; turnAt = now; }
  phase = turn % VENT + Math.min(.98, (now - turnAt) / 250);
  const g = mesh.geometry, { at, burn, kind } = g.attributes, t = now / 1000; mesh.visible = fires.length > 0; g.instanceCount = fires.length;
  fires.forEach((f, i) => {
    const [D, H, sparks, smoke] = KIND[f.kind], tr = f.kind === 'vent' ? vent(phase, f.seed, t) : null, p = pocket(f.seed, t);
    at.setXYZW(i, f.x, f.z, f.y, f.seed);
    burn.setXYZW(i, tr ? tr.flame * (.8 + .3 * hashc(f.seed, 1, 76)) : steady(f.seed, t), tr ? tr.coal : 1, tr ? Math.min(1, p * 1.4) * (1 - ease(.2, .5, tr.flame)) : 0, f.seed % 97);
    kind.setXYZW(i, D, H, sparks, tr ? tr.smoke : smoke * (.6 + p));
  });
  for (const a of [at, burn, kind]) a.needsUpdate = true;
}
