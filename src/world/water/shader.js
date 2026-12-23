// GLSL for the lake surface (injected into MeshStandardMaterial via onBeforeCompile). Owner: water agent.
//
// Pipeline per fragment (Wave 6, "looks like the photos"):
//   shoreline mask → signed distance to shore (sd) → discard on land
//   sea state: wind fetch map (harbour basins sheltered → near-mirror; open lake → full ripple field)
//   waves: one tileable ripple texture (ripples.js) laid over the lake at five sizes, each moving downwind at its own
//          speed. Mipmaps + anisotropic filtering average it over the pixel's footprint: crests stay visible sideways
//          as short dashes far out, nothing shimmers, and what is averaged away comes back as roughness.
//   reflection: the planar mirror image looked up along the reflected ray of the visible ripples (→ broken, wavering
//          picture of the shore), spread vertically only by the roughness inside the pixel (5 taps, mip by spacing).
//          Rays leaving the mirror view use the sky-view LUT (ctx.atmosphere).
//   depth ≈ f(sd) → turquoise only on the beach shelf, dark blue-green body elsewhere; transparency
//   light: Schlick Fresnel mixes reflection and up-welling light; sun highlight = three's GGX with the
//          sub-pixel roughness (HDR, bloom), broken into glints
//   foam: a thin lace at the beaches, a trace along the quay walls, splash white water
import { RIPPLE_LAYERS, SEA } from './ripples.js';

const f = (v) => { const t = String(v); return /[.e]/.test(t) ? t : `${t}.0`; };

export const WATER_PARS = /* glsl */ `
varying vec3 vWaterWorld;
uniform float uTime, uEdge, uRingEdge, uHasRefl, uHasSky, uReflPxPerRad;
uniform sampler2D uMask, uRing, uUrban, uFetch, uRefl, uSkyLut, uRippleTex;
uniform vec4 uMaskXf, uRingXf, uCoreBox, uUrbanXf, uFetchXf;
uniform vec2 uMaskDec, uWind;
uniform mat4 uReflMatrix;
uniform vec3 uDeep, uGreen, uShallow, uFoam, uSkyZenith, uSkyHorizon, uSunDir, uSunColor, uSkyScale;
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

// Slope of the visible ripples (dh/dx, dh/dz); var = slope variance per axis hidden inside the pixel.
// bias: extra mip levels far out, so that ripples of a pixel's size calm down instead of twinkling.
vec2 wSlope(vec2 p, float t, float rough, float bias, out float var) {
  vec2 s = vec2(0.0);
  var = 0.0;
  ${RIPPLE_LAYERS.map((L, i) => `{
    const vec2 r = vec2(${f(+Math.cos(L.turn).toFixed(5))}, ${f(+Math.sin(L.turn).toFixed(5))});
    vec2 d = vec2(r.x * uWind.x - r.y * uWind.y, r.y * uWind.x + r.x * uWind.y);
    vec3 m = texture(uRippleTex, vec2(dot(p, d) - ${f(L.speed)} * t, dot(p, vec2(-d.y, d.x))) * ${f(+(1 / L.tile).toFixed(6))} + ${f(+(0.37 * i).toFixed(2))}, bias).xyz;
    s += (d * m.x + vec2(-d.y, d.x) * m.y) * ${f(L.slope)};
    var += max(m.z - dot(m.xy, m.xy), 0.0) * ${f(+(0.5 * L.slope ** 2).toExponential(4))};
  }`).join('\n  ')}
  var = (var + 1.6e-3) * rough * rough + 1e-5; // + waves finer than the texture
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
  // sea state from the fetch: harbour basins are almost mirror-calm
  float wRough = mix(${f(SEA.calm)}, 1.0, smoothstep(${f(SEA.from)}, ${f(SEA.to)}, wFetch));
  vec2 wBend; // the ripple tile follows a slightly bent grid: its repeats never line up with the view
  // gusts: darker rough patches and smoother bands that mirror the low sky, drifting downwind (~50–300 m)
  {
    vec2 gp = vWaterWorld.xz - uWind * uTime * 1.6;
    float g1 = wNoise(gp * 0.0062 + 3.1), g2 = wNoise(gp * vec2(0.021, 0.013) - 7.7);
    wRough *= mix(0.45, 1.25, smoothstep(0.3, 0.72, g1 * 0.65 + g2 * 0.35));
    wBend = vec2(20.0 * g1, 7.0 * g2);
  }
  float wVar;
  vec2 wSl = wSlope(vWaterWorld.xz + wBend, uTime, wRough, mix(0.2, 1.6, smoothstep(12.0, 90.0, wDist)), wVar);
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
    // … and a green tint where the bottom is not yet far away
    diffuseColor.rgb = mix(uShallow, mix(uGreen, uDeep, 1.0 - exp(-wDepth / 14.0)), deepT);
    // foam: a thin lace where wavelets run out on the beach, a trace of it along quay walls (both need some wind)
    float n1 = wNoise(vWaterWorld.xz * 0.45 + vec2(uTime * 0.11, -uTime * 0.07));
    float n2 = wNoise(vWaterWorld.xz * 2.3 - vec2(uTime * 0.2, uTime * 0.13));
    float n3 = wNoise(vWaterWorld.xz * 8.0 + vec2(uTime * 0.25, uTime * 0.17));
    float lace = smoothstep(0.50, 0.68, n2 * 0.45 + n3 * 0.55);
    float run = 0.5 + 0.5 * sin(uTime * 0.9 + n1 * 9.0);                    // each wavelet arrives at its own time
    float quayFoam = 0.35 * lace * (1.0 - smoothstep(-0.7, 0.15 + 0.3 * run, wSd));
    float beachEdge = 1.0 - smoothstep(0.0, 0.18 + 0.12 * n2, abs(wSd - wEdge - 0.45 - 0.5 * run));
    float beachFoam = max(beachEdge * (0.25 + 0.6 * lace), 0.45 * lace * (1.0 - smoothstep(wEdge, wEdge + 1.6 + run, wSd)));
    wFoam = clamp(mix(beachFoam, quayFoam, wUrban) * smoothstep(0.15, 0.6, wRough) * 0.8 + wRing * 0.8, 0.0, 1.0) * wDetail;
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
    // facets inside the pixel: at grazing angles the visible ones lean towards the viewer (the others are hidden
    // behind crests) → lower Fresnel (more of the water's own colour) and reflections from a little higher up
    float sigS = sqrt(wVar);
    float graze = 1.0 - smoothstep(0.03, 0.5, V.y);
    vec2 vh = V.xz / max(length(V.xz), 1e-4);
    vec3 Ne = normalize(wN + vec3(vh.x, 0.0, vh.y) * sigS * 1.5 * graze);
    float nv = clamp(dot(Ne, V), 0.0, 1.0);
    // (averaged over the facets, rough water never reflects like a mirror, even towards the horizon)
    float F = (0.02 + 0.98 * pow(1.0 - min(nv + 1.1 * sigS * graze, 1.0), 5.0)) * (1.0 - wFoam);
    vec3 R = reflect(-V, Ne);
    R.y = abs(R.y);   // a facet turned away is hidden; what shows there is the next crest
    float sig = 1.9 * sigS;
    float hl = length(R.xz);
    vec2 hd = hl > 1e-4 ? R.xz / hl : vec2(0.0, 1.0);
    float el0 = atan(R.y, hl);
    // tap spacing (mirror-image pixels) → mip level: the taps blend into one smooth spread
    float tapLod = clamp(log2(max(1.0, sig * 0.8 * uReflPxPerRad)) - 0.7, 0.0, 6.0);
    float t = max(wDist, 40.0);
    vec3 refl = vec3(0.0);
    float wsum = 0.0;
    for (int k = 0; k < 5; k++) {
      float o = (float(k) - 2.0) * 0.8;                // -1.6 … 1.6 σ
      float w = exp(-0.5 * o * o);
      float el = clamp(abs(el0 + o * sig), 0.0015, 1.5);
      vec3 d = vec3(hd.x * cos(el), sin(el), hd.y * cos(el));
      vec3 c;
      bool hit = false;
      if (uHasRefl > 0.5) {
        // the mirror camera (below the plane) sees the real scene: the reflected point P + d·t lies on the
        // line from the mirrored eye through P
        vec4 rc = uReflMatrix * vec4(vWaterWorld + d * t, 1.0);
        vec2 ruv = rc.xy / rc.w;
        if (rc.w > 0.0 && ruv.y > 0.0 && ruv.y < 1.0) {   // beyond the sides: the picture's edge, not bare sky
          c = textureLod(uRefl, vec2(clamp(ruv.x, 0.003, 0.997), ruv.y), tapLod).rgb;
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
