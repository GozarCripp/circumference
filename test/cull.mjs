// What cannot be seen is left out, and nothing else is.
import assert from 'node:assert';
import { look, halfView } from '../mp/src/render3d/cull3d.js';
const N = 61, C = 30, land = () => ({ x: 0, y: 0, span: N, top: new Float32Array(N * N).fill(1), wide: new Float32Array(N * N).fill(1), rock: new Float32Array(N * N).fill(-99) }), out = new Uint8Array(N * N);
const at = (x, y) => out[(y + C) * N + x + C], eye = { x: 0, y: 0, z: 2, yaw: 0, half: .7, safe: 4 }, hero = { x: 0, y: -3, bend: 0 };
const wall = (l, x, y, h) => { const o = (y + C) * N + x + C; l.top[o] = h + .5; l.rock[o] = h; };
look(land(), eye, hero, null, out);                                    // yaw 0 looks along -y
assert(at(0, -20) === 1 && at(10, -20) === 1 && at(0, 20) === 0 && at(-20, 0) === 0 && at(1, 2) === 1, 'open land: ahead and close by, not behind');
const l = land(); for (let x = -5; x <= 5; x++) wall(l, x, -8, 5); look(l, eye, hero, null, out);
assert(at(0, -8) === 1 && at(0, -20) === 0 && at(3, -14) === 0, 'behind a wall'); assert(at(12, -20) === 1 && at(0, -6) === 1, 'beside it and before it');
l.top[(-20 + C) * N + C] = 30; look(l, eye, hero, null, out); assert(at(0, -20) === 1, 'a tower shows over the wall');
look(l, { ...eye, z: 40 }, hero, null, out); assert(at(0, -28) === 1, 'from above you look over it');
const gap = land(); for (let x = -5; x <= 5; x++) if (x) wall(gap, x, -8, 5); look(gap, eye, hero, null, out); assert(at(0, -20) === 1, 'through a gap');
const low = land(); low.top[(4 + C) * N + 6 + C] = 8; look(low, { ...eye, half: .3 }, hero, { x: -.6, y: -2.5 }, out); assert(at(6, 4) === 2, 'out of sight, but its shadow is not');
assert(halfView(0, 66, 1.78) > .8 && halfView(-.9, 66, 1.78) > halfView(0, 66, 1.78) && halfView(-1.3, 66, 1.78) === Math.PI, 'looking down takes in more');
console.log('cull ok');
