// render3d/vista3d.js — the PSX look's painted horizon: one picture wrapped round the hero, as old racing games did it. It is
// true to the map: each direction shows the next biome that way, larger the nearer it is, over the treeline of the one you are in.
// The planet's seed shapes the paintings, and every dungeon within reach stands on the horizon where it really is, under its light.
import * as THREE from '../../../vendor/three.module.min.js';
import { biome, siteInfo, SITE } from '../world/world.js';
import { WS } from '../core/config.js';
import { TERRAIN, DOOR_KEYS } from '../data/terrain.js';
import { hashc, crisp, CURVE } from './mats.js';

const W = 2048, H = 192, HOR = 128, SECT = 64, REACH = 260, R = 90, EDGE = 18, STEP = 10, FADE = 1500, TALL = 118;    // HOR: the row at eye level; TALL: how high a painting reaches above it; R: the picture's distance; EDGE: where the land dissolves
const LAND = ['#4d7a35', '#57513a', '#77726c', '#a9afba', '#cfae6c', '#3a1d1a'];        // the ground of each biome, below the horizon
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

/** What a line of sight meets. at(d): the biome d tiles away. Returns [the biome beyond, its size 0..1]; the hero's own when nothing else is in reach. */
export function beyond(at, own) {
  for (let d = STEP; d <= REACH; d += STEP) { const b = at(d); if (b !== own) return [b, 1 - .6 * d / REACH]; }
  return [own, .4];
}

// ---- the six paintings: W wide, repeating, TALL high, feet on the bottom edge ----
let n = 0, seed = 0; const rnd = (a = 0, b = 1) => a + (b - a) * hashc(n++, seed, 401);
const poly = (g, col, pts) => { g.fillStyle = col; g.beginPath(); for (const [x, y] of pts) g.lineTo(x, TALL - y); g.fill(); };
/** Draws f at x, and again past the edge, so the picture joins up behind you. */
const round = (g, x, f) => { for (const o of [-W, 0, W]) { g.save(); g.translate(x + o, 0); f(); g.restore(); } };
const each = (g, count, f) => { count = Math.round(count * rnd(.8, 1.3)); for (let i = 0; i < count; i++) { const at = n; round(g, (i + .5) / count * W + rnd(-.4, .4) * W / count, () => { n = at + 1; f(i); }); } };
/** A mountain of n folds: each has a lit side and a dark one; cap: how much of it is snow. */
function peak(g, h, w, lit, dark, cap) {
  const top = rnd(-.12, .12) * w, L = [], R = [], M = [];
  for (let i = 0; i <= 6; i++) { const k = i / 6, j = i && i < 6 ? rnd(-.05, .05) * w : 0; L.push([top - (w / 2 + top) * k ** 1.15 + j, h * (1 - k)]); R.push([top + (w / 2 - top) * k ** 1.15 - j, h * (1 - k)]); M.push([top + (i % 2 ? .07 : -.03) * w * k + .08 * w * k, h * (1 - k)]); }
  poly(g, lit, [...L, ...[...M].reverse()]); poly(g, dark, [...M, ...[...R].reverse()]);
  if (cap) { const c = Math.ceil(cap * 6), tooth = side => side.slice(0, c + 1); poly(g, '#f6f8ff', [...tooth(L), [(L[c][0] + M[c][0]) / 2, L[c][1] + h * .09], ...tooth(M).reverse()]); poly(g, '#a9b8dc', [...tooth(M), [(R[c][0] + M[c][0]) / 2, R[c][1] + h * .1], ...tooth(R).reverse()]); }
}
const puff = (g, x, y, r, dark, mid, lit) => { for (const [c, k, o] of [[dark, 1, 0], [mid, .82, .16], [lit, .5, .36]]) { g.fillStyle = c; g.beginPath(); g.ellipse(x - r * o, TALL - y - r * o, r * k, r * k * .72, 0, 0, 7); g.fill(); } };
const PAINT = [
  g => {                                               // jungle: hills of canopy, and a few giants standing out of it
    each(g, 9, () => { const h = rnd(74, 108), r = rnd(30, 44); poly(g, '#4a3a34', [[-9, 0], [-4, h], [4, h], [11, 0]]); for (const [x, y, k] of [[-.8, -.1, .7], [.85, -.05, .75], [0, .12, 1]]) puff(g, x * r, h + y * r - r * .55, r * k * .8, '#28563f', '#3b7548', '#639a55'); });
    each(g, 60, () => puff(g, 0, rnd(20, 38), rnd(22, 34), '#23503a', '#34713f', '#558f4a')); each(g, 80, () => puff(g, 0, rnd(4, 14), rnd(18, 26), '#2c5f34', '#43833c', '#6aa648'));
    g.fillStyle = '#2c5f34'; g.fillRect(0, TALL - 6, W, 6);
  },
  g => {                                               // swamp: drowned trees and huts on stilts
    each(g, 26, () => puff(g, 0, 2, rnd(30, 60), '#4a5244', '#566050', '#66705a'));
    each(g, 46, i => {
      const h = rnd(36, 92), lean = rnd(-14, 14), c = i % 2 ? '#39382f' : '#4b483b'; poly(g, c, [[-5, 0], [lean - 1, h], [lean + 1, h], [6, 0]]);
      for (let k = 0; k < 5; k++) { const y = h * rnd(.45, .95), x = lean * y / h, d = k % 2 ? 1 : -1, l = rnd(12, 26); poly(g, c, [[x, y], [x + d * l, y + l * .6], [x, y + 3.5]]); poly(g, '#5f6b45', [[x + d * l * .5, y + l * .3], [x + d * l * .6, y - rnd(4, 14)], [x + d * l * .75, y + l * .45]]); }
    });
    each(g, 5, () => { const h = rnd(30, 44); for (const x of [-14, 0, 14]) poly(g, '#2e2a24', [[x - 1.5, 0], [x - 1.5, h], [x + 1.5, h], [x + 1.5, 0]]); poly(g, '#5a4c3a', [[-19, h], [-19, h + 17], [19, h + 17], [19, h]]); poly(g, '#3b3129', [[-25, h + 15], [0, h + 34], [25, h + 15]]); poly(g, '#ffd27a', [[-4, h + 4], [-4, h + 12], [4, h + 12], [4, h + 4]]); });
  },
  g => {                                               // ruins: a castle that goes on for ever, joined by a broken aqueduct
    const lit = '#a49c98', dark = '#77707a', roof = '#565a7c';
    const tower = (x, w, h, spire) => { poly(g, lit, [[x - w, 0], [x - w, h], [x, h], [x, 0]]); poly(g, dark, [[x, 0], [x, h], [x + w, h], [x + w, 0]]); if (spire) { poly(g, roof, [[x - w * 1.35, h], [x, h + spire], [x, h]]); poly(g, '#3f4260', [[x, h], [x, h + spire], [x + w * 1.35, h]]); } else for (let i = -2; i < 3; i++) poly(g, i < 0 ? lit : dark, [[x + i * w * .42 - w * .13, h], [x + i * w * .42 - w * .13, h + 4], [x + i * w * .42 + w * .13, h + 4], [x + i * w * .42 + w * .13, h]]); for (let y = 14; y < h - 6; y += 15) poly(g, '#4a4452', [[x - w * .5 - 1, y], [x - w * .5 - 1, y + 6], [x - w * .5 + 1, y + 6], [x - w * .5 + 1, y]]); };
    each(g, 34, i => { const h = rnd(26, 38), whole = i % 5; for (const x of [-32, 28]) poly(g, dark, [[x, 0], [x, h], [x + 7, h], [x + 7, 0]]); if (whole) poly(g, lit, [[-33, h - 2], [-33, h + 6], [36, h + 6], [36, h - 2], [22, h - 7], [14, h - 2], [-14, h - 2], [-22, h - 7]]); });
    each(g, 5, () => { poly(g, dark, [[-92, 0], [-78, 30], [80, 30], [96, 0]]); tower(-62, 9, rnd(44, 56), 0); tower(66, 10, rnd(40, 58), 20); tower(-30, 11, rnd(60, 70), 24); tower(34, 9, rnd(62, 74), 22); tower(3, 15, rnd(76, 84), 32); poly(g, lit, [[-52, 0], [-52, 38], [56, 38], [56, 0]]); });
  },
  g => { each(g, 13, () => peak(g, rnd(86, 117), rnd(190, 260), '#8e97b4', '#5f6888', .5)); each(g, 19, () => peak(g, rnd(42, 66), rnd(120, 190), '#7c829a', '#555b76', .34)); },
  g => {                                               // desert: mesas, a line of great pyramids, dunes
    each(g, 9, () => { const h = rnd(34, 60), w = rnd(46, 90); poly(g, '#c98352', [[-w * .62, 0], [-w * .5, h * .55], [-w * .42, h], [w * .1, h], [w * .16, 0]]); poly(g, '#9c5d42', [[w * .16, 0], [w * .1, h], [w * .42, h], [w * .5, h * .55], [w * .62, 0]]); poly(g, '#dca06a', [[-w * .46, h * .7], [-w * .44, h * .8], [w * .11, h * .8], [w * .12, h * .7]]); });
    each(g, 6, () => { const h = rnd(58, 96), w = h * 1.05; poly(g, '#eccb84', [[-w, 0], [0, h], [w * .28, 0]]); poly(g, '#b08a5c', [[w * .28, 0], [0, h], [w, 0]]); });
    for (const [c, d, h, k] of [['#dcb878', '#c39c62', 17, 7], ['#e4c484', '#cfab6c', 9, 11]]) { const y = x => h + h * .5 * Math.sin(x / W * 6.2832 * k + k) + h * .25 * Math.sin(x / W * 6.2832 * (k * 2 + 1)); for (let x = 0; x < W; x += 2) poly(g, y(x + 6) > y(x) ? c : d, [[x, 0], [x, y(x)], [x + 2, y(x + 2)], [x + 2, 0]]); }
  },
  g => {                                               // hell: volcanoes running with lava, among black spires
    each(g, 5, () => {
      const h = rnd(84, 108), w = rnd(210, 270); poly(g, '#5a2a26', [[-w / 2, 0], [-w * .16, h * .62], [-15, h], [2, h - 6], [8, 0]]); poly(g, '#341519', [[8, 0], [2, h - 6], [17, h], [w * .17, h * .6], [w / 2, 0]]); poly(g, '#ffb347', [[-15, h], [2, h - 6], [17, h], [2, h + 3]]);
      for (const s of [-1, 0, 1]) { let x = 2 + s * 5, y = h - 5; for (let i = 0; i < 5; i++) { const X = x + s * rnd(5, 13) + rnd(-3, 3), Y = y - h * rnd(.1, .17); poly(g, i < 2 ? '#ffb347' : '#ee5a22', [[x - 2, y], [X - 1.5, Y], [X + 1.5, Y], [x + 2, y]]); x = X; y = Y; } }
    });
    each(g, 54, i => { const h = rnd(22, i % 4 ? 50 : 82), w = rnd(12, 26), t = rnd(-8, 8); poly(g, '#43201f', [[-w, 0], [t, h], [t * .4, 0]]); poly(g, '#241013', [[t * .4, 0], [t, h], [w, 0]]); });
    g.fillStyle = '#ee5a22'; g.fillRect(0, TALL - 3, W, 3);
  },
];
let painted = [];                                      // this planet's six
const painting = b => { if (!painted[b]) { const c = canvas(W, TALL); n = 0; seed = b + 1 + lastSeed % 1e6 * 7; PAINT[b](c.getContext('2d')); painted[b] = c; } return painted[b]; };

// ---- landmarks: the dungeons themselves, two small cards each (the building, its light), moved every frame so they never drift ----
const SEEN = 115, MOST = 8, DEEP = 80, UNIT = 12;      // tiles; how many at once; how far off the cards hang; pixels per world unit
/** The dungeons near tile (x, y), nearest first: { s: the site, dx, dy, d }. */
export function landmarks(x, y, site) {
  const out = [], C = Math.floor(x / SITE), D = Math.floor(y / SITE), m = Math.ceil(SEEN / SITE), near = v => ((v + WS / 2) % WS + WS) % WS - WS / 2;
  for (let j = -m; j <= m; j++) for (let i = -m; i <= m; i++) { const s = site(C + i, D + j); if (!s) continue; const dx = near(s.px - x), dy = near(s.py - y), d = Math.hypot(dx, dy); if (d < SEEN) out.push({ s, dx, dy, d }); }
  return out.sort((a, b) => a.d - b.d).slice(0, MOST);
}
let plan = null, marks = [], markX = 1e9, markY = 0; const cards = [], looks = new Map();
/** The real building from the front, drawn from the same plan it is built from: { map, w, h } in world units. */
function look(s) {
  const id = s.pyr ? 'pyr' + s.r : DOOR_KEYS[s.b]; if (looks.has(id)) return looks.get(id);
  const col = k => (k === 'doorway' ? '#0b0614' : (TERRAIN[k] || {}).color || '#888'), boxes = s.pyr ? [...Array.from({ length: s.r + 1 }, (_, i) => ['pwall', 0, i * .72, 2 * (s.r - i) + 1, .72]), ['doorway', 0, 0, 1.2, 1.3]] : plan(id);
  const w = 2 * Math.ceil(Math.max(...boxes.map(b => Math.abs(b[1]) + b[3] / 2))), h = Math.ceil(Math.max(...boxes.map(b => b[2] + b[4]))), c = canvas(w * UNIT, h * UNIT), g = c.getContext('2d');
  for (const [k, x, z, bw, bh] of boxes) { const X = Math.round((x - bw / 2 + w / 2) * UNIT), Y = Math.round((h - z - bh) * UNIT), A = Math.round(bw * UNIT), B = Math.round(bh * UNIT); g.fillStyle = col(k); g.fillRect(X, Y, A, B); if (k !== 'doorway') { g.fillStyle = 'rgba(255,255,255,.28)'; g.fillRect(X, Y, A, 2); g.fillStyle = 'rgba(20,10,40,.3)'; g.fillRect(X + Math.round(A * .62), Y, A - Math.round(A * .62), B); } }
  const l = { map: crisp(c), w, h }; looks.set(id, l); return l;
}
function initMarks(scene) {
  const c = canvas(8, 64), g = c.getContext('2d'); for (let y = 0; y < 64; y++) for (let x = 0; x < 8; x++) { g.fillStyle = `rgba(255,255,255,${(y / 64) ** 1.3 * [.15, .4, .8, 1][x < 4 ? x : 7 - x]})`; g.fillRect(x, y, 1, 1); }
  const ray = crisp(c), card = map => { const q = new THREE.Sprite(new THREE.SpriteMaterial({ map, fog: false, transparent: true, depthWrite: false })); q.center.set(.5, 0); q.visible = false; scene.add(q); return q; };
  for (let i = 0; i < MOST; i++) { const p = { beam: card(ray), house: card(ray) }; p.beam.renderOrder = .4; p.house.renderOrder = .5; cards.push(p); }
}
function moveMarks(x, y, eye, drop, light, hor, veil, edge, fresh) {
  if (fresh || Math.abs(x - markX) + Math.abs(y - markY) >= 6) { marks = landmarks(x, y, siteInfo); markX = x; markY = y; }
  cards.forEach((p, i) => {
    const m = marks[i]; p.beam.visible = p.house.visible = false; if (!m) return;
    const dx = m.dx + markX - eye.x, dz = m.dy + markY - eye.z, d = Math.hypot(dx, dz), gap = d - (m.s.pyr ? m.s.r : 0);
    const a = Math.min(1, Math.max(0, (gap - edge + 4) / 4)) * Math.min(1, Math.max(0, (SEEN - d) / 25)) * (1 - veil * .8); if (a <= .01) return;      // the real one takes over where the land begins
    const l = look(m.s), k = DEEP / d * (1 + Math.min(m.s.pyr ? .5 : 1.6, Math.max(0, (gap - edge) / 30)));                                           // far ones are drawn larger than life, and shrink to true size as you arrive
    for (const [q, w, h, c] of [[p.beam, 1.1, 14, null], [p.house, l.w, l.h, l.map]]) {
      q.visible = true; q.position.set(eye.x + dx / d * DEEP, eye.y - drop * DEEP, eye.z + dz / d * DEEP); q.scale.set(w * k, h * k, 1); q.material.opacity = a * (c ? 1 : .55);
      if (c) { if (q.material.map !== c) q.material.map = c; q.material.color.copy(light).lerp(hor, Math.min(.6, veil + d / SEEN * .3)); } else q.material.color.set((m.s.pyr ? TERRAIN.pdoor : TERRAIN[DOOR_KEYS[m.s.b]]).color);
    }
  });
}

let mesh = null, lastX = 1e9, lastY = 0, lastSeed, own = -1, k = 1; const pages = [];
/** entrancePlan: world3d.js's, handed over so the two files need not know each other. */
export function initVista(scene, entrancePlan) {
  plan = entrancePlan; initMarks(scene);
  for (let i = 0; i < 2; i++) { const t = crisp(canvas(W, H)); t.wrapS = THREE.RepeatWrapping; pages.push(t); }
  const up = R * 2 * Math.PI / W;              // square pixels
  mesh = new THREE.Mesh(new THREE.CylinderGeometry(R, R, H * up, 32, 1, true).translate(0, (HOR - H / 2) * up, 0), new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, depthWrite: false,
    uniforms: { a: { value: pages[0] }, b: { value: pages[1] }, k: { value: 1 }, light: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, veil: { value: 0 } },
    vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 v; uniform sampler2D a, b; uniform float k, veil; uniform vec3 light, hor;
      void main(){ vec4 p = texture2D(a, v), q = texture2D(b, v); float o = mix(p.a, q.a, k); if (o < .02) discard; vec3 c = mix(p.rgb * p.a, q.rgb * q.a, k) / o;
        c *= mix(light, vec3(1.), smoothstep(.75, .95, c.r) * step(c.b * 2.2, c.r) * .85);                    // lava and lit windows keep their glow at night
        gl_FragColor = vec4(mix(c, hor, veil), o);
        #include <colorspace_fragment>
      }` }));
  mesh.frustumCulled = false; mesh.renderOrder = 0; scene.add(mesh);                                          // over the clouds (-1), under the water
}

/** Paint the view from tile (x, y) on page t. */
function paint(t, x, y) {
  const g = t.image.getContext('2d'), here = biome(x, y), size = Array.from({ length: 6 }, () => new Float32Array(SECT));
  for (let i = 0; i < SECT; i++) { const a = (i + .5) / SECT * 2 * Math.PI, [b, s] = beyond(d => biome(Math.round(x + Math.sin(a) * d), Math.round(y + Math.cos(a) * d)), here); size[b][i] = s; }
  g.clearRect(0, 0, W, H); g.imageSmoothingEnabled = false;
  const put = (img, s) => { for (let px = 0; px < W; px += 2) { const f = px / W * SECT - .5, i = Math.floor(f), u = f - i, at = j => s[(j + SECT) % SECT], v = (at(i - 1) * (1 - u) + at(i) * 2 + at(i + 1) * (1 + u) + at(i + 2) * u) / 4 || 0, h = Math.round(TALL * v); if (h > 1) g.drawImage(img, px, 0, 2, TALL, px, HOR + 4 - h, 2, h); } };
  size.forEach((s, b) => { if (s.some(Boolean)) put(painting(b), s); });
  g.globalCompositeOperation = 'source-atop'; g.fillStyle = here === 5 ? 'rgba(120,56,40,.3)' : 'rgba(150,182,222,.3)'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over';       // the blue of distance
  put(painting(here), new Float32Array(SECT).fill(.26));
  g.fillStyle = LAND[here]; g.fillRect(0, HOR + 3, W, H);
  t.needsUpdate = true;
}

/** eye: the camera; ground: the height the hero stands at; light, hor: what falls on the land, and its haze; veil: 0..1, how thick the air is; edge: where the land is gone; seedNow: which planet. */
export function updateVista(x, y, eye, ground, dt, out, seedNow, light, hor, veil, edge) {
  mesh.visible = out; if (!out) { for (const p of cards) p.beam.visible = p.house.visible = false; return; }
  const b = biome(x, y), far = Math.max(Math.abs(x - lastX), Math.abs(y - lastY)), jump = far > 40 || seedNow !== lastSeed;
  if (jump || (k >= 1 && (far >= 12 || (b !== own && far >= 4)))) { if (seedNow !== lastSeed) { lastSeed = seedNow; painted = []; } pages.reverse(); paint(pages[1], x, y); lastX = x; lastY = y; own = b; k = jump ? 1 : 0; }
  k = Math.min(1, k + dt / FADE);
  const u = mesh.material.uniforms; u.a.value = pages[0]; u.b.value = pages[1]; u.k.value = k; u.light.value.copy(light); u.hor.value.copy(hor); u.veil.value = veil; mesh.position.copy(eye); const drop = Math.max(0, eye.y - ground + EDGE * EDGE * CURVE / 2) / EDGE; mesh.position.y -= R * drop; moveMarks(x, y, eye, drop, light, hor, veil, edge, jump);      // its feet stand where the land ends, not at eye level
}
