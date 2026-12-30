// render3d/shadow3d.js — shadow caching. The shadows of the land (trees, rock, walls) are drawn once and kept; each frame starts from a copy
// of that picture and only adds what moves (hero, creatures). In a forest the land is nine tenths of the work.
import * as THREE from '../../../vendor/three.module.min.js';
import { U } from './mats.js';
import { still, landShade } from './world3d.js';

const EVERY = 50;                                               // ms: how often the picture may be drawn again just because other trees came into view
export function cacheShadows(gl, sun) {
  const sm = gl.shadowMap, draw = sm.render.bind(sm), wipe = gl.clear, ctx = gl.getContext(), at = new THREE.Vector3(), to = new THREE.Vector3(), fb = t => gl.properties.get(t).__webglFramebuffer;
  let kept = null, of = null, stamp = -1, last = 0;
  /** Copies one shadow map (colour, in which three.js packs the depth, and the depth buffer) into another of the same size. */
  const copy = (from, into) => {
    gl.setRenderTarget(into); gl.state.bindFramebuffer(ctx.READ_FRAMEBUFFER, fb(from));
    const { width: w, height: h } = into; ctx.blitFramebuffer(0, 0, w, h, 0, 0, w, h, ctx.COLOR_BUFFER_BIT | ctx.DEPTH_BUFFER_BIT, ctx.NEAREST);
    gl.state.bindFramebuffer(ctx.READ_FRAMEBUFFER, null);
  };
  sm.render = (lights, scene, camera) => {
    if (!sm.enabled || !lights.length || (!sm.autoUpdate && !sm.needsUpdate)) return draw(lights, scene, camera);
    const now = performance.now(), out = gl.getRenderTarget(), map = sun.shadow.map, moved = !at.equals(sun.position) || !to.equals(sun.target.position);
    if (!map || map !== of || moved || landShade.moving || U.uIn.value < 1 || (landShade.n !== stamp && now - last > EVERY)) {
      draw(lights, still, camera); at.copy(sun.position); to.copy(sun.target.position); stamp = landShade.n; last = now;
      if (of !== sun.shadow.map) { if (kept) kept.dispose(); of = sun.shadow.map; kept = new THREE.WebGLRenderTarget(of.width, of.height, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); gl.setRenderTarget(kept); }
      copy(of, kept); gl.setRenderTarget(out);                    // the next pass goes back to whatever was set before it
    }
    still.visible = false; gl.clear = () => copy(kept, of);
    try { draw(lights, scene, camera); } finally { gl.clear = wipe; still.visible = true; }
  };
}
