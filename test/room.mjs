// Two heroes in one world, and the save slot: node test/room.mjs. Every case here once went wrong (docs/audits/2026-12-26-ponytail.md).
import assert from 'node:assert/strict';
let clock = 0;
Object.defineProperty(globalThis, 'performance', { value: { now: () => clock }, configurable: true });
Math.random = (s => () => (s = s * 16807 % 2147483647) / 2147483647)(4242);
const store = new Map(); let full = false;
globalThis.localStorage = { getItem: k => store.get(k) ?? null, removeItem: k => store.delete(k), setItem: (k, v) => { if (full) throw new Error('quota'); store.set(k, String(v)); } };
const errors = []; const err = console.error; console.error = (...a) => { errors.push(a.join(' ')); };
const { G } = await import('../mp/src/core/state.js');
const { SAVE_KEY } = await import('../mp/src/core/config.js');
const { emit } = await import('../mp/src/core/bus.js');
const turn = await import('../mp/src/game/turn.js');
const save = await import('../mp/src/game/save.js');
const players = await import('../mp/src/game/players.js');
const D = await import('../mp/src/world/dungeon.js');
const world = await import('../mp/src/world/world.js');
const potions = await import('../mp/src/game/potions.js');
const life = await import('../mp/src/game/life.js');
const loot = await import('../mp/src/game/loot.js');
const { castSpell } = await import('../mp/src/game/spells.js');
const { mkMon } = await import('../mp/src/game/monsters.js');
const { DTYPE } = await import('../mp/src/data/dungeons.js');
save.initSave(); potions.initPotions(); life.initLife();
const { withPlayer, seatOf } = players;
const tick = (n = 1) => { while (n--) { clock += 250; turn.worldTick(); } };
const tough = h => { h.hp = h.max = 1e6; };
const twist = tw => Object.values(DTYPE).find(t => t.twist === tw);
function start() {
  G.room = null; turn.newGame(); tough(G.P);
  const me = G.P, pal = players.addPlayer({ name: 'Pal' });
  let at; for (let r = 200; !at; r++) if (world.free(me.x + r, me.y) && world.escapes(me.x + r, me.y)) at = [me.x + r, me.y];
  [pal.x, pal.y] = at; tough(pal); G.room = 'TEST';
  return [me, pal];
}
/** Put hero h into dungeon Q (made on first use). */
const enter = (h, Q, i = 0) => withPlayer(h, () => { h.ow = { x: h.x, y: h.y, mons: G.mons, items: G.items, npcs: G.npcs, seen: G.seen }; G.dg = Q; D.gotoFloor(i, 'down'); G.mons.length = 0; });
const dungeon = (t, k) => { const Q = { k, n: t.floors[0], d: 60, floors: [], i: 0, type: t.id, b: t.biome, dir: 1, tw: {} }; G.pyr.set(k, Q); return Q; };

{ // a collapsing dungeon throws out everyone alive in it, counting once, and keeps the floor under anyone left lying there
  const [me, pal] = start(), Q = dungeon(twist('collapse'), '1,1');
  enter(me, Q); enter(pal, Q); tick();
  const left = Q.tw.left; tick(); assert.equal(Q.tw.left, left - 1, 'two heroes, one countdown');
  Q.tw.left = 1; tick(3); players.sync();
  assert.equal(seatOf(me).dg, null); assert.equal(seatOf(pal).dg, null); assert.equal(Q.floors.length, 0);
  enter(me, Q); enter(pal, Q); seatOf(pal).collapsed = 1; Q.tw.left = 1; tick(3);
  assert.equal(seatOf(pal).dg, Q); assert.ok(Q.floors[0], 'the floor under a disconnected hero stays');
  withPlayer(pal, () => {});
}
{ // the way out opens for everyone in the hall, is announced to each, and stays for the second one through
  const [me, pal] = start(), t = Object.values(DTYPE).find(q => !q.twist), Q = dungeon(t, '1,1'), last = Q.n - 1, home = [pal.x, pal.y], heard = () => [me, pal].map(h => withPlayer(h, () => G.log.filter(l => /way out/.test(l.msg)).length));
  enter(me, Q, last); enter(pal, Q, last); seatOf(pal).outbox.length = 0; tick();
  const f = Q.floors[last], y = f.map.findIndex(r => r.includes('portal')), x = f.map[y].indexOf('portal');
  assert.deepEqual(heard(), [1, 1]); assert.ok(seatOf(pal).outbox.some(([e, p]) => e === 'terrain' && p.to === 'portal'), 'the guest is shown it');
  const through = h => withPlayer(h, () => { h.x = x; h.y = y; D.dungeonStep(1, 0); });
  through(pal); players.sync(); assert.equal(seatOf(pal).dg, null); assert.deepEqual([pal.x, pal.y], home); assert.equal(seatOf(me).dg, Q); assert.equal(f.map[y][x], 'portal');
  through(me); players.sync(); assert.equal(seatOf(me).dg, null);
}
{ // twists reach a guest who is there alone
  let [me, pal] = start(), Q = dungeon(twist('collapse'), '1,1');
  enter(pal, Q); tick(2); assert.ok(Q.tw.left > 0, 'it counts for the guest');
  [me, pal] = start(); Q = dungeon(twist('cursed'), '2,2'); enter(pal, Q); pal.hp = 100;
  for (let i = 0; i < 4; i++) { withPlayer(pal, () => turn.act(0, 0)); G.turn = 5 * i; tick(); }
  assert.equal(pal.hp, 100, 'resting mends nothing under a curse');
}
{ // poison and wandering folk near a guest only; folk near nobody are forgotten
  const [, pal] = start(), m = mkMon(pal.x + 1, pal.y, 0), folk = life.spawnFolk('merchant', pal.x + 3, pal.y), lost = life.spawnFolk('merchant', G.P.x - 200, G.P.y);
  m.hp = m.max = 9999; m.poison = 5; G.mons.push(m); const hp = m.hp;
  tick(6); assert.equal(m.poison, 0); assert.ok(m.hp < hp);
  assert.ok(G.npcs.includes(folk)); assert.ok(!G.npcs.includes(lost));
}
{ // a merchant sells and appraises; every kind of folk has something to say
  const [me] = start(), { FOLK } = await import('../mp/src/data/folk.js'); me.gold = 999; me.pots = {};
  const n = life.spawnFolk('merchant', me.x + 1, me.y), buy = life.dialog(n).actions.find(a => a.id.startsWith('buy:'));
  life.choose(n, buy.id); assert.equal(potions.potCount(buy.id.slice(4)), 1); assert.ok(me.gold < 999);
  const ask = life.choose(n, 'appraise').actions.find(a => a.id.startsWith('ident:'));
  life.choose(n, ask.id); assert.ok(potions.isKnown(ask.id.slice(6)));
  for (const f of FOLK) { const w = life.spawnFolk(f.kind, me.x + 2, me.y); for (const a of life.dialog(w).actions) life.choose(w, a.id); }
}
{ // one dose a turn, however many heroes stand around
  const [me, pal] = start(), m = mkMon(me.x + 1, me.y, 0); pal.x = me.x; pal.y = me.y;
  m.hp = m.max = 9999; m.poison = 5; G.mons.push(m); tick(); assert.equal(m.poison, 4);
}
{ // Gate leaves other heroes' surroundings alone
  const [me, pal] = start(), m = mkMon(pal.x + 2, pal.y, 0); m.former = { name: 'Old' }; G.mons.push(m);
  me.spells = ['gate']; me.mp = me.mpMax = 999; me.lvl = 50;
  assert.ok(castSpell('gate')); assert.ok(G.mons.includes(m));
}
{ // a root holds two seconds in 3D and 1.25 on a boss; in 2.5D it is still four turns
  for (const [souls, boss, n] of [[true, false, 8], [true, true, 5], [false, false, 4], [false, true, 2]]) {
    const [me] = start(), m = mkMon(me.x + 2, me.y, 0); m.hp = m.max = 9999; m.boss = boss; m.awake = true; G.mons.push(m); world.calcVis();
    seatOf(me).souls = souls; me.spells = ['root']; me.mp = me.mpMax = 99; assert.ok(castSpell('root', m)); assert.equal(m.root, n); seatOf(me).souls = false;
  }
}
{ // guests' steps are checked
  const [, pal] = start(), x = pal.x, y = pal.y;
  withPlayer(pal, () => { for (const [a, b] of [[300, 0], ['x', 0], [1.5, 0], [null, 2]]) { seatOf(pal).acted = false; assert.equal(turn.act(a, b), false); } turn.setHeld([40, 0]); });
  tick(2); assert.deepEqual([pal.x, pal.y], [x, y]);
}
{ // loot never lands in a wall
  start(); G.room = null; let n = 0;
  for (const t of Object.values(DTYPE)) {
    const Q = dungeon(t, t.id); G.dg = Q; const f = Q.floors[0] = D.genFloor(0); G.mons = f.mons; G.items = f.items; G.seen = f.seen; G.seenW = f.s;
    for (const m of [...f.mons]) { m.elite = 1; loot.dropLoot(m); }
    for (const k of f.items.keys()) { const [x, y] = k.split(',').map(Number); assert.ok(!world.blocks(x, y), `${t.id}: loot in a wall at ${k}`); n++; }
  }
  assert.ok(n > 200);
}
{ // the save slot: a death in a room leaves the solo life; a damaged save is kept aside; a full browser is reported once
  start(); G.room = null; assert.ok(save.saveGame()); const mine = store.get(SAVE_KEY);
  G.room = 'TEST'; emit('death', {}); assert.equal(store.get(SAVE_KEY), mine);
  store.set(SAVE_KEY, mine.replace('"seed"', '"sneed"')); assert.equal(save.loadGame(), false);
  assert.equal(store.get(SAVE_KEY), ''); assert.ok(store.get(SAVE_KEY + '.bad').includes('sneed'));
  store.set(SAVE_KEY, mine); G.room = null; assert.ok(save.loadGame());
  full = true; const said = () => G.log.filter(l => /could not be saved/.test(l.msg)).length;
  assert.equal(save.saveGame(), false); save.saveGame(); assert.equal(said(), 1); full = false; assert.ok(save.saveGame());
  emit('death', {}); assert.equal(store.get(SAVE_KEY), '');
}
{ // an older tab left open neither overwrites nor ends the life a newer tab is playing, and says so once
  start(); G.room = null; save.loadGame(); assert.ok(save.saveGame());
  const key = SAVE_KEY + '.tab'; store.set(key, 'newer'); store.set(SAVE_KEY, 'theirs');
  assert.equal(save.saveGame(), false); save.saveGame(); emit('death', {}); save.wipeSave(); assert.equal(store.get(SAVE_KEY), 'theirs');
  assert.equal(G.log.filter(l => /newer tab/.test(l.msg)).length, 1);
}
console.error = err;
assert.deepEqual(errors, []);
console.log('room ok');
