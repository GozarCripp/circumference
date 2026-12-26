// The rhythm of 3D combat: node test/souls.mjs. First the numbers, then whole fights against the real monster code.
import assert from 'node:assert/strict';
let clock = 0;
Object.defineProperty(globalThis, 'performance', { value: { now: () => clock }, configurable: true });
Math.random = (s => () => (s = s * 16807 % 2147483647) / 2147483647)(4242);
const { SOULS, PATTERNS, blowDamage, taken, tell } = await import('../mp/src/game/souls.js');
const { MOVES, moveFor } = await import('../mp/src/game/moves.js');
const { ROLLS, STAMINA, FRAME } = await import('../mp/src/render3d/roll.js');
const { G } = await import('../mp/src/core/state.js');
const { on } = await import('../mp/src/core/bus.js');
const { TIMING } = await import('../mp/src/core/config.js');
const turn = await import('../mp/src/game/turn.js');
const world = await import('../mp/src/world/world.js');
const { mkMon } = await import('../mp/src/game/monsters.js');
const { hurt } = await import('../mp/src/game/combat.js');
const { seatOf, addPlayer, withPlayer } = await import('../mp/src/game/players.js');

const hpAt = L => 25 + 5 * (L - 1);
const lerp = (L, v) => { const i = Math.min(3, Math.max(0, Math.ceil(L / 5) - 1)), a = i ? i * 5 : 1; return v[i] + (v[i + 1] - v[i]) * (L - a) / ((i + 1) * 5 - a); };
const DEF = [0, 8, 20, 30, 40], DIST = [20, 80, 200, 330, 460], BIOME = [0, 1, 2, 3, 4];           // the kit expected at levels 1, 5, 10, 15, 20
const armour = d => ({ body: { def: d } });

// ---- the rules ----
assert.equal(SOULS.big * TIMING.tick, 1000, 'a big attack winds up for one second');
for (const [k, set] of Object.entries(PATTERNS)) for (const m of set) {
  assert.ok(m.wind <= SOULS.big && m.rest >= 1 && m.reach >= 1, k);
  assert.ok(m.power < 1.4 || m.wind === SOULS.big, `${k} ${m.name}: a hard blow must be a big one`);
  // a roll pressed on the peak of the glow (and a while either side) covers the blow
  let peak = 0; while (tell(peak, m.wind) < 1) peak++;
  for (const late of [-80, 0, 150, 300]) { const p = peak + late, land = m.wind * TIMING.tick; assert.ok(p <= land && land < p + SOULS.iframes, `${k} ${m.name} ${late}`); }
}
for (const r of ['light', 'medium', 'heavy']) assert.ok(ROLLS[r].iframes * FRAME >= SOULS.iframes);

// ---- no boss kills in fewer than four hits: the real hurt(), every kind of boss, every kind of damage, both views ----
turn.newGame();
for (const souls of [true, false]) for (let L = 1; L <= 20; L++) for (let def = 0; def <= 60; def += 10) for (const d of [0, 100, 250, 400, 700]) for (const tier of ['world', 'dungeon', 'rare', 'former']) {
  const m = mkMon(0, 0, d, tier === 'rare' || tier === 'former' ? 23 : 24);
  if (tier === 'dungeon') m.atk += 1; else if (tier === 'rare') { m.rare = 'x'; m.atk = Math.round(m.atk * 1.3); } else if (tier === 'former') { m.former = 'x'; m.atk = 200; }
  G.mons = [m]; G.P.max = G.P.hp = hpAt(L); G.P.arm = armour(def); seatOf(G.P).souls = souls;
  for (let i = 0; i < 3; i++) { m.seen = i > 0; hurt(m, 9 * m.atk, '', ['melee', 'range', 'burn'][i]); }
  assert.ok(G.P.hp > 0 && !G.over, `${tier} boss killed level ${L}, DEF ${def}, in three hits`);
}

// ---- ordinary monsters at the expected kit ----
for (let L = 1; L <= 20; L++) {
  const d = lerp(L, DIST), b = lerp(L, BIOME), lvl = Math.min(23, 2 + d / 12) / 4 + b * 1.2 + d / 35, m = { atk: Math.round(1 + lvl * .6), hp: Math.round(5 + lvl * 2.5) };
  const set = PATTERNS.chase, avg = set.reduce((a, v) => a + taken(m, blowDamage(m, v.power, .5), lerp(L, DEF), hpAt(L)), 0) / set.length;
  assert.ok(hpAt(L) / avg >= 4.4 && hpAt(L) / avg < 8, `level ${L}: a mob kills in ${(hpAt(L) / avg).toFixed(1)} blows`);
  const wep = 4 * 1.2 * (1 + lvl * .12), n = Math.ceil(m.hp / ((wep + Math.floor(L / 2)) * SOULS.strike * 1.056));
  assert.ok(n >= 2 && n <= 4, `level ${L}: a mob dies in ${n} blows`);
}

// ---- whole fights ----
/** A hero of level L with a straight sword meets a boss. 'stand': swings without a break. 'roll': rolls on the flash (with
 *  a person's error in it) and swings whenever no blow is due. 'panic': the same, but rolls as soon as anything stirs. Returns the winner, how long it took and what it cost. */
function fight(L, how, tick = () => {}, dungeon = 1) {
  turn.newGame(); clock += 1e5;
  const P = G.P, t = seatOf(P), lvl = lerp(L, DIST);
  for (let y = -9; y <= 9; y++) for (let x = -9; x <= 9; x++) world.setTerrain(P.x + x, P.y + y, 'grass');
  G.npcs.length = 0; t.souls = true;
  const g = lvl * .035 + lerp(L, BIOME) * 1.2 + 3, s = 1.2 * (1 + g * .12);
  Object.assign(P, { lvl: L, max: hpAt(L), hp: hpAt(L), arm: armour(lerp(L, DEF)), wep: { type: 'Straight Sword', tags: [], min: Math.round(2 * s), max: Math.round(6 * s) } });
  const m = mkMon(P.x + 1, P.y, lvl + 60, 24); m.awake = true; G.mons.push(m);
  if (dungeon) { m.hp = m.max = Math.round(m.max * 1.2); m.atk++; }
  let stam = STAMINA.max, tired = 0, free = 0, code = 0, hitAt = 0, rollAt = Infinity, hits = 0, land = Infinity, rolls = 0;
  const start = clock, spend = n => { stam -= n; tired = clock + STAMINA.pause; };
  const off = [on('windup', e => { land = clock + e.ticks * TIMING.tick; rollAt = how === 'panic' ? clock : land - SOULS.cue + (Math.random() - .2) * 300; }), on('hurt', () => hits++)];
  for (; !G.over && G.mons.includes(m) && clock - start < 6e5; clock += 10) {
    G.mons.splice(0, G.mons.length, m);
    if (clock > tired) stam = Math.min(STAMINA.max, stam + STAMINA.regen / 100);
    if (hitAt && clock >= hitAt) { hitAt = 0; turn.strike(m, 0, code); }
    if (how !== 'stand' && clock >= rollAt && clock >= free - 130 && stam > 0) { rollAt = Infinity; hitAt = 0; rolls++; turn.roll(SOULS.iframes, 0); spend(STAMINA.roll); free = clock + 700; land = Infinity; }
    const mv = moveFor(P.wep, (code + 1) % 3);
    if (clock >= free && !hitAt && stam > (how === 'stand' ? 0 : 20) && !(how !== 'stand' && land - clock < 300 + mv.ms * .7)) { code = (code + 1) % 3; hitAt = clock + mv.ms * mv.hit; free = clock + mv.ms; spend(MOVES['Straight Sword'].stam); }
    if ((clock - start) % TIMING.tick === 0) { turn.worldTick(); tick(m); }
  }
  for (const f of off) f();
  return { won: !G.over && !G.mons.includes(m), secs: (clock - start) / 1000, hits, rolls };
}
for (const L of [5, 12]) for (const how of ['stand', 'panic', 'roll']) {
  const r = Array.from({ length: 30 }, () => fight(L, how)), wins = r.filter(q => q.won).length, mean = k => r.reduce((a, q) => a + q[k], 0) / r.length;
  console.log(`level ${L}, ${how}: won ${wins} of 30, ${mean('secs').toFixed(0)} s, hit ${mean('hits').toFixed(1)} times, ${mean('rolls').toFixed(0)} rolls`);
  if (how !== 'roll') assert.equal(wins, 0, how + ' must lose'); else assert.ok(wins >= 27 && mean('secs') < 150, 'rolling must win');
  assert.ok(r.every(q => q.won || q.hits >= 4), 'killed in fewer than four hits');
}

// ---- the warning is honest: lands exactly when promised, also with a slowed or hasted hero, and everyone near sees it ----
for (const [name, set] of [['plain', () => {}], ['slowed', () => { G.P.slowed = 2; }], ['hasted', () => { G.P.buffs.haste = 9; }]]) {
  let due = 0, n = 0, wrong = 0;                                  // the bus swallows a throw in a listener: count instead
  const off = [on('windup', e => { due = G.turn + e.ticks; }), on('hurt', () => { n++; wrong += G.turn !== due; G.P.hp = G.P.max; })];
  let left = 80; try { fight(12, 'stand', () => { set(); if (!--left) throw 0; }); } catch (e) { if (e !== 0) throw e; }
  for (const f of off) f();
  assert.ok(n > 5 && !wrong, `${name}: ${wrong} of ${n} blows landed off time`);
}
turn.newGame(); G.npcs.length = 0;
for (let y = -9; y <= 9; y++) for (let x = -9; x <= 9; x++) world.setTerrain(G.P.x + x, G.P.y + y, 'grass');
const me = G.P, pal = addPlayer({ id: 'pal', x: me.x + 2, y: me.y }), boss = mkMon(me.x + 1, me.y, 200, 24);
me.max = me.hp = pal.max = pal.hp = 5000; boss.awake = true; seatOf(me).souls = seatOf(pal).souls = true;
let mine = 0, big = 0; on('windup', e => { mine++; big += e.big; });
for (let i = 0; i < 40; i++) { G.mons.splice(0, G.mons.length, boss); turn.worldTick(); }
const seen = seatOf(pal).outbox.filter(([e]) => e === 'windup');
assert.ok(mine > 5 && seen.length === mine && big && seen.every(([, p]) => p.ticks >= 2 && p.mon === boss), 'the other hero sees every wind-up, with its timing');
assert.ok(seatOf(pal).outbox.some(([e]) => e === 'hurt') && me.hp < 5000, 'a big blow hits every hero beside the boss');
withPlayer(pal, () => assert.ok(!G.over));
console.log('souls ok');
