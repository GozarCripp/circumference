// render3d/rocks3d.js — natural rock: one rounded lump per tile, wide enough to melt into its neighbours, so a ridge reads
// as one mountain and not as a wall. Both shapes fill the unit box's height (feet at -.5, top at +.5), like the block they replace.
import * as THREE from '../../../vendor/three.module.min.js';
import { hashc } from './mats.js';
import { PSX } from './psx.js';

const TAU = Math.PI * 2;
function shape() {
  const pos = [], col = [], idx = [];
  return {
    /** Rings of `sides` points: [height 0..1, radius(angle), light]; the last one closes over the top. */
    lathe(cx, cz, sides, rings) {
      const at = pos.length / 3;
      for (const [y, r, k] of rings) for (let j = 0; j < sides; j++) { const a = j / sides * TAU, q = r(a); pos.push(cx + Math.cos(a) * q, y - .5, cz + Math.sin(a) * q); col.push(k, k, k); }
      for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < sides; j++) { const a = at + i * sides + j, b = at + i * sides + (j + 1) % sides; idx.push(a, a + sides, b, b, a + sides, b + sides); }
      const last = at + (rings.length - 1) * sides; for (let j = 1; j < sides - 1; j++) idx.push(last, last + j + 1, last + j);
    },
    done() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; },
  };
}
const MAKE = {
  crag() {                                            // a weathered boulder: bulging sides, a domed top
    const s = shape();
    s.lathe(0, 0, PSX ? 7 : 11, [[0, .8, .5], [.22, .78, .7], [.45, .7, .85], [.62, .74, .8], [.8, .64, 1], [.91, .48, 1.08], [.98, .24, 1.12], [1, .06, 1.12]].filter((_, i) => !PSX || [0, 2, 4, 6].includes(i)).map(([y, r, k], i, all) => [i === all.length - 1 ? 1 : y, r, k])
      .map(([y, r, k], i) => [y, a => r * (1 + .11 * Math.sin(a * 2 + y * 3) + .09 * Math.sin(a * 5 - y * 5) + .1 * (hashc(Math.round(a * 9), i, 5) - .5)), k]));
    return s.done();
  },
  basalt(plain) {                                          // a bundle of cooled columns, each with a worn, rounded head
    const s = shape();
    for (let i = 0; i < (PSX ? 5 : 7); i++) {
      const a = i * TAU / (PSX ? 4 : 6) + .2, d = i ? .5 + .06 * hashc(i, 1, 9) : 0, r = .3 + .04 * hashc(i, 2, 9), h = i ? .72 + .24 * hashc(i, 3, 9) : 1;
      s.lathe(Math.cos(a) * d, Math.sin(a) * d, PSX ? 4 : plain ? 5 : 6, [[0, r * 1.04, .4], [h * .35, r, .75], [h - .09, r, 1], [h - .02, r * .8, 1.25], [h, r * .4, 1.35]].filter((_, j) => !plain || j !== 1 && j !== 3).map(([y, q, k]) => [y, () => q, k]));
    }
    return s.done();
  },
};
export const ROCKY = key => key in MAKE;
export const rockGeometry = (key, plain) => MAKE[key](plain);
