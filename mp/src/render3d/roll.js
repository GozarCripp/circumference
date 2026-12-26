// render3d/roll.js — the dodge roll and stamina rules (pure numbers, no DOM: test/roll.mjs checks them).
// Reference: Elden Ring at 30 fps. 13 invincible frames, then 8 frames of recovery (16 when heavily loaded); a roll costs
// the same stamina whatever you wear. Distances, the stamina pool and its regeneration are this game's own tuning.
export const FRAME = 1000 / 30;
export const ROLLS = {
  light:  { dist: 3.3, iframes: 13, recover: 8 },
  medium: { dist: 2.7, iframes: 13, recover: 8 },
  heavy:  { dist: 2.1, iframes: 13, recover: 16 },
  back:   { dist: 1.3, iframes: 6, recover: 8 },      // no direction held: a backstep
};
export const STAMINA = { max: 100, regen: 34, pause: 450, roll: 16, sprint: 11, charge: 1.6, execute: 35 };
export const BUFFER_MS = 300;                          // input buffering: a press this early still counts
const LAST = 4;                                        // frames of slide after the i-frames end

/** Equip-load tier from what the hero wears: heavy armour pieces, plus one for a two-handed monster of a weapon. */
export function loadTier(P) {
  let n = 0;
  for (const a of Object.values((P && P.arm) || {})) if (a && a.heavy) n++;
  if (P && P.wep && (P.wep.tags || []).includes('slow')) n++;
  return n >= 4 ? 'heavy' : n >= 2 ? 'medium' : 'light';
}
export const rollMs = r => (r.iframes + r.recover) * FRAME;
/** Tiles covered t ms into the roll: fast off the mark, easing out just after the i-frames end. */
export const rollDist = (r, t) => r.dist * Math.sin(Math.min(1, Math.max(0, t) / ((r.iframes + LAST) * FRAME)) * Math.PI / 2);
