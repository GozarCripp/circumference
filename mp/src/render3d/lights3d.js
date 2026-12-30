// render3d/lights3d.js — a pool of four real lights that sit on the nearest torches, braziers and lava.
import * as THREE from '../../../vendor/three.module.min.js';
import { CURVE } from './mats.js';
import { glow } from './fire3d.js';

const KINDS = {                                        // colour, brightness, reach, how much it flickers, most lit at once (fires flicker with their own flame)
  lava: [0xff4a12, 18, 8, .05, 2], torch: [0xffb47a, 8, 8.5, .14, 4], brazier: [0xffa466, 22, 11, .10, 4], vent: [0xff8a3c, 30, 9, .06, 1],
};
const REACH = 18, APART = 2.5;                         // tiles: how far off a light still counts, and the gap between two (a lava river is many emitters)
const emitters = new Map();                            // 'x,y,z' -> { key, x, y, z, kind }; the key lets a rebuilt world keep its lights
let slots = [], flashes = [], enabled = () => true, last = 0, pickAt = 0, want = [];

/** on: a function saying whether the graphics setting allows these lights. The count of lights never changes otherwise, so no shader recompiles mid-game. */
export function initLights(scene, on) {
  enabled = on; clearEmitters();
  slots = [0, 1, 2, 3].map(i => {
    const light = new THREE.PointLight(0xffffff, 0, 8, 1.2);
    light.layers.enableAll(); scene.add(light);        // water is drawn in its own pass and is lit too
    return { light, e: null, k: 0, ph: i * 2.1 };
  });
}
export function clearEmitters() { emitters.clear(); pickAt = 0; }
/** x, y in tiles, z = height of the light: about .9 above lava, a light at the ground only grazes it. Call clearEmitters() first when the world is rebuilt. */
export function emit(x, y, z, kind) { const key = x + ',' + y + ',' + z; emitters.set(key, { key, x, y, z, kind }); pickAt = 0; }

/** A spell or a blast lights its surroundings for `ms`: one of the four lights leaves its torch for that long, and never more than two do.
 *  { x, y, z, col, power, reach, ms }; with x2, y2, z2 and fly it first travels there in `fly` ms, and is brightest on arrival. */
export function flash(f) { f.t0 = last; if (flashes.length > 1) flashes.sort((a, b) => glare(a, last) - glare(b, last)).shift(); flashes.push(f); }
/** Brightness 0..1 of a flash: up at once, then dying away. */
function glare(f, now) { const t = now - f.t0, fly = f.fly || 0; return t < fly ? .4 * Math.min(1, t / 40) : Math.max(0, Math.min(1, (t - fly) / 30, 1 - (t - fly) / (f.ms - fly))) ** 1.6; }

/** The nearest emitters to light, at most four. held: keys lit now, which win a near tie so lights do not swap back and forth. */
export function pick(list, cx, cy, held) {
  const near = [], out = [];
  for (const e of list) { const d = Math.hypot(e.x - cx, e.y - cy); if (d < REACH) near.push([d - (held.has(e.key) ? 1.5 : 0), e]); }
  near.sort((a, b) => a[0] - b[0]);
  for (const [, e] of near) {
    if (out.length === 4) break;
    if (out.filter(o => o.kind === e.kind).length < KINDS[e.kind][4] && out.every(o => Math.hypot(o.x - e.x, o.y - e.y) >= APART)) out.push(e);
  }
  return out;
}

export function updateLights(cx, cy, now) {
  const on = enabled(), dt = Math.min(100, Math.max(0, now - last)); last = now;
  for (const s of slots) s.light.visible = on;
  if (!on) return;
  if (now >= pickAt) { pickAt = now + 200; want = pick(emitters.values(), cx, cy, new Set(slots.map(s => s.e && s.e.key))); }
  for (let i = flashes.length - 1; i >= 0; i--) if (now - flashes[i].t0 >= flashes[i].ms) flashes.splice(i, 1);
  for (const f of flashes) if (!slots.some(s => s.f === f)) {              // the light that matters least: dark, or furthest off
    let b = null, bd = -1; for (const s of slots) if (!flashes.includes(s.f)) { const d = s.k < .03 ? 1e9 : Math.hypot(s.light.position.x - cx, s.light.position.z - cy); if (d > bd) { bd = d; b = s; } }
    b.f = f;
  }
  for (const s of slots) {
    const f = s.f;
    if (f && !flashes.includes(f)) { s.f = null; s.k = 0; }                // back to its torch, fading in
    else if (f) {
      const g = f.fly ? Math.min(1, (now - f.t0) / f.fly) : 0, x = f.x + g * ((f.x2 ?? f.x) - f.x), y = f.y + g * ((f.y2 ?? f.y) - f.y);
      s.light.color.set(f.col); s.light.distance = f.reach; s.light.intensity = f.power * glare(f, now);
      s.light.position.set(x, f.z + g * ((f.z2 ?? f.z) - f.z) - CURVE * ((x - cx) ** 2 + (y - cy) ** 2), y); continue;
    }
    const stay = s.e && want.some(e => e.key === s.e.key);
    s.k += ((stay ? 1 : 0) - s.k) * (1 - Math.exp(-dt / 160));
    if (!stay && s.k < .03) { s.k = 0; s.e = want.find(e => !slots.some(o => o.e && o.e.key === e.key)) || null; }   // dark: free to move
    if (!s.e) { s.light.intensity = 0; continue; }
    const [col, power, reach, flick] = KINDS[s.e.kind], { x, y, z } = s.e;
    s.light.color.set(col); s.light.distance = reach;
    s.light.intensity = power * s.k * (s.e.kind === 'lava' ? 1 : glow(s.e.kind, x, y, now)) * (1 + flick * (.6 * Math.sin(now / 90 + s.ph) + .4 * Math.sin(now / 37 + s.ph * 3)));
    s.light.position.set(x, z - CURVE * ((x - cx) ** 2 + (y - cy) ** 2), y);
  }
}

// ---- baked light: what every torch, brazier and pool of lava in a dungeon gives, worked out once per building of the land and kept in a small
// picture, one dot a tile (mats.js reads it). The four real lights only reach the nearest; low graphics has none of them at all ---------------------
export const GLOW = 128, GLOW_TOP = 4;                 // tiles the picture spans before it repeats; the brightness its white stands for
const bakedPx = new Uint8Array(GLOW * GLOW * 4), sum = new Float32Array(GLOW * GLOW * 4), HUE = new THREE.Color();
export const baked = new THREE.DataTexture(bakedPx, GLOW, GLOW);
baked.magFilter = baked.minFilter = THREE.LinearFilter; baked.wrapS = baked.wrapT = THREE.RepeatWrapping; baked.needsUpdate = true;
/** sees(x0, y0, x1, y1): nothing solid between two tiles. */
export function bake(sees) {
  sum.fill(0);
  for (const { x, y, z, kind } of emitters.values()) {
    const [col, power, reach] = KINDS[kind], X = Math.round(x), Y = Math.round(y), n = Math.ceil(reach), hue = HUE.set(col).toArray();
    for (let b = -n; b <= n; b++) for (let a = -n; a <= n; a++) {
      const d = Math.hypot(X + a - x, Y + b - y, z); if (d >= reach || !sees(X, Y, X + a, Y + b)) continue;
      const k = power / Math.PI * d ** -1.2 * (1 - (d / reach) ** 4) ** 2 * (.35 + .65 * z / d), o = ((Y + b & GLOW - 1) * GLOW + (X + a & GLOW - 1)) * 4;           // as a real light falls off, on a floor
      for (let i = 0; i < 3; i++) { const v = k * hue[i]; sum[o + i] = kind === 'lava' ? Math.max(sum[o + i], v) : sum[o + i] + v; }                       // a pool is many emitters: they do not add up
    }
  }
  for (let i = 0; i < sum.length; i++) bakedPx[i] = 255 * Math.sqrt(Math.min(1, sum[i] / GLOW_TOP));                                                                 // the root keeps the dim end smooth
  baked.needsUpdate = true;
}
