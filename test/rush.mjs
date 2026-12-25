// Checks rush wave sizes and elite odds. Usage: node test/rush.mjs
import assert from 'node:assert';
import { G } from '../mp/src/core/state.js';
import { waveSize, RUSH } from '../mp/src/game/rush.js';
import { eliteOdds } from '../mp/src/game/formers.js';
assert.deepEqual([1, 2, 3].map(w => waveSize(w, 1)), [3, 4, 5]);
for (let n = 1; n < 9; n++) for (let w = 1; w < 4; w++) assert(waveSize(w, n) <= RUSH.cap && waveSize(w, n) >= waveSize(w, 1));
G.P = null; G.players = null;
assert.equal(eliteOdds(10), 0); assert(eliteOdds(100) > .03 && eliteOdds(9999) <= .12);
console.log('rush checks passed');
