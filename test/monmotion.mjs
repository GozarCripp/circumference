// How monsters move in 3D: node test/monmotion.mjs
import assert from 'node:assert/strict';
import { glide, share, gaitOf, GAITS, pose, rest, windPose, stagPose, fallPose, noticePose, FALL, LEAP } from '../mp/src/render3d/monmotion.js';
import { G } from '../mp/src/core/state.js';
import * as turn from '../mp/src/game/turn.js';
import { setTerrain } from '../mp/src/world/world.js';
import { mkMon, leapTo } from '../mp/src/game/monsters.js';
import { PATTERNS } from '../mp/src/game/souls.js';
import { seatOf } from '../mp/src/game/players.js';

// the glide: the same path at 15 and at 60 frames a second, never a jump, no overshoot, and settled in time for a blow
const run = fps => { const r = { x: 0, y: 0, vx: 0, vy: 0 }, dt = 1000 / fps, at = []; let worst = 0; for (let i = 1; i <= fps * 2; i++) { const t = i * dt, was = r.x; glide(r, Math.min(4, Math.ceil(t / 250 - 1e-9)), 0, 250, dt); worst = Math.max(worst, (r.x - was) / dt * 1000); if (i % (fps / 5) === 0) at.push(r.x); } return { at, worst }; };
const a = run(60), b = run(20); a.at.forEach((x, i) => assert.ok(Math.abs(x - b.at[i]) < .15, 'frame rate changes the path'));
assert.ok(a.worst < 6 && a.at.every((x, i) => x <= 4.001 && (!i || x >= a.at[i - 1])) && a.at.at(-1) > 3.99, 'smooth, forward only, and it gets there');

// steering for a moving target it still arrives exactly on time, at any frame rate
for (const dt of [16, 66, 200]) { let x = 0, t = 0; const goal = () => (t < 200 ? 2 : 3); while (t < LEAP) { t += dt; x += (goal() - x) * share(dt, LEAP - t); } assert.equal(x, 3); }

// a blow is at full stretch as it lands, and not before the last moment; every pose begins and ends standing
const P = pose(), size = p => Math.abs(p.push) + Math.abs(p.up) + Math.abs(p.pit) + Math.abs(p.rol) + Math.abs(p.sx - 1) + Math.abs(p.sy - 1);
for (const [ticks, big, leap] of [[2, false, false], [4, true, false], [4, true, true]]) {
  windPose(rest(P), ticks * 250, ticks, big, leap, 0); assert.ok(P.push < -.45 && Math.abs(P.up) < 1e-6);
  windPose(rest(P), ticks * 250 - LEAP, ticks, big, leap, 0); assert.ok(P.push > .15 && P.sy < .9);
}
for (const f of [p => windPose(p, 0, 4, true, true, 0), p => stagPose(p, 0, 1750), p => stagPose(p, 1750, 1750), p => noticePose(p, 0, false), p => noticePose(p, 1, false), p => noticePose(p, 1, true), p => fallPose(p, 0)]) { f(rest(P)); assert.ok(size(P) < .02, 'starts or ends with a jump: ' + f); }
assert.equal(fallPose(rest(P), FALL.ms), 1); assert.equal(fallPose(rest(P), FALL.thud), 0);
assert.equal(gaitOf('shark', 'swim'), GAITS.swim); assert.equal(gaitOf('bug', 'flit'), GAITS.buzz); assert.equal(gaitOf('nonsense', 'chase'), GAITS.walk);

// the leap that is drawn is the leap that lands: ask where it would come down, let the blow land, and compare
let clock = 0; Object.defineProperty(globalThis, 'performance', { value: { now: () => clock }, configurable: true });
turn.newGame(); G.npcs.length = 0; const H = G.P; H.hp = H.max = 1e6; seatOf(H).souls = true;
for (let y = -9; y <= 9; y++) for (let x = -9; x <= 9; x++) setTerrain(H.x + x, H.y + y, x === 2 && y > 0 ? 'wall' : 'grass');
let leaps = 0; const pi = PATTERNS.chase.findIndex(m => m.reach > 1), bi = PATTERNS.boss.findIndex(m => m.reach > 1);
for (const boss of [0, 1]) for (const [dx, dy] of [[2, 0], [-2, 1], [3, 0], [3, 3], [-3, -2], [0, 3], [1, 1], [-2, -2]]) for (const root of [0, 5]) {
  const m = Object.assign(mkMon(H.x + dx, H.y + dy, 5, 0), { ai: boss ? 'boss' : 'chase', boss: !!boss, awake: true, hp: 1e6, max: 1e6, pi: boss ? bi : pi, wu: 1, wt: -1, root }); G.mons.splice(0, 1e9, m);
  const was = [m.x, m.y], to = leapTo(m, H.x, H.y); clock += 1e4; turn.worldTick(); assert.deepEqual([m.x, m.y], to); if (root) assert.deepEqual(to, was); else if (to + '' !== was + '') leaps++;
}
assert.ok(leaps > 8, 'they do leap: ' + leaps);
console.log('motion: ok');
