// render3d/people3d.js — how people behave in the 3D view. They stay the flat pictures they are drawn as; life comes from motion: they turn
// like paper, greet, talk with their whole body, look about when left alone and start back from monsters. Pure numbers driven by time,
// tested by test/people.mjs; view3d.js draws them. Display only.
import { ease, noticePose } from './monmotion.js';

const some = (i, s) => { const q = Math.sin(i * 12.99 + s * 78.23) * 43758.5; return q - Math.floor(q); };
const arc = (a, b, x) => Math.sin(Math.min(1, Math.max(0, (x - a) / (b - a))) * Math.PI) ** 2;               // up and back down, soft at both ends
/** Gestures, f 0..1. Each begins and ends standing. */
const GESTURES = [
  (p, f) => { const n = arc(.05, .45, f) + .7 * arc(.45, .9, f); p.pit += .26 * n; p.sy *= 1 - .07 * n; },                                       // nods twice
  (p, f, d) => { const e = ease(0, .3, f) * (1 - ease(.65, 1, f)); p.rol += .15 * d * e; p.pit += .12 * e; p.turn += .3 * d * e; },              // leans in to make a point
  (p, f) => { const e = ease(0, .25, f) * (1 - ease(.55, .9, f)); p.sy *= 1 + .08 * e; p.sx *= 1 + .05 * e; p.pit -= .12 * e; p.up += .03 * e; },                                           // shrugs
  (p, f, d) => { const e = arc(0, 1, f); p.rol += .1 * d * e * Math.sin(f * 25); },                                                             // shakes their head at it
  (p, f) => { const e = arc(0, .45, f) + .6 * arc(.45, .85, f); p.up += .07 * e; p.sy *= 1 + .04 * e; },                                        // bounces, pleased
];
export const TALK = 1500, GREET = 1300;
/** Talking: one gesture after another, never the same twice running, over the small bob of speech. */
export function talkPose(p, now, seed) {
  const i = Math.floor(now / TALK), n = GESTURES.length, at = j => Math.floor(some(j, seed) * n), g = at(i) === at(i - 1) ? (at(i) + 1) % n : at(i);
  GESTURES[g](p, Math.min(1, (now / TALK - i) * 1.1), some(i, seed + 5) < .5 ? -1 : 1);
  p.sy *= 1 + .013 * Math.sin(now / 105) * Math.sin(now / 370); p.rol += .022 * Math.sin(now / 640 + seed); p.turn += .1 * Math.sin(now / 1100 + seed);
}
/** Hello, t 0..1: some bow, some hop and wave from side to side. */
export function greetPose(p, t, seed) {
  if (seed % 2 < 1) { const e = ease(0, .3, t) * (1 - ease(.55, 1, t)); p.pit += .42 * e; p.sy *= 1 - .1 * e; return; }
  p.up += .13 * arc(0, .35, t); p.sy *= 1 + .07 * arc(0, .35, t); p.rol += .13 * arc(.2, 1, t) * Math.sin(t * 22);
}
/** Alone: the weight goes from one foot to the other and rests there. */
export function idlePose(p, now, seed) { const s = Math.sin(now / 1500 + seed * 2), q = s * (1.5 - .5 * s * s); p.rol += .034 * q; p.sy *= 1 - .014 * (1 - q * q); p.turn += .16 * q; }
/** Alone: which way they look, a new way every few seconds. */
export const glance = (now, seed) => some(Math.floor(now / (3200 + 500 * seed) + seed), seed) * 6.283;
/** A monster is close, k 0..1 how sure they are of it, t ms since they saw it: a start, then they shrink back and tremble. */
export function fearPose(p, k, t) { if (t < 420) noticePose(p, t / 420, false); p.push += .3 * k; p.pit -= .13 * k; p.sy *= 1 - .07 * k; p.rol += .018 * k * Math.sin(t / 27); }

const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
/** Turns r towards `want` and works out how to hold the picture for a camera at `yaw`. out.yaw: the turn of the card, out.flip: -1..1, its
 *  width: it goes through its thin edge when they look to the other side. A flat picture has no back, so it never turns past 40 degrees. */
export function paper(r, want, yaw, dt, out) {
  if (r.h === undefined) { r.h = want; r.side = r.flip = Math.sin(want - yaw) < 0 ? -1 : 1; }
  r.h = wrap(r.h + wrap(want - r.h) * (1 - Math.exp(-dt / 150)));
  const d = wrap(r.h - yaw), s = Math.sin(d); if (s * r.side < -.3) r.side = -r.side;
  r.flip += Math.max(-dt / 130, Math.min(dt / 130, r.side - r.flip));
  const w = Math.sin(r.flip * Math.PI / 2); out.flip = Math.abs(w) < .06 ? (w < 0 ? -.06 : .06) : w; out.yaw = .7 * r.flip * (Math.abs(d) < Math.PI / 2 ? Math.abs(s) : 1);
  return out;
}
