// Weather: node test/weather.mjs. Fair most of the time, never a jump, the same for everyone who shares seed, turn and biome.
import assert from 'node:assert/strict';
const { G } = await import('../mp/src/core/state.js');
const { spell, bolt, flash, leaves } = await import('../mp/src/render3d/weather3d.js');
let bad = 0, all = 0, step = 0, full = 0, bolts = 0; const kinds = new Set();
for (G.seed = 1; G.seed < 40; G.seed++) for (let b = 0; b < 6; b++) {
  let was = spell(0, b), hit = -99;
  for (let t = 0; t < 12000; t++) {
    const s = spell(t, b); all++; if (s.k > 0) { bad++; kinds.add(b + s.kind); } if (s.k === 1) full++;
    step = Math.max(step, Math.abs(s.k - was.k)); if (s.kind !== was.kind) assert.ok(s.k < .001 && was.k < .001, 'it clears before it changes'); was = s;
    if (bolt(t, b) >= 0) { assert.ok(t - hit >= 12, 'three seconds between flashes at least'); hit = t; bolts++; }
  }
}
assert.ok(bad / all > .15 && bad / all < .35, 'mostly fair: ' + bad / all); assert.ok(full > 0 && step < .03, 'builds up slowly: ' + step); assert.ok(bolts > 0);
assert.deepEqual([...kinds].sort(), ['0rain', '0storm', '1fog', '1rain', '2rain', '2storm', '3snow', '4sand', '5ash']);
let last = 0; for (let s = 0; s < 3; s += 1 / 60) { const f = flash(s); assert.ok(f >= 0 && f <= 1.1 && f - last < .5, 'soft: ' + f); last = f; }
assert.ok(last < .001);
// dry under a crown, less so beside it, wet three tiles off; and the square of tiles wraps round without a seam
const world = await import('../mp/src/world/world.js'); G.seed = 7; const all0 = (await import('../mp/src/game/turn.js')).newGame; globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }; all0();
for (const [x, y] of [[100, 100], [31, 32], [959, 5]]) {
  for (let j = -9; j <= 9; j++) for (let i = -9; i <= 9; i++) world.setTerrain(x + i, y + j, i || j ? 'grass' : 'tree');
  const r = leaves(x, y, new Uint8Array(1024)), at = (i, j) => r[((y + j) & 31) * 32 + ((x + i) & 31)];
  assert.equal(at(0, 0), 255); assert.ok(at(1, 0) > 128 && at(-1, -1) < 128 && at(-1, -1) > 0); assert.equal(at(3, 0), 0);
}
console.log('weather ok, foul ' + Math.round(100 * bad / all) + '% of the time');
