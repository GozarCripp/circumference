// game/monsters.js — monster creation, spawning, visibility and the monster phase. Named rares, the root / mez /
// stun counters, bleed + burn ticks, feign death and per-chunk scroll and NPC spawns all live here.
//
// Monster: { id, b, t, ch, name, ai, lvl, x, y, hp, max, atk, xp, col, awake, seen,
//            bleed?, burn?, stun?, root?, mez?, rare?: 'rare-…', boss?: true }
//   id = bestiary id ('jungle-07', 'shark-2', 'rare-swamp-1'); sprite id = 'enemy/' + (rare || id).
//   x,y are UNWRAPPED like the hero's; G.items / G.spawned use wrapped keys.
//
// No top-level side effects: nothing here touches the DOM or reads G at import time.
import { G, say } from '../core/state.js';
import { emit } from '../core/bus.js';
import { spawnCount, crowded, eliteOdds } from './formers.js';
import { WS } from '../core/config.js';
import { R, pick, mod, WK } from '../core/util.js';
import * as beasts from '../data/bestiary.js';
import { BEAST, SHARKS, RARES, enemyById } from '../data/bestiary.js';
import { biome, tdist, dist0, free, mfree, isVis, isDeep, los as sight, climbable, blocks } from '../world/world.js';
import { hurt, damageMon, theName } from './combat.js';
import { gearItem, genGear, potionItem, goldItem, scrollItem } from './loot.js';
import { spawnNPCs } from './quests.js';
import { outside } from '../world/dungeon.js';
import { randomSpell } from './spells.js';
import { SOULS, moveOf, blowDamage } from './souls.js';
import { seatOf, layerOf, heroesOn, withPlayer } from './players.js';
import { tierShift, bossAllowed } from './director.js';

const CHUNK = 16;
const CREST_ODDS = 3;       // 1 in 3 spawn chunks with rock in them has something living on it
/** Rock is no cover for, or from, someone standing on it. */
const los = (x0, y0, x1, y1) => sight(x0, y0, x1, y1, climbable(x0, y0) || climbable(x1, y1));
const AI_RANGE = 24;        // monsters farther than this (Chebyshev) do nothing this turn
const KEEP_RANGE = 80;      // monsters farther than this are forgotten by spawnAround
const RARE_ODDS = 12;       // 1-in-12 when the rare's base tier is rolled
const ELITE_HP = 1.7, ELITE_ATK = 1.25, ELITE_XP = 2.5;   // elites: an ordinary species, powered up and glowing
const RARE_HP = 1.8, RARE_ATK = 1.3, RARE_XP = 3;

// ---- named rare bookkeeping -------------------------------------------------------------------------------
/** rare id -> the live Monster object. Cleared by resetRares(); self-heals by scanning G.mons. */
const rareLive = new Map();
const warned = new Set();   // AI errors are logged once per message

/** Forget which named rares are alive (turn.newGame may call this; it also self-heals without it). */
export function resetRares() { rareLive.clear(); warned.clear(); }

function inPlay(m) {
  if (!m || !(m.hp > 0)) return false;
  if (G.mons && G.mons.includes(m)) return true;
  const ow = G.world || (G.P && G.P.ow);         // the shared overworld (stashed while this hero is in a pyramid)
  return !!(ow && ow.mons && ow.mons.includes(m));
}
function rareAlive(id) {
  const m = rareLive.get(id);
  if (m && inPlay(m)) return true;
  if (m) rareLive.delete(id);
  if (G.mons && G.mons.some(x => x.rare === id && x.hp > 0)) return true;      // e.g. restored from a save
  const ow = G.world || (G.P && G.P.ow);
  return !!(ow && ow.mons && ow.mons.some(x => x.rare === id && x.hp > 0));
}

/** Ordinary monsters within 70 tiles of home have 30% less health; by 100 tiles they are back to full. */
const soft = d => .7 + .3 * Math.max(0, Math.min(1, (d - 70) / 30));

// ---- creation -----------------------------------------------------------------------------------------------
/** Create a monster for position (x,y) at distance d from home; ft forces the tier (24 = boss). Classic formulas. */
export function mkMon(x, y, d, ft) {
  d = Number.isFinite(d) ? d : 0;
  let b = biome(x, y);
  if (!(b >= 0 && b < BEAST.length)) b = 0;
  let t = R(Math.min(23, 2 + Math.floor(d / 12)) + 1);
  t = Math.max(0, Math.min(23, t + tierShift()));   // soft adaptive difficulty (game/director.js)
  if (d > 150 && R(39) === 0 && bossAllowed()) t = 24;   // 1 in 30, thinned by formers.SPAWN: more monsters, not more bosses
  const forced = ft != null;
  if (forced) t = ft;
  t = Math.max(0, Math.min(24, t | 0));
  const L = BEAST[b];
  let rec = L[t === 24 ? L.length - 1 : Math.floor(t * (L.length - 1) / 24)];   // a short roster is spread over all the tiers
  let rare = null;
  if (!forced) {
    const cand = RARES.find(r => r.b === b && r.base === t);
    if (cand && R(RARE_ODDS) === 0 && !rareAlive(cand.id)) { rare = cand; rec = enemyById(cand.id) || rec; }
  }
  const boss = rec.ai === 'boss';
  const lvl = t * .5 + b * 1.2 + d / 35;
  let hp = Math.round((5 + lvl * 2.5) * (boss ? 4 : soft(d)) * (rec.hp || 1));
  let atk = Math.round((1 + lvl * .6) * (boss ? 1.5 : 1) * (rec.atk || 1));
  let xp = Math.round((2 + lvl * 2) * (boss ? 5 : 1));
  if (rare) { hp = Math.round(hp * RARE_HP); atk = Math.round(atk * RARE_ATK); xp = Math.round(xp * RARE_XP); }
  const elite = !forced && !rare && !boss && Math.random() < eliteOdds(d);
  if (elite) { hp = Math.round(hp * ELITE_HP); atk = Math.round(atk * ELITE_ATK); xp = Math.round(xp * ELITE_XP); }
  const m = {
    id: rec.id, b, t, ch: rec.ch, name: rec.name, ai: rec.ai, lvl, x, y, hp, max: hp, atk, xp,
    col: boss ? '#ff4' : `hsl(${(t * 47 + b * 90) % 360},95%,74%)`, awake: false, seen: false,
  };
  if (boss) m.boss = true;
  if (elite) m.elite = 1;
  if (rare) { m.rare = rare.id; rareLive.set(rare.id, m); }
  return m;
}

// ---- spawning -------------------------------------------------------------------------------------------------
/** Populate the 5x5 block of 16-tile spawn chunks around the hero (monsters, potions, gold, gear, scrolls, NPCs)
 *  and forget monsters more than 80 tiles away. Overworld only. */
export function spawnAround() {
  if (G.dg) return;
  const P = G.P, pcx = Math.floor(P.x / CHUNK), pcy = Math.floor(P.y / CHUNK), cw = WS / CHUNK;
  for (let cy = pcy - 2; cy <= pcy + 2; cy++) for (let cx = pcx - 2; cx <= pcx + 2; cx++) {
    const k = mod(cx, cw) + ',' + mod(cy, cw);
    if (G.spawned.has(k)) continue;
    G.spawned.add(k);
    const d = tdist(cx * CHUNK + 8, cy * CHUNK + 8);
    const spot = () => {
      for (let i = 0; i < 12; i++) {
        const x = cx * CHUNK + R(CHUNK), y = cy * CHUNK + R(CHUNK);
        if (free(x, y) && !isDeep(x, y) && !G.items.has(WK(x, y))) return { x, y };
      }
      return null;
    };
    try {
      if (cx || cy) {
        const n = spawnCount((R(3) === 0 ? 1 : 0) + (d > 60 && R(2) === 0 ? 1 : 0) + (d > 200 ? 1 : 0));   // MULTIPLAYER: 1.3x..3.9x
        for (let i = 0; i < n; i++) {
          const s = spot();
          if (s && !crowded(s.x, s.y, G.mons, (x, y) => !blocks(x, y) && !isDeep(x, y), 16)) G.mons.push(mkMon(s.x, s.y, d));
        }
      }
      if (d > 32 && R(CREST_ODDS) === 0) spawnCrest(cx, cy, d);
      const put = (item) => { const s = spot(); if (s) G.items.set(WK(s.x, s.y), item); };
      if (R(3) === 0) put(potionItem());
      if (R(2) === 0) put(goldItem());
      if (R(8) === 0) { const g = genGear(Math.floor(d / 30), 0); if (g) put(gearItem(g)); }
      if (R(14) === 0) put(scrollItem(randomSpell()));
    } catch (e) { warnOnce('spawn', e); }
    try { spawnNPCs(cx, cy); } catch (e) { warnOnce('npcs', e); }
    emit('chunk', { cx, cy });                         // v0.3: world-life and other spawners hook here (bus catches listener errors)
  }
  // forget the far-away (in place, other modules may hold the array). MULTIPLAYER: far from EVERY hero outside.
  const outside = G.players ? [...G.players.values()].filter(h => h.seat && !h.seat.dg && !h.seat.over && h !== P) : [];
  outside.push(P);
  const near = m => m.former || outside.some(h => Math.abs(m.x - h.x) < KEEP_RANGE && Math.abs(m.y - h.y) < KEEP_RANGE);
  for (let i = G.mons.length - 1; i >= 0; i--) if (!near(G.mons[i])) G.mons.splice(i, 1);
}

/** Somebody on the rock of spawn chunk (cx, cy), if there is any to stand on. */
function spawnCrest(cx, cy, d) {
  for (let i = 0; i < 12; i++) {
    const x = cx * CHUNK + R(CHUNK), y = cy * CHUNK + R(CHUNK), rec = pick(beasts.CREST || []);
    if (!rec || !climbable(x, y) || !mfree(rec, x, y)) continue;
    const { id, name, ai, ch, crest, fly } = rec;
    G.mons.push(Object.assign(mkMon(x, y, d, R(Math.min(23, 2 + Math.floor(d / 12)) + 1)), { id, name, ai, ch }, crest ? { crest } : { fly }));
    return;
  }
}

/** Deep-water check from endTurn: 13% chance per turn to surface a shark 4+ tiles away (classic). */
export function maybeSpawnShark() {
  const P = G.P;
  if (G.dg || !isDeep(P.x, P.y)) return false;
  if (R(100) >= 13) return false;
  if (G.mons.some(m => m.ai === 'swim' && Math.abs(m.x - P.x) < 14 && Math.abs(m.y - P.y) < 14)) return false;
  for (let i = 0; i < 25; i++) {
    const x = P.x + R(15) - 7, y = P.y + R(15) - 7;
    if (Math.hypot(x - P.x, y - P.y) >= 4 && isDeep(x, y) && free(x, y)) {
      const rec = pick(SHARKS), d = dist0(), lvl = 2 + d / 30, hp = Math.round((8 + lvl * 3) * soft(d));
      G.mons.push({
        id: rec.id, lvl, x, y, b: -1, t: rec.t, ch: 'Λ', name: rec.name, ai: 'swim', hp, max: hp,
        atk: Math.round(2 + lvl * .7), xp: Math.round(4 + lvl * 2), col: '#9bd', awake: true, seen: true,
      });
      say('A fin breaks the surface nearby. Of course it does.');
      return true;
    }
  }
  return false;
}

// ---- visibility ---------------------------------------------------------------------------------------------------
/** Is m in the hero's sight and targetable? (visible tile; in 2.5D unrevealed 'sneak' monsters only within 2 tiles, in 3D nobody is invisible) */
export function shown(m) {
  return isVis(m.x, m.y) && !(m.ai === 'sneak' && !m.seen && !seatOf(G.P).souls && Math.hypot(m.x - G.P.x, m.y - G.P.y) > 2);
}
/** Is m adjacent to the hero (8-way)? */
export const adj = m => Math.abs(m.x - G.P.x) <= 1 && Math.abs(m.y - G.P.y) <= 1;

// ---- the monster phase ----------------------------------------------------------------------------------------------
function warnOnce(tag, e) {
  const key = tag + ':' + (e && e.message);
  if (warned.has(key)) return;
  warned.add(key);
  console.error('[monsters]', tag, e);
}

function register(m) {
  if (m.elite === 1) { m.elite = 2; say(`${theName(m, 1)} is glowing. It has been working on itself.`, 'bad'); }   // 2 = announced
  if (m.dboss || m.former || G.dex.has(m.name)) return;            // v0.3: named dungeon bosses are not bestiary species
  G.dex.add(m.name);
  say(`New bestiary entry: ${m.name}.`);
  emit('dex', { name: m.name, count: G.dex.size });
}

export { AI_RANGE };

/** MULTIPLAYER: one monster takes its turn against the hero currently in context (game/turn.js picks the nearest). */
export function monAct(m) {
  if (G.over || !G.mons.includes(m)) return;
  try { think(m); } catch (e) { warnOnce('ai', e); }
}

function think(m) {
  const P = G.P, see = isVis(m.x, m.y);
  // damage over time (classic numbers); combat.damageMon logs nothing when silent, so say the line here
  if (m.bleed > 0) {
    m.bleed--;
    const d = dot(m, 1 + R(2) + Math.floor(m.max * .05));
    if (see) say(`${theName(m,1)} bleeds. -${d}`);
    if (damageMon(m, d, { kind: 'bleed', silent: true }) || !G.mons.includes(m)) return;
  }
  if (m.burn > 0) {
    m.burn--;
    const d = dot(m, 2 + R(3));
    if (see) say(`${theName(m,1)} burns. -${d}`);
    if (damageMon(m, d, { kind: 'burn', silent: true }) || !G.mons.includes(m)) return;
  }
  // timed statuses count down even while the monster is otherwise idle
  const rooted = m.root > 0;
  if (m.root > 0) m.root--;
  const mezzed = m.mez === true || m.mez > 0;
  if (typeof m.mez === 'number' && m.mez > 0) m.mez--;

  // feign death: awake monsters fall asleep and stay asleep (bosses shrug it off half the time)
  if (P.buffs && P.buffs.feign > 0 && !(m.boss && Math.random() < .5)) { m.awake = false; m.wu = 0; return; }

  if (see) m.awake = true;
  if (!m.awake || (m.ai === 'slow' && G.turn % 2 && !(m.wu > 0 || m.rc > 0))) return;
  if (mezzed) { m.wu = 0; return; }
  if (m.stun > 0) {                             // a stun spoils a wind-up, but a boss swings on through a passing daze
    const shrug = m.boss && m.wu > 0 && m.stun < 2;
    m.stun--;
    if (!shrug) { m.wu = 0; return; }
  }
  if (see && shown(m)) register(m);

  const dist = Math.hypot(m.x - P.x, m.y - P.y);
  const zap = m.ai === 'zap' && see && !adj(m) && dist <= 6 && R(3) === 0 && los(m.x, m.y, P.x, P.y);
  if (seatOf(P).souls) { if (duel(m, zap, rooted)) return; }
  else {
    m.wu = m.rc = 0;                            // left over from a 3D hero in the same room
    if (zap) { hurt(m, 1 + R(m.atk), `${theName(m,1)} attacks from afar.`, 'range'); return; }
    if (adj(m)) {
      if (m.ai === 'flit' && R(2)) { emit('miss', { x: P.x, y: P.y, why: 'flit' }); return; }
      if (m.ai === 'swim' && !isDeep(P.x, P.y)) return;
      hitHero(m, 1 + R(m.atk));
      return;
    }
  }
  if (m.ai === 'root' || rooted) return;
  if (m.ai === 'flit' && R(2)) { stepBy(m, R(3) - 1, R(3) - 1); return; }
  const way = wayTo(m);
  if (way) { if (way[0] !== m.x || way[1] !== m.y) [m.x, m.y] = way; return; }
  stepBy(m, Math.sign(P.x - m.x), Math.sign(P.y - m.y));
}

// ---- the flow field: one map of steps to the hero, shared by everybody hunting them. Standing monsters are in the way like
// walls are, so whoever is behind them is led round to a side that is still open instead of joining a queue --------------
const FLOW = 14, FW = 2 * FLOW + 1, RINGED = 5;                    // tiles it reaches; how many may stand round a 3D hero, so there is always a way out
const flows = new Map(), queue = new Int16Array(FW * FW);
const kindOf = m => (m.ai === 'swim' ? 1 : 0) + (m.crest ? 2 : 0) + (m.fly ? 4 : 0) + (m.b === 5 ? 8 : 0);   // what mfree goes by
function flowFor(m) {
  const { x, y } = G.P, kind = kindOf(m), key = layerOf(G.P) + '|' + x + ',' + y + '|' + kind;
  if (flows.turn !== G.turn || flows.of !== G.mons) { flows.clear(); flows.turn = G.turn; flows.of = G.mons; }
  let f = flows.get(key); if (f) return f;
  flows.set(key, f = new Int16Array(FW * FW).fill(-1)); f[queue[0] = FLOW * FW + FLOW] = 0;
  for (let i = 0, n = 1; i < n; i++) {
    const at = queue[i], ax = at % FW, ay = (at / FW) | 0;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const cx = ax + a, cy = ay + b, o = cy * FW + cx;
      if (cx < 0 || cy < 0 || cx >= FW || cy >= FW || f[o] >= 0) continue;
      f[o] = f[at] + 1; if (mfree(m, x + cx - FLOW, y + cy - FLOW)) queue[n++] = o;
    }
  }
  return f;
}
/** The next square on m's way to the hero (its own: wait here), or null if the field shows none and it should just head straight for them. */
function wayTo(m) {
  const P = G.P, d = cheb(m, P); if (d < 2 || d > FLOW) return null;
  const hall = G.dg && !m.leash && G.mons.find(o => o.leash && !outside(o, P.x, P.y)); if (hall && outside(hall, m.x, m.y)) return null;     // nobody is led into a boss's fight
  const f = flowFor(m), at = (x, y) => (Math.abs(x - P.x) > FLOW || Math.abs(y - P.y) > FLOW ? -1 : f[(y - P.y + FLOW) * FW + x - P.x + FLOW]), here = at(m.x, m.y);
  if (here < 0 || here > d + FLOW) return null;
  if (d === 2 && seatOf(P).souls && G.mons.filter(o => cheb(o, P) <= 1).length >= RINGED) return [m.x, m.y];
  let best = null, far = Infinity;
  for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
    const x = m.x + a, y = m.y + b, n = at(x, y); if (n < 0 || n >= here) continue;
    const out = m.leash ? outside(m, x, y) : 0, away = n * 99 + Math.hypot(x - P.x, y - P.y);
    if (away < far && !(out && out >= outside(m, m.x, m.y)) && mfree(m, x, y)) { best = [x, y]; far = away; }
  }
  return best;
}

/** Bleeding, burning and poison are measured against ordinary monsters: a 3D boss, who has to last, feels them less. */
export const dot = (m, d) => (m.boss && seatOf(G.P).souls ? Math.max(1, Math.round(Math.min(d, 6) * SOULS.vsBoss)) : d);

/** The square one step from (x, y), sliding along whatever is in the way, or null. */
function stepFrom(m, x, y, dx, dy) {
  for (const [a, b] of [[dx, dy], [dx, 0], [0, dy]]) {
    const out = m.leash ? outside(m, x + a, y + b) : 0;                     // a boss keeps to its hall (world/dungeon.js)
    if ((a || b) && !(out && out >= outside(m, x, y)) && mfree(m, x + a, y + b)) return [x + a, y + b];
  }
  return null;
}
function stepBy(m, dx, dy) { const s = stepFrom(m, m.x, m.y, dx, dy); if (s) [m.x, m.y] = s; return !!s; }
/** Where m comes down if its blow lands now on a hero at (hx, hy): it leaps the last of its reach. The 3D view draws the leap from this too. */
export function leapTo(m, hx, hy, rooted = m.root > 0) {
  let at = [m.x, m.y];
  for (let i = 1, n = m.ai === 'root' || rooted ? 0 : moveOf(m).reach; i < n && Math.max(Math.abs(at[0] - hx), Math.abs(at[1] - hy)) > 1; i++) at = stepFrom(m, at[0], at[1], Math.sign(hx - at[0]), Math.sign(hy - at[1])) || at;
  return at;
}

/** A blow of d (before armour) lands on the hero in context, with whatever this monster carries on its claws. */
function hitHero(m, d) {
  const P = G.P;
  if (m.ai === 'sneak' && !m.seen) {
    m.seen = true;
    hurt(m, d * 2, `${theName(m,1)} strikes from the shadows.`, 'melee');
  } else hurt(m, d, `${theName(m,1)} hits you.`, 'melee');
  if (G.over || !G.mons.includes(m)) return;
  if (m.ai === 'poison' && R(2) === 0) {
    P.poison = 3;
    say('You have been poisoned. Your body files a formal complaint.');
    emit('status', { mon: null, kind: 'poison' });
  }
  if (m.ai === 'burn' && R(3) === 0) hurt(m, 1 + R(2), 'You are on fire, briefly and personally.', 'burn');
}

// ---- against a 3D hero: wind up, strike, stand open (the moves are in game/souls.js) ----------------------------------
// m.wu: ticks until the blow lands; m.rc: ticks of rest after it; m.pi: place in its pattern; m.far: the blow is a shot.
const inWater = m => m.ai !== 'swim' || isDeep(G.P.x, G.P.y);
const cheb = (m, P) => Math.max(Math.abs(m.x - P.x), Math.abs(m.y - P.y));

/** Monster m's turn in a fight. Returns true if that used it up (false: it may move). */
function duel(m, zap, rooted) {
  const P = G.P;
  if (m.wu > 0 || m.rc > 0) {
    if (m.wt === G.turn) return true;           // against a slowed hero monsters act twice; the blow still lands on time
    m.wt = G.turn;
    if (!(m.wu > 0)) m.rc--; else if (!--m.wu) land(m, rooted);
    return true;
  }
  m.far = zap ? 1 : 0;
  const mv = moveOf(m), near = adj(m), d = cheb(m, P);
  if (!zap && !(near ? inWater(m) : d <= mv.reach && m.ai !== 'root' && !rooted && los(m.x, m.y, P.x, P.y))) return near;
  if (!m.boss && G.mons.filter(o => o !== m && o.wu > 0 && cheb(o, P) <= 8).length >= SOULS.gang) return near;   // they take turns
  // a Former only acts every other tick, so its count is halved
  m.wu = m.former ? Math.ceil(mv.wind / 2) : mv.wind; m.wt = G.turn;
  const e = { mon: m, ticks: m.former ? m.wu * 2 : m.wu, big: mv.wind >= SOULS.big };
  for (const h of heroesOn(layerOf(P), m.x, m.y, 14)) withPlayer(h, () => emit('windup', e));   // everyone near sees it coming
  return true;
}

/** The blow lands: it leaps the last of its reach, then hits whoever is there and not rolling. */
function land(m, rooted) {
  const P = G.P, mv = moveOf(m);
  m.rc = mv.rest;
  if (m.far) {
    m.far = 0;
    if (cheb(m, P) <= mv.reach && los(m.x, m.y, P.x, P.y)) hurt(m, blowDamage(m, mv.power), `${theName(m,1)} attacks from afar.`, 'range');
    else emit('whiff', { mon: m });
    return;
  }
  [m.x, m.y] = leapTo(m, P.x, P.y, rooted);
  m.pi = (m.pi | 0) + 1;
  const hit = mv.all ? heroesOn(layerOf(P), m.x, m.y, 1).filter(h => h !== P && seatOf(h).souls) : [];
  if (adj(m) && inWater(m)) hit.unshift(P); else emit('whiff', { mon: m });
  for (const h of hit) withPlayer(h, () => { if (!G.over && G.mons.includes(m)) hitHero(m, blowDamage(m, mv.power)); });
}
