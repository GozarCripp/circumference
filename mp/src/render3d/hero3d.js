// render3d/hero3d.js — the hero as a blocky (voxel) figure that wears the equipped gear, and the poses it moves through.
// Every joint eases toward its target angle, so any two poses blend: that is all the "animation blending" there is.
import * as THREE from '../../../vendor/three.module.min.js';
import * as assets from '../art/assets.js';
import { slug } from '../core/util.js';
import { crisp, hashc } from './mats.js';

const SKIN = '#e8b796', HAIR = '#3a2a22', geo = new THREE.BoxGeometry(1, 1, 1);
const mats = new Map();
function mat(col, face) {
  const key = col + (face || '');
  if (mats.has(key)) return mats.get(key);
  const cv = document.createElement('canvas'); cv.width = cv.height = 8;
  const g = cv.getContext('2d'), b = new THREE.Color(col);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.fillStyle = '#' + b.clone().multiplyScalar((y === 7 ? .78 : y === 0 ? 1.12 : 1) * (.93 + .14 * hashc(x, y, 5))).getHexString(); g.fillRect(x, y, 1, 1); }
  if (face) { g.fillStyle = '#fff'; g.fillRect(1, 3, 2, 2); g.fillRect(5, 3, 2, 2); g.fillStyle = '#22140f'; g.fillRect(2, 3, 1, 2); g.fillRect(5, 3, 1, 2); g.fillRect(3, 6, 2, 1); }
  const m = new THREE.MeshLambertMaterial({ map: crisp(cv) });
  mats.set(key, m);
  return m;
}
function box(parent, w, h, d, x, y, z, m) {
  const b = new THREE.Mesh(geo, m); b.scale.set(w, h, d); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; parent.add(b); return b;
}
const joint = (parent, x, y, z) => { const j = new THREE.Group(); j.position.set(x, y, z); j.rotation.order = 'YXZ'; parent.add(j); return j; };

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
  const mid = joint(root, 0, .56, 0), hips = joint(mid, 0, -.1, 0), chest = joint(hips, 0, .04, 0), neck = joint(chest, 0, .4, 0);
  const aL = joint(chest, -.25, .36, 0), aR = joint(chest, .25, .36, 0), hand = joint(aR, 0, -.4, 0), lL = joint(hips, -.1, 0, 0), lR = joint(hips, .1, 0, 0);
  let look = '', walk = 0, trailT = 0;
  const wep = new THREE.Mesh(undefined, wepMat); wep.castShadow = true; hand.add(wep);
  // slash trail: a fan of light swept by the blade
  const trail = new THREE.Mesh(new THREE.RingGeometry(.45, 1.25, 14, 1, 0, 2.3), new THREE.MeshBasicMaterial({ color: 0xfff2c8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  root.add(trail); trail.visible = false;

  function dress(P) {
    const arm = P.arm || {}, w = P.wep || {}, k = ['head', 'body', 'arms', 'legs'].map(s => (arm[s] ? arm[s].mat + arm[s].col : '-')).join() + (w.fists ? '' : w.type);
    if (k === look) return;
    look = k;
    for (const j of [hips, chest, neck, aL, aR, lL, lR]) for (const ch of [...j.children]) if (ch.isMesh) j.remove(ch);
    const skin = mat(SKIN), of = s => (arm[s] ? mat(arm[s].col) : null), bulk = s => (arm[s] ? (arm[s].heavy ? 1.18 : 1.08) : 1);
    let b = bulk('body'), m = of('body') || skin;
    box(chest, .34 * b, .4, .2 * b, 0, .19, 0, m);
    if (arm.body) { box(chest, .36 * b, .06, .22 * b, 0, .02, 0, mat('#4a3020')); if (arm.body.heavy) { box(aL, .19, .12, .22, -.02, .02, 0, m); box(aR, .19, .12, .22, .02, .02, 0, m); } }
    m = of('head'); b = bulk('head');
    const f = [skin, skin, mat(HAIR), skin, skin, mat(SKIN, 1)];                     // box faces: +x -x +y -y +z -z (the hero looks toward -z)
    box(neck, .27, .27, .27, 0, .14, 0, f);
    if (m) { box(neck, .3 * b, .17, .3 * b, 0, .24, 0, m); box(neck, .3 * b, .16, .09, 0, .1, .12, m); if (arm.head.heavy) box(neck, .04, .1, .34, 0, .36, 0, mat('#c8324a')); }
    else { box(neck, .29, .1, .29, 0, .27, .01, mat(HAIR)); box(neck, .29, .18, .08, 0, .17, .12, mat(HAIR)); box(neck, .1, .08, .1, .06, .34, .02, mat(HAIR)); }
    for (const a of [aL, aR]) { b = bulk('arms'); box(a, .12, .22, .13, 0, -.09, 0, of('body') || skin); box(a, .125 * b, .2, .135 * b, 0, -.29, 0, of('arms') || skin); box(a, .1, .07, .11, 0, -.42, 0, skin); }
    for (const l of [lL, lR]) { b = bulk('legs'); box(l, .15 * b, .27, .17 * b, 0, -.13, 0, of('legs') || skin); box(l, .14 * b, .2, .16 * b, 0, -.35, 0, of('legs') || skin); if (arm.legs) box(l, .16, .07, .22, 0, -.42, -.03, mat('#4a3020')); }
    if (!arm.legs) box(hips, .36, .12, .24, 0, -.02, 0, mat('#15101c'));              // the censor bar, now on all sides
    wep.visible = !w.fists && !!w.type;
    if (wep.visible) wep.geometry = weaponGeo(w.type);
  }

  const T = {};                                                                      // joint targets this frame
  const ease = (o, ax, v, k) => { o.rotation[ax] += (v - o.rotation[ax]) * k; };
  return { root, dispose() { scene.remove(root); }, update(P, st, dt) {
    dress(P);
    root.position.set(st.x, st.z, st.y); root.rotation.y = st.face;
    const run = Math.min(1, st.speed / 3.4), now = performance.now();
    walk += st.speed * dt * .0042;
    const sw = Math.sin(walk) * run, idle = Math.sin(now / 520);
    Object.assign(T, { midX: 0, midY: .56 + Math.abs(Math.cos(walk)) * .05 * run + idle * .004, chX: .06 + .16 * run, chY: -sw * .16, hx: 0, neX: -.06 - .1 * run, lLx: sw * .95, lRx: -sw * .95,
      aLx: -sw * .8 + .1, aLz: -.12, aRx: sw * .45 + .35, aRz: .16 + idle * .02, haX: -.75, haZ: -.6, fast: 85 });
    // chest leans toward -z (forward) for a negative rotation about x
    T.chX = -T.chX;
    const a = st.act; let tr = 0;
    if (st.dead) Object.assign(T, { midX: -1.5, midY: .16, lLx: 0, lRx: .2, aLx: 2.6, aRx: 2.4, fast: 160 });
    else if (a && a.k === 'roll') {
      const k = Math.min(1, a.t / (a.dur * .82)), tuck = Math.sin(Math.min(1, k * 1.15) * Math.PI);
      Object.assign(T, { chX: -1.2 * tuck, neX: -.9 * tuck, lLx: 2 * tuck, lRx: 1.8 * tuck, aLx: 1.9 * tuck, aRx: 1.7 * tuck, haX: -.6, fast: 28, midY: .56 - .24 * tuck });
      mid.rotation.x = -Math.PI * 2 * Math.min(1, k * 1.06); T.midX = null;
      if (k >= .95) mid.rotation.x = 0;
    } else if (a && a.k === 'back') Object.assign(T, { chX: -.5, midY: .5 + .1 * Math.sin(Math.min(1, a.t / 260) * Math.PI), lLx: .9, lRx: -.5, aLx: .8, fast: 45 });
    else if (a && a.k === 'cast') { const e = Math.sin(Math.min(1, a.t / a.dur) * Math.PI); Object.assign(T, { aLx: 1.6 * e, aRx: 1.7 * e, haX: -1.7, chX: -.2 * e, fast: 40 }); }
    else if (a && a.k === 'swing') {
      const k = a.t / a.dur, at = (a.at || a.dur * .42) / a.dur, up = k < at * .72, thru = Math.min(1, Math.max(0, (k - at * .72) / (at * .55)));
      const S = a.style;
      T.fast = up ? 60 : 26;
      if (S === 'chop') Object.assign(T, up ? { aRx: 2.9, aLx: 2.5, haX: -.3, chX: .25, chY: -.2 } : { aRx: 1, aLx: 1, haX: -2.7, chX: -.55, chY: .25, lRx: .6, lLx: -.5 });
      else if (S === 'thrust') Object.assign(T, up ? { aRx: -.5, haX: -1.7, chY: -.7, chX: -.1 } : { aRx: 1.55, haX: -2.95, chY: .6, chX: -.35, lLx: .7, lRx: -.6 });
      else if (S === 'shot') Object.assign(T, { aRx: 1.5, haX: -1.5, aLx: 1.5, aLz: .35, chY: up ? .3 : .15, chX: up ? .05 : .15, fast: 50 });
      else { const g = S === 'right' ? 1 : -1; Object.assign(T, up ? { aRx: 1.35, aRz: .5 * g, haX: -2.4, chY: -1.05 * g } : { aRx: 1.4, haX: -2.9, chY: 1.15 * g, chX: -.25, lLx: .5 * g, lRx: -.5 * g }); }
      if (!up && S !== 'shot' && S !== 'thrust' && k < at + .3) {
        tr = Math.sin(Math.min(1, (k - at * .72) / (at * .28 + .3)) * Math.PI);
        if (S === 'chop') trail.rotation.set(0, Math.PI / 2, -.6 + 1.2 * (1 - thru)); else trail.rotation.set(-Math.PI / 2 + .15 * (S === 'right' ? 1 : -1), 0, .42 + (S === 'right' ? -1 : 1) * .5 * (1 - thru));
        trail.position.set(0, .8, 0); trail.material.color.set(P.wep && P.wep.col && P.wep.q !== 'Plain' ? P.wep.col : '#fff2c8');
      }
    } else if (st.swim) Object.assign(T, { midX: -1.15, midY: .3, neX: .9, aLx: 2.4 + sw, aRx: 2.4 - sw, lLx: .3 * Math.sin(now / 130), lRx: -.3 * Math.sin(now / 130), haX: -.4 });
    if (a && a.k !== 'cast') T.haZ = 0;
    if (st.hurt > 0) { T.chX += .5 * st.hurt; T.neX = .3 * st.hurt; }
    trailT = tr; trail.visible = trailT > .02; trail.material.opacity = trailT * .75;
    const k = 1 - Math.exp(-dt / T.fast);
    if (T.midX !== null) ease(mid, 'x', T.midX, 1 - Math.exp(-dt / 70));
    mid.position.y += (T.midY - mid.position.y) * k;
    ease(chest, 'x', T.chX, k); ease(chest, 'y', T.chY, k); ease(neck, 'x', T.neX, k); ease(lL, 'x', T.lLx, k); ease(lR, 'x', T.lRx, k);
    ease(aL, 'x', T.aLx, k); ease(aL, 'z', T.aLz, k); ease(aR, 'x', T.aRx, k); ease(aR, 'z', T.aRz, k); ease(hand, 'x', T.haX, k); ease(hand, 'z', T.haZ, k);
  } };
}
