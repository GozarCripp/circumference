// render3d/cull3d.js — occlusion culling: which tiles of the land can be seen at all. What is behind the camera, or hidden behind a
// cliff or a wall, is never sent to the graphics chip. Pure numbers (test/cull.mjs); world3d.js leaves out what this says is hidden.
// Tiles are taken from near to far. Every solid one raises a skyline, kept for each small slice of the compass; a tile all of whose
// slices are under the skyline is hidden. When in doubt a tile is shown.
const SLICES = 1024, TURN = Math.PI * 2, STEP = TURN / SLICES, line = new Float32Array(SLICES);
export const SLACK = { move: .25, turn: .05 };                  // the camera may go this far (tiles, radians) before it has to be worked out again
const NEAR = 4;                                                 // everything this near is shown
const orders = new Map();
function order(r) {
  let o = orders.get(r); if (o) return o;
  const l = []; for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) l.push([x * x + y * y, x, y]);
  l.sort((a, b) => a[0] - b[0]); orders.set(r, o = Int16Array.from(l.flatMap(t => [t[1], t[2]]))); return o;
}
const wrap = a => a - TURN * Math.round(a / TURN), clear = h => h > -90;

/** Half of what the camera takes in, as an angle on the ground: wider the more it looks down. */
export function halfView(pitch, fov, aspect) {
  const ty = Math.tan(fov * Math.PI / 360), tx = ty * aspect; let half = 0;
  for (const s of [-1, 1]) { const ahead = Math.cos(pitch) - s * ty * Math.sin(pitch); half = Math.max(half, ahead <= .05 ? Math.PI : Math.atan(tx / ahead)); }
  return half;
}
/**
 * land: { x, y (its middle), span, top (height to which each tile holds anything, -99 none), wide (how far that reaches from the middle), rock (height up to
 * which it hides what is behind, -99 not at all) }. eye: { x, y, z, yaw, half, safe (nothing nearer than this hides anything: it dissolves) }.
 * hero: { x, y, bend }, where the ground is level. sun: { x, y } tiles a shadow falls for each unit of height, or null.
 * out: 1 seen, 2 only its shadow may be, 0 neither.
 */
export function look(land, eye, hero, sun, out) {
  const { span, top, wide, rock } = land, c = (span - 1) / 2, ex = Math.round(eye.x), ey = Math.round(eye.y), far = order(c + 10), fx = -Math.sin(eye.yaw), fy = -Math.cos(eye.yaw), half = eye.half + SLACK.turn + .02;
  const mid = Math.atan2(fx, fy), within = (dx, dy, r) => { const d = Math.hypot(dx, dy); return d < NEAR + r || Math.abs(wrap(Math.atan2(dx, dy) - mid)) < half + Math.asin(Math.min(1, r / d)); };
  out.fill(0); line.fill(-1e9);
  for (let q = 0; q < far.length; q += 2) {
    const i = ex + far[q] - land.x + c, j = ey + far[q + 1] - land.y + c; if (i < 1 || j < 1 || i >= span - 1 || j >= span - 1) continue;
    const o = j * span + i, h = top[o]; if (!clear(h)) continue;
    const x = i - c + land.x, y = j - c + land.y, dx = x - eye.x, dy = y - eye.y, d = Math.hypot(dx, dy), r = wide[o] + SLACK.move, sink = hero.bend * ((x - hero.x) ** 2 + (y - hero.y) ** 2);
    if (d < NEAR + r) { out[o] = 1; continue; }
    const a = Math.atan2(dx, dy), w = Math.asin(r / d);
    if (Math.abs(wrap(a - mid)) < half + w) {
      const up = h - sink - eye.z + SLACK.move, slope = up / (up > 0 ? d - r : d + r), to = Math.floor((a + w) / STEP);
      for (let b = Math.floor((a - w) / STEP); b <= to; b++) if (line[b & SLICES - 1] < slope) { out[o] = 1; break; }
      if (clear(rock[o]) && d > eye.safe) {                       // a block of stone. It reaches a little into its solid neighbours, so that no light falls between them; a bare side is drawn in
        const x0 = dx - (clear(rock[o - 1]) ? .8 : .2), x1 = dx + (clear(rock[o + 1]) ? .8 : .2), y0 = dy - (clear(rock[o - span]) ? .8 : .2), y1 = dy + (clear(rock[o + span]) ? .8 : .2);
        let lo = 9, hi = -9; for (const [u, v] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) { const e = wrap(Math.atan2(u, v) - a); lo = Math.min(lo, e); hi = Math.max(hi, e); }
        const lift = rock[o] - sink - eye.z - SLACK.move, s = lift / (lift > 0 ? d + .8 : d - .8), end = Math.floor((a + hi) / STEP);
        for (let b = Math.ceil((a + lo) / STEP); b < end; b++) { const k = b & SLICES - 1; if (line[k] < s) line[k] = s; }
      }
    }
    if (!out[o] && sun && Math.hypot(x - hero.x, y - hero.y) < 28) for (const k of [.3, .65, 1]) if (within(dx + sun.x * h * k, dy + sun.y * h * k, r + 1)) { out[o] = 2; break; }
  }
}
