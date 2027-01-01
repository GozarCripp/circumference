// The player's own keys: defaults, a swap when the key is taken, and a moved action leaves its old key dead. Also: softer monsters near home.
import assert from 'node:assert';
globalThis.localStorage = { setItem() {}, getItem: () => null };
const { G } = await import('../mp/src/core/state.js'), K = await import('../mp/src/input/keys.js');
G.opts = {};
const press = (code, key) => K.actionOf({ code, key });
assert.equal(new Set(K.ACTIONS.map(a => a[2])).size, K.ACTIONS.length, 'no key twice');
assert.equal(press('ShiftRight', 'Shift'), 'attack'); assert.equal(press('KeyE', 'E'), 'sprint'); assert.equal(press('Space', ' '), ' ');
assert.equal(press('Digit1', '!'), '1', 'a spell while Shift is held'); assert.equal(press('KeyW', 'W'), 'w'); assert.equal(press('ArrowUp', 'ArrowUp'), 'ArrowUp'); assert.equal(press('Escape', 'Escape'), 'Escape');
K.bind('attack', 'Space'); assert.equal(press('Space', ' '), 'attack'); assert.equal(press('ShiftLeft', 'Shift'), ' ', 'taken: the two swap');
K.bind('q', 'X'); assert.equal(press('KeyX', 'x'), 'q'); assert.equal(press('KeyQ', 'q'), '', 'the old key does nothing'); assert.equal(K.keyFor('q'), 'X');
K.bind('q', 'X'); assert.equal(press('KeyX', 'x'), 'q', 'the same key again changes nothing');
assert(!K.free('Escape') && !K.free('F5') && !K.free('ControlLeft') && K.free('Shift') && K.free('Enter'));
K.resetKeys(); assert.equal(press('ShiftLeft', 'Shift'), 'attack');

const { mkMon } = await import('../mp/src/game/monsters.js'); const { newPlayer } = await import('../mp/src/core/state.js');
G.P = newPlayer(); G.mons = []; G.run = {};
const plain = d => { let m; do m = mkMon(0, 0, d, 5); while (m.boss); const r = Math.round(5 + m.lvl * 2.5); return m.max / r; };
assert(plain(10) < .85 * plain(120) && plain(70) < .85 * plain(120), 'near home: less health'); assert(mkMon(0, 0, 10, 24).max > mkMon(0, 0, 10, 5).max * 3, 'bosses keep theirs');
console.log('keys ok');
