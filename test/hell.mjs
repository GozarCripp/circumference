// The Hellscape: its people, its monsters by tier, what lava does, and the sound of it. Usage: node test/hell.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const { G, resetState } = await import('../mp/src/core/state.js');
const { BIOMES, BESTIARY_TOTAL } = await import('../mp/src/core/config.js');
const { BEAST, CREST, SHARKS, ARCHETYPES, ACCESSORIES, ALL_ENEMIES, AIDESC, enemyById } = await import('../mp/src/data/bestiary.js');
const { DUNGEONS_BY_BIOME, TWISTS } = await import('../mp/src/data/dungeons.js');
const { TERRAIN } = await import('../mp/src/data/terrain.js');
const W = await import('../mp/src/world/world.js');
const { mkMon } = await import('../mp/src/game/monsters.js');
const { genFloor } = await import('../mp/src/world/dungeon.js');
const turn = await import('../mp/src/game/turn.js');

// the bestiary
const hell = BEAST[5];
assert.equal(BEAST.length, BIOMES.length); assert.equal(hell.length, 20); assert.equal(CREST.length, 5);
assert.deepEqual(hell.map(e => e.id), hell.map((_, i) => 'hell-' + String(i).padStart(2, '0')));
assert.deepEqual(hell.filter(e => e.ai === 'boss').map(e => e.id), ['hell-19']);
for (const k of ['id', 'name']) assert.equal(new Set(ALL_ENEMIES.map(e => e[k])).size, ALL_ENEMIES.length, k + ' is used twice');
assert.equal(ALL_ENEMIES.length, BESTIARY_TOTAL);
for (const e of [...hell, ...CREST]) assert(e.line && AIDESC[e.ai] && ARCHETYPES.includes(e.arch) && e.arch !== 'shark' && e.acc.length <= 2 && e.acc.every(a => ACCESSORIES.includes(a)) && enemyById(e.id) === e && e.b >= 0, e.name);
assert(CREST.every(e => !!e.fly !== !!e.crest));

// a place in hell
resetState(77); W.initWorld();
let at = null; for (let y = 0; y < 960 && !at; y += 3) for (let x = 0; x < 960; x += 3) if (W.terrKey(x, y) === 'ash') { at = { x, y }; break; }
const met = new Set();
for (let d = 0; d <= 450; d += 50) for (let i = 0; i < 60; i++) { const m = mkMon(at.x, at.y, d); assert(/^hell-\d\d$/.test(m.id) && m.hp > 0 && m.atk > 0 && !!m.boss === (m.id === 'hell-19'), m.id); met.add(m.id); }
assert(met.size >= 19, 'only ' + met.size + ' kinds are ever met');
assert.equal(mkMon(at.x, at.y, 300, 24).id, 'hell-19');
assert(mkMon(at.x, at.y, 300, 7).hp > mkMon(at.x, at.y, 300, 6).hp * 1.2, 'the cinder block wall is tougher than its neighbour');
for (const L of BEAST.slice(0, 5)) assert.equal(L.length, 25);

// dungeons
const types = DUNGEONS_BY_BIOME[5]; assert.equal(types.length, 5);
for (const t of types) {
  assert(TERRAIN[t.wall].kind === 'solid' && TERRAIN[t.floor].kind === 'ground' && (!t.twist || TWISTS[t.twist]) && t.enter && t.boss.name && t.boss.title, t.id);
  G.dg = { type: t.id, k: '0,0', b: 5, n: 3, d: 200, i: 0, floors: [], tw: {} };
  for (let i = 0; i < 3; i++) { const f = genFloor(i); assert(f.mons.length && f.mons.every(m => m.dboss || /^hell/.test(m.id)), t.id); }
}
G.dg = null;

// lava burns, armour or not; crust does not; two pieces of obsidian do not care; it is never where you wake up
turn.newGame(); const P = G.P, far = { x: P.x, y: P.y };
const stand = (key, ticks) => { G.mons.length = 0; W.setTerrain(P.x, P.y, key); P.hp = P.max = 100; for (let i = 0; i < ticks; i++) { G.mons.length = 0; P.x = far.x; P.y = far.y; turn.worldTick(); } return 100 - P.hp; };
assert(stand('crust', 8) <= 0, 'crust is safe');
const bare = stand('lava', 8); assert(bare >= 40 && bare <= 60, 'lava took ' + bare);
P.arm = { head: { def: 40, prop: null } }; assert(stand('lava', 8) >= 40, 'armour does not help');
P.arm = { head: { prop: 'obsidian', def: 1 }, body: { prop: 'obsidian', def: 1 } }; assert(stand('lava', 8) <= 0, 'obsidian does');
P.arm = {}; for (const k of ['crag', 'basalt', 'btree']) assert(turn.workHint(TERRAIN[k]).length > 20, k);

// every bed of the ambient sound has a volume for every biome (undefined would switch the sound off)
const src = readFileSync(new URL('../mp/src/audio/ambient.js', import.meta.url), 'utf8');
for (const m of src.matchAll(/\[([^\]]*)\]\[b\]/g)) assert.equal(m[1].split(',').filter(v => Number.isFinite(+v)).length, BIOMES.length, 'one volume a biome: ' + m[0]);
console.log('hell ok');
