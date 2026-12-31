// Rail materials: PBR (MeshStandardMaterial + onBeforeCompile), procedural detail, distance LOD. Owner: rail agent.
//
// - ballast: broken stone near the camera (5 cm blocks with faces of their own, light on what sticks out, the gaps dark),
//   brake-dust rust between and under the rails; far away the sleepers and the two rails are *painted* (anti-
//   aliased with fwidth) where the instanced sleepers / rail meshes have faded out → LOD to ~1 km, no shimmer.
// - rails: steel, polished running surface, dark brown web and foot; dithered out beyond RAIL_FAR.
// - sleepers: dark wood with its grain and base plates, pale concrete (B 70) where the aerial photo has it; by instance colour.
// - struct: platforms (asphalt, pale coping, dark seam, ribbed white line; their sides), decks, masts, portals,
//   buffer stops, fences — vertex colour + per-vertex roughness/metalness + a `kind` for procedural detail.
// Colours of the track (w30): medians of the aerial photo of 2023 at 10 cm along 26 km of track, × 0.704 (as for the roofs).

import { STONES } from './stones.js';

export const RAIL_NEAR = 45;     // rail meshes fully visible below this camera distance
export const RAIL_FAR = 75;      // … gone beyond (painted on the ballast instead)
export const GAUGE_HALF = 0.7535; // rail-head centre offset (1435 mm gauge + 72 mm head)

// (rh1 after Dave Hoskins' hash12: a stone is cell 25,000 at the edge of the map, and p * 456.21 has no decimals left there:
// 600 m from the centre it gave 15 different values, and the stones lay in rows like cloth.)
const NOISE = /* glsl */`
float rh1(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 rh2(vec2 p) { float n = rh1(p); return vec2(n, rh1(p + n + 17.17)); }
float rvn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(rh1(i), rh1(i + vec2(1, 0)), f.x), mix(rh1(i + vec2(0, 1)), rh1(i + vec2(1, 1)), f.x), f.y); }
float rfbm(vec2 p) { return 0.5 * rvn(p) + 0.25 * rvn(p * 2.03 + 7.1) + 0.125 * rvn(p * 4.1 + 3.3); }
`;

// The heap of stones of stones.js, looked into from the side: where the look meets a stone (STEPS), which of them the low sun reaches (SHADE). p = place on the map in m; heights 0 … 1 = 0 … DEEP metres,
// the bed's own surface lies at LEVEL.
const HEAP = /* glsl */`
uniform sampler2D uStones;
const float LEVEL = 0.62, DEEP = ${STONES.deep.toFixed(3)}, PER = ${(1 / STONES.tile).toFixed(5)}, TEXELS = ${(STONES.size / STONES.tile).toFixed(1)};
float stoneAt(vec2 p, float lod) { return textureLod(uStones, p * PER, lod).r; }
#if STEPS > 0
vec2 lookInto(vec2 p, vec3 v, float lod, float how) {
  vec2 run = v.xz / max(v.y, 0.33) * DEEP * how; float r0 = 1.0, d0 = 1.0, r = 1.0, d = 1.0 - stoneAt(p + run * (1.0 - LEVEL), lod);
  for (int i = 1; i <= STEPS && d > 0.0; i++) { r0 = r; d0 = d; r = 1.0 - float(i) / float(STEPS); d = r - stoneAt(p + run * (r - LEVEL), lod); }
  if (d < 0.0) r = mix(r0, r, d0 / (d0 - d));
  return p + run * (r - LEVEL);
}
#endif
#if SHADE > 0
float sunOn(vec2 p, float h, vec3 sun, float lod) {
  float over = 0.0, up = (1.0 - h) * 0.85; vec2 go = sun.xz / max(sun.y, 0.1) * DEEP;
  for (int i = 1; i <= SHADE; i++) { float k = up * float(i) / float(SHADE); over = max(over, stoneAt(p + go * k, lod) - h - k); }
  return 1.0 - smoothstep(0.0, 0.07, over);
}
#endif
`;

function lin(THREE, r, g, b) { return new THREE.Color().setRGB(r, g, b, THREE.LinearSRGBColorSpace); }

/** Shared uniforms (updated by the layer each frame). */
export function createRailUniforms(THREE) {
  return {
    uSleeperC: { value: new THREE.Vector3(0, 0, 0) }, // centre of the instanced-sleeper disc
    uSleeperR: { value: 0 },                          // its radius (0 = none → painted everywhere)
    uTime: { value: 0 },
    uStones: { value: null },                         // the tile of stones.js (stoneTexture)
  };
}

/** look: { steps, shade } = how often the shader looks for the stone in view and for one before the sun (0 = the stones are only painted on). */
export function createBallastMaterial(THREE, U, look = { steps: 12, shade: 5 }) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.93, metalness: 0 });
  m.defines = { ...m.defines, STEPS: look.steps, SHADE: look.shade };
  m.name = 'rail:ballast';
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec3 aTrack;   // s (m along), offset across (m), kind (0 main, 1 siding, 2 yard, 3 spur, 4 crossover) + 0.5 where the sleepers are of concrete
varying vec3 vTrack; varying vec3 vWp;`)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
vTrack = aTrack; vWp = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform vec3 uSleeperC; uniform float uSleeperR;
varying vec3 vTrack; varying vec3 vWp;
${NOISE}${HEAP}
vec3 gBallastN; float gBallastAO, gBallastSun;`)
      .replace('#include <color_fragment>', /* glsl */`
#include <color_fragment>
{
  float s = vTrack.x, o = vTrack.y, kind = floor(vTrack.z + 0.1), conc = step(0.3, vTrack.z - kind);
  float camD = length(vWp - cameraPosition);
  vec2 wp = vWp.xz;
  // stones
  float px = sqrt(length(dFdx(wp)) * length(dFdy(wp)));   // metres per pixel (footprint area: grazing views keep detail)
  float detail = 1.0 - smoothstep(0.012, 0.045, px), lit = 1.0, h = 1.0;   // stone detail fades out with pixel size
  vec3 mean = vec3(0.172, 0.161, 0.149), col = mean; gBallastN = vec3(0.0);
  if (detail > 0.0) {
    float lod = max(0.0, log2(px * TEXELS)), close = 1.0 - smoothstep(0.008, 0.02, px); vec2 q = wp;
    #if STEPS > 0
    if (close > 0.0) q = lookInto(wp, normalize(cameraPosition - vWp), lod, close);
    #endif
    vec4 t = textureGrad(uStones, q * PER, dFdx(wp) * PER, dFdy(wp) * PER); vec2 lean = t.yz * 2.0 - 1.0; h = t.x;
    #if SHADE > 0 && NUM_DIR_LIGHTS > 0
    if (close > 0.0) lit = mix(1.0, sunOn(q, h, normalize((vec4(directionalLights[0].direction, 0.0) * viewMatrix).xyz), lod), close);
    #endif
    // grey stones, some brown, some fresh and pale; between them dirt and rust
    float n1 = fract(t.w * 47.7), n2 = fract(t.w * 29.3);
    vec3 stone = mix(vec3(0.15, 0.14, 0.128), vec3(0.29, 0.276, 0.257), n1);
    stone = mix(stone, vec3(0.2, 0.145, 0.1), step(0.78, n2) * 0.75);
    stone = mix(stone, vec3(0.38, 0.37, 0.35), step(0.94, fract(t.w * 13.9)) * 0.8);
    stone *= 0.86 + 0.28 * rvn(q * 170.0);
    col = mix(mean, mix(vec3(0.1, 0.08, 0.062), stone, smoothstep(0.12, 0.5, h)), detail);
    gBallastN = vec3(lean.x, 0.0, lean.y) / max(0.35, sqrt(max(0.0, 1.0 - dot(lean, lean)))) * detail;
  }
  // … and a coarser grain takes over, or the bed lies there like smooth sand from 25 m on
  float grain = 0.55 * rvn(wp / 0.13) + 0.45 * rvn(wp / 0.31 + 5.7) - 0.5;
  col *= 1.0 + 1.1 * grain * (1.0 - detail) * (1.0 - smoothstep(0.06, 0.24, px));
  // large-scale variation (fresh vs old ballast, patches)
  float big = rfbm(wp * 0.07 + kind * 3.0);
  col *= 0.82 + 0.36 * big;
  // rust / brake dust between and under the rails, oil in the middle of station tracks
  float rail = 1.0 - smoothstep(0.0, 0.25, abs(abs(o) - ${GAUGE_HALF.toFixed(4)}));
  float inner = 1.0 - smoothstep(0.55, 1.0, abs(o));
  float rustAmt = clamp(0.55 * inner + 0.6 * rail, 0.0, 1.0) * (kind > 1.5 ? 0.75 : 1.0) * (0.6 + 0.6 * rfbm(wp * 0.6));
  col = mix(col, vec3(0.1, 0.07, 0.05), rustAmt * mix(0.4, 0.6, detail));   // far: the grey ballast dominates
  col *= 1.0 - 0.25 * inner * smoothstep(0.55, 0.9, rfbm(wp * 0.3 + 11.0));
  // shoulders: weathered, dirtier, a little green
  float sh = smoothstep(1.6, 2.6, abs(o));
  col = mix(col, vec3(0.13, 0.121, 0.1), sh * 0.5);
  // painted sleepers (outside the instanced disc)
  float far = smoothstep(uSleeperR - 4.0, uSleeperR, length(vWp.xz - uSleeperC.xz));
  if (abs(o) < 1.32 && far > 0.0) {
    float ps = fract(s / 0.6);
    float wS = fwidth(s / 0.6);
    float cov = clamp((0.43 - abs(ps - 0.5) + 0.5 * wS) / max(wS, 1e-4), 0.0, 1.0);
    cov = mix(0.43, cov, clamp(1.0 - wS * 1.5, 0.0, 1.0));   // average when stripes are sub-pixel
    col = mix(col, conc > 0.5 ? vec3(0.32, 0.315, 0.305) : vec3(0.088, 0.073, 0.064), cov * far);
  }
  // painted rails (where the rail meshes have faded)
  float rf = smoothstep(${RAIL_NEAR.toFixed(1)}, ${RAIL_FAR.toFixed(1)}, camD);
  if (rf > 0.0) {
    float wo = fwidth(o);
    float d = abs(abs(o) - ${GAUGE_HALF.toFixed(4)});
    float cov = clamp((0.075 - d) / max(wo, 1e-4) + 0.5, 0.0, 1.0);
    cov = mix(cov, 0.15 / max(wo * 2.0, 0.15), step(0.15, wo));   // sub-pixel: coverage
    col = mix(col, vec3(0.1, 0.064, 0.042), clamp(cov, 0.0, 1.0) * rf);
    float top = clamp((0.03 - d) / max(wo, 1e-4) + 0.5, 0.0, 1.0);
    col = mix(col, vec3(0.42, 0.42, 0.42), top * rf * 0.7);
  }
  diffuseColor.rgb = col;
  gBallastAO = mix(1.0, mix(0.22, 1.0, smoothstep(0.1, 0.72, h)), detail); gBallastSun = lit;
}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
normal = normalize(normal + (viewMatrix * vec4(gBallastN, 0.0)).xyz);`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
reflectedLight.indirectDiffuse *= gBallastAO; reflectedLight.directDiffuse *= gBallastSun;`);
  };
  m.customProgramCacheKey = () => `rail-ballast-4-${look.steps}`;
  return m;
}

/** The stones as a texture: they come out of `data` (stones.js) once; red = height, green and blue = where the face looks, alpha = its number. */
export function stoneTexture(THREE, data) {
  const t = new THREE.DataTexture(data, STONES.size, STONES.size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; t.name = 'rail:stones';
  return t;
}

/** Rails: aShine = 1 on the running surface. Dithered fade RAIL_NEAR → RAIL_FAR. */
export function createRailMaterial(THREE) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, metalness: 0.6 });
  m.name = 'rail:rails';
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute float aShine; varying float vShine; varying vec3 vWp;   // aShine: 1 polished … 0 rusty … −0.8 dark under the head (track.js)`)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
vShine = aShine; vWp = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying float vShine; varying vec3 vWp;
${NOISE}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
{
  float camD = length(vWp - cameraPosition);
  float f = smoothstep(${RAIL_NEAR.toFixed(1)}, ${RAIL_FAR.toFixed(1)}, camD);
  if (rh1(floor(gl_FragCoord.xy)) < f) discard;
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float rn = rfbm(vWp.xz * 2.0);
vec3 rust = mix(vec3(0.068, 0.04, 0.026), vec3(0.128, 0.074, 0.045), rn);
diffuseColor.rgb = mix(rust, vec3(0.74, 0.75, 0.76), max(vShine, 0.0));`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
reflectedLight.indirectDiffuse *= 1.0 + min(vShine, 0.0);                               // the web under the head`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = mix(0.85, 0.2, max(vShine, 0.0));`)
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = mix(0.0, 1.0, max(vShine, 0.0));`);
  };
  m.customProgramCacheKey = () => 'rail-rails-3';
  return m;
}

/** Sleepers, dark ones of wood and pale ones of concrete (by instanceColor); plates, clips and screws painted from the local coordinates. */
export function createSleeperMaterial(THREE) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0 });
  m.name = 'rail:sleepers';
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
varying vec3 vLoc; varying vec3 vWp; varying float vOwn;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
if (instanceColor.r < 0.2) transformed.z = sign(position.z) * 0.13;                     // a beam of wood is as wide everywhere`)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
vLoc = transformed; vWp = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz; vOwn = fract(dot(instanceMatrix[3].xz, vec2(3.71, 5.13)));`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vLoc; varying vec3 vWp; varying float vOwn;
${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  float c = abs(abs(vLoc.x) - ${GAUGE_HALF.toFixed(4)}), top = step(-0.03, vLoc.y), z = vLoc.z + (vLoc.y < -0.001 ? vLoc.y : 0.0), px = length(fwidth(vLoc));
  vec3 iron = vec3(0.062, 0.046, 0.035);
  if (vColor.r < 0.2) {
    // old wood: grey-brown, streaks and cracks along the grain, no two alike; a rolled plate under the rail with a screw at each corner
    float near = 1.0 - smoothstep(0.004, 0.02, px), grain = rvn(vec2(vLoc.x * 2.6 + vOwn * 90.0, z * 85.0 + vOwn * 40.0)), crack = smoothstep(0.7, 0.86, rvn(vec2(vLoc.x * 1.5 + vOwn * 70.0, z * 42.0 + vOwn * 17.0)));
    diffuseColor.rgb *= (0.8 + 0.45 * vOwn) * (1.0 + 0.55 * (grain - 0.5) * near) * (1.0 - 0.6 * crack * near);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.105, 0.075, 0.052), 0.55 * fract(vOwn * 7.3) * rvn(vec2(vLoc.x * 1.1 + vOwn * 30.0, 2.0)));
    float plate = (1.0 - smoothstep(0.16, 0.165 + px, c)) * (1.0 - smoothstep(0.075, 0.08 + px, abs(z))) * top, screw = 1.0 - smoothstep(0.016, 0.02 + px, length(vec2(c - 0.118, abs(z) - 0.045)));
    diffuseColor.rgb = mix(diffuseColor.rgb, iron * (0.8 + 0.5 * rvn(vWp.xz * 60.0)), plate); diffuseColor.rgb = mix(diffuseColor.rgb, iron * 1.9, screw * top * near);
  } else {
    diffuseColor.rgb *= 0.86 + 0.28 * rfbm(vWp.xz * 3.0 + vLoc.xx * 4.0);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05), (1.0 - smoothstep(0.07, 0.10, c)) * top);               // clips and rubber pads
  }
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.1, 0.066, 0.045), (1.0 - smoothstep(0.0, 0.4, c)) * 0.35);       // brake dust beside the rail
}`);
  };
  m.customProgramCacheKey = () => 'rail-sleepers-2';
  return m;
}

/**
 * Structures: vertexColors + aMat (roughness, metalness, kind, aux). kind 1 = platform top (aux = distance from
 * the edge in metres, < 0 = no edge; in place of the roughness: metres along it), 2 = concrete (noise), 3 = fence mesh (alpha-tested diamond wire),
 * 4 = coping, 5 = course of brown stone at the side of a platform (aux = metres along it), 0 = plain.
 */
export function createStructMaterial(THREE) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.7, metalness: 0, side: THREE.FrontSide });
  m.name = 'rail:struct';
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec4 aMat; varying vec4 vMat; varying vec3 vWp;`)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
vMat = aMat; vWp = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec4 vMat; varying vec3 vWp;
${NOISE}`)
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
float kind = vMat.z;
float px = length(fwidth(vWp));
if (kind > 0.5 && kind < 1.5) {
  // platform top (photos of 2011, 2015 and 2019): from the edge 14 cm of pale coping, worn asphalt, a dark seam, from 0.66 to 1.03 m the white line with six ribs, a gap in it every 1.07 m, asphalt
  float e = vMat.w;
  float n = rfbm(vWp.xz * 1.3), n2 = rvn(vWp.xz * 31.0);
  vec3 asph = vec3(0.155, 0.155, 0.15) * (0.85 + 0.3 * n) * (0.92 + 0.16 * n2 * (1.0 - smoothstep(0.004, 0.02, px)));
  asph = mix(asph, vec3(0.09, 0.09, 0.09), smoothstep(0.6, 0.8, rfbm(vWp.xz * 0.21 + 5.0)) * 0.6); // patches
  vec3 col = asph;
  if (e >= 0.0) {
    float we = fwidth(e) + 1e-4;
    #define BAND(a, b) (smoothstep(a - 0.5 * we, a + 0.5 * we, e) * (1.0 - smoothstep(b - 0.5 * we, b + 0.5 * we, e)))
    float s = vMat.x, ws = fwidth(s) + 1e-4;
    col = mix(col, asph * 1.3 + 0.012, 1.0 - smoothstep(0.52, 0.54, e)); col = mix(col, vec3(0.05, 0.053, 0.058), BAND(0.53, 0.66) * 0.85);
    float joint = (1.0 - smoothstep(0.006, 0.006 + ws, abs(fract(s / 3.9) - 0.5) * 3.9)) * min(1.0, 0.012 / ws);
    col = mix(col, vec3(0.4, 0.37, 0.315) * (0.84 + 0.28 * rvn(vWp.xz * 7.0)) * (1.0 - 0.6 * joint), 1.0 - smoothstep(0.14 - 0.5 * we, 0.14 + 0.5 * we, e));
    float rq = (e - 0.66) / 0.0617, rw = fwidth(rq), rib = mix(smoothstep(0.14 - rw, 0.2 + rw, abs(fract(rq) - 0.5)), 0.6, smoothstep(0.3, 0.8, rw)); // (six ribs, five grooves)
    float gap = (1.0 - smoothstep(0.012, 0.012 + ws, abs(fract(s / 1.07) - 0.5) * 1.07)) * min(1.0, 0.024 / ws);
    vec3 white = vec3(0.62, 0.61, 0.58) * (0.84 + 0.2 * n) * (1.0 - 0.3 * smoothstep(0.55, 0.9, rvn(vWp.xz * 12.0)));
    col = mix(col, mix(white, asph * 1.5, 0.75 * max(rib, gap)), BAND(0.66, 1.03));
  }
  diffuseColor.rgb = col;
} else if (kind > 1.5 && kind < 2.5) {
  float n = rfbm(vWp.xz * 0.9 + vWp.y * 0.7);
  diffuseColor.rgb *= 0.82 + 0.3 * n;
  diffuseColor.rgb *= 1.0 - 0.25 * smoothstep(0.55, 0.85, rfbm(vec2(vWp.x + vWp.z, vWp.y) * 0.8)); // streaks
} else if (kind > 4.5) {
  // old edge of the platform: blocks of brown stone, about 1.2 m long, pale mortar between them, dust on what lies level
  float s = vMat.w / 1.2 + 0.3 * rvn(vec2(floor(vMat.w / 6.0), 1.0)), k = floor(s), ws = fwidth(vMat.w) + 1e-4, mortar = (1.0 - smoothstep(0.014, 0.014 + ws, min(fract(s), 1.0 - fract(s)) * 1.2)) * min(1.0, 0.028 / ws);
  vec2 q = vec2(vMat.w, vWp.y + dot(vWp.xz, vec2(0.6, 0.8))); float pits = smoothstep(0.62, 0.8, rvn(q * 95.0)) * (1.0 - smoothstep(0.004, 0.012, px));
  diffuseColor.rgb *= (0.8 + 0.42 * rh1(vec2(k, 5.0))) * (0.72 + 0.62 * rfbm(q * 38.0)) * (0.82 + 0.4 * rfbm(q * vec2(2.3, 7.0))) * (1.0 - 0.4 * pits);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.27, 0.235, 0.19), 0.75 * mortar * (0.5 + 0.5 * rvn(vec2(vMat.w * 9.0, vWp.y * 9.0))));
} else if (kind > 3.5) {
  // coping: pieces of pale concrete 3.9 m long, stains that run down from the edge
  float s = vMat.w, ws = fwidth(s) + 1e-4, joint = (1.0 - smoothstep(0.006, 0.006 + ws, abs(fract(s / 3.9) - 0.5) * 3.9)) * min(1.0, 0.012 / ws);
  float stain = smoothstep(0.5, 0.95, rvn(vec2(s * 9.0, vWp.y * 1.5))) * (1.0 - smoothstep(0.02, 0.1, px));
  diffuseColor.rgb *= (0.92 + 0.14 * rh1(vec2(floor(s / 3.9 + 0.5), 3.0))) * (0.86 + 0.26 * rfbm(vec2(s * 0.9, vWp.y * 3.0))) * (1.0 - 0.28 * stain) * (1.0 - 0.65 * joint);
} else if (kind > 2.5) {
  // chain-link fence: alpha-tested diamond wire grid in the (along, y) plane
  vec2 q = vec2(vMat.w, vWp.y) / 0.06;
  vec2 g = abs(fract(vec2(q.x + q.y, q.x - q.y) * 0.5) - 0.5);
  float wire = 1.0 - smoothstep(0.0, 0.08 + fwidth(q.x) * 0.5, min(g.x, g.y));
  float cov = mix(wire, 0.28, smoothstep(0.02, 0.06, px));
  if (cov < 0.5 - 0.35 * smoothstep(0.02, 0.06, px)) discard;
}`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = kind > 0.5 && kind < 1.5 ? 0.85 : vMat.x;`)
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = vMat.y;`);
  };
  m.customProgramCacheKey = () => 'rail-struct-2';
  return m;
}

/** Overhead wires: ribbons widened to ≥ WIRE_MIN_PX pixels, coverage → alpha (no shimmer). */
export const WIRE_MIN_PX = 1.2;
export function createWireMaterial(THREE) {
  const m = new THREE.MeshStandardMaterial({
    color: lin(THREE, 0.05, 0.045, 0.04), roughness: 0.4, metalness: 0.6, transparent: true, depthWrite: false,
  });
  m.name = 'rail:wires';
  const uPx = { value: 0.001 };
  m.userData.uPx = uPx;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uPx = uPx;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec4 wire; uniform float uPx; varying float vCov;`)
      .replace('#include <beginnormal_vertex>', /* glsl */`
vec3 wT = normalize(wire.xyz);
vec3 wC = cameraPosition - position;
float wD = length(wC);
vec3 wS = cross(wT, wC); float wSl = length(wS);
wS = wSl > 1e-5 ? wS / wSl : vec3(1.0, 0.0, 0.0);
vec3 wF = normalize(cross(wS, wT));
float wR = abs(wire.w);
float wHw = max(wR, 0.5 * ${WIRE_MIN_PX.toFixed(2)} * wD * uPx);
vCov = min(1.0, 1.6 * wR / wHw) * (1.0 - smoothstep(900.0, 1400.0, wD));
if (vCov < 0.025) wHw = 0.0;
float wSide = sign(wire.w);
vec3 objectNormal = normalize(wF * 0.55 + wS * wSide * 0.84);`)
      .replace('#include <begin_vertex>', 'vec3 transformed = position + wS * wSide * wHw;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vCov;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= vCov;');
  };
  m.customProgramCacheKey = () => 'rail-wires-1';
  return m;
}
