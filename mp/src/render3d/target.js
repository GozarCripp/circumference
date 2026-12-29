// render3d/target.js — who the hero should be facing. Pure numbers, tested by test/target.mjs; control.js does the turning.
export const TARGET = { near: 4.5, far: 8, boss: 30, every: 200, hold: 1000, fades: 4000, free: 900, rate: 3.6 };
//   tiles at which an ordinary monster, one that has hurt you, and a boss (anywhere in its hall) are picked up; ms between looks, before changing
//   your mind, for a wound to be forgotten, and that your own look round is left alone; how fast the camera may turn (radians/s)
/** Lower is better, Infinity is out. d: tiles away; off: radians from where you look; hurt: share of your full health it took lately. */
export function score({ d, off = 0, hurt = 0, boss = false, winding = false, current = false }) {
  if (d > (boss ? TARGET.boss : hurt > .02 ? TARGET.far : TARGET.near) + (current ? 2 : 0)) return Infinity;
  return d + off * .25 - Math.min(5, hurt * 14) - (boss ? 4 : 0) - (winding ? .7 : 0) - (current ? 1.2 : 0);
}
/** The best of a list of { m, d, off, ... }, or null. */
export function pick(list) {
  let best = null, bs = Infinity;
  for (const q of list) { const s = score(q); if (s < bs) { bs = s; best = q.m; } }
  return best;
}
/** What is left of a wound of n after ms. */
export const fade = (n, ms) => n * Math.max(0, 1 - ms / TARGET.fades);
