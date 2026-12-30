// render3d/pace.js — frame pacing and dynamic resolution. Aim for a steady 60 frames a second with a slightly softer picture if need be; if that is
// not enough, a steady 30 with a sharp one, since an even 30 feels smoother than anything that jumps about above it. Pure numbers (test/pace.mjs).
export const FLOOR = .7, STEP = .15;                            // the softest picture, and how much softer it gets at a time
const LOOK = 1000, CALM = 8;                                    // ms it watches before it judges; how many good looks in a row before it dares a sharper picture
export const pacer = () => ({ hz: 60, scale: 1, top: 1, sum: 0, n: 0, calm: 0 });
/** A new place, or new settings: whatever was too much may be fine now. */
export const again = p => Object.assign(p, pacer());
/** Shortest wait between two frames, ms: screens of 90 a second and up skip some, which saves the battery. */
export const gap = p => (p.hz === 60 ? 10.5 : 28);
/** dt: ms since the last frame. True once even 30 a second at the softest picture is too much. Changes p.hz and p.scale. */
export function watch(p, dt) {
  if (dt > 400) { p.sum = p.n = 0; return false; }              // the tab slept, or something was loading
  p.sum += dt; p.n++; if (p.sum < LOOK) return false;
  const mean = p.sum / p.n, fine = 1000 / p.hz; p.sum = p.n = 0;
  if (mean <= fine * 1.17) {
    if (p.scale < p.top && ++p.calm >= CALM) { p.calm = 0; p.scale = Math.min(p.top, p.scale + STEP); }
    return false;
  }
  if (p.scale > FLOOR + .01) p.top = p.scale - STEP;     // too sharp for here
  p.calm = 0;
  if (p.scale > FLOOR + .01) { p.scale = Math.max(FLOOR, p.scale - STEP); return false; }
  if (p.hz === 60) { p.hz = 30; p.scale = p.top = 1; return false; }
  return true;
}
