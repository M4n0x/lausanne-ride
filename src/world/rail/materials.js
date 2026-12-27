// Rail materials: PBR (MeshStandardMaterial + onBeforeCompile), procedural detail, distance LOD. Owner: rail agent.
//
// - ballast: Voronoi stones (5 cm, grey limestone/granite mix) with crevice AO and domed normals near the camera,
//   brake-dust rust between and under the rails; far away the sleepers and the two rails are *painted* (anti-
//   aliased with fwidth) where the instanced sleepers / rail meshes have faded out → LOD to ~1 km, no shimmer.
// - rails: steel, polished running surface, rusty web and foot; dithered out beyond RAIL_FAR.
// - sleepers: B 70 concrete with fastening clips painted on; wooden ones (old sidings) by instance colour.
// - struct: platforms (asphalt, granite edge, white safety line + tactile strip), decks, masts, portals,
//   buffer stops, fences — vertex colour + per-vertex roughness/metalness + a `kind` for procedural detail.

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
// Voronoi: x = F1, y = F2 - F1, zw = cell id
vec4 rvor(vec2 p, out vec2 toC) {
  vec2 i = floor(p), f = fract(p);
  float d1 = 9.0, d2 = 9.0; vec2 id = vec2(0.0); toC = vec2(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y));
    vec2 o = g + 0.15 + 0.7 * rh2(i + g) - f;
    float d = dot(o, o);
    if (d < d1) { d2 = d1; d1 = d; id = i + g; toC = o; } else if (d < d2) d2 = d;
  }
  d1 = sqrt(d1); d2 = sqrt(d2);
  return vec4(d1, d2 - d1, id);
}
`;

function lin(THREE, r, g, b) { return new THREE.Color().setRGB(r, g, b, THREE.LinearSRGBColorSpace); }

/** Shared uniforms (updated by the layer each frame). */
export function createRailUniforms(THREE) {
  return {
    uSleeperC: { value: new THREE.Vector3(0, 0, 0) }, // centre of the instanced-sleeper disc
    uSleeperR: { value: 0 },                          // its radius (0 = none → painted everywhere)
    uTime: { value: 0 },
  };
}

export function createBallastMaterial(THREE, U) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.93, metalness: 0 });
  m.name = 'rail:ballast';
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec3 aTrack;   // s (m along), offset across (m), kind (0 main, 1 siding, 2 yard, 3 spur, 4 crossover)
varying vec3 vTrack; varying vec3 vWp;`)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
vTrack = aTrack; vWp = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform vec3 uSleeperC; uniform float uSleeperR;
varying vec3 vTrack; varying vec3 vWp;
${NOISE}
vec3 gBallastN; float gBallastAO;`)
      .replace('#include <color_fragment>', /* glsl */`
#include <color_fragment>
{
  float s = vTrack.x, o = vTrack.y, kind = vTrack.z;
  float camD = length(vWp - cameraPosition);
  vec2 wp = vWp.xz;
  // stones
  float px = sqrt(length(dFdx(wp)) * length(dFdy(wp)));   // metres per pixel (footprint area: grazing views keep detail)
  vec2 toC;
  vec4 v = rvor(wp / 0.048, toC);
  // angular stones: per-stone tone + facet tilt, narrow dark gaps, a finer second scale for chips
  vec2 toC2;
  vec4 v2 = rvor(wp / 0.021 + 7.3, toC2);
  float stoneT = rh1(v.zw);
  vec3 stone = mix(vec3(0.115, 0.11, 0.1), vec3(0.235, 0.225, 0.205), stoneT);
  stone = mix(stone, vec3(0.17, 0.115, 0.075), step(0.8, rh1(v.zw + 3.1)) * 0.8);   // rust-brown stones
  stone = mix(stone, vec3(0.30, 0.29, 0.27), step(0.94, rh1(v.zw + 8.7)) * 0.7);    // fresh pale ones
  stone *= 0.85 + 0.3 * rh1(v2.zw);
  vec2 tilt = rh2(v.zw + 1.7) - 0.5;
  float facet = 0.8 + 0.45 * clamp(0.5 + dot(tilt, vec2(-0.55, 0.8)) + 0.25 * dot(toC, vec2(0.5, -0.7)), 0.0, 1.0);
  float crev = smoothstep(0.0, 0.07, v.y);
  float detail = 1.0 - smoothstep(0.01, 0.045, px);   // stone detail fades out with pixel size
  vec3 mean = vec3(0.14, 0.132, 0.12);
  vec3 col = mix(mean, stone * mix(1.0, facet, 0.6) * mix(0.45, 1.0, crev), detail);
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
  col = mix(col, vec3(0.11, 0.065, 0.04), rustAmt * mix(0.32, 0.65, detail));   // far: the grey ballast dominates
  col *= 1.0 - 0.25 * inner * smoothstep(0.55, 0.9, rfbm(wp * 0.3 + 11.0));
  // shoulders: weathered, dirtier, a little green
  float sh = smoothstep(1.6, 2.6, abs(o));
  col = mix(col, vec3(0.10, 0.095, 0.075), sh * 0.5);
  // painted sleepers (outside the instanced disc)
  float far = smoothstep(uSleeperR - 4.0, uSleeperR, length(vWp.xz - uSleeperC.xz));
  if (abs(o) < 1.32 && far > 0.0) {
    float ps = fract(s / 0.6);
    float wS = fwidth(s / 0.6);
    float cov = clamp((0.43 - abs(ps - 0.5) + 0.5 * wS) / max(wS, 1e-4), 0.0, 1.0);
    cov = mix(0.43, cov, clamp(1.0 - wS * 1.5, 0.0, 1.0));   // average when stripes are sub-pixel
    col = mix(col, kind > 1.5 ? vec3(0.07, 0.055, 0.045) : vec3(0.15, 0.142, 0.128), cov * far);
  }
  // painted rails (where the rail meshes have faded)
  float rf = smoothstep(${RAIL_NEAR.toFixed(1)}, ${RAIL_FAR.toFixed(1)}, camD);
  if (rf > 0.0) {
    float wo = fwidth(o);
    float d = abs(abs(o) - ${GAUGE_HALF.toFixed(4)});
    float cov = clamp((0.075 - d) / max(wo, 1e-4) + 0.5, 0.0, 1.0);
    cov = mix(cov, 0.15 / max(wo * 2.0, 0.15), step(0.15, wo));   // sub-pixel: coverage
    col = mix(col, vec3(0.20, 0.13, 0.09), clamp(cov, 0.0, 1.0) * rf);
    float top = clamp((0.03 - d) / max(wo, 1e-4) + 0.5, 0.0, 1.0);
    col = mix(col, vec3(0.42, 0.42, 0.42), top * rf * 0.7);
  }
  diffuseColor.rgb = col;
  gBallastAO = mix(1.0, mix(0.6, 1.0, crev), detail);
  vec3 dn = vec3(tilt.x * 1.1 - toC.x * 0.4, 0.0, tilt.y * 1.1 - toC.y * 0.4) * detail;
  gBallastN = dn;
}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
normal = normalize(normal + (viewMatrix * vec4(gBallastN, 0.0)).xyz);`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
reflectedLight.indirectDiffuse *= gBallastAO; reflectedLight.directDiffuse *= mix(1.0, gBallastAO, 0.5);`);
  };
  m.customProgramCacheKey = () => 'rail-ballast-2';
  return m;
}

/** Rails: aShine = 1 on the running surface. Dithered fade RAIL_NEAR → RAIL_FAR. */
export function createRailMaterial(THREE) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, metalness: 0.6 });
  m.name = 'rail:rails';
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute float aShine; varying float vShine; varying vec3 vWp;`)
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
vec3 rust = mix(vec3(0.13, 0.065, 0.035), vec3(0.22, 0.11, 0.06), rn);
diffuseColor.rgb = mix(rust, vec3(0.62, 0.62, 0.60), vShine);`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = mix(0.85, 0.22, vShine);`)
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = mix(0.15, 1.0, vShine);`);
  };
  m.customProgramCacheKey = () => 'rail-rails-1';
  return m;
}

/** Concrete sleepers (instanceColor tints wood/concrete); clips painted from the local x coordinate. */
export function createSleeperMaterial(THREE) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0 });
  m.name = 'rail:sleepers';
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
varying vec3 vLoc; varying vec3 vWp;`)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
vLoc = position; vWp = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vLoc; varying vec3 vWp;
${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  float n = rfbm(vWp.xz * 3.0 + vLoc.xx * 4.0);
  diffuseColor.rgb *= 0.8 + 0.35 * n;
  // fastening clips + rubber pads at the rails (dark), dust towards the middle
  float c = abs(abs(vLoc.x) - ${GAUGE_HALF.toFixed(4)});
  float clip = 1.0 - smoothstep(0.07, 0.10, c);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.05, 0.05), clip * step(-0.03, vLoc.y));
  diffuseColor.rgb *= mix(1.0, 0.75, smoothstep(0.6, 0.0, abs(vLoc.x)) * 0.5);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.09, 0.05), (1.0 - smoothstep(0.0, 0.35, c)) * 0.35);
}`);
  };
  m.customProgramCacheKey = () => 'rail-sleepers-1';
  return m;
}

/**
 * Structures: vertexColors + aMat (roughness, metalness, kind). kind 1 = platform top (aux = distance from
 * the edge in metres, < 0 = no edge), 2 = concrete (noise), 3 = fence mesh (alpha-tested diamond wire), 0 = plain.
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
  // platform top: asphalt, granite edge stones, white line + tactile strip (SBB)
  float e = vMat.w;
  float n = rfbm(vWp.xz * 1.3), n2 = rvn(vWp.xz * 31.0);
  vec3 asph = vec3(0.155, 0.155, 0.15) * (0.85 + 0.3 * n) * (0.92 + 0.16 * n2 * (1.0 - smoothstep(0.004, 0.02, px)));
  asph = mix(asph, vec3(0.09, 0.09, 0.09), smoothstep(0.6, 0.8, rfbm(vWp.xz * 0.21 + 5.0)) * 0.6); // patches
  vec3 col = asph;
  if (e >= 0.0) {
    float we = fwidth(e) + 1e-4;
    float edge = 1.0 - smoothstep(0.34, 0.34 + we, e);                      // granite edge stones
    float joint = step(0.985, fract(dot(vWp.xz, vec2(0.7071)) * 1.0)) * (1.0 - smoothstep(0.0, 0.02, px));
    vec3 granite = vec3(0.36, 0.355, 0.34) * (0.85 + 0.25 * rvn(vWp.xz * 9.0));
    col = mix(col, granite * (1.0 - 0.5 * joint), edge);
    float line = smoothstep(0.80, 0.80 + we, e) * (1.0 - smoothstep(0.92, 0.92 + we, e)); // white line
    float tact = smoothstep(0.98, 0.98 + we, e) * (1.0 - smoothstep(1.58, 1.58 + we, e)); // tactile strip
    float rq = e * 16.6, rw = fwidth(rq);
    float rp = mix(smoothstep(0.45 - rw, 0.55 + rw, fract(rq)), 0.5, smoothstep(0.3, 0.8, rw));
    vec3 white = vec3(0.62, 0.62, 0.6) * (0.88 + 0.12 * n);
    col = mix(col, white, line);
    col = mix(col, mix(asph * 1.6, white * 0.85, mix(0.35, 1.0, rp)), tact * 0.95);
  }
  diffuseColor.rgb = col;
} else if (kind > 1.5 && kind < 2.5) {
  float n = rfbm(vWp.xz * 0.9 + vWp.y * 0.7);
  diffuseColor.rgb *= 0.82 + 0.3 * n;
  diffuseColor.rgb *= 1.0 - 0.25 * smoothstep(0.55, 0.85, rfbm(vec2(vWp.x + vWp.z, vWp.y) * 0.8)); // streaks
} else if (kind > 2.5) {
  // chain-link fence: alpha-tested diamond wire grid in the (along, y) plane
  vec2 q = vec2(vMat.w, vWp.y) / 0.06;
  vec2 g = abs(fract(vec2(q.x + q.y, q.x - q.y) * 0.5) - 0.5);
  float wire = 1.0 - smoothstep(0.0, 0.08 + fwidth(q.x) * 0.5, min(g.x, g.y));
  float cov = mix(wire, 0.28, smoothstep(0.02, 0.06, px));
  if (cov < 0.5 - 0.35 * smoothstep(0.02, 0.06, px)) discard;
}`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = vMat.x;`)
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = vMat.y;`);
  };
  m.customProgramCacheKey = () => 'rail-struct-1';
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
