// game/climb.js — climbing the rock between the biomes, for every hero in the room (it runs on the host).
// A hero is on the rock exactly when they stand on a climbable tile, so nothing has to be saved, and a hero put on rock by
// a load or a host handover simply counts as holding on. seat.cl = { hits, x, y }: blows taken up there, and where they
// climbed from. blocks() still says "wall" for everyone else: monsters, pathfinding and spawns treat rock as before.
import { G, say } from '../core/state.js';
import { emit } from '../core/bus.js';
import { SPECIAL_STEP } from '../data/terrain.js';
import { climbable, blocks, free, isDeep, terr, monAt, npcAt } from '../world/world.js';
import { seatOf } from './players.js';
import * as turn from './turn.js';
import { die } from './combat.js';

/** hits: blows that knock you off. fall: share of max HP by tiles from open ground. gap: least ms between two tiles. bumps: 2.5D. */
export const CLIMB = { hits: 3, fall: [0, .1, .2, .32], gap: 450, bumps: 3 };
const GROUND = { name: 'the ground, which was there all along', col: '#b9a48a' };

/** The climb of the hero in context, or null when they stand on anything but rock. */
export function hold() {
  const t = seatOf(G.P);
  if (!climbable(G.P.x, G.P.y)) return t.cl = null;
  return t.cl || (t.cl = { hits: 0, ...t.clFrom });
}
/** Climbers have no hand free: true (and it says so) while the hero in context is on the rock. */
export function handsFull() {
  if (!hold()) return false;
  const t = seatOf(G.P);
  if (!(G.turn - t.clSaid < 12)) { t.clSaid = G.turn; say('Both hands are busy holding on. Violence will have to wait.', 'sys'); }
  return true;
}

/** turn.step asks: may the hero in context go onto this blocked tile? In 3D only through the climb verb; in 2.5D by
 *  walking into the rock three ticks in a row. */
export function mayClimb(x, y) {
  const t = seatOf(G.P);
  if (!climbable(x, y)) return false;
  if (t.souls) { if (!t.clGo) return false; } else if (!hold()) {
    const b = t.bump && t.bump.x === x && t.bump.y === y && G.turn - t.bump.at <= 2 ? t.bump : (t.bump = { x, y, n: 0, at: -1 });
    if (b.at !== G.turn) { b.n++; b.at = G.turn; }
    if (b.n < CLIMB.bumps) return false;
  }
  if (!hold()) t.clFrom = { x: G.P.x, y: G.P.y };
  return true;
}

/** 3D: climb one tile on, up, or off the rock. */
export function climb(x, y) {
  const t = seatOf(G.P), P = G.P, now = performance.now();
  if (G.over || !Number.isInteger(x) || !Number.isInteger(y) || Math.max(Math.abs(x - P.x), Math.abs(y - P.y)) !== 1) return false;
  if (!(climbable(x, y) || hold()) || monAt(x, y) || npcAt(x, y) || now - (t.clT ?? -1e9) < CLIMB.gap) return false;
  t.clT = now; t.queued = null; turn.stopAuto(); t.clGo = true;
  try { return turn.step(x - P.x, y - P.y); } finally { t.clGo = false; }
}

/** The nearest open ground, and how many tiles away it is; of two sides equally near, the one the climb began on.
 *  It is always next to rock the hero can take hold of again, or to more open ground: a fall never seals anyone in. */
export function landing() {
  const P = G.P, cl = hold(), from = cl && cl.x !== undefined ? cl : P, seen = new Set([P.x + ',' + P.y]);
  let ring = [[P.x, P.y]], n = 0;
  while (ring.length && ++n < 60) {
    const next = [], spots = [];
    for (const [x, y] of ring) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const X = x + a, Y = y + b, k = X + ',' + Y;
      if (seen.has(k)) continue;
      seen.add(k);
      if (climbable(X, Y)) { next.push([X, Y]); continue; }
      if (blocks(X, Y)) continue;
      next.push([X, Y]);
      if (free(X, Y) && !isDeep(X, Y) && !terr(X, Y).hot && !SPECIAL_STEP.includes(terr(X, Y).key)) spots.push([X, Y]);
    }
    const far = ([x, y]) => Math.hypot(x - from.x, y - from.y);
    if (spots.length) { spots.sort((a, b) => far(a) - far(b)); return { x: spots[0][0], y: spots[0][1], n }; }
    ring = next;
  }
  return null;
}

/** Off the rock: knocked off, out of breath (hard), or let go on purpose (one tile's worth softer: free at the edge). */
export function fall(hard = true) {
  const to = !G.over && hold() && landing();
  if (!to) return false;
  const P = G.P, t = seatOf(P), from = { x: P.x, y: P.y };
  P.x = to.x; P.y = to.y; t.cl = t.bump = null; t.queued = null; turn.stopAuto();
  t.iUntil = Math.max(t.iUntil || 0, performance.now() + 1200);          // nothing hits you while you fall and get up
  const d = Math.round(P.max * CLIMB.fall[Math.max(0, Math.min(3, to.n - (hard ? 0 : 1)))]);
  emit('fall', { from, to: { x: P.x, y: P.y }, dmg: d });
  emit('moved', { from, to: { x: P.x, y: P.y } });
  if (!d) { say('You let go and drop to the ground, almost on purpose.'); return true; }
  P.hp -= d;                                                              // armour does not help against the ground
  say(`You fall. The ground does the rest. -${d}`, 'bad');
  emit('hurt', { by: GROUND, dmg: d, kind: 'fall', x: P.x, y: P.y });
  if (P.hp <= 0) die(GROUND);
  return true;
}

/** combat.hurt: a blow landed on the hero in context. The third one on the rock knocks them off. */
export function shaken() {
  const cl = hold();
  if (!cl) return;
  if (++cl.hits >= CLIMB.hits) { say('The third blow breaks your grip.', 'bad'); fall(); } else emit('grip', { hits: cl.hits });
}
