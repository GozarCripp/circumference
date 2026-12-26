// Weather: node test/weather.mjs. Fair most of the time, never a jump, the same for everyone who shares seed, turn and biome.
import assert from 'node:assert/strict';
const { G } = await import('../mp/src/core/state.js');
const { spell, bolt, flash } = await import('../mp/src/render3d/weather3d.js');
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
console.log('weather ok, foul ' + Math.round(100 * bad / all) + '% of the time');
