// test/rle.mjs — the explored map survives saving: rleBits and unrleBits undo each other, and the format is unchanged.
import assert from 'node:assert';
import { rleBits, unrleBits } from '../mp/src/core/util.js';
assert.equal(rleBits(Uint8Array.of(0, 0, 1, 1, 1, 0)), '2.3.1');
assert.equal(rleBits(Uint8Array.of(1, 0)), '0.1.1');
assert.equal(rleBits(new Uint8Array(0)), '0');
for (let k = 0; k < 500; k++) { const u = Uint8Array.from({ length: k % 40 }, () => +(Math.random() < .5)); assert.deepEqual(unrleBits(rleBits(u), u.length), u); }
console.log('rle ok');
