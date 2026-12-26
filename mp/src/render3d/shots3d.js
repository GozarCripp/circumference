// render3d/shots3d.js — small things in the air, all in one draw call: arrows, bolts, stones and magic crossing the gap; dust and the
// wake behind a fin; and what hangs about a creature that is stunned (stars), spellbound (violet motes) or rooted (vines).
// Display only: the damage is dealt by game/, and a shot is timed to arrive with it.
import * as THREE from '../../../vendor/three.module.min.js';
import { CURVE, U } from './mats.js';
import { share } from './monmotion.js';

const CAP = 420, GRITS = 110, Z = new THREE.Vector3(0, 0, 1), UP = new THREE.Vector3(0, 1, 0), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), D = new THREE.Vector3();
const col = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);
const WOOD = col(0x7a5230), IRON = col(0xb8c0cc), PALE = col(0xf2e8d0), ROCK = col(0x8a8478), STAR = col(0xffd23f, 2), MOTE = [col(0x8f6bff, 2.2), col(0xc79bff, 2.2)], VINE = [col(0x4f8a2c), col(0x6e5238), col(0x5fa83a)];
export const DUST = col(0x9a8b74), FOAM = col(0xdff2ff), EMBER = col(0xff8a30, 2.4);
const GLOW = { magic: col(0x4f9aff, 1.6), fire: col(0xff7a22, 1.8), curse: col(0x9a4aff, 1.5) };
let mesh = null, n = 0, gone = 0;
export const shots = [];
const grit = Array.from({ length: GRITS }, () => ({ t: 1, ms: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 0, g: 0, flat: false, c: DUST }));

export function initShots(scene) {
  mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), CAP);
  mesh.setColorAt(0, WOOD); mesh.frustumCulled = false; mesh.count = 0; scene.add(mesh);           // always "visible", so its shader is ready before the first arrow
}
export function clearShots() { shots.length = 0; for (const g of grit) g.t = g.ms; }
/** One box at (x, y), height z, turned by Q. */
function box(x, y, z, w, h, l, c) {
  if (n >= CAP) return;
  const dx = x - U.uHero.value.x, dy = y - U.uHero.value.y;
  mesh.setMatrixAt(n, M.compose(P.set(x, z - CURVE * (dx * dx + dy * dy), y), Q, S.set(w, h, l))); mesh.setColorAt(n++, c);
}

/** A shot of `kind` (arrow, bolt, stone, magic, fire, curse) from (x, y, z), due after ms. aim(s) keeps s.tx, s.ty, s.tz on the target. */
export function shoot(kind, x, y, z, ms, now, aim, more) {
  const s = { kind, x, y, z, tx: x, ty: y, tz: z, due: now + ms, vx: 0, vy: 0, vz: 0, aim, over: 0, mon: null, into: null, stuck: 0, h: 0, ...more };
  if (shots.length > 24) shots.shift();
  shots.push(s); aim(s); s.vx = s.tx - x; s.vy = s.ty - y; s.vz = s.tz - z; return s;
}
/** Monster m's shot has struck: it goes no further. */
export function struck(m) { for (const s of shots) if (s.mon === m && !s.stuck) { s.over = 1e9; puff(s.x, s.y, s.z, 5, .9, .05, 260, GLOW[s.kind] || DUST); } }

/** n bits of dust or sparks thrown out from a point. */
export function puff(x, y, z, count, speed, size, ms, c, rise = .8) {
  for (let i = 0; i < count; i++) { const a = Math.random() * 6.28, v = speed * (.4 + .6 * Math.random()); add(x, y, z, Math.cos(a) * v, Math.sin(a) * v, rise * Math.random(), ms * (.6 + .4 * Math.random()), size * (.6 + .6 * Math.random()), 1, false, c); }
}
/** Two slivers of foam spreading from a fin at (x, y) that heads along h. */
export function wake(x, y, z, h) { for (const e of [-1, 1]) add(x, y, z, Math.cos(h) * e * .35 - Math.sin(h) * .15, -Math.sin(h) * e * .35 - Math.cos(h) * .15, 0, 1100, .13, 0, true, FOAM, h + e * .5); }
function add(x, y, z, vx, vy, vz, ms, r, g, flat, c, h = Math.random() * 6) { const o = grit[gone]; gone = (gone + 1) % GRITS; o.x = x; o.y = y; o.z = z; o.vx = vx; o.vy = vy; o.vz = vz; o.t = 0; o.ms = ms; o.r = r; o.g = g; o.flat = flat; o.c = c; o.h = h; }

/** stars, motes and vines about a creature at (x, y): k is how far in they have faded (0..1), z its feet, top its head, r its width. */
export function stars(x, y, top, r, k, now) { for (let i = 0; i < 4; i++) { const a = now / 210 + i * 1.571; Q.setFromEuler(E.set(now / 160, a, .7)); box(x + Math.cos(a) * r, y + Math.sin(a) * r, top + .05 * Math.sin(now / 130 + i * 2), .075 * k, .075 * k, .075 * k, STAR); } }
export function motes(x, y, z, top, r, k, now) { for (let i = 0; i < 6; i++) { const a = now / 520 + i * 1.047, f = (now / 2600 + i / 6) % 1, s = .095 * k * Math.sin(f * Math.PI); Q.setFromEuler(E.set(a, a, 0)); box(x + Math.cos(a) * r, y + Math.sin(a) * r, z + (top - z) * f, s, s, s, MOTE[i % 2]); } }
export function vines(x, y, z, r, k, now) { for (let i = 0; i < 9; i++) { const a = i * .698, l = (.42 + .12 * (i % 3)) * k, e = (i % 2 ? .55 : -.55) + .06 * Math.sin(now / 260 + i), cx = Math.cos(a), sy = Math.sin(a); Q.setFromUnitVectors(UP, D.set(-cx * .35 - sy * e, .8, -sy * .35 + cx * e).normalize()); box(x + cx * r, y + sy * r, z + l * .4, .07, l, .07, VINE[i % 3]); } }

const along = s => Q.setFromUnitVectors(Z, D.set(s.vx, s.vz, s.vy).normalize());
function draw(s, k, now) {
  const L = Math.hypot(s.vx, s.vy, s.vz) || 1, ux = s.vx / L, uy = s.vy / L, uz = s.vz / L, at = (d, w, h, l, c) => box(s.x + ux * d, s.y + uy * d, s.z + uz * d, w * k, h * k, l * k, c);
  if (s.kind === 'arrow' || s.kind === 'bolt') { const l = s.kind === 'arrow' ? .62 : .36, w = s.kind === 'arrow' ? .028 : .038; along(s); at(-l / 2, w, w, l, WOOD); at(0, .055, .025, .1, IRON); at(-l + .06, .1, .012, .12, PALE); at(-l + .06, .012, .1, .12, PALE); if (!s.stuck) at(-l - .4, .014, .014, .8, PALE); return; }      // with a streak behind it while it flies
  if (s.kind === 'stone') { Q.setFromEuler(E.set(now / 70, now / 110, 0)); at(0, .15, .13, .17, ROCK); return; }
  const c = GLOW[s.kind]; along(s);
  for (let i = 0; i < 5; i++) { const w = .15 * (1 - i * .18); at(-i * .13, w, w, w * (1 + i * .5), c); }
}
/** Every frame, before the creatures add their stars: moves and draws everything here. dt: real ms since the last frame. floor(x, y): the ground. */
export function updateShots(dt, now, floor) {
  n = 0; const sec = dt / 1000;
  for (let i = shots.length - 1; i >= 0; i--) {
    const s = shots[i]; let k = 1;
    if (s.stuck) { s.stuck -= dt; if (s.stuck <= 0 || !s.into(s)) { shots.splice(i, 1); continue; } k = Math.min(1, s.stuck / 400); } else if (!s.over) {
      const left = s.due - now, was = s.x, wy = s.y, wz = s.z, f = share(dt, left); s.aim(s);
      if (s.mon && left > 90 && !(s.mon.wu > 0)) { s.over = 1e3; puff(s.x, s.y, s.z, 4, .5, .05, 260, GLOW[s.kind] || DUST); }   // its owner was stopped: the shot comes to nothing
      s.x += (s.tx - s.x) * f; s.y += (s.ty - s.y) * f; s.z += (s.tz - s.z) * f;
      if (Math.hypot(s.x - was, s.y - wy) > .001) { const q = Math.max(.001, Math.min(dt, dt + left)) / 1000; s.vx = (s.x - was) / q; s.vy = (s.y - wy) / q; s.vz = (s.z - wz) / q; }
      if (left <= 0 && !s.over) { if (s.into && s.into(s, true)) s.stuck = 2600; else s.over ||= 1; }
    } else {                                                                       // rolled through, or wide: on it flies, and is lost
      s.over += dt; if (s.over > 300) { shots.splice(i, 1); continue; }
      const v = Math.min(1, 16 / (Math.hypot(s.vx, s.vy) || 1)); s.x += s.vx * v * sec; s.y += s.vy * v * sec; s.z = Math.max(floor(Math.round(s.x), Math.round(s.y)) + .03, s.z + s.vz * v * sec - sec); k = 1 - s.over / 300;
    }
    draw(s, k, now);
  }
  for (const g of grit) {
    if (g.t >= g.ms) continue;
    g.t += dt; const k = Math.max(0, 1 - g.t / g.ms); g.x += g.vx * sec; g.y += g.vy * sec; g.z += g.vz * sec; g.vz -= g.g * 1.6 * sec;
    Q.setFromEuler(E.set(0, g.h, 0)); if (g.flat) box(g.x, g.y, g.z, .035 * k, .012, g.r * (1.5 + 2.5 * (1 - k)), g.c); else box(g.x, g.y, g.z, g.r * k, g.r * k, g.r * k, g.c);
  }
}
export function flushShots() { mesh.count = n; mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true; }
