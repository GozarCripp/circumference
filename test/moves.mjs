// 3D weapon movesets: node test/moves.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MOVES, movesOf, moveFor, minGap, validCode } from '../mp/src/game/moves.js';
const types = [...readFileSync(new URL('../mp/src/game/loot.js', import.meta.url), 'utf8').matchAll(/W\('([^']+)'/g)].map(m => m[1]);
assert.equal(types.length, 25);
const buf = readFileSync(new URL('../mp/assets/weapons.bin', import.meta.url)), models = JSON.parse(buf.subarray(4, 4 + buf.readUInt32LE(0)).toString()).parts;
const rate = {};
for (const t of types) {
  assert.ok(MOVES[t], 'no moveset: ' + t); assert.ok(models[t], 'no model: ' + t);
  const M = MOVES[t], w = { type: t };
  for (let i = 0; i < M.chain.length; i++) {
    const m = moveFor(w, i), next = moveFor(w, (i + 1) % M.chain.length);
    assert.ok(m.ms >= 250 && m.hit > .2 && m.hit < .7);
    // the host must accept a perfectly timed combo: time between two blows landing > its limit
    assert.ok(m.ms * (1 - m.hit) + next.ms * next.hit > minGap(w, (i + 1) % M.chain.length), 'combo refused: ' + t);
  }
  assert.ok(moveFor(w, 11).power > moveFor(w, 10).power && moveFor(w, 10).power > moveFor(w, 0).power, 'charging must pay: ' + t);
  rate[t] = M.chain.reduce((a, m) => a + m[3], 0) / M.chain.reduce((a, m) => a + m[1], 0) * 1000;
  assert.ok(rate[t] > 1.8 && rate[t] < 3.6, `${t}: ${rate[t]} power a second`);
}
assert.equal(movesOf(null), MOVES.Fists);
for (const bad of [-1, 4, 9, 12, 1.5, NaN, '1', undefined]) assert.ok(!validCode(bad));
console.log('weapon moves ok');
