// render3d/sparks3d.js — spells, potions, sparks and chips as particles in the world. render/fx.js sends its bursts here in the 3D view.
// One draw call. A particle is written once, at birth; the shader then works out where it is from its age, so the count costs the CPU nothing.
// It is drawn after the water, with depth: walls hide it, distance shrinks it, bright colours bloom (post.js). Its light comes from lights3d.js.
import * as THREE from '../../../vendor/three.module.min.js';
import { enemyById } from '../data/bestiary.js';
import { STILL } from '../render/fx.js';
import { U } from './mats.js';
import { flash } from './lights3d.js';
import { WATER_LAYER } from './world3d.js';

const CAP = 1400, F = 24, PX = 1 / 26;                              // particles alive at most; numbers each; world units per art pixel of fx.js
const SPARK = 0, PUFF = 1, FLAME = 2, RING = 3, ARC = 4, CARD = 5, COLUMN = 6;
const HOME = 1, FOLLOW = 2;                                         // flies to the hero; stays with the hero
const GOLD = ['#ffd23f', '#ffb020', '#fff0b0'], FIRE = ['#ffd23f', '#ff8a1c', '#ff5a1a'], GREEN = ['#7dff8a', '#c8ffd0', '#38e060'], VENOM = ['#99ff55', '#3fd46b', '#c8ff9a'], BLUE = ['#5a9cff', '#8fd3ff', '#3f6cff'], VIOLET = ['#8f7bff', '#b79bff', '#5b8cff'], WARP = ['#7a8cff', '#8fd3ff', '#a070ff', '#ff7ac8'], STEEL = ['#fff3c8', '#ffc860', '#ff9a30'];
const rnd = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.floor(Math.random() * a.length)], TAU = Math.PI * 2, C = new THREE.Color();
const buf = new THREE.InstancedInterleavedBuffer(new Float32Array(CAP * F), F).setUsage(THREE.DynamicDrawUsage), A = buf.array;
let mesh = null, next = 0, high = 0, clock = 0, last = 0, dirty = false, amb = 1, place = (x = 0, y = 0) => [x, y, 0, 0];
const uNow = { value: 0 }, uFeet = { value: 0 };

/** One particle. x, y in tiles, z height; o.. where it starts from there, v.. its speed, g gravity, drag, turn (radians/s round x, y), size (half its width),
 *  tall (height for its width), glow 0 = lit like the ground, else how bright; cover: how much it hides; wait: seconds until it appears. */
function put(s, x, y, z, { ox = 0, oy = 0, oz = 0, vx = 0, vy = 0, vz = 0, g = 0, drag = 0, turn = 0, life = .6, size = .04, tall = 1, col = '#fff', glow = 2, cover = .75, wait = 0, mode = 0, tw = 0, floor = -99 } = {}) {
  if (high < CAP) next = high++; else next = (next + 1) % CAP;      // full: the oldest goes
  const i = next * F, k = glow || amb, born = clock + wait; C.set(col);
  A[i] = x; A[i + 1] = z; A[i + 2] = y; A[i + 3] = born;
  A[i + 4] = ox; A[i + 5] = oz; A[i + 6] = oy; A[i + 7] = turn;
  A[i + 8] = vx; A[i + 9] = vz; A[i + 10] = vy; A[i + 11] = g;
  A[i + 12] = life; A[i + 13] = size; A[i + 14] = drag; A[i + 15] = s;
  A[i + 16] = C.r * k; A[i + 17] = C.g * k; A[i + 18] = C.b * k; A[i + 19] = cover;
  A[i + 20] = Math.random() * 97; A[i + 21] = floor; A[i + 22] = tall; A[i + 23] = mode + (tw ? .5 : 0);
  last = Math.max(last, born + life); dirty = true;
}
/** n of them, thrown outward at up to `speed`, `up` faster. */
function spray(s, n, x, y, z, speed, o, cols) {
  for (let i = 0; i < n; i++) { const a = rnd(0, TAU), k = speed * rnd(.35, 1); put(s, x, y, z, { ...o, vx: Math.cos(a) * k + (o.vx || 0), vy: Math.sin(a) * k + (o.vy || 0), vz: rnd(-.4, 1) * speed * .7 + (o.vz || 0), life: o.life * rnd(.7, 1.25), size: o.size * rnd(.7, 1.3), col: pick(cols) }); }
}
const glare = o => { if (!STILL) flash(o); };
const ring = (x, y, z, size, life, col, o) => put(RING, x, y, z + .06, { size, life, col, glow: 1.1, cover: .1, ...o });
/** Motes winding up round somebody. mode FOLLOW: x, y, z count from the hero. */
function helix(n, x, y, z, cols, mode, o) { for (let i = 0; i < n; i++) { const a = i * 2.4, r = rnd(.28, .5); put(SPARK, x, y, z, { ox: Math.cos(a) * r, oy: Math.sin(a) * r, oz: rnd(0, .3), vz: rnd(.7, 1.5), turn: 3.2, life: rnd(.7, 1.1), size: rnd(.022, .045), wait: i / n * .5, col: pick(cols), glow: 1.9, tw: 1, mode, ...o }); } }

/** Something thrown: no body, only what it leaves behind, so the head is where the youngest flames are. */
function bolt(from, to, venom, slow = 1) {
  const [x0, y0, z0] = place(from.x, from.y), [x1, y1, z1] = place(to.x, to.y), d = Math.hypot(x1 - x0, y1 - y0), T = (d < .5 ? .13 : .24) * slow, n = Math.min(44, 8 + Math.round(d * 7)), up = venom ? .7 : .12, late = .09, hand = venom ? 1.15 : 1;              // the hand is still on its way
  for (let i = 0; i < n; i++) {
    const f = (i + 1) / n, x = x0 + (x1 - x0) * f, y = y0 + (y1 - y0) * f, z = z0 + hand + (z1 - z0 + .6 - hand) * f + Math.sin(f * Math.PI) * up, o = { ox: rnd(-.05, .05), oy: rnd(-.05, .05), oz: rnd(-.05, .05), vx: (x1 - x0) * 1.2, vy: (y1 - y0) * 1.2, drag: 5, wait: f * T + late };
    put(venom ? PUFF : FLAME, x, y, z, { ...o, vz: .3, life: rnd(.2, .42), size: rnd(.12, .2), col: venom ? pick(VENOM) : '#fff', glow: venom ? 1.3 : 1 });
    if (i % 2) put(SPARK, x, y, z, { ...o, vx: o.vx * .4 + rnd(-.7, .7), vy: o.vy * .4 + rnd(-.7, .7), vz: rnd(-.4, 1), g: 4, life: rnd(.3, .6), size: .025, col: pick(venom ? VENOM : FIRE), glow: 3 });
  }
  if (venom) cloud(x1, y1, z1, T + late); else blaze(x1, y1, z1, T + late);
  glare({ x: x0, y: y0, z: z0 + 1, x2: x1, y2: y1, z2: z1 + 1.1, fly: T * 1000, ms: T * 1000 + (venom ? 1100 : 480), col: venom ? 0x7dff50 : 0xff8a30, power: venom ? 12 : 34, reach: 8 });
}
function blaze(x, y, z, wait) {
  const o = { wait, drag: 3.5 };
  spray(FLAME, 11, x, y, z + .5, 2.6, { ...o, vz: .7, life: .5, size: .3, glow: 1 }, ['#fff']);
  spray(SPARK, 22, x, y, z + .55, 5, { wait, drag: 1.4, g: 7, vz: 1.4, life: .7, size: .032, glow: 3.4, floor: z + .02 }, FIRE);
  ring(x, y, z, 1.15, .38, '#ff8a30', { wait });
}
function cloud(x, y, z, wait) {
  spray(PUFF, 14, x, y, z + .4, 1.5, { wait, drag: 2.2, vz: .35, life: 1.7, size: .48, glow: .55, cover: .5 }, ['#6fbf3a', '#4f9a36', '#9ad860']);
  spray(SPARK, 12, x, y, z + .3, .8, { wait, drag: 1.5, vz: .7, life: 1.1, size: .045, glow: 1.8, tw: 1 }, VENOM);
  spray(CARD, 7, x, y, z + .5, 3, { wait, g: 9, vz: 1.4, life: .8, size: .03, glow: 1, cover: 1, floor: z + .02 }, ['#bfe8c0', '#e8ffe8']);      // the bottle
}
function warp(x, y, z, cols, down) {
  put(COLUMN, x, y, z, { size: .5, tall: 5.5, life: .75, col: cols[0], glow: .7, cover: .1 });
  for (let i = 0; i < 30; i++) { const a = rnd(0, TAU), r = rnd(.1, .5); put(SPARK, x, y, z, { ox: Math.cos(a) * r, oy: Math.sin(a) * r, oz: down ? rnd(1.6, 2.8) : rnd(0, 1.3), vz: down ? -rnd(2, 3.6) : rnd(1.6, 3.6), turn: down ? -3 : 3, life: rnd(.5, .85), size: rnd(.025, .045), col: pick(cols), glow: 2, tw: 1, floor: z + .02 }); }
  for (let i = 0; i < 6; i++) { const a = i * 1.05, r = rnd(.35, .6); put(ARC, x, y, z, { ox: Math.cos(a) * r, oy: Math.sin(a) * r, oz: .05, vx: Math.cos(a + 1.5) * r, vy: Math.sin(a + 1.5) * r, vz: rnd(.9, 1.7), life: rnd(.18, .4), wait: rnd(0, .3), size: .2, col: pick(cols), glow: 1.5, cover: .4 }); }      // the air tears
  ring(x, y, z, 1.3, .55, cols[0]);
  glare({ x, y, z: z + 1.3, col: 0x8fb0ff, power: 14, reach: 8, ms: 650 });
}

// ---- what fx.js calls: tiles in, effects out ------------------------------------------------------------------------------------------
export const spells = {
  bolt, burn(t, m) { const [x, y, z] = place(t.x, t.y), wait = m ? .2 : 0; for (let i = 0; i < 10; i++) { const a = rnd(0, TAU); put(FLAME, x, y, z, { ox: Math.cos(a) * .28, oy: Math.sin(a) * .28, oz: rnd(.05, .6), vz: rnd(.6, 1.3), life: rnd(.35, .7), size: rnd(.12, .22), wait: wait + rnd(0, .3), glow: 1 }); } },
  ember(m) { const [x, y, z] = place(m.x, m.y), o = { ox: rnd(-.25, .25), oy: rnd(-.25, .25), oz: rnd(.1, .7) }; put(FLAME, x, y, z, { ...o, vz: rnd(.6, 1.1), life: rnd(.4, .7), size: rnd(.12, .2), glow: 1 }); put(SPARK, x, y, z, { ...o, vx: rnd(-.4, .4), vy: rnd(-.4, .4), vz: rnd(1, 2), life: rnd(.5, .9), size: .02, col: pick(FIRE), glow: 3 }); },
  /** t: somebody else, who is healed where they stand. Without: the hero, whom it follows. */
  heal(t) {
    const [x, y, z] = t ? place(t.x, t.y) : place(), a = t ? [x, y, z] : [0, 0, 0], mode = t ? 0 : FOLLOW;
    helix(26, ...a, GREEN, mode); put(COLUMN, ...a, { size: .45, tall: 4.4, life: 1, col: '#4fe872', glow: .55, cover: .05, mode });
    ring(...a, .95, .8, '#4fe872', { mode }); glare({ x, y, z: z + 1.3, col: 0x7dff9a, power: 12, reach: 6, ms: 900 });
  },
  level() {
    helix(44, 0, 0, 0, [...GOLD, '#ff7ac8'], FOLLOW); put(COLUMN, 0, 0, 0, { size: .62, tall: 5, life: 1.4, col: '#ffb030', glow: .55, cover: .05, mode: FOLLOW });
    ring(0, 0, 0, 1.7, .8, '#ffd23f', { mode: FOLLOW }); ring(0, 0, 0, 2.6, 1, '#ff7ac8', { mode: FOLLOW, wait: .16 });
    const [x, y, z] = place(); spray(SPARK, 26, x, y, z + 1, 2.6, { drag: .6, g: 4.5, vz: 2.8, life: 1.1, size: .032, glow: 2.6, floor: z + .02 }, GOLD);
    glare({ x, y, z: z + 1.6, col: 0xffc050, power: 16, reach: 9, ms: 1100 });
  },
  root(t) {
    const [x, y, z] = place(t.x, t.y);
    for (let i = 0; i < 8; i++) { const a = i * .785 + rnd(-.2, .2), r = rnd(.42, .6); put(ARC, x, y, z - .05, { ox: Math.cos(a) * r, oy: Math.sin(a) * r, vx: -Math.cos(a) * r * .75, vy: -Math.sin(a) * r * .75, vz: rnd(.5, .95), life: rnd(1.3, 1.8), wait: rnd(0, .15), size: .34, col: pick(['#8a6844', '#6E5238', '#5f9a3a']), glow: 0, cover: 1 }); }      // roots, out of the ground and over it
    spray(CARD, 14, x, y, z + .05, 1.6, { g: 8, vz: 2.2, life: .9, size: .05, glow: 0, cover: 1, floor: z + .02 }, ['#6E5238', '#4a3a28', '#5FA83A']);
  },
  mez(t) { const [x, y, z] = place(t.x, t.y); for (let i = 0; i < 22; i++) { const a = rnd(0, TAU), r = rnd(.35, .6); put(SPARK, x, y, z, { ox: Math.cos(a) * r, oy: Math.sin(a) * r, oz: rnd(.4, 1.2), turn: rnd(3, 5) * (i % 2 ? 1 : -1), vz: .15, life: rnd(.8, 1.4), size: rnd(.03, .055), col: pick(VIOLET), glow: 3, tw: 1 }); } ring(x, y, z, .9, .9, '#8f7bff'); glare({ x, y, z: z + 1.4, col: 0x9a80ff, power: 14, reach: 6, ms: 900 }); },
  stun(t) {      // a jolt, and then stars
    const [x, y, z] = place(t.x, t.y);
    for (let i = 0; i < 7; i++) { const a = rnd(0, TAU), b = a + rnd(1, 2.4); put(ARC, x, y, z, { ox: Math.cos(a) * .4, oy: Math.sin(a) * .4, oz: rnd(.1, .8), vx: Math.cos(b) * .75, vy: Math.sin(b) * .75, vz: rnd(-.2, .7), life: rnd(.12, .26), wait: rnd(0, .28), size: .2, col: pick(['#fff2a0', '#cfe4ff']), glow: 2.4, cover: .4 }); }
    for (let i = 0; i < 5; i++) put(SPARK, x, y, z, { ox: Math.cos(i * 1.257) * .34, oy: Math.sin(i * 1.257) * .34, oz: 1.15, turn: 5, life: 1.1, size: .06, col: '#ffd23f', glow: 2.6 });
  },
  sow(t) { const [x, y, z, face] = t ? place(t.x, t.y) : place(), bx = Math.sin(face), by = Math.cos(face); for (let i = 0; i < 20; i++) { const s = rnd(-.45, .45), k = rnd(4, 7); put(SPARK, x, y, z, { ox: by * s, oy: -bx * s, oz: rnd(.1, 1.2), vx: bx * k, vy: by * k, life: rnd(.25, .45), wait: rnd(0, .25), size: .03, col: pick(GOLD), glow: 2.4 }); } spray(PUFF, 6, x, y, z + .1, 1.2, { drag: 2, life: .7, size: .2, glow: 0, cover: .35 }, ['#cfc4b0']); },
  gate(from, to) { warp(...place(from.x, from.y), BLUE, false); if (Math.hypot(to.x - from.x, to.y - from.y) > 1) warp(...place(to.x, to.y), BLUE, true); },
  tele(from, to) { if (from) warp(...place(from.x, from.y), WARP, false); if (to) warp(...place(to.x, to.y), WARP, true); },
  poison(t, m) { const [x, y, z] = place(t.x, t.y), wait = m ? .25 : 0; spray(PUFF, 7, x, y, z + .4, .8, { wait, drag: 2, vz: .4, life: 1.2, size: .3, glow: .6, cover: .4 }, ['#6fbf3a', '#9ad860']); spray(SPARK, 8, x, y, z + .4, .5, { wait, drag: 1, vz: .7, life: .9, size: .04, glow: 1.8 }, VENOM); },
  venom: (from, to) => bolt(from, to, true, 1.2),
  /** r: tiles to the edge of the blast. A flash and a ball of fire, a stem that climbs, a cap that rolls outward, and two walls of dust along the ground. */
  nuke(t, r) {
    const [x, y, z] = place(t.x, t.y);
    ring(x, y, z, r * 1.25, .55, '#fff3b0', { glow: 3 }); ring(x, y, z, r * 1.1, 1, '#ff7a2a', { wait: .06 }); ring(x, y, z, r, 1.7, '#b0a498', { glow: 0, cover: .5, wait: .12 });
    spray(FLAME, 16, x, y, z + .9, 6, { drag: 3, vz: 1.2, life: 1, size: .95, glow: .6, cover: .85 }, ['#fff']);
    for (let i = 0; i < 14; i++) put(FLAME, x, y, z + .3, { ox: rnd(-.3, .3), oy: rnd(-.3, .3), vz: rnd(3, 6.5), drag: 1.1, life: rnd(1.2, 1.9), size: rnd(.5, .85), wait: .05 + i * .035, glow: .55, cover: .85 });
    for (let i = 0; i < 20; i++) { const a = i * .628, k = rnd(1.2, 2.4); put(FLAME, x, y, z + 3.9, { ox: Math.cos(a) * .4, oy: Math.sin(a) * .4, vx: Math.cos(a) * k, vy: Math.sin(a) * k, vz: rnd(.3, 1.1), drag: .9, life: rnd(1.4, 2.2), size: rnd(.7, 1.1), wait: .4 + rnd(0, .3), glow: .5, cover: .85 }); }
    for (let i = 0; i < 26; i++) { const a = i * .242, k = r * rnd(1.1, 1.5); put(PUFF, x, y, z + .3, { vx: Math.cos(a) * k, vy: Math.sin(a) * k, vz: rnd(.1, .6), drag: 1.5, life: rnd(1.1, 1.8), size: rnd(.6, 1), wait: .1, col: pick(['#b8aa98', '#8c8078']), glow: 0, cover: .5 }); }
    spray(SPARK, 70, x, y, z + .8, 11, { drag: .7, g: 6, vz: 4, life: 1.4, size: .06, glow: 4, floor: z + .02 }, FIRE);
    glare({ x, y, z: z + 3, col: 0xffa040, power: 60, reach: r * 2, ms: 1700 });
  },
  /** A tool biting stone, or a blade turned by it: (dx, dy) points back at whoever swung. */
  clang(x, y, z, dx, dy, big) {
    const n = big ? 26 : 14; for (let i = 0; i < n; i++) put(SPARK, x, y, z, { vx: dx * rnd(.5, 4) + rnd(-2, 2), vy: dy * rnd(.5, 4) + rnd(-2, 2), vz: rnd(-.5, 3.4), g: 11, drag: .5, life: rnd(.25, .65), size: rnd(.014, .026), col: pick(STEEL), glow: 4.5, floor: z - .9 });
    put(SPARK, x, y, z, { life: .09, size: .2, col: '#fff0c8', glow: 3.5 }); glare({ x: x + dx * .2, y: y + dy * .2, z: z + .1, col: 0xffc070, power: big ? 9 : 5, reach: 4, ms: 130 });
  },
  work(t, stone) { if (!stone) return false; const [x, y, z] = place(), dx = x - t.x, dy = y - t.y, L = Math.hypot(dx, dy) || 1; spells.clang(t.x + dx / L * .55, t.y + dy / L * .55, z + .8, dx / L, dy / L); return true; },
  /** Rings on water at (x, y): a float settling, or (big) something under it, with drops. */
  ripple(x, y, z, big) {
    ring(x, y, z - .03, big ? .6 : .3, big ? 1 : 1.4, '#a9cfe0', { glow: 0, cover: .4 }); if (!big) return;
    ring(x, y, z - .03, .4, .8, '#a9cfe0', { glow: 0, cover: .4, wait: .16 }); spray(SPARK, 14, x, y, z + .03, 1.1, { g: 7, vz: 1.9, life: .6, size: .026, glow: 0, cover: .8, floor: z }, ['#dff2ff', '#ffffff']);
  },
  /** A blow on a monster: armour and shields throw sparks, frost monsters throw ice. */
  struck(m, big) {
    const rec = enemyById(m.id); if (!rec) return; const steel = rec.arch === 'knight' || rec.acc.includes('shield'), ice = rec.acc.includes('ice'); if (!steel && !ice) return;
    const [x, y, z] = place(m.x, m.y), [hx, hy] = place(), L = Math.hypot(hx - x, hy - y) || 1, dx = (hx - x) / L, dy = (hy - y) / L, X = x + dx * .2, Y = y + dy * .2;
    if (steel) spells.clang(X, Y, z + .65, dx, dy, big);
    if (ice) { spray(CARD, 9, X, Y, z + .6, 3, { vx: dx, vy: dy, g: 9, vz: 1.4, life: 1.1, size: .035, tall: 2.2, glow: 1.2, cover: .8, floor: z + .02 }, ['#d8f4ff', '#a5d8ff']); spray(PUFF, 5, X, Y, z + .5, .9, { drag: 2.5, life: .8, size: .3, glow: .7, cover: .3 }, ['#d8f0ff']); }
  },
  /** Any other particle of fx.js. Its sideways speed becomes a random direction along the ground. */
  mote(p) {
    if (p.k === 'b') { bolt({ x: p.fx, y: p.fy }, { x: p.ex, y: p.ey }, p.arc > 5); return; }
    const [x, y, z] = near(p.tx, p.ty), life = p.life / 1000, a = rnd(0, TAU), cx = Math.cos(a) * PX, cy = Math.sin(a) * PX, col = p.col, tw = p.tw, size = Math.max(.7, p.sz * .6) * PX * 1.25;
    if (p.k === 'c') { put(SPARK, x, y, z + .5, { ox: p.bx * cx * 26 * PX, oy: p.bx * cy * 26 * PX, oz: p.bl * PX, life, size: .05, col, glow: 3, mode: HOME }); return; }
    if (p.orb) { const o = p.orb, c = Math.cos(o.a) * PX, s = Math.sin(o.a) * PX; put(SPARK, x, y, z + .03, { ox: c * o.r, oy: s * o.r, oz: o.cl * PX, vx: c * o.vr, vy: s * o.vr, vz: o.vl * PX, turn: o.w, life, size, col, tw, floor: z + .02 }); return; }
    const o = { ox: p.ox * cx, oy: p.ox * cy, oz: p.lift * PX, vx: p.vx * cx, vy: p.vx * cy, vz: p.vl * PX, g: p.g * PX, drag: p.drag || 0, life, col, tw, floor: z + .015 };
    if (p.w || p.sway || (p.floor && !p.hot && !tw)) put(CARD, x, y, z, { ...o, size: (p.w || p.sz) * .55 * PX, tall: p.w ? p.h / p.w : 1, glow: 0, cover: 1 });      // leaves, paper, chips
    else if (p.sz >= 2.5 && p.g <= 0) put(PUFF, x, y, z, { ...o, size: .26, glow: 0, cover: .5 });                                                                  // dust
    else put(SPARK, x, y, z, { ...o, size, glow: p.hot ? 3.4 : 2 });
  },
};
let nx = 0, ny = 0, nt = -1, nat = null;                            // a burst asks for the same tile many times over
const near = (x, y) => { if (x !== nx || y !== ny || nt !== clock) { nx = x; ny = y; nt = clock; nat = place(x, y); } return nat; };

const VERT = `attribute vec4 at, off, vel, how, tint, etc; uniform vec2 uHero; uniform float uNow, uCurve, uFeet; varying vec2 v; varying vec4 vC, vS; varying float vDepth, vNear;
void main(){
  float age = uNow - at.w, f = age / how.x, sh = how.w, size = how.y, d = how.z, mode = floor(etc.w); v = position.xy; vC = tint; vS = vec4(sh, f, etc.x, age); vDepth = vNear = 1.;
  if (age < 0. || f >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec3 base = at.xyz, hero = vec3(uHero.x, uFeet, uHero.y); if (mode > 1.5) base += hero;
  float k = d > 0. ? (1. - exp(-d * age)) / d : age; bool line = sh > 3.5 && sh < 4.5;
  vec3 o = off.xyz, w = vec3(0.);
  if (mode > .5 && mode < 1.5) { base = mix(base, hero + vec3(0., .6, 0.), f * f * f); o *= sin(f * 3.1416); }                         // home: out, then in
  else if (!line) { o += vel.xyz * k; o.y -= vel.w * (d > 0. ? (age - k) / d : .5 * age * age); w = vel.xyz * exp(-d * age); w.y -= vel.w * k; }
  float a = off.w * age, c = cos(a), s = sin(a); o.xz = mat2(c, s, -s, c) * o.xz; w.xz = mat2(c, s, -s, c) * w.xz;
  vec3 p = base + o; bool down = p.y < etc.y; p.y = max(p.y, etc.y);
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]), eye = normalize(cameraPosition - p); float dist = distance(cameraPosition, p);
  vNear = sh > .5 && sh < 2.5 || sh > 5.5 ? smoothstep(.7, 2.4, dist) : 1.;                                                             // smoke at the lens must not blind you
  if (sh < .5) { size = max(size * (1. - .5 * f), .0011 * dist); vec3 ax = down ? up : normalize(w + up * .3), sd = normalize(cross(ax, eye) + right * .001); p += sd * v.x * size + ax * v.y * size * (down ? 1. : 1. + min(5., length(w) * .7)); }      // stretched by its speed
  else if (sh < 1.5) p += (right * v.x + up * v.y) * size * (.5 + .9 * sqrt(f));
  else if (sh < 2.5) p += (right * v.x + up * v.y) * size * (.75 + .45 * sqrt(f));
  else if (sh < 3.5) p += vec3(v.x, 0., -v.y) * size * (1. - pow(1. - f, 2.5));
  else if (sh < 4.5) { vec3 ax = vel.xyz; p += ax * (v.y * .5 + .5) + normalize(cross(ax, eye) + right * .001) * v.x * size; }
  else if (sh < 5.5) { float r = etc.x + (down ? 0. : age * (5. + mod(etc.x, 7.))), h = size * etc.z; vec3 e1 = normalize(vec3(cos(etc.x), .35 * sin(r), sin(etc.x))), e2 = down ? normalize(vec3(-e1.z, .05, e1.x)) : normalize(cross(e1, vec3(sin(r), cos(r), .3)));
    p += e1 * v.x * size + e2 * v.y * h; if (d > .9) p.x += down ? 0. : sin(age * 5. + etc.x) * .12; vC.rgb *= .75 + .3 * abs(normalize(cross(e1, e2)).y); }                                     // turning over as it falls
  else p += normalize(cross(vec3(0., 1., 0.), eye)) * v.x * size + vec3(0., (v.y * .5 + .5) * size * etc.z, 0.);
  if (fract(etc.w) > .25) vC *= .65 + .35 * sin(age * 26. + etc.x * 3.);
  vec2 q = p.xz - uHero; p.y -= uCurve * dot(q, q); vec4 m = viewMatrix * vec4(p, 1.); vDepth = -m.z; gl_Position = projectionMatrix * m;
}`;
const FRAG = `uniform sampler2D uBack; uniform vec2 uRes; uniform float uRefr; varying vec2 v; varying vec4 vC, vS; varying float vDepth, vNear;
float h2(vec2 q){ q = mod(q, 289.); return fract(sin(dot(q, vec2(12.99, 78.23))) * 43758.5); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1., 0.)), f.x), mix(h2(i + vec2(0., 1.)), h2(i + vec2(1., 1.)), f.x), f.y); }
vec3 heat(float t){ return mix(mix(vec3(.55, .035, .0), vec3(2.1, .5, .04), smoothstep(0., .45, t)), vec3(2.6, 1.35, .3), smoothstep(.5, 1., t)); }
void main(){
  float sh = vS.x, f = vS.y, s = vS.z, r = length(v), a, soft = 0.; vec3 c = vC.rgb;
  if (sh < .5) { a = pow(max(0., 1. - r), 1.6) * (1. - smoothstep(.55, 1., f)); c = mix(c, vec3(dot(c, vec3(.4))), .35 * smoothstep(.4, 0., r)) * 1.4; }
  else if (sh < 2.5) {
    float n = n2(v * 1.7 + s + vec2(0., -f * 1.6)) * .65 + n2(v * 4. + s * 2. + vec2(0., -f * 3.)) * .35, d = r + (n - .5) * 1.1; soft = .45;
    a = smoothstep(.95, .25, d) * smoothstep(1., .8, r) * smoothstep(0., .1, f) * (1. - smoothstep(sh > 1.5 ? .6 : .45, 1., f));
    if (sh > 1.5) { float t = clamp((1.15 - d) * (1.25 - f * 1.3), 0., 1.); c *= mix(vec3(.05, .04, .04), heat(t), smoothstep(.12, .4, t)); } else c *= .7 + .5 * n + .15 * v.y; }
  else if (sh < 3.5) { float n = n2(vec2(atan(v.y, v.x) * 5. + s, r * 5.)); a = smoothstep(.74, .95, r) * smoothstep(1., .96, r) * (.45 + .75 * n) * (1. - f) * (1. - f); }
  else if (sh < 4.5) {
    float h = v.y * .5 + .5; bool root = vC.a > .95; float roll = root ? 0. : floor(vS.w * 22.) * 7.3, x = (n2(vec2(h * 5. + s, roll)) - .5) * 1.1 + (n2(vec2(h * 17. + s, roll + 3.)) - .5) * .4, d = abs(v.x - x * (1. - pow(abs(v.y), 4.)));      // struck anew 22 times a second
    if (root) { float w = .3 * (1.1 - h); a = smoothstep(w, w - .08, d) * step(h, f * 6.) * (1. - smoothstep(.8, 1., f)); c *= 1.25 - d / w * .7; }
    else { a = (smoothstep(.09, .0, d) + .3 * smoothstep(.55, .0, d) * smoothstep(.55, .0, d)) * (1. - f * .7); c = mix(c, vec3(dot(c, vec3(.4))), smoothstep(.06, 0., d) * .6); } }
  else if (sh < 5.5) a = 1. - smoothstep(.75, 1., f);
  else { float h = v.y * .5 + .5, e = 1. - v.x * v.x; soft = .4; a = e * e * pow(1. - h, 1.4) * smoothstep(0., .04, h) * (.45 + .8 * n2(vec2(v.x * 5. + s, h * 4. - vS.w * 3.))) * smoothstep(0., .12, f) * (1. - smoothstep(.4, 1., f)); }
  if (soft > 0. && uRefr > 0.) a *= clamp((texture2D(uBack, gl_FragCoord.xy / uRes).a - vDepth) / soft, 0., 1.);                          // no hard line where smoke meets a wall
  a *= vNear; if (a < .004) discard;
  gl_FragColor = vec4(c * a, a * vC.a);
  #include <colorspace_fragment>
}`;
/** where(x, y): [x, y, ground, facing] of whoever stands on that tile, as they are drawn; where(): of the hero. */
export function initSparks(scene, where) {
  place = where;
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  ['at', 'off', 'vel', 'how', 'tint', 'etc'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(buf, 4, i * 4)));
  mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { uNow, uFeet, uHero: U.uHero, uCurve: U.uCurve, uBack: U.uBack, uRes: U.uRes, uRefr: U.uRefr }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
  mesh.frustumCulled = false; mesh.renderOrder = 4; mesh.layers.set(WATER_LAYER); scene.add(mesh); clearSparks();
}
export function clearSparks() { high = 0; next = CAP - 1; clock = last = 0; }
/** Every frame. feet: the height the hero stands at. night 0..1 dims what does not glow. */
export function updateSparks(dt, feet, night) {
  if (!mesh) return;
  clock += dt / 1000; amb = 1 - .72 * night; uNow.value = clock; uFeet.value = feet;
  if (clock > last && high) clearSparks();                          // all burnt out: nothing to draw, and the clock starts over, so it stays precise
  mesh.geometry.instanceCount = high;                               // never hidden, so its shader is ready before the first spell
  if (dirty) { buf.needsUpdate = true; dirty = false; }
}
/** For tests: how many are held, and their numbers. */
export const sparkStats = () => ({ n: high, cap: CAP, stride: F, data: A });
