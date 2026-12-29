// render3d/psx.js — the handheld's PlayStation look, tried on in the browser (?view=3d&look=psx). Off unless the address asks for it.
// It rewrites two shared Three.js shader pieces before anything compiles: corners snap to a coarse grid, colours drop to 15 bits with a dither.
import * as THREE from '../../../vendor/three.module.min.js';

export const PSX = typeof location !== 'undefined' && /[?&]look=psx\b/.test(location.search);
export const LINES = 384;                                       // picture height in pixels: half the handheld's screen
if (PSX) {
  THREE.ShaderChunk.project_vertex += `
if (gl_Position.w > 0.) gl_Position.xy = floor(gl_Position.xy / gl_Position.w * vec2(256., 192.) + .5) / vec2(256., 192.) * gl_Position.w;`;
  THREE.ShaderChunk.dithering_fragment += `
const int psxB[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
gl_FragColor.rgb = floor(clamp(gl_FragColor.rgb, 0., 1.) * 31. + (float(psxB[(int(gl_FragCoord.y) & 3) * 4 + (int(gl_FragCoord.x) & 3)]) + .5) / 16.) / 31.;`;
}
