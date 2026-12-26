// game/fish.js — fishing: cast beside water, wait for the bite, reel in on time. It rides on the auto-action (G.auto = { kind: 'fish', x, y, t }), so whatever
// stops a walk stops it too. t counts the ticks to the bite down to 0, and on below while the fish is on the hook. Emits 'fish' { k: 'cast' | 'bite' | 'land' | 'lost', x, y, got }.
import { G, say } from '../core/state.js';
import { emit } from '../core/bus.js';
import { R, pick, WK } from '../core/util.js';
import { FISHING } from '../data/flavor.js';
import { climbable, isVis, monAt, npcAt, terr } from '../world/world.js';
import { gainXP } from './combat.js';
import { genGear, gearItem, pickup, place, potionItem } from './loot.js';
import { shown } from './monsters.js';
import { startAuto, stopAuto } from './turn.js';

/** wait: ticks to the bite, from..to; bite: ticks it stays on; near: sleeping monsters this close count too; odd, coins, junk: percent of catches. */
export const FISH = { wait: [10, 28], bite: 5, near: 6, odd: 3, coins: 10, junk: 17 };

const far = m => Math.max(Math.abs(m.x - G.P.x), Math.abs(m.y - G.P.y));
const danger = () => G.mons.some(m => shown(m) && (far(m) <= FISH.near || (m.awake && isVis(m.x, m.y))));
/** May the hero in context fish the tile (x, y)? Dry feet, cold water next to them with nothing in it, and nobody about. */
export function canFish(x, y) {
  const P = G.P;
  if (G.over || !Number.isInteger(x) || !Number.isInteger(y) || far({ x, y }) !== 1) return false;      // guests send these numbers
  const d = terr(x, y);
  return d.kind === 'liquid' && !d.hot && terr(P.x, P.y).kind !== 'liquid' && !climbable(P.x, P.y) && !(P.buffs && P.buffs.feign > 0) && !monAt(x, y) && !npcAt(x, y) && !G.items.has(WK(x, y)) && !danger();
}
export function cast(x, y) {
  if (!canFish(x, y)) { if (danger()) say(FISHING.danger); return false; }
  emit('fish', { k: 'cast', x, y });
  startAuto({ kind: 'fish', x, y, t: FISH.wait[0] + R(FISH.wait[1] - FISH.wait[0] + 1) });
  return true;
}
/** One tick of waiting (turn.js). False: it is over. */
export function fishTick(a) {
  if (a.hurt) return false;
  if (danger()) { say(FISHING.danger); return false; }
  if (--a.t === 0) emit('fish', { k: 'bite', x: a.x, y: a.y });
  if (a.t > -FISH.bite) return true;
  say(pick(FISHING.late)); emit('fish', { k: 'lost', x: a.x, y: a.y });
  return false;
}
export function reel() {
  const a = G.auto;
  if (!a || a.kind !== 'fish') return false;
  stopAuto();
  if (a.hurt) return false;
  const got = a.t <= 0 ? land() : '';
  if (!got) say(pick(FISHING.early));
  emit('fish', { k: got ? 'land' : 'lost', got, x: a.x, y: a.y });
  return !!got;
}
/** What was on the hook. Always worth less than a kill (test/fishing.mjs). */
function land() {
  const P = G.P; let r = R(100);
  if ((r -= FISH.odd) < 0) { say(pick(FISHING.odd), 'loot'); place(P.x, P.y, R(2) ? potionItem() : gearItem(genGear(1))); pickup(); return 'odd'; }
  if ((r -= FISH.coins) < 0) { const n = 1 + R(3); P.gold += n; say(`${pick(FISHING.coins)} (+${n} gold)`, 'loot'); return 'coins'; }
  if ((r -= FISH.junk) < 0) { say(pick(FISHING.junk)); return 'junk'; }
  const hp = Math.min(P.max - P.hp, 2 + Math.ceil(P.max * .06)), xp = 1 + (P.lvl >> 2);
  P.hp += hp; say(`${pick(FISHING.fish)} (${hp ? `+${hp} HP, ` : ''}+${xp} XP)`, 'good'); gainXP(xp);
  return 'fish';
}
