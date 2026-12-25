// game/moves.js — the 3D view's weapon movesets (pure data and arithmetic, no DOM: test/moves.mjs checks them).
// Each weapon has a combo of taps and one charged blow (hold attack). A move is [style, ms, hit, power, step]: how it looks
// (render3d/hero3d.js), how long it takes, when in that time it lands (0..1), damage multiplier, tiles stepped forward.
// poise: how hard the weapon batters a monster's balance. Break it and the monster staggers; the next blow is an execution.
const W = (poise, stam, chain, charge, push = 0) => ({ poise, stam, chain, charge, push });
const knife = W(7, 8, [['thrust', 300, .42, .8, .2], ['right', 300, .42, .8, .2], ['left', 300, .42, .8, .2], ['up', 460, .45, 1.6, .4]], ['thrust', 520, .4, 2.4, .9]);
const claw = W(8, 7, [['right', 260, .42, .75, .25], ['left', 260, .42, .75, .25], ['right', 260, .42, .75, .25], ['up', 440, .45, 1.6, .4]], ['spin', 620, .45, 2.3, .6]);
const fist = W(13, 7, [['punchR', 270, .42, .75, .25], ['punchL', 270, .42, .75, .25], ['punchR', 270, .42, .8, .25], ['up', 480, .45, 1.7, .4]], ['punchR', 560, .4, 2.6, .9], 1);
const sword = W(12, 12, [['right', 430, .42, 1, .3], ['left', 430, .42, 1, .3], ['chop', 560, .48, 1.4, .4]], ['thrust', 640, .42, 2.4, .9]);
const sabre = W(11, 11, [['right', 370, .42, .9, .3], ['left', 370, .42, .9, .3], ['spin', 640, .5, 1.5, .5]], ['up', 620, .42, 2.4, .7]);
const thrust = W(10, 10, [['thrust', 380, .42, .95, .4], ['thrust', 380, .42, .95, .4], ['right', 460, .42, 1.2, .3]], ['thrust', 600, .38, 2.7, 1.3]);
const great = W(22, 18, [['right', 640, .48, 1.4, .4], ['left', 640, .48, 1.4, .4], ['slam', 860, .52, 2.1, .6]], ['spin', 980, .5, 3, .7], 1);
const ultra = W(36, 26, [['right', 900, .52, 1.9, .4], ['left', 900, .52, 1.9, .4], ['slam', 1100, .55, 2.8, .7]], ['slam', 1150, .5, 4.2, 1], 1);
const blunt = W(20, 13, [['right', 470, .44, 1, .3], ['left', 470, .44, 1, .3], ['slam', 700, .5, 1.6, .5]], ['slam', 760, .46, 2.7, .7], 1);
const maul = { ...ultra, poise: 46 };
const pole = W(20, 17, [['thrust', 560, .44, 1.2, .3], ['right', 640, .48, 1.4, .3], ['slam', 820, .52, 2, .4]], ['spin', 960, .5, 3, .4], 1);
const spear = W(14, 12, [['thrust', 430, .42, 1.05, .3], ['thrust', 430, .42, 1.05, .3], ['spin', 700, .5, 1.5, .2]], ['thrust', 700, .4, 2.9, 1.2]);
const shot = (ms, poise, stam) => W(poise, stam, [['shot', ms, .5, ms / 470, 0]], ['shot', ms * 1.2, .4, ms / 470 * 2.4, 0], poise > 20 ? 1 : 0);
export const MOVES = {
  Fists: { ...fist, poise: 9 }, 'Fist Weapons': fist, Claws: claw, Dagger: knife, 'Straight Sword': sword, Greatsword: great, 'Ultra Greatsword': ultra,
  'Curved Sword': sabre, Katana: { ...sword, chain: [['right', 400, .42, 1, .35], ['up', 420, .42, 1, .35], ['chop', 540, .46, 1.5, .5]], charge: ['right', 560, .34, 2.9, 1.3] }, 'Curved Greatsword': great, 'Thrusting Sword': thrust,
  Axe: { ...blunt, poise: 15, push: 0, chain: [['chop', 480, .46, 1.1, .3], ['left', 460, .44, 1, .3], ['slam', 680, .5, 1.6, .5]] }, Greataxe: ultra, Hammer: blunt, 'Great Hammer': maul, Pickaxe: { ...blunt, chain: [['chop', 520, .46, 1.1, .3], ['chop', 520, .46, 1.1, .3], ['slam', 700, .5, 1.6, .5]] },
  Spear: spear, Halberd: pole, Scythe: { ...pole, poise: 16, push: 0, chain: [['right', 600, .46, 1.3, .3], ['left', 600, .46, 1.3, .3], ['spin', 840, .52, 2, .4]] }, Whip: W(8, 10, [['right', 440, .46, .95, 0], ['left', 440, .46, .95, 0], ['chop', 560, .48, 1.5, 0]], ['chop', 640, .4, 2.5, 0]),
  Twinblade: W(10, 11, [['right', 340, .42, .8, .3], ['left', 340, .42, .8, .3], ['spin', 520, .5, 1.1, .4], ['spin', 560, .5, 1.4, .4]], ['spin', 700, .42, 2.5, .8]),
  Bow: shot(560, 9, 10), Greatbow: shot(980, 28, 20), Crossbow: shot(700, 16, 10), 'Sorcery Staff': shot(600, 12, 10), 'Pyromancy Flame': shot(620, 14, 11),
};
export const movesOf = w => (w && MOVES[w.type]) || MOVES.Fists;
export const CHARGE = { half: 260, full: 750, max: 1500 };   // ms held, counted from the top of the swing
/** What the host is told about a blow: the place in the combo (0..3), 10 for a half charge, 11 for a full one. */
export function moveFor(w, code) {
  const M = movesOf(w), big = code >= 10, m = big ? M.charge : M.chain[(code | 0) % M.chain.length], half = code === 10 ? .7 : 1;
  return { style: m[0], ms: m[1], hit: m[2], power: m[3] * half, step: m[4], poise: M.poise * m[3] * half * (big ? 1.15 : 1), push: M.push && m[3] * half >= (M.chain[0][3] * 1.4) ? 1 : 0, big: big || m[3] >= 1.4 };
}
export const validCode = n => n === 10 || n === 11 || (Number.isInteger(n) && n >= 0 && n < 4);
/** The least time the host allows between a blow and the one before it: a bit under what the animation takes, for lag. */
export const minGap = (w, code) => (code === 11 ? 850 : code === 10 ? 420 : moveFor(w, code).ms * .55);
/** Balance: how much battering before a monster staggers, and how long it stays down (ticks of 250 ms). */
export const poiseMax = m => (m.boss ? 150 : m.elite ? 75 : 38);
export const STAGGER = 7, POISE_RESET = 16, EXECUTE = 3, FLINCH = 14;
