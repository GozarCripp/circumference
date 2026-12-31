// Every dungeon, every overworld ruler and every named rare has its own low-poly boss, inside the handheld's budget (render3d/boss3d.js).
import assert from 'node:assert';
const { BOSSES, bossModel, bossId } = await import('../mp/src/render3d/boss3d.js'), { DUNGEONS } = await import('../mp/src/data/dungeons.js'), { BEAST, RARES } = await import('../mp/src/data/bestiary.js');
const want = [...DUNGEONS.filter(d => d.id !== 'pyramid').map(d => ({ dboss: d.id, id: 'x' })), ...BEAST.flat().filter(e => e.ai === 'boss'), ...RARES.map(r => ({ rare: r.id, id: 'x' }))];
let most = 0; const seen = new Set();
for (const m of want) {
  const b = bossModel(m); assert(b, 'no model: ' + JSON.stringify(m)); const g = b.model, t = g.index.count / 3, P = g.attributes.position, h = g.boundingBox.max.y; most = Math.max(most, t); seen.add(b.id);
  assert(t > 200 && t <= 1300, b.id + ' triangles ' + t); assert(P.array.every(Number.isFinite), b.id + ' has a broken corner'); assert(h > 1 && h < 3 && g.boundingBox.min.y > -.2, b.id + ' height ' + h);
}
assert.equal(seen.size, want.length); assert.equal(Object.keys(BOSSES).length, want.length); assert.equal(bossId({ id: 'jungle-03' }), null);
console.log(want.length + ' bosses ok, at most ' + most + ' triangles');
