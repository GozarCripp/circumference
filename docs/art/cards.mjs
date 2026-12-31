// Writes page/cards.json: the roster with both teams' ideas. Usage: node docs/art/cards.mjs
import assert from 'node:assert';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const at = f => fileURLToPath(new URL(f, import.meta.url)), read = f => JSON.parse(readFileSync(at(f), 'utf8'));
const list = JSON.parse(execFileSync(process.execPath, [at('roster.mjs')], { encoding: 'utf8' })), fable = read('briefs-fable.json'), opus = read('briefs-opus.json');
for (const c of list) for (const t of [fable, opus]) assert(t[c.id]?.draw && t[c.id].twist, 'no brief for ' + c.id);
writeFileSync(at('page/cards.json'), '[\n' + list.map(c => JSON.stringify({ ...c, fable: fable[c.id], opus: opus[c.id] })).join(',\n') + '\n]\n');
