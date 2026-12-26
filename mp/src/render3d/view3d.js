// render3d/view3d.js — the over-the-shoulder 3D view of the live game (?view=3d). Same contract as render/renderer2d.js,
// reached through render/renderer.js. It only reads the game state; the hero is driven by control.js through game/verbs.js.
//   world3d.js land, props, grass      hero3d.js voxel heroes     life3d.js wildlife      mats.js shader patches
//   post.js    bloom, grading          hud3.js   stamina, touch   control.js movement, camera angles, roll, lock-on
import * as THREE from '../../../vendor/three.module.min.js';
import { G } from '../core/state.js';
import { on } from '../core/bus.js';
import * as assets from '../art/assets.js';
import { ambient } from '../render/lighting.js';
import { drawFx, shake, flashOf, setFx3d, STILL } from '../render/fx.js';
import { itemShine } from '../render/ambience.js';
import { shown } from '../game/monsters.js';
import { con, theName } from '../game/combat.js';
import { isVis, isDeep, biome, climbable } from '../world/world.js';
import { WS } from '../core/config.js';
import { panelOpen } from '../ui/dom.js';
import { popOpen } from '../ui/popup.js';
import { titleVisible } from '../ui/title.js';
import { U, CURVE, crisp } from './mats.js';
import { initWorld3d, updateWorld, invalidate, setGrass, setReach, standY, coverAt, sideOf, pickWorld, WATER_LAYER, cardGeometry, texOf, PX, VIEW_FAR } from './world3d.js';
import { makeHero } from './hero3d.js';
import { phone } from './hud3.js';
import { initGore, updateGore, clearGore, splash, halves, bloody } from './gore.js';
import { moveFor } from '../game/moves.js';
import { tell } from '../game/souls.js';
import { initLife3d, updateLife, setLife, zooList } from './life3d.js';
import { heatAt } from './land.js';
import { renderPost } from './post.js';
import { initLights, updateLights } from './lights3d.js';
import { initHud3, updateHud3, LOOK } from './hud3.js';
export { touchStick, padsAt, padsDim } from './hud3.js';
import { initAmbient, updateAmbient } from '../audio/ambient.js';
import { climbMove, climbAt } from './climb3d.js';
import * as control from './control.js';

const { c } = control;
const FOV = 66, BACK = phone ? 4.6 : 2.9, HEAD = phone ? 1.3 : 1.02, SHOULDER = .5;       // camera: distance behind, height, offset to the side
const TIERS = {                                                // graphics settings
  high: { px: 1.5, shadow: 2048, post: true, grass: 1, life: 1, far: 44 },
  medium: { px: 1, shadow: 1024, post: true, grass: .55, life: .8, far: 44 },
  low: { px: .75, shadow: 0, post: false, grass: .2, life: .5, far: 32 },
};
let gl = null, scene = null, camera = null, cv3 = null, ov = null, octx = null, fxS = 3, dpr = 1;
let sun = null, hemi = null, torch = null, dome = null, dust = null, me = null, reticle = null;
let tier = 'high', autoTier = null, slowFrames = 0, artVer = 0, lastNow = 0, camD = BACK, camZ = 0, hurtT = -1e9, kickT = -1e9, deadT = 0;
const pivot = { x: 0, y: 0 }, stats = { ms: 0, tier: '', frame: 16 };
const sunDir = new THREE.Vector3(0, 1, 0), moonDir = new THREE.Vector3(0, -1, 0), COL = new THREE.Color(), ray = new THREE.Raycaster();
const others = new Map();                                      // other heroes' figures: hero -> { fig, x, y, face, pose, act }
const smooth = k => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };
const curve = (x, y) => CURVE * ((x - c.x) ** 2 + (y - c.y) ** 2);

export function init(canvas2d) {
  cv3 = document.createElement('canvas');
  cv3.id = 'world3d'; cv3.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;';
  canvas2d.parentNode.insertBefore(cv3, canvas2d);
  try { gl = new THREE.WebGLRenderer({ canvas: cv3, antialias: false, powerPreference: 'high-performance' }); } catch (e) { cv3.remove(); return false; }
  gl.info.autoReset = false;
  gl.shadowMap.type = THREE.PCFShadowMap;
  canvas2d.style.background = 'transparent'; ov = canvas2d; octx = ov.getContext('2d');
  scene = new THREE.Scene(); scene.fog = new THREE.Fog(0x8fb0d8, 8, VIEW_FAR);
  camera = new THREE.PerspectiveCamera(FOV, 1, .08, 140); camera.rotation.order = 'YXZ';
  hemi = new THREE.HemisphereLight(0xffffff, 0x404050, 1); sun = new THREE.DirectionalLight(0xffffff, 1.2); torch = new THREE.PointLight(0xffc48a, 0, 9, 1.1);
  Object.assign(sun.shadow.camera, { left: -19, right: 19, top: 19, bottom: -19, near: 1, far: 90 });
  sun.shadow.bias = -.0012; sun.shadow.normalBias = .03;
  scene.add(hemi, sun, sun.target, torch); for (const o of [hemi, sun, torch, ray]) o.layers.enable(WATER_LAYER);
  initLights(scene, () => tier !== 'low'); initWorld3d(scene); initLife3d(scene); initDust(); initDome();
  me = makeHero(scene); initGore(scene);
  reticle = new THREE.Sprite(new THREE.SpriteMaterial({ map: crisp(dot()), fog: false, transparent: true, depthTest: false, depthWrite: false })); reticle.renderOrder = 9; reticle.scale.setScalar(.22); scene.add(reticle);
  control.initControl(canvas2d); initHud3(control); initAmbient(); setFx3d(true);
  const t = () => performance.now(), hold = ms => { c.stop = Math.max(c.stop, t() + ms); };
  on('asset', () => { artVer++; }); on('terrain', invalidate);
  for (const e of ['newgame', 'loaded', 'floor', 'room']) on(e, () => { invalidate(true); react.clear(); ghosts.length = 0; clearGore(); });
  const spill = (m, n, force) => { const r = disp.get(m) || m, dx = r.x - c.x, dy = r.y - c.y, L = Math.hypot(dx, dy) || 1; splash(r.x - dx / L * .15, r.y - dy / L * .15, standY(m.x, m.y) + .55 * size(m), dx / L, dy / L, n, force); };
  on('hit', e => {
    if (!e || !e.mon) return;
    if (e.kind === 'bleed') { spill(e.mon, 5, .4); return; }
    if (e.kind === 'burn') return;
    if (!(e.mon.wu > 0 && react.has(e.mon))) react.set(e.mon, { k: 'knock', t0: t(), big: e.exec || e.big });   // hitting it must not hide its wind-up
    if (e.kind !== 'melee' && e.kind !== 'ranged') { hold(40); return; }
    spill(e.mon, e.exec ? 90 : e.big ? 38 : e.crit ? 28 : 14, e.exec ? 1.9 : e.big ? 1.4 : 1);
    if (e.kind === 'melee') me.blood(e.exec ? .6 : e.big ? .25 : .1);
    hold(e.exec ? 210 : e.big ? 125 : e.crit ? 100 : 55); if (e.exec || e.big || e.crit) kickT = t();
  });
  on('stagger', e => { if (e && e.mon) { react.set(e.mon, { k: 'stag', t0: t() }); hold(110); kickT = t(); } });
  on('hurt', e => { hurtT = t(); if (e && e.by && Number.isFinite(e.by.x) && e.kind !== 'poison') react.set(e.by, { k: 'lunge', t0: t() }); });
  on('windup', e => { if (e && e.mon) react.set(e.mon, { k: 'wind', t0: t(), ticks: e.ticks, big: e.big }); });
  on('whiff', e => { if (e && e.mon) react.set(e.mon, { k: 'lunge', t0: t() }); });
  on('miss', e => { if (e && e.why === 'dodged' && e.by && react.has(e.by)) react.set(e.by, { k: 'lunge', t0: t() }); });
  on('kill', e => {
    const m = e && e.mon; if (!m || !Number.isFinite(m.x)) return;
    const r = disp.get(m), a = c.act && c.act.k === 'swing' && c.act.done ? c.act : null, blunt = a && (/hammer|fist|pick/i.test((G.P.wep || {}).type || '') || (G.P.wep || {}).fists);
    // how it dies depends on what killed it: blades cut it in two, heavy blunt blows flatten it, the rest topple
    const how = !bloody() || !a ? 'fall' : blunt ? (a.big ? 'crush' : 'fall') : /thrust|shot|punch/.test(a.style) ? 'fall' : 'cut';
    ghosts.push({ spr: assets.sprite(assets.monSpriteId(m)), x: r ? r.x : m.x, y: r ? r.y : m.y, h: r?.h ?? c.yaw, sc: size(m), t0: t(), side: Math.random() < .5 ? -1 : 1, how });
    if (a) spill(m, how === 'fall' ? 26 : 70, how === 'crush' ? 1.8 : 1.4);
    react.delete(m); hold(how === 'fall' ? 90 : 140);
  });
  on('death', () => { deadT = t(); }); on('newgame', () => { deadT = 0; });
  autoTier = phone ? 'medium' : 'high';
  resize();
  return true;
}
function dot() { const k = document.createElement('canvas'); k.width = k.height = 9; const g = k.getContext('2d'); g.fillStyle = '#2a0a3a'; g.fillRect(2, 2, 5, 5); g.fillRect(3, 1, 3, 7); g.fillRect(1, 3, 7, 3); g.fillStyle = '#fff'; g.fillRect(3, 3, 3, 3); return k; }

export function resize() {
  if (!gl) return;
  const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight), want = (G.opts && TIERS[G.opts.gfx] && G.opts.gfx) || autoTier, q = TIERS[want];
  dpr = Math.min(2, window.devicePixelRatio || 1);
  gl.setPixelRatio(Math.min(q.px, dpr)); gl.setSize(w, h, false);
  if (ov) { ov.width = Math.round(w * dpr); ov.height = Math.round(h * dpr); }
  fxS = dpr * Math.max(2.4, Math.min(4.2, Math.min(w, h) / 190));
  camera.aspect = w / h; camera.updateProjectionMatrix();
  if (tier !== want || !stats.tier) {
    tier = stats.tier = want; setGrass(q.grass); setReach(q.far); setLife(q.life);
    const was = gl.shadowMap.enabled; gl.shadowMap.enabled = sun.castShadow = q.shadow > 0;
    if (q.shadow && sun.shadow.mapSize.x !== q.shadow) { sun.shadow.mapSize.set(q.shadow, q.shadow); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
    if (was !== gl.shadowMap.enabled) scene.traverse(o => { if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true; });
  }
}
/** Automatic graphics: a run of slow frames (under 25 a second, so a steady 30 is left alone) steps the tier down (never up again, so it cannot flap). */
function govern(dt) {
  if ((G.opts && TIERS[G.opts.gfx]) || dt > 400 || document.hidden) return;
  slowFrames = dt > 40 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
  if (slowFrames > 75 && tier !== 'low') { slowFrames = 0; autoTier = tier === 'high' ? 'medium' : 'low'; resize(); }
}

export const zoomBy = d => { c.zoom = Math.max(-3, Math.min(4, c.zoom + d)); };
export const panBy = (dx, dy) => control.look(dx, dy, LOOK);
export const snapCamera = () => { c.fresh = true; };
export const isAnimating = () => true;
export const renderStats = () => ({ ...stats, calls: gl.info.render.calls, tris: gl.info.render.triangles, animals: zooList().map(z => z.id + ':' + z.st) });
export const mouseDown = e => control.mouseDown(e, ov);
export const key = control.key, releaseAll = control.releaseAll;
export const lockOn = m => { c.lock = c.lock === m ? null : m; };
export const lockedOn = () => c.lock;
export const debug = { control: c, press: control.press, setStick: control.setStick, get scene() { return scene; }, get camera() { return camera; } };

// =====================================================================================================================
//  sky and light
// =====================================================================================================================
const SKY_D = 100;
const sky3 = { sun: null, moon: null, star: null, clouds: [] };
function skyTex(draw, n = 16) {
  const c = document.createElement('canvas'); c.width = c.height = n;
  draw(c.getContext('2d'), n);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function disc(g, n, r, col) { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if ((x - n / 2 + .5) ** 2 + (y - n / 2 + .5) ** 2 <= r * r) { g.fillStyle = col; g.fillRect(x, y, 1, 1); } }
function skySprite(tex, size) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, fog: false, transparent: true, depthWrite: false }));
  s.scale.set(size, size, 1); s.renderOrder = -1; scene.add(s); return s;
}
function initSky() {
  sky3.sun = skySprite(skyTex((g, n) => {                // title-screen sun: yellow disc, orange bands
    disc(g, n, 7.5, '#ffd23f'); g.fillStyle = '#f5874a';
    for (const y of [9, 11, 13]) for (let x = 0; x < n; x++) { const d = g.getImageData(x, y, 1, 1).data; if (d[3]) g.fillRect(x, y, 1, 1); }
  }), 14);
  sky3.moon = skySprite(skyTex((g, n) => {
    disc(g, n, 6.5, '#e9e4ff'); g.fillStyle = '#b8b0d8';
    for (const [x, y] of [[5, 6], [6, 6], [9, 9], [10, 9], [9, 10], [7, 11]]) g.fillRect(x, y, 1, 1);
  }), 9);
  sky3.star = skySprite(skyTex((g) => {                  // four-point sparkle
    g.fillStyle = '#ffffff'; g.fillRect(3, 0, 1, 7); g.fillRect(0, 3, 7, 1);
    g.fillStyle = '#8fd3ff'; g.fillRect(2, 2, 3, 3); g.fillStyle = '#ffffff'; g.fillRect(3, 3, 1, 1);
  }, 7), 3.2);
  // clouds in the title screen's style: white puffs over a baby-blue underside, pixel-crisp
  const puffs = [[[6, 8, 4], [12, 6, 6], [19, 7, 5], [25, 9, 3]], [[5, 8, 3], [10, 7, 5], [16, 5, 6], [22, 7, 5], [27, 9, 3]], [[8, 8, 4], [14, 6, 5], [20, 8, 4]]];
  const texs = puffs.map(set => {
    const c = document.createElement('canvas'); c.width = 32; c.height = 14;
    const g = c.getContext('2d');
    const blob = (col, dy, dr) => { g.fillStyle = col; for (const [x, y, r] of set) for (let py = 0; py < 14; py++) for (let px = 0; px < 32; px++) if ((px - x) ** 2 + (py - y - dy) ** 2 <= (r + dr) ** 2) g.fillRect(px, py, 1, 1); };
    blob('#9fd8ff', 1.5, 0); blob('#ffffff', 0, -0.5);
    const t = new THREE.CanvasTexture(c); t.magFilter = t.minFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace;
    return t;
  });
  let a = 0x51ced;
  const rnd = () => { a = (Math.imul(a, 1664525) + 1013904223) >>> 0; return a / 4294967296; };
  for (let i = 0; i < 18; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: texs[i % 3], fog: false, transparent: true, depthWrite: false, alphaTest: 0.5 }));
    const w = 14 + rnd() * 12;
    s.scale.set(w, w * 14 / 32, 1); s.renderOrder = -1; scene.add(s);
    sky3.clouds.push({ s, az: rnd() * Math.PI * 2, el: 0.1 + rnd() * 0.32, drift: 0.004 + rnd() * 0.006 });
  }
}
const SKV = new THREE.Vector3();
function placeSky(s, x, y, z) { SKV.set(x, y, z).normalize().multiplyScalar(SKY_D); s.position.copy(camera.position).add(SKV); }
function updateSky() {
  if (!sky3.sun) initSky();
  const out = !G.dg;
  sky3.sun.visible = sky3.moon.visible = sky3.star.visible = out;
  for (const c of sky3.clouds) c.s.visible = out;
  if (!out) return;
  const a = ambient(), t = a.t ?? 0.5;
  const arc = (k) => { const th = k * Math.PI; return [Math.cos(th), Math.sin(th), 0.35 * Math.sin(th)]; };   // x east->west, up, south lean
  const ks = (t - 0.25) / 0.53;                         // 0 at sunrise, 1 at sunset
  const km = ((t + 0.5) % 1 - 0.25) / 0.53;             // the moon, half a day out of step
  const [sx, sy, sz] = arc(ks), [mx, my, mz] = arc(km);
  placeSky(sky3.sun, sx, sy, sz); sky3.sun.visible = sy > -0.15;
  sunDir.set(sx, sy, sz); moonDir.set(mx, my, mz);
  placeSky(sky3.moon, mx, my, mz); sky3.moon.visible = my > -0.15;
  placeSky(sky3.star, 0, 0.42, -1);                     // due north, fixed
  const L = a.light ?? 1;
  sky3.star.material.opacity = Math.max(0.18, 1 - (L - 0.42) / 0.45);   // bright at night, a faint glint by day
  sky3.moon.material.opacity = Math.max(0.35, 1 - (L - 0.42) / 0.7);
  // clouds drift west on the wind (moved whenever a frame is drawn; no extra frames just for them) and take the
  // light's tint: white by day, peach at dawn/dusk, dim indigo at night
  const sec = performance.now() / 1000;
  COL.setRGB(a.tint[0] / 255, a.tint[1] / 255, a.tint[2] / 255).multiplyScalar(0.35 + 0.65 * L).lerp(COL2.set(0x2a1214), .97 * hell);          // smoke over hell
  for (const c of sky3.clouds) {
    const az = c.az + sec * c.drift;
    placeSky(c.s, -Math.cos(az), c.el, Math.sin(az));
    c.s.material.color.copy(COL);
  }
}


function initDome() {
  dome = new THREE.Mesh(new THREE.SphereGeometry(120, 24, 14), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { hor: { value: new THREE.Color() }, zen: { value: new THREE.Color() }, sunD: { value: sunDir }, glow: { value: new THREE.Color() }, night: { value: 0 } },
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 d; uniform vec3 hor, zen, sunD, glow; uniform float night;
      float h(vec3 p){ return fract(sin(dot(p, vec3(12.9, 78.2, 37.7))) * 43758.5); }
      void main(){ vec3 n = normalize(d); vec3 c = mix(hor, zen, pow(clamp(n.y * 1.5, 0., 1.), .6));
        c += glow * (pow(max(dot(n, sunD), 0.), 8.) * .35 + pow(max(dot(n, sunD), 0.), 90.) * .8);
        vec3 q = floor(n * 75.); c += night * step(.9965, h(q)) * step(.05, n.y) * vec3(.9, .95, 1.1) * (.4 + h(q + 3.));
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }` }));
  dome.renderOrder = -3; dome.frustumCulled = false; scene.add(dome);
}
const SKY_DAY = new THREE.Color(0xa9cdee), ZEN_DAY = new THREE.Color(0x3f7fd0), SKY_NIGHT = new THREE.Color(0x1a1a44), ZEN_NIGHT = new THREE.Color(0x070618), TOMB = new THREE.Color(0x0a0710), HELL = [new THREE.Color(0xa8583a), new THREE.Color(0x33222a)], HELL_N = [new THREE.Color(0x46160f), new THREE.Color(0x0e0508)], tint = new THREE.Color(), sky = new THREE.Color(), zen = new THREE.Color();
let night = 0, hell = 0, haze = 0, lastLight = 0;                              // hell, haze: 0..1, eased, so the sky turns as you cross the ridge
function updateLight(now) {
  const a = ambient(), L = a.light ?? 1, bio = biome(Math.round(c.x), Math.round(c.y)), flick = 1 + .07 * Math.sin(now / 90) + .05 * Math.sin(now / 37);
  gl.shadowMap.autoUpdate = !G.dg;                       // no sun underground, so nothing to draw shadows for
  night = G.dg ? 1 : Math.max(0, Math.min(1, (1 - L) / .5));
  dome.visible = !G.dg;
  const dt = Math.min(1000, now - lastLight); lastLight = now;
  hell += ((!G.dg && bio === 5 ? 1 : 0) - hell) * (1 - Math.exp(-dt / 900)); haze += (Math.max(hell * .3, G.dg ? 0 : heatAt(Math.round(c.x), Math.round(c.y))) - haze) * (1 - Math.exp(-dt / 400));
  if (G.dg) {
    sky.copy(TOMB); hemi.color.set(0xa294c8); hemi.groundColor.set(0x4a3a56); hemi.intensity = 1.7; sun.intensity = 0;
    torch.intensity = 3.2 * (1 + .4 * over) * flick; torch.distance = (a.radius || 9) + 7; U.uMist.value = .25;
    scene.fog.near = 3; scene.fog.far = (a.radius || 9) + 8;
  } else {
    tint.setRGB(a.tint[0] / 255, a.tint[1] / 255, a.tint[2] / 255);
    sky.copy(SKY_DAY).lerp(SKY_NIGHT, night).multiply(COL.copy(tint).lerp(COL2.set(1, 1, 1), .25)); zen.copy(ZEN_DAY).lerp(ZEN_NIGHT, night);
    if (hell > .004) { sky.lerp(COL.copy(HELL[0]).lerp(HELL_N[0], night), hell); zen.lerp(COL.copy(HELL[1]).lerp(HELL_N[1], night), hell); }
    const up = sunDir.y > .02, dir = up ? sunDir : moonDir, low = up ? Math.min(1, sunDir.y * 2.6) : 1;
    sun.color.set(up ? 0xfff0d0 : 0x8fa8ff); if (up) sun.color.lerp(COL.set(0xff8a3a), 1 - low);
    sun.intensity = up ? .5 + 2.3 * Math.min(1, sunDir.y * 3) : .75;
    // the light never sinks below ~17 degrees, or its shadows would cross the whole map
    sun.position.copy(dir); sun.position.y = Math.max(.3, dir.y); sun.position.normalize().multiplyScalar(45);
    const gx = Math.round(c.x / 2) * 2, gy = Math.round(c.y / 2) * 2;
    sun.target.position.set(gx, 0, gy); sun.position.add(sun.target.position);
    hemi.color.copy(sky).lerp(COL.set(0xffffff), .35); hemi.groundColor.set(0x6a5a48).lerp(COL.set(0x1c1a34), night); hemi.intensity = 1.35 - .55 * night;
    torch.intensity = 2.8 * night * flick; torch.distance = 9;
    if (hell > .004) { sun.color.lerp(COL.set(0xff9a5a), .7 * hell); sun.intensity *= 1 - .3 * hell; hemi.color.lerp(COL.set(0xd88a70), .6 * hell); hemi.groundColor.lerp(COL.set(0xd8401a), .75 * hell); hemi.intensity += .35 * hell; }   // smoke above, fire below
    const dawn = a.t < .36 ? 1 : 0; U.uMist.value = Math.max(bio === 1 ? .6 : 0, dawn * .55 * (1 - Math.abs((a.t || 0) - .28) * 9 > 0 ? 1 : .4), night * .35);
    scene.fog.near = 9; scene.fog.far = VIEW_FAR - 1 - (16 - 7 * hell) * night;
  }
  scene.fog.color.copy(sky); gl.setClearColor(sky);
  const u = dome.material.uniforms; u.hor.value.copy(sky); u.zen.value.copy(zen); u.glow.value.copy(sun.color).multiplyScalar(sunDir.y > -.1 ? 1 : 0); u.night.value = night * (1 - .85 * hell);
  torch.position.set(pivot.x + Math.cos(c.yaw) * .7 * c.side + Math.sin(c.yaw) * .7, camZ + 1.65, pivot.y - Math.sin(c.yaw) * .7 * c.side + Math.cos(c.yaw) * .7);   // over the shoulder, so it lights the hero's back too
  U.uSky.value.copy(sky).lerp(zen, .35); U.uZen.value.copy(G.dg ? sky : zen); U.uSun.value.copy(sunDir.y > .02 ? sunDir : moonDir).normalize(); U.uSunCol.value.copy(sun.color).multiplyScalar(G.dg ? .15 : sunDir.y > .02 ? 1 : .35);
  U.uSee.value = Math.max(1.6, camD + .1); U.uOver.value = open; U.uTime.value = now / 1000; U.uHero.value.set(c.x, c.y); U.uWind.value = G.dg ? 0 : bio === 3 ? 1.6 : 1;
}
const COL2 = new THREE.Color();

// ---- drifting motes: pollen, fireflies, snow, ash, sand; a box of points that wraps round the camera ---------------------
const MOTES = [[0xfff3b0, .25, .05, 5], [0xcfe8a8, .15, .06, 5], [0xcfc8d8, .3, -.06, 4], [0xffffff, .7, -.9, 7], [0xe8cf98, 1.6, .02, 4], [0xff6a1a, .25, .55, 5]];   // colour, drift, fall, size by biome
function initDust() {
  const N = 420, p = new Float32Array(N * 3); for (let i = 0; i < N * 3; i++) p[i] = Math.random() * 22;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  dust = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false,
    uniforms: { cam: { value: new THREE.Vector3() }, t: { value: 0 }, vel: { value: new THREE.Vector2() }, col: { value: new THREE.Color() }, size: { value: 4 }, fly: { value: 0 }, amt: { value: 1 } },
    vertexShader: `uniform vec3 cam; uniform float t, size, fly; uniform vec2 vel; varying float a;
      void main(){ vec3 q = position + vec3(vel.x * t + sin(t * .7 + position.y) * .5, vel.y * t + sin(t * .9 + position.x) * .3, cos(t * .6 + position.x) * .5);
        q = mod(q - cam + 11., 22.) - 11. + cam; vec4 m = viewMatrix * vec4(q, 1.); gl_Position = projectionMatrix * m;
        float tw = max(0., sin(t * 2. + position.x * 9.)); a = (1. - smoothstep(6., 11., length(m.xyz))) * smoothstep(.6, 1.6, -m.z) * mix(.75, tw * 1.6, fly);
        gl_PointSize = clamp(size * 9. / max(.5, -m.z), 1., 6.); }`,
    fragmentShader: 'uniform vec3 col; uniform float fly, amt; varying float a; void main(){ gl_FragColor = vec4(col * (1. + fly * 2.5), a * amt);\n#include <colorspace_fragment>\n}' }));
  dust.frustumCulled = false; dust.renderOrder = 3; scene.add(dust);
}
function updateDust(now) {
  const b = biome(Math.round(c.x), Math.round(c.y)), m = MOTES[b] || MOTES[2], u = dust.material.uniforms, ff = !G.dg && night > .5 && b < 3;
  u.cam.value.copy(camera.position); u.t.value = now / 1000; u.col.value.set(ff ? 0xc8ff5a : G.dg ? 0xffc890 : m[0]); u.vel.value.set(G.dg ? .05 : ff ? .1 : m[1], G.dg ? .03 : ff ? .02 : m[2]); u.size.value = ff ? 5 : m[3]; u.fly.value = ff ? 1 : b === 5 && !G.dg ? .75 : 0; u.amt.value = ff || b === 5 ? 1 : .6;
}

// =====================================================================================================================
//  creatures: pixel cards, lit and shadowed like everything else. Items and people turn to face the camera; monsters are
//  two crossed cards in one mesh that turn with the monster's own heading, so they have a front, a side and some body
// =====================================================================================================================
const pool = [], geos = [new WeakMap(), new WeakMap()], disp = new WeakMap(), react = new Map(), ghosts = [];
let used = 0;
const size = m => (m.boss ? 1.5 : m.elite ? 1.15 : .95);
// monsters are drawn in profile looking right, and crossed cards are built half a radian off the axes: this turn lays the
// first card along the heading, head first, and the second square across it
const geoOf = (s, crossed) => { const by = geos[+crossed]; let g = by.get(s); if (!g) by.set(s, g = crossed ? cardGeometry(s, 2).rotateY(.5 - Math.PI / 2) : cardGeometry(s, 1)); return g; };
/** One card facing the camera or, given a heading, a crossed pair facing that way. */
function card(spr, x, y, z, sc, tag, shadow = true, yaw) {
  const geo = geoOf(spr, yaw !== undefined);
  let m = pool[used];
  if (!m) { m = pool[used] = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: texOf(spr), emissiveMap: texOf(spr), emissive: 0xffffff, alphaTest: .5, transparent: true })); m.material.shadowSide = THREE.DoubleSide; scene.add(m); }
  used++;
  if (m.material.map !== texOf(spr)) m.material.map = m.material.emissiveMap = texOf(spr);
  m.geometry = geo; m.visible = true; m.castShadow = shadow;
  m.position.set(x, z - curve(x, y), y); m.scale.set(sc, sc, sc); m.rotation.set(0, yaw ?? c.yaw, 0);
  m.material.emissive.setRGB(1, 1, 1); m.material.emissiveIntensity = 0; m.material.opacity = 1; m.userData.tile = tag;
  return m;
}
/** Smooth position: spreads each hop over the time the creature has been taking between hops, so walking looks continuous. */
function track(e, now) {
  let r = disp.get(e);
  if (!r) disp.set(e, r = { x: e.x, y: e.y, sx: e.x, sy: e.y, tx: e.x, ty: e.y, t0: 0, dur: 300, last: now, born: now });
  if (e.x !== r.tx || e.y !== r.ty) {
    if (Math.abs(e.x - r.x) > 2.6 || Math.abs(e.y - r.y) > 2.6) { r.x = r.sx = e.x; r.y = r.sy = e.y; } else { r.sx = r.x; r.sy = r.y; }
    r.dur = Math.max(160, Math.min(520, (now - r.last) * 1.04)); r.last = r.t0 = now; r.tx = e.x; r.ty = e.y;
  }
  const k = Math.min(1, (now - r.t0) / r.dur); r.x = r.sx + (r.tx - r.sx) * k; r.y = r.sy + (r.ty - r.sy) * k; r.go = k < 1;
  return r;
}
/** Which way a monster faces: at the nearest hero once awake, unless it is running from them; otherwise where it last went. */
function heading(q, r, dt) {
  let dx = r.tx - r.sx, dy = r.ty - r.sy;
  if (q.awake) {
    let hx = c.x - r.x, hy = c.y - r.y;
    for (const [h, o] of others) if (!h.seat.over && !h.seat.collapsed && Math.hypot(o.x - r.x, o.y - r.y) < Math.hypot(hx, hy)) { hx = o.x - r.x; hy = o.y - r.y; }
    if (!r.go || dx * hx + dy * hy >= 0) { dx = hx; dy = hy; }
  }
  if (r.h === undefined) r.h = (q.x * 7 + q.y * 3) % 6;
  if (dx || dy) { const d = Math.atan2(dx, dy) - r.h; r.h += Math.atan2(Math.sin(d), Math.cos(d)) * (1 - Math.exp(-dt / 140)); }
  return r.h;
}
const near = (e, r) => Math.abs(e.x - c.x) < r && Math.abs(e.y - c.y) < r;
function creatures(now, dt) {
  used = 0;
  G.items.forEach((it, k) => {
    const i = k.indexOf(','); let x = +k.slice(0, i), y = +k.slice(i + 1);
    if (!G.dg) { x += Math.round((c.x - x) / WS) * WS; y += Math.round((c.y - y) / WS) * WS; }
    if (Math.abs(x - c.x) > 24 || Math.abs(y - c.y) > 24 || !isVis(x, y)) return;
    const m = card(assets.sprite(assets.itemSpriteId(it)), x, y, standY(x, y) + .16 + .06 * Math.sin(now / 420 + x), .75, { x, y }), s = itemShine(it);
    m.material.emissiveIntensity = .25; if (s) { m.material.emissive.set(s); m.material.emissiveIntensity = 1.3 + .5 * Math.sin(now / 260); }
  });
  for (const n of G.npcs) {
    if (!near(n, 30)) continue;
    const r = track(n, now); if (!isVis(n.x, n.y)) continue;
    const m = card(assets.sprite('npc/' + (n.look || n.id)), r.x, r.y, standY(n.x, n.y) + (r.go ? Math.abs(Math.sin(now / 90)) * .05 : 0), 1.02, { x: n.x, y: n.y });
    m.scale.y *= 1 + .015 * Math.sin(now / 480 + n.x); m.material.emissiveIntensity = flashOf(n);
  }
  for (const q of G.mons) {
    if (!near(q, 30)) continue;
    const r = track(q, now); if (!shown(q)) { r.born = now; continue; }
    const sc = size(q), z = isDeep(q.x, q.y) ? -.35 : standY(q.x, q.y), ph = now / 480 + (q.x * 7 + q.y * 3) % 6;
    r.z = r.z === undefined || Math.abs(r.z - z) > 1.5 ? z : r.z + (z - r.z) * .2;
    const m = card(assets.sprite(assets.monSpriteId(q)), r.x, r.y, r.z + (r.go ? Math.abs(Math.sin(now / 95 + ph)) * .09 : 0), sc, { x: q.x, y: q.y }, true, heading(q, r, dt));
    m.material.opacity = Math.min(1, (now - r.born) / 260);
    const b = r.go ? .05 * Math.sin(now / 95 + ph) : .022 * Math.sin(ph); m.scale.y = sc * (1 + b); m.scale.x = sc * (1 - b);
    let glow = flashOf(q) * 1.4;
    if (glow > 0) m.material.emissive.setRGB(1, 1, 1); else if (q.boss || q.elite) { m.material.emissive.set(q.boss ? 0xff4a3a : 0xb060ff); glow = .25 + .12 * Math.sin(now / 300); }
    const a = react.get(q);
    if (a) {
      const el = performance.now() - a.t0, dx = r.x - c.x, dy = r.y - c.y, L = Math.hypot(dx, dy) || 1;
      if (a.k === 'wind') {                                      // the telegraph: crouch, lean back, burn red, then flash: roll now
        if (!(q.wu > 0)) react.delete(q);                        // landed, or was spoiled
        else {
          const k = tell(el, a.ticks), B = a.big ? 1.9 : 1;
          m.scale.y *= 1 - .16 * k * B; m.scale.x *= 1 + .1 * k * B; m.position.x += dx / L * .2 * k * B + Math.sin(now / 22) * .02 * k * B; m.position.z += dy / L * .2 * k * B;
          if (k >= 1) { m.material.emissive.setRGB(1, .8, .45); glow = a.big ? 3 : 2.2; } else if (glow < .9) { m.material.emissive.setRGB(1, .28 - .2 * (B - 1), .08); glow = .35 + 1.3 * k * B + .3 * Math.sin(now / (a.big ? 110 : 45)); }
        }
      } else if (a.k === 'stag') {                               // balance broken: reeling, glowing gold, open to an execution
        if (el > 1900) react.delete(q);
        else { m.rotation.z = .3 * Math.sin(now / 150) * (1 - el / 2400); m.scale.y *= .86; if (glow < .9) { m.material.emissive.setRGB(1, .74, .12); glow = 1.25 + .5 * Math.sin(now / 70); } }
      } else {
        const k = el / (a.k === 'knock' ? (a.big ? 260 : 170) : 260);
        if (k >= 1) react.delete(q);
        else { const e = Math.sin(k * Math.PI), amt = a.k === 'knock' ? (a.big ? .5 : .24) : -.7; m.position.x += dx / L * amt * e; m.position.z += dy / L * amt * e; m.scale.x *= 1 + .16 * e; m.scale.y *= a.k === 'knock' ? 1 - .16 * e : 1 + .1 * e; }
      }
    }
    m.scale.z = m.scale.x; m.material.emissiveIntensity = glow;
  }
  for (const m of react.keys()) if (!G.mons.includes(m)) react.delete(m);
  let parts = 0;
  for (let i = ghosts.length - 1; i >= 0; i--) {                  // the dead topple and dissolve
    const g = ghosts[i], k = (performance.now() - g.t0) / (g.how === 'fall' ? 520 : 1100); if (k >= 1) { ghosts.splice(i, 1); continue; }
    const z = standY(Math.round(g.x), Math.round(g.y)), n = g.how === 'cut' ? 2 : 1; parts += n;
    for (let h = 0; h < n; h++) {
      const m = card(g.spr, g.x, g.y, z, g.sc, null, k < .5, g.how === 'cut' ? undefined : g.h);
      m.material.alphaTest = .5 * (1 - k * k); m.material.opacity = 1 - k ** 4;
      if (g.how === 'fall') { m.rotation.z = g.side * 1.5 * Math.min(1, k * k * 2.4); m.material.emissive.setRGB(1, .75, .35); m.material.emissiveIntensity = 1.8 * k; } else if (g.how === 'crush') { const e = Math.min(1, k * 7); m.scale.y *= 1 - .9 * e; m.scale.x *= 1 + .8 * e; m.scale.z = m.scale.x; } else {
        m.geometry = halves(g.spr)[h];                             // the top slides off along the cut, the legs give way after it
        const q = k * 1.5, s = g.side * q * .75 * (h ? -.15 : 1), H = halves(g.spr).drop / PX * g.sc;
        m.position.x += Math.cos(c.yaw) * s; m.position.z -= Math.sin(c.yaw) * s;
        if (!h) { m.position.y += Math.max(-H, .3 * q - 1.9 * q * q); m.rotation.z = -g.side * Math.min(1.45, q * 1.9); } else m.rotation.z = g.side * 1.45 * Math.min(1, Math.max(0, k - .3) * 2.4) ** 2;
      }
    }
  }
  for (let i = used; i < pool.length; i++) pool[i].visible = false;
  for (let i = 0; i < used - parts; i++) pool[i].material.alphaTest = .5;
}

// ---- heroes ---------------------------------------------------------------------------------------------------------
const layer = h => (h.seat && h.seat.dg ? h.seat.dg.k + '#' + h.seat.fi : 'ow');
function heroes(now, dt) {
  const hz = standY(Math.round(c.x), Math.round(c.y)), swim = isDeep(Math.round(c.x), Math.round(c.y));
  if (c.cl) camZ += (c.cl.z - camZ) * (1 - Math.exp(-dt / 25)); else camZ += ((swim ? -.45 : hz) - camZ) * (1 - Math.exp(-dt / 65));
  const frozen = performance.now() < c.stop ? 0 : dt;
  me.root.visible = camD > .75;
  me.update(G.P, { x: c.x, y: c.y, z: camZ, face: c.face, speed: c.moving, act: c.act, swim, cl: c.cl && c.cl.at, grab: c.grab, dead: !!G.over, hurt: Math.max(0, 1 - (performance.now() - hurtT) / 260) }, frozen);
  const seen = new Set(), key = G.dg ? G.dg.k + '#' + G.dg.i : 'ow';
  if (G.players && G.players.size > 1) for (const h of G.players.values()) {
    if (h === G.P || !h.seat || layer(h) !== key || !near(h, 32)) continue;
    seen.add(h);
    let o = others.get(h); if (!o) others.set(h, o = { fig: makeHero(scene), x: h.x, y: h.y, z: 0, face: 0, r: 0, s: 0, act: null });
    const p = h.seat.pose || { a: 0, r: 0, s: 0 };
    if (climber(h, o, dt)) continue;
    const d = Math.hypot(h.x - o.x, h.y - o.y);
    if (d > 4) { o.x = h.x; o.y = h.y; }
    const k = Math.min(1, Math.max(3.5, d * 4.5) * dt / 1000 / (d || 1)), mx = (h.x - o.x) * k, my = (h.y - o.y) * k; o.x += mx; o.y += my;
    if (p.r !== o.r) { o.r = p.r; o.act = { k: 'roll', t: 0, dur: 700 }; } else if (p.s !== o.s) { o.s = p.s; const mv = moveFor(h.wep, p.m || 0); o.act = { k: 'swing', t: mv.ms * mv.hit * .72, dur: mv.ms, at: mv.ms * mv.hit, style: mv.style, big: mv.big, full: p.m === 11 }; }
    if (o.act && (o.act.t += dt) > o.act.dur) o.act = null;
    const face = d > .15 && !o.act ? Math.atan2(-mx, -my) : p.a; o.face += Math.atan2(Math.sin(face - o.face), Math.cos(face - o.face)) * (1 - Math.exp(-dt / 90));
    const wet = isDeep(h.x, h.y); o.z += ((wet ? -.45 : standY(h.x, h.y)) - o.z) * (1 - Math.exp(-dt / 80));
    o.fig.update(h, { x: o.x, y: o.y, z: o.z - curve(o.x, o.y), face: o.face, speed: Math.hypot(mx, my) / (dt / 1000), act: o.act, swim: wet, dead: h.seat.over || h.seat.collapsed, hurt: 0 }, dt);
  }
  for (const [h, o] of others) if (!seen.has(h)) { o.fig.dispose(); others.delete(h); }
}

/** Another hero on the rock: they climb the way you do. True while that is all there is to draw of them. */
function climber(h, o, dt) {
  const was = o.tx !== undefined && climbable(o.tx, o.ty), on = climbable(h.x, h.y), one = Math.max(Math.abs(h.x - o.tx), Math.abs(h.y - o.ty)) === 1;
  if (h.x !== o.tx || h.y !== o.ty) { o.mv = (was || on) && one && Math.hypot(h.x - o.x, h.y - o.y) < 1.8 ? climbMove(o.x, o.y, o.z, h.x, h.y, standY, sideOf) : null; o.tx = h.x; o.ty = h.y; }
  if (o.mv && (o.mv.t += dt) > o.mv.dur) o.mv = null;
  if (!o.mv && !(on && Math.hypot(h.x - o.x, h.y - o.y) < .6)) return false;
  const at = o.mv ? climbAt(o.mv) : { x: o.x, y: o.y, z: standY(h.x, h.y), k: 'rest', ph: 0, face: o.face };
  o.x = at.x; o.y = at.y; o.z = at.z; o.face = at.face; o.act = null;
  o.fig.update(h, { x: o.x, y: o.y, z: o.z - curve(o.x, o.y), face: o.face, speed: 0, act: null, swim: false, cl: at, dead: h.seat.over || h.seat.collapsed, hurt: 0 }, dt);
  return true;
}

// ---- camera: follows with a little lag, pulls in when something solid is in the way -------------------------------------
let duel = 0, tilt = 0, orbit = 0, squeeze = 1, over = 0, open = 0;
const ROOM_VIEW = 1.7;                                         // tiles behind the hero, even with their back to a dungeon wall
const WALL_VIEW = 1.35;                                        // on a cliff: how far round the camera may go before the rock is in the way
function cam(dt) {
  // climbing it looks down over the hero's head; and facing out from a cliff it swings round to the side, not into the rock
  const at = c.cl && c.cl.at, up = at && at.wall && c.cl.mv && Math.abs(c.cl.mv.bz - c.cl.mv.z) > 1.2, r = up ? Math.atan2(Math.sin(c.yaw - c.face), Math.cos(c.yaw - c.face)) : 0, sg = Math.abs(orbit) > .05 ? -Math.sign(orbit) : Math.sign(r) || 1;
  tilt += ((up ? .3 : c.cl ? .15 : 0) - tilt) * (1 - Math.exp(-dt / 300));
  orbit += ((Math.abs(r) > WALL_VIEW ? sg * WALL_VIEW - (r * sg < 0 ? r + sg * 2 * Math.PI : r) : 0) - orbit) * (1 - Math.exp(-dt / 240));
  const yaw = c.yaw + orbit, pitch = Math.max(-1.25, c.pitch - tilt);
  const k = 1 - Math.exp(-dt / 70);
  if (Math.hypot(c.x - pivot.x, c.y - pivot.y) > 5) { pivot.x = c.x; pivot.y = c.y; }
  pivot.x += (c.x - pivot.x) * k; pivot.y += (c.y - pivot.y) * k;
  // close to a locked enemy the camera swings wider and higher, so the hero does not stand in front of it
  duel += ((c.lock && Math.hypot(c.lock.x - c.x, c.lock.y - c.y) < 4 ? 1 : 0) - duel) * (1 - Math.exp(-dt / 220));
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), far = BACK * (1 - c.zoom * .13) + .35 * duel; let side = (SHOULDER + .15 * duel) * c.side * Math.min(1, far / BACK);
  const h = camZ + HEAD + .12 + .2 * duel, bx = sy * cp, by = cy * cp, bz = -sp;           // backwards from the view direction
  if (G.dg) {                                                                    // in a narrow passage the camera comes in behind the hero's head
    const tight = [-1, 1].some(e => [.6, camD].some(d => coverAt(pivot.x + cy * .75 * e + bx * d, pivot.y - sy * .75 * e + by * d) > h)); squeeze += ((tight ? .3 : 1) - squeeze) * (1 - Math.exp(-dt / 160)); side *= squeeze;
  }
  let free = far;
  for (let d = .2; d <= far; d += .12) { const f = d / far, x = pivot.x + bx * d + cy * side * f, y = pivot.y + by * d - sy * side * f; if ([0, G.dg ? .26 : 0].some(e => coverAt(x + cy * e * c.side, y - sy * e * c.side) > h + bz * d - .12)) { free = Math.max(.08, d - .25); break; } }
  // in a dungeon it rises over the walls as it looks down, and never comes nearer than ROOM_VIEW; the rock then in the way dissolves (mats.js)
  const wall = free; over = G.dg ? smooth((-pitch - .35) / .35) : 0;
  if (G.dg) free = Math.max(Math.min(far, ROOM_VIEW), free + (far - free) * over);
  if (c.cl && free < camD) camD = free;                        // never inside the rock, not even for a frame
  camD += (free - camD) * (free < camD ? 1 - Math.exp(-dt / 35) : 1 - Math.exp(-dt / 260));
  open += ((G.dg ? Math.max(over, smooth((camD - wall) * 2)) : 0) - open) * (1 - Math.exp(-dt / 90));
  const f = camD / far, s = shake() || {}, sx = (s.x || 0) * .004, kick = STILL ? 0 : Math.max(0, 1 - (performance.now() - kickT) / 170) ** 2;
  camera.position.set(pivot.x + bx * camD + cy * (side * f + sx), h + bz * camD + (s.y || 0) * .004, pivot.y + by * camD - sy * (side * f + sx));
  camera.rotation.set(pitch + .02 * kick, yaw, .012 * kick * c.side);
  const fov = FOV + (c.sprinting && !STILL ? 6 : 0) - 3 * kick + (camera.aspect < 1 ? 12 : 0); if (Math.abs(fov - camera.fov) > .02) { camera.fov += (fov - camera.fov) * (1 - Math.exp(-dt / 120)); camera.updateProjectionMatrix(); }
}

export function render(now) {
  if (!gl || !G.P) return;
  const raw = now - lastNow, dt = Math.max(1, Math.min(60, raw)); lastNow = now;
  const t0 = performance.now();
  if (document.pointerLockElement === ov && (panelOpen() || popOpen() || titleVisible() || G.over)) document.exitPointerLock();
  control.update(dt, t0);
  updateWorld(Math.round(c.x), Math.round(c.y), artVer);
  heroes(now, dt); cam(dt); camera.updateMatrixWorld();
  updateSky(); updateLight(now); updateLights(c.x, c.y, now); updateDust(now); dome.position.copy(camera.position);
  creatures(now, dt); updateLife(dt, now, night > .5); updateGore(performance.now() < c.stop ? 0 : dt);
  const L = c.lock && disp.get(c.lock); reticle.visible = !!L;
  if (L) reticle.position.set(L.x, standY(c.lock.x, c.lock.y) + .62 * size(c.lock) - curve(L.x, L.y), L.y);
  gl.info.reset(); U.uPool.value = G.dg ? 1 : 0; U.uFine.value = tier === 'low' ? 0 : 1;
  const hurt = Math.max(0, 1 - (performance.now() - hurtT) / 500) * .8, low = !G.over && G.P.hp / G.P.max < .25 ? .3 + .15 * Math.sin(now / 180) : 0;
  if (TIERS[tier].post) renderPost(gl, scene, camera, night, Math.max(hurt, low), haze, hell); else { U.uRefr.value = 0; camera.layers.enable(WATER_LAYER); gl.setRenderTarget(null); gl.render(scene, camera); }
  overlay();
  updateHud3(c, now);
  updateAmbient(now, night, G.mons.some(m => m.awake && shown(m) && near(m, 9)), c.yaw);
  stats.ms = performance.now() - t0; stats.frame += (raw - stats.frame) * .05;
  govern(raw);
}

// =====================================================================================================================
//  overlay canvas: numbers, bars, names (projected through the 3D camera)
// =====================================================================================================================
const PV = new THREE.Vector3(), fxView = { S: 3, w: 1, h: 1, dpr: 1, toScreen(x, y) {
  const own = Math.round(x) === G.P.x && Math.round(y) === G.P.y, p = own ? proj(c.x, c.y, camZ + .5) : proj(x, y, standY(Math.round(x), Math.round(y)) - curve(x, y));
  return p ? { x: p.x, y: p.y, k: Math.min(fxS * 1.5, Math.max(fxS * .5, p.ppu / PX * .8)) } : { x: -1e5, y: -1e5, k: 1 };
} };
function proj(x, y, z) {
  PV.set(x, z, y); const d = PV.distanceTo(camera.position); PV.project(camera);
  if (PV.z > 1 || PV.z < -1) return null;
  return { x: (PV.x + 1) / 2 * ov.width, y: (1 - PV.y) / 2 * ov.height, ppu: ov.height / (2 * Math.tan(camera.fov * Math.PI / 360) * Math.max(.3, d)), d };
}
function bar(p, w, f, col, h = Math.max(4 * dpr, w * .09)) { const x = Math.round(p.x - w / 2), y = Math.round(p.y - h), b = Math.max(1, Math.round(1.5 * dpr)); octx.fillStyle = '#1a1023'; octx.fillRect(x - b, y - b, w + 2 * b, h + 2 * b); octx.fillStyle = col; octx.fillRect(x, y, Math.max(1, Math.round(w * f)), h); }
function label(txt, x, y, px, col) { octx.font = `${Math.round(px)}px "Titan One", system-ui, sans-serif`; octx.textAlign = 'center'; octx.textBaseline = 'alphabetic'; octx.lineWidth = px * .28; octx.lineJoin = 'round'; octx.strokeStyle = '#2a0a3a'; octx.strokeText(txt, x, y); octx.fillStyle = col; octx.fillText(txt, x, y); }
const HB = document.getElementsByClassName('hb-b');
/** The fight's bar: wide, low and always in the same place, like the games this borrows from. */
function bossBar(m) {
  const slim = innerWidth < 600, menu = HB[0] && HB[0].getBoundingClientRect(), y = (menu && menu.top > innerHeight / 2 ? menu.top : innerHeight) * dpr - (slim ? 186 : 14) * dpr, w = Math.min(ov.width * (slim ? .8 : .42), 560 * dpr);      // upright phone: above the buttons
  bar({ x: ov.width / 2, y }, w, Math.max(0, m.hp / m.max), '#ff5d6c', 9 * dpr);
  label(m.name || theName(m, true), ov.width / 2, y - 16 * dpr, (slim ? 13 : 15) * dpr, '#ffe9a8');
}
/** Somebody out of sight is winding up: a red arc round the middle of the screen, on their side of it. */
function behind(m, r) {
  const a = react.get(m); if (!a || a.k !== 'wind') return;
  const p = proj(r.x, r.y, standY(m.x, m.y) + .5); if (p && p.x > 0 && p.x < ov.width && p.y > 0 && p.y < ov.height) return;
  const to = -Math.PI / 2 - (Math.atan2(c.x - r.x, c.y - r.y) - c.yaw), k = tell(performance.now() - a.t0, a.ticks);
  octx.globalAlpha = .35 + .65 * k; octx.strokeStyle = k >= 1 ? '#ffd9a0' : '#ff3b30'; octx.lineWidth = (a.big ? 13 : 8) * dpr; octx.lineCap = 'round';
  octx.beginPath(); octx.arc(ov.width / 2, ov.height / 2, Math.min(ov.width, ov.height) * .34, to - .28, to + .28); octx.stroke(); octx.globalAlpha = 1;
}
function overlay() {
  octx.setTransform(1, 0, 0, 1, 0, 0); octx.clearRect(0, 0, ov.width, ov.height);
  Object.assign(fxView, { S: fxS, w: ov.width, h: ov.height, dpr });
  drawFx(octx, fxView, 'world');
  const boss = G.mons.filter(m => m.boss && shown(m) && near(m, 12) && (m.awake || m === c.lock)).sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y))[0];
  if (boss) bossBar(boss);
  for (const m of G.mons) {
    if (disp.has(m)) behind(m, disp.get(m));
    if (m === boss) continue;
    const lock = m === c.lock; if (!near(m, 12) || !shown(m) || (m.hp >= m.max && !lock && !m.boss && !m.elite)) continue;
    const r = disp.get(m), s = assets.sprite(assets.monSpriteId(m)); if (!r) continue;
    const p = proj(r.x, r.y, standY(m.x, m.y) + s.ay / PX * size(m) + .12 - curve(r.x, r.y)); if (!p) continue;
    const f = Math.max(0, m.hp / m.max), w = Math.round(Math.max(30 * dpr, Math.min(150 * dpr, .8 * p.ppu * (m.boss ? 1.6 : 1))));
    bar(p, w, f, f > .5 ? '#7dff8a' : f > .25 ? '#ffd23f' : '#ff5d6c');
    if (lock || m.boss) { let col = '#fff'; try { col = con(m).color || col; } catch (e) { /* no colour */ } label(m.name || theName(m, true), p.x, p.y - 12 * dpr, 13 * dpr, col); }
  }
  for (const [h, o] of others) { const p = proj(o.x, o.y, o.z + 1.35 - curve(o.x, o.y)); if (!p) continue; bar(p, Math.round(54 * dpr), Math.max(0, h.hp / h.max), '#7dff8a'); label(h.seat.name || 'Someone', p.x, p.y - 10 * dpr, 13 * dpr, '#8fd3ff'); }
  drawFx(octx, fxView, 'overlay');
}

// ---- picking and anchoring -------------------------------------------------------------------------------------------
const NDC = new THREE.Vector2();
export function pickTile(px, py) {
  const r = cv3.getBoundingClientRect(); NDC.set((px - r.left) / r.width * 2 - 1, -((py - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(NDC, camera); ray.far = VIEW_FAR;
  for (const h of ray.intersectObjects(pool.slice(0, used), false)) if (h.object.userData.tile) return { ...h.object.userData.tile };
  return pickWorld(ray);
}
export function tileToClient(x, y) { const r = cv3.getBoundingClientRect(), p = proj(x, y, standY(x, y) + .5 - curve(x, y)); return p ? { x: r.left + p.x / dpr, y: r.top + p.y / dpr } : { x: r.width / 2, y: r.height * .6 }; }
