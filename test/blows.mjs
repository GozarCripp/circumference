// What the hands do in a blow, and the whip: node test/blows.mjs
import assert from 'node:assert/strict';
import { BLOWS, CASTS, along, point, whirl, blowOf } from '../mp/src/render3d/blows.js';
import { LASH, LINK, makeLash, stepLash } from '../mp/src/render3d/motion.js';
import { MOVES } from '../mp/src/game/moves.js';
import { SPELLS } from '../mp/src/game/spells.js';
const turn = v => Math.atan2(Math.sin(v), Math.cos(v)) * 180 / Math.PI;
for (const [t, w] of Object.entries(MOVES)) {
  if (/bow$/i.test(t)) { assert.equal(blowOf(t, 0), null); continue; }
  assert.ok(BLOWS[t], t); assert.ok(BLOWS[t].length === w.chain.length + 1 || w.chain[0][0] === 'shot', t + ' has a blow for every place in its combo');
  w.chain.concat([w.charge]).forEach((m, i) => {
    const B = blowOf(t, i === w.chain.length ? 11 : i), armed = B.at[0].length > 3, face = (B.spin || 0) * 180 / Math.PI;
    for (const P of [B.at, B.left]) if (P) for (let k = 0; k < P[0].length; k++) for (const [s, j] of [[0, 0], [B.there, 1], [1, 2]]) assert.ok(Math.abs(along(P, B.there, s, k) - P[j][k]) < 1e-9);
    if (armed) { const y = along(B.at, B.there, B.there, 3) + face; assert.ok(Math.abs(turn(y * Math.PI / 180)) < 30, `${t} ${i}: the weapon points ahead on contact, not at ${y}`); assert.ok(B.at[1][2] > .4, t + ': at arm\'s length'); }
    for (let s = 0; s <= 1; s += .05) assert.ok(along(B.at, B.there, s, 2) >= .08 && along(B.at, B.there, s, 2) < .54, `${t} ${i}: hand out of reach at ${s}`);
    if (B.spin) { const at = m[1] * m[2], begin = Math.max(at * .45, at - 170); let was = 0; for (let q = 0; q <= m[1]; q += 4) { const a = whirl(q, begin, at, m[1] * .92, B.spin); assert.ok(a >= was); was = a; } assert.ok(Math.abs(was - 2 * Math.PI) < 1e-9 && Math.abs(whirl(at, begin, at, m[1] * .92, B.spin) - B.spin) < 1e-9); }
  });
}
for (const id in SPELLS) assert.ok(id === 'feign' || CASTS[id], 'a gesture for ' + id);
const v = point(90, 0, {}); assert.ok(v.x < -.99 && Math.abs(v.z) < 1e-9, 'left is left');
// the lash: whole, off the floor and out of the hero, however slow the machine, and it comes to rest
for (const dt of [16, 66]) {
  const L = makeLash(), him = { x: 0, y: 0 };
  for (let t = 0; t < 4000; t += dt) {
    const a = t < 900 ? t / 60 : 15; L.t.set(L.p); const firm = t > 400 && t < 520 ? .8 : 0; if (firm) for (let j = 0; j < LASH; j++) { L.t[3 * j] = .4 + j * LINK; L.t[3 * j + 1] = 1; L.t[3 * j + 2] = 0; }
    stepLash(L, dt, t < 520 ? .4 : .3 + .1 * Math.sin(a), 1, 0, 0, him, firm);
    for (let j = 1; j < LASH; j++) { const k = 3 * j, d = Math.hypot(L.p[k] - L.p[k - 3], L.p[k + 1] - L.p[k - 2], L.p[k + 2] - L.p[k - 1]); assert.ok(d < LINK * 1.6, `link ${j} is ${d} at ${t} (${dt} ms)`); assert.ok(L.p[k + 1] > -.01); }
  }
  const was = L.p.slice(); stepLash(L, dt, L.p[0], L.p[1], L.p[2], 0, him, 0); assert.ok(Math.hypot(...was.map((q, i) => q - L.p[i])) < .1, 'it lies still');
}
console.log('blows ok');
