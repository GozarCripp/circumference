// render3d/fracture3d.js — fracture: cuts a shape into the shards it breaks into. Points are scattered through it and every point keeps
// the part nearest to it (Voronoi cells): the shape is clipped by the plane half way to each other point, and the cuts are closed.
// Done once per shape, the first time one breaks. Used for rock, walls, pillars (parts3d.js) and for skeletons and the like (gore.js).
import * as THREE from '../../../vendor/three.module.min.js';
import { hashc } from './mats.js';

/** The part of tris on the inner side of the plane n . p = d. A vertex is a list of numbers: place, normal, whatever else it carries. */
function clip(tris, n, d, close) {
  const out = [], rim = [], far = v => v[0] * n[0] + v[1] * n[1] + v[2] * n[2] - d;
  for (const t of tris) {
    const f = t.map(far); if (f.every(q => q <= 0)) { out.push(t); continue; } if (f.every(q => q >= 0)) continue;
    const poly = [], cut = [];
    for (let i = 0; i < 3; i++) {
      const j = (i + 1) % 3; if (f[i] <= 0) poly.push(t[i]);
      if ((f[i] < 0 && f[j] > 0) || (f[i] > 0 && f[j] < 0)) { const k = f[i] / (f[i] - f[j]), v = t[i].map((a, q) => a + (t[j][q] - a) * k); poly.push(v); cut.push(v); }
    }
    for (let i = 2; i < poly.length; i++) out.push([poly[0], poly[i - 1], poly[i]]);
    if (cut.length === 2) rim.push(cut);
  }
  if (!close || !rim.length) return out;
  const mid = rim[0][0].map((_, q) => rim.reduce((s, [a, b]) => s + a[q] + b[q], 0) / rim.length / 2), face = v => { const w = v.slice(); w[3] = n[0]; w[4] = n[1]; w[5] = n[2]; return w; }, m = face(mid);
  for (const [a, b] of rim) {
    const u = [0, 1, 2].map(q => a[q] - mid[q]), w = [0, 1, 2].map(q => b[q] - mid[q]), turn = (u[1] * w[2] - u[2] * w[1]) * n[0] + (u[2] * w[0] - u[0] * w[2]) * n[1] + (u[0] * w[1] - u[1] * w[0]) * n[2];
    out.push(turn > 0 ? [m, face(a), face(b)] : [m, face(b), face(a)]);
  }
  return out;
}
/** Shards of a shape: [{ geo (its middle at the origin), mid }]. nx, ny, nz: how many across, up and deep. A flat picture (nz 0) is cut but not closed. */
export function shards(shape, nx, ny, nz, seed = 1) {
  const g = shape.index ? shape.toNonIndexed() : shape, names = ['position', 'normal', ...Object.keys(g.attributes).filter(k => !/^(position|normal)$/.test(k) && !g.attributes[k].isInstancedBufferAttribute)], P = g.attributes.position;
  const all = []; for (let i = 0; i < P.count; i++) { const v = []; for (const k of names) { const a = g.attributes[k]; for (let q = 0; q < a.itemSize; q++) v.push(a.getComponent(i, q)); } all.push(v); }
  const tris = []; for (let i = 0; i < all.length; i += 3) tris.push(all.slice(i, i + 3));
  const { min, max } = new THREE.Box3().setFromBufferAttribute(P), size = max.clone().sub(min), seeds = [];
  for (let z = 0; z < Math.max(1, nz); z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const r = s => .5 + .8 * (hashc(seeds.length, seed, s) - .5); seeds.push([min.x + (x + r(1)) / nx * size.x, min.y + (y + r(2)) / ny * size.y, nz ? min.z + (z + r(3)) / nz * size.z : 0]); }
  const out = [];
  for (const s of seeds) {
    let part = tris;
    for (const o of seeds) if (o !== s && part.length) { const n = [0, 1, 2].map(q => o[q] - s[q]), L = Math.hypot(...n); for (let q = 0; q < 3; q++) n[q] /= L; part = clip(part, n, n.reduce((a, q, i) => a + q * (o[i] + s[i]) / 2, 0), nz > 0); }
    if (!part.length) continue;
    const v = part.flat(), geo = new THREE.BufferGeometry(); let at = 0;
    for (const k of names) { const n = g.attributes[k].itemSize; geo.setAttribute(k, new THREE.Float32BufferAttribute(v.flatMap(q => q.slice(at, at + n)), n)); at += n; }
    geo.computeBoundingBox(); const mid = geo.boundingBox.getCenter(new THREE.Vector3()); geo.translate(-mid.x, -mid.y, -mid.z); out.push({ geo, mid });
  }
  return out;
}
