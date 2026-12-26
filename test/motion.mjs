// The hero's body: node test/motion.mjs
import assert from 'node:assert/strict';
import { stride, foot, leg, hipTurn, strike, beat, jolt, SCALE, THIGH, SHIN } from '../mp/src/render3d/motion.js';
import { MOVES } from '../mp/src/game/moves.js';
const near = (a, b, e, m) => assert.ok(Math.abs(a - b) <= e, `${m || ''} ${a} is not ${b}`), A = {}, B = {};
// a standing foot moves back exactly as fast as the hero goes forward: no skating at any speed
for (const v of [.6, 1.2, 3.5, 5.6]) for (const ahead of [1, 0, -1]) {
  const g = stride(v, ahead); assert.ok(g.duty > .2 && g.duty < .66, 'duty ' + g.duty);
  foot(g.duty * .2, g.duty, A); foot(g.duty * .7, g.duty, B); assert.equal(A.h, 0);
  near((A.s - B.s) * g.half * SCALE, g.duty * .5 * g.len, 1e-9, 'foot at ' + v);
  for (let p = 0, was = foot(0, g.duty, {}).s; p < 1; p += .01) { const s = foot(p, g.duty, A).s; assert.ok(Math.abs(s - was) < .12); was = s; }
}
assert.ok(stride(5.6, 1).len > stride(3.5, 1).len * 1.35, 'a sprint takes longer strides');
// the legs put the sole where they are told
for (const [f, x, up, tilt] of [[0, 0, .69, 0], [.3, 0, .6, 0], [-.3, .05, .6, -.2], [.42, 0, .05, 0]]) {
  const l = leg(f, x, up, tilt, {}), a = l.x + tilt, b = a + l.k; assert.ok(l.k <= 0, 'knees bend one way');
  near(THIGH * Math.sin(a) + SHIN * Math.sin(b), f, .03, 'ahead'); near(THIGH * Math.cos(a) + SHIN * Math.cos(b), up, .03, 'up');
}
assert.equal(hipTurn(1.57, false).rev, false); assert.equal(hipTurn(3.1, false).rev, true); assert.ok(Math.abs(hipTurn(3.1, false).turn) < .1);
assert.equal(hipTurn(1.7, true).rev, true); assert.equal(hipTurn(1.7, false).rev, false);
// a blow never goes backwards, is where it should be on contact, and is never faster than it is then
for (const w of Object.values(MOVES)) for (const [, ms, hit] of [...w.chain, w.charge]) {
  const at = ms * hit, start = Math.max(at * .45, at - 170), v = t => strike(t + 1, start, at, .6) - strike(t, start, at, .6); near(strike(at, start, at, .6), .6, 1e-9);
  let top = 0; for (let t = 0; t < ms; t++) { assert.ok(v(t) >= 0); top = Math.max(top, v(t)); } assert.ok(top <= v(at - 1) * 1.05); assert.ok(strike(ms, start, at, .6) > .95);
}
assert.equal(beat(0, 250), 1); assert.ok(beat(125, 250) < .01); assert.ok(beat(400, 250) < 1 && beat(249, 250) > .85);
assert.equal(jolt(0, 60), 0); near(jolt(60, 60), 1, 1e-9); assert.ok(jolt(400, 60) < .03);
console.log('body motion ok');
