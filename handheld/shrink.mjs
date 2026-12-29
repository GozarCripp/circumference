// handheld/shrink.mjs — makes the low-poly hero and weapons from the full ones: mp/assets/{hero,weapons}.bin -> {hero,weapons}-psx.bin.
// Run again after docs/blender changes them: (cd handheld/.build/m && npm i meshoptimizer@1.3.0) && node handheld/shrink.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert';
import { MeshoptSimplifier as S } from './.build/m/node_modules/meshoptimizer/meshopt_simplifier.js';
await S.ready;
// Limbs all hang straight down in the rest pose, so the body is rebuilt as rings round each one: [bones, rings, sides]. Plain shrinking eats the volume.
const TORSO = [['mid', 'hips', 'chest'], 7, 8], NECK = [['neck'], 2, 6], ARMS = ['L', 'R'].flatMap(s => [[['a' + s, 'f' + s], 6, 6], [[s === 'L' ? 'hL' : 'hand'], 2, 5]]), LEGS = ['L', 'R'].map(s => [['l' + s, 'k' + s], 8, 6]);
const RINGS = { body: [TORSO, NECK, ...ARMS, ...LEGS], head: [[['neck'], 9, 10]], hair: [[['neck'], 5, 10]], cloth: [[['mid', 'hips', 'chest'], 4, 8], ...LEGS], body_h: [TORSO, NECK, ...ARMS], body_l: [TORSO, NECK, ...ARMS], arms_h: ARMS, arms_l: ARMS, legs_h: [[['mid', 'hips', 'chest'], 3, 8], ...LEGS], legs_l: [[['mid', 'hips', 'chest'], 3, 8], ...LEGS], head_h: [[['neck', 'chest'], 6, 8]], head_l: [[['neck', 'chest'], 6, 8]] };
const GROW = { body: 0, head: 0, hair: .006, cloth: .008 }, SHELL = .012;                 // clothes stand off the skin, or the coarse shapes poke through each other
const CLOTH = 36, WEAPON = 130, MORE = { Scythe: 340, Halberd: 220, Spear: 160 };  // triangles aimed at, for the thin pieces and the weapons
const A = new URL('../mp/assets/', import.meta.url);
for (const file of ['hero', 'weapons']) {
  const b = readFileSync(new URL(file + '.bin', A)), len = b.readUInt32LE(0), head = JSON.parse(b.subarray(4, 4 + len)), out = []; let size = 0, total = 0;
  const get = (T, o, n) => new T(b.buffer.slice(b.byteOffset + 4 + len + o, b.byteOffset + 4 + len + o + n * T.BYTES_PER_ELEMENT));
  const push = a => { const at = size, q = Buffer.from(a.buffer, a.byteOffset, a.byteLength); out.push(q, Buffer.alloc(-q.length & 3)); size += q.length + (-q.length & 3); return at; };
  const add = (name, { P, I, C, si, sw }) => {
    const n = P.length / 3, N = new Float32Array(P.length), nor = new Int8Array(n * 4), was = head.parts[name].i / 3;
    for (let i = 0; i < I.length; i += 3) {                                                  // light it by its new, coarser shape
      const [u, v, w] = [I[i] * 3, I[i + 1] * 3, I[i + 2] * 3], e = k => P[v + k] - P[u + k], f = k => P[w + k] - P[u + k], m = [e(1) * f(2) - e(2) * f(1), e(2) * f(0) - e(0) * f(2), e(0) * f(1) - e(1) * f(0)];
      for (const q of [u, v, w]) for (let k = 0; k < 3; k++) N[q + k] += m[k];
    }
    for (let i = 0; i < n; i++) { const L = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1; for (let k = 0; k < 3; k++) nor[i * 4 + k] = N[i * 3 + k] / L * 127; }
    const q = { v: n, i: I.length, pos: push(P), nor: push(nor), col: push(C) }; if (si) { q.si = push(si); q.sw = push(sw); }
    q.idx = push(I); head.parts[name] = q; total += I.length / 3; process.stdout.write(`${name} ${was}>${I.length / 3}  `);
  };
  /** Rings of points round each limb, each pushed out to the furthest original point in its direction; colour and joints come from the points there. */
  const wrap = (name, pos, col, si, sw) => {
    const P = [], I = [], C = [], J = [], W = [], solid = name === 'body' || name === 'head', off = GROW[name] ?? SHELL;
    for (const [bones, rings, sides] of RINGS[name]) {
      const own = new Set(bones.map(b => head.bones.indexOf(b))), vs = []; let lo = 1e9, hi = -1e9;
      for (let i = 0; i < pos.length / 3; i++) if (own.has(si[i * 4 + [0, 1, 2, 3].reduce((a, k) => (sw[i * 4 + k] > sw[i * 4 + a] ? k : a), 0)])) { vs.push(i); lo = Math.min(lo, pos[i * 3 + 1]); hi = Math.max(hi, pos[i * 3 + 1]); }
      if (vs.length < 12) continue;
      const step = (hi - lo) / (rings - 1), at = [];
      for (let r = 0; r < rings; r++) {
        const y = lo + step * r, near = vs.filter(i => Math.abs(pos[i * 3 + 1] - y) <= step * .55), ext = k => near.reduce((a, i) => [Math.min(a[0], pos[i * 3 + k]), Math.max(a[1], pos[i * 3 + k])], [1e9, -1e9]), mid = k => (ext(k)[0] + ext(k)[1]) / 2;
        const cx = near.length ? mid(0) : 0, cz = near.length ? mid(2) : 0, row = [];
        for (let s = 0; s < sides; s++) {
          const a = (s + .5) / sides * 2 * Math.PI, dx = Math.sin(a), dz = Math.cos(a), sect = []; let far = -1, best = -1;
          for (const i of near) { const x = pos[i * 3] - cx, z = pos[i * 3 + 2] - cz, d = Math.hypot(x, z); if (x * dx + z * dz < d * Math.cos(Math.PI / sides) - 1e-6) continue; sect.push([d, i]); if (d > far) { far = d; best = i; } }
          row.push(best < 0 ? null : { x: cx, z: cz, dx, dz, d: far, i: best, top: sect.filter(q => q[0] > far * .8).map(q => q[1]) });
        }
        if (solid) row.forEach((q, s) => { if (!q) { const o = row.find(Boolean); if (o) row[s] = { ...o, dx: Math.sin((s + .5) / sides * 2 * Math.PI), dz: Math.cos((s + .5) / sides * 2 * Math.PI) }; } });
        at.push(row.map(q => {
          if (!q) return -1;
          const n = P.length / 3; P.push(q.x + q.dx * (q.d + off), y, q.z + q.dz * (q.d + off)); for (let k = 0; k < 4; k++) { C.push(Math.round(q.top.reduce((a, i) => a + col[i * 4 + k], 0) / q.top.length)); J.push(si[q.i * 4 + k]); W.push(sw[q.i * 4 + k]); }
          return n;
        }));
      }
      const tri = (a, b, c) => { if (a >= 0 && b >= 0 && c >= 0) I.push(a, b, c); };
      for (let r = 0; r + 1 < rings; r++) for (let s = 0; s < sides; s++) { const n = (s + 1) % sides, [a, b, c, d] = [at[r][s], at[r][n], at[r + 1][n], at[r + 1][s]]; tri(a, b, c); tri(a, c, d); }
      if (solid || name === 'hair' || name.startsWith('head')) for (let s = 1; s + 1 < sides; s++) tri(at[rings - 1][0], at[rings - 1][s], at[rings - 1][s + 1]);
      if (solid) for (let s = 1; s + 1 < sides; s++) tri(at[0][0], at[0][s + 1], at[0][s]);
    }
    assert(I.length && P.every(Number.isFinite), name);
    return { P: Float32Array.from(P), I: Uint16Array.from(I), C: Uint8Array.from(C), si: Uint8Array.from(J), sw: Uint8Array.from(W) };
  };
  for (const [name, p] of Object.entries(head.parts)) {
    const pos = get(Float32Array, p.pos, p.v * 3), col = get(Uint8Array, p.col, p.v * 4), idx = Uint32Array.from(get(Uint16Array, p.idx, p.i)), goal = (file === 'hero' ? CLOTH : MORE[name] || WEAPON) * 3;
    const paint = Float32Array.from(col, x => x / 255);
    if (RINGS[name]) { add(name, wrap(name, pos, col, get(Uint8Array, p.si, p.v * 4), get(Uint8Array, p.sw, p.v * 4))); continue; }
    const t = S.simplifyWithAttributes(idx, pos, 3, paint, 4, [.3, .3, .3, .3], null, goal, 1, ['Prune', 'Permissive'])[0];
    assert(t.length >= Math.min(idx.length, goal) * .5 && t.length <= goal * 3.5, name + ' ' + t.length / 3);
    const map = new Map(), keep = []; for (const i of t) if (!map.has(i)) { map.set(i, keep.length); keep.push(i); }
    const pick = (a, n) => { const r = new a.constructor(keep.length * n); keep.forEach((i, k) => r.set(a.subarray(i * n, i * n + n), k * n)); return r; };
    add(name, { P: pick(pos, 3), I: Uint16Array.from(t, i => map.get(i)), C: pick(col, 4), ...(file === 'hero' && { si: pick(get(Uint8Array, p.si, p.v * 4), 4), sw: pick(get(Uint8Array, p.sw, p.v * 4), 4) }) });
  }
  let j = Buffer.from(JSON.stringify(head)); j = Buffer.concat([j, Buffer.alloc(-j.length & 3, ' ')]); const n = Buffer.alloc(4); n.writeUInt32LE(j.length);
  const all = Buffer.concat([n, j, ...out]); writeFileSync(new URL(file + '-psx.bin', A), all); console.log(`\n${file}: ${total} triangles, ${all.length >> 10} KB`);
}
