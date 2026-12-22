// Clouds — GLSL. Owner: clouds agent.
// Two draw calls per frame, both on the same camera-centred slab mesh:
//   1. MARCH (half resolution, into a HalfFloat target): cumulus raymarch + cirrus sheet + haze →
//      linear HDR, premultiplied alpha.
//   2. COMPOSITE (full resolution, in the scene, depth-tested so mountains/buildings occlude it):
//      samples the half-res target, then three's tone mapping + output colour space.
import { regionGLSL, GRAD_SCALE, REGION_TEX } from './field.js';

// Pushes each direction vertex out to the cloud base (or rMax): every view ray crosses the surface
// once and the depth test hides clouds behind terrain.
export const SLAB_VERT = /* glsl */`
uniform float uRMax, uEarthR, uMinBase;
varying vec3 vWorld;
${regionGLSL()}
void main() {
  vec3 d = normalize(position);
  vec3 c = cameraPosition;
  float hd = length(d.xz);
  float tWall = hd > 1e-5 ? uRMax / hd : 1e9;
  float t = min(tWall, uRMax);
  if (c.y < uMinBase - 60.0 && d.y > 0.0) {
    t = (uMinBase - 60.0 - c.y) / d.y;
    for (int k = 0; k < 2; k++) {
      float tt = min(t, tWall);
      vec2 p = c.xz + d.xz * tt;
      float h = hd * tt;
      float b = cl_base(cl_alps(p), cl_jura(p)) - 60.0 - h * h / (2.0 * uEarthR);
      t = max(1.0, (b - c.y) / d.y);
    }
    t = min(t, tWall);
  }
  t = min(t, 59400.0); // inside the 60 km far plane
  vWorld = c + d * t;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}`;

/** Raymarch fragment shader; `atmoGlsl` = ctx.atmosphere.glsl (sky agent's aerial perspective) or null. */
export const marchFrag = (atmoGlsl) => /* glsl */`
precision highp sampler3D;
uniform sampler2D uField, uRegion;
uniform sampler3D uNoise;
uniform vec2 uDrift, uCirrusDrift, uCirrusRot;
uniform float uTile, uCirrusTile, uMaxH, uSigma, uRMax, uEarthR, uMinBase, uMaxTop, uCirrusY;
uniform float uHazeBeta, uHazeH, uLakeY, uSunGain, uCirrusOpacity, uDetail;
uniform vec3 uSunDir, uSunCol, uAmbTop, uAmbBot, uHaze;
varying vec3 vWorld;

const float CL_PI = 3.14159265;
float cl_hg(float c, float g) {
  float g2 = g * g;
  return (1.0 - g2) / (4.0 * CL_PI * pow(max(1e-4, 1.0 + g2 - 2.0 * g * c), 1.5));
}
// Column at xz: flat base (m a.s.l.), dome thickness above it (m), horizontal distance in from the
// cloud's side (m) and the regional weight. Explicit LOD: these run inside divergent loops.
void cl_column(vec2 p, out float base, out float thick, out float foot, out float w) {
  vec4 R = textureLod(uRegion, (p - vec2(${REGION_TEX.x0.toFixed(1)}, ${REGION_TEX.z0.toFixed(1)})) / ${REGION_TEX.span.toFixed(1)}, 0.0);
  w = R.r;
  base = ${REGION_TEX.baseMin.toFixed(1)} + R.g * ${REGION_TEX.baseRange.toFixed(1)};
  vec4 F = textureLod(uField, (p - uDrift) / uTile, 0.0);
  float c = F.r - (1.0 - w);
  // cap of the dome above the regional threshold, made steep-sided (flat base, rounded shoulders)
  thick = w * pow(clamp(c / w, 0.0, 1.0), 0.55) * uMaxH;
  foot = c / max(F.b / ${GRAD_SCALE.toFixed(1)}, 1.5e-4);
}
float cl_hazeOD(float oy, float dy, float t) {
  float h0 = max(0.0, oy - uLakeY);
  float dh = dy * t;
  float f = abs(dh) < 1.0 ? 1.0 : (1.0 - exp(-dh / uHazeH)) * uHazeH / dh;
  return uHazeBeta * t * exp(-h0 / uHazeH) * f;
}
${atmoGlsl ? `${atmoGlsl}
uniform float uAtmoHaze;
// aerial perspective of the shared atmosphere (same model as every other material's fog)
void cl_aerial(inout vec3 c, float a, vec3 ray) { vec3 T, L; skyAerialParts(ray, uAtmoHaze, T, L); c = c * T + L * a; }` : `
// fallback haze toward the HDR fog colour
void cl_aerial(inout vec3 c, float a, vec3 ray) {
  float d = length(ray);
  c = mix(c, uHaze * a, 1.0 - exp(-cl_hazeOD(cameraPosition.y, ray.y / max(d, 1e-3), d)));
}`}
// billow erosion of the column model
float cl_erode(vec3 p, float alt, float h, float soft, float hA, float thick, float foot, bool fine) {
  vec3 q = vec3(p.x - uDrift.x, alt, p.z - uDrift.y);
  float n = textureLod(uNoise, q / 820.0, 0.0).r;
  if (fine && h < 22000.0) n = mix(n, textureLod(uNoise, q / 290.0, 0.0).r, 0.42 * uDetail * (1.0 - smoothstep(12000.0, 22000.0, h)));
  float edge = min(thick - hA, foot);
  float er = 50.0 + min(0.85 * thick, 480.0) * mix(0.55, 1.0, smoothstep(0.0, 300.0, hA));
  return clamp((edge - (1.0 - n) * er) / soft, 0.0, 1.0) * smoothstep(0.0, 40.0, hA);
}

void main() {
  vec3 ro = cameraPosition;
  vec3 rd = normalize(vWorld - ro);
  float hd = max(length(rd.xz), 1e-4);
  float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float cth = dot(rd, uSunDir);

  // ------------------------------------------------ cumulus (raymarch through the slab)
  float yLo = uMinBase - uRMax * uRMax / (2.0 * uEarthR) - 20.0;
  float t0 = 0.0, t1 = -1.0;
  if (abs(rd.y) > 1e-5) {
    float ta = (yLo - ro.y) / rd.y, tb = (uMaxTop - ro.y) / rd.y;
    t0 = max(min(ta, tb), 0.0); t1 = max(ta, tb);
  } else if (ro.y > yLo && ro.y < uMaxTop) { t1 = 1e9; }
  t1 = min(t1, uRMax / hd);

  vec3 col = vec3(0.0);
  float Tr = 1.0, wsum = 0.0, tw = 0.0;
  if (t1 > t0) {
    // multiple-scattering octaves of the sun phase (silver lining toward the sun)
    vec3 ph = vec3(
      0.62 * cl_hg(cth, 0.78) + 0.38 * cl_hg(cth, -0.12),
      0.62 * cl_hg(cth, 0.39) + 0.38 * cl_hg(cth, -0.06),
      0.62 * cl_hg(cth, 0.20) + 0.38 * cl_hg(cth, -0.03));
    // step ∝ distance (pixel footprint); big strides through empty columns
    float t = t0 + clamp(t0 * 0.0045, 20.0, 400.0) * ign;
    for (int i = 0; i < 160; i++) {
      if (t > t1 || Tr < 0.02) break;
      vec3 p = ro + rd * t;
      float h = hd * t;
      float curv = h * h / (2.0 * uEarthR);
      float alt = p.y + curv;
      float dt = clamp(t * 0.0045, 20.0, 400.0);
      float base, thick, foot, w;
      cl_column(p.xz, base, thick, foot, w);
      float hA = alt - base;
      // climbing above anything this region can build: done
      if (rd.y > 0.25 && hA > (w + 0.2) * uMaxH + 150.0) break;
      if (thick < 1.0 || hA > thick + 10.0) { t += max(t * 0.02, 120.0); continue; } // empty: stride
      if (hA <= 0.0) { t += clamp(-hA / max(rd.y, 0.02) * 0.9, dt, max(5.0 * dt, 2000.0)); continue; } // under the base (bases vary slowly)
      float soft = max(30.0, dt * 1.1);
      float dens = cl_erode(p, alt, h, soft, hA, thick, foot, true);
      if (dens > 0.003) {
        // optical depth toward the sun: one eroded sample (billow self-shadowing), two column samples
        vec3 s1 = p + uSunDir * 55.0;
        float b1, th1, f1, w1;
        cl_column(s1.xz, b1, th1, f1, w1);
        float hs1 = s1.y + curv - b1;
        float od = hs1 > 0.0 && hs1 < th1 ? 110.0 * cl_erode(s1, s1.y + curv, h, soft, hs1, th1, f1, false) : 0.0;
        for (int j = 0; j < 2; j++) {
          float L = j == 0 ? 220.0 : 540.0;
          float W = j == 0 ? 220.0 : 420.0;
          vec3 s = p + uSunDir * L;
          float b2, t2, f2, w2;
          cl_column(s.xz, b2, t2, f2, w2);
          float hs = s.y + curv - b2;
          od += W * clamp(min(t2 - hs, f2) / 160.0, 0.0, 1.0) * step(0.0, hs);
        }
        float tau = uSigma * od * 1.15;
        vec3 sunT = vec3(exp(-tau), exp(-tau * 0.3), exp(-tau * 0.09));
        float sunL = dot(ph * sunT, vec3(1.0, 0.42, 0.16));
        float hf = clamp(hA / max(thick, 60.0), 0.0, 1.0);
        vec3 amb = mix(uAmbBot, uAmbTop, smoothstep(0.0, 0.9, hf));
        vec3 S = uSunCol * sunL * uSunGain + amb;
        float Ts = exp(-uSigma * dens * dt);
        float wgt = Tr * (1.0 - Ts);
        col += S * wgt;
        wsum += wgt; tw += t * wgt;
        Tr *= Ts;
      }
      t += dt;
    }
  }
  float aCu = 1.0 - Tr;
  if (aCu > 0.0) {
    // aerial perspective toward the haze colour (linear HDR), at the opacity-weighted distance
    cl_aerial(col, aCu, rd * (tw / max(wsum, 1e-6)));
  }

  // ------------------------------------------------ cirrus (thin sheet at uCirrusY, curved Earth)
  float Hc = uCirrusY - ro.y;
  vec4 ci = vec4(0.0);
  if (Hc > 0.0 && rd.y > -0.02) {
    float a = hd * hd / (2.0 * uEarthR);
    float tc = 2.0 * Hc / (rd.y + sqrt(max(0.0, rd.y * rd.y + 4.0 * a * Hc)));
    float hc = tc * hd;
    vec2 q = ro.xz + rd.xz * tc;
    vec2 uv = mat2(uCirrusRot.x, uCirrusRot.y, -uCirrusRot.y, uCirrusRot.x) * q / uCirrusTile - uCirrusDrift;
    float g = texture(uField, uv).g;
    float brk = texture(uNoise, vec3(uv * 13.0, 0.37)).r;
    float aCi = smoothstep(0.05, 0.75, g * (0.75 + 0.5 * brk)) * uCirrusOpacity * (1.0 - smoothstep(60000.0, 125000.0, hc));
    if (aCi > 0.001) {
      vec3 Lc = uSunCol * (0.55 * cl_hg(cth, 0.72) + 0.06) * uSunGain * 0.55 + uAmbTop * 1.1;
      Lc *= aCi;
      cl_aerial(Lc, aCi, rd * tc);
      ci = vec4(Lc, aCi);
    }
  }
  // cumulus over cirrus, premultiplied
  gl_FragColor = vec4(col + ci.rgb * Tr, aCu + ci.a * Tr);
}`;

export const COMPOSITE_FRAG = /* glsl */`
uniform sampler2D uClouds;
uniform vec2 uInvSize; // 1 / full-resolution drawing buffer size
varying vec3 vWorld;
void main() {
  vec4 c = texture2D(uClouds, gl_FragCoord.xy * uInvSize);
  if (c.a < 0.002) discard;
  float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  gl_FragColor = vec4(c.rgb / c.a, c.a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb += (ign - 0.5) / 255.0; // break 8-bit banding in soft gradients
  gl_FragColor.rgb *= gl_FragColor.a;      // premultiplied output (blending ONE, ONE_MINUS_SRC_ALPHA)
}`;
