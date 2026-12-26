import assert from 'node:assert/strict';
import { TERRAIN } from '../mp/src/data/terrain.js';
globalThis.document = { createElement: () => ({ getContext: () => null }) };
const { propKind, propMesh } = await import('../mp/src/render3d/props3d.js'), { growTree } = await import('../mp/src/render3d/trees3d.js');
const keys = [...Object.values(TERRAIN).filter(t => t.kind === 'prop' && !/^([db]?tree|up|down|portal|ddoor\d)$/.test(t.key)).map(t => t.key), 'campfire'];
const ok = (name, g) => { assert.ok(g.attributes.position.array.every(Number.isFinite), name + ' has a broken point'); assert.ok(g.index.count / 3 < 6000, name + ' is too heavy: ' + g.index.count / 3); };
for (const k of new Set(keys)) for (const r of [0, .3, .6, .99]) { const kind = propKind(k, r); assert.ok(kind >= 0, 'no 3D model for ' + k); ok(k + kind, propMesh(k, kind, 1).geometry); }
for (const far of [false, true]) { ok('tree', growTree(0, false, far)); ok('dead tree', growTree(0, true, far)); }
console.log('props ok', new Set(keys).size);
