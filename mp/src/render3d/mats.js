// render3d/mats.js — shared shader uniforms and the patch every world material goes through:
//   planet curvature (in the vertex shader, so walking never rebuilds the land), wind sway, water, low mist.
import * as THREE from '../../../vendor/three.module.min.js';
import { WS } from '../core/config.js';

export const CURVE = Math.PI / WS;                     // ground at distance d sinks d²/2R below the hero's horizon
export const U = {
  uHero: { value: new THREE.Vector2() }, uTime: { value: 0 }, uCurve: { value: CURVE }, uWind: { value: 1 }, uMist: { value: 0 },
  uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() }, uSky: { value: new THREE.Color() }, uSee: { value: 0 },
};
const VERT = 'uniform vec2 uHero; uniform float uTime, uCurve, uWind; varying vec3 vW;\n';
const FRAG = 'uniform float uTime, uMist, uSee; uniform vec3 uSun, uSunCol, uSky; varying vec3 vW;\n';
const SWAY = `
#ifdef USE_INSTANCING
  { vec3 ip = instanceMatrix[3].xyz; float h = max(0., transformed.y);
    float gust = .6 + .4 * sin(uTime * .5 + ip.x * .13 + ip.z * .09);
    transformed.x += sin(uTime * 1.9 + ip.x * .7 + ip.z * .5) * SWAYK * h * h * gust * uWind;
#ifdef PUSH
    vec2 away = ip.xz - uHero; float near = 1. - smoothstep(.15, .75, length(away));
    transformed.y *= 1. - .6 * near;                    // grass lies down under the hero's feet
#endif
  }
#endif`;
const PROJECT = `
vec4 wp = vec4(transformed, 1.);
#ifdef USE_INSTANCING
wp = instanceMatrix * wp;
#endif
wp = modelMatrix * wp;
#ifdef WATER
if (position.y > 0.) wp.y += .035 * sin(wp.x * 1.7 + uTime * 1.6) + .03 * sin(wp.z * 2.1 - uTime * 1.2);
#endif
vW = wp.xyz;
{ vec2 d = wp.xz - uHero; wp.y -= uCurve * dot(d, d); }
vec4 mvPosition = viewMatrix * wp;
gl_Position = projectionMatrix * mvPosition;`;
const WATERF = `
{ vec2 q = floor(vW.xz * 14.) / 14.;                     // chunky, to match the pixel art
  vec3 V = normalize(cameraPosition - vW);
  float a = sin(q.x * 2.3 + uTime * 1.3 + sin(q.y * 1.9 - uTime * .7) * 1.4), b = sin(q.y * 2.9 - uTime * 1.1 + sin(q.x * 1.6 + uTime * .9) * 1.6);
  vec3 N = normalize(vec3(a * .16, 1., b * .16));
  float fres = pow(1. - max(dot(N, V), 0.), 3.);
  outgoingLight = mix(outgoingLight, uSky, clamp(fres * .85, 0., .8));                   // fresnel: glancing water mirrors the sky
  outgoingLight += uSunCol * .22 * smoothstep(1.55, 1.95, abs(a) + abs(b));             // caustic net
  outgoingLight += uSunCol * 2.2 * step(.975, dot(reflect(-V, N), uSun)); }             // sun glint, bright enough to bloom`;
// see-through: anything nearer the camera than the hero dissolves in a checker of holes (screen-door dithering)
const SEE = `
{ vec2 g = mod(floor(gl_FragCoord.xy), 4.); float hole = fract((g.x * 5. + g.y * 7. + mod(g.x * g.y, 3.) * 3.) / 16.);
  if (smoothstep(uSee - .2, uSee + .5, length(vW - cameraPosition)) < hole + .02) discard; }
#include <map_fragment>`;
const FOG = `
#ifdef USE_FOG
  float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
  fogFactor = max(fogFactor, uMist * smoothstep(3., 16., vFogDepth) * (1. - smoothstep(.1, 2.4, vW.y)));   // mist hugs the ground
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);
#endif`;

/** Route a Lambert/Basic material through the planet. opts: {sway: amount, push: bool, water: bool, see: bool} */
export function patch(mat, opts = {}) {
  mat.defines = { ...(mat.defines || {}), ...(opts.sway ? { SWAYK: opts.sway.toFixed(3) } : {}), ...(opts.push ? { PUSH: 1 } : {}), ...(opts.water ? { WATER: 1 } : {}) };
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = VERT + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>' + (opts.sway ? SWAY : '')).replace('#include <project_vertex>', PROJECT);
    s.fragmentShader = FRAG + s.fragmentShader.replace('#include <map_fragment>', opts.see ? SEE : '#include <map_fragment>').replace('#include <opaque_fragment>', (opts.water ? WATERF : '') + '\n#include <opaque_fragment>').replace('#include <fog_fragment>', FOG);
  };
  mat.customProgramCacheKey = () => 'circ' + JSON.stringify(opts);
  return mat;
}

export function crisp(canvas) {
  const t = new THREE.CanvasTexture(canvas);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false;
  return t;
}
export function hashc(x, y, s) { let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
