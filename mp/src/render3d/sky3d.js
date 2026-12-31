// render3d/sky3d.js — the coloured-pencil sky: strokes over paper on a dome, a drawn sun, moon and star, and drifting clouds.
// The strokes are drawn once into a tile whose value says how early each stroke appears; the shader compares that with how
// dark the sky should be there, so one picture serves every hour. Look and palettes: docs/plans/pencil-sky.html.
import * as THREE from '../../../vendor/three.module.min.js';
import { PSX } from './psx.js';

const SKY_D = 100, SLANT = .42;                        // strokes climb to the right
export const PAPER = new THREE.Color();                // this hour's paper, before hell: the haze leans to it
export const sunDir = new THREE.Vector3(0, 1, 0), moonDir = new THREE.Vector3(0, -1, 0);
let scene = null, dome = null, sun = null, moon = null, star = null; const clouds = [], COL = new THREE.Color(), COL2 = new THREE.Color(), V = new THREE.Vector3();
let seed = 0x51ced; const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };

// ---- palettes: [time of day, paper, light round the sun, first, second and third pencil] ----
const NIGHT = [0x3a4578, 0xf0e6c0, 0x2a3570, 0x161c4c, 0x0c1030], DAY = [0xe4e2d6, 0xffd560, 0x7fa6dc, 0x4f82d2, 0x2f5fc0];
const HOURS = [[0, NIGHT], [.2, NIGHT], [.255, [0xf8e6cc, 0xffc766, 0xf0a58c, 0x8f9ed6, 0x7f7cc4]], [.33, DAY], [.7, DAY], [.775, [0xf6cf98, 0xffb03c, 0xe0705a, 0x5a4596, 0x3b2c78]], [.84, NIGHT], [1, NIGHT]]
  .map(([t, p]) => [t, p.map(h => new THREE.Color(h))]);
const hour = HOURS[0][1].map(q => q.clone()), HELL = [0xa8583a, 0xff9a4a, 0x7a3426, 0x4a2422, 0x241016].map(h => new THREE.Color(h));

function canvas(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); return c; }
function texture(c, srgb = true) { const t = new THREE.CanvasTexture(c); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; }

/** One tile, repeating both ways: a set of strokes in each of red, green and blue. Bright strokes come first. */
function strokes(n = 1024) {
  return canvas(n, n, g => {
    g.fillStyle = '#000'; g.fillRect(0, 0, n, n); g.globalCompositeOperation = 'lighten'; g.lineCap = 'round';
    for (let ch = 0; ch < 3; ch++) for (let i = 0; i < 620; i++) {
      const x = rnd() * n, y = rnd() * n, len = (.16 + .34 * rnd()) * n, a = -SLANT + (rnd() - .5) * .07, w = 1.6 + 4.6 * rnd() * rnd() + 1, v = 40 + 215 * rnd(), bow = (rnd() - .5) * .05 * len;
      const dx = Math.cos(a) * len / 2, dy = Math.sin(a) * len / 2, ink = k => `rgb(${[0, 1, 2].map(q => (q === ch ? Math.round(v * k) : 0)).join()})`;
      for (const ox of [-n, 0, n]) for (const oy of [-n, 0, n]) {
        const X = x + ox, Y = y + oy; if (X + dx < -9 || X - dx > n + 9 || Y + Math.abs(dy) < -30 || Y - Math.abs(dy) > n + 30) continue;
        const s = g.createLinearGradient(X - dx, Y - dy, X + dx, Y + dy); s.addColorStop(0, ink(.45)); s.addColorStop(.15, ink(1)); s.addColorStop(.6, ink(.95)); s.addColorStop(1, ink(.3));     // pressed in, then lifted off
        g.strokeStyle = s; g.lineWidth = w; g.beginPath(); g.moveTo(X - dx, Y - dy); g.quadraticCurveTo(X, Y + bow, X + dx, Y + dy); g.stroke();
      }
    }
  });
}
/** Paper: a repeating speckle, some of it soft. */
function paper(n = 256) {
  const d = new Uint8Array(n * n * 4), a = Float32Array.from({ length: n * n }, rnd);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let s = 0; for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) s += a[(y + j) % n * n + (x + i) % n];
    d.fill(Math.round(255 * (s / 4 * .6 + a[y * n + x] * .4)), (y * n + x) * 4, (y * n + x) * 4 + 4);
  }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

function sprite(c, w, h, order) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture(c), fog: false, transparent: true, depthWrite: false }));
  s.scale.set(w, h, 1); s.renderOrder = order; scene.add(s); return s;
}
/** Slanting strokes over whatever is drawn already; dens(x, y) 0..1 says how many. */
function shade(g, w, h, col, count, dens) {
  g.globalCompositeOperation = 'source-atop'; g.strokeStyle = col; g.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    const x = rnd() * w, y = rnd() * h; if (rnd() > dens(x, y)) continue;
    const l = h * (.08 + .14 * rnd()); g.globalAlpha = .35 + .45 * rnd(); g.lineWidth = 1 + 2 * rnd(); g.beginPath(); g.moveTo(x - l * .6, y + l * .5); g.lineTo(x + l * .6, y - l * .5); g.stroke();
  }
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
}
function disc(face, line, spots = []) {
  return canvas(128, 128, g => {
    g.beginPath(); for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI * 2, r = 54 + 1.3 * Math.sin(a * 3 + 1) + Math.sin(a * 5); g.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); } g.closePath();
    g.fillStyle = face; g.fill(); shade(g, 128, 128, line, 260, (x, y) => Math.max(0, (x + y) / 256 - .35)); g.strokeStyle = line; g.lineWidth = 3; g.stroke();
    g.globalAlpha = .55; for (const [x, y, r] of spots) { g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); } g.globalAlpha = 1;
  });
}
/** A heap of puffs with a flattish bottom: white on top, hatched below, a soft line round it. */
function cloud() {
  const W = 512, H = 224, base = 172, puffs = Array.from({ length: 11 }, (_, i) => { const x = (i + .5) / 11 * 2 - 1, top = 1 - x * x, r = 26 + 44 * top * (.55 + .5 * rnd()); return [W / 2 + x * (W / 2 - 40) + (rnd() - .5) * 22, base - 12 - top * 58 * rnd() - r * .35, r]; });
  return canvas(W, H, g => {
    const heap = grow => { g.beginPath(); for (const [x, y, r] of puffs) { g.moveTo(x + r + grow, y); g.arc(x, y, r + grow, 0, 7); } g.fill(); };
    g.save(); g.beginPath(); g.moveTo(0, 0); g.lineTo(W, 0); for (let x = W; x >= 0; x -= 8) g.lineTo(x, base + 7 * Math.sin(x * .05 + puffs[0][2])); g.closePath(); g.clip();
    g.fillStyle = '#8a80b4'; heap(3); g.fillStyle = '#fffaf4'; heap(0);
    shade(g, W, H, '#c3b8dc', 1100, (x, y) => (y - 60) / 80); shade(g, W, H, '#9388c0', 1900, (x, y) => (y - 88) / 60);
    g.strokeStyle = '#a79cce'; g.lineWidth = 2; g.globalAlpha = .6; for (const [x, y, r] of puffs) { g.beginPath(); g.arc(x, y, r - 2, -2.4, -1.2); g.stroke(); }      // the edges of the nearer puffs
    g.restore(); g.fillStyle = '#8a80b4'; g.globalCompositeOperation = 'source-atop'; g.beginPath(); for (let x = 0; x <= W; x += 8) g.lineTo(x, base - 3 + 7 * Math.sin(x * .05 + puffs[0][2])); g.lineTo(W, H); g.lineTo(0, H); g.fill();
  });
}

const FRAG = `varying vec3 d; uniform vec3 hor, paper, glow, ink1, ink2, ink3, sunD; uniform float night, dark; uniform sampler2D uStrokes, uPaper;
  float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
  void main(){ vec3 n = normalize(d); float az = atan(n.x, -n.z) / 6.2831853, az2 = atan(-n.x, n.z) / 6.2831853, el = asin(clamp(n.y, -1., 1.)) / 6.2831853;
    // az jumps behind you: take the slope from whichever of the two does not, or the jump shows as a line
    vec2 p = vec2(az, el), q = vec2(az2, el), gx = abs(dFdx(az)) < abs(dFdx(az2)) ? dFdx(p) : dFdx(q), gy = abs(dFdy(az)) < abs(dFdy(az2)) ? dFdy(p) : dFdy(q);
    #define S(k, o) textureGrad(uStrokes, p * k + o, gx * k, gy * k).rgb
    vec3 a = S(7., 0.); float g = textureGrad(uPaper, p * 60., gx * 60., gy * 60.).r, tooth = smoothstep(.2, .55, g + .1);
    float up = n.y, s = max(dot(n, sunD), 0.), sd = pow(s, 14.) * (1. - .5 * night) + .4 * pow(s, 60.);
    float t = (smoothstep(-.14, .56, up + .05 * sin(az * 25.13 + 1.) + .04 * sin(az * 62.83 + el * 30.)) + dark) * (1. - .5 * min(1., sd));
    #define INK(v, x) (smoothstep(1. - (x), 1.12 - (x), v) * step(.001, x))
    vec3 c = paper * (.95 + .09 * g);
    if (sd > .01) c = mix(c, glow, INK(S(9., .37).r, min(.8, sd * 1.1)) * tooth * .8);
    c = mix(c, ink1, INK(a.r, t * 1.0) * tooth * .85); c = mix(c, ink2, INK(a.g, t * 1.25 - .2) * tooth * .9); c = mix(c, ink3, INK(a.b, t * 1.15 - .42) * tooth * .75);
    c = mix(c, ink2, smoothstep(.82, .97, up) * .85);                                              // straight up the strokes would all meet in a point
    vec2 gc = abs(fract(p * 84.) - .5); c *= 1. - .06 * (1. - night) * smoothstep(.46, .5, max(gc.x, gc.y)) * smoothstep(.9, .6, up);   // squared paper
    if (night > .45) { vec2 sp = vec2(p.x * 64., p.y * 64.), si = floor(sp), so = fract(sp) - .5 - (vec2(h2(si + 3.), h2(si + 8.)) - .5) * .6; so.x *= max(.3, cos(el * 6.2832));
      float z = .06 + .16 * h2(si + 5.), st = max(0., 1. - (abs(so.x) * abs(so.y) * 1500. + max(abs(so.x), abs(so.y)) / z)); c = mix(c, vec3(1., .95, .8), step(.62, h2(si)) * smoothstep(.06, .2, up) * smoothstep(.9, .7, up) * smoothstep(0., .4, st) * smoothstep(.45, .8, night)); }
    gl_FragColor = vec4(mix(hor, c, smoothstep(-.02, .1, up)), 1.);                               // the far land fades into the same colour
    #include <colorspace_fragment>
  }`;

export function initSky(to) {
  scene = to; const st = texture(strokes(), false); st.wrapS = st.wrapT = THREE.RepeatWrapping; const col = () => ({ value: new THREE.Color() });
  dome = new THREE.Mesh(new THREE.SphereGeometry(120, 24, 14), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, fragmentShader: FRAG,
    uniforms: { hor: col(), paper: col(), glow: col(), ink1: col(), ink2: col(), ink3: col(), sunD: { value: sunDir }, night: { value: 0 }, dark: { value: 0 }, uStrokes: { value: st }, uPaper: { value: paper() } },
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }' }));
  dome.renderOrder = 9; dome.frustumCulled = false; scene.add(dome);       // after the land, so only the sky you can see is painted
  sun = sprite(disc('#ffe08a', '#f0a03c'), 13, 13, -3); moon = sprite(disc('#f6f0dc', '#b8b0d0', [[48, 50, 10], [80, 74, 14], [58, 86, 7]]), 9, 9, -3);
  star = sprite(canvas(64, 64, g => { g.fillStyle = '#fff6dc'; g.beginPath(); for (let i = 0; i < 8; i++) { const r = i % 2 ? 6 : 31, a = i * Math.PI / 4; g.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); } g.fill(); }), 3.6, 3.6, -3);
  const kinds = [0, 1, 2, 3].map(cloud);
  for (let i = 0; i < 16; i++) { const w = 16 + rnd() * 20; clouds.push({ s: sprite(kinds[i % 4], w, w * 224 / 512, -1), az: rnd() * Math.PI * 2, el: .12 + rnd() * .4, drift: .004 + rnd() * .006 }); }
}
function place(s, eye, x, y, z) { s.position.copy(V.set(x, y, z).normalize().multiplyScalar(SKY_D).add(eye)); }

/** Where everything stands. a: the hour (ambient()); eye: the camera's place; out: false underground. */
export function updateSky(a, eye, out) {
  for (const s of [dome, sun, moon, star]) s.visible = out; for (const q of clouds) q.s.visible = out;
  if (!out) return;
  const t = a.t ?? .5, L = a.light ?? 1, i = Math.max(1, HOURS.findIndex(h => h[0] > t)), [t0, A] = HOURS[i - 1], [t1, B] = HOURS[i]; hour.forEach((q, j) => q.copy(A[j]).lerp(B[j], (t - t0) / (t1 - t0))); PAPER.copy(hour[0]);
  const arc = (v, k) => { const th = k * Math.PI; return v.set(Math.cos(th), Math.sin(th), .35 * Math.sin(th)); };   // x east->west, up, south lean
  arc(sunDir, (t - .25) / .53); arc(moonDir, ((t + .5) % 1 - .25) / .53);                   // 0 at sunrise, 1 at sunset; the moon is half a day out of step
  dome.position.copy(eye); place(sun, eye, ...sunDir); sun.visible = sunDir.y > -.15; place(moon, eye, ...moonDir); moon.visible = moonDir.y > -.15; place(star, eye, 0, .42, -1);    // due north, fixed
  sun.material.opacity = 1; star.material.opacity = Math.max(.18, 1 - (L - .42) / .45); moon.material.opacity = Math.max(.35, 1 - (L - .42) / .7);
}
/** The colours of the hour. hor: the fog's colour; night, hell: 0..1; bad: the weather, weather3d.js's W. */
export function paintSky(a, hor, night, hell, bad) {
  const u = dome.material.uniforms;
  ['paper', 'glow', 'ink1', 'ink2', 'ink3'].forEach((n, j) => u[n].value.copy(hour[j]).lerp(COL.copy(HELL[j]).multiplyScalar(1 - .6 * night), hell));
  if (PSX) u.paper.value.lerp(u.ink1.value, .6);                                            // a big blue sky, not white paper
  u.hor.value.copy(hor); u.night.value = night * (1 - .85 * hell); u.dark.value = .12 * night + .3 * hell; u.sunD.value = sunDir.y > -.1 ? sunDir : moonDir;
  ['paper', 'glow', 'ink1', 'ink2', 'ink3'].forEach((n, j) => u[n].value.lerp(COL.copy(bad.sky).multiplyScalar(1.1 - .16 * j), Math.min(1, 1.1 * bad.dim)));                  // bad weather greys the pencils, and hides sun, moon and stars
  u.night.value *= 1 - bad.dim; for (const s of [sun, moon, star]) s.material.opacity *= 1 - Math.min(1, bad.dim * 1.6);
  // clouds drift west on the wind and take the light's tint: white by day, peach at dawn and dusk, dim indigo at night, smoke over hell
  const sec = performance.now() / 1000, L = a.light ?? 1;
  COL.setRGB(a.tint[0] / 255, a.tint[1] / 255, a.tint[2] / 255).multiplyScalar(.35 + .65 * L).lerp(COL2.set(0x2a1214), .97 * hell).lerp(COL2.copy(bad.sky).multiplyScalar(.62), .85 * bad.dim);
  for (const q of clouds) { const az = q.az + sec * q.drift; place(q.s, dome.position, -Math.cos(az), q.el, Math.sin(az)); q.s.material.color.copy(COL); }
}
