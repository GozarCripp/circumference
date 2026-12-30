// Moving parts: node test/parts.mjs. Nothing may jump between two frames, and everything must end where it belongs.
import assert from 'node:assert/strict';
const { swing, bounce, tip, spikes, LANDS, initParts, lay, start, partsDone, updateParts, clearParts } = await import('../mp/src/render3d/parts3d.js');
for (const [name, f, most] of [['hinge', t => swing(.45, 1.5, t), .06], ['tree', tip, .08], ['drop', t => bounce(t, .75, .45), .12]]) for (let t = 0; t < 5; t += 1 / 60) assert.ok(Math.abs(f(t + 1 / 60) - f(t)) < most, `${name} jumps at ${t}`);
assert.ok(swing(0, 1, 0) < 1e-9 && swing(0, 1, 1) === 1 && bounce(9, 1, 1) === 0 && bounce(-1, 1, 1) === 0);
assert.ok(spikes(0) < .1 && spikes(5) < .1); for (let t = .15; t < 1.2; t += .05) assert.ok(spikes(t) > .95, 'spikes stand up while they hurt');
assert.ok(tip(0) === 0 && Math.abs(tip(LANDS) - tip(9)) < 1e-6 && tip(9) > 1.3);
// a chest shut when you came swings open; one open before you saw it is open; a rebuild does not start either again
let open = false, turn = 0;
initParts({ model: k => k, shape: k => k, beam: () => 'beam', extra: (m, x, y, M) => { if (m === 'lid') turn = Math.atan2(M.elements[6], M.elements[5]); } });
const build = () => { lay('lid', 1, 1, 1, 0, 1, 0, () => open); partsDone(); };
build(); updateParts(1000); assert.equal(turn, 0); open = true; updateParts(2000); build(); updateParts(2350); assert.ok(turn < -.2 && turn > -1.8, 'half way: ' + turn);
updateParts(9000); assert.ok(Math.abs(turn + 1.95) < 1e-6); clearParts(); build(); turn = 0; updateParts(9016); assert.ok(Math.abs(turn + 1.95) < 1e-6);
let dusty = 0; initParts({ model: k => k, extra: () => { dusty++; } }); clearParts(); start('topple', 0, 0, 0, 0, 0, { of: [], dx: 1, dy: 0 }); updateParts(0); updateParts(LANDS * 1000 + 100); assert.ok(dusty); dusty = 0; updateParts(9000); updateParts(9100); assert.equal(dusty, 0);
console.log('parts ok');
