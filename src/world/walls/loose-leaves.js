// Loose leaves without geometry: the ragged edge and the gaps of a vine or a creeper on a sheet of its own (leaves.js draws the close cover under it). Owner: walls.
// How many leaves are missing the sheet says corner by corner: its stored normal is so much shorter than 1 (0.6 long: four of ten leaves are gone; 1: none, a close cover).
import { LEAVES, relief } from './leaves.js';

/** GLSL: the leaves of LEAVES where a share `gone` of them is missing: light, height, how much of the pixel they cover. p in metres, pw = metres per pixel. From some way off whole
 *  tufts are missing instead of leaves, farther off every pixel is covered in part: the same share of the sheet at every distance. */
export const LOOSE = /* glsl */ `// share of a sheet that is open when a share gone of its leaves are missing (test/loose-leaves.test.js counts it)
float wOpen(float gone) { return (0.297 + 0.593 * gone + 0.11 * gone * gone) * smoothstep(0.0, 1.0, 3.0 * gone); }
vec3 wLoose(vec2 p, float pw, float gone) {
  // between leaves that are all there one sees the dark of those behind
  float away = smoothstep(0.03, 0.07, pw), cov = step(3.0 * gone, wN(vec2(p.x * 9.0 + 3.0, p.y * 9.0 + 3.0))), light = 0.34, high = 0.0;
  if (away < 1.0) {
    float gx = 12.5 * (0.8 * p.x - 0.6 * p.y), gy = 12.5 * (0.6 * p.x + 0.8 * p.y), w = clamp(pw * 13.0, 0.001, 0.8);
    for (int k = 0; k < 4; k++) {
      float cx = floor(gx - 0.5) + float(k & 1), cy = floor(gy - 0.5) + float(k >> 1), r = wH(vec2(cx, cy)), r2 = fract(r * 37.7), t = r * 41.0, z = 0.3 + 0.7 * r2;
      if (fract(r * 613.7) < gone) continue;
      float dx = gx - cx - 0.5 - (r - 0.5) * 0.7, dy = gy - cy - 0.5 - (fract(r * 91.3) - 0.5) * 0.7, qx = cos(t) * dx + sin(t) * dy, qy = cos(t) * dy - sin(t) * dx;
      float e = max(abs(qx) * 1.1 + qy * 0.5, -qy * 1.15 + abs(qx) * 0.25);
      cov = max(cov, clamp((0.5 - e) / w + 0.5, 0.0, 1.0));
      if (e < 0.5 + 0.5 * w && z > high) { high = z; light = (0.62 + 0.62 * r2) * (0.92 + qx * 0.7) * (1.0 - 0.35 * smoothstep(0.34, 0.5, e)); }
    }
  }
  // tufts: as much of the noise lies under x as smoothstep(0, 1, x) says; so from the share that is to be open to the height it reaches
  float gap = wOpen(gone), line = 0.5 - sin(asin(1.0 - 2.0 * gap) / 3.0), n = wN(vec2(4.3 * (0.8 * p.x + 0.6 * p.y) + 7.0, 4.3 * (0.8 * p.y - 0.6 * p.x) + 7.0));
  float tufts = gap < 0.004 ? 1.0 : mix(smoothstep(line - 0.07, line + 0.07, n), 1.0 - gap, smoothstep(0.08, 0.2, pw));
  return vec3(mix(light, 0.8, away), mix(high, 0.5, away), mix(cov, tufts, away));
}
`;

/** Loose leaves on a sheet: vertex colour = their mean colour, uv in metres, 1 - length of the stored normal = share of them that is missing. */
export function looseLeaves(material) {
  material.alphaToCoverage = true;
  material.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vLeafAt; varying float vLeafGone;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLeafAt = uv; vLeafGone = 1.0 - length(normal);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vLeafAt; varying float vLeafGone; float gLeafBump = 0.0;\n${LEAVES}${LOOSE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{ float pw = length(fwidth(vLeafAt)) * 0.7; vec3 leaf = wLoose(vLeafAt, pw, clamp(vLeafGone, 0.0, 1.0)); float a = leaf.z;
  if (a < 0.1) discard;
  float tuft = wTuft(vLeafAt, pw), broad = wN(vLeafAt * vec2(0.55, 0.7) + 5.0);
  diffuseColor.a = a; diffuseColor.rgb *= leaf.x * (0.55 + 0.95 * tuft) * mix(vec3(0.80, 0.86, 0.80), vec3(1.38, 1.26, 1.12), broad);
  gLeafBump = 0.05 + tuft * 0.16 + leaf.y * min(0.012, pw * 0.5); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n{ ${relief('normal', 'gLeafBump')} }`);
  };
  material.customProgramCacheKey = () => 'loose-leaves-v1';
  return material;
}
