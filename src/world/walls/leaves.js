// Leaves without geometry: the ivy of the walls (material.js), and any other close cover of plants on a mesh (leafy). Owner: walls.

/** Noise, one turned leaf per 8 cm cell, clumps of leaves. p in metres, pw = metres per pixel. */
export const LEAVES = /* glsl */ `float wH(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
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
`;

/** GLSL: the relief of a height (m, a variable that differs from pixel to pixel) on a normal. */
export const relief = (base, height) => /* glsl */ `vec3 base = normalize(${base});
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
  vec3 r1 = cross(sy, base), r2 = cross(base, sx);
  float det = dot(sx, r1) * faceDirection, hx = dFdx(${height}), hy = dFdy(${height});
  float lim = 0.7 / max(length(vec2(hx, hy)) / max(min(length(sx), length(sy)), 1e-5), 0.7); // no steeper than 0.7
  normal = normalize(abs(det) * base - sign(det) * lim * (hx * r1 + hy * r2));`;

/** A closed cover of low plants: vertex colour = their mean colour, uv in metres. */
export function leafy(material) {
  material.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vLeafAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLeafAt = uv;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vLeafAt; float gLeafBump = 0.0;\n${LEAVES}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{ float pw = length(fwidth(vLeafAt)) * 0.7; vec2 leaf = wLeaf(vLeafAt, pw); float tuft = wTuft(vLeafAt, pw), broad = wN(vLeafAt * vec2(0.55, 0.7) + 5.0);
  diffuseColor.rgb *= leaf.x * (0.55 + 0.95 * tuft) * mix(vec3(0.80, 0.86, 0.80), vec3(1.38, 1.26, 1.12), broad);
  gLeafBump = 0.05 + tuft * 0.16 + leaf.y * min(0.012, pw * 0.5); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n{ ${relief('normal', 'gLeafBump')} }`);
  };
  material.customProgramCacheKey = () => 'leafy-v1';
  return material;
}
