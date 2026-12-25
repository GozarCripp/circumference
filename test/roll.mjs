// Dodge roll rules: node test/roll.mjs
import assert from 'node:assert/strict';
import { ROLLS, FRAME, loadTier, rollMs, rollDist } from '../mp/src/render3d/roll.js';
const arm = (n, heavy) => Object.fromEntries(['head', 'body', 'arms', 'legs'].slice(0, n).map(s => [s, { heavy }]));
assert.equal(loadTier({ arm: {} }), 'light');
assert.equal(loadTier({ arm: arm(4, 0) }), 'light');
assert.equal(loadTier({ arm: arm(2, 1) }), 'medium');
assert.equal(loadTier({ arm: arm(4, 1) }), 'heavy');
assert.equal(loadTier({ arm: arm(3, 1), wep: { tags: ['slow'] } }), 'heavy');
for (const r of Object.values(ROLLS)) {
  let last = -1;
  for (let t = 0; t <= rollMs(r); t += 10) { const d = rollDist(r, t); assert.ok(d >= last); last = d; }   // never slides back
  assert.ok(Math.abs(rollDist(r, rollMs(r)) - r.dist) < 1e-9);                                             // always covers its distance
  assert.ok(rollDist(r, r.iframes * FRAME) > r.dist * .8);                                                 // most of it while invincible
}
assert.ok(rollMs(ROLLS.heavy) > rollMs(ROLLS.medium) && ROLLS.light.dist > ROLLS.heavy.dist);
console.log('roll rules ok');
