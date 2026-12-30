// render3d/monmotion.js — how creatures move in the 3D view: gaits, the glide between tiles, leaps, and the poses of a blow and a
// stagger. Pure numbers driven by time, tested by test/monmotion.mjs; view3d.js draws them. Display only: the rules are in game/.
import { tell } from '../game/souls.js';

export const ease = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
/** Glide r towards (x, y), starting and stopping softly; T ms is about how long it trails behind. Exact, so any frame rate gives the same path. */
export function glide(r, x, y, T, dt) {
  const w = 2 / T, e = Math.exp(-w * dt), dx = r.x - x, dy = r.y - y, ax = (r.vx + w * dx) * dt, ay = (r.vy + w * dy) * dt;
  r.vx = (r.vx - w * ax) * e; r.vy = (r.vy - w * ay) * e; r.x = x + (dx + ax) * e; r.y = y + (dy + ay) * e;
}
/** Share of the way left to cover in a frame of dt so as to arrive with `left` ms to go after it: whatever the target does, it is there on time. */
export const share = (dt, left) => (left <= 0 ? 1 : dt / (dt + left));

export const STRIKE = 110, LEAP = 350;                       // ms before a blow lands that the body snaps forward, and that a leaper leaves the ground (on the flash)
/** step: tiles a footfall. hop, rock, roll, yaw, squash: how much the body does each. lean: forward, at speed. up: how high it floats. flap: beats a second. */
const g = o => ({ step: .6, hop: 0, rock: 0, roll: 0, yaw: 0, squash: 0, lean: .05, up: 0, flap: 0, ...o });
export const GAITS = {
  walk: g({ hop: .07, roll: .05, rock: .03 }), stalk: g({ step: .75, hop: .05, rock: .07, squash: .05, lean: .1 }), lumber: g({ step: .95, hop: .09, roll: .12, squash: .05, lean: .08 }),
  scuttle: g({ step: .24, hop: .025, roll: .06, yaw: .1 }), slither: g({ step: .8, yaw: .38, squash: .04, lean: 0 }), ooze: g({ step: .7, squash: .17, lean: 0 }),
  fly: g({ step: 1, up: .42, flap: 2.6, lean: .2 }), buzz: g({ step: 1, up: .5, flap: 9, lean: .16 }), float: g({ step: 1.2, up: .2, roll: .05, lean: .14 }), swim: g({ step: .9, yaw: .24, roll: .1, lean: 0 }),
};
const BY = { beast: 'stalk', reptile: 'stalk', dragon: 'stalk', brute: 'lumber', knight: 'lumber', object: 'lumber', elemental: 'lumber', bug: 'scuttle', imp: 'scuttle', skeleton: 'walk', serpent: 'slither', blob: 'ooze', bird: 'fly', ghost: 'float', shark: 'swim', fish: 'swim' };
export function gaitOf(arch, ai) {
  if (ai === 'swim') return GAITS.swim;
  if (ai === 'flit' && (arch === 'bug' || arch === 'imp')) return GAITS.buzz;
  if (ai === 'flit' && arch === 'elemental') return GAITS.float;
  return GAITS[ai === 'root' && arch === 'bird' ? 'walk' : BY[arch] || 'walk'];
}

/** A pose: push (tiles away from the hero), up, sx and sy (size), pit (forward lean) and rol (sideways), in radians. */
export const pose = () => ({ push: 0, up: 0, sx: 1, sy: 1, pit: 0, rol: 0 });
export const rest = p => { p.push = p.up = p.pit = p.rol = 0; p.sx = p.sy = 1; return p; };
/** Adds a wind-up, el ms in, to p: coil back, then snap forward so that the blow is at full stretch as it lands. leap: it comes through the air. lead: it throws something, that many ms before the end. */
export function windPose(p, el, ticks, big, leap, lead) {
  const end = ticks * 250, go = end - lead, k = tell(el, ticks) * (big ? 1.9 : 1), s = ease(go - STRIKE, go, el) * (lead ? 1 - ease(go, go + 200, el) : 1), air = leap ? Math.min(1, Math.max(0, (el - end + LEAP) / LEAP)) : 0, coil = k * (lead && el > go ? 0 : 1) * (1 - Math.max(s, Math.min(1, air * 4)));
  p.push += .2 * coil - (lead ? .15 : .5) * s; p.sy *= 1 - .16 * coil + .1 * s; p.sx *= 1 + .1 * coil + .06 * s; p.pit += -.08 * coil + .22 * s;
  if (!lead) { const smear = 4 * s * (1 - s); p.sx *= 1 + .75 * smear; p.sy *= 1 - .22 * smear; }          // a smear frame: for an instant, half way there, it is drawn out along the blow
  p.up += .5 * Math.sin(air * Math.PI); return k;
}
/** Adds a stagger, el ms into `ms`: reel back, drop to a knee, struggle up. */
export function stagPose(p, el, ms) {
  const reel = ease(0, 130, el) * (1 - ease(240, 520, el)), knee = ease(260, 560, el) * (1 - ease(ms - 520, ms - 60, el)), strive = knee * ease(ms - 1000, ms - 500, el);
  p.push += .28 * reel + .1 * knee; p.pit += -.42 * reel + .3 * knee; p.rol += .22 * reel * Math.sin(el / 80) + .12 * knee + .05 * strive * Math.sin(el / 34);
  p.sy *= 1 - .24 * knee + .05 * strive * Math.sin(el / 90); p.sx *= 1 + .08 * knee;
}
/** A boss's fall, t ms in: it reels, sinks to its knees, topples and lies still, then burns away. gone: 0..1 dissolved. */
export const FALL = { thud: 1850, ms: 3700 };
export function fallPose(p, t) {
  const reel = ease(0, 220, t) * (1 - ease(350, 800, t)), knee = ease(420, 950, t), over = Math.min(1, Math.max(0, (t - 1250) / (FALL.thud - 1250))), after = t - FALL.thud, jolt = after > 0 ? Math.exp(-after / 110) * Math.abs(Math.sin(after / 60)) : 0;
  p.pit += -.35 * reel + .22 * knee * (1 - over); p.sy *= 1 - .2 * knee; p.sx *= 1 + .06 * knee; p.push += .3 * reel; p.rol += 1.5 * over * over * over + (1 - over) * .05 * Math.sin(t / 38) - .09 * jolt; p.up += .08 * jolt;
  return ease(FALL.thud + 500, FALL.ms, t);
}
/** A creature notices you: a start and a hop. t: 0..1. A boss draws itself up and roars instead. */
export function noticePose(p, t, boss) {
  if (boss) { const up = ease(0, .3, t) * (1 - ease(.3, .45, t)), roar = ease(.32, .48, t) * (1 - ease(.8, 1, t)); p.sy *= 1 + .16 * up + .06 * roar; p.pit += -.28 * up + .24 * roar; p.sx *= 1 + .09 * roar; p.rol += .035 * roar * Math.sin(t * 90); return; }
  const h = Math.sin(Math.min(1, t * 1.5) * Math.PI); p.up += .16 * h; p.sy *= 1 + .14 * h - .1 * Math.sin(Math.max(0, t * 3 - 2) * Math.PI); p.pit -= .1 * h;
}
