// Terrain ground shader patch (MeshStandardMaterial.onBeforeCompile). Owner: terrain agent.
//
// Far field: the SWISSIMAGE photo, gently graded (ARCHITECTURE §9) — unchanged from wave 1.
// Near field (camera distance < NEAR_END, faded in from NEAR_START), all procedural, no textures:
//   1. photo softening + shadow lift: the photo is pulled towards a 1.5 m blur (kills cars/smears)
//      and dark photo shadows are lifted towards the brightest of two blurred mips (≈ 6 m / 24 m)
//      so the baked-in shadows stop fighting the real-time sun;
//   2. classification from the (lifted) photo colour: vegetation / paved (asphalt vs setts or
//      flagstones) / bare earth-gravel; each class gets world-space detail (hash value noise, no
//      tiling) and a procedural height used for a derivative-based bump (perturbNormalArb);
//   3. slopes, at ALL distances (air included): 25–35° earth/grass, > 35° triplanar molasse rock
//      with grass tufts, near-vertical retaining-wall courses (dimmed) — all tinted from the photo's
//      local average so the aerial read stays continuous. Flat ground keeps the photo.
// Wave 5 (photoreal): once the CC0 ground sets (public/data/materials/ground-*, loaded after `ready`
// into two sampler2DArrays: albedo + roughness, normal + AO) arrive, the near field uses real PBR detail:
//   grass, forest floor, soil, gravel, concrete, asphalt on flat ground (chosen from the photo class,
//   two strongest layers per pixel), triplanar rock on > 35° slopes. Each tap is anti-tiled (noise-
//   indexed hashed rotation + offset, two taps blended, textureGrad so mips stay smooth). The photo
//   stays the colour truth: a layer contributes its albedo RATIO to its own mean (plus a small hue pull
//   towards the real material), its normal map and its roughness/AO. Detail fades out with the near
//   field, so the air view is the photo with no tiling. Until the sets load, the procedural detail
//   below is used (uPbr = 0, no recompile).
// Cost: zero extra draw calls; 3 extra map taps + noise, ≤ ~14 array taps near the camera only.
// 'low' quality drops the near-field detail and bump.

import { BROKEN_SLABS, PAINT_GLSL, WARM_ASPHALT } from './cover.js';
import { at as archAt, HOLES as ARCH_HOLES } from '../underpass/plan.js';
import { HOLES as PARKING_HOLES } from '../riponne/parking.js';
import { HOLES as REPOS_HOLES } from '../hero-palud/parking-repos.js';
import { HOLES as PARK_HOLES } from '../hero-palud/car-parks-plan.js';
import { uploadTexture } from '../../core/upload.js';
import { pbrArrays } from '../../core/pbr-arrays.js';
import { pieces } from '../roads/edges.js';
import { unpackWalls, WALLS_FILE } from '../walls/format.js';
import { slice } from '../../core/slice.js';
export const GROUND_DEFAULTS = {
  nearStart: 70, nearEnd: 120, // m — near-field fade (detail, lift, bump)
  lift: 0.8,                   // shadow-lift strength
  soften: 0.45,                // pull of the photo towards its 1.5 m blur, near field
  bump: 1.0,                   // bump exaggeration
};

const COMMON = /* glsl */ `
varying vec3 vTerrWorld;
varying vec3 vTerrN;
uniform float uSat, uContrast, uPivot, uDetail;
uniform vec4 uGround; // nearStart, nearEnd, lift, soften
uniform float uBump;
float terrHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float terrNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(terrHash(i), terrHash(i + vec2(1, 0)), u.x), mix(terrHash(i + vec2(0, 1)), terrHash(i + vec2(1, 1)), u.x), u.y);
}
// w12: through-barrels of short road tunnels (walls layer): terrain inside them is discarded, so the barrel
// and the far mouth show. Per segment: (ax, az, bx, bz), (half width, ceiling at a, ceiling at b, height),
// (reach past a, reach past b (m), 1 = there only what is steep, -): at a mouth the hole reaches one grid diagonal out,
// there only above the road (from far the coarse grid's step up to the hill rises in front of it)
#define HOLE_MAX 24
uniform vec4 uHoleA[HOLE_MAX], uHoleB[HOLE_MAX], uHoleC[HOLE_MAX];
uniform int uHoleN;
#ifdef TERR_NEAR
// integer hash (pcg) — stable at large world coordinates, no sin()
uint gPcg(uint v) { uint s = v * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
float gH(vec2 c) { ivec2 i = ivec2(floor(c)); return float(gPcg(uint(i.x) + gPcg(uint(i.y) ^ 0x9e3779b9u))) * (1.0 / 4294967295.0); }
float gN(vec2 p) {   // gH at the four corners; the two rows are hashed once each
  vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  ivec2 i = ivec2(floor(p));
  uint a = gPcg(uint(i.y) ^ 0x9e3779b9u), b = gPcg(uint(i.y + 1) ^ 0x9e3779b9u), x = uint(i.x);
  vec4 h = vec4(gPcg(x + a), gPcg(x + 1u + a), gPcg(x + b), gPcg(x + 1u + b)) * (1.0 / 4294967295.0);
  return mix(mix(h.x, h.y, u.x), mix(h.z, h.w, u.x), u.y);
}
float gLum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
// anti-alias weight of a pattern of frequency f (cycles/m) for pixel footprint pw (m)
float gAA(float f, float pw) { return 1.0 - smoothstep(0.22, 0.5, f * pw); }

// running-bond blocks: p in m, row height rh, width w0 + w1*hash(row), joint half-width jw.
// returns (stone id hash, joint mask 0..1, bevel height m)
vec3 gBlocks(vec2 p, float rh, float w0, float w1, float jw, float pw, float bevel) {
  float row = floor(p.y / rh);
  float w = w0 + w1 * gH(vec2(row, 7.0));
  float x = p.x + gH(vec2(row, 3.0)) * w * 3.7;
  float col = floor(x / w);
  float fx = fract(x / w), fy = fract(p.y / rh);
  float d = min(min(fx, 1.0 - fx) * w, min(fy, 1.0 - fy) * rh);
  float joint = 1.0 - smoothstep(jw, jw + pw * 1.2, d);
  float h = min(d, bevel) / bevel;
  return vec3(gH(vec2(col, row) + 31.0), joint, h * h * (3.0 - 2.0 * h));
}

// --- class patterns: return colour multiplier, out height (m) ---
vec3 gGrass(vec2 p, float pw, out float h) {
  float n1 = gN(p * 0.9), n2 = gN(p * 4.3 + 11.0), n3 = gN(p * 17.0 + 5.0);
  // blades: crisp hashed cells, stretched along a direction of their own per clump (30 cm, ragged) and measured from its middle
  // (w17: they were turned about the middle of the map, by an angle that changed from pixel to pixel: every lawn was grain)
  vec2 cl = floor(p * 3.3 + vec2(n2, n3) * 0.9), id = cl * vec2(41.0, 23.0);
  float ang = gH(cl) * 6.2832;
  mat2 R = mat2(cos(ang), -sin(ang), sin(ang), cos(ang));
  vec2 bp = R * (p - (cl + 0.5) / 3.3);
  float b1 = gH(vec2(bp.x * 38.0, bp.y * 11.0) + id), b2 = gH(vec2(bp.x * 19.0 + 3.0, bp.y * 6.0) + id);
  float a3 = gAA(17.0, pw), ab1 = gAA(38.0, pw), ab2 = gAA(19.0, pw);
  vec3 tint = mix(vec3(1.10, 1.02, 0.70), vec3(0.86, 1.04, 0.98), smoothstep(0.25, 0.75, n1));
  float v = 0.82 + 0.30 * n2 + (n3 - 0.5) * 0.35 * a3 + (b1 - 0.5) * 0.30 * ab1 + (b2 - 0.5) * 0.30 * ab2;
  tint = mix(tint, vec3(1.12, 1.08, 0.75), step(0.82, b2) * ab2 * 0.6); // dry tips
  h = n3 * a3 * 0.008 + n2 * 0.03;   // no steps in the relief: a step falls on single pixels and turns them to the sun or into the shade
  return tint * v;
}
vec3 gAsphalt(vec2 p, float pw, out float h) {
  float n1 = gN(p * 0.7), n2 = gN(p * 31.0), s = gH(p * 83.0);
  float a2 = gAA(31.0, pw), a3 = gAA(83.0, pw);
  float v = 0.90 + 0.16 * n1 + (n2 - 0.5) * 0.22 * a2 + (step(0.88, s) * 0.35 - step(s, 0.10) * 0.18) * a3;
  h = (n2 * a2 + s * a3 * 0.5) * 0.0035;
  return vec3(v);
}
vec3 gPaving(vec2 p, float pw, bool setts, out float h) {
  vec3 b = setts ? gBlocks(p, 0.16, 0.15, 0.10, 0.011, pw, 0.035)
                 : gBlocks(p, 0.50, 0.55, 0.35, 0.006, pw, 0.020);
  float rh = setts ? 0.16 : 0.50;
  float a = 1.0 - smoothstep(0.15, 0.4, pw / rh); // whole pattern fades out when blocks get tiny
  float stone = 0.86 + 0.26 * b.x;
  float grain = gN(p * 37.0) * gAA(37.0, pw);
  vec3 tint = mix(vec3(1.03, 1.0, 0.95), vec3(0.96, 0.99, 1.04), gH(vec2(b.x * 97.0, 1.0)));
  vec3 m = tint * (stone + (grain - 0.5) * 0.12);
  m = mix(m, vec3(0.55), b.y);
  h = ((b.z * (setts ? 0.012 : 0.004)) - b.y * 0.006 + grain * 0.0015) * a;
  return mix(vec3(1.0), m, a);
}
// (w29) broken slabs, no two alike: this stone's own number (0..1) and how far its edge is (m). A stone is what lies nearer to its own point than to another's.
vec2 gBroken(vec2 p) {
  vec2 q = p / 0.56, c = floor(q), f = q - c, n = vec2(0.0), r = vec2(0.0); float d = 9.0, e = 9.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 g = vec2(i, j), o = g + 0.1 + 0.8 * vec2(gH(c + g + 13.0), gH(c + g + 71.0)) - f; float l = dot(o, o);
    if (l < d) { d = l; n = g; r = o; }
  }
  for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {
    vec2 g = n + vec2(i, j), o = g + 0.1 + 0.8 * vec2(gH(c + g + 13.0), gH(c + g + 71.0)) - f, k = o - r; float l = dot(k, k);
    if (l > 1e-4) e = min(e, dot(0.5 * (o + r), k) / sqrt(l));
  }
  return vec2(gH(c + n + 29.0), e * 0.56);
}
// one pebble per cell of size 1/f: (coverage 0..1 anti-aliased, dome height m, shade hash)
vec3 gPebble(vec2 p, float f, float pw) {
  vec2 cell = floor(p * f), fp = fract(p * f);
  vec2 ctr = 0.32 + 0.36 * vec2(gH(cell + 13.0), gH(cell + 71.0));
  float r = 0.14 + 0.16 * gH(cell + 5.0);
  float d = length(fp - ctr);
  float e = max(pw * f, 1e-4);
  float cov = (1.0 - smoothstep(r - e, r + e, d)) * gAA(f * 0.5, pw);
  return vec3(cov, sqrt(max(r * r - d * d, 0.0)) / f, gH(cell + 29.0));
}
vec3 gEarth(vec2 p, float pw, out float h) {
  float n1 = gN(p * 1.1), n2 = gN(p * 7.0 + 3.0), s1 = gH(p * 41.0);
  float a1 = gAA(41.0, pw);
  vec3 pa = gPebble(p, 11.0, pw), pb = gPebble(p + 0.37, 26.0, pw);
  float v = 0.80 + 0.30 * n1 + (n2 - 0.5) * 0.22 + (s1 - 0.5) * 0.18 * a1;
  v = mix(v, 0.75 + 0.5 * pa.z, pa.x * 0.8);
  v = mix(v, 0.80 + 0.45 * pb.z, pb.x * 0.6);
  vec3 tint = mix(vec3(1.05, 1.0, 0.92), vec3(0.94, 0.98, 1.05), pa.z * pa.x);
  h = n2 * 0.03 + pa.y * pa.x * 0.8 + pb.y * pb.x * 0.6 + s1 * a1 * 0.002;
  return tint * v;
}

// ivy: one turned leaf per 8 cm cell, the highest of the four near ones on top. x = light, y = height (0..1)
vec2 gIvy(vec2 p, float pw) {
  float a = gAA(7.0, pw);
  if (a <= 0.0) return vec2(0.8, 0.5);
  p = mat2(0.8, 0.6, -0.6, 0.8) * p * 12.5;
  vec2 c0 = floor(p - 0.5), o = vec2(0.36, 0.0);
  for (int k = 0; k < 4; k++) {
    vec2 c = c0 + vec2(k & 1, k >> 1);
    float r = gH(c), r2 = fract(r * 37.7), t = r * 41.0, z = 0.3 + 0.7 * r2;
    vec2 d = p - c - 0.5 - (vec2(r, fract(r * 91.3)) - 0.5) * 0.7;
    vec2 q = vec2(cos(t) * d.x + sin(t) * d.y, cos(t) * d.y - sin(t) * d.x);
    float e = max(abs(q.x) * 1.1 + q.y * 0.5, -q.y * 1.15 + abs(q.x) * 0.25); // a leaf with its tip
    if (e < 0.5 && z > o.y) o = vec2((0.62 + 0.62 * r2) * (0.92 + q.x * 0.7) * (1.0 - 0.35 * smoothstep(0.34, 0.5, e)), z);
  }
  return mix(vec2(0.8, 0.5), o, a);
}

// ---- PBR ground layers (sampler2DArray; layer order = GROUND_LAYERS in ground-shader.js) ----
uniform highp sampler2DArray uPbrAlb, uPbrNrm;   // albedo + roughness, normal + ambient occlusion (core/pbr-arrays.js)
uniform float uPbr;            // 0 until the sets are loaded
uniform vec3 uPbrMean[7];      // mean linear albedo per layer
uniform float uPbrScale[7];    // tiles per metre
uniform float uPbrHue[7];      // pull towards the material's own colour (0 = photo hue only)
uniform vec4 uPbrTurn[63];     // per layer, for the variations 0..8: cos and sin of its rotation, its offset (groundTurns)
vec2 gH2(vec2 c) { return vec2(gH(c), gH(c + 17.31)); }
// Anti-tiled tap: a slow noise field picks a variation index; the two neighbouring indices each give a
// hashed rotation + offset; both taps blend (iq's technique, with rotation). Normal xy are rotated
// back into the unrotated tangent frame. Returns albedo (linear) + roughness, tangent normal + AO.
void gTap(int layer, vec2 t, vec2 tdx, vec2 tdy, out vec4 alb, out vec4 nt) {
  float L = float(layer), k = gN(t * 0.31 + L * 7.13) * 7.0;
  int i = int(k);
  vec4 hA = uPbrTurn[layer * 9 + i], hB = uPbrTurn[layer * 9 + i + 1];
  mat2 RA = mat2(hA.x, hA.y, -hA.y, hA.x), RB = mat2(hB.x, hB.y, -hB.y, hB.x);
  vec3 tA = vec3(RA * t + hA.zw, L), tB = vec3(RB * t + hB.wz, L);
  vec2 ax = RA * tdx, ay = RA * tdy, bx = RB * tdx, by = RB * tdy;
  vec4 cA = textureGrad(uPbrAlb, tA, ax, ay), cB = textureGrad(uPbrAlb, tB, bx, by);
  float b = smoothstep(0.15, 0.85, fract(k) - 0.15 * dot(cA.rgb - cB.rgb, vec3(1.0)));
  alb = mix(cA, cB, b);
  vec4 nA = textureGrad(uPbrNrm, tA, ax, ay), nB = textureGrad(uPbrNrm, tB, bx, by);
  nA.xyz = nA.xyz * 2.0 - 1.0; nB.xyz = nB.xyz * 2.0 - 1.0;
  nA.xy = nA.xy * RA; nB.xy = nB.xy * RB;   // (from the left: the transpose)
  nt = mix(nA, nB, b);
  nt.xyz = normalize(nt.xyz);
}
// Plain (single) tap, for triplanar planes on slopes.
void gTap1(float L, vec2 t, vec2 tdx, vec2 tdy, out vec4 alb, out vec4 nt) {
  vec3 tt = vec3(t + gH2(vec2(L, 5.0)) * 9.0, L);
  alb = textureGrad(uPbrAlb, tt, tdx, tdy);
  nt = textureGrad(uPbrNrm, tt, tdx, tdy);
  nt.xyz = nt.xyz * 2.0 - 1.0;
}

vec3 gPerturb(vec3 surfPos, vec3 surfNorm, vec2 dHdxy, float faceDir) {
  vec3 sx = dFdx(surfPos), sy = dFdy(surfPos);
  vec3 r1 = cross(sy, surfNorm), r2 = cross(surfNorm, sx);
  float det = dot(sx, r1) * faceDir;
  vec3 grad = sign(det) * (dHdxy.x * r1 + dHdxy.y * r2);
  return normalize(abs(det) * surfNorm - grad);
}

// ---- w19: what covers the ground, painted from outlines round the camera (cover.js)
uniform sampler2D uCov;          // grass, gravel, earth, hard (asphalt 1, paving 0.4)
uniform sampler2D uCovCol;       // the piece's own colour in the photo (sRGB); alpha: blades of grass here
uniform vec4 uCovWin;            // x0, z0, 1 / width, on${PAINT_GLSL}
// ---- Wave 9: paved mask + sports pitches, loaded after ready (uClsOn = 0 until then)
uniform sampler2D uCls;          // 2 m texels: G pitch index + 1 (/255), B pitch under it, A paved
uniform vec4 uClsRect;           // x0, z0, width, height (m)
uniform float uClsOn;
#define RING_HALF 12.0
uniform highp sampler2D uPitch;  // 6 texels per pitch (pitchTexels): (cx, cz, cos a, sin a), (half length, half width, type, marks), colour and 1 for a disc,
                                 // colour outside the lines of a tennis court, the lines' box (du, dv, half length, half width), colour of the lines
// anti-aliased line of width w (m) at signed distance d, coverage-preserving when w < pixel footprint
float gLn(float d, float w, float pw) {
  float e = max(w, pw);
  return (1.0 - smoothstep(e * 0.5 - pw * 0.5, e * 0.5 + pw * 0.5, abs(d))) * (w / e);
}
// Pitch k at p: rgb = linear surface colour, a = coverage (0 outside). Markings drawn in white.
vec4 gPitch(float k, vec2 p, float pw) {
  int ik = int(k + 0.5) - 1;
  vec4 f0 = texelFetch(uPitch, ivec2(ik * 6, 0), 0), f1 = texelFetch(uPitch, ivec2(ik * 6 + 1, 0), 0), f2 = texelFetch(uPitch, ivec2(ik * 6 + 2, 0), 0);
  vec2 d = p - f0.xy;
  float u = dot(d, f0.zw), v = dot(d, vec2(-f0.w, f0.z));
  float hl = f1.x, hw = f1.y, au = abs(u), av = abs(v);
  int typ = int(f1.z + 0.5), mk = int(f1.w + 0.5);
  bool ring = mk == 4 && hw >= RING_HALF;    // (narrower: a straight for sprints, all of it lanes)
  float edge = ring ? hw - (au <= hl - hw ? av : length(vec2(au - (hl - hw), v)))
                       : f2.w > 0.5 ? hl - length(vec2(u, v)) : min(hl - au, hw - av);
  float cov = smoothstep(-pw, pw, edge);
  if (cov <= 0.0) return vec4(0.0);
  // (w19) its own colour, measured in the sun (pipeline/ground/pitch_colours.py); the kind gives only the pattern, which is 1 in the middle
  float n = gN(p * 0.7) - 0.5, mow = typ < 2 ? (step(0.5, fract(u / 10.0)) - 0.5) * gAA(0.1, pw) : 0.0, grain = 1.0;
  if (typ == 0) grain += 0.16 * mow + 0.10 * n;
  else if (typ == 1) grain += 0.08 * mow + 0.05 * n;
  else if (typ == 2 || typ == 4) grain += 0.11 * n;
  else if (typ == 5) grain += 0.14 * n;
  else if (typ == 7) grain += 0.26 * n;
  else grain += 0.18 * n;
  vec3 col = f2.rgb * grain;
  float ln = 0.0, w = 0.08;
  if (mk > 0 && !ring) { // from here on in the box of the lines
    vec4 bx = texelFetch(uPitch, ivec2(ik * 6 + 4, 0), 0);
    u -= bx.x; v -= bx.y; au = abs(u); av = abs(v); hl = bx.z; hw = bx.w;
  }
  if (mk == 4 && !ring) {
    float lanes = max(1.0, floor(2.0 * hw / 1.22 + 0.2)), lw = 2.0 * hw / lanes;
    ln = gLn((fract((v + hw) / lw + 0.5) - 0.5) * lw, 0.05, pw) * step(av, hw + 0.05);
  } else if (mk == 4) {
    // running track: tartan ring (8 lanes of 1.22 m), natural-grass infield
    float r = hw - edge, tw = min(9.76, hw * 0.45);
    if (edge > tw) col = vec3(0.060, 0.150, 0.030) * (0.95 + 0.1 * n);
    else ln = gLn((fract(edge / 1.22 + 0.5) - 0.5) * 1.22, 0.05, pw);
  } else if (mk > 0) {
    if (mk != 7) ln = max(gLn(au - (hl - 0.06), w, pw) * step(av, hw), gLn(av - (hw - 0.06), w, pw) * step(au, hl));
    if (mk == 1) { // soccer
      float sc = clamp(hw / 34.0, 0.3, 1.0);
      ln = max(ln, gLn(u, 0.12, pw));
      ln = max(ln, gLn(length(vec2(u, v)) - 9.15 * sc, 0.12, pw));
      float pa = hl - 16.5 * sc, pb = 20.16 * sc, ga = hl - 5.5 * sc, gb = 9.16 * sc;
      ln = max(ln, max(gLn(au - pa, 0.12, pw) * step(av, pb), gLn(av - pb, 0.12, pw) * step(pa, au)));
      if (hw > 20.0) ln = max(ln, max(gLn(au - ga, 0.12, pw) * step(av, gb), gLn(av - gb, 0.12, pw) * step(ga, au)));   // (no goal area on a small one)
      ln *= step(au, hl) * step(av, hw);
    } else if (mk == 2) { // tennis: doubles court centred in the polygon
      float HL = min(hl, 11.885), HW = min(hw, 5.485), SW = HW * 0.75;
      col = mix(col, texelFetch(uPitch, ivec2(ik * 6 + 3, 0), 0).rgb * grain, smoothstep(-pw, pw, max(au - HL, av - HW) - 0.03));   // the ground outside its lines
      ln = gLn(au - HL, 0.06, pw) * step(av, HW) + gLn(av - HW, 0.05, pw) * step(au, HL);
      ln = max(ln, gLn(av - SW, 0.05, pw) * step(au, HL));
      ln = max(ln, gLn(au - 6.40, 0.05, pw) * step(av, SW));
      ln = max(ln, gLn(v, 0.05, pw) * step(au, 6.40));
    } else if (mk == 5) { // handball: the line 6 m round a goal 3 m wide, the halfway line
      float gd = length(vec2(hl - au, max(av - 1.5, 0.0)));
      ln = max(ln, max(gLn(gd - 6.0, 0.06, pw) * step(au, hl), gLn(u, 0.06, pw) * step(av, hw)));
    } else if (mk == 6) { // padel: service lines 6.95 m from the net and the line between them; the walls are the edge
      ln = max(gLn(au - 6.95, 0.05, pw), gLn(v, 0.05, pw) * step(au, 7.15));
    } else if (mk == 7) {
      ln = gLn(u, 0.10, pw) * step(av, hw);
    } else if (mk == 8) {
      ln = max(ln, max(gLn(u, 0.08, pw) * step(av, hw), gLn(v, 0.08, pw) * step(au, hl)));
    } else { // basketball
      float HL = hl - 0.06, kd = min(5.8, hl * 0.45);
      ln = max(ln, max(gLn(u, 0.05, pw) * step(av, hw), gLn(length(vec2(u, v)) - 1.8, 0.05, pw)));
      ln = max(ln, max(gLn(au - (HL - kd), 0.05, pw) * step(av, 2.45), gLn(av - 2.45, 0.05, pw) * step(HL - kd, au)) * step(au, hl));
      float b = length(vec2(au - (HL - 1.575), v));
      if (hl > 9.0) ln = max(ln, gLn(b - 6.75, 0.05, pw) * step(au, HL - 1.575 + 0.01) * step(av, hw));
    }
  }
  if (ln > 0.0) col = mix(col, texelFetch(uPitch, ivec2(ik * 6 + 5, 0), 0).rgb, clamp(ln, 0.0, 1.0));
  return vec4(col, cov);
}
#endif
`;

// Fragment body inserted after <map_fragment>. Declares gBumpH (used after normal_fragment_maps).
const HOLE_MAX = 24;            // slots of one ground material (#define HOLE_MAX above): only the holes it can show (w19: 22 between Vigie and the Tunnel in the far view)
export const HOLE_SLOTS = 128;  // holes on the whole map
const MAP = /* glsl */ `
#ifdef TERR_HOLES
vec3 hFace = cross(dFdx(vTerrWorld), dFdy(vTerrWorld));
// the coarse grid's step up the hill in front of a mouth; near the camera the ground is cut at the headwall (walls/cut.js)
// and what is steep there closes a gap beside it. Right at the headwall it is the cut itself (the data is rounded: w16, Fraisse)
bool hTilt = abs(hFace.y) < 0.6 * length(hFace), hFar = distance(vTerrWorld, cameraPosition) > 120.0;
for (int k = 0; k < HOLE_MAX; k++) {
  if (k >= uHoleN) break;
  vec2 ha = uHoleA[k].xy, hd = uHoleA[k].zw - ha;
  float hl = max(length(hd), 1e-3);
  float ht = dot(vTerrWorld.xz - ha, hd) / (hl * hl);
  vec2 hq = vTerrWorld.xz - ha - hd * ht;
  float hc = mix(uHoleB[k].y, uHoleB[k].z, clamp(ht, 0.0, 1.0));
  bool hin = ht >= 0.0 && ht <= 1.0;
  bool hout = (ht < 0.0 && -ht * hl < uHoleC[k].x) || (ht > 1.0 && (ht - 1.0) * hl < uHoleC[k].y);
  // in front of a road tunnel only that step goes (uHoleC.z): the street there climbs or falls, and where it was cut the sky showed
  if (hout) hout = (hTilt && (hFar || max(-ht, ht - 1.0) * hl < 0.15)) || (uHoleC[k].z < 0.5 && vTerrWorld.y > hc - uHoleB[k].w + 0.15);
  if (hout) hout = vTerrWorld.y > hc - uHoleB[k].w;
  if ((hin || hout) && dot(hq, hq) < uHoleB[k].x * uHoleB[k].x && vTerrWorld.y < hc) discard;
}
#endif
float gBumpH = 0.0;
vec3 gNW = vec3(0.0, 1.0, 0.0); float gNk = 0.0;   // PBR world normal + its weight
float gRough = 1.0, gRoughK = 0.0;                   // PBR roughness + its weight
{
  vec3 c = diffuseColor.rgb; // photo, linear
  float dist = length(vTerrWorld - cameraPosition);
#if defined(TERR_NEAR) && defined(USE_MAP)
  vec3 N = normalize(vTerrN);
  vec3 P = vTerrWorld;
  // (w17) from the position seen from the camera, not from the map's: out there a coordinate is good to 0.1 mm, a step to the next pixel is
  // a few mm, and the facet's direction came out 1-2 degrees wrong, different for every pixel: ivy leaves jumped from plane to plane
  vec3 dpx = -(vec4(dFdx(vViewPosition), 0.0) * viewMatrix).xyz, dpy = -(vec4(dFdy(vViewPosition), 0.0) * viewMatrix).xyz;
  vec2 duvx = dFdx(vMapUv), duvy = dFdy(vMapUv);
  vec3 Nf = normalize(cross(dpx, dpy)); if (Nf.y < 0.0) Nf = -Nf; // facet normal sharpens walls
  // slope bands use the smooth vertex normal (lumpy flat cells must stay ground); walls also look
  // at the facet normal, which is sharper on the 2 m DTM
  float ny = min(N.y, mix(N.y, Nf.y, 0.6));
  float near = 1.0 - smoothstep(uGround.x, uGround.y, dist);
  // > ~25°: procedural slope surface, at every distance (the photo is stretched there)
  float steep = smoothstep(0.925, 0.86, N.y);
  if (near > 0.0 || steep > 0.0) {
    float lx = length(dpx), ly = length(dpy);
    float pw = mix(sqrt(lx * ly), max(lx, ly), 0.4); // pixel footprint (m), anisotropy-tolerant
    // imagery texels per metre from derivatives — works for per-chunk textures and far-group atlases
    vec2 tsz = vec2(textureSize(map, 0));
    float tpm = (length(duvx * tsz) + length(duvy * tsz)) / max(length(dpx.xz) + length(dpy.xz), 1e-5);
    float lod0 = log2(max(tpm * 1.5, 1e-3)); // ≈ 1.5 m blur
    vec3 cs = textureLod(map, vMapUv, max(lod0, 0.0)).rgb;
    vec3 cb1 = textureLod(map, vMapUv, lod0 + 2.0).rgb;  // ≈ 6 m
    vec3 cb2 = textureLod(map, vMapUv, lod0 + 4.0).rgb;  // ≈ 24 m
    // 1. soften towards the 1.5 m blur (near only)
    c = mix(c, mix(cs, cb1, 0.45), uGround.w * near);
    // 2. shadow lift: reference = the brighter blur, with a floor so whole shaded streets lift too
    float L = gLum(c), L1 = gLum(cb1), L2 = gLum(cb2);
    vec3 cRef = L1 > L2 ? cb1 : cb2;
    float Lr = max(L1, L2);
    float floorL = 0.10;
    float dk = smoothstep(floorL, floorL * 0.4, Lr);
    cRef = mix(cRef, vec3(gLum(cRef)), dk * 0.6) * max(floorL / max(Lr, 1e-3), 1.0);
    Lr = max(Lr, floorL);
    // photo shadows are blue: pull a blue cast in the reference back to neutral
    cRef = mix(cRef, vec3(gLum(cRef)), smoothstep(0.0, 0.06, cRef.b - cRef.r) * 0.7);
    float shade = max(smoothstep(0.8, 0.4, L / Lr), smoothstep(0.07, 0.02, L) * 0.9);
    vec3 lifted = cRef * clamp(L / max(L1, 1e-3), 0.75, 1.2);
    c = mix(c, lifted, shade * near * uGround.z);
    // 3. classification from the lifted colour blended with its 6 m neighbourhood (sRGB-ish)
    vec3 q = sqrt(max(mix(c, mix(cb1, lifted, shade), 0.5), 0.0));
    float exg = 2.0 * q.g - q.r - q.b;
    float veg = smoothstep(0.025, 0.09, exg) * smoothstep(-0.02, 0.02, q.g - q.b);
    float mx = max(q.r, max(q.g, q.b)), mn = min(q.r, min(q.g, q.b));
    float sat = (mx - mn) / max(mx, 1e-3);
    float lq = dot(q, vec3(0.2126, 0.7152, 0.0722));
    float earth = (1.0 - veg) * smoothstep(0.10, 0.22, sat) * smoothstep(0.03, 0.09, q.r - q.b) * smoothstep(0.32, 0.45, lq);
    float pave = max(1.0 - veg - earth, 0.0);
    // slope context from the 24 m blur (used by the PBR layer choice on banks and by the slope palette)
    vec3 qb = sqrt(max(cb2, 0.0));
    float vegB = smoothstep(0.0, 0.07, 2.0 * qb.g - qb.r - qb.b);
    // Away from the outlines (far off, or not loaded yet) the photo's class stays; ways, squares and areas are never lawn.
    // Sports pitches (slopes-25): nearest-texel pitch ids, painted below.
    vec2 pid = vec2(0.0); float pvK = 1.0, pvM = 0.0, pvB = 0.0, clsK = 0.0, vegS = veg;
    float covPaint = 0.0, covWarm = 0.0; float covK = 0.0, covAsph = 0.0, covGrav = 0.0, covLawn = 0.0; vec3 covC = vec3(0.0);
    if (uClsOn > 0.5 && near > 0.0) {
      // round 3 (gare-w10-15, stfrancois-w10-10): ways, squares and areas (A) are never lawn or earth, even
      // where the photo has tree canopy over the street and the terrain shows through
      float pv = texture(uCls, (P.xz - uClsRect.xy) / uClsRect.zw).a;
      pv = smoothstep(0.3, 0.7, pv);
      // w12 (slopes-w11-13): the mask is the ways at their OSM width; where that width runs onto a bank
      // past the drawn road (Quai Jurigoz), the bank is no pavement
      // (stfrancois-w12-14: only embankment slopes, > ~20°; steep streets such as Rue Mathurin-Cordier keep it)
      pv *= 1.0 - smoothstep(0.94, 0.90, N.y);
      veg *= 1.0 - pv; earth *= 1.0 - pv;
      pvK = pv; pvM = pv; pvB = pv; clsK = 1.0;
      // w11 (slopes-w11-13): an embankment (> ~10°) that is no way or area is not pavement, whatever
      // the photo's grey says (rail yards, Quai Jurigoz): grass and earth
      float bankF = smoothstep(0.94, 0.90, N.y) * (1.0 - pv); // w12: > ~20° (streets up to 15 % are not banks)
      float pm = max(1.0 - veg - earth, 0.0) * bankF;
      veg += pm * 0.6; earth += pm * 0.4;
      vegS = veg;
      earth = min(earth, 1.0 - veg);
      pave = max(1.0 - veg - earth, 0.0);
      ivec2 ci = ivec2(floor((P.xz - uClsRect.xy) / uClsRect.zw * vec2(textureSize(uCls, 0))));
      pid = floor(texelFetch(uCls, ci, 0).gb * 255.0 + 0.5);
    }
    if (uCovWin.w > 0.5 && near > 0.0) {
      vec2 cq = (P.xz - uCovWin.xy) * uCovWin.z;
      if (cq.x > 0.0 && cq.y > 0.0 && cq.x < 1.0 && cq.y < 1.0) {
        vec4 cv = texture(uCov, cq);
        float all4 = cv.r + cv.g + cv.b + min(cv.a * 2.5, 1.0);
        covK = smoothstep(0.25, 0.75, all4) * near;
        // a clean cut close by (the picture has 16 cm texels), its own soft edge further off; a lawn's edge is cut by a spade, not by a ruler
        float e = mix(0.16, 0.5, smoothstep(0.03, 0.2, pw)), nib = (gN(P.xz * 9.0) - 0.5) * 0.10 * gAA(9.0, pw);
        vec3 k = smoothstep(vec3(0.5 - e), vec3(0.5 + e), cv.rgb + nib);
        float nat = min(k.r + k.g + k.b, 1.0);
        k /= max(k.r + k.g + k.b, 1.0);
        covAsph = smoothstep(0.5, 0.8, cv.a / max(1.0 - cv.r - cv.g - cv.b, 0.05));
        covGrav = k.g / max(k.g + k.b, 1e-3);
        veg = mix(veg, k.r, covK); earth = mix(earth, k.g + k.b, covK); pave = mix(pave, 1.0 - nat, covK);
        vegS = mix(vegS, k.r, covK); pvM = mix(pvM, 1.0 - nat, covK);
        covLawn = covK * k.r;
        // its own colour, lit; what the photo shows of light and dark patches in it stays, its crowns, cars and shadows do not
        vec3 cs = texture(uCovCol, cq).rgb;
        // (w19) ground painted by hand (Place de la Riponne) keeps its colour below
        vec4 paint = coverPaint(cs, pw);
        covPaint = covK * (1.0 - nat) * paint.a;
        covC = pow(mix(cs, paint.rgb, step(0.5, paint.a)), vec3(2.2));
        // (w20) its own colour was measured in the sun: where the photo is far below it, it shows a shadow of its own hour, and that one goes.
        // On asphalt and paving only the soft light and dark of a few metres counts: closer to, the photo shows the cars that stood there
        float own = max(gLum(covC), 1e-3), sun6 = gLum(cb1) / own, sun1 = gLum(c) / own;
        float lit6 = smoothstep(0.5, 0.78, sun6), lit1 = lit6 * smoothstep(0.5, 0.78, sun1) * nat;
        float patchy = mix(1.0, clamp(sun6, mix(0.88, 0.82, nat), mix(1.12, 1.18, nat)), lit6) * mix(1.0, clamp(sun1 / max(sun6, 1e-3), 0.88, 1.12), lit1);
        covWarm = covK * covAsph * coverWarm(cs); covC = mix(covC, warmGround(cs, pw), covWarm); patchy = mix(patchy, 1.0, 0.75 * covWarm);
        c = mix(c, covC * mix(patchy, 1.0, covPaint), mix(0.82, 1.0, max(max(covPaint, covWarm), 1.0 - lit1)) * covK);
      }
    }
    // orthophoto artefacts on paved ground (parked cars, people, smears): pixels that stand out from
    // the local paved colour — dark or saturated blobs — are flattened towards it near the camera
    {
      vec3 ref = mix(cb1, cRef, 0.5);
      float dev = length(sqrt(max(c, 0.0)) - sqrt(max(ref, 0.0)));
      float blob = smoothstep(0.06, 0.18, dev) * pave * near;
      c = mix(c, ref * clamp(gLum(c) / max(gLum(ref), 1e-3), 0.85, 1.1), blob * 0.75 * (1.0 - covK));
      // w12 (gare-w11-18): on ways, squares and areas the photo's tree canopy and lawn tints are not the
      // paving's colour: desaturate there
      c = mix(c, vec3(gLum(c)) * vec3(1.02, 1.0, 0.96), 0.85 * pvM * near * (1.0 - covPaint) * (1.0 - covWarm)); // (stfrancois-w12-14: 0.6 -> 0.85)
      // w12 (slopes-w11-13, oldtown-w11-21): bright unpaved ground off the ways (rail verges, campus banks)
      // read as pale sand: pull it down to a grey-brown earth tone
      float pale = smoothstep(0.42, 0.58, lq) * (1.0 - pvM) * clsK * near * (1.0 - veg) * (1.0 - covK);
      c *= mix(vec3(1.0), vec3(0.70, 0.68, 0.64), pale);
    }
    vec3 mul = vec3(0.0); float h = 0.0, hk;
    bool settsBox = P.x > -200.0 && P.x < 250.0 && P.z > -1150.0 && P.z < -780.0;
    vec3 pbrRatio = vec3(1.0); vec3 pbrN = vec3(0.0, 0.0, 1.0); float pbrK = 0.0;
    float nearP = 1.0 - smoothstep(45.0, 90.0, dist); // PBR detail range (tighter than near: cost)
    if (nearP > 0.0 && uPbr > 0.5) {
      // --- PBR layers: 0 grass, 1 soil, 2 gravel, 3 forest, 4 rock, 5 concrete, 6 asphalt
      float asphW = 1.0 - smoothstep(0.36, 0.44, lq);
      float forestF = smoothstep(0.30, 0.22, sqrt(gLum(cb1))) * smoothstep(0.2, 0.6, veg);
      float gravF = smoothstep(0.46, 0.56, lq);
      asphW = mix(asphW, covAsph, covK); gravF = mix(gravF, covGrav, covK); forestF *= 1.0 - covK;
      float litter = covK * smoothstep(0.35, 0.6, gN(P.xz * 0.45 + 9.0));   // earth off the streets lies under trees and shrubs: leaves on it
      vec4 wn = vec4(veg * (1.0 - forestF), earth * (1.0 - gravF) * (1.0 - litter), earth * gravF, veg * forestF + earth * (1.0 - gravF) * litter);   // 0-3
      vec2 wp = vec2(settsBox ? 0.0 : pave * (1.0 - asphW), pave * asphW);   // 5, 6 (the rock is drawn further down)
      if (steep > 0.0) { // banks: grass where the neighbourhood is green, else gravel / ballast (not the stretched photo class)
        wn *= 1.0 - steep; wp *= 1.0 - steep;
        // (slopes-w11-13) bare banks read as grass and soil, as on the real railway banks, not pale gravel
        // (stfrancois-w12-14) inside the paved mask a steep cell is a road edge on a bank: concrete, not grass
        float bG = steep * (1.0 - pvB);
        wn.xyz += bG * vec3(vegB + (1.0 - vegB) * 0.55, (1.0 - vegB) * 0.3, (1.0 - vegB) * 0.15);
        wp.x += steep * pvB;
      }
      // the two strongest layers (no array with a computed index: those live in memory, not in registers)
      int i0 = 0, i1 = 1; float w0 = wn.x, w1 = -1.0;
      #define LAYER(k, w) if (w > w0) { i1 = i0; w1 = w0; i0 = k; w0 = w; } else if (w > w1) { i1 = k; w1 = w; }
      LAYER(1, wn.y) LAYER(2, wn.z) LAYER(3, wn.w) LAYER(5, wp.x) LAYER(6, wp.y)
      #undef LAYER
      float ws = w0 + w1;
      if (ws > 0.02) {
        vec2 tw = vec2(P.x, -P.z), twx = vec2(dpx.x, -dpx.z), twy = vec2(dpy.x, -dpy.z);
        // steeper than ~45°: project on the dominant vertical plane (no smear); the switch line is
        // jittered by noise so it doesn't follow the 2 m facets
        vec3 Tu = vec3(1.0, 0.0, 0.0), Tv = vec3(0.0, 0.0, -1.0);
        if (N.y + (gN(P.xz * 0.9 + P.y * 0.7) - 0.5) * 0.12 < 0.707) {
          bool xd = abs(N.x) + (gN(P.zx * 0.8 + P.y) - 0.5) * 0.2 > abs(N.z);
          Tu = xd ? vec3(0.0, 0.0, N.x >= 0.0 ? -1.0 : 1.0) : vec3(N.z >= 0.0 ? 1.0 : -1.0, 0.0, 0.0);
          Tv = vec3(0.0, 1.0, 0.0);
          tw = vec2(dot(P, Tu), dot(P, Tv)); twx = vec2(dot(dpx, Tu), dot(dpx, Tv)); twy = vec2(dot(dpy, Tu), dot(dpy, Tv));
        }
        vec3 acc = vec3(0.0), base = c; vec4 nacc = vec4(0.0); float racc = 0.0;
        for (int j = 0; j < 2; j++) {
          int L = j == 0 ? i0 : i1;
          float wj = (j == 0 ? w0 : w1) / ws;
          if (j == 1 && wj < 0.15) break;              // weak second layer: not worth 4 taps
          if (j == 0 && w1 / ws < 0.15) wj = 1.0;
          float sc = uPbrScale[L];
          vec4 tap, nt;
          gTap(L, tw * sc, twx * sc, twy * sc, tap, nt);
          vec3 alb = tap.rgb;
          vec3 mean = uPbrMean[L];
          vec3 ratio = clamp(alb / max(mean, vec3(1e-3)), 0.2, 3.5);
          // natural layers also pull luminance halfway to the material's real albedo (the photo of a
          // lawn under/near trees is often canopy or shade, far darker than grass albedo 0.12–0.2)
          float hue = (L == 3 ? mix(uPbrHue[3], 0.22, covK) : uPbrHue[L]) * (1.0 - covWarm);     // litter: the measured colour of the place counts
          float Lb = mix(gLum(base), gLum(mean), 0.6 * hue);
          vec3 lc = mix(base * ratio * (Lb / max(gLum(base), 1e-3)), alb * (Lb / max(gLum(mean), 1e-3)), hue);
          nt.xy *= L == 0 ? 0.55 : 1.0;          // lawn: soften (no glitter at grazing angles)
          acc += wj * lc; nacc += wj * nt;
          racc += wj * max(tap.a, L == 6 ? 0.55 : 0.7); // natural ground is never glossy
          pbrRatio = j == 0 ? ratio : mix(pbrRatio, ratio, wj);
        }
        // macro variation (breaks any remaining repetition, 8–30 m blotches)
        float macro = 1.0 + (gN(P.xz * 0.035) - 0.5) * 0.14 + (gN(P.xz * 0.21 + 3.0) - 0.5) * 0.08;
        float k = nearP * min(ws * 1.4, 1.0);
        c = mix(c, acc * macro, k);
        pbrN = normalize(nacc.xyz); pbrK = k;
        gRough = racc; gRoughK = k;
        c *= mix(1.0, nacc.w, 0.35 * k); // baked AO of the material (cavities)
        // tangent frame of the projection plane, projected onto the terrain
        vec3 T = normalize(Tu - N * dot(N, Tu)), B = normalize(Tv - N * dot(N, Tv));
        gNW = normalize(T * pbrN.x + B * pbrN.y + N * pbrN.z); gNk = k;
      }
    }
    bool pbrOn = uPbr > 0.5;
    if (near > 0.0) {
      vec2 p = P.xz;
      if (veg > 0.01) {
        // push photo greens (olive, often shaded) towards the art-direction lawn palette
        vec3 lawn = mix(vec3(0.064, 0.171, 0.026), vec3(0.114, 0.275, 0.042), gN(p * 0.35));
        float Lv = gLum(c);
        c = mix(c, lawn * (clamp(Lv, 0.07, 0.2) / gLum(lawn)), veg * near * 0.55);
        mul += veg * gGrass(p, pw, hk);
        h += min(veg, smoothstep(0.85, 1.0, vegS)) * hk;   // (w17) level at its ragged edge: the step drew a line of white dots around every lawn
      }
      if (earth > 0.01 && !pbrOn) { mul += earth * gEarth(p, pw, hk); h += earth * hk; }
      float asph = mix(1.0 - smoothstep(0.36, 0.44, lq), covAsph, covK);
      if (pave > 0.01 && (!pbrOn || settsBox)) {
        // old town (Cité, Palud, Riponne): granite setts; elsewhere flagstones
        bool setts = P.x > -200.0 && P.x < 250.0 && P.z > -1150.0 && P.z < -780.0;
        vec3 pm = vec3(0.0);
        if (asph > 0.01 && !pbrOn) { pm += asph * gAsphalt(p, pw, hk); h += pave * asph * hk; }
        if (asph < 0.99) { pm += (1.0 - asph) * gPaving(p, pw, setts, hk); h += pave * (1.0 - asph) * hk; }
        mul += pave * pm;
      }
      // procedural detail: full before the PBR sets load; afterwards only the old-town setts
      // (grass keeps half of its procedural blades on top of the scan: crisper at grazing angles)
      float procK = 1.0;
      if (pbrOn) {
        // only grass blades (half) and old-town setts remain; fill the skipped classes with 1.0
        float used = veg + (settsBox ? pave * (1.0 - asph) : 0.0);   // (w19: by the cover, as above: bright asphalt in the old town had no share at all and was black)
        mul += vec3(max(1.0 - used, 0.0));
        procK = 0.5 + 0.5 * (settsBox ? pave : 0.0);
      }
      c *= mix(vec3(1.0), mul, near * procK);
      h *= procK;
      if (covK > 0.01 && P.x > ${BROKEN_SLABS[0].toFixed(1)} && P.z > ${BROKEN_SLABS[1].toFixed(1)} && P.x < ${BROKEN_SLABS[2].toFixed(1)} && P.z < ${BROKEN_SLABS[3].toFixed(1)}) {
        float s = covK * near * pave * (1.0 - asph) * (1.0 - smoothstep(0.1, 0.3, pw));     // (far off their mean colour is left)
        if (s > 0.01) {
          vec2 b = gBroken(p); float gap = 0.004 + 0.016 * gN(p * 2.3), joint = 1.0 - smoothstep(gap, gap + max(pw * 1.3, 0.01), b.y), fine = gN(p * 23.0) * gAA(23.0, pw);
          vec3 stone = mix(vec3(1.10, 1.0, 0.85), vec3(0.94, 0.99, 1.03), fract(b.x * 7.0)) * (0.78 + 0.4 * fract(b.x * 13.0)) * (0.8 + 0.3 * gN(p * 6.0) + 0.14 * fine);
          vec3 moss = mix(vec3(0.080, 0.068, 0.045), vec3(0.070, 0.110, 0.028), smoothstep(0.35, 0.6, gN(p * 3.1 + 40.0))) * (0.7 + 0.6 * fine);
          c = mix(c, mix(c * stone, moss, joint), s);
          h += s * (0.010 * smoothstep(gap * 0.5, gap + 0.03, b.y) + 0.004 * fine);
        }
      }
      if (pid.x > 0.5) {
        vec4 pa = gPitch(pid.x, p, pw);
        if (pa.a < 0.999 && pid.y > 0.5) { vec4 pb = gPitch(pid.y, p, pw); pa = vec4(mix(pb.rgb, pa.rgb, pa.a), max(pa.a, pb.a)); }
        // w12 (stfrancois-w12-12): a pitch is flat. Where its fitted rectangle runs off the field onto a bank
        // (Béthusy: 8 m down at its east end) the turf and lines stop from ~4° and the bank keeps its own ground
        float k = pa.a * near * smoothstep(0.990, 0.998, N.y);
        c = mix(c, pa.rgb, k);
        h *= 1.0 - k; gNk *= 1.0 - k * 0.8; gRough = mix(gRough, 0.9, k); gRoughK = max(gRoughK, k);
      }
    }
    // 4. slopes, at every distance (the photo is stretched there):
    //    25–35°: earth / grass, tinted from the photo's local average;
    //    > 35°: an overgrown bank: ivy and scrub, molasse rock showing through in patches. (The real retaining
    //    walls are meshes of their own; masonry courses drawn here followed the 2 m triangles as crooked pyramids.)
    if (steep > 0.0) {
      // (w20) a mown bank stays a lawn up to some 42°: one steeper cell of the 2 m grid was a dark square of ivy in it (Tribunal fédéral)
      float rockW = smoothstep(mix(0.845, 0.76, covLawn), mix(0.78, 0.68, covLawn), N.y);
      float wall = smoothstep(0.55, 0.40, ny);
      // which plane to project on: mostly the facet's own direction (the smooth normal of a 2 m wide face may point along
      // it, and leaves and bedding were drawn out into stripes)
      vec3 w3 = pow(abs(normalize(mix(N, Nf, 0.7))), vec3(4.0)); w3 /= max(w3.x + w3.y + w3.z, 1e-4);
      const mat2 RT = mat2(0.8, 0.6, -0.6, 0.8); // turned: value noise shows its square cells on a plane face
      vec2 ua = RT * vec2(P.z, P.y), ub = RT * vec2(P.x, P.y), uc = RT * P.xz;
      // triplanar value noise at frequency f, anti-aliased
      #define TRI(f, o) (gAA(f, pw) * (w3.x * gN(ua * (f) + (o)) + w3.z * gN(ub * (f) + (o)) + w3.y * gN(uc * (f) + (o)) - 0.5))
      vec3 tintRef = mix(cRef, cb2, 0.5);
      float Lt = clamp(gLum(tintRef), 0.10, 0.32);
      float big = TRI(0.12, 0.0), mid = TRI(0.9, 3.0), fine = TRI(6.0, 7.0), grit = TRI(24.0, 1.0);
      // --- earth / grass (25–35°, and the grass tufts on rock) ---
      float grassM = smoothstep(0.42, 0.58, 0.5 + big * 0.5 + mid * 0.45 + (vegB - 0.2) * 1.1 + fine * 0.15);
      // bare banks (slopes-07, oldtown-28): stony grey (ballast, rubble, concrete) tinted a little by the
      // photo; brown soil only where the neighbourhood photo really is brown. No pale sand.
      float mxB = max(qb.r, max(qb.g, qb.b));
      float satB = (mxB - min(qb.r, min(qb.g, qb.b))) / max(mxB, 1e-3);
      float soilB = smoothstep(0.12, 0.24, satB) * smoothstep(0.02, 0.06, qb.r - qb.b) * (1.0 - vegB);
      vec3 hueT = tintRef / max(gLum(tintRef), 1e-3);
      vec3 stoneC = mix(vec3(1.0, 0.99, 0.96), hueT, 0.2) * clamp(gLum(tintRef) * 0.75, 0.06, 0.15);
      vec3 soilC = mix(vec3(1.10, 0.95, 0.78), hueT, 0.5) * clamp(Lt * 0.7, 0.06, 0.14);
      float peb = smoothstep(0.1, 0.35, grit + fine * 0.5);
      vec3 earthC = mix(stoneC, soilC, soilB) * (0.9 + big * 0.5 + mid * 0.35 + fine * 0.45 + grit * 0.55) * (0.85 + 0.3 * peb);
      vec3 grassC = mix(vec3(0.064, 0.171, 0.026), vec3(0.114, 0.275, 0.042), 0.5 + big)
        * (clamp(Lt, 0.10, 0.2) / 0.16) * (0.95 + mid * 0.4 + fine * 0.45 + grit * 0.35);
      // slope grass: muted, pulled towards the photo's own hue so lawn edges don't glow from the air
      grassC = mix(grassC, vec3(gLum(grassC)), 0.3);
      grassC = mix(grassC, mix(cb2, tintRef, 0.5) * (gLum(grassC) / max(gLum(mix(cb2, tintRef, 0.5)), 1e-3)), 0.35 * vegB);
      vec3 slopeC = mix(earthC, grassC, grassM);
      slopeC *= mix(vec3(1.0), pbrRatio, pbrK);
      float sh = (mid * 0.06 + fine * 0.03 + grit * 0.01) * (1.0 - pbrK * 0.7);
      // --- molasse rock (> 35°): grey-green sandstone with horizontal bedding ---
      if (rockW > 0.0) {
        float yb = P.y + big * 3.0 + mid * 0.6; // wavy bedding planes
        float bed = gN(vec2(yb * 0.9, 0.0)) * 0.6 + gN(vec2(yb * 3.1, 5.0)) * 0.4 * gAA(3.1, pw);
        float bedLine = (1.0 - smoothstep(0.0, 0.12 + pw * 0.6, abs(fract(yb * 0.55) - 0.5) * 2.0 - 0.86)) * gAA(1.2, pw);
        vec3 molasse = mix(vec3(0.31, 0.29, 0.23), vec3(0.26, 0.27, 0.23), bed); // grey-green molasse sandstone
        molasse = mix(molasse, tintRef * (0.36 / Lt), 0.25);
        float rv = 0.92 + (bed - 0.5) * 0.35 + mid * 0.3 + fine * 0.3 + grit * 0.25 - bedLine * 0.25;
        molasse *= 0.78 - 0.2 * smoothstep(0.35, 0.75, gN(vec2((P.x + P.z) * 0.8, P.y * 0.12))); // damp streaks run down it
        vec3 rockC = molasse * rv;
        rockC *= 1.0 - 0.3 * wall; // sheer faces: darker, weathered
        // ivy and scrub in large patches with a ragged edge, thinner where the photo shows no green around; the rock is
        // in its shade along that edge
        float ivF = 0.66 + (vegB - 0.35) * 0.5 + big * 1.1 + mid * 0.4 + fine * 0.22 + grit * 0.10;
        float ivy = smoothstep(0.47, 0.53, ivF), under = 1.0 - 0.5 * smoothstep(0.22, 0.47, ivF);
        vec2 leaf = gIvy(Nf.y > 0.8 ? P.xz : abs(Nf.x) > abs(Nf.z) ? vec2(P.z, P.y) : vec2(P.x, P.y), pw);
        vec3 ivyC = mix(vec3(0.030, 0.072, 0.016), vec3(0.078, 0.138, 0.032), smoothstep(0.2, 0.8, fine * 0.7 + mid * 0.8 + big + 0.5))
          * leaf.x * (0.92 + grit * 0.4 + mid * 0.9 + big * 0.4);
        rockC = mix(rockC * under, ivyC, ivy);
        float rh = mix(bed * 0.06 + fine * 0.03 + grit * 0.012 - bedLine * 0.03, 0.10 + mid * 0.45 + fine * 0.08 + leaf.y * min(0.012, pw * 0.5), ivy);
        if (uPbr > 0.5 && nearP > 0.0) {
          // triplanar CC0 rock or, under the ivy, the grass scan's leaves (Golus whiteout blend): detail ratio
          // on the colour above
          float ly = ivy > 0.5 ? 0.0 : 4.0;
          int li = int(ly);
          float sc = uPbrScale[li] * (ivy > 0.5 ? 0.4 : 1.0); // the grass scan enlarged: sprays of leaves
          vec3 sg = sign(N); sg = mix(vec3(1.0), sg, abs(sg)); // no zero signs
          vec4 aX, nX, aY, nY, aZ, nZ;
          aX = aY = aZ = vec4(uPbrMean[li], 0.9); nX = nY = nZ = vec4(0.0, 0.0, 1.0, 1.0);
          vec2 uX = vec2(P.z * sg.x, P.y), uY = vec2(P.x * sg.y, P.z), uZ = vec2(-P.x * sg.z, P.y);
          if (w3.x > 0.12) gTap1(ly, uX * sc, vec2(dpx.z * sg.x, dpx.y) * sc, vec2(dpy.z * sg.x, dpy.y) * sc, aX, nX);
          if (w3.y > 0.12) gTap1(ly, uY * sc, vec2(dpx.x * sg.y, dpx.z) * sc, vec2(dpy.x * sg.y, dpy.z) * sc, aY, nY);
          if (w3.z > 0.12) gTap1(ly, uZ * sc, vec2(-dpx.x * sg.z, dpx.y) * sc, vec2(-dpy.x * sg.z, dpy.y) * sc, aZ, nZ);
          vec3 w3t = w3 * step(vec3(0.12), w3); w3t /= max(w3t.x + w3t.y + w3t.z, 1e-4);
          vec4 ra = aX * w3t.x + aY * w3t.y + aZ * w3t.z;
          vec3 rr = clamp(ra.rgb / max(uPbrMean[li], vec3(1e-3)), 0.25, 3.0);
          vec3 det = mix(vec3(gLum(rr)), rr, 0.35);
          rockC = mix(rockC, ivy > 0.5 ? ivyC * det : molasse * (0.92 + (bed - 0.5) * 0.3 - bedLine * 0.2) * (1.0 - 0.3 * wall) * under * det, nearP);
          vec3 tnX = vec3(nX.xy + N.zy, abs(nX.z) * N.x);
          vec3 tnY = vec3(nY.xy + N.xz, abs(nY.z) * N.y);
          vec3 tnZ = vec3(nZ.xy + N.xy, abs(nZ.z) * N.z);
          vec3 rn = normalize(tnX.zyx * w3t.x + tnY.xzy * w3t.y + tnZ.xyz * w3t.z);
          float kr = nearP * rockW * steep;
          gNW = normalize(mix(gNW, rn, kr / max(gNk + kr, 1e-3))); gNk = max(gNk, kr);
          gRough = mix(gRough, ra.a, kr); gRoughK = max(gRoughK, kr);
          rh *= 1.0 - nearP * 0.7 * (1.0 - ivy); // the normal map carries the rock's near detail now
        }
        slopeC = mix(slopeC, rockC, rockW);
        sh = mix(sh, rh, rockW);
      }
      #undef TRI
      c = mix(c, slopeC, steep);
      h = mix(h, sh, steep);
    }
    gBumpH = h * max(near, steep * (1.0 - smoothstep(uGround.y * 2.0, uGround.y * 4.0, dist))) * uBump;
  }
#endif
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, uSat);
  c = max(uPivot + (c - uPivot) * uContrast, 0.0);
#ifdef TERR_NEAR
  // (report 113) a drive of warm asphalt has the colour of its ways (roads/index.js), near and far: only its grain is the ground's
  if (uCovWin.w > 0.5 && P.x > ${WARM_ASPHALT.box[0].toFixed(1)} && P.z > ${WARM_ASPHALT.box[1].toFixed(1)} && P.x < ${WARM_ASPHALT.box[2].toFixed(1)} && P.z < ${WARM_ASPHALT.box[3].toFixed(1)}) {
    vec2 cq = (P.xz - uCovWin.xy) * uCovWin.z;
    if (min(cq.x, cq.y) > 0.0 && max(cq.x, cq.y) < 1.0) {
      vec3 cs = textureLod(uCovCol, cq, 0.0).rgb, w = warmGround(cs, length(dpx));
      c = mix(c, w * mix(1.0, clamp(gLum(c) / gLum(w), 0.7, 1.15), 0.7 * near), coverWarm(cs));
    }
  }
#endif
  float fade = 1.0 - smoothstep(25.0, 140.0, dist);
  if (fade > 0.0) {
    vec2 p = vTerrWorld.xz;
    float n = terrNoise(p * 0.45) * 0.45 + terrNoise(p * 1.9) * 0.35 + terrNoise(p * 7.3) * 0.2;
    c *= 1.0 + (n - 0.5) * 2.0 * uDetail * fade;
  }
  diffuseColor.rgb = c;
}`;

const NORMAL = /* glsl */ `
#ifdef TERR_NEAR
vec3 gFace = normal; // the ground's own direction, before scans and relief
if (gNk > 0.0) normal = normalize(mix(normal, normalize(mat3(viewMatrix) * gNW) * faceDirection, gNk));
{
  vec2 dH = vec2(dFdx(gBumpH), dFdy(gBumpH));
  float dl = length(dH);
  if (dl > 0.0) {
    // limit the bump slope to ~1 (m/m) so class/branch edges can't make sparkles
    float pwv = max(length(dFdx(vViewPosition)), length(dFdy(vViewPosition)));
    dH *= min(1.0, pwv / dl);
    normal = gPerturb(-vViewPosition, normal, dH, faceDirection);
  }
}
#if NUM_DIR_LIGHTS > 0
{ // relief never catches the sun on ground that is turned away from it (the edges of the ivy glowed white in the shade)
  vec3 sunV = directionalLights[0].direction;
  float own = dot(gFace, sunV), lift = dot(normal, sunV) - max(own, 0.0);
  if (lift > 0.0 && own < 0.25) normal = normalize(normal - sunV * lift * (1.0 - smoothstep(0.0, 0.25, own)));
}
#endif
#endif`;

// (w17) The ground may stand up to 3 cm over the paving laid on it (roads/drape.js). Further off the paving's own depth bias
// hides that, in the 5 m before the camera dark or green triangles showed in paths. So the ground lies 7 cm further from the
// eye than it is: in the depth buffer only, nothing moves on the screen. (Clip space z = A·z + B, w = −z; B = [3][2].)
export const back = (m) => `gl_Position.z -= projectionMatrix[3][2] * ${m.toFixed(2)} / (max(gl_Position.w, 0.5) + ${m.toFixed(2)});`;
const BACK = back(0.07);

/**
 * Patch a MeshStandardMaterial for terrain. `uniforms` = shared uniform objects (grading + ground);
 * `near` = enable the near-field detail (false on the 'low' preset).
 */
export function patchGroundMaterial(material, uniforms, { near = true } = {}) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    if (material.userData?.holes) Object.assign(shader.uniforms, material.userData.holes);
    if (material.userData?.holes) shader.defines = { ...(shader.defines || {}), TERR_HOLES: '' };
    if (near) shader.defines = { ...(shader.defines || {}), TERR_NEAR: '' };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTerrWorld;\nvarying vec3 vTerrN;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvTerrWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvTerrN = normalize(mat3(modelMatrix) * objectNormal);\n' + BACK);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${COMMON}`)
      .replace('#include <map_fragment>', `#include <map_fragment>\n${MAP}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n#ifdef TERR_NEAR\nroughnessFactor = mix(roughnessFactor, gRough, gRoughK);\n#endif`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${NORMAL}`);
  };
  material.customProgramCacheKey = () => (near ? 'terrain-ground-v30-near' : 'terrain-ground-v30-far') + (material.userData?.holes ? '-holes' : '');
  return material;
}

/**
 * The terrain holes (tunnels, open stairs) that touch any of these rectangles, as the uniforms of one ground
 * material, or null. Only those materials run the hole loop and its discard, each over its own few holes (w15), so a
 * new well costs nothing anywhere else.
 */
export function holesIn(uniforms, rects, margin = 8) {
  const own = [];
  for (let k = 0; k < uniforms.uHoleN.value; k++) {
    const a = uniforms.uHoleA.value[k], m = margin + uniforms.uHoleB.value[k].x;
    if (rects.some((e) => Math.max(a.x, a.z) + m > e.x0 && Math.min(a.x, a.z) - m < e.x1 && Math.max(a.y, a.w) + m > e.z0 && Math.min(a.y, a.w) - m < e.z1)) own.push(k);
  }
  if (!own.length) return null;
  if (own.length > HOLE_MAX) console.warn(`[ground] ${own.length} terrain holes in one chunk, ${HOLE_MAX} slots`);
  const pick = (u) => ({ value: Array.from({ length: HOLE_MAX }, (_, i) => u.value[own[i] ?? own[0]]) });
  return { uHoleA: pick(uniforms.uHoleA), uHoleB: pick(uniforms.uHoleB), uHoleC: pick(uniforms.uHoleC), uHoleN: { value: Math.min(own.length, HOLE_MAX) } };
}

/**
 * Split the triangles of a ground mesh: [those no hole of `holes` (holesIn) can touch, the others], or null when none is near one.
 * Only the others need the material that discards. The graphics card cannot know what a discarding surface hides before it has
 * shaded it, so with whole 250 m squares in that material it shaded all the ground behind the houses too (w17: 25 squares, 4 ms at the Flon).
 */
export function splitAtHoles(positions, indices, holes, eps = 0.05) {
  const H = [];
  for (let k = 0; k < holes.uHoleN.value; k++) {
    const a = holes.uHoleA.value[k], b = holes.uHoleB.value[k], c = holes.uHoleC.value[k];
    const L = Math.max(Math.hypot(a.z - a.x, a.w - a.y), 1e-3), dx = (a.z - a.x) / L, dz = (a.w - a.y) / L;
    H.push({ x: a.x, z: a.y, dx, dz, t0: -c.x - eps, t1: L + c.y + eps, w: b.x + eps, top: Math.max(b.y, b.z) + eps });
  }
  const n = indices.length / 3, near = new Uint8Array(n), P = positions;
  let count = 0;
  for (let q = 0; q < n; q++) {
    const i = indices[q * 3] * 3, j = indices[q * 3 + 1] * 3, k = indices[q * 3 + 2] * 3;
    const low = Math.min(P[i + 1], P[j + 1], P[k + 1]);
    for (const h of H) {
      if (low > h.top) continue;
      const ti = (P[i] - h.x) * h.dx + (P[i + 2] - h.z) * h.dz, tj = (P[j] - h.x) * h.dx + (P[j + 2] - h.z) * h.dz, tk = (P[k] - h.x) * h.dx + (P[k + 2] - h.z) * h.dz;
      if (Math.max(ti, tj, tk) < h.t0 || Math.min(ti, tj, tk) > h.t1) continue;
      const si = (P[i + 2] - h.z) * h.dx - (P[i] - h.x) * h.dz, sj = (P[j + 2] - h.z) * h.dx - (P[j] - h.x) * h.dz, sk = (P[k + 2] - h.z) * h.dx - (P[k] - h.x) * h.dz;
      if (Math.max(si, sj, sk) < -h.w || Math.min(si, sj, sk) > h.w) continue;
      near[q] = 1; count++;
      break;
    }
  }
  if (!count) return null;
  const rest = new indices.constructor((n - count) * 3), cut = new indices.constructor(count * 3);
  for (let q = 0, r = 0, c = 0; q < n; q++) for (let v = 0; v < 3; v++) { if (near[q]) cut[c++] = indices[q * 3 + v]; else rest[r++] = indices[q * 3 + v]; }
  return [rest, cut];
}

/** Uniform objects for patchGroundMaterial (share one set across all chunks). */
export function groundUniforms(THREE, opts = {}) {
  const o = { ...GROUND_DEFAULTS, ...opts };
  return {
    uSat: { value: 0.86 },
    uContrast: { value: 0.9 },
    uPivot: { value: 0.16 },
    uDetail: { value: 0.16 },
    uGround: { value: new THREE.Vector4(o.nearStart, o.nearEnd, o.lift, o.soften) },
    uBump: { value: o.bump },
    uPbr: { value: 0 },
    uPbrAlb: { value: null },
    uPbrNrm: { value: null },
    uPbrMean: { value: GROUND_LAYERS.map(() => new THREE.Vector3(0.2, 0.2, 0.2)) },
    uPbrScale: { value: GROUND_LAYERS.map((l) => 1 / l.sizeM) },
    uPbrHue: { value: GROUND_LAYERS.map((l) => l.hue) },
    uPbrTurn: { value: Float32Array.from(groundTurns(GROUND_LAYERS.length).flat()) },
    uCov: { value: null },
    uCovCol: { value: null },
    uCovWin: { value: new THREE.Vector4(0, 0, 1, 0) },
    uCls: { value: null },
    uHoleA: { value: Array.from({ length: HOLE_SLOTS }, () => new THREE.Vector4()) },
    uHoleB: { value: Array.from({ length: HOLE_SLOTS }, () => new THREE.Vector4()) },
    uHoleC: { value: Array.from({ length: HOLE_SLOTS }, () => new THREE.Vector4()) },
    uHoleN: { value: 0 },
    uClsRect: { value: new THREE.Vector4(-1250, -1500, 2500, 3000) },
    uClsOn: { value: 0 },
    uPitch: { value: null },
  };
}

/**
 * Where the terrain is cut away: tunnel barrels, open metro stairs, track mouths. The walls and metro layers load
 * the same two files at boot, so the cuts are there with the first frame (w14: they came with the lawn mask 4 s
 * after `ready`; until then tunnels and metro stairs looked filled in).
 */
export async function loadGroundHoles(assets, uniforms) {
  // w12: through-barrel holes (walls/walls.json.gz, k = 'barrel': p = x, z, floor, ceiling per point)
  try {
    const wj = unpackWalls(await assets.loadJSON(WALLS_FILE));
    let n = 0;
    for (const w of wj?.walls ?? []) {
      if (w.k !== 'barrel') continue;
      const p = w.p, hw = (w.open?.[0] ?? 7) / 2 + 0.05;
      for (let k = 0; k + 7 < p.length; k += 4) {
        if (w.dig && !w.dig.includes(k / 4)) continue; // deep under the hill
        if (n >= HOLE_SLOTS) { console.warn('[ground] out of terrain hole slots'); break; }
        uniforms.uHoleA.value[n].set(p[k], p[k + 1], p[k + 4], p[k + 5]);
        uniforms.uHoleB.value[n].set(hw, p[k + 3] + 0.05, p[k + 7] + 0.05, (w.open?.[1] ?? 4.5) + 0.05);
        uniforms.uHoleC.value[n++].set(k === 0 ? 2.9 : 0, k + 8 >= p.length ? 2.9 : 0, 1, 0);
      }
    }
    // w15: a mouth that stays closed shows the first d m of its tunnel
    for (const w of wj?.walls ?? []) {
      if (w.k !== 'portal' || w.thru || !w.open || w.y0 == null || n >= HOLE_SLOTS) continue;
      const p = w.p, e = p.length - 4, L = Math.hypot(p[e] - p[0], p[e + 1] - p[1]), x = (p[0] + p[e]) / 2, z = (p[1] + p[e + 1]) / 2;
      const D = (w.d || 3) * w.s, ix = ((p[e + 1] - p[1]) / L) * D, iz = (-(p[e] - p[0]) / L) * D, top = w.y0 + w.open[1] + 0.05; // into the hill
      uniforms.uHoleA.value[n].set(x, z, x + ix, z + iz);
      uniforms.uHoleB.value[n].set(w.open[0] / 2 + 0.05, top, top, w.open[1] + 0.05);
      uniforms.uHoleC.value[n++].set(2.9, 0, 1, 0);
    }
    uniforms.uHoleN.value = n;
  } catch (err) { console.warn('[ground] no tunnel holes', err); }
  // w19: mouths of the subways for people on foot (subways/subways.json `holes`: x, z of the mouth, x, z in the hill, half width, top, height,
  // m cut in front of it, only the step up to the hill there, top at the inner end where it is another)
  try {
    const sj = await assets.loadJSON('subways/subways.json');
    let n = uniforms.uHoleN.value;
    for (const [x0, z0, x1, z1, hw, top, h, out, step, top1 = top] of (sj?.subways ?? []).flatMap((s) => s.holes ?? [])) {
      if (n >= HOLE_SLOTS) { console.warn('[ground] out of terrain hole slots'); break; }
      uniforms.uHoleA.value[n].set(x0, z0, x1, z1);
      uniforms.uHoleB.value[n].set(hw, top, top1, h);
      uniforms.uHoleC.value[n++].set(out, 0, step, 0);
    }
    uniforms.uHoleN.value = n;
  } catch (err) { console.warn('[ground] no subway holes', err); }
  // w19: under the deck of the arch of the Avenue d'Ouchy
  for (const [a0, i0, a1, i1, hw, top, out = 0, low = top - 9, past = 0] of ARCH_HOLES) {
    const n = uniforms.uHoleN.value;
    if (n >= HOLE_SLOTS) break;
    uniforms.uHoleA.value[n].set(...archAt(a0, i0), ...archAt(a1, i1));
    uniforms.uHoleB.value[n].set(hw, top, top, top - low);
    uniforms.uHoleC.value[n].set(out, past, 0, 0);
    uniforms.uHoleN.value = n + 1;
  }
  // w19: the open bays of the Parking Riponne and the ground under its ledge, the hall of the car park Mon-Repos
  for (const [x0, z0, x1, z1, hw, top, low] of [...PARKING_HOLES, ...REPOS_HOLES, ...PARK_HOLES]) {
    const n = uniforms.uHoleN.value;
    if (n >= HOLE_SLOTS) break;
    uniforms.uHoleA.value[n].set(x0, z0, x1, z1);
    uniforms.uHoleB.value[n].set(hw, top, top, top - low);
    uniforms.uHoleC.value[n].set(0, 0, 0, 0);
    uniforms.uHoleN.value = n + 1;
  }
  // w12, w14: open stairs and ramps down to the metro (metro/metro.json `stairwells`, drawn by the metro layer):
  // the terrain inside the pit walls is discarded so the flight shows. Same hole slots as the barrels. Past
  // `cover` the stair is under the ground anyway.
  try {
    const mj = await assets.loadJSON('metro/metro.json');
    let n = uniforms.uHoleN.value;
    for (const s of mj?.stairwells ?? []) {
      const L = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]), tx = (s.b[0] - s.a[0]) / L, tz = (s.b[1] - s.a[1]) / L;
      if (n >= HOLE_SLOTS) { console.warn('[ground] out of terrain hole slots'); break; }
      const u0 = s.prof[0][0], u1 = Math.min(s.cover ?? L, L);
      let c = -Infinity;
      for (const r of s.rim) c = Math.max(c, r[1], r[2]);
      c = s.cut ?? c + 0.6;   // ceiling: over the ground beside the cut (`cut`: in a house, where the ground map lies higher)
      uniforms.uHoleA.value[n].set(s.a[0] + tx * u0, s.a[1] + tz * u0, s.a[0] + tx * u1, s.a[1] + tz * u1);
      uniforms.uHoleB.value[n].set(s.w / 2 - 0.18, c, c, s.drop + 1);
      uniforms.uHoleC.value[n].set(0, 0, 0, 0);
      n++;
      if (!s.under || n >= HOLE_SLOTS) continue;
      // the ground also dips into the covered end: cut it there up to the ceiling (headroom over the last floor)
      const f = s.prof[s.prof.length - 1][1] + (s.head ?? 2.7);
      uniforms.uHoleA.value[n].set(s.a[0] + tx * u1, s.a[1] + tz * u1, s.b[0], s.b[1]);
      uniforms.uHoleB.value[n].set(s.w / 2 - 0.18, f, f, 6);
      uniforms.uHoleC.value[n].set(0, 0, 0, 0);
      n++;
    }
    for (const h of [...(mj?.holes ?? []), ...(mj?.platformHoles ?? [])]) {   // track mouths whose grid cell climbs inside the opening; w30: the ground under the slabs of the Gare's platforms, along their stairs
      // w17, Grancy: the ground over the tunnel is lower than the top of the opening in front: cut only below `back` there
      const L = Math.hypot(h.b[0] - h.a[0], h.b[1] - h.a[1]), t = h.back ? 0.3 / L : 1; // 0.3 m in: under the headwall
      const x = h.a[0] + (h.b[0] - h.a[0]) * t, z = h.a[1] + (h.b[1] - h.a[1]) * t;
      if (n + (h.back ? 2 : 1) > HOLE_SLOTS) { console.warn('[ground] out of terrain hole slots'); break; }
      uniforms.uHoleA.value[n].set(h.a[0], h.a[1], x, z);
      uniforms.uHoleB.value[n].set(h.w / 2, h.top, h.top, h.h);
      uniforms.uHoleC.value[n++].set(h.out ?? 0, 0, 0, 0);
      if (!h.back) continue;
      uniforms.uHoleA.value[n].set(x, z, h.b[0], h.b[1]);
      uniforms.uHoleB.value[n].set(h.w / 2, h.back, h.back, h.h);
      uniforms.uHoleC.value[n++].set(0, 0, 0, 0);
    }
    uniforms.uHoleN.value = n;
  } catch (err) { console.warn('[ground] no stairwell holes', err); }
  return uniforms.uHoleN.value;
}

async function loadCover(ctx, uniforms) {
  const [{ parseCover, GroundCover }, { default: earcut }, buf] = await Promise.all([import('./cover.js'), import('earcut'), ctx.assets.loadBinary('terrain/cover.bin.gz', { priority: 'low' })]);
  return new GroundCover(ctx, uniforms, parseCover(buf), earcut);
}

const PITCH_TEXELS = 6;
/** What gPitch() reads of every pitch, six texels each (see uPitch): its frame, size and kind, its measured colour, the one outside a tennis court's lines, where
 *  its lines are and their colour. Colours are the photo's own values, as those of the ground cover. */
export function pitchTexels(pitches) {
  const out = new Float32Array(Math.max(pitches.length, 1) * PITCH_TEXELS * 4), lin = (c) => c.map((v) => (v / 255) ** 2.2), WHITE = [0.72, 0.72, 0.70];
  pitches.forEach((p, k) => out.set([p.c[0], p.c[1], Math.cos(p.a), Math.sin(p.a), p.l, p.w, p.t, p.m, ...lin(p.k), p.r ? 1 : 0, ...lin(p.o ?? p.k), 0,
    ...(p.q ?? [0, 0, p.l, p.w]), ...(p.i ? lin(p.i) : WHITE), 0], k * PITCH_TEXELS * 4));
  return out;
}

/**
 * After `ready`: the outlines of what covers the ground (terrain/cover.bin.gz, cover.js) and, as one RGBA8 texture 1250 x 1500, the
 * paved mask (A) and the OSM pitches (terrain/pitches.json, ~5 KB; G pitch id + 1, B the pitch under it) with a float texture of
 * pitch frames. Resolves to a summary, or null when the data is missing.
 */
export async function loadGroundClasses(ctx, uniforms) {
  const { THREE, assets } = ctx;
  const pj = await assets.loadJSON('terrain/pitches.json').catch(() => null);
  const cover = await loadCover(ctx, uniforms).catch((err) => { console.warn('[ground] no ground cover', err); return null; });
  const cols = 1250, rows = 1500, res = 2, x0 = -1250, z0 = -1500;
  const data = new Uint8Array(cols * rows * 4);
  // A: paved (ground ways at their width, squares and areas), rasterised at the cell centres
  try {
    const rj = await assets.loadJSON('roads/roads.json');
    const ways = Array.isArray(rj) ? rj : rj.ways;
    const cell = (x, z) => [(x - x0) / res - 0.5, (z - z0) / res - 0.5];
    const fill = (pts) => { // even-odd fill over the bbox
      const n = pts.length / 2;
      let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
      for (let k = 0; k < n; k++) { const [ci, cj] = cell(pts[2 * k], pts[2 * k + 1]); a0 = Math.min(a0, ci); a1 = Math.max(a1, ci); b0 = Math.min(b0, cj); b1 = Math.max(b1, cj); }
      for (let j = Math.max(0, Math.ceil(b0)); j <= Math.min(rows - 1, Math.floor(b1)); j++) {
        const zc = z0 + (j + 0.5) * res;
        for (let i = Math.max(0, Math.ceil(a0)); i <= Math.min(cols - 1, Math.floor(a1)); i++) {
          const xc = x0 + (i + 0.5) * res;
          let inside = false;
          for (let k = 0, l = n - 1; k < n; l = k++) {
            const xk = pts[2 * k], zk = pts[2 * k + 1], xl = pts[2 * l], zl = pts[2 * l + 1];
            if ((zk > zc) !== (zl > zc) && xc < ((xl - xk) * (zc - zk)) / (zl - zk) + xk) inside = !inside;
          }
          if (inside) data[(j * cols + i) * 4 + 3] = 255;
        }
      }
    };
    // in slices (w19): the edges of all streets in one go stopped the game for 50 ms
    let since = performance.now();
    const rest = async () => { if (performance.now() - since > 5) { await slice(); since = performance.now(); } };
    // painted parking bays: the closed outlines without a way (id 0) in the road paint
    const paint = await assets.loadJSON('roads/markings.json.gz').catch(() => null);
    await slice(); since = performance.now();
    for (const l of paint?.lines ?? []) if (l[4] === 0 && l[1] < 0.4 && l.length >= 13 && l[5] === l[l.length - 2] && l[6] === l[l.length - 1]) fill(l.slice(5, -2));
    for (const w of ways) {
      await rest();
      if (w.bridge || w.tunnel || w.indoor || !w.pts || w.pts.length < 4) continue;
      const pts = w.pts, n = pts.length / 2;
      if (w.area && n >= 3) { fill(pts); continue; }
      for (const { x0: ax, z0: az, x1: bx, z1: bz, half, q } of pieces(w)) {
        if (q) { fill(q); continue; }                       // from kerb to kerb
        const hw = Math.max(half, 0.6), dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
        const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - hw - x0) / res)), i1 = Math.min(cols - 1, Math.ceil((Math.max(ax, bx) + hw - x0) / res));
        const j0 = Math.max(0, Math.floor((Math.min(az, bz) - hw - z0) / res)), j1 = Math.min(rows - 1, Math.ceil((Math.max(az, bz) + hw - z0) / res));
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
          const px = x0 + (i + 0.5) * res - ax, pz = z0 + (j + 0.5) * res - az;
          const t = Math.max(0, Math.min(1, (px * dx + pz * dz) / L2));
          const ex = px - dx * t, ez = pz - dz * t;
          if (ex * ex + ez * ez <= hw * hw) data[(j * cols + i) * 4 + 3] = 255;
        }
      }
    }
  } catch (err) { console.warn('[ground] no paved mask', err); }
  const pitches = (pj?.pitches ?? []).slice(0, 254);
  const frames = pitchTexels(pitches);
  pitches.forEach((p, k) => {
    const ca = Math.cos(p.a), sa = Math.sin(p.a);
    const r = Math.hypot(p.l, p.w) + 2;
    const i0 = Math.max(0, Math.floor((p.c[0] - r - x0) / res)), i1 = Math.min(cols - 1, Math.ceil((p.c[0] + r - x0) / res));
    const j0 = Math.max(0, Math.floor((p.c[1] - r - z0) / res)), j1 = Math.min(rows - 1, Math.ceil((p.c[1] + r - z0) / res));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dx = x0 + (i + 0.5) * res - p.c[0], dz = z0 + (j + 0.5) * res - p.c[1];
      const u = dx * ca + dz * sa, v = -dx * sa + dz * ca;
      if (Math.abs(u) > p.l + 2 || Math.abs(v) > p.w + 2) continue;
      const o = (j * cols + i) * 4;
      if (data[o + 1] && data[o + 1] !== k + 1) data[o + 2] = data[o + 1];
      data[o + 1] = k + 1;
    }
  });
  const tex = new THREE.DataTexture(data, cols, rows, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  const ptex = new THREE.DataTexture(frames, PITCH_TEXELS * Math.max(pitches.length, 1), 1, THREE.RGBAFormat, THREE.FloatType);
  ptex.magFilter = ptex.minFilter = THREE.NearestFilter; ptex.generateMipmaps = false;
  ptex.needsUpdate = true;
  await uploadTexture(ctx.renderer, tex);
  uniforms.uCls.value = tex;
  uniforms.uPitch.value = ptex;
  uniforms.uClsRect.value.set(x0, z0, cols * res, rows * res);
  uniforms.uClsOn.value = 1;
  return { pitches: pitches.length, cover, textures: [tex, ptex] };
}

/**
 * Ground PBR layers (array layer index = position). `set` = public/data/materials/<set>/; sizeM and the
 * mean albedo are read from its source.json when present. `hue` = pull towards the material's colour.
 */
export const GROUND_LAYERS = [
  { set: 'ground-grass', sizeM: 2.0, hue: 0.35 },
  { set: 'ground-soil', sizeM: 2.0, hue: 0.25 },
  { set: 'ground-gravel', sizeM: 2.0, hue: 0.3 },
  { set: 'ground-forest', sizeM: 3.0, hue: 0.55 },
  { set: 'ground-rock', sizeM: 2.7, hue: 0.0 },
  { set: 'ground-concrete', sizeM: 2.4, hue: 0.15 },
  { set: 'ground-asphalt', sizeM: 3.0, hue: 0.2 },
];

/**
 * Load the ground sets (after `ready`) into two DataArrayTextures (core/pbr-arrays.js) and switch the shader to PBR.
 * Images are copied to arrays one per frame to keep the main thread smooth. Resolves to a summary,
 * or null when any set is missing (the procedural detail stays).
 */
export async function loadGroundPbr(ctx, uniforms, loadPbrImages) {
  const imgs = await Promise.all(GROUND_LAYERS.map((l) => loadPbrImages(l.set)));
  if (imgs.some((i) => !i || !i.albedo || !i.normal || !i.orm)) {
    console.warn('[terrain] ground PBR sets incomplete — keeping procedural detail');
    return null;
  }
  const { albedo, normal } = await pbrArrays(ctx, imgs);
  imgs.forEach((im, k) => {
    const s = im.source || {};
    const m = s.meanAlbedoLinear;
    if (m) uniforms.uPbrMean.value[k].set(m[0], m[1], m[2]);
    if (s.sizeM) uniforms.uPbrScale.value[k] = 1 / s.sizeM;
  });
  uniforms.uPbrAlb.value = albedo;
  uniforms.uPbrNrm.value = normal;
  uniforms.uPbr.value = 1;
  return { layers: GROUND_LAYERS.map((l) => l.set), albedo: [albedo.image.width, albedo.image.depth], normal: [normal.image.width, normal.image.depth], textures: [albedo, normal] };
}

/**
 * The rotation and offset of each variation of each scan, [cos, sin, x, z] for variation 0..8 of layer 0, then of layer 1 ...: gH2 of the shader,
 * worked out once here and not eight hashes and four sines for every pixel.
 */
export function groundTurns(layers) {
  const pcg = (v) => { const s = (Math.imul(v, 747796405) + 2891336453) >>> 0, w = Math.imul(((s >>> ((s >>> 28) + 4)) ^ s) >>> 0, 277803737) >>> 0; return ((w >>> 22) ^ w) >>> 0; };
  const hash = (x, y) => pcg((Math.floor(x) + pcg((Math.floor(y) ^ 0x9e3779b9) >>> 0)) >>> 0) / 4294967295;
  const out = [];
  for (let l = 0; l < layers; l++) for (let i = 0; i < 9; i++) {
    const x = hash(i, l * 3), y = hash(i + 17.31, l * 3 + 17.31);
    out.push([Math.cos(x * 6.2832), Math.sin(x * 6.2832), x * 9, y * 9]);
  }
  return out;
}
