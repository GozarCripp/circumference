// Climbing: over a whole ridge and back, no blows struck from it, three hits throw you off, and nobody is ever stuck. Usage: node test/climb.mjs
import assert from 'node:assert';
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
let clock = 1e6; performance.now = () => clock;                       // the host's own limits run on this
const { G, resetState } = await import('../mp/src/core/state.js');
const { on } = await import('../mp/src/core/bus.js');
const { WS } = await import('../mp/src/core/config.js');
const W = await import('../mp/src/world/world.js');
const turn = await import('../mp/src/game/turn.js');
const { VERBS } = await import('../mp/src/game/verbs.js');
const { hurt } = await import('../mp/src/game/combat.js');
const { hold, landing, CLIMB } = await import('../mp/src/game/climb.js');
const { mkMon, monAct, spawnAround } = await import('../mp/src/game/monsters.js');
const players = await import('../mp/src/game/players.js');
const { climbMove, climbAt, fallMove, fallStep, DRAIN, GRAB } = await import('../mp/src/render3d/climb3d.js');
const beasts = await import('../mp/src/data/bestiary.js');
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
let P, t;
const start = (seed, souls = true) => { resetState(seed); W.initWorld(); P = G.P; P.hp = P.max = 100; players.adopt(); t = P.seat; t.souls = souls; };
const put = (x, y) => { P.x = x; P.y = y; };
const climb = (x, y) => { clock += 700; return VERBS.climb(x, y); };
const foe = (x, y, o = {}) => { const m = Object.assign(mkMon(x, y, 100, 3), { ai: 'chase', awake: true, atk: 5 }, o); G.mons.push(m); return m; };
const falls = []; on('fall', e => falls.push(e));

// ridges with open ground on both sides, in a straight line
function ridges(n) {
  const out = [];
  for (let y = 1; y < WS - 1 && out.length < n; y += 3) for (let x = 1; x < WS - 1; x++) {
    if (W.terrKey(x, y) !== 'crag' || !W.free(x - 1, y) || W.isDeep(x - 1, y)) continue;
    let e = x; while (W.climbable(e, y)) e++;
    if (e - x >= 5 && W.free(e, y) && !W.isDeep(e, y) && W.biome(x - 1, y) !== W.biome(e, y)) { out.push([x - 1, y, e]); break; }
    x = e;
  }
  return out;
}

// a whole ridge from one biome to the next, on one bar of stamina
start(4242);
const found = ridges(12); assert(found.length >= 6, 'ridges to climb');
let widest = 0;
const standY = (x, y) => (W.terr(x, y).kind === 'solid' ? W.heightAt(x, y) * .24 : Math.max(0, W.heightAt(x, y)) * .11);
for (const [a, y, b] of found) {
  put(a, y); G.mons.length = 0; let stam = 100, x = a, py = y, z = standY(a, y);
  assert(!W.climbable(a, y) && !hold());
  assert(!VERBS.walk(a + 1, y, 0) && P.x === a, 'walking does not climb');
  while (P.x < b) {
    const from = P.x, m = climbMove(x, py, z, from + 1, y, standY, x => (x % 2 ? .5 : 1.1));
    // the body never cuts through rock, and moves without jumps
    let was = climbAt(m, 0); for (let q = 0; q <= m.dur; q += 16) { const p = climbAt(m, q); assert(p.z >= standY(Math.round(p.x), Math.round(p.y)) - .6, 'inside the rock'); assert(Math.hypot(p.x - was.x, p.y - was.y, p.z - was.z) < .16, 'a jump'); was = p; }
    const e = climbAt(m, m.dur); x = e.x; py = e.y; z = e.z; assert(Math.round(x) === from + 1 && Math.abs(z - standY(from + 1, y)) < 1e-6);
    stam -= DRAIN.tile + DRAIN.hold * m.dur / 1000;
    assert(climb(from + 1, y) && P.x === from + 1); assert.equal(!!hold(), P.x < b);
  }
  widest = Math.max(widest, b - a - 1);
  if (b - a - 1 <= 6) assert(stam > 5, 'an ordinary ridge takes less than one bar: ' + stam);
  assert(W.biome(a, y) !== W.biome(b, y) && !t.cl);
}

// on the rock: no blows, no spells, no rolls; the host keeps the pace
const [a, y, b] = found[0];
put(a, y); climb(a + 1, y); climb(a + 2, y);
const m = foe(a + 2, y + 1), hp = m.hp;
turn.strike(m, 0, 0); VERBS.attack(m); VERBS.act(0, 1); assert(m.hp === hp && !turn.roll(433, 0) && !VERBS.cast('bolt', m) && !VERBS.throw(m));
assert(!VERBS.climb(a + 3, y), 'too fast'); clock += 700; assert(!VERBS.climb(a + 4, y), 'too far');
G.mons.length = 0;

// two hits hold, the third throws you off: nearest ground, damage by depth, armour or not
const blow = () => { clock += 2000; hurt({ name: 'a goat', flat: 1 }, 1, 'Bonk.', 'range'); };
for (const [deep, share] of [[1, .1], [2, .2], [3, .32]]) {
  put(a, y); for (let i = 1; i <= deep; i++) climb(a + i, y);
  P.hp = P.max = 100; falls.length = 0; const n = landing().n; assert(n <= deep);
  hurt({ name: 'poison' }, 1, 'Ow.', 'poison'); P.hp = 100;                // poison does not shake you
  blow(); blow(); assert(hold() && hold().hits === 2 && !falls.length);
  blow(); assert(!hold() && !W.blocks(P.x, P.y) && falls.length === 1);
  assert.equal(falls[0].dmg, 100 * CLIMB.fall[n]); assert.equal(P.hp, 97 - 100 * CLIMB.fall[n]); assert(share && !G.over);
  assert(t.iUntil > clock, 'nothing hits you while you get up');
}
// hanging at the edge, letting go is free; out of breath it is not
put(a, y); climb(a + 1, y); P.hp = 100; assert(VERBS.letgo() && P.hp === 100 && P.x === a && P.y === y);
climb(a + 1, y); assert(VERBS.letgo(true) && P.hp === 90); assert(!VERBS.letgo(), 'nothing to let go of');
P.hp = 5; climb(a + 1, y); VERBS.letgo(true); assert(G.over, 'at the end of your health a fall is the end');

// nobody is ever stuck: from any rock of the planet there is ground to fall to, and off it again
start(101); let rocks = 0;
for (let y = 0; y < WS; y += 7) for (let x = 0; x < WS; x += 7) {
  if (!W.climbable(x, y)) continue;
  rocks++; put(x, y); P.hp = P.max; assert(hold(), 'put on rock without a climb (host handover): it counts as one');
  const l = landing(); assert(l && W.free(l.x, l.y) && !W.terr(l.x, l.y).hot);
  assert(DIRS.some(([p, q]) => !W.blocks(l.x + p, l.y + q) || W.climbable(l.x + p, l.y + q)), 'a way on from ' + l.x + ',' + l.y);
  assert(VERBS.letgo(true) && !hold() && !G.over);
}
assert(rocks > 300);

// 2.5D: three ticks into the rock, and up; the same three hits
start(4242, false); put(a, y);
for (let i = 1; i <= 3; i++) { G.turn++; assert.equal(turn.step(1, 0), i === 3); assert(!turn.step(1, 0) || i === 3); }
assert(P.x > a && hold()); blow(); blow(); blow(); assert(!hold() && !W.blocks(P.x, P.y));

// never in a dungeon
G.dg = { b: 3, i: 0, k: 'x', type: 'pyramid', floors: [{ map: [['pfloor', 'rock', 'pfloor']] }] }; put(0, 0); t.souls = true;
assert(!climb(1, 0) && P.x === 0); t.souls = false; for (let i = 0; i < 6; i++) { G.turn++; assert(!turn.step(1, 0)); } G.dg = null;

// those who live up there stay up there, the others never come up, and a rock is no cover from them
start(4242); const mid = Math.round((a + b) / 2);
put(a, y); const goat = foe(mid, y, { crest: 1 }), dog = foe(a - 3, y);
for (let i = 0; i < 60; i++) { G.turn++; P.hp = 100; clock += 300; monAct(goat); monAct(dog); assert(W.climbable(goat.x, goat.y) && !W.climbable(dog.x, dog.y)); if (goat.wu > 0) goat.wu = 1; }
G.mons.length = 0; put(a, y); W.calcVis(); const hermit = foe(a + 1, y, { crest: 1, ai: 'zap' }); put(a - 3, y); W.calcVis();
if (W.isVis(hermit.x, hermit.y)) { P.hp = 100; for (let i = 0; i < 80 && P.hp === 100; i++) { G.turn++; clock += 900; monAct(hermit); } assert(P.hp < 100, 'the hermit throws from the ledge'); }
if (beasts.CREST) {
  let n = 0; for (let i = 0; i < 40; i++) { start(i * 31 + 5); put(...ridges(1)[0]); spawnAround(); for (const m of G.mons) if (m.crest || m.fly) { n++; assert(beasts.CREST.some(r => r.id === m.id) && !m.boss && (!m.crest || W.climbable(m.x, m.y))); } }
  assert(n > 20, 'somebody lives on the ridges: ' + n);
}

// a fall comes down the steps, never through them
for (const [bx, by] of [[0, 3], [2, 0], [0, 1]]) {
  const top = (x, y) => (Math.hypot(Math.round(x), Math.round(y)) < Math.hypot(bx, by) ? 3.8 - .7 * Math.max(Math.abs(Math.round(x)), Math.abs(Math.round(y))) : 0), f = fallMove(0, 0, 3.8, bx, by);
  let n = 0; while (!fallStep(f, 16, top)) { assert(f.z >= top(f.x, f.y) - 1e-6 && ++n < 200); }
  assert(f.x === bx && f.y === by && f.z === 0 && n > 20);
}
assert(GRAB.fightMs > GRAB.ms * 2);
console.log('climb ok: ' + found.length + ' ridges crossed, the widest ' + widest + ' tiles; ' + rocks + ' rocks fallen off');
