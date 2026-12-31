// The painted horizon shows the next biome in each direction, larger the nearer it is (render3d/vista3d.js).
import assert from 'node:assert';
globalThis.document = { createElement: () => ({ getContext: () => ({}) }) };
const { beyond } = await import('../mp/src/render3d/vista3d.js');
const [b1, near] = beyond(d => (d < 40 ? 0 : 3), 0), [b2, far] = beyond(d => (d < 200 ? 0 : 3), 0), [b3, none] = beyond(() => 0, 0);
assert.deepEqual([b1, b2, b3], [3, 3, 0]); assert(near > far && far >= none && none > 0);
console.log('vista ok');
