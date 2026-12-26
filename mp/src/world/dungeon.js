// world/dungeon.js — every dungeon on the planet: 75 named types (data/dungeons.js), five layout families, ten
// twists, and the great pyramids. Port of classic enterPyr / gotoFloor / genFloor / openChest, adapted to G:
//   DG -> G.dg   PYR -> G.pyr (Map<WK(entrance), Dungeon>)   mons/items/seen -> G.mons/G.items/G.seen   P -> G.P
//
// Dungeon: { k, n, d, i, floors:[Floor|null…], type, b, dir, tw:{…twist state}, cl? }
//   type  dungeon type id (old saves without one are 'pyramid')     b  biome index   dir  +1 up / -1 down
//   cl    1 once the final chest was opened
// Floor:   { s, map:string[][], down:[x,y], up:[x,y], mons, items:Map<WK,Item>, seen:Uint8Array(s*s), looted?, keyed?, met? }
//   met   1 once the hero has walked into the boss's hall (the last floor's arena: ARENA x ARENA, four columns, no lock)
//   `down` is always the stairs BACK toward the entrance and `up` the way ON (or the chest on the last floor),
//   whatever the stair art says: in a descending dungeon the way back is drawn as 'up' and the way on as 'down'.
// Entering stashes the overworld in G.P.ow = { x, y, mons, items, npcs, seen, seenW, vis } and swaps the live
// lists for the floor's. Leaving restores them. Every swap ends with world.calcVis() and emit('floor').
//
// Twists (data/dungeons.js TWISTS): dark (vision 4, world.calcVis), flooded (deep pools: monsters cannot follow you
// in, the water bills you every other turn), locked (the way on is ringed by locked doors; a guarded key on the
// floor opens them), collapse (a turn budget per visit; at zero you are thrown out hurt and the place rearranges
// itself), swarm (more monsters, and more keep arriving out of sight), cursed (resting heals nothing), hoard (extra
// loot, extra guards, a richer chest), icy (you slide on ice until something stops you), trapped (hidden spike
// plates), toll (each staircase onward charges gold, or HP when you are broke).
// Every floor also has torches, and most have a strip of floor vents (ventHeat) that all fire on the same beat.
//
// The per-turn twist work is one listener on 'turn' that does nothing outside a dungeon and O(1) inside one
// (the swarm spawn tries a few random tiles once every 8 turns). Listeners are wired at import (bus only; no G access).
import { G, say } from '../core/state.js';
import { emit, onSim as on } from '../core/bus.js';
import { spawnCount, crowded } from '../game/formers.js';
const WALLISH = /wall|void|pillar|rock|deep|lock|tree/;   // tile keys that are not floor (for the crowding cap)
import { WS, BAG } from '../core/config.js';
import { R, pick, WK, wx } from '../core/util.js';
import { h2, dist0, calcVis, blocks, isDeep, isVis, free, monAt, terrKey, siteAtDoor, siteInfo, SITE } from './world.js';
import { mkMon } from '../game/monsters.js';
import { genGear, gearItem, scrollItem, potionItem, goldItem, pickup, pieces } from '../game/loot.js';
import { randomSpell } from '../game/spells.js';
import { hurt } from '../game/combat.js';
import { living, players, seatOf, sync, withPlayer } from '../game/players.js';
import { DTYPE, TWISTS } from '../data/dungeons.js';

const warned = new Set();
/** Run fn; a throw is logged once and never escapes into a turn. */
function guard(label, fn) {
  try { return fn(); } catch (e) {
    const key = label + ':' + (e && e.message);
    if (!warned.has(key)) { warned.add(key); console.error('[dungeon.' + label + ']', e); }
    return undefined;
  }
}

const ROUGH = ['jfloor', 'sfloor', 'cfloor', 'mfloor', 'pfloor', 'hfloor'];   // non-slippery floor per biome (icy patches)
const typeOf = D => (D && DTYPE[D.type]) || DTYPE.pyramid;
const dirOf = D => (D && D.dir === -1 ? -1 : 1);
/** How far from home floor i fights like: the last one is 60 tiles harder than the door, however many floors there are. */
const depth = (D, i) => D.d + 60 * i / Math.max(1, D.n - 1);
const curFloor = () => (G.dg ? G.dg.floors[G.dg.i] : null);
const fill = (str, D) => String(str || '').replace('{n}', D ? D.n : '?');

// =====================================================================================================================
// Entering, floors, leaving
// =====================================================================================================================

/** Floors in the pyramid whose entrance is at (x,y): 10 + floor(h2(wx(x), wx(y), 51) * 6). */
export function pyrFloorCount(x, y) { return 10 + Math.floor(h2(wx(x), wx(y), 51) * 6); }

/** Dungeon type of the entrance at (x, y) ('pdoor' tiles outside the site grid count as pyramids). */
function typeAtDoor(x, y) {
  const s = siteAtDoor(x, y);
  return (s && DTYPE[s.type]) || DTYPE.pyramid;
}
/** Floors of the dungeon of type t whose entrance is at (x, y) (seeded, so a door always promises the same). */
export function floorCountAt(x, y, t = typeAtDoor(x, y)) {
  if (t.id === 'pyramid') return pyrFloorCount(x, y);
  const [a, b] = t.floors;
  return a + Math.floor(h2(wx(x), wx(y), 57) * (b - a + 1));
}
const collapseBudget = D => 40 + 70 * D.n;

/** Player just stepped on an entrance ('pdoor' or a 'ddoor*'): create/reuse the Dungeon, stash the overworld, floor 0. */
export function enterPyr() {
  const P = G.P, k = WK(P.x, P.y);
  let D = G.pyr.get(k);
  if (!D) {
    const t = typeAtDoor(P.x, P.y);
    // d must be measured from the overworld, i.e. BEFORE G.dg is set.
    D = { k, n: floorCountAt(P.x, P.y, t), d: dist0(), floors: [], i: 0, type: t.id, b: t.biome, dir: t.dir === 'down' ? -1 : 1, tw: {} };
    if (t.twist === 'collapse') D.tw.left = collapseBudget(D);
    G.pyr.set(k, D);
  }
  if (!D.type) D.type = 'pyramid';
  if (!D.tw) D.tw = {};
  const t = typeOf(D);
  P.ow = { x: P.x, y: P.y, mons: G.mons, items: G.items, npcs: G.npcs, seen: G.seen, seenW: G.seenW, vis: G.vis };
  G.dg = D;
  gotoFloor(0, 'down');
  say(fill(t.enter, D));
  if (t.id !== 'pyramid') {
    say(`${t.name}: ${D.n} ${D.n === 1 ? 'floor' : 'floors'} ${dirOf(D) > 0 ? 'up' : 'down'}. ${t.boss.name} is said to be at the ${dirOf(D) > 0 ? 'top' : 'bottom'}.`, 'zone');
    if (t.twist && TWISTS[t.twist]) say(TWISTS[t.twist].line, 'sys');
    if (t.twist === 'collapse' && !D.cl) say(`By your estimate the ceiling has about ${D.tw.left} turns left in it.`, 'bad');
  }
  emit('dungeon', { kind: 'enter', dtype: t.id, b: t.biome, name: t.name });
}

/** Move to floor i, arriving on its 'down' (back) or 'up' (onward) stairs. i < 0 leaves the dungeon. Idempotent. */
export function gotoFloor(i, arrive) {
  G.auto = null;
  const P = G.P;
  if (i < 0) {
    const o = P.ow, t = typeOf(G.dg);
    if (o) {
      P.x = o.x; P.y = o.y;
      G.mons = o.mons || []; G.items = o.items || new Map(); G.npcs = o.npcs || [];
      G.seen = o.seen || new Uint8Array(WS * WS);
      G.vis = (o.vis && o.vis.length === G.seen.length) ? o.vis : new Uint8Array(G.seen.length);
    }
    G.seenW = WS;
    P.ow = null; G.dg = null;
    say(t.id === 'pyramid' || t.biome === 4 ? 'You step back into daylight. The sun, as ever, does not care.'
      : 'You step back outside. The planet has carried on without you, as is its habit.');
    calcVis();
    emit('floor', { dg: null, i: -1 });
    return;
  }
  const D = G.dg;
  if (!D) return;
  D.i = i;
  if (!D.floors[i]) D.floors[i] = genFloor(i);
  const f = D.floors[i];
  G.mons = f.mons; G.items = f.items; G.npcs = [];
  G.seen = f.seen; G.seenW = f.s; G.vis = new Uint8Array(f.s * f.s);
  const at = f[arrive === 'up' ? 'up' : 'down'];
  P.x = at[0]; P.y = at[1];
  const t = typeOf(D);
  const at1 = `${dirOf(D) > 0 ? 'Floor' : 'Level'} ${i + 1} of ${D.n}.`;
  if (i === D.n - 1) say(`${at1} The last one. There is a gate ahead, and it is not shut. Nobody has ever needed it to be.`);
  else if (arrive === 'down' && i > 0) say(`${at1} ${FLOOR_LINES[(i + D.k.length) % FLOOR_LINES.length]}`);
  if (t.twist === 'locked' && !f.keyed && i > 0 && arrive === 'down') say('The way on is locked. The key is somewhere on this floor.', 'sys');
  calcVis();
  emit('floor', { dg: D, i });
}

const FLOOR_LINES = [
  'The steps are worn hollow in the middle, and only in the one direction.',
  'Names are cut into the lintel, a long column of them. The last is not finished.',
  'The torches are lit. You have not yet met anyone who lights torches.',
  'There is a draught in the passage. It goes in, and stops, and goes out again.',
  'Somebody kept count of the days on this wall, in fives, and then in ones, and then in no order at all.',
  'The dust lies thick here except along one wall, where something walks.',
];
/** Said once, on crossing into the boss's hall. Keyed by what the walls are made of. */
const HALL_LINES = {
  jwall: 'The roots stop at the door, all in one line. Whatever they were growing away from is still in here.',
  swall: 'The boards are dry in this hall. Nothing else in the marsh has been dry for two hundred years.',
  wall: 'This was the great hall. The feast is over, the banners are down, and one guest never left.',
  cwall: 'They built this hall first, and the prison around it afterwards, in a hurry.',
  mwall: 'No pick made this cavern. The miners broke into it finished, and swept, and went home by another road.',
  rock: 'The mountain is hollow here. The old maps mark the place with a small drawing of an ear.',
  srock: 'The wind made this place, and then something shut the wind out. The sand has not moved since.',
  pwall: 'Forty masons carved this hall, and were paid by being left in it. One name on the wall has been kept clean.',
  hwall: 'The stone has melted and set, melted and set, once for every visitor. It is still warm.',
};

// =====================================================================================================================
// Generation
// =====================================================================================================================

/** Generate floor i of G.dg. */
export function genFloor(i) {
  const t = typeOf(G.dg);
  return guard('genTyped', () => genTyped(i, t)) || plainFloor(i, t);
}
/** One square room with both stairs in it: a generator bug must never leave the hero without a floor. */
function plainFloor(i, t) {
  const s = 15, up = dirOf(G.dg) > 0, top = i === G.dg.n - 1;
  const map = Array.from({ length: s }, (_, y) => Array.from({ length: s }, (_, x) => (x && y && x < s - 1 && y < s - 1 ? t.floor : t.wall)));
  map[2][2] = up ? 'down' : 'up'; map[12][12] = top ? 'chest' : up ? 'up' : 'down';
  return { s, map, down: [2, 2], up: [12, 12], mons: [], items: new Map(), seen: new Uint8Array(s * s) };
}

/** The last floor's hall, side to side. Four columns, one door, one boss. */
export const ARENA = 13;
const ARCHED = 11;                        // a room this wide gets columns, and may get vents

// ---- layout carvers. Each returns { u, a }: u = Uint8Array grid (1 wall, 0 floor), a = the arena { x, y, w, h } of a top floor ------
const dig = (u, s, r, v = 0) => { for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (x > 0 && y > 0 && x < s - 1 && y < s - 1) u[y * s + x] = v; };
/** Free-standing columns two tiles in from the walls: a hall, not a hole. */
function columns(u, s, { x, y, w, h }, inset = 2) {
  const at = n => (n >= 13 && inset === 2 ? [inset, n >> 1, n - 1 - inset] : [inset, n - 1 - inset]);
  for (const j of [inset, h - 1 - inset]) for (const i of at(w)) u[(y + j) * s + x + i] = 1;
}
/** Few, big rooms (one of them a great hall, or the arena) joined by straight, narrow passages. */
function carveRooms(s, top) {
  let u, rooms;
  for (let tries = 0; tries < 12; tries++) {
    u = new Uint8Array(s * s).fill(1); rooms = [];
    const most = Math.max(2, Math.floor(s * s / 260));
    const fit = (w, h, corner) => {
      const x = corner ? pick([1, s - w - 1]) : 1 + R(s - w - 1), y = corner ? pick([1, s - h - 1]) : 1 + R(s - h - 1);
      if (rooms.some(o => x < o.x + o.w + 2 && x + w + 2 > o.x && y < o.y + o.h + 2 && y + h + 2 > o.y)) return;
      rooms.push({ x, y, w, h });
    };
    if (top) fit(ARENA, ARENA, true); else fit(ARCHED + R(4), 9 + R(3), true);
    for (let t = 0; t < 60 && rooms.length < most; t++) fit(7 + R(4), 7 + R(3));
    if (rooms.length > 1) break;
  }
  for (const r of rooms) dig(u, s, r);
  // from each room to the nearest one not yet joined, and one way round, so there is more than one path (never into the arena)
  const left = rooms.slice(1), mid = r => [r.x + (r.w >> 1), r.y + (r.h >> 1)], far = (p, q) => Math.hypot(mid(p)[0] - mid(q)[0], mid(p)[1] - mid(q)[1]);
  let from = rooms[0]; const order = [from], hall = top ? rooms[0] : null;
  while (left.length) { left.sort((p, q) => far(from, p) - far(from, q)); const to = left.shift(); link(u, s, from, to, hall); order.push(from = to); }
  if (order.length > 3) link(u, s, order[order.length - 1], order[1], hall);
  for (const r of rooms) if (r !== hall && r.w >= ARCHED && r.h >= 9) columns(u, s, r);
  if (hall) columns(u, s, hall, 3);
  return { u, a: hall };
}
/** A passage with one bend from room p to room q: the best of a few tries, where good means short and not scraping along another room. */
function link(u, s, p, q, hall) {
  let best = null, bc = Infinity;
  for (let t = 0; t < 14; t++) {
    const at = r => [r.x + 1 + R(r.w - 2), r.y + 1 + R(r.h - 2)], [x0, y0] = at(p), [x1, y1] = at(q), path = [], flat = R(2);
    let x = x0, y = y0, cost = 0;
    while (x !== x1 || y !== y1) {
      if (flat ? x !== x1 : y === y1) x += Math.sign(x1 - x); else y += Math.sign(y1 - y);
      path.push([x, y]);
    }
    for (const [a, b] of path) {
      if (hall && p !== hall && q !== hall && a >= hall.x - 1 && b >= hall.y - 1 && a <= hall.x + hall.w && b <= hall.y + hall.h) cost += 200;
      if (u[b * s + a]) cost += 1 + 4 * [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([i, j]) => !u[(b + j) * s + a + i]).length;
    }
    if (cost < bc) { bc = cost; best = path; }
  }
  for (const [x, y] of best) u[y * s + x] = 0;
}
/** Set an arena into a floor that is already carved: its own four walls, one door (`door`, or wherever the floor outside is closest). */
function setArena(u, s, x, y, door) {
  const a = { x, y, w: ARENA, h: ARENA };
  dig(u, s, { x: x - 1, y: y - 1, w: ARENA + 2, h: ARENA + 2 }, 1); dig(u, s, a);
  if (door) dig(u, s, door);
  else {
    let best = null;
    for (let i = 1; i < ARENA - 1; i++) for (const [px, py, dx, dy] of [[x - 1, y + i, -1, 0], [x + ARENA, y + i, 1, 0], [x + i, y - 1, 0, -1], [x + i, y + ARENA, 0, 1]]) {
      let n = 1; const inside = k => px + dx * k > 0 && py + dy * k > 0 && px + dx * k < s - 1 && py + dy * k < s - 1;
      while (inside(n) && u[(py + dy * n) * s + px + dx * n]) n++;
      if (inside(n) && (!best || n + Math.random() < best[4])) best = [px, py, dx, dy, n + Math.random()];
    }
    if (best) for (let k = 0; k < Math.floor(best[4]); k++) u[(best[1] + best[3] * k) * s + best[0] + best[2] * k] = 0;
  }
  // the arena cut parts of the floor off: open one wall into each of them, and whatever is still cut off is rock again
  const own = (i, j) => i >= x - 1 && j >= y - 1 && i <= x + ARENA && j <= y + ARENA;
  let reach;
  for (let found = true; found;) {
    found = false; reach = bfs(s, (i, j) => !u[j * s + i], x + 6, y + 6);
    for (let j = 1; j < s - 1 && !found; j++) for (let i = 1; i < s - 1 && !found; i++) {
      const at = (a, b) => (u[b * s + a] ? 0 : reach[b * s + a] < 0 ? 1 : own(a, b) ? 0 : 2);
      if (u[j * s + i] && !own(i, j) && (at(i - 1, j) + at(i + 1, j) === 3 || at(i, j - 1) + at(i, j + 1) === 3)) { u[j * s + i] = 0; found = true; }
    }
  }
  for (let i = 0; i < s * s; i++) if (reach[i] < 0) u[i] = 1;
  columns(u, s, a, 3);
  return a;
}
function carveMaze(s, top) {
  const u = new Uint8Array(s * s).fill(1), cw = (s - 1) >> 1;
  const seen = new Uint8Array(cw * cw), stack = [[R(cw), R(cw)]];
  seen[stack[0][1] * cw + stack[0][0]] = 1;
  u[(stack[0][1] * 2 + 1) * s + stack[0][0] * 2 + 1] = 0;
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  while (stack.length) {
    const [cx, cy] = stack[stack.length - 1];
    const opts = dirs.filter(([a, b]) => { const nx = cx + a, ny = cy + b; return nx >= 0 && ny >= 0 && nx < cw && ny < cw && !seen[ny * cw + nx]; });
    if (!opts.length) { stack.pop(); continue; }
    const [a, b] = pick(opts), nx = cx + a, ny = cy + b;
    seen[ny * cw + nx] = 1;
    u[(cy * 2 + 1 + b) * s + cx * 2 + 1 + a] = 0;
    u[(ny * 2 + 1) * s + nx * 2 + 1] = 0;
    stack.push([nx, ny]);
  }
  // braid: knock out some walls between corridors so it is a maze, not a single hallway
  for (let y = 1; y < s - 1; y++) for (let x = 1; x < s - 1; x++) {
    if (u[y * s + x] !== 1 || ((x ^ y) & 1) === 0) continue;
    const h = u[y * s + x - 1] === 0 && u[y * s + x + 1] === 0, v = u[(y - 1) * s + x] === 0 && u[(y + 1) * s + x] === 0;
    if ((h || v) && R(100) < 9) u[y * s + x] = 0;
  }
  if (top) { const at = () => pick([1, s - ARENA - 1]); return { u, a: setArena(u, s, at(), at()) }; }
  // a great hall and a chamber, so the maze has a heart and fights have somewhere to happen
  const at = n => 1 + 2 * R(((s - 1 - n) >> 1) + 1), great = { x: at(11), y: at(9), w: 11, h: 9 };
  dig(u, s, great); if (s > 24) dig(u, s, { x: at(7), y: at(7), w: 7, h: 7 });
  columns(u, s, great);
  return { u, a: null };
}
function carveHall(s, top) {
  const u = new Uint8Array(s * s).fill(1), c = s >> 1;
  dig(u, s, { x: 2, y: c - 3, w: s - 4, h: 7 });
  for (let x = 4; x < s - 4; x += 4) u[(c - 2) * s + x] = u[(c + 2) * s + x] = 1;        // two colonnades
  for (let x0 = 3; x0 + 7 < s - 1; x0 += 9) for (const side of [-1, 1]) {
    if (R(5) === 0) continue;
    const w = 7, h = Math.min(5 + R(3), c - 6);
    dig(u, s, { x: x0, y: side < 0 ? c - 4 - h : c + 5, w, h });
    u[(c + side * 4) * s + x0 + 1 + R(w - 2)] = 0;
  }
  const a = top ? setArena(u, s, s - ARENA - 1, c - 6, { x: s - ARENA - 2, y: c - 1, w: 1, h: 3 }) : null;
  if (R(2)) {                                                                          // stand the hall the other way
    const v = new Uint8Array(s * s);
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) v[x * s + y] = u[y * s + x];
    return { u: v, a: a && { x: a.y, y: a.x, w: a.w, h: a.h } };
  }
  return { u, a };
}
function carveCaves(s, top) {
  for (let tries = 0; tries < 6; tries++) {
    let u = new Uint8Array(s * s);
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) u[y * s + x] = (x === 0 || y === 0 || x === s - 1 || y === s - 1 || Math.random() < .45) ? 1 : 0;
    for (let it = 0; it < 4; it++) {
      const v = new Uint8Array(s * s).fill(1);
      for (let y = 1; y < s - 1; y++) for (let x = 1; x < s - 1; x++) {
        let n = 0;
        for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if ((a || b) && u[(y + b) * s + x + a]) n++;
        v[y * s + x] = n >= 5 || (it < 2 && n === 0) ? 1 : n <= 3 ? 0 : u[y * s + x];
      }
      u = v;
    }
    // keep only the largest open region
    const lab = new Int32Array(s * s).fill(-1);
    let best = -1, bestN = 0;
    for (let i = 0; i < s * s; i++) {
      if (u[i] || lab[i] >= 0) continue;
      const d = bfs(s, (x, y) => !u[y * s + x], i % s, (i / s) | 0); let n = 0;
      for (let k = 0; k < s * s; k++) if (d[k] >= 0) { lab[k] = i; n++; }
      if (n > bestN) { bestN = n; best = i; }
    }
    if (bestN < s * s * .28) continue;
    for (let i = 0; i < s * s; i++) if (lab[i] !== best) u[i] = 1;
    if (top) { const at = () => pick([1, s - ARENA - 1]); return { u, a: setArena(u, s, at(), at()) }; }
    // one great cavern where the cave was already open
    let c = best; for (let t = 0; t < 40; t++) { const k = (6 + R(s - 12)) * s + 7 + R(s - 14); if (!u[k]) { c = k; break; } }
    for (let y = -5; y <= 5; y++) for (let x = -6; x <= 6; x++) if ((x / 6.4) ** 2 + (y / 5.4) ** 2 <= 1) dig(u, s, { x: c % s + x, y: ((c / s) | 0) + y, w: 1, h: 1 });
    return { u, a: null };
  }
  return carveRooms(s, top);
}

/** Which floor tiles are room and which are passage. solid(x, y): is it wall? Returns { room, column }: room 1 = part of an open 3 x 3
 *  (0 on a floor tile = a passage), column 1 = a wall tile standing on its own. The 3D view builds high and low from the same answer. */
export function rooms(s, solid) {
  const room = new Uint8Array(s * s), column = new Uint8Array(s * s), out = (x, y) => x < 0 || y < 0 || x >= s || y >= s || solid(x, y);
  const all = (x, y, ok) => { for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (!ok(x + a, y + b, a || b)) return false; return true; };
  for (let y = 1; y < s - 1; y++) for (let x = 1; x < s - 1; x++) if (solid(x, y) && all(x, y, (a, b, side) => !side || !out(a, b))) column[y * s + x] = 1;
  for (let y = 1; y < s - 1; y++) for (let x = 1; x < s - 1; x++) if (all(x, y, (a, b) => !out(a, b) || column[b * s + a])) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) room[(y + b) * s + x + a] = 1;
  return { room, column };
}

/** 8-way BFS distances over a walk predicate, from (x, y). -1 = unreachable. */
function bfs(s, ok, x, y) {
  const dist = new Int32Array(s * s).fill(-1), q = new Int32Array(s * s);
  let qn = 0, qi = 0; dist[y * s + x] = 0; q[qn++] = y * s + x;
  while (qi < qn) {
    const c = q[qi++], cx = c % s, cy = (c / s) | 0, dc = dist[c] + 1;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const nx = cx + a, ny = cy + b; if (nx < 0 || ny < 0 || nx >= s || ny >= s) continue;
      const ni = ny * s + nx; if (dist[ni] >= 0 || !ok(nx, ny)) continue;
      dist[ni] = dc; q[qn++] = ni;
    }
  }
  return dist;
}

function floorSize(t, i, n) {
  const k = Math.min(i, 4), shrink = (big, small) => big - Math.round(i * (big - small) / Math.max(1, n - 1));
  switch (t.layout) {
    case 'up': return shrink(t.id === 'pyramid' ? 45 : Math.min(45, 25 + 3 * n), 27);
    case 'down': return Math.min(45, 27 + i * 4);
    case 'maze': return t.dir === 'up' ? 35 - 2 * Math.min(i, 3) : 29 + 2 * Math.min(i, 3);   // always odd
    case 'hall': return 31 + 2 * k;
    case 'caves': return 30 + 3 * Math.min(i, 3);
    default: return 31;
  }
}

/** Name and toughen a boss for type t (bestiary entries stay untouched). */
function nameBoss(m, t) {
  m.name = t.boss.name;
  if (t.boss.title) m.title = t.boss.title;
  m.hp = m.max = Math.round(m.max * 1.2);
  m.atk += 1;
  m.dboss = t.id;
}

/** Any floor: carve by layout, then stairs, twist features, vents, torches, monsters, items, boss + chest. */
function genTyped(i, t) {
  const D = G.dg, n = D.n, top = i === n - 1, up = dirOf(D) > 0, s = floorSize(t, i, n);
  const { u, a: arena } = ({ maze: carveMaze, hall: carveHall, caves: carveCaves }[t.layout] || carveRooms)(s, top);
  const W = t.wall, rough = ROUGH[t.biome] || 'pfloor';
  const icy = t.twist === 'icy', patch = new Map();
  const floorAt = (x, y) => {
    if (!icy) return t.floor;
    const k = (x >> 1) + ',' + (y >> 1);
    if (!patch.has(k)) patch.set(k, Math.random() < .2);
    return patch.get(k) ? rough : t.floor;
  };
  const g = Array.from({ length: s }, (_, y) => Array.from({ length: s }, (_, x) => (u[y * s + x] ? W : floorAt(x, y))));
  const cells = [];
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) if (!u[y * s + x]) cells.push([x, y]);

  // stairs stand against a wall in a room, clear of its doors; the way on is as far from the way back as the floor allows.
  // On the last floor the chest stands at the back of the arena, and the way in is as far from it as possible.
  const open = (x, y) => !u[y * s + x], { room, column } = rooms(s, (x, y) => !open(x, y)), SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const passage = (x, y) => open(x, y) && !room[y * s + x], walls = (x, y) => SIDES.filter(([a, b]) => !open(x + a, y + b) && !column[(y + b) * s + x + a]);
  const inArena = (x, y) => arena && x >= arena.x && y >= arena.y && x < arena.x + arena.w && y < arena.y + arena.h;
  let halls = cells.filter(([x, y]) => room[y * s + x] && !inArena(x, y) && walls(x, y).length === 1 && !SIDES.some(([a, b]) => passage(x + a, y + b)));
  if (halls.length < 2) halls = cells.filter(([x, y]) => !inArena(x, y));
  const farthest = (list, d) => list.reduce((p, q) => (d[q[1] * s + q[0]] > d[p[1] * s + p[0]] ? q : p));
  let back, onward, dist, bossAt = null;
  if (arena) {
    const cx = arena.x + (arena.w >> 1), cy = arena.y + (arena.h >> 1);
    back = farthest(halls, bfs(s, open, cx, cy));
    dist = bfs(s, open, back[0], back[1]);
    const [a, b] = farthest(SIDES.map(([p, q]) => [cx + 4 * p, cy + 4 * q]), dist);
    onward = [a, b]; bossAt = [cx + Math.sign(a - cx) * 2, cy + Math.sign(b - cy) * 2];
  } else {
    back = pick(halls);
    dist = bfs(s, open, back[0], back[1]);
    onward = farthest(halls, dist);
  }
  const far = dist[onward[1] * s + onward[0]];
  g[back[1]][back[0]] = up ? 'down' : 'up';
  g[onward[1]][onward[0]] = top ? 'chest' : up ? 'up' : 'down';
  const isStair = (x, y) => (x === back[0] && y === back[1]) || (x === onward[0] && y === onward[1]);
  const near = (x, y, p, r) => Math.max(Math.abs(x - p[0]), Math.abs(y - p[1])) <= r;
  const plain = (x, y) => !u[y * s + x] && !isStair(x, y) && (g[y][x] === t.floor || g[y][x] === rough);

  const f = { s, map: g, down: back, up: onward, mons: [], items: new Map(), seen: new Uint8Array(s * s) };
  const tw = t.twist, used = new Set([back + '', onward + '']);

  // ---- twists that reshape the floor -----------------------------------------------------------------------------
  if (tw === 'flooded') {
    const nb = 2 + Math.floor(cells.length / 75);
    for (let k = 0; k < nb; k++) {
      const c = pick(cells), rad = 2 + R(2);
      if (near(c[0], c[1], back, 3) || near(c[0], c[1], onward, 2)) continue;
      for (let y = c[1] - rad; y <= c[1] + rad; y++) for (let x = c[0] - rad; x <= c[0] + rad; x++) {
        if (x < 1 || y < 1 || x >= s - 1 || y >= s - 1 || !plain(x, y) || near(x, y, back, 1) || near(x, y, onward, 1)) continue;
        const r = Math.hypot(x - c[0], y - c[1]);
        if (r <= rad * .6 && !inArena(x, y)) g[y][x] = 'deep'; else if (r <= rad + .3) g[y][x] = 'water';
      }
    }
  }
  if (tw === 'trapped') {
    const nt = Math.max(3, Math.round(cells.length * .035));
    for (let k = 0, tries = 0; k < nt && tries < nt * 20; tries++) {
      const [x, y] = pick(cells);
      if (!plain(x, y) || near(x, y, back, 2) || near(x, y, onward, 1)) continue;
      g[y][x] = 'trap'; k++;
    }
  }
  let reach = dist;
  if (tw === 'locked') {
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const x = onward[0] + a, y = onward[1] + b;
      if ((a || b) && x > 0 && y > 0 && x < s - 1 && y < s - 1 && !u[y * s + x] && !isStair(x, y)) g[y][x] = 'dlock';
    }
    reach = bfs(s, (x, y) => !u[y * s + x] && g[y][x] !== 'dlock', back[0], back[1]);
    let best = null, bd = -1;
    const maxd = Math.max(1, far);
    for (const [x, y] of cells) {
      const dd = reach[y * s + x];
      if (dd < 3 || !plain(x, y) || inArena(x, y)) continue;
      const score = dd >= maxd * .45 ? dd + Math.random() * maxd * .6 : dd * .3;
      if (score > bd) { bd = score; best = [x, y]; }
    }
    if (best) { g[best[1]][best[0]] = 'dkey'; used.add(best + ''); f.key = best; }
    else for (let b = 0; b < s; b++) for (let a = 0; a < s; a++) if (g[b][a] === 'dlock') g[b][a] = 'dopen';   // nowhere to put a key
  }

  // ---- vents: two rows of grates straight across a big room. They all fire together; there is a way round at each end ----------
  const ways = [];
  for (const [x, y] of cells) for (const [a, b] of [[1, 0], [0, 1]]) {
    if (open(x - a, y - b)) continue;                                     // start at a wall and look across
    let n = 0; const ok = k => [0, 1].every(e => { const i = x + a * k + b * e, j = y + b * k + a * e; return plain(i, j) && room[j * s + i] && !inArena(i, j) && !near(i, j, back, 2) && !near(i, j, onward, 2); });
    while (ok(n)) n++;
    if (n >= 7 && n <= 14 && !open(x + a * n, y + b * n)) ways.push([x, y, a, b, n]);
  }
  if (ways.length) { const [x, y, a, b, n] = pick(ways); for (let k = 1; k < n - 1; k++) for (const e of [0, 1]) g[y + b * k + a * e][x + a * k + b * e] = 'vent'; }

  // ---- torches: by every door, then along the walls with dark between, and never fewer than one to 60 tiles --------------------
  const lit = [], light = (x, y, gap) => { if (!plain(x, y) || used.has(x + ',' + y) || lit.some(p => near(x, y, p, gap - 1))) return; g[y][x] = 'torch'; lit.push([x, y]); };
  if (arena) {
    for (const i of [0, arena.w - 1]) for (const j of [0, arena.h - 1]) light(arena.x + i, arena.y + j, 1);                    // braziers
    for (const i of [3, arena.w - 4]) for (const j of [3, arena.h - 4]) light(arena.x + i + (i === 3 ? 1 : -1), arena.y + j, 1);   // and one on each column
  }
  const wall1 = cells.filter(([x, y]) => walls(x, y).length === 1 && !inArena(x, y)).sort(() => Math.random() - .5);
  const byDoor = ([x, y]) => { const [[a, b]] = walls(x, y); return [1, -1].some(k => passage(x + a + b * k, y + b + a * k)); };
  for (const p of wall1) if (room[p[1] * s + p[0]] && byDoor(p)) light(p[0], p[1], 4);
  for (const [x, y] of wall1) light(x, y, room[y * s + x] ? 6 : 8);
  for (const gap of [4, 2]) for (const [x, y] of [...wall1, ...cells]) if (lit.length * 60 < cells.length) light(x, y, gap);

  // ---- inhabitants ----------------------------------------------------------------------------------------------------
  const spots = cells.filter(([x, y]) => reach[y * s + x] >= 4 && plain(x, y) && !inArena(x, y) && !used.has(x + ',' + y));
  const spot = () => {
    for (let k = 0; k < 30 && spots.length; k++) {
      const j = R(spots.length), p = spots[j];
      spots[j] = spots[spots.length - 1]; spots.pop();
      if (!used.has(p + '')) { used.add(p + ''); return p; }
    }
    return null;
  };
  const d = depth(D, i);
  const per = t.id === 'pyramid' ? 65 : t.layout === 'caves' || t.layout === 'maze' ? 130 : 205;            // floor tiles to a monster: the rooms grew, the crowd did not
  let nm = 2 + Math.floor(cells.length / per);
  if (tw === 'swarm') nm = Math.round(nm * 1.5) + 2;
  if (tw === 'hoard') nm += 2;
  const walk2 = (x, y) => { const k = f.map[y] && f.map[y][x]; return !!k && !WALLISH.test(k); };
  nm = spawnCount(nm);                                                            // MULTIPLAYER: 1.3x..3.9x, half-full cap
  for (let k = 0; k < nm; k++) { const p = spot(); const m = p && !crowded(p[0], p[1], f.mons, walk2, 4) && mkMon(p[0], p[1], d); if (m) f.mons.push(m); }
  if (f.key) {                                                // someone is minding the key
    for (const [a, b] of [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, -1]]) {
      const x = f.key[0] + a, y = f.key[1] + b;
      if (x > 0 && y > 0 && x < s - 1 && y < s - 1 && plain(x, y) && !inArena(x, y) && !used.has(x + ',' + y)) {
        used.add(x + ',' + y); const m = mkMon(x, y, d + 15); if (m) f.mons.push(m); break;
      }
    }
  }
  if (top) {
    const m = mkMon(bossAt[0], bossAt[1], d, 24);
    if (m) {
      if (t.id !== 'pyramid') nameBoss(m, t);
      m.leash = [arena.x, arena.y, arena.x + arena.w - 1, arena.y + arena.h - 1];                    // it never leaves its hall: the door is a real breather
      f.mons.push(m);
    }
  }

  // ---- items ----------------------------------------------------------------------------------------------------------
  const put = it => { const p = spot(); if (p && it) f.items.set(WK(p[0], p[1]), it); };
  if (R(2) === 0) put(potionItem());
  if (R(3) === 0) put(gearItem(genGear(Math.floor(d / 30), 0)));
  if (tw === 'hoard') {
    put(goldItem()); put(goldItem()); put(goldItem()); put(potionItem());
    if (R(2) === 0) put(gearItem(genGear(Math.floor(d / 30) + 1, 0)));
  }
  return f;
}

// =====================================================================================================================
// Stepping inside a dungeon (called from turn.step after the hero moved)
// =====================================================================================================================

/** The hero just moved by (dx, dy) inside a dungeon: ice, traps, keys, stairs, chest. */
export function dungeonStep(dx, dy) {
  const D = G.dg, P = G.P;
  if (!D) return;
  const t = typeOf(D);
  if (t.twist === 'icy' && (dx || dy)) guard('slide', () => slide(dx, dy));
  if (G.over || G.dg !== D) return;
  const f = curFloor(), boss = f && !f.met && D.i === D.n - 1 && G.mons.find(m => m.leash && !outside(m, P.x, P.y));
  if (boss) { f.met = 1; say(`${HALL_LINES[t.wall] || HALL_LINES.cwall} ${boss.name} turns round.`, 'bad'); }
  const tk = terrKey(P.x, P.y);
  if (tk === 'trap') guard('trap', springTrap);
  else if (tk === 'dkey') guard('key', takeKey);
  else if (tk === 'up' || tk === 'down') guard('stairs', () => useStairs(tk));
  else if (tk === 'chest') guard('chest', openChest);
}

/** How many tiles (x, y) lies outside the hall monster m is bound to. */
export const outside = (m, x, y) => (m.leash ? Math.max(0, m.leash[0] - x, x - m.leash[2], m.leash[1] - y, y - m.leash[3]) : 0);

/** Icy floors: keep going in (dx, dy) until something that is not ice, or something solid, stops you. */
function slide(dx, dy) {
  const P = G.P;
  let n = 0;
  while (n < 12 && terrKey(P.x, P.y) === 'ice') {
    const nx = P.x + dx, ny = P.y + dy;
    if (!free(nx, ny) || isDeep(nx, ny)) {
      const m = monAt(nx, ny);
      if (n && m) say(`You slide into ${m.name}. Neither of you comes out of it with any dignity.`);
      break;
    }
    const from = { x: P.x, y: P.y };
    P.x = nx; P.y = ny; n++;
    emit('moved', { from, to: { x: nx, y: ny } });
    pickup();
    const k = terrKey(nx, ny);
    if (k === 'up' || k === 'down' || k === 'chest' || k === 'dkey' || k === 'trap') break;
  }
  if (n >= 3 && R(3) === 0) say(pick(['You slide. Gracefully, if anyone asks.', 'Physics takes over. Physics has never liked you.', 'You skate the full length of the room on your dignity.']));
}

function springTrap() {
  const D = G.dg, P = G.P, f = curFloor();
  if (!f) return;
  f.map[P.y][P.x] = 'trapd';
  emit('terrain', { x: P.x, y: P.y, from: 'trap', to: 'trapd' });
  hurt({ name: 'a spike trap', col: '#d8d8d8' }, 2 + D.i + Math.floor(D.d / 40),
    pick(['Spikes come up out of the floor, as they had planned to all along.', 'The floor was a lie. The spikes were honest.', 'Click. Spikes. The architect would be thrilled.']), 'trap');
}

function takeKey() {
  const P = G.P, f = curFloor(), t = typeOf(G.dg);
  if (!f) return;
  f.map[P.y][P.x] = t.twist === 'icy' ? 'ice' : t.floor;
  let opened = 0;
  for (const row of f.map) for (let x = 0; x < row.length; x++) if (row[x] === 'dlock') { row[x] = 'dopen'; opened++; }
  f.keyed = 1;
  say(opened ? 'You take the key. Somewhere on this floor, a set of locks gives up and swings open.' : 'You take the key. It fits nothing. Very on brand.', 'good');
  emit('terrain', { x: P.x, y: P.y, from: 'dkey', to: f.map[P.y][P.x] });
}

/** Stairs: onward (toward the boss) or back (toward the exit), whatever the art. */
function useStairs(tk) {
  const D = G.dg, onward = dirOf(D) > 0 ? tk === 'up' : tk === 'down';
  if (onward) {
    if (D.i >= D.n - 1) return;
    if (typeOf(D).twist === 'toll' && !payToll(D)) return;
    gotoFloor(D.i + 1, 'down');
  } else gotoFloor(D.i - 1, 'up');
}

/** Toll: gold if you have it, HP if you don't. Returns false if it killed you. */
function payToll(D) {
  const P = G.P, cost = 5 + 4 * D.i + Math.floor(D.d / 12);
  if (P.gold >= cost) {
    P.gold -= cost;
    say(`A brass box by the stairs takes ${cost} gold. No receipt is offered. You did not ask.`, 'loot');
    return true;
  }
  const short = cost - P.gold;
  if (P.gold > 0) say(`The brass box takes your last ${P.gold} gold and indicates that this is a start.`);
  P.gold = 0;
  hurt({ name: 'an itemised toll', col: '#ffd23f' }, Math.max(2, Math.min(Math.ceil(short / 5), Math.ceil(P.max / 4))), 'You are short. The difference is collected in a more personal currency.', 'toll');
  return !G.over;
}

// =====================================================================================================================
// The chest
// =====================================================================================================================

/** Nearest tile around the hero (hero's own tile last) with no item on it that is not a wall. */
function dropSpot() {
  const P = G.P, f = G.dg && G.dg.floors[G.dg.i];
  const ok = (x, y) => {
    if (f && (x < 0 || y < 0 || x >= f.s || y >= f.s)) return false;
    return !blocks(x, y) && !isDeep(x, y) && !G.items.has(WK(x, y));
  };
  const ring = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
  for (const [dx, dy] of ring) if (ok(P.x + dx, P.y + dy)) return [P.x + dx, P.y + dy];
  return [P.x + 1, P.y];
}

/** Player stepped on the chest: gold + boss-quality items + one scroll, once. Emits 'chest' and 'dungeon' clear. */
export function openChest() {
  const D = G.dg, P = G.P;
  if (!D) return;
  const f = D.floors[D.i];
  if (!f) return;
  if (f.looted) { say('The chest is empty. You already robbed it. Twice, emotionally.'); return; }
  const boss = G.mons.find(m => m.leash);
  if (boss) { say(`The chest will not open. ${boss.name} has the key, in the sense that ${boss.name} is the key.`); return; }
  f.looted = 1;
  const t = typeOf(D), L = t.loot || { gold: [50, 99], gearBonus: 0 };
  const gold = L.gold[0] + R(L.gold[1] - L.gold[0] + 1) + Math.floor(D.d);
  P.gold += gold;
  say(t.id === 'pyramid' ? `The chest holds ${gold} gold and a note: "If found, please return to the afterlife."`
    : `The chest holds ${gold} gold and a note from ${t.boss.name}: "${pick(CHEST_NOTES)}"`, 'loot');
  const nGear = t.twist === 'hoard' ? 3 : 2;
  for (let k = 0; k < nGear; k++) {
    const it = genGear(Math.floor(D.d / 30) + D.n + (L.gearBonus || 0), 1);
    if (P.inv.length < BAG) { P.inv.push(it); say(`You take the ${it.name}.`, 'loot'); }
    else { const [x, y] = dropSpot(); G.items.set(WK(x, y), gearItem(it)); say('Your bag is full. Something stays behind.'); }
  }
  // Bonus: a scroll. It lies on a free adjacent tile; stepping on it reads it (loot.pickup).
  const sc = scrollItem(randomSpell());
  const [sx, sy] = dropSpot();
  G.items.set(WK(sx, sy), sc);
  say('A scroll flutters out of the chest and lands nearby. It looks pleased with itself.', 'loot');
  emit('chest', { gold, dtype: t.id, b: t.biome });
  if (!D.cl) {
    D.cl = 1;
    if (t.id !== 'pyramid') say(`${t.name} is cleared. Nobody will update the sign.`, 'good');
    emit('dungeon', { kind: 'clear', dtype: t.id, b: t.biome, name: t.name });
  }
}
const CHEST_NOTES = [
  'This chest is the property of management. Please do not remove it from the premises.',
  'If you are reading this, I have been let go.',
  'All contents are non-refundable and, legally, imaginary.',
  'Do not tell the shareholders.',
  'To whoever finds this: the password is also in here. Do not read it.',
  'Please rate your looting experience from one to five.',
];

// =====================================================================================================================
// Twists that act every turn
// =====================================================================================================================
/** Floor vents all breathe together: 12 ticks round, the last four glowing hotter and hotter, then one tick of fire.
 *  Returns 0 (cold) up to 1, and 2 while they burn. */
export const VENT = 12;
export function ventHeat(turn = G.turn) { const n = turn % VENT; return n === 0 ? 2 : Math.max(0, (n - VENT + 5) / 4); }
/** Only heroes in the 3D view are burned: the 2.5D view has no way to show the warning. A roll goes through the fire. */
function ventTick() {
  if (ventHeat() < 2) return;
  for (const h of living()) withPlayer(h, () => {
    if (!G.dg || G.over || !seatOf(h).souls || terrKey(h.x, h.y) !== 'vent') return;
    if (seatOf(h).iUntil > performance.now()) emit('miss', { x: h.x, y: h.y, why: 'dodged' });
    else hurt({ name: 'a floor vent', col: '#ff8a30', flat: 1 }, Math.max(1, Math.round(h.max * .15)), 'The grate under you breathes out.', 'burn');
  });
}

let curD = null;

/** Twists act once a tick on each hero inside; a dungeon's countdown and a floor's newcomers once however many are there. */
function onTurn() {
  sync();
  const done = new Set(), once = o => !done.has(o) && !!done.add(o);
  for (const h of living()) withPlayer(h, () => {
    const D = G.dg, P = G.P;
    if (!D || G.over) return;
    const t = typeOf(D), tw = t.twist;
    if (tw === 'collapse') { if (once(D)) tickCollapse(D, t); }
    else if (tw === 'flooded') {
      if (isDeep(P.x, P.y) && G.turn % 2 === 0) {
        const heavy = (guard('pieces', pieces) || {}).heavy || 0;
        hurt({ name: 'the water rates', col: '#3f76e4' }, 1 + (heavy >= 2 ? 1 : 0),
          heavy >= 2 ? 'The water bills you, with a surcharge for the armour.' : 'The water takes its cut.', 'drown');
      }
    } else if (tw === 'swarm' && G.turn % 6 === 0 && once(curFloor())) swarmSpawn(D);
  });
}

/** Resting in a cursed dungeon mends nothing (game/turn.js asks): it is refused, and the hero told so. */
export function restCursed() {
  if (!G.dg || typeOf(G.dg).twist !== 'cursed') return false;
  if (G.auto && G.auto.kind === 'rest') { G.auto = null; emit('auto', { auto: null }); }
  const seat = seatOf(G.P);
  if (!(G.turn - seat.cursedSaid <= 15)) { seat.cursedSaid = G.turn; say('You try to rest. The curse declines your application.', 'bad'); }
  return true;
}

function tickCollapse(D, t) {
  if (D.cl) return;
  if (!(D.tw.left > 0)) D.tw.left = collapseBudget(D);
  D.tw.left--;
  const left = D.tw.left, full = collapseBudget(D), inside = living().filter(h => seatOf(h).dg === D);
  const tell = (msg, cls) => { for (const h of inside) withPlayer(h, () => say(msg, cls)); };
  if (left === Math.floor(full / 2)) tell('Dust sifts down from the ceiling. It is about half way through its notice period.', 'bad');
  else if (left === 40) tell('A beam groans. You estimate forty turns before the ceiling makes its decision final.', 'bad');
  else if (left === 15) tell('Pieces of ceiling are now arriving independently. Fifteen turns, at most.', 'bad');
  else if (left === 5) tell('Five turns. The building is clearing its desk.', 'bad');
  if (left > 0) return;
  for (const h of inside) withPlayer(h, () => {
    hurt({ name: 'a falling ceiling', col: '#8c8c8c' }, Math.max(3, Math.ceil(h.max * .2)),
      'The ceiling comes down. You are expelled through a gap with the efficiency of a redundancy.', 'crush');
    if (!G.over && G.dg === D) gotoFloor(-1);      // insurance may already have moved the hero out
  });
  D.tw.left = full;
  sync();
  if (players().some(h => seatOf(h).dg === D)) return;      // someone lies in there, dead or disconnected: their floor has to stay
  D.floors = []; D.i = 0;
  tell(`${t.name} settles into a new shape behind you. Whatever you mapped in there is no longer accurate.`, 'sys');
}

function swarmSpawn(D) {
  const f = curFloor(), P = G.P;
  if (!f) return;
  if (!f.cap) f.cap = f.mons.length + 8;
  if (G.mons.length >= f.cap) return;
  for (let k = 0; k < 50; k++) {
    const x = 1 + R(f.s - 2), y = 1 + R(f.s - 2), key = f.map[y][x];
    if (key === 'deep' || blocks(x, y) || !free(x, y) || isVis(x, y) || Math.max(Math.abs(x - P.x), Math.abs(y - P.y)) < 8) continue;
    if (key === 'up' || key === 'down' || key === 'chest' || key === 'dkey') continue;
    const m = mkMon(x, y, depth(D, D.i));
    if (m) {
      G.mons.push(m);
      if (!f.sw) { f.sw = 1; say('Somewhere on this floor, a door opens and someone new starts their first day.'); }
    }
    return;
  }
}

/** 'leave' fires for every exit (stairs, collapse, the insurance adjuster's shortcut), from the 'floor' event. */
function onFloor(e) {
  if (e && e.dg) { curD = e.dg; return; }
  if (curD) {
    const t = typeOf(curD);
    curD = null;
    emit('dungeon', { kind: 'leave', dtype: t.id, b: t.biome, name: t.name });
  }
}

let wired = false;
/** Wire the twist listeners (idempotent; also called at import). */
export function initDungeons() {
  if (wired) return;
  wired = true;
  on('turn', () => { guard('vents', ventTick); guard('turn', onTurn); });
  on('floor', e => guard('floor', () => onFloor(e)));
  on('loaded', () => { curD = G.dg || null; });
  on('newgame', () => { curD = null; });
}
initDungeons();

// =====================================================================================================================
// Queries for other modules
// =====================================================================================================================

/** Nearest dungeon entrance to (x, y) within maxR tiles (torus distance), in coordinates near (x, y):
 *  { x, y, name, dtype, biome, entered, cleared } or null. Cheap: at most ~81 cached site cells. */
export function nearestSite(x, y, maxR = 120) {
  return guard('nearestSite', () => {
    const ax = wx(x), ay = wx(y), c0x = Math.floor(ax / SITE), c0y = Math.floor(ay / SITE), cr = Math.min(8, Math.ceil(maxR / SITE) + 1);
    let best = null, bd = Infinity;
    for (let cy = c0y - cr; cy <= c0y + cr; cy++) for (let cx = c0x - cr; cx <= c0x + cr; cx++) {
      const s = siteInfo(cx, cy);
      if (!s) continue;
      let dx = s.dx - ax, dy = s.dy - ay;
      dx -= Math.round(dx / WS) * WS; dy -= Math.round(dy / WS) * WS;
      const dd = Math.hypot(dx, dy);
      if (dd > maxR || dd >= bd) continue;
      bd = dd;
      const t = DTYPE[s.type], D = G.pyr && G.pyr.get(WK(s.dx, s.dy));
      best = { x: x + dx, y: y + dy, name: t.name, dtype: t.id, biome: t.biome, entered: !!D, cleared: !!(D && D.cl) };
    }
    return best;
  }) || null;
}

/** The current dungeon's display name, or null on the overworld. */
export function dungeonName() { return G.dg ? (typeOf(G.dg).id === 'pyramid' ? 'Pyramid' : typeOf(G.dg).name) : null; }

/** Inspect-popup note for an entrance tile. */
export function siteNote(x, y) {
  const t = typeAtDoor(x, y), n = floorCountAt(x, y, t), D = G.pyr && G.pyr.get(WK(x, y));
  if (t.id === 'pyramid') return `${n} floors up, each smaller and more serious than the last. Step in to enter.`;
  const tw = t.twist && TWISTS[t.twist] ? ` Word is it is ${TWISTS[t.twist].name.toLowerCase()}.` : '';
  return `${t.name}. ${n} ${n === 1 ? 'floor' : 'floors'} ${t.dir === 'down' ? 'down' : 'up'}.${tw}${D && D.cl ? ' Cleared, by you, allegedly.' : ''} Step in to enter.`;
}

/** Inspect-popup note for a dungeon-feature tile (stairs, chest, doors, key, traps), or ''. */
export function featureNote(k) {
  const D = G.dg;
  if (k === 'up' || k === 'down') {
    if (!D) return 'Stairs. Step on it to use it.';
    const onward = dirOf(D) > 0 ? k === 'up' : k === 'down';
    if (onward) return `${dirOf(D) > 0 ? 'Up' : 'Down'}, toward the treasure.${typeOf(D).twist === 'toll' ? ' There is a coin slot.' : ''} Step on it to use it.`;
    return `${D.i === 0 ? 'The way out.' : 'Back the way you came.'} Step on it to use it.`;
  }
  if (k === 'chest') return 'Step on it. You have earned this, legally speaking.';
  if (k === 'dlock') return 'Locked. The key is somewhere on this floor, being looked after by someone with a grudge.';
  if (k === 'dopen') return 'Unlocked, and slightly ajar, as if embarrassed.';
  if (k === 'dkey') return 'A key. Step on it to take it. It opens the locked doors on this floor.';
  if (k === 'vent') return 'An iron grate. It glows before it breathes fire. Cross while it is dark, or roll through.';
  if (k === 'torch') return 'A torch, burning steadily. Somebody comes round to see to it.';
  if (k === 'trapd') return 'A sprung spike trap. It has done its job and is now harmless, like most retirees.';
  return '';
}
