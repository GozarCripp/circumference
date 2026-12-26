// render/ambience.js — the living world: caustics on water, small animals, weather in the air, light shafts, auras.
//
// Purely cosmetic and local to each screen: nothing here touches game state, crosses the network or uses the game's
// random generator, so every player sees their own bugs and birds. Animals live in fractional TILE coordinates; the
// ones on the ground are handed to the renderer (groundCritters) so trees and walls hide them properly.
// Weather is stateless: each mote's place is a pure function of its index, the clock and the camera.
import { G } from '../core/state.js';
import { WS, dayInfo, HW, HH, PAL } from '../core/config.js';
import { terr, isVis, heightAt, biome, blocks, h2 } from '../world/world.js';
import { screenToTile } from './iso.js';

const FRAME_MS = 33;                 // idle animation is capped at ~30 fps (battery)
const RANGE = 12;                    // tiles: animals further away than this are forgotten
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const mod = (a, n) => ((a % n) + n) % n;

// ---- quality: drops by itself on slow devices -------------------------------------------------------------------
let quality = 1, slow = 0, lastDraw = 0;
try { if (matchMedia('(prefers-reduced-motion: reduce)').matches) quality = 0; } catch (e) { /* no DOM */ }
export const getQuality = () => quality;
export const setQuality = q => { quality = q; slow = NaN; };          // tests: also switches the governor off
/** Is it time for another idle frame? */
export const ambienceDue = now => quality > 0 && now - lastDraw >= FRAME_MS;
/** Feed the last frame's cost: a sustained overrun halves the wildlife and weather, then switches them off. */
export function govern(ms) {
  slow = slow * .97 + ms * .03;
  if (slow > 22 && quality > 0) { quality = quality > .5 ? .5 : 0; slow = 0; }
}

// ---- caustics: the moving net of light on water ------------------------------------------------------------------
// A looping, tileable Voronoi-edge pattern, baked once into an atlas: 4 x 4 world tiles across, CF frames down.
const CP = 4, CF = 16;
let atlas = null;
function bakeCaustics() {
  const c = document.createElement('canvas'); c.width = 32 * CP * CP; c.height = 16 * CF;
  const g = c.getContext('2d'), im = g.createImageData(c.width, c.height), N = 5, cell = CP / N;
  for (let f = 0; f < CF; f++) {
    const pts = [];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const s = i * 7.13 + j * 3.77, a = f / CF * Math.PI * 2 + s * 2.4;
      pts.push([(i + .5 + .38 * Math.cos(a) + .2 * Math.sin(s * 5)) * cell, (j + .5 + .38 * Math.sin(a) + .2 * Math.cos(s * 9)) * cell]);
    }
    for (let ty = 0; ty < CP; ty++) for (let tx = 0; tx < CP; tx++) for (let py = 0; py < 16; py++) for (let px = 0; px < 32; px++) {
      const u = (px + .5 - 16) / 16, v = (py + .5 - 8) / 8;
      if (Math.abs(u) + Math.abs(v) > 1) continue;
      const x = tx + (u + v + 1) / 2, y = ty + (v - u + 1) / 2;
      let d1 = 99, d2 = 99;
      for (const p of pts) {
        let dx = Math.abs(x - p[0]), dy = Math.abs(y - p[1]);
        if (dx > CP / 2) dx = CP - dx; if (dy > CP / 2) dy = CP - dy;
        const d = Math.hypot(dx, dy);
        if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
      }
      const e = d2 - d1; if (e > .11) continue;
      const o = ((f * 16 + py) * c.width + (ty * CP + tx) * 32 + px) * 4;
      im.data[o] = 190; im.data[o + 1] = 240; im.data[o + 2] = 255; im.data[o + 3] = e < .045 ? 235 : 95;
    }
  }
  g.putImageData(im, 0, 0);
  return c;
}
/** Light net over one liquid tile whose top centre is at device px (cx, cy). Called from the renderer's tile loop. */
export function drawCaustics(ctx, x, y, cx, cy, S, now, def) {
  if (!quality || def.hot || !isVis(x, y)) return;
  if (!atlas) atlas = bakeCaustics();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = def.key === 'bogw' ? .16 : def.deep ? .24 : .42;
  ctx.drawImage(atlas, (mod(y, CP) * CP + mod(x, CP)) * 32, (Math.floor(now / 130) % CF) * 16, 32, 16, cx - 16 * S, cy - 8 * S, 32 * S, 16 * S);
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
}

// ---- animals -----------------------------------------------------------------------------------------------------
// Pixel maps: one string per row, letters index the species palette, '.' is empty. Two frames each; they face right.
const O = PAL.outline;
const BIRD = [['...aa.', '..aab.', 'caaa..', '.cc...', '..o...'], ['......', '...aa.', 'caaaab', '.cc...', '..o...']];
const WING = [['a...a', '.a.a.', '..b..'], ['.....', 'aabaa', '.....'], ['..b..', '.a.a.', 'a...a']];
const FLUT = [['a.a', 'aba', 'a.a'], ['.a.', '.b.', '.a.']];
const SPECIES = {
  finch:     { move: 'hop', fly: 1, px: BIRD, pal: { a: '#ff5a3c', b: '#ffd23f', c: '#2f6fe0', o: O } },
  crow:      { move: 'hop', fly: 1, px: BIRD, pal: { a: '#2b2440', b: '#8c8c8c', c: '#433a66', o: O } },
  snowbird:  { move: 'hop', fly: 1, px: BIRD, pal: { a: '#ffffff', b: '#ffb347', c: '#9fb8d8', o: O } },
  frog:      { move: 'hop', px: [['...oa', '.aaaa', 'aabb.'], ['..oa.', 'aaaa.', 'b..b.']], pal: { a: '#5fbf3a', b: '#c8e86a', o: O } },
  hare:      { move: 'hop', px: [['...a.a', '...aaa', '.aaaao', 'baaaa.', '.a..a.'], ['..aa..', '...aaa', 'baaaao', 'aaaa..', 'a...a.']], pal: { a: '#eef4ff', b: '#ffffff', o: O } },
  rat:       { move: 'dash', px: [['....a.', '.aaaao', 'baaaa.'], ['....a.', 'baaaao', '.a.a..']], pal: { a: '#7a6a72', b: '#d99aa8', o: '#ff5d6c' } },
  lizard:    { move: 'dash', px: [['.....o', 'aabaaa', '.a..a.'], ['.....o', 'abaaba', '..aa..']], pal: { a: '#c98a3a', b: '#7a4a1e', o: O } },
  scarab:    { move: 'dash', px: [['.aa.', 'abao', 'o.o.'], ['.aa.', 'baao', '.o.o']], pal: { a: '#1f9d8a', b: '#8affea', o: O } },
  butterfly: { move: 'flutter', px: FLUT, pal: { b: O }, wings: ['#ff7ac8', '#ffd23f', '#8fd3ff', '#ffffff', '#ff9a3c'] },
  moth:      { move: 'flutter', px: FLUT, pal: { b: O }, wings: ['#cfc4a8', '#a898c8'] },
  dragonfly: { move: 'flutter', quick: 1, px: [['.a.a..', 'bbbbbo'], ['......', 'bbbbbo', '.a.a..']], pal: { a: '#d6efff', b: '#2fc4d8', o: O } },
  gnat:      { move: 'flutter', quick: 1, px: [['a']], pal: { a: '#2a2016' } },
  firefly:   { move: 'flutter', px: [['a']], pal: { a: '#eaff8a' }, glow: [210, 255, 110] },
  wisp:      { move: 'flutter', px: [['.a.', 'aba', '.a.']], pal: { a: '#5de0ff', b: '#ffffff' }, glow: [90, 210, 255] },
  bat:       { move: 'flutter', quick: 1, high: 1, px: WING, pal: { a: '#3a2c58', b: '#6a4a8a' } },
  fish:      { move: 'leap', px: [['a.aa.', '.aaao', 'a.bb.'], ['a.aa.', '.aaao', 'a.bb.']], pal: { a: '#9fd0e8', b: '#ffffff', o: O } },
};
const WILD = {                       // biome -> who is about, by day and by night (dungeons use the last row)
  day: [['finch', 'finch', 'butterfly', 'butterfly', 'butterfly', 'dragonfly'], ['frog', 'frog', 'dragonfly', 'gnat', 'gnat'],
    ['crow', 'crow', 'rat', 'butterfly', 'moth'], ['snowbird', 'snowbird', 'hare'], ['lizard', 'lizard', 'scarab', 'butterfly'], ['lizard', 'scarab', 'crow']],
  night: [['firefly', 'firefly', 'firefly', 'moth', 'frog'], ['firefly', 'firefly', 'wisp', 'frog', 'moth'],
    ['bat', 'rat', 'rat', 'firefly', 'wisp'], ['hare', 'bat', 'firefly'], ['scarab', 'scarab', 'moth', 'firefly', 'bat'], ['scarab', 'bat', 'bat']],
  dungeon: ['rat', 'bat', 'scarab', 'moth', 'wisp'],
};
const FLOCK = ['#ffffff', '#2b2440', '#d6dcf0', '#e8f2ff', '#5a3a2a', '#1c1618'];   // colour of the birds crossing each biome's sky

let zoo = [], flock = null, nextFlock = 6000, lastNow = 0, wasIn = '';
let beams = [], beamKey = '';
const layerKey = () => (G.dg ? G.dg.k + '#' + G.dg.i : 'ow');

function spawnOne(night) {
  const P = G.P;
  for (let i = 0; i < 10; i++) {
    const a = rnd(0, 6.283), r = rnd(3.5, 9), x = Math.round(P.x + Math.cos(a) * r), y = Math.round(P.y + Math.sin(a) * r);
    if (!isVis(x, y) || terr(x, y).hot) continue;
    const t = terr(x, y), wet = t.kind === 'liquid', kind = wet ? 'fish' : pick(G.dg ? WILD.dungeon : (night ? WILD.night : WILD.day)[biome(x, y)] || WILD.dungeon);
    const sp = SPECIES[kind];
    if (blocks(x, y) || (wet && G.dg) || (!wet && sp.move !== 'flutter' && t.kind !== 'ground')) continue;
    zoo.push({ kind, sp, x, y, hx: x, hy: y, vx: 0, vy: 0, z: sp.move === 'flutter' ? rnd(10, 22) + (sp.high ? 16 : 0) : 0, seed: rnd(0, 99), wait: rnd(300, 2500),
      go: 0, flee: 0, flip: Math.random() < .5, born: lastNow, col: sp.wings ? pick(sp.wings) : null });
    return;
  }
}

function heroNear(c, r) {
  if (G.players) for (const h of G.players.values()) if ((h === G.P || (h.seat && !h.seat.over && (h.seat.dg ? h.seat.dg.k + '#' + h.seat.fi : 'ow') === wasIn)) && Math.hypot(h.x - c.x, h.y - c.y) < r) return h;
  return Math.hypot(G.P.x - c.x, G.P.y - c.y) < r ? G.P : null;
}

/** Move everything on by the time since the last frame. */
export function updateAmbience(now) {
  const dt = Math.min(100, Math.max(0, now - lastNow)), s = dt / 1000;
  lastNow = lastDraw = now;
  if (!G.P) return;
  const key = layerKey();
  if (key !== wasIn) { wasIn = key; zoo = []; flock = null; beamKey = ''; }
  if (!quality) { zoo = []; flock = null; return; }
  const inf = dayInfo(G.turn || 0), night = inf.light < .7;
  if (zoo.length < (G.dg ? 7 : 16) * quality && Math.random() < s * 4) spawnOne(night);
  for (let i = zoo.length - 1; i >= 0; i--) {
    const c = zoo[i], m = c.sp.move;
    if (Math.hypot(c.x - G.P.x, c.y - G.P.y) > RANGE || c.gone) { zoo.splice(i, 1); continue; }
    if (m === 'flutter') {
      const k = c.sp.quick ? 2.6 : 1, t = now / 1000 * k + c.seed;
      const nx = c.hx + Math.sin(t * .9) * 1.3 + Math.sin(t * 2.3) * .4, ny = c.hy + Math.cos(t * .7) * 1.3 + Math.sin(t * 1.9) * .4;
      c.flip = (nx - c.x) - (ny - c.y) < 0; c.x = nx; c.y = ny;
      if (now - c.born > 40000) c.gone = 1;
      continue;
    }
    if (m === 'leap') {                                          // a fish: one arc out of the water, then gone
      c.wait -= dt; if (c.wait > 0) continue;
      c.go += dt / 700; c.x += s * (c.flip ? -.9 : .9); c.z = Math.sin(Math.min(1, c.go) * Math.PI) * 15;
      if (c.go >= 1) c.gone = 1;
      continue;
    }
    if (!c.flee) {
      const h = heroNear(c, 2.3);
      if (h) {                                                   // startled: birds take wing, everything else bolts
        const d = Math.hypot(c.x - h.x, c.y - h.y) || 1, v = c.sp.fly ? 4.5 : 6;
        c.flee = 1; c.vx = (c.x - h.x) / d * v + rnd(-1, 1); c.vy = (c.y - h.y) / d * v + rnd(-1, 1); c.flip = c.vx - c.vy < 0;
      }
    }
    if (c.flee) {
      c.flee += dt;
      if (c.sp.fly) c.z += s * 55;
      else if (blocks(Math.round(c.x + c.vx * s), Math.round(c.y + c.vy * s)) || c.flee > 1500) { c.gone = 1; continue; }
      c.x += c.vx * s; c.y += c.vy * s;
      if (c.flee > 3500) c.gone = 1;
      continue;
    }
    if (c.go > 0) { c.go -= dt; c.x += c.vx * s; c.y += c.vy * s; c.z = m === 'hop' ? Math.abs(Math.sin(c.go / 90)) * 4 : 0; if (c.go <= 0) { c.z = 0; c.wait = rnd(500, 3200); } continue; }
    c.wait -= dt;
    if (c.wait <= 0) {
      const a = rnd(0, 6.283), v = m === 'hop' ? 1.8 : 3.2; c.vx = Math.cos(a) * v; c.vy = Math.sin(a) * v; c.go = rnd(200, 480); c.flip = c.vx - c.vy < 0;
      const ex = Math.round(c.x + c.vx * c.go / 1000), ey = Math.round(c.y + c.vy * c.go / 1000);
      if (terr(ex, ey).kind !== 'ground' || blocks(ex, ey)) { c.go = 0; c.wait = 200; }
    }
  }
  // a flock crosses the sky now and then (screen space, in art px around the hero)
  if (!G.dg && !flock && now > nextFlock) flock = { t: 0, dir: Math.random() < .5 ? 1 : -1, y: rnd(-90, 30), n: Math.round(rnd(4, 9)), night, b: biome(G.P.x, G.P.y), wx: (G.P.x - G.P.y) * HW, wy: (G.P.x + G.P.y) * HH };
  if (flock) { flock.t += s; if (flock.t > 13) { flock = null; nextFlock = now + rnd(12000, 32000); } }
}

function drawPix(ctx, rows, pal, wing, cx, cy, S, flip) {
  const w = rows[0].length, x0 = Math.round(cx) - Math.round(w / 2) * S, y0 = Math.round(cy) - rows.length * S;
  for (let j = 0; j < rows.length; j++) for (let i = 0; i < rows[j].length; i++) {
    const ch = rows[j][i]; if (ch === '.') continue;
    ctx.fillStyle = (ch === 'a' && wing) || pal[ch]; ctx.fillRect(x0 + (flip ? w - 1 - i : i) * S, y0 + j * S, S, S);
  }
}
/** Ground animals for the renderer's painter-sorted pass. */
export function groundCritters(visit) {
  for (const c of zoo) if (c.sp.move !== 'flutter' && !(c.sp.move === 'leap' && c.wait > 0) && isVis(Math.round(c.x), Math.round(c.y))) visit(c);
}
export function drawCritter(ctx, c, cx, cy, S, now) {
  ctx.fillStyle = PAL.shadow; ctx.fillRect(cx - 2 * S, cy, 5 * S, S);
  if (c.sp.fly && c.flee) { drawPix(ctx, WING[Math.floor(now / 70) % 3], { a: c.sp.pal.a, b: c.sp.pal.c }, null, cx, cy - c.z * S, S, c.flip); return; }
  drawPix(ctx, c.sp.px[c.go > 0 || c.flee ? Math.floor(now / 90) % 2 : (now / 700 + c.seed) % 3 < .4 ? 1 : 0], c.sp.pal, null, cx, cy - Math.round(c.z) * S, S, c.flip);
}
const at = (view, x, y) => view.toScreen(x, y, heightAt(Math.round(x), Math.round(y)) || 0);
const twinkle = (c, now) => Math.max(0, Math.sin(now / 420 + c.seed * 7));      // fireflies blink on and off

// ---- weather -----------------------------------------------------------------------------------------------------
// n motes, drift (art px / s), sway (art px), colours, size, alpha
const WEATHER = [
  { n: 26, vx: 7, vy: 11, sway: 10, cols: ['#8fd04a', '#c8e86a', '#ffd23f', '#ff9ad0'], w: 2, h: 1, a: .8 },    // jungle: leaves and petals
  { n: 24, vx: 4, vy: -3, sway: 14, cols: ['#b8d88a', '#8ab0a0'], w: 1, h: 1, a: .6 },                          // swamp: spores
  { n: 24, vx: 9, vy: 5, sway: 6, cols: ['#d8d0c8', '#a89c94', '#ff9a4a'], w: 1, h: 1, a: .65 },                // castle: ash and stray embers
  { n: 90, vx: -14, vy: 26, sway: 7, cols: ['#ffffff', '#dfeeff'], w: 1, h: 1, a: .95 },                        // mountains: snow
  { n: 40, vx: 95, vy: 7, sway: 3, cols: ['#fff0c0', '#e8cc88'], w: 5, h: 1, a: .45 },                          // desert: blown sand
  { n: 46, vx: 5, vy: -17, sway: 9, cols: ['#ffd23f', '#ff8a2a', '#ff5a1a', '#7a6a68'], w: 1, h: 1, a: .9 },         // hell: embers going up
  { n: 22, vx: 2, vy: 3, sway: 9, cols: ['#ffe2a8', '#c8b088'], w: 1, h: 1, a: .55 },                           // dungeons: dust in the torchlight
];
const fr = v => v - Math.floor(v);
function drawWeather(ctx, view, now) {
  const S = view.S, w = WEATHER[G.dg ? 6 : biome(G.P.x, G.P.y)] || WEATHER[6], W = view.w / S + 20, H = view.h / S + 20, t = now / 1000;
  for (let i = 0, n = Math.round(w.n * quality); i < n; i++) {
    const a = fr(i * .61803), b = fr(i * .75487), k = .6 + .8 * fr(i * .5698);
    const x = (mod(a * W + view.ox / S + w.vx * k * t + Math.sin(t * k + i) * w.sway, W) - 10) * S, y = (mod(b * H + view.oy / S + w.vy * k * t, H) - 10) * S;
    const q = screenToTile((x - view.ox) / S, (y - view.oy) / S, 0);
    if (!isVis(Math.floor(q.x), Math.floor(q.y))) continue;
    ctx.globalAlpha = w.a * (.55 + .45 * Math.sin(t * 2 * k + i)); ctx.fillStyle = w.cols[i % w.cols.length];
    ctx.fillRect(Math.round(x), Math.round(y), w.w * S, w.h * S);
  }
  ctx.globalAlpha = 1;
}

/** 'air' (before lighting): fliers, flocks, weather. 'glow' (after lighting): light shafts, fireflies, campfire motes. */
export function drawAmbience(ctx, view, layer, now) {
  if (!quality || !G.P) return;
  const S = view.S, inf = dayInfo(G.turn || 0);
  ctx.save();
  if (layer === 'air') {
    for (const c of zoo) {
      if (c.sp.move !== 'flutter' || c.sp.glow || !isVis(Math.round(c.x), Math.round(c.y))) continue;
      const p = at(view, c.x, c.y), z = c.z + Math.sin(now / 260 + c.seed) * 3;
      ctx.fillStyle = PAL.shadow; ctx.fillRect(Math.round(p.x) - S, Math.round(p.y), 2 * S, S);
      drawPix(ctx, c.sp.px[Math.floor(now / 85 + c.seed) % c.sp.px.length], c.sp.pal, c.col, p.x, p.y - z * S, S, c.flip);
    }
    if (flock) {
      const c0 = flock.dir * (flock.t * 62 - 380), pal = { a: flock.night ? '#3a2c58' : FLOCK[flock.b], b: flock.night ? '#6a4a8a' : '#ffb347' };
      for (let i = 0; i < flock.n; i++) {
        const row = Math.ceil(i / 2), side = i % 2 ? 1 : -1;
        const x = (flock.wx + c0 - flock.dir * row * 13) * S + view.ox, y = (flock.wy + flock.y + side * row * 7 + Math.sin(now / 300 + i) * 2) * S + view.oy;
        ctx.fillStyle = PAL.shadow; ctx.fillRect(Math.round(x) - 2 * S, Math.round(y) + 62 * S, 5 * S, S);
        drawPix(ctx, WING[[0, 1, 2, 1][Math.floor(now / 110 + i * .7) % 4]], pal, null, x, y, S, flock.dir < 0);
      }
    }
    drawWeather(ctx, view, now);
  } else {
    ctx.globalCompositeOperation = 'lighter';
    // light shafts: a few fixed spots per biome, strongest at dawn and dusk (jungle, ruins)
    const P = G.P, key = P.x + ',' + P.y + wasIn;
    if (key !== beamKey) {
      beamKey = key; beams = [];
      if (!G.dg) for (let y = P.y - 9; y <= P.y + 9; y++) for (let x = P.x - 9; x <= P.x + 9; x++)
        if (h2(mod(x, WS), mod(y, WS), 733) > .972 && isVis(x, y) && (biome(x, y) === 0 || biome(x, y) === 2)) beams.push({ x, y });
    }
    if (inf.light >= .75) for (const b of beams) {
      const p = at(view, b.x, b.y), g = ctx.createLinearGradient(0, p.y - 92 * S, 0, p.y + 4 * S), k = .17 * (1 + .35 * Math.sin(now / 1700 + b.x * 3 + b.y)) * (inf.phase === 'day' ? 1 : 1.5);
      g.addColorStop(0, 'rgba(255,236,170,0)'); g.addColorStop(.5, `rgba(255,236,170,${k * .7})`); g.addColorStop(1, `rgba(255,224,140,${k})`);
      ctx.fillStyle = g; ctx.beginPath();
      ctx.moveTo(p.x + 26 * S, p.y - 92 * S); ctx.lineTo(p.x + 42 * S, p.y - 92 * S); ctx.lineTo(p.x + 11 * S, p.y + 2 * S); ctx.lineTo(p.x - 11 * S, p.y + 2 * S); ctx.fill();
    }
    for (const c of zoo) {
      if (!c.sp.glow || !isVis(Math.round(c.x), Math.round(c.y))) continue;
      const p = at(view, c.x, c.y); ctx.globalAlpha = .25 + .75 * twinkle(c, now);
      drawPix(ctx, c.sp.px[0], c.sp.pal, null, p.x, p.y - (c.z + Math.sin(now / 500 + c.seed) * 4) * S, S, false);
    }
    const cp = !G.dg && P.camp;
    if (cp && isVis(cp.x, cp.y)) { const p = at(view, cp.x, cp.y); drawAura(ctx, p.x, p.y, S, now, '#ffd23f', 14, 16); }
  }
  ctx.restore();
}

/** Motes spiralling up round a point: elites, bosses, campfires. Device px in; opaque so it reads on snow and sand. */
export function drawAura(ctx, cx, cy, S, now, col, rx, n) {
  if (!quality) return;
  ctx.save(); ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = col;
  for (let i = 0; i < n; i++) {
    const f = fr(now / 1900 + i * .61803), a = i * 2.4 + f * 3;
    ctx.globalAlpha = Math.sin(f * Math.PI) * .9;
    ctx.fillRect(Math.round(cx + Math.cos(a) * rx * (1 - f * .5) * S), Math.round(cy + (Math.sin(a) * rx * .4 - f * 44) * S), S * (i % 2 ? 1 : 2), S * (i % 2 ? 1 : 2));
  }
  ctx.restore();
}

/** The colour an item shines with on the ground: Legendary, Masterwork and scrolls stand out; the rest do not. */
export function itemShine(it) {
  if (!it) return null;
  if (it.kind === 'scroll') return '#b79bff';
  return it.kind === 'gear' ? { '#fa3': '#ffaa33', '#6af': '#66aaff' }[it.col] || null : null;
}
const rgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const RGB = { boss: [255, 70, 60], elite: [190, 90, 255], orange: rgb('#ffaa33'), hero: [255, 176, 96] };

/** Everything that gives off its own light besides terrain, camp and burning (those are lighting.js's own).
 *  add(x, y, radius, strength, [r,g,b], lift): tile coordinates of the tile's CENTRE + .5, like the lighting pass. */
export function emissives(add, night, now) {
  const P = G.P;
  for (const m of G.mons || []) if ((m.boss || m.elite) && Math.abs(m.x - P.x) < 14 && Math.abs(m.y - P.y) < 14 && isVis(m.x, m.y) && (m.ai !== 'sneak' || m.seen))
    add(m.x + .5, m.y + .5, m.boss ? 4 : 2.6, (.45 + .1 * Math.sin(now / 300)) * (.5 + .5 * night), m.boss ? RGB.boss : RGB.elite, 10);
  if (night > .02 && G.players) for (const h of G.players.values())       // every hero carries a lantern
    if (h !== P && h.seat && !h.seat.over && (h.seat.dg ? h.seat.dg.k + '#' + h.seat.fi : 'ow') === wasIn && isVis(h.x, h.y)) add(h.x + .5, h.y + .5, 3, .85 * night, RGB.hero, 8);
  for (const c of zoo) if (c.sp.glow && isVis(Math.round(c.x), Math.round(c.y))) add(c.x + .5, c.y + .5, 1.5, .5 * twinkle(c, now) * (.3 + .7 * night), c.sp.glow, c.z);
}
export const critterCount = () => zoo.length;
