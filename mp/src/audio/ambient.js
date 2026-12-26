// audio/ambient.js — layered ambient sound for the 3D view. Continuous beds (wind, water, insects, cave air, danger) fade
// against each other as the place, the hour and the company change; one-shots (birds, frogs, owls, drips) are scattered on top.
import { G } from '../core/state.js';
import { on } from '../core/bus.js';
import { audioBus } from './sfx.js';
import { terr, biome } from '../world/world.js';

let ctx = null, beds = null, last = 0, nextCall = 0, ear = 0;      // ear: which way the camera looks
function start(bus) {
  ctx = bus.ctx;
  const buf = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const noise = (type, f, q) => { const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = buf; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.value = 0; s.connect(b).connect(g).connect(bus.out); s.start(0, Math.random() * 3); return { g, b }; };
  const lfo = (rate, depth, to) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = rate; g.gain.value = depth; o.connect(g).connect(to); o.start(); };
  const tone = f => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle'; o.frequency.value = f; g.gain.value = 0; o.connect(g).connect(bus.out); o.start(); return { g, o }; };
  beds = { wind: noise('bandpass', 420, .6), water: noise('lowpass', 520, .4), bugs: noise('bandpass', 5200, 9), cave: tone(55), danger: tone(41) };
  lfo(.11, 190, beds.wind.b.frequency); lfo(.17, 160, beds.water.b.frequency); lfo(.4, .5, beds.cave.o.frequency); lfo(2.1, .03, beds.danger.g.gain);
  const am = ctx.createGain(); am.gain.value = .5; beds.bugs.g.disconnect(); beds.bugs.g.connect(am).connect(bus.out); lfo(17, .5, am.gain);     // crickets: noise chopped 17 times a second
  beds.lava = noise('lowpass', 95, .8); lfo(.23, 35, beds.lava.b.frequency);                                                      // a low rumble under the rivers
  beds.rain = noise('bandpass', 2600, .3);
  // lfo on danger's gain would leak when silent: gate it
  const gate = ctx.createGain(); gate.gain.value = 0; beds.danger.g.disconnect(); beds.danger.g.connect(gate).connect(bus.out); beds.danger.gate = gate; beds.danger.g.gain.value = .05;
}
function chirp(f0, f1, n, gap, vol, type = 'sine', pan = Math.random() * 1.6 - .8) {
  const bus = audioBus(); if (!bus) return;
  const p = ctx.createStereoPanner ? ctx.createStereoPanner() : null, out = p || bus.out; if (p) { p.pan.value = pan; p.connect(bus.out); }
  for (let i = 0; i < n; i++) { const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + .02 + i * gap; o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + gap * .7); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .01); g.gain.exponentialRampToValueAtTime(.0005, t + gap * .85); o.connect(g).connect(out); o.start(t); o.stop(t + gap); }
}
function whoosh(f, dur, vol) {
  const bus = audioBus(); if (!bus || !beds) return;
  const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime, n = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  s.buffer = n; b.type = 'bandpass'; b.Q.value = 1.2; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(f * .35, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); s.connect(b).connect(g).connect(bus.out); s.start();
}
/** Thunder. far: 0 overhead, a crack and then a long roll; 1 far off, only a low mutter. */
export function thunder(far) { if (far < .45) whoosh(1500, .35, .45 * (1 - 1.6 * far)); whoosh(230 - 90 * far, 3.4, 1 - .55 * far); }
/** A boss roars at (x, y), as it opens its mouth `wait` seconds from now: three rough voices over a rush of breath. size: how large it is drawn. */
export function roar(x, y, size, wait) {
  const bus = audioBus(); if (!bus || !beds) return;
  const t = ctx.currentTime + wait, dur = 1.05, dx = G.P.x - x, dy = G.P.y - y, vol = 1.6 / (1 + Math.hypot(dx, dy) / 9), f = 105 / Math.min(2, Math.max(.9, size)), g = ctx.createGain(), low = ctx.createBiquadFilter(), am = ctx.createGain(), shake = ctx.createOscillator(), depth = ctx.createGain(), p = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain();
  if (p.pan) p.pan.value = -.8 * Math.sin(Math.atan2(dx, dy) - ear);
  low.type = 'lowpass'; low.Q.value = 3; low.frequency.setValueAtTime(260, t); low.frequency.linearRampToValueAtTime(1500, t + .22); low.frequency.exponentialRampToValueAtTime(220, t + dur);      // the mouth opens and closes
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .12); g.gain.setValueAtTime(vol, t + .5); g.gain.exponentialRampToValueAtTime(.001, t + dur);
  am.gain.value = .65; shake.frequency.value = 27; depth.gain.value = .35; shake.connect(depth).connect(am.gain); shake.start(t); shake.stop(t + dur);
  low.connect(am).connect(g).connect(p).connect(bus.out);
  for (const k of [1, 1.03, 1.52]) { const o = ctx.createOscillator(), v = ctx.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f * k * .8, t); o.frequency.linearRampToValueAtTime(f * k * 1.25, t + .2); o.frequency.exponentialRampToValueAtTime(f * k * .55, t + dur); v.gain.value = .3; o.connect(v).connect(low); o.start(t); o.stop(t + dur); }
  const s = ctx.createBufferSource(), n = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * .7 - .35;
  s.buffer = n; s.connect(low); s.start(t);
}
export function initAmbient() {
  on('swing', e => whoosh(e && e.full ? 520 : e && e.heavy ? 900 : 1900, Math.min(.5, ((e && e.ms) || 470) / 2200), e && e.heavy ? .34 : .22));
  on('charged', () => chirp(660, 1320, 1, .16, .1, 'triangle'));
  on('stagger', () => { chirp(140, 45, 1, .4, .3, 'square'); chirp(900, 300, 1, .3, .08, 'sawtooth'); });
  on('hit', e => { if (e && (e.big || e.exec)) { chirp(e.exec ? 90 : 130, 30, 1, e.exec ? .5 : .28, .4); whoosh(e.exec ? 700 : 1100, .22, .5); } });
  on('dodge', e => whoosh(e && e.heavy ? 380 : 620, .32, .3));
  on('windup', e => {
    const m = e && e.mon, pan = m ? -Math.sin(Math.atan2(G.P.x - m.x, G.P.y - m.y) - ear) : 0;           // from the side it stands on
    if (e && e.big) chirp(70, 210, 1, 1, .16, 'sawtooth', pan); else chirp(180, 260, 1, .22, .07, 'sawtooth', pan);
  });
}
/** sky: weather3d.js's W: how loud rain and wind are, 0..1. */
export function updateAmbient(now, night, danger, yaw, sky) {
  ear = yaw;
  if (now - last < 500) return;
  last = now;
  const bus = audioBus(); if (!bus) return;
  if (!beds) start(bus);
  const P = G.P, b = biome(P.x, P.y), dg = !!G.dg, t = ctx.currentTime, to = (g, v) => g.gain.setTargetAtTime(v, t, 1.2);
  let wet = 0, hot = 0; for (let y = -5; y <= 5; y++) for (let x = -5; x <= 5; x++) { const d = terr(P.x + x, P.y + y); if (d.hot) hot++; else if (d.kind === 'liquid') wet++; }
  to(beds.wind.g, dg ? .02 : [.05, .04, .07, .16, .12, .1][b] + .4 * sky.howl); to(beds.rain.g, .3 * sky.hiss); to(beds.water.g, Math.min(.16, wet * .008)); to(beds.lava.g, b === 5 ? .14 + Math.min(.4, hot * .02) : 0);
  to(beds.bugs.g, dg ? 0 : [.05, .07, .03, 0, .02, 0][b] * (.25 + .75 * night) * (1 - Math.min(1, sky.hiss * 2))); to(beds.cave.g, dg ? .12 : 0); to(beds.danger.gate, danger ? 1 : 0);
  if (now < nextCall || sky.hiss > .2 || sky.howl > .25) return;                                   // nothing sings in a storm
  nextCall = now + 1800 + Math.random() * 5200;
  if (dg) chirp(1500 + Math.random() * 600, 700, 1, .16, .05);                                   // a drip
  else if (b === 5) { nextCall = now + 250 + Math.random() * (hot ? 900 : 3200); if (Math.random() < .85) whoosh(1800 + Math.random() * 2600, .05 + Math.random() * .05, .05 + Math.random() * .1); else chirp(95 + Math.random() * 40, 48, 1, .35, .09); }   // crackle, and now and then a bubble bursting
  else if (night > .5) { if (b === 1) chirp(190, 130, 3, .16, .06, 'square'); else if (b === 3) chirp(420, 620, 1, 1.5, .05); else chirp(420, 340, 2, .4, .06); }   // frogs, a wolf, an owl
  else if (b !== 4 || Math.random() < .3) { const f = 2100 + Math.random() * 1900; chirp(f, f * (Math.random() < .5 ? 1.35 : .75), 2 + Math.floor(Math.random() * 4), .09 + Math.random() * .06, .045); }   // birdsong
}
