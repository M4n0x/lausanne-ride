// GLSL for the lake surface (injected into MeshStandardMaterial via onBeforeCompile). Owner: water agent.
//
// Pipeline per fragment (Wave 6, "looks like the photos"):
//   shoreline mask → signed distance to shore (sd) → discard on land
//   sea state: wind fetch map (harbour basins sheltered → near-mirror; open lake → full ripple field)
//   waves: six octaves of wind ripples (9 m … 0.16 m), short-crested, each propagating downwind at its
//          own phase speed (dispersion) — no drifting blobs. Octaves smaller than ~3 pixels are faded out
//          and their slope variance is kept as sub-pixel roughness (LEAN-style): far water gets blurrier
//          reflections and a wider sun path instead of shimmering.
//   reflection: the planar mirror image looked up along the reflected ray of the resolved normal, then
//          spread vertically by the sub-pixel slopes (6 taps, mip by tap spacing). Rippled water mixes the
//          shore's mirror image with the sky above it — why a windy lake is blue right up to the far shore.
//          Rays leaving the mirror view use the sky-view LUT (ctx.atmosphere).
//   depth ≈ f(sd) → turquoise only on the beach shelf, dark blue-green body elsewhere; transparency
//   light: Schlick Fresnel mixes reflection and up-welling light; sun highlight = three's GGX with the
//          sub-pixel roughness (HDR, bloom), broken into glints
//   foam: lines rolling onto beaches, lapping at quay walls, splash white water
export const WATER_PARS = /* glsl */ `
varying vec3 vWaterWorld;
uniform float uTime, uEdge, uRingEdge, uHasRefl, uHasSky, uReflPxPerRad;
uniform sampler2D uMask, uRing, uUrban, uFetch, uRefl, uSkyLut;
uniform vec4 uMaskXf, uRingXf, uCoreBox, uUrbanXf, uFetchXf;
uniform vec2 uMaskDec, uWind;
uniform mat4 uReflMatrix;
uniform vec3 uDeep, uShallow, uFoam, uSkyZenith, uSkyHorizon, uSunDir, uSunColor, uSkyScale;
uniform vec4 uRipples[MAX_RIPPLES];

float wHash(vec2 p) { p = fract(p * vec2(127.31, 311.7)); p += dot(p, p + 34.17); return fract(p.x * p.y); }
vec2 wHash2(vec2 p) {
  p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
  return -1.0 + 2.0 * fract(sin(p) * 43758.5453123);
}
// gradient noise with analytic derivatives: (value, d/dx, d/dy) — Inigo Quilez
vec3 wNoised(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  vec2 du = 30.0 * f * f * (f * (f - 2.0) + 1.0);
  vec2 ga = wHash2(i), gb = wHash2(i + vec2(1, 0)), gc = wHash2(i + vec2(0, 1)), gd = wHash2(i + vec2(1, 1));
  float va = dot(ga, f), vb = dot(gb, f - vec2(1, 0)), vc = dot(gc, f - vec2(0, 1)), vd = dot(gd, f - vec2(1, 1));
  return vec3(va + u.x * (vb - va) + u.y * (vc - va) + u.x * u.y * (va - vb - vc + vd),
    ga + u.x * (gb - ga) + u.y * (gc - ga) + u.x * u.y * (ga - gb - gc + gd)
      + du * (u.yx * (va - vb - vc + vd) + vec2(vb, vc) - va));
}
float wNoise(vec2 p) { return wNoised(p).x * 0.5 + 0.5; }

// One wind-wave octave of wavelength L (m), rms slope s: two short-crested trains ±22° off the wind,
// propagating at the deep-water phase speed c = sqrt(g L / 2π). Short octaves get sharp crests (ridged
// profile, antialiased by the footprint): crisp light/dark ripple edges instead of soft blobs.
// Returns the slope (dh/dx, dh/dz); adds the faded-out (sub-pixel) part of the slope variance to var.
vec2 wOctave(vec2 p, float t, float L, float s, float fp, float seed, float ridge, inout float var) {
  float fade = 1.0 - smoothstep(0.12, 0.45, fp / L);
  var += s * s * (1.0 - fade * fade);
  if (fade <= 0.0) return vec2(0.0);
  float k = 1.0 / L;
  float c = sqrt(1.5613 * L);                 // g / 2π = 1.5613
  float e = 0.115 * clamp(fp / L * 4.0, 0.08, 1.0);
  vec2 sl = vec2(0.0);
  for (int j = 0; j < 2; j++) {
    float a = (j == 0 ? 0.384 : -0.384) + seed * 0.37;
    vec2 d = vec2(cos(a) * uWind.x - sin(a) * uWind.y, sin(a) * uWind.x + cos(a) * uWind.y);
    vec2 q = vec2(dot(p, d), dot(p, vec2(-d.y, d.x)));          // along / across the crests
    float kk = k * (j == 0 ? 1.0 : 1.17);
    vec3 nz = wNoised(vec2((q.x - c * t * (j == 0 ? 1.0 : 0.92)) * kk, q.y * kk * 0.5) + seed * 31.7 + float(j) * 7.3);
    vec2 g = nz.yz;
    g *= mix(1.0, -nz.x / sqrt(nz.x * nz.x + e * e) * 1.15, ridge);   // h = -|n|: sharp crests
    g.y *= 0.5;                                                       // across-crest slopes are gentler
    sl += (d * g.x + vec2(-d.y, d.x) * g.y) * (j == 0 ? 1.0 : 0.75);
  }
  // normalised: gradient-noise slope rms ≈ 0.45 per train → the octave's rms slope ≈ s
  return sl * s * 1.75 * fade;
}

// wave-surface slope; var returns the sub-pixel slope variance (per axis)
vec2 wSlope(vec2 p, float t, float fp, float rough, out float var) {
  var = 0.0;
  vec2 s = vec2(0.0);
  s += wOctave(p, t, 9.0, 0.022, fp, 0.0, 0.0, var);
  s += wOctave(p, t, 3.2, 0.040, fp, 1.0, 0.3, var);
  s += wOctave(p, t, 1.5, 0.048, fp, 2.0, 0.55, var);
  s += wOctave(p, t, 0.7, 0.050, fp, 3.0, 0.7, var);
  s += wOctave(p, t, 0.33, 0.046, fp, 4.0, 0.7, var);
  s += wOctave(p, t, 0.16, 0.040, fp, 5.0, 0.6, var);
  var = var * rough * rough + 2e-5;
  return s * rough;
}

#ifdef WATER_SKY_LUT
WATER_SKY_GLSL
#endif
vec3 wSky(vec3 d) {
#ifdef WATER_SKY_LUT
  if (uHasSky > 0.5) return skyViewRadiance(uSkyLut, vec3(d.x, max(d.y, 0.002), d.z), uSunDir, uSkyScale);
#endif
  return mix(uSkyHorizon, uSkyZenith, pow(clamp(d.y, 0.0, 1.0), 0.45));
}
`;

export const WATER_MAIN = /* glsl */ `
  vec2 wUv = (vWaterWorld.xz - uMaskXf.xy) * uMaskXf.zw;
  float wSd = texture(uMask, wUv).r * uMaskDec.x - uMaskDec.y;   // signed distance to the shore (m)
  float wEdge = uEdge;
  float wFetch = 1500.0;
  if (any(lessThan(vWaterWorld.xz, uCoreBox.xy)) || any(greaterThan(vWaterWorld.xz, uCoreBox.zw))) {
    vec2 rUv = (vWaterWorld.xz - uRingXf.xy) * uRingXf.zw;
    bool inRing = all(greaterThanEqual(rUv, vec2(0.0))) && all(lessThanEqual(rUv, vec2(1.0)));
    wSd = inRing ? texture(uRing, rUv).r * uMaskDec.x - uMaskDec.y : OPEN_SD;
    wEdge = uRingEdge;
  } else {
    wFetch = texture(uFetch, (vWaterWorld.xz - uFetchXf.xy) * uFetchXf.zw).r * 255.0 * FETCH_UNIT;
  }
  if (wSd < wEdge) discard;
  float wDist = length(vWaterWorld - cameraPosition);
  vec2 wFw = fwidth(vWaterWorld.xz);
  // footprint along the longer axis: no octave finer than ~3 pixels survives (no shimmer at grazing angles)
  float wFp = max(max(wFw.x, wFw.y), 1e-3);
  float wDetail = 1.0 - smoothstep(80.0, 1500.0, wDist);
  float wUrban = texture(uUrban, (vWaterWorld.xz - uUrbanXf.xy) * uUrbanXf.zw).r;
  // sea state from the fetch: harbour basins (< 200 m) are almost mirror-calm
  float wRough = mix(0.1, 1.0, smoothstep(140.0, 620.0, wFetch));
  // gusts: darker rough patches and smoother bands that mirror the low sky, drifting downwind (~50–300 m)
  {
    vec2 gp = vWaterWorld.xz - uWind * uTime * 1.6;
    float g = wNoise(gp * 0.0062 + 3.1) * 0.65 + wNoise(gp * vec2(0.021, 0.013) - 7.7) * 0.35;
    wRough *= mix(0.45, 1.25, smoothstep(0.3, 0.72, g));
  }
  float wVar;
  vec2 wSl = wSlope(vWaterWorld.xz, uTime, wFp, wRough, wVar);
  // splash ripple rings
  float wRing = 0.0;
  for (int k = 0; k < MAX_RIPPLES; k++) {
    vec4 r = uRipples[k];
    float age = uTime - r.z;
    if (age < 0.0 || age > RIPPLE_LIFE) continue;
    vec2 dv = vWaterWorld.xz - r.xy;
    float d = length(dv) + 1e-3;
    float life = 1.0 - age / RIPPLE_LIFE;
    for (int m = 0; m < 3; m++) {
      float rad = 0.8 + 5.5 * sqrt(age) * (1.0 - 0.22 * float(m));
      float w = 0.22 + 0.18 * age;
      float x = (d - rad) / w;
      float env = exp(-x * x) * life * life * r.w * (1.0 - 0.3 * float(m));
      wSl += (dv / d) * env * 0.9 * cos(x * 2.4);
      wRing += env * (m == 0 ? 0.55 : 0.2);
    }
    wRing += smoothstep(1.5 + age * 2.5, 0.0, d) * smoothstep(1.8, 0.0, age) * r.w * 0.8;
  }
  vec3 wN = normalize(vec3(-wSl.x, 1.0, -wSl.y));
  // depth model: gentle beach shelf, steep drop at the quay walls, deep lake further out
  float wDepth = mix(0.1 + max(wSd, 0.0) * 0.08, 4.0 + max(wSd, 0.0) * 0.2, wUrban);
  wDepth = min(wDepth + max(wSd - 25.0, 0.0) * 0.3, 80.0);
`;

export const WATER_COLOR = /* glsl */ `
  float wFoam;
  {
    // up-welling light by depth: turquoise over the pebbles of the beach shelf only, dark blue-green body
    float deepT = 1.0 - exp(-wDepth / 1.4);
    diffuseColor.rgb = mix(uShallow, uDeep, deepT);
    // foam: lines rolling onto beaches, lapping at quay walls (both need some wind)
    float n1 = wNoise(vWaterWorld.xz * 0.45 + vec2(uTime * 0.11, -uTime * 0.07));
    float n2 = wNoise(vWaterWorld.xz * 1.7 - vec2(uTime * 0.2, uTime * 0.13));
    float lap = 0.55 + 0.45 * sin(uTime * 1.7 + dot(vWaterWorld.xz, vec2(0.13, 0.09)) + n1 * 4.0);
    float quayFoam = (1.0 - smoothstep(-0.7, 0.2 + 0.6 * lap * n1, wSd)) * (0.35 + 0.65 * n2);
    float ph = fract(wSd * 0.28 + uTime * 0.09 + n1 * 0.35);
    float beachLines = smoothstep(0.80, 0.97, ph) * (1.0 - smoothstep(0.97, 1.0, ph)) * (1.0 - smoothstep(2.0, 9.0, wSd));
    float beachEdge = 1.0 - smoothstep(-0.8, 0.9 + 1.0 * n1, wSd);
    float beachFoam = max(beachLines * smoothstep(0.4, 0.8, n2), beachEdge * (0.3 + 0.6 * n2));
    wFoam = clamp(mix(beachFoam, quayFoam, wUrban) * smoothstep(0.15, 0.6, wRough) + wRing * 0.8, 0.0, 1.0) * wDetail;
    diffuseColor.rgb = mix(diffuseColor.rgb, uFoam, wFoam);
    // transparency of the water column (the lake bed shows through on the shelf only)
    diffuseColor.a = 1.0 - exp(-wDepth * 0.9);
    diffuseColor.a = max(diffuseColor.a, wFoam);
    diffuseColor.a *= smoothstep(wEdge, wEdge + 0.6, wSd);
  }
`;

export const WATER_ROUGHNESS = /* glsl */ `
  // three's GGX sun highlight: crisp on the resolved ripples, widened by the sub-pixel slopes (α ≈ √2·σ)
  roughnessFactor = clamp(sqrt(1.4142 * sqrt(wVar)), 0.06, 0.5);
`;

export const WATER_LIGHT = /* glsl */ `
  {
    vec3 V = normalize(cameraPosition - vWaterWorld);
    // sub-pixel facets: at grazing angles the visible ones lean towards the viewer (the others are hidden
    // behind crests) → lower Fresnel (more of the dark water body) and reflections of higher, bluer sky
    float sigS = sqrt(wVar);
    float graze = 1.0 - smoothstep(0.03, 0.5, V.y);
    vec2 vh = V.xz / max(length(V.xz), 1e-4);
    vec3 Ne = normalize(wN + vec3(vh.x, 0.0, vh.y) * sigS * 0.85 * graze);
    float nv = clamp(dot(Ne, V), 0.0, 1.0);
    float F = (0.02 + 0.98 * pow(1.0 - nv, 5.0)) * (1.0 - wFoam);
    vec3 R = reflect(-V, Ne);
    R.y = max(R.y, 0.0);
    // vertical spread of the reflected rays by the sub-pixel slopes
    float sig = 2.0 * sigS;
    float hl = length(R.xz);
    vec2 hd = hl > 1e-4 ? R.xz / hl : vec2(0.0, 1.0);
    float el0 = atan(R.y, hl);
    // tap spacing (mirror-image pixels) → mip level: the taps blend into one smooth vertical smear
    float tapLod = clamp(log2(max(1.0, sig * 0.8 * uReflPxPerRad)) - 0.5, 0.0, 6.0);
    float t = max(wDist, 40.0);
    vec3 refl = vec3(0.0);
    float wsum = 0.0;
    for (int k = 0; k < 6; k++) {
      float o = (float(k) - 2.5) * 0.75;                // -1.9 … 1.9 σ
      float w = exp(-0.5 * o * o);
      float el = clamp(el0 + o * sig, 0.0015, 1.5);
      vec3 d = vec3(hd * cos(el), sin(el));
      d = vec3(d.x, d.z, d.y);
      vec3 c;
      bool hit = false;
      if (uHasRefl > 0.5) {
        // the mirror camera (below the plane) sees the real scene: the reflected point P + d·t lies on the
        // line from the mirrored eye through P
        vec4 rc = uReflMatrix * vec4(vWaterWorld + d * t, 1.0);
        vec2 ruv = rc.xy / rc.w;
        if (rc.w > 0.0 && ruv.x > 0.0 && ruv.x < 1.0 && ruv.y > 0.0 && ruv.y < 1.0) {
          c = textureLod(uRefl, ruv, tapLod).rgb;
          hit = true;
        }
      }
      if (!hit) c = wSky(d);
      refl += c * w; wsum += w;
    }
    refl /= wsum;
#ifdef WATER_DEBUG
    {
      vec4 rc0 = uReflMatrix * vec4(vWaterWorld + vec3(R.x, R.y, R.z) * t, 1.0);
      gl_FragColor = vec4(fract(rc0.xy / rc0.w), uHasRefl, 1.0);
      if (WATER_DEBUG == 2) gl_FragColor = vec4(textureLod(uRefl, rc0.xy / rc0.w, 0.0).rgb * 0.3, 1.0);
      return;
    }
#endif
    // up-welling light = three's diffuse lighting of the scatter colour (incl. sky IBL)
    vec3 body = totalDiffuse;
    float a = diffuseColor.a;
    float aOut = F + (1.0 - F) * a;
    outgoingLight = (refl * F + body * (1.0 - F) * a) / max(aOut, 1e-3);
    // sun: GGX highlight (three, roughness from the sub-pixel slopes) broken into glints
    float fpS = max(wFp * 2.5, 0.05);
    float tw = wNoise(vWaterWorld.xz / fpS + uTime * vec2(1.3, -0.9)) * 0.6 + wNoise(vWaterWorld.xz / (fpS * 0.43) - uTime * vec2(0.7, 1.1)) * 0.4;
    float spark = 0.35 + 2.4 * smoothstep(0.52, 0.8, tw);
    vec3 spec = reflectedLight.directSpecular * spark * 0.55 * (1.0 - wFoam);
    outgoingLight += spec / max(aOut, 1e-3);
    diffuseColor.a = clamp(max(aOut, dot(spec, vec3(0.3))), 0.0, 1.0);
  }
`;
