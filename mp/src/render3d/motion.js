// render3d/motion.js — how the hero's body moves, as arithmetic: strides, legs that reach the ground, blows, flinches.
// Pure numbers (test/motion.mjs). hero3d.js turns them into joints. Lengths are the sculpt's own; the figure is drawn at SCALE.
export const SCALE = .95, THIGH = .315, SHIN = .405, HIP = .08;          // HIP: the hip joints hang this far under the body's middle
const REACH = (THIGH + SHIN) * .997, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export const ease = k => (k = clamp(k, 0, 1)) * k * (3 - 2 * k);

/** The stride at a speed (tiles a second) held toward `ahead` (1 forward, 0 sideways, -1 back). len: tiles a full cycle of both legs
 *  covers; half: how far a foot lands ahead of the hip; duty: share of the cycle a foot stands, so that it stands still on the ground. */
export function stride(v, ahead, out = {}) {
  const slow = clamp(v / 1.2, .4, 1), more = Math.max(0, v - 1.2), k = slow * (1 - .22 * (1 - Math.max(0, ahead)));
  out.len = (.9 + .41 * more) * k; out.half = (.27 + .035 * more) * k; out.duty = 2 * out.half * SCALE / out.len;
  out.lift = .06 + .04 * more + .03 * Math.max(0, v - 3.6); out.bob = clamp((v - 1.6) * .012, -.008, .03);
  return out;
}
/** One foot at p (0..1) of its cycle, 0 as it lands. out.s: 1 ahead .. -1 behind; out.h: 0 on the ground .. 1 at its highest. */
export function foot(p, duty, out) {
  p -= Math.floor(p);
  if (p < duty) { out.s = 1 - 2 * p / duty; out.h = 0; } else { const q = (p - duty) / (1 - duty); out.s = -Math.cos(q * Math.PI); out.h = Math.sin(Math.PI * q ** .75); }
  return out;
}
/** Bend hip and knee so that the sole stands `ahead` and `side` of a hip that is `up` high. tilt: how far the pelvis itself leans. */
export function leg(ahead, side, up, tilt, out) {
  const r = clamp(Math.hypot(ahead, side, up), .16, REACH), a = Math.acos(clamp((THIGH * THIGH + r * r - SHIN * SHIN) / (2 * THIGH * r), -1, 1));
  out.x = Math.atan2(ahead, up) + a - tilt; out.z = Math.asin(clamp(side / r, -.9, .9));
  out.k = Math.acos(clamp((THIGH * THIGH + SHIN * SHIN - r * r) / (2 * THIGH * SHIN), -1, 1)) - Math.PI;
  return out;
}
/** Which way the hips turn to travel toward `dir` (an angle from the facing), walking backwards when that is the shorter way.
 *  back: whether they were doing so already, so that a hero circling an enemy does not dither between the two. */
export function hipTurn(dir, back) { const rev = Math.abs(dir) > (back ? 1.45 : 1.95); return { rev, turn: clamp(rev ? wrap(dir - Math.PI) : dir, -1, 1) }; }

/** A limb's way from wound up (0) to spent (1): gathers speed from `start`, is fastest at the moment of contact `at`, where it has gone
 *  `there` of the way, and follows through. */
export function strike(t, start, at, there) {
  if (t <= start) return 0;
  if (t < at) return there * ((t - start) / (at - start)) ** 2.2;
  return 1 - (1 - there) * Math.exp(-(t - at) / Math.max(18, (1 - there) * (at - start) / (2.2 * there)));
}
/** Steady chopping, t ms after a blow landed: 1 in the wood, 0 at the top. Waits just short of the wood if the next one is late. */
export const beat = (t, every) => { const k = clamp(t / every, 0, .97); return k < .5 ? 1 - ease(k * 2) : ((k - .5) * 2) ** 2.2; };
/** A knock: up in tau ms, gone in about five times that. */
export const jolt = (t, tau) => (t < 0 || t > tau * 9 ? 0 : t / tau * Math.exp(1 - t / tau));
