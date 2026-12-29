// Random monsters: 30% more are really met than before, nowhere fills up, bosses are not multiplied. Usage: node test/mobs.mjs
import assert from 'node:assert';
import { G, resetState } from '../mp/src/core/state.js';
import { initWorld } from '../mp/src/world/world.js';
import { spawnAround } from '../mp/src/game/monsters.js';
import { DTYPE } from '../mp/src/data/dungeons.js';
import { genFloor } from '../mp/src/world/dungeon.js';
Math.random = (s => () => (s = s * 16807 % 2147483647) / 2147483647)(12345);
const check = (what, before, now) => {
  console.log(`${what}: ${before} -> ${now.toFixed(2)} (x${(now / before).toFixed(2)})`);
  assert(Math.abs(now / before - 1.3) < .1, what);
};
// [tiles from home, monsters per 16x16 chunk measured before the change]
for (const [at, before] of [[0, .32], [130, .77], [300, 1.70]]) {
  let n = 0, chunks = 0;
  for (let i = 0; i < 200; i++) {
    resetState(i * 7919 + 13); initWorld(); G.P.x = G.P.y = Math.round(at / Math.SQRT2);
    spawnAround(); G.mons = G.mons.filter(m => !m.crest && !m.fly);      // those on the rock come on top
    const by = {}; for (const m of G.mons) { const k = (m.x >> 4) + ',' + (m.y >> 4); by[k] = (by[k] || 0) + 1; }
    assert(!by['0,0'], 'a monster in the starting area'); assert(Math.max(0, ...Object.values(by)) <= 4, 'crowded chunk');
    n += G.mons.length; chunks += at ? 25 : 24;
  }
  check(at + ' tiles out, per chunk', before, n / chunks);
}
for (const [type, before] of [['pyramid', 10], [Object.keys(DTYPE).find(k => DTYPE[k].twist === 'swarm'), 10]]) {
  let n = 0;
  const floor = i => { G.dg = { type, k: '0,0', b: 0, n: 5, d: 0, i, floors: [], tw: {} }; return genFloor(i).mons; };
  for (let k = 0; k < 200; k++) {
    resetState(k); initWorld(); n += floor(0).length;
    assert.equal(floor(4).filter(m => m.boss).length, 1, 'one boss on the last floor');
  }
  check(type + ' ground floor', before, n / 200);
}
// in 3D nobody is invisible: a sneak in sight is shown as far as you can see; in 2.5D it still hides until it is close
{
  const { shown, mkMon } = await import('../mp/src/game/monsters.js'), { seatOf } = await import('../mp/src/game/players.js');
  G.dg = null; const m = mkMon(G.P.x + 5, G.P.y, 5, 0); m.ai = 'sneak'; m.seen = false; G.vis.fill(1);
  seatOf(G.P).souls = false; assert.ok(!shown(m)); seatOf(G.P).souls = true; assert.ok(shown(m)); seatOf(G.P).souls = false;
}
console.log('mobs ok');
