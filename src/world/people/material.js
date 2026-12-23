// One PBR material for every person (all LODs): MeshStandardMaterial + onBeforeCompile. Owner: people agent.
//   vertex   morphs (feminine / heavy / child), variant groups (hair styles, skirt, bags), skirt length, and
//            skinning from the baked bone-matrix texture: two clips per instance (cross-fade), linear
//            interpolation between frames, two bones per vertex.
//   fragment clothes by region and cut (sleeve / trouser / hem), face (eyes, brows, lips), scalp, shoe soles,
//            sandals, stripes and prints, cloth folds and grain, cavity darkening, roughness per material.
// Per instance: instanceMatrix (position, heading, scale), iAnimA / iAnimB (row0, frames, phase, weightB),
// iLook0 (top, bottom, shoe, accent: packed sRGB), iLook1 (skin, hair, style bits, params) — see looks.js.
import { REGION, GROUP, HAIR_MASK } from './body.js';
import { SLEEVES, LEGS, HEMS, SKIRTS, FLAG } from './looks.js';

const f = (v) => (Number.isInteger(v) ? v.toFixed(1) : String(v));
const arr = (a) => a.map(f).join(', ');

const VERT_HEAD = /* glsl */`
attribute vec3 aSkin; // bone a, bone b, weight of a
attribute vec3 aPart; // region, t, mask group
attribute vec3 aMorphF;
attribute vec3 aMorphW;
attribute vec3 aMorphC;
attribute vec4 iAnimA;
attribute vec4 iAnimB;
attribute vec4 iLook0;
attribute vec4 iLook1;
uniform sampler2D uBones;
varying vec3 vBind;
varying float vRegion;
varying float vT;
varying float vMirror;
varying vec4 vLook0;
varying vec4 vLook1;
const float SKIRT_LEN[4] = float[4](${arr(SKIRTS)});
mat4 pBoneAt(int b, int row) {
  vec4 r0 = texelFetch(uBones, ivec2(b * 3, row), 0);
  vec4 r1 = texelFetch(uBones, ivec2(b * 3 + 1, row), 0);
  vec4 r2 = texelFetch(uBones, ivec2(b * 3 + 2, row), 0);
  return mat4(r0.x, r1.x, r2.x, 0.0, r0.y, r1.y, r2.y, 0.0, r0.z, r1.z, r2.z, 0.0, r0.w, r1.w, r2.w, 1.0);
}
mat4 pBoneClip(int b, vec4 a) {
  float fr = fract(a.z) * a.y;
  float f0 = floor(fr);
  int r0 = int(a.x + f0 + 0.5);
  int r1 = int(a.x + mod(f0 + 1.0, a.y) + 0.5);
  float u = fr - f0;
  return pBoneAt(b, r0) * (1.0 - u) + pBoneAt(b, r1) * u;
}
mat4 pBone(int b) {
  mat4 m = pBoneClip(b, iAnimA);
  // arms (bones 5–10): walkers carry a personal swing damping in iAnimA.w (blend toward the idle clip in B)
  float w = (b >= 5 && b <= 10) ? max(iAnimB.w, iAnimA.w) : iAnimB.w;
  if (w > 0.002) m = m * (1.0 - w) + pBoneClip(b, iAnimB) * w;
  return m;
}
float pParam(float div, float mod_) { return mod(floor(iLook1.w / div + 0.0001), mod_); }
`;

// shared prologue: variant visibility, per-person hair variation, morphs, skin matrix (computed once; the main
// material runs it in beginnormal_vertex, the depth material in begin_vertex)
const SKIN_PRE = /* glsl */`
float pFem = pParam(1.0, 16.0) / 15.0;
float pWide = -0.4 + pParam(16.0, 16.0) / 15.0 * 1.6;
float pChild = pParam(256.0, 16.0) / 15.0;
float aRegion = aPart.x, aT = aPart.y, aMask = aPart.z;
int pReg = int(aRegion + 0.5);
int pMask = int(aMask + 0.5);
int pBits = int(iLook1.z + 0.5);
bool pHidden = pMask > 0 && ((pBits >> (pMask - 1)) & 1) == 0;
vec3 pPos = position;
vec3 pMorph = aMorphF * pFem + aMorphW * pWide + aMorphC * pChild;
float pMirror = 0.0;
if (pReg == ${REGION.HAIR} || pReg == ${REGION.FUZZ}) {
  // per person: parting side (mirror), volume, length of long hair
  float hh = fract(iLook1.y * 0.000917 + iLook1.x * 0.000331);
  if (hh > 0.5) { pPos.x = -pPos.x; pMorph.x = -pMorph.x; pMirror = 1.0; }
  float vol = 0.97 + 0.12 * fract(hh * 7.31);
  vec3 hc = vec3(0.0, 1.655, 0.018);
  pPos = hc + (pPos - hc) * vec3(vol, 1.0 + (vol - 1.0) * 0.6, vol);
  if (pPos.y < 1.56) pPos.y = 1.56 - (1.56 - pPos.y) * (0.72 + 0.5 * fract(hh * 13.7));
}
mat4 pSkin = mat4(1.0);
if (!pHidden) pSkin = pBone(int(aSkin.x + 0.5)) * aSkin.z + pBone(int(aSkin.y + 0.5)) * (1.0 - aSkin.z);
`;

const BEGIN_VERTEX = /* glsl */`
vec3 transformed = pPos + pMorph;
if (pReg == ${REGION.SKIRT}) {
  float len = SKIRT_LEN[int(pParam(2097152.0, 4.0))];
  transformed.y = 1.03 - (1.03 - transformed.y) * len;
  transformed.xz *= 1.0 + (len - 1.0) * aT * 0.35;
}
vBind = pPos;
vRegion = aRegion;
vT = aT;
vMirror = pMirror;
vLook0 = iLook0;
vLook1 = iLook1;
transformed = (pSkin * vec4(transformed, 1.0)).xyz;
if (pHidden) transformed = vec3(0.0, -50.0, 0.0);
`;

const BEGIN_NORMAL = SKIN_PRE + /* glsl */`
vec3 objectNormal = normal;
if (pMirror > 0.5) objectNormal.x = -objectNormal.x;
objectNormal = normalize(mat3(pSkin) * objectNormal);
#ifdef USE_TANGENT
vec3 objectTangent = vec3(tangent.xyz);
#endif
`;

const FRAG_HEAD = /* glsl */`
varying vec3 vBind;
varying float vRegion;
varying float vT;
varying float vMirror;
varying vec4 vLook0;
varying vec4 vLook1;
const float SLEEVE_T[5] = float[5](${arr(SLEEVES)});
const float LEG_T[6] = float[6](${arr(LEGS)});
const float HEM_Y[4] = float[4](${arr(HEMS)});
vec3 pRGB(float v) {
  float r = floor(v / 65536.0 + 0.0001), g = mod(floor(v / 256.0 + 0.0001), 256.0), b = mod(v, 256.0);
  vec3 c = vec3(r, g, b) / 255.0;
  return pow(c, vec3(2.2));
}
float pHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float pNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(pHash(i), pHash(i + vec2(1, 0)), f.x), mix(pHash(i + vec2(0, 1)), pHash(i + vec2(1, 1)), f.x), f.y);
}
float pPar(float div, float mod_) { return mod(floor(vLook1.w / div + 0.0001), mod_); }
`;

const FRAG_COLOR = /* glsl */`
bool pFront = gl_FrontFacing != (vMirror > 0.5);
int reg = int(vRegion + 0.5);
int bits = int(vLook1.z + 0.5);
vec3 skinC = pRGB(vLook1.x), hairC = pRGB(vLook1.y);
vec3 topC = pRGB(vLook0.x), botC = pRGB(vLook0.y), shoeC = pRGB(vLook0.z), accC = pRGB(vLook0.w);
float sleeveT = SLEEVE_T[int(pPar(4096.0, 8.0))];
float legT = LEG_T[int(pPar(32768.0, 8.0))];
float hemY = HEM_Y[int(pPar(262144.0, 8.0))];
bool hasSkirt = ((bits >> ${GROUP.SKIRT - 1}) & 1) == 1;
vec3 b = vBind;
float seed = fract(vLook1.x * 0.00137 + vLook0.x * 0.00071);
vec3 col = skinC;
float rough = 0.5;
float cloth = 0.0; // 1 = fabric (grain + folds)
float ao = 1.0;
if (reg == ${REGION.TORSO}) {
  bool low = b.y < hemY || (hasSkirt && b.y < 1.0);
  col = low ? botC : topC; cloth = 1.0;
  if (!low && (bits & ${FLAG.STRIPES}) != 0) col = mix(col, vec3(0.75), step(0.5, fract(b.y * 26.0)) * 0.85);
  // the deltoids are part of the torso mesh: bare under a sleeveless top (armhole curve), sleeve-coloured otherwise
  if (!low && sleeveT < 0.1) {
    float hole = smoothstep(0.138, 0.152, abs(b.x) - 0.06 * smoothstep(1.44, 1.3, b.y)) * smoothstep(1.29, 1.32, b.y);
    col = mix(col, skinC, hole); cloth *= 1.0 - hole;
  }
  if ((bits & ${FLAG.BELT}) != 0 && abs(b.y - hemY) < 0.016) { col = vec3(0.035, 0.03, 0.028); rough = 0.45; cloth = 0.0; }
  // shirt hem / waistband shadow line
  col *= 1.0 - 0.18 * smoothstep(0.012, 0.0, abs(b.y - hemY));
  // armpits & sides under the arms
  ao *= 1.0 - 0.22 * smoothstep(0.12, 0.17, abs(b.x)) * smoothstep(1.2, 1.36, b.y) * smoothstep(1.47, 1.40, b.y);
  ao *= 1.0 - 0.1 * smoothstep(0.92, 0.84, b.y);
  if (b.y > 1.47) col = mix(col, skinC, smoothstep(1.478, 1.49, b.y) * step(b.z, 0.0) * step(abs(b.x), 0.065));
} else if (reg == ${REGION.ARM}) {
  bool covered = vT < sleeveT;
  col = covered ? topC : skinC; cloth = covered ? 1.0 : 0.0;
  if (covered && (bits & ${FLAG.STRIPES}) != 0) col = mix(col, vec3(0.75), step(0.5, fract(b.y * 26.0)) * 0.85);
  col *= 1.0 - 0.15 * smoothstep(0.012, 0.0, vT - sleeveT) * step(0.0, vT - sleeveT);
  ao *= 1.0 - 0.18 * smoothstep(0.03, 0.0, abs(b.x) - 0.16) * smoothstep(1.0, 1.35, b.y);
} else if (reg == ${REGION.HAND}) {
  col = skinC * 0.97;
} else if (reg == ${REGION.LEG}) {
  bool covered = vT < legT;
  col = covered ? botC : skinC; cloth = covered ? 1.0 : 0.0;
  if (!covered && (bits & ${FLAG.SOCKS}) != 0 && b.y < 0.13) { col = vec3(0.75, 0.74, 0.72); cloth = 1.0; }
  if (b.y < 0.115 && (bits & ${FLAG.SANDALS}) == 0) col = shoeC;
  ao *= 1.0 - 0.12 * smoothstep(0.02, 0.0, abs(b.x) - 0.07) * smoothstep(0.6, 0.85, b.y);
  col *= 1.0 - 0.12 * smoothstep(0.012, 0.0, vT - legT) * step(0.0, vT - legT);
} else if (reg == ${REGION.SHOE}) {
  col = shoeC; rough = 0.62;
  bool sandal = (bits & ${FLAG.SANDALS}) != 0;
  if (sandal && b.y > 0.024) {
    float strap = step(0.75, fract(b.z * 18.0)) + step(b.z, -0.02) * step(0.85, fract(b.z * 9.0 + 0.3));
    col = mix(skinC, shoeC, clamp(strap, 0.0, 1.0));
    if (b.z < -0.16) col = skinC * 0.9;
  }
  if (b.y < 0.022) { col = (bits & ${FLAG.DARKSOLE}) != 0 ? vec3(0.035) : (sandal ? shoeC * 0.6 : vec3(0.62, 0.6, 0.56)); rough = 0.8; }
  else if (!sandal) {
    // laces / toe cap seams
    col *= 1.0 - 0.12 * step(b.z, -0.02) * step(0.06, b.y) * step(abs(abs(b.x) - 0.1), 0.02);
  }
  ao *= mix(0.75, 1.0, smoothstep(0.0, 0.03, b.y));
} else if (reg == ${REGION.HEAD}) {
  float ax = abs(b.x);
  float fem = pPar(1.0, 16.0) / 15.0;
  float h2 = fract(seed * 7.13 + 0.37);
  col = skinC * (0.955 + 0.07 * pNoise(b.xy * 150.0 + seed * 13.0) + 0.03 * pNoise(b.zy * 45.0));
  rough = 0.5;
  // scalp under the hair; shaved heads: short fringe round the sides and back, bare shiny top
  // same angular parameter as the hair shells' hairline (front = −sin θ about the head centre)
  float front = clamp((0.016 - b.z) / 0.085, 0.0, 1.0);
  float backv = clamp((b.z - 0.016) / 0.095, 0.0, 1.0);
  float line = 1.64 + 0.062 * pow(front, 1.5) - 0.035 * backv * backv;
  int hairBits = bits & ${HAIR_MASK};
  // soft, slightly irregular hairline (fine hairs thin out over ~1.5 cm instead of a painted cap edge)
  line += 0.003 * (pNoise(vec2(b.x * 260.0, b.z * 260.0)) - 0.5);
  float scalp = smoothstep(line - 0.011, line + 0.009, b.y) * (0.75 + 0.25 * pNoise(vec2(b.x * 1400.0, b.y * 500.0)));
  if (hairBits == 0) {
    float top = smoothstep(1.69, 1.705, b.y) * smoothstep(0.0, -0.03, b.z) + smoothstep(1.715, 1.73, b.y);
    float fringe = smoothstep(1.6, 1.61, b.y) * smoothstep(-0.03, 0.02, b.z) * (1.0 - clamp(top, 0.0, 1.0));
    col = mix(col, hairC * 0.75, fringe * (0.5 + 0.25 * pNoise(b.xz * 900.0)));
    rough = mix(rough, 0.4, clamp(top, 0.0, 1.0));
  } else col = mix(col, hairC * 0.7, scalp);
  // beard: stubble or full, jaw + chin + moustache
  if ((bits & ${FLAG.BEARD}) != 0) {
    float jaw = smoothstep(1.607, 1.597, b.y) * smoothstep(0.0, -0.03, b.z) * smoothstep(1.546, 1.553, b.y);
    float cheek = smoothstep(0.0, 0.012, ax - 0.03 + (1.6 - b.y) * 0.9);
    float stache = smoothstep(0.004, 0.0, abs(b.y - 1.5918) - 0.003) * smoothstep(0.03, 0.022, ax) * step(b.z, -0.045);
    float lipsZone = smoothstep(0.004, 0.0, abs(b.y - 1.5828) - 0.0065) * smoothstep(0.024, 0.016, ax);
    float m = max(jaw * max(cheek, step(b.y, 1.578)), stache) * (1.0 - lipsZone);
    m *= 0.75 + 0.25 * pNoise(b.xy * 700.0);
    col = mix(col, hairC * (0.55 + 0.3 * pNoise(vec2(b.x * 400.0, b.y * 1200.0))), m * (h2 > 0.55 ? 0.92 : 0.42));
  }
  if (vT > 0.5) {
    // ear: a little redder, shadowed hollow on the outer side
    col *= vec3(1.03, 0.95, 0.93);
    col *= mix(0.72, 1.0, smoothstep(0.074, 0.081, ax)); // where it meets the head
    col *= 1.0 - 0.38 * exp(-pow((b.y - 1.633) / 0.013, 2.0) - pow((b.z - 0.016) / 0.0075, 2.0)) * smoothstep(0.077, 0.083, ax);
  } else if (b.z < -0.035) {
    float fy = b.y;
    // skin tone: cheeks, nose tip, under the eyes
    col = mix(col, col * vec3(1.06, 0.84, 0.82), 0.45 * exp(-pow((ax - 0.046) / 0.017, 2.0) - pow((fy - 1.607) / 0.013, 2.0)));
    col = mix(col, col * vec3(1.05, 0.86, 0.84), 0.4 * exp(-pow(ax / 0.009, 2.0) - pow((fy - 1.603) / 0.008, 2.0)));
    col *= 1.0 - 0.12 * exp(-pow((ax - 0.031) / 0.014, 2.0) - pow((fy - 1.6245) / 0.005, 2.0));
    // painted occlusion so the face reads at 3–10 m: eye sockets under the brow ridge, sides of the nose bridge,
    // under the nose, the lower-lip crease and the temples; a soft highlight on the cheekbones
    col *= 1.0 - 0.3 * exp(-pow((ax - 0.03) / 0.017, 2.0) - pow((fy - 1.638) / 0.0085, 2.0));
    col *= 1.0 - 0.16 * exp(-pow((ax - 0.0125) / 0.0045, 2.0) - pow((fy - 1.618) / 0.014, 2.0));
    col *= 1.0 - 0.22 * exp(-pow(ax / 0.012, 2.0) - pow((fy - 1.5935) / 0.0028, 2.0));
    col *= 1.0 - 0.2 * exp(-pow(ax / 0.016, 2.0) - pow((fy - 1.5735) / 0.0035, 2.0));
    col *= 1.0 - 0.14 * smoothstep(0.05, 0.068, ax) * smoothstep(1.6, 1.625, fy);
    col *= 1.0 + 0.07 * exp(-pow((ax - 0.044) / 0.012, 2.0) - pow((fy - 1.616) / 0.008, 2.0));
    // eyes: almond, sclera, iris, pupil, lid shadow, lash line, crease
    float ex = (ax - 0.032) / 0.0125;
    float ey = fy - 1.6345;
    float up = 0.0058 * (1.0 - ex * ex) + 0.0004, lo = -0.0039 * (1.0 - ex * ex);
    float em = step(abs(ex), 1.0) * smoothstep(0.0, 0.0011, up - ey) * smoothstep(0.0, 0.0009, ey - lo);
    vec3 irisC = h2 < 0.55 ? vec3(0.09, 0.05, 0.03) : (h2 < 0.75 ? vec3(0.2, 0.14, 0.06) : (h2 < 0.9 ? vec3(0.16, 0.24, 0.33) : vec3(0.14, 0.2, 0.12)));
    float ir = length(vec2(ax - 0.0312, fy - 1.6343));
    vec3 eyeC = mix(skinC, vec3(0.8, 0.77, 0.74), 0.72) * 0.82;
    eyeC = mix(eyeC, irisC, smoothstep(0.0057, 0.0047, ir));
    eyeC = mix(eyeC, vec3(0.012), smoothstep(0.0022, 0.0016, ir));
    eyeC *= mix(0.5, 1.0, smoothstep(up, up - 0.0028, ey));
    col = mix(col, eyeC, em);
    float lash = exp(-pow((ey - up - 0.0003) / mix(0.0009, 0.0013, fem), 2.0)) * smoothstep(1.2, 0.9, abs(ex + 0.08));
    col = mix(col, vec3(0.025, 0.02, 0.018), lash * mix(0.65, 0.9, fem));
    col *= 1.0 - 0.18 * exp(-pow((ey - up - 0.0048) / 0.0017, 2.0)) * smoothstep(1.3, 0.8, abs(ex));
    // brows: arched band
    float bx = (ax - 0.0315) / 0.021;
    float by = fy - (1.6482 + 0.0034 * (1.0 - bx * bx) - 0.0012 * bx);
    float bth = mix(0.0027, 0.0017, fem);
    float brow = smoothstep(1.05, 0.7, abs(bx)) * smoothstep(bth, bth * 0.35, abs(by)) * (0.8 + 0.2 * pNoise(vec2(b.x * 900.0, b.y * 300.0)));
    col = mix(col, hairC * 0.42, brow * 0.92);
    // nose: nostrils, shadow under the tip
    col *= 1.0 - 0.6 * exp(-pow((ax - 0.0068) / 0.0032, 2.0) - pow((fy - 1.5958) / 0.0018, 2.0));
    col *= 1.0 - 0.16 * exp(-pow(ax / 0.017, 2.0) - pow((fy - 1.5925) / 0.0035, 2.0));
    // lips + mouth line
    float lx = clamp(1.0 - pow(ax / 0.0205, 2.0), 0.0, 1.0), lx2 = clamp(1.0 - pow(ax / 0.018, 2.0), 0.0, 1.0);
    float lip = max(exp(-pow((fy - 1.5868) / 0.0026, 2.0)) * lx, exp(-pow((fy - 1.5793) / 0.0033, 2.0)) * lx2);
    vec3 lipC = col * vec3(0.82, 0.52, 0.5);
    if (fem > 0.5 && h2 > 0.6) lipC = mix(lipC, vec3(0.42, 0.1, 0.12), 0.45);
    col = mix(col, lipC, clamp(lip * 1.3, 0.0, 1.0) * 0.85);
    col *= 1.0 - 0.55 * exp(-pow((fy - 1.5831) / 0.0009, 2.0)) * smoothstep(1.0, 0.75, ax / 0.021);
    // forehead and nose a touch shinier
    rough = 0.47 - 0.08 * exp(-pow(ax / 0.012, 2.0)) * smoothstep(1.59, 1.6, fy) - 0.05 * smoothstep(1.655, 1.67, fy);
  }
  ao *= mix(0.72, 1.0, smoothstep(1.552, 1.575, b.y));
} else if (reg == ${REGION.SKIN}) {
  col = skinC; ao *= mix(0.7, 1.0, smoothstep(1.5, 1.56, b.y));
} else if (reg == ${REGION.HAIR} || reg == ${REGION.FUZZ}) {
  // strands run down from the crown; clumps, fine strands, darker roots, sun-lighter ends, sheen band
  vec3 hp = vec3(b.x, b.y - 1.66, b.z - 0.02);
  float az = atan(hp.x, hp.z);
  bool crop = ((bits >> ${GROUP.HAIR_CROP - 1}) & 1) == 1;
  bool curly = (bits & ${(1 << (GROUP.HAIR_CURLY - 1)) | (1 << (GROUP.HAIR_AFRO - 1))}) != 0;
  float sc = curly ? 3.0 : 1.0;
  float clumpN = pNoise(vec2(az * 26.0 * sc, b.y * (curly ? 90.0 : 12.0) + seed * 7.0));
  float sF = pNoise(vec2(az * 150.0 + clumpN * 4.0, b.y * (curly ? 160.0 : 7.0)));
  float sF2 = pNoise(vec2(az * 420.0 + clumpN * 2.0, b.y * 15.0 + 5.0));
  float strand = 0.55 * sF + 0.45 * sF2;
  float lumH = dot(hairC, vec3(0.3, 0.6, 0.1));
  float con = mix(1.0, 0.55, smoothstep(0.08, 0.35, lumH)); // light / grey hair: softer strand contrast
  col = hairC * (0.74 + con * (0.26 * (clumpN - 0.5) * 2.0 * 0.5 + 0.14 * (sF - 0.5) * 2.0 + 0.1 * (sF2 - 0.5) * 2.0));
  col *= mix(0.8, 1.06, vT) * mix(0.72, 1.0, smoothstep(1.4, 1.6, b.y));
  // parting line (scalp shows through)
  float px = vMirror > 0.5 ? -b.x : b.x;
  float partX = (bits & ${1 << (GROUP.HAIR_BOB - 1)}) != 0 ? -0.028 : ((bits & ${1 << (GROUP.HAIR_LONG - 1)}) != 0 ? 0.022 : ((bits & ${1 << (GROUP.HAIR_WAVY - 1)}) != 0 ? -0.02 : ((bits & ${(1 << (GROUP.HAIR_SHORT - 1)) | (1 << (GROUP.HAIR_QUIFF - 1))}) != 0 ? 0.034 : 0.0)));
  bool parted = (bits & ${(1 << (GROUP.HAIR_BOB - 1)) | (1 << (GROUP.HAIR_LONG - 1)) | (1 << (GROUP.HAIR_WAVY - 1)) | (1 << (GROUP.HAIR_SHORT - 1)) | (1 << (GROUP.HAIR_QUIFF - 1)) | (1 << (GROUP.HAIR_BUN - 1)) | (1 << (GROUP.HAIR_PONY - 1))}) != 0;
  if (parted && reg == ${REGION.HAIR} && vT > 0.45 && b.z < 0.01) {
    float pl = smoothstep(0.0024, 0.0006, abs(px - partX)) * smoothstep(0.01, -0.02, b.z);
    col = mix(col, mix(skinC, hairC, 0.35) * 0.85, pl * 0.8);
  }
  if (crop) {
    col = mix(mix(skinC, hairC * 0.7, 0.55), hairC * 0.8, (0.78 + 0.18 * pNoise(b.xy * 1500.0 + b.z * 900.0)) * smoothstep(0.0, 0.25, vT)); // fades into the shaded scalp at the hairline (no pale ring)
  }
  // sheen: a broken highlight band across the upper head, along the strands
  vec3 nv = normalize(vNormal); if (!pFront) nv = -nv;
  float band = smoothstep(0.1, 0.4, nv.y) * smoothstep(0.85, 0.5, nv.y) * smoothstep(-0.2, 0.3, nv.z);
  float lum = dot(hairC, vec3(0.3, 0.6, 0.1));
  col += (hairC * 0.6 + vec3(0.02 + 0.06 * lum)) * band * (0.25 + 0.75 * sF) * (crop ? 0.25 : (curly ? 0.4 : 0.65));
  rough = curly ? 0.6 : 0.42;
  // ragged ends and the outer strand shell: alpha-tested strands break the silhouette
  if (reg == ${REGION.FUZZ}) { if (strand < 0.62 - 0.1 * vT) discard; col *= 0.92; }
  else if (vT < 0.14 && !crop && reg == ${REGION.HAIR} && strand < (0.14 - vT) / 0.14 * 0.55) discard;
  if (!pFront) col *= 0.6; // inside of the hair volume
} else if (reg == ${REGION.SKIRT}) {
  col = botC; cloth = 1.0;
  ao *= mix(0.75, 1.0, smoothstep(0.0, 0.15, vT));
} else if (reg == ${REGION.CAP}) {
  col = accC; cloth = 1.0;
} else if (reg == ${REGION.BAG}) {
  col = accC; rough = 0.55; cloth = 0.5;
} else if (reg == ${REGION.PHONE}) {
  col = vec3(0.025, 0.026, 0.03); rough = 0.22;
} else if (reg == ${REGION.STRAP}) {
  col = accC * 0.7; rough = 0.6;
} else if (reg == ${REGION.SHOPBAG}) {
  col = accC; rough = 0.75;
  float lum = dot(accC, vec3(0.3, 0.6, 0.1));
  if (accC.r > 2.5 * accC.b && accC.g < 0.4 * accC.r + 0.1) col = mix(vec3(0.8, 0.78, 0.74), accC, step(b.y, 0.66) * step(0.52, b.y)); // white bag, orange band
}
if (cloth > 0.0) {
  rough = mix(rough, 0.88, cloth);
  // prints: soft blotches in a lighter / darker tone
  if ((bits & ${FLAG.PRINT}) != 0 && reg != ${REGION.LEG}) {
    // small scattered flowers / dots
    vec2 pq = vec2((b.x + b.z) * 55.0, b.y * 55.0 + seed * 9.0);
    vec2 cell = floor(pq);
    vec2 fp = fract(pq) - 0.5 + (vec2(pHash(cell), pHash(cell + 3.1)) - 0.5) * 0.45;
    float dt = smoothstep(0.3, 0.2, length(fp)) * step(0.25, pHash(cell + 7.7));
    col = mix(col, mix(vec3(0.86, 0.83, 0.76), col * 0.35, step(0.5, seed)), dt * 0.85);
  }
  float grain = pNoise(vec2(b.x * 900.0 + b.z * 700.0, b.y * 900.0));
  float folds = pNoise(vec2(b.x * 30.0 + b.z * 25.0, b.y * 9.0 + seed * 17.0));
  col *= (0.9 + 0.12 * folds) * (0.97 + 0.05 * grain);
}
col *= ao;
diffuseColor.rgb = col;
`;

export function createPeopleMaterial(THREE, boneTex) {
  const uniforms = { uBones: { value: boneTex } };
  const patchVertex = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = VERT_HEAD + sh.vertexShader
      .replace('#include <begin_vertex>', BEGIN_VERTEX)
      .replace('#include <beginnormal_vertex>', BEGIN_NORMAL);
  };
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, metalness: 0, side: THREE.DoubleSide });
  mat.name = 'people';
  mat.onBeforeCompile = (sh) => {
    patchVertex(sh);
    sh.fragmentShader = FRAG_HEAD + sh.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + FRAG_COLOR + '\n')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough;')
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing', 'pFront'));
  };
  mat.customProgramCacheKey = () => 'people-v6';
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  depth.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = VERT_HEAD + sh.vertexShader.replace('#include <begin_vertex>', SKIN_PRE + BEGIN_VERTEX);
  };
  depth.customProgramCacheKey = () => 'people-depth-v6';
  return { material: mat, depthMaterial: depth, uniforms };
}
