// render3d/cards3d.js — impostors: from some way off a tree, bush, reed or cactus is a picture on a card, two triangles instead of
// hundreds. Every kind is photographed once at the start, from four sides, in its own colours, and again with the way each leaf
// faces written as a colour: so the sun, the clouds and the fog fall on the picture as they do on the real one.
import * as THREE from '../../../vendor/three.module.min.js';
import { U, patch } from './mats.js';
import { growTree, TREE_KINDS, DEAD_KINDS } from './trees3d.js';
import { propShape, KINDS } from './props3d.js';

const VIEWS = 4, SIZE = 128, PAD = 8, IN = SIZE - 2 * PAD, WIDE = SIZE * VIEWS * 2, sheet = new Map();            // two kinds to a row; PAD: an empty edge, so that small copies of neighbours do not run together; sheet: id -> { at, w, top }, its place on the sheet, half width and height in tiles
let rows = 0; const mats = new Map();
/** Whether there is a picture of this plant (trees aside). */
export const CARDED = /^(bush|reed|cactus)$/;

/** Copies of the picture of `id` (key + kind). leafy: the sun shines through it. */
export function cardMesh(id, leafy, cap) {
  const { at, w, top } = sheet.get(id), g = new THREE.PlaneGeometry(2 * w, top + .1).translate(0, (top - .1) / 2, 0), uv = g.attributes.uv;
  for (let i = 0; i < 4; i++) uv.setXY(i, ((at % 2) * VIEWS + (PAD + IN * uv.getX(i)) / SIZE) / (VIEWS * 2), ((at >> 1) + (PAD + IN * uv.getY(i)) / SIZE) / rows);
  if (!mats.has(leafy)) mats.set(leafy, patch(new THREE.MeshLambertMaterial(), { card: true, see: true, sway: .011, fade: true, ...(leafy ? { thru: 1.1 } : {}) }));
  return new THREE.InstancedMesh(g, mats.get(leafy), cap);
}
export function photograph(gl) {
  const all = []; for (let k = 0; k < TREE_KINDS; k++) all.push(['tree' + k, growTree(k, false, 0)]);
  for (let k = 0; k < DEAD_KINDS; k++) all.push(['dtree' + k, growTree(k, true, 0)]);
  for (const key of ['bush', 'reed', 'cactus']) for (let k = 0; k < (KINDS[key] || 1); k++) all.push([key + k, propShape(key, k)]);
  rows = Math.ceil(all.length / 2); const HIGH = SIZE * rows, ink = new THREE.Color(), a0 = gl.getClearAlpha(), was = gl.getRenderTarget(); gl.getClearColor(ink);
  const rt = new THREE.WebGLRenderTarget(WIDE, HIGH, { samples: 4 }), cam = new THREE.OrthographicCamera(), scene = new THREE.Scene();
  all.forEach(([id, g], at) => {
    const p = g.attributes.position; let w = 0, top = 0;
    for (let i = 0; i < p.count; i++) { w = Math.max(w, Math.hypot(p.getX(i), p.getZ(i))); top = Math.max(top, p.getY(i)); }
    sheet.set(id, { at, w: w * 1.03, top: top * 1.02 });
  });
  gl.setClearColor(0, 0); rt.scissorTest = true; cam.position.z = 20; cam.far = 40;
  ['sqrt(min(c, 1.))', 'normalize(n) * .5 + .5'].forEach((out, pass) => {
    const mat = new THREE.ShaderMaterial({ vertexColors: true, side: THREE.DoubleSide, vertexShader: 'varying vec3 c, n; void main(){ c = color; n = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `varying vec3 c, n; void main(){ gl_FragColor = vec4(${out}, 1.); }` });
    for (const [id, g] of all) {
      const { at, w, top } = sheet.get(id), t = new THREE.Mesh(g, mat); scene.add(t); Object.assign(cam, { left: -w, right: w, top, bottom: -.1 }); cam.updateProjectionMatrix();
      for (let v = 0; v < VIEWS; v++) { const x = ((at % 2) * VIEWS + v) * SIZE + PAD, y = (at >> 1) * SIZE + PAD; rt.viewport.set(x, y, IN, IN); rt.scissor.set(x, y, IN, IN); t.rotation.y = v * Math.PI / 2; gl.setRenderTarget(rt); gl.render(scene, cam); }
      scene.remove(t);
    }
    const px = new Uint8Array(WIDE * HIGH * 4); gl.readRenderTargetPixels(rt, 0, 0, WIDE, HIGH, px);              // kept on our side, so the pictures survive a lost graphics context
    const tex = new THREE.DataTexture(px, WIDE, HIGH); tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = true; tex.needsUpdate = true; U[pass ? 'uCardN' : 'uCard'].value = tex; mat.dispose();
  });
  gl.setRenderTarget(was); gl.setClearColor(ink, a0); rt.dispose(); for (const [, g] of all) g.dispose();
}
