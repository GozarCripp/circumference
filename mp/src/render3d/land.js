// render3d/land.js — what the ground and the walls are made of. Every material is one layer of a texture array; a small
// map around the hero says which layer each tile has, and the shader blends neighbouring tiles by height, so grass creeps
// between flagstones instead of stopping at a line (texture splatting). Walls gather grime at the foot and moss on top.
import * as THREE from '../../../vendor/three.module.min.js';
import { TERRAIN } from '../data/terrain.js';
import { U, patch, hashc } from './mats.js';

const N = 128, MAP = 128;                              // texels per layer (two tiles wide); tiles across the splat map
export const LAYERS = ['', 'dirt', 'bed', 'silt', ...Object.values(TERRAIN).filter(d => d.kind === 'ground' || d.kind === 'solid').map(d => d.key), 'reed', 'tree', 'dtree'];
const OWN = { dirt: '#6b5238', bed: '#a89a6c', silt: '#4c4a34' };
const MOSS = { jwall: 1, swall: .7, wall: .75, cwall: .45, mwall: .25, rock: .3, pyr: .06, pwall: .05, srock: .04 };
const WET = { mud: 1, stone: .8, rubble: .5, grass: .3, jfloor: .6, ice: 1, pfloor: .35, dirt: .5 };
const layer = k => Math.max(0, LAYERS.indexOf(k));

const sm = t => t * t * (3 - 2 * t);
/** Smooth noise that repeats every `n` cells. */
function vn(x, y, n, s) { const i = Math.floor(x), j = Math.floor(y), a = sm(x - i), b = sm(y - j), h = (p, q) => hashc(((p % n) + n) % n, ((q % n) + n) % n, s); return (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - b) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * b; }
/** Distance to the edge between scattered cells, and which cell: cracked stone, pebbles. */
function cells(x, y, n, s) {
  let a = 9, b = 9, id = 0; const i = Math.floor(x), j = Math.floor(y);
  for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) { const u = ((i + p) % n + n) % n, v = ((j + q) % n + n) % n, d = Math.hypot(i + p + .15 + .7 * hashc(u, v, s) - x, j + q + .15 + .7 * hashc(u, v, s + 1) - y); if (d < a) { b = a; a = d; id = hashc(u, v, s + 2); } else if (d < b) b = d; }
  return [b - a, id];
}
/** One layer: colour strength k and height h (0..1) at texel (x, y). */
function texel(key, kind, x, y, s) {
  const u = x / N, v = y / N, n = vn(u * 8, v * 8, 8, s) * .5 + vn(u * 16, v * 16, 16, s + 1) * .3 + vn(u * 32, v * 32, 32, s + 2) * .2, g = hashc(x, y, s);
  if (kind === 'solid' && !/rock|mwall/.test(key)) {
    if (key === 'swall') { const p = Math.floor(u * 10), e = u * 10 - p, gap = Math.min(e, 1 - e), gr = vn(u * 40, v * 5, 40, s) * .3; return [.72 + .3 * hashc(p, 1, s) + gr - (gap < .09 ? .45 : 0), gap < .09 ? .1 : .6 + gr]; }      // planks
    const rows = key === 'pwall' || key === 'pyr' || key === 'cwall' ? 4 : 8, cols = rows, r = Math.floor(v * rows), o = u * cols + (r & 1) * .5, c = Math.floor(o) % cols, eu = o - Math.floor(o), ev = v * rows - r;
    const edge = Math.min(Math.min(eu, 1 - eu), Math.min(ev, 1 - ev)) * (8 / rows) - .03 * n * 4, h = sm(Math.max(0, Math.min(1, edge / .16)));      // courses of worn blocks with rounded edges
    return [(.5 + .5 * h) * (.78 + .34 * hashc(c, r, s + 5)) * (.8 + .4 * n), h * (.62 + .3 * n)];
  }
  if (kind === 'solid') { const [e, id] = cells(u * 5, v * 5, 5, s), h = sm(Math.min(1, e * 3)); return [(.62 + .38 * h) * (.75 + .3 * id) * (.75 + .5 * n), h * .5 + n * .4]; }
  if (/stone|pfloor|cfloor/.test(key)) { const [e, id] = cells(u * 4, v * 4, 4, s), h = sm(Math.max(0, Math.min(1, e * 6 - .3 * n))); return [(.5 + .5 * h) * (.85 + .25 * id) * (.82 + .36 * n), h * (.7 + .2 * n)]; }     // flagstones
  if (/rubble|scree|dirt|bed/.test(key)) { const [e, id] = cells(u * 11, v * 11, 11, s), peb = id > .55 ? sm(Math.min(1, e * 3)) : 0; return [.72 + .3 * n + peb * (.35 * id - .05), .2 + .25 * n + peb * .5]; }
  if (/sand|dune|snow/.test(key)) { const w = .5 + .5 * Math.sin((v * 6 + vn(u * 4, v * 4, 4, s) * 1.1) * 6.283); return [.88 + .1 * w * (key === 'snow' ? .4 : 1) + .08 * (n - .5) + .05 * g, .3 + .22 * w + .15 * n]; }
  if (key === 'ice') { const [e] = cells(u * 3, v * 3, 3, s); return [.88 + .16 * n + (e < .05 ? .2 : 0), .5 - (e < .05 ? .15 : 0)]; }
  if (/mud|silt/.test(key)) { const f = vn(u * 48, v * 48, 48, s + 7); return [.55 + .5 * n + .25 * f, .1 + .5 * n + .15 * f]; }
  const bl = vn(u * 64, v * 22, 64, s + 7) * .5 + vn(u * 26, v * 64, 64, s + 8) * .5;                   // turf: fine crossing blades
  return [.62 + .26 * n + .62 * (bl - .3) + .12 * g, .25 + .35 * n + .4 * bl];
}
let made = false;
const map = new Uint8Array(MAP * MAP * 4), mapTex = new THREE.DataTexture(map, MAP, MAP);
function make() {
  made = true;
  const px = new Uint8Array(N * N * 4 * LAYERS.length), C = new THREE.Color();
  LAYERS.forEach((key, l) => {
    const d = TERRAIN[key] || {}; C.set(OWN[key] || d.color || '#888'); C.convertLinearToSRGB();
    if (key === 'grass') C.multiplyScalar(.93);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const [k, h] = texel(key, d.kind, x, y, l * 37 + 5), o = (l * N * N + y * N + x) * 4; px[o] = Math.min(255, C.r * k * 255); px[o + 1] = Math.min(255, C.g * k * 255); px[o + 2] = Math.min(255, C.b * k * 255); px[o + 3] = Math.max(0, Math.min(255, h * 255)); }
  });
  const t = new THREE.DataArrayTexture(px, N, N, LAYERS.length);
  t.format = THREE.RGBAFormat; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  mapTex.magFilter = mapTex.minFilter = THREE.NearestFilter; mapTex.needsUpdate = true;
  U.uTex.value = t; U.uMap.value = mapTex;
}
const mod = v => ((v % MAP) + MAP) % MAP;
/** Tell the splat map what covers tile (x, y); shown after splatDone(). */
export function splat(x, y, key) { const o = (mod(y) * MAP + mod(x)) * 4; map[o] = layer(key); map[o + 1] = (WET[key] || 0) * 255; map[o + 3] = 255; }
export const splatDone = () => { mapTex.needsUpdate = true; };
/** The material for a kind of ground or wall. */
export function landMaterial(key, solid, see) {
  if (!made) make();
  return patch(new THREE.MeshLambertMaterial(), { land: solid ? 2 : 1, layer: layer(key) || layer('dirt'), moss: MOSS[key] || 0, see });
}
