// render3d/boss3d.js — low-poly bosses for the PSX look: every dungeon's own, the six rulers of the overworld and the named rares.
// One kit of parts (bodies, heads, hats, things to hold) and one line per boss (BOSSES). They face +z, feet at 0, about 1.6 tall.
// Limbs turn in the vertex shader: each corner carries the joint it hangs from (JOINT). view3d.js poses the whole body as it does the cards.
import * as THREE from '../../../vendor/three.module.min.js';
import { hashc } from './mats.js';

const TAU = Math.PI * 2, V = (x, y, z) => new THREE.Vector3(x, y, z), C = new THREE.Color();
/** Which way each limb swings; the number is the slot of its angle in the shader. */
export const JOINT = { none: 0, legA: 1, legB: 2, right: 3, left: 4, tail: 5, jaw: 6, wingR: 7, wingL: 8, head: 9 };
const DARK = '#1c1620', BONE = '#e8e0c8', GOLD = '#e0b040', STEEL = '#a8b0bc', WOOD = '#6e4a2c', PAGE = '#f0ead6', GLOW = [2.2, 1.5, .3], FIRE = [2.4, 1, .2], ICE = [.9, 1.7, 2.3];

// ---- the builder ----
function kit(seed) {
  const pos = [], col = [], jnt = [], idx = []; let n = 0, joint = [0, 0, 0, 0], M = new THREE.Matrix4(), size = 1;
  const rnd = (a = 0, b = 1) => a + (b - a) * hashc(n++, seed, 71);
  const vert = (p, c, k = 1) => { p = p.clone().applyMatrix4(M); p.y = Math.max(0, p.y); pos.push(p.x, p.y, p.z); if (Array.isArray(c)) C.setRGB(...c); else C.set(c).multiplyScalar(k); col.push(C.r, C.g, C.b); jnt.push(...joint); };
  const m = {
    rnd,
    /** Everything f draws is moved to (x, y, z), sized s and turned. */
    at(x, y, z, s, f, r = [0, 0, 0]) { const was = M, ws = size; M = M.clone().multiply(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), V(s, s, s))); size *= s; f(); M = was; size = ws; return m; },
    /** Everything f draws hangs from a joint at (x, y, z). */
    on(kind, x, y, z, f) { const was = joint, p = V(x, y, z).applyMatrix4(M); joint = [p.x, p.y, p.z, JOINT[kind]]; f(); joint = was; return m; },
    /** A limb through points [x, y, z, radius, depth of the section: 1 round, less is flat]. */
    tube(c, pts, sides = 6, shade = 1) {
      const P = pts.map(p => V(...p)), base = pos.length / 3; let s = V(1, 0, 0);
      P.forEach((p, i) => {
        const d = P[Math.min(i + 1, P.length - 1)].clone().sub(P[Math.max(0, i - 1)]).normalize(); s = s.clone().addScaledVector(d, -s.dot(d)); if (s.lengthSq() < .01) s = V(0, 0, 1).addScaledVector(d, -d.z); s.normalize(); const t = V().crossVectors(d, s);
        for (let j = 0; j < sides; j++) { const a = (j + .5) / sides * TAU, r = pts[i][3]; vert(p.clone().addScaledVector(s, Math.cos(a) * r).addScaledVector(t, Math.sin(a) * r * (pts[i][4] ?? 1)), c, shade * (.78 + .22 * i / (P.length - 1 || 1))); }
      });
      for (let i = 0; i + 1 < P.length; i++) for (let j = 0; j < sides; j++) { const a = base + i * sides + j, b = base + i * sides + (j + 1) % sides; idx.push(a, b, a + sides, b, b + sides, a + sides); }
      for (let j = 1; j + 1 < sides; j++) { const e = base + (P.length - 1) * sides; idx.push(base, base + j + 1, base + j, e, e + j, e + j + 1); }
      return m;
    },
    put(g, c, x, y, z, w = 1, h = w, d = w, r = [0, 0, 0]) {
      const Q = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), V(w, h, d)), base = pos.length / 3, p = g.attributes.position; g.computeBoundingBox(); const b = g.boundingBox;
      for (let i = 0; i < p.count; i++) vert(V().fromBufferAttribute(p, i).applyMatrix4(Q), c, .8 + .28 * (p.getY(i) - b.min.y) / (b.max.y - b.min.y || 1));
      if (g.index) for (const i of g.index.array) idx.push(base + i); else for (let i = 0; i < p.count; i++) idx.push(base + i);
      return m;
    },
    box: (c, x, y, z, w, h, d, r) => m.put(BOX, c, x, y, z, w, h, d, r),
    ball: (c, x, y, z, w, h = w, d = w, r) => m.put(BALL, c, x, y, z, w, h, d, r),
    gem: (c, x, y, z, w, h = w, d = w, r) => m.put(GEM, c, x, y, z, w, h, d, r),
    /** A spike whose foot is at (x, y, z); r turns it from pointing up. */
    cone: (c, x, y, z, w, h, r = [0, 0, 0], d = w) => m.put(CONE, c, x, y, z, w, h, d, r),
    /** f(-1) and f(1): right hand side, left hand side. */
    both(f) { f(-1); f(1); return m; },
    done() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aJoint', new THREE.Float32BufferAttribute(jnt, 4)); g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingBox(); return g; },
  };
  return m;
}
const BOX = new THREE.BoxGeometry(1, 1, 1), BALL = new THREE.SphereGeometry(.5, 6, 4), GEM = new THREE.OctahedronGeometry(.5), CONE = new THREE.ConeGeometry(.5, 1, 5, 1).translate(0, .5, 0);

// ---- heads: drawn round (0, 0, 0) with a skull one unit in radius; o.skin, o.eye ----
const eyes = (m, c = DARK, y = .12, z = .86, x = .36, s = .24) => m.both(q => m.box(c, q * x, y, z, s, s * 1.15, .16));
const jaw = (m, f) => m.on('jaw', 0, -.35, .2, f);
/** Any beast's head: skull, muzzle, ears. */
function muzzle(m, o, { long = .8, wide = .75, ear = 'round', nose = DARK, chin = o.belly || '#e8dcc0', teeth = 0 }) {
  m.ball(o.skin, 0, .05, 0, 1.9, 1.8, 1.9); m.tube(chin, [[0, -.12, .5, wide * .62, .75], [0, -.22, .7 + long, wide * .42, .8]], 6); m.box(nose, 0, -.02, .74 + long, .3, .2, .14);
  jaw(m, () => { m.tube(chin, [[0, -.5, .3, wide * .5, .4], [0, -.52, .6 + long, wide * .34, .4]], 5, .8); if (teeth) m.both(q => { for (let i = 0; i < teeth; i++) m.cone(BONE, q * wide * .32, -.42, .55 + long * i / teeth, .13, .26); }); });
  if (teeth) m.both(q => m.cone(BONE, q * wide * .3, -.35, .6 + long * .9, .14, .34, [Math.PI, 0, 0]));
  eyes(m, o.eye || GLOW, .3, .82, .42, .2);
  m.both(q => { if (ear === 'round') { m.ball(o.skin, q * .68, .85, -.1, .55, .6, .25); m.ball(chin, q * .68, .85, .02, .3, .34, .16); } else if (ear === 'point') m.cone(o.skin, q * .6, .6, 0, .5, .85, [0, 0, -q * .25], .3); else if (ear === 'side') m.cone(o.skin, q * .8, .25, -.05, .35, .9, [0, 0, -q * 1.8], .2); });
}
const HEAD = {
  man(m, o) { m.ball(o.skin, 0, 0, 0, 1.75, 2.1, 1.85).box(o.skin, 0, -.12, .95, .28, .42, .34); eyes(m, o.eye || DARK, .12, .84); m.both(q => m.box(o.hair || '#4a3428', q * .36, .36, .86, .42, .1, .16).ball(o.skin, q * .9, 0, 0, .25, .45, .35)); jaw(m, () => m.box('#6a2c2c', 0, -.52, .78, .5, .12, .14)); if (o.hair) m.ball(o.hair, 0, .42, -.18, 1.95, 1.5, 1.95); },
  skull(m, o) { m.ball(o.skin || BONE, 0, .15, -.05, 1.85, 1.75, 1.95).box(o.skin || BONE, 0, -.42, .5, 1, .5, .8); m.both(q => m.box(DARK, q * .38, .12, .82, .46, .46, .2).box(o.eye || FIRE, q * .38, .1, .9, .18, .18, .1)); m.box(DARK, 0, -.24, .92, .18, .22, .1); jaw(m, () => { m.box(o.skin || BONE, 0, -.82, .45, .85, .26, .75); for (let i = -1; i < 2; i++) m.box(DARK, i * .26, -.66, .85, .06, .2, .08); }); },
  cat(m, o) { muzzle(m, o, { long: .42, ear: 'round', teeth: 1 }); if (o.spots) spots(m, o.spots, [[-.5, .75, .4], [.5, .75, .4], [0, .95, .1], [-.85, .1, .25], [.85, .1, .25], [-.3, .9, -.45], [.35, .9, -.4]], .3); m.both(q => { for (let i = 0; i < 2; i++) m.box(PAGE, q * .75, -.12 - i * .16, 1, .75, .03, .03, [0, 0, q * (.12 - i * .2)]); }); },
  croc(m, o) { muzzle(m, o, { long: 1.7, wide: .85, ear: '', teeth: 5 }); m.both(q => m.ball(o.skin, q * .45, .75, .35, .5)); eyes(m, o.eye || GLOW, .82, .6, .45, .2); },
  goat(m, o) { muzzle(m, o, { long: .75, wide: .6, ear: 'side' }); m.both(q => m.tube('#8a7a60', [[q * .35, .7, 0, .24], [q * .6, 1.35, -.25, .2], [q * .95, 1.5, -.85, .13], [q * 1.15, 1.05, -1.2, .04]], 5)); m.cone('#f4f0e4', 0, -.7, 1.05, .5, 1.2, [Math.PI, 0, 0], .3); },
  wolf(m, o) { muzzle(m, o, { long: .9, wide: .6, ear: 'point', teeth: 3 }); },
  monkey(m, o) { m.ball(o.skin, 0, .1, -.1, 1.95, 1.95, 1.8).ball(o.belly || '#d8b48c', 0, .1, .35, 1.45, 1.2, 1.3).ball(o.belly || '#d8b48c', 0, -.42, .6, 1.2, .8, 1); eyes(m, o.eye || DARK, .22, .96, .32); m.both(q => m.ball(o.skin, q * 1.05, .1, 0, .7, .8, .3).ball(o.belly || '#d8b48c', q * 1.07, .1, .1, .42, .5, .2)); jaw(m, () => m.box('#5a2c24', 0, -.52, 1.06, .6, .12, .12)); },
  sloth(m, o) { m.ball(o.skin, 0, 0, -.05, 1.9, 1.8, 1.8).ball('#e8dcc0', 0, 0, .3, 1.5, 1.35, 1.35); m.both(q => m.box('#5a4434', q * .5, .08, .9, .6, .3, .14, [0, 0, q * -.35]).box(DARK, q * .4, .12, .98, .2, .12, .1)); m.box(DARK, 0, -.15, 1, .36, .24, .16); m.box(DARK, 0, -.45, .92, .7, .06, .1); },
  frog(m, o) { m.ball(o.skin, 0, -.1, .05, 2.5, 1.5, 2); jaw(m, () => m.ball(o.belly || '#e8e4a0', 0, -.42, .1, 2.3, .9, 1.9)); m.both(q => m.ball(o.skin, q * .72, .62, .3, .85).ball('#f4e890', q * .75, .68, .55, .6, .6, .45).box(DARK, q * .76, .68, .8, .34, .12, .1)); m.box(DARK, 0, -.22, 1.02, 1.5, .06, .1); },
  bird(m, o) { m.ball(o.skin, 0, 0, 0, 1.5, 1.6, 1.7); eyes(m, o.eye || GLOW, .15, .62, .5, .24); m.cone(o.beak || GOLD, 0, 0, .6, .5, 2.3, [Math.PI / 2, 0, 0], .4); for (let i = 0; i < 3; i++) m.cone(o.belly || DARK, 0, .5, -.3 - i * .15, .22, 1.1 - i * .2, [-1.2 - i * .25, 0, 0]); },
  bug(m, o) { m.ball(o.skin, 0, 0, 0, 1.7, 1.6, 1.8); m.both(q => m.ball(o.eye || '#c02838', q * .7, .2, .5, .85, 1, .85).tube(DARK, [[q * .3, .6, .4, .07], [q * .6, 1.4, .8, .06], [q * 1, 1.5, 1.5, .05]], 4)); if (o.needle) m.cone('#e0c8a0', 0, -.3, .7, .4, 3.4, [1.75, 0, 0]); else jaw(m, () => m.both(q => m.cone(DARK, q * .45, -.5, .7, .3, 1, [1.4, 0, q * .5]))); },
  ram: (m, o) => { muzzle(m, o, { long: .7, wide: .65, ear: '' }); },
  yeti(m, o) { m.ball(o.skin, 0, .1, -.1, 2.3, 2.3, 2.1).ball(o.belly || '#7fa8c8', 0, 0, .45, 1.5, 1.4, 1.2); eyes(m, o.eye || ICE, .2, 1, .34); jaw(m, () => { m.box(DARK, 0, -.42, 1, .85, .24, .14); m.both(q => m.cone(BONE, q * .3, -.5, 1.06, .16, .34)); }); m.both(q => m.cone('#5a6478', q * .8, .75, 0, .4, .9, [0, 0, -q * .5])); },
  rock(m, o) { m.box(o.skin, 0, 0, 0, 1.8, 1.6, 1.6, [0, .2, .05]).box(o.skin, 0, .5, .2, 2.1, .5, 1.7); eyes(m, o.eye || FIRE, .05, .86, .42, .26); jaw(m, () => m.box(o.belly || o.skin, 0, -.7, .35, 1.5, .5, 1.3)); },
  gem(m, o) { for (let i = 0; i < 6; i++) m.gem(i % 2 ? o.skin : o.belly || o.skin, Math.cos(i) * .4, .2 + (i % 3) * .35, Math.sin(i) * .4, .9, 1.9 + (i % 3) * .5, .9, [m.rnd(-.4, .4), i, m.rnd(-.5, .5)]); eyes(m, o.eye || GLOW, .1, .95); },
  wrap(m, o) { m.ball(o.skin, 0, 0, 0, 1.75, 2.1, 1.85); for (let i = 0; i < 5; i++) m.tube(i % 2 ? '#c8b890' : '#efe4c4', [[-.05, -.75 + i * .38, 0, .72 + .2 * Math.sin(i * .8)], [.05, -.55 + i * .38, 0, .74 + .2 * Math.sin(i * .8)]], 7); eyes(m, o.eye || GLOW, .15, .95); },
  flame(m, o) { m.ball(o.eye || FIRE, 0, 0, 0, 1.3, 1.6, 1.3); for (let i = 0; i < 7; i++) m.cone(i % 2 ? FIRE : GLOW, Math.cos(i * .9) * .5, -.2, Math.sin(i * .9) * .5, .8, 1.7 + (i % 3) * .5, [Math.sin(i * .9) * .3, 0, -Math.cos(i * .9) * .3]); m.both(q => m.box(DARK, q * .32, .1, .82, .24, .4, .2)); },
  hood(m, o) { m.ball(o.skin, 0, .05, -.1, 2.1, 2.3, 2).ball('#0a0810', 0, -.05, .35, 1.5, 1.7, 1.4); eyes(m, o.eye || GLOW, .1, 1.04, .32, .2); m.cone(o.skin, 0, .75, -.5, 1.2, 1.1, [-.8, 0, 0]); },
  leaf(m, o) { for (let i = 0; i < 6; i++) m.ball(i % 2 ? o.skin : o.belly || o.skin, Math.cos(i * 1.05) * .5, (i % 3) * .4 - .3, Math.sin(i * 1.05) * .45, 1.4, 1.2, 1.3); eyes(m, o.eye || GLOW, .1, 1.05); m.box(DARK, 0, -.4, 1.04, .8, .16, .1); },
  helm(m, o) { m.tube(o.metal || STEEL, [[0, -.95, 0, .95], [0, .2, 0, 1.02], [0, .8, 0, .8], [0, 1.1, 0, .2]], 7).box(DARK, 0, .12, .92, 1.3, .16, .2).box(o.metal || STEEL, 0, -.2, 1, .16, 1.1, .2); m.both(q => m.box(o.eye || GLOW, q * .3, .12, 1.02, .2, .08, .08)); },
  bigcat: (m, o) => { m.ball(o.mane || '#8a4a24', 0, 0, -.25, 2.9, 2.9, 1.5); HEAD.man(m, o); m.both(q => m.cone(GOLD, q * .75, -1.5, .15, 1, 2.6, [0, 0, q * .12], .4)); m.ball('#2f5aa0', 0, .35, -.1, 2.25, 2, 1.9); m.box(GOLD, 0, .75, .82, 1.5, .24, .2); },
  none() { /* nobody home */ },
};
function spots(m, c, at, s) { for (const [x, y, z] of at) m.gem(c, x, y, z, s, s * .8, s, [x, y, z]); }

// ---- hats and faces, in the head's units ----
const HAT = {
  crown(m) { m.tube(GOLD, [[0, .65, 0, .95], [0, 1.05, 0, 1]], 7); for (let i = 0; i < 7; i++) m.cone(GOLD, Math.cos(i * TAU / 7) * .88, .95, Math.sin(i * TAU / 7) * .88, .34, .7); m.gem('#d03040', 0, .85, 1.02, .3); },
  top(m, o) { m.tube(o.hatc || DARK, [[0, .6, 0, 1.45], [0, .72, 0, 1.45]], 8).tube(o.hatc || DARK, [[0, .7, 0, .85], [0, 1.9, 0, .95]], 8).tube('#a83040', [[0, .74, 0, .9], [0, .98, 0, .9]], 8); },
  bowler(m, o) { m.tube(o.hatc || DARK, [[0, .6, 0, 1.35], [0, .7, 0, 1.35]], 8).ball(o.hatc || DARK, 0, .75, 0, 1.9, 1.4, 1.9); },
  turban(m, o) { m.ball(o.hatc || '#e8e0d0', 0, .75, -.05, 2.3, 1.3, 2.2).ball(o.hatc || '#e8e0d0', .1, 1.15, 0, 1.6, .9, 1.6).gem('#30a0c0', 0, .85, 1.1, .5); },
  hard(m, o) { m.tube(o.hatc || '#f0c020', [[0, .5, .12, 1.25], [0, .62, .12, 1.25]], 8).ball(o.hatc || '#f0c020', 0, .6, 0, 2, 1.6, 2).box([2.2, 2.1, 1.6], 0, .95, .95, .4, .4, .2); },
  chef(m) { m.tube('#ffffff', [[0, .55, 0, .9], [0, 1.2, 0, .88]], 7).ball('#ffffff', 0, 1.6, 0, 2.5, 1.3, 2.5); },
  jester(m) { for (const [q, c] of [[-1, '#c02848'], [1, '#30a058'], [0, '#e0b030']]) { m.tube(c, [[0, .5, -.05, .85], [q * .7, 1.3, 0, .5], [q * 1.5, 1.2, q ? .1 : .8, .1]], 5); m.ball(GOLD, q * 1.6, 1.05, q ? .1 : .95, .4); } },
  wizard(m, o) { const c = o.hatc || '#40308a'; m.tube(c, [[0, .5, 0, 1.6], [0, .62, 0, 1.55]], 8).tube(c, [[0, .6, 0, .95], [.1, 1.6, -.1, .6], [.4, 2.4, -.35, .28], [.85, 2.7, -.6, .04]], 7).tube(GOLD, [[0, .64, 0, 1], [0, .86, 0, .94]], 7); },
  cap(m, o) { const c = o.hatc || '#2a3a68'; m.tube(c, [[0, .55, 0, .98], [0, .85, 0, 1.2], [0, 1.1, 0, 1.05]], 8).box(DARK, 0, .58, 1, 1.4, .1, .75, [.2, 0, 0]).gem(GOLD, 0, .85, 1.18, .36); },
  mitre(m, o) { const c = o.hatc || '#f0ead6'; m.tube(c, [[0, .5, 0, .9, .8], [0, 1.4, 0, 1, .6], [0, 2.4, 0, .1, .4]], 6).box(GOLD, 0, 1.2, .72, .2, 1.4, .1).box(GOLD, 0, 1.25, .74, .8, .2, .1); },
  nemes(m) { for (let i = 0; i < 4; i++) m.tube(i % 2 ? GOLD : '#2f5aa0', [[0, 1.05 - i * .5, -.15, .85 + i * .16], [0, .55 - i * .5, -.15, 1.02 + i * .16]], 7); m.both(q => m.box(GOLD, q * .85, -1.2, .55, .5, 1.3, .2)); m.cone(GOLD, 0, .8, .9, .3, .8); },
  phones(m) { m.both(q => m.tube('#d84030', [[q * .95, 0, 0, .5], [q * 1.25, 0, 0, .5]], 6)); m.tube(DARK, [[-1.05, .3, 0, .12], [-.7, 1.1, 0, .12], [.7, 1.1, 0, .12], [1.05, .3, 0, .12]], 4); },
  horns(m, o) { m.both(q => m.tube(o.hornc || BONE, [[q * .6, .6, 0, .28], [q * 1.2, 1, 0, .2], [q * 1.4, 1.7, .15, .04]], 5)); },
  halo(m) { for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, b = (i + 1) / 8 * TAU; m.tube([2.2, 1.9, .8], [[Math.cos(a) * .95, 1.6, Math.sin(a) * .95, .09], [Math.cos(b) * .95, 1.6, Math.sin(b) * .95, .09]], 4); } },
  bun(m, o) { m.ball(o.hair || '#c8c4c0', 0, 1, -.5, 1); },
  wig(m) { m.ball('#ece8dc', 0, .45, -.2, 2.2, 1.6, 2); m.both(q => { for (let i = 0; i < 4; i++) m.ball('#ece8dc', q * 1, .3 - i * .45, .1, .6, .5, .7); }); },
  band(m, o) { m.tube(o.hatc || '#d03848', [[0, .4, 0, 1], [0, .66, 0, .98]], 7); },
  hat(m, o) { m.tube(o.hatc || '#6a4a30', [[0, .5, 0, 1.75], [0, .62, 0, 1.7]], 8).tube(o.hatc || '#6a4a30', [[0, .6, 0, .95], [0, 1.4, 0, .75]], 7); },
  moss(m) { for (let i = 0; i < 6; i++) m.ball(i % 2 ? '#4a7030' : '#6a9040', Math.cos(i) * .6, .75, Math.sin(i) * .6, .8, .5, .8); },
  ice(m) { for (let i = 0; i < 7; i++) m.cone(i % 2 ? '#a8e0f8' : '#e0f6ff', Math.cos(i * .9) * .65, .55, Math.sin(i * .9) * .65, .4, 1 + (i % 3) * .4, [Math.sin(i * .9) * .35, 0, -Math.cos(i * .9) * .35]); },
};
const FACE = {
  beard(m, o) { m.cone(o.beard || '#d8d4cc', 0, -.35, .5, 1.5, 2, [Math.PI - .12, 0, 0], .8); m.both(q => m.box(o.beard || '#d8d4cc', q * .3, -.33, .95, .6, .16, .16, [0, 0, -q * .3])); },
  specs(m) { m.both(q => m.tube(DARK, [[q * .4, .12, .9, .34], [q * .4, .12, 1, .34]], 6).tube([1.3, 1.5, 1.6], [[q * .4, .12, 1, .24], [q * .4, .12, 1.03, .24]], 6)); m.box(DARK, 0, .14, 1, .24, .08, .08); },
  shades(m) { m.box(DARK, 0, .14, .98, 1.5, .4, .16); },
  monocle(m) { m.tube(GOLD, [[.38, .12, .92, .36], [.38, .12, 1.02, .36]], 7).tube([1.4, 1.6, 1.7], [[.38, .12, 1.02, .26], [.38, .12, 1.05, .26]], 6); },
  tash(m, o) { m.both(q => m.tube(o.hair || DARK, [[q * .05, -.32, 1.02, .16], [q * .5, -.38, .95, .13], [q * .85, -.1, .8, .03]], 5)); },
  whistle(m) { m.box('#e04030', .25, -.52, 1.05, .3, .26, .4); },
};
// ---- things to hold: the hand is at (0, 0, 0), up is up ----
const ITEM = {
  staff(m, o) { m.tube(WOOD, [[0, -.6, 0, .035], [0, .85, 0, .03]], 5).ball(o.glow || GLOW, 0, .95, 0, .2); }, sword(m) { m.box(GOLD, 0, .1, 0, .3, .05, .07).tube(STEEL, [[0, .1, 0, .06, .3], [0, .9, 0, .05, .3], [0, 1.05, 0, .005]], 4).tube(WOOD, [[0, -.12, 0, .03], [0, .1, 0, .03]], 5); },
  hammer(m, o) { m.tube(WOOD, [[0, -.35, 0, .035], [0, .75, 0, .035]], 5).box(o.metal || STEEL, 0, .8, 0, .28, .28, .5); }, gavel(m) { m.tube(WOOD, [[0, -.15, 0, .03], [0, .4, 0, .03]], 5).tube('#8a5a34', [[0, .45, -.18, .11], [0, .45, .18, .11]], 6); },
  pick(m) { m.tube(WOOD, [[0, -.35, 0, .035], [0, .7, 0, .03]], 5).tube(STEEL, [[0, .52, -.45, .01], [0, .7, 0, .055], [0, .52, .45, .01]], 5); }, axe(m) { m.tube(WOOD, [[0, -.35, 0, .035], [0, .75, 0, .035]], 5).box(STEEL, 0, .6, .2, .06, .42, .28); },
  book(m) { m.box('#7a2c34', 0, .08, .08, .3, .36, .1).box(PAGE, .02, .08, .08, .29, .32, .07); }, board(m) { m.box(WOOD, 0, .12, .1, .3, .42, .03, [-.25, 0, 0]).box(PAGE, 0, .1, .125, .25, .33, .02, [-.25, 0, 0]).box(STEEL, 0, .31, .06, .12, .05, .05); },
  case(m, o) { m.box(o.casec || '#6a4024', 0, -.26, 0, .14, .32, .46).box(GOLD, 0, -.16, .2, .16, .05, .05).box(DARK, 0, -.05, 0, .04, .1, .16); }, bag(m) { m.ball('#a8803c', 0, -.2, 0, .4, .42, .4).tube(GOLD, [[0, -.02, 0, .1], [0, .05, 0, .14]], 6); for (let i = 0; i < 4; i++) m.ball(GOLD, Math.cos(i * 1.6) * .1, .06, Math.sin(i * 1.6) * .1, .12, .05, .12); },
  coin(m) { m.tube(GOLD, [[0, .12, -.03, .2], [0, .12, .03, .2]], 8); }, bell(m) { m.tube(GOLD, [[0, -.32, 0, .22], [0, -.18, 0, .15], [0, .02, 0, .1]], 7).ball(DARK, 0, -.34, 0, .1); }, ladle(m) { m.tube(STEEL, [[0, -.1, 0, .025], [0, .6, 0, .025]], 4).ball(STEEL, 0, .66, .08, .26, .18, .26); },
  cleaver(m) { m.tube(WOOD, [[0, -.12, 0, .035], [0, .12, 0, .035]], 5).box(STEEL, 0, .34, .08, .04, .44, .3); }, lamp(m) { m.box(DARK, 0, -.08, 0, .2, .04, .2).box(GLOW, 0, -.22, 0, .15, .24, .15).box(DARK, 0, -.36, 0, .2, .04, .2); }, cards(m) { for (let i = -2; i < 3; i++) m.box(i % 2 ? '#d04040' : PAGE, i * .06, .14, .03 * i, .15, .24, .012, [0, 0, -i * .22]); },
  key(m) { m.tube(GOLD, [[0, -.1, 0, .03], [0, .5, 0, .03]], 5).box(GOLD, .08, .45, 0, .14, .05, .04).box(GOLD, .08, .33, 0, .12, .05, .04).ball(GOLD, 0, -.16, 0, .22, .22, .06); }, scroll(m) { m.tube(PAGE, [[-.18, .1, 0, .06], [.18, .1, 0, .06]], 6).box(PAGE, 0, -.14, .04, .28, .46, .015); },
  horn(m) { m.tube('#e8e8e8', [[0, .02, -.1, .04], [0, .08, .22, .09], [0, .1, .4, .2]], 7).box('#d03030', 0, -.04, -.06, .06, .16, .08); }, drink(m, o) { m.tube(o.glow || '#7ac848', [[0, -.06, 0, .08], [0, .2, 0, .11]], 7).tube('#ffffff', [[.03, .18, 0, .015], [.07, .38, 0, .015]], 4); }, orb(m, o) { m.ball(o.glow || [.9, .7, 2], 0, .12, .04, .3).tube(GOLD, [[0, -.05, .04, .1], [0, 0, .04, .07]], 6); },
  scales(m) { m.tube(GOLD, [[0, -.1, 0, .025], [0, .5, 0, .025]], 4).box(GOLD, 0, .48, 0, .7, .03, .03); m.both(q => m.box(GOLD, q * .33, .32, 0, .01, .3, .01).tube(GOLD, [[q * .33, .14, 0, .05], [q * .33, .19, 0, .13]], 6)); }, weight(m) { m.tube(STEEL, [[-.55, .02, 0, .025], [.55, .02, 0, .025]], 5); m.both(q => m.tube(DARK, [[q * .4, .02, 0, .24], [q * .52, .02, 0, .24]], 8)); },
  shovel(m) { m.tube(WOOD, [[0, -.4, 0, .03], [0, .55, 0, .03]], 5).box(STEEL, 0, .72, 0, .24, .34, .04); }, syringe(m) { m.tube('#e8f4f8', [[0, -.05, 0, .07], [0, .35, 0, .07]], 6).tube('#c02838', [[0, 0, 0, .075], [0, .18, 0, .075]], 6).tube(STEEL, [[0, .35, 0, .015], [0, .62, 0, .004]], 4); }, wand(m, o) { m.tube(WOOD, [[0, -.08, 0, .03], [0, .5, .1, .015]], 5).gem(o.glow || GLOW, 0, .56, .12, .16); },
  club(m) { m.tube(STEEL, [[0, .3, 0, .022], [0, -.62, .12, .02]], 5).box(DARK, 0, -.66, .2, .09, .12, .24); }, phone(m) { m.box(DARK, 0, .12, .05, .14, .28, .03).box([.7, 1.3, 1.8], 0, .13, .068, .11, .21, .01); }, lance(m) { m.tube('#c83848', [[0, -.3, 0, .05], [0, 0, 0, .06]], 6).tube(PAGE, [[0, 0, 0, .13], [0, .12, 0, .06], [0, 1.35, 0, .008]], 6); },
  mug(m) { m.tube('#8a3828', [[0, -.06, 0, .1], [0, .18, 0, .11]], 7).ball([1.5, 1.3, 1.1], 0, .2, 0, .2, .1, .2); }, brush(m) { m.tube(WOOD, [[0, -.5, 0, .025], [0, .5, 0, .025]], 4).cone('#c8a050', 0, -.5, 0, .3, .4, [Math.PI, 0, 0]); }, fan(m) { for (let i = -3; i < 4; i++) m.box(i % 2 ? '#e070a0' : '#f8d0e0', Math.sin(i * .3) * .2, .12 + Math.cos(i * .3) * .2, 0, .07, .42, .012, [0, 0, -i * .3]); },
};

// ---- bodies ----
const topOff = (m, o, x, y, z, s, r) => m.on('head', x, y - s, z, () => m.at(x, y, z, s, () => { (HEAD[o.head] || HEAD.man)(m, o); for (const h of [o.hat].flat()) if (h) HAT[h](m, o); for (const f of [o.face].flat()) if (f) FACE[f](m, o); }, r));
const BODY = {
  /** Two legs, two arms. o: skin, coat, legs, shirt, tie, robe, cape, fat (width), big (shoulders), head, hat, face, right, left */
  man(m, o) {
    const f = o.fat || 1, b = o.big || 1, coat = o.coat || o.skin, legs = o.legs || '#3a3444', hand = o.glove || o.skin || BONE, thin = o.thin ? .55 : 1;
    if (o.robe) m.tube(coat, [[0, .02, 0, .4 * f, .85], [0, .3, 0, .33 * f, .85], [0, .66, 0, .23 * f, .8]], 8).tube(o.trim || GOLD, [[0, .02, 0, .41 * f, .85], [0, .08, 0, .4 * f, .85]], 8); else m.both(s => m.on(s < 0 ? 'legA' : 'legB', s * .12 * f, .62, 0, () => m.tube(legs, [[s * .13 * f, .08, 0, .075 * thin * f], [s * .13 * f, .34, .02, .085 * thin * f], [s * .11 * f, .66, 0, .115 * thin * f]], 6).box(o.shoe || DARK, s * .13 * f, .05, .06, .15, .1, .3)));
    m.tube(coat, [[0, .58, 0, .21 * f * thin ** .5, .8], [0, .82, .02 * f, .24 * f * thin ** .5, .85], [0, 1.06, 0, .27 * b, .62], [0, 1.18, 0, .12 * b, .7]], 8);
    if (o.shirt) m.box(o.shirt, 0, .95, .15 * f + .035, .17, .36, .06, [-.08, 0, 0]); if (o.tie) m.box(o.tie, 0, .92, .19 * f + .035, .06, .32, .04, [-.08, 0, 0]);
    if (o.belt) m.tube(o.belt, [[0, .6, 0, .225 * f, .82], [0, .67, 0, .23 * f, .82]], 8); if (o.ribs) for (let i = 0; i < 3; i++) m.box(DARK, 0, .8 + i * .1, .15, .3, .035, .05);
    m.both(s => m.on(s < 0 ? 'right' : 'left', s * .27 * b, 1.08, 0, () => {
      const x = s * .29 * b; m.tube(coat, [[x, 1.1, 0, .095 * b * thin], [x + s * .06, .86, .01, .08 * b * thin], [x + s * .05, .66, .12, .065 * b * thin]], 6).ball(hand, x + s * .05, .61, .15, .14 * b); if (o.pads) m.ball(o.pads, x, 1.12, 0, .3 * b, .22, .32 * b);
      const it = s < 0 ? o.right : o.left; if (it) m.at(x + s * .05, .61, .17, 1, () => ITEM[it](m, o));
    }));
    if (o.cape) m.tube(o.cape, [[0, .12, -.27, .36, .16], [0, .7, -.2, .28, .2], [0, 1.14, -.1, .2, .3]], 6); if (o.shell) m.ball(o.shell, 0, .82, -.2, .7, .8, .5); if (o.scarf) m.tube(o.scarf, [[0, 1.12, 0, .17], [0, 1.22, .01, .16]], 7).box(o.scarf, .1, .95, .2, .1, .34, .04);
    if (o.tail) m.on('tail', 0, .6, -.15, () => m.tube(o.tail, [[0, .6, -.12, .1], [0, .3, -.4, .07], [.05, .2, -.75, .02]], 5));
    if (o.wings) wings(m, o, 1.05, -.14, 1); topOff(m, o, 0, 1.37, .02, .165 * (o.headBig || 1));
  },
  /** Four legs. o: skin, belly, spots, stripe, head, long tail; it wears what a head can wear, and a case in its teeth */
  beast(m, o) {
    const L = o.long || 1, y = o.low ? .55 : .78, k = o.skin; m.tube(k, [[0, y - .02, -.62 * L, .16], [0, y + .02, -.42 * L, .25], [0, y - .02, 0, .22], [0, y + .06, .34 * L, .28], [0, y + .14, .56 * L, .17]], 8).tube(o.belly || '#e8dcc0', [[0, y - .14, -.35 * L, .14], [0, y - .16, .3 * L, .17]], 6, .9);
    for (const [s, z, j] of [[-1, .34, 'legA'], [1, .34, 'legB'], [-1, -.44, 'legB'], [1, -.44, 'legA']]) m.on(j, s * .17, y, z * L, () => m.tube(k, [[s * .19, .06, z * L + .04, .065], [s * .2, y * .5, z * L - (z < 0 ? .07 : -.02), .075], [s * .16, y + .02, z * L, .13]], 6).box(o.paw || k, s * .19, .05, z * L + .1, .16, .1, .24));
    m.on('tail', 0, y, -.6 * L, () => m.tube(k, [[0, y, -.6 * L, .06], [0, y - .1, -.9 * L, .05], [0, y + .1, -1.15 * L, .05], [0, y + .32, -1.2 * L, .04]], 5));
    if (o.spots) for (let i = 0; i < 26; i++) { const z = m.rnd(-.5, .48) * L, a = m.rnd(-.15, 1.15) * Math.PI, r = .235 + .035 * Math.cos(z * 5); m.gem(o.spots, Math.cos(a) * r, y + .02 + Math.sin(a) * r, z, .1, .1, .1, [0, 0, a]); }
    if (o.saddle) m.tube(o.saddle, [[0, y + .03, -.2, .27], [0, y + .03, .16, .285]], 8); if (o.wings) wings(m, o, y + .22, 0, 1.2); if (o.tie) m.box(o.tie, 0, y - .12, .62 * L, .08, .34, .04, [.25, 0, 0]);
    topOff(m, o, 0, y + .4, .66 * L, .2 * (o.headBig || 1)); if (o.right) m.on('head', 0, y + .2, .66 * L, () => m.at(0, y + .22, 1.02 * L, 1.1, () => ITEM[o.right](m, o), [0, Math.PI / 2, 0]));
  },
  /** Six legs, three parts. o: skin, belly, needle and wings (a mosquito), sting and claws (a scorpion), shell (a beetle) */
  bug(m, o) {
    const y = o.wings ? .85 : .5, k = o.skin; m.ball(k, 0, y, .1, .5, .44, .5).tube(k, [[0, y, -.1, .1], [0, y + .06, -.35, .26 * (o.fat || 1)], [0, y, -.68, .24 * (o.fat || 1)], [0, y - .08, -.98, .05]], 8); for (let i = 0; i < 3; i++) m.tube(o.belly || GOLD, [[0, y + .05 - i * .02, -.34 - i * .2, .265 * (o.fat || 1)], [0, y + .05 - i * .02, -.4 - i * .2, .265 * (o.fat || 1)]], 8);
    for (let i = 0; i < 3; i++) m.both(s => m.on((i + (s > 0)) % 2 ? 'legA' : 'legB', s * .16, y, .22 - i * .2, () => m.tube(DARK, [[s * .18, y - .04, .22 - i * .2, .05], [s * .55, y + .24, .34 - i * .32, .04], [s * .75, .02, .46 - i * .44, .02]], 4)));
    if (o.shell) m.ball(o.shell, 0, y + .1, -.35, .95, .75, 1.15).box(DARK, 0, y + .47, -.35, .03, .04, .9); if (o.wings) wings(m, o, y + .2, 0, 1.25);
    if (o.sting) m.on('tail', 0, y, -.8, () => m.tube(k, [[0, y - .05, -.85, .14], [0, y + .35, -1.15, .12], [0, y + .85, -1.05, .1], [0, y + 1.1, -.65, .09]], 6).ball(k, 0, y + 1.1, -.55, .24).cone([1.6, 1.7, .3], 0, y + 1.08, -.5, .12, .36, [1.9, 0, 0]));
    m.both(s => m.on(s < 0 ? 'right' : 'left', s * .2, y, .25, () => { if (o.claws) { m.tube(k, [[s * .2, y, .25, .07], [s * .6, y + .08, .45, .07], [s * .5, y + .1, .8, .08]], 5).ball(k, s * .48, y + .1, .95, .3, .24, .4).cone(k, s * .56, y + .1, 1.08, .14, .4, [1.5, 0, s * .1]).cone(k, s * .38, y + .1, 1.08, .12, .34, [1.5, 0, -s * .1]); } else m.tube(DARK, [[s * .18, y, .25, .045], [s * .42, y - .02, .42, .04], [s * .34, y - .02, .62, .035]], 4); const it = s < 0 ? o.right : o.left; if (it) m.at(s * (o.claws ? .48 : .34), y + (o.claws ? .1 : 0), o.claws ? 1 : .64, .9, () => ITEM[it](m, o)); }));
    if (o.tie) m.box(o.tie, 0, y - .05, .37, .08, .32, .04); topOff(m, o, 0, y + .24, .42, .21 * (o.headBig || 1));
  },
  /** A coil with its front reared up. o: skin, belly, head, thick, hood */
  snake(m, o) {
    const T = o.thick || 1, P = []; for (let i = 0; i <= 15; i++) { const a = i * .85, r = .62 - i * .018; P.push([Math.sin(a) * r, .13 + i * .02, Math.cos(a) * r - .12, (.05 + Math.min(1, i / 5) * .13) * T]); } m.tube(o.skin, P, 7);
    const last = P[15]; m.on('head', 0, .4, 0, () => { m.tube(o.skin, [[last[0], last[1], last[2], .18 * T], [0, .55, -.2, .19 * T], [0, .85, -.12, .17 * T], [0, 1.18, .05, .14 * T], [0, 1.3, .16, .12 * T]], 7).tube(o.belly || '#e8dca0', [[0, .56, -.06, .13 * T], [0, .86, .02, .12 * T], [0, 1.16, .14, .09 * T]], 5); if (o.hood) m.ball(o.skin, 0, 1.02, -.02, .85, .75, .16); if (o.tie) m.box(o.tie, 0, .9, .17, .08, .36, .04); });
    if (o.mouth) m.on('head', 0, .4, 0, () => { m.tube(o.skin, [[0, 1.25, .1, .17 * T], [0, 1.38, .32, .28 * T], [0, 1.4, .5, .25 * T]], 8).tube('#6a1c2c', [[0, 1.4, .5, .22 * T], [0, 1.4, .52, .2 * T]], 8); for (let i = 0; i < 8; i++) m.cone(BONE, Math.cos(i * TAU / 8) * .21 * T, 1.4 + Math.sin(i * TAU / 8) * .21 * T, .5, .08, .2, [Math.PI / 2, 0, 0]); for (const h of [o.hat].flat()) if (h) m.at(0, 1.55, .3, .2, () => HAT[h](m, o)); }); else topOff(m, o, 0, 1.4, .24, .18 * (o.headBig || 1));
    if (o.right) m.on('tail', 0, .3, .5, () => m.at(.35, .55, .42, 1, () => ITEM[o.right](m, o)));
  },
  /** A heap that oozes. o: skin, belly (drips), glow inside, head features on the heap itself */
  blob(m, o) {
    m.tube(o.skin, [[0, .02, 0, .68], [0, .2, 0, .62], [0, .62, -.02, .46], [0, 1, 0, .36], [0, 1.2, .02, .2]], 9); for (let i = 0; i < 9; i++) { const a = i * .7; m.ball(i % 2 ? o.skin : o.belly || o.skin, Math.cos(a) * .58, .1, Math.sin(a) * .58, m.rnd(.24, .42), .24, m.rnd(.24, .4)); }
    for (let i = 0; i < 5; i++) m.ball(o.belly || o.skin, Math.cos(i * 1.3) * .42, .4 + i * .13, Math.sin(i * 1.3) * .38, .22);
    m.both(s => m.on(s < 0 ? 'right' : 'left', s * .38, .8, 0, () => { m.tube(o.skin, [[s * .34, .8, 0, .14], [s * .62, .68, .18, .1], [s * .6, .62, .42, .08]], 6).ball(o.skin, s * .6, .62, .44, .2); const it = s < 0 ? o.right : o.left; if (it) m.at(s * .6, .62, .5, 1, () => ITEM[it](m, o)); }));
    m.on('head', 0, .8, 0, () => { m.both(s => m.ball('#f8f4e0', s * .15, 1.02, .3, .22).box(DARK, s * .15, 1.02, .41, .08, .1, .05)); jaw(m, () => 0); m.on('jaw', 0, .8, .3, () => m.box('#3a1828', 0, .76, .4, .4, .1, .12)); m.at(0, 1.06, .02, .21, () => { for (const h of [o.hat].flat()) if (h) HAT[h](m, o); }); m.at(0, 1, .13, .28, () => { for (const f of [o.face].flat()) if (f) FACE[f](m, o); }); }); if (o.tie) m.box(o.tie, 0, .5, .5, .09, .34, .04, [-.3, 0, 0]);
  },
  /** A walking tree. o: skin (leaves), belly (lighter leaves), bark, clipped (balls, like topiary) */
  tree(m, o) {
    const b = o.bark || '#6a4a30'; for (let i = 0; i < 5; i++) { const a = i * 1.26 + .3; m.on(i % 2 ? 'legA' : 'legB', 0, .4, 0, () => m.tube(b, [[0, .4, 0, .15], [Math.cos(a) * .32, .2, Math.sin(a) * .32, .1], [Math.cos(a) * .55, .02, Math.sin(a) * .55, .03]], 5)); }
    m.tube(b, [[0, .25, 0, .24], [.03, .6, 0, .18], [0, 1, 0, .2]], 7); m.both(s => m.on(s < 0 ? 'right' : 'left', s * .18, .9, 0, () => { m.tube(b, [[s * .15, .88, 0, .1], [s * .5, .95, .06, .07], [s * .62, .72, .24, .05]], 5); for (let i = -1; i < 2; i++) m.tube(b, [[s * .62, .72, .24, .03], [s * .62 + i * .08, .55, .38, .01]], 4); m.ball(o.skin, s * .48, 1.05, 0, .36, .3, .36); const it = s < 0 ? o.right : o.left; if (it) m.at(s * .62, .68, .3, 1, () => ITEM[it](m, o)); }));
    if (o.clipped) m.ball(o.skin, 0, 1.02, 0, .8, .5, .8); if (o.vines) for (let i = 0; i < 7; i++) m.tube(o.vines, [[Math.cos(i) * .4, 1.25, Math.sin(i) * .4, .025], [Math.cos(i) * .46, .8, Math.sin(i) * .46, .02], [Math.cos(i) * .4, .4 + (i % 3) * .1, Math.sin(i) * .4, .01]], 4); topOff(m, { ...o, head: 'leaf' }, 0, 1.36, 0, .28);
  },
  /** Stacked stone, ice or crystal. o: skin, belly, gem (crystals) */
  golem(m, o) {
    const k = o.skin, d = o.belly || k, P = o.gem ? m.gem : m.box, w = o.gem ? 1.7 : 1; m.both(s => m.on(s < 0 ? 'legA' : 'legB', s * .2, .55, 0, () => { P(d, s * .2, .32, 0, .24 * w, .44 * w, .26 * w); m.box(k, s * .21, .08, .05, .3, .16, .42); })); P(k, 0, .9, 0, .74 * w, .56 * w, .48 * w, [0, .08, .04]); P(d, 0, .62, 0, .5 * w, .2 * w, .4 * w); m.box(o.core || FIRE, 0, .92, .25 * w ** .5, .14, .14, .1, [0, 0, .78]);
    m.both(s => m.on(s < 0 ? 'right' : 'left', s * .42, 1.1, 0, () => { P(d, s * .5, 1.1, 0, .32 * w, .32 * w, .36 * w, [.2, 0, s * .2]); P(k, s * .56, .78, .04, .2 * w, .4 * w, .22 * w); P(d, s * .57, .5, .1, .3 * w, .3 * w, .32 * w, [0, .3, 0]); const it = s < 0 ? o.right : o.left; if (it) m.at(s * .57, .5, .3, 1.1, () => ITEM[it](m, o)); }));
    if (o.moss) for (let i = 0; i < 7; i++) m.ball(o.moss, m.rnd(-.35, .35), 1.2, m.rnd(-.2, .2), .26, .14, .26); topOff(m, o, 0, 1.38, .06, .18 * (o.headBig || 1));
  },
  /** No legs: a robe that trails off. o: skin, coat, head, right, left */
  ghost(m, o) {
    const k = o.coat; m.tube(k, [[.1, .1, -.5, .03], [0, .22, -.3, .15], [0, .45, -.08, .3], [0, .8, 0, .27], [0, 1.08, 0, .25, .7], [0, 1.2, 0, .1]], 8); for (let i = 0; i < 6; i++) m.on('tail', 0, .5, 0, () => m.cone(k, Math.cos(i * 1.05) * .22, .48, Math.sin(i * 1.05) * .2 - .06, .2, .42, [Math.PI + .25, 0, 0]));
    m.both(s => m.on(s < 0 ? 'right' : 'left', s * .24, 1.05, 0, () => { m.tube(k, [[s * .22, 1.08, 0, .1], [s * .4, .92, .16, .11], [s * .36, .82, .42, .15]], 6).ball(o.skin, s * .36, .82, .46, .14); const it = s < 0 ? o.right : o.left; if (it) m.at(s * .36, .82, .5, 1, () => ITEM[it](m, o)); }));
    if (o.tie) m.box(o.tie, 0, .9, .25, .07, .34, .04); if (o.chains) for (let i = 0; i < 7; i++) m.ball(STEEL, Math.cos(i * .5 + .1) * .33, .85 - Math.sin(i * .5 + .1) * .2, .2, .1); topOff(m, o, 0, 1.38, .04, .17 * (o.headBig || 1));
  },
  /** A fat frog sitting. */
  frog(m, o) {
    m.ball(o.skin, 0, .5, -.08, .95, .85, .95).ball(o.belly || '#e8e4a0', 0, .45, .14, .75, .7, .7); m.both(s => { m.on(s < 0 ? 'legA' : 'legB', s * .36, .3, -.1, () => m.ball(o.skin, s * .48, .28, -.1, .36, .44, .62).box(o.skin, s * .5, .07, .24, .28, .12, .5)); m.on(s < 0 ? 'right' : 'left', s * .34, .65, .2, () => { m.tube(o.skin, [[s * .36, .66, .16, .1], [s * .5, .45, .34, .075], [s * .44, .42, .52, .06]], 6).ball(o.skin, s * .44, .42, .54, .15); const it = s < 0 ? o.right : o.left; if (it) m.at(s * .44, .42, .58, 1, () => ITEM[it](m, o)); }); });
    if (o.sac) m.on('jaw', 0, .85, .3, () => m.ball(o.sac, 0, .74, .42, .55, .42, .4)); if (o.tie) m.box(o.tie, 0, .5, .5, .09, .36, .05); topOff(m, { ...o, head: 'frog' }, 0, 1.08, .1, .26);
  },
  /** Long legs, long neck. */
  heron(m, o) {
    m.both(s => m.on(s < 0 ? 'legA' : 'legB', s * .1, .8, -.05, () => m.tube('#d8a040', [[s * .12, .04, .02, .025], [s * .12, .42, -.06, .03], [s * .1, .85, 0, .035]], 4).box('#d8a040', s * .12, .02, .08, .16, .04, .26))); m.tube(o.skin, [[0, .85, -.5, .04], [0, .95, -.22, .2], [0, .98, .06, .23], [0, 1.06, .24, .12]], 8); m.both(s => m.on(s < 0 ? 'wingR' : 'wingL', s * .18, 1.05, 0, () => m.ball(o.belly || '#5a6880', s * .22, .95, -.14, .1, .36, .7)));
    m.on('head', 0, 1.05, .2, () => m.tube(o.skin, [[0, 1.02, .2, .1], [0, 1.24, .32, .07], [0, 1.42, .16, .065], [0, 1.62, .22, .07]], 6)); if (o.tie) m.box(o.tie, 0, 1.02, .33, .07, .26, .04); topOff(m, { ...o, head: 'bird' }, 0, 1.7, .26, .12); m.on('wingR', -.18, 1.05, 0, () => m.at(-.3, .85, .2, 1, () => ITEM[o.right || 'lamp'](m, o)));
  },
  /** A dragon on its hind legs. */
  dragon(m, o) {
    m.both(s => m.on(s < 0 ? 'legA' : 'legB', s * .2, .6, -.05, () => m.tube(o.skin, [[s * .26, .08, .02, .08], [s * .28, .32, -.08, .11], [s * .18, .62, -.02, .18]], 6).box(o.skin, s * .26, .05, .14, .2, .1, .36))); m.tube(o.skin, [[0, .5, -.14, .24], [0, .75, 0, .3], [0, 1.08, .02, .22], [0, 1.32, .16, .13], [0, 1.45, .26, .12]], 8).tube(o.belly, [[0, .52, .06, .16], [0, .78, .15, .21], [0, 1.08, .13, .15]], 6);
    m.on('tail', 0, .5, -.3, () => { m.tube(o.skin, [[0, .55, -.25, .2], [0, .3, -.6, .14], [.1, .16, -1, .08], [.2, .2, -1.35, .02]], 6); for (let i = 0; i < 4; i++) m.cone(o.spike || BONE, .03 * i, .55 - i * .1, -.35 - i * .22, .12, .22, [-.5, 0, 0]); }); wings(m, o, 1.1, -.12, 1.3);
    m.both(s => m.on(s < 0 ? 'right' : 'left', s * .2, 1.02, .08, () => { m.tube(o.skin, [[s * .2, 1.02, .08, .08], [s * .36, .86, .2, .06], [s * .3, .8, .4, .05]], 5); const it = s < 0 ? o.right : o.left; if (it) m.at(s * .3, .8, .42, .9, () => ITEM[it](m, o)); })); topOff(m, { hornc: BONE, ...o, head: 'croc' }, 0, 1.54, .3, .155);
  },
};
function wings(m, o, y, z, s) {
  const c = o.wings, thin = /bug|fly/.test(o.wing || ''); m.both(q => m.on(q < 0 ? 'wingR' : 'wingL', q * .08, y, z, () => {
    if (thin) { m.ball(c, q * .5 * s, y + .12, z - .12, .95 * s, .03, .32 * s, [0, q * .35, q * .25]).ball(c, q * .4 * s, y + .04, z - .3, .7 * s, .03, .24 * s, [0, q * .7, q * .15]); return; }
    for (let i = 0; i < 4; i++) m.box(i % 2 ? c : o.wing2 || c, q * (.2 + i * .17) * s, y + .24 * s - i * .05, z - .08 - i * .03, .2 * s, (.75 - i * .1) * s, .035, [.15, 0, q * (-.2 - i * .16)]);
  }));
}

// ---- the bosses, by dungeon id, bestiary id or rare id: [body, options, size (1 if left out)] ----
const SUIT = '#38405c', RED = '#b83040', FUR = '#f0f2f8', GREEN = '#5f9a3c', SAND = '#d8a860', MUM = '#ddd0a8';
export const BOSSES = {
  // jungle
  'ziggurat-wellness': ['man', { skin: '#c88a5c', coat: '#f0e8d8', robe: 1, trim: '#e07830', hair: '#4a3020', face: 'beard', beard: '#4a3020', hat: ['band', 'halo'], hatc: '#e07830', right: 'drink', left: 'drink' }],
  'monkey-exchange': ['man', { skin: '#6a4428', head: 'monkey', coat: SUIT, shirt: '#fff', tie: GOLD, legs: '#2a3048', tail: '#6a4428', face: 'specs', hat: 'top', right: 'phone', left: 'case', big: 1.2 }],
  'termite-hq': ['bug', { skin: '#c87838', belly: '#f0dcb0', fat: 1.5, head: 'bug', hat: 'crown', tie: RED, right: 'board' }, 1.1],
  'topiary-labyrinth': ['tree', { skin: '#3f8038', belly: '#6ab04a', clipped: 1, hat: 'top', right: 'drink', left: 'fan' }],
  'silent-retreat': ['man', { skin: '#8a7258', head: 'sloth', coat: '#8a5a34', robe: 1, trim: '#c8a070', fat: 1.1, right: 'staff', left: 'lamp', headBig: 1.2 }],
  'frog-pharmacy': ['frog', { skin: '#2878d8', belly: '#f0d840', face: 'specs', hat: 'band', hatc: '#ffffff', tie: RED, right: 'syringe', left: 'drink' }],
  'canopy-towers': ['man', { skin: '#d8a888', coat: '#a83040', trim: GOLD, shirt: '#fff', tie: DARK, legs: '#38283c', hat: 'cap', hatc: '#a83040', face: 'tash', hair: '#5a3420', pads: GOLD, right: 'key', left: 'bell', thin: 1 }, 1.08],
  'anaconda-pipeline': ['snake', { skin: '#4f7a34', belly: '#d8d080', head: 'croc', thick: 1.35, hat: 'hard', face: null, right: 'scroll' }, 1.1],
  'jaguar-temple': ['man', { skin: '#e8a038', belly: '#f8e4b8', head: 'cat', spots: '#4a2814', coat: '#2c2838', shirt: '#b02838', legs: '#2c2838', tail: '#e8a038', face: 'shades', hat: 'bowler', right: 'coin', left: 'case', headBig: 1.15 }],
  'idol-vault': ['golem', { skin: '#c89830', belly: '#9a7020', core: '#30c0a0', head: 'rock', eye: [.4, 2, 1.5], moss: '#5a8a3a', hat: 'nemes', right: 'key' }],
  'mosquito-incubator': ['bug', { skin: '#5a5468', belly: '#c03848', head: 'bug', needle: 1, wings: '#c8e4f4', wing: 'bug', hat: 'band', hatc: '#30c0e0', right: 'phone', tie: '#30c0e0' }],
  'cold-plunge-spa': ['man', { skin: '#b8d8ec', coat: '#f4fbff', robe: 1, trim: '#58b0d8', hair: '#8adcf4', hat: 'ice', eye: ICE, right: 'staff', glow: ICE, left: 'drink' }],
  'astrologer-observatory': ['man', { skin: '#c89878', coat: '#38307c', robe: 1, hat: 'wizard', hatc: '#38307c', face: ['beard', 'specs'], right: 'staff', left: 'orb' }],
  'leafcutter-fulfilment': ['bug', { skin: '#a83c28', belly: '#e88048', head: 'bug', eye: DARK, hat: 'hard', right: 'board', left: 'horn' }],
  'strangler-fig': ['tree', { skin: '#28583a', belly: '#4a8048', bark: '#5a4a40', vines: '#7a6a48', face: 'monocle', hat: null, right: 'gavel', left: 'scroll' }, 1.1],
  'jungle-24': ['bug', { skin: '#e0a860', belly: '#fff0d0', fat: 1.8, head: 'bug', hat: 'crown', right: 'gavel', left: 'case' }, 1.15],
  'rare-jungle-0': ['bug', { skin: '#40384c', belly: '#d02c3c', head: 'bug', needle: 1, wings: '#d8f0f8', wing: 'bug', tie: '#3060c0', right: 'case', left: 'phone' }, 1.1],
  'rare-jungle-1': ['beast', { skin: '#e39a32', belly: '#f6e2b6', head: 'cat', spots: '#43230f', tie: RED, right: 'case', eye: [1.2, 2.2, .3], headBig: 1.1 }, 1.15],
  // swamp
  'croc-firm': ['man', { skin: '#4a7a3a', belly: '#d0d090', head: 'croc', coat: '#30343c', shirt: '#fff', tie: RED, legs: '#30343c', tail: '#4a7a3a', fat: 1.25, big: 1.15, face: null, right: 'gavel', left: 'case' }],
  'bayou-timeshare': ['man', { skin: '#e8b898', coat: '#e05890', legs: '#e05890', shirt: '#fff', hair: '#e8c848', hat: 'bun', face: 'shades', right: 'fan', left: 'board', thin: 1 }],
  'leech-clinic': ['snake', { skin: '#5a2838', belly: '#a04858', mouth: 1, thick: 1.5, hat: 'band', hatc: '#ffffff', right: 'syringe' }],
  'gator-casino': ['man', { skin: '#5a8a48', belly: '#d8d8a0', head: 'croc', coat: '#f0ece0', shirt: '#282430', tie: GOLD, legs: '#f0ece0', tail: '#5a8a48', fat: 1.5, big: 1.25, hat: 'hat', hatc: '#f0ece0', right: 'cards', left: 'bag' }, 1.05],
  'bog-archive': ['blob', { skin: '#5a6a48', belly: '#8a9a58', face: 'specs', hat: 'moss', right: 'scroll', left: 'book' }],
  'peat-mine': ['golem', { skin: '#5a4230', belly: '#3c2c22', core: FIRE, head: 'rock', moss: '#6a8038', hat: 'hard', right: 'pick' }],
  'frog-choir': ['frog', { skin: '#6a8a34', belly: '#e0dc98', sac: '#f0b0a0', tie: '#ffffff', hat: null, face: null, right: 'wand', left: 'book' }, 1.1],
  'granny-hut': ['man', { skin: '#d8c0a0', coat: '#5a3a68', robe: 1, trim: '#8a6a98', hair: '#c8c4c0', hat: ['bun'], face: 'specs', cape: '#3a2a44', right: 'brush', left: 'drink', glow: [.5, 2, .5] }],
  'royal-sewer': ['blob', { skin: '#7a8a30', belly: '#b0b848', hat: 'crown', face: 'monocle', tie: '#6a3080', right: 'staff', left: 'drink' }],
  'drowned-chapel': ['man', { skin: '#7a9a98', coat: '#28303c', robe: 1, trim: '#58808a', shirt: '#fff', head: 'skull', eye: [.3, 1.8, 1.6], hat: 'mitre', hatc: '#38505c', right: 'bell', left: 'bag' }],
  'bullfrog-gym': ['frog', { skin: '#4a8a40', belly: '#e8e0a0', sac: '#f0c0a0', hat: 'band', right: 'weight', face: 'whistle' }, 1.12],
  'heron-hotel': ['heron', { skin: '#8898b0', belly: '#48587a', tie: RED, hat: 'cap', right: 'lamp' }, 1.1],
  'small-claims': ['man', { skin: '#a8b088', coat: '#201c28', robe: 1, trim: '#6a7a40', hat: 'wig', face: 'specs', right: 'gavel', left: 'scales', fat: 1.2 }],
  'wisp-showroom': ['ghost', { skin: [.6, 1.9, 1.6], coat: '#3a8a8a', head: 'flame', eye: [.5, 2, 1.7], tie: GOLD, right: 'horn', left: 'board' }],
  'cryo-bog': ['golem', { skin: '#8ac0d8', belly: '#5a90b0', core: ICE, head: 'rock', eye: ICE, hat: 'ice', right: 'brush' }],
  'swamp-24': ['blob', { skin: '#5aa038', belly: '#9ad850', hat: 'crown', tie: GOLD, right: 'case', left: 'bag' }, 1.15],
  'rare-swamp-0': ['snake', { skin: '#40202c', belly: '#8a3448', mouth: 1, thick: 1.8, hat: 'bowler', right: 'case' }, 1.1],
  'rare-swamp-1': ['golem', { skin: '#7a5a3c', belly: '#5a4028', core: '#c8a050', head: 'rock', moss: '#5a7a34', eye: GLOW, right: null }, 1.2],
  // ruins
  'dungeon-hr': ['man', { skin: '#c8a890', coat: '#4a4a5c', legs: '#2c2c38', shirt: '#fff', tie: '#8a3040', belt: DARK, head: 'hood', eye: FIRE, right: 'axe', left: 'board', fat: 1.2, big: 1.2 }],
  'throne-annex': ['man', { skin: '#e8c0a0', coat: '#8a2848', legs: '#e8e0d0', hair: '#c89040', hat: 'crown', cape: '#c02840', trim: GOLD, face: 'tash', belt: GOLD, right: 'sword', left: 'scroll' }],
  oubliette: ['man', { skin: BONE, coat: '#5a5048', legs: '#5a5048', head: 'skull', ribs: 1, thin: 1, face: 'beard', beard: '#a8a090', glove: BONE, right: 'key', left: 'scroll' }],
  'jousting-academy': ['man', { skin: '#d8b090', coat: STEEL, legs: '#8890a0', head: 'helm', pads: '#c83848', cape: '#3050a0', glove: '#707888', right: 'lance', left: 'book', big: 1.15 }, .95],
  'bell-tower': ['man', { skin: '#c8a080', coat: '#6a5a3c', legs: '#4a3c30', hair: '#a05028', shell: '#6a5a3c', fat: 1.2, big: 1.3, right: 'bell', left: 'bell' }],
  'landlord-crypt': ['man', { skin: '#a8b8a0', coat: '#241c30', robe: 0, legs: '#241c30', shirt: '#e8e0d0', tie: RED, cape: '#5a1c2c', head: 'skull', hat: 'top', right: 'staff', glow: [1.8, .4, .5], left: 'scroll' }, 1.05],
  'armory-outlet': ['man', { skin: '#c89878', coat: '#788090', legs: '#50586a', head: 'helm', pads: STEEL, belt: GOLD, fat: 1.35, big: 1.35, glove: STEEL, right: 'hammer', left: 'sword' }, 1.05],
  'siege-tunnels': ['man', { skin: '#c89870', coat: '#6a4a34', legs: '#4a3a30', hat: 'hard', hatc: '#8a8a90', face: 'beard', beard: '#7a4a28', fat: 1.2, right: 'shovel', left: 'lamp' }],
  'moat-authority': ['man', { skin: '#5a8a88', belly: '#a8c8b0', head: 'frog', coat: '#2c4a5c', legs: '#2c4a5c', shirt: '#fff', tie: '#d8a030', hat: 'cap', right: 'staff', glow: ICE, left: 'board', headBig: .95 }],
  'royal-archive': ['ghost', { skin: '#d8d4e8', coat: '#8a80a8', head: 'skull', face: ['specs', 'beard'], hat: 'wig', right: 'book', left: 'scroll' }],
  'wizard-tower': ['man', { skin: '#e0b898', coat: '#7a2c78', robe: 1, hat: 'wizard', hatc: '#7a2c78', face: ['beard', 'monocle'], fat: 1.25, right: 'staff', glow: [1.6, .6, 2.2], left: 'book' }],
  'catacomb-kitchens': ['man', { skin: '#c8b8a0', coat: '#f0ece4', legs: '#50505c', head: 'skull', hat: 'chef', scarf: RED, fat: 1.5, big: 1.2, right: 'cleaver', left: 'ladle' }, 1.05],
  'ice-cellar': ['man', { skin: '#a8d0e8', coat: '#30384c', legs: '#30384c', shirt: '#e8f4ff', tie: '#5a1c34', eye: ICE, hair: '#d8f0ff', hat: 'ice', face: 'tash', right: 'drink', glow: '#7a1c34', left: 'key' }],
  'tax-keep': ['man', { skin: '#c8b098', coat: '#2c4a34', legs: '#2c3c30', shirt: '#fff', tie: GOLD, hat: 'top', hatc: '#2c4a34', face: 'monocle', hair: '#888', thin: 1, right: 'bag', left: 'scales' }, 1.08],
  'mandatory-fun': ['man', { skin: '#f0e8e0', coat: '#c02848', legs: '#30a058', scarf: GOLD, hat: 'jester', eye: FIRE, thin: 1, right: 'wand', glow: [2, .5, 1.6], left: 'horn' }],
  'castle-24': ['man', { skin: '#c0a088', coat: '#3c3850', legs: '#2c283c', head: 'helm', metal: '#585470', hat: 'crown', cape: '#8a1c34', pads: GOLD, belt: GOLD, eye: FIRE, big: 1.35, fat: 1.2, right: 'sword', left: 'scroll' }, 1.15],
  'rare-castle-0': ['man', { skin: '#c0a088', coat: STEEL, legs: '#707890', head: 'helm', hat: 'horns', pads: GOLD, cape: '#3a6a3a', big: 1.2, right: 'sword', left: 'coin' }],
  'rare-castle-1': ['man', { skin: '#a898b8', coat: '#201c2c', robe: 1, trim: RED, head: 'hood', eye: [2, .4, .4], hat: null, right: 'hammer', metal: RED, left: 'scroll' }],
  // mountain
  'yeti-pension': ['man', { skin: FUR, head: 'yeti', coat: FUR, legs: FUR, shirt: '#fff', tie: '#3060a8', fat: 1.5, big: 1.6, face: 'specs', shoe: '#7fa8c8', right: 'case', left: 'board', headBig: 1.15 }, 1.1],
  'glacier-hotel': ['man', { skin: '#c0dcec', coat: '#20242c', legs: '#20242c', shirt: '#fff', tie: DARK, eye: ICE, hair: '#20242c', face: 'tash', thin: 1, right: 'bell', left: 'board', hat: 'ice' }],
  'goat-monastery': ['man', { skin: '#e8e0d0', belly: '#fff', head: 'goat', coat: '#d07830', robe: 1, trim: '#a83c28', hat: 'halo', right: 'staff', left: 'scroll', headBig: 1.1 }],
  'dwarf-mine': ['man', { skin: '#d8a080', coat: '#7a4a2c', legs: '#4a3a34', belt: GOLD, hat: 'horns', face: 'beard', beard: '#d86c28', hair: '#d86c28', fat: 1.5, big: 1.4, headBig: 1.35, right: 'pick', left: 'bag' }, .9],
  'doomsday-bunker': ['man', { skin: '#d8a888', coat: '#5a6640', legs: '#4a4c38', shirt: '#38402c', hat: 'hat', hatc: '#5a6640', face: 'beard', beard: '#6a5040', belt: DARK, big: 1.15, right: 'axe', left: 'lamp' }],
  'echo-caverns': ['ghost', { skin: '#c8c0e8', coat: '#58508a', head: 'skull', eye: [1.2, .7, 2.2], hat: 'phones', tie: GOLD, right: 'horn', left: 'horn' }],
  'frost-giant-gym': ['man', { skin: '#7ab0d8', coat: '#7ab0d8', shirt: '#d03848', legs: '#d03848', shoe: '#fff', hat: 'band', hair: '#e8f4ff', face: 'beard', beard: '#e8f4ff', eye: ICE, fat: 1.3, big: 1.9, right: 'weight' }, 1.15],
  'thin-air-oracle': ['ghost', { skin: '#a0b8e0', coat: '#e8e4f4', head: 'hood', eye: ICE, right: 'orb', left: 'orb', glow: [.7, 1.4, 2.2] }],
  'crystal-labyrinth': ['golem', { skin: '#c070d8', belly: '#80c8f0', gem: 1, core: [2, .8, 2], head: 'gem', eye: GLOW, right: 'orb' }],
  'meltwater-tunnels': ['blob', { skin: '#58b0e0', belly: '#c0ecff', hat: 'top', face: 'monocle', tie: '#203868', right: 'bag', left: 'staff', glow: ICE }],
  'sky-tram': ['man', { skin: '#d8a888', coat: '#2c4a88', legs: '#2c3458', shirt: '#fff', tie: RED, hat: 'cap', hatc: '#2c4a88', face: 'tash', hair: '#2c2428', belt: GOLD, right: 'lamp', left: 'scroll' }],
  'apres-ski': ['man', { skin: '#e8b090', coat: '#b83040', legs: '#3c3040', scarf: '#f0f0e8', hair: '#e8c870', face: 'beard', beard: '#e8c870', hat: 'band', fat: 1.35, big: 1.2, right: 'mug', left: 'mug' }],
  'wyrm-holiday-home': ['dragon', { skin: '#5890c8', belly: '#d8eefc', wings: '#88b8e0', wing2: '#6aa0d0', eye: ICE, hat: 'horns', right: 'key', left: 'board' }],
  'summit-office': ['golem', { skin: '#80808c', belly: '#5c5c68', core: ICE, head: 'rock', hat: 'ice', face: null, right: 'case' }, 1.12],
  'hermit-cave': ['man', { skin: '#c8a080', coat: '#7a6a54', robe: 1, trim: '#5a4c3c', hair: '#a8a098', face: 'beard', beard: '#a8a098', cape: '#5a4c3c', right: 'staff', left: 'lamp', headBig: 1.15 }],
  'mountain-24': ['dragon', { skin: '#98c8e8', belly: '#f0faff', wings: '#c0e0f4', wing2: '#a0d0f0', eye: GLOW, hat: ['horns', 'ice'], right: 'bag' }, 1.25],
  'rare-mountain-0': ['beast', { skin: '#f0ece0', belly: '#fff', head: 'goat', hat: 'bowler', paw: DARK, eye: FIRE, headBig: 1.1 }, 1.1],
  'rare-mountain-1': ['man', { skin: '#a8b0c0', coat: '#303848', legs: '#303848', shirt: '#fff', tie: RED, face: 'specs', hat: 'bowler', big: 1.5, glove: '#e8c0a0', right: 'board', left: null }],
  // desert
  'desert-24': ['man', { skin: BONE, coat: '#e8dcb8', legs: '#e8dcb8', head: 'skull', hat: 'nemes', ribs: 0, belt: GOLD, pads: GOLD, cape: '#2f5aa0', trim: GOLD, right: 'staff', left: 'sword', big: 1.2, thin: .8 }, 1.15],
  'mirage-mall': ['man', { skin: '#c88a5c', coat: '#3c5078', legs: '#2c3448', shirt: GOLD, hat: 'cap', face: ['shades', 'tash'], belt: DARK, fat: 1.45, big: 1.2, right: 'lamp', left: 'phone' }],
  'scorpion-seminar': ['bug', { skin: '#c89838', belly: '#8a5c20', sting: 1, claws: 1, head: 'bug', eye: DARK, tie: '#30a0c0', left: 'board' }, 1.1],
  'sphinx-compliance': ['beast', { skin: SAND, belly: '#ecd0a0', head: 'bigcat', hair: null, wings: '#d8a850', wing2: '#b07838', right: null, saddle: '#2f5aa0', headBig: 1 }, 1.15],
  'oasis-water-rights': ['man', { skin: '#d8a078', coat: '#e8f0f0', robe: 1, trim: '#30a0c8', hat: 'turban', hatc: '#58b8d8', face: 'tash', fat: 1.5, right: 'drink', glow: '#58c0f0', left: 'bag' }],
  'sandcastle-casino': ['man', { skin: '#b87848', coat: '#a02c58', legs: '#282030', shirt: '#fff', tie: GOLD, hat: 'crown', face: 'shades', cape: GOLD, right: 'cards', left: 'bag' }],
  'mummy-spa': ['man', { skin: MUM, coat: MUM, legs: MUM, head: 'wrap', scarf: '#58b0a0', eye: [.4, 2, 1.2], right: 'scroll', left: 'drink' }],
  'buried-sphinx': ['beast', { skin: '#c09050', belly: '#e0c088', head: 'bigcat', low: 1, face: 'specs', tie: RED, headBig: .95 }],
  'founder-tomb': ['man', { skin: MUM, coat: '#30384c', shirt: '#30384c', legs: MUM, head: 'wrap', hat: 'nemes', eye: GLOW, right: 'phone', left: 'staff' }],
  'midnight-bazaar': ['man', { skin: '#8a5a3c', coat: '#382860', robe: 1, hat: 'turban', hatc: '#8a3898', face: 'beard', beard: '#241c20', eye: GLOW, right: 'lamp', left: 'bag' }],
  'beetle-bank': ['bug', { skin: '#282c48', belly: GOLD, shell: '#2c6a88', head: 'bug', eye: GLOW, hat: 'bowler', tie: GOLD, right: 'coin', left: 'case', fat: 1.2 }, 1.05],
  'obelisk-mobility': ['man', { skin: '#c89850', belly: '#ecd8a8', head: 'cat', coat: '#f0ece0', legs: '#282430', shirt: '#d04050', hat: 'band', hatc: GOLD, belt: GOLD, thin: 1, tail: '#c89850', right: 'pick', left: 'phone' }],
  'glass-labyrinth': ['golem', { skin: '#a8e8e0', belly: '#e8b870', gem: 1, core: GLOW, head: 'gem', eye: [2, 2, .6], right: 'staff', glow: FIRE }],
  'haunted-caravanserai': ['ghost', { skin: '#a8c8b8', coat: '#4a7a70', head: 'skull', hat: 'turban', hatc: '#d8d0b8', chains: 1, right: 'lamp', left: 'key' }],
  'sandworm-leasehold': ['snake', { skin: '#c88a5c', belly: '#f0c8a0', mouth: 1, thick: 1.7, hat: 'top', right: 'scroll' }, 1.15],
  'rare-desert-0': ['bug', { skin: '#a83c58', belly: '#e88098', sting: 1, claws: 1, head: 'bug', eye: '#30202c', face: 'specs' }, 1.2],
  'rare-desert-1': ['beast', { skin: '#e8c070', belly: '#f8e4b8', head: 'bigcat', wings: '#f0d890', wing2: '#c89848', face: 'specs', right: 'case' }, 1.1],
  // hell
  'ember-clubhouse': ['man', { skin: '#a83428', coat: '#f0e8d0', legs: '#5a2c2c', shirt: '#5a2c2c', tie: GOLD, eye: GLOW, hat: ['horns'], hornc: DARK, hair: '#241418', face: 'specs', tail: '#a83428', right: 'board', left: 'bell' }],
  'model-home': ['man', { skin: '#e8d8d0', coat: '#d8c8b8', legs: '#f0e8e0', scarf: '#c86878', head: 'hood', eye: FIRE, thin: 1, right: 'fan', left: 'lamp' }, 1.08],
  'presentation-centre': ['man', { skin: '#b03828', coat: '#282028', legs: '#282028', shirt: '#fff', tie: FIRE, hat: 'horns', hornc: GOLD, eye: FIRE, hair: '#181014', face: 'tash', cape: '#701c1c', big: 1.2, right: 'scroll', left: 'case' }, 1.1],
  'storage-units': ['golem', { skin: '#6a3c30', belly: '#3c2420', core: FIRE, head: 'flame', eye: FIRE, right: 'key', left: 'scroll' }, 1.05],
  'eighteenth-hole': ['man', { skin: BONE, coat: '#38683c', legs: '#e8d898', head: 'skull', eye: FIRE, hat: 'cap', hatc: '#f0f0e8', shirt: '#fff', thin: 1, right: 'club', left: 'board' }],
  'hell-19': ['man', { skin: '#c84830', coat: '#f0a060', legs: '#e8e0c8', shirt: '#fff', hat: ['horns', 'crown'], hornc: DARK, eye: GLOW, face: 'shades', fat: 1.7, big: 1.5, tail: '#c84830', right: 'gavel', left: 'board' }, 1.15],
};

/** Which model a monster wears, if it has one. */
export const bossId = m => (m.dboss && BOSSES[m.dboss] ? m.dboss : BOSSES[m.rare] ? m.rare : BOSSES[m.id] ? m.id : null);
/** How each body gets about (GAITS in monmotion.js), whatever the creature under the name would do. */
const GAIT = { man: 'walk', beast: 'stalk', bug: 'scuttle', snake: 'slither', blob: 'ooze', tree: 'lumber', golem: 'lumber', ghost: 'float', frog: 'stalk', heron: 'walk', dragon: 'lumber' };
const built = new Map();
/** { model: its geometry, ay: its height in art pixels, as a sprite has (26 to a world unit) }, or null. */
export function bossModel(m) {
  const id = bossId(m); if (!id) return null; let b = built.get(id); if (b) return b;
  const [body, o, s = 1] = BOSSES[id], k = kit(id.length * 7 + id.charCodeAt(0)); k.at(0, 0, 0, s * 1.05, () => BODY[body](k, o)); const g = k.done();
  built.set(id, b = { id, model: g, ay: g.boundingBox.max.y * 26, body, gait: o.wing === 'bug' ? 'buzz' : GAIT[body] }); return b;
}

/** Its material: painted, faceted, and with an angle for every joint in uA. */
export function bossMaterial() {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide, transparent: true, emissive: 0xffffff, forceSinglePass: true }), uA = { value: Array.from({ length: 10 }, () => new THREE.Vector3()) };
  m.userData.uA = uA.value;
  m.onBeforeCompile = s => {
    s.uniforms.uA = uA;
    s.vertexShader = 'attribute vec4 aJoint; uniform vec3 uA[10];\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
{ vec3 a = uA[int(aJoint.w + .5)], q = transformed - aJoint.xyz, S = sin(a), K = cos(a); q.yz = mat2(K.x, S.x, -S.x, K.x) * q.yz; q.xz = mat2(K.y, -S.y, S.y, K.y) * q.xz; q.xy = mat2(K.z, S.z, -S.z, K.z) * q.xy; transformed = aJoint.xyz + q; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= vColor.rgb; if (max(vColor.r, max(vColor.g, vColor.b)) > 1.25) totalEmissiveRadiance += vColor.rgb * .6;');
  };
  return m;
}

/** Turn its joints. walk: the gait's phase, go: 0..1 how much it is walking, coil: 0..1 drawn back for a blow, hit: 0..1 the blow landing, roar: 0..1, limp: 0..1 dazed. */
export function moveBoss(A, body, now, walk, go, coil, hit, roar, limp) {
  const s = Math.sin(walk) * go, t = now / 1000, idle = Math.sin(t * 2.1) * (1 - limp), arm = -2.5 * coil - .7 * hit * (1 - coil) - 1.2 * roar;
  const L = body === 'frog' ? .2 : .62; A[1].set(L * s, 0, 0); A[2].set(-L * s, 0, 0);
  A[3].set(-.45 * s + .05 * idle + arm + .25 * limp, 0, -.35 * roar - .1 * coil); A[4].set(.45 * s - .05 * idle + arm * (body === 'man' ? .45 : 1) + .25 * limp, 0, .35 * roar + .1 * coil);
  A[5].set(.1 * idle - .3 * coil + (body === 'bug' ? .5 * hit : 0), .4 * Math.sin(t * 2.6 + 1) * (.5 + .5 * go), 0); A[6].set(.1 + .08 * idle + .6 * Math.max(roar, coil * .6), 0, 0);
  const f = body === 'bug' ? .5 * Math.sin(t * 60) : .12 * idle + .5 * roar + .35 * coil; A[7].set(0, 0, -f); A[8].set(0, 0, f);
  A[9].set(.04 * idle - .25 * coil + .25 * hit - .3 * roar + .35 * limp, .12 * Math.sin(t * .9) * (1 - coil) * (1 - limp), .1 * limp * Math.sin(t * 1.7));
}
