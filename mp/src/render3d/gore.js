// render3d/gore.js — blood: drops that fly, fall and stay as splats for a while; and monster cards cut in two.
// One instanced mesh for every drop. With Menu > Blood off, blows throw sparks instead and nothing is cut.
import * as THREE from '../../../vendor/three.module.min.js';
import { G } from '../core/state.js';
import { patch } from './mats.js';
import { cardGeometry, standY } from './world3d.js';
import { shards } from './fracture3d.js';

const CAP = 700, STAY = 24000, REDS = ['#8a0a12', '#b3121c', '#6a060e', '#d02028'], SPARKS = ['#ffe9a8', '#ffb347', '#ffffff'];
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color();
const drops = []; let mesh = null, next = 0;
export const bloody = () => !(G.opts && G.opts.gore === false);
export function initGore(scene) {
  mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), patch(new THREE.MeshLambertMaterial()), CAP);
  mesh.frustumCulled = false; mesh.count = 0; mesh.setColorAt(0, C); scene.add(mesh);
}
export function clearGore() { drops.length = next = 0; }
const rnd = (a, b) => a + Math.random() * (b - a);
/** n drops from (x, y) at height z, thrown along (dx, dy) and outward. */
export function splash(x, y, z, dx, dy, n, force = 1) {
  const red = bloody(); if (!red) n = Math.min(n, 14);
  for (let i = 0; i < n; i++) {
    const a = rnd(0, 6.28), k = rnd(.2, 1.5) * force;
    drops[next] = { x, y, z: z + rnd(-.2, .25), vx: dx * rnd(.6, 3.4) * force + Math.cos(a) * k, vy: dy * rnd(.6, 3.4) * force + Math.sin(a) * k, vz: rnd(.4, 3.6) * Math.sqrt(force), r: rnd(.018, .05) * (red ? 1 : .55), t: 0, down: 0, red, col: (red ? REDS : SPARKS)[Math.floor(Math.random() * (red ? 4 : 3))], a };
    next = (next + 1) % CAP;
  }
}
export function updateGore(dt) {
  if (!mesh) return;
  const s = Math.min(.05, dt / 1000);
  mesh.count = drops.length; if (!drops.length) { mesh.visible = false; return; }
  mesh.visible = true;
  drops.forEach((d, i) => {
    d.t += dt;
    let w = d.r, h = d.r, l = d.r;
    if (!d.down) {
      d.vz -= 11 * s; d.x += d.vx * s; d.y += d.vy * s; d.z += d.vz * s;
      const g = standY(Math.round(d.x), Math.round(d.y));
      if (d.z <= g) { d.z = g + .006 + (i % 9) * .0012; d.down = d.t; if (!d.red) d.t = 1e9; }
      l = d.r * (1 + Math.min(3, Math.hypot(d.vx, d.vy, d.vz) * .35));                       // stretched by speed
    } else {
      const age = d.t - d.down, k = Math.min(1, age / 90) * Math.max(0, 1 - Math.max(0, age - STAY) / 3000);
      w = d.r * (1.6 + (i % 4) * .9) * k; l = d.r * (2.2 + (i % 5) * .9) * k; h = .004;
    }
    M.compose(P.set(d.x, d.z, d.y), Q.setFromEuler(E.set(0, d.a, 0)), S.set(w, h, l)); mesh.setMatrixAt(i, M); mesh.setColorAt(i, C.set(d.col));
  });
  mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
}

const cuts = new WeakMap();
/** The part of a sprite's height (0 feet .. 1 top of the picture) that is actually drawn on. */
function drawn(spr) {
  const cv = document.createElement('canvas'); cv.width = spr.w; cv.height = spr.h;
  const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(spr.img, 0, 0, spr.w, spr.h, 0, 0, spr.w, spr.h);
  const px = g.getImageData(0, 0, spr.w, spr.h).data; let top = spr.h, low = 0;
  for (let i = 3; i < px.length; i += 4) if (px[i] > 120) { const y = Math.floor(i / 4 / spr.w); top = Math.min(top, y); low = Math.max(low, y + 1); }
  return low ? [1 - low / spr.h, 1 - top / spr.h] : [0, 1];
}
/** A card cut along a slant: [top half, bottom half]. Works on any sprite, so new monster art is cut the same way. */
export function halves(spr) {
  if (cuts.has(spr)) return cuts.get(spr);
  const [lo, hi] = drawn(spr), a = lo + (hi - lo) * .38, b = lo + (hi - lo) * .66;
  const out = [1, 0].map(top => {
    const g = cardGeometry(spr, 1), p = g.attributes.position, u = g.attributes.uv, B = p.getY(0), H = p.getY(2) - B;      // corners: bottom left, bottom right, top right, top left
    const lerp = (i, k) => { p.setY(i, B + H * k); u.setY(i, k); };
    if (top) { lerp(0, a); lerp(1, b); } else { lerp(3, a); lerp(2, b); }
    return g;
  });
  out.drop = a * spr.h;                                        // art pixels the top half can fall
  cuts.set(spr, out);
  return out;
}
const bits = new WeakMap();
/** A card broken into shards, for what is made of bone, stone or wood. */
export function shattered(spr) {
  if (!bits.has(spr)) { const [lo, hi] = drawn(spr), whole = cardGeometry(spr, 1), p = whole.attributes.position, u = whole.attributes.uv, B = p.getY(0), H = p.getY(2) - B; for (const [i, k] of [[0, lo], [1, lo], [2, hi], [3, hi]]) { p.setY(i, B + H * k); u.setY(i, k); } bits.set(spr, shards(whole, 4, 4, 0, spr.w)); }
  return bits.get(spr);
}
