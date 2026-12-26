// The planet: hell, ridges, nobody sealed in, and old saves moving to a planet of another size. Usage: node test/world.mjs
import assert from 'node:assert';
const store = new Map();
globalThis.localStorage = { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
const { G, resetState } = await import('../mp/src/core/state.js');
const { WS, SAVE_KEY, OLD_SAVE_KEY, BIOMES, BIOME_KEYS, ZONE } = await import('../mp/src/core/config.js');
const { mod } = await import('../mp/src/core/util.js');
const W = await import('../mp/src/world/world.js');
const save = await import('../mp/src/game/save.js');
const { mkMon } = await import('../mp/src/game/monsters.js');
const { ZONE_ADJ, ZONE_NOUN } = await import('../mp/src/data/flavor.js');
const { BIOME_GROUND, DOOR_KEYS, TERRAIN } = await import('../mp/src/data/terrain.js');
const plant = seed => { resetState(seed); W.initWorld(); };
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

for (const n of [32, 48, 64, 16]) assert.equal(WS % n, 0);
for (const k of BIOME_KEYS) assert(ZONE_ADJ[k].length === 10 && ZONE_NOUN[k].length === 10, k);
assert(BIOME_KEYS.length === BIOMES.length && BIOME_GROUND.length === BIOMES.length && DOOR_KEYS.length === BIOMES.length);
for (const k of [...BIOME_GROUND, ...DOOR_KEYS, 'hwall', 'hfloor', 'torch', 'vent']) assert(TERRAIN[k], k);

// hell: about a sixth of the planet, never near home
let share = 0;
for (let s = 1; s <= 20; s++) {
  plant(s * 101);
  let hell = 0, n = 0;
  for (let y = 0; y < WS; y += 4) for (let x = 0; x < WS; x += 4) { n++; if (W.biome(x, y) === 5) { hell++; assert(W.tdist(x, y) > 140, 'hell near home'); } }
  assert(hell / n > .06 && hell / n < .3, 'hell share ' + hell / n); share += hell / n / 20;
}
assert(share > .13 && share < .2, 'mean hell share ' + share);

// every dungeon door can be reached (climbing allowed, lava not), and no ridge stands on one
for (const seed of [101, 7, 4242]) {
  plant(seed);
  const open = new Uint8Array(WS * WS); let crag = 0;
  for (let y = 0; y < WS; y++) for (let x = 0; x < WS; x++) { const t = W.terr(x, y); open[y * WS + x] = (!t.blocks || t.climb) && !t.hot ? 1 : 0; if (t.key === 'crag') { crag++; assert(W.tdist(x, y) >= 40); } }
  assert(crag > WS * WS * .01, 'ridges exist');
  const todo = [0]; open[0] = 2;
  while (todo.length) { const i = todo.pop(), x = i % WS, y = (i - x) / WS; for (const [a, b] of DIRS) { const j = mod(y + b, WS) * WS + mod(x + a, WS); if (open[j] === 1) { open[j] = 2; todo.push(j); } } }
  let doors = 0;
  for (let cy = 0; cy < WS / W.SITE; cy++) for (let cx = 0; cx < WS / W.SITE; cx++) { const p = W.siteInfo(cx, cy); if (p) { doors++; assert.equal(open[p.dy * WS + p.dx], 2, `door ${p.dx},${p.dy} seed ${seed}`); } }
  assert(doors > 200);
}

// nobody starts sealed in: every life can walk 90 tiles without climbing
for (let i = 0; i < 1500; i++) { G.seed = (i * 7919 + 13) | 0; W.initWorld(); assert(W.escapes(0, 0, 90), 'sealed start, seed ' + G.seed); }

// zones: one object per cell and biome, named after its own biome
plant(77);
const byId = new Map(), rock = [], lava = [];
for (let y = 0; y < WS; y += 5) for (let x = 0; x < WS; x += 5) {
  const z = W.zoneAt(x, y), b = W.biome(x, y), cell = Math.floor(mod(x + ZONE / 2, WS) / ZONE) + ',' + Math.floor(mod(y + ZONE / 2, WS) / ZONE) + (b ? ':' + b : '');
  assert(z.id === cell && z.biome === b && !/undefined/.test(z.name), 'zone mixed up at ' + x + ',' + y);
  assert(!byId.has(z.id) || byId.get(z.id) === z); byId.set(z.id, z);
  if (b === 5) mkMon(x, y, 300);
  if (W.climbable(x, y)) rock.push([x, y]);
  if (W.terrKey(x, y) === 'lava') lava.push([x, y]);
}

// who may stand on rock, and what one sees from it
const [rx, ry] = rock.find(([x, y]) => DIRS.every(([a, b]) => W.climbable(x + a, y + b)));
assert(W.blocks(rx, ry) && !W.free(rx, ry) && !W.mfree({ ai: 'chase' }, rx, ry));
assert(W.mfree({ ai: 'chase', crest: 1 }, rx, ry) && W.mfree({ ai: 'flit', fly: 1 }, rx, ry));
assert(!W.mfree({ ai: 'chase', crest: 1 }, 2, 2) && W.mfree({ ai: 'flit', fly: 1 }, 2, 2));
assert(!W.los(rx - 1, ry, rx + 1, ry) && W.los(rx - 1, ry, rx + 1, ry, true));
assert(!W.escapes(...lava[0]), 'nobody is put down on lava');
G.dg = { b: 5, i: 0, floors: [{ map: [['rock']] }] }; assert(!W.climbable(0, 0) && W.biome(0, 0) === 5); G.dg = null;

// an old save: the hero comes along, the map does not, and the old slot is never touched
const old = { v: 1, seed: 5, turn: 900, home: { x: 3, y: 3 }, inDg: 'x', spawned: ['1,1'], mods: [['4,4', 'stump']], dex: ['Greg'], log: [], run: {}, pyr: [{ k: 'x', junk: 1 }],
  P: { x: 400, y: -390, hp: 41, max: 80, lvl: 12, gold: 77, inv: [{ name: 'Spoon' }], arm: { head: null }, wep: { name: 'Big Axe', min: 3, max: 9 }, spells: ['gate'], buffs: {}, work: [['1,1', 2]], camp: { x: 4, y: 4 } },
  ow: { x: 1, y: 1, mons: [{ x: 1 }], npcs: [{}], items: [['1,1', {}]], seen: '589824' }, quests: { active: [{ id: 'a', npc: 'gary' }], done: ['b'], npcs: { gary: 'active' }, cells: { a: 1 } } };
const raw = JSON.stringify(old);
store.set(OLD_SAVE_KEY, raw);
assert(save.loadGame());
assert(G.P.lvl === 12 && G.P.hp === 41 && G.P.gold === 77 && G.P.inv[0].name === 'Spoon' && G.P.wep.name === 'Big Axe' && G.dex.has('Greg') && G.quests.done[0] === 'b' && G.turn === 900);
assert(!G.mons.length && !G.npcs.length && !G.items.size && !G.mods.size && !G.pyr.size && !G.dg && !G.quests.active.length && !G.P.camp && !G.P.work.size && G.quests.npcs.gary === 'new');
assert(W.tdist(G.P.x, G.P.y) < 20 && W.escapes(G.P.x, G.P.y) && G.home.x === G.P.x && G.seen.length === WS * WS && /planet has grown/.test(G.log[0].msg));
assert(store.get(OLD_SAVE_KEY) === raw && JSON.parse(store.get(SAVE_KEY)).ws === WS);
// from now on the new slot counts: it loads as it is, and death does not bring the old hero back
G.P.gold = 78; G.P.x += 1; const at = G.P.x; assert(save.saveGame() && save.loadGame() && G.P.gold === 78 && G.P.x === at);
save.wipeSave(); assert(!save.hasSave() && !save.loadGame() && store.get(OLD_SAVE_KEY) === raw);
// an unreadable old save is left alone and the game simply starts
for (const junk of ['{nope', '{"v":1}', 'null']) { store.clear(); store.set(OLD_SAVE_KEY, junk); assert(!save.loadGame() && store.get(OLD_SAVE_KEY) === junk && !store.has(SAVE_KEY)); }
// a room kept from an old planet: its heroes stand at the new home
const moved = save.restoreSnapshot({ ...old, heroes: [{ id: 'p1', key: 'k', dk: 'x', fi: 2, ow: { x: 1, y: 1 }, P: { ...old.P } }] });
assert(moved.heroes[0].dk === null && moved.heroes[0].P.x === G.home.x && moved.heroes[0].P.lvl === 12);
console.log('world ok');
