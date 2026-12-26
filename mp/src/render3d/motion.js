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

// ---- the whip: a chain of points. At rest it hangs and drags; in a blow the caller says where it should be (L.t) and how firmly
export const LASH = 18, LINK = .094;
export const makeLash = () => ({ p: new Float64Array(LASH * 3), q: new Float64Array(LASH * 3), t: new Float64Array(LASH * 3), on: false });
/** dt ms on, with its root at (x, y up, z) over a floor, round the body of `him` ({ x, y } on the map). firm: 0 hangs free .. 1 is exactly at L.t. */
export function stepLash(L, dt, x, y, z, floor, him, firm) {
  const { p, q, t } = L, n = Math.min(5, Math.max(1, Math.round(dt / 16))), far = !L.on || Math.hypot(p[0] - x, p[1] - y, p[2] - z) > 2;
  if (far) { L.on = true; for (let j = 0; j < LASH; j++) { p[3 * j] = q[3 * j] = x; p[3 * j + 1] = q[3 * j + 1] = Math.max(floor, y - j * LINK); p[3 * j + 2] = q[3 * j + 2] = z; } }
  if (dt <= 0) return;
  const h = dt / n / 1000, x0 = p[0], y0 = p[1], z0 = p[2], was = L.dt || h, keep = Math.exp(-2.6 * h) * h / was; L.dt = h;
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j < LASH; j++) {                                              // carries on, falls; what lies on the floor soon stops
      const lies = p[3 * j + 1] <= floor + .012;
      for (let a = 0; a < 3; a++) { const k = 3 * j + a, v = Math.max(-.3, Math.min(.3, (p[k] - q[k]) * (i > 1 ? Math.exp(-2.6 * h) : keep) * (lies ? .72 : 1))); q[k] = p[k]; p[k] += v - (a === 1 ? 9.8 * h * h : 0); }
    }
    p[0] = x0 + (x - x0) * i / n; p[1] = y0 + (y - y0) * i / n; p[2] = z0 + (z - z0) * i / n;
    for (let it = 0; it < 5; it++) for (let j = 1; j < LASH; j++) {
      const a = 3 * j - 3, b = 3 * j, dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2], d = Math.hypot(dx, dy, dz) || 1e-6, e = (d - LINK) / d, w = j === 1 ? 0 : it < 4 ? .5 : 0;       // the last pass only pulls outward, so no link ends too long
      p[a] += dx * e * w; p[a + 1] += dy * e * w; p[a + 2] += dz * e * w; p[b] -= dx * e * (1 - w); p[b + 1] -= dy * e * (1 - w); p[b + 2] -= dz * e * (1 - w);
      if (p[b + 1] < floor) p[b + 1] = floor;
      const ax = p[b] - him.x, az = p[b + 2] - him.y, r = Math.hypot(ax, az); if (r < .19 && r > 1e-6 && p[b + 1] < floor + 1.4) { p[b] += ax * (.19 / r - 1); p[b + 2] += az * (.19 / r - 1); }
    }
  }
  if (firm > 0) for (let k = 3; k < p.length; k++) p[k] += (t[k] - p[k]) * firm;
}
