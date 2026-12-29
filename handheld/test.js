// handheld/test.js — first run on the real console: how fast are the game's own rules, the graphics chip, and do pad, sound and saving work?
// Every result goes to circ-test.txt at once, so a crash still leaves what came before it. Then it opens a letter view of the live rules to walk in.
import * as std from 'std';
const AUTO = scriptArgs[1] === 'auto';                             // on a computer: no waiting, save a picture, stop
const out = std.open('circ-test.txt', 'w'), log = (...a) => { const s = a.join(' '); print(s); out.puts(s + '\n'); out.flush(); };
console.error = console.warn = (...a) => log('!', ...a);
const now = () => performance.now(), store = new Map();
globalThis.localStorage = {
  getItem: k => store.get(k) ?? null, removeItem: k => { store.delete(k); },
  setItem: (k, v) => { store.set(k, String(v)); const f = std.open('circ-save.json', 'w'); if (!f) throw new Error('cannot save'); f.puts(JSON.stringify([...store])); f.close(); },
};
const stat = a => { a.sort((x, y) => x - y); const at = q => a[Math.min(a.length - 1, a.length * q | 0)].toFixed(1); return `middle ${at(.5)} ms, worst 1% ${at(.99)} ms, over 33 ms: ${a.filter(x => x > 33.3).length} of ${a.length}`; };
log('circ-test 1');

// ---- 1. the screen ------------------------------------------------------------------------------------------------
const Q = new Float32Array(8192 * 9); let n = 0;
const rect = (x, y, w, h, g, c, a = 1) => { if (n < 8192) Q.set([x, y, w, h, g, c[0], c[1], c[2], a], n++ * 9); };
const WHITE = [1, 1, 1], PINK = [1, .35, .6], GOLD = [1, .8, .3], GREY = [.6, .6, .7];
const LETTER = { '\u2663': 'T', '\u03d2': 'Y' };                    // the font has plain letters only
const code = ch => { ch = LETTER[ch] || ch || '?'; const k = ch.charCodeAt(0); return k > 31 && k < 127 ? k : 37; };
const text = (s, x, y, c) => { for (let i = 0; i < s.length; i++) if (s[i] !== ' ') rect(x + i * 8, y, 8, 8, code(s[i]), c); };
const show = () => { C.quads(Q, n); n = 0; C.finish(); };
const note = s => { C.begin(); text('CIRCUMFERENCE TEST', 56, 80, PINK); text(s, 128 - s.length * 4, 100, WHITE); show(); C.swap(); };
let screen = true;
try { log(C.open()); C.target(256, 192); note('timing the rules'); } catch (e) { screen = false; log('SCREEN FAILED:', e.message); }

// ---- 2. the rules, without drawing --------------------------------------------------------------------------------
let t = now();
const turn = await import('./rules/game/turn.js'), { G } = await import('./rules/core/state.js'), W = await import('./rules/world/world.js'), { run } = await import('./rules/game/verbs.js'), { initSave, saveGame } = await import('./rules/game/save.js'), { WS, TIMING } = await import('./rules/core/config.js');
log('load rules', (now() - t).toFixed(0), 'ms'); t = now(); turn.newGame(); log('new world', (now() - t).toFixed(0), 'ms');
const D = [[1, 0], [0, 1], [1, 0], [0, -1], [-1, 0]], ticks = [];
for (let i = 0; i < 400; i++) { G.P.hp = G.P.max; run('held', D[(i / 40 | 0) % 5]); t = now(); turn.worldTick(); ticks.push(now() - t); }
log('game ticks while walking:', stat(ticks)); t = now(); saveGame(); log('save', (now() - t).toFixed(0), 'ms, file', std.loadFile('circ-save.json')?.length ?? 'MISSING', 'letters');
if (!screen) { out.close(); std.exit(1); }

// ---- 3. the graphics chip -----------------------------------------------------------------------------------------
function bench(name, draw) {
  const a = [], end = now() + (AUTO ? 150 : 1200);
  for (let i = 0; now() < end || i < 8; i++) { const s = now(); C.begin(); draw(); C.finish(); if (i > 2) a.push(now() - s); C.swap(); }
  log(name.padEnd(30), stat(a));
}
for (const [w, h] of [[256, 192], [512, 384], [1024, 768]]) {
  C.target(w, h);
  for (const k of [1, 4, 8]) bench(`${w}x${h}, ${k} see-through layers`, () => { for (let i = 0; i < k; i++) rect(0, 0, w, h, 0, [i / 8, .3, .6], .5); C.quads(Q, n); n = 0; });
}
C.target(512, 384);
for (const k of [5000, 10000, 25000, 50000, 100000, 200000]) bench(`512x384, ${k} triangles`, () => C.tris(k));

// ---- 4. pad, sound and the letter view of the live rules ----------------------------------------------------------
C.target(256, 192); log('sound', C.tone(440, 150) ? 'sent: did you hear a beep?' : 'FAILED');
turn.newGame(); initSave();
const COL = new Map(), rgb = s => { let c = COL.get(s); if (c) return c; c = WHITE; const h = /^#(.)(.)(.)$/.exec(s), H = /^#(..)(..)(..)$/.exec(s), L = /^hsl\((\d+),(\d+)%,(\d+)%\)$/.exec(s); if (h) c = h.slice(1).map(x => parseInt(x + x, 16) / 255); else if (H) c = H.slice(1).map(x => parseInt(x, 16) / 255); else if (L) { const [u, q, l] = [+L[1], L[2] / 100, L[3] / 100], f = k => { const m = (k + u / 30) % 12; return l - q * Math.min(l, 1 - l) * Math.max(-1, Math.min(m - 3, 9 - m, 1)); }; c = [f(0), f(8), f(4)]; } COL.set(s, c); return c; };
const wrap = d => (G.dg ? d : ((d + WS / 2) % WS + WS) % WS - WS / 2);
const wrapText = s => { const L = ['']; for (const w of s.split(' ')) { if ((L.at(-1) + ' ' + w).length > 30) L.push(w); else L[L.length - 1] = (L.at(-1) + ' ' + w).trim(); } return L.slice(0, 3); };
function view(last) {
  const P = G.P; C.begin();
  for (let y = -9; y < 8; y++) for (let x = -16; x < 16; x++) {
    const wx = P.x + x, wy = P.y + y; if (!W.isSeen(wx, wy)) continue;
    const d = W.terr(wx, wy), c = rgb(d.color), a = W.isVis(wx, wy) ? 1 : .4; if (d.glyph !== ' ') rect((x + 16) * 8, (y + 12) * 8, 8, 8, code(d.glyph), c, a);
  }
  const put = (o, x, y, ch, c) => { x = wrap(x - P.x); y = wrap(y - P.y); if (x < -16 || x > 15 || y < -9 || y > 7 || !W.isVis(P.x + x, P.y + y)) return; rect((x + 16) * 8, (y + 12) * 8, 8, 8, 0, [.04, .02, .08]); rect((x + 16) * 8, (y + 12) * 8, 8, 8, code(ch), c); };
  for (const [k, it] of G.items) { const [x, y] = k.split(',').map(Number); put(it, x, y, it.ch, rgb(it.col)); }
  for (const p of G.npcs) put(p, p.x, p.y, '&', GOLD);
  for (const m of G.mons) put(m, m.x, m.y, m.ch, rgb(m.col));
  put(P, P.x, P.y, '@', WHITE);
  text(`HP ${Math.ceil(P.hp)}/${P.max}  LV ${P.lvl}`, 4, 4, P.hp < P.max / 3 ? PINK : WHITE); text(last ? 'pad: ' + last.slice(0, 27) : 'Start+Select: quit', 4, 13, GREY);
  wrapText(G.log[0]?.msg ?? '').forEach((s, i) => text(s, 4, 164 + i * 8, GOLD)); show();
}
let next = now(), last = '', idle = now(), was = 0; const work = [], seen = new Set(), stop = now() + (AUTO ? 2500 : Infinity);
while (now() < stop) {
  const s = now(), [b, what] = C.poll();
  if (what) { last = what.trim(); if (!seen.has(last)) { seen.add(last); log('pressed', last); } }
  if (what || b) idle = s;
  if (b & 4096 || (b & 3072) === 3072 || s - idle > 90000) break;            // no known quit button? it leaves by itself after 90 quiet seconds
  if (b & 16 && !(was & 16)) { C.tone(660, 60); if (G.over) turn.newGame(); else run('pickup'); }
  was = b;
  const d = AUTO ? [1, 0] : [(b >> 3 & 1) - (b >> 2 & 1), (b >> 1 & 1) - (b & 1)];
  if (s >= next) { next = Math.max(next + TIMING.tick, s); run('held', d[0] || d[1] ? d : null); turn.worldTick(); }
  view(last); work.push(now() - s); if (AUTO && now() > stop - 300) { log('picture', C.shot('circ-test.bmp')); break; }
  C.swap(); C.sleep(Math.max(0, 16 - (now() - s)));
}
if (work.length) log('letter view, rules and drawing:', stat(work));
log('done'); out.close(); std.exit(0);
