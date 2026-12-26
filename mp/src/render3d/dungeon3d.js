// render3d/dungeon3d.js — dungeon architecture: low passages that open into tall halls, a ceiling, columns, arches, stairs, a dais
// under the chest, torches and floor vents. Every kind of wall has its own style (STYLE). It is all drawn from the floor map: the
// rules know only wall and floor. world3d.js build() calls wall(), floor() and stairs() for each tile it shows.
import * as THREE from '../../../vendor/three.module.min.js';
import { G } from '../core/state.js';
import { terr, los } from '../world/world.js';
import { TERRAIN } from '../data/terrain.js';
import { rooms, ventHeat } from '../world/dungeon.js';
import { patch, hashc } from './mats.js';
import { landMaterial, rockMaterial } from './land.js';

const LOW = 2.05, TALL = 3.4, GRAND = 4.5, SUNK = -.15;       // ceilings: passage, room, great hall; passages lie a step lower
const GRAND_AREA = 95;                                        // tiles: a room this big is a great hall
const DAIS = [[2.6, .15], [1.6, .3]];                         // the round steps under the chest: radius, height
const STYLE = { jwall: 'temple', swall: 'timber', wall: 'castle', cwall: 'castle', pwall: 'tomb', hwall: 'hell', mwall: 'cave', rock: 'cave', srock: 'cave' };
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// ---- reading the floor once: heights and torchlight per tile -------------------------------------------------------------
const plans = new WeakMap();
function plan() {
  const f = G.dg.floors[G.dg.i]; let p = f && plans.get(f.map);
  if (p || !f) return p;
  const s = f.s, kind = (x, y) => { const d = TERRAIN[f.map[y] && f.map[y][x]]; return d ? d.kind : 'none'; }, solid = (x, y) => /solid|none/.test(kind(x, y));
  const { room, column } = rooms(s, solid), top = new Float32Array(s * s).fill(LOW), warm = new Float32Array(s * s), lift = new Float32Array(s * s), done = new Uint8Array(s * s);
  for (let k = 0; k < s * s; k++) if (room[k] && !done[k]) {
    const q = [k]; done[k] = 1;
    for (let i = 0; i < q.length; i++) for (const e of [1, -1, s, -s]) if (room[q[i] + e] && !done[q[i] + e]) { done[q[i] + e] = 1; q.push(q[i] + e); }
    for (const c of q) top[c] = q.length >= GRAND_AREA ? GRAND : TALL;
  }
  // a wall is as high as the highest room it stands beside
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) if (solid(x, y) && !column[y * s + x]) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const n = (y + b) * s + x + a; if (x + a >= 0 && y + b >= 0 && x + a < s && y + b < s && room[n] && !solid(x + a, y + b)) top[y * s + x] = Math.max(top[y * s + x], top[n]); }
  // torchlight, painted onto the tiles it reaches (the four real lights only follow the hero)
  let chest = null;
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    if (f.map[y][x] === 'chest') chest = [x, y];
    const flame = f.map[y][x] === 'torch' ? 1 : /^(up|down)$/.test(f.map[y][x]) ? .5 : 0;
    if (flame) for (let b = -5; b <= 5; b++) for (let a = -5; a <= 5; a++) {
      const X = x + a, Y = y + b, d = Math.hypot(a, b); if (d > 5.2 || X < 0 || Y < 0 || X >= s || Y >= s || (d > 1 && !los(x, y, X, Y))) continue;
      warm[Y * s + X] += flame * (1 - d / 5.2) ** 1.6 * (solid(X, Y) ? .8 : 1);
    }
  }
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) if (!solid(x, y) && !room[y * s + x]) lift[y * s + x] = SUNK;
  const dais = chest && [-2, -1, 0, 1, 2].every(b => [-2, -1, 0, 1, 2].every(a => !solid(chest[0] + a, chest[1] + b))) ? chest : null;
  if (dais) for (const [r, h] of DAIS) for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) if (Math.hypot(a, b) <= r) lift[(dais[1] + b) * s + dais[0] + a] = h;
  const alcove = new Map();                                    // wall tile -> the stairs that run into it
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) if (f.map[y][x] === 'up' || f.map[y][x] === 'down') { const side = SIDES.find(([a, b]) => solid(x + a, y + b) && !column[(y + b) * s + x + a]); if (side) alcove.set((y + side[1]) * s + x + side[0], [side, f.map[y][x] === 'up']); }
  p = { s, solid, room, column, top, warm, lift, dais, alcove };
  plans.set(f.map, p);
  return p;
}
const at = (p, a, x, y, no = 0) => (p && x >= 0 && y >= 0 && x < p.s && y < p.s ? a[y * p.s + x] : no);
/** Height of the wall at (x, y). A free-standing column does not stop the camera: it dissolves instead. */
export const wallTop = (x, y, forCamera) => { const p = plan(); return p && forCamera && at(p, p.column, x, y) ? 0 : at(p, p && p.top, x, y, LOW); };
/** The ceiling over (x, y): the camera stays under it. */
export const roofAt = (x, y) => { const p = plan(); return at(p, p && p.top, Math.round(x), Math.round(y), GRAND); };
/** Height of the floor at (x, y): sunk in passages, raised on the dais. */
export const floorAt = (x, y) => { const p = plan(); return at(p, p && p.lift, x, y); };

// ---- shapes: soft stone. All are one unit in size and scaled into place ----------------------------------------------------
/** A box with rounded edges. */
function softBox() {
  const g = white(new THREE.BoxGeometry(1, 1, 1, 3, 3, 3)), p = g.attributes.position, n = g.attributes.normal, E = .5, I = .4, v = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); for (const k of ['x', 'y', 'z']) if (Math.abs(v[k]) < .49) v[k] = Math.sign(v[k]) * I;      // the inner lines sit where the rounding starts
    c.set(Math.max(-I, Math.min(I, v.x)), Math.max(-I, Math.min(I, v.y)), Math.max(-I, Math.min(I, v.z)));
    v.sub(c).normalize(); n.setXYZ(i, v.x, v.y, v.z); c.addScaledVector(v, E - I); p.setXYZ(i, c.x, c.y, c.z);
  }
  return g;
}
/** A bar for the long trim: rounded along its length (x), flat at the ends, where the next one joins on. A quarter of a soft box. */
const bar = () => new THREE.ExtrudeGeometry(new THREE.Shape([[-.5, -.38], [-.38, -.5], [.38, -.5], [.5, -.38], [.5, .38], [.38, .5], [-.38, .5], [-.5, .38]].map(q => new THREE.Vector2(...q))), { depth: 1, bevelEnabled: false }).translate(0, 0, -.5).rotateY(Math.PI / 2);
/** A drum: a cylinder with a soft rim. */
const drum = () => new THREE.LatheGeometry([[0, -.5], [.46, -.5], [.5, -.45], [.5, .45], [.46, .5], [0, .5]].map(q => new THREE.Vector2(...q)), 16);
const white = g => g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3));      // natural rock wants vertex colours
const blob = () => white(new THREE.SphereGeometry(.5, 10, 7)), block = () => white(new THREE.BoxGeometry(1, 1, 1));
const lid = () => white(new THREE.PlaneGeometry(1, 1).rotateX(Math.PI / 2));
/** The doorway in a passage: a slab with an opening cut in it, in the style of the walls. Faces +z. */
const portal = style => () => {
  const o = new THREE.Shape([[-.5, 0], [.5, 0], [.5, LOW - SUNK], [-.5, LOW - SUNK]].map(q => new THREE.Vector2(...q))), h = new THREE.Path();
  if (style === 'timber') h.moveTo(-.36, 0).lineTo(-.36, 1.55).lineTo(-.2, 1.86).lineTo(.2, 1.86).lineTo(.36, 1.55).lineTo(.36, 0);
  else if (style === 'tomb') h.moveTo(-.42, 0).lineTo(-.33, 1.82).lineTo(.33, 1.82).lineTo(.42, 0);
  else if (style === 'hell') h.moveTo(-.38, 0).lineTo(-.38, 1.1).quadraticCurveTo(-.34, 1.62, 0, 2.02).quadraticCurveTo(.34, 1.62, .38, 1.1).lineTo(.38, 0);
  else h.moveTo(-.38, 0).lineTo(-.38, 1.5).absarc(0, 1.5, .38, Math.PI, 0, true).lineTo(.38, 0);
  h.closePath(); o.holes.push(h);
  return new THREE.ExtrudeGeometry(o, { depth: .3, bevelEnabled: true, bevelSize: .035, bevelThickness: .035, bevelSegments: 2, curveSegments: 9 }).translate(0, SUNK, -.15);
};

// ---- laying it out ----------------------------------------------------------------------------------------------------------
let W = null;                                                  // world3d.js: { shape(id, geometry, material), model(prop, kind), put(either, tile x, y, position, size, turn, colour), emit }
export function initDungeon3d(w) { W = w; }
const C = new THREE.Color(), GOLD = [2.1, 1.45, .45], EMBER = [3.2, .75, .12], DAY = [1.15, 1.02, .75];
/** How much torchlight falls on tile (x, y). */
export const torchlight = (x, y) => { const p = plan(); return at(p, p && p.warm, x, y); };
const stone = (geo, make, key, see = true) => W.shape(geo + key, make, () => (STYLE[key] === 'cave' ? rockMaterial(key) : landMaterial(key, true, see)));
const glow = () => patch(new THREE.MeshBasicMaterial({ color: 0xffffff }), { see: true });
const YAW = (dx, dy) => Math.atan2(dx, dy);                    // turns +z to face (dx, dy)

/** Everything on a wall tile beyond its plain block: what stands against each face that looks onto open floor.
 *  Returns '' when the plain block is wanted too, 'floor' for only a floor under it, 'none' for neither. */
export function wall(d, x, y, tone) {
  const p = plan(), style = STYLE[d.key] || 'castle', H = at(p, p.top, x, y, LOW), box = stone('soft', softBox, d.key), rail = stone('bar', bar, d.key), col = (k = 1) => C.setScalar(tone * k);
  const stair = p.alcove.get(y * p.s + x); if (stair) stairs(box, stone('drum', drum, d.key), x, y, ...stair, H, tone);
  if (at(p, p.column, x, y)) { column(d.key, style, x, y, ceilingNear(p, x, y), tone); return 'floor'; }
  for (const [dx, dy] of SIDES) {
    const fx = x + dx, fy = y + dy; if (p.solid(fx, fy) || (G.P.x - x) * dx + (G.P.y - y) * dy < -4) continue;      // or it faces away from the hero and the camera behind them
    if (stair && dx === -stair[0][0] && dy === -stair[0][1]) continue;
    const room = at(p, p.room, fx, fy), base = at(p, p.lift, fx, fy), roof = room ? H : LOW, r = hashc(x * 3 + dx, y * 3 + dy, 21), c4 = ((dx ? y : x) % 4 + 4) % 4, torch = terr(fx, fy).key === 'torch';
    /** A block on this face: a = along the wall, z0 = foot, w wide, h high, t thick. */
    const slab = (m, a, z0, w, h, t, c = col()) => W.put(m, x, y, x + dx * (.5 + t / 2 - .04) + (dx ? 0 : a), base + z0 + h / 2, y + dy * (.5 + t / 2 - .04) + (dx ? a : 0), w, h, t, dx ? Math.PI / 2 : 0, c);
    if (style === 'cave') {
      const b = stone('blob', blob, d.key), w = .9 + .5 * r, far = room && !torch;
      slab(b, .3 * (r - .5), roof * (.12 * r - .12) - .3, w, roof * .78, far ? .75 : .3, col(.9)); slab(b, .5 * (.5 - r), -.25, w * .8, .5 + .5 * r, far ? .8 : .35, col(.85));
      if (room) slab(b, .2 - .4 * r, roof - .75, 1.25, 1.1, .8, col(.75));
      continue;
    }
    if (style === 'timber') {
      const post = stone('drum', drum, d.key);
      W.put(post, x, y, x + dx * .53 + (dx ? 0 : -.5), base + roof / 2, y + dy * .53 + (dx ? -.5 : 0), .2, roof, .2, 0, col(.8));
      slab(rail, 0, .02, 1, .2, .1, col(.7)); if (room) { slab(rail, 0, 1.0, 1, .14, .08, col(.85)); slab(rail, 0, roof - .3, 1, .3, .16, col(.8)); }
      continue;
    }
    if (style === 'tomb') { slab(rail, 0, -.02, 1.02, .5, .26, col(1.05)); if (room) { slab(rail, 0, .44, 1.02, .5, .14, col(1.05)); slab(rail, 0, roof - .36, 1.02, .36, .28, col(1.1)); } slab(rail, 0, room ? 2.3 : 1.55, 1, .13, .09, C.setRGB(...GOLD)); continue; }
    if (style === 'hell') {
      slab(rail, 0, -.02, 1.02, .34 + .2 * r, .2, col(.8)); if (r < .6) slab(W.shape('seam', bar, glow), 0, .5 + .1 * r, .98, .045, .07, C.setRGB(...EMBER)); if (room) { slab(rail, 0, roof - .5, 1.02, .5, .2 + .16 * (c4 & 1), col(.8)); if (c4 === 2 && !torch) slab(box, 0, 0, .34, roof, .3, col(.7)); }
      continue;
    }
    slab(rail, 0, -.02, 1.02, .32, .16, col(.95));                                                    // plinth
    if (!room) continue;
    if (style === 'temple') { slab(rail, 0, roof - .8, 1.02, .26, .1, col()); slab(rail, 0, roof - .55, 1.02, .28, .2, col()); slab(rail, 0, roof - .28, 1.02, .28, .32, col()); if (c4 === 0 && !torch) slab(box, 0, 1.5, .5, .5, .1, col(1.15)); } else {
      slab(rail, 0, roof - .24, 1.02, .24, .24, col()); slab(box, 0, roof - .5, .44, .3, .16, col());                                       // corbels under a string course
      if (c4 === 0 && !torch) { slab(box, 0, 0, .5, roof * .62, .26, col()); slab(box, 0, roof * .62 - .02, .58, .14, .33, col(1.1)); }      // buttress
    }
  }
  if (style === 'cave' && !stair) W.put(stone('block', block, d.key), x, y, x, (H - 1) / 2, y, 1, H + 1, 1, 0, col(.9));
  return stair ? (stair[1] ? 'floor' : 'none') : style === 'cave' ? 'floor' : '';
}
const ceilingNear = (p, x, y) => Math.max(...SIDES.map(([a, b]) => at(p, p.top, x + a, y + b, LOW)));
/** A free-standing column, floor to ceiling, in the style of the place. */
function column(key, style, x, y, H, tone) {
  const m = stone(style === 'cave' ? 'blob' : 'drum', style === 'cave' ? blob : drum, key), put = (z0, h, w, k = 1, s = m, c) => W.put(s, x, y, x, z0 + h / 2, y, w, h, w, 0, c || C.setScalar(tone * k));
  if (style === 'cave') { put(-.7, H * .75, 1.15, .9); put(H * .1, H * .8, .62); put(H * .5, H * .75, 1.2, .8); return; }
  if (style === 'timber') { put(0, H, .34, .9); put(0, .3, .5, .8); for (const [a, b] of SIDES) W.put(m, x, y, x + a * .2, H - .45, y + b * .2, .13, .9, .13, 0, C.setScalar(tone * .8)); put(H - .22, .22, .8, .8); return; }
  const fat = style === 'tomb' ? .8 : .66;
  put(0, .16, .98, .95); put(.14, .16, .84); put(.28, H - .7, fat, 1); put(H - .5, .2, fat + .14); put(H - .32, .32, .98, .95);
  if (style === 'tomb') for (const z of [.75, H - .85]) put(z, .13, fat + .05, 1, m, C.setRGB(...GOLD));
  if (style === 'hell') for (const z of [.7, 1.5]) put(z, .05, fat + .03, 1, W.shape('seamO', drum, glow), C.setRGB(...EMBER));
  if (style === 'temple') put(H * .5, .14, fat + .08, 1.1);
}

/** Everything over and on a floor tile: its ceiling, the arch where a passage meets a room, the dais, what stands on it. */
export function floor(d, x, y, tone) {
  const p = plan(), key = G.dg.floors[G.dg.i].map[0][0], style = STYLE[key] || 'castle', room = at(p, p.room, x, y), H = at(p, p.top, x, y, LOW), col = k => C.setScalar(tone * k);
  W.put(stone('lid', lid, key, false), x, y, x, H, y, 1, 1, 1, 0, col(room ? .8 : .7));
  if (room) {
    if (style === 'cave') { const r = hashc(x, y, 23), b = stone('blob', blob, key); if (r < .3) W.put(b, x, y, x + r - .15, H, y + .15 - r, .3 + r * .6, .8 + r * 3.6, .3 + r * .6, 0, col(.8)); }
    else if ((x % 4 + 4) % 4 === 0) W.put(stone('bar', bar, key), x, y, x, H - .1, y, 1.02, .24, style === 'timber' ? .24 : .34, Math.PI / 2, col(.75));            // ribs across the ceiling
  } else {
    const across = p.solid(x, y - 1) && p.solid(x, y + 1), along = p.solid(x - 1, y) && p.solid(x + 1, y);
    for (const [dx, dy] of SIDES) if (at(p, p.room, x + dx, y + dy) && !p.solid(x + dx, y + dy)) {
      const h = at(p, p.top, x + dx, y + dy, LOW);
      W.put(stone('over', softBox, key, false), x, y, x + dx * .32, (LOW + h) / 2, y + dy * .32, dx ? .36 : 1.02, h - LOW + .04, dx ? 1.02 : .36, 0, col(1));                       // the wall over the door
      if (style !== 'cave' && (dx ? across : along)) W.put(stone('door', portal(style), key, false), x, y, x + dx * .38, 0, y + dy * .38, 1, 1, 1, YAW(dx, dy), col(1.1));
    }
    if (style !== 'cave' && across !== along && (x + y * 3) % 5 === 0 && !SIDES.some(([a, b]) => at(p, p.room, x + a, y + b))) W.put(stone('door', portal(style), key, false), x, y, x, 0, y, 1, 1, .7, across ? Math.PI / 2 : 0, col(.9));
  }
  if (p.dais && p.dais[0] === x && p.dais[1] === y) for (const [r, h] of DAIS) W.put(stone('drum', drum, key), x, y, x, h / 2 - .02, y, r * 2, h + .04, r * 2, 0, col(1.05));
  if (d.key === 'torch') torch(p, x, y);
  if (d.key === 'vent') {
    W.put(ventShape(), x, y, x, .012, y, 1, 1, 1, 0, C.setScalar(1));
    W.put(W.model('vent', 0), x, y, x, 0, y, 1, 1, 1, 0, C.setScalar(1));
    W.put(W.model('jet', 0), x, y, x, 0, y, 1, .8 + .5 * hashc(x, y, 31), 1, hashc(y, x, 31) * 6.28, C.setScalar(1));
  }
}
const ventShape = () => W.shape('ventglow', () => new THREE.PlaneGeometry(.84, .84).rotateX(-Math.PI / 2), () => patch(new THREE.MeshBasicMaterial({ color: 0x000000 })));

/** A torch hangs on the wall beside its tile; in a corner or out in the open it is a brazier on the floor. */
function torch(p, x, y) {
  const on = SIDES.filter(([a, b]) => p.solid(x + a, y + b));
  if (on.length !== 1) {
    const [a, b] = [on.reduce((s, q) => s + q[0], 0) * .12, on.reduce((s, q) => s + q[1], 0) * .12];
    W.put(W.model('torch', 1), x, y, x + a, 0, y + b, 1, 1, 1, 0, C.setScalar(1)); W.emit(x, y, 1.5, 'brazier'); return;
  }
  const [a, b] = on[0], out = at(p, p.column, x + a, y + b) ? .66 : .5, z = at(p, p.lift, x, y);
  W.put(W.model('torch', 0), x, y, x + a * out, z, y + b * out, 1, 1, 1, YAW(-a, -b), C.setScalar(1));
  W.emit(x + a * (out - .45), y + b * (out - .45), z + 1.8, 'torch');
}

/** The stairs run into the wall behind their tile, so the hero arrives at the foot of them: up toward the light, or down into the dark. */
function stairs(box, post, x, y, [dx, dy], up, H, tone) {
  const c = k => C.setScalar(tone * k), put = (m, f, a, z0, w, h, t, k = 1) => W.put(m, x, y, x + dx * f + (dx ? 0 : a), z0 + h / 2, y + dy * f + (dx ? a : 0), dx ? t : w, h, dx ? w : t, 0, c(k));
  for (let i = 0; i < 5; i++) put(box, -.4 + i * .2, 0, up ? 0 : -1.4, .9, up ? .22 * (i + 1) : 1.4 - .24 * (i + 1), .24, up ? 1 + .12 * i : .9 - .15 * i);
  put(box, .46, 0, -1.4, 1.02, H + 1.4, .1, up ? .9 : .25);                                         // the back of the stairwell
  put(box, 0, 0, 2.2, 1.02, H - 2.2, 1.02);                                                         // the wall above it
  for (const e of [-1, 1]) { put(box, .1, e * .47, -1.4, .1, 3.7, .9, .8); put(post, -.52, e * .5, 0, .24, 2.25, .24, 1.15); }
  put(box, -.52, 0, 2.18, 1.3, .26, .3, 1.15);
  W.emit(x - dx * .55, y - dy * .55, 1.7, 'torch');
  W.put(W.shape('seam', bar, glow), x, y, x + dx * .42, up ? 1.65 : -.85, y + dy * .42, dx ? .06 : .84, up ? 1.1 : .8, dx ? .84 : .06, 0, C.setRGB(...(up ? DAY : EMBER)));      // daylight at the top, something burning at the bottom
}

// ---- every frame: the vents breathe --------------------------------------------------------------------------------------------
export function updateDungeon(now) {
  if (!plan()) return;
  const ventMesh = ventShape().mesh, jetMesh = W.model('jet', 0).mesh, h = ventHeat(), k = Math.min(1, h) ** 1.5 * (.85 + .15 * Math.sin(now / 45));
  ventMesh.material.color.setRGB(.05 + 3.4 * k, .03 + 1 * k, .02 + .15 * k); jetMesh.visible = h > 1 && jetMesh.count > 0;
}
