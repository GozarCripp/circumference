// Monsters do not queue up: they go round each other and round walls, and leave the hero a way out. Usage: node test/surround.mjs
import assert from 'node:assert/strict';
Math.random = (s => () => (s = s * 16807 % 2147483647) / 2147483647)(77);
const { G } = await import('../mp/src/core/state.js'), turn = await import('../mp/src/game/turn.js'), { mkMon, monAct } = await import('../mp/src/game/monsters.js'), { seatOf } = await import('../mp/src/game/players.js');
const cheb = m => Math.max(Math.abs(m.x - G.P.x), Math.abs(m.y - G.P.y));
/** A room of 21 by 21 with the hero in the middle, `wall(x, y)` solid; runs n turns and gives back the monsters. */
function room(souls, at, wall = () => false, n = 40) {
  turn.newGame(); const N = 21, map = Array.from({ length: N }, (_, y) => Array.from({ length: N }, (_, x) => (!x || !y || x === N - 1 || y === N - 1 || wall(x, y) ? 'pwall' : 'pfloor')));
  G.dg = { k: '9,9', n: 1, d: 0, i: 0, type: 'pyramid', b: 0, dir: 1, tw: {}, floors: [{ map, mons: [], items: new Map(), npcs: [] }] };
  G.P.x = G.P.y = 10; G.P.max = G.P.hp = 1e9; G.npcs = []; G.items = new Map(); G.vis.fill(1); seatOf(G.P).souls = souls;
  G.mons = at.map(([x, y]) => Object.assign(mkMon(x, y, 0, 0), { ai: 'chase', awake: true, seen: true, hp: 1e6, max: 1e6 }));
  let most = 0;
  for (let i = 0; i < n; i++) { G.turn++; for (const m of G.mons) monAct(m); most = Math.max(most, G.mons.filter(m => cheb(m) <= 1).length); }
  return { mons: G.mons, most };
}
const line = [13, 14, 15, 16, 17, 18, 19].map(x => [x, 10]);
for (const souls of [true, false]) {
  const { mons, most } = room(souls, line), by = mons.filter(m => cheb(m) <= 1);
  assert.ok(by.length >= 5, `seven in a row, but only ${by.length} reach the hero (souls ${souls})`);
  assert.ok(by.some(m => m.x === 10), 'nobody went round the side');
  if (souls) assert.equal(most, 5, 'the hero keeps a way out');
}
// a wall with the way round at its far end
assert.ok(room(true, [[14, 10]], (x, y) => x === 12 && y > 3).mons.every(m => cheb(m) <= 1), 'stuck behind a wall');
// a corridor one tile wide: they can only queue, and must not freeze or throw
assert.equal(room(true, line, (x, y) => y !== 10).mons.filter(m => cheb(m) <= 1).length, 1);
// in a boss's hall the rest of the dungeon is not led in from round the corner
{ const wall = (x, y) => x === 12 && y > 3, { mons: [m] } = room(true, [[14, 10]], wall, 0); G.mons.push(Object.assign(mkMon(3, 3, 0, 24), { leash: [1, 1, 11, 19], awake: false }));
  for (let i = 0; i < 40; i++) { G.turn++; monAct(m); } assert.ok(m.x > 12, 'it walked into the hall'); }
console.log('surround ok');
