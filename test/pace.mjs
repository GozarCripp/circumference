// Frame pacing and dynamic resolution, on made-up machines. Usage: node test/pace.mjs
import assert from 'node:assert/strict';
import { pacer, watch, gap, again, FLOOR } from '../mp/src/render3d/pace.js';
/** Plays `secs` on a machine that needs cpu + gpu * scale² ms a frame, on a screen of hz. */
function play({ cpu, gpu, screen = 60 }, secs = 60, p = pacer()) {
  const tick = 1000 / screen; let changes = 0, worse = 0, was = p.scale;
  for (let t = 0; t < secs * 1000;) {
    const need = Math.max(cpu + gpu * p.scale ** 2, gap(p)), dt = Math.ceil(need / tick - 1e-6) * tick; t += dt; if (watch(p, dt)) worse++;
    if (p.scale !== was) { was = p.scale; changes++; }
    p.dt = dt;
  }
  return { ...p, changes, worse, p };
}
const say = r => JSON.stringify([r.hz, +r.scale.toFixed(2), r.changes, r.worse, r.dt]);
let r = play({ cpu: 4, gpu: 8 }); assert.deepEqual([r.hz, r.scale, r.changes, r.worse], [60, 1, 0, 0], 'fast: left alone ' + say(r));
r = play({ cpu: 4, gpu: 16 }); assert.ok(r.hz === 60 && r.scale < 1 && r.dt < 17 && r.changes <= 2, 'a little slow: softer, still 60, and it does not flap ' + say(r));
r = play({ cpu: 6, gpu: 24 }); assert.ok(r.hz === 30 && r.scale === 1 && r.dt < 34 && !r.worse, 'slower: a sharp, steady 30 ' + say(r));
r = play({ cpu: 6, gpu: 40 }); assert.ok(r.hz === 30 && r.scale < 1 && r.dt < 34 && !r.worse, 'slower still: a softer 30 ' + say(r));
r = play({ cpu: 6, gpu: 90 }, 12); assert.ok(r.worse && r.scale >= FLOOR - .01, 'hopeless: asks for lower graphics ' + say(r));
r = play({ cpu: 2, gpu: 3, screen: 120 }); assert.ok(r.hz === 60 && Math.abs(r.dt - 16.7) < .1, 'a 120 Hz screen is not driven at 120 ' + say(r));
const p = play({ cpu: 6, gpu: 24 }).p; again(p); r = play({ cpu: 4, gpu: 8 }, 20, p); assert.ok(r.hz === 60 && r.scale === 1, 'a lighter place gets its 60 back');
assert.equal(watch(Object.assign(pacer(), { sum: 990, n: 20 }), 5000), false, 'a tab that slept is not a slow one');
console.log('pace ok');
