// What other players are told of a hero's body, and the walk through a doorway: node test/pose.mjs
import assert from 'node:assert/strict';
const { mark, deed, readDeed, readHit, packPose, cleanPose, POTS, CAST } = await import('../mp/src/game/pose.js');
const { G } = await import('../mp/src/core/state.js'), turn = await import('../mp/src/game/turn.js'), players = await import('../mp/src/game/players.js');
const { inDoor, onStairs, OUT, PACE } = await import('../mp/src/render3d/passage.js');
const P = G.P = { x: 5, y: 5, wep: {} }, t = players.seatOf(P), said = () => readDeed(t.pose.d);
mark('hurt', { by: { x: 6, y: 5 }, dmg: 3 }); const h = t.pose.h; assert.ok(Math.abs(Math.sin(readHit(h)) + 1) < .01, 'a blow from the east'); assert.ok(h);
mark('hurt', { by: { x: 6, y: 5 }, dmg: 3 }); assert.ok(t.pose.h !== h && readHit(t.pose.h) === readHit(h), 'the same blow again counts again');
const h2 = t.pose.h; mark('hurt', { by: { name: 'poison' }, dmg: 1 }); assert.equal(t.pose.h, h2, 'poison comes from nowhere');
for (const pot of POTS) { mark('potion', { pot, by: 'drink' }); assert.deepEqual(said(), { k: 'drink', arg: POTS.indexOf(pot) }); }
mark('potion', { pot: 'poison', by: 'throw', to: { x: 5, y: 9 } }); assert.equal(said().k, 'throw'); assert.ok(Math.abs(Math.cos(t.pose.a) + 1) < 1e-9, 'facing the one it is for');
const { SPELLS } = await import('../mp/src/game/spells.js'), { CASTS } = await import('../mp/src/render3d/blows.js');
for (const id in SPELLS) if (id !== 'feign') { mark('spell', { id }); assert.equal(CAST[said().arg], id, 'friends see which spell'); assert.ok(CASTS[id], id); }
mark('spell', { id: 'bolt', to: { x: 9, y: 5 } }); assert.ok(Math.abs(Math.sin(t.pose.a) + 1) < 1e-9, 'facing the one it is cast at');
const d = t.pose.d; mark('spell', { id: 'feign' }); mark('camp', null); mark('potion', { pot: 'heal', by: 'appraise' }); assert.equal(t.pose.d, d);
for (let i = 0, was = -1; i < 600; i++) { deed(t, 'work', 1); assert.ok(t.pose.d !== was && t.pose.d < 65536 && said().k === 'work' && said().arg === 1); was = t.pose.d; }
assert.equal(packPose(t).q, undefined); t.auto = { kind: 'rest' }; assert.equal(packPose(t).q, 1); assert.equal(t.pose.q, undefined); t.auto = null;
// a backstep keeps the facing, a roll turns; a held blow is announced; nonsense is not
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }; turn.newGame(); const me = players.seatOf(G.P), near = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) < 1e-9;
turn.roll(200, 1, true); assert.equal(readDeed(me.pose.d).k, 'back'); assert.equal(me.pose.r, 1); assert.ok(near(me.pose.a, 1 + Math.PI));
turn.charge(.5, 2); assert.deepEqual(readDeed(me.pose.d), { k: 'charge', arg: 2 }); const c = me.pose.d; turn.charge(.5, 11); turn.charge(.5, 'x'); assert.equal(me.pose.d, c);
assert.equal(turn.strike(null, .5, 10), false); assert.equal(me.pose.s, 1, 'a blow at the air is seen too');
// from another device: old versions send less, bad ones send anything
assert.equal(cleanPose(undefined), undefined); assert.equal(cleanPose('x'), undefined);
assert.deepEqual(cleanPose({ a: 1, r: 2, s: 3 }), { a: 1, r: 2, s: 3, m: 0, d: 0, h: 0, q: 0 });
assert.deepEqual(cleanPose({ a: null, r: {}, s: '9', m: 99, d: 1e300, h: NaN, q: 'yes', __proto__: { d: 5 } }), { a: 0, r: 0, s: 0, m: 0, d: 0, h: 0, q: 1 });
for (const v of [-1, 255, 2 ** 31, .5]) { assert.ok(readDeed(cleanPose({ d: v }).d).k !== undefined); assert.ok(Number.isFinite(readHit(cleanPose({ h: v }).h))); }
// out of a doorway: at a walk, never backwards, and it ends on the spot
for (let ms = 0; ms < OUT + 50; ms += 16) { const v = (inDoor(ms) - inDoor(ms + 16)) / .016; assert.ok(v >= 0 && v <= PACE + .01); }
assert.equal(inDoor(OUT), 0); assert.ok(inDoor(0) > .5 && inDoor(0) < 1.1); assert.equal(onStairs(.5, true), 0); assert.ok(onStairs(.9, true) > 0 && onStairs(.9, false) < 0);
console.log('pose ok');
