// The drawing list matches the game, and every dungeon boss has a picture slot of its own. Usage: node test/art.mjs
import assert from 'node:assert';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { enemyById, ENEMY_IDS } from '../mp/src/data/bestiary.js';
import { monSpriteId } from '../mp/src/art/assets.js';
const list = JSON.parse(execFileSync(process.execPath, [fileURLToPath(new URL('../docs/art/roster.mjs', import.meta.url))], { encoding: 'utf8' }));   // it checks itself against ENEMY_IDS
assert(list.length > 300);
assert.equal(monSpriteId({ id: 'swamp-24', dboss: 'croc-firm' }), 'enemy/dboss-croc-firm');
assert.equal(monSpriteId({ id: 'desert-24', dboss: 'pyramid' }), 'enemy/desert-24');
assert.equal(monSpriteId({ id: 'swamp-02', rare: 'rare-swamp-0' }), 'enemy/rare-swamp-0');
assert.equal(monSpriteId({ id: 'jungle-00' }), 'enemy/jungle-00');
assert.equal(monSpriteId(null), 'enemy/');
assert.equal(enemyById('dboss-croc-firm').id, 'swamp-24');                  // undrawn, it still looks like its biome's boss
for (const id of ENEMY_IDS) assert(enemyById(id.slice(6)), id);
console.log('art ok');
