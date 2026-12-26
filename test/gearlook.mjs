// Worn armour looks like its material: every material has a look, the icon is painted in it, the trims are sound, and the hero
// changes and drops them with the gear. Run: node test/gearlook.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const ALL = false;                                     // true once both trims files are in: then all 36 pieces must have a trim
const painted = new Map(), ctx = { set fillStyle(c) { this.c = c; }, get fillStyle() { return this.c; }, fillRect(x, y, w, h) { painted.set(this.c, (painted.get(this.c) || 0) + w * h); }, clearRect() {}, drawImage() {}, getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }), putImageData() {}, createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) };
globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
globalThis.fetch = async u => { const b = await readFile(u); return { ok: true, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }; };
const THREE = await import('../vendor/three.module.min.js'), { LOOKS } = await import('../mp/src/data/gearlook.js'), { MATERIALS, SLOTS, QUALITIES } = await import('../mp/src/game/loot.js');
const { slug } = await import('../mp/src/core/util.js'), { makeItem } = await import('../mp/src/art/hero.js'), { makeHero } = await import('../mp/src/render3d/hero3d.js');
const TRIMS = { ...(await import('../mp/src/render3d/trims-hard.js')).TRIMS, ...(await import('../mp/src/render3d/trims-odd.js')).TRIMS };

const ICON = { leather: '#aa8866', iron: '#bbbbbb', bone: '#eeeedd', dog: '#cc9966', bureaucrat: '#9999aa', ghost: '#ccddff', obsidian: '#2b1b4a', diamond: '#5decf5', 'space-age': '#e6edf5' };
for (const { name } of MATERIALS) {
  const m = slug(name), L = LOOKS[m]; assert.ok(L, name + ' has no look');
  assert.equal(L.col, ICON[m], name + ': the icon colour moved');
  for (const { slot } of SLOTS) { painted.clear(); makeItem(`arm-${m}-${slot}`); assert.ok(painted.get(L.col) > 4, `${name} ${slot}: the icon is not painted in the look's colour`); }
}

const BONES = new Set(['mid', 'hips', 'chest', 'neck', 'aL', 'fL', 'hL', 'aR', 'fR', 'hand', 'lL', 'kL', 'lR', 'kR']);
let made = 0;
for (const m in TRIMS) assert.ok(LOOKS[m], 'trims for an unknown material: ' + m);
for (const m in LOOKS) for (const { slot } of SLOTS) {
  const make = TRIMS[m] && TRIMS[m][slot], id = m + ' ' + slot; if (!make) { assert.ok(!ALL, id + ' has no trim'); continue; }
  let tris = 0, wags = 0; made++;
  for (const it of make()) {
    const p = it.geo.attributes.position; assert.ok(BONES.has(it.bone), id + ': no such bone: ' + it.bone);
    assert.ok(p.array.every(Number.isFinite), id + ' has a broken point'); tris += (it.geo.index ? it.geo.index.count : p.count) / 3; wags += it.wag ? 1 : 0;
  }
  assert.ok(tris > 0 && tris <= 600, `${id}: ${tris} triangles, the cap is 600`); assert.ok(wags <= 6, id + ': more than 6 swinging pieces');
}

// the hero wears it: the material's colour whatever the quality, one mesh a slot, shared by every hero, gone with the gear
const scene = new THREE.Scene(), a = makeHero(scene), b = makeHero(scene), st = { x: 0, y: 0, z: 0, face: 0, speed: 0 };
const shown = h => h.root.children.filter(o => o.isSkinnedMesh && o.visible), trimsOf = h => shown(h).filter(o => o.geometry.attributes.skinWeight.array instanceof Float32Array);
for (const { name, heavy } of MATERIALS) {
  const cols = QUALITIES.map(q => {
    const P = { wep: { fists: 1 }, arm: Object.fromEntries(SLOTS.map(s => [s.slot, { slot: s.slot, mat: name, heavy: !!heavy, q: q.name, col: q.col }])) };
    a.update(P, st, 16); assert.equal(trimsOf(a).length, 4, name + ': one mesh a slot');
    b.update(P, st, 16); trimsOf(a).forEach((t, i) => assert.equal(t.geometry, trimsOf(b)[i].geometry, name + ': two heroes share the geometry'));
    const s = { uniforms: {}, vertexShader: '', fragmentShader: '' }; trimsOf(a)[0].material.onBeforeCompile(s);
    assert.equal('#' + s.uniforms.uGem.value.getHexString(), '#' + new THREE.Color(q.col).getHexString(), 'the gem shows the quality');
    return s.uniforms.uTint.value.getHexString();
  });
  assert.deepEqual([...new Set(cols)], [LOOKS[slug(name)].col.slice(1)], name + ' is worn in its own colour at every quality');
}
a.update({ arm: {}, wep: { fists: 1 } }, st, 16); assert.equal(trimsOf(a).length, 0, 'bare again');
a.dispose(); b.dispose(); assert.equal(scene.children.length, 0);
console.log('gearlook ok', MATERIALS.length, 'looks,', made, 'of 36 trims');
