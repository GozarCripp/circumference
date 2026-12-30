// render3d/dungeon3d.js — dungeon architecture: low passages that open into tall halls, columns, arches, stairs, a dais
// under the chest, torches and floor vents. Every kind of wall has its own style (STYLE). It is all drawn from the floor map: the
// rules know only wall and floor. There is no ceiling: the camera looks down over the walls, and the dark closes the place off above.
// world3d.js build() calls wall(), floor() and stairs() for each tile it shows.
import * as THREE from '../../../vendor/three.module.min.js';
import { G } from '../core/state.js';
import { terr, los } from '../world/world.js';
import { TERRAIN } from '../data/terrain.js';
import { rooms } from '../world/dungeon.js';
import { patch, hashc } from './mats.js';
import { landMaterial, rockMaterial } from './land.js';
import { fetchBin, loadBin } from './bin.js';

const LOW = 2.05, TALL = 3.4, SUNK = -.15;                    // wall heights: passage, room; passages lie a step lower
const DAIS = [[2.6, .15], [1.6, .3]];                         // the round steps under the chest: radius, height
const STYLE = { jwall: 'temple', swall: 'timber', wall: 'castle', cwall: 'castle', pwall: 'tomb', hwall: 'hell', mwall: 'cave', rock: 'cave', srock: 'cave' };
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// ---- reading the floor once: heights and torchlight per tile -------------------------------------------------------------
const plans = new WeakMap();
function plan() {
  const f = G.dg.floors[G.dg.i]; let p = f && plans.get(f.map);
  if (p || !f) return p;
  const s = f.s, kind = (x, y) => { const d = TERRAIN[f.map[y] && f.map[y][x]]; return d ? d.kind : 'none'; }, solid = (x, y) => /solid|none/.test(kind(x, y));
  const { room, column } = rooms(s, solid), top = new Float32Array(s * s).fill(LOW), warm = new Float32Array(s * s), lift = new Float32Array(s * s);
  // a wall beside a room is as high as the room
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (x + a >= 0 && x + a < s && room[(y + b) * s + x + a] && !solid(x + a, y + b)) top[y * s + x] = TALL;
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
/** Whether (x, y) is rock right through: no column or stairs stand in it. */
export const massive = (x, y) => { const p = plan(); return !!p && p.solid(x, y) && !at(p, p.column, x, y) && !p.alcove.has(y * p.s + x); };
/** Which way the stairs at (x, y) of a floor run into the wall: [dx, dy, up], or null. map: a floor that has been drawn. */
export function stairSide(map, x, y) { const p = plans.get(map); for (const s of p ? SIDES : []) { const a = p.alcove.get((y + s[1]) * p.s + x + s[0]); if (a && a[0] === s) return [...s, a[1]]; } return null; }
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
const drum = () => white(new THREE.LatheGeometry([[0, -.5], [.46, -.5], [.5, -.45], [.5, .45], [.46, .5], [0, .5]].map(q => new THREE.Vector2(...q)), 16));
const white = g => g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3));      // natural rock wants vertex colours
const blob = () => white(new THREE.SphereGeometry(.5, 10, 7)), block = () => white(new THREE.BoxGeometry(1, 1, 1));
/** The doorway in a passage: a slab with an opening cut in it, in the style of the walls. Faces +z. */
const portal = style => () => {
  const o = new THREE.Shape([[-.5, 0], [.5, 0], [.5, LOW - SUNK], [-.5, LOW - SUNK]].map(q => new THREE.Vector2(...q))), h = new THREE.Path();
  if (style === 'timber') h.moveTo(-.36, 0).lineTo(-.36, 1.55).lineTo(-.2, 1.86).lineTo(.2, 1.86).lineTo(.36, 1.55).lineTo(.36, 0);
  else if (style === 'tomb') h.moveTo(-.42, 0).lineTo(-.33, 1.82).lineTo(.33, 1.82).lineTo(.42, 0);
  else if (style === 'hell') h.moveTo(-.38, 0).lineTo(-.38, 1.1).quadraticCurveTo(-.34, 1.62, 0, 2.02).quadraticCurveTo(.34, 1.62, .38, 1.1).lineTo(.38, 0);
  else h.moveTo(-.38, 0).lineTo(-.38, 1.5).absarc(0, 1.5, .38, Math.PI, 0, true).lineTo(.38, 0);
  h.closePath(); o.holes.push(h);
  return white(new THREE.ExtrudeGeometry(o, { depth: .3, bevelEnabled: true, bevelSize: .035, bevelThickness: .035, bevelSegments: 2, curveSegments: 9 }).translate(0, SUNK, -.15));
};

// ---- laying it out ----------------------------------------------------------------------------------------------------------
let W = null;                                                  // world3d.js: { shape(id, geometry, material), model(prop, kind), put(either, tile x, y, position, size, turn, colour), emit }
export function initDungeon3d(w) { W = w; }
const C = new THREE.Color(), GOLD = [2.1, 1.45, .45], EMBER = [3.2, .75, .12], DAY = [.8, .72, .52], LAMP = [.88, .91, 1], SPILT = [.24, .25, .29], SPILL = 3;      // LAMP: the light round the stairs' door; SPILL: how far it reaches over the floor
/** How much torchlight falls on tile (x, y). */
export const torchlight = (x, y) => { const p = plan(); return at(p, p && p.warm, x, y); };
const stone = (geo, make, key) => W.shape(geo + key, make, () => (STYLE[key] === 'cave' ? rockMaterial(key) : landMaterial(key, true, true)));
const glow = () => patch(new THREE.MeshBasicMaterial({ color: 0xffffff }), { see: true, wall: true });
const spilt = () => patch(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), { see: true });
const YAW = (dx, dy) => Math.atan2(dx, dy);                    // turns +z to face (dx, dy)

/** Everything on a wall tile beyond its plain block: what stands against each face that looks onto open floor.
 *  Returns '' when the plain block is wanted too, 'floor' for only a floor under it, 'none' for neither. */
export function wall(d, x, y, tone) {
  const p = plan(), style = STYLE[d.key] || 'castle', H = at(p, p.top, x, y, LOW), box = stone('soft', softBox, d.key), rail = stone('bar', bar, d.key), col = (k = 1) => C.setScalar(tone * k);
  const stair = p.alcove.get(y * p.s + x); if (stair) stairs(box, x, y, ...stair, H, tone);
  if (at(p, p.column, x, y)) { column(d.key, style, x, y, TALL, tone); return 'floor'; }
  for (const [dx, dy] of SIDES) {
    const fx = x + dx, fy = y + dy; if (p.solid(fx, fy) || (G.P.x - x) * dx + (G.P.y - y) * dy < -4) continue;      // or it faces away from the hero and the camera behind them
    if (stair && dx === -stair[0][0] && dy === -stair[0][1]) continue;
    const room = at(p, p.room, fx, fy), base = at(p, p.lift, fx, fy), roof = room ? H : LOW, r = hashc(x * 3 + dx, y * 3 + dy, 21), c4 = ((dx ? y : x) % 4 + 4) % 4, torch = terr(fx, fy).key === 'torch';
    /** A block on this face: a = along the wall, z0 = foot, w wide, h high, t thick. */
    const slab = (m, a, z0, w, h, t, c = col()) => W.put(m, x, y, x + dx * (.5 + t / 2 - .04) + (dx ? 0 : a), base + z0 + h / 2, y + dy * (.5 + t / 2 - .04) + (dx ? a : 0), w, h, t, dx ? Math.PI / 2 : 0, c);
    if (style === 'cave') {
      const b = stone('blob', blob, d.key), w = .9 + .5 * r, far = room && !torch && ![-1, 1].some(e => p.alcove.has((y + dx * e) * p.s + x + dy * e));      // thin beside the stairs, or it hides their frame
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
  return stair ? (stair[1] ? 'floor' : 'none') : style === 'cave' ? 'none' : '';
}
/** A free-standing column, as high as the walls, in the style of the place. */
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

/** Everything over and on a floor tile: the arch where a passage meets a room, the dais, what stands on it. */
export function floor(d, x, y, tone) {
  const p = plan(), key = G.dg.floors[G.dg.i].map[0][0], style = STYLE[key] || 'castle', col = k => C.setScalar(tone * k);
  if (!at(p, p.room, x, y)) {
    const across = p.solid(x, y - 1) && p.solid(x, y + 1), along = p.solid(x - 1, y) && p.solid(x + 1, y);
    for (const [dx, dy] of SIDES) if (at(p, p.room, x + dx, y + dy) && !p.solid(x + dx, y + dy)) {
      W.put(stone('over', softBox, key), x, y, x + dx * .32, (LOW + TALL) / 2, y + dy * .32, dx ? .36 : 1.02, TALL - LOW + .04, dx ? 1.02 : .36, 0, col(1));                       // the wall over the door
      if (style !== 'cave' && (dx ? across : along)) W.put(stone('door', portal(style), key), x, y, x + dx * .38, 0, y + dy * .38, 1, 1, 1, YAW(dx, dy), col(1.1));
    }
    if (style !== 'cave' && across !== along && (x + y * 3) % 5 === 0 && !SIDES.some(([a, b]) => at(p, p.room, x + a, y + b))) W.put(stone('door', portal(style), key), x, y, x, 0, y, 1, 1, .7, across ? Math.PI / 2 : 0, col(.9));
  }
  if (p.dais && p.dais[0] === x && p.dais[1] === y) for (const [r, h] of DAIS) W.put(stone('drum', drum, key), x, y, x, h / 2 - .03, y, r * 2, h + .04, r * 2, 0, col(1.05));
  if (d.key === 'torch') torch(p, x, y);
  if (d.key === 'portal') {                                    // the way out: a free-standing arch full of daylight
    const z = at(p, p.lift, x, y), on = SIDES.filter(([a, b]) => p.solid(x + a, y + b)), px = x - .4 * on.reduce((s, q) => s + q[0], 0), py = y - .4 * on.reduce((s, q) => s + q[1], 0), turn = on.length === 1 ? -on[0][0] * Math.PI / 4 : 0;      // clear of the wall behind it, and never edge-on to the hall
    stone('door', portal(style), key); W.shape('seam', bar, glow); W.part('way', x, y, px, z, py, turn, () => true, { arch: 'door' + key, tone: tone * 1.2 });
  }
  if (d.key === 'vent') {
    W.put(W.model('vent', 0), x, y, x, 0, y, 1, 1, 1, 0, C.setScalar(1));
    W.burn(x, y, .012, 'vent'); W.emit(x, y, 1.1, 'vent');
  }
}
/** A torch hangs on the wall beside its tile; in a corner or out in the open it is a brazier on the floor. */
function torch(p, x, y) {
  const on = SIDES.filter(([a, b]) => p.solid(x + a, y + b));
  if (on.length !== 1) {
    const [a, b] = [on.reduce((s, q) => s + q[0], 0) * .12, on.reduce((s, q) => s + q[1], 0) * .12];
    W.put(W.model('torch', 1), x, y, x + a, 0, y + b, 1, 1, 1, 0, C.setScalar(1)); W.burn(x + a, y + b, .8, 'brazier'); W.emit(x, y, 1.5, 'brazier'); return;
  }
  const [a, b] = on[0], out = at(p, p.column, x + a, y + b) ? .66 : .5, z = at(p, p.lift, x, y);
  W.put(W.model('torch', 0), x, y, x + a * out, z, y + b * out, 1, 1, 1, YAW(-a, -b), C.setScalar(1));
  W.burn(x + a * (out - .24), y + b * (out - .24), z + 1.52, 'torch');
  W.emit(x + a * (out - .8), y + b * (out - .8), z + 1.8, 'torch');
}

// The frames round those doors, one for each biome (jungle jaguar, castle great helm, mountain stonework, desert gods, hell's clubhouse), carved in Blender by docs/blender/doors.py.
// Not waited for: until they are here, and in the swamp, which has none, the frame is plain.
let carved = {}; fetchBin('doors').then(b => { carved = loadBin(b, false); }, () => {});
/** Their paint, stone and metal: colour alpha .5 shines, 1 glows. */
function carving() {
  const m = patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { see: true, wall: true, carved: true }), land = m.onBeforeCompile;
  m.onBeforeCompile = s => {
    land(s);
    s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n{ vec2 q = vec2(vW.x + vW.z, vW.y); diffuseColor.rgb *= vColor.a > .3 ? .85 + .3 * n2(q * 22.) : .5 + .55 * n2(q * 9.) + .5 * n2(q * 47.); }')
      .replace('#include <opaque_fragment>', `if (vColor.a > .8) outgoingLight = vColor.rgb * 1.6;
  else if (vColor.a > .3) { vec3 V = normalize(cameraPosition - vW), N = inverseTransformDirection(normal, viewMatrix); float k = pow(max(0., dot(reflect(-V, N), normalize(vec3(.3, .8, .4)))), 14.); outgoingLight += outgoingLight * (.35 + 2.2 * k); }
#include <opaque_fragment>`);
  };
  return m;
}
/** The door to another floor, in wall tile (x, y) and facing (dx, dy): a heavy frame, unlike any wall, a line of white light round the opening, and that light spilling out over the floor. */
function doorway(x, y, dx, dy, tone) {
  const box = W.shape('frame', softBox, () => patch(new THREE.MeshLambertMaterial({ color: 0xc9c3b4 }), { see: true, wall: true })), lamp = W.shape('lamp', block, glow), turn = YAW(dx, dy);
  /** f = how far out, a = along the wall, z0 = foot, w wide, h high, t thick. */
  const put = (m, f, a, z0, w, h, t, c) => W.put(m, x, y, x + dx * f + dy * a, z0 + h / 2, y + dy * f + dx * a, dx ? t : w, h, dx ? w : t, 0, c), col = k => C.setScalar(tone * k);
  const look = carved[G.dg.b];
  if (look) W.put(W.shape('door' + G.dg.b, () => look, carving), x, y, x + dx * .5, 0, y + dy * .5, 1, 1, 1, turn, col(1));
  else { put(box, .58, 0, 2.02, 1.5, .5, .5, col(.85)); put(box, .62, 0, 2.5, 1.9, .2, .7, col(1)); }
  put(lamp, .46, 0, 1.93, .76, .035, .1, C.setRGB(...LAMP));                                    // lintel and cornice
  W.put(W.shape('spill', () => spill(false), spilt), x, y, x + dx * .5, .03, y + dy * .5, 1, 1, SPILL, turn, C.setRGB(...SPILT));
  for (const e of [-1, 1]) {
    if (look) { if (G.dg.b === 5) W.burn(x + dx * .72 + dy * e * 1.02, y + dy * .72 + dx * e * 1.02, 1.76, 'torch'); } else {
      put(box, .58, e * .62, 0, .44, 2.1, .5, col(.85)); put(box, .6, e * .62, 0, .58, .4, .64, col(1)); put(box, .62, e * .62, 1.92, .62, .86, .74, col(1)); }      // post, foot and head
    put(lamp, .46, e * .365, 0, .035, 1.95, .1, C.setRGB(...LAMP));
    W.put(W.shape('spillEnd', () => spill(true), spilt), x, y, x + dx * .5 + dy * e * .5, .03, y + dy * .5 + dx * e * .5, SPILL, 1, SPILL, (dx ? -e : e) > 0 ? turn : YAW(dy * e, dx * e), C.setRGB(...SPILT));
  }
}
/** Light on the floor, brightest at the edge z = 0 and gone at z = 1; end: a quarter of a round pool from x = 0 on, that closes it off sideways. */
function spill(end) {
  const g = new THREE.PlaneGeometry(1, 1, end ? 10 : 1, 10).rotateX(-Math.PI / 2).translate(end ? .5 : 0, 0, .5), p = g.attributes.position, c = [];
  for (let i = 0; i < p.count; i++) { const k = Math.max(0, 1 - Math.hypot(end ? p.getX(i) : 0, p.getZ(i))) ** 2; c.push(k, k, k); }
  return g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
}

/** The stairs run into the wall behind their tile, so the hero arrives at the foot of them: up toward the light, or down into the dark. */
function stairs(box, x, y, [dx, dy], up, H, tone) {
  const c = k => C.setScalar(tone * k), put = (m, f, a, z0, w, h, t, k = 1) => W.put(m, x, y, x + dx * f + (dx ? 0 : a), z0 + h / 2, y + dy * f + (dx ? a : 0), dx ? t : w, h, dx ? w : t, 0, c(k));
  for (let i = 0; i < 5; i++) put(box, -.4 + i * .2, 0, up ? 0 : -1.4, .9, up ? .22 * (i + 1) : 1.4 - .24 * (i + 1), .24, up ? 1 + .12 * i : .9 - .15 * i);
  put(box, .46, 0, -1.4, 1.02, H + 1.4, .1, up ? .9 : .25);                                         // the back of the stairwell
  put(box, 0, 0, 2.2, 1.02, H - 2.2, 1.02);                                                         // the wall above it
  for (const e of [-1, 1]) { put(box, .1, e * .47, -1.4, .1, 3.7, .9, .8); }
  doorway(x, y, -dx, -dy, tone);
  W.emit(x - dx * .55, y - dy * .55, 1.7, 'torch');
  W.put(W.shape('seam', bar, glow), x, y, x + dx * .42, up ? 1.65 : -.85, y + dy * .42, dx ? .06 : .84, up ? 1.1 : .8, dx ? .84 : .06, 0, C.setRGB(...(up ? DAY : EMBER)));      // daylight at the top, something burning at the bottom
}
