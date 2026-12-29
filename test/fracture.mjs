// The shards of a shape are the whole shape, and closed: node test/fracture.mjs
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three.module.min.js';
const { shards } = await import('../mp/src/render3d/fracture3d.js'), { fling } = await import('../mp/src/render3d/parts3d.js');
const volume = g => { const p = g.attributes.position; let v = 0; const [a, b, c] = [0, 1, 2].map(() => new THREE.Vector3()); for (let i = 0; i < p.count; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2); v += a.dot(b.cross(c)) / 6; } return v; };
for (const [name, g] of [['box', new THREE.BoxGeometry(1, 1, 1)], ['drum', new THREE.CylinderGeometry(.5, .6, 2, 16)], ['ball', new THREE.IcosahedronGeometry(1, 2)]]) {
  const s = shards(g, 2, 3, 2), whole = volume(g.index ? g.toNonIndexed() : g), sum = s.reduce((a, q) => a + volume(q.geo), 0);
  assert.equal(s.length, 12); assert.ok(Math.abs(sum - whole) < 1e-3 * whole, `${name}: ${sum} of ${whole}`); assert.ok(s.every(q => volume(q.geo) > 0 && [...q.geo.attributes.position.array].every(Number.isFinite)));
}
const flat = new THREE.PlaneGeometry(2, 3), area = shards(flat, 3, 4, 0).reduce((a, { geo }) => { const p = geo.attributes.position; for (let i = 0; i < p.count; i += 3) a += Math.abs((p.getX(i + 1) - p.getX(i)) * (p.getY(i + 2) - p.getY(i)) - (p.getX(i + 2) - p.getX(i)) * (p.getY(i + 1) - p.getY(i))) / 2; return a; }, 0);
assert.ok(Math.abs(area - 6) < 1e-3, 'a picture: ' + area);
// thrown up from a height it never jumps, never sinks, and comes to rest
for (const h of [0, .4, 2]) { assert.ok(Math.abs(fling(0, h, 2) - h) < 1e-9); for (let t = 0; t < 4; t += 1 / 60) { const y = fling(t, h, 2); assert.ok(y >= -1e-9 && Math.abs(fling(t + 1 / 60, h, 2) - y) < .16, `${h} at ${t}`); } assert.equal(fling(5, h, 2), 0); }
console.log('fracture ok');
