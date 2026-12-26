// render3d/trims-odd.js — what the odd armours wear on top of their shell: dogs, bones, bedsheets and office supplies.
// TRIMS[material][slot]() -> [{ bone, geo, col, glow?, wag?, at?, ax? }]. geo is in the bone's space (relative to `at` when it wags) and
// carries its own vertex colours, so a whole piece is one draw call; wag is a swing in radians about axis `ax` (default y).
import * as THREE from '../../../vendor/three.module.min.js';

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), C = new THREE.Color();
const v = (x, y, z) => new THREE.Vector3(x, y, z);
/** Move, turn and scale a primitive, and paint it. */
function put(g, col, p, s = [1, 1, 1], r = [0, 0, 0]) {
  if (typeof s === 'number') s = [s, s, s];
  g.applyMatrix4(M.compose(v(...p), Q.setFromEuler(E.set(...r)), v(...s)));
  C.set(col); g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, () => [C.r, C.g, C.b]).flat(), 3));
  return g;
}
const ball = (col, p, s, r, w = 8, h = 6) => put(new THREE.SphereGeometry(1, w, h), col, p, s, r);
const fang = (p, r, h, up) => put(new THREE.ConeGeometry(r, h, 5, 1, true), '#fffdf0', p, 1, [up ? 0 : Math.PI, 0, 0]);
const slab = (col, p, s, r) => put(new THREE.BoxGeometry(1, 1, 1), col, p, s, r);
const hoop = (col, p, R, thick, s, r, n = 9, m = 4) => put(new THREE.TorusGeometry(R, thick, m, n), col, p, s, r);
/** A tube through points whose thickness follows `rad(0..1)`: horns, ribs, tails, wisps. */
function limb(col, pts, rad, n = 6, m = 5) {
  const c = new THREE.CatmullRomCurve3(pts.map(p => v(...p))), g = new THREE.TubeGeometry(c, n, 1, m), a = g.attributes.position, q = v(0, 0, 0), o = v(0, 0, 0);
  for (let i = 0; i < a.count; i++) { const t = Math.floor(i / (m + 1)) / n; c.getPointAt(t, o); q.fromBufferAttribute(a, i).sub(o).multiplyScalar(rad(t)).add(o); a.setXYZ(i, q.x, q.y, q.z); }
  g.computeVertexNormals();
  return put(g, col, [0, 0, 0]);
}
/** Cloth hanging as a bent sheet: at(u, w) with u around and w down, both 0..1. */
function sheet(col, at, n, m) {
  const g = new THREE.PlaneGeometry(1, 1, n, m), a = g.attributes.position;
  for (let i = 0; i < a.count; i++) a.setXYZ(i, ...at(a.getX(i) + .5, .5 - a.getY(i)));
  g.computeVertexNormals();
  return put(g, col, [0, 0, 0]);
}
/** Many painted primitives as one geometry. */
function join(...gs) {
  const out = new THREE.BufferGeometry(), idx = []; let base = 0;
  for (const g of gs) { for (const i of g.index.array) idx.push(i + base); base += g.attributes.position.count; }
  for (const n of ['position', 'normal', 'color']) out.setAttribute(n, new THREE.Float32BufferAttribute(gs.flatMap(g => Array.from(g.attributes[n].array)), 3));
  out.setIndex(idx);
  return out;
}
const piece = (bone, gs, more) => ({ bone, geo: join(...gs), col: '#ffffff', ...more });
const both = f => [f(-1), f(1)];                                                       // left (-x) and right
const taper = (r, end = .1) => t => r * (1 - t * (1 - end));

// ---- dog ----------------------------------------------------------------------------------------------------------------
const FUR = '#cc9966', EAR = '#7a4a2a', CREAM = '#f0dcb8', NOSE = '#1c1216', TONGUE = '#e8607a', EYE = '#fff8ea';
/** A small dog's head looking along -z, about 1 unit in radius, then placed. */
function pup(p, s, r, fur, ear) {
  const g = [ball(fur, [0, 0, 0], [1, .95, 1], [0, 0, 0], 7, 6), ball(CREAM, [0, -.28, -.95], [.56, .44, .75], [0, 0, 0], 7, 5), ball(NOSE, [0, -.04, -1.62], [.25, .2, .2], [0, 0, 0], 4, 3),
    ...both(d => ball(ear, [d * 1.02, -.12, .1], [.24, .85, .5], [0, 0, d * .3], 6, 4)), ...both(d => ball(NOSE, [d * .4, .3, -.88], [.17, .22, .14], [0, 0, 0], 4, 3))];
  M.compose(v(...p), Q.setFromEuler(E.set(...r, 'YXZ')), v(s, s, s)); const m = M.clone(); E.order = 'XYZ';
  return g.map(x => x.applyMatrix4(m));
}
const dog = {
  head: () => [
    piece('neck', [ball(FUR, [0, .185, .06], [.14, .125, .175], [.12, 0, 0], 10, 7), ball(CREAM, [0, .225, -.13], [.066, .046, .1], [.12, 0, 0], 8, 5), ball(NOSE, [0, .255, -.222], [.03, .024, .022], [0, 0, 0], 6, 4),
      ...both(d => ball(EYE, [d * .052, .278, -.055], [.03, .034, .025], [0, 0, 0], 6, 4)), ...both(d => ball(NOSE, [d * .05, .283, -.077], [.015, .018, .012], [0, 0, 0], 4, 3)), ball('#a9743f', [.018, .152, .186], [.092, .085, .07], [0, 0, .5], 8, 5)]),
    ...both(d => piece('neck', [ball(EAR, [d * .035, -.095, 0], [.026, .115, .068], [0, 0, d * .22], 7, 6)], { at: [d * .125, .25, .045], ax: 'z', wag: .14 * d })),
    piece('neck', [ball(TONGUE, [0, -.045, 0], [.022, .055, .01], [0, 0, 0], 6, 5)], { at: [.045, .2, -.185], ax: 'z', wag: .3 })],
  body: () => [piece('chest', [...pup([-.262, .418, 0], .074, [0, 1.05, 0], FUR, EAR), ...pup([.25, .4, 0], .074, [0, -1.05, 0], CREAM, FUR),
    hoop('#c8322e', [0, .345, .002], .13, .02, [1.06, 1, 1], [Math.PI / 2 + .1, 0, 0], 10, 3), ball('#e8b840', [0, .288, -.137], [.028, .034, .01], [.1, 0, 0], 6, 4)])],
  arms: () => both(d => piece(d < 0 ? 'hL' : 'hand', pup([0, -.045, 0], .064, [-Math.PI / 2, 0, 0], d < 0 ? CREAM : FUR, EAR))),
  legs: () => both(d => [
    piece(d < 0 ? 'kL' : 'kR', [ball(CREAM, [0, -.375, -.085], [.062, .036, .07], [0, 0, 0], 7, 4), ...[-1, 0, 1].flatMap(i => [ball(CREAM, [i * .036, -.383, -.14 + Math.abs(i) * .012], [.022, .025, .03], [0, 0, 0], 5, 4), ball(NOSE, [i * .036, -.392, -.17 + Math.abs(i) * .012], [.009, .009, .013], [0, 0, 0], 3, 2)]),
      hoop(FUR, [0, -.05, .006], .068, .022, 1, [Math.PI / 2, 0, 0], 8, 3)]),
    piece(d < 0 ? 'kL' : 'kR', [limb(FUR, [[0, 0, 0], [d * .05, -.02, .03], [d * .13, .03, .04], [d * .17, .13, .02]], t => .018 + .024 * Math.sin(Math.min(1, t * 1.25) * Math.PI * .62), 6, 5), ball(CREAM, [d * .172, .15, .015], [.036, .052, .036], [0, 0, -d * .2], 6, 4)], { at: [d * .03, -.1, .06], wag: .5 })]).flat(),
};

// ---- bone ---------------------------------------------------------------------------------------------------------------
const CHALK = '#eeeedd', AGED = '#cfc6a4', DARK = '#2a2018';
const skull = (p, s, tilt = 0) => { M.compose(v(...p), Q.setFromEuler(E.set(tilt, 0, 0)), v(s, s, s)); const m = M.clone();
  return [ball(CHALK, [0, .1, .1], [.95, .95, .95]), ball(CHALK, [0, -.62, -.25], [.58, .48, .55], [0, 0, 0], 7, 4), ...both(d => ball(DARK, [d * .38, .05, -.72], [.27, .3, .2], [0, 0, 0], 6, 4)), ball(DARK, [0, -.35, -.78], [.11, .16, .1], [0, 0, 0], 4, 3),
    ...[-1, 0, 1].map(i => slab(AGED, [i * .3, -.95, -.62], [.2, .3, .16]))].map(g => g.applyMatrix4(m)); };
const bone = {
  head: () => [piece('neck', [ball(CHALK, [0, .185, .06], [.134, .118, .172], [.12, 0, 0], 10, 7), ball(AGED, [0, .132, .2], [.042, .062, .047], [0, 0, 0], 6, 4), ball(AGED, [0, .04, .125], [.034, .03, .034], [0, 0, 0], 5, 3), ...both(d => ball(DARK, [d * .053, .243, -.068], [.036, .03, .026], [.5, 0, d * .35], 6, 4)), ball(DARK, [0, .205, -.112], [.012, .018, .012], [0, 0, 0], 4, 3),
    ...[-2.5, -1.5, -.5, .5, 1.5, 2.5].map(i => fang([i * .027, .162, -.112 + i * i * .0045], .0145, .046)),
    limb(AGED, [[-.115, .1, -.02], [-.095, .01, -.09], [0, -.005, -.135], [.095, .01, -.09], [.115, .1, -.02]], () => .019, 8, 5), ...[-1.5, -.5, .5, 1.5].map(i => fang([i * .03, .028, -.13 + i * i * .007], .013, .036, 1)),
    ...both(d => limb(AGED, [[d * .1, .22, .03], [d * .19, .25, .04], [d * .235, .3, .01], [d * .215, .352, -.05]], taper(.036, .05), 6, 6))])],
  body: () => [piece('chest', [...[0, 1, 2, 3].flatMap(i => both(d => { const w = .155 - i * .012, y = .27 - i * .058; return limb(CHALK, [[d * .012, y, -.14], [d * w * .62, y + .016, -.15], [d * w * 1.12, y - .004, -.085], [d * w * 1.16, y - .02, 0]], t => .0135 * (1.15 - .5 * t), 5, 4); })),
    limb(CHALK, [[0, .31, -.115], [0, .2, -.15], [0, .07, -.13]], t => .018 - .006 * t, 3, 5),
    ...both(d => ball(CHALK, [d * .262, .325, 0], [.074, .052, .08], [0, 0, -d * .35], 8, 5)), ...both(d => limb(AGED, [[d * .275, .36, 0], [d * .32, .415, .01], [d * .325, .47, .03]], taper(.027, .05), 3, 5))])],
  arms: () => both(d => piece(d < 0 ? 'fL' : 'fR', [-1, 0, 1].flatMap(i => { const a = i * .62, x = Math.cos(a) * d, z = Math.sin(a); return [limb(i ? AGED : CHALK, [[x * .062, -.01, z * .062], [x * .06, -.1, z * .06], [x * .05, -.2, z * .05]], t => .011 + .009 * Math.abs(2 * t - 1) ** 2, 4, 5), ball(CHALK, [x * .064, -.005, z * .064], .02, [0, 0, 0], 5, 4), ball(CHALK, [x * .051, -.205, z * .051], .018, [0, 0, 0], 5, 4)]; }))),
  legs: () => both(d => piece(d < 0 ? 'kL' : 'kR', [...skull([0, -.02, -.075], .062, .1), limb(AGED, [[0, -.11, -.062], [0, -.22, -.049], [0, -.31, -.036]], t => .012 + .009 * Math.abs(2 * t - 1) ** 2, 4, 5)])),
};

// ---- ghost --------------------------------------------------------------------------------------------------------------
const PALE = '#ccddff', VOID = '#1a1023', MIST = '#eef4ff';
/** A hem that ends in points. */
const ragged = (u, n) => (Math.abs((u * n) % 1 - .5) * 2);
const ghost = {
  head: () => [
    piece('neck', [sheet(PALE, (u, w) => { const a = u * Math.PI * 2, f = .28 + .1 * Math.cos(a) ** 2, t = w * Math.PI * .62, r = Math.sin(Math.min(t, 1.6)) + (w > .8 ? (w - .8) * .5 : 0); return [Math.sin(a) * .142 * r, .185 + .125 * Math.cos(t) - (w > .95 ? .055 * ragged(u, 7) : 0), .035 + Math.cos(a) * .16 * r]; }, 21, 7), ...both(d => ball(VOID, [d * .05, .175, -.113], [.027, .042, .02], [0, 0, d * .12], 8, 6)), ball(VOID, [0, .098, -.115], [.022, .03, .015], [0, 0, 0], 7, 5)]),
    piece('neck', [limb(MIST, [[0, .04, -.06], [0, .01, .03], [0, -.07, .07], [0, -.12, .12], [0, -.1, .19]], t => .075 * Math.cos(t * 1.5) ** .8, 7, 6)], { at: [0, .2, .17], wag: .4 })],
  body: () => [piece('chest', [sheet(PALE, (u, w) => { const a = (u - .5) * Math.PI * 1.25; return [Math.sin(a) * (.13 + .235 * Math.sqrt(w)), .372 - .1 * w * w - (w > .9 ? .025 + .09 * ragged(u, 8) : 0), .02 - Math.cos(a) * (.1 + .075 * w)]; }, 24, 5)]),
    piece('hips', [sheet(PALE, (u, w) => { const a = (u - .5) * Math.PI * 1.1; return [Math.sin(a) * (.165 + .075 * w), .0 - .2 * w - (w > .9 ? .11 * ragged(u, 6) : 0), .01 - Math.cos(a) * (.135 + .1 * w)]; }, 18, 4)])],
  arms: () => both(d => piece(d < 0 ? 'fL' : 'fR', [sheet(PALE, (u, w) => { const a = u * Math.PI * 2, r = .064 + .03 * w; return [d * .004 + Math.sin(a) * r, -.03 - .1 * w - (w > .9 ? .08 * ragged(u, 5) : 0), Math.cos(a) * r]; }, 15, 3), limb(MIST, [[0, 0, 0], [d * .03, -.05, .03], [d * .01, -.12, .07], [d * .05, -.19, .08]].map(q => [q[0] + d * .05, q[1] - .02, q[2] + .02]), taper(.034, .03), 6, 5)])),
  legs: () => both(d => piece(d < 0 ? 'kL' : 'kR', [sheet(PALE, (u, w) => { const a = u * Math.PI * 2, r = .076 + .03 * w; return [Math.sin(a) * r, .0 - .13 * w - (w > .9 ? .1 * ragged(u, 6) : 0), .006 + Math.cos(a) * r]; }, 18, 3), limb(MIST, [[d * .05, -.04, .05], [d * .09, -.1, .08], [d * .06, -.17, .12], [d * .1, -.24, .12]], taper(.036, .03), 6, 5)])),
};

// ---- bureaucrat ---------------------------------------------------------------------------------------------------------
const FELT = '#4a4a5e', SUIT = '#6c6c86', TAPE = '#d8242c', PAPER = '#f6f2e4', INK = '#20202c', BRASS = '#d8b048';
const TROUSER = w => (w === .5 ? .077 : .086);                                                   // pinstriped legs, wide enough to hide the boot
const papers = d => [0, 1, 2, 3].map(i => slab(i === 2 ? '#e8d48a' : PAPER, [d * .262 + [.004, -.006, .005, -.003][i], .352 + i * .021, [.004, -.006, 0, .006][i]], [.13, .018, .17], [0, d * [.1, -.14, .06, .22][i], 0]));
const bureaucrat = {
  head: () => [piece('neck', [ball(FELT, [0, .22, .03], [.134, .135, .15], [0, 0, 0], 14, 8), put(new THREE.CylinderGeometry(1, 1, 1, 18), FELT, [0, .185, .03], [.182, .012, .2]), hoop(FELT, [0, .194, .03], 1, .075, [.182, .2, .2], [Math.PI / 2, 0, 0], 18), hoop(TAPE, [0, .22, .03], 1, .13, [.133, .148, .13], [Math.PI / 2, 0, 0], 14), slab(PAPER, [.127, .26, .0], [.006, .075, .06], [0, .15, .35]), slab(PAPER, [.012, .135, .176], [.1, .11, .006], [.1, 0, .2]), slab('#f2d95c', [-.004, .135, .188], [.085, .09, .006], [.1, 0, -.12]), ...[0, 1, 2].map(i => slab(i ? INK : TAPE, [-.004 - i * .002, .16 - i * .022, .194 - i * .002], [.055, .008, .004], [.1, 0, -.12]))])],
  body: () => [piece('chest', [...both(d => slab(INK, [d * .06, .24, -.142], [.055, .19, .012], [.1, d * .35, d * .3])), slab(PAPER, [0, .27, -.13], [.075, .1, .014], [.12, 0, 0]), ball(TAPE, [0, .3, -.135], [.022, .02, .016], [0, 0, 0], 6, 5), ball(TAPE, [0, .17, -.152], [.033, .115, .012], [0, 0, 0], 8, 7),
    slab(SUIT, [-.115, .2, -.142], [.07, .06, .012], [0, -.35, 0]), ...[TAPE, '#2c50c8', INK].map((c, i) => limb(c, [[-.135 + i * .02, .2, -.142 - i * .006], [-.135 + i * .02, .225, -.143 - i * .006], [-.135 + i * .02, .255, -.144 - i * .006]], () => .0065, 2, 5)),
    ...both(papers).flat(), ...both(d => slab(TAPE, [d * .262, .384, 0], [.022, .09, .178])), ...both(d => slab(TAPE, [d * .262, .384, 0], [.142, .09, .02]))])],
  arms: () => [piece('fL', [hoop(PAPER, [0, -.185, 0], .052, .02, 1, [Math.PI / 2, 0, 0], 9), hoop(SUIT, [0, -.15, 0], .056, .022, 1, [Math.PI / 2, 0, 0], 9), ball(BRASS, [-.07, -.185, 0], .012, [0, 0, 0], 6, 4), slab(PAPER, [-.074, -.08, 0], [.01, .1, .075], [0, 0, .08]), ...[0, 1, 2].map(i => slab(INK, [-.08, -.055 - i * .022, 0], [.004, .006, .052], [0, 0, .08]))]),
    piece('fR', [hoop(PAPER, [0, -.185, 0], .052, .02, 1, [Math.PI / 2, 0, 0], 9), hoop(SUIT, [0, -.15, 0], .056, .022, 1, [Math.PI / 2, 0, 0], 9), ball(BRASS, [.07, -.185, 0], .012, [0, 0, 0], 6, 4),
      put(new THREE.CylinderGeometry(.03, .034, .022, 10), TAPE, [.08, -.12, 0]), put(new THREE.CylinderGeometry(.011, .016, .05, 8), '#8a5a30', [.08, -.088, 0]), ball('#8a5a30', [.08, -.052, 0], [.02, .02, .02], [0, 0, 0], 8, 6)])],
  legs: () => both(d => piece(d < 0 ? 'kL' : 'kR', [sheet(SUIT, (u, w) => { const a = u * Math.PI * 2, k = Math.max(0, -Math.cos(a)) ** 8 * .012; return [Math.sin(a) * TROUSER(w), -.01 - .32 * w, .014 + Math.cos(a) * (TROUSER(w) + .004) - k]; }, 14, 2),
    ...[-.9, -.45, .45, .9, 2.2, -2.2].map(a => limb(PAPER, [0, .5, 1].map(w => [Math.sin(a) * (TROUSER(w) + .001), -.012 - .315 * w, .014 - Math.cos(a) * (TROUSER(w) + .005)]), () => .0035, 2, 3)),
    ball(INK, [0, -.383, -.085], [.058, .034, .075], [0, 0, 0], 9, 6),
    ...(d > 0 ? [slab(PAPER, [.09, -.12, 0], [.008, .1, .07]), slab('#6a8ac8', [.095, -.105, -.012], [.004, .042, .032]), slab(TAPE, [.095, -.155, 0], [.004, .012, .056]), slab(BRASS, [.089, -.062, 0], [.014, .03, .018])] : [])])),
};

export const TRIMS = { dog, bone, ghost, bureaucrat };
