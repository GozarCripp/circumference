// render3d/rod3d.js — fishing: the rod in the hand, the line, the float, and whatever comes up on the hook. Display only: game/fish.js decides.
// Three small meshes and a line per hero, all hidden unless that hero fishes. act: { k: 'fish' | 'reel', t, bite: ms since it bit, to: [x, y, z], got, sink }.
import * as THREE from '../../../vendor/three.module.min.js';
import { ease } from './motion.js';
import { terr } from '../world/world.js';
import { spells } from './sparks3d.js';
import { standY } from './world3d.js';

const OUT = 440, LAND = 900, N = 10, LEN = 1.2;                    // ms into a cast: the line leaves the rod; the float lands. Points on the line; the rod's length
const mix = (a, b, k) => a + (b - a) * k, part = (t, from, ms) => ease((t - from) / ms);
/** Colour a shape for the steel shader; alpha 1 glints. */
function paint(g, of) { const p = g.attributes.position, c = new Float32Array(p.count * 4); for (let i = 0; i < p.count; i++) c.set(of(p.getX(i), p.getY(i), p.getZ(i)), i * 4); g.setAttribute('color', new THREE.BufferAttribute(c, 4)); return g; }
const lathe = pts => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), 9);
const ROD = paint(lathe([[0, -.22], [.02, -.22], [.02, .1], [.045, .1], [.045, .15], [.013, .15], [.011, .5], [.004, LEN], [0, LEN]]), (x, y) => (y > .09 && y < .16 ? [.5, .5, .55, .8] : y < .12 ? [.13, .07, .04, 0] : [.36, .2, .08, 0]));
const FLOAT = paint(lathe([[0, -.09], [.012, -.05], [.05, -.02], [.06, .01], [.045, .045], [.01, .06], [.01, .13], [0, .13]]), (x, y) => (y > .005 ? [.85, .06, .04, 0] : [.9, .88, .82, 0]));
const FISH = paint(lathe([[0, 0], [.03, -.04], [.055, -.12], [.045, -.21], [.013, -.29], [.05, -.37], [0, -.35]]).scale(.4, 1, 1), (x, y, z) => (z > .015 ? [.86, .88, .84, .5] : [.2, .36, .42, .7]));
const LINE = new THREE.LineBasicMaterial({ color: 0xdfe6e8, transparent: true, opacity: .75 });
const A = new THREE.Vector3(), TO = new THREE.Vector3();

/** Where the float lies when somebody on tile (hx, hy) fishes tile (x, y): a bit further out if there is water there. */
export function floatAt(hx, hy, x, y) { const dx = x - hx, dy = y - hy, d = terr(x + dx, y + dy), k = d.kind === 'liquid' && !d.hot ? .6 : .15; return [x + dx * k, y + dy * k, standY(x, y)]; }
/** How the rod leans, from upright: over the shoulder, out over the water, then waiting; it nods when the fish pulls and is hauled up to reel in. */
export function lean(a, now) {
  if (a.k === 'reel') return mix(1, .15, part(a.t, 0, 220)) + .35 * part(a.t, 620, 260);
  const cast = mix(mix(mix(.5, -.95, part(a.t, 0, 330)), 1.45, part(a.t, 350, 150)), 1.02, part(a.t, 560, 380));
  return cast + .015 * Math.sin(now / 700) + (a.bite ? .2 + .09 * Math.sin(a.bite / 38) : 0);
}

export function makeTackle(scene, root, grip, mat) {
  const rod = new THREE.Mesh(ROD, mat), bob = new THREE.Mesh(FLOAT, mat), fish = new THREE.Mesh(FISH, mat), pts = new Float32Array(N * 3), line = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pts, 3)), LINE);
  root.add(rod); scene.add(bob, fish, line); for (const m of [rod, bob, fish, line]) m.frustumCulled = false;
  const from = new THREE.Vector3(); let act = null, was = 0, sag = 0, slack = 0, ringT = 0, warm = 3;
  return {
    /** After the pose is set. a: the act, or null. */
    update(a, now) {
      const on = !!a && a.t > (a.k === 'fish' ? 150 : -1);
      rod.visible = bob.visible = line.visible = on || warm > 0; fish.visible = warm > 0 || (on && a.got === 'fish' && a.t > 120);
      if (!on) { act = null; if (warm > 0) { warm--; for (const m of [rod, bob, fish]) m.scale.setScalar(1e-3); } return; }      // drawn unseen at first, so that the shaders are ready
      const [x, y, z0] = a.to, z = z0 - (a.sink || 0), reel = a.k === 'reel', fresh = act !== a;
      if (fresh) { if (reel) { if (act) from.copy(bob.position); else from.set(x, z, y); spells.ripple(x, y, z0, !!a.got); } act = a; was = 0; ringT = 0; if (!reel) sag = 0; slack = sag; }
      rod.scale.setScalar(1); bob.scale.setScalar(1); fish.scale.setScalar(1);
      root.updateMatrixWorld(true);
      root.worldToLocal(grip.getWorldPosition(rod.position)); rod.rotation.x = -lean(a, now); rod.updateMatrixWorld(true);
      A.set(0, LEN, 0); rod.localToWorld(A);
      const b = bob.position; TO.set(x, z, y); bob.rotation.set(0, 0, 0);
      if (reel) { const k = part(a.t, 60, 520); TO.copy(A); TO.y -= .45; b.lerpVectors(from, TO, k); b.y += .5 * Math.sin(k * Math.PI); sag = slack * (1 - part(a.t, 0, 150)); }
      else if (a.t < OUT) { b.copy(A); b.y -= .22; from.copy(b); }
      else if (a.t < LAND) { const k = (a.t - OUT) / (LAND - OUT); b.lerpVectors(from, TO, k); b.y += .9 * Math.sin(k * Math.PI); sag = .15; }
      else {
        const pull = a.bite ? Math.min(1, a.bite / 90) : 0, dive = pull * (.1 + .05 * Math.sin(a.bite / 75));
        b.copy(TO); b.y += .015 + .012 * Math.sin(now / 420) - dive; b.x += pull * .05 * Math.sin(a.bite / 110); b.z += pull * .05 * Math.cos(a.bite / 87);
        bob.rotation.set(.12 * Math.sin(now / 510), 0, .15 * Math.sin(now / 640) + pull * .5 * Math.sin(a.bite / 60)); sag = mix(.3 * part(a.t, LAND, 700), .02, pull);
        if (was < LAND || (a.bite ? now > ringT : now > ringT + 1700)) { spells.ripple(x, y, z0, a.bite > 0 && a.bite < 200); ringT = now + (a.bite ? 260 : 0); }
      }
      was = a.t; fish.position.copy(b); fish.position.y -= .08; fish.rotation.set(0, now / 300, .4 * Math.sin(a.t / 45));
      for (let i = 0; i < N; i++) { const k = i / (N - 1), o = i * 3; pts[o] = mix(A.x, b.x, k); pts[o + 1] = Math.max(Math.min(A.y, b.y), mix(A.y, b.y + .1, k) - sag * 4 * k * (1 - k)); pts[o + 2] = mix(A.z, b.z, k); }
      line.geometry.attributes.position.needsUpdate = true;
    },
    dispose() { scene.remove(bob, fish, line); line.geometry.dispose(); },
  };
}
