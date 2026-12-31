// Every character and item worth drawing, read from the game's own data, sorted by where you meet it.
// Usage: node docs/art/roster.mjs > roster.json   (it checks itself first; see docs/art/README.md)
import assert from 'node:assert';
import { BEAST, SHARKS, RARES, CREST, AIDESC, ENEMY_IDS } from '../../mp/src/data/bestiary.js';
import { DUNGEONS } from '../../mp/src/data/dungeons.js';
import { NPC_POOL } from '../../mp/src/data/npcs.js';
import { FOLK } from '../../mp/src/data/folk.js';
import { WEAPONS } from '../../mp/src/game/loot.js';
import { slug } from '../../mp/src/core/util.js';

const BIOMES = ['Jungle', 'Swamp', 'Castle', 'Mountains', 'Desert', 'Hellscape'];
// Steps from home to the nearest edge of each biome: the median of 30 worlds (world.js biome + tdist, sampled 2026-12-31).
const EDGE = [0, 32, 26, 72, 40, 140];
// The game has no named districts: a mob's tier decides how far out it first appears (monsters.js mkMon), so rings stand in for them.
const RINGS = [[180, 'The far reaches', '180+ steps out'], [108, 'The backwoods', '108 to 179 steps out'], [36, 'The outskirts', '36 to 107 steps out'], [0, 'The doorstep', 'under 36 steps out']];
const ring = (b, tier) => { const d = Math.max(EDGE[b], (tier - 2) * 12, 0), r = RINGS.find(r => d >= r[0]); return { hood: r[1], where: r[2], steps: d }; };
// a short roster is spread over all 24 tiers: the first tier that gives row i
const tierOf = (b, i) => { const n = BEAST[b].length - 1; let t = 0; while (Math.floor(t * n / 24) < i) t++; return t; };

const out = [], add = (id, biome, group, name, o) => out.push({ id, biome, group, name, ...o });
BEAST.forEach((L, b) => L.forEach((e, i) => {
  const say = { says: e.line || '', does: AIDESC[e.ai], body: e.arch, props: e.acc, size: e.size };
  if (e.ai === 'boss') add('enemy/' + e.id, BIOMES[b], 'Biome boss', e.name, { ...say, hood: 'Biome boss', where: b === 4 ? 'roams 150+ steps out, and rules the Great Pyramid' : 'roams 150+ steps out', steps: 150, boss: 1 });
  else add('enemy/' + e.id, BIOMES[b], 'Mobs', e.name, { ...say, ...ring(b, tierOf(b, i)) });
}));
for (const r of RARES) add('enemy/' + r.id, BIOMES[r.b], 'Rare giants', r.name, { says: '', does: AIDESC[r.ai], body: r.arch, props: r.acc, size: r.size, ...ring(r.b, r.base), sub: `the big, rare version of ${BEAST[r.b][r.base].name}` });
for (const d of DUNGEONS) if (d.id !== 'pyramid') add('enemy/dboss-' + d.id, BIOMES[d.biome], 'Dungeon bosses', d.boss.name, { says: d.enter, sub: d.boss.title, hood: d.name, where: 'on the last floor', boss: 1 });
for (const c of CREST) add('enemy/' + c.id, 'Ridges and water', 'Ridge dwellers', c.name, { says: c.line, does: AIDESC[c.ai], body: c.arch, props: c.acc, size: c.size, hood: 'The ridges', where: 'on the rock walls between biomes' });
for (const s of SHARKS) add('enemy/' + s.id, 'Ridges and water', 'Sharks', s.name, { says: '', does: AIDESC[s.ai], body: s.arch, props: s.acc, size: s.size, hood: 'Deep water', where: 'any deep water' });
for (const n of NPC_POOL) add('npc/' + (n.look || n.id), 'People', 'Quest givers', n.name, { says: n.greet, hood: 'Quest givers', where: n.home ? 'at home, where you start' : n.adjuster ? 'about 15 steps from home' : 'out in the world' });
for (const f of FOLK) add('npc/' + f.look, 'People', 'Travellers', f.title, { says: f.greet[0], sub: 'goes by ' + f.names.slice(0, 3).join(', '), hood: 'Travellers', where: 'wandering, any biome' });
for (const w of WEAPONS) add('item/wep-' + slug(w.type), 'Loot', 'Weapons', w.type, { says: '', hood: 'Weapons', where: 'lying on the ground and in your bag' });
for (const [id, name] of [['gold', 'Gold'], ['scroll', 'Spell scroll']]) add('item/' + id, 'Loot', 'Treasure', name, { says: '', hood: 'Treasure', where: 'lying on the ground' });

// nothing missed, nothing twice, every enemy picture the game asks for is here
const ids = new Set(out.map(o => o.id));
assert.equal(ids.size, out.length, 'an id is listed twice');
for (const id of ENEMY_IDS) assert(ids.has(id), 'missing ' + id);
for (const id of ids) if (id.startsWith('enemy/')) assert(ENEMY_IDS.includes(id), 'the game has no ' + id);
console.log('[\n' + out.map(o => JSON.stringify(o)).join(',\n') + '\n]');
