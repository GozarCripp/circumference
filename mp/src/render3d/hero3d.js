// render3d/hero3d.js — the hero: a sculpted, figure that wears the equipped gear, and the poses it moves through.
// Each frame sets a target for every joint. A change of pose is blended two ways: joints ease toward their targets (T.fast, ms), or
// for timed moves such as blows the difference at the moment of change fades out over T.mix ms, so the move itself keeps its timing.
import * as THREE from '../../../vendor/three.module.min.js';
import { bloody } from './gore.js';
import { U, ENV } from './mats.js';
import { slug } from '../core/util.js';
import { LOOKS } from '../data/gearlook.js';
import { TRIMS as HARD } from './trims-hard.js';
import { TRIMS as ODD } from './trims-odd.js';
import { makeTackle } from './rod3d.js';
import { HIP, THIGH, SHIN, ease as soft, stride, foot, leg, hipTurn, strike, beat, jolt, LASH, LINK, makeLash, stepLash } from './motion.js';
import { along, point, whirl, blowOf, CASTS } from './blows.js';
import { puff, DUST } from './shots3d.js';

// ---- the figure: sculpted in Blender by docs/blender/hero.py, skinned to the joints below ------------------------------
// If a file cannot load, this module fails to import and the game falls back to the 2.5D view.
async function fetchBin(name) { const r = await fetch(new URL(`../../assets/${name}.bin`, import.meta.url)); if (!r.ok) throw new Error(name + '.bin ' + r.status); return r.arrayBuffer(); }
function loadBin(buf, skinned) {
  const len = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len)));
  return Object.fromEntries(Object.entries(head.parts).map(([k, p]) => {
    const at = o => 4 + len + o, g = new THREE.BufferGeometry(), put = (n, A, o, s, norm) => g.setAttribute(n, new THREE.BufferAttribute(new A(buf, at(o), p.v * s), s, norm));
    put('position', Float32Array, p.pos, 3); put('normal', Int8Array, p.nor, 4, true); put('color', Uint8Array, p.col, 4, true);
    if (skinned) { put('skinIndex', Uint8Array, p.si, 4); put('skinWeight', Uint8Array, p.sw, 4, true); }
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, at(p.idx), p.i), 1)); g.computeBoundingBox();
    return [k, g];
  }));
}
const GEOS = loadBin(await fetchBin('hero'), true);
/** Skin, cloth and armour under real light. kind 0: skin and cloth, in its own colours. 1: an armour shell, where colour alpha says how much of
 *  the material's colour to take. 2: a trim in its own colours, where alpha is glow, and below 0 marks the quality gem. */
const NOISE = 'float h3(vec3 p){ return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.5); }\nfloat n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec2 e = vec2(0., 1.); return mix(mix(mix(h3(i), h3(i + e.yxx), f.x), mix(h3(i + e.xyx), h3(i + e.yyx), f.x), f.y), mix(mix(h3(i + e.xxy), h3(i + e.yxy), f.x), mix(h3(i + e.xyy), h3(i + e.yyy), f.x), f.y), f.z); }\n';
const BLACK = new THREE.Color(0, 0, 0);
function body(kind) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .72, side: THREE.DoubleSide, forceSinglePass: true });
  const u = { uTint: { value: new THREE.Color(1, 1, 1) }, uTell: { value: new THREE.Color() }, uRim: { value: new THREE.Color(0, 0, 0) }, uGem: { value: new THREE.Color() }, uGemGlow: { value: 0 }, uUnder: { value: 0 }, uSurf: { value: new THREE.Vector4() }, uCrack: { value: 0 } };
  /** Take on a material's look; a = the piece worn. */
  m.userData.wear = (L, a) => {
    u.uTint.value.set(L.col); u.uTell.value.set(L.tell); L.glow ? u.uRim.value.set(L.glow) : u.uRim.value.copy(BLACK);
    u.uGem.value.set(a.col); u.uGemGlow.value = a.q === 'Legendary' ? 1.6 : .12; u.uUnder.value = L.under; u.uCrack.value = L.crack; u.uSurf.value.set(L.metal, L.rough, L.facet, L.fur);
    m.opacity = L.alpha; if (m.transparent !== L.alpha < 1) { m.transparent = L.alpha < 1; m.needsUpdate = true; }
  };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u, { uKind: { value: kind }, uTime: U.uTime, uSun: U.uSun, uSunCol: U.uSunCol, uSky: U.uSky, uZen: U.uZen });
    s.vertexShader = 'varying vec3 vO;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvO = position;');
    s.fragmentShader = ENV + NOISE + 'uniform vec3 uTint, uTell, uRim, uGem; uniform float uGemGlow, uUnder, uCrack, uKind, uTime; uniform vec4 uSurf; varying vec3 vO;\n' + s.fragmentShader.replace('#include <color_fragment>', `float grime = n3(vO * 26.) * .6 + n3(vO * 90.) * .4, own = uKind < .5 ? 0. : uKind < 1.5 ? vColor.a : 1., gem = step(vColor.a, -.5), worn = own * uSurf.x;
      float under = uKind > .5 && uKind < 1.5 ? uUnder * (1. - vColor.a) : 0., lum = dot(vColor.rgb, vec3(.3, .5, .2));
      vec3 paint = mix(mix(vColor.rgb, uTint * min(1., .4 * smoothstep(.012, .03, lum) + lum * 2.4), under), uGem, gem) * mix(vec3(1.), uTint, uKind < 1.5 ? vColor.a : 0.);
      if (under > 0. && vColor.r > vColor.g * 3.) paint = mix(uTint, uRim, .5) * (.35 + lum * 6.) * (1. - .6 * uCrack) + .3 * uSurf.x;                                   // the helm's red plume
      paint *= 1. - .3 * worn;
      if (uSurf.w > .5) paint *= .45 + n3(vO * vec3(260., 85., 260.) + n3(vO * 30.) * 3.) * .75 + n3(vO * vec3(110., 40., 110.)) * .4;                   // strands of fur
      diffuseColor.rgb *= paint * (.74 + .5 * mix(grime, .5, own * (1. - uSurf.y) * (1. - uSurf.x))) * mix(.72, 1., smoothstep(0., .45, vO.y));
      vec3 cut = floor(vec3(dot(vO, vec3(17., 9., -5.)), dot(vO, vec3(-8., 13., 14.)), dot(vO, vec3(6., -12., 16.))));`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness + .2 * (grime - .5), clamp(uSurf.y + .4 * grime * uSurf.x, .05, 1.), own);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      if (uKind > .5 && uKind < 1.5) normal = normalize(normal + (vec3(h3(cut), h3(cut + 7.1), h3(cut + 3.7)) - .5) * 1.1 * uSurf.z);      // cut stone: each cell leans its own way`)
      .replace('#include <opaque_fragment>', `vec3 V = normalize(vViewPosition), Nw = inverseTransformDirection(normal, viewMatrix), Rw = inverseTransformDirection(reflect(-V, normal), viewMatrix);
      float fr = pow(1. - abs(dot(V, normal)), 4.), rim = pow(1. - abs(dot(V, normal)), 2.) * own, gloss = own * max(0., .5 - uSurf.y) * 2. * (1. - uSurf.x);
      outgoingLight = mix(outgoingLight, env(Rw) * (diffuseColor.rgb * 1.3 + .06), worn * (.6 - .35 * grime)) + uSky * fr * (.05 + .3 * max(worn, gloss)) * (.5 + .5 * Nw.y);
      outgoingLight += env(Rw) * gloss * (.07 + .4 * fr) + uRim * (rim * .3 + (1. - opacity) * own * .22);
      outgoingLight += uSurf.z * own * (uRim + .1) * step(.93, h3(cut + 1.3)) * pow(.5 + .5 * sin(uTime * 1.7 + h3(cut) * 40.), 12.) * .5;       // a facet catches the light now and then
      if (uCrack > .5 && uKind < 1.5) { float c = abs(n3(vO * 13. + 4.) - .5) + abs(n3(vO * 34.) - .5) * .12; outgoingLight += uTell * own * smoothstep(.035, .008, c) * (.9 + .4 * sin(uTime * 1.3 + vO.y * 9.)); }
      if (uKind > 1.5) outgoingLight += paint * (gem > .5 ? uGemGlow : max(0., vColor.a) * 1.5);
      diffuseColor.a = min(1., diffuseColor.a + rim * .5);\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'hero';
  return m;
}
const joint = (parent, x, y, z) => { const j = new THREE.Bone(); j.position.set(x, y, z); j.rotation.order = 'YXZ'; parent.add(j); return j; };

// ---- trims: what makes a bone helm a bone helm (trims-hard.js, trims-odd.js), and the quality gem ----------------------------------------
// A slot's pieces are baked into one mesh that rides the hero's own skeleton: one draw call a slot, shared by every hero.
const SLOTS = ['head', 'body', 'arms', 'legs'], WAGS = 6;                              // WAGS: spare bones a slot has for pieces that swing
const GEM = new THREE.OctahedronGeometry(1).scale(.015, .02, .011), GEMX = GEM.clone().rotateY(Math.PI / 2);
const gems = (slot, h) => (slot === 'head' ? [['neck', 0, h ? 1.42 : 1.44, h ? -.124 : -.1]] : slot === 'body' ? [['chest', 0, h ? 1.17 : 1.1, h ? -.114 : -.12]]
  : [-1, 1].map(s => (slot === 'arms' ? [s < 0 ? 'fL' : 'fR', .312 * s, .83, 0] : [s < 0 ? 'kL' : 'kR', (h ? .166 : .15) * s, .405, 0]))).map(([bone, x, y, z]) => ({ bone, x, y, z, geo: slot === 'arms' || slot === 'legs' ? GEMX : GEM }));
const baked = new Map(), BONES = ['mid', 'hips', 'chest', 'neck', 'aL', 'fL', 'hL', 'aR', 'fR', 'hand', 'lL', 'kL', 'lR', 'kR', 'c1', 'c2'];
/** rest[bone]: where that joint sits in the unposed figure. */
function trims(mat, slot, heavy, rest) {
  const key = mat + slot + heavy; if (baked.has(key)) return baked.get(key);
  const pos = [], nor = [], col = [], si = [], sw = [], wag = [], C = new THREE.Color(), make = (HARD[mat] || ODD[mat] || {})[slot];
  const add = (geo, bone, x, y, z, paint) => {
    const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position; if (!g.attributes.normal) g.computeVertexNormals();
    const n = g.attributes.normal, c = g.attributes.color;
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i) + x, p.getY(i) + y, p.getZ(i) + z); nor.push(n.getX(i), n.getY(i), n.getZ(i)); col.push(...paint(c, i)); si.push(bone, 0, 0, 0); sw.push(1, 0, 0, 0); }
  };
  for (const it of (make ? make() : [])) {
    const r = rest[it.bone]; if (!r) continue;
    const at = it.at || [0, 0, 0], [x, y, z] = at.map((v, i) => v + r.getComponent(i)), moves = it.wag && wag.length < WAGS, tint = C.set(it.col || LOOKS[mat].col).toArray(), glow = +it.glow || 0;
    add(it.geo, moves ? BONES.length + SLOTS.indexOf(slot) * WAGS + wag.length : BONES.indexOf(it.bone), x, y, z, (c, i) => [tint[0] * (c ? c.getX(i) : 1), tint[1] * (c ? c.getY(i) : 1), tint[2] * (c ? c.getZ(i) : 1), glow]);
    if (moves) wag.push({ bone: it.bone, at, rest: [x, y, z], ax: it.ax || 'y', amp: it.wag });
  }
  const top = pos.length, [A, B, D] = [0, 0, 0].map(() => new THREE.Vector3()), ray = new THREE.Ray();
  for (const g of gems(slot, heavy)) {                                               // set on top of whatever the trim put over that spot
    const side = g.geo === GEMX, dir = ray.direction.set(side ? -Math.sign(g.x) : 0, 0, side ? 0 : 1); let far = 0;
    ray.origin.set(g.x, g.y, g.z).addScaledVector(dir, -.4);
    for (let i = 0; i < top; i += 9) { const h = ray.intersectTriangle(A.fromArray(pos, i), B.fromArray(pos, i + 3), D.fromArray(pos, i + 6), false, new THREE.Vector3()); if (h) far = Math.max(far, .4 - h.distanceTo(ray.origin)); }
    add(g.geo, BONES.indexOf(g.bone), g.x - dir.x * far, g.y, g.z - dir.z * far, () => [1, 1, 1, -1]);
  }
  const geo = new THREE.BufferGeometry(), put = (n, a, s) => geo.setAttribute(n, new THREE.BufferAttribute(a, s));
  put('position', new Float32Array(pos), 3); put('normal', new Float32Array(nor), 3); put('color', new Float32Array(col), 4); put('skinIndex', new Uint8Array(si), 4); put('skinWeight', new Float32Array(sw), 4);
  const out = { geo, wag }; baked.set(key, out); return out;
}

// ---- weapons: forged in Blender by docs/blender/weapons.py -------------------------------------------------------------
const WEPS = loadBin(await fetchBin('weapons'), false);
/** aSide: how far each point is, sideways, from the middle of the weapon at its height, so that a curved blade has a trailing side too. */
for (const g of Object.values(WEPS)) {
  const P = g.attributes.position, box = new Map(), band = i => Math.floor(P.getY(i) / .07), side = new Float32Array(P.count * 2);
  for (let i = 0; i < P.count; i++) { const k = band(i), b = box.get(k) || box.set(k, [9, -9, 9, -9]).get(k), x = P.getX(i), z = P.getZ(i); b[0] = Math.min(b[0], x); b[1] = Math.max(b[1], x); b[2] = Math.min(b[2], z); b[3] = Math.max(b[3], z); }
  for (let i = 0; i < P.count; i++) { const b = box.get(band(i)); side[2 * i] = P.getX(i) - (b[0] + b[1]) / 2; side[2 * i + 1] = P.getZ(i) - (b[2] + b[3]) / 2; }
  g.setAttribute('aSide', new THREE.BufferAttribute(side, 2));
}
/** Steel (colour alpha 1) has a hard glint and takes blood; a charging weapon heats up. In the fast part of a blow it smears: its trailing side is drawn out, in
 * ragged streaks, towards where it was a moment ago (uWas). like: the other hand's steel, to share the blood and the heat with. */
function steel(like) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5, side: THREE.DoubleSide }), u = m.userData.u = { uBlood: { value: 0 }, uHot: { value: 0 }, uLen: { value: 1 }, ...(like && like.userData.u), uSmear: { value: 0 }, uWas: { value: new THREE.Matrix4() } };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u, { uSun: U.uSun, uSunCol: U.uSunCol, uSky: U.uSky, uZen: U.uZen });
    s.vertexShader = 'uniform float uSmear, uLen; uniform mat4 uWas; attribute vec2 aSide; varying vec3 vO;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvO = position;').replace('#include <project_vertex>', `
      vec4 at = modelMatrix * vec4(transformed, 1.);
      if (uSmear > 0.) { vec3 back = (uWas * vec4(transformed, 1.)).xyz - at.xyz; float L = max(length(back), 1e-4), behind = dot(mat3(modelMatrix) * vec3(aSide.x, 0., aSide.y), back / L);
        at.xyz += back * min(1., .75 / L) * uSmear * smoothstep(.001, .012, behind) * smoothstep(.2, .85, position.y / uLen) * (.25 + .75 * fract(sin(floor(position.y * 34.) * 12.99) * 43758.5)); }
      vec4 mvPosition = viewMatrix * at; gl_Position = projectionMatrix * mvPosition;`);
    s.fragmentShader = ENV + 'uniform float uBlood, uHot, uLen; varying vec3 vO;\n' + s.fragmentShader.replace('#include <color_fragment>', `diffuseColor.rgb *= vColor.rgb;
      vec3 bq = floor(vO * 70.); float bn = fract(sin(dot(bq, vec3(12.99, 78.23, 37.72))) * 43758.5), run = .5 + .5 * sin(vO.y * 23. + vO.z * 61.) ;
      float gore = step(1. - uBlood * 1.15 * smoothstep(.1, .75, vO.y / uLen), bn * .45 + run * .55) * step(.01, uBlood);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.28, .008, .015), gore * mix(.35, 1., vColor.a));`)
      .replace('#include <opaque_fragment>', `float gl = pow(max(0., dot(normalize(reflect(-normalize(vViewPosition), normal)), normalize(vec3(-.35, .8, .5)))), 18.);
      outgoingLight += vColor.a * (1. - gore * .7) * ((outgoingLight + .05) * 2.2 * smoothstep(.2, .6, gl) + env(inverseTransformDirection(reflect(-normalize(vViewPosition), normal), viewMatrix)) * .22);
      outgoingLight += vec3(1., .36, .08) * uHot * (.35 + .65 * bn) * smoothstep(.05, .6, vO.y / uLen);
      if (vColor.r > .8 && vColor.b < .45 && vColor.a < .5) outgoingLight = vColor.rgb * 2.4;        // living flame\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'steel';
  return m;
}
const WORN = /^(Fist Weapons|Claws)$/, PAIR = WORN, SHOULDER = /great|scythe/i, UPRIGHT = /spear|halberd|staff|flame/i;
/** How a weapon is carried at rest. */
const carry = t => (WORN.test(t) ? 'worn' : /bow$/i.test(t) && t !== 'Crossbow' ? 'bow' : UPRIGHT.test(t) ? 'upright' : SHOULDER.test(t) ? 'shoulder' : 'low');

// The whip's lash is laid along a chain of points every frame (motion.js), so it is a tube of its own on the forged handle.
const CRACK = new THREE.Color(2.2, 2, 1.6), HIDE = new THREE.Color('#5a2f18'), TUBE = 54, SIDES = 5;
function whip() {
  const h = WEPS.Whip.toNonIndexed(), P = h.attributes.position, N = h.attributes.normal, C = h.attributes.color, pos = [], nor = [], col = [], idx = [];
  for (let i = 0; i < P.count; i += 3) if ([0, 1, 2].every(k => P.getY(i + k) < .128)) for (let k = i; k < i + 3; k++) { idx.push(pos.length / 3); pos.push(P.getX(k), P.getY(k), P.getZ(k)); nor.push(N.getX(k), N.getY(k), N.getZ(k)); col.push(C.getX(k), C.getY(k), C.getZ(k), C.getW(k)); }
  const first = pos.length / 3;
  for (let i = 0; i < TUBE; i++) for (let j = 0; j < SIDES; j++) { const iron = i > TUBE * .72 && i % 4 === 0, k = i % 2 ? 1 : .7; pos.push(0, .12, 0); nor.push(0, 1, 0); if (iron || i === TUBE - 1) col.push(.75, .75, .8, 1); else col.push(HIDE.r * k, HIDE.g * k, HIDE.b * k, 0); if (i) { const a = first + (i - 1) * SIDES + j, b = first + (i - 1) * SIDES + (j + 1) % SIDES; idx.push(a, b, a + SIDES, b, b + SIDES, a + SIDES); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(idx);
  g.boundingBox = WEPS.Whip.boundingBox; return Object.assign(makeLash(), { g, first });
}

// the bottle somebody drinks from or throws: body, neck and cork turned on a lathe, in the steel's shader so nothing new compiles
const FLASK = new THREE.LatheGeometry([[0, 0], [.036, .004], [.046, .03], [.043, .062], [.018, .088], [.016, .115], [.022, .118], [.022, .126], [.012, .127], [.012, .142], [0, .143]].map(p => new THREE.Vector2(...p)), 10);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), mix = (a, b, k) => a + (b - a) * k;
// a blow starts in the hips and arrives in the hand: when each joint sets off (share of the way to contact) and how much further along it is on contact
const HIPS = [0, .22], CHEST = [.1, .05], HAND = .18, EDGE = .34, UPPER = .24 * .95, LOWER = .28 * .95;             // the two bones of an arm, down to the middle of the fist
// the hand that holds nothing swings against the one that does: from in front of him back past the hip, and the other way
const FREE = [[[36, -.1, .34], [66, -.18, .34], [108, -.24, .4]], [[104, -.1, .38], [70, -.12, .36], [30, -.18, .3]]];
const KNEEL = { midX: 0, midY: .39, lLx: .12, kLx: -1.85, lRx: .02, kRx: -1.85, chX: -.42, neX: -.35, aLx: .25, aRx: .2, fLx: .2, fRx: .2, haX: -.7 };
const PRONE = { midX: -1.5, midY: .1, lLx: .02, kLx: -.12, lRx: .1, kRx: -.5, chX: 0, neX: .1, aLx: 2.5, aLz: -.35, fLx: .5, aRx: .1, aRz: .85, fRx: .2, haX: .6 };
const SUPINE = { midX: 1.48, midY: .1, lLx: .02, kLx: -.1, lRx: .75, kRx: -1.35, chX: .06, neX: -.1, aLx: .15, aLz: -1.15, fLx: .3, aRx: .05, aRz: 1, fRx: .15, haX: -2.35 };

/** One figure: { root, update(P, st, dt) }. st: { x, z, y, face, speed, act, swim, wade, dead, sit, hit }. hit: { a: where it came from, n: 0..1 how
 *  hard, t: ms ago }. */
export function makeHero(scene) {
  const root = new THREE.Group(); scene.add(root);
  // joints at rest, in the sculpt's own measure; each is given relative to its parent
  const mid = joint(root, 0, .8, 0), hips = joint(mid, 0, -.04, 0), chest = joint(hips, 0, .1, 0), neck = joint(chest, 0, .36, 0);
  const aL = joint(chest, -.235, .27, 0), fL = joint(aL, -.015, -.24, 0), hL = joint(fL, .004, -.22, 0), aR = joint(chest, .235, .27, 0), fR = joint(aR, .015, -.24, 0), hand = joint(fR, -.004, -.22, 0);
  const lL = joint(hips, -.1, -.04, 0), kL = joint(lL, 0, -.315, 0), lR = joint(hips, .1, -.04, 0), kR = joint(lR, 0, -.315, 0), c1 = joint(chest, 0, .3, .12), c2 = joint(c1, 0, -.38, .04);
  root.updateMatrixWorld(true);
  const bones = [mid, hips, chest, neck, aL, fL, hL, aR, fR, hand, lL, kL, lR, kR, c1, c2], rest = Object.fromEntries(BONES.map((n, i) => [n, bones[i].getWorldPosition(new THREE.Vector3())]));
  const swing = SLOTS.map(() => Array.from({ length: WAGS }, () => new THREE.Bone())), skel = new THREE.Skeleton([...bones, ...swing.flat()]), parts = {}, trim = {};
  const skin = (geo, kind) => { const m = new THREE.SkinnedMesh(geo, body(kind)); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.bind(skel, new THREE.Matrix4()); root.add(m); return m; };
  for (const k in GEOS) parts[k] = skin(GEOS[k], k.includes('_') ? 1 : 0);
  for (const s of SLOTS) trim[s] = Object.assign(skin(new THREE.BufferGeometry(), 2), { visible: false, wag: [] });
  const TALL = .95; root.scale.setScalar(TALL);
  let look = '', walk = 0, still = 0;
  const grip = joint(hand, 0, -.06, 0), gripL = joint(hL, 0, -.06, 0), wmat = steel(), wu = wmat.userData.u, omat = steel(wmat);
  const [wep, off] = [grip, gripL].map(g => { const m = new THREE.Mesh(undefined, g === grip ? wmat : omat); m.castShadow = true; m.frustumCulled = false; g.add(m); return m; });
  // slash trail: a ribbon through where the blade has just been
  const TP = 14, SUB = 4, TN = (TP - 1) * SUB + 1, tpos = new Float32Array(TN * 6), tcol = new Float32Array(TN * 6), tgeo = new THREE.BufferGeometry(), past = [], A = new THREE.Vector3(), B = new THREE.Vector3(), TC = new THREE.Color();
  tgeo.setAttribute('position', new THREE.BufferAttribute(tpos, 3)); tgeo.setAttribute('color', new THREE.BufferAttribute(tcol, 3));
  tgeo.setIndex([...Array(TN - 1).keys()].flatMap(i => [2 * i, 2 * i + 1, 2 * i + 3, 2 * i, 2 * i + 3, 2 * i + 2]));
  const trail = new THREE.Mesh(tgeo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  trail.frustumCulled = false; trail.visible = false; scene.add(trail);
  const wake = Array.from({ length: 8 }, () => ({ t: 0, m: new THREE.Matrix4(), x: 0, y: 0, z: 0 })); let wakes = 0, wakeOf = null, clock = 0;      // where the weapon has been, newest first
  let held = 'low', len = 1, tip = null, lash = null;
  const back = joint(chest, 0, .1, .3);                                               // climbing, the weapon goes on the back

  function dress(P) {
    const arm = P.arm || {}, w = P.wep || {}, k = SLOTS.map(s => (arm[s] ? arm[s].mat + arm[s].col : '-')).join() + (w.fists ? '' : w.type);
    if (k === look) return;
    look = k;
    const kind = p => arm[p] && (arm[p].heavy ? '_h' : '_l'), on = { body: 1, cloth: 1, head: kind('head') !== '_h', hair: !arm.head, scarf: !arm.body, tails: !arm.body, cape: !!arm.body };
    for (const p in parts) parts[p].visible = false;
    SLOTS.forEach((p, si) => {
      const a = arm[p], t = trim[p]; t.visible = !!a; t.wag = [];
      if (!a) return;
      const mat = slug(a.mat), L = LOOKS[mat] || LOOKS.iron, shell = p + kind(p); on[shell] = 1;
      parts[shell].material.userData.wear(L, a); t.material.userData.wear(L, a);
      const b = trims(mat, p, a.heavy ? 1 : 0, rest); t.geometry = b.geo; t.wag = b.wag;
      b.wag.forEach((w, i) => { const j = swing[si][i]; bones[BONES.indexOf(w.bone)].add(j); j.position.fromArray(w.at); j.rotation.set(0, 0, 0); skel.boneInverses[skel.bones.indexOf(j)].makeTranslation(-w.rest[0], -w.rest[1], -w.rest[2]); });
    });
    for (const p in on) if (on[p]) parts[p].visible = true;
    const g = !w.fists && WEPS[w.type];
    held = g ? carry(w.type) : 'worn'; wu.uBlood.value = 0;
    wep.visible = !!g; off.visible = !!g && PAIR.test(w.type);
    if (lash) lash.g.dispose(); lash = w.type === 'Whip' ? whip() : null;
    if (g) { for (const m of [wep, off]) m.geometry = lash ? lash.g : g; len = held === 'worn' ? .3 : g.boundingBox.max.y; } else len = .12;
    tip = null;                                                                      // a scythe cuts with the blade set across the shaft, not with its top
    if (g && w.type === 'Scythe') { const p = g.attributes.position; let i = 0; for (let j = 1; j < p.count; j++) if (p.getZ(j) < p.getZ(i)) i = j; tip = new THREE.Vector3().fromBufferAttribute(p, i); }
    wu.uLen.value = held === 'worn' ? .05 : len;
    grip.rotation.x = held === 'worn' ? 0 : -Math.PI / 4;                                    // poses are written for a weapon held at 45 degrees
  }

  const T = {};                                                                      // joint targets this frame
  // every joint the poses move: target's name -> what it turns. cur: where it is, off: the fading difference left by a change of pose
  const RIG = Object.entries({ midX: [mid.rotation, 'x'], midY: [mid.position, 'y'], midZ: [mid.position, 'z'], shX: [mid.position, 'x'], hy: [hips.rotation, 'y'], chX: [chest.rotation, 'x'], chY: [chest.rotation, 'y'], chZ: [chest.rotation, 'z'], neX: [neck.rotation, 'x'], neY: [neck.rotation, 'y'],
    lLx: [lL.rotation, 'x'], lRx: [lR.rotation, 'x'], lLz: [lL.rotation, 'z'], lRz: [lR.rotation, 'z'], kLx: [kL.rotation, 'x'], kRx: [kR.rotation, 'x'], aLx: [aL.rotation, 'x'], aLy: [aL.rotation, 'y'], aLz: [aL.rotation, 'z'], aRx: [aR.rotation, 'x'], aRz: [aR.rotation, 'z'],
    fLx: [fL.rotation, 'x'], fRx: [fR.rotation, 'x'], haX: [hand.rotation, 'x'], haZ: [hand.rotation, 'z'], roll: [grip.rotation, 'y'] }).map(([k, [o, ax]]) => ({ k, o, ax, cur: k === 'midY' ? .8 : 0, off: 0 })), R = Object.fromEntries(RIG.map(r => [r.k, r]));
  const g = {}, fo = {}, le = {}, slot = new THREE.Quaternion(), EU = new THREE.Euler(), V = new THREE.Vector3(), flask = new THREE.Mesh(FLASK.clone(), steel()), fcol = new THREE.BufferAttribute(new Float32Array(FLASK.attributes.position.count * 4), 4);
  flask.geometry.setAttribute('color', fcol); flask.visible = false; gripL.add(flask); flask.rotation.set(-.34, .16, -.88);           // its neck at the mouth in the drinking pose
  const tackle = makeTackle(scene, root, grip, flask.material);
  let mode = '', from = null, fade = 0, fadeMs = 0, slowF = 0, slowS = 0, spd = 0, ox = 0, oy = 0, dir = 0, rev = false, turn = 0, feet = null, stepAt = 1, stepFrom = 0, was = 0, headY = 0, wet = 0, down = 0, sat = 0, knelt = 0, stroke = 0, stow = 1e4, flaskCol = '', supine = false, slotOf = grip, warm = 3;
  /** Smears weapon L by how fast its tip (at B) goes. While a hit freezes the world, the smear hangs in the air with it. */
  function smear(L, dt) {
    if (L !== wakeOf) { wakeOf = L; wakes = 0; wu.uSmear.value = omat.userData.u.uSmear.value = 0; } if (dt <= 0 || lash) return;
    clock += dt; const w = wake.pop(); wake.unshift(w); w.t = clock; w.m.copy(L.matrixWorld); w.x = B.x; w.y = B.y; w.z = B.z; wakes = Math.min(wake.length, wakes + 1);
    let i = 1; while (i < wakes - 1 && clock - wake[i].t < 40) i++;
    const o = wake[i], u = L.material.userData.u, v = i < wakes ? Math.hypot(w.x - o.x, w.y - o.y, w.z - o.z) / Math.max(1, clock - o.t) * 1000 : 0;            // tiles a second
    u.uSmear.value = clamp((v - 5) / 9, 0, 1); u.uWas.value.copy(o.m);
  }
  /** The wrist, so that the weapon's angle does not depend on the elbow's. */
  const wrist = () => (held === 'worn' ? 0 : T.haX - T.fRx);
  /** Lay pose o over the targets, p of the way. */
  const over = (p, o) => { if (p > 0) for (const k in o) T[k] = mix(T[k], o[k], p); };
  /** Both legs by where their soles go: ahead and aside of the hips, h: hip height over the ground. */
  const legs = (h, lf, ls, lh, rf, rs, rh) => { leg(lf, ls, h - lh, T.midX, le); T.lLx = le.x; T.lLz = le.z; T.kLx = le.k; leg(rf, rs, h - rh, T.midX, le); T.lRx = le.x; T.lRz = le.z; T.kRx = le.k; };
  /** Middle height at which the lower sole just touches the ground, with the legs as they are. */
  const stand = () => Math.max(THIGH * Math.cos(T.lLx + T.midX) + SHIN * Math.cos(T.lLx + T.kLx + T.midX), THIGH * Math.cos(T.lRx + T.midX) + SHIN * Math.cos(T.lRx + T.kRx + T.midX)) + HIP;
  /** On the rock: up the face hand over hand, over the lip, on all fours across the top, crouched at rest, or falling. */
  function climb(at, now) {
    const r = Math.cos(at.ph * Math.PI), e = Math.sin(now / 520);
    T.fast = 70;
    if (at.k === 'face') Object.assign(T, { midX: -.1, midY: .6, chX: .02, chY: .2 * r, neX: .3, aLx: 2.35 + .6 * r, fLx: .95 - .75 * r, aLz: -.22, aRx: 2.35 - .6 * r, fRx: .95 + .75 * r, aRz: .22, lLx: .95 - .6 * r, kLx: -1.35 + .75 * r, lRx: .95 + .6 * r, kRx: -1.35 - .75 * r, lLz: -.3, lRz: .3 });
    else if (at.k === 'lip') Object.assign(T, { midX: -.35, midY: .5, chX: -.55, neX: .5, aLx: 1.9 - 1.3 * at.ph, fLx: 1.1 - .9 * at.ph, aRx: 1.7 - 1.2 * at.ph, fRx: 1.2 - at.ph, lLx: 1.9, kLx: -1.9, lRx: .3 + at.ph, kRx: -.5 - at.ph });
    else if (at.k === 'crawl') Object.assign(T, { midX: -.95, midY: .4, chX: -.12, neX: .75, aLx: 1.35 + .45 * r, fLx: .25, aRx: 1.35 - .45 * r, fRx: .25, lLx: 1.15 - .4 * r, kLx: -1.6, lRx: 1.15 + .4 * r, kRx: -1.6, lLz: -.15, lRz: .15 });
    else if (at.k === 'fall') { const f = Math.sin(at.ph * 5); Object.assign(T, { midX: 1, midY: .6, chX: .3, neX: -.4, aLx: 2.5 + .5 * f, fLx: .4, aLz: -.7, aRx: 2.3 - .5 * f, fRx: .4, aRz: .7, lLx: .9 + .5 * f, kLx: -.9, lRx: .5 - .5 * f, kRx: -.7 }); }
    else Object.assign(T, { midX: -.3, midY: .34, chX: -.4 + .02 * e, neX: .45, aLx: 1.15, fLx: .25, aRx: 1, fRx: .3, lLx: 1.75, kLx: -2.1, lRx: 1.05, kRx: -2.05, lLz: -.25, lRz: .25 });
  }
  // ---- a blow's hands: blows.js says where they go, and the arms are bent to reach
  const JOINTS = [aL, fL, aR, fR, hand], FACE = new THREE.Quaternion(), TOP = new THREE.Vector3(0, 1, 0), WP = new THREE.Quaternion(), oldW = new THREE.Quaternion(), lastW = new THREE.Quaternion(), old = JOINTS.map(() => new THREE.Quaternion()), last = JOINTS.map(() => new THREE.Quaternion()), hold = { B: null }, MX = new THREE.Matrix4(), Q0 = new THREE.Quaternion(), Q1 = new THREE.Quaternion();
  const [G, GL, D, D2, S0, N, PO, X, Y, Z, CH] = Array.from({ length: 11 }, () => new THREE.Vector3());
  let bent = false, posed = false, armT = 1e9, armMs = 1, armMs2 = 1, spun = 0, thud = null;
  /** The i-th number of where the weapon is, s along the blow; a held one moves to where the charged blow starts. */
  const place = (P, s, i) => { const v = along(P, hold.B.there, s, i); return hold.ch ? mix(v, along(hold.B.left === P ? hold.C.left || P : hold.C.at, hold.C.there, s, i), hold.ch) : v; };
  const spot = (P, s, face, out) => { const b = place(P, s, 0) * Math.PI / 180 + face, r = place(P, s, 2); return out.set(CH.x - Math.sin(b) * r, CH.y + place(P, s, 1), CH.z - Math.cos(b) * r); };
  const aim = (s, face, out) => { point(place(hold.B.at, s, 3) + face * 180 / Math.PI, place(hold.B.at, s, 4) + hold.shake, out); return out; };
  /** Shoulder and elbow so that the fist is at `to` (moved closer if that is too far), the elbow out to its side (e: -1 left, 1 right). */
  function reach(sh, el, to, e, face) {
    sh.getWorldPosition(S0); N.copy(to).sub(S0); let d = N.length() || 1e-3; N.divideScalar(d); const far = (UPPER + LOWER) * .992, close = .1;
    if (d > far || d < close) { d = clamp(d, close, far); to.copy(S0).addScaledVector(N, d); }
    const c = clamp((UPPER * UPPER + d * d - LOWER * LOWER) / (2 * UPPER * d), -1, 1), n = Math.sqrt(1 - c * c);
    const back = .5 - 1.4 * Math.max(0, N.y); PO.set(Math.cos(face) * e * .6 + Math.sin(face) * back, -.7, -Math.sin(face) * e * .6 + Math.cos(face) * back);       // low hands: elbows back; high ones: elbows forward
    PO.addScaledVector(N, -PO.dot(N)).normalize();
    Y.copy(N).multiplyScalar(-c).addScaledVector(PO, -n); Z.copy(PO).multiplyScalar(c).addScaledVector(N, -n); X.crossVectors(Y, Z);
    sh.quaternion.copy(chest.getWorldQuaternion(Q0).invert()).multiply(Q1.setFromRotationMatrix(MX.makeBasis(X, Y, Z)));
    el.rotation.set(Math.acos(clamp((d * d - UPPER * UPPER - LOWER * LOWER) / (2 * UPPER * LOWER), -1, 1)), 0, 0);
  }
  function arms(st, a, dt) {
    const B = hold.B, face = st.face + spun;
    if (B) {
      root.updateMatrixWorld(true); chest.localToWorld(CH.set(0, .24, 0));
      spot(B.at, hold.s, face, G);
      const worn = held === 'worn', armed = !worn && B.at[0].length > 3, floor = root.position.y + .03, full = lash ? .1 : (tip ? tip.y : len) + (B.choke || 0); reach(aR, fR, G, 1, face);
      if (armed) {
        aim(hold.e, face, D); aim(hold.e + .03, face, D2).sub(D);
        const low = (floor - G.y) / full; if (D.y < low && low < 0) { const k = Math.sqrt((1 - low * low) / Math.max(1e-6, 1 - D.y * D.y)); D.set(D.x * k, low, D.z * k); if (B.ground && thud !== a && a.t >= hold.on) { thud = a; puff(G.x + D.x * full, G.z + D.z * full, root.position.y + .05, 10, 1.6, .075, 420, DUST, 1.5); } }        // the ground stops it, and pays for it
        D2.y -= .004; D2.addScaledVector(D, -D2.dot(D)); if (B.there >= .8 || D2.lengthSq() < 1e-9) D2.set(0, -1, 0).addScaledVector(D, D.y); D2.normalize();       // the edge leads
        Z.copy(D2).negate(); X.crossVectors(D, Z); Q1.setFromRotationMatrix(MX.makeBasis(X, D, Z));
        WP.copy(Q1);
      }
      hand.rotation.set(0, 0, 0);
      if (B.lo !== undefined && armed) {                                                 // the other hand takes the shaft where it can reach it
        aL.getWorldPosition(S0); const lo = B.lo - (B.slip || 0) * hold.s, near = S0.sub(G).dot(D), off = S0.lengthSq() - near * near, r = Math.sqrt(Math.max(0, .23 - off));
        GL.copy(G).addScaledVector(D, clamp(clamp(lo, near - r, near + r), Math.min(lo, -len * .3), Math.max(lo, -.08)));
      } else spot(B.left || FREE[B.tw[1] > B.tw[0] ? 0 : 1], hold.s, face, GL);
      reach(aL, fL, GL, -1, face);
    }
    FACE.setFromAxisAngle(TOP, -face); if (B && held !== 'worn' && B.at[0].length > 3) WP.premultiply(FACE); else grip.getWorldQuaternion(WP).premultiply(FACE);        // how the weapon lies, as seen from the way he faces
    // into a blow and out of it: what was left between where the arms were and where they should be fades away
    if (posed && !B && armT >= 0) { armT = -1; armMs = armMs2; }
    if (armT < 0) { armT = 0; JOINTS.forEach((j, i) => old[i].copy(last[i]).multiply(Q0.copy(j.quaternion).invert())); oldW.copy(lastW).multiply(Q0.copy(WP).invert()); } else armT += dt;
    if (armT < armMs) { const k = 1 - soft(armT / armMs); JOINTS.forEach((j, i) => j.quaternion.premultiply(Q0.identity().slerp(old[i], k))); WP.premultiply(Q0.identity().slerp(oldW, k));
      D.set(0, 1, 0).applyQuaternion(WP); if (D.z > 0 && held !== 'worn') WP.premultiply(Q0.setFromAxisAngle(X.crossVectors(D, TOP).normalize(), 5 * k * (1 - k) * D.z)); }       // a long blade changes shoulders over the head, not through it
    posed = !!B; bent = posed || armT < armMs; lastW.copy(WP);
    if (bent) grip.quaternion.copy(hand.getWorldQuaternion(Q0).invert()).multiply(FACE.invert().multiply(WP));
    JOINTS.forEach((j, i) => last[i].copy(j.quaternion));
  }
  /** The lash: loose, or in a blow a wave that runs down it, each bit of it later than the one before, all of it straight as it lands. */
  function whipIt(st, a, dt) {
    const B = hold.B, face = st.face + spun, L = lash, pos = L.g.attributes.position, nor = L.g.attributes.normal, firm = B && B.at[0].length > 3 ? hold.lash : 0;
    root.updateMatrixWorld(true); wep.localToWorld(G.set(0, .12, 0));
    if (firm > 0) { L.t[0] = G.x; L.t[1] = G.y; L.t[2] = G.z; for (let j = 1; j < LASH; j++) { aim(strike(a.t, hold.from + hold.L * (.15 + .72 * j / LASH), hold.on, B.there), face, D); for (const [i, v] of [[0, D.x], [1, D.y], [2, D.z]]) L.t[3 * j + i] = L.t[3 * j - 3 + i] + v * LINK; } }
    stepLash(L, dt, G.x, G.y, G.z, root.position.y + .02, st, 1 - (1 - firm) ** (dt / 16));
    if (a && a.k === 'swing' && B && a.t >= hold.on && thud !== a && !a.work) { thud = a; const e = 3 * LASH - 3; puff(L.p[e], L.p[e + 2], L.p[e + 1], 7, 2.2, .035, 200, CRACK, 1.6); }
    MX.copy(wep.matrixWorld).invert();
    for (let i = 0; i < TUBE; i++) {                                                   // a smooth curve through the points, in the handle's own space
      const u = i / (TUBE - 1) * (LASH - 1), j = Math.min(LASH - 2, u | 0), f = u - j, r = i === TUBE - 1 ? .001 : .02 * (1 - .7 * i / TUBE) * (i > TUBE * .72 && i % 4 === 0 ? 2.1 : 1);
      node(j - 1, S0); node(j, X); node(j + 1, Y); node(j + 2, Z);
      N.set(0, 0, 0); D2.set(0, 0, 0); for (const [v, k, d] of [[S0, -.5 * f + f * f - .5 * f ** 3, -.5 + 2 * f - 1.5 * f * f], [X, 1 - 2.5 * f * f + 1.5 * f ** 3, -5 * f + 4.5 * f * f], [Y, .5 * f + 2 * f * f - 1.5 * f ** 3, .5 + 4 * f - 4.5 * f * f], [Z, -.5 * f * f + .5 * f ** 3, -f + 1.5 * f * f]]) { N.addScaledVector(v, k); D2.addScaledVector(v, d); }
      D2.normalize(); PO.set(1, 0, 0).addScaledVector(D2, -D2.x); if (PO.lengthSq() < .01) PO.set(0, 0, 1); PO.normalize(); S0.crossVectors(D2, PO);
      for (let k = 0; k < SIDES; k++) { const w = k / SIDES * Math.PI * 2, c = Math.cos(w), s = Math.sin(w), at = L.first + i * SIDES + k, nx = PO.x * c + S0.x * s, ny = PO.y * c + S0.y * s, nz = PO.z * c + S0.z * s; pos.setXYZ(at, N.x + nx * r, N.y + ny * r, N.z + nz * r); nor.setXYZ(at, nx, ny, nz); }
    }
    pos.needsUpdate = nor.needsUpdate = true;
  }
  const node = (j, out) => { j = clamp(j, 0, LASH - 1) * 3; return out.set(lash.p[j], lash.p[j + 1], lash.p[j + 2]).applyMatrix4(MX); };
  const ease = (o, ax, v, k) => { o.rotation[ax] += (v - o.rotation[ax]) * k; };
  return { root, blood(k) { if (bloody()) wu.uBlood.value = Math.min(1, wu.uBlood.value + k); }, dispose() { tackle.dispose(); scene.remove(root, trail); tgeo.dispose(); if (lash) lash.g.dispose(); trail.material.dispose(); wmat.dispose(); omat.dispose(); skel.dispose(); for (const m of [...Object.values(parts), ...Object.values(trim)]) m.material.dispose(); }, update(P, st, dt) {
    dress(P);
    root.position.set(st.x, st.z, st.y); root.rotation.y = st.face;
    const now = performance.now(), v = st.speed, near = ms => 1 - Math.exp(-dt / ms), a = st.act, swims = st.swim && !st.cl;
    // how it travels: which way against the facing, how fast, and a slower copy of that, so that a change of speed can be leaned into
    const mx = st.x - ox, my = st.y - oy; ox = st.x; oy = st.y; if (v > .15 && mx * mx + my * my > 1e-9) dir = wrap(Math.atan2(-mx, -my) - st.face);
    spd += (v - spd) * near(45); const vf = v * Math.cos(dir), vs = -v * Math.sin(dir), pf = clamp(vf - slowF, -4, 2.5), ps = clamp(vs - slowS, -3, 3); slowF += (vf - slowF) * near(210); slowS += (vs - slowS) * near(210);
    const run = Math.min(1, spd / 3.4), dash = clamp((spd - 3.7) / 1.7, 0, 1), calm = clamp(1 - spd * 1.4, 0, 1), braking = pf < -1.6 && v < 1.5 ? clamp((-pf - 1.6) / 1.6, 0, 1) : 0;
    // the hips turn into the way of travel while the chest keeps to the facing; standing, the feet stay planted and catch up in small steps
    if (feet === null) { feet = was = st.face; }
    const turned = wrap(st.face - was); was = st.face; if (dt > 0) headY += (clamp(turned / dt * 90, -.6, .6) - headY) * near(110);
    if (calm < .5) { const h = hipTurn(dir, rev); rev = h.rev; turn += (h.turn * (dash > .3 ? .3 : 1) - turn) * near(95); feet = st.face + turn; stepAt = 1; } else {
      let o = wrap(feet - st.face); if (stepAt >= 1 && Math.abs(o) > .5) { stepAt = 0; stepFrom = o; }
      if (stepAt < 1) { stepFrom = wrap(stepFrom - turned); stepAt = Math.min(1, stepAt + dt / 300); feet = st.face + stepFrom * (1 - soft(stepAt)); }
      o = clamp(wrap(feet - st.face), -1.05, 1.05); feet = st.face + o; turn += (o - turn) * near(50);
    }
    // stride: each sole is put on the ground and stays there while the body passes over it
    stride(spd, Math.cos(dir), g); walk = (walk + spd * dt / 1000 / g.len) % 1; wet += ((st.wade ? 1 : 0) - wet) * near(160);
    const sw = Math.cos(walk * 2 * Math.PI) * run, e = calm, breath = Math.sin(now / 610), sway = clamp(Math.sin(now / 2900) * 2.2, -1, 1) * .032 * e, look = Math.sin(now / 2300) * Math.sin(now / 3700);
    const q = dir - R.hy.cur, cf = Math.cos(q) * (1 - e), cs = -Math.sin(q) * (1 - e), stepping = stepAt < 1 ? Math.sin(stepAt * Math.PI * 2) * .09 : 0;
    let jx = 0, jz = 0, jy = 0, dip = 0; const hit = st.hit, rolling = a && a.k === 'roll';
    if (hit && hit.t < 900 && !rolling && !st.cl) {                                     // thrown away from the blow; a big one buckles the knees and takes a step
      const big = clamp((hit.n - .12) * 4, 0, 1), rel = wrap(hit.a - st.face), j = jolt(hit.t, 48 + 50 * big) * Math.min(.62, .16 + hit.n * 1.15) * (a ? .4 : 1);
      jx = Math.cos(rel) * j; jz = -Math.sin(rel) * j; jy = -Math.sin(rel) * j * .8 + Math.cos(rel) * j * .3; dip = big * .17 * jolt(hit.t - 50, 120) * (a ? .3 : 1);
    }
    const bend = .03 + .12 * g.half * run + .03 * wet, h = THIGH + SHIN - bend - dip - .05 * braking - g.bob * (1 - e) * Math.cos((walk - g.duty / 2) * 4 * Math.PI) + breath * .002;
    Object.assign(T, { midX: -.05 * Math.max(0, cf) * run - .15 * dash - .03 * pf * Math.min(1, run + e), midY: 0, midZ: 0, shX: sway, hy: turn - sw * .12, chX: -.05 - .05 * run - .2 * dash + .016 * breath - .045 * pf, chY: sw * .14, chZ: -.03 * ps - sway * 1.2, neX: .01 + .06 * run + .3 * dash - .01 * breath, neY: headY + look * .5 * e,
      aLx: -sw * (.5 + .4 * dash) + .08 + .1 * dash, aLy: 0, aLz: -.13 - .02 * breath, aRx: sw * .4 + .33, aRz: .16 + .02 * breath, fLx: .3 + .55 * run + .75 * dash + .15 * sw, fRx: .38 + .4 * run + .3 * dash, haX: -.75, haZ: -.6, roll: 0, fast: 14, mix: 190 });
    const pose = (k, sd) => { foot(k, g.duty, fo); const s = fo.s - .12, lift = fo.h * (g.lift + .13 * wet) * (1 - e); return [s * g.half * cf + (sd < 0 ? .05 : -.05) * e, s * g.half * cs * .7 + sd * (.03 * e - .035 * run) - sway, lift + Math.max(0, -sd * stepping)]; };
    const [lf, ls, lh] = pose(walk, -1), [rf, rs, rh] = pose(walk + .5, 1); legs(h, lf + .3 * braking - dip * .5, ls, lh, rf - dip * 1.6, rs, rh); T.midY = h + HIP;
    let doing = 'go', spin = 0, tr = 0, dart = 0;
    if (held === 'shoulder') Object.assign(T, { aRx: .75 + sw * .08, fRx: 1.75, haX: .95, haZ: 0, aRz: .1 });
    else if (held === 'upright') Object.assign(T, { aRx: .55 + sw * .12, fRx: .7, haX: .15 - .5 * run, haZ: -.05, aRz: .12 });
    else if (held === 'bow') Object.assign(T, { haX: .45 - sw * .45 - .35, haZ: 0 });
    // left alone for a while, the hero strikes a pose
    const lies = st.dead || (P.buffs && P.buffs.feign > 0 && !a && v < .3 && !st.cl), sits = st.sit && !a && !lies, camps = a && (a.k === 'camp' || a.k === 'open') && a.t < a.dur - 350, fishing = a && !swims && !st.cl && (a.k === 'fish' || a.k === 'reel');
    still = run > .02 || a || lies || sits || swims || st.cl || (hit && hit.t < 900) || sat > 0 || down > 0 ? 0 : still + dt;
    if (still > 5000) { doing = 'pose'; Object.assign(T, { chY: .55, chX: .1 + .016 * breath, neX: .1, neY: .3 + look * .3, aLx: 2.1, aLz: .5, fLx: 2.1, aRz: .55, ...(held === 'low' ? { aRx: -.35, fRx: .5 } : {}), lLx: .35, lLz: -.2, kLx: -.5, lRx: -.12, lRz: .16, kRx: -.05, hy: 0, fast: 170, mix: 0 }); T.midY = stand(); }
    if (swims) {                                                                        // upright and treading until it goes somewhere, then long pulls with a frog's kick
      const go = soft((spd - .3) / 1.1); stroke = (stroke + dt / mix(1500, 1250, go)) % 1; const c = Math.cos(stroke * 2 * Math.PI), s = Math.sin(stroke * 2 * Math.PI), ext = .5 + .5 * c, pull = Math.max(0, s), tuck = Math.max(0, -s);
      Object.assign(T, { midX: mix(-.12, -1.2, go), midY: mix(.05 + .03 * c, .34 + .03 * pull, go), shX: 0, hy: 0, chX: mix(-.1, .12 * pull, go), chY: 0, chZ: 0, neX: mix(.1, .95, go), aLx: mix(.85 + .15 * s, 1.5 + 1.35 * ext, go), aRx: mix(.85 - .15 * s, 1.5 + 1.35 * ext, go), aLz: mix(-.75 - .3 * c, -.12 - .95 * pull, go), aRz: mix(.75 - .3 * c, .12 + .95 * pull, go),
        fLx: mix(.55, .15 + 1.5 * tuck, go), fRx: mix(.55, .15 + 1.5 * tuck, go), haZ: 0, lLx: mix(.55 + .35 * s, .1 + 1.1 * tuck, go), lRx: mix(.55 - .35 * s, .1 + 1.1 * tuck, go), kLx: mix(-1 - .45 * c, -.12 - 1.7 * tuck, go), kRx: mix(-1 + .45 * c, -.12 - 1.7 * tuck, go), lLz: mix(-.2, -.1 - .45 * tuck, go), lRz: mix(.2, .1 + .45 * tuck, go), fast: 60, mix: 0 }); T.haX = mix(-.9, .4 - T.aRx, go); doing = 'swim';
    }
    // down by the fire, on one knee over it, and flat on the ground: each is a way down that the hero comes back up by, faster when wanted
    const up = a || run > .1 ? 3.2 : 1.5, to = (n, on, ms) => clamp(n + (on ? dt : -dt * up) / ms, 0, 1);
    sat = to(sat, sits && !swims, 800); knelt = to(knelt, camps && !swims, a && a.k === 'open' ? 240 : 420); down = !st.dead && (swims || st.cl) ? 0 : clamp(down + (lies ? dt * (st.dead ? 1 : 1.25) : -dt * up), 0, 960); if (lies && down <= dt * 1.25) supine = !!st.dead && !!hit && hit.t < 1500 && Math.cos(hit.a - st.face) > .1;   // it falls the way the blow threw it
    if (sat > 0) { const p = soft(sat), hh = mix(h, .06, p); over(p, { midX: .05, midZ: .34, hy: 0, chX: -.3 + .016 * breath, chY: .05, neX: .12, neY: look * .4, aLx: 1.05, aLz: -.1, fLx: .75, aRx: .75, aRz: .2, fRx: .9, haX: 0 }); legs(hh, .4 * p, -.05 * p, 0, .61 * p, .16 * p, .02 * p); T.midY = hh + HIP; }
    if (knelt > 0) { const p = soft(knelt), hh = mix(h, .33, p), k = a && a.k === 'camp' ? a.t : 0, lift = a && a.k === 'open' ? soft((a.t - 120) / 560) : -1, spark = k > 850 ? Math.max(0, Math.sin((k - 850) / 230 * Math.PI)) ** 3 : 0, lay = k < 850 ? Math.sin(k / 850 * Math.PI * 3) : 0; over(p, { midX: -.1, hy: 0, chX: -.62 + .06 * lay, chY: .12 * lay, neX: -.1, aLx: 1.05 + .2 * lay, aLz: .12, fLx: .55, aRx: 1.1 - .2 * lay + .3 * spark, aRz: -.14, fRx: .5 + .75 * spark, haX: 0 }); if (lift >= 0) over(p, { chX: -.5 + .3 * lift, chY: 0, neX: -.25 * lift, aLx: 1 + .75 * lift, aLz: .06, fLx: .5 - .2 * lift, aRx: 1 + .75 * lift, aRz: -.06, fRx: .5 - .2 * lift });       // both hands under the lid, and up
      legs(hh, .3 * p, -.03, 0, 0, .02, 0); T.lRx = mix(T.lRx, .1, p); T.kRx = mix(T.kRx, -1.75, p); T.midY = hh + HIP; }
    if (down > 0) { const p = soft(down / 380), k = clamp((down - 330) / 560, 0, 1) ** 2, fall = supine ? SUPINE : PRONE; over(p, KNEEL); over(p, { hy: 0, chY: 0, neY: 0, chZ: 0, midZ: 0, shX: 0, lLz: -.12, lRz: .14 }); if (k > 0) { over(k, fall); if (supine) { const q = soft(k * 2.6); T.lLx = mix(T.lLx, 1.5 - T.midX, q); T.lRx = mix(T.lRx, 2.23 - T.midX, q); T.kLx = mix(T.kLx, -.1, q); T.kRx = mix(T.kRx, -1.35, q); } T.midY += .16 * Math.sin(k * Math.PI) * (1 - k); } T.haZ = 0; }
    const at = a && (a.at || a.dur * .42), key = a && a.k === 'swing' ? a : null, blow = key ? blowOf(P.wep && P.wep.type, a.code, a.work) : a && (a.k === 'cast' || a.k === 'throw') ? CASTS[a.id || a.k] : null; hold.B = null;
    if (st.dead || (down > 0 && !a)) doing = 'down';
    else if (st.cl) { climb(st.cl, now); T.hy = T.shX = T.midZ = T.chZ = T.neY = 0; T.mix = 0; doing = 'climb'; }
    else if (rolling) {
      const k = Math.min(1, a.t / (a.dur * .82)), tuck = Math.sin(Math.min(1, k * 1.15) * Math.PI); doing = 'roll'; dart = Math.sin(Math.min(1, a.t / 190) * Math.PI);
      Object.assign(T, { chX: -1.2 * tuck, neX: -.9 * tuck, lLx: 2 * tuck, lRx: 1.8 * tuck, aLx: 1.2 * tuck, aRx: 1.1 * tuck, fLx: .4 + 1.3 * tuck, fRx: .4 + 1.1 * tuck, kLx: -2.1 * tuck, kRx: -2 * tuck, haX: -.6, fast: 28, mix: 0, midY: .8 - .34 * tuck, hy: 0, chY: 0, neY: 0, shX: 0, haZ: 0 });
      T.midX = k >= .95 ? 0 : -Math.PI * 2 * Math.min(1, k * 1.06); R.midX.cur = T.midX;
    } else if (a && a.k === 'back') { doing = 'back'; Object.assign(T, { chX: -.5, midY: .72 + .14 * Math.sin(Math.min(1, a.t / 260) * Math.PI), lLx: .9, lRx: -.5, aLx: .8, haZ: 0, hy: 0, fast: 45, mix: 0 }); }
    else if (a && a.k === 'drink') { const p = soft(a.t / 230) * (1 - soft((a.t - a.dur + 260) / 260)), gulp = Math.sin(a.t / 62) * .03; doing = 'drink'; over(p, { aLx: 1.55 + gulp, aLy: -.9, aLz: 0, fLx: 1.45, neX: .42 + gulp, neY: 0, chX: .13, haZ: 0 }); }
    else if (fishing) {                                                                // back over the shoulder, out over the water, wait; then haul and wind
      const f = a.k === 'fish', out = f ? soft((a.t - 350) / 150) : 0, q = f ? soft((a.t - 560) / 380) : 1, u = f ? 1 - soft((a.t - 330) / 150) : 0, h = f ? 0 : soft(a.t / 220) * (1 - soft((a.t - 640) / 260)), w = f ? 0 : h * Math.sin(a.t / 48), b = a.bite ? 1 : 0; doing = 'fish'; T.mix = f ? 170 : 90;
      over(run > .1 ? .6 : 1, { aRx: mix(mix(.72 + .02 * breath, 1.35, out - q), 2.5, u) + .5 * h - .1 * b, fRx: mix(mix(.95, .2, out - q), 1.5, u) + .5 * h, aRz: -.08, haX: -.6, haZ: 0, aLx: mix(.75, .35, u) + .25 * h, aLz: .22 * (1 - u), fLx: 1.15 + .3 * w, chX: mix(-.07 - .12 * (out - q) - .06 * b, .14, u) + .22 * h, chY: mix(.12, -.3, u), neX: -.14 + .1 * h, neY: 0 });
    }
    else if (a && a.k === 'work') {                                                    // felling, mining: in the wood on the beat of the game's own blows
      const p = a.left ? beat(a.t, 250) : 1 - soft(a.t / 300); doing = 'work';
      Object.assign(T, { aRz: .16, haZ: 0, hy: 0, lLx: .42, kLx: -.4, lRx: -.36, kRx: -.25, lLz: -.08, lRz: .08, mix: 90 }); T.aRx = mix(2.35, 1.15, p); T.fRx = mix(1.05, .3, p); T.haX = mix(-.35, -2, p); T.chX = mix(.12, -.38, p); T.chY = mix(-.35, .2, p);
      T.aLx = T.aRx * .96; T.aLz = .62; T.aRz -= .42; T.fLx = T.fRx + .15; T.midY = stand();
    } else if (blow) {
      const B = blow, cast = !key, on = cast ? B.ms : a.style === 'shot' ? at - Math.min(100, at * .3) : at, wound = !cast && a.ch > 60 && !a.free, begin = cast ? 0 : Math.max(on * .45, on - 170), L = on - begin, ch = wound ? soft((a.ch - 60) / 300) : 0, C = ch ? blowOf(P.wep.type, 11) : B; doing = 'swing' + (a.id || a.code || a.k) + (wound ? '+' : '');
      const rest = soft((a.t - Math.max(on + 90, a.dur * .72)) / (a.dur * .4)), was = { ...T }, go = (from, more) => (wound ? 0 : strike(a.t, begin + L * from, on, Math.min(.96, B.there + more))), arc = from => { const s = go(from, 0); return s - .05 * soft(a.t / (begin || 1)) * Math.max(0, 1 - s / B.there); };      // it creeps on back before it comes
      const hk = go(...HIPS), ck = go(...CHEST), from0 = k => mix(B[k][0], C[k][0], ch), f0 = i => mix(B.feet[0][i], C.feet[0][i], ch);
      T.chY = mix(from0('tw'), B.tw[1], ck); T.chX = mix(from0('lean'), B.lean[1], ck) - .07; T.midX = T.chX * .14; T.hy = mix(from0('tw') * .45, B.tw[1] * .5, hk); T.neX = -.45 * T.chX; T.neY = T.shX = T.chZ = 0;
      if (B.neck) T.neX = mix(B.neck[0], B.neck[1], ck);
      if (ch) T.chX += .1 * ch;
      if (swims) { T.midX = -.4; T.midY = .06; } else {                                 // the feet: put down where the blow wants them, one lifted over to its new place
        const c0 = Math.cos(T.hy), s0 = Math.sin(T.hy), sole = [];
        for (const e of [-1, 1]) { const i = e < 0 ? 1 : 3, f = mix(f0(i), B.feet[1][i], hk), q = mix(f0(i + 1), B.feet[1][i + 1], hk); sole.push(f * c0 - q * s0, f * s0 + q * c0 - .1 * e, Math.min(.13, Math.abs(B.feet[1][i] - f0(i)) * .3) * Math.sin(Math.PI * hk)); }
        legs(THIGH + SHIN - mix(f0(0), B.feet[1][0], hk), ...sole);
      }
      if (B.spin && !wound) { spin = whirl(a.t, begin, on, a.dur * .92, B.spin); if (!swims) { T.kLx -= .5 * Math.sin(spin / 2); T.lLx += .3 * Math.sin(spin / 2); } }
      if (rest) over(rest * .75, was);
      if (!swims) T.midY = stand() + (B.hop || 0) * Math.sin(Math.PI * clamp((a.t - on * .3) / (on * .75), 0, 1)) * (wound ? 0 : 1);
      T.mix = cast ? 75 : Math.max(50, on * .62 - a.t);
      hold.B = B; hold.C = C; hold.ch = ch; hold.s = arc(HAND); hold.e = arc(EDGE); if (rest) { hold.B = null; armMs2 = a.dur * .42; } hold.shake = ch * Math.sin(now / 17) * 2; hold.lash = cast || wound ? 0 : clamp((a.t - begin) / (L * .45), 0, 1) * (1 - soft((a.t - on) / 70)); hold.from = begin; hold.L = L; hold.on = on;
      const k = a.t / a.dur, c = on / a.dur; if (key && !wound && k > c * .72 && k < c + .32) tr = Math.sin(Math.min(1, (k - c * .72) / (c * .28 + .32)) * Math.PI);
    } else if (key) {                                                                  // draw, hold, loose
      const k = a.t / a.dur, up = k < at / a.dur * .72; doing = 'shot';
      Object.assign(T, { fRx: 0, kLx: -.35, kRx: -.35, aRz: .16, haZ: 0, aRx: 1.5, haX: held === 'bow' ? -.72 : -2.25, aLx: 1.5, fLx: up ? 1.1 + .9 * Math.min(1, k * a.dur / at) : .5, aLz: .35, chY: up ? .45 : .25, chX: up ? .05 : .15, fast: 50, mix: 0 });
    }
    if (st.grab > 0 && !st.cl && !a) { const p = Math.min(1, st.grab * 1.6); T.aLx += (2.7 - T.aLx) * p; T.fLx += (.4 - T.fLx) * p; T.aRx += (1.9 - T.aRx) * p; T.neX = .2 * p; }   // feeling for a hold
    if (doing === 'climb') T.midY /= .7;                                                // the climbing poses are written for a .56 hip; the sculpt's is .8
    // the weapon goes on the back when the hands are wanted: over the shoulder, and it changes hands while the arm is there
    const sling = held !== 'worn' && !st.dead && (st.cl || sits || camps || fishing || (sat > .5 && !a)) ? back : st.dead ? wep.parent : grip;
    if (slotOf !== sling) { slotOf = sling; stow = 0; }
    stow += dt; if (key) stow = Math.max(stow, 1e3);
    if (wep.parent !== sling && stow > 150) { root.updateMatrixWorld(true); sling.attach(wep); }
    const onBack = wep.parent === back, w4 = near(key ? 14 : 60), low = sat > .3; if (onBack) low ? V.set(.22 * len, -.42 * len, 0) : V.set(.2, .16 + Math.max(0, len - 1.05), 0); else V.set(0, held !== 'worn' && blow && blow.choke || 0, 0); wep.position.lerp(V, w4);
    wep.quaternion.slerp(slot.setFromEuler(EU.set(0, !onBack && P.wep && P.wep.type === 'Scythe' && !a ? Math.PI / 2 : 0, onBack ? (low ? .48 : Math.PI - .46) : 0)), w4);       // at rest a scythe's blade arches over the head: from behind it would be edge on
    if (stow < 330 && held !== 'worn' && !key && !rolling) over(Math.sin(stow / 330 * Math.PI) ** .7, { aRx: 2.75, aRz: .1, fRx: 2.3, haX: 1.6 });
    // the bottle: in the left hand from the belt until it is empty, or until it is thrown
    const has = a && ((a.k === 'drink' && a.t > 70 && a.t < a.dur - 130) || (a.k === 'throw' && a.t < CASTS.throw.ms)); flask.visible = !!has || warm > 0; flask.scale.setScalar(has ? 1 : 1e-3); if (warm) warm--;   // drawn unseen at first, so that its shader is ready
    if (has && a.col !== flaskCol) { TC.set(flaskCol = a.col); for (let i = 0; i < fcol.count; i++) { const y = FLASK.attributes.position.getY(i), k = .75 - .3 * (y > .086); y > .126 ? fcol.setXYZW(i, .3, .17, .08, 0) : fcol.setXYZW(i, TC.r * k, TC.g * k, TC.b * k, 1); } fcol.needsUpdate = true; }
    // blend into this frame's targets
    if (doing !== mode || (a && a !== from)) { if (hold.B || (posed && !blow)) { armMs = Math.max(90, T.mix); armT = -1; } mode = doing; from = a; fade = 0; fadeMs = T.mix; for (const r of RIG) r.off = fadeMs ? r.cur - (r.k === 'haX' ? wrist() : T[r.k]) : 0; }
    fade += dt; const left = fadeMs ? 1 - soft(fade / fadeMs) : 0, k = near(T.fast);
    for (const r of RIG) r.cur += ((r.k === 'haX' ? wrist() : T[r.k]) + r.off * left - r.cur) * (r.k === 'midX' && T.fast > 40 ? near(70) : k);
    if (bent) { for (const j of JOINTS) j.rotation.set(0, 0, 0); grip.rotation.set(held === 'worn' ? 0 : -Math.PI / 4, 0, 0); }      // a blow turns them in ways the poses do not
    for (const r of RIG) r.o[r.ax] = r.cur;
    if (!hold.B || !hold.B.spin) spun = wrap(spun) * (1 - near(60)); else spun = spin;
    chest.rotation.y = R.chY.cur - R.hy.cur + jy; chest.rotation.x += jx; chest.rotation.z += jz; mid.rotation.x += jx * .35; mid.rotation.z = jz * .3; mid.rotation.y = spun;
    neck.rotation.x += jx * .6; neck.rotation.y = clamp(R.neY.cur - R.chY.cur * .7, -1.1, 1.1) - jy * .5; neck.rotation.z = -jz * .4; root.position.y -= .28 * wet;
    arms(st, a, dt);
    if (lash) whipIt(st, a, dt);
    tackle.update(fishing ? a : null, now);
    // the cape: hangs, streams out with speed, and its lower half lags behind (jiggle)
    const wind = run * (.35 + .65 * Math.cos(dir)), fly = -.05 - .6 * wind - .08 * Math.sin(now / 340) * (1 + wind) - chest.rotation.x * (1 - wind * .5);
    ease(c1, 'x', Math.min(.05, fly), 1 - Math.exp(-dt / 110)); ease(c2, 'x', -.06 - .35 * wind + .16 * Math.sin(now / 210 - .9) * (.4 + wind), 1 - Math.exp(-dt / 190)); ease(c1, 'z', sw * .1 - ps * .05, 1 - Math.exp(-dt / 160));
    SLOTS.forEach((p, si) => trim[p].wag.forEach((w, i) => { swing[si][i].rotation[w.ax] = Math.sin(now / 190 + i * 1.7) * w.amp; }));
    // a blade remembers its work for a while; a held blow heats it
    wu.uBlood.value = Math.max(0, wu.uBlood.value - dt / 40000);
    const hot = a && a.k === 'swing' ? (a.full ? 1 : a.ch > 0 ? Math.min(1, a.ch / 750) * .55 + (a.ch >= 750 ? .45 : 0) : 0) : 0; wu.uHot.value += (hot - wu.uHot.value) * (1 - Math.exp(-dt / 90));
    root.scale.set(TALL * (1 - .1 * dart), TALL * (1 - .12 * dart), TALL * (1 + .38 * dart));                // the first instant of a roll is a smear too
    if (tr > .02) {
      root.updateMatrixWorld(true);
      const L = blow && blow.other ? off : wep, sg = held === 'worn' ? -1 : 1;
      A.set(0, sg * len * (held === 'worn' ? .1 : tip ? .85 : len > .9 ? .62 : .5), 0); if (tip) B.copy(tip); else B.set(0, sg * len, 0); L.localToWorld(A); L.localToWorld(B);
      if (lash) { A.fromArray(lash.p, 3 * (LASH - 4)); B.fromArray(lash.p, 3 * (LASH - 1)); }
      smear(L, dt);
      if (dt > 0) { past.unshift([A.x, A.y, A.z, B.x, B.y, B.z]); if (past.length > TP) past.pop(); }
    } else { if (dt > 0) past.pop(), past.pop(); wakes = 0; wu.uSmear.value = omat.userData.u.uSmear.value = 0; }
    trail.visible = past.length > 1;
    if (trail.visible) {
      TC.set(a && a.full ? '#ff7a2a' : wu.uBlood.value > .35 ? '#ff6a5a' : P.wep && P.wep.col && P.wep.q !== 'Plain' ? P.wep.col : '#fff2c8');
      for (let i = 0; i < TN; i++) { const u = Math.min(i / SUB, past.length - 1), j = u | 0, x = u - j, p0 = past[Math.max(0, j - 1)], p1 = past[j], p2 = past[Math.min(j + 1, past.length - 1)], p3 = past[Math.min(j + 2, past.length - 1)], f = Math.max(0, 1 - u / past.length) ** 1.6 * (len > .9 ? .34 : .5);
        for (let k = 0; k < 6; k++) tpos[i * 6 + k] = p1[k] + .5 * x * (p2[k] - p0[k] + x * (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k] + x * (3 * (p1[k] - p2[k]) + p3[k] - p0[k])));        // round, however few frames there were
        for (const j of [0, 1]) tcol.set([TC.r * f * (j ? 1 : .1), TC.g * f * (j ? 1 : .1), TC.b * f * (j ? 1 : .1)], i * 6 + j * 3); }
      tgeo.attributes.position.needsUpdate = tgeo.attributes.color.needsUpdate = true;
    }
  } };
}
