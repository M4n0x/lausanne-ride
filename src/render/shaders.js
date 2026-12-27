// GLSL for the post-processing chain (src/render/post.js). Owner: post agent.
// All passes are RawShaderMaterials drawn with three's FullScreenQuad (GLSL 3 via three's compat defines).

export const FS_VERT = /* glsl */`
precision highp float;
in vec3 position;
in vec2 uv;
out vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

// Depth helpers. uProj = (P00, P11, P20, P21); uClip = (near, far, reversed ? 1 : 0); uLin: view depth = x / (y + depth · z) (settings.js depthFactors).
// reversed-Z (EXT_clip_control zero-to-one): near → 1, far → 0, cleared (sky) = 0.
export const DEPTH_GLSL = /* glsl */`
uniform highp sampler2D tDepth;
uniform vec4 uProj;
uniform vec3 uClip;
uniform vec3 uLin;
bool isSky(float d) { return uClip.z > 0.5 ? d <= 0.0 : d >= 1.0; }
float viewZ(float d) { return uLin.x / (uLin.y + d * uLin.z); }
vec3 viewPos(vec2 uv, float Z) {
  vec2 ndc = uv * 2.0 - 1.0;
  return vec3((ndc + uProj.zw) * Z / uProj.xy, -Z);
}
`;

// ------------------------------------------------------------------ GTAO (half resolution)
// Horizon-based ambient occlusion after Jimenez et al. 2016 / XeGTAO, on the main depth buffer with
// normals reconstructed from depth (so wind-animated trees and displaced meshes stay consistent).
// Output: R = visibility (1 = open), G = view depth (m) for the bilateral blur / upsample.
/** The depth of every second pixel of the scene as it is, for the occlusion's many samples. */
export const HALF_DEPTH_FRAG = /* glsl */`
precision highp float;
${DEPTH_GLSL}
uniform vec2 uFull;
out highp vec4 fragColor;
void main() {
  fragColor = vec4(texelFetch(tDepth, min(ivec2(gl_FragCoord.xy) * 2, ivec2(uFull) - 1), 0).r, 0.0, 0.0, 1.0);
}`;

export const GTAO_FRAG = /* glsl */`
precision highp float;
${DEPTH_GLSL}
uniform highp sampler2D tHalf; // depth at half resolution (AO_HALF)
uniform vec2 uFull;          // full-res size (px)
uniform vec3 uRadius;        // radius at camera, growth per metre, max (m)
uniform vec3 uParams;        // max radius px, fade start, fade end
uniform vec3 uUp;            // the world's up in view space
uniform vec2 uTurn;          // the noise of this picture (temporal.js), 0: always the same
in vec2 vUv;
out highp vec4 fragColor;
#define PI 3.14159265

vec3 posAt(ivec2 p) {
  p = clamp(p, ivec2(0), ivec2(uFull) - 1);
  float d = texelFetch(tDepth, p, 0).r;
  return viewPos((vec2(p) + 0.5) / uFull, viewZ(d));
}
/** The scene at a pixel near p, for the samples further off: of each 2 x 2 pixels the first, where it is itself. A quarter of the picture to read from. */
vec3 nearAt(ivec2 p) {
#if AO_HALF
  p = clamp(p, ivec2(0), ivec2(uFull) - 1) >> 1;
  return viewPos((vec2(min(p * 2, ivec2(uFull) - 1)) + 0.5) / uFull, viewZ(texelFetch(tHalf, p, 0).r));
#else
  return posAt(p);
#endif
}
// 4×4 Bayer matrix: 0 8 2 10 / 12 4 14 6 / 3 11 1 9 / 15 7 13 5
float bayer4(ivec2 q) {
  int e = q.x ^ q.y;
  return float((e & 1) << 3 | (q.y & 1) << 2 | (e & 2) | q.y >> 1);
}
vec2 arccos(vec2 x) { // within 7e-5
  vec2 a = abs(x), r = sqrt(1.0 - a) * (1.5707288 + a * (-0.2121144 + a * (0.0742610 - 0.0187293 * a)));
  return mix(PI - r, r, step(0.0, x));
}

// 1/Z is linear along a flat surface. n: 1/Z of the neighbours -2, -1, 1, 2 pixels away. Where the middle lies behind the line between
// both sides by more than they differ, it looks through a crack of one or two pixels (between two road tiles, say): back to the surface.
float crack(float i, vec4 n) {
  if (2.0 * n.y - n.x > i + abs(n.y - n.z) && 2.0 * n.z - n.w > i + abs(n.y - n.z)) return 0.5 * (n.y + n.z);
  float s = mix(n.y, n.w, 0.3333), t = mix(n.z, n.x, 0.3333);
  if (n.z < n.w && min(s, 2.0 * n.y - n.x) > i + abs(n.y - n.w)) return s;
  if (n.y < n.x && min(t, 2.0 * n.z - n.w) > i + abs(n.z - n.x)) return t;
  return i;
}
// Step from one pixel to the next along the surface of P: the two neighbours on the side whose line leads to P. P's own step to them does
// not count: the edge of a paving stone, one pixel high, is no wall. On a street the slope across P, where its neighbours lie on one line to
// a centimetre or two: far ahead a painted line is two pixels thick, and one side alone would turn the ground anywhere.
// p, size: pixel and size of the picture along this axis; at its edge the clamped neighbours are P itself.
vec3 along(vec3 P, vec3 a2, vec3 a, vec3 b, vec3 b2, int p, int size, bool street) {
  float i = 1.0 / P.z, near = 0.012 * abs(i);
  if (street && abs(1.0 / a2.z - 2.0 * i + 1.0 / b2.z) < near) return 0.25 * (b2 - a2);
  if (street && abs(1.0 / a.z - 2.0 * i + 1.0 / b.z) < near) return 0.5 * (b - a);
  bool left = p > 1 && (p > size - 3 || abs(i - 2.0 / a.z + 1.0 / a2.z) < abs(i - 2.0 / b.z + 1.0 / b2.z));
  return left ? a - a2 : b2 - b;
}
// How far a neighbour is from lying at the height of P, beyond a slope of 20 % (m).
float step20(vec3 D) { return abs(dot(uUp, D)) - 0.2 * length(D); }

// Raises the horizon (cosine) of one side by a sample at uv. It counts as far as it rises above the surface's own plane, so that flat
// ground is open whatever the rounding to pixels does to a sample close by. paint: what is no step yet (m).
// Off-screen samples carry no information: no occlusion (avoids dark frame edges).
void look(vec2 uv, bool close, vec3 P, vec3 N, vec3 V, float lo, vec2 fall, float paint, inout float horizon) {
  ivec2 p = ivec2(uv * uFull);
  vec3 D = (close ? posAt(p) : nearAt(p)) - P; // the depth belongs to the middle of that very pixel
  float L = max(length(D), 1e-4), rise = (dot(N, D) - paint) / L;
  vec2 on = step(abs(uv - 0.5), vec2(0.5));
  horizon = max(horizon, mix(lo, dot(D, V) / L, clamp(L * fall.x + fall.y, 0.0, 1.0) * smoothstep(0.02, 0.12, rise) * on.x * on.y));
}

void main() {
  ivec2 hp = ivec2(gl_FragCoord.xy);
  ivec2 fp = min(hp * 2, ivec2(uFull) - 1);
  float d = texelFetch(tDepth, fp, 0).r;
  if (isSky(d)) { fragColor = vec4(1.0, 60000.0, 0.0, 1.0); return; }
  float Z = viewZ(d);
  if (Z > uParams.z) { fragColor = vec4(1.0, Z, 0.0, 1.0); return; }
  vec2 uv = (vec2(fp) + 0.5) / uFull;
  vec3 P = viewPos(uv, Z);

  vec3 l = posAt(fp - ivec2(1, 0)), l2 = posAt(fp - ivec2(2, 0)), r = posAt(fp + ivec2(1, 0)), r2 = posAt(fp + ivec2(2, 0));
  vec3 b = posAt(fp - ivec2(0, 1)), b2 = posAt(fp - ivec2(0, 2)), t = posAt(fp + ivec2(0, 1)), t2 = posAt(fp + ivec2(0, 2));
  float i = crack(crack(1.0 / Z, -1.0 / vec4(b2.z, b.z, t.z, t2.z)), -1.0 / vec4(l2.z, l.z, r.z, r2.z));
  P *= 1.0 / (i * Z); Z = 1.0 / i;

  // normal from depth
  vec4 far = vec4(step20(l2 - P), step20(r2 - P), step20(b2 - P), step20(t2 - P)), close = vec4(step20(l - P), step20(r - P), step20(b - P), step20(t - P));
  float px = Z / (uProj.y * 0.5 * uFull.y); // size of a pixel at P (m)
  // level but for the paint; and never more than half a step along it: up close everything is level to 2 cm, a wall too
  bool street = all(lessThan(max(far, close), vec4(min(0.02 + px, 0.125 * length(t2 - b2)))));
  vec3 dx = along(P, l2, l, r, r2, fp.x, int(uFull.x), street);
  vec3 dy = along(P, b2, b, t, t2, fp.y, int(uFull.y), street);
  vec3 N = normalize(cross(dx, dy));
  if (street && dot(N, uUp) < 0.8) { // all of them are about level, so is the street: only the layers of the paint confuse the slope
    N = normalize(cross(r2 - l2, t2 - b2));
    if (!(dot(N, uUp) > 0.8)) N = uUp;
  }
  vec3 V = normalize(-P);

  float radius = min(uRadius.z, uRadius.x + Z * uRadius.y);
  float pxR = radius / px;
  if (pxR > uParams.x) { radius *= uParams.x / pxR; pxR = uParams.x; }
  if (pxR < 2.0) { fragColor = vec4(1.0, Z, 0.0, 1.0); return; }
  float falloffRange = 0.615 * radius;
  vec2 fall = vec2(-1.0 / falloffRange, (radius - falloffRange) / falloffRange + 1.0);
  // the layers of a street are drawn nearer than they are, so that they win against the ground below (roads/index.js): the paint by a
  // share of the distance (BIAS, 1.5 cm seen from a bike), all of them by 4 to 5 pixels of their own slope (GROUND_OFFSET)
  // On level ground 3 cm more: where the ground is hollow a street or pavement may lie that much over it (OVER in roads/drape.js), and its
  // edge had a dark line along it, plainest at the cut end of a strip (w19)
  float level = smoothstep(0.8, 0.95, dot(N, uUp));
  float paint = 0.015 + AO_PAINT * px * level + 0.03 * level;
  float minS = 1.3 / pxR; // first sample at least ~1 px away (no self-occlusion)

  ivec2 q = hp & 3;
  float sliceNoise = fract((bayer4(q) + 0.5) / 16.0 + uTurn.x);
  float stepNoise = fract(float(q.y * 4 + q.x) * 0.618034 + 0.31 + uTurn.y);

  // Each slice: the arc integral of its two horizons h0 <= 0 <= h1 round the projected normal n, ¼ · Σ (cos n + 2 h sin n - cos(2 h - n)). Written with
  // the sines and cosines the horizons are found by: no trigonometry but the two arc cosines (test/post.test.js has the plain form)
  float vis = 0.0, phi = sliceNoise * PI / float(AO_SLICES);
  vec2 dir = vec2(cos(phi), sin(phi));
  const float C = cos(PI / float(AO_SLICES)), S = sin(PI / float(AO_SLICES));
  for (int s = 0; s < AO_SLICES; s++, dir = vec2(dir.x * C - dir.y * S, dir.x * S + dir.y * C)) {
    vec2 omega = dir * pxR / uFull;
    vec3 dirV = vec3(dir, 0.0);
    vec3 axis = normalize(cross(dirV, V));
    vec3 projN = N - axis * dot(N, axis);
    float projNLen = length(projN);
    float cosN = clamp(dot(projN, V) / max(projNLen, 1e-4), 0.0, 1.0);
    float sinN = sign(dot(dirV - dot(dirV, V) * V, projN)) * sqrt(1.0 - cosN * cosN);
    float lo0 = -sinN, lo1 = sinN;
    float hc0 = lo0, hc1 = lo1;
    for (int j = 0; j < AO_STEPS; j++) {
      float st = (float(j) + stepNoise) / float(AO_STEPS);
      st = st * st + minS;
      vec2 off = omega * st;
      look(uv + off, j == 0, P, N, V, lo0, fall, paint, hc0);
      look(uv - off, j == 0, P, N, V, lo1, fall, paint, hc1);
    }
    vec2 hc = clamp(vec2(hc0, hc1), -1.0, 1.0), hs = sqrt(1.0 - hc * hc), h = arccos(hc);
    vis += projNLen * 0.5 * (cosN * (2.0 - dot(hc, hc)) + sinN * (h.x - h.y - hc.x * hs.x + hc.y * hs.y));
  }
  // Two or three slices alone say 0.8 … 1.2 for open ground seen at a flat angle; the blur evens that out, so nothing is clipped here.
  // Ground far away, half a metre and more from one pixel to the next: too coarse to tell the edge of a slab from a wall
  float coarse = sqrt(max(dot(dx, dx), dot(dy, dy))) / radius;
  vis = mix(vis / float(AO_SLICES), 1.0, max(smoothstep(uParams.y, uParams.z, Z), smoothstep(0.08, 0.28, coarse)));
  fragColor = vec4(vis, Z, 0.0, 1.0);
}`;

// 4×4 depth-aware box over the 4×4 noise tile (removes the pattern without temporal accumulation).
export const AO_BLUR_FRAG = /* glsl */`
precision highp float;
uniform sampler2D tAO;
uniform vec3 uSize; // size (px), contrast of the visibility
in vec2 vUv;
out highp vec4 fragColor;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  ivec2 hi = ivec2(uSize.xy) - 1;
  vec2 c = texelFetch(tAO, p, 0).rg;
  float tol = 1.0 / (c.y * 0.04 + 0.05);
  float sum = 0.0, wsum = 0.0;
  for (int y = -2; y < 2; y++) for (int x = -2; x < 2; x++) {
    vec2 s = texelFetch(tAO, clamp(p + ivec2(x, y), ivec2(0), hi), 0).rg;
    float w = max(0.0, 1.0 - abs(s.y - c.y) * tol);
    sum += s.x * w; wsum += w;
  }
  fragColor = vec4(pow(clamp(wsum > 1e-3 ? sum / wsum : c.x, 0.0, 1.0), uSize.z), c.y, 0.0, 1.0);
}`;

// ------------------------------------------------------------------ bloom (dual-filter mip chain)
// First downsample: 13-tap (CoD:AW) with Karis average per 2×2 group, so single sparkling pixels (sun
// glitter on the lake) can't flicker the bloom; then a soft-knee threshold.
export const BLOOM_PREFILTER_FRAG = /* glsl */`
precision highp float;
uniform sampler2D tSrc;
uniform vec2 uTexel;      // source texel size
uniform vec3 uThreshold;  // threshold, knee, exposure
in vec2 vUv;
out highp vec4 fragColor;
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
#define SCENE(c) (c)
// Half-float overflow (a GGX glint on calm water can exceed 65504) gives Inf, and Inf × 0 = NaN, which the
// blur would smear over the whole frame: clamp every tap.
vec3 tap(vec2 uv) {
  vec3 c = SCENE(texture(tSrc, uv).rgb);
  return any(isnan(c)) ? vec3(0.0) : clamp(c, vec3(0.0), vec3(4096.0));
}
vec3 karis(vec3 a, vec3 b, vec3 c, vec3 d) {
  float wa = 1.0 / (1.0 + luma(a)), wb = 1.0 / (1.0 + luma(b)), wc = 1.0 / (1.0 + luma(c)), wd = 1.0 / (1.0 + luma(d));
  return (a * wa + b * wb + c * wc + d * wd) / (wa + wb + wc + wd);
}
void main() {
  vec2 t = uTexel;
  vec3 A = tap(vUv + t * vec2(-2.0,  2.0));
  vec3 B = tap(vUv + t * vec2( 0.0,  2.0));
  vec3 C = tap(vUv + t * vec2( 2.0,  2.0));
  vec3 D = tap(vUv + t * vec2(-1.0,  1.0));
  vec3 E = tap(vUv + t * vec2( 1.0,  1.0));
  vec3 F = tap(vUv + t * vec2(-2.0,  0.0));
  vec3 G = tap(vUv);
  vec3 H = tap(vUv + t * vec2( 2.0,  0.0));
  vec3 I = tap(vUv + t * vec2(-1.0, -1.0));
  vec3 J = tap(vUv + t * vec2( 1.0, -1.0));
  vec3 K = tap(vUv + t * vec2(-2.0, -2.0));
  vec3 L = tap(vUv + t * vec2( 0.0, -2.0));
  vec3 M = tap(vUv + t * vec2( 2.0, -2.0));
  vec3 c = karis(D, E, I, J) * 0.5
    + karis(A, B, F, G) * 0.125 + karis(B, C, G, H) * 0.125
    + karis(F, G, K, L) * 0.125 + karis(G, H, L, M) * 0.125;
  c = min(c * uThreshold.z, vec3(64.0)); // exposure; clamp stray inf/NaN-adjacent values
  float br = max(c.r, max(c.g, c.b));
  float rq = clamp(br - uThreshold.x + uThreshold.y, 0.0, 2.0 * uThreshold.y);
  rq = rq * rq / (4.0 * uThreshold.y + 1e-4);
  float w = max(rq, br - uThreshold.x) / max(br, 1e-4);
  fragColor = vec4(c * w, 1.0);
}`;

export const BLOOM_DOWN_FRAG = /* glsl */`
precision highp float;
uniform sampler2D tSrc;
uniform vec2 uTexel;
in vec2 vUv;
out highp vec4 fragColor;
void main() {
  vec2 t = uTexel;
  vec3 c = texture(tSrc, vUv).rgb * 4.0;
  c += texture(tSrc, vUv + t * vec2(-1.0, -1.0)).rgb;
  c += texture(tSrc, vUv + t * vec2( 1.0, -1.0)).rgb;
  c += texture(tSrc, vUv + t * vec2(-1.0,  1.0)).rgb;
  c += texture(tSrc, vUv + t * vec2( 1.0,  1.0)).rgb;
  fragColor = vec4(c / 8.0, 1.0);
}`;

// 3×3 tent upsample, added onto the next larger mip (additive blending). Along each axis the tent over the bilinear picture weighs four texels,
// (1 - f, 2 - f, 1 + f, f) / 4 where f is the place between the middle two: two filtered reads give exactly that, so four do for the square, not nine.
export const BLOOM_UP_FRAG = /* glsl */`
precision highp float;
uniform sampler2D tSrc;
uniform vec2 uTexel;
uniform float uWeight;
in vec2 vUv;
out highp vec4 fragColor;
void main() {
  vec2 p = vUv / uTexel - 0.5, f = fract(p), g = 0.75 - 0.5 * f;   // g: weight of the first two
  vec2 a = (floor(p) - 0.5 + (0.5 - 0.25 * f) / g) * uTexel, b = (floor(p) + 1.5 + 0.25 * f / (1.0 - g)) * uTexel;
  vec3 c = mix(mix(texture(tSrc, b).rgb, texture(tSrc, vec2(a.x, b.y)).rgb, g.x), mix(texture(tSrc, vec2(b.x, a.y)).rgb, texture(tSrc, a).rgb, g.x), g.y);
  fragColor = vec4(c * uWeight, 1.0);
}`;

/** needs tAO and uHalf, its size */
export const UPSAMPLE_AO = /* glsl */`
float upsampleAO(ivec2 fp, float Z) {
  vec2 h = (vec2(fp) + 0.5) * 0.5 - 0.5;
  ivec2 b = ivec2(floor(h));
  vec2 f = h - vec2(b);
  ivec2 hi = ivec2(uHalf) - 1;
  ivec2 p0 = max(b, ivec2(0)), p1 = min(b + 1, hi);
  vec2 s0 = texelFetch(tAO, p0, 0).rg, s1 = texelFetch(tAO, ivec2(p1.x, p0.y), 0).rg, s2 = texelFetch(tAO, ivec2(p0.x, p1.y), 0).rg, s3 = texelFetch(tAO, p1, 0).rg;
  vec4 w = vec4((1.0 - f.x) * (1.0 - f.y), f.x * (1.0 - f.y), (1.0 - f.x) * f.y, f.x * f.y) / (1e-3 + abs(vec4(s0.y, s1.y, s2.y, s3.y) / Z - 1.0)) + 1e-5;
  return dot(vec4(s0.x, s1.x, s2.x, s3.x), w) / dot(w, vec4(1.0));
}`;

// ------------------------------------------------------------------ composite → tone map → grade
// One full-res pass: AO (joint-bilateral upsample) · bloom · sun glare → renderer tone mapping
// (renderer.toneMapping + toneMappingExposure, as OutputPass) → sRGB → camera grade → grain + dither.
export const FINAL_FRAG = /* glsl */`
precision highp float;
${DEPTH_GLSL}
uniform sampler2D tColor;
uniform sampler2D tAO;
uniform sampler2D tBloom;
uniform sampler2D tGlare;
uniform vec2 uFull, uHalf;
uniform vec2 uFrame;     // width / height, vignette: 1 / the squared half diagonal
uniform vec4 uAO;        // strength, lit protect, enabled, -
uniform vec2 uBloom;     // strength, enabled
uniform vec4 uSun;       // uv.x, uv.y, on-screen weight, strength
uniform vec4 uGrade;     // contrast, saturation, black lift, vignette
uniform vec2 uGrain;     // amplitude, frame
// (the meter and the glare are read here and not once per corner: a vertex stage that waits for them holds up the next frame's)
uniform sampler2D tMeter, tLast; // 1×1: adapted log2 luminance, the last reading and the one before
uniform vec4 uMeter;     // key (log2), pull of darker scenes, pull of brighter scenes, way from one reading to the next
uniform vec2 uGain;      // smallest, largest exposure gain
uniform vec3 uWhite;     // camera white balance
uniform vec2 uCrisp;     // sharpening, toe
uniform float uDebug;    // 1 = AO only, 2 = bloom only
#include <tonemapping_pars_fragment>
in vec2 vUv;
out highp vec4 fragColor;

#ifdef TEMPORAL // squashed colours of temporal.js
  #define SCENE(c) ((c) / max(1.0 - max((c).r, max((c).g, (c).b)), 2.5e-4))
#else
  #define SCENE(c) (c)
#endif
float hash(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}

/** sRGB encoding of 0..1 without pow(), which cost a twentieth of the whole frame: within 0.01 of an 8-bit step of it (test/post.test.js) */
vec3 toSRGB(vec3 c) {
  vec3 s = sqrt(c), q = sqrt(s);
  return mix(-0.0646120701 + s * (1.12267886 - 0.335525314 * q) + 0.196155613 * q + 0.0813372886 * c, c * 12.92, vec3(lessThanEqual(c, vec3(0.0031308))));
}

${UPSAMPLE_AO}
void main() {
  ivec2 fp = ivec2(gl_FragCoord.xy);
  vec3 col = SCENE(texelFetch(tColor, fp, 0).rgb);
  col = any(isnan(col)) ? vec3(0.0) : clamp(col, vec3(0.0), vec3(4096.0)); // Inf/NaN guard (half-float overflow)

  if (uCrisp.x > 0.0) { // what a camera's sharpening does: a luminance-ratio unsharp mask in scene light, limited to ±25 %
    ivec2 hiC = ivec2(uFull) - 1;
    const vec3 LW = vec3(0.2126, 0.7152, 0.0722);
    float l0 = dot(col, LW) + 1e-3;
  #ifdef TEMPORAL // the same from two filtered reads: each is the mean of four pixels, this one among them. Six neighbours instead of four
    vec3 nb = 0.5 * (texture(tColor, (vec2(fp) + 0.02) / uFull).rgb + texture(tColor, (vec2(fp) + 0.98) / uFull).rgb);
    float ln = 4.0 * (dot(min(SCENE(nb), 8.0), LW) * 4.0 - l0) / 3.0 + 1e-3;
  #else
    float ln = 4e-3 + dot(min(SCENE(texelFetch(tColor, max(fp - ivec2(1, 0), ivec2(0)), 0).rgb), 8.0) + min(SCENE(texelFetch(tColor, min(fp + ivec2(1, 0), hiC), 0).rgb), 8.0)
      + min(SCENE(texelFetch(tColor, max(fp - ivec2(0, 1), ivec2(0)), 0).rgb), 8.0) + min(SCENE(texelFetch(tColor, min(fp + ivec2(0, 1), hiC), 0).rgb), 8.0), LW);
  #endif
    col *= clamp(1.0 + uCrisp.x * (1.0 - 0.25 * ln / l0), 0.8, 1.25);
  }
  #ifndef TEMPORAL // (temporal.js has done it)
  if (uAO.z > 0.5) {
    float d = texelFetch(tDepth, fp, 0).r;
    if (!isSky(d)) {
      float ao = upsampleAO(fp, viewZ(d));
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722)) * toneMappingExposure;
      float k = uAO.x * (1.0 - uAO.y * smoothstep(0.2, 1.4, lum));
      col *= mix(1.0, ao, k);
      if (uDebug == 1.0) { fragColor = vec4(vec3(ao), 1.0); return; }
    } else if (uDebug == 1.0) { fragColor = vec4(0.6, 0.75, 1.0, 1.0); return; }
  }
  #endif
  if (uDebug == 2.0) { fragColor = vec4(sqrt(texture(tBloom, vUv).rgb * uBloom.x * 4.0), 1.0); return; }
  if (uBloom.y > 0.5) col += clamp(texture(tBloom, vUv).rgb, vec3(0.0), vec3(4096.0)) * uBloom.x / max(toneMappingExposure, 1e-3);
  if (uSun.z > 0.0) {
    vec3 g = texture(tGlare, uSun.xy).rgb;  // thresholded energy around the sun (0 when occluded)
    g = any(isnan(g)) ? vec3(0.0) : clamp(g, vec3(0.0), vec3(64.0));
    float r = length((vUv - uSun.xy) * vec2(uFrame.x, 1.0));
    col += g * uSun.z * uSun.w * (exp(-r * 6.0) + 0.25 * exp(-r * 1.6)) / max(toneMappingExposure, 1e-3);
  }

  if (uDebug == 3.0) { fragColor = vec4(clamp((log2(max(col, vec3(1e-5))) + 10.0) / 16.0, 0.0, 1.0), 1.0); return; } // log2 scene light, for tuning the curve
  float ev = uMeter.x - mix(texelFetch(tLast, ivec2(0), 0).r, texelFetch(tMeter, ivec2(0), 0).r, uMeter.w); // eye adaptation
  col *= clamp(exp2(ev * (ev > 0.0 ? uMeter.y : uMeter.z)), uGain.x, uGain.y) * uWhite; // exposure and white balance

  // tone mapping (the curve + exposure set on the renderer)
  #if defined( LINEAR_TONE_MAPPING )
    col = LinearToneMapping(col);
  #elif defined( REINHARD_TONE_MAPPING )
    col = ReinhardToneMapping(col);
  #elif defined( CINEON_TONE_MAPPING )
    col = CineonToneMapping(col);
  #elif defined( ACES_FILMIC_TONE_MAPPING )
    col = ACESFilmicToneMapping(col);
  #elif defined( AGX_TONE_MAPPING )
    col = AgXToneMapping(col);
  #elif defined( NEUTRAL_TONE_MAPPING )
    col = NeutralToneMapping(col);
  #elif defined( CUSTOM_TONE_MAPPING )
    col = CustomToneMapping(col);
  #else
    col *= toneMappingExposure;
  #endif
  col = clamp(col, 0.0, 1.0);
  #ifdef SRGB_TRANSFER
    col = toSRGB(col);
  #endif

  // grade (display space): gentle S-curve, slight desaturation, lifted blacks, vignette
  col = mix(col, col * col * (3.0 - 2.0 * col), uGrade.x);
  float y = dot(col, vec3(0.2126, 0.7152, 0.0722));
  float yT = y * y / (y + uCrisp.y) * (1.0 + uCrisp.y); // toe: windows, arches and the shade under cars go near black
  col *= yT / max(y, 1e-4); y = yT;
  col = mix(vec3(y), col, uGrade.y);
  col = uGrade.z + col * (1.0 - uGrade.z);
  vec2 vc = (vUv - 0.5) * vec2(uFrame.x, 1.0);
  float vr = dot(vc, vc) * uFrame.y;
  col *= 1.0 - uGrade.w * vr * vr * (3.0 - 2.0 * vr);

  // grain (mid-tone weighted, animated) + triangular dither against banding
  vec3 fc = vec3(vec2(fp), uGrain.y);
  float n1 = hash(fc), n2 = hash(fc + 17.31), n3 = hash(fc + 5.77);
  float yy = clamp(y, 0.0, 1.0);
  col += (n3 - 0.5) * uGrain.x * 4.0 * yy * (1.0 - yy);
  col += (n1 + n2 - 1.0) / 255.0;
  fragColor = vec4(col, 1.0);
}`;

// Exposure meter (1×1 target, mixed with the reading before): mean log2 luminance of 24×14 taps, sky weighted down, the street
// in front weighted up (a rider looks at the road).
export const METER_FRAG = /* glsl */`
precision highp float;
${DEPTH_GLSL}
uniform sampler2D tColor;
uniform sampler2D tLast;  // the reading before
uniform float uRate;
in vec2 vUv;
out highp vec4 fragColor;
void main() {
  float s = 0.0, w = 0.0;
  for (int j = 0; j < 14; j++) for (int i = 0; i < 24; i++) {
    vec2 uv = (vec2(i, j) + 0.5) / vec2(24.0, 14.0);
    vec3 c = texture(tColor, uv).rgb;
    float k = isSky(texture(tDepth, uv).r) ? 0.12 : 1.0 + 1.5 * clamp((0.55 - uv.y) / 0.3, 0.0, 1.0);
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    if (isnan(l) || isinf(l)) continue;
    s += k * log2(clamp(l, 0.004, 8.0)); w += k;
  }
  fragColor = vec4(mix(texelFetch(tLast, ivec2(0), 0).r, s / max(w, 1e-3), uRate), 0.0, 0.0, 1.0);
}`;
