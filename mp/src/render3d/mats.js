// render3d/mats.js — shared shader uniforms and the patch every world material goes through:
//   planet curvature (in the vertex shader, so walking never rebuilds the land), wind sway, water, low mist.
import * as THREE from '../../../vendor/three.module.min.js';
import { WS } from '../core/config.js';

export const CURVE = Math.PI / WS;                     // ground at distance d sinks d²/2R below the hero's horizon
export const U = {
  uHero: { value: new THREE.Vector2() }, uTime: { value: 0 }, uCurve: { value: CURVE }, uWind: { value: 1 }, uMist: { value: 0 }, uGust: { value: 0 }, uWet: { value: 0 },          // uGust, uWet: weather3d.js
  uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() }, uSky: { value: new THREE.Color() }, uSee: { value: 0 }, uOver: { value: 0 },
  uCloud: { value: 0 }, uCard: { value: null }, uCardN: { value: null },      // how dark the clouds' shadows are; cards3d.js: the pictures of far plants, and which way their leaves face
  uZen: { value: new THREE.Color() }, uTex: { value: null }, uMap: { value: null }, uFine: { value: 1 }, uGlow: { value: null }, uPool: { value: 0 }, uLit: { value: null }, uIn: { value: 1 },                        // land.js: material layers, which tile has which
  uWin: { value: [0, 1, 2].map(() => new THREE.Vector4()) }, uWinTo: { value: [0, 1, 2].map(() => new THREE.Vector3()) }, uWinCol: { value: new THREE.Color() },                 // dungeon3d.js: the barred windows that shine
  uBack: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uProj: { value: new THREE.Matrix4() }, uRefr: { value: 0 },   // post.js: the scene without its water
};
const FADEV = 'attribute float aFade; varying float vFade;\n';
const VERT = 'uniform vec2 uHero; uniform float uTime, uCurve, uWind, uGust; varying vec3 vW; varying float vCloud;\n';
/** The sky and sun as seen in a mirror. */
export const ENV = `uniform vec3 uSun, uSunCol, uSky, uZen;
vec3 env(vec3 r){ return mix(uSky, uZen, smoothstep(0., .7, r.y)) + uSunCol * (pow(max(dot(r, uSun), 0.), 90.) * 3. + pow(max(dot(r, uSun), 0.), 9.) * .18); }
`;
const FRAG = ENV + `uniform sampler2D uLit, uGlow; uniform float uFine, uTime, uMist, uSee, uOver, uPool, uIn; uniform vec2 uHero; varying vec3 vW; uniform vec3 uWinCol; uniform float uCloud; varying float vCloud; uniform vec4 uWin[3]; uniform vec3 uWinTo[3];
/** Light cookie: what comes through the barred windows. A ray from the light behind each window to this spot, and where it goes through the bars. */
float bars(vec3 p, vec3 n){ float sum = 0.;
  for (int i = 0; i < 3; i++) { vec4 w = uWin[i]; if (w.w <= 0.) continue; vec3 o = uWinTo[i], to = normalize(vec3(o.x - o.y * o.z, -.95, o.y + o.x * o.z)), S = w.xyz - to * 1.7, r = p - S; vec2 h = o.xy;
    float gap = dot(w.xz - S.xz, h), f = dot(r.xz, h); if (f <= gap) continue; float k = gap / f; vec3 q = S + r * k - w.xyz; float u = abs(dot(q.xz, vec2(-h.y, h.x))), soft = .012 + .02 / k * .5;
    float lit = smoothstep(.4 + soft, .4 - soft, u) * smoothstep(.45 + soft, .45 - soft, abs(q.y)) * smoothstep(.03 - soft, .03 + soft, abs(u - .135)) * smoothstep(.025 - soft, .025 + soft, abs(q.y + .05));
    sum += w.w * lit * max(dot(n, -normalize(r)), 0.) * smoothstep(9., 4., length(r)); }
  return sum; }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); i = mod(i, 289.);
  #define H2(q) fract(sin(dot(q, vec2(12.99, 78.23))) * 43758.5)
  return mix(mix(H2(i), H2(i + vec2(1., 0.)), f.x), mix(H2(i + vec2(0., 1.)), H2(i + vec2(1., 1.)), f.x), f.y); }
float caustic(vec2 p){ float a = abs(sin(p.x * 2.3 + uTime * .9 + sin(p.y * 2.7 - uTime * .6) * 1.5)), b = abs(sin(p.y * 2.6 - uTime * .8 + sin(p.x * 2.1 + uTime * .7) * 1.6)); return pow(1. - min(a, b), 7.); }
`;
const SWAY = `
#ifdef USE_INSTANCING
  { vec3 ip = instanceMatrix[3].xyz; float h = max(0., transformed.y);
    float gust = .6 + .4 * sin(uTime * .5 + ip.x * .13 + ip.z * .09);
    transformed.x += sin(uTime * 1.9 + ip.x * .7 + ip.z * .5) * SWAYK * h * h * gust * uWind;
    if (uGust > 0.) transformed.xz += normalize(vec2(instanceMatrix[0][0], instanceMatrix[2][0])) * SWAYK * h * h * uGust * (.35 + .5 * gust + .16 * sin(uTime * 5.3 + ip.x * 2.1 + ip.z * 1.3));      // a gale lays everything over one way, however each plant was turned
#ifdef PUSH
    vec2 away = ip.xz - uHero; float near = 1. - smoothstep(.15, .75, length(away));
    transformed.y *= 1. - .6 * near;                    // grass lies down under the hero's feet
    transformed *= smoothstep(17.3, 13.5, length(away));                    // and is only sprouting at the edge of what is planted (world3d.js), so no edge shows
#endif
  }
#endif`;
// the edge of the water (world3d.js, patch of a tile): the ground slides under it along a curve read from the splat map
export const POOLS = 2.5;                              // land.js: layers 2 (bed) and 3 (silt) are what lies under water
const SHOREV = `precision highp float; uniform highp sampler2D uMap; varying vec4 vShore;
float hs(vec2 q){ return fract(sin(dot(mod(q, 289.), vec2(12.99, 78.23))) * 43758.5); }
float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hs(i), hs(i + vec2(1., 0.)), f.x), mix(hs(i + vec2(0., 1.)), hs(i + vec2(1., 1.)), f.x), f.y); }
/** x: 0 on dry land, .5 at the water's edge, 1 out in the water; y: how deep that is (.5 or 1); z: how much of it is bog. */
vec3 pool(vec4 v, vec4 a, vec4 s, vec2 f, vec2 p){ vec4 q = vec4((1. - f.x) * (1. - f.y), f.x * (1. - f.y), (1. - f.x) * f.y, f.x * f.y); float d = dot(q, v), l = max(d, .001);
  return vec3(clamp(d + (ns(p * .9) * .65 + ns(p * 2.3 + 9.) * .35 - .5) * 3.2 * d * (1. - d), 0., 1.), dot(q, a) / l, dot(q, s) / l); }
float bankH(vec3 d){ float u = max(0., d.x - .5) * 2., deep = mix(.02, .98, d.y); return d.x < .5 ? -.24 * d.x : -.12 - (deep - .12) * u * (.35 + .65 * u); }
`;
const SHOREP = `
{ vec2 p = wp.xz, b = floor(p), f = p - b; vec4 v, a, s;
  for (int i = 0; i < 4; i++) { vec4 m = texelFetch(uMap, ivec2(mod(b + vec2(float(i & 1), float(i >> 1)), 128.)), 0); float l = floor(m.r * 255. + .5); v[i] = abs(l - ${POOLS}) < .6 ? 1. : 0.; a[i] = v[i] * m.a; s[i] = l == 3. ? 1. : 0.; }
  vec3 d = pool(v, a, s, f, p); float h = bankH(d); vShore = vec4(d.x, h, d.z, 0.);
#ifdef WATER
  vec4 c = vec4(wp.xz - position.xz - .5, wp.xz - position.xz + .5); vec2 t = position.xz + .5;                  // the waves of open water, which bends only at its tiles' corners: no gap between the two
  wp.y = -.12 + (.035 * mix(sin(c.x * 1.7 + uTime * 1.6), sin(c.z * 1.7 + uTime * 1.6), t.x) + .03 * mix(sin(c.y * 2.1 - uTime * 1.2), sin(c.w * 2.1 - uTime * 1.2), t.y)) * clamp(d.x, .4, 1.); vShore.w = wp.y - h;
#else
  wp.y = h; const float e = .12;
  vNormal = normalize((viewMatrix * vec4(h - bankH(pool(v, a, s, f + vec2(e, 0.), p + vec2(e, 0.))), e, h - bankH(pool(v, a, s, f + vec2(0., e), p + vec2(0., e))), 0.)).xyz);
#endif
}`;
const PROJECT = `
vec4 wp = vec4(transformed, 1.);
#ifdef CARD
{ vec3 ip = instanceMatrix[3].xyz; vec2 f = normalize(cameraPosition.xz - ip.xz);                                // a picture that always turns to face you
  wp.xyz = ip + vec3(f.y, 0., -f.x) * transformed.x * length(instanceMatrix[0].xyz) + vec3(0., transformed.y * instanceMatrix[1].y, 0.);
  vCard = vec4(uv.x + floor(fract(ip.x * .37 + ip.z * .73) * 4.) * .125, uv.y, f); }
#elif defined(USE_INSTANCING)
wp = instanceMatrix * wp;
#endif
wp = modelMatrix * wp;
#ifdef SHORE
SHOREP
#elif defined(WATER)
if (position.y > 0.) wp.y += .035 * sin(wp.x * 1.7 + uTime * 1.6) + .03 * sin(wp.z * 2.1 - uTime * 1.2);
#endif
vW = wp.xyz;
{ vec2 q = vW.xz * ${(2 * Math.PI / WS).toFixed(8)};                                                                     // clouds pass over: soft patches some 20 tiles wide that repeat with the planet
  vCloud = smoothstep(.05, .5, sin(q.x * 24. + uTime * .19 + 1.3 * sin(q.y * 19.)) * sin(q.y * 27. - q.x * 8. + uTime * .07 + 1.1 * sin(q.x * 21. + uTime * .1))); }
{ vec2 d = wp.xz - uHero; wp.y -= uCurve * dot(d, d);
#ifdef SHORE
  d = .25 - position.xz * position.xz; wp.y -= uCurve * (d.x + d.y);                  // and the planet's curve as straight as its flat neighbours have it
#endif
}
vec4 mvPosition = viewMatrix * wp;
gl_Position = projectionMatrix * mvPosition;`;
// water: bends what lies under it (refraction), swallows colour with depth, mirrors the shore (screen-space reflection)
const WATERF = `
{ vec3 V = normalize(cameraPosition - vW); float dist = length(cameraPosition - vW);
  vec2 w = vW.xz, k1 = vec2(1.7, .9), k2 = vec2(-1.1, 2.1), k3 = vec2(3.7, -2.9);
  vec2 sl = k1 * cos(dot(w, k1) + uTime * 1.3) * .022 + k2 * cos(dot(w, k2) - uTime * 1.1) * .018 + k3 * cos(dot(w, k3) + uTime * 2.1) * .007;
  if (uRefr > 0.) sl += (vec2(n2(w * 5. + uTime * .7), n2(w * 5. + 31. - uTime * .6)) - .5) * .11;                 // the low setting keeps the long waves only
  vec3 N = normalize(vec3(-sl.x, 1., -sl.y)); sl *= smoothstep(45., 6., dist);
  float fres = .03 + .97 * pow(1. - max(dot(normalize(mix(vec3(0., 1., 0.), N, .6)), V), 0.), 5.);
  vec3 R = reflect(-V, N); R.y = abs(R.y); vec3 mirror = env(R), body = outgoingLight, under = body;
  if (uRefr > 0.) {
    vec2 uv = gl_FragCoord.xy / uRes; float here = vViewPosition.z; vec4 b0 = texture2D(uBack, uv);
    vec4 b = texture2D(uBack, clamp(uv + sl * clamp(b0.a - here, 0., 1.) * 1.1 / (1. + dist * .12), .002, .998)); if (b.a < here) b = b0;
    float th = clamp(b.a - here, 0., 6.); vec3 keep = exp(-th * WATERK);
    under = b.rgb * keep + body * (1. - keep) * .8;
    float edge = clamp(b0.a - here, 0., 4.) * max(V.y, .15);
    float foam = smoothstep(.13, .02, edge + .09 * n2(w * 7. + uTime * .5)) * step(b0.a, 90.); under = mix(under, vec3(.9, .96, 1.) * (uSunCol * .6 + uSky * .5), foam * .55);
#if SSR > 0
    vec3 p = -vViewPosition, d = normalize((viewMatrix * vec4(R, 0.)).xyz); float st = .22, hit = 0.; vec3 seen = vec3(0.);
    for (int i = 0; i < SSR; i++) { p += d * st; st *= 1.32; if (p.z > -.1) break; vec4 q = uProj * vec4(p, 1.); vec2 s = q.xy / q.w * .5 + .5; if (s.x < 0. || s.x > 1. || s.y < 0. || s.y > 1.) break;
      vec4 g = texture2D(uBack, s); if (g.a < 90. && -p.z > g.a && -p.z < g.a + st * 1.3 + .25) { seen = g.rgb; hit = smoothstep(0., .1, min(min(s.x, 1. - s.x), 1. - s.y)); break; } }
    mirror = mix(mirror, seen, hit);
#endif
    diffuseColor.a = 1.;
  } else {                                            // the low setting has no picture of the bed to bend: the swirls of light on it are painted
    vec2 q = w * 1.25 + vec2(sin(w.y * 1.7 + uTime * .35), sin(w.x * 1.5 - uTime * .3)) * .75; q += vec2(sin(q.y * 2.6 - uTime * .4), sin(q.x * 2.3 + uTime * .35)) * .5;
    float a = sin(q.x * 2.6 + sin(q.y * 1.9) * 1.5), c = sin(q.y * 3.3 + a * 1.9), near = smoothstep(34., 8., dist), net = 1. - abs(c); net *= net;
    vec3 lit = uSunCol * .45 + uSky * .55; under = mix(under, vec3(.03, .46, .56) * lit, .6 * near); under = mix(under, vec3(.55, .66, .4) * lit, (.42 * smoothstep(-.3, .9, a) + .5 * net) * near);
  }
#ifdef SHORE
  { float n = n2(w * 3.1 + uTime * .25), roll = fract(vShore.x * 2.4 + uTime * .16 + n * .35), wash = smoothstep(.7, .95, roll) * smoothstep(1., .96, roll) * smoothstep(.95, .6, vShore.x) * .4;      // waves come in and thin out
    if (uRefr < .5) { wash = max(wash, .8 * smoothstep(.1, .03, vShore.w + .07 * n)); diffuseColor.a *= mix(.45, 1., smoothstep(.03, .4, vShore.w)); }
    under = mix(under, vec3(.9, .96, 1.) * (uSunCol * .6 + uSky * .5), wash); }
#endif
  outgoingLight = mix(under, mirror, clamp(fres * .95, 0., .9)) + uSunCol * 1.6 * smoothstep(.9965, .999, dot(R, uSun)); }`;
// land: layers blended by height, then weather
const LANDV = 'varying vec3 vNw;\n';
const MAPS = 'precision highp sampler2DArray; uniform sampler2DArray uTex; uniform highp sampler2D uMap;\n';
const LANDF = MAPS + `uniform float LAYER, MOSSK, uWet; varying vec3 vNw;
float warmth(vec2 p){ float h = 0.; vec2 b = floor(p), f = p - b; for (int i = 0; i < 4; i++) { vec2 o = vec2(float(i & 1), float(i >> 1)), q = mix(1. - f, f, o); h += q.x * q.y * texelFetch(uMap, ivec2(mod(b + o, 128.)), 0).b; } return h; }     // how near the lava is
vec3 bump(vec3 n, vec3 pos, float h){ vec3 a = dFdx(pos), b = dFdy(pos), r1 = cross(b, n), r2 = cross(n, a); float d = dot(a, r1); vec3 g = sign(d) * (dFdx(h) * r1 + dFdy(h) * r2); return normalize(abs(d) * n - g); }
`;
const LANDC = `
float lh = 0., wet = 0., heat = 0.; vec3 nw = normalize(vNw);
if (uFine < .5) {                                                                                               // the low setting: one layer, no weather
  vec2 q = nw.y > .5 ? vW.xz : abs(nw.x) > .5 ? vW.zy : vW.xy; float l = LAYER;
#if LAND == 1
  if (nw.y > .5) { l = floor(texelFetch(uMap, ivec2(mod(floor(vW.xz + .5 + (n2(vW.xz * 2.3) - .5) * .5), 128.)), 0).r * 255. + .5); if (l < .5) l = LAYER; }
#endif
#ifdef SHORE
  if (vShore.x > .3) l = vShore.z > .5 ? 3. : 2.;
#endif
#if LAND != 2
  heat = warmth(vW.xz); heat *= heat * .16 * smoothstep(1.2, 0., vW.y);
#endif
  diffuseColor.rgb *= texture(uTex, vec3(q * .5, l)).rgb;
} else { float grain = n2(vW.xz * .6);
#if LAND == 1
  if (nw.y > .5) {
    vec2 p = vW.xz + (vec2(n2(vW.xz * 2.3), n2(vW.xz * 2.3 + 40.)) - .5) * .7 + (vec2(n2(vW.xz * 9.), n2(vW.xz * 9. + 40.)) - .5) * .16, b = floor(p), f = p - b;
    vec4 s[4]; float k[4], w[4], top = 0.;
    for (int i = 0; i < 4; i++) { vec2 o = vec2(float(i & 1), float(i >> 1)); vec4 m = texelFetch(uMap, ivec2(mod(b + o, 128.)), 0); float l = floor(m.r * 255. + .5); if (l < .5) l = LAYER;
      s[i] = texture(uTex, vec3(vW.xz * .5, l)); w[i] = m.g; vec2 q = mix(1. - f, f, o); k[i] = q.x * q.y; heat += k[i] * m.b;
#ifdef SHORE
      k[i] *= abs(l - 2.5) < .6 ? 2. * smoothstep(.15, .5, vShore.x) : 2. - 2. * smoothstep(.15, .5, vShore.x);       // the bed starts at the curved edge, not at the tile's
#endif
      k[i] = k[i] > .001 ? k[i] + s[i].a * .38 : 0.; top = max(top, k[i]); }
    vec4 c = vec4(0.); float sum = 0.; for (int i = 0; i < 4; i++) { float q = max(0., k[i] - top + .16); c += s[i] * q; wet += w[i] * q; sum += q; }
    c /= sum; wet /= sum; lh = c.a; diffuseColor.rgb *= c.rgb * (.86 + .28 * grain);
    wet = max(wet, uWet * .8) * smoothstep(.56 - .1 * uWet, .7, n2(vW.xz * .33 + 7.) + .12 * n2(vW.xz * 1.9) - lh * .16);                       // puddles lie where the ground is low
    if (vW.y < -.13) diffuseColor.rgb *= 1. + 1.5 * caustic(vW.xz) * uSunCol;                                 // light nets on a river bed
  } else { vec4 c = texture(uTex, vec3((abs(nw.x) > .5 ? vW.zy : vW.xy) * .5, LAYER)); lh = c.a; diffuseColor.rgb *= c.rgb * .92; }          // a step's side is the same ground as its top
  heat *= heat * (.08 + .5 * smoothstep(.3, .03, lh));                                                       // the cracks nearest the lava glow
#elif LAND == 3
  vec3 w3 = pow(abs(nw), vec3(5.)); w3 /= w3.x + w3.y + w3.z;                                                   // natural rock: no straight courses, layers that dip and wander
  vec4 c = texture(uTex, vec3(vW.zy * .37, LAYER)) * w3.x + texture(uTex, vec3(vW.xz * .37, LAYER)) * w3.y + texture(uTex, vec3(vW.xy * .37, LAYER)) * w3.z; lh = c.a;
  float dip = vW.y * 2.6 + n2(vW.xz * .45) * 3.2, bed = n2(vec2(dip * 1.3, 3.)) * .65 + n2(vec2(dip * 4.1, 9.)) * .35;
  diffuseColor.rgb *= c.rgb * mix(1., .5 + bed, MOSSK) * (.82 + .3 * nw.y) * (.86 + .28 * grain);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.5 + .012, smoothstep(.62, .95, nw.y + .3 * (n2(vW.xz * 3.) - .5)));   // dust and light lie on the tops
  heat = warmth(vW.xz) * smoothstep(1.3, 0., vW.y) * (.2 + .9 * smoothstep(.14, .02, lh));
#else
  vec2 q = abs(nw.y) > .5 ? vW.xz : abs(nw.x) > .5 ? vW.zy : vW.xy;
  vec4 c = texture(uTex, vec3(q * .5, LAYER)); lh = c.a; vec3 col = c.rgb;
  float foot = smoothstep(1.1, 0., vW.y), run = n2(vec2((q.x + 3.) * 5., q.y * .35)), blot = n2(q * 1.7 + 11.);
  col *= mix(1., .62, foot * (.5 + .5 * blot)) * (nw.y > .5 ? 1. : .8 + .3 * run);                              // grime, and streaks where the rain runs
  float moss = MOSSK * smoothstep(.5, .75, blot * .7 + .35 * n2(q * 7.) + (nw.y > .5 ? .3 : .42 * foot) - lh * .2);
  col = mix(col, vec3(.09, .17, .035) * (.6 + .8 * n2(q * 23.)), moss); lh = mix(lh, .7 + .3 * n2(q * 23.), moss);
  wet = nw.y > .5 ? 0. : .13 * smoothstep(.5, .8, run) * (1. - moss);
  diffuseColor.rgb *= col;
#endif
}
#ifdef SHORE
{ float damp = smoothstep(.1, .3, vShore.x) * smoothstep(.95, .5, vShore.x); diffuseColor.rgb *= (1. - .24 * damp) * (1. - .26 * smoothstep(-.5, -.98, vShore.y)); if (uFine > .5) wet = max(wet, .7 * damp * step(-.14, vW.y)); }       // washed by the last wave
#endif
diffuseColor.rgb *= 1. - .36 * uWet;                                                                           // rain-soaked ground is darker`;
// torchlight painted on the floor map (dungeon3d.js), smooth from tile to tile
const POOL = `
if (uPool > .5) { float w = 0.; vec2 b = floor(vW.xz), f = vW.xz - b; for (int i = 0; i < 4; i++) { vec2 o = vec2(float(i & 1), float(i >> 1)), q = mix(1. - f, f, o); w += q.x * q.y * texelFetch(uMap, ivec2(mod(b + o, 128.)), 0).a; }
  diffuseColor.rgb *= 1. + w * vec3(2.1, 1.25, .75);
#if LAND > 1
  diffuseColor.rgb *= 1. - .75 * smoothstep(.5, .8, nw.y) * smoothstep(1.6, 2., vW.y);                          // the tops of the walls stay dark
#endif
}`;
const LANDN = `#include <normal_fragment_maps>
#if LAND == 1
  if (nw.y < .5) normal = normalize(normal + 1.6 * (viewMatrix * vec4(0., 1., 0., 0.)).xyz);          // and takes light like a slope, so no black lines
#endif
if (uFine > .5) normal = bump(normal, -vViewPosition, lh * .05 * smoothstep(16., 5., vViewPosition.z) * (1. - wet * .8));`;
const LANDO = `
#if LAND > 1
if (uPool > .5 && max(abs(nw.x), abs(nw.z)) > .999 && texelFetch(uMap, ivec2(mod(floor(vW.xz + nw.xz * .1 + .5), 128.)), 0).r < .002) outgoingLight = fogColor * .08;      // a cut wall is dark inside: no joints between its blocks
#endif
if (wet > .01) { vec3 V = normalize(cameraPosition - vW), N = nw.y > .5 ? normalize(vec3(n2(vW.xz * 6. + uTime * .3) * .05 - .025, 1., .02 * sin(uTime + vW.x * 5.))) : normalize(nw + (lh - .5) * .3); float f = .04 + .96 * pow(1. - max(dot(N, V), 0.), 5.);
  outgoingLight = mix(outgoingLight * (1. - .5 * wet), env(reflect(-V, N)), wet * clamp(f + .04, 0., .45)); }
if (heat > .004) outgoingLight += vec3(1.5, .3, .035) * heat * (.85 + .15 * sin(uTime * 1.3 + n2(vW.xz * .7) * 9.));`;
// lava: plates of crust carried along by the flow. Two copies of the pattern take turns, so it never stretches or jumps back
const LAVAF = `
{ vec2 b = floor(vW.xz), f = vW.xz - b, fl = vec2(0.); float mask = 0.;
  for (int i = 0; i < 4; i++) { vec2 o = vec2(float(i & 1), float(i >> 1)), q = mix(1. - f, f, o); vec4 m = texelFetch(uMap, ivec2(mod(b + o, 128.)), 0);
    float k = q.x * q.y * step(abs(m.r * 255. - LAVA), .5), a = m.a * 6.2832; mask += k; fl += k * vec2(cos(a), sin(a)); }
  vec2 p = vW.xz + (vec2(n2(vW.xz * .9), n2(vW.xz * .9 + 40.)) - .5) * .9; float t = uTime * .16, a = fract(t), e = fract(t + .5), turn = abs(a * 2. - 1.);
  vec4 c = mix(texture(uTex, vec3((p - fl * a * 2.6) * .27, LAVA)), texture(uTex, vec3((p - fl * e * 2.6) * .27 + .37, LAVA)), turn);
  float fine = mix(texture(uTex, vec3((p - fl * a * 2.6) * .71 + .2, LAVA)).a, texture(uTex, vec3((p - fl * e * 2.6) * .71 + .6, LAVA)).a, turn);
  float rim = mask + (n2(vW.xz * 2.1) - .5) * .34 + (n2(vW.xz * 6.7) - .5) * .12; if (rim < .47) discard;
  float melt = n2(vW.xz * .38 - fl * uTime * .12 + 3.), crust = smoothstep(.2, .52, c.a * .75 + fine * .25 + (.5 - melt) * .7 + .25 * smoothstep(.85, .5, rim));
  float hot = clamp(.8 - c.a * 1.1 + (melt - .5) * .9 + .25 * (.5 - fine), 0., 1.);
  vec3 liquid = mix(vec3(1.15, .075, .008), vec3(2.3, .6, .06), hot * hot) * (.9 + .1 * sin(uTime * 1.7 + melt * 14.));
  outgoingLight = mix(liquid, c.rgb * .42 + vec3(.09, .006, .002), crust * .97) + vec3(1.2, .2, .02) * smoothstep(.56, .47, rim) * smoothstep(30., 9., distance(vW.xz, uHero)); }`;
// see-through: anything nearer the camera than the hero dissolves in a checker of holes (screen-door dithering)
const SEE = `
{ vec2 g = mod(floor(gl_FragCoord.xy), 4.); float hole = fract((g.x * 5. + g.y * 7. + mod(g.x * g.y, 3.) * 3.) / 16.);
#ifdef FADE
  if (vFade != 0. && (vFade > 0.) == (hole >= uIn)) discard;             // coming or going (world3d.js): the two halves of a swap fill each other's holes
#endif
  // only what stands between the camera and the hero dissolves, or what the camera is about to poke through
  vec2 A = cameraPosition.xz, B = uHero - A; float to = dot(vW.xz - A, B) / max(dot(B, B), .01), t = clamp(to, 0., 1.), side = length(vW.xz - A - B * t), d = length(vW - cameraPosition);
  float wide = 0.;
#ifdef WALL
  if (uPool > .5) {                                                     // looking down into a dungeon: the near wall opens wide, down to its foot
    wide = uOver * smoothstep(.25, .5, vW.y);
  }
#endif
  float keep = max(smoothstep(.5 + 1.7 * wide, .95 + 2.2 * wide, side), mix(smoothstep(uSee - .5, uSee - .1, d), smoothstep(.85, 1., to), wide));
  keep *= smoothstep(.5, 1., d);
  if (keep < hole + .02) discard; }
#include <map_fragment>`;
// models with painted colours: a little wear, and anything painted brighter than white glows
const GRAIN = `
diffuseColor.rgb *= .72 + .26 * n2(vW.xz * 7. + vW.y * 5.) + .24 * n2(vec2(vW.x + vW.z, vW.y) * 34.);`;
// what the sun does last: clouds take some of it away, and leaves let some of it through (subsurface scattering): most at their thin edges, looking into the light
const SUNLIT = `#include <aomap_fragment>
float open = 1. - uCloud * vCloud; reflectedLight.directDiffuse *= open;
#ifdef LAMBERT
if (uPool > .5) { vec3 N = inverseTransformDirection(normal, viewMatrix); reflectedLight.directDiffuse += diffuseColor.rgb * uWinCol * bars(vW, N);
  vec3 g = texture2D(uGlow, (vW.xz + N.xz * .6 + .5) / 128.).rgb;                       // baked torchlight (lights3d.js): a wall takes that of the tile in front of it. Near the hero the real lights do it, where there are any
  reflectedLight.directDiffuse += diffuseColor.rgb * g * g * 4. * (.65 + .35 * N.y) * (.95 + .05 * sin(uTime * 9. + vW.x)) * (uFine < .5 ? .75 : smoothstep(5., 12., distance(vW.xz, uHero))); }
#ifndef LEAVES
else { float wood = texture2D(uLit, (vW.xz + .5) / 128.).r; if (wood > 0.) { vec2 q = vW.xz - uSun.xz / max(uSun.y, .3) * vW.y + .12 * sin(uTime * vec2(.7, .9) + vW.zx * .4);       // the light finds its way between the leaves, and they stir
  float gap = smoothstep(.42, .72, .62 * n2(q * 1.9) + .38 * n2(q * 4.3 + 7.)); reflectedLight.directDiffuse *= mix(1., .4 + 1.05 * gap, wood);
#ifdef USE_SHADOWMAP
  reflectedLight.directDiffuse += diffuseColor.rgb * uSunCol * (.75 * wood * smoothstep(.5, 1., gap) * open * max(dot(inverseTransformDirection(normal, viewMatrix), uSun), 0.));                  // the crowns' shadows are solid, so the spots are put back into them
#endif
  } }
#endif
#endif
#ifdef THRU
if (uPool < .5) { vec3 V = normalize(vW - cameraPosition), N = inverseTransformDirection(normal, viewMatrix), c = diffuseColor.rgb;
  float leaf = smoothstep(.04, .2, max(c.g - c.r, c.b - c.g) / max(max(c.r, c.g), max(c.b, .001)));             // green or blossom, not bark
  float into = max(dot(V, uSun), 0.), thin = 1. - abs(dot(N, V)); reflectedLight.directDiffuse += leaf * open * uSunCol * c * (.22 * max(-dot(N, uSun), 0.) + THRU * into * into * (.3 + thin)); }
#endif`;
const CARDC = `
{ vec4 p = texture2D(uCard, vCard.xy); if (p.a < .4) discard; vec3 q = p.rgb / p.a; diffuseColor.rgb *= q * q; }`;
const CARDN = `
{ vec4 p = texture2D(uCardN, vCard.xy); vec3 q = p.rgb / max(p.a, .01) * 2. - 1.; normal = normalize((viewMatrix * vec4(vec3(vCard.w, 0., -vCard.z) * q.x + vec3(0., q.y, 0.) + vec3(vCard.z, 0., vCard.w) * q.z, 0.)).xyz); }`;
const FOG = `
#ifdef USE_FOG
  float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
#ifdef LAVA
  fogFactor *= .6;                                    // it shines through the haze
#endif
  fogFactor = max(fogFactor, uMist * smoothstep(3., 16., vFogDepth) * (1. - smoothstep(.1, 2.4, vW.y)));   // mist hugs the ground
  if (uPool > .5) fogFactor = mix(1., fogFactor, texture2D(uLit, (vW.xz + .5) / 128.).r);                      // dungeon floor just seen comes up out of the dark (world3d.js)
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);
#endif`;

// flames (colours painted far brighter than white) lick to and fro
const FLAME = `
#ifdef USE_COLOR
if (color.r > 1.8) { float ph = vW.x * 3. + vW.z * 5.; gl_Position = projectionMatrix * viewMatrix * vec4(wp.xyz + vec3(sin(uTime * 9. + vW.y * 7. + ph), .8 * sin(uTime * 13. + ph), cos(uTime * 8. + vW.y * 6. + ph)) * .028, 1.); }
#endif`;

/** The shadow of something that comes or goes (opts.fade) spreads from its foot, or draws in to it. */
export const fadeShadow = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
fadeShadow.onBeforeCompile = s => { s.uniforms.uIn = U.uIn; s.vertexShader = 'uniform float uIn; attribute float aFade;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed *= aFade > 0. ? uIn : aFade < 0. ? 1. - uIn : 1.;'); };

/** Route a Lambert/Basic material through the planet. opts: {sway: amount, push: bool, water: how fast it swallows r, g, b, see: bool, wall: bool (it opens wide with the dungeon wall it sits on), land: 1 ground / 2 wall / 3 natural rock, lava: its layer, thru: how brightly the sun shines through its leaves, card: bool (a plant's picture, cards3d.js), fade: bool (copies marked in aFade dissolve in or out with uIn; needs see)} */
export function patch(mat, opts = {}) {
  mat.defines = { ...(mat.defines || {}), ...(opts.sway ? { SWAYK: opts.sway.toFixed(3) } : {}), ...(opts.push ? { PUSH: 1 } : {}), ...(opts.water ? { WATER: 1, SSR: 16, WATERK: opts.water } : {}), ...(opts.land ? { LAND: opts.land } : {}), ...(opts.wall || opts.land > 1 ? { WALL: 1 } : {}), ...(opts.shore ? { SHORE: 1 } : {}), ...(opts.lava ? { LAVA: opts.lava.toFixed(1) } : {}), ...(opts.fade ? { FADE: 1 } : {}), ...(opts.thru ? { THRU: opts.thru.toFixed(2) } : {}), ...(opts.card ? { CARD: 1 } : {}), ...(opts.thru > 1 ? { LEAVES: 1 } : {}) };
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, opts.land ? { LAYER: { value: opts.layer }, MOSSK: { value: opts.moss } } : {});
    s.vertexShader = (opts.shore ? SHOREV : '') + VERT + (opts.card ? 'varying vec4 vCard;\n' : '') + (opts.land ? LANDV : '') + (opts.fade ? FADEV : '') + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>' + (opts.fade ? '\nvFade = aFade;' : '') + (opts.sway ? SWAY : '')).replace('#include <project_vertex>', PROJECT.replace('SHOREP', opts.shore ? SHOREP : '') + (opts.land ? '\n{ mat3 im = mat3(instanceMatrix); vNw = im * (normal / vec3(dot(im[0], im[0]), dot(im[1], im[1]), dot(im[2], im[2])));' + (opts.shore ? ' vNw = vec3(0., 1., 0.);' : '') + ' }' : '') + (opts.grain ? FLAME : ''));
    s.fragmentShader = FRAG + (opts.card ? 'varying vec4 vCard; uniform sampler2D uCard, uCardN;\n' : '') + (opts.shore ? 'varying vec4 vShore;\n' : '') + (opts.fade ? 'varying float vFade;\n' : '') + (opts.land ? LANDF : opts.lava ? MAPS : '') + (opts.water ? 'uniform highp sampler2D uBack; uniform vec2 uRes; uniform mat4 uProj; uniform float uRefr;\n' : '') + s.fragmentShader
      .replace('#include <map_fragment>', (opts.see ? SEE : '#include <map_fragment>') + (opts.card ? CARDC : '') + (opts.grain ? GRAIN : '') + (opts.land ? LANDC + POOL : '')).replace('#include <normal_fragment_maps>', opts.land ? LANDN : '#include <normal_fragment_maps>' + (opts.card ? CARDN : '')).replace('#include <aomap_fragment>', SUNLIT)
      .replace('#include <opaque_fragment>', (opts.water ? WATERF : opts.land ? LANDO : opts.lava ? LAVAF : '') + '\n#include <opaque_fragment>').replace('#include <emissivemap_fragment>', opts.grain ? 'if (vColor.r > 1.4) totalEmissiveRadiance += vColor.rgb;' : '#include <emissivemap_fragment>').replace('#include <fog_fragment>', FOG);
  };
  mat.customProgramCacheKey = () => 'circ' + JSON.stringify({ ...opts, layer: 0, moss: 0 });
  return mat;
}

export function crisp(canvas) {
  const t = new THREE.CanvasTexture(canvas);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false;
  return t;
}
export function hashc(x, y, s) { let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
