// Runs the game script headless and checks procedural generation. Usage: node test/check.js
const fs = require('fs'), vm = require('vm'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'classic', 'index.html'), 'utf8');
const src = html.match(/<script>([\s\S]*)<\/script>/)[1];

// A do-nothing stand-in for every browser API the script touches.
const stub = new Proxy(function () {}, {
  get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : stub),
  set: () => true,
  apply: () => stub,
  construct: () => stub,
});
const ctx = vm.createContext({ Math, Date, Map, Set, Array, Object, Number, String, Promise, JSON, setTimeout: () => 0, clearTimeout() {}, document: stub, addEventListener() {}, innerWidth: 0, innerHeight: 0, devicePixelRatio: 1 });
vm.runInContext(src, ctx);
const run = code => vm.runInContext(code, ctx);
let fails = 0;
const check = (ok, msg) => { if (!ok) { fails++; console.error('FAIL', msg); } };

// Pyramid floors: stairs on distinct floor tiles, connected, boss on top.
const res = run(`(() => {
  const out = [];
  for (let p = 0; p < 300; p++) {
    newGame();
    DG = { n: 10 + R(6), d: R(400), floors: [], i: 0 };
    for (let i = 0; i < DG.n; i++) {
      const f = genFloor(i), g = f.map, top = i == DG.n - 1, [ax, ay] = f.down, [bx, by] = f.up;
      if (g[ay][ax] != 'down') out.push('down stairs missing p' + p + ' f' + i);
      if (g[by][bx] != (top ? 'chest' : 'up')) out.push('up/chest missing p' + p + ' f' + i);
      if (ax == bx && ay == by) out.push('stairs overlap p' + p + ' f' + i);
      const seenT = new Set([ax + ',' + ay]), q = [[ax, ay]];
      while (q.length) { const [x, y] = q.pop(); for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) { const nx = x + dx, ny = y + dy, k = nx + ',' + ny;
        if (!seenT.has(k) && g[ny] && g[ny][nx] && g[ny][nx] != 'pwall') { seenT.add(k); q.push([nx, ny]); } } }
      if (!seenT.has(bx + ',' + by)) out.push('stairs not connected p' + p + ' f' + i);
      if (top && !f.mons.some(m => m.ai == 'boss')) out.push('no boss p' + p);
    }
  }
  return out;
})()`);
res.slice(0, 10).forEach(m => check(false, m)); fails += Math.max(0, res.length - 10);

// Monsters repopulate a chunk after you leave and come back.
check(run(`(() => {
  newGame(); const hx = P.x, hy = P.y, home = mod(Math.floor(hx/16)+1, 48) + ',' + mod(Math.floor(hy/16), 48);
  if (!mspawned.has(home)) return false;
  P.x = hx + 200; spawnAround(); if (mspawned.has(home)) return false;
  P.x = hx; spawnAround(); return mspawned.has(home);
})()`), 'chunk monster respawn');

console.log(fails ? fails + ' failure(s)' : 'all checks passed');
process.exit(fails ? 1 : 0);
