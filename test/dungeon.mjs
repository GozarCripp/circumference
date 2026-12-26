// Dungeon floors: node test/dungeon.mjs. Every layout, first to last floor, against the rules the owner set.
import assert from 'node:assert/strict';
let clock = 0;
Object.defineProperty(globalThis, 'performance', { value: { now: () => clock }, configurable: true });
Math.random = (s => () => (s = s * 16807 % 2147483647) / 2147483647)(777);
const { G } = await import('../mp/src/core/state.js');
const turn = await import('../mp/src/game/turn.js');
const D = await import('../mp/src/world/dungeon.js');
const { DTYPE } = await import('../mp/src/data/dungeons.js');
const { TERRAIN } = await import('../mp/src/data/terrain.js');
const { monAct } = await import('../mp/src/game/monsters.js');
const { seatOf } = await import('../mp/src/game/players.js');
turn.newGame();
/** Rooms per floor and tiles per room before this generator (measured the same way). */
const WAS = { up: [5.7, 26], hall: [5.7, 36], caves: [3.4, 133], maze: [5.3, 11], down: [6.3, 26] }, now = {};
const enter = (t, i, n) => { G.dg = { k: 'x', n, d: 120, floors: [], i, type: t.id, b: t.biome, dir: t.dir === 'down' ? -1 : 1, tw: {} }; return G.dg.floors[i] = D.genFloor(i); };
let floors = 0, vents = 0;
const crashed = []; const err = console.error; console.error = (...a) => { crashed.push(a.join(' ')); err(...a); };
for (const t of Object.values(DTYPE)) for (let round = 0; round < 2; round++) for (let i = 0, n = t.floors[1]; i < n; i++) {
  const f = enter(t, i, n), s = f.s, what = `${t.id} floor ${i + 1}/${n}`, at = (x, y) => TERRAIN[f.map[y] && f.map[y][x]], solid = (x, y) => { const d = at(x, y); return !d || d.kind === 'solid' || d.kind === 'none'; };
  floors++;
  for (let k = 0; k < s; k++) assert.ok(solid(k, 0) && solid(k, s - 1) && solid(0, k) && solid(s - 1, k), what + ' has a hole in its outer wall');
  // the way on can be reached, and the key too when it is locked
  const walk = pass => { const seen = new Uint8Array(s * s), q = [f.down]; seen[f.down[1] * s + f.down[0]] = 1; while (q.length) { const [x, y] = q.pop(); for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const k = (y + b) * s + x + a; if (!seen[k] && !solid(x + a, y + b) && pass(f.map[y + b][x + a])) { seen[k] = 1; q.push([x + a, y + b]); } } } return seen; };
  assert.ok(walk(() => true)[f.up[1] * s + f.up[0]], what + ': the stairs do not connect');
  if (f.map.flat().includes('dlock')) assert.ok(f.key && walk(k => k !== 'dlock')[f.key[1] * s + f.key[0]], what + ': no way to the key');
  // light
  const cells = f.map.flat().filter(k => TERRAIN[k].kind !== 'solid').length, torches = f.map.flat().filter(k => k === 'torch').length;
  assert.ok(torches * 60 >= cells, `${what}: ${torches} torches for ${cells} tiles`);
  if (f.map.flat().includes('vent')) vents++;
  // the arena
  if (i === n - 1) {
    const boss = f.mons.find(m => m.leash), [x0, y0, x1, y1] = boss.leash;
    assert.ok(x1 - x0 >= 12 && y1 - y0 >= 12 && !D.outside(boss, boss.x, boss.y) && !D.outside(boss, ...f.up), what + ': arena');
    let doors = 0;
    for (let y = y0 - 1; y <= y1 + 1; y++) for (let x = x0 - 1; x <= x1 + 1; x++) { const edge = D.outside(boss, x, y); if (edge) { assert.notEqual(f.map[y][x], 'dlock', what + ': a locked arena'); if (!solid(x, y)) doors++; } else assert.ok(!f.mons.some(m => m !== boss && m.x === x && m.y === y), what + ': the boss has company'); }
    assert.ok(doors, what + ': the arena has no door');
    let inside = 0; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { if (!solid(x, y)) inside++; assert.notEqual(f.map[y][x], 'deep', what + ': swimming in the arena'); } assert.ok(inside >= 13 * 13 - 6, what + ': a cluttered arena');
  }
  const { room } = D.rooms(s, solid), o = now[t.layout] = now[t.layout] || { n: 0, rooms: 0, area: 0 }, q = [];
  o.n++; for (let k = 0; k < s * s; k++) if (room[k] === 1) { o.rooms++; room[k] = 2; q.push(k); while (q.length) { const z = q.pop(); o.area++; for (const e of [1, -1, s, -s]) if (room[z + e] === 1) { room[z + e] = 2; q.push(z + e); } } }
}
assert.ok(floors > 300 && !crashed.length); assert.ok(vents > floors * .5, 'vents on ' + vents + ' of ' + floors);
for (const [k, o] of Object.entries(now)) assert.ok(o.rooms / o.n < WAS[k][0] && o.area / o.rooms > WAS[k][1], `${k}: ${(o.rooms / o.n).toFixed(1)} rooms of ${(o.area / o.rooms).toFixed(0)}`);

// ---- the boss keeps to its hall ----
{
  const t = DTYPE.pyramid, f = enter(t, 0, 1), m = f.mons.find(q => q.leash), P = G.P, [x0, y0, x1, y1] = m.leash;
  G.mons = [m]; G.items = f.items; G.seen = f.seen; G.seenW = f.s; G.vis = new Uint8Array(f.s * f.s).fill(1); m.awake = true; P.x = f.down[0]; P.y = f.down[1]; P.hp = P.max = 1e6; seatOf(P).dg = G.dg;
  assert.ok(D.outside(m, P.x, P.y));
  for (let k = 0; k < 400; k++) { G.turn++; m.awake = true; m.ai = k % 40 < 20 ? 'chase' : 'flit'; monAct(m); assert.equal(D.outside(m, m.x, m.y), 0, 'the boss left its hall'); }
}
// ---- vents: four ticks of warning, one of fire, and a roll goes through ----
{
  for (let k = 0; k < 36; k++) if (D.ventHeat(k) === 2) for (let b = 1; b <= 4; b++) assert.ok(D.ventHeat(k + 12 - b) > 0 && D.ventHeat(k + 12 - b) <= 1);
  const P = G.P, t = seatOf(P), f = G.dg.floors[0]; G.mons = []; P.arm = {}; P.max = 200; f.map[P.y][P.x] = 'vent'; t.souls = true; t.dg = G.dg; t.fi = 0;
  const { emit } = await import('../mp/src/core/bus.js'), burns = roll => { let n = 0; for (let k = 0; k < 24; k++) { G.turn++; P.hp = 200; t.iUntil = roll ? clock + 1e3 : 0; emit('turn', { turn: G.turn }); if (P.hp < 200) { n++; assert.equal(P.hp, 170); assert.equal(D.ventHeat(), 2); } } return n; };
  assert.equal(burns(false), 2); assert.equal(burns(true), 0); t.souls = false; assert.equal(burns(false), 0);
}
console.log('dungeon ok', floors, 'floors,', Object.entries(now).map(([k, o]) => `${k} ${(o.rooms / o.n).toFixed(1)} x ${(o.area / o.rooms).toFixed(0)}`).join(', '));
process.exit(0);
