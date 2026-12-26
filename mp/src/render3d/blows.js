// render3d/blows.js — what each family of weapon does with a blow, and what the hands do for a spell. Pure numbers (test/blows.mjs):
// game/moves.js says how long a blow takes and when it lands, hero3d.js puts the hands where these say.
// A place is [bearing, height, reach, yaw, pitch]: where the right hand is, round the middle of the shoulders (degrees, 0 ahead, left is
// more; tiles), then where the weapon points (degrees; yaw 180 or pitch past 90 is behind). Three places make a blow: drawn back, on
// contact, spent. The path through them is one smooth curve, so a blade never stops in the middle.
const RAD = Math.PI / 180;
/** s: how far along the blow, 0 drawn back, B.there on contact, 1 spent. The i-th number of the place it is at. */
export function along(P, there, s, i) {
  const a = P[0][i], b = P[1][i], c = P[2][i];
  return a * (s - there) * (s - 1) / there + b * s * (s - 1) / (there * (there - 1)) + c * s * (s - there) / (1 - there);
}
/** The unit vector (right, up, back) that a yaw and pitch in degrees point along. */
export function point(yaw, pitch, out) { const y = yaw * RAD, p = pitch * RAD; out.x = -Math.sin(y) * Math.cos(p); out.y = Math.sin(p); out.z = -Math.cos(y) * Math.cos(p); return out; }
/** A whole turn that has gone `first` radians round when the blow lands and dies away by `end` (ms). */
export function whirl(t, begin, at, end, first) {
  if (t <= begin) return 0;
  if (t < at) return first * ((t - begin) / (at - begin)) ** 2.2;
  const left = Math.PI * 2 - first, n = Math.max(1.15, 2.2 * first / (at - begin) * (end - at) / left);
  return Math.PI * 2 - left * Math.max(0, 1 - (t - at) / (end - at)) ** n;
}

// where the feet stand: [hips sunk by, left foot ahead, aside, right foot ahead, aside]
const F = {
  coilR: [.07, .17, -.15, -.2, .17], passR: [.11, -.27, -.15, .28, .13], coilL: [.07, -.2, -.15, .17, .14], passL: [.11, .28, -.14, -.25, .16],
  tall: [.02, .1, -.13, -.13, .14], deep: [.24, .36, -.16, -.33, .17], squat: [.27, .16, -.23, .02, .24], ready: [.1, .14, -.14, -.18, .16],
  lungeR: [.21, -.46, -.12, .46, .1], lungeL: [.2, .44, -.12, -.42, .15], jabR: [.12, -.26, -.12, .28, .1], jabL: [.12, .28, -.12, -.26, .13], turn: [.09, .12, -.2, -.1, .2],
};
// tw: how the chest is turned, drawn back and spent; lean: how far it bends (minus is forward); lo: where the left hand holds the shaft
// (tiles up it from the right one), or none and `left` says where that hand goes; choke: how far
// down the shaft both hands are; spin: how far the body has turned on contact
const B = (up, hit, out, tw, lean, feet, more) => ({ at: [up, hit, out], tw, lean, feet: [F[feet[0]], F[feet[1]]], there: .56, ...more });
const cutR = ['coilR', 'passR'], cutL = ['coilL', 'passL'], slam = ['tall', 'deep'], lunge = ['ready', 'lungeR'], stab = ['ready', 'jabR'], pike = ['ready', 'jabL'];
const GROUND = { there: .6, hop: .07, ground: 1 };

const sword = [
  B([-72, .14, .31, -165, 48], [-6, -.04, .45, 2, 2], [58, -.4, .4, 88, -34], [-.85, .85], [.05, -.32], cutR),          // from the right shoulder down to the left hip
  B([60, -.28, .36, 128, -12], [4, -.05, .45, -2, 0], [-66, .14, .42, -104, 26], [.85, -.8], [-.15, -.1], cutL),         // and back up the same way
  B([-22, .44, .17, -12, 128], [-5, .02, .47, 0, 12], [16, -.42, .42, 10, -42], [-.45, .4], [.2, -.5], ['tall', 'passR'], { there: .6 }),
  B([-104, -.12, .25, 3, 3], [-8, .02, .48, 0, -2], [-3, .02, .49, 0, -4], [-.95, .8], [.02, -.34], lunge, { there: .84, left: [[30, 0, .36], [60, -.1, .36], [125, -.2, .4]] })];
const long = [
  B([-42, .2, .25, -168, 62], [0, -.08, .42, 2, 0], [40, -.44, .38, 68, -44], [-.9, .75], [.12, -.42], cutR, { lo: -.17 }),   // the wrath cut, off the shoulder
  B([54, -.34, .33, 122, -28], [2, -.08, .42, -2, 2], [-42, .24, .32, -112, 50], [.9, -.75], [-.25, .05], cutL, { lo: -.17 }),    // from under, up through the ribs
  B([0, .46, .13, 0, 142], [0, 0, .44, 0, 10], [0, -.46, .42, 0, -46], [-.2, .15], [.34, -.72], slam, { ...GROUND, lo: -.17 }),
  B([-88, -.05, .36, -128, 8], [-62, -.1, .42, -92, 0], [-20, -.12, .42, -25, -4], [-.8, .15], [-.05, -.25], ['coilR', 'turn'], { lo: -.17, spin: 1.6 })];
const zwei = [
  B([-92, -.32, .33, -158, -14], [-16, -.12, .43, 10, 2], [42, .12, .37, 98, 58], [-1.15, 1.05], [-.3, -.2], ['coilR', 'passR'], { lo: -.27, there: .52 }),      // dragged off the ground behind him
  B([72, 0, .34, 150, 14], [14, -.12, .43, -12, 0], [-66, -.3, .38, -132, -16], [1.15, -1.05], [-.05, -.35], cutL, { lo: -.27, there: .52 }),
  B([0, .46, .11, 0, 168], [-16, 0, .44, 10, 14], [-10, -.5, .4, 6, -44], [-.25, .15], [.4, -.95], slam, { ...GROUND, hop: .1, lo: -.27 }),
  B([-26, .4, .19, -22, 172], [-18, .02, .44, 10, 16], [-8, -.52, .4, 8, -44], [-.6, .25], [.45, -1.05], slam, { ...GROUND, hop: .24, lo: -.27 })];
const dane = [
  B([-62, .3, .27, -160, 66], [-18, -.14, .43, 12, -8], [44, -.5, .39, 58, -46], [-1.05, .85], [.2, -.6], cutR, { lo: -.2, choke: .16, ground: 1 }),    // a tree felled at the hip
  B([68, .02, .34, 142, 32], [16, -.08, .43, -14, 2], [-68, -.16, .39, -132, -6], [1.1, -1], [.05, -.3], cutL, { lo: -.2, choke: .16 }),
  B([0, .47, .09, 0, 176], [-18, .02, .44, 12, 18], [-12, -.5, .4, 8, -46], [-.2, .1], [.45, -1], slam, { ...GROUND, hop: .1, lo: -.2, choke: .16 }),        // the headsman
  B([-34, .42, .18, -30, 182], [-18, .04, .44, 12, 20], [-10, -.52, .4, 8, -46], [-.7, .3], [.48, -1.1], slam, { ...GROUND, hop: .26, lo: -.2, choke: .16 })];
const maul = [
  B([-88, -.4, .34, -152, -30], [-18, -.1, .43, 12, 6], [54, .3, .32, 122, 52], [-1.2, 1], [-.45, .1], cutR, { lo: -.2, choke: .16, there: .52 }),    // up from the ground, under the chin
  B([62, .26, .32, 128, 50], [16, -.12, .43, -14, -4], [-62, -.4, .38, -118, -26], [1.1, -1.05], [.1, -.5], cutL, { lo: -.2, choke: .16, there: .54 }),
  B([0, .47, .1, 0, 162], [-18, 0, .44, 12, 12], [-12, -.54, .38, 8, -42], [0, 0], [.42, -1.05], ['tall', 'squat'], { ...GROUND, hop: .12, lo: -.2, choke: .16 }),
  B([14, .44, .14, 20, 174], [-18, .04, .44, 12, 18], [-12, -.56, .38, 8, -42], [.4, -.1], [.48, -1.15], ['tall', 'squat'], { ...GROUND, hop: .3, lo: -.2, choke: .16 })];
const falx = [
  B([-70, .28, .3, -172, 42], [-2, -.1, .43, 12, -4], [70, -.32, .38, 138, -20], [-1.1, 1.1], [.1, -.35], cutR, { lo: -.19 }),           // wide and flat, drawn through
  B([66, -.36, .35, 142, -18], [2, -.08, .43, -12, 0], [-66, .28, .34, -160, 44], [1.1, -1.05], [-.25, .02], cutL, { lo: -.19 }),
  B([-26, .44, .15, -36, 156], [-2, 0, .44, 0, 12], [18, -.48, .4, 18, -46], [-.55, .4], [.36, -.8], slam, { ...GROUND, lo: -.19 }),
  B([-90, .1, .36, -132, 24], [-62, -.08, .42, -88, 2], [-20, -.22, .42, -20, -14], [-.9, .2], [.05, -.35], ['coilR', 'turn'], { lo: -.19, spin: 1.55 })];
const sabre = [
  B([-82, .12, .33, -176, 16], [-4, .02, .45, 16, 5], [80, -.08, .42, 132, 6], [-1, 1.1], [.06, -.16], cutR),                                  // the horseman's draw cut: it slides as it bites
  B([80, -.04, .38, 162, 6], [6, .02, .45, -14, 3], [-86, .14, .42, -142, 14], [1.05, -1], [-.06, -.1], cutL),
  B([-96, .05, .42, -140, 10], [-62, -.02, .46, -96, 2], [-35, -.06, .46, -45, -4], [-.8, .1], [.02, -.18], ['coilR', 'turn'], { spin: 1.65, left: [[60, 0, .4], [95, .05, .45], [110, 0, .45]] }),
  B([-62, -.46, .36, -140, -42], [-6, -.02, .46, 0, 14], [30, .44, .33, 52, 82], [-.8, .55], [-.5, .15], ['coilR', 'passR'])];
const katana = [
  B([-40, .14, .25, -150, 78], [-2, -.06, .43, 2, 4], [42, -.44, .37, 64, -36], [-.75, .7], [.04, -.34], cutR, { lo: -.14 }),            // off the shoulder, collar to hip
  B([48, -.4, .34, 108, -36], [2, -.02, .43, 0, 12], [-34, .4, .28, -66, 74], [.75, -.55], [-.32, .1], cutL, { lo: -.14 }),
  B([0, .42, .15, 0, 132], [0, .02, .46, 0, 8], [0, -.26, .45, 0, -12], [-.15, .1], [.16, -.4], ['tall', 'jabR'], { lo: -.14, there: .74 }),       // straight down, stopped dead
  B([44, -.3, .27, 152, -12], [-6, -.04, .47, -4, 0], [-86, .1, .46, -112, 10], [.75, -.95], [-.38, -.12], ['ready', 'lungeR'], { left: [[62, -.36, .24], [70, -.36, .24], [100, -.36, .3]] })];     // drawn from the hip
const rapier = [
  B([-98, -.15, .26, 5, 6], [-12, .04, .48, 0, -1], [-8, .04, .49, 0, -3], [-.85, .75], [.02, -.2], stab, { there: .85, left: [[66, .12, .38], [96, .14, .42], [126, .06, .44]] }),
  B([-62, .24, .24, 12, -10], [-4, .13, .48, 0, -9], [0, .1, .49, 0, -11], [-.7, .7], [.1, -.28], stab, { there: .85, left: [[66, .12, .38], [96, .14, .42], [126, .06, .44]] }),        // over the guard
  B([-50, .22, .3, -112, 54], [-2, .02, .46, 0, 0], [40, -.2, .43, 66, -18], [-.55, .5], [.04, -.16], cutR, { left: [[60, .1, .36], [90, .1, .38], [120, .05, .4]] }),
  B([-108, -.16, .28, 3, 5], [-8, .05, .49, 0, -3], [-3, .05, .49, 0, -4], [-1.1, .95], [.08, -.5], lunge, { there: .86, hop: .05, left: [[50, .12, .38], [96, .16, .44], [146, .12, .46]] })];
const axe = [
  B([-34, .4, .21, -34, 146], [-4, 0, .46, 0, 10], [26, -.42, .41, 26, -48], [-.7, .55], [.22, -.5], ['coilR', 'passR'], { there: .6 }),
  B([66, .04, .35, 138, 24], [4, -.04, .45, 0, 0], [-72, -.14, .41, -122, -12], [.95, -.85], [0, -.2], cutL),                                // the back of the hand
  B([0, .46, .13, 0, 160], [0, .02, .44, 0, 14], [0, -.46, .42, 0, -52], [-.2, .1], [.36, -.8], slam, { ...GROUND, lo: -.1 }),
  B([-20, .46, .14, -20, 174], [0, .04, .44, 0, 16], [4, -.48, .42, 4, -52], [-.5, .2], [.42, -.95], slam, { ...GROUND, hop: .2, lo: -.1 })];
const mace = [
  B([-80, .18, .31, -168, 44], [-6, .02, .46, 0, 6], [34, -.2, .43, 44, -18], [-.95, .65], [.08, -.36], cutR, { there: .66 }),              // stops where it hits: iron does not slide
  B([64, .1, .34, 130, 34], [6, .02, .46, -2, 4], [-42, -.14, .44, -58, -12], [.95, -.65], [.02, -.26], cutL, { there: .66 }),
  B([0, .47, .12, 0, 150], [0, .04, .45, 0, 12], [0, -.44, .42, 0, -44], [-.2, .1], [.34, -.78], slam, { ...GROUND, lo: -.11 }),
  B([-24, .46, .15, -24, 166], [0, .05, .45, 0, 16], [4, -.48, .42, 4, -46], [-.6, .25], [.42, -.98], slam, { ...GROUND, hop: .2, lo: -.11 })];
const pick = [
  B([-26, .44, .17, -30, 154], [-2, 0, .44, 0, 8], [10, -.42, .42, 8, -48], [-.5, .3], [.26, -.6], ['tall', 'passL'], { there: .62, lo: -.11, ground: 1 }),       // as if it were ore
  B([26, .44, .17, 30, 154], [2, 0, .44, 0, 8], [-10, -.42, .42, -8, -48], [.5, -.3], [.26, -.6], ['tall', 'passR'], { there: .62, lo: -.11, ground: 1 }), mace[2], mace[3]];
const spear = [
  B([-108, -.26, .27, 6, 3], [-26, -.16, .44, 0, 3], [-20, -.15, .46, 0, 2], [-.85, .35], [-.05, -.28], pike, { there: .85, lo: .36, slip: .2 }),
  B([-80, .2, .22, 5, -8], [-22, .1, .44, 0, -8], [-16, .08, .46, 0, -10], [-.8, .4], [.12, -.3], pike, { there: .85, lo: .36, slip: .2 }),                   // over the shield, at the face
  B([-84, -.08, .38, -112, 4], [-60, -.12, .42, -78, 0], [-20, -.14, .42, -24, -4], [-.7, .1], [-.05, -.22], ['coilR', 'turn'], { lo: -.28, choke: .42, spin: 1.35 }),
  B([-112, -.24, .3, 4, 4], [-24, -.1, .46, 0, 1], [-18, -.1, .48, 0, -1], [-1.05, .55], [.05, -.5], ['ready', 'lungeL'], { there: .87, lo: .38, slip: .3 })];
const halberd = [
  B([-108, -.24, .28, 6, 2], [-26, -.12, .44, 0, 2], [-20, -.12, .46, 0, 0], [-.9, .4], [0, -.32], pike, { there: .85, lo: .36, slip: .2 }),
  B([-66, .2, .3, -156, 44], [-18, -.12, .43, 14, -4], [56, -.38, .39, 98, -26], [-1.1, .95], [.12, -.42], cutR, { lo: -.28, choke: .42 }),
  B([0, .47, .1, 0, 150], [-18, .02, .44, 12, 12], [-12, -.46, .4, 8, -34], [-.2, .1], [.38, -.86], slam, { ...GROUND, lo: -.3, choke: .3 }),
  B([-88, .06, .38, -122, 14], [-62, -.08, .42, -86, 0], [-20, -.2, .42, -26, -10], [-.8, .15], [.05, -.3], ['coilR', 'turn'], { lo: -.28, choke: .42, spin: 1.5 })];
const scythe = [
  B([-70, -.04, .33, -146, 14], [6, -.2, .43, -24, -8], [58, -.22, .39, 104, -8], [-1.1, 1.05], [-.1, -.42], cutR, { lo: -.26, choke: .5 }),             // mowing, a row at a time
  B([64, .04, .33, 138, 18], [-6, -.16, .43, 22, -6], [-62, -.1, .4, -118, 0], [1.1, -1], [-.05, -.36], cutL, { lo: -.26, choke: .5 }),
  B([-62, -.1, .35, -128, 6], [-36, -.18, .42, -92, -5], [-6, -.18, .42, -34, -6], [-.8, .15], [-.15, -.34], ['coilR', 'turn'], { lo: -.26, choke: .5, spin: 1.35 }),
  B([-66, .22, .33, -134, 30], [-36, -.02, .42, -92, 6], [-6, -.28, .42, -28, -16], [-.95, .25], [.18, -.5], ['coilR', 'turn'], { lo: -.26, choke: .5, spin: 1.35, hop: .12 })];
const knife = [
  B([-84, -.16, .22, 4, 6], [-6, -.03, .47, 0, 0], [-3, -.03, .48, 0, -3], [-.7, .75], [-.05, -.26], stab, { there: .84 }),
  B([-68, .18, .32, -132, 26], [-4, .04, .46, 4, 2], [52, -.16, .42, 92, -14], [-.7, .7], [.02, -.2], cutR),
  B([54, -.04, .38, 118, 4], [4, .04, .46, -4, 2], [-60, .12, .42, -108, 14], [.7, -.65], [-.05, -.14], cutL),
  B([-44, -.52, .3, -26, -18], [-4, -.14, .44, 0, 38], [8, .26, .4, 0, 78], [-.6, .5], [-.55, .12], ['ready', 'jabR'], { there: .62 }),               // under the ribs and up
  B([-74, .2, .22, 6, -14], [0, .06, .46, 0, -10], [0, -.02, .47, 0, -16], [-.8, .4], [.16, -.56], lunge, { there: .84, lo: -.05 })];               // both hands and all his weight
const HALF = { spin: 1.5, left: [[90, .1, .44], [104, 0, .47], [96, -.1, .46]] };
const twin = [
  B([-88, .1, .4, -118, 18], [-43, -.02, .46, 20, 2], [24, -.14, .43, 86, -10], [-.7, .75], [.03, -.18], cutR),
  B([22, -.12, .43, 88, -8], [-43, -.02, .46, 18, 4], [-88, .16, .42, -60, 24], [.6, -.75], [-.12, -.05], cutL),
  B([-92, .06, .42, -128, 6], [-66, -.02, .46, -94, 0], [-58, -.04, .46, -70, 56], [-.6, 0], [0, -.16], ['coilR', 'turn'], HALF),
  B([-92, .2, .4, -132, 24], [-66, .04, .46, -94, 8], [-58, .12, .45, -70, 66], [-.6, 0], [.06, -.24], ['coilR', 'turn'], { ...HALF, hop: .08 }),
  B([-94, .3, .38, -136, 34], [-66, .02, .46, -94, 6], [-58, .2, .44, -70, 72], [-.8, .1], [.12, -.36], ['coilR', 'turn'], { ...HALF, hop: .2 })];
// bare hands and what is worn on them: `left` is as busy as the right. The hand's own line is the weapon's
const GUARD = [[26, -.02, .24], [24, -.02, .24], [28, -.04, .22]];
const flip = P => P.map(([a, h, r]) => [-a, h, r]);
/** The same blow with the other hand. */
const other = b => ({ ...b, other: true, at: flip(b.left), left: flip(b.at), tw: b.tw.map(v => -v), feet: b.feet.map(f => [f[0], f[3], -f[4], f[1], -f[2]]) });
const cross = B([-64, -.06, .22], [-4, .02, .5], [2, .02, .5], [-.6, .85], [0, -.26], ['ready', 'jabL'], { there: .86, left: GUARD });
const fists = [cross, { ...other(cross), tw: [.5, -.7] }, B([-84, .06, .32], [-2, .04, .48], [30, -.04, .42], [-.8, .9], [.02, -.24], cutR, { there: .7, left: GUARD }),       // right, left, and a hook
  B([-44, -.46, .28], [-4, -.02, .42], [4, .4, .32], [-.6, .6], [-.5, .16], ['ready', 'jabR'], { there: .66, left: GUARD }),
  B([-118, .02, .4], [-2, .04, .5], [30, -.1, .46], [-1.2, 1], [.12, -.46], lunge, { there: .76, left: GUARD })];                                                    // the haymaker
const rake = B([-82, .24, .36], [-6, .02, .47], [54, -.32, .41], [-.85, .85], [.08, -.36], cutR, { left: [[30, -.05, .28], [44, -.05, .28], [80, .1, .34]] });
const claws = [rake, other(rake), rake,
  B([-40, -.52, .32], [-14, -.04, .45], [-24, .44, .36], [-.1, .1], [-.7, .22], ['ready', 'jabL'], { there: .6, left: [[40, -.52, .32], [14, -.04, .45], [24, .44, .36]] }),       // both hands, belly to throat
  B([-100, .1, .46], [-88, 0, .48], [-84, -.1, .47], [-.4, 0], [0, -.2], ['coilR', 'turn'], { spin: 1.55, left: [[80, .1, .46], [92, 0, .48], [96, -.1, .47]] })];
const whip = [
  B([-74, .24, .34, -146, 36], [-6, .08, .47, 0, 6], [26, -.08, .45, 26, -14], [-.8, .55], [.12, -.22], cutR),
  B([62, .2, .36, 142, 34], [4, .08, .47, 0, 6], [-40, -.06, .45, -34, -12], [.8, -.55], [.06, -.2], cutL),
  B([-24, .44, .2, -14, 140], [-4, .1, .48, 0, 6], [6, -.2, .47, 4, -26], [-.45, .3], [.24, -.4], ['tall', 'passR'], { there: .62 }),
  B([-40, .46, .24, -34, 162], [-4, .08, .48, 0, 4], [8, -.34, .46, 6, -34], [-.8, .5], [.34, -.62], ['tall', 'lungeR'], { there: .62 })];
const staff = [
  B([-66, .02, .26, -14, 76], [-24, .06, .44, 4, 14], [-20, .06, .45, 3, 10], [-.6, .35], [.1, -.26], pike, { there: .8, lo: -.3 }),              // the head of it thrust at them
  B([-14, .42, .2, 0, 116], [-24, .08, .45, 5, 8], [-20, .04, .46, 4, 4], [-.2, .1], [.3, -.44], ['tall', 'lungeL'], { there: .78, lo: -.3, hop: .06 })];
const flame = [
  B([-92, -.12, .36, -152, 26], [-4, .06, .47, 4, 12], [46, .1, .43, 62, 14], [-.95, .7], [-.05, -.22], cutR, { there: .64 }),                  // slung off the coals
  B([-10, .44, .18, -10, 146], [0, .1, .46, 0, 14], [0, -.14, .46, 0, -12], [-.3, .2], [.34, -.5], ['tall', 'lungeR'], { there: .7, lo: -.1, hop: .08 })];

/** By weapon type: the blows of its combo in order, the charged one last. */
export const BLOWS = {
  Fists: fists, 'Fist Weapons': fists, Claws: claws, Dagger: knife, 'Straight Sword': sword, Greatsword: long, 'Ultra Greatsword': zwei, 'Curved Sword': sabre, Katana: katana, 'Curved Greatsword': falx, 'Thrusting Sword': rapier,
  Axe: axe, Greataxe: dane, Hammer: mace, 'Great Hammer': maul, Pickaxe: pick, Spear: spear, Halberd: halberd, Scythe: scythe, Whip: whip, Twinblade: twin, 'Sorcery Staff': staff, 'Pyromancy Flame': flame,
};
/** The blow of weapon type t that the game calls `code` (0..3 along the combo, 10 or 11 charged); null for bows, which are drawn. */
export const blowOf = (t, code, work) => { const l = work ? axe : BLOWS[t] || (/bow$/i.test(t) ? null : fists); return !l ? null : work ? l[0] : code >= 10 ? l[l.length - 1] : l[(code | 0) % (l.length - 1)]; };

// Spells, by id. The game deals them at once, so the hands are where they are going within `ms`, then ring out. No weapon is swung: `at` still
// says where the right hand holds it.
const S = (left, at, tw, lean, feet, ms, more) => ({ ...B(...at, tw, lean, feet, { left, there: .7, ...more }), ms });
const LOW = [[-60, -.42, .4, -40, -20], [-70, -.42, .42, -50, -24], [-76, -.42, .42, -56, -26]];
export const CASTS = {
  bolt: S([[96, .3, .32], [6, .1, .48], [-6, -.06, .47]], LOW, [.8, -.65], [.16, -.36], ['ready', 'jabL'], 95),                                        // hurled from the shoulder
  throw: S([[104, .4, .3], [10, .22, .46], [-22, -.3, .44]], LOW, [.75, -.7], [.18, -.42], ['ready', 'jabL'], 100),                                   // a bottle, from behind the ear
  heal: S([[20, -.34, .3], [-4, -.12, .19], [48, .16, .42]], [[-24, -.34, .32, 20, 60], [-14, -.16, .22, 20, 80], [-50, .1, .42, -20, 82]], [0, 0], [-.3, .18], ['ready', 'tall'], 150, { there: .4, neck: [-.4, .4] }),       // gathered to the heart, then opened
  root: S([[24, .4, .36], [8, .02, .47], [18, -.56, .38]], LOW, [-.3, .35], [.16, -.78], ['tall', 'squat'], 130, { there: .45 }),                    // seized, and dragged into the ground
  mez: S([[62, -.1, .42], [2, .22, .47], [-30, .12, .42]], LOW, [.35, -.3], [-.05, -.08], ['ready', 'ready'], 170, { there: .55, neck: [-.1, .12] }),       // a slow hand across the eyes
  paper: S([[4, -.3, .24], [40, .3, .42], [76, .46, .4]], [[-4, -.3, .26, 30, 40], [-40, .3, .42, -30, 70], [-76, .44, .4, -60, 60]], [0, 0], [-.4, .24], ['ready', 'tall'], 110, { hop: .06 }),        // thrown in the air, all of it
  sow: S([[-14, -.12, .22], [70, -.2, .42], [128, -.4, .47]], [[14, -.14, .24, 60, 30], [-70, -.2, .42, -110, -10], [-126, -.4, .47, -160, -14]], [0, 0], [-.55, -.2], ['squat', 'jabR'], 110, { neck: [-.2, .2] }),      // coiled, and let go
  gate: S([[34, -.3, .34], [30, .3, .38], [10, .52, .2]], [[-34, -.3, .36, -20, 30], [-30, .3, .38, -10, 80], [-10, .52, .2, 0, 92]], [0, 0], [-.25, .2], ['squat', 'tall'], 150, { hop: .12, neck: [-.3, .5] }),      // both arms up, and off the ground
};
