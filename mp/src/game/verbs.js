// game/verbs.js — every action a player can take, by name. UI and input call run('drink', pot) instead of reaching
// into the game modules directly, so that in a MULTIPLAYER room a client's action can be shipped to the host and run
// there against that client's hero (net/net.js installs the remote sender; arguments are encoded by net/codec.js).
// Solo and host: run() executes at once, in the current (local) hero's context, and returns the verb's result.
import { G, say } from '../core/state.js';
import { emit } from '../core/bus.js';
import { WK } from '../core/util.js';
import * as turn from './turn.js';
import { attack, inRange } from './combat.js';
import { castSpell, forgetSpell } from './spells.js';
import { drink, throwPoison } from './potions.js';
import { pickup, equip, dropGear } from './loot.js';
import * as quests from './quests.js';
import * as life from './life.js';
import { climb, fall, handsFull } from './climb.js';
import { cast, reel } from './fish.js';
import { isLocal, seatOf } from './players.js';

let remote = null;   // (name, args) => void, set by the net layer on a client

export const VERBS = {
  act: (dx, dy) => turn.act(dx, dy),
  walk: (x, y, a) => turn.walk(x, y, a),
  strike: (m, a, code) => turn.strike(m, a, code),
  charge: (a, code) => turn.charge(a, code),
  roll: (dur, a, back) => turn.roll(dur, a, !!back),
  /** 3D: one tile onto, over or off climbable rock. */
  climb: (x, y) => climb(x, y),
  /** Off the rock: on purpose, or (slip) because the arms gave out. */
  letgo: slip => fall(!!slip),
  /** This hero is played in 3D (free movement, telegraphed blows) or not. */
  souls: on => { seatOf(G.P).souls = !!on; },
  held: dir => turn.setHeld(dir),
  auto: a => { if (a && a.kind !== 'fish') turn.startAuto(a); },            // a line is cast below, where the host sets when it bites
  fish: (x, y) => cast(x, y),
  reel: () => reel(),
  stop: () => turn.stopAuto(),
  camp: () => turn.makeCamp(),
  wait: () => turn.endTurn(true),
  /** Attack in reach, otherwise charge. */
  attack: m => {
    if (!m || !G.mons.includes(m) || seatOf(G.P).souls) return false;     // 3D fights with timed swings: strike
    if (inRange(m)) { attack(m); turn.endTurn(); return true; }
    turn.startAuto({ kind: 'go', mon: m, hunt: true });
    return false;
  },
  cast: (id, target) => { if (handsFull()) return false; const ok = castSpell(id, target); if (ok) turn.endTurn(); return ok; },
  forget: id => forgetSpell(id),
  drink: pot => {
    const t = seatOf(G.P);                                        // 3D: a swallow takes a second of the world's time, which stands still while a panel is open
    if (t.souls && Math.abs(G.turn - (t.sipT ?? -9)) < 4) { say('One bottle at a time. You are still swallowing.'); return false; }
    const ok = drink(pot); if (ok) { t.sipT = G.turn; if (!G.over) turn.endTurn(); } return ok;
  },
  throw: m => { const ok = !!m && !handsFull() && throwPoison(m); if (ok) turn.endTurn(); return ok; },
  /** Pick up what is underfoot; a turn is spent only if something actually moved. */
  pickup: () => {
    const k = WK(G.P.x, G.P.y), before = G.items.get(k);
    pickup();
    const took = G.items.get(k) !== before || !G.items.has(k);
    if (took) turn.endTurn();
    return took;
  },
  equip: i => equip(i),
  drop: i => dropGear(i),
  /** NPC dialog choice. A remote hero gets the next page back as a 'dialog' event. */
  choose: (npc, id) => {
    if (!npc || !G.npcs.includes(npc)) return null;
    const next = npc.amb ? life.choose(npc, id) : quests.choose(npc, id);
    if (!isLocal(G.P)) emit('dialog', { npc, model: next || null });
    return next;
  },
};

/** Run verb `name`. On a client it goes to the host and returns undefined. */
export function run(name, ...args) {
  if (remote) { remote(name, args); return undefined; }
  const f = VERBS[name];
  return f ? f(...args) : undefined;
}

/** True when actions go to a host (this device is a client). */
export const isRemote = () => !!remote;
export function setRemote(fn) { remote = fn || null; }
