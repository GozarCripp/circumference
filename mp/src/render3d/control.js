// render3d/control.js — how a hero is driven in 3D: free movement on the tile world, camera angles, stamina, the dodge
// roll, swings, input buffering and lock-on. Keyboard + mouse, touch and gamepad all end up here.
// The hero glides; each tile crossed is reported with verbs.walk. In a room that is a prediction: if the host disagrees
// for a while (HOST_WAIT) the hero is brought back to where the host says they are.
// Angles: 0 looks toward -y, counter-clockwise positive; forward = (-sin a, -cos a).
import { G, say } from '../core/state.js';
import * as clock from '../core/clock.js';
import { on, emit } from '../core/bus.js';
import { run, isRemote } from '../game/verbs.js';
import { workInfo } from '../game/turn.js';
import { inRange, tagsOf } from '../game/combat.js';
import { CLIMB } from '../game/climb.js';
import { canFish } from '../game/fish.js';
import { floatAt } from './rod3d.js';
import { prey, wound } from './life3d.js';
import { spells } from './sparks3d.js';
import { shown } from '../game/monsters.js';
import { seatOf } from '../game/players.js';
import { isKnown, potCount, potColor } from '../game/potions.js';
import { blocks, climbable, isDeep, monAt, npcAt, terr, terrKey } from '../world/world.js';
import { panelOpen } from '../ui/dom.js';
import { titleVisible } from '../ui/title.js';
import * as popup from '../ui/popup.js';
import * as panels from '../ui/panels.js';
import { movesOf, moveFor, CHARGE } from '../game/moves.js';
import { ROLLS, STAMINA, BUFFER_MS, FRAME, loadTier, rollMs, rollDist } from './roll.js';
import { FOLLOW_CAM, steer, swing } from './follow.js';
import { TARGET, pick, fade } from './target.js';
import { climbMove, climbAt, fallMove, fallStep, GRAB, DRAIN } from './climb3d.js';
import { standY, coverAt, sideOf } from './world3d.js';

const WALK = 3.5, SPRINT = 5.6, SWIM = 2.1, FOLLOW = 4.4, RAD = .27, HOST_WAIT = 700, LOCK_R = 13;
const GRIP = { push: 75, stop: 60 }, ICE = { push: 420, stop: 700 };      // ms the feet take to change speed: steering, and coming to rest
export const TOP = .68; const COMBO_MS = 750, OPEN_MS = 650;                       // where in a swing's wind-up a held button waits; how long a combo stays open

export const c = {
  x: 0, y: 0, vx: 0, vy: 0, yaw: 0, pitch: -.24, face: 0, side: 1, zoom: 0, stam: STAMINA.max, tier: 'light',
  act: null,                     // { k: 'roll' | 'back' | 'swing' | 'cast', t, dur, ... }
  lock: null, auto: false,       // who you face, and whether the game chose them (the camera then lets you look round)
  sprinting: false, stop: 0, fresh: true, combo: 0, comboT: 0, moving: 0,
  lookT: -1e9, back: 0,          // when you last turned the camera yourself; until when it is swinging round behind you
  cl: null, grab: 0,             // on the rock: see climbing(); how far into taking hold (0..1)
  hold: false,                   // attack is held down: the blow charges
  fish: null,                    // your line is out: { k: 'fish', t, bite: ms since something bit, to: where the float lies }
  show: null,                    // { k: 'camp' | 'throw' | 'open' | 'reel', t, dur }: something the body does that never keeps you from doing anything else
};
const held = new Set(), stick = { x: 0, y: 0 }, pad = { x: 0, y: 0, sprint: false, was: [], bT: 0 };
const wounds = new WeakMap(), eye = { m: null, x: 0, y: 0 };      // monster -> { n: share of your health, t }; the locked monster's place, smoothed
let lookedT = 0, chosenT = 0, freeT = -1e9, alone = false;           // alone: you pressed Lock to be left alone for this fight
let pred = { x: 0, y: 0, t: 0 }, tired = 0, buf = null, sprintKey = false, soulsT = -1e9;

const now = () => performance.now();
export const busy = () => G.over || titleVisible() || panelOpen() || clock.isPaused();
const fwd = a => [-Math.sin(a), -Math.cos(a)];
const angle = (dx, dy) => Math.atan2(-dx, -dy);
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const solid = (x, y) => !(x === pred.x && y === pred.y) && (blocks(x, y) || !!monAt(x, y) || !!npcAt(x, y));

export function initControl(canvas) {
  const reset = () => { c.fresh = true; c.lock = null; alone = false; c.act = c.cl = c.show = c.fish = null; soulsT = -1e9; };
  for (const e of ['newgame', 'loaded', 'floor', 'room']) on(e, reset);
  on('kill', e => { if (e && e.mon === c.lock) c.lock = null; });
  on('hurt', () => { c.fish = null; }); on('auto', e => { if (!e || !e.auto) c.fish = null; });
  on('fish', e => {
    if (e.k === 'bite') { if (c.fish) c.fish.bite = 1; return; }
    const to = floatAt(pred.x, pred.y, e.x, e.y), out = e.k === 'cast'; c.fish = out ? { k: 'fish', t: 0, bite: 0, to } : null;
    c.show = out ? null : { k: 'reel', t: 0, dur: 900, to, got: e.got }; c.face = angle(to[0] - c.x, to[1] - c.y);
  });
  on('hurt', e => { if (e && e.by && e.by.atk && e.by !== G.P) { const o = wounds.get(e.by), t = now(); wounds.set(e.by, { n: (o ? fade(o.n, t - o.t) : 0) + e.dmg / G.P.max, t }); } });
  on('hit', e => { if (e && e.exec) c.stam = Math.min(STAMINA.max, Math.max(0, c.stam) + STAMINA.execute); });   // an execution gives you your breath back
  on('fall', e => { if (e) c.cl = { fall: fallMove(c.x, c.y, c.cl ? c.cl.z : standY(e.from.x, e.from.y), e.to.x, e.to.y), z: 0, hits: 0 }; });
  on('grip', e => { if (c.cl && e) { c.cl.hits = e.hits; c.cl.jolt = 1; } });
  document.addEventListener('mouseup', e => { if (e.button === 0) c.hold = false; });
  on('spell', e => { if (!c.act && !(e && e.id === 'feign')) c.act = { k: 'cast', id: e && e.id, t: 0, dur: 380 }; });
  on('potion', e => { const col = e && potColor(e.pot); if (e && e.by === 'drink') c.act = { k: 'drink', t: 0, dur: 900, col }; else if (e && e.by === 'throw') { c.show = { k: 'throw', t: 0, dur: 420, col }; c.face = angle(e.to.x - c.x, e.to.y - c.y); } });          // head back, slow feet, no rolling until it is down
  on('chest', () => { c.show = { k: 'open', t: 0, dur: 1300 }; c.vx = c.vy = 0; if (G.P.x !== c.x || G.P.y !== c.y) c.face = angle(G.P.x - c.x, G.P.y - c.y); });       // down on one knee while the lid comes up
  on('camp', e => { if (e) c.show = { k: 'camp', t: 0, dur: 1900 }; });
  on('work', e => { if (!c.act || c.act.done || c.act.k === 'work') c.act = { k: 'work', t: 0, dur: e && e.left ? 340 : 300, left: e && e.left }; });   // starts in the wood: each blow the game counts is one the body strikes
  document.addEventListener('mousemove', e => {
    if (document.pointerLockElement !== canvas && !(e.buttons && e.target === canvas)) return;
    if (!busy() && Math.abs(e.movementX) < 300 && Math.abs(e.movementY) < 300) look(e.movementX, e.movementY);   // browsers sometimes report one wild jump
  });
}
/** The camera may follow your steps: not while locked on, nor just after you turned it, nor if switched off in the Menu. */
const follows = t => !c.lock && t > c.back && t - c.lookT > FOLLOW_CAM.wait && !(G.opts && G.opts.follow === false);
const sens = () => (G.opts && G.opts.look) || 1;
export function look(dx, dy, k = .0026) {
  if (dx || dy) { c.lookT = now(); c.back = 0; }
  if (!c.lock || c.auto) c.yaw = wrap(c.yaw - dx * k * sens());
  c.pitch = Math.max(-1.1, Math.min(.5, c.pitch - dy * k * sens() * (G.opts && G.opts.invert ? -1 : 1)));
}
export function mouseDown(e, canvas) {
  if (document.pointerLockElement !== canvas) {
    popup.closePop();
    try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (_) { /* no pointer lock: drag to look */ }
    return;
  }
  if (e.button === 0) { c.hold = true; press('attack'); } else if (e.button === 2) press('lock');
}
const MOVE = { w: 'f', ArrowUp: 'f', s: 'b', ArrowDown: 'b', a: 'l', ArrowLeft: 'tl', d: 'r', ArrowRight: 'tr' };
const VERB = { ' ': 'roll', Tab: 'lock', f: 'use', Enter: 'use', q: 'heal', c: 'shoulder' };
/** Keyboard, k: what the key means (input/keys.js). Returns true when that belongs to the 3D view. */
export function key(k, down, e) {
  if (k === 'sprint') { sprintKey = down; return true; }
  if (k === 'attack') { if (!down) c.hold = false; else if (!e.repeat) { c.hold = true; press('attack'); } return true; }      // held: the blow charges, as with the mouse
  if (MOVE[k]) {
    if (down) { held.add(MOVE[k]); if (!e.repeat) { wake(); popup.closePop(); if (G.auto) run('stop'); } } else held.delete(MOVE[k]);
    return true;
  }
  if (!VERB[k]) return false;
  if (down && !e.repeat) press(VERB[k]);
  return true;
}
export function releaseAll() { held.clear(); c.hold = false; stick.x = stick.y = 0; sprintKey = false; pad.sprint = false; }
export function setStick(x, y) { if ((x || y) && !stick.x && !stick.y) { wake(); popup.closePop(); if (G.auto) run('stop'); } stick.x = x; stick.y = y; }
export const setSprint = on => { sprintKey = on; };
function wake() { if (clock.isPaused() && !panelOpen()) { clock.setPaused(false); emit('pause', { paused: false }); } }

export function press(what) {
  wake();
  if (busy()) return;
  if (c.cl && what !== 'heal' && what !== 'shoulder') {         // both hands are busy: Roll lets go, the rest waits
    if (what === 'roll' && !c.cl.fall && !c.cl.up) run('letgo'); else if (what === 'lock') c.back = now() + 450;
    return;
  }
  if (c.fish && (what === 'use' || what === 'attack')) { c.hold = false; run('reel'); return; }
  if (what === 'lock') { lockKey(); return; }
  if (what === 'shoulder') { c.side = -c.side; return; }
  if (what === 'use') { use(); return; }
  if (what === 'heal') {
    if (!isKnown('heal')) say('You do not know which of your bottles heals. Drinking to find out is a decision, not a hotkey.', 'sys');
    else if (potCount('heal') > 0) run('drink', 'heal'); else say('You are out of healing potions.', 'sys');
    return;
  }
  buf = { what, t: now() };                                     // attack and roll go through the buffer
}

const autoOn = () => !(G.opts && G.opts.target === false);
const gone = (m, r) => !G.mons.includes(m) || Math.hypot(m.x - c.x, m.y - c.y) > r;
/** Everything awake and in sight that could be faced, as target.js wants it. */
const foes = t => G.mons.filter(m => m.awake && m.atk && (shown(m) || m === c.lock)).map(m => { const o = wounds.get(m), dx = m.x - c.x, dy = m.y - c.y; return { m, d: Math.hypot(dx, dy), off: Math.abs(wrap(angle(dx, dy) - c.yaw)), hurt: o ? fade(o.n, t - o.t) : 0, boss: !!m.boss, winding: m.wu > 0, current: m === c.lock }; });
/** The game faces whoever matters most; Lock overrules it, and sprinting away from ordinary monsters shakes it off. */
function autoLock(t, w) {
  if (!autoOn() || c.cl || (c.lock && !c.auto) || (c.act && c.lock) || t - lookedT < TARGET.every) return;
  lookedT = t; const list = foes(t);
  if (alone) { if (!list.some(q => q.d < TARGET.boss)) alone = false; return; }
  if (c.lock && c.sprinting && !c.lock.boss && w && Math.abs(wrap(angle(w.x, w.y) - angle(c.lock.x - c.x, c.lock.y - c.y))) > 1.9) { c.lock = null; freeT = t; }
  if (t - freeT < 1500 || (c.lock && t - chosenT < TARGET.hold)) return;
  const m = pick(list); if (m !== c.lock) { c.lock = m; c.auto = true; chosenT = t; }
}
/** Lock: on to the next enemy if there is another, else let go; with nobody near the camera swings behind you. */
function lockKey() {
  const was = c.lock, other = was && autoOn() ? pick(foes(now()).filter(q => q.m !== was)) : null;
  c.lock = was ? other : nearest(LOCK_R, 1.2); c.auto = false; alone = !!was && !other;
  if (!c.lock) c.back = now() + 450;
}

/** Nearest monster in front of the camera (or all round when arc is large). */
function nearest(r, arc, from = c.yaw) {
  let best = null, bs = 1e9;
  for (const m of G.mons) {
    const dx = m.x - c.x, dy = m.y - c.y, d = Math.hypot(dx, dy);
    if (d > r || !shown(m)) continue;
    const off = Math.abs(wrap(angle(dx, dy) - from));
    if (off > arc && d > 1.2) continue;
    const s = d + off * 3; if (s < bs) { bs = s; best = m; }
  }
  return best;
}
/** The tile the hero is facing. */
function ahead(d = .95) { const [fx, fy] = fwd(c.face); return [Math.round(c.x + fx * d), Math.round(c.y + fy * d)]; }
function use() {
  let npc = null, bd = 2.6;
  for (const n of G.npcs) { const d = Math.hypot(n.x - c.x, n.y - c.y); if (d < bd) { bd = d; npc = n; } }
  if (npc) { c.face = angle(npc.x - c.x, npc.y - c.y); run('auto', { kind: 'npc', npc }); return; }
  if (canFish(...ahead())) { run('fish', ...ahead()); return; }
  const m = c.lock || nearest(6, .5), [x, y] = m ? [m.x, m.y] : ahead();
  if (document.pointerLockElement) document.exitPointerLock();
  popup.openPop(x, y, innerWidth / 2, innerHeight / 2);
}

function wish() {
  let x = (held.has('r') ? 1 : 0) - (held.has('l') ? 1 : 0) + stick.x + pad.x, y = (held.has('f') ? 1 : 0) - (held.has('b') ? 1 : 0) + stick.y + pad.y;
  const L = Math.hypot(x, y); if (L < .15) return null;
  const m = Math.min(1, L); x /= L; y /= L;
  const [fx, fy] = fwd(c.yaw);
  return { x: fx * y - fy * x, y: fy * y + fx * x, m };
}

function begin(what, w) {
  if (c.stam <= 0) return;
  if (what === 'roll') {
    c.tier = loadTier(G.P);
    const r = w ? ROLLS[c.tier] : ROLLS.back;
    const a = w ? angle(w.x, w.y) : wrap(c.face + Math.PI);
    if (w) c.face = a;
    c.act = { k: w ? 'roll' : 'back', t: 0, dur: rollMs(r), r, a };
    spend(STAMINA.roll);
    run('roll', r.iframes * FRAME, a, !w);
    emit('dodge', { heavy: c.tier === 'heavy' });
    return;
  }
  const m = target(w);
  if (!m && !w && !c.lock) c.face = c.yaw;
  const gap = !m && c.lock && !tagsOf(G.P.wep).includes('ranged') ? Math.hypot(c.lock.x - c.x, c.lock.y - c.y) - 1 : 0, dash = gap > 0 && gap < reach() + .6;
  if (dash) c.face = angle(c.lock.x - c.x, c.lock.y - c.y);       // just out of reach of the one you are on: the blow carries you there
  const [tx, ty] = ahead(), work = !m && workInfo(tx, ty);
  c.combo = now() - c.comboT < COMBO_MS ? (c.combo + 1) % movesOf(G.P.wep).chain.length : 0;
  const mv = moveFor(G.P.wep, c.combo);
  c.act = { k: 'swing', t: 0, dur: work ? 480 : mv.ms, at: work ? 230 : mv.hit * mv.ms, m, done: false, work: work ? [tx, ty] : null, style: work ? 'chop' : mv.style, code: c.combo, step: work ? 0 : dash ? Math.max(mv.step, Math.min(1.5, gap)) : mv.step, ch: 0, big: mv.big };
  const z = !m && !work && prey(reach(), w ? c.face : c.yaw);
  if (m || z) c.face = angle((m || z).x - c.x, (m || z).y - c.y);
  spend(movesOf(G.P.wep).stam);
  emit('swing', { heavy: mv.big, ms: mv.ms });
}
const reach = () => { const t = tagsOf(G.P.wep); return t.includes('ranged') ? 6 : t.includes('reach') ? 2.4 : 1.7; };
/** A blade that meets bare rock or a wall throws sparks. */
function rings(a) { const [x, y] = ahead(), t = terr(x, y), [fx, fy] = fwd(c.face); if (t.kind === 'solid' && t.key !== 'swall' && !G.P.wep?.fists && !tagsOf(G.P.wep).includes('ranged')) spells.clang(c.x + fx * .5, c.y + fy * .5, standY(pred.x, pred.y) + .8, -fx, -fy, a.big); }
/** Who a swing is meant for: the locked monster, else the best one in reach in front of the hero. */
function target(w) {
  if (c.lock && inRange(c.lock)) {
    if (!c.auto || !w) return c.lock;
    const at = m => Math.abs(wrap(angle(m.x - c.x, m.y - c.y) - angle(w.x, w.y))), q = at(c.lock) > 1 && G.mons.find(m => m !== c.lock && shown(m) && inRange(m) && at(m) < .6);
    if (q) { c.lock = q; chosenT = now(); }                      // you push towards somebody else: that is who you mean
    return c.lock;
  }
  let b = null, bd = 1e9;
  for (const q of G.mons) {
    if (!shown(q) || !inRange(q)) continue;
    const d = Math.hypot(q.x - c.x, q.y - c.y), off = Math.abs(wrap(angle(q.x - c.x, q.y - c.y) - (w ? angle(w.x, w.y) : c.yaw)));
    if (off > 1.5 && d > 1.6) continue;
    if (d + off < bd) { bd = d + off; b = q; }
  }
  return b;
}
/** The button is let go (or the charge is full): the blow becomes the weapon's charged move. */
function unleash(a) {
  const code = a.ch >= CHARGE.full ? 11 : a.ch >= CHARGE.half ? 10 : 0, w = wish();
  a.free = true;
  if (!code) return;
  const mv = moveFor(G.P.wep, code);
  Object.assign(a, { style: mv.style, dur: mv.ms, at: mv.hit * mv.ms, t: mv.hit * mv.ms * TOP, code, step: mv.step, big: true, m: target(w), full: code === 11 });
  if (!a.m && !c.lock) c.face = w ? angle(w.x, w.y) : c.yaw;
  spend(movesOf(G.P.wep).stam * (STAMINA.charge - 1)); c.combo = -1;
  emit('swing', { heavy: true, ms: mv.ms, full: a.full });
}
function spend(n) { c.stam -= n; tired = now() + STAMINA.pause; }

/** Move along one axis, stopping at the edge of blocked tiles and easing round their corners. */
function slide(ax, d) {
  if (!d) return;
  const o = ax === 'x' ? 'y' : 'x', sg = Math.sign(d), at = (a, b) => (ax === 'x' ? solid(a, b) : solid(b, a));
  let n = c[ax] + d;
  const edge = Math.round(n + sg * RAD);
  if (edge !== Math.round(c[ax])) {
    const mid = Math.round(c[o]), lo = Math.round(c[o] - RAD * .85), hi = Math.round(c[o] + RAD * .85);
    if (at(edge, mid) || at(edge, lo) || at(edge, hi)) {
      const lim = edge - sg * (.5 + RAD + .001);
      n = sg > 0 ? Math.max(Math.min(n, lim), c[ax]) : Math.min(Math.max(n, lim), c[ax]);
      if (!at(edge, mid)) c[o] += (mid - c[o] > 0 ? 1 : -1) * Math.abs(d) * .7;     // clipped a corner: round it
      c['v' + ax] *= .5;
    }
  }
  c[ax] = n;
}

// ---- climbing: the hero is on rock, or on the way onto, off or down from it ------------------------------------------
// c.cl = { z, at: pose for the figure, hits, ex, ey: steps still owed to the stick's direction, mv | fall | up }
/** The rock face the hero is pushing square against, or null. */
function faceOf(w) {
  const x = Math.round(c.x), y = Math.round(c.y), ax = Math.abs(w.x) > Math.abs(w.y) ? 'x' : 'y', sg = Math.sign(w[ax]), nx = ax === 'x' ? x + sg : x, ny = ax === 'y' ? y + sg : y;
  if (Math.abs(w[ax]) < GRAB.square || sg * (c[ax] - (ax === 'x' ? x : y)) < .5 - RAD - .04) return null;
  return climbable(nx, ny) && !monAt(nx, ny) && !npcAt(nx, ny) ? [nx, ny] : null;
}
const fighting = t => !!c.lock || !!c.act || G.mons.some(m => m.awake && Math.hypot(m.x - c.x, m.y - c.y) < GRAB.near && shown(m));
/** Push into the rock for a moment and you take hold: longer with an enemy about, never in the middle of a swing. */
function reachFor(w, dt, t) {
  const f = w && w.m > .5 && !c.act && (!c.lock || c.auto) && c.stam > GRAB.stam ? faceOf(w) : null;
  if (!f) { c.grab = 0; return; }
  c.grab += dt / (fighting(t) ? GRAB.fightMs : GRAB.ms);
  if (c.grab < 1) return;
  c.grab = 0; c.cl = { z: standY(pred.x, pred.y), at: null, hits: 0, ex: 0, ey: 0 };
  if (!go(...f, t)) c.cl = null;
}
/** Start for tile (x, y). Onto rock the game knows at once; off it only when the feet touch the ground. */
function go(x, y, t) {
  const cl = c.cl, onto = climbable(x, y);
  if (onto) { const ok = run('climb', x, y); if (!ok && !isRemote()) return false; pred = { x, y, t }; }
  cl.mv = climbMove(c.x, c.y, cl.z, x, y, standY, sideOf); cl.mv.told = onto; cl.at = climbAt(cl.mv);
  spend(DRAIN.tile);
  return true;
}
/** Which way next: the stick's direction in steps along x and y, turn and turn about. */
function nextTile(w) {
  const cl = c.cl, x = pred.x, y = pred.y, can = (a, b) => (a || b) && !monAt(x + a, y + b) && !npcAt(x + a, y + b) && (climbable(x + a, y + b) || !blocks(x + a, y + b));
  const sx = Math.abs(w.x) > .3 ? Math.sign(w.x) : 0, sy = Math.abs(w.y) > .3 ? Math.sign(w.y) : 0;
  const alongX = Math.abs(w.x + cl.ex) >= Math.abs(w.y + cl.ey), order = alongX ? [[sx, 0], [0, sy]] : [[0, sy], [sx, 0]], d = order.find(q => can(...q));
  if (!d) return null;
  cl.ex = sx && sy ? cl.ex + w.x - d[0] : 0; cl.ey = sx && sy ? cl.ey + w.y - d[1] : 0;
  return [x + d[0], y + d[1]];
}
function climbing(dt, t, w) {
  const cl = c.cl, P = G.P;
  c.vx = c.vy = c.moving = 0; c.sprinting = false; c.act = c.lock = null; c.grab = 0; buf = null; tired = t + STAMINA.pause;
  cl.jolt = Math.max(0, (cl.jolt || 0) - dt / 300);
  if (cl.fall) {
    const f = cl.fall, down = fallStep(f, dt, coverAt); c.x = f.x; c.y = f.y; cl.z = f.z; c.face = f.face; cl.at = { k: 'fall', ph: f.t / 260, wall: 0 };
    if (down) { cl.fall = null; cl.up = 480; pred = { x: f.bx, y: f.by, t }; emit('landed', {}); }
    return;
  }
  if (cl.up) { cl.up = Math.max(0, cl.up - dt); cl.at = { k: 'rest', ph: 0, wall: 0 }; if (!cl.up) c.cl = null; return; }
  // the game put the hero somewhere else (a potion, a host that disagrees), or the rock is gone from under them
  if ((P.x !== pred.x || P.y !== pred.y) && (!isRemote() || t - pred.t > HOST_WAIT)) { c.cl = null; c.fresh = true; return; }
  c.stam -= DRAIN.hold * dt / 1000;
  if (c.stam <= 0 && !(t - cl.slip < 1000)) { cl.slip = t; if (run('letgo', true)) return; }
  const m = cl.mv;
  if (m) {
    m.t += m.back ? -dt : dt; const p = cl.at = climbAt(m);
    c.x = p.x; c.y = p.y; cl.z = p.z; c.face = wrap(c.face + wrap(p.face - c.face) * (1 - Math.exp(-dt / 70)));
    if (!m.told && !m.back && m.t > m.dur * .9) { if (run('climb', m.bx, m.by) || isRemote()) { m.told = true; pred = { x: m.bx, y: m.by, t }; } else m.back = true; }   // somebody is standing there: back up
    if (m.back ? m.t > 0 : m.t < m.dur) return;
    cl.mv = null;
    if (!climbable(pred.x, pred.y)) { c.cl = null; return; }
  } else if (!climbable(pred.x, pred.y)) { c.cl = null; c.fresh = true; return; }
  const to = w && w.m > .3 && nextTile(w);
  if (!to || !go(...to, t)) { cl.at = { k: 'rest', ph: 0, wall: 0 }; if (w) c.face = wrap(c.face + wrap(angle(w.x, w.y) - c.face) * (1 - Math.exp(-dt / 160))); }
}

export function update(dt, t) {
  const P = G.P;
  if (t - soulsT > 3000) { soulsT = t; run('souls', true); seatOf(G.P).souls = true; }
  if (c.fresh) { c.x = P.x; c.y = P.y; c.vx = c.vy = 0; pred = { x: P.x, y: P.y, t: 0 }; c.fresh = false; }
  pollPad(t, dt);
  if (busy() && !(G.over && c.cl && c.cl.fall)) { c.vx = c.vy = 0; c.moving = 0; if (panelOpen() || titleVisible()) releaseAll(); return; }
  if (t < c.stop) return;                                       // hit-stop: everything holds its breath
  const s = dt / 1000;
  if (c.show && ((c.show.t += dt) > c.show.dur || c.act || c.cl || (c.show.k === 'camp' && c.moving > .5) || (c.show.k === 'open' && c.show.t > OPEN_MS && c.moving > .5))) c.show = null;

  if (c.fish) { c.fish.t += dt; if (c.fish.bite) c.fish.bite += dt; if (c.act || c.cl || wish()) { c.fish = null; run('stop'); } }

  // the game moved us (auto-walk, stairs, ice, a teleport) or the host disagrees
  if (!c.cl && (P.x !== pred.x || P.y !== pred.y)) {
    const far = Math.max(Math.abs(P.x - pred.x), Math.abs(P.y - pred.y));
    if (!isRemote() || t - pred.t > HOST_WAIT || far > 5) pred = { x: P.x, y: P.y, t };
  }
  if (!c.cl && climbable(pred.x, pred.y)) { c.cl = { z: standY(pred.x, pred.y), hits: 0, ex: 0, ey: 0 }; c.x = pred.x; c.y = pred.y; }   // loaded, or handed over, up on the rock
  const off = Math.hypot(pred.x - c.x, pred.y - c.y);
  if (c.cl) { /* climbing() keeps its own place */ }
  else if (off > 2.6) { c.x = pred.x; c.y = pred.y; }
  else if (Math.round(c.x) !== pred.x || Math.round(c.y) !== pred.y || (G.auto && G.auto.kind !== 'fish' && off > .06)) {
    const k = Math.min(1, Math.max(FOLLOW, off * 5) * s / (off || 1)), dx = (pred.x - c.x) * k, dy = (pred.y - c.y) * k;
    c.x += dx; c.y += dy; c.moving = FOLLOW; c.face += wrap(angle(dx, dy) - c.face) * (1 - Math.exp(-dt / 80)); c.vx = c.vy = 0;
    if (follows(t)) c.yaw = swing(c.yaw, angle(dx, dy), 420, dt);
    return;
  }

  // lock-on: the camera and the hero keep the target ahead
  if (c.lock && gone(c.lock, c.lock.boss ? TARGET.boss + 2 : LOCK_R + 2)) c.lock = null;
  autoLock(t, wish());
  if (c.lock) {
    if (eye.m !== c.lock) { eye.m = c.lock; eye.x = c.lock.x; eye.y = c.lock.y; }
    const e = 1 - Math.exp(-dt / 140); eye.x += (c.lock.x - eye.x) * e; eye.y += (c.lock.y - eye.y) * e;      // monsters step from tile to tile; the camera should not
    if (!c.auto || t - c.lookT > TARGET.free) {
      const d = Math.hypot(eye.x - c.x, eye.y - c.y), near = Math.max(0, Math.min(1, (4.5 - d) / 2.5));       // up close the two are seen from an angle, side by side
      const to = wrap(angle(eye.x - c.x, eye.y - c.y) + .55 * near * c.side - c.yaw), max = TARGET.rate * s;
      c.yaw = wrap(c.yaw + Math.max(-max, Math.min(max, to * (1 - Math.exp(-dt / 170)))));
      c.pitch += (-.26 - .06 * near - c.pitch) * (1 - Math.exp(-dt / 400));
    }
  } else eye.m = null;

  const turn = (held.has('tl') ? 1 : 0) - (held.has('tr') ? 1 : 0);
  if (turn && (!c.lock || c.auto)) { c.lookT = t; c.yaw = wrap(c.yaw + turn * FOLLOW_CAM.turn * sens() * s); c.back = 0; }
  if (t < c.back) { c.yaw = swing(c.yaw, c.face, FOLLOW_CAM.recentre, dt); c.pitch += (-.24 - c.pitch) * (1 - Math.exp(-dt / FOLLOW_CAM.recentre)); }
  const push = wish(), w = c.show && c.show.k === 'open' && c.show.t < OPEN_MS ? null : push;       // the feet wait for the chest; a roll or a blow does not
  if (w && !turn && follows(t)) c.yaw = steer(c.yaw, angle(w.x, w.y), w.m, dt);
  if (c.cl) { climbing(dt, t, w); return; }
  if (buf && !buf.seen) { buf.seen = true; buf.t = t; }          // counted from the first frame that sees it, or a stutter would swallow the press
  if (buf && t - buf.t > BUFFER_MS) buf = null;
  if (buf && (!c.act || c.act.k === 'cast' || c.act.k === 'work' || (c.act.k === 'swing' && ((c.act.done && c.act.t > c.act.dur * .7) || c.act.ch > 0) && buf.what === 'roll'))) { const b = buf.what; buf = null; begin(b, push); }

  let mx = 0, my = 0, lx = 0, ly = 0;
  c.sprinting = false;
  const a = c.act, ice = !!G.dg && terrKey(pred.x, pred.y) === 'ice';
  if (a) {
    const t0 = a.t; a.t += dt;
    if (a.k === 'swing' && !a.work && !a.free && !a.done && a.t >= a.at * TOP) {         // top of the wind-up: a held button keeps it there
      if (c.hold && a.ch < CHARGE.max) { const was = a.ch; a.t = a.at * TOP; a.ch += dt; if (was < 90 && a.ch >= 90) run('charge', c.face, a.code); if (was < CHARGE.full && a.ch >= CHARGE.full) emit('charged', {}); if (c.lock || !a.m) c.face = c.lock ? angle(c.lock.x - c.x, c.lock.y - c.y) : c.yaw; tired = now() + STAMINA.pause; }
      else unleash(a);
    }
    if (a.step && a.free && !a.r && a.t > a.at * TOP && t0 < a.at) { const d = a.step * Math.min(1, (a.t - t0) / (a.at * (1 - TOP))), [fx, fy] = fwd(c.face); lx = fx * d; ly = fy * d; }   // step into the blow
    if (a.r) { const d = rollDist(a.r, a.t) - rollDist(a.r, t0), [fx, fy] = fwd(a.a); mx = fx * d; my = fy * d; c.vx = ice ? fx * WALK : 0; c.vy = ice ? fy * WALK : 0; }      // out of a roll on ice you keep going
    else if (!a.done && a.t >= a.at) {
      a.done = true; c.comboT = t + (a.dur - a.t);
      if (!a.work && !(a.m && G.mons.includes(a.m) && inRange(a.m))) a.m = target(w);
      if (a.m) { c.face = angle(a.m.x - c.x, a.m.y - c.y); run('strike', a.m, c.face, a.code); }
      else if (a.work) run('auto', { kind: 'work', x: a.work[0], y: a.work[1] });
      else { run('strike', null, c.face, a.code); const z = prey(reach() + .2, c.face); if (z) { wound(z, a.big ? 3 : 1); c.stop = t + 55; } else rings(a); }          // nobody in reach but the wildlife, or a wall
    }
    if (a.t >= a.dur) c.act = null;
  }
  if (!a || !a.r) {
    const slow = a ? .3 : 1, wet = isDeep(pred.x, pred.y);
    c.sprinting = !!w && !a && !wet && (sprintKey || pad.sprint);
    const sp = w ? (wet ? SWIM : c.sprinting ? SPRINT : WALK) * w.m * slow : 0;
    const g = ice ? ICE : GRIP, k = 1 - Math.exp(-dt / (w ? g.push : g.stop));               // acceleration, and a short skid to a stop
    c.vx += ((w ? w.x * sp : 0) - c.vx) * k; c.vy += ((w ? w.y * sp : 0) - c.vy) * k;
    if (Math.hypot(c.vx, c.vy) < (ice && !w ? .15 : .02)) c.vx = c.vy = 0;
    mx = c.vx * s + lx; my = c.vy * s + ly;
    const fire = !w && !c.lock && P.camp && ((c.show && c.show.k === 'camp') || (G.auto && G.auto.kind === 'rest')) && Math.hypot(P.camp.x - c.x, P.camp.y - c.y) < 3;
    const to = fire ? angle(P.camp.x - c.x, P.camp.y - c.y) : c.lock && !c.sprinting ? angle(eye.x - c.x, eye.y - c.y) : w && !a ? angle(w.x, w.y) : c.face;
    c.face = wrap(c.face + wrap(to - c.face) * (1 - Math.exp(-dt / 70)));
  }
  if (t > tired) c.stam = Math.min(STAMINA.max, c.stam + STAMINA.regen * s);
  c.stam = Math.max(-15, c.stam);                               // the last swing may overdraw, and costs you the wait

  const ox = c.x, oy = c.y;
  slide('x', mx); slide('y', my);
  c.moving = ice && !w ? 0 : Math.hypot(c.x - ox, c.y - oy) / (s || 1);      // gliding: the legs stand still
  const tx = Math.round(c.x), ty = Math.round(c.y);
  if (tx !== pred.x || ty !== pred.y) {
    const ok = run('walk', tx, ty, c.face);
    if (isRemote()) pred = { x: tx, y: ty, t };
    else if (ok) pred = { x: P.x, y: P.y, t };
    else { c.x = ox; c.y = oy; }
  }
  reachFor(w, dt, t);
}

// ---- gamepad: the soulslike layout (hold B to sprint, tap it to roll) --------------------------------------------------
const DEAD = .18, axis = v => (Math.abs(v) < DEAD ? 0 : (v - Math.sign(v) * DEAD) / (1 - DEAD));
function pollPad(t, dt) {
  const g = navigator.getGamepads && [...navigator.getGamepads()].find(p => p && p.connected && p.mapping === 'standard');
  if (!g) { pad.x = pad.y = 0; pad.sprint = false; return; }
  const x = axis(g.axes[0]), y = -axis(g.axes[1]);
  if ((x || y) && !pad.x && !pad.y) { wake(); if (G.auto) run('stop'); }
  pad.x = x; pad.y = y;
  if (!busy()) look(axis(g.axes[2]) * dt, axis(g.axes[3]) * dt * .8, .0036);
  const b = g.buttons.map(q => q.pressed), hit = i => b[i] && !pad.was[i];
  if (hit(1)) pad.bT = t;
  pad.sprint = b[1] && t - pad.bT > 220;
  if (!b[1] && pad.was[1] && t - pad.bT <= 220) press('roll');
  if (hit(5) || hit(7)) { c.hold = true; press('attack'); }
  if ((pad.was[5] || pad.was[7]) && !b[5] && !b[7]) c.hold = false;
  if (hit(11)) press('lock');
  if (hit(0)) press('use');
  if (hit(2)) press('heal');
  if (hit(10)) press('shoulder');
  if (hit(9)) { if (panelOpen()) panels.closePanels(); else if (!titleVisible()) panels.openMenu(); }
  pad.was = b;
}
/** What the use key would act on, for the prompt. */
export function prompt() {
  for (const n of G.npcs) if (Math.hypot(n.x - c.x, n.y - c.y) < 2.6) return 'Talk to ' + (n.name || 'them');
  if (c.cl) return c.cl.fall || c.cl.up ? '' : `Climbing · hits ${c.cl.hits}/${CLIMB.hits} · Roll lets go`;
  if (c.fish) return c.fish.bite ? 'Reel in!' : 'Fishing · wait for the float to dip';
  const [x, y] = ahead(), d = terr(x, y);
  if (canFish(x, y)) return 'Fish';
  if (d.dd || d.key === 'pdoor' || d.key === 'up' || d.key === 'down') return d.name;
  if (climbable(x, y) && (!c.lock || c.auto)) return 'Keep pushing to climb';
  return '';
}
