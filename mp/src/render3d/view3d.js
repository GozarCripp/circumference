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
import { shown, leapTo } from '../game/monsters.js';
import { enemyById } from '../data/bestiary.js';
import { con, theName } from '../game/combat.js';
import { drawn, isDeep, biome, climbable, los } from '../world/world.js';
import { WS, NUKE_R, dayInfo } from '../core/config.js';
import { WK } from '../core/util.js';
import { panelOpen, veil } from '../ui/dom.js';
import { popOpen } from '../ui/popup.js';
import { titleVisible } from '../ui/title.js';
import { U, CURVE, crisp, hashc } from './mats.js';
import { initWorld3d, updateWorld, cullWorld, invalidate, changed, setGrass, setReach, standY, coverAt, sideOf, pickWorld, WATER_LAYER, cardGeometry, texOf, PX, VIEW_FAR } from './world3d.js';
import { makeHero } from './hero3d.js';
import { phone } from './hud3.js';
import { initPrints, clearPrints, tread } from './prints3d.js';
import { initGore, updateGore, clearGore, splash, halves, shattered, bloody } from './gore.js';
import { moveFor, STAGGER, CHARGE } from '../game/moves.js';
import { potColor } from '../game/potions.js';
import { readDeed, readHit, POTS, CAST } from '../game/pose.js';
import { ROLLS, loadTier, rollMs } from './roll.js';
import { stairSide, updateWindows } from './dungeon3d.js';
import { IN, OUT, PACE, inDoor, onStairs } from './passage.js';
import { tell, moveOf } from '../game/souls.js';
import { ease, glide, share, gaitOf, GAITS, pose, rest, windPose, stagPose, fallPose, noticePose, FALL, LEAP } from './monmotion.js';
import { initShots, updateShots, flushShots, clearShots, shoot, struck, puff, wake, stars, motes, vines, DUST, EMBER } from './shots3d.js';
import { talkPose, greetPose, idlePose, glance, fearPose, paper, GREET } from './people3d.js';
import { initLife3d, updateLife, setLife, zooList } from './life3d.js';
import { heatAt } from './land.js';
import { bounce, fling } from './parts3d.js';
import { initSky, updateSky, paintSky, PAPER, sunDir, moonDir } from './sky3d.js';
import { renderPost } from './post.js';
import { cacheShadows } from './shadow3d.js';
import { pacer, watch, again, gap } from './pace.js';
import { initLights, updateLights } from './lights3d.js';
import { updateFire } from './fire3d.js';
import { initSparks, updateSparks, clearSparks, spells } from './sparks3d.js';
import { initWeather, updateWeather, weatherLight, W } from './weather3d.js';
import { initHud3, updateHud3, LOOK } from './hud3.js';
export { touchStick, padsDim } from './hud3.js';
import { initAmbient, updateAmbient, roar } from '../audio/ambient.js';
import { climbMove, climbAt } from './climb3d.js';
import * as control from './control.js';
import { floatAt } from './rod3d.js';
import { terr } from '../world/world.js';

const { c } = control;
const FOV = 66, BACK = phone ? 4.6 : 2.9, HEAD = phone ? 1.3 : 1.02, SHOULDER = .5;       // camera: distance behind, height, offset to the side
const TIERS = {                                                // graphics settings
  high: { px: 1.5, shadow: 2048, post: true, grass: 1, life: 1, far: 44 },
  medium: { px: 1, shadow: 1024, post: true, grass: .55, life: .8, far: 44 },
  low: { px: .75, shadow: 0, post: false, grass: .2, life: .5, far: 32 },
};
let gl = null, scene = null, camera = null, cv3 = null, ov = null, octx = null, fxS = 3, dpr = 1;
let sun = null, hemi = null, torch = null, dust = null, me = null, reticle = null;
let retA = 0, retM = null; const retOff = new THREE.Vector3(), retAt = new THREE.Vector3();
let tier = 'high', autoTier = null, artVer = 0, lastNow = 0, camD = BACK, camZ = 0, hurtT = -1e9, kickT = -1e9, deadT = 0;
const pivot = { x: 0, y: 0 }, stats = { ms: 0, tier: '', frame: 16 };
const COL = new THREE.Color(), ray = new THREE.Raycaster();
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
  cacheShadows(gl, sun); scene.add(hemi, sun, sun.target, torch); for (const o of [hemi, sun, torch, ray]) o.layers.enable(WATER_LAYER);
  initLights(scene, () => tier !== 'low'); initWorld3d(scene, gl); initPrints(scene); initLife3d(scene); initDust(); initSky(scene); initWeather(scene);
  me = makeHero(scene); initGore(scene); initShots(scene);
  reticle = new THREE.Sprite(new THREE.SpriteMaterial({ map: crisp(dot()), fog: false, transparent: true, depthTest: false, depthWrite: false })); reticle.renderOrder = 9; reticle.scale.setScalar(.22); scene.add(reticle);
  control.initControl(canvas2d); initHud3(control); initAmbient(); initSparks(scene, whereAt); setFx3d(spells);
  const t = () => performance.now(), hold = ms => { c.stop = Math.max(c.stop, t() + ms); };
  on('asset', () => { artVer++; }); on('terrain', changed);
  for (const e of ['newgame', 'loaded', 'floor', 'room']) on(e, () => { invalidate(true); react.clear(); ghosts.length = 0; clearGore(); clearPrints(); clearSparks(); clearShots(); foe = null; });
  on('floor', leave); for (const e of ['newgame', 'loaded', 'room']) on(e, () => { if (door && !door.out) veil(); door = null; });
  const spill = (m, n, force) => { const r = disp.get(m) || m, dx = r.x - c.x, dy = r.y - c.y, L = Math.hypot(dx, dy) || 1; splash(r.x - dx / L * .15, r.y - dy / L * .15, (r.zz ?? standY(m.x, m.y)) + .55 * size(m), dx / L, dy / L, n, force); };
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
  on('stagger', e => { if (e && e.mon) { react.delete(e.mon); hold(110); kickT = t(); } });
  on('hurt', e => { hurtT = t(); if (e) { const by = e.by && Number.isFinite(e.by.x) ? e.by : null; myHit.a = by && (by.x !== c.x || by.y !== c.y) ? Math.atan2(c.x - by.x, c.y - by.y) : c.face; myHit.n = (e.dmg || 0) / G.P.max; } if (!e || !e.by || !Number.isFinite(e.by.x) || e.kind === 'poison') return; if (e.kind === 'range') struck(e.by); else react.set(e.by, { k: 'lunge', t0: t() }); });
  on('windup', e => { if (e && e.mon) react.set(e.mon, { k: 'wind', t0: t(), ticks: e.ticks, big: e.big, far: !!e.mon.far, shot: false }); });
  on('whiff', e => { if (e && e.mon && !react.get(e.mon)?.far) react.set(e.mon, { k: 'lunge', t0: t() }); });
  on('miss', e => { if (e && e.why === 'dodged' && e.by && react.has(e.by) && !react.get(e.by).far) react.set(e.by, { k: 'lunge', t0: t() }); });
  on('kill', e => {
    const m = e && e.mon; if (!m || !Number.isFinite(m.x)) return;
    outOf(m.x, m.y); const r = disp.get(m), a = c.act && c.act.k === 'swing' && c.act.done ? c.act : null, blunt = a && (/hammer|fist|pick/i.test((G.P.wep || {}).type || '') || (G.P.wep || {}).fists);
    // how it dies depends on what killed it: bone, stone and wood fly to pieces; blades cut the rest in two, heavy blunt blows flatten it, the rest topple
    const how = m.boss ? 'boss' : !bloody() || !a ? 'fall' : /skeleton|object|elemental/.test((enemyById(m.id) || {}).arch) ? 'shatter' : blunt ? (a.big ? 'crush' : 'fall') : /thrust|shot|punch/.test(a.style) ? 'fall' : 'cut';
    ghosts.push({ spr: assets.sprite(assets.monSpriteId(m)), x: r ? r.x : m.x, y: r ? r.y : m.y, h: r?.h ?? c.yaw, up: r ? r.zz - r.z : 0, sc: size(m), t0: t(), side: Math.random() < .5 ? -1 : 1, how, a: c.face });
    if (a) spill(m, how === 'fall' ? 26 : how === 'shatter' ? 18 : 70, how === 'crush' ? 1.8 : 1.4);
    react.delete(m); hold(how === 'boss' ? 260 : how === 'fall' ? 90 : 140);
  });
  for (const e of ['hail', 'dialog']) on(e, d => { hailed = (d && d.npc) || null; });
  on('drop', e => { if (e && Number.isFinite(e.x)) dropped(e.x, e.y); });
  on('chest', () => { for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (G.items.has(WK(G.P.x + a, G.P.y + b))) dropped(G.P.x + a, G.P.y + b); outOf(c.x, c.y); });
  on('death', () => { deadT = t(); }); on('newgame', () => { deadT = 0; });
  autoTier = phone ? 'medium' : 'high';
  resize();
  return true;
}
/** Where whoever stands on (x, y) is drawn, for the spells: [x, y, ground, facing]. No tile: the hero. */
function whereAt(x, y) {
  if (x === undefined || (x === G.P.x && y === G.P.y && Math.hypot(c.x - x, c.y - y) < 1.5)) return [c.x, c.y, camZ, c.face];
  for (const [h, o] of others) if (h.x === x && h.y === y) return [o.x, o.y, o.z, o.face];
  const m = G.mons.find(q => q.x === x && q.y === y), r = m && disp.get(m); return [r ? r.x : x, r ? r.y : y, (r && r.zz) || standY(Math.round(x), Math.round(y)), 0];
}
function dot() { const k = document.createElement('canvas'); k.width = k.height = 9; const g = k.getContext('2d'); g.fillStyle = '#2a0a3a'; g.fillRect(2, 2, 5, 5); g.fillRect(3, 1, 3, 7); g.fillRect(1, 3, 7, 3); g.fillStyle = '#fff'; g.fillRect(3, 3, 3, 3); return k; }

export function resize() {
  if (!gl) return;
  const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight), want = (G.opts && TIERS[G.opts.gfx] && G.opts.gfx) || autoTier, q = TIERS[want];
  dpr = Math.min(2, window.devicePixelRatio || 1);
  if (tier !== want) paces.forEach(again);
  gl.setPixelRatio(Math.min(q.px, dpr) * pace.scale); gl.setSize(w, h, false);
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
/** Keeps the pace (pace.js). Automatic graphics also step a tier down when that is not enough (never up again, so it cannot flap). */
const paces = [pacer(), pacer()]; let pace = paces[0], calmAt = 0;             // under the sky, in a dungeon
function govern(dt) {
  if (document.hidden) return;
  const here = paces[+!!G.dg], now = performance.now();
  if (pace !== here || !calmAt) { pace = here; calmAt = now + 4000; resize(); }        // a new place takes a moment to settle, and says little about the machine
  if (now < calmAt) return;
  const was = pace.scale, worse = watch(pace, dt);
  if (worse && tier !== 'low' && !(G.opts && TIERS[G.opts.gfx])) autoTier = tier === 'high' ? 'medium' : 'low';
  if (pace.scale !== was || worse) resize();
}
/** Shortest time between two frames, for the frame loop (main.js). */
export const frameGap = () => gap(pace);

export const zoomBy = d => { c.zoom = Math.max(-3, Math.min(4, c.zoom + d)); };
export const panBy = (dx, dy) => control.look(dx, dy, LOOK);
export const snapCamera = () => { c.fresh = true; };
export const isAnimating = () => true;
export const renderStats = () => ({ ...stats, calls: gl.info.render.calls, tris: gl.info.render.triangles, animals: zooList().map(z => z.id + ':' + z.st) });
export const mouseDown = e => control.mouseDown(e, ov);
export const key = control.key, releaseAll = control.releaseAll;
export const lockOn = m => { c.lock = c.lock === m ? null : m; c.auto = false; };
export const lockedOn = () => c.lock;
export const debug = { control: c, press: control.press, setStick: control.setStick, get scene() { return scene; }, get camera() { return camera; } };

// =====================================================================================================================
//  sky and light
// =====================================================================================================================
const SKY_DAY = new THREE.Color(0xa9cdee), ZEN_DAY = new THREE.Color(0x3f7fd0), SKY_NIGHT = new THREE.Color(0x1a1a44), ZEN_NIGHT = new THREE.Color(0x070618), TOMB = new THREE.Color(0x0a0710), HELL = [new THREE.Color(0xa8583a), new THREE.Color(0x33222a)], HELL_N = [new THREE.Color(0x46160f), new THREE.Color(0x0e0508)], tint = new THREE.Color(), sky = new THREE.Color(), zen = new THREE.Color();
let night = 0, hell = 0, haze = 0, lastLight = 0;                              // hell, haze: 0..1, eased, so the sky turns as you cross the ridge
/** The hour of the day, gliding: the game's clock moves only 4 times a second, and the sun would jump with it. */
let clockT = 0;
function hourNow(dt) { clockT += Math.abs(G.turn - clockT) > 40 ? G.turn - clockT : (G.turn - clockT) * (1 - Math.exp(-dt / 2000)); return G.dg ? ambient() : dayInfo(clockT); }
function updateLight(now, a) {
  const L = a.light ?? 1, bio = biome(Math.round(c.x), Math.round(c.y)), flick = 1 + .07 * Math.sin(now / 90) + .05 * Math.sin(now / 37);
  gl.shadowMap.autoUpdate = !G.dg;                       // no sun underground, so nothing to draw shadows for
  night = G.dg ? 1 : Math.max(0, Math.min(1, (1 - L) / .5));
  const dt = Math.min(1000, now - lastLight), slow = 1 - Math.exp(-dt / 700); lastLight = now;
  hell += ((!G.dg && bio === 5 ? 1 : 0) - hell) * (1 - Math.exp(-dt / 900)); haze += (Math.max(hell * .3, G.dg ? 0 : heatAt(Math.round(c.x), Math.round(c.y))) - haze) * (1 - Math.exp(-dt / 400));
  if (G.dg) {
    sky.copy(TOMB); hemi.color.set(0xa294c8); hemi.groundColor.set(0x4a3a56); hemi.intensity = 1.7; sun.intensity = 0;
    torch.intensity = 3.2 * (1 + .4 * over) * flick; torch.distance = (a.radius || 9) + 7; U.uMist.value = .25;
    scene.fog.near = 3; scene.fog.far = (a.radius || 9) + 8;
  } else {
    tint.setRGB(a.tint[0] / 255, a.tint[1] / 255, a.tint[2] / 255);
    sky.copy(SKY_DAY).lerp(SKY_NIGHT, night).multiply(COL.copy(tint).lerp(COL2.set(1, 1, 1), .25)).lerp(PAPER, .4); zen.copy(ZEN_DAY).lerp(ZEN_NIGHT, night);
    if (hell > .004) { sky.lerp(COL.copy(HELL[0]).lerp(HELL_N[0], night), hell); zen.lerp(COL.copy(HELL[1]).lerp(HELL_N[1], night), hell); }
    const up = sunDir.y > .02, dir = up ? sunDir : moonDir, low = up ? Math.min(1, sunDir.y * 2.6) : 1;
    sun.color.set(up ? 0xfff0d0 : 0x8fa8ff); if (up) sun.color.lerp(COL.set(0xff8a3a), 1 - low);
    sun.intensity = (up ? .5 + 2.3 * Math.min(1, sunDir.y * 3) : .75) * Math.min(1, Math.abs(sunDir.y - .02) * 9);     // sun and moon change places in the dark between them
    // the light never sinks below ~17 degrees, or its shadows would cross the whole map
    // it moves in steps too small to see, so that the shadows of the land can be kept in between (shadow3d.js)
    AIMED.copy(dir); AIMED.y = Math.max(.3, dir.y); AIMED.normalize(); if (AIMED.distanceTo(SUNAT) > .006) SUNAT.copy(AIMED); sun.position.copy(SUNAT).multiplyScalar(45);
    const gx = Math.round(c.x / 2) * 2, gy = Math.round(c.y / 2) * 2;
    sun.target.position.set(gx, 0, gy); sun.position.add(sun.target.position);
    hemi.color.copy(sky).lerp(COL.set(0xffffff), .35); hemi.groundColor.set(0x6a5a48).lerp(COL.set(0x1c1a34), night); hemi.intensity = 1.35 - .55 * night;
    torch.intensity = 2.8 * night * flick; torch.distance = 9;
    if (hell > .004) { sun.color.lerp(COL.set(0xff9a5a), .7 * hell); sun.intensity *= 1 - .3 * hell; hemi.color.lerp(COL.set(0xd88a70), .6 * hell); hemi.groundColor.lerp(COL.set(0xd8401a), .75 * hell); hemi.intensity += .35 * hell; }   // smoke above, fire below
    const dawn = a.t < .36 ? 1 : 0; air.mist += slow * (Math.max(bio === 1 ? .6 : 0, dawn * .55 * (1 - Math.abs((a.t || 0) - .28) * 9 > 0 ? 1 : .4), night * .35) - air.mist); U.uMist.value = air.mist;
    scene.fog.near = 9; scene.fog.far = VIEW_FAR - 1 - (16 - 7 * hell) * night;
    weatherLight(sky, zen, sun, hemi, scene.fog, night);
  }
  scene.fog.color.copy(sky); gl.setClearColor(sky);
  if (!G.dg) paintSky(a, sky, night, hell, W);
  torch.position.set(pivot.x + Math.cos(c.yaw) * .7 * c.side + Math.sin(c.yaw) * .7, camZ + 1.65, pivot.y - Math.sin(c.yaw) * .7 * c.side + Math.cos(c.yaw) * .7);   // over the shoulder, so it lights the hero's back too
  U.uSky.value.copy(sky).lerp(zen, .35); U.uZen.value.copy(G.dg ? sky : zen); U.uSun.value.copy(sunDir.y > .02 ? sunDir : moonDir).normalize(); U.uSunCol.value.copy(sun.color).multiplyScalar(G.dg ? .15 : sunDir.y > .02 ? 1 : .35);
  U.uCloud.value = G.dg ? 0 : .9 * Math.max(0, Math.min(1, sunDir.y * 4)) * (1 - W.dim) * (1 - .5 * hell);
  U.uSee.value = Math.max(1.6, camD + .1); U.uOver.value = open; U.uTime.value = now / 1000; U.uHero.value.set(c.x, c.y); air.wind += ((G.dg ? 0 : bio === 3 ? 1.6 : 1) - air.wind) * slow; U.uWind.value = air.wind;
}
const SUNWAY = new THREE.Vector3(), SUNAT = new THREE.Vector3(), AIMED = new THREE.Vector3(), COL2 = new THREE.Color(), air = { mist: 0, wind: 1 };                    // before the weather adds its own (weather3d.js)

// ---- drifting motes: pollen, fireflies, snow, ash, sand; a box of points that wraps round the camera ---------------------
const MOTES = [[0xfff3b0, .25, .05, 5], [0xcfe8a8, .15, .06, 5], [0xcfc8d8, .3, -.06, 4], [0xffffff, .7, -.9, 7], [0xe8cf98, 1.6, .02, 4], [0xff6a1a, .25, .55, 5]];   // colour, drift, fall, size by biome
function initDust() {
  const N = 420, p = new Float32Array(N * 3); for (let i = 0; i < N * 3; i++) p[i] = Math.random() * 22;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  dust = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false,
    uniforms: { cam: { value: new THREE.Vector3() }, t: { value: 0 }, off: { value: new THREE.Vector2() }, col: { value: new THREE.Color() }, size: { value: 4 }, fly: { value: 0 }, amt: { value: 1 } },
    vertexShader: `uniform vec3 cam; uniform float t, size, fly; uniform vec2 off; varying float a;
      void main(){ vec3 q = position + vec3(off.x + sin(t * .7 + position.y) * .5, off.y + sin(t * .9 + position.x) * .3, cos(t * .6 + position.x) * .5);
        q = mod(q - cam + 11., 22.) - 11. + cam; vec4 m = viewMatrix * vec4(q, 1.); gl_Position = projectionMatrix * m;
        float tw = max(0., sin(t * 2. + position.x * 9.)); a = (1. - smoothstep(6., 11., length(m.xyz))) * smoothstep(.6, 1.6, -m.z) * mix(.75, tw * 1.6, fly);
        gl_PointSize = clamp(size * 9. / max(.5, -m.z), 1., 6.); }`,
    fragmentShader: 'uniform vec3 col; uniform float fly, amt; varying float a; void main(){ gl_FragColor = vec4(col * (1. + fly * 2.5), a * amt);\n#include <colorspace_fragment>\n}' }));
  dust.frustumCulled = false; dust.renderOrder = 3; scene.add(dust);
}
const DUST_COL = new THREE.Color(), blow = { x: 0, y: 0 };
function updateDust(now, dt) {
  const b = biome(Math.round(c.x), Math.round(c.y)), m = MOTES[b] || MOTES[2], u = dust.material.uniforms, ff = !G.dg && night > .5 && b < 3;
  const k = 1 - Math.exp(-dt / 700), to = (q, v) => q.value += (v - q.value) * k;                  // crossing a border, one kind turns into the other
  u.cam.value.copy(camera.position); u.t.value = now / 1000; u.col.value.lerp(DUST_COL.set(ff ? 0xc8ff5a : G.dg ? 0xffc890 : m[0]), k);
  blow.x += ((G.dg ? .05 : ff ? .1 : m[1]) - blow.x) * k; blow.y += ((G.dg ? .03 : ff ? .02 : m[2]) - blow.y) * k; u.off.value.x = (u.off.value.x + blow.x * dt / 1000) % 22; u.off.value.y = (u.off.value.y + blow.y * dt / 1000) % 22;
  to(u.size, ff ? 5 : m[3]); to(u.fly, ff ? 1 : b === 5 && !G.dg ? .75 : 0); to(u.amt, (ff || b === 5 ? 1 : .6) * (b < 3 ? 1 - W.k : 1));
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
  if (!m) { m = pool[used] = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: texOf(spr), emissiveMap: texOf(spr), emissive: 0xffffff, alphaTest: .5, transparent: true })); m.material.shadowSide = THREE.DoubleSide; m.rotation.order = 'YXZ'; scene.add(m); }
  used++;
  if (m.material.map !== texOf(spr)) m.material.map = m.material.emissiveMap = texOf(spr);
  m.geometry = geo; m.visible = true; m.castShadow = shadow;
  m.position.set(x, z - curve(x, y), y); m.scale.set(sc, sc, sc); m.rotation.set(0, yaw ?? c.yaw, 0);
  m.material.emissive.setRGB(1, 1, 1); m.material.emissiveIntensity = 0; m.material.opacity = 1; m.material.alphaTest = .5; m.userData.tile = tag;
  return m;
}
/** Smooth position: glides after the creature's tile, trailing by about as long as it takes between hops, so walking looks continuous. */
function track(e, now, dt, leaping, most = 320) {
  let r = disp.get(e);
  if (!r) disp.set(e, r = { x: e.x, y: e.y, vx: 0, vy: 0, sx: e.x, sy: e.y, tx: e.x, ty: e.y, dur: 300, last: now, sp: 0, go: false, a: 0, ph: (e.x * 7 + e.y * 3) % 6, fl: 0, went: 0, zz: 0, g: null, wake: !!e.awake, note: 0, roared: false, stag: 0, stun: 0, mez: 0, root: 0, bank: 0, hp: e.hp / e.max, lag: 0, lagT: 0, was: 0, fell: false, p: pose() });
  if (e.x !== r.tx || e.y !== r.ty) {
    r.sx = r.tx; r.sy = r.ty;
    if (Math.abs(e.x - r.tx) > 3.2 || Math.abs(e.y - r.ty) > 3.2) { r.x = r.sx = e.x; r.y = r.sy = e.y; r.vx = r.vy = 0; }
    r.dur = Math.max(170, Math.min(most, now - r.last)); r.last = now; r.tx = e.x; r.ty = e.y;
  }
  if (leaping) return r;
  glide(r, r.tx, r.ty, e.wu > 0 ? 150 : r.dur, dt); r.sp = Math.hypot(r.vx, r.vy) * 1000; r.go = r.sp > .25;
  return r;
}
/** The hero a monster at r is after, the nearest one: AT is the way there, TILE the square they stand on, WHO their figure (null: you). */
const AT = { x: 0, y: 0 }, TILE = { x: 0, y: 0 }, NEW = pose();
let WHO = null;
function nearest(r) {
  AT.x = c.x - r.x; AT.y = c.y - r.y; TILE.x = G.P.x; TILE.y = G.P.y; WHO = null;
  for (const [h, o] of others) if (!h.seat.over && !h.seat.collapsed && Math.hypot(o.x - r.x, o.y - r.y) < Math.hypot(AT.x, AT.y)) { AT.x = o.x - r.x; AT.y = o.y - r.y; TILE.x = h.x; TILE.y = h.y; WHO = o; }
}
/** Which way a monster faces: at the nearest hero once awake, unless it is running from them; otherwise where it last went. */
function heading(q, r, dt) {
  let dx = r.tx - r.sx, dy = r.ty - r.sy;
  if (q.awake) {
    const hx = AT.x, hy = AT.y;
    if (!r.go || dx * hx + dy * hy >= 0) { dx = hx; dy = hy; }
  }
  if (r.h === undefined) r.h = (q.x * 7 + q.y * 3) % 6;
  if (dt && (dx || dy)) { const d = Math.atan2(dx, dy) - r.h, turn = Math.atan2(Math.sin(d), Math.cos(d)) * (1 - Math.exp(-dt / 140)); r.h += turn; r.bank += (Math.max(-.5, Math.min(.5, turn / dt * 90)) - r.bank) * (1 - Math.exp(-dt / 120)); }
  return r.h;
}
/** What a person is doing: looking at whoever talks to them, a monster, the way they walk, a hero who has come near, or nothing much. */
const FACE = { yaw: 0, flip: 1 };
let hailed = null;                                             // who the open talk panel is with
function person(n, r, now, dt) {
  const p = rest(NEW), s = r.p, seed = Math.abs(r.ph); p.turn = 0; if (s.px === undefined) s.px = s.py = s.turn = 0;
  let foe = null, b = r.foe ? 5 : 4; for (const q of G.mons) if (q.awake) { const d = Math.hypot(q.x - n.x, q.y - n.y); if (d < b && shown(q)) { b = d; foe = q; } }
  if (foe && !r.foe) r.seen = now; r.foe = foe; r.fear = (r.fear || 0) + ((foe ? 1 : 0) - (r.fear || 0)) * (1 - Math.exp(-dt / 160));
  nearest(r); const L = Math.hypot(AT.x, AT.y); let want;
  if (L > 6) r.met = 0; else if (L < 2.8 && !r.met && !foe) r.met = now;
  if (foe) { const m = disp.get(foe) || foe; AT.x = m.x - r.x; AT.y = m.y - r.y; want = Math.atan2(AT.x, AT.y); r.ax = -Math.sin(want); r.ay = -Math.cos(want); }
  else if (n === hailed || (L < (r.look ? 4 : 3) && !r.go)) want = Math.atan2(AT.x, AT.y); else want = r.go ? Math.atan2(r.vx, r.vy) : glance(now, seed);
  r.look = !foe && L < 4;
  if (r.fear > .02) fearPose(p, r.fear, now - r.seen);
  if (!foe) { if (now - r.met < GREET) greetPose(p, (now - r.met) / GREET, seed); else if (n === hailed) talkPose(p, now, seed); else if (!r.go) idlePose(p, now, seed); }
  const e = 1 - Math.exp(-dt / 55); for (const k of BODY) s[k] += (p[k] - s[k]) * e;
  s.px = s.push * (r.ax || 0); s.py = s.push * (r.ay || 0); paper(r, want, c.yaw, dt, FACE); FACE.yaw += s.turn; return s;
}
const BODY = ['push', 'up', 'sx', 'sy', 'pit', 'rol', 'turn'];
const near = (e, r) => Math.abs(e.x - c.x) < r && Math.abs(e.y - c.y) < r;
/** Something was just dropped at (x, y): it pops up out of the body or chest it was in, bounces and settles. */
const drops = new Map(), DROP = .95;
const dropped = (x, y) => drops.set(WK(x, y), { t: 0, x, y, dx: 0, dy: 0 });
const outOf = (x, y) => { for (const d of drops.values()) if (!d.t && Math.hypot(x - d.x, y - d.y) < 3) { d.dx = x - d.x; d.dy = y - d.y; } };
function creatures(now, dt) {
  used = 0;
  for (const [k, d] of drops) if ((d.t += dt / 1000) > DROP) drops.delete(k);
  G.items.forEach((it, k) => {
    const i = k.indexOf(','); let x = +k.slice(0, i), y = +k.slice(i + 1);
    if (!G.dg) { x += Math.round((c.x - x) / WS) * WS; y += Math.round((c.y - y) / WS) * WS; }
    if (Math.abs(x - c.x) > 24 || Math.abs(y - c.y) > 24 || !drawn(x, y)) return;
    const d = drops.get(k), q = d ? d.t : DROP, f = d ? (1 - Math.min(1, q / .62)) : 0, rest = ease(.6, DROP, q);
    const m = card(assets.sprite(assets.itemSpriteId(it)), x + (d ? d.dx * f : 0), y + (d ? d.dy * f : 0), standY(x, y) + .16 + bounce(q, .75, .45) + rest * .06 * Math.sin(now / 420 + x), .75 * (.35 + .65 * ease(0, .16, q)), { x, y }), s = itemShine(it); if (d) m.rotation.z = 5 * f * f * (d.dx + d.dy < 0 ? -1 : 1);
    m.material.emissiveIntensity = .25; if (s) { m.material.emissive.set(s); m.material.emissiveIntensity = 1.3 + .5 * Math.sin(now / 260); }
  });
  if (hailed && !panelOpen()) hailed = null;
  for (const n of G.npcs) {
    if (!near(n, 30)) continue;
    const r = track(n, now, dt, false, 950); if (!drawn(n.x, n.y)) continue;                                        // they stroll: a tile takes them most of a second
    const z = standY(Math.round(r.x), Math.round(r.y)), step = now / 165 + n.x; r.z = r.z === undefined || Math.abs(r.z - z) > 1.5 ? z : r.z + (z - r.z) * (1 - Math.exp(-dt / 110)); r.w = (r.w || 0) + ((r.go ? 1 : 0) - (r.w || 0)) * (1 - Math.exp(-dt / 120));
    const s = person(n, r, now, dt), m = card(assets.sprite('npc/' + (n.look || n.id)), r.x + s.px, r.y + s.py, r.z + s.up + r.w * Math.abs(Math.sin(step)) * .055, 1.02, { x: n.x, y: n.y });
    m.scale.set(1.02 * s.sx * FACE.flip, 1.02 * s.sy * (1 + .015 * Math.sin(now / 480 + n.x)), 1.02); m.rotation.set(s.pit, c.yaw + FACE.yaw, s.rol + r.w * .06 * Math.sin(step)); m.material.emissiveIntensity = flashOf(n);
  }
  const T = performance.now();
  for (const q of G.mons) {
    if (!near(q, VIEW_FAR)) continue;
    const see = drawn(q.x, q.y), a = react.get(q), wind = a && a.k === 'wind' && q.wu > 0 ? a : null, el = a ? T - a.t0 : 0, left = wind ? a.ticks * 250 - el : 0;
    // a blow with reach: it is in the air for the last of the wind-up, steering for the square it will come down on, and there on time
    let r = disp.get(q), leap = !!r && !!wind && !wind.far && left < LEAP && !(q.root > 0) && q.ai !== 'root' && moveOf(q).reach > 1;
    if (leap) { nearest(r); const [x, y] = leapTo(q, TILE.x, TILE.y), k = share(dt, left); if (x === q.x && y === q.y && Math.hypot(x - r.x, y - r.y) < .3) leap = false; else { r.x += (x - r.x) * k; r.y += (y - r.y) * k; r.vx = r.vy = 0; r.sp = 0; r.go = false; } }
    r = track(q, now, dt, leap);
    r.a = Math.max(0, Math.min(1, r.a + (see ? dt : -dt) / 260)); if (!r.a) continue;
    nearest(r);
    const sc = size(q), z = isDeep(q.x, q.y) ? -.35 : standY(q.x, q.y), spr = assets.sprite(assets.monSpriteId(q)), g = r.g || (r.g = gaitOf((enemyById(q.id) || {}).arch, q.ai)), L = Math.hypot(AT.x, AT.y) || 1, ux = -AT.x / L, uy = -AT.y / L;
    const down = q.stag >= G.turn, held = q.stun > 0 || q.mez === true || q.mez > 0, fade = 1 - Math.exp(-dt / 110);
    r.z = r.z === undefined || Math.abs(r.z - z) > 1.5 ? z : r.z + (z - r.z) * (1 - Math.exp(-dt / 70));
    r.stag = down ? r.stag || T : 0; r.stun += ((q.stun > 0 || down ? 1 : 0) - r.stun) * fade; r.mez += ((q.mez === true || q.mez > 0 ? 1 : 0) - r.mez) * fade; r.root += ((q.root > 0 ? 1 : 0) - r.root) * fade;
    if (q.awake && !r.wake && !r.note) r.note = T + 120; r.wake = !!q.awake;
    if (q.boss && q.awake && !r.roared && r.a > .5 && near(q, 24)) { r.roared = true; r.note = T; roar(q.x, q.y, sc, .35); }

    // the pose: what it is doing, eased, so nothing starts or ends in one frame
    const p = rest(NEW); let glow = flashOf(q) * 1.4, k = 0;
    if (wind) {
      const lead = a.far ? Math.min(330, 110 + 45 * L) : 0;        // how long its shot will be on the way
      k = windPose(p, el, a.ticks, a.big, leap, lead);
      if (lead && !a.shot && left < lead) { a.shot = true; hurl(q, r, sc, left, T); }
    } else if (a && a.k === 'wind') { if (el > a.ticks * 250 - 130 && !a.far) { a.k = 'lunge'; a.t0 = T; } else react.delete(q); }      // landed, or was spoiled
    else if (a) {
      const f = el / (a.k === 'knock' ? (a.big ? 260 : 170) : 300);
      if (f >= 1) react.delete(q);
      else if (a.k === 'knock') { const e = Math.sin(f * Math.PI); p.push += (a.big ? .5 : .24) * e; p.sx *= 1 + .16 * e; p.sy *= 1 - .16 * e; } else { const e = 1 - ease(0, 1, f); p.push -= .5 * e; p.sx *= 1 + .06 * e; p.sy *= 1 + .1 * e; p.pit += .22 * e; }
    }
    if (down) stagPose(p, T - r.stag, STAGGER * 250);
    if (r.note && T > r.note) { const f = (T - r.note) / (q.boss ? 1100 : 420); if (f >= 1 || wind || down) r.note = 0; else noticePose(p, f, q.boss); }
    const s = r.p, e = 1 - Math.exp(-dt / (down ? 60 : 32)); s.push += (p.push - s.push) * e; s.up += (p.up - s.up) * e; s.sx += (p.sx - s.sx) * e; s.sy += (p.sy - s.sy) * e; s.pit += (p.pit - s.pit) * e; s.rol += (p.rol - s.rol) * e;

    // the gait: feet keep step with the ground covered; wings and fins keep time
    r.ph += r.sp * dt / 1000 / g.step * Math.PI; r.fl += dt / 1000 * g.flap * 6.283;
    const go = Math.min(1, r.sp / 1.6), idle = now / 480 + r.ph, limp = Math.max(r.stun, r.mez), air = g.up * (1 - Math.max(limp, Math.min(1, Math.max(0, -s.push * 1.6)))), beat = g.flap ? Math.sin(r.fl) * (.45 + .55 * ease(-.4, .5, Math.sin(now / 1300 + q.x))) * (1 - limp) : 0;
    const b = go * g.squash * Math.cos(2 * r.ph) + (1 - go) * .022 * Math.sin(idle), sw = Math.sin(r.ph), fin = g.yaw * sw * go + (g.up ? .06 * Math.sin(now / 900 + q.y) : 0);
    r.zz = r.z + s.up + air + (air ? .05 * Math.sin(now / 420 + q.x) * air / g.up - .035 * beat : 0) - (g.yaw > .2 && z < 0 ? .12 * go : 0);
    const yaw = heading(q, r, held || down ? 0 : dt) + fin, m = card(spr, r.x + ux * s.push, r.y + uy * s.push, r.zz + go * g.hop * Math.abs(sw), sc, see ? { x: q.x, y: q.y } : null, r.a > .5, yaw);
    m.scale.set(sc * s.sx * (1 - b) * (1 + .2 * beat), sc * s.sy * (1 + b) * (1 - .06 * beat), sc * s.sx * (1 - b));
    m.rotation.x = s.pit + go * (g.lean + g.rock * Math.sin(2 * r.ph)) + .1 * r.mez; m.rotation.z = s.rol + go * g.roll * sw - (g.up || g.roll > .09 ? r.bank : 0) + r.stun * .09 * Math.sin(now / 170) + r.mez * .13 * Math.sin(now / 620) + r.root * go * .06 * Math.sin(now / 50);
    if (wind) { m.position.x += Math.sin(now / 22) * .02 * k; }
    m.material.opacity = r.a; m.material.alphaTest = Math.max(.02, .5 * r.a);
    if (glow > 0) m.material.emissive.setRGB(1, 1, 1); else if (q.boss || q.elite) { m.material.emissive.set(q.boss ? 0xff4a3a : 0xb060ff); glow = .25 + .12 * Math.sin(now / 300); }
    if (wind) { const f = tell(el, a.ticks), B = a.big ? 1.9 : 1; if (f >= 1) { m.material.emissive.setRGB(1, .8, .45); glow = a.big ? 3 : 2.2; } else if (glow < .9) { m.material.emissive.setRGB(1, .28 - .2 * (B - 1), .08); glow = .35 + 1.3 * f * B + .3 * Math.sin(now / (a.big ? 110 : 45)); } }   // burns red, then flashes: roll now
    else if (down && glow < .9) { m.material.emissive.setRGB(1, .74, .12); glow = 1.25 + .5 * Math.sin(now / 70); }                      // gold: open to an execution
    m.material.emissiveIntensity = glow;

    const top = r.zz + spr.ay / PX * sc * s.sy, w = .3 * sc;
    if (r.stun > .05) stars(r.x, r.y, top + .02, w, r.stun, now); if (r.mez > .05) motes(r.x, r.y, r.zz, top + .15, w * 1.2, r.mez, now); if (r.root > .05) vines(r.x, r.y, r.z, w * .9, r.root, now);
    if (z < 0 && go > .3 && (r.went += r.sp * dt / 1000) > .32) { r.went = 0; wake(r.x, r.y, -.03, r.h); }
    if (see && z >= 0 && !g.up && g.yaw < .2 && go > .3 && !leap && near(q, 18)) tread(q, r.x, r.y, g.step, sc, g === GAITS.walk ? 0 : 1);
    if (leap) r.fell = true; else if (r.fell) { r.fell = false; if (z >= 0) puff(r.x, r.y, r.z + .05, q.boss ? 14 : 7, 1.5, q.boss ? .1 : .06, 520, DUST); }
  }
  for (const m of react.keys()) if (!G.mons.includes(m)) react.delete(m);
  for (let i = ghosts.length - 1; i >= 0; i--) {                  // the dead topple and dissolve
    const g = ghosts[i], t = T - g.t0, k = t / (g.how === 'boss' ? FALL.ms : g.how === 'fall' ? 520 : g.how === 'shatter' ? 2600 : 1100); if (k >= 1) { ghosts.splice(i, 1); continue; }
    const z = standY(Math.round(g.x), Math.round(g.y)) + Math.max(0, g.up - 5 * (t / 1000) ** 2), bits = g.how === 'shatter' && shattered(g.spr), n = bits ? bits.length : g.how === 'cut' ? 2 : 1;
    for (let h = 0; h < n; h++) {
      const m = card(g.spr, g.x, g.y, z, g.sc, null, k < .5, g.how === 'cut' || bits ? undefined : g.h);
      m.material.alphaTest = .5 * (1 - k * k); m.material.opacity = 1 - k ** 4;
      if (bits) {                                                  // away from the blow, a bounce or two, and it lies in bits
        const { geo, mid } = bits[h], r = hashc(h, g.spr.w, 5), q = hashc(h, g.spr.h, 6), f = t / 1000, far = (1 - Math.exp(-2.4 * f)) / 2.4, v = 1 + 2.4 * r, side = mid.x * g.sc * (1 + 3 * v * far), low = .05 + .1 * r;
        m.geometry = geo; m.position.x += Math.cos(c.yaw) * side - Math.sin(g.a) * v * far; m.position.z -= Math.sin(c.yaw) * side + Math.cos(g.a) * v * far; m.position.y += low + fling(f, Math.max(0, mid.y * g.sc - low), 1 + 3 * q); m.rotation.z = (q - .5) * 16 * far;
      } else if (g.how === 'boss') {                               // a boss goes down slowly: light breaks out of it, it burns away as embers
        const p = rest(NEW), f = fallPose(p, t), hot = ease(200, FALL.thud, t);
        m.castShadow = f < .5; m.material.opacity = 1 - f ** 4; m.material.alphaTest = .5 * (1 - f * f) + .01; m.position.y += p.up; m.scale.set(g.sc * p.sx, g.sc * p.sy, g.sc * p.sx); m.rotation.x = p.pit; m.rotation.z = g.side * p.rol;
        m.material.emissive.setRGB(1, .5 + .3 * f, .16 + .3 * f); m.material.emissiveIntensity = (.25 + .9 * hot) * (.7 + .3 * Math.sin(t / (90 - 50 * hot))) + 2 * f;
        if (!g.thud && t > FALL.thud) { g.thud = true; kickT = T; puff(g.x, g.y, z + .06, 26, 2.6, .12, 800, DUST); }
        if (t > (g.next || 500)) { g.next = t + 60; const lie = g.side * hot * Math.random() * 1.2; puff(g.x + Math.cos(g.h) * lie, g.y - Math.sin(g.h) * lie, z + .2 + (1 - hot) * Math.random(), 1, .25, .05, 900, EMBER, 1.6); }
      } else if (g.how === 'fall') { m.rotation.z = g.side * 1.5 * Math.min(1, k * k * 2.4); m.material.emissive.setRGB(1, .75, .35); m.material.emissiveIntensity = 1.8 * k; } else if (g.how === 'crush') { const e = Math.min(1, k * 7); m.scale.y *= 1 - .9 * e; m.scale.x *= 1 + .8 * e; m.scale.z = m.scale.x; } else {
        m.geometry = halves(g.spr)[h];                             // the top slides off along the cut, the legs give way after it
        const q = k * 1.5, s = g.side * q * .75 * (h ? -.15 : 1), H = halves(g.spr).drop / PX * g.sc;
        m.position.x += Math.cos(c.yaw) * s; m.position.z -= Math.sin(c.yaw) * s;
        if (!h) { m.position.y += Math.max(-H, .3 * q - 1.9 * q * q); m.rotation.z = -g.side * Math.min(1.45, q * 1.9); } else m.rotation.z = g.side * 1.45 * Math.min(1, Math.max(0, k - .3) * 2.4) ** 2;
      }
    }
  }
  for (let i = used; i < pool.length; i++) pool[i].visible = false;
}

// ---- shots: the damage is settled in game/, these only cross the gap in time for it ----------------------------------------
const throws = m => { const e = enemyById(m.id) || {}, acc = e.acc || []; return acc.includes('bow') ? (/crossbow/i.test(e.name) ? 'bolt' : 'arrow') : /bird|beast|brute|reptile/.test(e.arch) ? 'stone' : acc.includes('fire') ? 'fire' : 'curse'; };
/** Follows its hero for as long as it could still hit them (the test the blow makes, game/monsters.js land). */
function atHero(s) {
  const o = s.who, m = s.mon, x = o ? o.tx : G.P.x, y = o ? o.ty : G.P.y;
  if (s.tx !== s.x && (Math.max(Math.abs(m.x - x), Math.abs(m.y - y)) > 7 || !los(m.x, m.y, x, y, climbable(m.x, m.y) || climbable(x, y)))) return;
  s.tx = o ? o.x : c.x; s.ty = o ? o.y : c.y; s.tz = (o ? o.z : camZ) + .8;
}
function hurl(m, r, sc, left, T) { shoot(throws(m), r.x + AT.x * .12, r.y + AT.y * .12, r.zz + .6 * sc, left, T, atHero, { mon: m, who: WHO }); }
const atMon = s => { const m = s.act ? s.act.m : s.m, r = m && G.mons.includes(m) && disp.get(m); if (r) { s.m = m; s.tx = r.x; s.ty = r.y; s.tz = r.zz + .55 * size(m); } };
/** Home: an arrow stays in what it hit for a while, magic bursts on it. */
function sticks(s, first) {
  const m = s.m, r = m && disp.get(m);
  if (first) {
    if (s.kind !== 'arrow' && s.kind !== 'bolt') { puff(s.x, s.y, s.z, 8, 1.3, .07, 320, EMBER); s.over = 1e9; return false; }
    if (m) { s.h = r ? Math.atan2(s.vx, s.vy) - r.h : 0; s.z -= r ? r.zz : 0; s.sp = Math.hypot(s.vx, s.vy); }
    return true;
  }
  if (!m) return true;
  if (!r || !G.mons.includes(m) || !r.a) return false;
  const a = s.h + r.h, dx = Math.sin(a), dy = Math.cos(a); s.vx = dx * s.sp; s.vy = dy * s.sp; if (s.z0 === undefined) s.z0 = s.z;
  s.x = r.x + dx * .1; s.y = r.y + dy * .1; s.z = r.zz + s.z0; return true;
}
/** A hero at (x, y, z) facing `face` lets fly: at act's target (or m), else straight on until something is in the way. */
function loose(wep, x, y, z, face, ms, act, m) {
  const t = (wep || {}).type, kind = t === 'Crossbow' ? 'bolt' : t === 'Sorcery Staff' ? 'magic' : t === 'Pyromancy Flame' ? 'fire' : 'arrow', dx = -Math.sin(face), dy = -Math.cos(face); let d = 1;
  while (d < 7 && coverAt(x + dx * d, y + dy * d) < z + .9) d += .25;
  const head = kind === 'magic' || kind === 'fire' ? 1.1 : .45, s = shoot(kind, x + dx * head, y + dy * head, z + (head > 1 ? 1.1 : .95), ms, performance.now(), atMon, { act, m, into: sticks });
  if (!s.m) { s.tx = x + dx * d; s.ty = y + dy * d; s.tz = d < 7 ? z + .85 : standY(Math.round(s.tx), Math.round(s.ty)) + .1; s.vx = s.tx - s.x; s.vy = s.ty - s.y; s.vz = s.tz - s.z; }
}
let loosed = null;
/** Your own shot leaves a moment early, so that it is there when the blow counts. */
function myShot() {
  const a = c.act; if (!a || a === loosed || a.k !== 'swing' || a.style !== 'shot' || a.work) return;
  const lead = Math.min(100, a.at * .3); if (a.t < a.at - lead) return;
  loosed = a; loose(G.P.wep, c.x, c.y, camZ, c.face, Math.max(50, a.at - a.t), a, null);
}
/** Another hero's: at whoever stands nearest the way they face. */
function theirShot(h, o, face, ms) {
  loose(h.wep, o.x, o.y, o.z, face, Math.max(90, ms), null, aimed(h, face));
}
function aimed(h, face) {
  let best = null, b = 6.5; for (const m of G.mons) { const d = Math.hypot(m.x - h.x, m.y - h.y), a = Math.atan2(h.x - m.x, h.y - m.y) - face; if (d < b && Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < .4) { b = d; best = m; } }
  return best;
}

// ---- heroes ---------------------------------------------------------------------------------------------------------
const myHit = { a: 0, n: 0, t: 1e9 }, wades = (x, y) => { const k = terr(Math.round(x), Math.round(y)).key; return k === 'water' || k === 'bogw'; };
const layer = h => (h.seat && h.seat.dg ? h.seat.dg.k + '#' + h.seat.fi : 'ow');
function heroes(now, dt) {
  const hz = standY(Math.round(c.x), Math.round(c.y)), swim = isDeep(Math.round(c.x), Math.round(c.y));
  if (c.cl) camZ += (c.cl.z - camZ) * (1 - Math.exp(-dt / 25)); else camZ += ((swim ? -.45 : hz) - camZ) * (1 - Math.exp(-dt / 65));
  myHit.t = performance.now() - hurtT; const w = door && door.out ? comeOut(dt) : STANDS;
  const frozen = performance.now() < c.stop ? 0 : dt;
  me.root.visible = camD > .75;
  if (!swim && !c.cl && !(c.act && c.act.k === 'roll')) tread(me, c.x, c.y, .55, 1, 0);
  me.update(G.P, { x: c.x + w.x, y: c.y + w.y, z: camZ + w.z, face: c.face, speed: w.v || c.moving, act: c.act || c.show || c.fish, swim, wade: !c.cl && wades(c.x, c.y), cl: c.cl && c.cl.at, grab: c.grab, dead: !!G.over, sit: !!G.auto && G.auto.kind === 'rest', hit: myHit }, frozen);
  const seen = new Set(), key = G.dg ? G.dg.k + '#' + G.dg.i : 'ow';
  if (G.players && G.players.size > 1) for (const h of G.players.values()) {
    if (h === G.P || !h.seat || layer(h) !== key || !near(h, 32)) continue;
    seen.add(h);
    const p = h.seat.pose || NO_POSE;
    let o = others.get(h); const from = !o && key === placeWas && portal(h.x, h.y, 0);
    if (!o) others.set(h, o = { fig: makeHero(scene), x: h.x, y: h.y, z: standY(h.x, h.y), face: p.a, r: p.r, s: p.s, d: p.d | 0, h: p.h | 0, act: null });          // what they did before you saw them is over
    if (from) { o.x += from.s[0] * .9; o.y += from.s[1] * .9; }                      // they step out of the door they came by
    const blow = p.h | 0, dd = p.d | 0; if (h.hp < o.hp || blow !== o.h) o.hit = { a: blow !== o.h ? readHit(blow) : o.face, n: Math.max(.05, (o.hp - h.hp) / h.max || 0), t: 0 }; else if (o.hit) o.hit.t += dt; o.hp = h.hp; o.h = blow;
    if (climber(h, o, dt)) { o.d = dd; o.r = p.r; o.s = p.s; continue; }
    const d = Math.hypot(h.x - o.x, h.y - o.y);
    const was = { x: o.x, y: o.y }; if (d > 4) { o.x = h.x; o.y = h.y; }
    const k = Math.min(1, Math.max(3.5, d * 4.5) * dt / 1000 / (d || 1)), mx = (h.x - o.x) * k, my = (h.y - o.y) * k; o.x += mx; o.y += my;
    const did = dd !== o.d ? theirDeed(h, o, dd, was) : ''; o.d = dd;
    if (p.r !== o.r) { o.r = p.r; if (did !== 'back') o.act = { k: 'roll', t: 0, dur: rollMs(ROLLS[loadTier(h)]) }; } else if (p.s !== o.s) { o.s = p.s; const mv = moveFor(h.wep, p.m || 0); o.act = { k: 'swing', t: mv.ms * mv.hit * .72, dur: mv.ms, at: mv.ms * mv.hit, style: mv.style, code: p.m || 0, big: mv.big, full: p.m === 11 }; if (mv.style === 'shot') theirShot(h, o, p.a, mv.ms * mv.hit * .28); }
    if (o.act && (o.act.held ? (o.act.ch += dt) > CHARGE.max + 900 : (o.act.t += dt) > o.act.dur || (o.act.k === 'camp' && d > .3))) o.act = null;
    const u = h.seat.auto, line = u && u.kind === 'fish' ? u : null; if (!line) o.fish = null; else if (!o.fish || o.fish.x !== line.x || o.fish.y !== line.y) o.fish = { k: 'fish', t: 0, bite: 0, x: line.x, y: line.y, to: floatAt(h.x, h.y, line.x, line.y), sink: 0 };
    if (o.fish) { o.fish.t += dt; if (line.t <= 0) o.fish.bite += dt; o.fish.sink = curve(o.fish.to[0], o.fish.to[1]); }
    const face = d > .15 && !o.act ? Math.atan2(-mx, -my) : o.fish ? Math.atan2(o.x - o.fish.to[0], o.y - o.fish.to[1]) : p.a; o.face += Math.atan2(Math.sin(face - o.face), Math.cos(face - o.face)) * (1 - Math.exp(-dt / 90));
    const wet = isDeep(h.x, h.y); o.z += ((wet ? -.45 : standY(h.x, h.y)) - o.z) * (1 - Math.exp(-dt / 80));
    if (!wet) tread(o, o.x, o.y, .55, 1, 0);
    o.fig.update(h, { x: o.x, y: o.y, z: o.z - curve(o.x, o.y), face: o.face, speed: Math.hypot(mx, my) / (dt / 1000), act: o.act || o.fish, swim: wet, wade: wades(o.x, o.y), sit: p.q || (!!h.seat.auto && h.seat.auto.kind === 'rest'), dead: h.seat.over || h.seat.collapsed, hit: o.hit }, dt);
  }
  for (const [h, o] of others) if (!seen.has(h)) {
    others.delete(h); const here = key === placeWas && [...G.players.values()].includes(h), away = layer(h) !== key || Math.hypot(h.x - o.x, h.y - o.y) > 40, to = here && away && portal(o.x, o.y, 2);
    if (to) leaving.push(Object.assign(o, { h, to, t: 0 })); else { if (here && away) spells.tele({ x: o.x, y: o.y }); o.fig.dispose(); }
  }
  for (let i = leaving.length; i--;) { const o = leaving[i]; if (key !== placeWas || !goOut(o, dt)) { o.fig.dispose(); leaving.splice(i, 1); } }
  placeWas = key;
}

// ---- friends who come and go: through a door or on the stairs they walk, by magic they are gone in a flash
const leaving = []; let placeWas = '';
/** The doorway or stairs on the tile at (x, y), or up to `r` beside it: { x, y, s: the way in }. */
function portal(x, y, r) {
  let best = null, b = 9; x = Math.round(x); y = Math.round(y);
  for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const X = x + i, Y = y + j, s = G.dg ? stairSide(G.dg.floors[G.dg.i].map, X, Y) : /door/.test(terr(X, Y).key) ? [0, -1, 0] : null, d = Math.abs(i) + Math.abs(j); if (s && d < b) { b = d; best = { x: X, y: Y, s }; } }
  return best;
}
/** One frame of walking to the door and on into it. False: they are through. */
function goOut(o, dt) {
  const { x, y, s } = o.to, at = Math.hypot(x - o.x, y - o.y) > .15 && !o.on, tx = at ? x : x + s[0] * 1.1, ty = at ? y : y + s[1] * 1.1, dx = tx - o.x, dy = ty - o.y, d = Math.hypot(dx, dy), k = Math.min(1, 4 * dt / 1000 / (d || 1));
  if (!at) o.on = true; o.t += dt; if ((o.on && d < .1) || o.t > 1200) return false;
  o.x += dx * k; o.y += dy * k; const face = Math.atan2(-dx, -dy); o.face += Math.atan2(Math.sin(face - o.face), Math.cos(face - o.face)) * (1 - Math.exp(-dt / 90));
  const z = standY(x, y) + (G.dg && o.on ? onStairs(1.1 - d, s[2]) : 0); o.z += (z - o.z) * (1 - Math.exp(-dt / 80));
  o.fig.update(o.h, { x: o.x, y: o.y, z: o.z - curve(o.x, o.y), face: o.face, speed: 4, act: null, swim: false }, dt); return true;
}
/** What a friend's spell or bottle looks like from here. At a monster: at the one they face. was: where they stood. */
function theirMagic(h, what, was) {
  const face = (h.seat.pose || NO_POSE).a, me = { x: h.x, y: h.y }, m = aimed(h, face), at = m ? { x: m.x, y: m.y } : { x: h.x - Math.sin(face) * 3, y: h.y - Math.cos(face) * 3 };
  if (what === 'heal' || what === 'drinkheal') spells.heal(me); else if (what === 'sow') spells.sow(me);
  else if (what === 'bolt') spells.bolt(me, at); else if (what === 'throwpoison') spells.venom(me, at); else if ((what === 'root' || what === 'mez') && m) spells[what](at);
  else if (what === 'paper') { for (const q of G.mons) if (Math.max(Math.abs(q.x - h.x), Math.abs(q.y - h.y)) === 1) spells.stun(q); }
  else if (what === 'gate' || what === 'drinktele') spells.tele(was, me); else if (what === 'drinkpoison') spells.poison(me); else if (what === 'drinknuke') spells.nuke(me, NUKE_R);
}
const NO_POSE = { a: 0, r: 0, s: 0 }, THEIRS = { drink: 900, throw: 420, cast: 380, camp: 1900 };
/** The last thing another hero did besides rolling and striking (game/pose.js), as the move that shows it. Returns what it was. */
function theirDeed(h, o, d, was) {
  const { k, arg } = readDeed(d);
  if (k === 'back') o.act = { k, t: 0, dur: rollMs(ROLLS.back) };
  else if (k === 'work') o.act = { k, t: 0, dur: arg ? 340 : 300, left: arg };
  else if (k === 'charge') { const mv = moveFor(h.wep, arg), at = mv.ms * mv.hit; o.act = { k: 'swing', t: at * control.TOP, dur: mv.ms, at, style: mv.style, big: mv.big, ch: 90, held: true }; }     // until the blow, or a roll
  else if (THEIRS[k]) o.act = { k, t: 0, dur: THEIRS[k], col: potColor(POTS[arg]), id: k === 'cast' ? CAST[arg] || CAST[0] : undefined };
  if (k === 'cast' || k === 'throw' || k === 'drink') theirMagic(h, k === 'cast' ? CAST[arg] || CAST[0] : k + POTS[arg], was);
  return k;
}

// ---- through a doorway (passage.js) ---------------------------------------------------------------------------------------
let door = null, floorMap = null; const STANDS = { x: 0, y: 0, z: 0, v: 0 }, OFF = { x: 0, y: 0, z: 0, v: 0 };
/** The game has just moved the hero to another floor, or in or out. What is on screen is still the place they left. */
function leave() {
  if (STILL || (door && !door.out)) return;
  const x = Math.round(c.x), y = Math.round(c.y), s = floorMap && stairSide(floorMap, x, y), walks = !!s || c.moving > .5;
  door = { t: walks ? 0 : IN, x: c.x, y: c.y, face: c.face, to: s ? Math.atan2(-s[0], -s[1]) : c.face, left: walks ? 350 - IN : 350, out: false }; if (walks) veil(IN, true);      // standing still (a spell, a cave-in): there at once
}
/** One frame of walking on into the old doorway. The new place has not been looked at yet. */
function goIn(raw, dt) {
  const q = door; q.t += raw; q.face += Math.atan2(Math.sin(q.to - q.face), Math.cos(q.to - q.face)) * (1 - Math.exp(-dt / 50));
  q.x -= Math.sin(q.to) * PACE * dt / 1000; q.y -= Math.cos(q.to) * PACE * dt / 1000;
  me.update(G.P, { x: q.x, y: q.y, z: camZ, face: q.face, speed: PACE, act: null, swim: false, hit: myHit }, dt);
}
/** The new place is up: from here on the hero is drawn a step behind, coming out of its door. */
function arrive() {
  const x = G.P.x, y = G.P.y, s = G.dg ? stairSide(G.dg.floors[G.dg.i].map, x, y) : /door/.test(terr(x, y).key) ? [0, -1, 0] : null;   // outside, every entrance faces south
  pivot.x = c.x; pivot.y = c.y; camZ = standY(x, y); veil(door.left);
  door = s && { t: 0, out: true, s }; if (s && c.moving < .5) c.face = Math.atan2(s[0], s[1]);
}
function comeOut(dt) {
  const { s, t } = door, d = inDoor(door.t += dt); OFF.x = s[0] * d; OFF.y = s[1] * d; OFF.z = G.dg ? onStairs(d, s[2]) : 0; OFF.v = Math.max(c.moving, (inDoor(t) - d) / dt * 1000);
  if (door.t >= OUT) door = null;
  return OFF;
}

/** Another hero on the rock: they climb the way you do. True while that is all there is to draw of them. */
function climber(h, o, dt) {
  const was = o.tx !== undefined && climbable(o.tx, o.ty), on = climbable(h.x, h.y), one = Math.max(Math.abs(h.x - o.tx), Math.abs(h.y - o.ty)) === 1;
  if (h.x !== o.tx || h.y !== o.ty) { o.mv = (was || on) && one && Math.hypot(h.x - o.x, h.y - o.y) < 1.8 ? climbMove(o.x, o.y, o.z, h.x, h.y, standY, sideOf) : null; o.tx = h.x; o.ty = h.y; }
  if (o.mv && (o.mv.t += dt) > o.mv.dur) o.mv = null;
  if (!o.mv && !(on && Math.hypot(h.x - o.x, h.y - o.y) < .6)) return false;
  const at = o.mv ? climbAt(o.mv) : { x: o.x, y: o.y, z: standY(h.x, h.y), k: 'rest', ph: 0, face: o.face };
  o.x = at.x; o.y = at.y; o.z = at.z; o.face = at.face; o.act = null;
  o.fig.update(h, { x: o.x, y: o.y, z: o.z - curve(o.x, o.y), face: o.face, speed: 0, act: null, swim: false, cl: at, dead: h.seat.over || h.seat.collapsed }, dt);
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
  govern(raw);                                                   // before anything is drawn: a new size empties the canvas
  const t0 = performance.now();
  if (document.pointerLockElement === ov && (panelOpen() || popOpen() || titleVisible() || G.over)) document.exitPointerLock();
  control.update(dt, t0);
  if (door && !door.out && door.t < IN) { goIn(raw, dt); draw(now); updateHud3(c, now); return; }
  updateWorld(Math.round(c.x), Math.round(c.y), artVer, now); floorMap = G.dg ? G.dg.floors[G.dg.i].map : null;
  if (door && !door.out) arrive();
  heroes(now, dt); cam(dt); camera.updateMatrixWorld();
  U.uHero.value.set(c.x, c.y); cullWorld(camera, camD + 1.8, !G.dg && sun.castShadow ? SUNWAY.copy(sun.position).sub(sun.target.position).normalize() : null, now);
  const hour = hourNow(dt); updateSky(hour, camera.position, !G.dg); updateLight(now, hour); updateWeather(now, camera, camZ, c.yaw, night, tier); updateFire(now, G.turn); updateLights(c.x, c.y, now); updateWindows(c.x, c.y, Math.max(0, Math.min(1, 2 - 2 * dayInfo(clockT).light))); adapt(dt); updateDust(now, dt);
  myShot(); updateShots(Math.min(400, raw), t0, standY); creatures(now, dt); flushShots(); updateLife(dt, now, night > .5); updateGore(performance.now() < c.stop ? 0 : dt); updateSparks(Math.min(100, raw), camZ, night);
  aim(dt);
  U.uPool.value = G.dg ? 1 : 0; draw(now);
  overlay(dt);
  updateHud3(c, now);
  updateAmbient(now, night, G.mons.some(m => m.awake && shown(m) && near(m, 9)), c.yaw, W);
  stats.ms = performance.now() - t0; stats.frame += (raw - stats.frame) * .05;
}
// ---- eye adaptation: the eye is set for the light it has been in. Step out of a dungeon and the day blinds you; step in and it is dark until you get used to it ----
let eye = 0, dazzle = 1;
/** shortcut: goes by the light of the place, not by what is on the screen; reading the screen back is slow on phones. */
function adapt(dt) {
  const light = G.dg ? .3 : 1 - .6 * night, k = STILL || !eye ? 1 : 1 - Math.exp(-dt / (light > eye ? 900 : 1700)); eye = Math.exp(Math.log(eye || light) * (1 - k) + Math.log(light) * k);
  const was = dazzle; dazzle = Math.max(.68, Math.min(2.3, light / eye)); if (Math.abs(dazzle - 1) < .02) dazzle = 1;
  const css = TIERS[tier].post || dazzle === 1 ? '' : `brightness(${dazzle.toFixed(2)})`; if (was !== dazzle || cv3.style.filter !== css) cv3.style.filter = css;                   // low graphics has no pass of its own to do it in
}
function draw(now) {
  gl.info.reset(); U.uFine.value = tier === 'low' ? 0 : 1;
  const hurt = Math.max(0, 1 - (performance.now() - hurtT) / 500) * .8, low = !G.over && G.P.hp / G.P.max < .25 ? .3 + .15 * Math.sin(now / 180) : 0;
  if (TIERS[tier].post) renderPost(gl, scene, camera, night, Math.max(hurt, low), haze, hell, dazzle); else { U.uRefr.value = 0; camera.layers.enable(WATER_LAYER); gl.setRenderTarget(null); gl.render(scene, camera); }
}

/** The aiming dot fades in and out, and slides to a new enemy: only the gap to it eases away, so it never trails a moving one. */
function aim(dt) {
  const m = c.lock, L = m && disp.get(m);
  if (L) {
    retAt.set(L.x, (L.zz || standY(m.x, m.y)) + .62 * size(m) - curve(L.x, L.y), L.y);
    if (m !== retM) { retOff.copy(reticle.position).sub(retAt); if (!retA || STILL || retOff.length() > 9) retOff.set(0, 0, 0); retM = m; }
    reticle.position.copy(retAt).add(retOff); retOff.multiplyScalar(Math.exp(-dt / 60));
  }
  retA = Math.max(0, Math.min(1, retA + (L ? dt : -dt) / 140));
  reticle.material.opacity = retA; reticle.visible = retA > 0;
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
function bar(p, w, f, col, h = Math.max(4 * dpr, w * .09), lag = 0) { const x = Math.round(p.x - w / 2), y = Math.round(p.y - h), b = Math.max(1, Math.round(1.5 * dpr)); octx.fillStyle = '#1a1023'; octx.fillRect(x - b, y - b, w + 2 * b, h + 2 * b); if (lag > f) { octx.fillStyle = '#ffe9c8'; octx.fillRect(x, y, Math.round(w * lag), h); } octx.fillStyle = col; octx.fillRect(x, y, Math.max(1, Math.round(w * f)), h); }
function label(txt, x, y, px, col) { octx.font = `${Math.round(px)}px "Titan One", system-ui, sans-serif`; octx.textAlign = 'center'; octx.textBaseline = 'alphabetic'; octx.lineWidth = px * .28; octx.lineJoin = 'round'; octx.strokeStyle = '#2a0a3a'; octx.strokeText(txt, x, y); octx.fillStyle = col; octx.fillText(txt, x, y); }
const HB = document.getElementsByClassName('hb-b');
/** What a bar shows: the health slides, and what was just lost stays pale for a moment before it follows. */
function drain(r, m, dt) {
  const f = Math.max(0, m.hp / m.max), T = performance.now(); if (f < r.was) r.lagT = T + 420; r.was = f;
  r.hp += (f - r.hp) * (1 - Math.exp(-dt / 55)); if (r.lag < r.hp) r.lag = r.hp; else if (T > r.lagT) r.lag += (r.hp - r.lag) * (1 - Math.exp(-dt / 160));
}
let foe = null, foeIn = 0;                                      // whose bar is up, and how far it has slid in
/** The fight's bar: wide, low and always in the same place, like the games this borrows from. */
function bossBar(boss, dt) {
  if (boss && foe !== boss && (!foe || foeIn < .02 || G.mons.includes(foe))) { if (!foe) foeIn = 0; foe = boss; }
  foeIn = Math.max(0, Math.min(1, foeIn + (boss === foe ? dt / 550 : -dt / 900))); if (!foeIn) foe = null; if (!foe) return;
  const m = foe, r = disp.get(m), k = 1 - (1 - foeIn) ** 3; if (!r) return; if (!G.mons.includes(m)) drain(r, m, dt);
  const slim = innerWidth < 600, menu = HB[0] && HB[0].getBoundingClientRect(), y = (menu && menu.top > innerHeight / 2 ? menu.top : innerHeight) * dpr - (slim ? 186 : 14) * dpr + (1 - k) * 44 * dpr, w = Math.min(ov.width * (slim ? .8 : .42), 560 * dpr) * (.35 + .65 * k);      // upright phone: above the buttons
  octx.globalAlpha = k; bar({ x: ov.width / 2, y }, w, r.hp, '#ff5d6c', 9 * dpr, r.lag);
  label(m.name || theName(m, true), ov.width / 2, y - 16 * dpr, (slim ? 13 : 15) * dpr, '#ffe9a8'); octx.globalAlpha = 1;
}
/** Somebody out of sight is winding up: a red arc round the middle of the screen, on their side of it. */
function behind(m, r) {
  const a = react.get(m); if (!a || a.k !== 'wind') return;
  const p = proj(r.x, r.y, standY(m.x, m.y) + .5); if (p && p.x > 0 && p.x < ov.width && p.y > 0 && p.y < ov.height) return;
  const to = -Math.PI / 2 - (Math.atan2(c.x - r.x, c.y - r.y) - c.yaw), k = tell(performance.now() - a.t0, a.ticks);
  octx.globalAlpha = .35 + .65 * k; octx.strokeStyle = k >= 1 ? '#ffd9a0' : '#ff3b30'; octx.lineWidth = (a.big ? 13 : 8) * dpr; octx.lineCap = 'round';
  octx.beginPath(); octx.arc(ov.width / 2, ov.height / 2, Math.min(ov.width, ov.height) * .34, to - .28, to + .28); octx.stroke(); octx.globalAlpha = 1;
}
function overlay(dt) {
  octx.setTransform(1, 0, 0, 1, 0, 0); octx.clearRect(0, 0, ov.width, ov.height);
  Object.assign(fxView, { S: fxS, w: ov.width, h: ov.height, dpr });
  drawFx(octx, fxView, 'world');
  const boss = G.mons.filter(m => m.boss && drawn(m.x, m.y) && near(m, 24) && (m.awake || m === c.lock)).sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y))[0];
  for (const m of G.mons) {
    const r = disp.get(m); if (r) { behind(m, r); drain(r, m, dt); }
    if (m === boss) continue;
    const lock = m === c.lock; if (!near(m, 12) || !drawn(m.x, m.y) || (m.hp >= m.max && !lock && !m.boss && !m.elite)) continue;
    const s = assets.sprite(assets.monSpriteId(m)); if (!r) continue;
    const p = proj(r.x, r.y, (r.zz || standY(m.x, m.y)) + s.ay / PX * size(m) + .12 - curve(r.x, r.y)); if (!p) continue;
    const f = r.hp, w = Math.round(Math.max(30 * dpr, Math.min(150 * dpr, .8 * p.ppu * (m.boss ? 1.6 : 1))));
    bar(p, w, f, f > .5 ? '#7dff8a' : f > .25 ? '#ffd23f' : '#ff5d6c', undefined, r.lag);
    if (lock || m.boss) { let col = '#fff'; try { col = con(m).color || col; } catch (e) { /* no colour */ } label(m.name || theName(m, true), p.x, p.y - 12 * dpr, 13 * dpr, col); }
  }
  bossBar(boss, dt);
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
