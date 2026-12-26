// Rooms over the local transport, one worker per player: node test/net.mjs. A host that sleeps must come back as a guest.
import assert from 'node:assert/strict';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

if (!isMainThread) {
  const store = new Map(), node = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'length' ? 0 : node()), set: () => true, apply: () => node() });
  const storage = () => new Proxy({ getItem: k => store.get(k) ?? null, setItem: (k, v) => { store.set(k, String(v)); }, removeItem: k => { store.delete(k); } }, { ownKeys: () => [...store.keys()], getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }) });
  Object.assign(globalThis, { localStorage: storage(), sessionStorage: storage(), document: node(), location: new URL('http://localhost/?net=local'), history: { replaceState() {} }, addEventListener() {}, removeEventListener() {}, requestAnimationFrame: () => 0, cancelAnimationFrame() {} });
  globalThis.window = globalThis;
  const { G } = await import('../mp/src/core/state.js'), turn = await import('../mp/src/game/turn.js'), net = await import('../mp/src/net/net.js'), players = await import('../mp/src/game/players.js');
  const heard = [], channel = new BroadcastChannel('circ-room-' + workerData.code); channel.onmessage = e => heard.push(JSON.stringify(e.data));
  net.initNet(); net.setName(workerData.name); store.set('circ.room.OLD', '{}'); turn.newGame();
  setInterval(() => net.tick(), 250);
  parentPort.on('message', ([what, arg]) => {
    if (what === 'join') net.joinRoom(workerData.code);
    if (what === 'sleep') { const end = Date.now() + arg; while (Date.now() < end); }
    if (what === 'gold') G.P.gold = arg;
    if (what === 'state') { players.sync(); parentPort.postMessage({ role: net.roomRole(), turn: G.turn, gold: G.P.gold, names: net.roomPlayers().filter(p => !p.collapsed).map(p => p.name).sort().join(), key: store.get('circ.seat.key.' + workerData.code), leaked: heard.join('\n'), rooms: [...store.keys()].filter(k => k.startsWith('circ.room.')).join() }); }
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
  await player('D'); s = await until('D joins', oneRoom('A,B,C,D'));
  const before = s.map(p => p.turn); await wait(1500); s = await Promise.all(all.map(state));
  s.forEach((p, i) => assert.ok(p.turn > before[i], 'player ' + i + ' is frozen'));
  a.postMessage(['sleep', 3500]); await wait(4500); await until('a guest that nodded off', oneRoom('A,B,C,D'));
  assert.ok(s.slice(1).every(p => p.key && !s[3].leaked.includes(p.key)), 'nobody hears a key that was not asked for');
  assert.ok(s.every(p => p.rooms === 'circ.room.' + code), 'old rooms are cleared away');
  for (const w of all) w.terminate();
  console.log('net ok');
}
