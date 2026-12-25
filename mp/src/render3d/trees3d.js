// render3d/trees3d.js — fractal trees. One rule, applied to itself: a branch bends, thins, then splits into smaller
// branches. Leaves are cards of pixel leaves at the tips whose normals point away from the crown, so it shades like one
// soft mass. `far` grows the same tree from the same seed with the twigs left out.
import * as THREE from '../../../vendor/three.module.min.js';
import { patch, crisp, hashc } from './mats.js';

export const TREE_KINDS = 5, DEAD_KINDS = 3;          // tree kind 4 is the rare blossom
const LEAF = [['#2f7a34', '#7fd048'], ['#256b3e', '#5fc45a'], ['#3f7f2a', '#a6d84a'], ['#1f6a4a', '#58c886'], ['#b03a72', '#ffb0d4']];

let mat = null;
function material() {
  if (mat) return mat;
  const c = document.createElement('canvas'); c.width = 64; c.height = 32;      // left half bark, right half a clump of leaves
  const g = c.getContext('2d'), grey = v => { const q = Math.round(255 * Math.min(1, v)); return `rgb(${q},${q},${q})`; };
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) { const rib = hashc(x >> 1, (y + 3 * (x >> 1)) >> 3, 3); g.fillStyle = grey(rib > .72 ? .5 : .74 + .26 * hashc(x, y >> 1, 4)); g.fillRect(x, y, 1, 1); }
  for (let i = 0; i < 95; i++) {
    const a = hashc(i, 1, 9) * 6.28, r = Math.sqrt(hashc(i, 2, 9)) * 13, x = Math.round(47.5 + Math.cos(a) * r), y = Math.round(15.5 + Math.sin(a) * r), v = .55 + .45 * i / 95;
    g.fillStyle = grey(v); g.fillRect(x - 1, y, 3, 1); g.fillRect(x, y - 1, 1, 3); g.fillStyle = grey(v * .7); g.fillRect(x + 1, y + 1, 1, 1);
  }
  mat = patch(new THREE.MeshLambertMaterial({ map: crisp(c), alphaTest: .5, vertexColors: true }), { see: true, sway: .011 });
  mat.shadowSide = THREE.DoubleSide;
  return mat;
}

export function growTree(kind, dead, far) {
  let n = 0; const rnd = (a = 0, b = 1) => a + (b - a) * hashc(n++, kind * 31 + (dead ? 7 : 0), 77);
  const pos = [], nor = [], uv = [], col = [], idx = [], V = (x, y, z) => new THREE.Vector3(x, y, z), REF = V(.31, .1, .94).normalize();
  const bark = new THREE.Color(dead ? '#7d6a68' : ['#8a5f3c', '#76533a', '#94704a', '#6d5240', '#5d4048'][kind]), lo = new THREE.Color(LEAF[kind][0]), hi = new THREE.Color(LEAF[kind][1]), C = new THREE.Color();
  const sides = far ? 3 : 6, tips = [];
  const ring = (p, d, r, v, flare) => {
    const s = V().crossVectors(d, REF).normalize(), t = V().crossVectors(s, d), at = pos.length / 3;
    for (let j = 0; j <= sides; j++) {
      const a = j / sides * Math.PI * 2, k = r * (flare && j % 2 === 0 ? 1.75 : 1), q = V().addScaledVector(s, Math.cos(a)).addScaledVector(t, Math.sin(a));
      pos.push(p.x + q.x * k, p.y + q.y * k, p.z + q.z * k); nor.push(q.x, q.y, q.z); uv.push(.01 + .48 * j / sides, v); C.copy(bark).multiplyScalar(flare ? .6 : .75 + .25 * Math.min(1, p.y / 2)); col.push(C.r, C.g, C.b);
    }
    return at;
  };
  (function branch(p, d, len, r, depth) {
    const segs = 3, show = !far || depth > 2; let a = show ? ring(p, d, r, 0, depth === 4) : 0;
    for (let i = 1; i <= segs; i++) {
      const w = dead ? .34 : .2; d = d.clone().add(V(rnd(-w, w), depth < 4 ? .07 : 0, rnd(-w, w))).normalize(); p = p.clone().addScaledVector(d, len / segs);
      if (!show || (far && i < segs)) continue;
      const b = ring(p, d, r * (1 - .32 * i / segs), i % 2);
      for (let j = 0; j < sides; j++) idx.push(a + j, a + j + 1, b + j, b + j, a + j + 1, b + j + 1);
      a = b;
    }
    if (depth < 3) tips.push(p);
    if (depth === 0 || (!dead && depth === 1)) return;
    const kids = depth === 4 ? 4 : dead ? 2 : 3, turn = rnd(0, 6.28);
    for (let k = 0; k < kids; k++) {
      const az = turn + k / kids * 6.28 + rnd(-.4, .4), tilt = depth === 4 ? rnd(.75, 1.15) : rnd(.45, .9), s = V().crossVectors(d, REF).normalize(), t = V().crossVectors(s, d);
      branch(p.clone(), d.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(s, Math.cos(az) * Math.sin(tilt)).addScaledVector(t, Math.sin(az) * Math.sin(tilt)).normalize(), len * (depth === 4 ? .5 : .74) * rnd(.85, 1.15), r * (depth === 4 ? .56 : .62), depth - 1);
    }
  })(V(0, -.1, 0), V(0, 1, 0), dead ? 1.7 : 1.9, dead ? .17 : .21, 4);
  if (!dead) {
    const mid = tips.reduce((m, p) => m.add(p), V()).multiplyScalar(1 / tips.length), top = Math.max(...tips.map(p => p.y)), low = Math.min(...tips.map(p => p.y));
    tips.forEach((p, i) => {
      if (far && i % 3) return;
      const z = (far ? 1.05 : .62) * rnd(.85, 1.2), out = p.clone().sub(mid).normalize().add(V(0, .45, 0)).normalize(), c = p.clone().addScaledVector(out, .12);
      for (let q = 0; q < (far ? 1 : 2); q++) {
        const e = V(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).add(out).normalize(), s = V().crossVectors(e, REF).normalize().multiplyScalar(z), t = V().crossVectors(s, e).normalize().multiplyScalar(z), b = pos.length / 3;
        for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          const v = c.clone().addScaledVector(s, x).addScaledVector(t, y), k = Math.max(0, Math.min(1, (v.y - low + .4) / (top - low + .9)));
          pos.push(v.x, v.y, v.z); nor.push(out.x, out.y, out.z); uv.push(.75 + .245 * x, .5 + .49 * y); C.copy(lo).lerp(hi, k * k).multiplyScalar(.62 + .5 * k); col.push(C.r, C.g, C.b);
        }
        idx.push(b, b + 1, b + 2, b, b + 2, b + 3, b, b + 2, b + 1, b, b + 3, b + 2);     // both faces, both lit from outside
      }
    });
  }
  const g = new THREE.BufferGeometry();
  for (const [k, a, s] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, s));
  g.setIndex(idx);
  return g;
}
export const treeMesh = (kind, dead, far, cap) => { const m = new THREE.InstancedMesh(growTree(kind, dead, far), material(), cap); m.castShadow = !far; return m; };
