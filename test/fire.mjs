// Fire: node test/fire.mjs. A coal trap must look dangerous exactly when it is, and no flame may jump.
import assert from 'node:assert/strict';
const { vent, steady, pocket } = await import('../mp/src/render3d/fire3d.js');
const { ventHeat, VENT } = await import('../mp/src/world/dungeon.js');
let flares = 0;
for (let seed = 0; seed < 300; seed++) for (let t = 0; t < 40; t += 3.7) {
  const at = ph => vent(ph, seed, t + ph / 4);
  assert.ok(at(0).flame > .95, 'full when it burns');
  for (let ph = 2.6; ph < 11; ph += .2) assert.ok(at(ph).flame < .45, 'low when it is safe: ' + ph + ' ' + at(ph).flame);
  assert.ok(at(10).coal > .7 && at(6.5).coal < .45, 'the coals warn');
  if (pocket(seed, t) > .3) flares++;
}
for (let k = 0; k < VENT; k++) assert.equal(ventHeat(k) === 2, k === 0);
assert.ok(flares > 100, 'flare-ups happen: ' + flares);
let worst = 0;
for (let seed = 0; seed < 60; seed++) for (let f = 0; f < 3600; f++) {
  const t = f / 60, ph = t * 4 % VENT, a = vent(ph, seed, t), b = vent((t + 1 / 60) * 4 % VENT, seed, t + 1 / 60);
  worst = Math.max(worst, Math.abs(a.flame - b.flame), Math.abs(a.coal - b.coal), Math.abs(a.smoke - b.smoke), Math.abs(steady(seed, t) - steady(seed, t + 1 / 60)));
}
assert.ok(worst < .25, 'no jump between two frames: ' + worst);
console.log('fire ok, biggest step in one frame ' + worst.toFixed(2));
