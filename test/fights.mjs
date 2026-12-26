// The rules round a 3D fight, and fights at level 1: node test/fights.mjs. From docs/audits/2026-12-26-followups.md.
import assert from 'node:assert/strict';
const at = process.argv[2] || '../mp/src', rulesToo = !process.argv[2];        // node test/fights.mjs /old/copy/mp/src plays only the fights, on other code
let clock = 0;
Object.defineProperty(globalThis, 'performance', { value: { now: () => clock }, configurable: true });
Math.random = (s => () => (s = s * 16807 % 2147483647) / 2147483647)(777);
const errors = []; console.error = (...a) => { errors.push(a.join(' ')); };
const load = f => import(`${at}/${f}`);
const { G } = await load('core/state.js'), { on } = await load('core/bus.js'), turn = await load('game/turn.js'), world = await load('world/world.js');
const { mkMon } = await load('game/monsters.js'), { SOULS } = await load('game/souls.js'), { moveFor, movesOf } = await load('game/moves.js'), { seatOf } = await load('game/players.js');
const { VERBS } = await load('game/verbs.js'), D = await load('world/dungeon.js'), potions = await load('game/potions.js'), { damageMon } = await load('game/combat.js');
const { STAMINA } = await import('../mp/src/render3d/roll.js');
potions.initPotions();
const { WEAPONS } = await load('game/loot.js');
const lerp = (L, v) => { const i = Math.min(3, Math.max(0, Math.ceil(L / 5) - 1)), a = i ? i * 5 : 1; return v[i] + (v[i + 1] - v[i]) * (L - a) / ((i + 1) * 5 - a); };
/** A hero of level L on open grass in the kit expected there (as in souls.mjs), and what lives there at (dx, dy) from them. */
function field(type, L = 1, ...spots) {
  turn.newGame(); clock += 1e5; G.npcs.length = 0; G.items.clear();
  const P = G.P; for (let y = -40; y <= 40; y++) for (let x = -40; x <= 40; x++) world.setTerrain(P.x + x, P.y + y, 'grass');
  const d = lerp(L, [20, 80, 200, 330, 460]), g = d * .035 + lerp(L, [0, 1, 2, 3, 4]) * 1.2 + 3, s = L > 1 ? 1.2 * (1 + g * .12) : 1, w = WEAPONS.find(q => q.type === type);
  if (w) P.wep = { ...w, min: Math.round(w.min * s), max: Math.round(w.max * s) };
  Object.assign(P, { lvl: L, max: 20 + 5 * L, hp: 20 + 5 * L, next: 1e9 }); if (L > 1) P.arm = { body: { def: lerp(L, [0, 8, 20, 30, 40]) } };
  seatOf(P).souls = true; world.calcVis();
  const mons = spots.map(([x, y, elite]) => {
    let m; do m = mkMon(P.x + x, P.y + y, d, L > 1 ? 6 + Math.floor(Math.random() * Math.min(17, d / 12 - 3)) : Math.floor(Math.random() * 3)); while (m.ai === 'swim' || m.ai === 'root');
    if (elite) { m.elite = 1; m.hp = m.max = Math.round(m.max * 1.7); m.atk = Math.round(m.atk * 1.25); }
    m.awake = true; return m;
  });
  G.mons.splice(0, 1e9, ...mons);
  return [P, mons];
}
/** Swing whenever ready. how: 'stand' never rolls, 'roll' rolls on the flash, 'kite' walks away and shoots. */
function fight(how, wep, L, ...spots) {
  const [P, mons] = field(wep, L, ...spots); let code = 0, hitAt = 0, free = 0, stam = 100, tired = 0, hits = 0, land = 0, rollAt = Infinity, step = 0; const start = clock;
  const off = [on('hurt', () => hits++), on('windup', e => { land = clock + e.ticks * 250; rollAt = how === 'roll' ? land - SOULS.cue + (Math.random() - .2) * 300 : Infinity; })];
  const near = () => mons.filter(m => G.mons.includes(m)).sort((a, b) => Math.hypot(a.x - P.x, a.y - P.y) - Math.hypot(b.x - P.x, b.y - P.y))[0];
  for (; !G.over && near() && clock - start < 9e4; clock += 10) {
    G.mons = G.mons.filter(m => mons.includes(m));
    if (clock > tired) stam = Math.min(100, stam + STAMINA.regen / 100);
    const spend = n => { stam -= n; tired = clock + STAMINA.pause; }, mv = moveFor(P.wep, (code + 1) % 3);
    if (hitAt && clock >= hitAt) { hitAt = 0; if (near()) turn.strike(near(), 0, code); }
    if (clock >= rollAt && clock >= free - 130 && stam > 0) { rollAt = Infinity; hitAt = 0; turn.roll(SOULS.iframes, 0); spend(STAMINA.roll); free = clock + 700; land = 0; }
    if (clock >= free && !hitAt && stam > 15 && !(how === 'roll' && land > clock && land - clock < 300 + mv.ms * .7)) { code = (code + 1) % 3; hitAt = clock + mv.ms * mv.hit; free = clock + mv.ms; spend(movesOf(P.wep).stam); }
    if (how === 'kite' && clock >= step) { step = clock + (free > clock ? 950 : 286); turn.walk(P.x + 1, P.y, 0); }           // 3.5 tiles a second, a third of that while drawing
    if ((clock - start) % 250 === 0) turn.worldTick();
  }
  off.forEach(f => f()); return { won: !G.over && !near(), hits, secs: (clock - start) / 1000 };
}
const table = {}, N = 40, one = [[1, 0]], elite = [[1, 0, 1]], three = [[1, 0], [-1, 1], [0, -1]], far = [[-6, 0], [-6, 1], [-6, -1]];
const CASES = [['bare fists, rolling, one', 'roll', 'Fists', 1, ...one], ['bare fists, rolling, two', 'roll', 'Fists', 1, [1, 0], [-1, 1]]];
for (const L of [5, 12]) CASES.push([`level ${L} sword, rolling, one`, 'roll', 'Straight Sword', L, ...one], [`level ${L} sword, rolling, elite`, 'roll', 'Straight Sword', L, ...elite], [`level ${L} hammer, standing, elite`, 'stand', 'Hammer', L, ...elite],
  [`level ${L} greatsword, standing, elite`, 'stand', 'Greatsword', L, ...elite], [`level ${L} sword, standing, three`, 'stand', 'Straight Sword', L, ...three], [`level ${L} scythe, standing, three`, 'stand', 'Scythe', L, ...three], [`level ${L} bow, walking away, three`, 'kite', 'Bow', L, ...far]);
for (const [name, ...a] of CASES) {
  const r = Array.from({ length: N }, () => fight(...a)); table[name] = { won: r.filter(q => q.won).length / N, hits: r.reduce((s, q) => s + q.hits, 0) / N };
  console.log(`${name}: won ${(table[name].won * 100).toFixed(0)}%, hit ${table[name].hits.toFixed(1)} times, ${(r.reduce((s, q) => s + q.secs, 0) / N).toFixed(0)} s`);
}
if (rulesToo) {
  assert.ok(table['bare fists, rolling, one'].won > .93, 'level 1 with nothing but fists and a roll must be fair');
  assert.ok(table['level 12 hammer, standing, elite'].hits > .5, 'standing still and swinging costs blood against an elite');
  assert.ok(table['level 12 bow, walking away, three'].hits > .5, 'a bow is not a free win');

  { // the card and an auto-attack cannot hit for a 3D hero; a swing can; in 2.5D the card does
    const [P, [m]] = field(null, 1, [1, 0]); m.hp = m.max = 999;
    VERBS.attack(m); assert.equal(m.hp, 999); turn.startAuto({ kind: 'go', mon: m }); assert.equal(m.hp, 999); turn.stopAuto();
    clock += 1e4; assert.ok(turn.strike(m, 0, 0)); assert.ok(m.hp < 999);
    seatOf(P).souls = false; const hp = m.hp; VERBS.attack(m); assert.ok(m.hp < hp);
  }
  { // an ordinary blow stops a jab but not a big wind-up, and never an elite's
    const big = m => { m.ai = 'slow'; m.wu = 3; }, jab = m => { m.ai = 'chase'; m.pi = 0; m.wu = 2; }, hit = (set, more = {}) => { const [, [m]] = field('Greatsword', 1, [1, 0]); m.hp = m.max = 9999; Object.assign(m, more); set(m); m.po = -999; m.poT = G.turn; turn.strike(m, 0, 0); return m.wu; };
    assert.equal(hit(jab), 0); assert.equal(hit(big), 3); assert.equal(hit(jab, { elite: 1 }), 2); assert.equal(hit(jab, { rare: 'x' }), 2);
  }
  { // one drink a second of the world's time: a held world means one drink
    const [P] = field(null); P.pots = { heal: 3 }; P.hp = 1;
    assert.ok(VERBS.drink('heal')); assert.ok(!VERBS.drink('heal')); assert.equal(P.pots.heal, 2);
    G.turn += 4; assert.ok(VERBS.drink('heal')); seatOf(P).souls = false; assert.ok(VERBS.drink('heal'));
  }
  { // a boss in its hall: nothing from outside, mends alone, holds the chest
    const [P] = field(null), m = mkMon(P.x + 6, P.y, 60, 24); m.leash = [P.x + 3, P.y - 5, P.x + 12, P.y + 5]; m.awake = true; G.mons.push(m); m.hp = m.max = 200;
    P.wep = WEAPONS.find(w => w.type === 'Bow'); clock += 1e4; turn.strike(m, 0, 0); damageMon(m, 50); assert.equal(m.hp, 200, 'safe from outside');
    m.hp = 100; for (let i = 0; i < 10; i++) turn.worldTick(); assert.equal(m.hp, 140, 'mends while the hall is empty');
    P.x += 4; P.hp = P.max = 1e6; m.hp = 100; turn.worldTick(); assert.equal(m.hp, 100, 'not with somebody in it'); damageMon(m, 50); assert.equal(m.hp, 50);
    const f = { looted: 0, s: 60, map: Array.from({ length: 60 }, () => Array(60).fill("pfloor")) }; P.x = P.y = 30; G.dg = { type: 'pyramid', i: 0, n: 1, d: 60, floors: [f], tw: {} };
    D.openChest(); assert.equal(f.looted, 0, 'shut while the boss lives'); G.mons.length = 0; D.openChest(); assert.equal(f.looted, 1); G.dg = null;
  }
  { // a nuke takes a quarter from the great and lets them die properly
    const [P, [weak]] = field(null, 1, [2, 0]), m = mkMon(P.x + 3, P.y, 60, 24); G.mons.push(m); m.hp = m.max = 400; P.max = P.hp = 1e5; P.pots = { nuke: 2 };
    potions.drink('nuke'); assert.ok(!G.mons.includes(weak)); assert.equal(m.hp, 300);
    m.hp = 90; let felled = 0; const off = on('felled', () => felled++); potions.drink('nuke'); off(); assert.ok(!G.mons.includes(m) && felled === 1); assert.ok(G.items.size > 0, 'its loot survives the blast');
  }
  { // poison bites a boss no harder than a burn does
    const [P] = field(null), m = mkMon(P.x + 3, P.y, 60, 24); G.mons.push(m); m.hp = m.max = 1000; m.poison = 4; P.hp = P.max = 1e6; for (let i = 0; i < 4; i++) turn.worldTick(); assert.ok(m.hp >= 990 && m.hp < 1000, 'poison took ' + (1000 - m.hp));
  }
  { // lava is for those who live in it
    const [P, [m]] = field(null, 1, [3, 0]); world.setTerrain(P.x + 2, P.y, 'lava'); G.mons.length = 0;
    m.b = 0; assert.ok(!world.mfree(m, P.x + 2, P.y)); m.b = 5; assert.ok(world.mfree(m, P.x + 2, P.y)); m.b = 0; m.fly = 1; assert.ok(world.mfree(m, P.x + 2, P.y));
  }
  assert.deepEqual(errors, []); console.log('fights ok');
}
