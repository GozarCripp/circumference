// Nobody may begin life sealed in by trees. Usage: node test/spawn.mjs
import assert from 'node:assert';
import { G } from '../mp/src/core/state.js';
import * as W from '../mp/src/world/world.js';
G.mods = new Map(); G.dg = null;
for (let i = 0; i < 1500; i++) {
  G.seed = (i * 7919 + 13) | 0; W.initWorld();
  assert(W.escapes(0, 0, 60), 'sealed start, seed ' + G.seed);
  for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) if (Math.hypot(x, y) < 4) assert(!W.blocks(x, y), 'no clearing, seed ' + G.seed);
}
// the check itself: a walled-in tile does not escape
for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) W.setTerrain(x, y, 'tree');
assert(!W.escapes(0, 0));
console.log('spawn ok');
