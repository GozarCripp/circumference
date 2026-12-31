// render3d/life3d.js — the wildlife. It never touches the game state and every player sees their own; you can hunt it.
// Each animal follows a small routine: graze, sleep out its off hours, bolt from people and hunters; hunters stalk, sprint,
// tire, eat and rest. Herds keep together (cohesion) and birds fly as a flock (separation, alignment, cohesion).
import * as THREE from '../../../vendor/three.module.min.js';
import { G } from '../core/state.js';
import { blocks, terr, biome } from '../world/world.js';
import { patch } from './mats.js';
import { standY } from './world3d.js';
import { c as hero } from './control.js';
import { splash } from './gore.js';
import { play } from '../audio/sfx.js';
import { PSX } from './psx.js';

const S = (o) => ({ sz: 1, spd: 3.6, gait: 'run', herd: 1, ear: 0, tail: .5, legs: 1, ...o });
const KIND = {
  deer: S({ sz: 1.25, col: '#a8713c', belly: '#e8cfa0', herd: 4, ear: 1, horn: '#e8dcc0', spd: 4.4 }), rabbit: S({ sz: .5, col: '#a58a6a', belly: '#fff', gait: 'hop', ear: 2, spd: 3.9, herd: 2 }),
  jaguar: S({ sz: 1.05, col: '#d99a2e', belly: '#f4e2b0', hunt: 1, night: 1, spd: 4.9, tail: 1.2 }), frog: S({ sz: .35, col: '#5fbf3a', belly: '#c8e86a', gait: 'hop', night: 1, herd: 3, tail: 0, spd: 2.5 }),
  boar: S({ sz: .95, col: '#5a4034', belly: '#8a6a54', herd: 3, horn: '#fff', spd: 3.8 }), croc: S({ sz: 1.3, col: '#4a6a3a', belly: '#a8b070', hunt: 1, night: 1, spd: 3.9, tail: 1.6, flat: 1 }),
  rat: S({ sz: .34, col: '#7a6a72', belly: '#d99aa8', night: 1, tail: 1.3, spd: 3.3, herd: 3 }), fox: S({ sz: .75, col: '#e0702a', belly: '#fff', hunt: 1, night: 1, ear: 1, tail: 1.3, spd: 4.7 }),
  hare: S({ sz: .5, col: '#eef4ff', belly: '#fff', gait: 'hop', ear: 2, spd: 4.2, herd: 2 }), goat: S({ sz: 1.05, col: '#e8e4dc', belly: '#fff', herd: 4, horn: '#7a6a54', spd: 3.9 }),
  wolf: S({ sz: 1, col: '#7a8294', belly: '#d8dce8', hunt: 1, night: 1, ear: 1, tail: 1, herd: 2, spd: 4.9 }), lizard: S({ sz: .42, col: '#c98a3a', belly: '#e8c880', tail: 1.6, flat: 1, spd: 3.6 }),
  gazelle: S({ sz: 1.05, col: '#d9a45a', belly: '#fff', herd: 5, horn: '#3a2a22', spd: 5 }), jackal: S({ sz: .8, col: '#b8863c', belly: '#ecd9a8', hunt: 1, night: 1, ear: 1, tail: 1, spd: 4.8 }),
};
const HOME = [['deer', 'deer', 'rabbit', 'rabbit', 'jaguar'], ['frog', 'frog', 'boar', 'croc', 'rabbit'], ['rabbit', 'rabbit', 'rat', 'deer', 'fox'], ['goat', 'goat', 'hare', 'hare', 'wolf'], ['gazelle', 'gazelle', 'lizard', 'lizard', 'jackal'], ['lizard']];
const BIRD = ['#ff5a3c', '#2b2440', '#8c8c9c', '#ffffff', '#c98a3a', '#2a2024'];
const TARGET = 16, FAR = 27, CAP = 900;
const rnd = (a, b) => a + Math.random() * (b - a), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
let mesh = null, n = 0, zoo = [], birds = [], flies = [], fish = null, layer = '', nextSpawn = 0, alarm = 0, amount = 1;
const M = new THREE.Matrix4(), M2 = new THREE.Matrix4(), V = new THREE.Vector3(), Q = new THREE.Quaternion(), Z = new THREE.Vector3(), E = new THREE.Euler(0, 0, 0, 'YXZ'), C = new THREE.Color(), root = new THREE.Matrix4();
export const zooList = () => zoo;
export const setLife = k => { amount = k; };

/** A block with its edges rounded off: limbs and bodies, not bricks. */
function soft() {
  const g = new THREE.BoxGeometry(1, 1, 1, ...(PSX ? [2, 1, 2] : [4, 4, 4])), p = g.attributes.position, nor = g.attributes.normal;
  for (let i = 0; i < p.count; i++) { V.fromBufferAttribute(p, i); Z.copy(V).normalize(); nor.setXYZ(i, Z.x, Z.y, Z.z); V.lerp(Z.multiplyScalar(.62), .7); p.setXYZ(i, V.x, V.y, V.z); }
  return g;
}
export function initLife3d(scene) {
  mesh = new THREE.InstancedMesh(soft(), patch(new THREE.MeshLambertMaterial()), CAP);
  mesh.setColorAt(0, C.set('#fff')); mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh);
}
const at = (x, y, z, yaw, pitch, s, roll = 0) => root.compose(V.set(x, z, y), Q.setFromEuler(E.set(pitch, yaw, roll)), Z.setScalar(s));
/** One block in the animal's own space: centre, size, colour, optional swing about x. */
function part(px, py, pz, w, h, d, col, rx = 0) {
  if (n >= CAP) return;
  M2.compose(V.set(px, py, pz), Q.setFromEuler(E.set(rx, 0, 0)), Z.set(w, h, d));
  mesh.setMatrixAt(n, M.multiplyMatrices(root, M2)); mesh.setColorAt(n++, C.set(col));
}
const open = (x, y) => { const d = terr(x, y); return d.kind === 'ground' && !blocks(x, y); };

/** Whether an animal could step into view here without being seen to appear: behind the camera, or far off beside something tall. */
function covered(x, y) {
  const dx = x - hero.x, dy = y - hero.y, d = Math.hypot(dx, dy);
  return Math.abs(wrap(Math.atan2(-dx, -dy) - hero.yaw)) > 1.5 || (d > 17 && [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]].some(([a, b]) => terr(x + a, y + b).tall));
}
/** at first: the place is new to you, so its animals are already there. */
function spawn(first) {
  const a = rnd(0, 6.283), r = first ? rnd(9, 22) : rnd(14, 23), x = Math.round(hero.x + Math.cos(a) * r), y = Math.round(hero.y + Math.sin(a) * r), hid = (p, q) => open(p, q) && (first || covered(p, q));
  if (!hid(x, y)) return;
  const list = HOME[biome(x, y)] || HOME[0], id = list[Math.floor(Math.random() * list.length)], k = KIND[id];
  if (k.hunt && zoo.filter(z => z.k.hunt).length > 1) return;
  const herd = Math.random(), in_ = Math.atan2(x - hero.x, y - hero.y) + rnd(-.3, .3);
  for (let i = 0; i < k.herd && zoo.length < TARGET + 3; i++) {
    const hx = x + (i ? Math.round(rnd(-2, 2)) : 0), hy = y + (i ? Math.round(rnd(-2, 2)) : 0);
    if (hid(hx, hy)) zoo.push({ id, k, x: hx, y: hy, z: standY(hx, hy), a: rnd(0, 6.28), h: in_, v: 0, age: 0, low: 0, fold: 0, beat: rnd(0, 6), leap: 0, hurt: 0, hp: k.sz < .6 ? 1 : k.sz < 1 ? 2 : 3, st: first ? 'graze' : 'walk', t: first ? rnd(0, 3) : (r - 9) / .9, herd, hunger: rnd(0, 1), wind: 1, ph: rnd(0, 9), sz: k.sz * rnd(.85, 1.1), hx: first ? hx : hero.x + (hx - hero.x) * .5, hy: first ? hy : hero.y + (hy - hero.y) * .5, tgt: null });
  }
}

/** The animal a swing would land on: within r of the hero, roughly the way they face. */
export function prey(r, dir) {
  let b = null, bd = r;
  for (const z of zoo) { if (z.st === 'dead') continue; const dx = z.x - hero.x, dy = z.y - hero.y, d = Math.hypot(dx, dy); if (d < bd && (d < .8 || Math.abs(wrap(Math.atan2(-dx, -dy) - dir)) < 1.1)) { bd = d; b = z; } }
  return b;
}
export function wound(z, dmg) {
  const dx = z.x - hero.x, dy = z.y - hero.y, L = Math.hypot(dx, dy) || 1;
  z.hp -= dmg; z.hurt = 1; z.h = Math.atan2(-dx, -dy); z.st = 'flee'; z.t = 3; alarm = 1;
  splash(z.x, z.y, z.z + .35 * z.sz, dx / L, dy / L, z.hp > 0 ? 14 : 34, .8);
  if (z.hp <= 0) { z.st = 'dead'; z.t = 14; z.v = 0; }
  play(z.hp > 0 ? 'hit' : 'kill');
}
const clear = (x, y) => open(Math.round(x), Math.round(y));

function think(z, dt, night) {
  z.age += dt; z.hurt = Math.max(0, z.hurt - dt * 3); z.leap = Math.max(0, z.leap - dt * 2.4);
  const soon = (q, on) => { z[q] += (on - z[q]) * (1 - Math.exp(-dt * 6)); };                      // heads go down and legs fold in about half a second
  soon('low', z.st === 'eat' || (z.st === 'graze' && Math.sin(z.age / .9 + z.beat) > -.2) ? 1 : 0); soon('fold', z.st === 'sleep' ? 1 : 0);
  if (z.st === 'dead') { z.t -= dt; return; }
  z.t -= dt;
  const k = z.k, dh = Math.hypot(hero.x - z.x, hero.y - z.y), sleepy = k.night ? !night : night;
  const scare = hero.sprinting || (hero.act && hero.act.k !== 'cast') ? 5 : hero.moving > .5 ? 4 : 2;
  let from = null, near = 1e9;
  if (dh < (k.hunt ? scare * .6 : z.st === 'sleep' ? scare * .55 : scare)) { from = hero; near = dh; }
  if (!k.hunt) for (const o of zoo) if (o.k.hunt && !/sleep|eat|dead/.test(o.st)) { const d = Math.hypot(o.x - z.x, o.y - z.y); if (d < (o.st === 'stalk' ? 3 : 6) && d < near) { from = o; near = d; } }
  if (!from && !k.hunt) { const mate = zoo.find(o => o !== z && o.herd === z.herd && o.st === 'flee' && o.t > .8); if (mate) { z.st = 'flee'; z.t = 1; z.h = mate.h + rnd(-.3, .3); } }   // one bolts, the herd bolts
  if (from) { if (z.st !== 'flee') z.t = rnd(1.4, 2.4); z.st = 'flee'; z.t = Math.max(z.t, .6); z.tgt = null; const away = Math.atan2(-(z.x - from.x), -(z.y - from.y)); z.h = away + Math.sin(z.age * 2 + z.hunger * 6) * .35; if (from === hero) alarm = 1; }
  let want = 0;
  switch (z.st) {
    case 'flee': want = k.spd; if (z.t <= 0) { z.st = 'graze'; z.t = 1; } break;
    case 'sleep': if (!sleepy) z.st = 'graze'; break;
    case 'stalk': case 'chase': {
      const p = z.tgt; if (!p || p.st === 'dead' || !zoo.includes(p)) { z.st = 'graze'; break; }
      const d = Math.hypot(p.x - z.x, p.y - z.y);
      z.h = Math.atan2(-(p.x - z.x), -(p.y - z.y));
      if (z.st === 'stalk') { want = 1.1; if (d < 4.5) { z.st = 'chase'; z.wind = 1; } }
      else { want = k.spd; z.wind -= dt / 5; if (d < 1.7 && !(z.leap > 0)) z.leap = 1; if (d < .65) { p.st = 'dead'; p.t = 14; p.v = 0; p.hurt = 1; splash(p.x, p.y, p.z + .3 * p.sz, (p.x - z.x) / (d || 1), (p.y - z.y) / (d || 1), 12, .6); z.st = 'eat'; z.t = 10; z.hunger = 0; } else if (z.wind <= 0) { z.st = 'graze'; z.t = 5; z.hunger = .3; } }
      break;
    }
    case 'eat': if (z.t <= 0) z.st = 'graze'; break;
    case 'walk': want = k.gait === 'hop' ? 1.6 : 1; if (z.t <= 0) { z.st = 'graze'; z.t = rnd(1.5, 5); } break;
    default:
      if (sleepy && Math.random() < dt * .25) { z.st = 'sleep'; break; }
      if (k.hunt && (z.hunger += dt / 45) > 1) { let b = null, bd = 14; for (const o of zoo) if (!o.k.hunt && o.st !== 'dead') { const d = Math.hypot(o.x - z.x, o.y - z.y); if (d < bd) { bd = d; b = o; } } if (b) { z.tgt = b; z.st = 'stalk'; break; } }
      if (z.t <= 0) {                                              // wander, but drift back to the herd
        const mates = zoo.filter(o => o !== z && o.herd === z.herd && o.st !== 'dead'); let gx = z.hx, gy = z.hy;
        if (mates.length) { gx = mates.reduce((s, o) => s + o.x, 0) / mates.length; gy = mates.reduce((s, o) => s + o.y, 0) / mates.length; }
        z.h = Math.hypot(gx - z.x, gy - z.y) > 3 ? Math.atan2(-(gx - z.x), -(gy - z.y)) + rnd(-.4, .4) : rnd(0, 6.28);
        z.st = 'walk'; z.t = rnd(.8, 2.2);
      }
  }
  z.v += (want - z.v) * (1 - Math.exp(-dt * 5));
  if (z.v > .05) {
    // look ahead and turn toward the nearest clear heading, instead of bouncing off things
    for (const o of [0, .5, -.5, 1, -1, 1.6, -1.6, 2.4, -2.4]) { const q = z.h + o; if (clear(z.x - Math.sin(q) * .9, z.y - Math.cos(q) * .9)) { z.h = q; break; } }
    const turn = wrap(z.h - z.a), most = (3 + z.v * 1.6) * dt; z.a = wrap(z.a + Math.max(-most, Math.min(most, turn * (1 - Math.exp(-dt * 9)))));
    const hop = k.gait === 'hop' ? .4 + .9 * Math.abs(Math.sin(z.ph)) : 1, st = z.v * hop * dt * (1 - Math.min(.7, Math.abs(turn) * .35)), nx = z.x - Math.sin(z.a) * st, ny = z.y - Math.cos(z.a) * st;
    if (clear(nx, z.y)) z.x = nx; if (clear(z.x, ny)) z.y = ny;
    z.ph += dt * (4 + z.v * 3.2) / Math.sqrt(k.sz);
  }
  z.z += (standY(Math.round(z.x), Math.round(z.y)) - z.z) * (1 - Math.exp(-dt * 9));
}

function drawAnimal(z, now) {
  const k = z.k, dead = z.st === 'dead', f = z.fold, asleep = f > .6, air = Math.sin(Math.PI * z.leap), run = Math.min(1, z.v / 3);
  const hop = k.gait === 'hop' && z.v > .1 ? Math.abs(Math.sin(z.ph)) * .5 : 0, leg = (k.flat ? .08 : .3) * (1 - f) + .04 * f, bh = k.flat ? .15 : .28, y = leg + bh / 2 + hop + (run && k.gait === 'run' ? Math.abs(Math.sin(z.ph)) * .06 : 0) + f * Math.sin(now / 700) * .01;
  at(z.x, z.y, z.z + (dead ? .13 * z.sz : 0) + .45 * air, z.a, (k.gait === 'hop' && z.v > .1 ? Math.cos(z.ph) * .25 : 0) - .45 * Math.sin(2 * Math.PI * z.leap), z.sz * .92 * (dead ? Math.min(1, z.t) : 1) * (1 + .12 * z.hurt), dead ? 1.45 * Math.min(1, (14 - z.t) * 4) : 0);
  part(0, y, 0, .26, bh, .56, k.col); part(0, y - bh * .32, 0, .22, bh * .4, .5, k.belly);
  const hy = k.flat ? y - .05 * f : y + (.2 - (.28 + .02 * Math.sin(now / 130 + z.beat)) * z.low) * (1 - f) - .05 * f, hz = -.36 - .04 * z.low;
  part(0, hy, hz, .2, .19, k.flat ? .3 : .22, k.col); part(0, hy - .03, hz - (k.flat ? .2 : .14), .12, .1, .1, k.belly);
  if (!asleep) { part(-.09, hy + .04, hz - .06, .05, .05, .05, '#120a10'); part(.09, hy + .04, hz - .06, .05, .05, .05, '#120a10'); }
  if (k.ear) for (const s of [-1, 1]) part(s * .07, hy + .1 + k.ear * .06, hz + .05, .05, .08 + k.ear * .09, .04, k.col);
  if (k.horn) for (const s of [-1, 1]) part(s * .07, hy + .19, hz + .04, .03, .2, .03, k.horn, -.4);
  if (k.tail) part(0, y + (k.flat ? 0 : .06), .28 + k.tail * .11, .07, .07, k.tail * .24, k.col, k.flat ? 0 : .5);
  if (f < .97) for (const [x, zz, p] of [[-.09, -.2, 0], [.09, -.2, Math.PI], [-.09, .2, Math.PI], [.09, .2, 0]]) part(x, leg / 2 + hop, zz + Math.sin(z.ph + p) * .13 * run, .07, leg, .08, k.col, Math.sin(z.ph + p) * .6 * run);
}

function flock(dt, night, now) {                                    // at dusk they make off, and come back in the morning
  if (G.dg || (night && birds.every(b => Math.hypot(b.x - hero.x, b.y - hero.y) > 40))) birds.length = 0;
  if (G.dg || (night && !birds.length)) return;
  if (!birds.length) { const a = rnd(0, 6.28), col = BIRD[biome(Math.round(hero.x), Math.round(hero.y))] || '#fff'; for (let i = 0; i < 16 * amount; i++) birds.push({ x: hero.x + Math.cos(a) * 38 + rnd(-2, 2), y: hero.y + Math.sin(a) * 38 + rnd(-2, 2), z: rnd(9, 11), vx: 0, vy: 0, vz: 0, col, ph: rnd(0, 6) }); }
  let mx = 0, my = 0, mz = 0, ux = 0, uy = 0; for (const b of birds) { mx += b.x; my += b.y; mz += b.z; ux += b.vx; uy += b.vy; }
  const N = birds.length; mx /= N; my /= N; mz /= N; ux /= N; uy /= N;
  const g = now / 9000, off = Math.hypot(mx - hero.x, my - hero.y) || 1, tx = night ? mx + (mx - hero.x) / off * 14 : hero.x + Math.cos(g) * 11, ty = night ? my + (my - hero.y) / off * 14 : hero.y + Math.sin(g * 1.3) * 11, tz = night ? 14 : 5 + Math.sin(g * 2) * 1.2;
  for (const b of birds) {
    let ax = (mx - b.x) * .5 + (ux - b.vx) * .9 + (tx - b.x) * .35, ay = (my - b.y) * .5 + (uy - b.vy) * .9 + (ty - b.y) * .35, az = (mz - b.z) * .5 + (tz - b.z) * .8 - b.vz;
    for (const o of birds) if (o !== b) { const dx = b.x - o.x, dy = b.y - o.y, dz = b.z - o.z, d = dx * dx + dy * dy + dz * dz; if (d < 1.2) { const f = 2.4 / (d + .1); ax += dx * f; ay += dy * f; az += dz * f; } }
    b.vx += ax * dt; b.vy += ay * dt; b.vz += az * dt;
    const v = Math.hypot(b.vx, b.vy) || 1, t = Math.max(3, Math.min(6, v)) / v; b.vx *= t; b.vy *= t;
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.ph += dt * 13;
    const fl = Math.sin(b.ph) * .16;
    at(b.x, b.y, b.z, Math.atan2(-b.vx, -b.vy), b.vz * .15, .8); part(0, 0, 0, .1, .1, .3, b.col); part(-.17, fl, 0, .26, .03, .14, b.col); part(.17, fl, 0, .26, .03, .14, b.col); part(0, .02, -.18, .05, .04, .07, '#ffb347');
  }
}
const WING = ['#ff7ac8', '#ffd23f', '#8fd3ff', '#ffffff', '#ff9a3c'];
/** Butterflies by day, bats and moths by night or underground. Each comes and goes on its own (k: 0 gone, 1 here): butterflies settle, bats drop out of the dark. */
function flutter(dt, night, now) {
  const dark = night || !!G.dg, want = Math.round((G.dg ? 5 : night ? 4 : biome(Math.round(hero.x), Math.round(hero.y)) === 5 ? 0 : 9) * amount), low = (x, y) => { const z = standY(Math.round(x), Math.round(y)); return z < 1 ? z : null; };
  let here = 0; for (const f of flies) { if (f.bat !== dark || Math.hypot(f.x - hero.x, f.y - hero.y) > 12) f.off = true; if (!f.off && ++here > want) f.off = true; }
  if (here < want) { const x = hero.x + rnd(-9, 9), y = hero.y + rnd(-9, 9), z = low(x, y); if (z !== null) flies.push({ x, y, z, ph: rnd(0, 99), col: WING[Math.floor(rnd(0, 5))], bat: dark, k: 0, off: false }); }
  flies = flies.filter(f => !f.off || f.k > 0);
  for (const f of flies) {
    f.k = Math.max(0, Math.min(1, f.k + (f.off ? -dt / 1.6 : dt / 1.2)));
    f.ph += dt; const { bat, k } = f, s = k * k * (3 - 2 * k), q = f.ph * (bat ? 1.5 : .8), rest = f.off && !bat ? 1 - s : 0;
    const x = f.x + Math.sin(q * 1.7) * dt * 1.6 * (1 - rest), y = f.y + Math.cos(q * 1.3 + f.ph * .2) * dt * 1.6 * (1 - rest); if (low(x, y) !== null) { f.x = x; f.y = y; }     // round rocks and walls, not through them
    f.z += ((low(f.x, f.y) ?? f.z) - f.z) * (1 - Math.exp(-dt * 4));
    const fl = Math.sin(now / (bat ? 55 : 45) + f.ph * 7) * (1 - rest) + rest, col = bat ? '#3a2c58' : f.col;
    at(f.x, f.y, f.z + (bat ? 1.7 + 1.6 * (1 - s) : .06 + .49 * s) + .22 * Math.sin(f.ph * 2.3) * (1 - rest), q * 2, 0, (bat ? .9 : .5) * Math.min(1, k * 4)); part(0, 0, 0, .05, .05, .2, '#221626'); part(-.12, fl * .07, 0, .2, .02, .18, col); part(.12, fl * .07, 0, .2, .02, .18, col);
  }
}
function leap(dt) {
  if (!fish) { if (Math.random() < dt * .6) { const x = Math.round(hero.x + rnd(-10, 10)), y = Math.round(hero.y + rnd(-10, 10)); if (terr(x, y).kind === 'liquid' && !terr(x, y).hot) fish = { x, y, a: rnd(0, 6.28), t: 0 }; } return; }
  fish.t += dt * 1.5; if (fish.t > 1) { fish = null; return; }
  at(fish.x - Math.sin(fish.a) * fish.t, fish.y - Math.cos(fish.a) * fish.t, -.3 + 3.2 * fish.t * (1 - fish.t), fish.a, 1 - 2 * fish.t, .8); part(0, 0, 0, .1, .16, .4, '#9fd0e8'); part(0, 0, .26, .04, .2, .12, '#ffffff');
}

export function updateLife(dtMs, now, night) {
  if (!mesh) return;
  const dt = Math.min(.06, dtMs / 1000), key = G.dg ? G.dg.k + G.dg.i : 'ow';
  if (key !== layer) { layer = key; zoo = []; birds = []; flies = []; fish = null; if (!G.dg) for (let i = 0; i < 60 && zoo.length < TARGET * amount; i++) spawn(true); }
  n = 0; alarm = Math.max(0, alarm - dt);
  if (!G.dg && zoo.length < TARGET * amount && now > nextSpawn) { nextSpawn = now + 250; spawn(false); }
  zoo = zoo.filter(z => (z.st !== 'dead' || z.t > 0) && Math.hypot(z.x - hero.x, z.y - hero.y) < FAR);
  for (const z of [...zoo]) { if (!zoo.includes(z)) continue; think(z, dt, night); drawAnimal(z, now); }
  flock(dt, night, now); flutter(dt, night, now); if (!G.dg) leap(dt);
  mesh.count = n; mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true;
}
