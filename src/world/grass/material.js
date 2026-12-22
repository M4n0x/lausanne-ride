// Grass blade + hedge materials (MeshStandardMaterial patched; sun, sky IBL, shadows, fog all standard).
// Owner: grass agent.
//
// Blades are generated in the vertex shader: each instance is one TILE × TILE patch at a world origin
// (aTile.xy, aTile.z = flip/swap variant 0..7, aTile.w = ground height at the tile centre). Per blade (aBlade = local x, z, rank, random) the shader
//   - drops onto the terrain (texelFetch of the heightfield, same triangle split as the terrain mesh),
//   - reads the grass mask (density, length; bilinear),
//   - keeps the blade if rank < keep(distance) and random < density (shrinking smoothly, never popping),
//   - colours it from the SWISSIMAGE chunk textures under it (graded like the terrain's near-field lawn),
//     with dry / lush patches, clover, flowers and darker roots,
//   - bends it with wind gusts and pushes it away from the bike.
import { TILE, NEAR_R, FAR_R, FAR_FRACTION } from './format.js';

const f = (v) => (Number.isInteger(v) ? `${v}.0` : `${v}`);

const COMMON = /* glsl */ `
uniform sampler2D uHeight;   // R32F heightfield (cols x rows, row 0 = north)
uniform vec3 uHf;            // x0, z0, res
uniform sampler2D uDens;     // R8 density (1 m), linear
uniform sampler2D uLen;      // R8 length (2 m), linear
uniform vec4 uMask;          // x0, z0, width m, height m
uniform float uLenMax;
uniform sampler2D uOrtho0, uOrtho1, uOrtho2, uOrtho3;
uniform vec4 uRect0, uRect1, uRect2, uRect3;   // x0, z0, x1, z1 of each chunk texture
uniform vec2 uSplit;
uniform float uHasOrtho;
uniform float uTime;
uniform vec2 uWind;          // unit direction the wind blows towards
uniform float uWindStrength;
uniform float uPixAng;       // radians per pixel (vertical)
uniform vec4 uBike;          // bike x, y, z, speed
uniform vec3 uLawnMean;     // mean linear albedo of the terrain's grass PBR layer (ground-grass/source.json)
uniform float uDebug;        // ?grassdebug: 1 = ignore the mask (everywhere, 30 cm), 2 = mask as is but 30 cm

uint gPcg(uint v) { uint s = v * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
float gH2(vec2 c) { ivec2 i = ivec2(floor(c)); return float(gPcg(uint(i.x) + gPcg(uint(i.y) ^ 0x9e3779b9u))) * (1.0 / 4294967295.0); }
float gN2(vec2 p) {
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(gH2(i), gH2(i + vec2(1, 0)), u.x), mix(gH2(i + vec2(0, 1)), gH2(i + vec2(1, 1)), u.x), u.y);
}
float gLum2(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }

float grassHeight(vec2 p, out float ny) {
  ivec2 sz = textureSize(uHeight, 0);
  vec2 g = clamp((p - uHf.xy) / uHf.z, vec2(0.0), vec2(sz - 1) - 0.001);
  ivec2 i = ivec2(floor(g)); vec2 fr = g - vec2(i);
  float A = texelFetch(uHeight, i, 0).r, B = texelFetch(uHeight, i + ivec2(1, 0), 0).r;
  float C = texelFetch(uHeight, i + ivec2(0, 1), 0).r, D = texelFetch(uHeight, i + ivec2(1, 1), 0).r;
  // up component of the terrain normal (cell average): no grass on retaining walls
  float sx = (B - A + D - C) * 0.5, sz2 = (C - A + D - B) * 0.5;
  ny = uHf.z / sqrt(uHf.z * uHf.z + sx * sx + sz2 * sz2);
  return fr.x + fr.y <= 1.0 ? A + (B - A) * fr.x + (C - A) * fr.y
                            : D + (C - D) * (1.0 - fr.x) + (B - D) * (1.0 - fr.y);
}
vec3 orthoAt(sampler2D t, vec4 r, vec2 p) {
  vec2 uv = vec2((p.x - r.x) / (r.z - r.x), 1.0 - (p.y - r.y) / (r.w - r.y));
  float tpm = float(textureSize(t, 0).x) / (r.z - r.x);
  return textureLod(t, uv, max(log2(tpm * 0.9), 0.0)).rgb;   // ≈ 1 m footprint
}
vec3 grassOrtho(vec2 p) {
  if (p.x < uSplit.x) return p.y < uSplit.y ? orthoAt(uOrtho0, uRect0, p) : orthoAt(uOrtho2, uRect2, p);
  return p.y < uSplit.y ? orthoAt(uOrtho1, uRect1, p) : orthoAt(uOrtho3, uRect3, p);
}
float grassKeep(float d) {
  if (d <= 8.0) return 1.0;
  if (d <= ${f(NEAR_R)}) return 1.0 - ${f(1 - FAR_FRACTION)} * smoothstep(8.0, ${f(NEAR_R)}, d);
  return ${f(FAR_FRACTION)} * (1.0 - smoothstep(${f(NEAR_R + 30)}, ${f(FAR_R)}, d));
}
`;

const VERTEX = /* glsl */ `
vec3 transformed;
vec3 grassN;
{
  vec2 lp = aBlade.xy;
  float sd = aTile.z;
  if (mod(sd, 2.0) >= 1.0) lp.x = ${f(TILE)} - lp.x;
  if (mod(floor(sd * 0.5), 2.0) >= 1.0) lp.y = ${f(TILE)} - lp.y;
  if (sd >= 4.0) lp = lp.yx;
  vec2 wp = aTile.xy + lp;
  // cheap early-out first (tile ground height, mask, rank): most blades of a ring end here
  float keep = grassKeep(distance(vec3(wp.x, aTile.w, wp.y), cameraPosition));
  vec2 muv = (wp - uMask.xy) / uMask.zw;
  float dens = smoothstep(0.2, 0.62, texture(uDens, muv).r);   // lone low cells: nothing, lawns: full
  if (uDebug > 0.5 && uDebug < 1.5) dens = 1.0;
  // thin lawns (shade, worn ground) grow in clumps with bare gaps, not as an even sprinkle
  float h1 = mix(gH2(wp * 97.0), gN2(wp * 1.7 + 19.0), smoothstep(0.95, 0.5, dens) * 0.75);
  transformed = vec3(wp.x, aTile.w, wp.y);
  grassN = vec3(0.0, 1.0, 0.0);
  vGrassC = vec3(0.0);
  vGrassT = 0.0;
  if (aBlade.z < keep + 0.08 && dens * 1.15 > h1) {
  float ny;
  float gy = grassHeight(wp, ny);
  vec3 root = vec3(wp.x, gy, wp.y);
  float dist = distance(root, cameraPosition);
  float lenM = texture(uLen, muv).r * (255.0 / 252.0) * uLenMax;
  if (uDebug > 0.5) lenM = 0.3;
  float h2 = gH2(wp * 61.0 + 7.0), h3 = gH2(wp * 43.0 + 3.0), h4 = aBlade.w;
  keep = grassKeep(dist);
  // density thinning by an independent random, distance thinning by rank (prefix = even spread)
  float g1 = clamp((keep - aBlade.z) * 10.0, 0.0, 1.0);
  float g2 = clamp((dens * smoothstep(0.62, 0.75, ny) * 1.15 - h1) * 5.0, 0.0, 1.0);   // > ~50°: walls
  float grow = g1 * g2;
  // large-scale patches: dry (straw), lush, clover
  float pDry = gN2(wp * 0.07 + 13.0) * 0.65 + gN2(wp * 0.31) * 0.35;
  float pLush = gN2(wp * 0.11 + 41.0);
  float tall = smoothstep(0.08, 0.3, lenM);
  float dry = smoothstep(0.58, 0.8, pDry) * mix(0.55, 1.0, tall);
  float clover = (1.0 - tall) * smoothstep(0.66, 0.8, gN2(wp * 0.45 + 77.0));
  // flowers: daisies in lawns, buttercups / clover heads / knapweed in long grass
  float fl = gN2(wp * 0.23 + 5.0);
  float flowerP = mix(0.012, 0.06, tall) * smoothstep(0.35, 0.8, fl) + clover * 0.05;
  float isFlower = step(gH2(wp * 29.0 + 11.0), flowerP);
  float L = lenM * (0.55 + 0.9 * h3 * h3) * mix(1.0, 1.25, isFlower) * (1.0 - 0.35 * clover);
  L *= sqrt(grow);
  // blade frame: random facing, leaning out of its plane
  float phi = h4 * 6.2832;
  vec2 rightD = vec2(cos(phi), sin(phi));
  vec2 leanD = vec2(-rightD.y, rightD.x);
  float lean = mix(0.25, 0.9, h2) * mix(1.0, 1.4, tall);
  // wind: travelling gusts + per-blade flutter, stronger on long grass
  float gust = gN2(wp * 0.09 - uWind * uTime * 1.6) * 0.75 + gN2(wp * 0.37 - uWind * uTime * 3.1) * 0.25;
  float sway = sin(uTime * (1.7 + h1) + dot(wp, uWind) * 0.9 + h4 * 6.2832);
  vec2 windOff = uWind * (gust * 1.1 + 0.15) * uWindStrength + rightD * sway * 0.12 * uWindStrength;
  // the bike flattens what it rolls over
  vec2 away = wp - uBike.xz;
  float bd = length(away);
  vec2 push = bd < 0.9 && abs(gy - uBike.y) < 1.5 ? (away / max(bd, 1e-3)) * (1.0 - bd / 0.9) * 1.2 : vec2(0.0);
  // pixel-size floor on the width (keeps far blades from shimmering), wider when thinned out
  float w = mix(0.0035, 0.007, h1) * mix(1.0, 1.8, tall) * (isFlower > 0.5 ? 0.6 : 1.0) * mix(1.0, 1.9, clover);
  w = max(w, dist * uPixAng * 0.75) * mix(1.0, 2.2, 1.0 - keep);
  float side = aVert.x, t = aVert.y;
  vec3 pos = root;
  float tt = t;
  vec2 bendV = (leanD * lean + windOff + push) ;
  float bl = length(bendV);
  bendV = bl > 1.3 ? bendV * (1.3 / bl) : bendV;
  float up = L * tt * (1.0 - 0.22 * dot(bendV, bendV) * tt);
  vec2 hor = bendV * L * tt * tt * 0.75;
  float width = w * (t < 0.99 ? (1.0 - pow(t, 1.6) * 0.85) : 0.0);
  if (isFlower > 0.5 && t > 0.5) {
    // flat flower head at the stem top: a kite facing the sky
    float hs = mix(0.006, 0.011, h3) * sqrt(grow);
    vec2 top = bendV * L * 0.75;
    float upTop = L * (1.0 - 0.22 * dot(bendV, bendV));
    hor = top + (t > 0.99 ? leanD * hs * 1.4 : leanD * hs * 0.2);
    up = upTop + 0.003;
    width = t > 0.99 ? 0.0 : hs * 1.3;
  } else if (isFlower > 0.5) {
    width = w * 0.45;
  }
  pos.xz += hor + rightD * side * width;
  pos.y += up;
  transformed = grow > 0.0 ? pos : root;
  // normal: blade face rounded across its width, mostly the ground normal (lit like the lawn)
  vec3 bn = normalize(vec3(leanD.x, 0.35 + 0.6 * t, leanD.y) + vec3(rightD.x, 0.0, rightD.y) * side * 0.5);
  grassN = normalize(mix(bn, vec3(0.0, 1.0, 0.0), 0.62));
  // colour: the photo under the blade, graded like the terrain's near-field lawn
  vec3 c = uHasOrtho > 0.5 ? grassOrtho(wp) : vec3(0.09, 0.16, 0.04);
  vec3 lawn = mix(vec3(0.064, 0.171, 0.026), vec3(0.114, 0.275, 0.042), gN2(wp * 0.35));
  float Lv = gLum2(c);
  c = mix(c, lawn * (clamp(Lv, 0.07, 0.2) / gLum2(lawn)), 0.6);
  // the terrain's near lawn pulls luminance and hue towards its grass material: match it so blades
  // and ground are one colour where the blades thin out (ground-shader.js, layer 0, hue 0.35)
  float Lb = mix(gLum2(c), gLum2(uLawnMean), 0.21);
  c = mix(c * (Lb / max(gLum2(c), 1e-3)), uLawnMean * (Lb / gLum2(uLawnMean)), 0.35);
  c *= 1.0 + (h3 - 0.5) * mix(0.36, 0.16, smoothstep(6.0, 30.0, dist));   // per-blade value
  c = mix(c, c * vec3(1.06, 1.0, 0.8), h1 * 0.5);              // per-blade hue
  vec3 straw = vec3(0.30, 0.25, 0.11) * (gLum2(c) / 0.25) * 1.25;
  c = mix(c, straw, dry * (0.35 + 0.5 * h2));
  c = mix(c, c * vec3(0.85, 1.08, 0.8), pLush * 0.5 * (1.0 - dry));
  c = mix(c, vec3(0.045, 0.12, 0.05), clover * 0.6);
  // roots in the shade of the sward, tips catch light and dry out
  float far = smoothstep(6.0, 30.0, dist);                    // sub-pixel blades: less contrast
  float ao = mix(mix(0.5, 0.85, far), 1.0, pow(t, 0.75));
  vec3 tip = mix(c, c * vec3(1.15, 1.08, 0.75), 0.6);
  c = mix(c, tip, smoothstep(0.5, 1.0, t)) * ao;
  if (isFlower > 0.5 && t > 0.5) {
    float k = fract(h1 * 7.31);
    vec3 fc = tall > 0.5
      ? (k < 0.45 ? vec3(0.85, 0.62, 0.03) : k < 0.7 ? vec3(0.8, 0.78, 0.72) : k < 0.85 ? vec3(0.45, 0.2, 0.5) : vec3(0.7, 0.4, 0.5))
      : (k < 0.8 ? vec3(0.74, 0.73, 0.68) : vec3(0.85, 0.62, 0.03));       // daisies, a few dandelions
    if (clover > 0.3) fc = k < 0.75 ? vec3(0.72, 0.70, 0.64) : vec3(0.55, 0.36, 0.42);
    c = t > 0.99 ? fc : fc * 0.92;
    grassN = vec3(0.0, 1.0, 0.0);
  }
  vGrassC = c;
  vGrassT = t * (1.0 - isFlower);
  }
}
`;

const TRANSMISSION = /* glsl */ `
#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
{
  // light through thin blades when looking towards the sun (late afternoon backlight)
  float toSun = saturate(dot(-geometryViewDir, directionalLights[0].direction));
  float through = (0.04 + 0.35 * pow(toSun, 4.0)) * vGrassT;
  reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.1, 1.2, 0.5) * directionalLights[0].color * through;
}
#endif`;

/** Grass blade material. `u` = shared uniforms object (see index.js). */
export function makeGrassMaterial(THREE, u) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62, metalness: 0, side: THREE.DoubleSide });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec4 aBlade;
attribute vec2 aVert;
attribute vec4 aTile;
varying vec3 vGrassC;
varying float vGrassT;
${COMMON}`)
      .replace('#include <beginnormal_vertex>', `${VERTEX}\nvec3 objectNormal = grassN;\n#ifdef USE_TANGENT\nvec3 objectTangent = vec3(1.0, 0.0, 0.0);\n#endif`)
      .replace('#include <begin_vertex>', '');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGrassC;\nvarying float vGrassT;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vGrassC;')
      // (no vNormal under FLAT_SHADED: three r188 forces it for geometry without normals, e.g. an empty BatchedMesh)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n#ifndef FLAT_SHADED\nnormal = normalize(vNormal);\n#endif')
      .replace('#include <lights_fragment_end>', TRANSMISSION);
  };
  mat.customProgramCacheKey = () => 'ca-monte-grass-v1';
  return mat;
}

// ------------------------------------------------------------------------------------------- hedges
// Unit segment geometry along +x (0..1) with a rounded profile; per instance aSeg = (x0, z0, x1, z1),
// aDim = (height, width, y0, y1). Leafy look: world-space noise bulges (continuous across segments),
// leaf-cluster value noise and a derivative bump in the fragment shader.
const HEDGE_COMMON = /* glsl */ `
uint hPcg(uint v) { uint s = v * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
float hH(vec3 c) { ivec3 i = ivec3(floor(c)); return float(hPcg(uint(i.x) + hPcg(uint(i.y) + hPcg(uint(i.z) ^ 0x9e3779b9u)))) * (1.0 / 4294967295.0); }
float hN(vec3 p) {
  vec3 i = floor(p), f = fract(p); vec3 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hH(i), hH(i + vec3(1,0,0)), u.x), mix(hH(i + vec3(0,1,0)), hH(i + vec3(1,1,0)), u.x), u.y),
             mix(mix(hH(i + vec3(0,0,1)), hH(i + vec3(1,0,1)), u.x), mix(hH(i + vec3(0,1,1)), hH(i + vec3(1,1,1)), u.x), u.y), u.z);
}
`;

export function makeHedgeMaterial(THREE, u) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, metalness: 0 });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec4 aSeg;
attribute vec4 aDim;
uniform float uTime;
varying vec3 vHedgeW;
varying float vHedgeH;
${HEDGE_COMMON}`)
      .replace('#include <beginnormal_vertex>', `
vec2 hA = aSeg.xy, hB = aSeg.zw;
vec2 hDir = hB - hA; float hLen = max(length(hDir), 1e-3); hDir /= hLen;
vec2 hSide = vec2(-hDir.y, hDir.x);
// overlap neighbours a little so joints never gap
vec2 hP = hA + hDir * (position.x * (hLen + 0.5) - 0.25) + hSide * position.z * aDim.y;
float hY = mix(aDim.z, aDim.w, position.x) + position.y * aDim.x - 0.05;
vec3 hW = vec3(hP.x, hY, hP.y);
vec3 hn = normalize(vec3(hSide.x * normal.z + hDir.x * normal.x, normal.y, hSide.y * normal.z + hDir.y * normal.x));
float bulge = (hN(hW * 0.9) - 0.5) * 0.4 + (hN(hW * 2.7 + 3.0) - 0.5) * 0.16;
float hs = step(0.02, position.y);  // feet stay put
hW += hn * bulge * hs;
hW.xz += vec2(0.7, 0.4) * sin(uTime * 1.3 + hW.x * 0.4 + hW.z * 0.3) * 0.012 * position.y;
vHedgeW = hW;
vHedgeH = position.y;
vec3 objectNormal = hn;`)
      .replace('#include <begin_vertex>', 'vec3 transformed = hW;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vHedgeW;\nvarying float vHedgeH;\n${HEDGE_COMMON}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float hl1 = hN(vHedgeW * 9.0), hl2 = hN(vHedgeW * 23.0 + 5.0), hl3 = hN(vHedgeW * 1.3 + 9.0);
float hb = hN(vHedgeW * 0.9) * 0.7 + hN(vHedgeW * 2.7 + 3.0) * 0.3;     // the vertex bulges
float leaves = hl1 * 0.6 + hl2 * 0.4;
vec3 hc = mix(vec3(0.035, 0.07, 0.022), vec3(0.075, 0.12, 0.035), hl3);   // privet / laurel / beech olive
hc *= 0.5 + 0.8 * leaves;
hc *= mix(0.55, 1.1, smoothstep(0.25, 0.75, hb));                          // hollows between the lumps
hc = mix(hc, hc * vec3(1.25, 1.1, 0.6), smoothstep(0.72, 0.95, hl2) * 0.6); // young / sunlit leaf tips
hc *= mix(0.4, 1.0, smoothstep(0.0, 0.6, vHedgeH));                      // dark, bare bottom
diffuseColor.rgb *= hc;`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
{
  // leaf-scale relief (m): clusters at ~10 cm, single leaves at ~4 cm, plus the 1 m lumps
  float hh = (hN(vHedgeW * 9.0) * 0.6 + hN(vHedgeW * 23.0 + 5.0) * 0.4) * 0.06
           + (hN(vHedgeW * 2.7 + 3.0)) * 0.12;
  vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition);
  float dhx = dFdx(hh), dhy = dFdy(hh);
  vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx);
  float det = dot(dpx, r1);
  vec3 grad = sign(det) * (dhx * r1 + dhy * r2);
  normal = normalize(abs(det) * normal - grad);
}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
{
  float toSun = saturate(dot(-geometryViewDir, directionalLights[0].direction));
  reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.0, 1.15, 0.5) * directionalLights[0].color * 0.12 * pow(toSun, 4.0);
}
#endif`);
  };
  mat.customProgramCacheKey = () => 'ca-monte-hedge-v1';
  return mat;
}
