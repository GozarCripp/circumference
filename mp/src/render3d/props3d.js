// render3d/props3d.js — cacti, pillars, ferns, doors and the like as real models, built from tubes, boxes and leaves.
// Every model is one geometry with its colours painted on, so each kind is a single instanced draw call.
// Red above 1.4 glows (embers). Heights are in world units: a wall is 1.9, the hero about 1.4.
import * as THREE from '../../../vendor/three.module.min.js';
import { patch, hashc } from './mats.js';
import { PSX } from './psx.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), C = new THREE.Color(), TAU = Math.PI * 2;
/** A model under construction. */
let plain = false;                                     // building for phones (medium and low): the same outlines from fewer triangles
function model(seed) {
  const pos = [], col = [], idx = []; let n = 0;
  const rnd = (a = 0, b = 1) => a + (b - a) * hashc(n++, seed, 61);
  const vert = (p, c, k = 1) => { pos.push(p.x, p.y, p.z); C.set(c); if (Array.isArray(c)) C.setRGB(...c); col.push(C.r * k, C.g * k, C.b * k); };
  const m = {
    rnd,
    /** Tube through points [x, y, z, radius]; `rib(angle)` shapes its cross-section, `top(angle)` lifts its last ring. */
    tube(pts, c, { sides = 10, rib = () => 1, shade = () => 1, top = () => 0 } = {}) {
      if (PSX) sides = Math.max(Math.min(sides, 4), sides >> 2); else if (plain) sides = Math.max(Math.min(sides, 5), sides >> 1);
      const P = pts.map(p => V(p[0], p[1], p[2])), at = pos.length / 3; let s = V(1, 0, 0);
      P.forEach((p, i) => {
        const d = P[Math.min(i + 1, P.length - 1)].clone().sub(P[Math.max(0, i - 1)]).normalize();
        s = s.clone().addScaledVector(d, -s.dot(d)).normalize(); const t = V().crossVectors(d, s);
        for (let j = 0; j < sides; j++) { const a = j / sides * TAU, r = pts[i][3] * rib(a); vert(p.clone().addScaledVector(s, Math.cos(a) * r).addScaledVector(t, Math.sin(a) * r).add(V(0, i === P.length - 1 ? top(a) : 0, 0)), c, shade(a, i / (P.length - 1))); }
      });
      for (let i = 0; i < P.length - 1; i++) for (let j = 0; j < sides; j++) { const a = at + i * sides + j, b = at + i * sides + (j + 1) % sides; idx.push(a, b, a + sides, b, b + sides, a + sides); }
      const e = pos.length / 3, last = e - sides; vert(P[P.length - 1], c, shade(0, 1)); for (let j = 0; j < sides; j++) idx.push(last + j, last + (j + 1) % sides, e);
      return m;
    },
    /** Any three.js geometry, moved into place. */
    put(g, c, x, y, z, { r = [0, 0, 0], s = [1, 1, 1], k = 1 } = {}) {
      const M = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), V(...s)), at = pos.length / 3, p = g.attributes.position;
      for (let i = 0; i < p.count; i++) vert(V().fromBufferAttribute(p, i).applyMatrix4(M), c, k);
      if (g.index) for (const i of g.index.array) idx.push(at + i); else for (let i = 0; i < p.count; i++) idx.push(at + i);
      return m;
    },
    box: (c, x, y, z, w, h, d, r) => m.put(new THREE.BoxGeometry(w, h, d), c, x, y, z, { r }),
    ball: (c, x, y, z, w, h, d, r) => m.put(new THREE.SphereGeometry(.5, PSX ? 5 : plain ? 7 : 12, PSX ? 3 : plain ? 5 : 8), c, x, y, z, { r, s: [w, h, d] }),
    /** A pointed leaf along an arc: from (x, y, z) in direction a, `len` long, rising then drooping. */
    leaf(c, x, y, z, a, len, wide, rise, droop, tip = c) {
      const at = pos.length / 3, S = plain ? (len < .2 ? 1 : 3) : len < .2 ? 2 : 5, dx = Math.cos(a), dz = Math.sin(a);
      for (let i = 0; i <= S; i++) { const t = i / S, q = V(x + dx * len * t, y + rise * t - droop * t * t, z + dz * len * t), w = wide * Math.sin(Math.min(1, t * 1.25 + .2) * Math.PI) ** .8 || 0; for (const e of [-1, 1]) vert(q.clone().add(V(-dz * w * e, w * .35, dx * w * e)), t > .6 ? tip : c, .55 + .5 * t); }
      for (let i = 0; i < S; i++) { const q = at + i * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
      return m;
    },
    done() {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
      return g;
    },
  };
  return m;
}

const RIBS = 8, ribbed = { sides: 32, rib: a => .93 + .1 * Math.abs(Math.cos(a * RIBS / 2)), shade: a => .7 + .36 * Math.abs(Math.cos(a * RIBS / 2)) ** .7 };          // plump lobes
const dome = (x, z, y0, y1, r) => [...[0, .25, .5, .75].map(t => [x, y0 + (y1 - y0 - r) * t, z, r * (.82 + .2 * Math.sin(t * 3.4))]), ...[0, .25, .45, .65, .8, .92, 1].map(t => [x, y1 - r + r * Math.sin(t * Math.PI / 2), z, Math.max(.01, r * Math.cos(t * Math.PI / 2))])];
const GREEN = '#4c8a3c';
function spines(m, x, z, y0, y1, r) { for (let i = 0; i < 16; i++) { const a = Math.round(m.rnd(0, RIBS)) / RIBS * TAU, y = m.rnd(y0, y1); m.put(new THREE.ConeGeometry(.01, .06, 4), '#efe3b8', x + Math.cos(a) * r * 1.16, y, z + Math.sin(a) * r * 1.16, { r: [0, -a, -1.4] }); } }
function bloom(m, x, y, z, s) { for (let i = 0; i < 7; i++) m.leaf('#d63f86', x, y, z, i / 7 * TAU, s, s * .3, s * .9, s * .5, '#ff9ac8'); m.ball('#ffd76a', x, y + s * .35, z, s * .5, s * .5, s * .5); }
function arm(m, a, y, up, r) {
  const d = [Math.cos(a), Math.sin(a)], p = []; for (let i = 0; i <= 5; i++) { const t = i / 5 * Math.PI / 2; p.push([d[0] * (.14 + .36 * Math.sin(t)), y + .2 * (1 - Math.cos(t)), d[1] * (.14 + .36 * Math.sin(t)), r]); }
  const [x, , z] = p[5]; m.tube([...p, ...dome(x, z, y + .24, y + .2 + up, r)], GREEN, ribbed); spines(m, x, z, y + .3, y + up, r);
}
const planks = (m, x0, w, h, z, k) => { for (let i = 0; i < 5; i++) m.box(['#6e4a2c', '#7a5433', '#63422a'][i % 3], x0 + (i + .5) * w / 5, h / 2, z, w / 5 - .012, h, .07); for (const y of [.3, h - .3]) m.box('#33313a', x0 + w / 2, y, z, w + .01, .08, .1); for (const s of [-1, 1]) m.put(new THREE.TorusGeometry(.055, .014, 6, 12), k, x0 + w * .82, h * .48, z + .065 * s); };
const frame = m => { for (const s of [-1, 1]) m.box('#6a625c', s * .46, .95, 0, .1, 1.9, .24); m.box('#6a625c', 0, 1.83, 0, 1.02, .14, .24); };

const MAKE = {
  cactus(v) {
    const m = model(v * 7 + 1);
    if (v === 2) { m.tube(dome(0, 0, -.05, .62, .34), '#4a8446', ribbed); spines(m, 0, 0, .1, .5, .34); bloom(m, 0, .6, 0, .14); m.tube(dome(.42, .18, -.05, .3, .17), GREEN, ribbed); return m.done(); }
    if (v === 3) { for (const [x, y, z, s, a] of [[0, .3, 0, .62, .1], [-.2, .72, .02, .46, .5], [.22, .74, -.04, .5, -.45], [.3, 1.12, 0, .36, -.2], [-.34, 1.06, .04, .34, .3], [.02, .98, .06, .34, 0]]) { m.ball('#5b9448', x, y, z, s * .86, s, .24, [0, 0, a]); m.ball('#d8447a', x - Math.sin(a) * s * .5, y + s * .52, z, .08, .12, .08); } return m.done(); }
    const h = v ? 1.6 : 1.95; m.tube(dome(0, 0, -.05, h, .27), GREEN, ribbed); spines(m, 0, 0, .15, h - .25, .27);
    arm(m, .3, .5, .72, .165); if (!v) arm(m, 3.3, .8, .55, .15); bloom(m, 0, h - .03, 0, .15); return m.done();
  },
  pillar(v) {
    const m = model(v * 5 + 2), W = '#cdc6b6', h = [2.0, 2.0, .95, 1.35][v], broken = v > 1;
    // soft drums and cushions, a shaft that swells in the middle, eight gentle flutes
    m.tube([[0, -.04, 0, .44], [0, .05, 0, .45], [0, .11, 0, .42], [0, .13, 0, .36]], '#b7af9f', { sides: 32 }).tube([[0, .11, 0, .33], [0, .15, 0, .385], [0, .2, 0, .395], [0, .25, 0, .37], [0, .29, 0, .3]], W, { sides: 32 });
    const a0 = m.rnd(0, 6), jag = a => .12 * Math.sin(a + a0) + .04 * Math.sin(a * 3 + a0), f = a => Math.abs(Math.cos(a * 4)) ** .8;
    m.tube([0, .15, .3, .45, .6, .75, .9, 1].map(t => [0, .26 + (h - .26) * t, 0, .27 + .055 * Math.sin(t * 2.6 + .3) - .05 * t]), W, { sides: 48, rib: a => .93 + .07 * f(a), shade: (a, t) => (.74 + .28 * f(a)) * (.75 + .25 * Math.min(1, t * 3)), top: broken ? jag : undefined });
    if (!broken) m.tube([[0, h - .04, 0, .27], [0, h, 0, .34], [0, h + .05, 0, .36], [0, h + .1, 0, .33]], W, { sides: 32 }).tube([[0, h + .08, 0, .36], [0, h + .12, 0, .44], [0, h + .2, 0, .46], [0, h + .26, 0, .43], [0, h + .28, 0, .36]], '#d8d2c4', { sides: 32 });
    else for (let i = 0; i < 6; i++) { const a = m.rnd(0, 6.28), q = m.rnd(.08, .17); m.ball('#bdb5a4', Math.cos(a) * .52, .04, Math.sin(a) * .52, q * 1.3, q, q * 1.1); }
    if (v % 2) for (let i = 0; i < 60; i++) { const t = i / 60, a = t * 9 + m.rnd(-.3, .3), y = t * (h - .1); m.leaf('#2f6a30', Math.cos(a) * .31, y, Math.sin(a) * .31, a + m.rnd(-.7, .7), m.rnd(.1, .17), .06, .02, .07, '#5fa548'); }
    return m.done();
  },
  bush(v) {
    const m = model(v * 3 + 3);
    if (PSX) {                                         // seven broad leaves in place of hundreds of small ones
      for (let i = 0; i < 7; i++) m.leaf('#2f7030', 0, 0, 0, i * 2.4 + m.rnd(-.2, .2), m.rnd(.32, .55), .1, m.rnd(.3, .6), m.rnd(.2, .45), '#79b84a');
      if (v === 1) for (let i = 0; i < 4; i++) m.put(new THREE.OctahedronGeometry(.05), '#ff7ac0', m.rnd(-.25, .25), m.rnd(.2, .32), m.rnd(-.25, .25));
      return m.done();
    }
    for (let i = 0; i < (plain ? 11 : 15); i++) {
      const Q = plain ? 6 : 8, a = i * 2.4 + m.rnd(-.2, .2), L = m.rnd(.32, .55), up = m.rnd(.3, .6), dr = m.rnd(.2, .45);
      for (let q = 1; q < Q; q++) { const t = q / Q, x = Math.cos(a) * L * t, z = Math.sin(a) * L * t, y = up * t - dr * t * t; for (const s of [-1, 1]) m.leaf('#2f7030', x, y, z, a + s * 1.05, .17 * (1 - t * .75), plain ? .036 : .024, .02, .03, '#79b84a'); }
      m.leaf('#3a6a2c', 0, 0, 0, a, L, .008, up, dr);
    }
    if (v === 1) for (let i = 0; i < 4; i++) bloom(m, m.rnd(-.25, .25), m.rnd(.2, .32), m.rnd(-.25, .25), .05);
    return m.done();
  },
  reed(v) {
    const m = model(v * 3 + 4);
    if (PSX) {
      for (let i = 0; i < 6; i++) m.leaf('#5c7a34', m.rnd(-.22, .22), 0, m.rnd(-.22, .22), m.rnd(0, 6.28), m.rnd(.1, .3), .035, m.rnd(.6, 1.15), m.rnd(0, .25), '#a3b654');
      for (let i = 0; i < 2 + v % 2; i++) { const x = m.rnd(-.2, .2), z = m.rnd(-.2, .2), h = m.rnd(.8, 1.1); m.box('#8a9a4a', x, h / 2, z, .02, h, .02).box('#5e3a20', x, h + .08, z, .06, .18, .06); }
      return m.done();
    }
    for (let i = 0; i < (plain ? 10 : 16); i++) m.leaf('#5c7a34', m.rnd(-.22, .22), 0, m.rnd(-.22, .22), m.rnd(0, 6.28), m.rnd(.1, .3), .018, m.rnd(.6, 1.15), m.rnd(0, .25), '#a3b654');
    for (let i = 0; i < 3 + v % 2; i++) { const x = m.rnd(-.2, .2), z = m.rnd(-.2, .2), h = m.rnd(.8, 1.1), k = m.rnd(-.06, .06); m.tube([[x, 0, z, .012], [x + k, h, z, .009]], '#8a9a4a', { sides: 5 }).tube([[x + k, h - .02, z, .01], [x + k, h, z, .034], [x + k, h + .16, z, .034], [x + k, h + .18, z, .008], [x + k, h + .26, z, .004]], '#5e3a20', { sides: 8 }); }
    return m.done();
  },
  stump(v) {
    const m = model(v + 5), f = a => 1 + .12 * Math.sin(a * 5 + v) + .06 * Math.sin(a * 11);
    m.tube([[0, -.03, 0, .4], [0, .06, 0, .29], [0, .18, 0, .24], [0, .34, 0, .235]], '#6a4a30', { sides: 30, rib: f, shade: a => .75 + .3 * Math.abs(Math.sin(a * 8)) });
    for (let i = 0; i < 4; i++) m.tube([[0, .335, 0, .22 - i * .05], [0, .345 + i * .003, 0, .215 - i * .05]], i % 2 ? '#a57c4e' : '#d0a670', { sides: 30, rib: f }); return m.done();
  },
  chest() {
    const m = model(6), G = '#c79a3c'; m.box('#6e4526', 0, .18, 0, .66, .34, .42);
    for (const x of [-.26, 0, .26]) m.box(G, x, .17, 0, .05, .34, .44);
    m.box('#140d0a', 0, .352, 0, .58, .004, .34); return m.done();                        // the dark inside
  },
  /** The parts that move (parts3d.js), each built round its hinge: the chest's lid, a door's leaf and lock, the spikes; and dust. */
  lid() {
    const m = model(16), G = '#c79a3c'; m.put(new THREE.CylinderGeometry(.21, .21, .66, 18, 1, false, 0, Math.PI), '#7d5230', 0, 0, .21, { r: [0, 0, Math.PI / 2] });
    for (const x of [-.26, 0, .26]) m.put(new THREE.CylinderGeometry(.22, .22, .05, 18, 1, false, 0, Math.PI), G, x, 0, .21, { r: [0, 0, Math.PI / 2] });
    for (const s of [-1, 1]) m.box(G, 0, .012, .21 + s * .205, .68, .035, .03).box(G, s * .325, .012, .21, .03, .035, .42);
    return m.box('#e8c25a', 0, -.03, .435, .11, .14, .03).box('#1c1410', 0, -.04, .453, .025, .05, .01).done();
  },
  leaf() { const m = model(8); planks(m, 0, .82, 1.76, 0, '#d8a93c'); return m.done(); },
  lock() { return model(7).box('#d8a93c', 0, 0, 0, .14, .14, .05).box('#1c1410', 0, -.01, .03, .03, .06, .01).put(new THREE.TorusGeometry(.045, .012, 6, 12, Math.PI), '#b8bcc4', 0, .07, 0).done(); },
  spikes() { const m = model(11); for (let i = 0; i < 9; i++) m.put(new THREE.ConeGeometry(.04, .42, 7), i % 4 ? '#b8bcc4' : '#8a4a44', (i % 3 - 1) * .26, .22, (Math.floor(i / 3) - 1) * .26); return m.done(); },
  puff() { return model(17).ball('#b9ad9c', 0, 0, 0, 1, .8, 1).done(); },
  dlock() { const m = model(7); frame(m); return m.done(); },
  dopen() { return MAKE.dlock(); },
  dkey() { const m = model(9), G = [1.35, .85, .2]; m.put(new THREE.TorusGeometry(.09, .025, 8, 20), G, 0, .62, 0).box(G, 0, .4, 0, .035, .3, .035).box(G, .05, .3, 0, .08, .035, .03).box(G, .045, .37, 0, .06, .03, .03); return m.done(); },
  trap() { return model(10).box('#a08a62', 0, .008, 0, .84, .03, .84).done(); },
  trapd() { const m = model(11).box('#5a4a36', 0, .008, 0, .84, .03, .84); for (let i = 0; i < 9; i++) m.put(new THREE.CylinderGeometry(.055, .055, .004, 9), '#17100c', (i % 3 - 1) * .26, .025, (Math.floor(i / 3) - 1) * .26); return m.done(); },
  pdoor() {
    const m = model(12), S = '#c7a86a', G = [1.3, .95, .35]; for (const s of [-1, 1]) m.box(S, s * .42, .75, 0, .22, 1.5, .5).box(G, s * .42, .12, 0, .24, .05, .52).box(G, s * .42, 1.35, 0, .24, .05, .52);
    m.box(S, 0, 1.6, 0, 1.2, .24, .6).box(S, 0, 1.76, 0, .9, .12, .5).box('#0b0614', 0, .74, 0, .64, 1.48, .1).put(new THREE.CylinderGeometry(.11, .11, .05, 24), G, 0, 1.6, .31, { r: [Math.PI / 2, 0, 0] }); return m.done();
  },
  /** 0 a torch on a wall bracket (the wall is at z = 0, the room in front); 1 a standing brazier. The flames are fire3d.js's. */
  torch(v) {
    const m = model(14), I = '#3c363e';
    if (!v) {
      m.box(I, 0, 1.32, .02, .13, .34, .05).tube([[0, 1.22, .03, .022], [0, 1.2, .14, .022], [0, 1.27, .2, .022]], I, { sides: 7 });
      m.tube([[0, 1.12, .17, .028], [0, 1.45, .225, .038], [0, 1.52, .235, .055]], '#6a4426', { sides: 9 }).tube([[0, 1.44, .225, .05], [0, 1.47, .23, .068], [0, 1.53, .235, .075], [0, 1.56, .24, .06]], I, { sides: 12 });
      return m.done();
    }
    for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + .5; m.tube([[Math.cos(a) * .3, 0, Math.sin(a) * .3, .035], [Math.cos(a) * .1, .4, Math.sin(a) * .1, .028], [Math.cos(a) * .22, .78, Math.sin(a) * .22, .028]], I, { sides: 7 }); }
    m.tube([[0, .62, 0, .1], [0, .68, 0, .24], [0, .8, 0, .31], [0, .84, 0, .33], [0, .84, 0, .28], [0, .78, 0, .2]], I, { sides: 20 });
    for (let i = 0; i < 9; i++) { const a = i * 2.4; m.ball(i % 2 ? '#2a1c18' : [1.7, .4, .08], Math.cos(a) * .15, .82, Math.sin(a) * .15, .13, .09, .12); }
    return m.done();
  },
  /** An iron grate over a floor vent. */
  vent() {
    const m = model(15), I = '#4a4248'; for (const e of [-1, 1]) m.box(I, e * .44, .02, 0, .1, .07, .98).box(I, 0, .02, e * .44, .98, .07, .1);
    for (let i = -2; i <= 2; i++) m.box('#38323a', i * .15, .025, 0, .05, .04, .84); m.box('#38323a', 0, .02, 0, .84, .035, .05); return m.done();
  },
  campfire() {
    const m = model(13); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; m.ball('#77727a', Math.cos(a) * .36, .05, Math.sin(a) * .36, .2, .15, .17); }
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; m.tube([[Math.cos(a) * .27, .02, Math.sin(a) * .27, .045], [Math.cos(a + .3) * .03, .3, Math.sin(a + .3) * .03, .035]], '#3a2417', { sides: 7 }); }
    return m.done();
  },
};
const KINDS = { torch: 2, cactus: 4, pillar: 4, bush: 3, reed: 2, stump: 2 }, SWAY = { bush: .25, reed: .16 };
export const propKind = (key, r) => (MAKE[key] ? Math.floor(r * (KINDS[key] || 1)) : -1);
export function propShape(key, kind, simple) { plain = simple; try { return MAKE[key](kind); } finally { plain = false; } }
export function propMesh(key, kind, cap, simple) {
  const m = new THREE.InstancedMesh(propShape(key, kind, simple), patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { see: true, grain: true, fade: true, ...(SWAY[key] ? { sway: SWAY[key] } : {}) }), cap);
  m.castShadow = key !== 'bush' && key !== 'reed'; m.receiveShadow = true;
  return m;
}
