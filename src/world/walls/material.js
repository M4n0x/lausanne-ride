// What years of weather do to a retaining wall (w15): damp streaks under the coping, moss at the foot, joints and
// drain holes in the concrete, ivy hanging from the top or climbing on some stretches. A patch on the two wall
// materials; the geometry only adds aWall (buildWallArrays). Owner: walls.
//
// aWall = (m above the ground at the foot, m below the top, the wall's seed); y < 0: a coping, a cap or a tunnel.
export const WALL_KEY = 'walls-weather-4';

const COMMON = /* glsl */ `
varying vec3 vWall;
uniform float uTile, uConcrete;
float wH(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float wN(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wH(i), wH(i + vec2(1, 0)), f.x), mix(wH(i + vec2(0, 1)), wH(i + vec2(1, 1)), f.x), f.y);
}
// one turned leaf per 8 cm cell, the highest of the four near ones on top: light, height (as in ground-shader.js gIvy)
vec2 wLeaf(vec2 p, float pw) {
  float a = 1.0 - smoothstep(0.03, 0.07, pw);
  if (a <= 0.0) return vec2(0.8, 0.5);
  p = mat2(0.8, 0.6, -0.6, 0.8) * p * 12.5;
  vec2 c0 = floor(p - 0.5), o = vec2(0.34, 0.0);
  for (int k = 0; k < 4; k++) {
    vec2 c = c0 + vec2(k & 1, k >> 1);
    float r = wH(c), r2 = fract(r * 37.7), t = r * 41.0, z = 0.3 + 0.7 * r2;
    vec2 d = p - c - 0.5 - (vec2(r, fract(r * 91.3)) - 0.5) * 0.7;
    vec2 q = vec2(cos(t) * d.x + sin(t) * d.y, cos(t) * d.y - sin(t) * d.x);
    float e = max(abs(q.x) * 1.1 + q.y * 0.5, -q.y * 1.15 + abs(q.x) * 0.25);
    if (e < 0.5 && z > o.y) o = vec2((0.62 + 0.62 * r2) * (0.92 + q.x * 0.7) * (1.0 - 0.35 * smoothstep(0.34, 0.5, e)), z);
  }
  return mix(vec2(0.8, 0.5), o, a);
}
// clumps of leaves: three layers turned against each other, the finer ones pushed about by the coarser. (w17: one straight layer
// showed its cells across a street, squares of 70 cm)
float wTuft(vec2 p, float pw) {
  float a = wN(mat2(0.8, 0.6, -0.6, 0.8) * p * 1.3 + 20.0), b = wN(mat2(0.36, 0.93, -0.93, 0.36) * p * 3.1 + a * 1.6);
  float c = mix(0.5, wN(mat2(0.6, -0.8, 0.8, 0.6) * p * 7.7 + b * 1.3), 1.0 - smoothstep(0.05, 0.16, pw));
  return smoothstep(0.14, 0.86, a * 0.40 + b * 0.34 + c * 0.26);
}
float gWallIvy = 0.0, gWallBump = 0.0, gWallDamp = 0.0;
`;

const COLOUR = /* glsl */ `
if (vWall.y > -0.5) {
  vec2 wp = vec2(vMapUv.x * uTile + vWall.z, vWall.x);
  float up = vWall.x, dn = vWall.y, pw = length(fwidth(wp)) * 0.7;
  float n1 = wN(wp * vec2(0.21, 0.27)), n2 = wN(wp * vec2(1.9, 0.16) + 7.0), n3 = wN(wp * vec2(7.0, 0.45) + 3.0), n4 = wN(wp * 2.7);
  vec3 c = diffuseColor.rgb;
  c *= 0.80 + 0.40 * n1;                                        // no two stretches alike: hides the texture's repeat
  // water runs down from the coping
  float run = smoothstep(0.42, 0.80, n2 * 0.62 + n3 * 0.38);
  float damp = run * (0.30 + 0.70 * exp(-dn * 0.4)) * 0.62;
  damp = max(damp, 0.55 * (1.0 - smoothstep(0.0, 0.9 + n1 * 0.9, up)) * (0.55 + 0.45 * n4));
  if (uConcrete > 0.5) { // pours of 5.2 m, a joint between them; a drain hole with its stain in every half of one
    float jx = abs(fract(wp.x / 5.2) - 0.5) * 5.2, near = 1.0 - smoothstep(0.02, 0.09, pw);
    float line = 1.0 - smoothstep(0.012, 0.022 + pw, jx);
    float lift = 1.0 - smoothstep(0.008, 0.016 + pw, abs(fract(dn / 2.6 + 0.02) - 0.02) * 2.6);
    c *= 1.0 - (0.45 * line + 0.22 * lift) * near;
    vec2 hq = vec2((fract(wp.x / 2.6 + 0.25) - 0.5) * 2.6, up - 0.62);
    float hole = 1.0 - smoothstep(0.04, 0.05 + pw, length(hq));
    float stain = (1.0 - smoothstep(0.02, 0.10 + 0.12 * n4, abs(hq.x))) * step(hq.y, 0.0) * smoothstep(-0.62, -0.05, hq.y);
    c *= 1.0 - 0.85 * hole * near;
    damp = max(damp, 0.5 * stain * step(0.4, wH(vec2(floor(wp.x / 2.6 + 0.25), 3.0))));
  }
  c = mix(c, c * vec3(0.42, 0.44, 0.40), damp);
  // moss: green where it stays damp
  float moss = smoothstep(0.52, 0.80, n4 * 0.5 + n1 * 0.35 + damp * 0.75) * (0.35 + 0.65 * (1.0 - smoothstep(0.0, 1.6, min(up, dn))));
  c = mix(c, vec3(0.085, 0.105, 0.045) * (0.7 + 0.6 * n4), moss * 0.55);
  // ivy: whole stretches of some walls, hanging over the top or grown up from the foot, with a ragged edge
  float grow = wN(vec2(wp.x * 0.075, vWall.z)), hang = wN(vec2(wp.x * 0.42, 11.0 + vWall.z)), H = up + dn;
  float reach = vWall.z < -500.0 ? 0.0 : vWall.z > 500.0 ? 1.1 : max(0.0, grow - 0.60) * 5.0 * (0.45 + hang);     // share of the wall's height (index.js IVY)
  float edge = wN(vec2(vWall.z, 5.0)) > 0.4 ? 1.0 - dn / max(H, 0.5) : 1.0 - up / max(H, 0.5);
  float cover = edge - (1.0 - reach) + (n4 - 0.5) * 0.34 + (n3 - 0.5) * 0.10 + (wN(wp * 9.0) - 0.5) * 0.07;
  float ivy = reach > 0.0 ? smoothstep(0.0, 0.03 + pw * 0.2, cover) : 0.0;
  if (ivy > 0.0 || cover > -0.12) {
    c *= 1.0 - 0.45 * smoothstep(-0.12, 0.0, cover);            // the wall in the shade beside the leaves
    vec2 leaf = wLeaf(wp, pw);
    float tuft = wTuft(wp, pw);
    vec3 lc = mix(vec3(0.024, 0.056, 0.014), vec3(0.070, 0.116, 0.027), smoothstep(0.05, 0.95, tuft * 0.45 + n1 * 0.55)) * leaf.x * (0.66 + 0.60 * tuft);
    c = mix(c, lc, ivy);
    gWallBump = ivy * (0.05 + tuft * 0.16 + leaf.y * min(0.012, pw * 0.5)); // (a slope of 0.5 at most between two leaves)
  }
  gWallIvy = ivy; gWallDamp = max(damp, moss * 0.5);
  diffuseColor.rgb = c;
}
`;

// the leaves have no use for the stone's normal map; their own relief comes from the height above
const NORMAL = /* glsl */ `
if (gWallIvy > 0.0) {
  vec3 base = normalize(mix(normal, nonPerturbedNormal, gWallIvy));
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
  vec3 r1 = cross(sy, base), r2 = cross(base, sx);
  float det = dot(sx, r1) * faceDirection, hx = dFdx(gWallBump), hy = dFdy(gWallBump);
  float lim = 0.7 / max(length(vec2(hx, hy)) / max(min(length(sx), length(sy)), 1e-5), 0.7); // no steeper than 0.7
  normal = normalize(abs(det) * base - sign(det) * lim * (hx * r1 + hy * r2));
}
`;

/** Patch a wall material. The program is the same for both (stone, concrete), before and after the maps arrive. */
export function weather(material, { tile, concrete }) {
  material.onBeforeCompile = (sh) => {
    sh.uniforms.uTile = { value: tile };
    sh.uniforms.uConcrete = { value: concrete ? 1 : 0 };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aWall;\nvarying vec3 vWall;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWall = aWall;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${COMMON}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${COLOUR}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor * (1.0 - 0.25 * gWallDamp), 0.86, gWallIvy);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${NORMAL}`);
  };
  material.customProgramCacheKey = () => WALL_KEY;
  return material;
}
