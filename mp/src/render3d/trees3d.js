// render3d/trees3d.js — fractal trees. One rule, applied to itself: a branch bends, thins, then splits into smaller
// branches. The crown is a pile of rounded puffs at the tips. `far` grows the same tree from the same seed with the twigs left out.
import * as THREE from '../../../vendor/three.module.min.js';
import { patch, hashc, fadeShadow } from './mats.js';
import { PSX } from './psx.js';

export const TREE_KINDS = 5, DEAD_KINDS = 3;          // tree kind 4 is the rare blossom
const LEAF = [['#2f7a34', '#7fd048'], ['#256b3e', '#5fc45a'], ['#3f7f2a', '#a6d84a'], ['#1f6a4a', '#58c886'], ['#b03a72', '#ffb0d4']];

let mat = null;
function material() {
  if (mat) return mat;
  mat = patch(new THREE.MeshLambertMaterial({ vertexColors: true }), { see: true, sway: .011, grain: true, fade: true });
  mat.shadowSide = THREE.DoubleSide;
  return mat;
}

export function growTree(kind, dead, far) {
  let n = 0; const rnd = (a = 0, b = 1) => a + (b - a) * hashc(n++, kind * 31 + (dead ? 7 : 0), 77);
  const pos = [], nor = [], col = [], idx = [], V = (x, y, z) => new THREE.Vector3(x, y, z), REF = V(.31, .1, .94).normalize();
  const bark = new THREE.Color(dead ? '#7d6a68' : ['#8a5f3c', '#76533a', '#94704a', '#6d5240', '#5d4048'][kind]), lo = new THREE.Color(LEAF[kind][0]), hi = new THREE.Color(LEAF[kind][1]), C = new THREE.Color();
  const sides = PSX ? 4 : far ? 5 : 10, tips = [];
  const ring = (p, d, r, flare) => {
    const s = V().crossVectors(d, REF).normalize(), t = V().crossVectors(s, d), at = pos.length / 3;
    for (let j = 0; j <= sides; j++) {
      const a = j / sides * Math.PI * 2, k = r * (flare ? 1.45 + .3 * Math.cos(a * 5) : 1), q = V().addScaledVector(s, Math.cos(a)).addScaledVector(t, Math.sin(a));
      pos.push(p.x + q.x * k, p.y + q.y * k, p.z + q.z * k); nor.push(q.x, q.y, q.z); C.copy(bark).multiplyScalar(flare ? .6 : .75 + .25 * Math.min(1, p.y / 2)); col.push(C.r, C.g, C.b);
    }
    return at;
  };
  (function branch(p, d, len, r, depth) {
    const segs = 3, show = !far || depth > 2; let a = show ? ring(p, d, r, depth === 4) : 0;
    for (let i = 1; i <= segs; i++) {
      const w = dead ? .34 : .2; d = d.clone().add(V(rnd(-w, w), depth < 4 ? .07 : 0, rnd(-w, w))).normalize(); p = p.clone().addScaledVector(d, len / segs);
      if (!show || (far && i < segs)) continue;
      const b = ring(p, d, r * (1 - .32 * i / segs));
      for (let j = 0; j < sides; j++) idx.push(a + j, a + j + 1, b + j, b + j, a + j + 1, b + j + 1);
      a = b;
    }
    if (depth === 2) tips.push(p);
    if (depth === 0 || (!dead && depth === 2)) return;
    const kids = depth === 4 ? 4 : dead ? 2 : 3, turn = rnd(0, 6.28);
    for (let k = 0; k < kids; k++) {
      const az = turn + k / kids * 6.28 + rnd(-.4, .4), tilt = depth === 4 ? rnd(.75, 1.15) : rnd(.45, .9), s = V().crossVectors(d, REF).normalize(), t = V().crossVectors(s, d);
      branch(p.clone(), d.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(s, Math.cos(az) * Math.sin(tilt)).addScaledVector(t, Math.sin(az) * Math.sin(tilt)).normalize(), len * (depth === 4 ? .5 : .74) * rnd(.85, 1.15), r * (depth === 4 ? .56 : .62), depth - 1);
    }
  })(V(0, -.1, 0), V(0, 1, 0), dead ? 1.7 : 1.9, dead ? .19 : .27, 4);
  if (!dead) {
    const mid = tips.reduce((m, p) => m.add(p), V()).multiplyScalar(1 / tips.length), top = Math.max(...tips.map(p => p.y)), low = Math.min(...tips.map(p => p.y));
    const W = PSX ? 6 : far ? 9 : 15, H = PSX ? 3 : far ? 5 : 9, step = PSX ? 5 : far ? 2 : 1, big = PSX ? 1.5 : far ? 1.2 : 1;
    [...tips, mid.clone().add(V(0, .25, 0))].forEach((p, i, all) => {                 // a crown is a pile of soft, slightly lumpy puffs
      if (i % step && i < all.length - 1) return;
      const z = (i === all.length - 1 ? 1 : .68) * big * rnd(.85, 1.15), out = p.clone().sub(mid).normalize(), at = pos.length / 3, w = rnd(0, 6);
      for (let y = 0; y <= H; y++) for (let x = 0; x <= W; x++) {
        const a = x / W * Math.PI * 2, b = y / H * Math.PI, n = V(Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)), q = z * (1 + .07 * Math.sin(a * 3 + w) * Math.sin(b * 4 + w)), v = p.clone().add(V(n.x * q, n.y * q * .82, n.z * q));
        const k = Math.max(0, Math.min(1, (v.y - low + .7) / (top - low + 1.3))) * .6 + (n.y * .5 + .5) * .4;
        pos.push(v.x, v.y, v.z); n.addScaledVector(out, .35).normalize(); nor.push(n.x, n.y, n.z); C.copy(lo).lerp(hi, k * k).multiplyScalar(.6 + .55 * k); col.push(C.r, C.g, C.b);
      }
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const q = at + y * (W + 1) + x; idx.push(q, q + 1, q + W + 1, q + 1, q + W + 2, q + W + 1); }
    });
  }
  const g = new THREE.BufferGeometry();
  for (const [k, a, s] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, s));
  g.setIndex(idx);
  return g;
}
export const treeMesh = (kind, dead, far, cap) => { const m = new THREE.InstancedMesh(growTree(kind, dead, far), material(), cap); m.castShadow = !far; m.customDepthMaterial = fadeShadow; return m; };
