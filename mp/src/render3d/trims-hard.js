// render3d/trims-hard.js — the small rigid pieces that make iron, obsidian, diamond, space-age and leather armour look like it.
// TRIMS[slug][slot]() -> [{ bone, geo, col, glow? }]: geometry in the bone's own space (front is -z), colours baked in when col is white.
import * as THREE from '../../../vendor/three.module.min.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), WHITE = '#ffffff';
/** Cut-stone look: every triangle keeps its own normal. */
const facet = g => { g = g.index ? g.toNonIndexed() : g; g.computeVertexNormals(); g.userData.cut = true; return g; };
/** Loose triangles, without the empty ones that round shapes have at their poles. */
function solid(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position.array, keep = [], t = new THREE.Triangle(), out = new THREE.BufferGeometry();
  for (let i = 0; i < p.length; i += 9) { t.a.fromArray(p, i); t.b.fromArray(p, i + 3); t.c.fromArray(p, i + 6); if (t.getArea() > 1e-9) keep.push(i); }
  for (const k of ['position', 'normal']) out.setAttribute(k, new THREE.BufferAttribute(new Float32Array(keep.flatMap(i => [...g.attributes[k].array.subarray(i, i + 9)])), 3));
  return out;
}
/** One part: moved to `at`, its own +y turned toward `dir` after a spin about it. Cut stone gets a different shade on each face, for sparkle. */
function put(geo, col, at, dir = [0, 1, 0], spin = 0) {
  const cut = geo.userData.cut, c = new THREE.Color(col), q = new THREE.Quaternion().setFromUnitVectors(UP, V(...dir).normalize()), g = solid(geo);
  g.applyMatrix4(new THREE.Matrix4().compose(V(...at), q.multiply(new THREE.Quaternion().setFromAxisAngle(UP, spin)), V(1, 1, 1)));
  g.setAttribute('color', new THREE.BufferAttribute(Float32Array.from(g.attributes.position.array, (_, i) => Math.min(1, [c.r, c.g, c.b][i % 3] * (cut ? [1, .62, 1.3, .8, 1.1][(i / 9 | 0) % 5] : 1))), 3));
  return g;
}
/** Parts of one bone as one mesh. A glowing piece has a single colour. */
function piece(bone, parts, glow) {
  const geo = new THREE.BufferGeometry();
  for (const k of glow ? ['position', 'normal'] : ['position', 'normal', 'color']) {
    const a = new Float32Array(parts.reduce((n, p) => n + p.attributes[k].array.length, 0)); let o = 0;
    for (const p of parts) { a.set(p.attributes[k].array, o); o += p.attributes[k].array.length; }
    geo.setAttribute(k, new THREE.BufferAttribute(a, 3));
  }
  return glow ? { bone, geo, col: glow, glow: 1 } : { bone, geo, col: WHITE };
}
/** The same piece for the left limb: x turned over, and the winding with it. */
function mirror({ bone, geo, ...rest }) {
  const g = geo.clone();
  for (const k in g.attributes) { const a = g.attributes[k].array, s = k === 'color' ? 1 : -1; for (let i = 0; i < a.length; i += 9) for (let j = 0; j < 3; j++) { const m = j ? 1 : s, t = a[i + 3 + j]; a[i + j] *= m; a[i + 3 + j] = a[i + 6 + j] * m; a[i + 6 + j] = t * m; } }
  return { bone: bone === 'hand' ? 'hL' : bone[0] + 'L', geo: g, ...rest };
}
const pair = p => [p, mirror(p)];                                                   // p is made for the right side, outward is +x

const rivet = (r = .009) => new THREE.SphereGeometry(r, 5, 2, 0, Math.PI * 2, 0, Math.PI / 2);
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
const dome = (r, x, y, z) => new THREE.SphereGeometry(r, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(x, y, z);
const hoop = (r, t, seg = 9) => new THREE.TorusGeometry(r, t, 4, seg).rotateX(Math.PI / 2);
const lathe = (pts, seg = 12) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), seg);
/** Volcanic glass: a thin, crooked splinter. */
function splinter(len, w) { const g = new THREE.ConeGeometry(w, len, 4, 2).scale(1, 1, .5).translate(0, len / 2 - .01, 0), p = g.attributes.position; for (let i = 0; i < p.count; i++) if (Math.abs(p.getY(i) - len / 2 + .01) < .001) p.setX(i, p.getX(i) + w * .35); return facet(g); }
/** A six-sided crystal with a short point. */
const crystal = (len, w) => facet(lathe([[w * .7, -.012], [w, len * .62], [0, len]], 6));
/** A buckle: square ring and tongue, lying flat, its own +y facing out. */
const buckle = (s, col, at, dir, spin) => [put(new THREE.TorusGeometry(s, s * .22, 4, 4).rotateZ(Math.PI / 4).rotateX(Math.PI / 2), col, at, dir, spin), put(box(s * 1.5, s * .3, s * .25), col, at, dir, spin)];

/** Points round a limb at height y, for band() and rivets. Angles in degrees from the front toward +x. */
const round = (rx, rz, y, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180, s = Math.sin(a), c = -Math.cos(a); return { p: [rx * s, y, rz * c], n: [s, 0, c] }; });
/** A strap laid along points { p, n: outward }: w wide, t thick. w may be one width per point. */
function band(pts, w, t, col) {
  const pos = [], at = pts.map(({ p, n }, i) => {
    const N = V(...n).normalize(), run = V(...pts[Math.min(i + 1, pts.length - 1)].p).sub(V(...pts[Math.max(i - 1, 0)].p)), side = run.cross(N).normalize().multiplyScalar((w[i] ?? w) / 2), c = V(...p), top = c.clone().addScaledVector(N, t), low = c.addScaledVector(N, -.012);
    return [low.clone().add(side), top.clone().add(side), top.clone().sub(side), low.clone().sub(side)];
  });
  const quad = (a, b, c, d) => { for (const v of [a, b, c, a, c, d]) pos.push(v.x, v.y, v.z); };
  for (let i = 1; i < at.length; i++) for (let j = 0; j < 3; j++) quad(at[i - 1][j], at[i][j], at[i][j + 1], at[i - 1][j + 1]);
  const a = at[0], b = at[at.length - 1]; quad(a[0], a[1], a[2], a[3]); quad(b[3], b[2], b[1], b[0]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.computeVertexNormals();
  return put(g, col, [0, 0, 0]);
}
const studs = (pts, col, r, lift = 0) => pts.map(({ p, n }) => put(rivet(r), col, p.map((v, i) => v + n[i] * lift), n));

// ---- iron ----
const STEEL = '#8b9299', STUD = '#dfe5ea';
const iron = {
  head: () => [piece('neck', [
    band(round(.101, .117, .19, 0, 360, 18), .03, .006, STEEL), ...studs(round(.101, .117, .19, 18, 342, 9), STUD, .009, .005),
    put(box(.026, .15, .02), STEEL, [0, .115, -.137]), put(box(.046, .02, .022), STEEL, [0, .043, -.137]), ...studs([.075, .165].map(y => ({ p: [0, y, -.146], n: [0, 0, -1] })), STUD, .008)])],
  body: () => {
    const rim = [-75, -45, -15, 15, 45, 75].map(a => a * Math.PI / 180);
    return [piece('chest', [put(new THREE.LatheGeometry([[.168, -.034], [.176, -.02], [.126, .03], [.12, .054], [.105, .05]].map(p => new THREE.Vector2(...p)), 12, Math.PI * .5, Math.PI).scale(.95, 1, .9), STEEL, [0, .305, 0]),
      ...rim.map(a => put(rivet(.011), STUD, [Math.sin(a) * .148, .305, -Math.cos(a) * .142], [Math.sin(a), .8, -Math.cos(a)])),
      ...[-.12, -.08, -.04, 0, .04, .08, .12].map(x => put(rivet(.009), STUD, [x, .06, -.137 + x * x * 3], [x * 5, 0, -1]))]),
    ...pair(piece('aR', [band(round(.122, .112, -.05, 25, 155, 9), .026, .006, STEEL), ...studs(round(.122, .112, -.05, 35, 145, 4), STUD, .01, .005), put(rivet(.022), STUD, [.05, .085, 0], [.4, 1, 0])]))];
  },
  arms: () => [...pair(piece('hand', [-.036, -.012, .012, .036].map(z => put(new THREE.ConeGeometry(.012, .03, 6), STUD, [.05, -.068, z], [1, -.3, 0])))),
    ...pair(piece('fR', [band(round(.052, .056, -.12, 0, 180, 8), .028, .006, STEEL), ...studs(round(.052, .056, -.12, 20, 160, 4), STUD, .008, .005)]))],
  legs: () => pair(piece('kR', [put(dome(.056, 1, .55, 1.15), STEEL, [0, 0, -.058], [0, 0, -1]), put(new THREE.ConeGeometry(.018, .07, 8), STUD, [0, .004, -.112], [0, .25, -1]),
    put(dome(.04, 1, .4, 1), STEEL, [.055, 0, 0], [1, 0, 0]), put(rivet(.012), STUD, [.07, 0, 0], [1, 0, 0]), band(round(.063, .07, -.07, -95, 95, 8), .022, .006, STEEL), ...studs(round(.063, .07, -.07, -70, 70, 4), STUD, .008, .005)])),
};

// ---- obsidian ----
const GLASS = ['#2b1b4a', '#3d2a68', '#1d1236'], LAVA = '#ff5a1a';
/** Lightning-shaped crack through [x, y, z] points. */
const crack = (pts, n, w) => band(pts.map(p => ({ p, n })), pts.map((_, i) => w * (i && i < pts.length - 1 ? 1 : .2)), .004, LAVA);
const obsidian = {
  head: () => [piece('neck', [22, 52, 82, 112, 142, 218, 248, 278, 308, 338].map((d, i) => { const a = d * Math.PI / 180, s = Math.sin(a), c = -Math.cos(a), t = [.4, .3, .45, .3, .4][i % 5]; return put(splinter([.17, .11, .19, .12, .16, .13, .18, .1, .16, .13][i], .03), GLASS[i % 3], [s * .088, .17, c * .1], [s * t, 1, c * t], a); }))],
  body: () => {
    const lava = pair(piece('aR', [crack([[.02, .088, -.03], [.06, .083, -.012], [.075, .073, .012], [.108, .04, .004], [.116, .005, .025], [.13, -.03, .01]], [.8, .6, 0], .014), crack([[.075, .073, .012], [.085, .058, .045], [.072, .05, .07]], [.6, .6, .5], .01)], LAVA));
    return [piece('chest', [crack([[-.10, .30, -.118], [-.055, .262, -.165], [-.07, .215, -.166], [-.012, .175, -.168], [-.03, .125, -.162], [.035, .08, -.148], [.03, .03, -.135]], [0, 0, -1], .016), crack([[-.012, .175, -.168], [.05, .2, -.162], [.09, .18, -.15], [.13, .2, -.142]], [.2, 0, -1], .011), crack([[-.03, .125, -.162], [-.08, .1, -.145], [-.11, .06, -.112]], [-.3, 0, -1], .01)], LAVA),
      ...pair(piece('aR', [[.16, .034, [.085, .05, -.05], [.8, 1, -.5]], [.2, .038, [.06, .07, .0], [.55, 1, .05]], [.15, .034, [.085, .05, .05], [.8, 1, .5]], [.11, .028, [.11, .0, -.03], [1, .25, -.25]], [.12, .028, [.11, -.01, .03], [1, .3, .3]], [.1, .026, [.02, .07, .05], [.1, 1, .5]]].map(([l, w, at, dir], i) => put(splinter(l, w), GLASS[i % 3], at, dir, i)))), ...lava];
  },
  arms: () => pair(piece('fR', [[.1, -.05], [.09, -.1], [.075, -.145]].map(([l, y], i) => put(splinter(l, .024), GLASS[i], [.036, y - .02, 0], [.7, 1, 0], 0)))),
  legs: () => pair(piece('kR', [[.13, .032, [0, -.03, -.065], [0, 1, -.55]], [.09, .026, [.035, -.03, -.055], [.5, 1, -.5]], [.08, .024, [-.032, -.035, -.055], [-.35, 1, -.5]], [.09, .024, [.055, -.05, 0], [.6, 1, 0]], [.08, .022, [0, -.12, -.07], [0, 1, -.5]]].map(([l, w, at, dir], i) => put(splinter(l, w), GLASS[i % 3], at, dir, i % 2 ? .5 : 0)))),
};

// ---- diamond ----
const ICE = ['#5decf5', '#c9fbff', '#2fb4e6'];
/** A brilliant-cut stone, table facing +y. */
const gem = (r, sides = 6) => facet(lathe([[r * .75, -r * .2], [r, 0], [r * .8, r * .32], [r * .42, r * .5], [0, r * .5]], sides));
const cluster = list => list.map(([l, w, at, dir], i) => put(crystal(l, w), ICE[i % 3], at, dir, i * .4));
const diamond = {
  head: () => [piece('neck', [...cluster([-86, -56, -28, 0, 28, 56, 86].map((d, i) => { const a = d * Math.PI / 180, s = Math.sin(a); return [[.1, .12, .1, .13, .1, .12, .1][i], .021, [s * .075, .205 + Math.cos(a) * .06, -.05 + Math.abs(s) * .045], [s, .35 + Math.cos(a), -.25]]; })), put(gem(.026), ICE[1], [0, .2, -.122], [0, .2, -1])])],
  body: () => [piece('chest', [put(gem(.062, 8), ICE[0], [0, .215, -.158], [0, .1, -1]), put(hoop(.062, .009, 8), '#f2fdff', [0, .215, -.158], [0, .1, -1], Math.PI / 8),
    ...[-1, 1].flatMap(s => [put(gem(.024), ICE[1], [s * .1, .245, -.16], [s * .4, .1, -1]), put(gem(.018), ICE[2], [s * .148, .262, -.126], [s * .8, .2, -1])]), put(gem(.024), ICE[2], [0, .115, -.156], [0, 0, -1])]),
  ...pair(piece('aR', cluster([[.13, .032, [.05, .07, 0], [.45, 1, 0]], [.1, .027, [.075, .055, -.05], [.7, 1, -.6]], [.1, .027, [.075, .055, .05], [.7, 1, .6]], [.09, .025, [.1, .025, .012], [1, .5, .1]], [.065, .02, [.112, -.01, -.045], [1, .1, -.5]], [.065, .02, [.112, -.01, .05], [1, .1, .5]]])))],
  arms: () => [...pair(piece('hand', cluster([-.036, -.012, .012, .036].map((z, i) => [[.034, .042, .042, .034][i], .012, [.038, -.066, z], [1, -.45, z * 6]])))),
    ...pair(piece('fR', cluster([[.06, .017, [.04, -.09, 0], [.6, 1, 0]], [.05, .014, [.038, -.12, -.025], [.6, 1, -.3]], [.05, .014, [.038, -.12, .025], [.6, 1, .3]]])))],
  legs: () => pair(piece('kR', cluster([[.1, .03, [0, -.02, -.068], [0, 1, -.7]], [.075, .023, [.038, -.025, -.055], [.55, 1, -.6]], [.075, .023, [-.036, -.025, -.055], [-.4, 1, -.6]], [.065, .02, [0, -.06, -.066], [0, -.5, -1]], [.07, .02, [.058, -.01, 0], [1, .8, 0]]]))),
};

// ---- space-age ----
const GLOSS = '#eef4fa', GREY = '#7f8c9a', BLUE = '#38b8ff', PAD = [[.012, -.05, 0], [.3, 1, 0]];                 // wide enough for the shell's own left shoulder pad
const space = {
  head: () => [piece('neck', [
    put(new THREE.SphereGeometry(1, 9, 6).scale(.058, .1, .062), GLOSS, [0, .15, .178]), put(hoop(.052, .008).scale(1, 1, 1.08), GREY, [0, .185, .178]),   // the air tank hides the tip of the hood
    band(round(.124, .122, .158, -100, 100, 7), .022, .01, GLOSS), band(round(.124, .118, .092, -100, 100, 7), .016, .008, GLOSS),
    ...[-1, 1].flatMap(s => [put(lathe([[.04, -.012], [.04, .014], [.028, .024], [0, .024]], 7), GLOSS, [s * .12, .125, .012], [s, 0, 0]), put(hoop(.03, .006, 6), GREY, [s * .142, .125, .012], [s, 0, 0])]),
    put(new THREE.CylinderGeometry(.004, .007, .22, 5), GREY, [.14, .255, .03], [.12, 1, .12])]),
  piece('neck', [band(round(.121, .115, .125, -88, 88, 8), .05, .004, BLUE), put(new THREE.SphereGeometry(.014, 6, 4), BLUE, [.153, .365, .043]), put(dome(.022, 1, .5, 1), BLUE, [0, .145, .238], [0, 0, 1])], BLUE)],
  body: () => [piece('chest', [put(dome(1, .13, .05, .125), GLOSS, [0, .15, -.1], [0, 0, -1]), put(hoop(.05, .008), GREY, [0, .15, -.146], [0, 0, -1]), ...[-1, 0, 1].map(i => put(box(.018, .01, .01), GREY, [i * .028, .075, -.138]))]),   // the chest pack covers the loose strap of the shell
    piece('chest', [put(lathe([[.036, 0], [.034, .01], [.018, .016], [0, .016]], 8), BLUE, [0, .15, -.147], [0, 0, -1]), ...[-1, 1].map(s => band([[s * .058, .168, -.145], [s * .092, .2, -.13], [s * .1, .235, -.118]].map(p => ({ p, n: [s * .3, .2, -1] })), .01, .005, BLUE))], BLUE),
    ...pair(piece('aR', [put(dome(.138, 1, 1.04, .98), GLOSS, ...PAD), put(hoop(.137, .01).scale(1, 1, .98), GREY, ...PAD),
      put(band([-70, -35, 0, 35, 70].map(d => { const a = d * Math.PI / 180, c = Math.cos(a), k = Math.sin(a); return { p: [.03, c * .14, k * .134], n: [.2, c, k] }; }), .022, .006, BLUE), BLUE, ...PAD)]))],
  arms: () => pair(piece('fR', [put(lathe([[.036, -.105], [.057, -.1], [.056, -.085], [.074, .05], [.073, .085], [.045, .09]]), GLOSS, [-.008, -.11, 0]), put(hoop(.064, .006), GREY, [-.008, -.06, 0]),
    put(box(.018, .085, .066), GREY, [.054, -.12, 0], [.1, 1, 0]), put(box(.006, .066, .048), BLUE, [.064, -.12, 0], [.1, 1, 0])])),
  legs: () => pair(piece('kR', [put(lathe([[.066, -.325], [.062, -.27], [.082, -.2], [.093, -.1], [.09, -.04], [.055, -.03]], 8), GLOSS, [0, 0, .012]), put(dome(1, .078, .108, .14), GLOSS, [0, -.413, -.038]),
    put(hoop(.069, .012), BLUE, [0, -.275, .008]), put(hoop(.093, .009), BLUE, [0, -.075, .012])])),
};

// ---- leather ----
const HIDE = '#5e3c22', TAN = '#c9a070', GOLD = '#e8b93c', CORD = '#efdcae';
const leather = {
  head: () => {
    const strap = s => [70, 90, 110, 130, 150].map((d, i) => { const a = s * d * Math.PI / 180, r = [.112, .117, .122, .131, .145][i]; return { p: [Math.sin(a) * r, .13, -Math.cos(a) * r], n: [Math.sin(a), 0, -Math.cos(a)] }; });
    return [piece('neck', [band(strap(1), .026, .005, HIDE), band(strap(-1).reverse(), .026, .005, HIDE), ...studs([...strap(1), ...strap(-1)].filter((_, i) => i % 5 < 4), GOLD, .008, .004),
      band(round(.126, .117, -.004, -75, 75, 10), .026, .006, HIDE), ...buckle(.02, GOLD, [0, -.004, -.126], [0, 0, -1])])];
  },
  body: () => {
    const sash = [[-.15, .325, -.06], [-.11, .285, -.092], [-.07, .245, -.12], [-.025, .2, -.13], [.02, .155, -.125], [.06, .11, -.098], [.1, .065, -.086], [.135, .025, -.07]].map(p => ({ p, n: [p[0] * 2.5, 0, -1] }));
    const cap = [-75, -45, -15, 15, 45, 75].map(d => { const a = d * Math.PI / 180; return { p: [.02, Math.cos(a) * .072, Math.sin(a) * .07], n: [.15, Math.cos(a), Math.sin(a)] }; });
    return [piece('chest', [band(sash, .036, .007, HIDE), ...studs(sash.filter((_, i) => i !== 3), GOLD, .009, .006), ...buckle(.022, GOLD, [-.025, .2, -.14], [0, 0, -1], .8)]),
      piece('aR', [band(cap, .04, .006, HIDE), ...studs(cap, GOLD, .009, .005)]),
      piece('aL', studs(round(.112, .085, -.015, -40, -140, 4), GOLD, .011))];
  },
  arms: () => pair(piece('fR', [put(lathe([[.036, -.08], [.051, -.078], [.049, -.066], [.062, .066], [.061, .078], [.045, .08]]), HIDE, [-.008, -.11, 0]),
    ...[0, 1, 2].flatMap(i => [-1, 1].map(s => { const y = -.065 - i * .04, x = .054 - i * .0035; return band([[x - .005, y, s * .02], [x + .002, y - .018, 0], [x - .007, y - .036, -s * .02]].map(p => ({ p, n: [1, 0, 0] })), .007, .004, CORD); }))])),
  legs: () => pair(piece('kR', [put(dome(.052, 1, .5, 1.15), TAN, [0, .002, -.05], [0, 0, -1]), ...[0, 1, 2, 3, 4, 5].map(i => { const a = i * Math.PI / 3; return put(rivet(.007), GOLD, [Math.sin(a) * .042, .002 + Math.cos(a) * .046, -.066], [Math.sin(a), Math.cos(a), -1]); }),
    band(round(.068, .072, -.115, -110, 110, 10), .024, .006, HIDE), ...buckle(.017, GOLD, [.066, -.115, -.028], [1, 0, -.35])])),
};

export const TRIMS = { iron, obsidian, diamond, 'space-age': space, leather };
