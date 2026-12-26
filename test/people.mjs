// How people move in 3D: node test/people.mjs
import assert from 'node:assert/strict';
import { pose, rest } from '../mp/src/render3d/monmotion.js';
import { talkPose, greetPose, idlePose, fearPose, paper, TALK } from '../mp/src/render3d/people3d.js';

const P = pose(), at = (f, ...a) => { rest(P).turn = 0; f(P, ...a); return [P.push, P.up, P.sx, P.sy, P.pit, P.rol, P.turn]; }, gap = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));
for (const seed of [0, 1, 2.5, 5]) {
  let moved = 0; const still = at(() => {});
  for (let t = 0; t < TALK * 20; t += 16) { const a = at(talkPose, t, seed); assert.ok(gap(a, at(talkPose, t + 16, seed)) < .06, 'talking jumps at ' + t); moved = Math.max(moved, gap(a, still)); if (t % TALK < 16) assert.ok(gap(a, still) < .13, 'a gesture starts from standing'); }
  assert.ok(moved > .08); for (const t of [0, 1]) assert.ok(gap(at(greetPose, t, seed), still) < .01, 'a greeting starts and ends standing');
  for (let t = 0; t < 2e4; t += 16) assert.ok(gap(at(idlePose, t, seed), at(idlePose, t + 16, seed)) < .01);
}
assert.ok(at(fearPose, 1, 900)[0] > .25 && gap(at(fearPose, 0, 0), at(() => {})) < .01);
// the turn: the same at 15 and at 60 frames a second, never too thin or edge on, and turning right round flips the picture once
const spin = fps => { const r = {}, o = {}, dt = 1000 / fps; let flips = 0, last = 1; for (let i = 0; i < fps * 3; i++) { paper(r, i < fps ? 1 : -1, 0, dt, o); assert.ok(Math.abs(o.flip) >= .06 && Math.abs(o.yaw) <= .7); if (Math.sign(o.flip) !== last) { flips++; last = Math.sign(o.flip); } } assert.equal(flips, 1); return o.yaw; };
assert.ok(Math.abs(spin(60) - spin(15)) < .01);
{ const r = {}, o = {}; let flips = 0, last = 1; for (let i = 0; i < 600; i++) { paper(r, .25 * Math.sin(i / 9), 0, 16, o); if (Math.sign(o.flip) !== last) { flips++; last = -last; } } assert.equal(flips, 0, 'small looks to and fro must not flutter'); }
console.log('people ok');
