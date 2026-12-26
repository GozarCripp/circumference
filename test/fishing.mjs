// Fishing: where you may, the bite and its window, what ends it, that a guest cannot cheat, and that fighting pays better. Usage: node test/fishing.mjs
import assert from 'node:assert';
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
let clock = 1e6; performance.now = () => clock;
const { G, resetState } = await import('../mp/src/core/state.js');
const { on } = await import('../mp/src/core/bus.js');
const W = await import('../mp/src/world/world.js');
const turn = await import('../mp/src/game/turn.js');
const { VERBS } = await import('../mp/src/game/verbs.js');
const { hurt } = await import('../mp/src/game/combat.js');
const { mkMon } = await import('../mp/src/game/monsters.js');
const { DROPS } = await import('../mp/src/game/loot.js');
const { canFish, FISH } = await import('../mp/src/game/fish.js');
const players = await import('../mp/src/game/players.js');
const seen = []; on('fish', e => seen.push(e.k)); on('auto', e => { if (!e.auto) seen.push('stop'); });
let P, X, Y;
const start = () => {
  resetState(7); W.initWorld(); P = G.P; players.adopt(); P.seat.souls = true; P.hp = P.max = 100; X = P.x; Y = P.y;
  for (let y = -12; y <= 12; y++) for (let x = -12; x <= 12; x++) W.setTerrain(X + x, Y + y, x > 0 ? 'water' : 'grass');
  W.calcVis(); seen.length = 0; quiet();
};
const quiet = () => { G.mons.length = 0; G.npcs.length = 0; G.items.clear(); };
const tick = () => { clock += 250; quiet(); turn.worldTick(); };
const bite = () => { for (let i = 0; i <= FISH.wait[1] && !seen.includes('bite'); i++) tick(); assert(seen.includes('bite'), 'it bites'); };
const foe = (x, y, awake) => { const m = Object.assign(mkMon(X + x, Y + y, 100, 0), { awake, boss: 0, rare: 0 }); G.mons.push(m); return m; };

// where
start(); assert(canFish(X + 1, Y)); assert(!canFish(X - 1, Y), 'grass'); assert(!canFish(X + 2, Y), 'out of reach'); assert(!canFish(X, Y)); assert(!canFish(NaN, Y) && !canFish('1', Y));
W.setTerrain(X + 1, Y, 'lava'); assert(!canFish(X + 1, Y), 'lava'); W.setTerrain(X + 1, Y, 'deep'); assert(canFish(X + 1, Y));
foe(-3, 0, false); assert(!canFish(X + 1, Y) && !VERBS.fish(X + 1, Y), 'a sleeping neighbour'); G.mons.length = 0; foe(-9, 0, true); W.calcVis(); assert(!canFish(X + 1, Y), 'awake and in sight'); G.mons.length = 0;
P.x = X + 2; assert(!canFish(X + 3, Y), 'standing in it'); P.x = X;

// too early, in time, too late
VERBS.fish(X + 1, Y); assert.equal(G.auto.kind, 'fish'); assert(!VERBS.reel() && !G.auto); assert.deepEqual(seen, ['cast', 'stop', 'lost']);
for (let n = 0; n < 3; n++) { start(); VERBS.fish(X + 1, Y); bite(); assert(VERBS.reel(), 'caught'); assert(!G.auto && !VERBS.reel()); assert.deepEqual(seen, ['cast', 'bite', 'stop', 'land']); }
start(); VERBS.fish(X + 1, Y); bite(); for (let i = 1; i < FISH.bite; i++) { tick(); assert(G.auto, 'still on after ' + i); } tick(); assert(!G.auto && seen.includes('lost') && !VERBS.reel(), 'got away');

// what ends it
for (const [name, act] of [['walk', () => VERBS.walk(X - 1, Y, 0)], ['roll', () => VERBS.roll(400, 0)], ['stop', () => VERBS.stop()], ['step', () => VERBS.act(-1, 0)]]) { start(); VERBS.fish(X + 1, Y); bite(); clock += 1000; act(); assert(!G.auto && !VERBS.reel(), name); }
start(); VERBS.fish(X + 1, Y); bite(); hurt({ name: 'a test', flat: 1 }, 1, 'Ow.'); assert(!VERBS.reel() && !G.auto && !seen.includes('land'), 'a blow loses the fish');
start(); VERBS.fish(X + 1, Y); foe(-4, 0, true); clock += 250; turn.worldTick(); assert(!G.auto, 'company');

// a guest may not say when it bites
start(); VERBS.auto({ kind: 'fish', x: X + 1, y: Y, t: 0 }); assert(!G.auto && !VERBS.reel());

// pay: over many catches, against killing an equal of your own level with the drops of loot.js
for (const lvl of [1, 8]) {
  start(); P.lvl = lvl; P.next = 1e9; const N = 4000; let things = 0; const pots = () => Object.values(P.pots || {}).reduce((a, b) => a + b, 0); P.pots = {}; P.gold = P.xp = 0;
  for (let i = 0; i < N; i++) { P.hp = 1; G.auto = { kind: 'fish', x: X + 1, y: Y, t: 0 }; assert(VERBS.reel()); assert(P.hp <= P.max && P.hp < 1 + P.max * .2, 'a snack, not a cure'); things += P.inv.length; P.inv.length = 0; }
  const gold = DROPS.small * (1 - DROPS.smallPotion) * (3 + (7 + lvl * 3) / 2), wait = (FISH.wait[0] + FISH.wait[1]) / 8 + 1.5;   // seconds a catch takes
  console.log(`level ${lvl}: a catch gives ${(P.gold / N).toFixed(2)} gold, ${(P.xp / N).toFixed(2)} XP, ${((things + pots()) / N).toFixed(3)} things in ${wait.toFixed(1)} s; a kill ${gold.toFixed(2)} gold, ${2 + lvl * 2} XP, ${(DROPS.real + DROPS.small * DROPS.smallPotion).toFixed(3)} things`);
  assert(P.gold / N < gold / 2 && P.xp / N < (2 + lvl * 2) / 3 && (things + pots()) / N < (DROPS.real + DROPS.small * DROPS.smallPotion) / 3, 'fighting pays better');
}
console.log('fishing ok');
