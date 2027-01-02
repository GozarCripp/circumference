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
const { calcVis, isVis, los } = await import('../mp/src/world/world.js');
const { monAct } = await import('../mp/src/game/monsters.js');
const { seatOf } = await import('../mp/src/game/players.js');
turn.newGame();
const now = {};
const enter = (t, i, n) => { G.dg = { k: 'x', n, d: 120, floors: [], i, type: t.id, b: t.biome, dir: t.dir === 'down' ? -1 : 1, tw: {} }; return G.dg.floors[i] = D.genFloor(i); };
let floors = 0, vents = 0;
const crashed = []; const err = console.error; console.error = (...a) => { crashed.push(a.join(' ')); err(...a); };
for (const t of Object.values(DTYPE)) for (let round = 0; round < 2; round++) for (let i = 0, n = t.floors[1]; i < n; i++) {
  const f = enter(t, i, n), s = f.s, what = `${t.id} floor ${i + 1}/${n}`, at = (x, y) => TERRAIN[f.map[y] && f.map[y][x]], solid = (x, y) => { const d = at(x, y); return !d || d.kind === 'solid' || d.kind === 'none'; };
  floors++;
  for (let k = 0; k < s; k++) assert.ok(solid(k, 0) && solid(k, s - 1) && solid(0, k) && solid(s - 1, k), what + ' has a hole in its outer wall');
  // the way on can be reached
  const walk = pass => { const seen = new Uint8Array(s * s), q = [f.down]; seen[f.down[1] * s + f.down[0]] = 1; while (q.length) { const [x, y] = q.pop(); for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const k = (y + b) * s + x + a; if (!seen[k] && !solid(x + a, y + b) && pass(f.map[y + b][x + a])) { seen[k] = 1; q.push([x + a, y + b]); } } } return seen; };
  assert.ok(walk(() => true)[f.up[1] * s + f.up[0]], what + ': the stairs do not connect');
  for (let y = 1; y < s - 1; y++) for (let x = 1; x < s - 1; x++) if (solid(x, y)) assert.ok([-1, 0, 1].some(b => [-1, 0, 1].some(a => (a || b) && solid(x + a, y + b))), `${what}: a pillar at ${x},${y}`);
  // light
  const cells = f.map.flat().filter(k => TERRAIN[k].kind !== 'solid').length, torches = f.map.flat().filter(k => k === 'torch').length;
  assert.ok(torches * 60 >= cells, `${what}: ${torches} torches for ${cells} tiles`);
  if (f.map.flat().includes('vent')) vents++;
  // the arena
  if (i === n - 1) {
    const boss = f.mons.find(m => m.leash), [x0, y0, x1, y1] = boss.leash;
    assert.ok(x1 - x0 >= 20 && y1 - y0 >= 20 && !D.outside(boss, boss.x, boss.y) && !D.outside(boss, ...f.up), what + ': arena');
    let doors = 0;
    for (let y = y0 - 1; y <= y1 + 1; y++) for (let x = x0 - 1; x <= x1 + 1; x++) { const edge = D.outside(boss, x, y); if (edge) { if (!solid(x, y)) doors++; } else assert.ok(!f.mons.some(m => m !== boss && m.x === x && m.y === y), what + ': the boss has company'); }
    assert.ok(doors, what + ': the arena has no door');
    let inside = 0; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { if (!solid(x, y)) inside++; assert.notEqual(f.map[y][x], 'deep', what + ': swimming in the arena'); } assert.ok(inside >= 21 * 21 - (t.twist === 'locked' ? 8 : 0), what + ': something stands in the arena');
    // from every side of the hall and from its door, the boss is in sight wherever it is
    G.mons = f.mons; G.items = f.items; G.seen = f.seen; G.seenW = s; G.vis = new Uint8Array(s * s);
    for (const [x, y] of [[x0, y0], [x1, y1], [x0, y1], [x0 + 10, y0], [x1, y0 + 10]]) { G.P.x = x; G.P.y = y; calcVis(); for (const [a, b] of [[x0, y0], [x1, y0], [x1, y1], [boss.x, boss.y]]) assert.ok(isVis(a, b), what + ': the boss can hide'); }
    G.P.x = f.down[0]; G.P.y = f.down[1]; calcVis(); assert.ok(!isVis(boss.x, boss.y) || !D.outside(boss, G.P.x, G.P.y) || los(G.P.x, G.P.y, boss.x, boss.y), what + ': seen through a wall');
  }
  // rooms with short halls between them: nothing narrower than two tiles, no hall longer than three, no small rooms
  const open = (x, y) => !solid(x, y), room = D.rooms(s, solid), sizes = [], seen = new Uint8Array(s * s), beside = walk(() => true);
  const flood = (k, ok) => { const out = [k], q = [k]; seen[k] = 1; while (q.length) { const z = q.pop(); for (const e of [1, -1, s, -s]) if (!seen[z + e] && ok(z + e)) { seen[z + e] = 1; q.push(z + e); out.push(z + e); } } return out; };
  for (let k = 0; k < s * s; k++) {
    const x = k % s, y = k / s | 0; if (!open(x, y)) continue;
    assert.ok(beside[k], `${what}: cut off at ${x},${y}`);
    assert.ok([[0, 0], [-1, 0], [0, -1], [-1, -1]].some(([a, b]) => open(x + a, y + b) && open(x + a + 1, y + b) && open(x + a, y + b + 1) && open(x + a + 1, y + b + 1)), `${what}: a squeeze at ${x},${y}`);
    if (!room[k]) assert.ok(!['deep', 'trap'].includes(f.map[y][x]), `${what}: ${f.map[y][x]} in a hall`);
    if (seen[k]) continue;
    if (room[k]) sizes.push(flood(k, z => room[z]).length);
    else { const run = flood(k, z => !room[z] && open(z % s, z / s | 0)), span = g => Math.max(...run.map(g)) - Math.min(...run.map(g)); assert.ok(span(z => z % s) < 3 && span(z => z / s | 0) < 3, `${what}: a corridor at ${x},${y}`); }
  }
  assert.ok(sizes.length >= 3 && sizes.length <= 8 && Math.min(...sizes) >= 40, `${what}: rooms of ${sizes}`);
  const o = now[t.layout] = now[t.layout] || { n: 0, rooms: 0, area: 0, kinds: new Set() };
  o.n++; o.rooms += sizes.length; for (const a of sizes) { o.area += a; o.kinds.add(a); }
  if (process.argv[2] === t.layout && !round) console.log(what + '\n' + f.map.map((r, y) => r.map((k, x) => (solid(x, y) ? '#' : k === f.map[f.up[1]][f.up[0]] && x === f.up[0] && y === f.up[1] ? 'X' : x === f.down[0] && y === f.down[1] ? '<' : k === 'torch' ? '!' : k === 'vent' ? '%' : f.mons.some(m => m.x === x && m.y === y) ? 'm' : room[y * s + x] ? '.' : ',')).join('')).join('\n'));
}
assert.ok(floors > 300 && !crashed.length); assert.ok(vents > floors * .5, 'vents on ' + vents + ' of ' + floors);
for (const [k, o] of Object.entries(now)) assert.ok(o.kinds.size > 12, k + ': the rooms are all alike');

// ---- the boss keeps to its hall ----
{
  const t = DTYPE.pyramid, f = enter(t, 0, 1), m = f.mons.find(q => q.leash), P = G.P, [x0, y0, x1, y1] = m.leash;
  G.mons = [m]; G.items = f.items; G.seen = f.seen; G.seenW = f.s; G.vis = new Uint8Array(f.s * f.s).fill(1); m.awake = true; P.x = f.down[0]; P.y = f.down[1]; P.hp = P.max = 1e6; seatOf(P).dg = G.dg;
  assert.ok(D.outside(m, P.x, P.y));
  for (let k = 0; k < 400; k++) { G.turn++; m.awake = true; m.ai = k % 40 < 20 ? 'chase' : 'flit'; monAct(m); assert.equal(D.outside(m, m.x, m.y), 0, 'the boss left its hall'); }
}
// ---- the way out: opens when the boss is gone, whoever or whatever did it, on new floors and old ones ----
{
  const { emit } = await import('../mp/src/core/bus.js'), save = await import('../mp/src/game/save.js'), P = G.P, portals = f => f.map.flatMap((r, y) => r.flatMap((k, x) => (k === 'portal' ? [[x, y]] : [])));
  const visit = Q => { P.ow = { x: 5, y: 5, mons: [], items: new Map(), npcs: [], seen: new Uint8Array(0) }; P.hp = P.max = 1e6; G.over = false; G.dg = Q; D.gotoFloor(Q.n - 1, 'down'); return Q.floors[Q.n - 1]; };
  const turn1 = () => { G.turn++; emit('turn', { turn: G.turn }); };
  for (const t of Object.values(DTYPE)) {
    const Q = { k: 'x', n: 2, d: 120, floors: [], i: 0, type: t.id, b: t.biome, dir: t.dir === 'down' ? -1 : 1, tw: {} }, f = visit(Q), boss = G.mons.find(m => m.leash);
    turn1(); assert.equal(portals(f).length, 0, t.id + ': a way out past a living boss');
    G.mons.splice(G.mons.indexOf(boss), 1); const lines = G.log.length; turn1(); turn1();
    const at = portals(f); assert.equal(at.length, 1, t.id + ': portals'); assert.ok(!D.outside(boss, ...at[0]) && Math.max(Math.abs(at[0][0] - f.up[0]), Math.abs(at[0][1] - f.up[1])) <= 3);
    if (t.twist === null) assert.equal(G.log.filter(l => /way out/.test(l.msg)).length, 1); G.log.length = 0;
    [P.x, P.y] = at[0]; D.dungeonStep(1, 0);
    assert.equal(G.dg, null, t.id); assert.deepEqual([P.x, P.y], [5, 5]); assert.ok(!f.looted && !Q.cl); assert.equal(portals(f).length, 1);
  }
  // floors saved by the first version: a narrow maze, walls as characters, the boss already dead
  const old = ['#########', '#>#.....#', '#.#.###.#', '#.#.#C#.#', '#.#.#.#.#', '#.#.#.#.#', '#...#...#', '#########', '#########'];
  const Q = save.unpackDungeon({ k: 'old', n: 1, d: 50, i: 0, floors: [{ s: 9, map: old, down: [1, 1], up: [5, 3], mons: [], items: [], seen: [0, 81] }] }), f = visit(Q);
  assert.equal(f.map[3][5], 'chest'); turn1(); assert.deepEqual(portals(f), [[5, 5]], 'walking distance, not through a wall');
  const again = save.unpackDungeon(JSON.parse(JSON.stringify(save.packDungeon(Q)))); visit(again); turn1(); assert.equal(portals(again.floors[0]).length, 1, 'one is enough');
  D.gotoFloor(-1); enter(DTYPE.pyramid, 0, 1); G.dg.floors[0].mons = []; D.gotoFloor(0, 'down'); seatOf(P).dg = G.dg; G.over = false;
}
// ---- vents: four ticks of warning, one of fire, and a roll goes through ----
{
  for (let k = 0; k < 36; k++) if (D.ventHeat(k) === 2) for (let b = 1; b <= 4; b++) assert.ok(D.ventHeat(k + 12 - b) > 0 && D.ventHeat(k + 12 - b) <= 1);
  const P = G.P, t = seatOf(P), f = G.dg.floors[0]; G.mons = []; P.arm = {}; P.max = 200; f.map[P.y][P.x] = 'vent'; t.souls = true; t.dg = G.dg; t.fi = 0;
  const { emit } = await import('../mp/src/core/bus.js'), burns = roll => { let n = 0; for (let k = 0; k < 24; k++) { G.turn++; P.hp = 200; t.iUntil = roll ? clock + 1e3 : 0; emit('turn', { turn: G.turn }); if (P.hp < 200) { n++; assert.equal(P.hp, 170); assert.equal(D.ventHeat(), 2); } } return n; };
  assert.equal(burns(false), 2); assert.equal(burns(true), 0); t.souls = false; assert.equal(burns(false), 0);
}
// ---- ice: in 3D one step is one tile (the view does the gliding); in 2.5D it still carries you ----
{
  const P = G.P, t = seatOf(P), f = enter(DTYPE['cold-plunge-spa'], 0, 2), y = f.map.findIndex(r => /(ice,){8}/.test(r.join() + ',')), x = f.map[y].findIndex((k, i) => f.map[y].slice(i, i + 8).every(q => q === 'ice'));
  const go = souls => { G.mons = []; G.items = new Map(); G.over = false; t.souls = souls; t.tok = 6; P.x = x; P.y = y; assert.ok(turn.walk(x + 1, y, 0)); return P.x - x; };
  assert.equal(go(true), 1); assert.ok(go(false) >= 7); t.souls = false;
}
// a save from when there were locked doors, keys and pillars opens with plain floor in their place
const { packDungeon, unpackDungeon } = await import('../mp/src/game/save.js');
{ const t = DTYPE['jaguar-temple'], f = enter(t, 0, 3), [x, y] = f.up; f.map[y][x - 1 || 1] = 'dlock'; f.map[y - 1 || 1][x] = 'dkey'; f.keyed = 1; const wide = f.map.flatMap((r, j) => r.map((k, i) => [i, j])).find(([i, j]) => [-1, 0, 1].every(b => [-1, 0, 1].every(a => f.map[j + b] && f.map[j + b][i + a] === t.floor))); f.map[wide[1]][wide[0]] = 'jwall'; const g = unpackDungeon(JSON.parse(JSON.stringify(packDungeon(G.dg)))).floors[0]; assert.equal(g.map[y][x - 1 || 1], t.floor); assert.equal(g.map[wide[1]][wide[0]], t.floor, 'the pillars are gone'); assert.equal(g.map[y - 1 || 1][x], t.floor); assert.ok(g.map.flat().every(k => TERRAIN[k])); }
console.log('dungeon ok', floors, 'floors,', Object.entries(now).map(([k, o]) => `${k} ${(o.rooms / o.n).toFixed(1)} x ${(o.area / o.rooms).toFixed(0)}`).join(', '));
process.exit(0);
