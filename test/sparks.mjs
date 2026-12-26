// Spells as particles in the 3D world: node test/sparks.mjs. Every effect must reach the pool, burn out, and hand its light back.
import assert from 'node:assert/strict';
const load = f => import('../mp/src/' + f);
const { G } = await load('core/state.js'), { emit } = await load('core/bus.js'), fx = await load('render/fx.js'), turn = await load('game/turn.js'), { mkMon } = await load('game/monsters.js');
const S = await load('render3d/sparks3d.js'), L = await load('render3d/lights3d.js');
const lights = []; let now = 0; L.initLights({ add: l => lights.push(l) }, () => true); S.initSparks({ add() {} }, (x = G.P.x, y = G.P.y) => [x, y, .5, 0]);
turn.newGame(); fx.initFx(); fx.setFx3d(S.spells);
const run = ms => { for (const end = now + ms; now < end;) { now += 16; S.updateSparks(16, 0, 0); L.updateLights(G.P.x, G.P.y, now); fx.updateFx(16); } };
const from = { x: G.P.x, y: G.P.y }, to = { x: from.x + 4, y: from.y }, mon = Object.assign(mkMon(to.x, to.y, 5, 0), { burn: 0 }), lit = () => lights.filter(l => l.intensity > .5);
/** Fires one event; returns how many particles it made. */
function shot(ev, e, light) {
  emit(ev, e); const { n, cap, stride, data } = S.sparkStats();
  assert.ok(n > 0 && n < cap, `${ev} ${e.id || e.kind || ''}: ${n} particles`);
  assert.ok(data.subarray(0, n * stride).every(Number.isFinite), ev + ': every number is a number');
  for (let i = 0; i < n; i++) assert.ok(data[i * stride + 12] > 0, ev + ': a life');
  run(64); if (light) { assert.ok(lit().length, `${ev} ${e.id || ''} lights the ground`); assert.ok(lit().length <= 2); }
  run(5000); assert.equal(S.sparkStats().n, 0, ev + ' burns out'); assert.equal(lit().length, 0, ev + ' lets go of its light'); return n;
}
for (const id of ['bolt', 'mez', 'gate']) shot('spell', { id, from, to }, true);
for (const id of ['root', 'paper', 'sow', 'feign']) shot('spell', { id, from, to });
for (const kind of ['burn', 'bleed', 'stun', 'poison', 'paper']) shot('status', { mon, kind });
shot('potion', { pot: 'poison', by: 'throw', from, to }, true); shot('potion', { pot: 'heal', by: 'drink' });
shot('heal', { amount: 5, kind: 'spell' }, true); shot('levelup', { lvl: 2 }, true); shot('teleport', { from, to }, true); shot('kill', { mon }); shot('hit', { mon, x: to.x, y: to.y, dmg: 3, kind: 'melee' });
shot('chest', { gold: 5 }); shot('terrain', { x: to.x, y: to.y, from: 'tree', to: 'stump' }); shot('pickup', { item: { kind: 'gold' } });
const big = shot('nuke', { ...from, r: 10 }, true);
// more than fits: the oldest go, nothing breaks
for (let i = 0; i < 12; i++) emit('nuke', { ...from, r: 10 }); assert.equal(S.sparkStats().n, S.sparkStats().cap); run(5000); assert.equal(S.sparkStats().n, 0);
// a flash borrows a torch's light and gives it back
L.clearEmitters(); for (let i = 0; i < 4; i++) L.emit(from.x + i * 3, from.y, 1, 'torch'); run(1500); const was = lights.map(l => l.position.x); assert.equal(lit().length, 4);
for (let i = 0; i < 5; i++) L.flash({ x: from.x - 5, y: from.y, z: 1, col: 0xffffff, power: 50, reach: 8, ms: 400 }); run(32);
assert.equal(lights.filter(l => l.position.x === from.x - 5).length, 2, 'two at most'); run(2000); assert.deepEqual(lights.map(l => l.position.x), was);
fx.setFx3d(null); emit('levelup', { lvl: 3 }); assert.equal(S.sparkStats().n, 0, '2.5D keeps its own'); assert.ok(fx.fxActive());
console.log('sparks ok, the big explosion is ' + big + ' particles');
