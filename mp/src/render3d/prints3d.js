// render3d/prints3d.js — tracks: whoever walks over snow, sand, ash or mud leaves prints that slowly fill in again.
// One instanced quad per print. The shader presses the shape into the ground: it darkens the
// colour already there, and brightens the wall that faces the sun, so prints suit any ground at any hour.
import * as THREE from '../../../vendor/three.module.min.js';
import { terr } from '../world/world.js';
import { patch, U } from './mats.js';
import { standY, banked } from './world3d.js';

const CAP = 400, STAY = 120, SOFT = { snow: .8, sand: .75, dune: .8, ash: 1, mud: .7 };     // prints kept at once; seconds until one is gone; how plainly each ground shows them
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color();
let mesh = null, next = 0, last = new WeakMap();

export function initPrints(scene) {
  const mat = patch(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), { print: true }), land = mat.onBeforeCompile;
  mat.onBeforeCompile = s => {
    land(s);
    s.vertexShader = 'varying vec4 vP; uniform vec3 uSun;\n' + s.vertexShader.replace('vW = wp.xyz;', 'vW = wp.xyz; vP = vec4(position.xz, dot(normalize(instanceMatrix[0].xyz), uSun), dot(normalize(instanceMatrix[2].xyz), uSun));');
    s.fragmentShader = 'varying vec4 vP;\n' + s.fragmentShader.replace('void main() {', `
float dent(vec2 p, vec2 at, vec2 r){ return 1. - smoothstep(.7, 1.1, length((p - at) / r)); }
float deep(vec2 p, float paw){ return paw < .5 ? max(dent(p, vec2(0., -.17), vec2(.33, .29)), dent(p, vec2(0., .31), vec2(.26, .17)))
  : max(dent(p, vec2(0., .14), vec2(.27, .24)), max(dent(p, vec2(0., -.3), vec2(.12, .15)), max(dent(p, vec2(-.27, -.17), vec2(.11, .15)), dent(p, vec2(.27, -.17), vec2(.11, .15))))); }
void main() {`).replace('#include <dithering_fragment>', `
  { float age = (uTime - vColor.r) / ${STAY}., d = deep(vP.xy, vColor.b), wall = deep(vP.xy + vP.zw * .1, vColor.b) - d;
    float k = vColor.g * smoothstep(1., .55, age) * smoothstep(24., 14., length(vW - cameraPosition));
    gl_FragColor = vec4(vec3(.5 + .5 * k * (.4 * max(wall, 0.) * min(1., uSunCol.g) - .42 * d - .25 * max(-wall, 0.))), 1.); }`);
  };
  mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat, CAP);
  mesh.setColorAt(0, C); mesh.frustumCulled = false; mesh.count = 0; mesh.renderOrder = -1; scene.add(mesh);
}
export function clearPrints() { last = new WeakMap(); next = 0; if (mesh) mesh.count = 0; }

/** `who` is at (x, y) on foot. stride: tiles from one print to the next; size: 1 for a person; paw: 1 for an animal. */
export function tread(who, x, y, stride, size, paw) {
  const f = last.get(who); if (!f) { last.set(who, { x, y, side: 1 }); return; }
  const dx = x - f.x, dy = y - f.y, d = Math.hypot(dx, dy); if (d < stride) return;
  f.x = x; f.y = y; if (d > stride * 3) return;                      // carried, thrown or gone through a door: no steps in between
  f.side = -f.side;
  const w = .1 * size * f.side / d, X = x - dy * w, Y = y + dx * w, tx = Math.round(X), ty = Math.round(Y), g = terr(tx, ty), k = g.kind === 'ground' && SOFT[g.key];
  if (!k || banked(tx, ty)) return;
  mesh.setMatrixAt(next, M.compose(P.set(X, standY(tx, ty) + .008, Y), Q.setFromAxisAngle(UP, Math.atan2(-dx, -dy)), S.set(.2 * size, 1, (paw ? .22 : .36) * size)));
  mesh.setColorAt(next, C.setRGB(U.uTime.value, k, paw, THREE.LinearSRGBColorSpace));
  mesh.count = Math.max(mesh.count, next + 1); next = (next + 1) % CAP; mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
}
