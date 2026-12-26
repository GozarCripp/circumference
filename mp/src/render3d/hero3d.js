// render3d/hero3d.js — the hero: a sculpted, figure that wears the equipped gear, and the poses it moves through.
// Every joint eases toward its target angle, so any two poses blend: that is all the "animation blending" there is.
import * as THREE from '../../../vendor/three.module.min.js';
import { bloody } from './gore.js';
import { U, ENV } from './mats.js';
import { slug } from '../core/util.js';
import { LOOKS } from '../data/gearlook.js';
import { TRIMS as HARD } from './trims-hard.js';
import { TRIMS as ODD } from './trims-odd.js';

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
/** Steel (colour alpha 1) has a hard glint and takes blood; a charging weapon heats up. */
function steel() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5, side: THREE.DoubleSide }), u = m.userData.u = { uBlood: { value: 0 }, uHot: { value: 0 }, uLen: { value: 1 } };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u, { uSun: U.uSun, uSunCol: U.uSunCol, uSky: U.uSky, uZen: U.uZen });
    s.vertexShader = 'varying vec3 vO;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvO = position;');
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
const WORN = /^(Fist Weapons|Claws)$/, PAIR = WORN, SHOULDER = /great|scythe/i, UPRIGHT = /spear|halberd|staff|flame/i, TWO = /great|spear|halberd|scythe|staff|twin|katana/i;
/** How a weapon is carried at rest. */
const carry = t => (WORN.test(t) ? 'worn' : /bow$/i.test(t) && t !== 'Crossbow' ? 'bow' : UPRIGHT.test(t) ? 'upright' : SHOULDER.test(t) ? 'shoulder' : 'low');

/** One figure: { root, update(P, st, dt) }. st: { x, z, y, face, speed, act, swim, dead, hurt }. */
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
  root.scale.setScalar(.95);
  let look = '', walk = 0, still = 0;
  const grip = joint(hand, 0, -.06, 0), gripL = joint(hL, 0, -.06, 0), wmat = steel(), wu = wmat.userData.u;
  const [wep, off] = [grip, gripL].map(g => { const m = new THREE.Mesh(undefined, wmat); m.castShadow = true; m.frustumCulled = false; g.add(m); return m; });
  // slash trail: a ribbon through where the blade has just been
  const TN = 14, tpos = new Float32Array(TN * 6), tcol = new Float32Array(TN * 6), tgeo = new THREE.BufferGeometry(), past = [], A = new THREE.Vector3(), B = new THREE.Vector3(), TC = new THREE.Color();
  tgeo.setAttribute('position', new THREE.BufferAttribute(tpos, 3)); tgeo.setAttribute('color', new THREE.BufferAttribute(tcol, 3));
  tgeo.setIndex([...Array(TN - 1).keys()].flatMap(i => [2 * i, 2 * i + 1, 2 * i + 3, 2 * i, 2 * i + 3, 2 * i + 2]));
  const trail = new THREE.Mesh(tgeo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  trail.frustumCulled = false; trail.visible = false; scene.add(trail);
  let held = 'low', len = 1, two = false, tip = null;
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
    held = g ? carry(w.type) : 'worn'; two = !!g && TWO.test(w.type) && held !== 'bow'; wu.uBlood.value = 0;
    wep.visible = !!g; off.visible = !!g && PAIR.test(w.type);
    if (g) { for (const m of [wep, off]) m.geometry = g; len = held === 'worn' ? .3 : g.boundingBox.max.y; } else len = .12;
    tip = null;                                                                      // a scythe cuts with the blade set across the shaft, not with its top
    if (g && w.type === 'Scythe') { const p = g.attributes.position; let i = 0; for (let j = 1; j < p.count; j++) if (p.getZ(j) < p.getZ(i)) i = j; tip = new THREE.Vector3().fromBufferAttribute(p, i); }
    wu.uLen.value = held === 'worn' ? .05 : len;
    grip.rotation.x = held === 'worn' ? 0 : -Math.PI / 4;                                    // poses are written for a weapon held at 45 degrees
  }

  const T = {};                                                                      // joint targets this frame
  /** On the rock: up the face hand over hand, over the lip, on all fours across the top, crouched at rest, or falling. */
  function climb(at, now) {
    const r = Math.cos(at.ph * Math.PI), e = Math.sin(now / 520);
    T.two = 0; T.fast = 70;
    if (at.k === 'face') Object.assign(T, { midX: -.1, midY: .6, chX: .02, chY: .2 * r, neX: .3, aLx: 2.35 + .6 * r, fLx: .95 - .75 * r, aLz: -.22, aRx: 2.35 - .6 * r, fRx: .95 + .75 * r, aRz: .22, lLx: .95 - .6 * r, kLx: -1.35 + .75 * r, lRx: .95 + .6 * r, kRx: -1.35 - .75 * r, lLz: -.3, lRz: .3 });
    else if (at.k === 'lip') Object.assign(T, { midX: -.35, midY: .5, chX: -.55, neX: .5, aLx: 1.9 - 1.3 * at.ph, fLx: 1.1 - .9 * at.ph, aRx: 1.7 - 1.2 * at.ph, fRx: 1.2 - at.ph, lLx: 1.9, kLx: -1.9, lRx: .3 + at.ph, kRx: -.5 - at.ph });
    else if (at.k === 'crawl') Object.assign(T, { midX: -.95, midY: .4, chX: -.12, neX: .75, aLx: 1.35 + .45 * r, fLx: .25, aRx: 1.35 - .45 * r, fRx: .25, lLx: 1.15 - .4 * r, kLx: -1.6, lRx: 1.15 + .4 * r, kRx: -1.6, lLz: -.15, lRz: .15 });
    else if (at.k === 'fall') { const f = Math.sin(at.ph * 5); Object.assign(T, { midX: 1, midY: .6, chX: .3, neX: -.4, aLx: 2.5 + .5 * f, fLx: .4, aLz: -.7, aRx: 2.3 - .5 * f, fRx: .4, aRz: .7, lLx: .9 + .5 * f, kLx: -.9, lRx: .5 - .5 * f, kRx: -.7 }); }
    else Object.assign(T, { midX: -.3, midY: .34, chX: -.4 + .02 * e, neX: .45, aLx: 1.15, fLx: .25, aRx: 1, fRx: .3, lLx: 1.75, kLx: -2.1, lRx: 1.05, kRx: -2.05, lLz: -.25, lRz: .25 });
  }
  const ease = (o, ax, v, k) => { o.rotation[ax] += (v - o.rotation[ax]) * k; };
  return { root, blood(k) { if (bloody()) wu.uBlood.value = Math.min(1, wu.uBlood.value + k); }, dispose() { scene.remove(root, trail); tgeo.dispose(); trail.material.dispose(); wmat.dispose(); skel.dispose(); for (const m of [...Object.values(parts), ...Object.values(trim)]) m.material.dispose(); }, update(P, st, dt) {
    dress(P);
    root.position.set(st.x, st.z, st.y); root.rotation.y = st.face;
    const run = Math.min(1, st.speed / 3.4), now = performance.now();
    walk += st.speed * dt * .0042;
    const sw = Math.sin(walk) * run, idle = Math.sin(now / 520);
    Object.assign(T, { midX: 0, midY: .56 + Math.abs(Math.cos(walk)) * .05 * run + idle * .004, chX: .06 + .16 * run, chY: -sw * .16, hx: 0, neX: -.06 - .1 * run, lLx: sw * .95, lRx: -sw * .95,
      aLx: -sw * .8 + .1, aLz: -.12, aRx: sw * .45 + .35, aRz: .16 + idle * .02, haX: -.75, haZ: -.6, fast: 85,
      fLx: .35 + .9 * run, fRx: .4 + .5 * run, kLx: -.1 - 1.2 * run * Math.max(0, Math.cos(walk)), kRx: -.1 - 1.2 * run * Math.max(0, -Math.cos(walk)), lLz: -.1 * (1 - run), lRz: .1 * (1 - run) });
    // chest leans toward -z (forward) for a negative rotation about x
    T.chX = -T.chX;
    const a = st.act; let tr = 0;
    T.roll = 0; T.two = two && (held !== 'shoulder' || a) ? 1 : 0;
    if (held === 'shoulder') Object.assign(T, { aRx: .75 + sw * .08, fRx: 1.75, haX: .95, haZ: 0, aRz: .1 });
    else if (held === 'upright') Object.assign(T, { aRx: .55 + sw * .12, fRx: .7, haX: .15 - .5 * run, haZ: -.05, aRz: .12 }), T.two = 0;
    else if (held === 'bow') Object.assign(T, { haX: .45 - sw * .45 - .35, haZ: 0 });
    // left alone for a while, the hero strikes a pose
    still = run > .02 || a || st.dead || st.swim || st.cl || st.hurt > 0 ? 0 : still + dt;
    if (still > 5000) Object.assign(T, { chY: .55, chX: .12, neX: .1, aLx: 2.1, aLz: .5, fLx: 2.1, aRz: .55, ...(held === 'low' ? { aRx: -.35, fRx: .5 } : {}), lLx: .35, lLz: -.2, kLx: -.5, lRx: -.12, lRz: .16, fast: 170 });
    if (st.dead) Object.assign(T, { midX: -1.5, midY: .16, lLx: 0, lRx: .2, aLx: 2.6, aRx: 2.4, fLx: .3, fRx: .2, kRx: -.5, fast: 160 });
    else if (st.cl) climb(st.cl, now);
    else if (a && a.k === 'roll') {
      const k = Math.min(1, a.t / (a.dur * .82)), tuck = Math.sin(Math.min(1, k * 1.15) * Math.PI);
      Object.assign(T, { chX: -1.2 * tuck, neX: -.9 * tuck, lLx: 2 * tuck, lRx: 1.8 * tuck, aLx: 1.2 * tuck, aRx: 1.1 * tuck, fLx: .4 + 1.3 * tuck, fRx: .4 + 1.1 * tuck, kLx: -2.1 * tuck, kRx: -2 * tuck, haX: -.6, fast: 28, midY: .56 - .24 * tuck });
      mid.rotation.x = -Math.PI * 2 * Math.min(1, k * 1.06); T.midX = null;
      if (k >= .95) mid.rotation.x = 0;
    } else if (a && a.k === 'back') Object.assign(T, { chX: -.5, midY: .5 + .1 * Math.sin(Math.min(1, a.t / 260) * Math.PI), lLx: .9, lRx: -.5, aLx: .8, fast: 45 });
    else if (a && a.k === 'drink') { const e = Math.min(1, 3 * Math.sin(Math.min(1, a.t / a.dur) * Math.PI)); Object.assign(T, { aLx: 1.5 * e, fLx: 1.9 * e, neX: -.35 * e, chX: -.12 * e }); }
    else if (a && a.k === 'cast') { const e = Math.sin(Math.min(1, a.t / a.dur) * Math.PI); Object.assign(T, { aLx: 1.6 * e, aRx: 1.7 * e, haX: -1.7, chX: -.2 * e, fast: 40 }); }
    else if (a && a.k === 'swing') {
      const k = a.t / a.dur, at = (a.at || a.dur * .42) / a.dur, up = k < at * .72, thru = Math.min(1, Math.max(0, (k - at * .72) / (at * .55)));
      const S = a.style, g = S === 'left' ? -1 : 1, slow = Math.max(1, a.dur / 520), ch = a.ch > 60 && up ? Math.min(1, a.ch / 750) : 0;
      T.fast = up ? 58 * slow : 24 * Math.sqrt(slow); T.fRx = up ? .9 : .08; T.fLx = up ? 1.1 : .5; T.kLx = T.kRx = -.35; T.aRz = .16; T.haZ = 0;
      if (S === 'chop') Object.assign(T, up ? { aRx: 2.9, haX: -.3, chX: .25, chY: -.2 } : { aRx: 1, haX: -2.7, chX: -.55, chY: .25, lRx: .6, lLx: -.5 });
      else if (S === 'slam') Object.assign(T, up ? { aRx: 3.05, haX: .15, chX: .42, chY: -.15, midY: .6 + .12 * Math.min(1, k / at), lLx: .6, kLx: -1 } : { aRx: .75, haX: -2.75, chX: -.95, midY: .42, lLx: .95, kLx: -1.2, lRx: -.55, kRx: -.7 });
      else if (S === 'up') Object.assign(T, up ? { aRx: -.55, haX: -2.5, chX: -.45, chY: -.5, midY: .48, kLx: -.9, kRx: -.9, lLx: .5, lRx: .3 } : { aRx: 2.7, haX: -1.5, chX: .3, chY: .45, midY: .62 });
      else if (S === 'thrust') Object.assign(T, up ? { aRx: -.5, haX: -1.7, chY: -.75, chX: -.1, lRx: .2 } : { aRx: 1.55, haX: -1.98, chY: .65, chX: -.42, lLx: .8, lRx: -.7, kLx: -.7, midY: .5 });
      else if (S === 'punchR' || S === 'punchL') { const R = S === 'punchR', P1 = { chY: (up ? -.5 : .75) * (R ? 1 : -1), chX: up ? 0 : -.3, lLx: .45, lRx: -.45, kLx: -.5 }; Object.assign(T, P1, R ? (up ? { aRx: -.5, fRx: 2.2, aLx: .9, fLx: 1.9 } : { aRx: 1.55, fRx: .05, aLx: .7, fLx: 2.1 }) : (up ? { aLx: -.5, fLx: 2.2, aRx: .9, fRx: 1.9 } : { aLx: 1.55, fLx: .05, aRx: .7, fRx: 2.1 })); T.fast = up ? 45 : 18; }
      else if (S === 'shot') Object.assign(T, { aRx: 1.5, fRx: 0, haX: held === 'bow' ? -.72 : -2.25, aLx: 1.5, fLx: up ? 1.1 + .9 * Math.min(1, k / at) : .5, aLz: .35, chY: up ? .45 : .25, chX: up ? .05 : .15, fast: 50 });
      else if (S === 'spin') { Object.assign(T, up ? { aRx: 1.3, aRz: .5, haX: -2.2, chY: -.9, midY: .5 } : { aRx: 1.45, aRz: .35, haX: -2.25, chY: .3, chX: -.15, midY: .52, kLx: -.6, lLx: .4 }); mid.rotation.y = up ? 0 : Math.PI * 2 * Math.min(1, (k - at * .72) / (.8 - at * .72)) ** .8 % (Math.PI * 2); }
      else Object.assign(T, up ? { aRx: 1.35, aRz: .5 * g, haX: -2.4, chY: -1.1 * g } : { aRx: 1.4, haX: -2.4, chY: 1.2 * g, chX: -.3, lLx: .5 * g, lRx: -.5 * g });
      if (S === 'right' || S === 'left' || S === 'spin') T.roll = Math.PI / 2 * g;
      if (T.two && S !== 'shot' && held !== 'worn') { T.aLx = T.aRx * .96; T.aLz = .62; T.aRz -= .42; T.fLx = T.fRx + .15; }     // both hands on it
      if (ch) { T.aRx += Math.sin(now / 17) * .05 * ch; T.chX += .12 * ch; }
      if (!up && S !== 'shot' && k < at + .32) tr = Math.sin(Math.min(1, (k - at * .72) / (at * .28 + .32)) * Math.PI);
    } else if (st.swim) Object.assign(T, { midX: -1.15, midY: .3, neX: .9, aLx: 2.4 + sw, aRx: 2.4 - sw, lLx: .3 * Math.sin(now / 130), lRx: -.3 * Math.sin(now / 130), haX: -.4 });
    if (st.grab > 0 && !st.cl && !a) { const g = Math.min(1, st.grab * 1.6); T.aLx += (2.7 - T.aLx) * g; T.fLx += (.4 - T.fLx) * g; T.aRx += (1.9 - T.aRx) * g; T.neX = .2 * g; }   // feeling for a hold
    const sling = st.cl && !st.dead && held !== 'worn' ? back : grip;
    if (wep.parent !== sling) { sling.add(wep); if (sling === back) wep.position.set(.22 * len, -.42 * len, 0), wep.rotation.z = .48; else wep.position.set(0, 0, 0), wep.rotation.z = 0; }
    if (a && a.k !== 'cast') T.haZ = 0;
    if (!(a && a.k === 'swing' && a.style === 'spin')) mid.rotation.y = 0;
    if (st.hurt > 0) { T.chX += .5 * st.hurt; T.neX = .3 * st.hurt; }
    const k = 1 - Math.exp(-dt / T.fast);
    if (T.midX !== null) ease(mid, 'x', T.midX, 1 - Math.exp(-dt / 70));
    mid.position.y += (T.midY / .7 - mid.position.y) * k;                              // poses are written for a .56 hip; the sculpt's is .8
    ease(chest, 'x', T.chX, k); ease(chest, 'y', T.chY, k); ease(neck, 'x', T.neX, k); ease(lL, 'x', T.lLx, k); ease(lR, 'x', T.lRx, k);
    ease(aL, 'x', T.aLx, k); ease(aL, 'z', T.aLz, k); ease(aR, 'x', T.aRx, k); ease(aR, 'z', T.aRz, k); ease(fL, 'x', T.fLx, k); ease(fR, 'x', T.fRx, k); ease(kL, 'x', T.kLx, k); ease(kR, 'x', T.kRx, k); ease(lL, 'z', T.lLz, k); ease(lR, 'z', T.lRz, k); ease(hand, 'x', held === 'worn' ? 0 : T.haX - T.fRx, k); ease(grip, 'y', T.roll, 1 - Math.exp(-dt / 40)); ease(hand, 'z', T.haZ, k);
    ease(wep, 'y', P.wep && P.wep.type === 'Scythe' && !a ? Math.PI / 2 : 0, k);          // at rest its blade arches over the head: from behind it would be edge on
    // the cape: hangs, streams out with speed, and its lower half lags behind (jiggle)
    const fly = -.05 - .6 * run - .08 * Math.sin(now / 340) * (1 + run) - chest.rotation.x * (1 - run * .5);
    ease(c1, 'x', Math.min(.05, fly), 1 - Math.exp(-dt / 110)); ease(c2, 'x', -.06 - .35 * run + .16 * Math.sin(now / 210 - .9) * (.4 + run), 1 - Math.exp(-dt / 190)); ease(c1, 'z', sw * .1, 1 - Math.exp(-dt / 160));
    SLOTS.forEach((p, si) => trim[p].wag.forEach((w, i) => { swing[si][i].rotation[w.ax] = Math.sin(now / 190 + i * 1.7) * w.amp; }));
    // a blade remembers its work for a while; a held blow heats it
    wu.uBlood.value = Math.max(0, wu.uBlood.value - dt / 40000);
    const hot = a && a.k === 'swing' ? (a.full ? 1 : a.ch > 0 ? Math.min(1, a.ch / 750) * .55 + (a.ch >= 750 ? .45 : 0) : 0) : 0; wu.uHot.value += (hot - wu.uHot.value) * (1 - Math.exp(-dt / 90));
    if (tr > .02) {
      root.updateMatrixWorld(true);
      const L = a.style === 'punchL' ? gripL : grip, sg = held === 'worn' ? -1 : 1;
      A.set(0, sg * len * (held === 'worn' ? .1 : tip ? .85 : .45), 0); if (tip) B.copy(tip); else B.set(0, sg * len, 0); L.localToWorld(A); L.localToWorld(B);
      if (dt > 0) { past.unshift([A.x, A.y, A.z, B.x, B.y, B.z]); if (past.length > TN) past.pop(); }
    } else if (dt > 0) past.pop(), past.pop();
    trail.visible = past.length > 1;
    if (trail.visible) {
      TC.set(a && a.full ? '#ff7a2a' : wu.uBlood.value > .35 ? '#ff6a5a' : P.wep && P.wep.col && P.wep.q !== 'Plain' ? P.wep.col : '#fff2c8');
      for (let i = 0; i < TN; i++) { const q = past[Math.min(i, past.length - 1)], f = Math.max(0, 1 - i / past.length) ** 1.6 * .6; tpos.set(q, i * 6); for (const j of [0, 1]) tcol.set([TC.r * f * (j ? 1 : .1), TC.g * f * (j ? 1 : .1), TC.b * f * (j ? 1 : .1)], i * 6 + j * 3); }
      tgeo.attributes.position.needsUpdate = tgeo.attributes.color.needsUpdate = true;
    }
  } };
}
