// render3d/climb3d.js — how a body goes over rock: up a face hand over hand, over its lip, across the top on all fours, and
// backwards down the far side. Pure numbers (test/climb.mjs); control.js moves the hero with it, view3d.js the others.
export const GRAB = { ms: 350, fightMs: 900, near: 3.5, square: .85, stam: 15 };    // how long to push into the rock (longer near an enemy), and how squarely
export const DRAIN = { hold: 7, tile: 5 };                                           // stamina: a second, and a tile
const OFF = .2, REACH = .45, G = 16;                    // body to wall; height gained per hand; gravity
const smooth = k => (k = Math.max(0, Math.min(1, k))) * k * (3 - 2 * k), mix = (a, b, k) => a + (b - a) * k;

/** From where the body is to tile (bx, by). standY: height of a tile's top; sideOf: from a rock's middle to its side. */
export function climbMove(x, y, z, bx, by, standY, sideOf = () => .5) {
  const ax = Math.round(x), ay = Math.round(y), bz = standY(bx, by), dz = bz - z, dx = Math.sign(bx - ax), dy = Math.sign(by - ay), down = dz < -.3;
  const m = { x, y, z, bx, by, bz, dx, dy, t: 0, dur: 600, kind: dz > .3 ? 'up' : down ? 'down' : 'over' };
  if (m.kind === 'over') { m.dur = Math.max(500, 600 * Math.hypot(bx - x, by - y)); return m; }
  // both ways are the same climb, seen from its foot to its top; w is the line up the wall, lip where the hands reach the top
  const off = OFF + (down ? sideOf(ax, ay) : sideOf(bx, by));
  m.w = down ? [ax + dx * off, ay + dy * off] : [dx ? bx - dx * off : x, dy ? by - dy * off : y];
  m.foot = down ? [...m.w, bz] : [x, y, z]; m.top = down ? [x, y, z] : [bx, by, bz];
  m.lip = Math.max(m.foot[2], m.top[2] - .55); m.n = Math.max(1, Math.round((m.lip - m.foot[2]) / REACH));
  m.ms = [40 + 300 * Math.hypot(m.foot[0] - m.w[0], m.foot[1] - m.w[1]), (m.lip - m.foot[2]) * 500, 420];
  m.dur = m.ms[0] + m.ms[1] + m.ms[2];
  return m;
}
/** Where the body is t ms into move m, what it is doing (k) and where in its reaching (ph), and which way it faces. */
export function climbAt(m, t = m.t) {
  t = Math.max(0, Math.min(m.dur, t));
  const down = m.kind === 'down', face = down ? Math.atan2(m.dx, m.dy) : Math.atan2(-m.dx, -m.dy);
  if (m.kind === 'over') { const s = t / m.dur; return { x: mix(m.x, m.bx, s), y: mix(m.y, m.by, s), z: mix(m.z, m.bz, s), k: 'crawl', ph: s * 2, face, wall: 0 }; }
  const { foot, top, w, lip, ms, n } = m; if (down) t = m.dur - t;
  if (t < ms[0]) { const k = smooth(t / ms[0]); return { x: mix(foot[0], w[0], k), y: mix(foot[1], w[1], k), z: foot[2], k: 'face', ph: 0, face, wall: 1 }; }
  t -= ms[0];
  if (t < ms[1]) {
    const p = t / ms[1], q = p - Math.sin(2 * Math.PI * n * p) / (2 * Math.PI * n) * .8;       // a pull, a pause, a pull
    return { x: w[0], y: w[1], z: mix(foot[2], lip, q), k: 'face', ph: p * n, face, wall: 1 };
  }
  const p = (t - ms[1]) / ms[2], k = smooth((p - .15) / .85);                                    // over the lip: up first, then in
  return { x: mix(w[0], top[0], k), y: mix(w[1], top[1], k), z: mix(lip, top[2], smooth(p * 1.6)), k: 'lip', ph: p, face, wall: 1 - p };
}

/** A fall from the rock to (bx, by): thrown clear, then down whatever steps are in the way. */
export const fallMove = (x, y, z, bx, by) => ({ x, y, z, bx, by, vz: 2.4, t: 0, face: Math.atan2(bx - x, by - y) });
/** One frame of it; true once on the ground. floor(x, y) is the height of what is below. */
export function fallStep(f, dt, floor) {
  const s = Math.min(.05, dt / 1000), L = Math.hypot(f.bx - f.x, f.by - f.y), k = L ? Math.min(1, 3.4 * s / L) : 1;
  f.x += (f.bx - f.x) * k; f.y += (f.by - f.y) * k; f.t += dt; f.vz -= G * s; f.z += f.vz * s;
  const z = floor(f.x, f.y);
  if (f.z > z && f.t < 4000) return false;
  f.z = z; f.vz = 1.6;
  return k === 1;
}
