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

// Depth helpers. uProj = (P00, P11, P20, P21); uClip = (near, far, reversed ? 1 : 0).
// reversed-Z (EXT_clip_control zero-to-one): near → 1, far → 0, cleared (sky) = 0.
const DEPTH_GLSL = /* glsl */`
uniform highp sampler2D tDepth;
uniform vec4 uProj;
uniform vec3 uClip;
bool isSky(float d) { return uClip.z > 0.5 ? d <= 0.0 : d >= 1.0; }
float viewZ(float d) {
  float n = uClip.x, f = uClip.y;
  if (uClip.z > 0.5) return n * f / (n + d * (f - n));
  float ndc = d * 2.0 - 1.0;
  return 2.0 * n * f / (f + n - ndc * (f - n));
}
vec3 viewPos(vec2 uv, float Z) {
  vec2 ndc = uv * 2.0 - 1.0;
  return vec3((ndc + uProj.zw) * Z / uProj.xy, -Z);
}
`;

// 4×4 noise tile, taken out again by a 4×4 blur
const BAYER = /* glsl */`
float bayer4(ivec2 q) {
  int m[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
  return float(m[(q.x & 3) + (q.y & 3) * 4]);
}`;

// Distances (m) at half size: what the passes below read again and again. Sky: 60000.
export const DISTANCE_FRAG = /* glsl */`
precision highp float;
${DEPTH_GLSL}
uniform vec2 uFull;
in vec2 vUv;
out highp vec4 fragColor;
void main() {
  float d = texelFetch(tDepth, min(ivec2(gl_FragCoord.xy) * 2, ivec2(uFull) - 1), 0).r;
  fragColor = vec4(isSky(d) ? 60000.0 : viewZ(d));
}`;

// ------------------------------------------------------------------ what the surfaces throw at each other
// Quarter-size copy of the lit scene, with mips.
export const SOURCE_FRAG = /* glsl */`
precision highp float;
uniform sampler2D tColor;
uniform vec2 uTexel; // of the full-size picture
in vec2 vUv;
out highp vec4 fragColor;
vec3 tap(vec2 uv) { vec3 c = texture(tColor, uv).rgb; return any(isnan(c)) ? vec3(0.0) : clamp(c, vec3(0.0), vec3(12.0)); }
void main() {
  fragColor = vec4((tap(vUv - uTexel) + tap(vUv + uTexel) + tap(vUv + vec2(uTexel.x, -uTexel.y)) + tap(vUv + vec2(-uTexel.x, uTexel.y))) * 0.25, 1.0);
}`;

// ------------------------------------------------------------------ occlusion and bounce light (half resolution)
// Horizon-based ambient occlusion after Jimenez et al. 2016 / XeGTAO, on the main depth buffer with
// normals reconstructed from depth (so wind-animated trees and displaced meshes stay consistent).
// The same samples also bring the light of the surfaces they meet: what a sunlit wall sends back into the shade beside it.
// Output: rgb = bounce light, a = visibility (1 = open, before the contrast the blur gives it).
export const GTAO_FRAG = /* glsl */`
precision highp float;
${DEPTH_GLSL}
${BAYER}
uniform highp sampler2D tDist;
uniform sampler2D tSource;
uniform vec2 uFull;          // full-res size (px)
uniform vec3 uRadius;        // occlusion: radius at camera, growth per metre, max (m)
uniform vec3 uParams;        // occlusion: max radius px, fade start, fade end
uniform vec4 uBounce;        // bounce: radius at camera, growth per metre, max radius px, fade end (m); w = 0: off
in vec2 vUv;
out highp vec4 fragColor;
#define PI 3.14159265
#define HALF_PI 1.57079633

vec3 posAt(ivec2 p) {
  p = clamp(p, ivec2(0), ivec2(uFull) - 1);
  float d = texelFetch(tDepth, p, 0).r;
  return viewPos((vec2(p) + 0.5) / uFull, viewZ(d));
}
float arc(float h, float n) { return 0.25 * (cos(n) + 2.0 * h * sin(n) - cos(2.0 * h - n)); }
float angle(float c) { // acos, to 0.02 rad
  float a = abs(c), r = (HALF_PI - 0.156583 * a) * sqrt(1.0 - a);
  return c >= 0.0 ? r : PI - r;
}

// One sample towards uv: raises the horizon (cosine) of its side and collects its light. It counts as far as it rises above the
// surface's own plane, so that flat ground is open whatever the rounding to pixels does to a sample close by.
// Off-screen samples carry no information: no occlusion (avoids dark frame edges).
void look(vec2 uv, vec3 P, vec3 N, vec3 V, float lo, vec2 fall, float reach, float lod, inout float horizon, inout vec2 seen, inout vec3 light) {
  vec2 in2 = step(abs(uv - 0.5), vec2(0.5));
  ivec2 q = ivec2(uv * uFull * 0.5); // the distance belongs to the middle of that very pixel
  vec3 D = viewPos((vec2(q) * 2.0 + 0.5) / uFull, texelFetch(tDist, q, 0).r) - P;
  float in1 = in2.x * in2.y, inv = inversesqrt(max(dot(D, D), 1e-8)), L = 1.0 / inv, c = min(dot(D, V) * inv, 1.0), rise = dot(N, D) * inv;
  horizon = max(horizon, mix(lo, c, clamp(L * fall.x + fall.y, 0.0, 1.0) * smoothstep(0.02, 0.12, rise) * in1));
  if (c > seen.x && rise > 0.04) { // not behind what is already there
    float a = angle(c);
    light += textureLod(tSource, uv, lod).rgb * ((seen.y - a) * (rise - 0.04) * clamp(1.0 - L * reach, 0.0, 1.0) * in1);
    seen = vec2(c, a);
  }
}

void main() {
  ivec2 hp = ivec2(gl_FragCoord.xy);
  ivec2 fp = min(hp * 2, ivec2(uFull) - 1);
  float d = texelFetch(tDepth, fp, 0).r;
  fragColor = vec4(0.0, 0.0, 0.0, 1.0);
  if (isSky(d)) return;
  float Z = viewZ(d);
  if (Z > uParams.z) return;
  vec2 uv = (vec2(fp) + 0.5) / uFull;
  vec3 P = viewPos(uv, Z);

  // normal from depth: per axis the slope of the two neighbours on that side whose line leads to P (1/Z is linear along a flat surface).
  // P's own step to them does not count: the edge of a paving stone, one pixel high, is no wall
  vec3 l = posAt(fp - ivec2(1, 0)), l2 = posAt(fp - ivec2(2, 0)), r = posAt(fp + ivec2(1, 0)), r2 = posAt(fp + ivec2(2, 0));
  vec3 b = posAt(fp - ivec2(0, 1)), b2 = posAt(fp - ivec2(0, 2)), t = posAt(fp + ivec2(0, 1)), t2 = posAt(fp + ivec2(0, 2));
  ivec2 hiP = ivec2(uFull) - 2; // at the screen edge the clamped neighbours are P itself: use the other side
  #define OFF(a, b) abs(1.0 / P.z - 2.0 / a.z + 1.0 / b.z)
  bool useL = fp.x > 1 && (fp.x >= hiP.x || OFF(l, l2) < OFF(r, r2));
  bool useB = fp.y > 1 && (fp.y >= hiP.y || OFF(b, b2) < OFF(t, t2));
  vec3 dx = useL ? l - l2 : r2 - r;
  vec3 dy = useB ? b - b2 : t2 - t;
  vec3 N = normalize(cross(dx, dy));
  vec3 V = normalize(-P);

  float perM = uProj.y * 0.5 * uFull.y / Z; // px per metre
  float radius = min(min(uRadius.z, uRadius.x + Z * uRadius.y), uParams.x / perM); // occlusion
  float reach = uBounce.w > 0.0 ? max(radius, min(uBounce.x + Z * uBounce.y, uBounce.z / perM)) : radius; // the march
  float px = reach * perM;
  if (px < 2.0) return;
  float falloffRange = 0.615 * radius;
  vec2 fall = vec2(-1.0 / falloffRange, (radius - falloffRange) / falloffRange + 1.0);
  float minS = 1.3 / px; // first sample at least ~1 px away (no self-occlusion)
  float n0 = (bayer4(hp) + 0.5) / 16.0;
  float n1 = fract(float((hp.y & 3) * 4 + (hp.x & 3)) * 0.618034 + 0.31);

  float vis = 0.0; vec3 light = vec3(0.0);
  for (int s = 0; s < AO_SLICES; s++) {
    float phi = (float(s) + n0) * PI / float(AO_SLICES);
    vec2 dir = vec2(cos(phi), sin(phi));
    vec2 omega = dir * px / uFull;
    vec3 dirV = vec3(dir, 0.0);
    vec3 orthoDir = dirV - dot(dirV, V) * V;
    vec3 axis = normalize(cross(orthoDir, V));
    vec3 projN = N - axis * dot(N, axis);
    float projNLen = length(projN);
    float cosN = clamp(dot(projN, V) / max(projNLen, 1e-4), 0.0, 1.0);
    float n = sign(dot(orthoDir, projN)) * acos(cosN);
    float lo0 = cos(n + HALF_PI), lo1 = cos(n - HALF_PI);
    float hc0 = lo0, hc1 = lo1;
    vec2 seen0 = vec2(-0.2, 1.7722), seen1 = seen0; // cosine and angle of the horizon so far: only what rises above it is visible from here
    for (int j = 0; j < AO_STEPS; j++) {
      float st = (float(j) + n1) / float(AO_STEPS);
      st = st * st + minS;
      vec2 off = omega * st;
      float lod = log2(max(1.0, st * px * 0.06));
      look(uv + off, P, N, V, lo0, fall, 0.625 / reach, lod, hc0, seen0, light);
      look(uv - off, P, N, V, lo1, fall, 0.625 / reach, lod, hc1, seen1, light);
    }
    float h0 = -acos(clamp(hc1, -1.0, 1.0));
    float h1 = acos(clamp(hc0, -1.0, 1.0));
    h0 = n + clamp(h0 - n, -HALF_PI, HALF_PI);
    h1 = n + clamp(h1 - n, -HALF_PI, HALF_PI);
    vis += projNLen * (arc(h0, n) + arc(h1, n));
  }
  // Two slices alone say 0.8 … 1.2 for open ground seen at a flat angle; the blur evens that out, so nothing is clipped here.
  // Ground far away, half a metre and more from one pixel to the next: too coarse to tell the edge of a slab from a wall
  float coarse = sqrt(max(dot(dx, dx), dot(dy, dy))) / radius;
  vis = mix(vis / float(AO_SLICES), 1.0, max(smoothstep(uParams.y, uParams.z, Z), smoothstep(0.08, 0.28, coarse)));
  light *= uBounce.w > 0.0 ? (1.0 - smoothstep(uBounce.w * 0.6, uBounce.w, Z)) / float(AO_SLICES) : 0.0;
  fragColor = vec4(any(isnan(light)) ? vec3(0.0) : light, vis);
}`;

// 4×4 depth-aware box over the 4×4 noise tile (removes the pattern without temporal accumulation).
export const AO_BLUR_FRAG = /* glsl */`
precision highp float;
uniform sampler2D tIn;
uniform highp sampler2D tDist;
uniform vec4 uSize; // size (px), pixels of tDist per pixel, contrast of the visibility
in vec2 vUv;
out highp vec4 fragColor;
float zAt(ivec2 p) { return texelFetch(tDist, min(p * int(uSize.z), textureSize(tDist, 0) - 1), 0).r; }
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  ivec2 hi = ivec2(uSize.xy) - 1;
  float z = zAt(p), tol = 1.0 / (z * 0.04 + 0.05);
  vec4 sum = vec4(0.0); float wsum = 0.0;
  for (int y = -2; y < 2; y++) for (int x = -2; x < 2; x++) {
    ivec2 q = clamp(p + ivec2(x, y), ivec2(0), hi);
    float w = max(0.0, 1.0 - abs(zAt(q) - z) * tol);
    sum += texelFetch(tIn, q, 0) * w; wsum += w;
  }
  sum = wsum > 1e-3 ? sum / wsum : texelFetch(tIn, p, 0);
  fragColor = vec4(sum.rgb, pow(clamp(sum.a, 0.0, 1.0), uSize.w));
}`;

// ------------------------------------------------------------------ sunlit haze (quarter resolution)
// Sunlight in the air between the eye and the surface: walks the view ray through the sun's own shadow maps.
export const AIR_FRAG = /* glsl */`
precision highp float;
${DEPTH_GLSL}
${BAYER}
uniform highp sampler2D tDist;
uniform highp sampler2DShadow tShadow0, tShadow1;
uniform mat4 uShadow0, uShadow1, uCamWorld;
uniform vec2 uFull;
uniform vec2 uAir; // density (1/m), reach (m)
in vec2 vUv;
out highp vec4 fragColor;
#define AIR_STEPS 16
float lit(vec3 w) {
  vec3 a = (uShadow0 * vec4(w, 1.0)).xyz;
  if (all(greaterThan(a, vec3(0.01))) && all(lessThan(a, vec3(0.99)))) return texture(tShadow0, a);
  vec3 b = (uShadow1 * vec4(w, 1.0)).xyz;
  if (all(greaterThan(b, vec3(0.01))) && all(lessThan(b, vec3(0.99)))) return texture(tShadow1, b);
  return 1.0;
}
void main() {
  ivec2 hp = ivec2(gl_FragCoord.xy), fp = min(hp * 4, ivec2(uFull) - 1);
  float Z = texelFetch(tDist, min(hp * 2, textureSize(tDist, 0) - 1), 0).r;
  vec3 P = viewPos((vec2(fp) + 0.5) / uFull, 1.0);
  float k = length(P); // ray length per metre of depth
  vec3 dir = mat3(uCamWorld) * (P / k), o = uCamWorld[3].xyz;
  float len = min(Z * k, uAir.y);
  float n = (bayer4(hp) + 0.5) / 16.0, sum = 0.0;
  for (int i = 0; i < AIR_STEPS; i++) {
    float f = (float(i) + n) / float(AIR_STEPS);
    float t = len * f * f, dt = len * 2.0 * f / float(AIR_STEPS); // finer near the eye
    sum += lit(o + dir * t) * exp(-uAir.x * t) * dt;
  }
  fragColor = vec4(sum * uAir.x);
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
// Half-float overflow (a GGX glint on calm water can exceed 65504) gives Inf, and Inf × 0 = NaN, which the
// blur would smear over the whole frame: clamp every tap.
vec3 tap(vec2 uv) {
  vec3 c = texture(tSrc, uv).rgb;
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

// 3×3 tent upsample, added onto the next larger mip (additive blending).
export const BLOOM_UP_FRAG = /* glsl */`
precision highp float;
uniform sampler2D tSrc;
uniform vec2 uTexel;
uniform float uWeight;
in vec2 vUv;
out highp vec4 fragColor;
void main() {
  vec2 t = uTexel;
  vec3 c = texture(tSrc, vUv).rgb * 4.0;
  c += (texture(tSrc, vUv + vec2(-t.x, 0.0)).rgb + texture(tSrc, vUv + vec2(t.x, 0.0)).rgb
      + texture(tSrc, vUv + vec2(0.0, -t.y)).rgb + texture(tSrc, vUv + vec2(0.0, t.y)).rgb) * 2.0;
  c += texture(tSrc, vUv + vec2(-t.x, -t.y)).rgb + texture(tSrc, vUv + vec2(t.x, -t.y)).rgb
     + texture(tSrc, vUv + vec2(-t.x, t.y)).rgb + texture(tSrc, vUv + vec2(t.x, t.y)).rgb;
  fragColor = vec4(c / 16.0 * uWeight, 1.0);
}`;

// ------------------------------------------------------------------ the camera
// One full-res pass: occlusion and bounce (joint-bilateral upsample) · haze · bloom · sun glare → exposure, white balance → shade as photos
// have it → sensor curve → colour → grain + dither. JS mirror: settings.js develop().
// With another curve on the renderer (?tm=): renderer.toneMapping + toneMappingExposure → sRGB, as OutputPass.
// LENS: the same through the wide bent lens of a camera on the helmet, with its shutter.
export const FINAL_FRAG = /* glsl */`
precision highp float;
${DEPTH_GLSL}
uniform sampler2D tColor;
uniform highp sampler2D tDist; // half size
uniform sampler2D tLight; // half size: rgb = bounce, a = visibility
uniform sampler2D tAir;   // quarter size
uniform sampler2D tBloom;
uniform sampler2D tGlare;
uniform vec2 uFull, uHalf, uQuarter;
uniform vec4 uAO;        // strength, lit protect, enabled, bounce
uniform vec3 uBloom;     // strength, enabled, red halo
uniform vec4 uSun;       // uv.x, uv.y, on-screen weight, strength
uniform vec4 uAirLight;  // colour of the haze, enabled
uniform vec3 uSunView;   // direction to the sun, view space
uniform sampler2D tMeter; // 1×1: adapted log2 luminance
uniform vec4 uMeter;     // key (log2), pull of darker scenes, pull of brighter scenes, extra exposure (stops)
uniform vec2 uGain;      // smallest, largest exposure gain
uniform vec3 uWhite;     // camera white balance
uniform vec4 uShade;     // lift, desaturation, upper end, lower end (exposed scene light)
uniform vec4 uCurve;     // contrast, shoulder, b, c (settings.js curveOf)
uniform vec4 uTone;      // light that comes out white, channel mix, share of the hue kept, toe
uniform vec4 uColour;    // saturation, olive greens, black level, vignette
uniform vec3 uCool, uWarm; // tint of the shadows, of the highlights
uniform vec2 uGrain;     // amplitude, frame
uniform float uSharpen;
uniform float uDebug;    // 1 occlusion, 2 bloom, 3 scene light, 4 bounce
#include <tonemapping_pars_fragment>
#include <colorspace_pars_fragment>
in vec2 vUv;
out highp vec4 fragColor;
const vec3 LW = vec3(0.2126, 0.7152, 0.0722);

float hash(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}
vec3 sane(vec3 c, float hi) { return any(isnan(c)) ? vec3(0.0) : clamp(c, vec3(0.0), vec3(hi)); } // half-float overflow

// what lies at full-size pixel fp at 1/n of the size: the four around it that are on the same surface
vec4 upsample(sampler2D map, ivec2 fp, float Z, vec2 size, int n) {
  vec2 h = (vec2(fp) + 0.5) / float(n) - 0.5;
  ivec2 b = ivec2(floor(h)), hi = ivec2(size) - 1, hf = ivec2(uHalf) - 1;
  vec2 f = h - vec2(b);
  vec4 sum = vec4(0.0); float wsum = 0.0;
  for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) {
    ivec2 q = clamp(b + ivec2(x, y), ivec2(0), hi);
    float z = texelFetch(tDist, min(q * (n / 2), hf), 0).r;
    float w = (x == 0 ? 1.0 - f.x : f.x) * (y == 0 ? 1.0 - f.y : f.y) / (1e-3 + abs(z - Z) / Z) + 1e-5;
    sum += texelFetch(map, q, 0) * w; wsum += w;
  }
  return sum / wsum;
}
vec3 lightUp(vec3 col, vec4 l) {
  float lum = dot(col, LW) * toneMappingExposure;
  col *= mix(1.0, l.a, uAO.x * (1.0 - uAO.y * smoothstep(0.2, 1.4, lum)));
  // there is no albedo buffer: the colour itself says how much a surface sends back
  return col + l.rgb * uAO.w * col / (max(col.r, max(col.g, col.b)) + 0.12);
}

#ifdef LENS
uniform vec3 uLens;      // bend, colour fringe, share of the frame interval the shutter is open
uniform mat4 uCamWorld, uPrevVP, uRiderInv, uRiderPrev;
#define TAPS 9
bool own(vec3 w) { // the rider and the bike move with the camera: they stay sharp
  vec3 q = (uRiderInv * vec4(w, 1.0)).xyz;
  return abs(q.x) < 0.62 && abs(q.z) < 1.25 && q.y > 0.03 && q.y < 2.15;
}
vec3 world(vec2 uv) {
  float d = textureLod(tDepth, uv, 0.0).r, Z = isSky(d) ? 8000.0 : min(viewZ(d), 8000.0);
  return (uCamWorld * vec4(viewPos(uv, Z), 1.0)).xyz;
}
#endif

vec3 curve(vec3 x) { x = uCurve.x * log2(clamp(x, 1e-6, uTone.x)); return exp2(x) / (exp2(x * uCurve.y) * uCurve.z + uCurve.w); }

void main() {
  float asp = uFull.x / uFull.y;
  vec2 vc = (vUv - 0.5) * vec2(asp, 1.0);
  float r2 = dot(vc, vc), rm = 0.25 * (asp * asp + 1.0), edge = r2 / rm; // 0 in the middle, 1 in the corners
  #ifdef LENS
    vec2 c = (vUv - 0.5) * (1.0 + uLens.x * r2) / (1.0 + uLens.x * rm), uv = c + 0.5;
    ivec2 fp = clamp(ivec2(uv * uFull), ivec2(0), ivec2(uFull) - 1);
    vec3 col = sane(texture(tColor, uv).rgb, 4096.0);
    #define NEXT(o) texture(tColor, uv + vec2(o) / uFull).rgb
  #else
    vec2 uv = vUv;
    ivec2 fp = ivec2(gl_FragCoord.xy), hiC = ivec2(uFull) - 1;
    vec3 col = sane(texelFetch(tColor, fp, 0).rgb, 4096.0);
    #define NEXT(o) texelFetch(tColor, clamp(fp + (o), ivec2(0), hiC), 0).rgb
  #endif
  float crisp = 1.0;
  if (uSharpen > 0.0) { // what a camera's sharpening does: a luminance-ratio unsharp mask in scene light, limited
    float ln = 4e-3 + dot(min(NEXT(ivec2(1, 0)), 8.0) + min(NEXT(ivec2(-1, 0)), 8.0) + min(NEXT(ivec2(0, 1)), 8.0) + min(NEXT(ivec2(0, -1)), 8.0), LW);
    crisp = clamp(1.0 + uSharpen * (1.0 - 0.25 * ln / (dot(col, LW) + 1e-3)), 0.8, 1.25);
    if (isnan(crisp)) crisp = 1.0;
  }
  float d = texelFetch(tDepth, fp, 0).r;
  bool sky = isSky(d);
  float Z = sky ? 60000.0 : viewZ(d);
  bool smeared = false;
  #ifdef LENS
    vec3 w = world(uv);
    bool mine = own(w);
    vec4 was = uPrevVP * vec4(mine ? (uRiderPrev * (uRiderInv * vec4(w, 1.0))).xyz : w, 1.0);
    vec2 v = was.w > 0.0 ? (uv - (was.xy / was.w * 0.5 + 0.5)) * uLens.z : vec2(0.0), fringe = c * uLens.y * edge;
    v *= min(1.0, 0.035 / max(length(v), 1e-5));
    smeared = length((abs(v) + abs(fringe)) * uFull) > 0.75;
    if (smeared) { // along the way the camera moved while the shutter was open; red bends a little less than blue
      float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      vec3 sum = vec3(0.0), ws = vec3(1e-4);
      for (int i = 0; i < TAPS; i++) {
        float k = (float(i) + n) / float(TAPS) * 2.0 - 1.0;
        vec2 q = clamp(uv + v * 0.5 * k + fringe * k, vec2(0.0), vec2(1.0));
        if (own(world(q)) != mine) continue;
        vec3 t = min(sane(texture(tColor, q).rgb, 4096.0), 64.0), wt = vec3(max(0.0, 0.3 + k), 1.0 - 0.7 * abs(k), max(0.0, 0.3 - k));
        if (uAO.z > 0.5) t = lightUp(t, texture(tLight, q));
        sum += t * wt; ws += wt;
      }
      if (ws.r > 0.1 && ws.b > 0.1) col = sum / ws; else smeared = false;
    }
  #endif
  if (uDebug == 1.0 || uDebug == 4.0) {
    vec4 l = sky || uAO.z < 0.5 ? vec4(0.6, 0.75, 1.0, 1.0) : upsample(tLight, fp, Z, uHalf, 2);
    fragColor = vec4(uDebug == 1.0 && !sky ? vec3(l.a) : sqrt(l.rgb * uAO.w), 1.0); return;
  }
  if (!smeared && uAO.z > 0.5 && !sky) col = lightUp(col, upsample(tLight, fp, Z, uHalf, 2));
  col *= crisp;
  if (uAirLight.w > 0.5) { // haze: brightest towards the sun
    float ph = 1.49 - 1.4 * dot(normalize(viewPos(uv, 1.0)), uSunView); // Henyey-Greenstein, g = 0.7
    col += uAirLight.rgb * upsample(tAir, fp, Z, uQuarter, 4).r * (0.35 + 0.116 / (ph * sqrt(ph)));
  }
  if (uDebug == 2.0) { fragColor = vec4(sqrt(texture(tBloom, uv).rgb * uBloom.x * 4.0), 1.0); return; }
  if (uBloom.y > 0.5) col += sane(texture(tBloom, uv).rgb, 4096.0) * (uBloom.x + uBloom.z * vec3(1.0, 0.24, 0.05)) / max(toneMappingExposure, 1e-3);
  if (uSun.z > 0.0) {
    vec3 g = sane(texture(tGlare, uSun.xy).rgb, 64.0);  // thresholded energy around the sun (0 when occluded)
    float r = length((uv - uSun.xy) * vec2(asp, 1.0));
    col += g * uSun.z * uSun.w * (exp(-r * 6.0) + 0.25 * exp(-r * 1.6)) / max(toneMappingExposure, 1e-3);
  }

  if (uDebug == 3.0) { fragColor = vec4(clamp((log2(max(col, vec3(1e-5))) + 10.0) / 16.0, 0.0, 1.0), 1.0); return; } // log2 scene light, for tuning the curve
  float ev = uMeter.x - texelFetch(tMeter, ivec2(0), 0).r; // eye adaptation
  col *= clamp(exp2(ev * (ev > 0.0 ? uMeter.y : uMeter.z)), uGain.x, uGain.y) * exp2(uMeter.w) * uWhite; // exposure and white balance

  #if defined( CUSTOM_TONE_MAPPING )
    col *= toneMappingExposure;
    float l = dot(col, LW), sh = 1.0 - smoothstep(uShade.w, uShade.z, l);
    float top = max(col.r, max(col.g, col.b)), strong = smoothstep(0.6, 0.95, 1.0 - min(col.r, min(col.g, col.b)) / max(top, 1e-5));
    col = mix(col, vec3(l), sh * uShade.y * (1.0 - strong)) * mix(1.0, uShade.x, sh * smoothstep(0.004, 0.035, l)); // shade: lifted, and less blue than the sky that lights it; a red jacket stays red
    col = max(col + vec3(0.55, -0.22, -0.05) * (max(0.0, col.g - max(col.r, col.b)) * uColour.y), 0.0); // foliage: olive, as cameras and eyes have it
    col = mix(col, vec3(dot(col, LW)), uTone.y);
    vec3 each = curve(col); // channel by channel, a curve turns a blue sky cyan: mostly the strongest channel's, for all three
    col = mix(each, col * (max(each.r, max(each.g, each.b)) / max(max(col.r, max(col.g, col.b)), 1e-5)), uTone.z);
    l = max(dot(col, LW), 1e-5);
    float lt = l * l / (l + uTone.w) * (1.0 + uTone.w); // toe: windows, arches and the gaps under cars go black
    col = mix(vec3(lt), col * (lt / l), uColour.x);
  #elif defined( LINEAR_TONE_MAPPING )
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
  #else
    col *= toneMappingExposure;
  #endif
  col = clamp(col, 0.0, 1.0);
  #ifdef SRGB_TRANSFER
    col = sRGBTransferOETF(vec4(col, 1.0)).rgb;
  #endif

  // display space: tints, black level, vignette
  float y = dot(col, LW);
  col += uCool * ((1.0 - y) * (1.0 - y) * smoothstep(0.0, 0.25, y)) + uWarm * (y * y);
  col = uColour.z + col * (1.0 - uColour.z);
  col *= 1.0 - uColour.w * edge * edge * (3.0 - 2.0 * edge);

  // grain (mid-tone weighted, animated) + triangular dither against banding
  vec3 fc = vec3(gl_FragCoord.xy - 0.5, uGrain.y);
  float n1 = hash(fc), n2 = hash(fc + 17.31), n3 = hash(fc + 5.77);
  y = clamp(y, 0.0, 1.0);
  col += (n3 - 0.5) * uGrain.x * (0.35 + 2.6 * y * (1.0 - y));
  col += (n1 + n2 - 1.0) / 255.0;
  fragColor = vec4(col, 1.0);
}`;

// Exposure meter (1×1 target, blended over time): mean log2 luminance of 24×14 taps, sky weighted down, the street
// in front weighted up (a rider looks at the road).
export const METER_FRAG = /* glsl */`
precision highp float;
${DEPTH_GLSL}
uniform sampler2D tColor;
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
  fragColor = vec4(s / max(w, 1e-3), 0.0, 0.0, uRate);
}`;
