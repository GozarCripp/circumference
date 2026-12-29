// render3d/parts3d.js — the few things in the world that move: the chest's lid, a door's leaf and lock, floor spikes, the way
// out, falling trees and breaking rock. The land is built in batches that stay put, so world3d.js draws these after them, as
// extra copies in the same batches. A part remembers only when it began to move; where it is follows from the time since.
import { ease } from './monmotion.js';
import * as THREE from '../../../vendor/three.module.min.js';
import { hashc } from './mats.js';
import { play } from '../audio/sfx.js';

let W = null;                                          // world3d.js: { model(prop, kind), shape(id), beam(), shards(batch), extra(batch, tile x, y, matrix, colour) }
export function initParts(w) { W = w; }

/** 0 before a, 1 after b, smooth between. */
/** Gets going, passes 1 by a little, then swings back: anything heavy on a hinge. */
export const swing = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))) ** 1.5 - 1; return 1 + 2.2 * k * k * k + 1.2 * k * k; };
/** Height of something thrown up with a first arc `high` tall and `long` seconds, then two smaller bounces. */
export function bounce(t, high, long) {
  for (let i = 0; i < 3 && t >= 0; i++) { if (t < long) return 4 * high * t / long * (1 - t / long); t -= long; long *= .55; high *= .3; }
  return 0;
}
/** Height above where it comes to lie, f seconds after something was thrown up from height h at `up` tiles a second. */
export function fling(f, h, up) { const g = 11, land = (up + Math.sqrt(up * up + 2 * g * h)) / g; return f < land ? h + up * f - g / 2 * f * f : bounce(f - land, .05 * (up * up / 2 / g + h), .26); }
const LEAN = .05, FALL = 3.1, FLAT = 1.42;             // radians; how fast a lean grows; lying down
export const LANDS = .55 + Math.acosh(FLAT / LEAN) / FALL;
/** How far a felled tree has tipped after t seconds: it creaks, leans, goes faster and faster, and rocks once when it lands. */
export const tip = t => (t < .55 ? LEAN * ease(0, .55, t) * (1 + .25 * Math.sin(t * 40) * (1 - t / .55)) : t < LANDS ? LEAN * Math.cosh(FALL * (t - .55)) : FLAT - .5 * bounce(t - LANDS, .16, .3));
/** How far the floor spikes stand out of the plate: 0 only their tips, 1 all the way. */
export const spikes = t => .06 + .94 * (swing(.05, .15, t) * (t > .05) * (1 - ease(1.2, 2.1, t)));

const M = new THREE.Matrix4(), L = new THREE.Matrix4(), B = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), AX = new THREE.Vector3(), C = new THREE.Color(), DAY = [1.15, 1.02, .75];
/** Draws one copy of a batch in the part's own space. */
function draw(p, m, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  L.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), S.set(sx, sy, sz));
  W.extra(m, p.x, p.y, M.multiplyMatrices(B, L), C);
}
/** Dust thrown up round the part, t seconds ago. */
function dust(p, t, n, wide, x = 0, z = 0) {
  if (t < 0 || t > .9) return; C.setScalar(1);
  for (let i = 0; i < n; i++) { const a = i / n * 6.283 + p.x, r = wide * (.4 + .6 * hashc(i, p.y, 81)) * (.3 + .7 * ease(-.4, .5, t)), s = (.12 + .2 * hashc(i, p.x, 82)) * ease(-.1, .2, t) * (1 - ease(.3, .9, t)); draw(p, W.model('puff', 0), x + Math.cos(a) * r, .08 + .35 * t, z + Math.sin(a) * r, 0, a, 0, s); }
}

/** One function per kind of part: p is the part, t the seconds since it began to move (negative: not yet). Returns true once it is over for good. */
const POSE = {
  lid(p, t) { C.setScalar(1); draw(p, W.model('lid', 0), 0, .35, -.21, -1.95 * (t < 0 ? 0 : swing(.12, .75, t))); },
  leaf(p, t) {
    C.setScalar(1); draw(p, W.model('leaf', 0), -.41, 0, 0, 0, -1.75 * (t < 0 ? 0 : swing(.45, 1.5, t)));
    if (t > 3) return;                                 // the lock drops off first, lies there a moment and is gone
    const f = Math.max(0, t - .12), g = Math.min(1, f / .35); draw(p, W.model('lock', 0), .27, t < 0 ? .72 : Math.max(.06, .72 - 5.4 * f * f) + bounce(f - .35, .12, .26), .06 + .25 * g, 1.5 * g, 0, t < 0 ? 0 : .12 * Math.sin(t * 60) * (1 - g) + .5 * g, 1 - ease(2.4, 3, t));
  },
  spikes(p, t) { const q = .05 * Math.sin(t * 70) * Math.exp(-6 * Math.max(0, t - .1)) * (t > .1); C.setScalar(1); draw(p, W.model('spikes', 0), 0, .43 * (spikes(t) - 1), 0, q, 0, q * .6); },
  way(p, t) {                                          // the arch grinds up out of the floor, then light comes through a widening crack
    const up = ease(0, 1.3, t), wide = ease(1, 2.6, t), s = 1 + .13 * Math.sin(t * 1.3) + .06 * Math.sin(t * 3.1 + p.x);
    C.setScalar(p.tone); draw(p, W.shape(p.arch), .012 * Math.sin(t * 55) * (1 - up), -2.8 * (1 - up), 0, 0, 0, 0, 1.25, 1.25, 1);
    dust(p, t, 7, .8); dust(p, t - .5, 7, .9);
    if (wide <= 0) return;
    C.setRGB(DAY[0] * s, DAY[1] * s, DAY[2] * s).multiplyScalar(2 - wide); draw(p, W.shape('seam'), 0, 1.2, 0, 0, 0, 0, .98 * wide, 2.4, .05);
    C.set('#ffe9b0').multiplyScalar(wide * s); draw(p, W.beam(), 0, 1.5 * wide, 0, 0, 0, 0, 1, 3 * wide, 1);
  },
  topple(p, t) {
    const a = tip(t), gone = ease(LANDS + 1.6, LANDS + 2.6, t);
    if (!p.landed && t > LANDS) { p.landed = true; play('break'); }
    B.makeTranslation(p.px, p.z - .9 * gone, p.py); L.makeRotationAxis(AX.set(p.dy, 0, -p.dx), a); B.multiply(L); L.makeTranslation(-p.px, -p.z, -p.py); B.multiply(L);
    for (const q of p.of) W.extra(q.m, p.x, p.y, M.multiplyMatrices(B, q.mat), q.col);
    B.makeTranslation(p.px, p.z, p.py); dust(p, t - LANDS, 14, 1.3, p.dx * 2, p.dy * 2);
    return gone === 1;
  },
  crack(p, t) {                                        // shivers, then bursts into the shards of its own shape (fracture3d.js): away from the blow, a bounce or two, and they lie there a while
    const f = Math.max(0, t - .16), gone = ease(6, 7.2, t), shiver = f ? 0 : .018 * Math.sin(t * 130), far = (1 - Math.exp(-2.6 * f)) / 2.6;
    for (const q of p.of) W.shards(q.m).forEach(({ m, mid, r }, i) => {
      P.copy(mid).applyMatrix4(q.mat); const a = hashc(i, p.x, 83), b = hashc(i, p.y, 84), ox = P.x - p.px, oy = P.z - p.py, v = 1.6 + 3.2 * a, thin = 1 - .42 * ease(0, .5, f), x = P.x + shiver + (ox * 3 * v + p.dx * v) * far, y = P.z + (oy * 3 * v + p.dy * v) * far;
      const low = p.z + r * .3 * Math.hypot(q.mat.elements[0], q.mat.elements[2]), spin = (b - .5) * 14 * far * (P.y - low > .3 ? 1.6 : .7);
      E.set(spin, spin * a, -spin * (1 - a)); L.makeRotationFromEuler(E).scale(S.setScalar(thin)).multiply(q.mat); L.setPosition(x, low + fling(f, Math.max(0, P.y - low), 1 + 2.6 * b) - .5 * gone, y);
      W.extra(m, p.x, p.y, L, q.col);
    });
    B.makeTranslation(p.px, p.z, p.py); dust(p, f - .02, 14, 1.2);
    return gone === 1;
  },
};

let parts = new Map(), laid = new Map(), now = 0;
const fresh = new Map();                               // tile -> when it changed: what is built there next starts from the beginning
const id = (kind, x, y) => kind + x + ',' + y;
export const clearParts = () => { parts.clear(); laid.clear(); fresh.clear(); };
export const changedAt = (x, y) => { fresh.set(x + ',' + y, now); };
/** While the land is being built: something at tile (x, y) that can move. open(): whether it has begun to. */
export function lay(kind, x, y, px, z, py, turn, open, more) { laid.set(id(kind, x, y), { kind, x, y, px, py, z, turn, open, ...more }); }
/** The new land is up. What was moving goes on moving; what was open long before you saw it is simply open. */
export function partsDone() {
  for (const [k, p] of laid) { const was = parts.get(k); p.t0 = was ? was.t0 : !p.open() ? undefined : now - (fresh.get(p.x + ',' + p.y) ?? -1e9) < 3000 ? undefined : -1e7; }
  for (const [k, p] of parts) if (p.once && !laid.has(k)) laid.set(k, p);
  [parts, laid] = [laid, parts]; laid.clear();
}
/** Something that starts this instant, without waiting for the land. */
export function start(kind, x, y, px, z, py, more) { parts.set(id(kind, x, y), { kind, x, y, px, py, z, turn: 0, open: () => true, once: true, ...more }); }
export function updateParts(at) {
  now = at;
  for (const [k, p] of parts) {
    if (p.t0 === undefined && p.open()) p.t0 = now;
    B.compose(P.set(p.px, p.z, p.py), Q.setFromAxisAngle(UP, p.turn), S.set(1, 1, 1));
    if (POSE[p.kind](p, p.t0 === undefined ? -1 : (now - p.t0) / 1000)) parts.delete(k);
  }
}
