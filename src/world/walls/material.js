// What years of weather do to a retaining wall (w15): damp streaks under the coping, moss at the foot, joints and
// drain holes, ivy hanging from the top or climbing on some stretches, small plants in the joints of the stone (w20). A patch on
// the three wall materials (BLOCKS, CONCRETE, RUBBLE); the geometry only adds aWall (buildWallArrays). Owner: walls.
//
// aWall = (m above the ground at the foot, m below the top, the wall's seed); y < 0: a coping (x = 1), a cap or a tunnel (x = 0).
import { ShaderChunk } from 'three';

export const WALL_KEY = 'walls-weather-6';
/** What a wall is made of, `m` in walls.json.gz (pipeline/walls/stone.py): cut blocks, concrete, squared rubble in courses. */
export const BLOCKS = 0, CONCRETE = 1, RUBBLE = 2;

const COMMON = /* glsl */ `
varying vec3 vWall;
uniform float uTile;
uniform int uKind;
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
float gSeed = 0.0, gCode = 0.0; bool gPlaster = false; // of vWall.z: the wall's own number, how green it is, under plaster (index.js seed)
float gWallIvy = 0.0, gWallBump = 0.0, gWallDamp = 0.0;
vec2 gWallUv, gWallDx, gWallDy;
`;

// The stones of a repeat end at its upper and lower edge: every repeat is pushed sideways by a length of its own, so that no stone comes back
// right above itself (w20). A coping is a row of plain slabs: the map's mean colour, far down its mip levels.
const MAP = /* glsl */ `
gCode = floor((vWall.z + 2.0) / 1000.0); gSeed = vWall.z - 1000.0 * gCode; gPlaster = uKind == 1 && gSeed > 98.0;
gWallUv = vMapUv; gWallDx = dFdx(vMapUv); gWallDy = dFdy(vMapUv);
bool wallSlab = uKind != 1 && vWall.y < -0.5 && vWall.x > 0.5;
if (uKind != 1) gWallUv.x += wH(vec2(floor(vMapUv.y), floor(vWall.z + 0.5) + 17.0));
if (wallSlab) { gWallDx = vec2(1.0, 0.0); gWallDy = vec2(0.0, 1.0); }
if (gPlaster) { gWallDx = vec2(0.2, 0.0); gWallDy = vec2(0.0, 0.2); } // no shutter boards under plaster (w19)
diffuseColor *= textureGrad(map, gWallUv, gWallDx, gWallDy);
`;
const sampled = (chunk, map, uv) => {
  const from = `texture2D( ${map}, ${uv} )`, code = ShaderChunk[chunk];
  if (!code.includes(from)) throw new Error(`walls: ${chunk} has no ${from}`);
  return code.replace(from, `textureGrad( ${map}, gWallUv, gWallDx, gWallDy )`);
};

const COLOUR = /* glsl */ `
if (wallSlab) { // slabs of 1.25 m, a joint between them, grey with dirt and lichen
  vec2 sp = vec2(vMapUv.x, vMapUv.y) * uTile;
  float pw = length(fwidth(sp)) * 0.7, jx = abs(fract(sp.x / 1.25) - 0.5) * 1.25, one = wH(vec2(floor(sp.x / 1.25 + 0.5), vWall.z));
  diffuseColor.rgb *= (0.98 + 0.26 * one) * (0.78 + 0.32 * wN(sp * vec2(2.3, 5.0)) + 0.22 * wN(sp * 17.0) * (1.0 - smoothstep(0.03, 0.09, pw)));
  diffuseColor.rgb *= 1.0 - 0.5 * (1.0 - smoothstep(0.003, 0.008 + pw, jx)) * (1.0 - smoothstep(0.02, 0.12, pw));
} else if (vWall.y > -0.5) {
  vec2 wp = vec2(vMapUv.x * uTile + gSeed, vWall.x);
  float up = vWall.x, dn = vWall.y, pw = length(fwidth(wp)) * 0.7;
  float n1 = wN(wp * vec2(0.21, 0.27)), n2 = wN(wp * vec2(1.9, 0.16) + 7.0), n3 = wN(wp * vec2(7.0, 0.45) + 3.0), n4 = wN(wp * 2.7);
  vec3 c = diffuseColor.rgb;
  c *= 0.80 + 0.40 * n1;                                        // no two stretches alike: hides the texture's repeat
  // water runs down from the coping
  float run = smoothstep(0.42, 0.80, n2 * 0.62 + n3 * 0.38);
  float damp = run * (0.30 + 0.70 * exp(-dn * 0.4)) * 0.62;
  damp = max(damp, 0.55 * (1.0 - smoothstep(0.0, 0.9 + n1 * 0.9, up)) * (0.55 + 0.45 * n4));
  if (gPlaster) c *= 0.93 + 0.14 * wN(wp * 31.0) * (1.0 - smoothstep(0.015, 0.05, pw)) + 0.07 * smoothstep(0.015, 0.05, pw); // the grain of roughcast
  else if (uKind == 1) { // pours of 5.2 m, a joint between them; a drain hole with its stain in every half of one
    float jx = abs(fract(wp.x / 5.2) - 0.5) * 5.2, near = 1.0 - smoothstep(0.02, 0.09, pw);
    float line = 1.0 - smoothstep(0.012, 0.022 + pw, jx);
    float lift = 1.0 - smoothstep(0.008, 0.016 + pw, abs(fract(dn / 2.6 + 0.02) - 0.02) * 2.6);
    c *= 1.0 - (0.45 * line + 0.22 * lift) * near;
    vec2 hq = vec2((fract(wp.x / 2.6 + 0.25) - 0.5) * 2.6, up - 0.62);
    float hole = 1.0 - smoothstep(0.04, 0.05 + pw, length(hq));
    float stain = (1.0 - smoothstep(0.02, 0.10 + 0.12 * n4, abs(hq.x))) * step(hq.y, 0.0) * smoothstep(-0.62, -0.05, hq.y);
    c *= 1.0 - 0.85 * hole * near;
    damp = max(damp, 0.5 * stain * step(0.4, wH(vec2(floor(wp.x / 2.6 + 0.25), 3.0))));
  } else if (pw < 0.05 && up + dn > 1.7) { // a slot to let the water out, every 3.2 m in rows of 2.4 m, some missing
    float row = max(0.0, floor((up - 0.55) / 2.4 + 0.5)), hx = wp.x / 3.2 + 0.37 * row, some = step(0.45, wH(vec2(floor(hx), row + 41.0)));
    vec2 hq = vec2((fract(hx) - 0.5) * 3.2, up - 0.55 - 2.4 * row);
    float slot = (1.0 - smoothstep(0.030, 0.036 + pw, abs(hq.x))) * (1.0 - smoothstep(0.052, 0.058 + pw, abs(hq.y))) * some * step(0.35, dn);
    float stain = (1.0 - smoothstep(0.02, 0.07 + 0.10 * n4, abs(hq.x))) * step(hq.y, 0.0) * smoothstep(-0.9, -0.05, hq.y) * some;
    c *= 1.0 - 0.9 * slot * (1.0 - smoothstep(0.02, 0.05, pw));
    damp = max(damp, 0.4 * stain);
  }
  c = mix(c, c * vec3(0.42, 0.44, 0.40), damp);
  // moss: green where it stays damp
  float moss = smoothstep(0.52, 0.80, n4 * 0.5 + n1 * 0.35 + damp * 0.75) * (0.35 + 0.65 * (1.0 - smoothstep(0.0, 1.6, min(up, dn))));
  c = mix(c, vec3(0.085, 0.105, 0.045) * (0.7 + 0.6 * n4), moss * 0.55);
  // ivy: whole stretches of some walls, hanging over the top or grown up from the foot, with a ragged edge
  float grow = wN(vec2(wp.x * 0.075, gSeed)), hang = wN(vec2(wp.x * 0.42, 11.0 + gSeed)), H = up + dn;
  float reach = gCode < -0.5 ? 0.0 : gCode > 1.5 ? (gCode - 2.0) * 0.1 * (0.55 + 0.9 * hang) : gCode > 0.5 ? 1.1 : max(0.0, grow - 0.60) * 5.0 * (0.45 + hang);     // share of the wall's height (index.js IVY)
  float edge = gCode > 1.5 || wN(vec2(gSeed, 5.0)) > 0.4 ? 1.0 - dn / max(H, 0.5) : 1.0 - up / max(H, 0.5);
  float cover = edge - (1.0 - reach) + (n4 - 0.5) * 0.34 + (n3 - 0.5) * 0.10 + (wN(wp * 9.0) - 0.5) * 0.07;
  float ivy = reach > 0.0 ? smoothstep(0.0, 0.03 + pw * 0.2, cover) : 0.0, tuftIn = 0.0;
  // small plants in the joints of old stone (toadflax, ferns), hanging a little: on some stretches up to one in 1.5 x 1.3 m (w20)
  if (uKind != 1 && gCode > -0.5 && ivy < 1.0) {
    vec2 tc = floor(wp / vec2(1.5, 1.3)), tp = wp - (tc + 0.5) * vec2(1.5, 1.3);
    if (wH(tc + vec2(3.0, 71.0)) < 0.5 * smoothstep(0.42, 0.72, wN(wp * vec2(0.055, 0.10) + 31.0)) + 0.03) {
      float w = mix(0.05, 0.17, pow(wH(tc + vec2(13.0, 7.0)), 1.6));
      vec2 q = (tp - (vec2(wH(tc + vec2(5.0, 1.0)), wH(tc + vec2(1.0, 9.0))) - 0.5) * vec2(0.95, 0.6)) / vec2(w, w * mix(0.8, 1.7, wH(tc + vec2(2.0, 19.0))));
      q.x /= mix(0.55, 1.0, smoothstep(-1.0, 0.5, q.y));
      float ring = length(q) + (wN(wp * 21.0) - 0.5) * 0.7;
      tuftIn = (1.0 - smoothstep(0.80, 0.92 + pw / w, ring)) * step(0.12, dn);
      cover = max(cover, step(0.12, dn) * (-0.12 * smoothstep(0.95, 1.7, ring)) - (dn > 0.12 ? 0.0 : 1.0));
      ivy = max(ivy, tuftIn);
    }
  }
  if (ivy > 0.0 || cover > -0.12) {
    c *= 1.0 - 0.45 * smoothstep(-0.12, 0.0, cover);            // the wall in the shade beside the leaves
    vec2 leaf = wLeaf(wp, pw);
    float tuft = wTuft(wp, pw);
    vec3 lc = mix(vec3(0.024, 0.056, 0.014), vec3(0.070, 0.116, 0.027), smoothstep(0.05, 0.95, tuft * 0.45 + n1 * 0.55)) * leaf.x * (0.66 + 0.60 * tuft);
    lc *= mix(vec3(1.0), vec3(1.55, 1.40, 1.05), tuftIn);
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

/** Patch a wall material. The program is the same for all three kinds, before and after the maps arrive. */
export function weather(material, { tile, kind }) {
  material.onBeforeCompile = (sh) => {
    sh.uniforms.uTile = { value: tile };
    sh.uniforms.uKind = { value: kind };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aWall;\nvarying vec3 vWall;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWall = aWall;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${COMMON}`)
      .replace('#include <map_fragment>', MAP)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${COLOUR}`)
      .replace('#include <roughnessmap_fragment>', `${sampled('roughnessmap_fragment', 'roughnessMap', 'vRoughnessMapUv')}\nroughnessFactor = mix(roughnessFactor * (1.0 - 0.25 * gWallDamp), 0.86, gWallIvy);`)
      .replace('#include <normal_fragment_maps>', `${sampled('normal_fragment_maps', 'normalMap', 'vNormalMapUv')}\n${NORMAL}`);
  };
  material.customProgramCacheKey = () => WALL_KEY;
  return material;
}
