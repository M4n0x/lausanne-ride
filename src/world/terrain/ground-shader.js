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
// Cost: zero extra draw calls / textures; 3 extra map taps + a few value-noise octaves, only for
// near or steep fragments (dynamic branch). 'low' quality drops the near-field detail and bump.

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
uniform float uGroundDebug; // 1 = class colours (debug)
float terrHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float terrNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(terrHash(i), terrHash(i + vec2(1, 0)), u.x), mix(terrHash(i + vec2(0, 1)), terrHash(i + vec2(1, 1)), u.x), u.y);
}
#ifdef TERR_NEAR
// integer hash (pcg) — stable at large world coordinates, no sin()
uint gPcg(uint v) { uint s = v * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
float gH(vec2 c) { ivec2 i = ivec2(floor(c)); return float(gPcg(uint(i.x) + gPcg(uint(i.y) ^ 0x9e3779b9u))) * (1.0 / 4294967295.0); }
float gN(vec2 p) {
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(gH(i), gH(i + vec2(1, 0)), u.x), mix(gH(i + vec2(0, 1)), gH(i + vec2(1, 1)), u.x), u.y);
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
  // blades: crisp hashed cells, stretched along a direction that turns slowly per clump
  float ang = n2 * 6.2832;
  mat2 R = mat2(cos(ang), -sin(ang), sin(ang), cos(ang));
  vec2 bp = R * p;
  float b1 = gH(vec2(bp.x * 38.0, bp.y * 11.0)), b2 = gH(vec2(bp.x * 19.0 + 3.0, bp.y * 6.0));
  float a3 = gAA(17.0, pw), ab1 = gAA(38.0, pw), ab2 = gAA(19.0, pw);
  vec3 tint = mix(vec3(1.10, 1.02, 0.70), vec3(0.86, 1.04, 0.98), smoothstep(0.25, 0.75, n1));
  float v = 0.82 + 0.30 * n2 + (n3 - 0.5) * 0.35 * a3 + (b1 - 0.5) * 0.30 * ab1 + (b2 - 0.5) * 0.30 * ab2;
  tint = mix(tint, vec3(1.12, 1.08, 0.75), step(0.82, b2) * ab2 * 0.6); // dry tips
  h = (n3 * a3 * 0.4 + b1 * ab1 * 0.4 + b2 * ab2 * 0.3) * 0.02 + n2 * 0.03;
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

vec3 gPerturb(vec3 surfPos, vec3 surfNorm, vec2 dHdxy, float faceDir) {
  vec3 sx = dFdx(surfPos), sy = dFdy(surfPos);
  vec3 r1 = cross(sy, surfNorm), r2 = cross(surfNorm, sx);
  float det = dot(sx, r1) * faceDir;
  vec3 grad = sign(det) * (dHdxy.x * r1 + dHdxy.y * r2);
  return normalize(abs(det) * surfNorm - grad);
}
#endif
`;

// Fragment body inserted after <map_fragment>. Declares gBumpH (used after normal_fragment_maps).
const MAP = /* glsl */ `
float gBumpH = 0.0;
{
  vec3 c = diffuseColor.rgb; // photo, linear
  float dist = length(vTerrWorld - cameraPosition);
#if defined(TERR_NEAR) && defined(USE_MAP)
  vec3 N = normalize(vTerrN);
  vec3 P = vTerrWorld;
  vec3 dpx = dFdx(P), dpy = dFdy(P);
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
    vec3 mul = vec3(0.0); float h = 0.0, hk;
    if (near > 0.0) {
      vec2 p = P.xz;
      if (veg > 0.01) {
        // push photo greens (olive, often shaded) towards the art-direction lawn palette
        vec3 lawn = mix(vec3(0.064, 0.171, 0.026), vec3(0.114, 0.275, 0.042), gN(p * 0.35));
        float Lv = gLum(c);
        c = mix(c, lawn * (clamp(Lv, 0.07, 0.2) / gLum(lawn)), veg * near * 0.55);
        mul += veg * gGrass(p, pw, hk); h += veg * hk;
      }
      if (earth > 0.01) { mul += earth * gEarth(p, pw, hk); h += earth * hk; }
      if (pave > 0.01) {
        float asph = 1.0 - smoothstep(0.36, 0.44, lq);
        // old town (Cité, Palud, Riponne): granite setts; elsewhere flagstones
        bool setts = P.x > -200.0 && P.x < 250.0 && P.z > -1150.0 && P.z < -780.0;
        vec3 pm = vec3(0.0);
        if (asph > 0.01) { pm += asph * gAsphalt(p, pw, hk); h += pave * asph * hk; }
        if (asph < 0.99) { pm += (1.0 - asph) * gPaving(p, pw, setts, hk); h += pave * (1.0 - asph) * hk; }
        mul += pave * pm;
      }
      c *= mix(vec3(1.0), mul, near);
    }
    // 4. slopes, at every distance (the photo is stretched there):
    //    25–35°: earth / grass, tinted from the photo's local average;
    //    > 35°: triplanar molasse rock with grass tufts; near-vertical: retaining-wall courses, dimmed.
    if (steep > 0.0) {
      float rockW = smoothstep(0.845, 0.78, N.y);
      float wall = smoothstep(0.55, 0.40, ny);
      vec3 w3 = pow(abs(N), vec3(4.0)); w3 /= max(w3.x + w3.y + w3.z, 1e-4);
      vec2 wx = vec2(w3.x, w3.z) / max(w3.x + w3.z, 1e-4); // side planes only (walls)
      vec2 ua = vec2(P.z, P.y), ub = vec2(P.x, P.y), uc = P.xz;
      // triplanar value noise at frequency f, anti-aliased
      #define TRI(f, o) (gAA(f, pw) * (w3.x * gN(ua * (f) + (o)) + w3.z * gN(ub * (f) + (o)) + w3.y * gN(uc * (f) + (o)) - 0.5))
      vec3 tintRef = mix(cRef, cb2, 0.5);
      float Lt = clamp(gLum(tintRef), 0.10, 0.32);
      vec3 qb = sqrt(cb2);
      float vegB = smoothstep(0.0, 0.07, 2.0 * qb.g - qb.r - qb.b);
      float big = TRI(0.12, 0.0), mid = TRI(0.9, 3.0), fine = TRI(6.0, 7.0), grit = TRI(24.0, 1.0);
      // --- earth / grass (25–35°, and the grass tufts on rock) ---
      float grassM = smoothstep(0.42, 0.58, 0.5 + big * 0.5 + mid * 0.45 + (vegB - 0.5) * 0.9 + fine * 0.15);
      vec3 earthHue = mix(vec3(1.20, 1.0, 0.70), tintRef / max(gLum(tintRef), 1e-3), 0.45);
      vec3 earthC = earthHue * Lt * (0.95 + big * 0.5 + mid * 0.35 + fine * 0.35 + grit * 0.3);
      vec3 grassC = mix(vec3(0.064, 0.171, 0.026), vec3(0.114, 0.275, 0.042), 0.5 + big)
        * (clamp(Lt, 0.10, 0.2) / 0.16) * (0.95 + mid * 0.4 + fine * 0.45 + grit * 0.35);
      // slope grass: muted, pulled towards the photo's own hue so lawn edges don't glow from the air
      grassC = mix(grassC, vec3(gLum(grassC)), 0.3);
      grassC = mix(grassC, mix(cb2, tintRef, 0.5) * (gLum(grassC) / max(gLum(mix(cb2, tintRef, 0.5)), 1e-3)), 0.35 * vegB);
      vec3 slopeC = mix(earthC, grassC, grassM);
      float sh = (mid * 0.06 + fine * 0.03 + grit * 0.01);
      // --- molasse rock (> 35°): grey-green sandstone with horizontal bedding ---
      if (rockW > 0.0) {
        float yb = P.y + big * 3.0 + mid * 0.6; // wavy bedding planes
        float bed = gN(vec2(yb * 0.9, 0.0)) * 0.6 + gN(vec2(yb * 3.1, 5.0)) * 0.4 * gAA(3.1, pw);
        float bedLine = (1.0 - smoothstep(0.0, 0.12 + pw * 0.6, abs(fract(yb * 0.55) - 0.5) * 2.0 - 0.86)) * gAA(1.2, pw);
        vec3 molasse = mix(vec3(0.40, 0.35, 0.24), vec3(0.33, 0.33, 0.26), bed); // #a89c7c ↔ greener grey
        molasse = mix(molasse, tintRef * (0.36 / Lt), 0.25);
        float rv = 0.92 + (bed - 0.5) * 0.35 + mid * 0.3 + fine * 0.3 + grit * 0.25 - bedLine * 0.25;
        vec3 rockC = molasse * rv;
        float tuft = smoothstep(0.62, 0.72, 0.5 + mid * 0.6 + fine * 0.4 + (vegB - 0.5) * 0.5) * (1.0 - wall);
        rockC = mix(rockC, grassC, tuft);
        float rh = bed * 0.06 + fine * 0.03 + grit * 0.012 - bedLine * 0.03;
        // near-vertical: retaining-wall courses (the city's walls), imagery dimmed
        if (wall > 0.0) {
          vec3 wc = vec3(0.0);
          if (wx.x > 0.01) wc += wx.x * gBlocks(ua, 0.34, 0.55, 0.40, 0.012, pw, 0.05);
          if (wx.y > 0.01) wc += wx.y * gBlocks(ub, 0.34, 0.55, 0.40, 0.012, pw, 0.05);
          float a = 1.0 - smoothstep(0.10, 0.28, pw / 0.34);
          float lum = mix(0.9 + mid * 0.2, 0.74 + 0.45 * wc.x + fine * 0.15, a);
          vec3 wcol = molasse * lum;
          wcol = mix(wcol, wcol * 0.45, wc.y * a);
          rockC = mix(rockC, wcol * 0.85, wall);
          rh = mix(rh, (wc.z * 0.03 - wc.y * 0.01) * a * a, wall);
        }
        slopeC = mix(slopeC, rockC, rockW);
        sh = mix(sh, rh, rockW);
      }
      #undef TRI
      c = mix(c, slopeC, steep);
      h = mix(h, sh, steep);
      if (uGroundDebug > 0.5) c = mix(mix(vec3(0.3, 0.3, 0.0), vec3(0.3, 0.12, 0.0), rockW), vec3(0.5, 0.0, 0.0), wall);
    }
    if (uGroundDebug > 1.5) c = vec3(near, 0.0, 1.0 - near);
    else if (uGroundDebug > 0.5) {
      vec3 dc = veg * vec3(0.05, 0.35, 0.02) + earth * vec3(0.35, 0.2, 0.06)
        + pave * mix(vec3(0.02, 0.02, 0.06), vec3(0.3, 0.3, 0.35), smoothstep(0.36, 0.44, lq));
      c = mix(dc, c, steep);
    }
    gBumpH = h * max(near, steep * (1.0 - smoothstep(uGround.y * 2.0, uGround.y * 4.0, dist))) * uBump;
  }
#endif
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, uSat);
  c = max(uPivot + (c - uPivot) * uContrast, 0.0);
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
#endif`;

/**
 * Patch a MeshStandardMaterial for terrain. `uniforms` = shared uniform objects (grading + ground);
 * `near` = enable the near-field detail (false on the 'low' preset).
 */
export function patchGroundMaterial(material, uniforms, { near = true } = {}) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    if (near) shader.defines = { ...(shader.defines || {}), TERR_NEAR: '' };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTerrWorld;\nvarying vec3 vTerrN;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvTerrWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvTerrN = normalize(mat3(modelMatrix) * objectNormal);');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${COMMON}`)
      .replace('#include <map_fragment>', `#include <map_fragment>\n${MAP}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${NORMAL}`);
  };
  material.customProgramCacheKey = () => (near ? 'terrain-ground-v3-near' : 'terrain-ground-v3-far');
  return material;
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
    uGroundDebug: { value: 0 },
  };
}
