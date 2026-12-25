// render3d/hero3d.js — the hero: a sculpted, cel-shaded figure that wears the equipped gear, and the poses it moves through.
// Every joint eases toward its target angle, so any two poses blend: that is all the "animation blending" there is.
import * as THREE from '../../../vendor/three.module.min.js';
import * as assets from '../art/assets.js';
import { slug } from '../core/util.js';

// ---- the figure: sculpted in Blender by docs/blender/hero.py, skinned to the joints below ------------------------------
// If the file cannot load, this module fails to import and the game falls back to the 2.5D view.
const R0 = await fetch(new URL('../../assets/hero.bin', import.meta.url)); if (!R0.ok) throw new Error('hero.bin ' + R0.status);
const BUF = await R0.arrayBuffer(), HL = new DataView(BUF).getUint32(0, true), HEAD = JSON.parse(new TextDecoder().decode(new Uint8Array(BUF, 4, HL)));
const GEOS = Object.fromEntries(Object.entries(HEAD.parts).map(([k, p]) => {
  const at = o => 4 + HL + o, g = new THREE.BufferGeometry(), put = (n, A, o, s, norm) => g.setAttribute(n, new THREE.BufferAttribute(new A(BUF, at(o), p.v * s), s, norm));
  put('position', Float32Array, p.pos, 3); put('normal', Int8Array, p.nor, 4, true); put('color', Uint8Array, p.col, 4, true); put('skinIndex', Uint8Array, p.si, 4); put('skinWeight', Uint8Array, p.sw, 4, true);
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(BUF, at(p.idx), p.i), 1));
  return [k, g];
}));
const RAMP = new THREE.DataTexture(new Uint8Array([70, 150, 255, 255]), 4, 1, THREE.RedFormat); RAMP.minFilter = RAMP.magFilter = THREE.NearestFilter; RAMP.needsUpdate = true;
/** Cel shading: light falls in flat steps, with a bright rim. Colour alpha says how much of the armour's own colour to take. */
function toon() {
  const m = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: RAMP, side: THREE.DoubleSide }), tint = { value: new THREE.Color(1, 1, 1) };
  m.userData.tint = tint.value;
  m.onBeforeCompile = s => {
    s.uniforms.uTint = tint;
    s.fragmentShader = 'uniform vec3 uTint;\n' + s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb *= vColor.rgb * mix(vec3(1.), uTint, vColor.a);')
      .replace('#include <opaque_fragment>', 'outgoingLight += outgoingLight * 1.1 * smoothstep(.62, .7, 1. - abs(dot(normalize(vViewPosition), normal)));\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'hero';
  return m;
}
// the ink line: the same body, a little fatter, seen from the inside
const ink = new THREE.MeshBasicMaterial({ color: 0x0a0510, side: THREE.BackSide });
ink.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normal * .0075;'); };

const joint = (parent, x, y, z) => { const j = new THREE.Bone(); j.position.set(x, y, z); j.rotation.order = 'YXZ'; parent.add(j); return j; };

// ---- weapons: the pixel art itself, each pixel a little block ---------------------------------------------------------
const weps = new Map(), GRIP = [22, 22], VX = 1 / 27;
const wepMat = new THREE.MeshLambertMaterial({ vertexColors: true });
function weaponGeo(type) {
  if (weps.has(type)) return weps.get(type);
  const s = assets.sprite('hero/wep-' + slug(type)), pos = [], col = [], nor = [], idx = [];
  const cv = document.createElement('canvas'); cv.width = s.w; cv.height = s.h;
  const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(s.img, 0, 0, s.w, s.h, 0, 0, s.w, s.h);
  const im = g.getImageData(0, 0, s.w, s.h).data, C = new THREE.Color(), on = (x, y) => x >= 0 && y >= 0 && x < s.w && y < s.h && im[(y * s.w + x) * 4 + 3] > 120;
  const F = [[[0, 0, 1], [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]]], [[0, 0, -1], [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]]], [[1, 0, 0], [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], 1, 0], [[-1, 0, 0], [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], -1, 0], [[0, 1, 0], [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], 0, -1], [[0, -1, 0], [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], 0, 1]];
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) {
    if (!on(x, y)) continue;
    const i = (y * s.w + x) * 4; C.setRGB(im[i] / 255, im[i + 1] / 255, im[i + 2] / 255, THREE.SRGBColorSpace);
    for (const [n, q, dx, dy] of F) {
      if (dx !== undefined && on(x + dx, y + dy)) continue;
      const b = pos.length / 3;
      // art x -> -z (the edge faces forward), art up -> +y, thickness -> x
      for (const [a, u, d] of q) { pos.push((d - .5) * 1.7 * VX, (GRIP[1] - y + u - 1) * VX, -(x - GRIP[0] + a) * VX); nor.push(n[2], n[1], -n[0]); col.push(C.r, C.g, C.b); }
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
  }
  const o = new THREE.BufferGeometry();
  o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); o.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); o.setIndex(idx);
  weps.set(type, o);
  return o;
}

/** One figure: { root, update(P, st, dt) }. st: { x, z, y, face, speed, act, swim, dead, hurt }. */
export function makeHero(scene) {
  const root = new THREE.Group(); scene.add(root);
  // joints at rest, in the sculpt's own measure; each is given relative to its parent
  const mid = joint(root, 0, .8, 0), hips = joint(mid, 0, -.04, 0), chest = joint(hips, 0, .1, 0), neck = joint(chest, 0, .36, 0);
  const aL = joint(chest, -.235, .27, 0), fL = joint(aL, -.015, -.24, 0), hL = joint(fL, .004, -.22, 0), aR = joint(chest, .235, .27, 0), fR = joint(aR, .015, -.24, 0), hand = joint(fR, -.004, -.22, 0);
  const lL = joint(hips, -.1, -.04, 0), kL = joint(lL, 0, -.315, 0), lR = joint(hips, .1, -.04, 0), kR = joint(lR, 0, -.315, 0), c1 = joint(chest, 0, .3, .12), c2 = joint(c1, 0, -.38, .04);
  root.updateMatrixWorld(true);
  const skel = new THREE.Skeleton([mid, hips, chest, neck, aL, fL, hL, aR, fR, hand, lL, kL, lR, kR, c1, c2]), parts = {};
  for (const k in GEOS) {
    const m = new THREE.SkinnedMesh(GEOS[k], toon()), o = new THREE.SkinnedMesh(GEOS[k], ink), g = parts[k] = new THREE.Group();
    m.castShadow = m.receiveShadow = true;
    for (const q of [m, o]) { q.frustumCulled = false; q.bind(skel, new THREE.Matrix4()); g.add(q); }
    g.tint = m.material.userData.tint; root.add(g);
  }
  root.scale.setScalar(.95);
  let look = '', walk = 0, trailT = 0, still = 0;
  const wep = new THREE.Mesh(undefined, wepMat); wep.castShadow = true; wep.position.y = -.06; hand.add(wep);
  // slash trail: a fan of light swept by the blade
  const trail = new THREE.Mesh(new THREE.RingGeometry(.45, 1.25, 14, 1, 0, 2.3), new THREE.MeshBasicMaterial({ color: 0xfff2c8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  root.add(trail); trail.visible = false;

  function dress(P) {
    const arm = P.arm || {}, w = P.wep || {}, k = ['head', 'body', 'arms', 'legs'].map(s => (arm[s] ? arm[s].mat + arm[s].col : '-')).join() + (w.fists ? '' : w.type);
    if (k === look) return;
    look = k;
    const kind = p => arm[p] && (arm[p].heavy ? '_h' : '_l'), on = { body: 1, cloth: 1, head: kind('head') !== '_h', hair: !arm.head, scarf: !arm.body, tails: !arm.body, cape: !!arm.body };
    for (const p of ['head', 'body', 'arms', 'legs']) if (arm[p]) on[p + kind(p)] = 1;
    for (const p in parts) { parts[p].visible = !!on[p]; const a = arm[p.split('_')[0]]; if (a && p.includes('_')) parts[p].tint.set(a.col); }
    wep.visible = !w.fists && !!w.type;
    if (wep.visible) wep.geometry = weaponGeo(w.type);
  }

  const T = {};                                                                      // joint targets this frame
  const ease = (o, ax, v, k) => { o.rotation[ax] += (v - o.rotation[ax]) * k; };
  return { root, dispose() { scene.remove(root); skel.dispose(); for (const p in parts) parts[p].children[0].material.dispose(); }, update(P, st, dt) {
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
    // left alone for a while, the hero strikes a pose
    still = run > .02 || a || st.dead || st.swim || st.hurt > 0 ? 0 : still + dt;
    if (still > 5000) Object.assign(T, { chY: .55, chX: .12, neX: .1, aLx: 2.1, aLz: .5, fLx: 2.1, aRz: .55, aRx: -.35, fRx: .5, lLx: .35, lLz: -.2, kLx: -.5, lRx: -.12, lRz: .16, fast: 170 });
    if (st.dead) Object.assign(T, { midX: -1.5, midY: .16, lLx: 0, lRx: .2, aLx: 2.6, aRx: 2.4, fLx: .3, fRx: .2, kRx: -.5, fast: 160 });
    else if (a && a.k === 'roll') {
      const k = Math.min(1, a.t / (a.dur * .82)), tuck = Math.sin(Math.min(1, k * 1.15) * Math.PI);
      Object.assign(T, { chX: -1.2 * tuck, neX: -.9 * tuck, lLx: 2 * tuck, lRx: 1.8 * tuck, aLx: 1.2 * tuck, aRx: 1.1 * tuck, fLx: .4 + 1.3 * tuck, fRx: .4 + 1.1 * tuck, kLx: -2.1 * tuck, kRx: -2 * tuck, haX: -.6, fast: 28, midY: .56 - .24 * tuck });
      mid.rotation.x = -Math.PI * 2 * Math.min(1, k * 1.06); T.midX = null;
      if (k >= .95) mid.rotation.x = 0;
    } else if (a && a.k === 'back') Object.assign(T, { chX: -.5, midY: .5 + .1 * Math.sin(Math.min(1, a.t / 260) * Math.PI), lLx: .9, lRx: -.5, aLx: .8, fast: 45 });
    else if (a && a.k === 'cast') { const e = Math.sin(Math.min(1, a.t / a.dur) * Math.PI); Object.assign(T, { aLx: 1.6 * e, aRx: 1.7 * e, haX: -1.7, chX: -.2 * e, fast: 40 }); }
    else if (a && a.k === 'swing') {
      const k = a.t / a.dur, at = (a.at || a.dur * .42) / a.dur, up = k < at * .72, thru = Math.min(1, Math.max(0, (k - at * .72) / (at * .55)));
      const S = a.style;
      T.fast = up ? 60 : 26; T.fRx = up ? .9 : .08; T.fLx = up ? 1.1 : .5; T.kLx = T.kRx = -.35;
      if (S === 'chop') Object.assign(T, up ? { aRx: 2.9, aLx: 2.5, haX: -.3, chX: .25, chY: -.2 } : { aRx: 1, aLx: 1, haX: -2.7, chX: -.55, chY: .25, lRx: .6, lLx: -.5 });
      else if (S === 'thrust') Object.assign(T, up ? { aRx: -.5, haX: -1.7, chY: -.7, chX: -.1 } : { aRx: 1.55, haX: -2.95, chY: .6, chX: -.35, lLx: .7, lRx: -.6 });
      else if (S === 'shot') Object.assign(T, { aRx: 1.5, haX: -1.5, aLx: 1.5, aLz: .35, chY: up ? .3 : .15, chX: up ? .05 : .15, fast: 50 });
      else { const g = S === 'right' ? 1 : -1; Object.assign(T, up ? { aRx: 1.35, aRz: .5 * g, haX: -2.4, chY: -1.05 * g } : { aRx: 1.4, haX: -2.9, chY: 1.15 * g, chX: -.25, lLx: .5 * g, lRx: -.5 * g }); }
      if (!up && S !== 'shot' && S !== 'thrust' && k < at + .3) {
        tr = Math.sin(Math.min(1, (k - at * .72) / (at * .28 + .3)) * Math.PI);
        if (S === 'chop') trail.rotation.set(0, Math.PI / 2, -.6 + 1.2 * (1 - thru)); else trail.rotation.set(-Math.PI / 2 + .15 * (S === 'right' ? 1 : -1), 0, .42 + (S === 'right' ? -1 : 1) * .5 * (1 - thru));
        trail.position.set(0, 1.02, 0); trail.material.color.set(P.wep && P.wep.col && P.wep.q !== 'Plain' ? P.wep.col : '#fff2c8');
      }
    } else if (st.swim) Object.assign(T, { midX: -1.15, midY: .3, neX: .9, aLx: 2.4 + sw, aRx: 2.4 - sw, lLx: .3 * Math.sin(now / 130), lRx: -.3 * Math.sin(now / 130), haX: -.4 });
    if (a && a.k !== 'cast') T.haZ = 0;
    if (st.hurt > 0) { T.chX += .5 * st.hurt; T.neX = .3 * st.hurt; }
    trailT = tr; trail.visible = trailT > .02; trail.material.opacity = trailT * .75;
    const k = 1 - Math.exp(-dt / T.fast);
    if (T.midX !== null) ease(mid, 'x', T.midX, 1 - Math.exp(-dt / 70));
    mid.position.y += (T.midY / .7 - mid.position.y) * k;                              // poses are written for a .56 hip; the sculpt's is .8
    ease(chest, 'x', T.chX, k); ease(chest, 'y', T.chY, k); ease(neck, 'x', T.neX, k); ease(lL, 'x', T.lLx, k); ease(lR, 'x', T.lRx, k);
    ease(aL, 'x', T.aLx, k); ease(aL, 'z', T.aLz, k); ease(aR, 'x', T.aRx, k); ease(aR, 'z', T.aRz, k); ease(fL, 'x', T.fLx, k); ease(fR, 'x', T.fRx, k); ease(kL, 'x', T.kLx, k); ease(kR, 'x', T.kRx, k); ease(lL, 'z', T.lLz, k); ease(lR, 'z', T.lRz, k); ease(hand, 'x', T.haX - T.fRx, k); ease(hand, 'z', T.haZ, k);
    // the cape: hangs, streams out with speed, and its lower half lags behind (jiggle)
    const fly = -.05 - .6 * run - .08 * Math.sin(now / 340) * (1 + run) - chest.rotation.x * (1 - run * .5);
    ease(c1, 'x', Math.min(.05, fly), 1 - Math.exp(-dt / 110)); ease(c2, 'x', -.06 - .35 * run + .16 * Math.sin(now / 210 - .9) * (.4 + run), 1 - Math.exp(-dt / 190)); ease(c1, 'z', sw * .1, 1 - Math.exp(-dt / 160));
  } };
}
