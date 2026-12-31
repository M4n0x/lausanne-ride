// World boundary aura GLSL — pure strings, Node-safe (tested in test/boundary.test.js).
//
// Aesthetic: a refined, mature atmospheric boundary aura inspired by Fortnite's perimeter storm
// wall, stripped of cartoon neon/lightning/sci-fi webs and harmonised with Lausanne Ride's
// photoreal early-summer golden hour:
//   • True 2D simplex noise (triangular lattice → zero square grid artifacts) combining soft
//     volumetric storm-mist billows with sweeping, silky vertical boreal light-curtains.
//   • Three-layer analytical parallax depth inside one draw call — genuine misty volume that
//     completely hides unmodeled low-poly horizon blocks and cut-off streets past the limit.
//   • Exposure-calibrated mature alpine palette: deep smoked twilight slate-indigo with a subtle
//     cool boreal/pearl iridescence in shade, warm backlit dusk-champagne & sunlit gold drapes
//     facing the low western sun, and a serene alpine haze melt when viewed from across the city.
//   • Grounded luminous mist-and-light base band hugging the road/grass so street limits read
//     clearly, plus a calm radial luminance breath as the rider approaches within 22 m.
//   • Smooth coastal taper over Lake Geneva, leaving the open lake and Chablais Alps unobstructed.
//   • Companion depth-seal pass prevents post-processing GTAO from X-raying hidden buildings.

export const BOUNDARY_VERT = /* glsl */`
attribute vec4 aWall;
varying vec3 vWorldPos;
varying vec3 vNormal;
varying vec4 vWall;

void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vNormal = normal;
  vWall = aWall;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

/** Depth-only seal sitting behind the dense opaque core so GTAO never X-rays hidden buildings/trees. */
export const BOUNDARY_SEAL_FRAG = /* glsl */`
uniform float uShow;
varying vec3 vWorldPos;
varying vec4 vWall;

void main() {
  if (uShow < 0.5 || vWall.z < 0.65) discard;
  float camDist = length(vWorldPos - cameraPosition);
  float farBlend = smoothstep(320.0, 1250.0, camDist);
  float coastSlope = 1.0 - vWall.w * 0.85;
  float sealTop = mix(42.0, 36.0, farBlend) * coastSlope;
  if (vWall.y > sealTop) discard;
  gl_FragColor = vec4(0.0);
}`;

const FALLBACK_ATMO = /* glsl */`
void skyAerialParts(vec3 ray, float haze, out vec3 T, out vec3 L) {
  T = vec3(1.0);
  L = vec3(0.0);
}`;

const FALLBACK_SKY_VIEW = /* glsl */`
vec3 skyViewRadiance(sampler2D lut, vec3 dir, vec3 sunDir, vec3 scale) {
  float el = clamp(dir.y, 0.0, 1.0);
  return mix(vec3(0.55, 0.65, 0.78), vec3(0.18, 0.36, 0.72), pow(el, 0.45));
}`;

const NOISE_GLSL = /* glsl */`
// Ashima / Gustavson 2D Simplex Noise — isotropic triangular lattice (zero grid/plaid artifacts)
vec3 bMod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec2 bMod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec3 bPermute(vec3 x) { return bMod289(((x * 34.0) + 1.0) * x); }

float bSnoise(vec2 v) {
  const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
  vec2 i  = floor(v + dot(v, C.yy));
  vec2 x0 = v - i + dot(i, C.xx);
  vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec4 x12 = x0.xyxy + C.xxzz;
  x12.xy -= i1;
  i = bMod289(i);
  vec3 p = bPermute(bPermute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
  vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
  m = m * m;
  m = m * m;
  vec3 x = 2.0 * fract(p * C.www) - 1.0;
  vec3 h = abs(x) - 0.5;
  vec3 ox = floor(x + 0.5);
  vec3 a0 = x - ox;
  m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
  vec3 g;
  g.x  = a0.x  * x0.x  + h.x  * x0.y;
  g.yz = a0.yz * x12.xz + h.yz * x12.yw;
  return 130.0 * dot(m, g);
}

// Smooth 0..1 rotated simplex FBM (4 octaves for painterly volumetric mist clouds)
float bFbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    v += a * (bSnoise(p) * 0.5 + 0.5);
    p = rot * p * 2.03 + vec2(17.3, 9.2);
    a *= 0.5;
  }
  return v;
}

// Sculpted, silky vertical aurora light-curtains (smooth curving ribbons, zero spaghetti/barcode)
float bLightCurtain(vec2 p, float t) {
  // Gentle organic S-curve sway along height so drapes flow like sunlit silk in mountain air
  float sway = bSnoise(vec2(p.x * 0.36 + t * 0.05, p.y * 0.28 - t * 0.04)) * 0.85;
  float c1 = bSnoise(vec2((p.x + sway) * 1.10 + t * 0.07, p.y * 0.20 - t * 0.10)) * 0.5 + 0.5;
  float c2 = bSnoise(vec2((p.x - sway * 0.65) * 2.30 - t * 0.06, p.y * 0.38 - t * 0.15) + vec2(6.3, 2.9)) * 0.5 + 0.5;
  float col1 = pow(smoothstep(0.26, 0.90, c1), 1.45);
  float col2 = pow(smoothstep(0.32, 0.92, c2), 1.65);
  return clamp(col1 * 0.68 + col2 * 0.42, 0.0, 1.0);
}`;

/**
 * Build the boundary fragment shader. Accepts optional physical atmosphere GLSL from ctx.atmosphere.
 */
export function boundaryFrag(atmoGlsl = null, skyViewGlsl = null) {
  return /* glsl */`
uniform float uTime;
uniform float uShow;
uniform float uHaze;
uniform float uHasSky;
uniform vec3 uFocusPos;
uniform vec3 uSunDir;
uniform vec3 uSunCol;
uniform vec3 uSkyHorizon;
uniform vec3 uSkyZenith;
uniform vec3 uSkyScale;
uniform sampler2D uSkyLut;

varying vec3 vWorldPos;
varying vec3 vNormal;
varying vec4 vWall;

${atmoGlsl ?? FALLBACK_ATMO}
${skyViewGlsl ?? FALLBACK_SKY_VIEW}
${NOISE_GLSL}

vec3 sampleSky(vec3 dir) {
  vec3 d = normalize(dir);
  if (uHasSky > 0.5) {
    return skyViewRadiance(uSkyLut, vec3(d.x, max(d.y, 0.008), d.z), uSunDir, uSkyScale);
  }
  return mix(uSkyHorizon, uSkyZenith, pow(clamp(d.y, 0.0, 1.0), 0.45));
}

void main() {
  if (uShow < 0.002 || vWall.z < 0.002) discard;

  vec3 toFrag = vWorldPos - cameraPosition;
  float camDist = length(toFrag);
  vec3 V = toFrag / max(camDist, 1e-4);

  vec3 N = normalize(vNormal);
  if (!gl_FrontFacing) N = -N;
  vec3 T = normalize(vec3(-N.z, 0.0, N.x));

  float s = vWall.x;
  float h = vWall.y;           // metres above smoothed terrain (<= 0 underground)
  float endFade = vWall.z;     // 1 over land, smooth 1 -> 0 out over open Lake Geneva
  float waterMask = vWall.w;   // 0 on land, gentle 0 -> 1 over Lake Geneva taper

  float ndotv = clamp(abs(dot(V, N)), 0.0, 1.0);
  float fresnel = pow(1.0 - ndotv, 2.3);

  // Analytical ray-to-offset-plane parallax shift into virtual depths behind the boundary
  float invCos = 1.0 / max(ndotv, 0.34);
  vec2 parallax = vec2(dot(V, T), V.y) * invCos;

  float sMod = mod(s, 1024.0);
  float hPos = max(h, 0.0);

  // Distance- & coast-adaptive vertical profile:
  //   • Dense opaque lower core (44 m close .. 38 m far) completely obscures all buildings, roads,
  //     and low-poly horizon blocks past the world limit.
  //   • Graceful upper mist-and-aurora dissolve lets the real golden-hour sky & clouds breathe above.
  //   • Gentle coastal ramp over Lake Geneva avoids any abrupt dome or wall sticking into the lake.
  float farBlend = smoothstep(260.0, 1150.0, camDist);
  float coastSlope = 1.0 - waterMask * 0.78;
  float coreTop = mix(44.0, 38.0, farBlend) * coastSlope;
  float veilTop = mix(118.0, 76.0, farBlend) * mix(1.0, 0.45, waterMask);

  // ---- Layer 1 (deep volumetric storm-mist clouds, 36 m behind plane): rolling atmospheric volume
  vec2 pDeep = vec2(sMod, hPos) + parallax * 36.0;
  float mistBroad = bFbm(vec2(pDeep.x * 0.011 + uTime * 0.007, pDeep.y * 0.019 - uTime * 0.006));

  // ---- Layer 2 (mid luminous silk aurora drapes, 14 m behind plane): multi-scale gentle curtains
  vec2 pMid = vec2(sMod, hPos) + parallax * 14.0;
  float curtainBroad = bLightCurtain(vec2(pMid.x * 0.022, pMid.y * 0.014), uTime * 0.46);
  float curtainNear  = bLightCurtain(vec2(pMid.x * 0.088 + 9.4, pMid.y * 0.044), -uTime * 0.38);
  float nearScale    = 1.0 - smoothstep(18.0, 165.0, camDist);
  // Broad majestic drapes at medium range; clearly legible silky folds across one street up close
  float curtain = clamp(curtainBroad * 0.62 + curtainNear * (0.58 * nearScale + 0.16), 0.0, 1.0);

  // ---- Layer 3 (front atmospheric mist & vertical light-silk shimmer, 0 m)
  float closeDetail = 1.0 - smoothstep(18.0, 130.0, camDist);
  float mistFront = bFbm(vec2(sMod * 0.062 - uTime * 0.018, hPos * 0.080 - uTime * 0.032));
  float mistFine  = bFbm(vec2(sMod * 0.18 + uTime * 0.022, hPos * 0.20 - uTime * 0.055)) * closeDetail;
  // Soft vertical optical flute shimmer visible up close (resembles light refracting through fine mist silk)
  float silkShimmer = bLightCurtain(vec2(sMod * 0.16 + 3.1, hPos * 0.085), uTime * 0.52) * closeDetail;

  float mistVolume = clamp(mistBroad * 0.48 + mistFront * 0.36 + mistFine * 0.24, 0.0, 1.0);

  // ---- Grounded luminous mist-and-light base band hugging the road / kerb / grass
  // Extends over h ∈ [0, 3.5 m] so even where street meshes sit slightly above the bare DTM or slope
  // over a crest, the glowing contact band unmistakably anchors the aura to the pavement.
  float landFactor   = 1.0 - 0.80 * waterMask;
  float contactBand  = exp(-abs(h - 0.45) * 1.45) * landFactor * (0.72 + 0.28 * curtainNear);
  float contactGlow  = exp(-hPos * 0.36) * landFactor * (0.58 + 0.42 * mistFront);
  float lowPlume     = exp(-hPos * 0.11) * (0.55 + 0.45 * mistBroad);

  // ---- Calm, mature proximity awakening (soft breathing light-halo right across from the rider)
  vec3 toFocus = vWorldPos - uFocusPos;
  float focusDist = length(toFocus);
  float wallProx = 1.0 - smoothstep(2.0, 26.0, focusDist);
  float focusAlong = length(vec2(dot(toFocus, T), (toFocus.y - 0.8) * 0.80));
  float proxBloom = exp(-focusAlong * 0.17) * wallProx * wallProx * (0.55 + 0.45 * curtainNear + 0.25 * silkShimmer);
  // Subtle slow upward-breathing shimmer wave when within 12 m (gentle, organic, never bull's-eye rings)
  float touchProx = (1.0 - smoothstep(1.5, 13.0, focusDist)) * exp(-focusAlong * 0.22);
  float breathWave = (0.5 + 0.5 * sin(hPos * 0.85 - uTime * 1.35 + mistFront * 2.5)) * touchProx;

  // ---- Vertical opacity profile:
  //   • Below coreTop: 100 % opaque dense mist wall (zero visibility past the world limits)
  //   • coreTop .. veilTop: smooth misty aurora dissolve melting effortlessly into sky & clouds
  float solidCore = 1.0 - smoothstep(max(coreTop * 0.84, 0.5), max(coreTop * 1.12, 1.5), hPos);
  float wispLift = (curtainBroad * 0.55 + mistBroad * 0.45 - 0.45) * mix(26.0, 14.0, farBlend) * (1.0 - waterMask * 0.6);
  float upperEnv = 1.0 - smoothstep(max(coreTop * 0.72, 0.2), max(veilTop, 4.0), hPos - wispLift);
  float upperTexture = mix(0.38 + 0.42 * curtain + 0.20 * mistBroad, 0.55 + 0.28 * mistBroad + 0.17 * curtainBroad, farBlend);
  float upperVeil = upperEnv * upperEnv * upperTexture;
  float alpha = max(solidCore, upperVeil);

  // Organic mist dissolve along the coastal water taper + soft water-surface kiss
  float coastNoise = (mistBroad - 0.5) * 0.36 + (curtainBroad - 0.5) * 0.14;
  float endBlend = smoothstep(0.0, 0.90, endFade + coastNoise * smoothstep(0.0, 0.25, endFade) * (1.0 - smoothstep(0.75, 1.0, endFade)));
  float waterKiss = mix(1.0, smoothstep(-0.3, 4.0, h + mistFront * 2.2), waterMask);
  alpha *= endBlend * waterKiss * uShow;
  if (alpha < 0.004) discard;

  // ---- Mature, Editorial Golden-Hour Alpine Aura Palette (Linear HDR)
  // Close-to-mid range (< 260 m): richer smoked twilight slate-indigo with a subtle cool-amethyst
  // / alpine-twilight whisper in deep cloud folds + glowing frost-pearl & warm champagne-gold
  // vertical silk curtains — unmistakably an intentional boundary aura, never childish neon.
  // Far range (> 300 m, Cathedral / Ouchy) & coastal water taper: softens seamlessly into luminous
  // golden-silver alpine horizon haze so distant panoramas stay effortless and photographic.
  vec3 skyDir = sampleSky(V);
  vec3 skyHz  = sampleSky(vec3(V.x, 0.03, V.z));
  float sunLum = max(dot(uSunCol, vec3(0.2126, 0.7152, 0.0722)), 0.1);
  vec3 sunHue = uSunCol / sunLum;

  float cosSun = dot(V, uSunDir);
  float forwardMie = pow(clamp(cosSun * 0.5 + 0.5, 0.0, 1.0), 3.4);
  float sunWarmth  = clamp(forwardMie * 0.80 + pow(clamp(cosSun * 0.5 + 0.5, 0.0, 1.0), 1.5) * 0.20, 0.0, 1.0);

  // Smoked twilight indigo-slate with a restrained dusk-violet undertone (adult Fortnite storm soul!)
  vec3 coolShadow = vec3(0.064, 0.088, 0.168);
  vec3 coolLit    = vec3(0.158, 0.232, 0.345);
  // Warm backlit dusk-slate & golden champagne mist facing the western sun
  vec3 warmShadow = vec3(0.118, 0.106, 0.142);
  vec3 warmLit    = mix(vec3(0.310, 0.248, 0.205), sunHue * 0.34, 0.44);

  float volShade = smoothstep(0.14, 0.86, mistVolume);
  vec3 deepBase  = mix(coolShadow, warmShadow, sunWarmth * 0.80);
  vec3 lightBase = mix(coolLit, warmLit, sunWarmth * 0.80);

  float heightGrad = smoothstep(0.0, max(coreTop * 1.15, 8.0), hPos);
  vec3 mistCol = mix(deepBase, lightBase, volShade);
  mistCol *= mix(0.80, 1.10, heightGrad);

  // Sweeping luminous vertical aurora drapes (frosted glacier-cyan & soft opal ↔ warm sunlit gold)
  vec3 coolCurtain = vec3(0.32, 0.60, 0.84);
  vec3 warmCurtain = mix(vec3(0.76, 0.60, 0.40), sunHue * 0.66, 0.40);
  vec3 curtainCol  = mix(coolCurtain, warmCurtain, clamp(sunWarmth * 0.78 + 0.10, 0.0, 1.0));

  vec3 col = mistCol;
  // Vivid yet refined vertical aurora curtains gleaming against the deeper smoked mist folds
  float curtainStrength = curtain * (0.46 + 0.28 * fresnel + 0.22 * heightGrad) * (1.0 - farBlend * 0.60);
  col += curtainCol * curtainStrength * 0.56;

  // Fine close-range vertical silk shimmer (gives crisp visual presence across a single street up close)
  vec3 silkCol = mix(vec3(0.44, 0.72, 0.94), vec3(0.92, 0.76, 0.52), sunWarmth * 0.65);
  col += silkCol * silkShimmer * (0.28 + 0.16 * wallProx);

  // Subtle translucent grazing Fresnel optical sheen
  col += silkCol * fresnel * 0.18 * (1.0 - farBlend * 0.65);

  // Grounded luminous mist-and-light base rim kissing the street / grass
  vec3 rimCol = mix(vec3(0.54, 0.80, 0.98), vec3(0.96, 0.82, 0.58), sunWarmth * 0.68);
  col += rimCol * (contactBand * 0.42 + contactGlow * 0.20) * (1.0 - farBlend * 0.75);
  col = mix(col, mix(lightBase * 1.15, rimCol * 0.56, 0.35), lowPlume * 0.16 * (1.0 - farBlend * 0.5));

  // Calm proximity glow & gentle breathing light wave right across from the rider
  vec3 proxCol = mix(vec3(0.46, 0.76, 0.96), vec3(0.95, 0.80, 0.56), sunWarmth * 0.55);
  col += proxCol * (proxBloom * 0.26 + breathWave * 0.18);

  // Coastal water softness: melt smoothly toward pale luminous lake mist over open Lake Geneva
  vec3 lakeMist = mix(skyHz * 0.80, mix(coolLit, warmLit, sunWarmth * 0.72) * 1.15, 0.38);
  col = mix(col, lakeMist + curtainCol * curtainBroad * 0.14, smoothstep(0.0, 0.72, waterMask) * 0.72);

  // Distant-horizon harmony: from across the city (Cathedral / Ouchy), soften into serene golden-silver haze
  vec3 farHazeTint = mix(skyHz * 0.80, mix(vec3(0.22, 0.31, 0.42), warmLit * 1.25, sunWarmth * 0.75), 0.44);
  col = mix(col, farHazeTint + curtainCol * curtainBroad * 0.10, farBlend * 0.74);

  // Upper sky melt: as the translucent veil thins above coreTop, keep it airy and harmonised with the sky
  float upperAir = smoothstep(max(coreTop * 0.72, 1.0), max(veilTop * 0.95, 6.0), hPos);
  vec3 airyTint = mix(curtainCol * 0.72, skyDir * 0.78, 0.55);
  col = mix(col, airyTint + curtainCol * curtain * 0.16, upperAir * 0.74);

  // Physical aerial perspective from camera to boundary
  vec3 T_atmo, L_atmo;
  skyAerialParts(toFrag, uHaze, T_atmo, L_atmo);
  col = col * T_atmo + L_atmo;

  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
}
