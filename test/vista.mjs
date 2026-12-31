// The painted horizon shows the next biome in each direction, larger the nearer it is (render3d/vista3d.js).
import assert from 'node:assert';
globalThis.document = { createElement: () => ({ getContext: () => ({}) }) };
const { beyond, landmarks } = await import('../mp/src/render3d/vista3d.js');
const [b1, near] = beyond(d => (d < 40 ? 0 : 3), 0), [b2, far] = beyond(d => (d < 200 ? 0 : 3), 0), [b3, none] = beyond(() => 0, 0);
assert.deepEqual([b1, b2, b3], [3, 3, 0]); assert(near > far && far >= none && none > 0);
// Dungeons on the horizon: where they really are, also across the edge of the map, nearest first and never too many.
const at = (cx, cy) => ({ px: ((cx * 48 + 20) % 960 + 960) % 960, py: ((cy * 48 + 20) % 960 + 960) % 960 }), L = landmarks(2, 2, at);
assert(L.length === 8 && L.every((m, i) => !i || m.d >= L[i - 1].d) && L.every(m => m.d < 115 && Math.hypot(m.dx, m.dy) === m.d));
assert(L.some(m => m.s.px === 932 && m.dx === -30)); assert.equal(landmarks(2, 2, () => null).length, 0);
console.log('vista ok');
