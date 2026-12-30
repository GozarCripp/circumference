// render3d/world3d.js — the land: terrain boxes, props, grass and dungeon entrances, all instanced (one draw call per kind).
// Built around a centre tile and kept until the hero has walked REBUILD tiles from it, the terrain changes, or (in a
// dungeon) something new comes into sight. Planet curvature is in the shader (mats.js), so a step costs nothing.
import * as THREE from '../../../vendor/three.module.min.js';
import { G } from '../core/state.js';
import { on } from '../core/bus.js';
import { WS } from '../core/config.js';
import { TERRAIN, BIOME_GROUND } from '../data/terrain.js';
import { terr, isSeen, heightAt, elevAt, groundKey, biome, fbm, los } from '../world/world.js';
import { U, patch, crisp, hashc } from './mats.js';
import { landMaterial, shoreMaterial, lavaMaterial, rockMaterial, splat, splatDone, warm, shine } from './land.js';
import { ROCKY, rockGeometry } from './rocks3d.js';
import { emit as light, clearEmitters, bake, baked } from './lights3d.js';
import { propKind, propMesh, propShape } from './props3d.js';
import { initFire, setFires } from './fire3d.js';
import { initDungeon3d, wall, floor, wallTop, floorAt, massive, torchlight } from './dungeon3d.js';
import { cardMesh, photograph, CARDED } from './cards3d.js';
import { treeMesh, TREE_KINDS, DEAD_KINDS } from './trees3d.js';
import { initParts, lay, start, partsDone, clearParts, changedAt, updateParts } from './parts3d.js';
import { ease } from './monmotion.js';
import { shards } from './fracture3d.js';
import { look, halfView, SLACK } from './cull3d.js';

const DRAW_R = 44, REBUILD = 6, PROP_FAR = 34, LOW_FAR = 24, GRASS_R = 20;
const SPAN = 2 * DRAW_R + 3;                         // tiles across the maps kept of the land around you
const CAP = 8192, PROP_CAP = 2048, GRASS_CAP = 6600;
const ZG = 0.11, ZS = 0.24, WALL_H = 1.9;           // world units per height unit: ground, solid columns; wall height
export const PX = 26;                                // art pixels per world unit
/** How far the land reaches: shorter on low graphics. */
export let VIEW_FAR = DRAW_R;
export function setReach(r) { if (r !== VIEW_FAR) { VIEW_FAR = r; invalidate(true); } }
const TREE_NEAR = 15, TREE_NEAR_MED = 6;                                // tiles: beyond this a tree loses its twigs
const CARD = [22, 14, 14];                      // and beyond this it, and any bush, reed or cactus, is a picture (high, medium, low). You may come REBUILD tiles nearer before that is looked at again
export const WATER_LAYER = 1;                                          // drawn after everything else, so it can bend it

const flat = (n, y, w = 1) => new THREE.PlaneGeometry(w, w, n, n).rotateX(-Math.PI / 2).translate(0, y, 0), bankGeo = flat(4, 0, 1.006), pondGeo = flat(1, .5);           // a tile at the water's edge; the top of a tile of open water
/** Everything the land is made of, and whether its shadows have changed (shadow3d.js): n counts up, moving while a piece of it falls or slides. */
export const still = new THREE.Group(), landShade = { n: 0, moving: false };
const meshes = new Map(), props = new Map();         // terrain key / art sprite -> { mesh, n, tiles }
const boxGeo = new THREE.BoxGeometry(1, 1, 1), lavaGeo = new THREE.PlaneGeometry(1.7, 1.7).rotateX(-Math.PI / 2);   // wider than its tile: the bank is cut in the shader
export function initWorld3d(s, gl) { s.add(still); photograph(gl); initFire(s); initDungeon3d({ shape, put, emit, burn, model: propFor, part: lay }); initParts({ model: propFor, shape: id => meshes.get('#' + id), beam: () => meshFor('beam'), extra, shards: broken }); U.uLit.value = litTex; U.uGlow.value = baked; }
/** An instanced mesh of its own for a shape used only in dungeons (dungeon3d.js). */
function shape(id, geo, mat) {
  let m = meshes.get('#' + id);
  if (!m) { const mesh = new THREE.InstancedMesh(geo(), mat(), PROP_CAP); mesh.setColorAt(0, new THREE.Color(1, 1, 1)); mesh.frustumCulled = false; still.add(mesh); meshes.set('#' + id, m = batch(mesh, PROP_CAP)); }
  return m;
}
/** The shards batch m breaks into: [{ m: a small batch, mid, r }]. */
function broken(m) {
  const g = m.mesh.geometry; if (m.broken && m.broken.of === g) return m.broken;
  m.broken = shards(g, 2, 4, 2).map(({ geo, mid }) => {
    const mesh = new THREE.InstancedMesh(geo, m.mesh.material, 32), b = batch(mesh, 32); mesh.setColorAt(0, new THREE.Color(1, 1, 1)); mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; mesh.count = 0; still.add(mesh); props.set('shard' + mesh.id, b);
    geo.computeBoundingSphere(); return { m: b, mid, r: geo.boundingSphere.radius };
  });
  m.broken.of = g; return m.broken;
}
function put(m, x, y, px, h, py, sx, sy, sz, turn, col) { if (m.n >= m.cap) return; M4.compose(V3.set(px, h, py), QY.setFromAxisAngle(UP, turn), SC.set(sx, sy, sz)); add(m, x, y, col); }

/** A shaft of light: soft at its edges from every side, with slow curtains and motes climbing in it. The box is only the room it is drawn in. */
function beamMaterial() {
  const mat = patch(new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), { see: true, beam: true }), land = mat.onBeforeCompile;
  mat.onBeforeCompile = s => {
    land(s);
    s.vertexShader = 'varying vec4 vAx;\n' + s.vertexShader.replace('vW = wp.xyz;', 'vW = wp.xyz; vAx = vec4(instanceMatrix[3].xyz, instanceMatrix[1].y);');
    s.fragmentShader = 'varying vec4 vAx;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `
  { vec2 to = normalize(vAx.xz - cameraPosition.xz), ray = normalize(vW.xz - cameraPosition.xz); float off = (ray.x * to.y - ray.y * to.x) * distance(vAx.xz, cameraPosition.xz);      // how far to the side of the shaft we look
    float y = vW.y - vAx.y + vAx.w * .5, h = y / vAx.w, wide = .15 + .05 * smoothstep(1.5, 0., y), core = exp(-off * off / (wide * wide));
    float veil = .55 + .6 * n2(vec2(off * 5. + uTime * .12 + vAx.x, y * .45 - uTime * .22)) * (.7 + .6 * n2(vec2(off * 11. - uTime * .17, y * .2 + 9.)));
    vec2 q = vec2(off * 9., y * 3.2 - uTime * .9), i = floor(q), f = fract(q) - .5; float r = n2(i * 1.7 + vAx.xz), mote = step(.6, r) * smoothstep(.22, .0, length(f - .5 * vec2(r - .6, .6 - r))) * smoothstep(.45, .2, abs(off));
    float ends = smoothstep(0., .12, h) * .35 + .65; ends *= smoothstep(1., .45, h) * smoothstep(.5, .36, abs(off));
    outgoingLight *= (core * veil * .55 + mote * (.45 + .4 * sin(uTime * 3. + r * 40.))) * ends; diffuseColor.a = 1.; }
  #include <opaque_fragment>`);
  };
  return mat;
}
const EXTRA = { bed: { key: 'bed', color: '#a89a6c', kind: 'ground' }, doorway: { key: 'doorway', color: '#0b0614', kind: 'ground' } };
function meshFor(key) {
  if (key[0] === '~' && ROCKY(key.slice(1))) key = key.slice(1);            // natural rock always dissolves in front of the camera
  let m = meshes.get(key);
  if (m) return m;
  const edge = key[0] === '^';                        // '^water', '^bank': the surface and the ground at the water's edge, bent in the shader
  const see = key[0] === '~';                         // '~pwall': the same stone, but it dissolves when it blocks the camera
  const def = TERRAIN[see || edge ? key.slice(1) : key] || EXTRA[key] || { key, color: '#888', kind: 'ground' };
  const liquid = def.kind === 'liquid', isBeam = key === 'beam';
  const rocky = ROCKY(key), hot = def.hot;
  const mat = rocky ? rockMaterial(key) : hot ? lavaMaterial() : isBeam ? beamMaterial()
    : key === 'doorway' ? patch(new THREE.MeshBasicMaterial({ color: 0x0b0614 }), { see: true })
      : liquid ? patch(new THREE.MeshLambertMaterial({ color: new THREE.Color(def.color).lerp(new THREE.Color('#1f6f78'), .35), transparent: true, opacity: .86 }), { shore: edge, water: def.key === 'bogw' ? 'vec3(1.5, 1.2, 1.9)' : 'vec3(1.25, .42, .3)' })
        : edge ? shoreMaterial() : landMaterial(see ? key.slice(1) : key, def.kind === 'solid', see);
  const mesh = new THREE.InstancedMesh(rocky ? rockShape(key) : hot ? lavaGeo : edge ? bankGeo : liquid ? pondGeo : boxGeo, mat, CAP);
  mesh.setColorAt(0, new THREE.Color(1, 1, 1));
  mesh.frustumCulled = false; mesh.userData.key = key;
  mesh.castShadow = !liquid && !isBeam && !edge; mesh.receiveShadow = !isBeam;
  if (isBeam) mesh.renderOrder = 2;
  if (liquid && !hot) mesh.layers.set(WATER_LAYER);
  still.add(mesh);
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

function propFor(key, kind) {
  const id = key + kind; let m = props.get(id);
  if (!m) { props.set(id, m = plants(propMesh(key, kind, PROP_CAP, density < 1))); m.simple = density < 1; m.reshape = () => propShape(key, kind, density < 1); }
  return m;
}
/** A batch whose copies can come and go softly: each carries a mark, 1 coming, -1 going, 0 neither (mats.js, fade). */
function plants(mesh) {
  mesh.frustumCulled = false; mesh.setColorAt(0, new THREE.Color(1, 1, 1)); mesh.geometry.setAttribute('aFade', new THREE.InstancedBufferAttribute(new Float32Array(PROP_CAP), 1)); still.add(mesh);
  return Object.assign(batch(mesh, PROP_CAP), { marks: new Float32Array(PROP_CAP), now: { mat: new Float32Array(PROP_CAP * 16), col: new Float32Array(PROP_CAP * 3), marks: new Float32Array(PROP_CAP) }, keep: 0, some: false, had: false });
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
  const mesh = new THREE.InstancedMesh(cardGeometry(spr, 2, 34), patch(new THREE.MeshLambertMaterial({ map: crisp(c), alphaTest: .5 }), { sway: 1.1, push: true, thru: .8 }), GRASS_CAP);
  mesh.setColorAt(0, new THREE.Color(1, 1, 1)); mesh.frustumCulled = false; mesh.receiveShadow = true;
  still.add(mesh);
  grass = batch(mesh, GRASS_CAP);
}

/** Tall things are drawn before low ones: what they hide is then never painted at all (a fifth off a frame in a forest). */
function first(mesh) { const g = mesh.geometry; if (mesh.renderOrder || mesh.material.transparent) return; if (!g.boundingBox) g.computeBoundingBox(); mesh.renderOrder = -Math.min(9, g.boundingBox.max.y - g.boundingBox.min.y); }
/** An instanced mesh with two more buffers: the land as it is (now) and the next version, being built (mat, col, next). What can be seen of `now` is copied to the mesh: `drawn` copies, on the tiles in `at`. */
const batch = (mesh, cap) => { first(mesh); const f = k => new Float32Array(cap * k), i = k => new Int32Array(cap * k); return { mesh, cap, n: 0, shown: 0, drawn: 0, more: 0, stale: true, mat: f(16), col: f(3), next: i(2), now: { mat: f(16), col: f(3) }, tiles: i(2), at: i(2), from: i(1) }; };
function flush(m) {
  m.shown = m.n; m.stale = true;
  [m.tiles, m.next] = [m.next, m.tiles]; [m.now.mat, m.mat] = [m.mat, m.now.mat]; [m.now.col, m.col] = [m.col, m.now.col];
  if (m.marks) { [m.now.marks, m.marks] = [m.marks, m.now.marks]; m.had = m.some; }
}

// ---- only what can be seen is drawn (cull3d.js) ------------------------------------------------------------------------------
const bare = () => ({ x: 0, y: 0, span: SPAN, top: new Float32Array(SPAN * SPAN).fill(-99), wide: new Float32Array(SPAN * SPAN), rock: new Float32Array(SPAN * SPAN).fill(-99) }), sight = new Uint8Array(SPAN * SPAN), was = { x: 1e9, y: 0, z: 0, yaw: 0, half: 0, sun: 0 };
let seenLand = null, nextLand = bare(), sure = false;                         // heights of the land on screen, and of the one being built
/** How high tile (x, y) reaches, and what it hides. */
function height(o, d, x, y) {
  const solid = d.kind === 'solid', z = solid ? solidTop(d, x, y) : standY(x, y), wood = /^[db]?tree$/.test(d.key), gate = d.dd || d.key === 'portal' || d.key === 'up' || d.key === 'down';
  nextLand.top[o] = z + (gate ? 40 : wood ? 9 : G.dg ? 4 : d.kind === 'prop' ? 3.2 : solid ? .6 : 1);
  nextLand.wide[o] = gate ? 3 : wood ? 4 : 1.3;
  nextLand.rock[o] = !solid || (G.dg && !massive(x, y)) ? -99 : ROCKY(d.key) ? z * .7 : z - .1;
}
/** Leaves out of every batch what this camera cannot see. sun: the way its light comes from, if it casts shadows. */
export function cullWorld(camera, safe, sun, now) {
  const p = camera.position, r = camera.rotation, half = halfView(r.x, camera.fov, camera.aspect), s = sun ? sun.x + sun.y * 3 + sun.z * 7 : 0;
  const moved = Math.hypot(p.x - was.x, p.y - was.z, p.z - was.y) > SLACK.move * .9 || Math.abs(r.y - was.yaw) + Math.abs(half - was.half) > SLACK.turn * .9 || Math.abs(s - was.sun) > .02;
  if (seenLand && (moved || !sure)) {
    Object.assign(was, { x: p.x, y: p.z, z: p.y, yaw: r.y, half, sun: s }); sure = true;
    look(seenLand, { ...was, safe }, { x: U.uHero.value.x, y: U.uHero.value.y, bend: U.uCurve.value }, sun && { x: -sun.x / sun.y, y: -sun.z / sun.y }, sight);
    for (const m of meshes.values()) sift(m); for (const m of props.values()) sift(m); sift(grass);
  } else for (const l of [meshes, props]) for (const m of l.values()) if (m.stale) sift(m);
  moveParts(now);
}
function sift(m) {
  const { mesh, now, tiles, at, from } = m, all = mesh.userData.key === 'beam', casts = mesh.castShadow, mats = mesh.instanceMatrix, cols = mesh.instanceColor, c = DRAW_R + 1; let n = 0, same = !m.stale;
  for (let i = 0; i < m.shown; i++) {
    const v = sight[(tiles[2 * i + 1] - seenLand.y + c) * SPAN + tiles[2 * i] - seenLand.x + c];
    if (!all && v !== 1 && !(v && casts)) continue;
    if (from[n] !== i || n >= m.drawn) same = false; from[n++] = i;
  }
  if (same && n === m.drawn) return;
  if (casts) landShade.n++;
  m.stale = false; m.drawn = n; mesh.count = n; mesh.visible = n > 0; mesh.boundingSphere = null;
  const M = mats.array, C = cols.array, a = m.marks && mesh.geometry.attributes.aFade;
  for (let k = 0; k < n; k++) {
    const i = from[k]; let q = i * 16, w = k * 16; for (const e = q + 16; q < e;) M[w++] = now.mat[q++];
    C[k * 3] = now.col[i * 3]; C[k * 3 + 1] = now.col[i * 3 + 1]; C[k * 3 + 2] = now.col[i * 3 + 2]; at[2 * k] = tiles[2 * i]; at[2 * k + 1] = tiles[2 * i + 1];
    if (a) a.array[k] = m.had ? now.marks[i] : 0;
  }
  for (const [t, k] of [[mats, 16], [cols, 3], ...(a ? [[a, 1]] : [])]) { t.clearUpdateRanges(); if (n) { t.addUpdateRange(0, n * k); t.needsUpdate = true; } }
}

// ---- things that move (parts3d.js): copies added after the built ones, written anew each frame -----------------------------
const live = new Set();
function extra(m, x, y, mat, col) {
  const i = m.drawn + m.more; if (i >= m.cap) return;
  mat.toArray(m.mesh.instanceMatrix.array, i * 16); col.toArray(m.mesh.instanceColor.array, i * 3);
  m.at[2 * i] = x; m.at[2 * i + 1] = y; m.more++; live.add(m);
}
function moveParts(now) {
  for (const m of live) m.more = 0;
  updateParts(now);
  landShade.moving = live.size > 0;
  for (const m of live) {
    m.mesh.count = m.drawn + m.more; m.mesh.visible = m.mesh.count > 0;
    if (!m.more) { live.delete(m); continue; }
    for (const [a, k] of [[m.mesh.instanceMatrix, 16], [m.mesh.instanceColor, 3]]) { a.addUpdateRange(m.drawn * k, m.more * k); a.needsUpdate = true; }
  }
}
/** Takes what stands on tile (x, y) out of the land at once, both what is on screen and what is being built. Returns the pieces. */
function take(x, y, from) {
  const of = [];
  for (const [key, m] of [...props, ...meshes]) {
    const mid = meshes.get(key) === m; if (mid && key !== from && key !== '~' + from) continue;
    for (const [mat, col, tiles, n, up] of [[m.now.mat, m.now.col, m.tiles, m.shown, true], [m.mat, m.col, m.next, work ? m.n : 0]]) for (let i = 0; i < n; i++) {
      if (tiles[2 * i] !== x || tiles[2 * i + 1] !== y) continue;
      if (up) { of.push({ m, mid, mat: new THREE.Matrix4().fromArray(mat, i * 16), col: new THREE.Color().fromArray(col, i * 3) }); m.stale = true; }
      if (mid) { mat[i * 16 + 5] = 1; mat[i * 16 + 13] = -.5; } else mat.fill(0, i * 16, i * 16 + 15);          // a wall leaves its foot, or there would be a hole until the ground is built
    }
  }
  return of;
}
/** A tile changed: whatever moves because of it starts now, and the land is rebuilt behind it. */
export function changed(e) {
  invalidate(); if (!e || !G.P) return;
  const { x, y, from, to } = e; changedAt(x, y);
  if (to === 'trapd') start('spikes', x, y, x, standY(x, y), y);
  if (G.dg || !/^(tree|dtree|cactus|rock|srock|wall|pillar)$/.test(from)) return;
  if (seenLand) { const o = (y - seenLand.y + DRAW_R + 1) * SPAN + x - seenLand.x + DRAW_R + 1; if (o >= 0 && o < seenLand.rock.length) seenLand.rock[o] = -99; sure = false; }           // you can see past it now
  const of = take(x, y, from), dx = x - G.P.x, dy = y - G.P.y, L = Math.hypot(dx, dy) || 1;
  if (of.length) start(/tree|cactus/.test(from) ? 'topple' : 'crack', x, y, x, standY(x, y), y, { of, dx: dx / L, dy: dy / L || +!dx });
}

// ---- the dark over a dungeon floor you have not seen: each tile comes up out of it when its floor is first drawn ----------
const LIT = 128, lit = new Uint8Array(LIT * LIT), litTex = new THREE.DataTexture(lit, LIT, LIT, THREE.RedFormat), rising = new Map(), litAt = (x, y) => (y & LIT - 1) * LIT + (x & LIT - 1);
litTex.magFilter = litTex.minFilter = THREE.LinearFilter; litTex.wrapS = litTex.wrapT = THREE.RepeatWrapping; litTex.needsUpdate = true;
let clock = 0;
/** Tiles the finished build shows. Solid ones nobody has seen come up with their neighbours, or the edge of a wall would stay dark. */
function reveal(tiles, atOnce) {
  if (atOnce) { rising.clear(); lit.fill(0); litTex.needsUpdate = true; }
  for (const [x, y] of tiles) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
    const o = litAt(x + a, y + b); if (lit[o] || rising.has(o) || ((a || b) && (isSeen(x + a, y + b) || !/solid|none/.test(terr(x + a, y + b).kind)))) continue;
    if (atOnce) lit[o] = 255; else rising.set(o, clock + 45 * Math.min(12, Math.hypot(x - cx, y - cy)));
  }
}
/** Out of doors the same map says how much of each tile lies under leaves (mats.js: the light that falls between them). */
function shade() {
  lit.fill(0); for (const [x, y] of woods) for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const o = litAt(x + a, y + b); lit[o] = Math.min(255, lit[o] + 170 * Math.max(0, 1 - Math.hypot(a, b) / 2.9)); }
  litTex.needsUpdate = true;
}
function lift(now) {
  clock = now; if (!rising.size) return;
  for (const [o, t0] of rising) { const k = ease(0, 700, now - t0); lit[o] = 255 * k; if (k === 1) rising.delete(o); }
  litTex.needsUpdate = true;
}

// ---- placing instances ----------------------------------------------------------------------------------------------
const M4 = new THREE.Matrix4(), V3 = new THREE.Vector3(), Q = new THREE.Quaternion(), QY = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), SC = new THREE.Vector3(), COL = new THREE.Color();
function add(m, x, y, col) {
  M4.toArray(m.mat, m.n * 16); col.toArray(m.col, m.n * 3);
  m.next[2 * m.n] = x; m.next[2 * m.n + 1] = y; if (m.marks) { m.marks[m.n] = coming; if (coming) m.some = true; }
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
  ddoor5: [['basalt', 0, -0.45, -0.1, 1.5, 1.75, 0.8], ['basalt', -0.85, -0.1, -0.1, 0.7, 1.4, 0.7], ['basalt', 0.85, -0.1, -0.1, 0.7, 1.3, 0.7],     // ember gate: burnt columns between two horns
    ['crag', -0.7, 0.3, -0.1, 0.24, 2.6, 0.24], ['crag', 0.7, 0.3, -0.1, 0.24, 2.6, 0.24]],
};
const DOORWAY = { ddoor0: [0.55, 0.85, 0.51], ddoor1: [0.45, 0.75, 0.41], ddoor2: [0.8, 1.35, -0.1], ddoor3: [0.7, 0.8, 0.36], ddoor4: [0.55, 0.9, 0.51], ddoor5: [0.75, 1.15, 0.24] };   // width, height, front face (dy)
const BEAM_COL = new THREE.Color(), WIDE = 1.3, HIGH = 1.5;       // how much bigger than their plans the entrances are built
function entrance(d, x, y, top, vis) {
  for (const [k, dx, dy, z0, w, h, dd] of ENTRANCES[d.key]) box(k, x, y, x + dx * WIDE, y + dy * WIDE, top + z0 * HIGH, w * WIDE, h * HIGH, dd * WIDE, vis);
  const [dw, dh, front] = DOORWAY[d.key];
  box('doorway', x, y, x, y + front * WIDE, top + (d.key === 'ddoor1' ? 0.15 * HIGH : 0), dw * WIDE, dh * HIGH, 0.06, vis);
  beam(x, y, top, d.color, 14);
  for (const e of [-1, 1]) {                         // a brazier either side of the way in
    if (/solid|liquid/.test(terr(x + e, y + 1).kind)) continue;
    const z = standY(x + e, y + 1);
    put(propFor('torch', 1), x + e, y + 1, x + e * 1.3, z, y + 1.15, 1, 1, 1, 0, COL.setScalar(1)); burn(x + e * 1.3, y + 1.15, z + .8, 'brazier'); emit(x + e * 1.3, y + 1.15, z + 3, 'torch');
  }
  if (d.key === 'ddoor5') emit(x, y + .8, top + .9, 'lava');
}
function beam(x, y, top, color, h) { box('beam', x, y, x, y, top, 1, h, 1, true, BEAM_COL.set(color || '#ffe27a')); }
/** Surface height (world units) a creature stands on at tile (x, y). */
export function standY(x, y) {
  if (G.dg && !isSeen(x, y)) return 0;
  const d = terr(x, y);
  if (d.kind === 'liquid') return -0.12;
  if (d.kind === 'solid') return solidTop(d, x, y);
  return Math.max(0, heightAt(x, y)) * ZG + (G.dg ? floorAt(x, y) : 0);
}
function solidTop(d, x, y) {
  if (G.dg) return wallTop(x, y);
  if (d.key === 'wall') return WALL_H + elevAt(x, y) * ZG;
  return Math.max(1.1, heightAt(x, y) * ZS) + (d.key === 'crag' ? 2.4 * (fbm((x % WS + WS) % WS, (y % WS + WS) % WS, 6, 98) - .5) + .35 * hashc(x, y, 69) : 0);     // peaks and saddles along a ridge
}


/** What a tile's ground is made of. */
const under = (d, x, y) => (d.hot ? 'lava' : ROCKY(d.key) ? BIOME_GROUND[biome(x, y)] : d.kind === 'solid' ? (G.dg ? groundKey(x, y) : 'dirt') : d.kind === 'liquid' ? (d.key === 'bogw' ? 'silt' : 'bed') : d.kind === 'none' ? '' : d.key === 'vent' ? groundKey(x, y) : d.kind === 'prop' ? (d.ground === 'auto' ? groundKey(x, y) : d.ground) : d.key);
let work = null, built = '', cx = 0, cy = 0, grassAt = '', grassX = 0, grassY = 0;
const tall = new Uint8Array(SPAN * SPAN), pools = new Uint8Array(SPAN * SPAN);     // pools: 0 dry, 1 shallow, 2 deep
let lamps = [], fires = [], shown = [], woods = [];                            // lights and flames found while building; they change over with the meshes
const emit = (...a) => lamps.push(a), burn = (...a) => fires.push(a);
export const invalidate = (now) => { built = ''; if (now === true) { work = null; clearParts(); } };

/** Rebuild when needed: a few rows a frame while the old land stays up (all at once for the first look at a place). */
export function updateWorld(px, py, artVer, now) { land(px, py, artVer); grow(px, py); lift(now); settle(now); }
function land(px, py, artVer) {
  let seen = 0; if (G.dg) for (const s of G.seen) seen += s;                     // a change to a tile arrives as 'terrain'
  const P = G.P, sig = [G.dg ? G.dg.k + G.dg.i + '|' + seen : 'ow', artVer, P.camp ? P.camp.x + ',' + P.camp.y : ''].join('|');
  if (sig === built && Math.max(Math.abs(px - cx), Math.abs(py - cy)) < (G.dg ? 1 : REBUILD) && !work) return;
  if (!work) {
    const place = sig.split('|')[0], jump = place !== placeWas || Math.max(Math.abs(px - cx), Math.abs(py - cy)) > REBUILD * 3;
    built = sig; cx = px; cy = py; placeWas = place; if (jump) clearParts(); work = build(jump);
    if (jump) { grassAt = ''; while (!work.next().done); work = null; return; }
  }
  const t0 = performance.now(); let r;
  do r = work.next(); while (!r.done && performance.now() - t0 < BUDGET);
  if (r.done) work = null;
}
const BUDGET = 1.5;                                  // ms of rebuilding per frame
let placeWas = '';
// ---- plants and trees come into range, and change to their finer shape, by dissolving: the new land is drawn over the last one for a moment
const FADE = 800;                                     // ms
let coming = 0, upX = 0, upY = 0, oldX = 0, oldY = 0, inT = 0;       // the mark being placed; the centre of the land on screen, and of the one it replaced; when it did
function settle(now) {
  if (!inT) return;
  const k = U.uIn.value = Math.min(1, Math.max(0, (now - inT) / FADE)); if (k < 1) return;
  inT = 0; oldX = upX; oldY = upY;
  for (const m of props.values()) if (m.had) { m.shown = m.keep; m.had = false; m.stale = true; }
}
function* build(jump) {
  const P = G.P;
  const R = G.dg ? 21 : VIEW_FAR, sideR = R + 1;
  for (const m of meshes.values()) m.n = 0;
  for (const m of props.values()) { m.n = 0; m.some = false; }
  const same = cx === upX && cy === upY, ox = jump || G.dg ? cx : same ? oldX : upX, oy = jump || G.dg ? cy : same ? oldY : upY, going = [], fine = (density < .5 ? 0 : density < 1 ? TREE_NEAR_MED : TREE_NEAR) ** 2, cards = CARD[density < .5 ? 2 : density < 1 ? 1 : 0] ** 2, level = q => (q > cards ? 2 : q > fine ? 1 : 0);
  nextLand.top.fill(-99); nextLand.rock.fill(-99); nextLand.x = cx; nextLand.y = cy; tall.fill(0); pools.fill(0); lamps = []; fires = []; shown = []; woods = [];
  for (let y = -sideR; y <= sideR; y++) for (let x = -sideR; x <= sideR; x++) { const d = terr(cx + x, cy + y); if (d.kind === 'solid' || d.tall) tall[(y + DRAW_R + 1) * SPAN + x + DRAW_R + 1] = d.kind === 'solid' ? 2 : 1; splat(cx + x, cy + y, G.dg && (!isSeen(cx + x, cy + y) || massive(cx + x, cy + y)) ? '' : under(d, cx + x, cy + y), wade(d) / 2); if (!G.dg) pools[(y + DRAW_R + 1) * SPAN + x + DRAW_R + 1] = wade(d); if (G.dg) shine(cx + x, cy + y, torchlight(cx + x, cy + y)); if (d.key === 'crust') warm(cx + x, cy + y, .3); }
  for (let y = -sideR; y <= sideR; y++) for (let x = -sideR; x <= sideR; x++) if (terr(cx + x, cy + y).hot && !(G.dg && !isSeen(cx + x, cy + y))) melt(cx + x, cy + y);
  yield;
  for (let j = -R; j <= R; j++) { if (j % 3 === 0) yield; for (let i = -R; i <= R; i++) {
    const dd = i * i + j * j, x = cx + i, y = cy + j;
    if (G.dg ? !isSeen(x, y) : dd > R * R) continue;
    const d = terr(x, y);
    if (d.kind === 'none') continue;
    if (G.dg) shown.push([x, y]);
    height((j + DRAW_R + 1) * SPAN + i + DRAW_R + 1, d, x, y);
    if (G.dg && (d.hot || d.kind === 'liquid')) floor(d, x, y, 1);                // the arch over a pool
    if (d.hot) { lava(d.key, x, y); continue; }
    const edge = !G.dg && shore(x, y);
    if (edge && d.kind === 'liquid') { bank(x, y, .95, d.key); continue; }
    if (d.kind === 'liquid') { place(d.key, x, y, -1, -0.12, d.deep ? .9 : 1); place('bed', x, y, -1.5, d.deep ? -.98 : -.5, d.deep ? .7 : .95); continue; }
    // ambient occlusion: ground tucked in beside tall things is darker; broad patches of tone break up the flatness
    const o = (j + DRAW_R + 1) * SPAN + i + DRAW_R + 1;
    const ao = 1 - .055 * (tall[o - 1] + tall[o + 1] + tall[o - SPAN] + tall[o + SPAN]) - .025 * (tall[o - SPAN - 1] + tall[o - SPAN + 1] + tall[o + SPAN - 1] + tall[o + SPAN + 1]);
    const tone = .9 + .1 * Math.sin(x * .31 + Math.sin(y * .23) * 1.7) + .06 * hashc(x, y, 17);
    if (ROCKY(d.key) && !G.dg) { rock(d.key, x, y, tone); continue; }
    if (d.kind === 'solid') { const own = G.dg && wall(d, x, y, tone); if (own !== 'none') place(own ? groundKey(x, y) : (G.dg ? '~' : '') + d.key, x, y, -1, own ? 0 : solidTop(d, x, y), tone); continue; }
    const top = G.dg ? standY(x, y) : Math.max(0, heightAt(x, y)) * ZG, dim = Math.max(.45, ao) * tone;
    if (edge && !top) bank(x, y, dim); else place(under(d, x, y), x, y, -1, top, dim);
    if (G.dg) floor(d, x, y, tone);
    if (d.key === 'ash' && dd < LOW_FAR * LOW_FAR && hashc(x, y, 61) > .9) rubble(x, y, top);
    if (d.dd) { entrance(d, x, y, top, true); continue; }
    if (d.key === 'portal' && G.dg) continue;
    if (d.key === 'portal') { beam(x, y, top, d.color, 3); continue; }
    if (d.key === 'up' || d.key === 'down' || d.key === 'torch') continue;
    if (d.kind !== 'prop') continue;
    const wood = /^[db]?tree$/.test(d.key), far = (wood ? R : d.tall ? PROP_FAR : LOW_FAR) ** 2, was = (x - ox) ** 2 + (y - oy) ** 2, put = wood ? tree : prop, plain = wood ? level(dd) : CARDED.test(d.key) && dd > cards ? 2 : 0, plainWas = wood ? level(was) : CARDED.test(d.key) && was > cards ? 2 : 0;
    if (d.key === 'tree') woods.push([x, y]);
    if (dd <= far) { coming = was <= far && plain === plainWas ? 0 : 1; put(d.key, x, y, top, plain); coming = 0; }
    if (was <= far && (wood || plain !== plainWas || density >= .5) && (dd > far || plain !== plainWas)) going.push([put, d.key, x, y, top, plainWas]);
  } }
  yield;
  if (!G.dg && P.camp) { const { x, y } = P.camp, z = standY(x, y); prop('campfire', x, y, z); burn(x, y, z + .06, 'campfire'); emit(x, y, z + 1, 'torch'); }
  for (const m of props.values()) m.keep = m.n;
  coming = -1; for (const [put, ...a] of going) put(...a); coming = 0;                // last in their batches, so they can be let go of without a rebuild
  for (const m of [...meshes.values(), ...props.values()]) flush(m);
  [seenLand, nextLand] = [nextLand, seenLand || bare()]; sure = false;
  if (jump || G.dg) { inT = 0; U.uIn.value = 1; oldX = cx; oldY = cy; } else if (!same) { inT = clock; U.uIn.value = 0; oldX = ox; oldY = oy; }
  upX = cx; upY = cy;
  splatDone(); partsDone(); reveal(shown, jump); if (!G.dg) shade();
  clearEmitters(); for (const l of lamps) light(...l); if (G.dg) bake(los); setFires(fires);
}
// ---- the water's edge: every tile within a step of the line is a bent patch of ground with water over it, and the line is where the two meet ----
const wade = d => (d.kind !== 'liquid' || d.hot ? 0 : d.deep ? 2 : 1);
function shore(x, y) { const o = (y - cy + DRAW_R + 1) * SPAN + x - cx + DRAW_R + 1, k = pools[o]; for (const e of ROUND) if (pools[o + e] !== k) return true; return false; }
/** Whether tile (x, y) is bent into a bank. */
export const banked = (x, y) => !G.dg && shore(x, y);
const ROUND = [-1, 1, -SPAN, SPAN, -SPAN - 1, -SPAN + 1, SPAN - 1, SPAN + 1];
function bank(x, y, tone, water) {
  if (!water) for (const e of ROUND) { const j = Math.round(e / SPAN), d = terr(x + e - j * SPAN, y + j); if (wade(d)) { water = d.key; break; } }
  for (const [key, k] of [['^bank', tone], ['^' + water, 1]]) { const m = meshFor(key); if (m.n < m.cap) { M4.makeTranslation(x, 0, y); add(m, x, y, COL.setScalar(k)); } }
}
// ---- hell and the ridges --------------------------------------------------------------------------------------------
/** Lava at (x, y): the way it runs (along the river, as the noise that carved it lies), and the ground it warms. */
function melt(x, y) {
  const f = (a, b) => fbm((a + WS) % WS, (b + WS) % WS, 40, 95), ax = (x % WS + WS) % WS, ay = (y % WS + WS) % WS;
  warm(x, y, 1, Math.atan2(f(ax + 1, ay) - f(ax - 1, ay), f(ax, ay - 1) - f(ax, ay + 1)));
  for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) { const k = 1.05 - Math.hypot(i, j) * .29; if (k > 0) warm(x + i, y + j, k); }
}
function lava(key, x, y) {
  place('crust', x, y, -1, 0, .9);
  const m = meshFor(key); if (m.n >= m.cap) return;
  M4.compose(V3.set(x, .025, y), Q, SC.setScalar(1)); add(m, x, y, COL.setScalar(1));
  emit(x, y, .9, 'lava');
}
const STONE = [[1.25, 1.3, 1.1], [1.15, 1.2, 1.05], [1.4, 1.36, 1.32], [1.5, 1.6, 1.75], [2, 1.5, 1.08], [.85, .6, .58]];     // ridge rock takes after the land it stands in
const girth = (key, x, y) => 1 + (key === 'crag' ? .5 : .16) * hashc(x, y, 62);
/** How far a rock's side is from the middle of its tile: a boulder bulges out over its edge. */
export const sideOf = (x, y) => { const { key } = terr(x, y); return ROCKY(key) ? .74 * girth(key, x, y) : .5; };
function rock(key, x, y, tone) {
  const top = solidTop(terr(x, y), x, y), m = meshFor(key), k = key === 'crag' ? STONE[biome(x, y)] : [2, 1.7, 1.75], foot = elevAt(x, y) * ZG, s = girth(key, x, y);
  if (!G.dg && !foot && shore(x, y)) bank(x, y, .6); else place(BIOME_GROUND[biome(x, y)], x, y, -1, foot, .6);
  if (m.n >= m.cap) return;
  M4.compose(V3.set(x + .14 * (hashc(x, y, 63) - .5), (top - .2) / 2, y + .14 * (hashc(x, y, 64) - .5)), QY.setFromAxisAngle(UP, hashc(x, y, 65) * 6.28), SC.set(s, top + .2, s));
  add(m, x, y, COL.setRGB(k[0] * tone, k[1] * tone, k[2] * tone));
}
/** Broken stubs of burnt rock lying about. */
function rubble(x, y, z) {
  const m = meshFor('basalt'); if (m.n >= m.cap) return;
  const s = .3 + .35 * hashc(x, y, 66), h = .12 + .3 * hashc(x, y, 67);
  M4.compose(V3.set(x + .4 * (hashc(x, y, 63) - .5), z + h / 2 - .05, y + .4 * (hashc(x, y, 64) - .5)), QY.setFromAxisAngle(UP, hashc(x, y, 65) * 6.28), SC.set(s, h, s));
  add(m, x, y, COL.setScalar(1.5 + .5 * hashc(x, y, 68)));
}
const cardFor = (id, leafy = false) => props.get(id + 'card') || (props.set(id + 'card', plants(cardMesh(id, leafy, PROP_CAP))), props.get(id + 'card'));
const BUILT = /^(dlock|dopen|chest|trapd?|pdoor|dkey)$/;          // made by hand: square to the walls, all one size
function prop(key, x, y, z, level) {
  const r = hashc(x, y, 33), kind = propKind(key, r); if (kind < 0) return;
  const m = level ? cardFor(key + kind) : propFor(key, kind); if (m.n >= m.cap) return;
  const built = BUILT.test(key), s = built ? 1 : .85 + .35 * hashc(y, x, 34), turn = !built ? hashc(x, y, 35) * 6.28 : /^d(lock|open)$/.test(key) && !(terr(x - 1, y).kind === 'solid' && terr(x + 1, y).kind === 'solid') ? Math.PI / 2 : 0;
  M4.compose(V3.set(x, z, y), QY.setFromAxisAngle(UP, turn), SC.setScalar(s));
  add(m, x, y, COL.setScalar(built ? 1 : .85 + .3 * hashc(y, x, 7)));
  if (key === 'chest') { const f = G.dg && G.dg.floors[G.dg.i]; lay('lid', x, y, x, z, y, turn, () => !!f && (!!f.looted || robbed.has(f))); }
  if (key === 'dlock' || key === 'dopen') lay('leaf', x, y, x, z, y, turn, () => terr(x, y).key === 'dopen');
  if (key === 'trapd') lay('spikes', x, y, x, z, y, turn, () => true);
}
const robbed = new WeakSet();                        // a guest in co-op is told of the chest, but not that the floor is looted
on('chest', () => { if (G.dg) robbed.add(G.dg.floors[G.dg.i]); });

function tree(key, x, y, z, level) {
  const dead = key !== 'tree', r = hashc(x, y, 33);
  const kind = dead ? Math.floor(r * DEAD_KINDS) : r > .95 ? TREE_KINDS - 1 : Math.floor(r / .95 * (TREE_KINDS - 1)), id = (dead ? 'dtree' : key) + kind + level;
  let m = level > 1 ? cardFor((dead ? 'dtree' : 'tree') + kind, true) : props.get(id);
  if (!m) props.set(id, m = plants(treeMesh(kind, dead, level, PROP_CAP)));
  if (m.n >= m.cap) return;
  const s = .8 + .5 * hashc(y, x, 34);
  M4.compose(V3.set(x, z, y), QY.setFromAxisAngle(UP, hashc(x, y, 35) * 6.28), SC.set(s, s * (.9 + .25 * hashc(y, x, 36)), s));
  COL.setScalar(.85 + .3 * hashc(y, x, 7)); if (key === 'btree') COL.multiplyScalar(.28);                 // burnt black
  add(m, x, y, COL);
}

const nearWater = (x, y) => { for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) if (wade(terr(x + i, y + j))) return true; return false; };
let density = 1;
export function setGrass(d) { density = d; grassAt = ''; for (const [k, m] of meshes) if (ROCKY(k)) m.mesh.geometry = rockShape(k); for (const m of props.values()) if (m.reshape && m.simple !== density < 1) { const old = m.mesh.geometry; m.simple = density < 1; (m.mesh.geometry = m.reshape()).setAttribute('aFade', old.attributes.aFade); old.dispose(); } }
/** Natural rock, in half the triangles below high graphics. */
const rockShape = key => { const id = key + (density < 1); if (!rockGeos[id]) rockGeos[id] = rockGeometry(key, density < 1); return rockGeos[id]; }, rockGeos = {};
function grow(px, py) {
  if (!grass) initGrass();
  const at = G.dg ? 'd' : 'o';                        // every 2 tiles, or the edge would reach the blades still full grown (mats.js, PUSH)
  if (at === grassAt && Math.max(Math.abs(px - grassX), Math.abs(py - grassY)) < 2) return;
  grassAt = at; grassX = px; grassY = py; grass.n = 0;
  if (density > 0) for (let j = -GRASS_R; j <= GRASS_R; j++) for (let i = -GRASS_R; i <= GRASS_R; i++) {
    if (i * i + j * j > GRASS_R * GRASS_R) continue;
    const x = px + i, y = py + j; if (G.dg && !isSeen(x, y)) continue;
    const d = terr(x, y), k = d.kind === 'ground' ? d.key : d.kind === 'prop' && !d.dd ? (d.ground === 'auto' ? groundKey(x, y) : d.ground) : '';
    const cols = GRASSY[k]; if (!cols) continue;
    const z = Math.max(0, heightAt(x, y)) * ZG, n = Math.round(LUSH[k] * density * (.3 + 1.4 * hashc(x, y, 41))), w = !G.dg && nearWater(x, y) ? .5 : .96;          // on a bank, blades keep to the level middle of the tile
    for (let q = 0; q < n && grass.n < grass.cap; q++) {
      const a = hashc(x, y, 50 + q), b = hashc(x, y, 70 + q), f = k === 'grass' && hashc(x, y, 90 + q) > .93, s = .7 + .8 * hashc(x, y, 110 + q);
      M4.compose(V3.set(x + w * (a - .5), z, y + w * (b - .5)), QY.setFromAxisAngle(UP, a * 9), SC.set(s, f ? s * 1.25 : s, s));
      add(grass, x, y, COL.set(f ? FLOWER[Math.floor(b * 5)] : cols[Math.floor(b * cols.length)]));
    }
  }
  flush(grass); sure = false;
}

/** Solid height at a point, for the camera: walls, rocks, or the ground itself. */
export function coverAt(x, y) { const tx = Math.round(x), ty = Math.round(y), d = terr(tx, ty); return d.kind === 'solid' ? (G.dg ? wallTop(tx, ty, true) : solidTop(d, tx, ty)) : d.kind === 'none' ? WALL_H : standY(tx, ty); }

/** Tile hit by a ray (phones: tap to inspect). */
export function pickWorld(ray) {
  const all = [...meshes.values(), ...props.values()].filter(m => m.mesh.count && m.mesh.userData.key !== 'beam');
  for (const m of all) m.mesh.computeBoundingSphere();
  for (const h of ray.intersectObjects(all.map(m => m.mesh), false)) { const m = all.find(a => a.mesh === h.object); return { x: m.at[2 * h.instanceId], y: m.at[2 * h.instanceId + 1] }; }
  return null;
}
