// Rooms over the local transport, one worker per player: node test/net.mjs. A host that sleeps must come back as a guest.
import assert from 'node:assert/strict';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

if (!isMainThread) {
  const store = new Map(), node = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'length' ? 0 : node()), set: () => true, apply: () => node() });
  const storage = () => new Proxy({ getItem: k => store.get(k) ?? null, setItem: (k, v) => { store.set(k, String(v)); }, removeItem: k => { store.delete(k); } }, { ownKeys: () => [...store.keys()], getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }) });
  Object.assign(globalThis, { localStorage: storage(), sessionStorage: storage(), document: node(), location: new URL('http://localhost/?net=local'), history: { replaceState() {} }, addEventListener() {}, removeEventListener() {}, requestAnimationFrame: () => 0, cancelAnimationFrame() {} });
  globalThis.window = globalThis;
  const { G } = await import('../mp/src/core/state.js'), turn = await import('../mp/src/game/turn.js'), net = await import('../mp/src/net/net.js'), players = await import('../mp/src/game/players.js'), verbs = await import('../mp/src/game/verbs.js');
  const D = await import('../mp/src/world/dungeon.js'), portal = () => { const f = G.dg && G.dg.floors[G.dg.i]; return f ? f.map.flatMap((r, y) => r.flatMap((k, x) => (k === 'portal' ? [[x, y]] : []))) : null; };
  let drawn = 0; (await import('../mp/src/core/bus.js')).on('terrain', e => { if (e.to === 'portal') drawn++; });
  const heard = [], channel = new BroadcastChannel('circ-room-' + workerData.code); channel.onmessage = e => heard.push(JSON.stringify(e.data));
  net.initNet(); net.setName(workerData.name); store.set('circ.room.OLD', '{}'); turn.newGame();
  setInterval(() => net.tick(), 250);
  parentPort.on('message', ([what, arg]) => {
    if (what === 'join') net.joinRoom(workerData.code);
    if (what === 'sleep') { const end = Date.now() + arg; while (Date.now() < end); }
    if (what === 'gold') G.P.gold = arg;
    if (what === 'hall') {                                                        // everyone into a boss's hall; the boss walks out a moment later
      const Q = { k: '9,9', n: 1, d: 60, floors: [], i: 0, type: 'pyramid', b: 4, dir: 1, tw: {} }; G.pyr.set(Q.k, Q);
      for (const h of players.players()) { h.max = h.hp = 1e6; players.withPlayer(h, () => { h.ow = { x: h.x, y: h.y, mons: G.mons, items: G.items, npcs: G.npcs, seen: G.seen }; G.dg = Q; D.gotoFloor(0, 'down'); G.mons.splice(0, G.mons.length, ...G.mons.filter(m => m.leash)); }); }
    }
    if (what === 'slay') G.pyr.get('9,9').floors[0].mons.length = 0;
    if (what === 'beside') { const f = G.pyr.get('9,9').floors[0], y = f.map.findIndex(r => r.includes('portal')), x = f.map[y].indexOf('portal'), h = players.players().find(p => players.seatOf(p).name === arg); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (/floor/.test(f.map[y + b][x + a])) { h.x = x + a; h.y = y + b; } }
    if (what === 'step') { const [x, y] = portal()[0]; verbs.run('act', x - G.P.x, y - G.P.y); }
    if (what === 'state') { players.sync(); parentPort.postMessage({ dg: !!G.dg, portal: portal(), drawn, role: net.roomRole(), turn: G.turn, gold: G.P.gold, names: net.roomPlayers().filter(p => !p.collapsed).map(p => p.name).sort().join(), key: store.get('circ.seat.key.' + workerData.code), leaked: heard.join('\n'), rooms: [...store.keys()].filter(k => k.startsWith('circ.room.')).join() }); }
  });
  parentPort.postMessage('ready');
} else {
  const code = 'T' + process.pid, wait = ms => new Promise(r => setTimeout(r, ms)), all = [];
  const player = async name => { const w = new Worker(new URL(import.meta.url), { workerData: { name, code } }); w.on('error', e => { throw e; }); all.push(w); await new Promise(r => w.once('message', r)); w.postMessage(['join']); return w; };
  const state = w => new Promise(r => { w.once('message', r); w.postMessage(['state']); });
  const until = async (what, test, ms = 15000) => { const end = Date.now() + ms; let s; do { s = await Promise.all(all.map(state)); if (test(s)) return s; await wait(300); } while (Date.now() < end); assert.fail(what + ': ' + JSON.stringify(s.map(({ leaked, key, ...x }) => x))); };
  const oneRoom = names => s => s.filter(p => p.role === 'host').length === 1 && s.every(p => p.role === 'host' || p.role === 'client') && s.every(p => p.names === names);

  const a = await player('A'); await until('A opens the room', s => s[0].role === 'host');
  await player('B'); await until('B joins', oneRoom('A,B')); await player('C'); await until('C joins', oneRoom('A,B,C'));
  a.postMessage(['gold', 77]); await wait(6000);                                  // long enough for a snapshot to reach the next host
  a.postMessage(['sleep', 9000]); await wait(8000);
  let s = await until('one room after the host slept', oneRoom('A,B,C'));
  assert.equal(s[1].role, 'host', 'the one who took over keeps the room'); assert.equal(s[0].gold, 77, 'the old host gets its own hero back');
  const opened = Date.now(); await player('D'); s = await until('D joins', oneRoom('A,B,C,D'));
  const before = s.map(p => p.turn); await wait(1500); s = await Promise.all(all.map(state));
  s.forEach((p, i) => assert.ok(p.turn > before[i], 'player ' + i + ' is frozen'));
  a.postMessage(['sleep', 3500]); await wait(4500); await until('a guest that nodded off', oneRoom('A,B,C,D'));
  assert.ok(s.slice(1).every(p => p.key && !s[3].leaked.includes(p.key)), 'nobody hears a key that was not asked for');
  assert.ok(s.every(p => p.rooms === 'circ.room.' + code), 'old rooms are cleared away');
  all[3].postMessage(['sleep', 6000]); await wait(7500); s = await until('a guest whose line dropped knocks again', oneRoom('A,B,C,D'));      // the host has given D up; D may not know
  const then = s.map(p => p.turn); await wait(1500); s = await Promise.all(all.map(state)); s.forEach((p, i) => assert.ok(p.turn > then[i], 'after the drop, player ' + i + ' is frozen'));
  await wait(Math.max(0, 21000 - (Date.now() - opened)));                          // B has been the host for longer than YIELD
  const evil = new BroadcastChannel('circ-room-' + code), forge = msg => evil.postMessage({ from: 'evil', k: 'msg', to: null, msg });
  forge({ t: 'roster', since: 1, list: [] }); forge({ t: 'welcome', you: 1, snap: { ws: 960, since: 1, heroes: [] } }); await wait(1500);
  evil.close(); s = await Promise.all(all.map(state)); assert.equal(s[1].role, 'host', 'a forged claim does not take the room');
  assert.ok(oneRoom('A,B,C,D')(s), 'and everybody is still in it');
  const guest = s.findIndex(p => p.role === 'client'), name = 'ABCD'[guest]; all[1].postMessage(['hall']);                        // B is the host
  await until('all in the hall', s => s.every(p => p.dg && p.portal.length === 0));
  all[1].postMessage(['slay']); s = await until('the way out reaches every guest', s => s.every(p => p.portal && p.portal.length === 1));
  assert.ok(s.every(p => p.drawn === 1), 'and is drawn once: ' + s.map(p => p.drawn));
  all[1].postMessage(['beside', name]); await wait(1500); all[guest].postMessage(['step']);
  s = await until('the guest walks out alone', s => !s[guest].dg); assert.ok(s.every((p, i) => i === guest || p.dg), 'the others are still inside');
  for (const w of all) w.terminate();
  console.log('net ok');
}
