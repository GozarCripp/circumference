// game/rush.js — population rushes: now and then the wildlife comes for you all at once, in three waves.
//
// Runs on the host only (turn.worldTick calls rushPhase once per tick). Overworld only, aimed at one hero who is up to
// it, and every hero nearby shares the warning, the fight and the payout. Rush monsters are ordinary ones that arrive
// awake. The state is deliberately not saved: after a reload or a host handover the stragglers are just monsters.
import { G, say } from '../core/state.js';
import { emit, on } from '../core/bus.js';
import { R, pick } from '../core/util.js';
import { mkMon } from './monsters.js';
import { crowded } from './formers.js';
import { dropLoot } from './loot.js';
import { heroesOn, living, layerOf, withPlayer } from './players.js';
import { tdist, mfree, isDeep, blocks } from '../world/world.js';

/** Ticks are 250 ms. every: 5 to 10 minutes between rushes. */
export const RUSH = { first: 1200, every: 1200, jitter: 1200, warn: 20, waves: 3, waveMax: 80, minLvl: 3, minHome: 24, reach: 28, cap: 14 };

const WARN = ['The ground is humming. It does not know the words.', 'Every bird leaves at once. Rude, but informative.',
  'Something has told everything where you are.'];
let S = null;                                   // { next, wave, at, hero, x, y, mons }
const reset = () => { S = null; };
on('newgame', reset); on('loaded', reset);

const alive = () => S.mons.filter(m => m.hp > 0 && G.world.mons.includes(m));
const near = () => heroesOn('ow', S.hero.x, S.hero.y, RUSH.reach);
const tell = (stage, msg, cls) => { for (const h of near()) withPlayer(h, () => { say(msg, cls); emit('rush', { stage, wave: S.wave }); }); };
const ready = P => layerOf(P) === 'ow' && P.lvl >= RUSH.minLvl && P.hp >= P.max * .6 && tdist(P.x, P.y) >= RUSH.minHome && !isDeep(P.x, P.y)
  && !G.world.mons.some(m => (m.boss || m.former) && Math.hypot(m.x - P.x, m.y - P.y) < 24);

/** How many monsters wave w (1..3) brings against n heroes: 3, 4, 5 alone, growing with company up to the cap. */
export const waveSize = (w, n) => Math.min(RUSH.cap, Math.round((2 + w) * (1 + .45 * (n - 1))));

/** Start a rush on hero P right now (also the test hook: circ.rush.startRush()). */
export function startRush(P = living()[0]) {
  S = { wave: 0, at: G.turn + RUSH.warn, hero: P, mons: [] };
  tell('warn', pick(WARN), 'bad');
}

function spawnWave() {
  S.wave++; S.at = G.turn + RUSH.waveMax;
  withPlayer(S.hero, () => {
    const P = G.P, d = tdist(P.x, P.y), n = waveSize(S.wave, near().length), top = Math.min(16, 2 + Math.floor(d / 14));
    for (let i = 0, tries = 0; i < n && tries < 200; tries++) {
      const a = Math.random() * 6.283, r = 13 + Math.random() * 4, x = Math.round(P.x + Math.cos(a) * r), y = Math.round(P.y + Math.sin(a) * r);
      if (isDeep(x, y) || blocks(x, y)) continue;
      const m = mkMon(x, y, d, R(top));
      if (m.ai === 'root' || m.ai === 'swim' || m.ai === 'sneak') m.ai = 'chase';          // everyone in a rush is able to rush
      if (!mfree(m, x, y) || crowded(x, y, G.mons, (u, v) => !blocks(u, v) && !isDeep(u, v), 4)) continue;
      m.awake = true; m.rush = 1; G.mons.push(m); S.mons.push(m); i++;
    }
  });
  tell('wave', S.wave === RUSH.waves ? 'The last of them come, and they brought opinions.' : 'They are coming from every side.', 'bad');
}

export function rushPhase() {
  if (!G.world) return;
  if (!S) S = { next: G.turn + RUSH.first };
  if (S.next !== undefined) {
    if (G.turn < S.next) return;
    const able = living().filter(ready);
    if (able.length) startRush(pick(able)); else S.next = G.turn + 40;
    return;
  }
  const later = () => { S = { next: G.turn + RUSH.every + R(RUSH.jitter) }; };
  if (!living().includes(S.hero) || layerOf(S.hero) !== 'ow') {        // the target died or went indoors: aim at whoever is left
    const next = near()[0];
    if (!next) { later(); return; }
    S.hero = next;
  }
  const left = alive().length;
  if (S.wave < RUSH.waves) { if (G.turn >= S.at || (S.wave > 0 && left === 0)) spawnWave(); return; }
  if (left === 0) {
    tell('won', 'The rush is over. You are still here. Nobody is more surprised than you.', 'good');
    for (const h of near()) withPlayer(h, () => dropLoot({ rare: true, x: h.x, y: h.y, lvl: h.lvl + 2 }));
    later();
  } else if (G.turn >= S.at + RUSH.waveMax) { tell('lost', 'The rest lose interest and wander off to be somebody else\'s problem.', ''); later(); }
}
