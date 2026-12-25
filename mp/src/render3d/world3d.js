// render3d/world3d.js — the land: terrain boxes, props, grass and dungeon entrances, all instanced (one draw call per kind).
// Built around a centre tile and kept until the hero has walked REBUILD tiles from it, the terrain changes, or (in a
// dungeon) something new comes into sight. Planet curvature is in the shader (mats.js), so a step costs nothing.
import * as THREE from '../../../vendor/three.module.min.js';
import { G } from '../core/state.js';
import { WS } from '../core/config.js';
import { TERRAIN } from '../data/terrain.js';
import { terr, isSeen, heightAt, elevAt, groundKey } from '../world/world.js';
import * as assets from '../art/assets.js';
import { patch, crisp, hashc } from './mats.js';
import { treeMesh, TREE_KINDS, DEAD_KINDS } from './trees3d.js';

const DRAW_R = 44, REBUILD = 6, PROP_FAR = 34, LOW_FAR = 24, GRASS_R = 17;
const CAP = 8192, PROP_CAP = 2048, GRASS_CAP = 5200;
const ZG = 0.11, ZS = 0.24, WALL_H = 1.9;           // world units per height unit: ground, solid columns; wall height
export const PX = 26;                                // art pixels per world unit
export const VIEW_FAR = DRAW_R;
const TREE_NEAR = 15, TREE_NEAR_MED = 9;                                // tiles: beyond this a tree loses its twigs
const SWAYING = { bush: .2, reed: .22, cactus: .004 };

let scene = null;
const meshes = new Map(), props = new Map();         // terrain key / art sprite -> { mesh, n, tiles }
const boxGeo = new THREE.BoxGeometry(1, 1, 1);
export function initWorld3d(s) { scene = s; }

/** 16x16 pixel texture from a terrain's palette colour: brick courses on solids, blades and pebbles on ground. */
function terrainTexture(def) {
  const N = 16, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d'), base = new THREE.Color(def.color || '#888');
  const seed = [...def.key].reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7) & 0xffff, rock = /rock|mwall/.test(def.key);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let k = 0.86 + hashc(x, y, seed) * 0.2 + (hashc(x >> 2, y >> 2, seed + 5) - .5) * .12;
    if (def.kind === 'solid' && !rock) { const row = y >> 2, off = (row & 1) * 4; if ((y & 3) === 3 || ((x + off) & 7) === 7) k *= 0.62; else if ((y & 3) === 0) k *= 1.1; }
    else if (rock) k *= hashc(x >> 1, y, seed + 9) > .8 ? .72 : 1;
    else if (def.kind === 'ground') { const h = hashc(x, y, seed + 3); if (h > .93) k *= 1.22; else if (h < .06) k *= .72; }
    g.fillStyle = '#' + base.clone().multiplyScalar(k).getHexString(); g.fillRect(x, y, 1, 1);
  }
  return crisp(c);
}

const EXTRA = { doorway: { key: 'doorway', color: '#0b0614', kind: 'ground' } };
function meshFor(key) {
  let m = meshes.get(key);
  if (m) return m;
  const see = key[0] === '~';                         // '~pwall': the same stone, but it dissolves when it blocks the camera
  const def = TERRAIN[see ? key.slice(1) : key] || EXTRA[key] || { key, color: '#888', kind: 'ground' };
  const liquid = def.kind === 'liquid', isBeam = key === 'beam';
  const mat = isBeam ? patch(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), { see: true })
    : key === 'doorway' ? patch(new THREE.MeshBasicMaterial({ color: 0x0b0614 }), { see: true })
      : patch(new THREE.MeshLambertMaterial({ map: terrainTexture(def), transparent: liquid, opacity: liquid ? 0.86 : 1 }), { water: liquid, see });
  const mesh = new THREE.InstancedMesh(boxGeo, mat, CAP);
  mesh.setColorAt(0, new THREE.Color(1, 1, 1));
  mesh.frustumCulled = false; mesh.userData.key = key;
  mesh.castShadow = !liquid && !isBeam; mesh.receiveShadow = !isBeam;
  if (isBeam) mesh.renderOrder = 2;
  scene.add(mesh);
  m = batch(mesh, CAP);
  meshes.set(key, m);
  return m;
}

/** Two crossed cards, each with a front and a back face, feet at the origin, all normals up so they take light like the ground. */
export function cardGeometry(spr, planes = 2, unit = PX) {
  const pos = [], uv = [], nor = [], idx = [], L = -spr.ax / unit, R = (spr.w - spr.ax) / unit, T = spr.ay / unit, B = -(spr.h - spr.ay) / unit, u1 = 1 / (spr.frames || 1);
  for (let p = 0; p < planes; p++) for (const back of planes > 1 ? [0, 1] : [0]) {
    const a = p * Math.PI / 2 + .5, cx = planes > 1 ? Math.cos(a) : 1, cz = planes > 1 ? Math.sin(a) : 0, i = pos.length / 3;
    for (const [x, y, u, v] of [[L, B, 0, 0], [R, B, u1, 0], [R, T, u1, 1], [L, T, 0, 1]]) { pos.push(x * cx, y, x * cz); uv.push(u, v); nor.push(0, 1, 0); }
    if (back) idx.push(i, i + 2, i + 1, i, i + 3, i + 2); else idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}
const texes = new WeakMap();
export function texOf(spr) { let t = texes.get(spr); if (!t) texes.set(spr, t = crisp(spr.img)); return t; }

function propFor(spr, key) {
  let m = props.get(spr);
  if (m) return m;
  const mat = patch(new THREE.MeshLambertMaterial({ map: texOf(spr), alphaTest: .5 }), { see: true, ...(SWAYING[key] ? { sway: SWAYING[key] } : {}) });
  if (key === 'campfire') { mat.emissive.set('#ffffff'); mat.emissiveMap = mat.map; mat.emissiveIntensity = .9; }
  mat.shadowSide = THREE.DoubleSide;
  const mesh = new THREE.InstancedMesh(cardGeometry(spr), mat, PROP_CAP);
  mesh.frustumCulled = false; mesh.castShadow = true;
  mesh.setColorAt(0, new THREE.Color(1, 1, 1));
  scene.add(mesh);
  m = batch(mesh, PROP_CAP);
  props.set(spr, m);
  return m;
}

// ---- grass and flowers: small cards scattered on living ground near the hero ---------------------------------------
const GRASSY = { grass: ['#4f9a34', '#6cbb45', '#86cf52'], jfloor: ['#5a7d3e', '#6f9a4c'], mud: ['#7a8a3a', '#94a046'], snow: ['#cfe3f2', '#ffffff'], stone: ['#7f9a5c', '#94a86c'], sand: ['#b9a75a', '#cdb96a'] };
const LUSH = { grass: 5, jfloor: 1, mud: 2, snow: 1, stone: 1, sand: 1 };
const FLOWER = ['#ff7ac8', '#ffd23f', '#ffffff', '#ff8a3c', '#9fd8ff'];
let grass = null;
function initGrass() {
  const c = document.createElement('canvas'); c.width = 12; c.height = 10;
  const g = c.getContext('2d'); g.fillStyle = '#fff';
  for (const [x, h, l] of [[1, 5, 0], [3, 8, 1], [5, 6, 0], [6, 9, -1], [8, 7, 1], [10, 4, 0]]) for (let y = 0; y < h; y++) { g.globalAlpha = 1; g.fillStyle = y > h * .6 ? '#ffffff' : '#b8b8b8'; g.fillRect(x + (y > h / 2 ? l : 0), 9 - y, 1, 1); }
  const spr = { img: c, w: 12, h: 10, ax: 6, ay: 10, frames: 1 };
  const mesh = new THREE.InstancedMesh(cardGeometry(spr, 2, 34), patch(new THREE.MeshLambertMaterial({ map: crisp(c), alphaTest: .5 }), { sway: 1.1, push: true }), GRASS_CAP);
  mesh.setColorAt(0, new THREE.Color(1, 1, 1)); mesh.frustumCulled = false; mesh.receiveShadow = true;
  scene.add(mesh);
  grass = batch(mesh, GRASS_CAP);
}

/** An instanced mesh with a back buffer: the next version is written to mat/col/next while the old one stays on screen. */
const batch = (mesh, cap) => ({ mesh, cap, n: 0, mat: new Float32Array(cap * 16), col: new Float32Array(cap * 3), next: new Int32Array(cap * 2), tiles: new Int32Array(cap * 2) });
function flush(m) {
  const { mesh } = m, put = (attr, src, k) => { attr.array.set(src.subarray(0, m.n * k)); attr.clearUpdateRanges(); attr.addUpdateRange(0, m.n * k); attr.needsUpdate = true; };
  mesh.count = m.n; mesh.visible = m.n > 0; mesh.boundingSphere = null;
  [m.tiles, m.next] = [m.next, m.tiles];
  if (m.n) { put(mesh.instanceMatrix, m.mat, 16); put(mesh.instanceColor, m.col, 3); }
}

// ---- placing instances ----------------------------------------------------------------------------------------------
const M4 = new THREE.Matrix4(), V3 = new THREE.Vector3(), Q = new THREE.Quaternion(), QY = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), SC = new THREE.Vector3(), COL = new THREE.Color();
function add(m, x, y, col) {
  M4.toArray(m.mat, m.n * 16); col.toArray(m.col, m.n * 3);
  m.next[2 * m.n] = x; m.next[2 * m.n + 1] = y;
  m.n++;
}
/** A box of any size centred at (cx, cy) on the map, from z0 up by h; picks as tile (x, y). col tints it (beams). */
function box(key, x, y, cx, cy, z0, w, h, d, vis, col) {
  const m = meshFor(EXTRA[key] || key === 'beam' ? key : '~' + key); if (m.n >= m.cap) return;
  M4.compose(V3.set(cx, z0 + h / 2, cy), Q, SC.set(w, h, d));
  add(m, x, y, col || COL.setScalar(1));
}
const place = (key, x, y, bottom, top, shade) => { const m = meshFor(key); if (m.n >= m.cap) return; M4.compose(V3.set(x, (bottom + top) / 2, y), Q, SC.set(1, top - bottom, 1)); add(m, x, y, COL.setScalar(shade)); };

// Dungeon entrances as places you walk into, not icons: each biome's dungeon gets a small building in its own wall
// material, doorway facing south (+y), and a tall light beam in the entrance colour so it can be found from afar.
// Parts: [material, dx, dy, z0, w, h, d] relative to the entrance tile centre and its ground height.
const ENTRANCES = {
  ddoor0: [['jwall', 0, -0.25, 0, 2.0, 0.45, 1.5], ['jwall', 0, -0.3, 0.45, 1.5, 0.5, 1.2], ['jwall', 0, -0.35, 0.95, 1.0, 0.45, 0.9],   // overgrown temple
    ['jwall', -0.6, 0.35, 0, 0.22, 1.25, 0.22], ['jwall', 0.6, 0.35, 0, 0.22, 1.25, 0.22], ['tree', -0.55, -0.4, 0.95, 0.5, 0.35, 0.6], ['tree', 0.5, -0.2, 0.45, 0.45, 0.3, 0.5]],
  ddoor1: [['swall', 0, -0.2, 0.15, 1.3, 1.0, 1.2], ['reed', 0, -0.2, 1.15, 1.6, 0.22, 1.5], ['reed', 0, -0.2, 1.37, 1.1, 0.2, 1.1],     // swamp shack on stilts
    ['dtree', -0.55, 0.3, 0, 0.12, 0.2, 0.12], ['dtree', 0.55, 0.3, 0, 0.12, 0.2, 0.12]],
  ddoor2: [['cwall', -0.65, -0.1, 0, 0.5, 2.3, 0.7], ['cwall', 0.65, -0.1, 0, 0.5, 2.3, 0.7], ['cwall', 0, -0.1, 1.4, 1.8, 0.5, 0.7],   // ruined gatehouse
    ['cwall', -0.75, -0.1, 2.3, 0.18, 0.25, 0.7], ['cwall', 0.55, -0.1, 2.3, 0.18, 0.25, 0.7], ['cwall', 0, -0.1, 1.9, 0.25, 0.25, 0.7]],
  ddoor3: [['mwall', 0, -0.35, 0, 2.0, 1.1, 1.4], ['mwall', -0.2, -0.45, 1.1, 1.4, 0.6, 1.0], ['mwall', 0.3, -0.5, 1.7, 0.7, 0.35, 0.6],   // cave mouth in a rock mound
    ['mwall', -0.9, 0.2, 0, 0.5, 0.55, 0.5], ['mwall', 0.95, 0.15, 0, 0.4, 0.4, 0.45]],
  ddoor4: [['pwall', 0, -0.25, 0, 1.9, 0.6, 1.5], ['pwall', 0, -0.3, 0.6, 1.4, 0.55, 1.1], ['pwall', 0, -0.35, 1.15, 0.8, 0.5, 0.7],     // sandstone shrine
    ['pwall', -0.55, 0.35, 0, 0.2, 1.0, 0.2], ['pwall', 0.55, 0.35, 0, 0.2, 1.0, 0.2], ['pwall', 0, 0.35, 1.0, 1.3, 0.18, 0.2]],
};
const DOORWAY = { ddoor0: [0.55, 0.85, 0.51], ddoor1: [0.45, 0.75, 0.41], ddoor2: [0.8, 1.35, -0.1], ddoor3: [0.7, 0.8, 0.36], ddoor4: [0.55, 0.9, 0.51] };   // width, height, front face (dy)
const BEAM_COL = new THREE.Color();
function entrance(d, x, y, top, vis) {
  for (const [k, dx, dy, z0, w, h, dd] of ENTRANCES[d.key]) box(k, x, y, x + dx, y + dy, top + z0, w, h, dd, vis);
  const [dw, dh, front] = DOORWAY[d.key];
  box('doorway', x, y, x, y + front, top + (d.key === 'ddoor1' ? 0.15 : 0), dw, dh, 0.06, vis);
  beam(x, y, top, d.color, 9);
}
function beam(x, y, top, color, h) {
  BEAM_COL.set(color || '#ffe27a');
  box('beam', x, y, x, y, top, 0.22, h, 0.22, true, BEAM_COL);
  box('beam', x, y, x, y, top, 0.5, h * 0.35, 0.5, true, BEAM_COL);
}
// inside dungeons: the way out up is a stone arch in a shaft of light; the way down a dark pit with a glow
function stairs(d, x, y, top, vis) {
  if (d.key === 'up') {
    const k = 'pwall';
    box(k, x, y, x - 0.42, y, top, 0.16, 1.4, 0.3, vis); box(k, x, y, x + 0.42, y, top, 0.16, 1.4, 0.3, vis); box(k, x, y, x, y, top + 1.4, 1.0, 0.2, 0.3, vis);
    beam(x, y, top, '#fff3b0', 6);
  } else {
    box('doorway', x, y, x, y, top - 0.02, 0.8, 0.05, 0.8, vis);
    beam(x, y, top - 0.5, '#ffd23f', 1.6);
  }
}

/** Surface height (world units) a creature stands on at tile (x, y). */
export function standY(x, y) {
  if (G.dg && !isSeen(x, y)) return 0;
  const d = terr(x, y);
  if (d.kind === 'liquid') return -0.12;
  if (d.kind === 'solid') return solidTop(d, x, y);
  return Math.max(0, heightAt(x, y)) * ZG;
}
function solidTop(d, x, y) {
  if (G.dg || d.key === 'wall') return WALL_H + (G.dg ? 0 : elevAt(x, y) * ZG);
  return Math.max(1.1, heightAt(x, y) * ZS);
}


const hashv = (x, y) => Math.floor(hashc(((x % WS) + WS) % WS, ((y % WS) + WS) % WS, 91) * 4);
let work = null, built = '', cx = 0, cy = 0, grassAt = '';
const SPAN = 2 * DRAW_R + 3, tall = new Uint8Array(SPAN * SPAN);
export const invalidate = (now) => { built = ''; if (now === true) work = null; };

/** Rebuild when needed: a few rows a frame while the old land stays up (all at once for the first look at a place). */
export function updateWorld(px, py, artVer) {
  const P = G.P, sig = [G.dg ? G.dg.k + G.dg.i + '|' + (G.turn >> 2) : 'ow', artVer, P.camp ? P.camp.x + ',' + P.camp.y : ''].join('|');
  if (sig === built && Math.max(Math.abs(px - cx), Math.abs(py - cy)) < (G.dg ? 1 : REBUILD) && !work) { grow(px, py); return; }
  if (!work) {
    const place = sig.split('|')[0], jump = place !== placeWas || Math.max(Math.abs(px - cx), Math.abs(py - cy)) > REBUILD * 3;
    built = sig; cx = px; cy = py; placeWas = place; work = build();
    if (jump) { grassAt = ''; while (!work.next().done); work = null; return; }
  }
  const t0 = performance.now(); let r;
  do r = work.next(); while (!r.done && performance.now() - t0 < BUDGET);
  if (r.done) work = null;
}
const BUDGET = 1.5;                                  // ms of rebuilding per frame
let placeWas = '';
function* build() {
  const P = G.P;
  const R = G.dg ? 20 : DRAW_R, sideR = R + 1;
  for (const m of meshes.values()) m.n = 0;
  for (const m of props.values()) m.n = 0;
  tall.fill(0);
  for (let y = -sideR; y <= sideR; y++) for (let x = -sideR; x <= sideR; x++) { const d = terr(cx + x, cy + y); if (d.kind === 'solid' || d.tall) tall[(y + DRAW_R + 1) * SPAN + x + DRAW_R + 1] = d.kind === 'solid' ? 2 : 1; }
  yield;
  for (let j = -R; j <= R; j++) { if (j % 3 === 0) yield; for (let i = -R; i <= R; i++) {
    const dd = i * i + j * j, x = cx + i, y = cy + j;
    if (dd > R * R || (G.dg && !isSeen(x, y))) continue;
    const d = terr(x, y);
    if (d.kind === 'none') continue;
    if (d.kind === 'liquid') { place(d.key, x, y, -1, -0.12, d.deep ? .9 : 1); continue; }
    // ambient occlusion: ground tucked in beside tall things is darker; broad patches of tone break up the flatness
    const o = (j + DRAW_R + 1) * SPAN + i + DRAW_R + 1;
    const ao = 1 - .055 * (tall[o - 1] + tall[o + 1] + tall[o - SPAN] + tall[o + SPAN]) - .025 * (tall[o - SPAN - 1] + tall[o - SPAN + 1] + tall[o + SPAN - 1] + tall[o + SPAN + 1]);
    const tone = .9 + .1 * Math.sin(x * .31 + Math.sin(y * .23) * 1.7) + .06 * hashc(x, y, 17);
    if (d.kind === 'solid') { place(d.key, x, y, -1, solidTop(d, x, y), tone); continue; }
    const top = Math.max(0, heightAt(x, y)) * ZG;
    place(d.kind === 'prop' ? (d.ground === 'auto' ? groundKey(x, y) : d.ground) : d.key, x, y, -1, top, Math.max(.45, ao) * tone);
    if (d.dd) { entrance(d, x, y, top, true); continue; }
    if (d.key === 'up' || d.key === 'down') { stairs(d, x, y, top, true); continue; }
    if (d.kind === 'prop' && dd <= (d.tall ? PROP_FAR * PROP_FAR : LOW_FAR * LOW_FAR)) (d.key === 'tree' || d.key === 'dtree' ? tree : prop)(d.key, x, y, top, d.tall ? 1.6 : .8, hashv(x, y), dd);
  } }
  yield;
  if (!G.dg && P.camp) prop('campfire', P.camp.x, P.camp.y, standY(P.camp.x, P.camp.y), .8, 0);
  for (const m of [...meshes.values(), ...props.values()]) flush(m);
}
function prop(key, x, y, z, sc, v) {
  const m = propFor(assets.sprite('prop/' + key, v), key); if (m.n >= m.cap) return;
  const r = hashc(x, y, 33), s = sc;
  M4.compose(V3.set(x, z, y), QY.setFromAxisAngle(UP, r * 6.28), SC.set(s, s, s));
  add(m, x, y, COL.setScalar(.85 + .3 * hashc(y, x, 7)));
}

function tree(key, x, y, z, sc, v, dd) {
  const dead = key === 'dtree', near = density < .5 ? 0 : density < 1 ? TREE_NEAR_MED : TREE_NEAR, far = dd > near * near, r = hashc(x, y, 33);
  const kind = dead ? Math.floor(r * DEAD_KINDS) : r > .95 ? TREE_KINDS - 1 : Math.floor(r / .95 * (TREE_KINDS - 1)), id = key + kind + far;
  let m = props.get(id);
  if (!m) { const mesh = treeMesh(kind, dead, far, PROP_CAP); mesh.frustumCulled = false; mesh.setColorAt(0, new THREE.Color(1, 1, 1)); scene.add(mesh); props.set(id, m = batch(mesh, PROP_CAP)); }
  if (m.n >= m.cap) return;
  const s = .8 + .5 * hashc(y, x, 34);
  M4.compose(V3.set(x, z, y), QY.setFromAxisAngle(UP, hashc(x, y, 35) * 6.28), SC.set(s, s * (.9 + .25 * hashc(y, x, 36)), s));
  add(m, x, y, COL.setScalar(.85 + .3 * hashc(y, x, 7)));
}

let density = 1;
export function setGrass(d) { density = d; grassAt = ''; }
function grow(px, py) {
  if (!grass) initGrass();
  const at = Math.round(px / 4) + ',' + Math.round(py / 4) + (G.dg ? 'd' : '');
  if (at === grassAt) return;
  grassAt = at; grass.n = 0;
  if (density > 0) for (let j = -GRASS_R; j <= GRASS_R; j++) for (let i = -GRASS_R; i <= GRASS_R; i++) {
    if (i * i + j * j > GRASS_R * GRASS_R) continue;
    const x = px + i, y = py + j; if (G.dg && !isSeen(x, y)) continue;
    const d = terr(x, y), k = d.kind === 'ground' ? d.key : d.kind === 'prop' && !d.dd ? (d.ground === 'auto' ? groundKey(x, y) : d.ground) : '';
    const cols = GRASSY[k]; if (!cols) continue;
    const z = Math.max(0, heightAt(x, y)) * ZG, n = Math.round(LUSH[k] * density * (.3 + 1.4 * hashc(x, y, 41)));
    for (let q = 0; q < n && grass.n < grass.cap; q++) {
      const a = hashc(x, y, 50 + q), b = hashc(x, y, 70 + q), f = k === 'grass' && hashc(x, y, 90 + q) > .93, s = .7 + .8 * hashc(x, y, 110 + q);
      M4.compose(V3.set(x - .48 + .96 * a, z, y - .48 + .96 * b), QY.setFromAxisAngle(UP, a * 9), SC.set(s, f ? s * 1.25 : s, s));
      add(grass, 0, 0, COL.set(f ? FLOWER[Math.floor(b * 5)] : cols[Math.floor(b * cols.length)]));
    }
  }
  flush(grass);
}

/** Solid height at a point, for the camera: walls, rocks, or the ground itself. */
export function coverAt(x, y) { const tx = Math.round(x), ty = Math.round(y), d = terr(tx, ty); return d.kind === 'solid' ? solidTop(d, tx, ty) : d.kind === 'none' ? WALL_H : standY(tx, ty); }

/** Tile hit by a ray (phones: tap to inspect). */
export function pickWorld(ray) {
  const all = [...meshes.values(), ...props.values()].filter(m => m.mesh.count && m.mesh.userData.key !== 'beam');
  for (const m of all) m.mesh.computeBoundingSphere();
  for (const h of ray.intersectObjects(all.map(m => m.mesh), false)) { const m = all.find(a => a.mesh === h.object); return { x: m.tiles[2 * h.instanceId], y: m.tiles[2 * h.instanceId + 1] }; }
  return null;
}
