// game/pose.js — what a hero's body is doing, as few numbers as the other players need to see it. Kept on the hero's seat by
// whoever runs the world, sent to every guest with the view (net/net.js), drawn by render3d/view3d.js.
//   a facing   r rolls   s blows   m the last blow's move   d the last other deed   h the last hit taken   q sitting down
// All but `a` and `m` only have to change: a viewer that sees a new value plays the move once. Any of them may be missing.
import { G } from '../core/state.js';
import { on } from '../core/bus.js';
import { validCode } from './moves.js';

const DEEDS = ['', 'back', 'drink', 'throw', 'cast', 'work', 'charge', 'camp'], TAU = Math.PI * 2;
export const POTS = ['heal', 'tele', 'poison', 'nuke'];                     // by their place here: which bottle it is
export const CAST = ['heal', 'bolt', 'root', 'mez', 'paper', 'sow', 'gate'];      // and which spell
export const poseOf = t => t.pose || (t.pose = { a: 0, r: 0, s: 0 });
const next = (n, bits) => (((n | 0) >> bits) + 1 & 255) << bits;
/** Seat t did something: arg (0..31) says which bottle, which blow. */
export function deed(t, k, arg = 0) { const p = poseOf(t); p.d = next(p.d, 8) | (arg & 31) << 3 | DEEDS.indexOf(k); }
export const readDeed = d => ({ k: DEEDS[d & 7], arg: d >> 3 & 31 });
/** Where a blow came from: radians, the way facings are counted. */
export const readHit = h => (h & 63) * TAU / 64;

/** Notes an event of the hero in context. Remote heroes' events come by way of game/players.js. */
export function mark(ev, e) {
  const P = G.P, t = P && P.seat; if (!t || !e) return;
  const turn = to => { if (to && (to.x !== P.x || to.y !== P.y)) poseOf(t).a = Math.atan2(P.x - to.x, P.y - to.y); };
  if (ev === 'hurt') { const by = e.by; if (by && Number.isFinite(by.x) && (by.x !== P.x || by.y !== P.y)) { const p = poseOf(t); p.h = next(p.h, 6) | Math.round(Math.atan2(P.x - by.x, P.y - by.y) / TAU * 64) & 63; } }
  else if (ev === 'potion' && e.by === 'drink') deed(t, 'drink', POTS.indexOf(e.pot));
  else if (ev === 'potion' && e.by === 'throw') { turn(e.to); deed(t, 'throw', POTS.indexOf(e.pot)); }
  else if (ev === 'spell' && e.id !== 'feign') { turn(e.to); deed(t, 'cast', Math.max(0, CAST.indexOf(e.id))); }
  else if (ev === 'work') { turn(e); deed(t, 'work', e.left ? 1 : 0); }
  else if (ev === 'camp') { turn(e); deed(t, 'camp'); }
  else if (ev === 'auto' && e.auto && e.auto.kind === 'rest') turn(P.camp);
}
on('*', mark);

/** Host: what goes out for seat t. */
export const packPose = t => (t.auto && t.auto.kind === 'rest' ? { ...poseOf(t), q: 1 } : t.pose);
/** Guest: a pose from another device, with everything that is not what it should be left out. */
export function cleanPose(p) {
  if (!p || typeof p !== 'object') return undefined;
  const n = v => (Number.isFinite(v) ? v | 0 : 0);
  return { a: Number.isFinite(p.a) ? p.a % TAU : 0, r: n(p.r), s: n(p.s), m: validCode(p.m) ? p.m : 0, d: n(p.d), h: n(p.h), q: p.q ? 1 : 0 };
}
