// 3D light pool: node test/lights.mjs
import assert from 'node:assert/strict';
import { initLights, clearEmitters, emit, updateLights, pick } from '../mp/src/render3d/lights3d.js';
const lights = []; let on = true, now = 0;
initLights({ add: l => lights.push(l) }, () => on);
const run = (x, y, ms) => { for (const end = now + ms; now < end;) updateLights(x, y, now += 16); }, lit = () => lights.filter(l => l.intensity > .5);
assert.equal(lights.length, 4); run(0, 0, 500); assert.equal(lit().length, 0, 'spare lights are dark');
for (let x = 0; x < 40; x += 4) emit(x, 0, 1, 'torch');
run(0, 0, 1500); assert.deepEqual(lit().map(l => l.position.x).sort((a, b) => a - b), [0, 4, 8, 12]);
run(38, 0, 2500); assert.deepEqual(lit().map(l => l.position.x).sort((a, b) => a - b), [24, 28, 32, 36], 'they follow the hero');
const was = lights.map(l => l.position.x); clearEmitters(); for (let x = 0; x < 40; x += 4) emit(x, 0, 1, 'torch');
run(38, 0, 32); assert.deepEqual(lights.map(l => l.position.x), was, 'a rebuilt world keeps its lights'); assert.equal(lit().length, 4);
const river = []; for (let x = 0; x < 20; x++) river.push({ key: 'l' + x, x, y: 0, z: 0, kind: 'lava' });
const got = pick([...river, { key: 't', x: 9, y: 0, z: 1, kind: 'torch' }], 0, 0, new Set());
assert.equal(got.filter(e => e.kind === 'lava').length, 2); assert.ok(got.some(e => e.kind === 'torch'), 'lava leaves room for torches');
clearEmitters(); run(38, 0, 2500); assert.equal(lit().length, 0);
on = false; run(0, 0, 16); assert.ok(lights.every(l => !l.visible)); assert.equal(lights.length, 4);
console.log('light pool ok');
