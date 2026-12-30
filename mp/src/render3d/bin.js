// render3d/bin.js — loads what the scripts in docs/blender sculpt (mp/assets/*.bin; written by kit.py and hero.py).
import * as THREE from '../../../vendor/three.module.min.js';

export async function fetchBin(name) { const r = await fetch(new URL(`../../assets/${name}.bin`, import.meta.url)); if (!r.ok) throw new Error(name + '.bin ' + r.status); return r.arrayBuffer(); }
export function loadBin(buf, skinned) {
  const len = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len)));
  return Object.fromEntries(Object.entries(head.parts).map(([k, p]) => {
    const at = o => 4 + len + o, g = new THREE.BufferGeometry(), put = (n, A, o, s, norm) => g.setAttribute(n, new THREE.BufferAttribute(new A(buf, at(o), p.v * s), s, norm));
    put('position', Float32Array, p.pos, 3); put('normal', Int8Array, p.nor, 4, true); put('color', Uint8Array, p.col, 4, true);
    if (skinned) { put('skinIndex', Uint8Array, p.si, 4); put('skinWeight', Uint8Array, p.sw, 4, true); }
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, at(p.idx), p.i), 1)); g.computeBoundingBox();
    return [k, g];
  }));
}
