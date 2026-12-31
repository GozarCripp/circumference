// game/souls.js — the rhythm of 3D combat in one place: how hard both sides hit, how a monster's blows are wound up, and
// how long it stays open afterwards. Pure data and arithmetic, no imports (test/souls.mjs checks it and plays it).
// Times called ticks are world ticks of 250 ms.
export const SOULS = {
  iframes: 433, rollGap: 450,        // Elden Ring's medium roll: 13 frames at 30 fps
  strike: .75, vsBoss: .4,           // the hero's damage; again against bosses
  blow: 2, bossBlow: 1.2,            // a monster's damage
  spread: .15,                       // a blow does its attack, give or take this much
  armour: 40,                        // damage x (1 - DEF / (DEF + this)); 2.5D uses 15
  cap: .35, bossCap: .3,             // the most of your full health one blow may take. bossCap: never fewer than 4 hits
  big: 4,                            // the wind-up of every big attack: 1 second
  cue: 350,                          // ms before the blow that the glow peaks. Roll on the flash, or up to a third of a second after it, and the blow passes through you
  gang: 2,                           // ordinary monsters that may wind up on one hero at once
  hold: { root: [8, 5], mez: [24, 5], paper: [8, 5] }, feign: 20,      // ticks a spell holds a monster, and a boss: 2 s and 1.25 s (mesmerize 6 s; feign death 5 s)
  execBoss: 2,                       // an execution's multiplier on a boss
};
const move = (name, wind, reach, power, rest, all) => ({ name, wind, reach, power, rest, all: !!all });
const B = SOULS.big, jab = move('jab', 2, 1, 1, 2);
/** What each kind of monster does, in order, over and over. wind: ticks of warning; reach: tiles (more than 1: it leaps to
 *  you as the blow lands); rest: ticks it stands open afterwards; all: hits every 3D hero next to it. */
export const PATTERNS = {
  chase: [jab, jab, move('lunge', B, 2, 1.4, 4)],
  slow: [move('slam', B, 1, 1.8, 5, 1)],
  flit: [move('peck', 2, 1, .7, 1)],
  sneak: [move('stab', 3, 1, 1, 3)],
  zap: [move('shot', 2, 7, .6, 2)],   // from afar; up close it jabs like the rest
  boss: [move('jab', 2, 1, 1, 1), jab, move('heavy', B, 3, 1.8, 5, 1)],
};
/** The move monster m is making, or will make next (m.far: it is taking aim). */
export function moveOf(m) {
  const set = m.far ? PATTERNS.zap : m.boss ? PATTERNS.boss : (m.ai !== 'zap' && PATTERNS[m.ai]) || [jab];
  return set[(m.pi | 0) % set.length];
}
/** Bosses, named rares and Formers: whoever the four-hit rule covers. */
export const bossy = m => !!(m && (m.boss || m.rare || m.former));
/** A blow before armour. A Former swings a hero's weapon, so its attack is already the size of a blow. */
export const blowDamage = (m, power, rnd = Math.random()) => m.atk * (m.former ? 1 : m.boss ? SOULS.bossBlow : SOULS.blow) * power * (1 - SOULS.spread + 2 * SOULS.spread * rnd);
/** The most one blow from m may take from a hero with max health. Rounded down, so three can never be enough for a boss. */
export const capOf = (m, max) => Math.max(1, Math.floor(max * (bossy(m) ? SOULS.bossCap : SOULS.cap)));
/** What a 3D hero loses to a blow of d from m. */
export const taken = (m, d, def, max) => Math.min(capOf(m, max), Math.max(1, Math.round(d * (1 - def / (def + SOULS.armour)))));
/** How far the telegraph has built up (0..1), el ms after a wind-up of ticks began. Full at SOULS.cue before the blow. */
export const tell = (el, ticks) => Math.min(1, el / (ticks * 250 - SOULS.cue));
