// One PBR material for every person (all LODs): MeshStandardMaterial + onBeforeCompile. Owner: people agent.
//   vertex   morphs (feminine / heavy / child), variant groups (hair styles, skirt, bags), skirt length, and
//            skinning from the baked bone-matrix texture: two clips per instance (cross-fade), linear
//            interpolation between frames, two bones per vertex.
//   fragment clothes by region and cut (sleeve / trouser / hem), face (eyes, brows, lips), scalp, shoe soles,
//            sandals, stripes and prints, cloth folds and grain, cavity darkening, roughness per material.
// Per instance: instanceMatrix (position, heading, scale), iAnimA / iAnimB (row0, frames, phase, weightB),
// iLook0 (top, bottom, shoe, accent: packed sRGB), iLook1 (skin, hair, style bits, params) — see looks.js.
import { REGION, GROUP } from './body.js';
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
  if (iAnimB.w > 0.002) m = m * (1.0 - iAnimB.w) + pBoneClip(b, iAnimB) * iAnimB.w;
  return m;
}
float pParam(float div, float mod_) { return mod(floor(iLook1.w / div + 0.0001), mod_); }
`;

const BEGIN_VERTEX = /* glsl */`
float pFem = pParam(1.0, 16.0) / 15.0;
float pWide = -0.4 + pParam(16.0, 16.0) / 15.0 * 1.6;
float pChild = pParam(256.0, 16.0) / 15.0;
vec3 transformed = position + aMorphF * pFem + aMorphW * pWide + aMorphC * pChild;
float aRegion = aPart.x, aT = aPart.y, aMask = aPart.z;
int pReg = int(aRegion + 0.5);
if (pReg == ${REGION.SKIRT}) {
  float len = SKIRT_LEN[int(pParam(2097152.0, 4.0))];
  transformed.y = 1.03 - (1.03 - transformed.y) * len;
  transformed.xz *= 1.0 + (len - 1.0) * aT * 0.35;
}
int pMask = int(aMask + 0.5);
int pBits = int(iLook1.z + 0.5);
bool pHidden = pMask > 0 && ((pBits >> (pMask - 1)) & 1) == 0;
vBind = position;
vRegion = aRegion;
vT = aT;
vLook0 = iLook0;
vLook1 = iLook1;
mat4 pSkin = pBone(int(aSkin.x + 0.5)) * aSkin.z + pBone(int(aSkin.y + 0.5)) * (1.0 - aSkin.z);
transformed = (pSkin * vec4(transformed, 1.0)).xyz;
if (pHidden) transformed = vec3(0.0, -50.0, 0.0);
`;

const BEGIN_NORMAL = /* glsl */`
vec3 objectNormal = normal;
{
  mat4 pSkinN = pBone(int(aSkin.x + 0.5)) * aSkin.z + pBone(int(aSkin.y + 0.5)) * (1.0 - aSkin.z);
  objectNormal = normalize(mat3(pSkinN) * normal);
}
#ifdef USE_TANGENT
vec3 objectTangent = vec3(tangent.xyz);
#endif
`;

const FRAG_HEAD = /* glsl */`
varying vec3 vBind;
varying float vRegion;
varying float vT;
varying vec4 vLook0;
varying vec4 vLook1;
const float SLEEVE_T[5] = float[5](${arr(SLEEVES)});
const float BAYER4[16] = float[16](0.03, 0.53, 0.16, 0.66, 0.78, 0.28, 0.91, 0.41, 0.22, 0.72, 0.09, 0.59, 0.97, 0.47, 0.84, 0.34);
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
{ // screen-door fade when the camera gets inside / right against someone
  float camD = length(vViewPosition);
  if (camD < 1.8) {
    ivec2 q = ivec2(mod(gl_FragCoord.xy, 4.0));
    float bayer = BAYER4[q.y * 4 + q.x];
    if ((camD - 0.6) / 1.2 < bayer) discard;
  }
}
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
  if ((bits & ${FLAG.BELT}) != 0 && abs(b.y - hemY) < 0.016) { col = vec3(0.035, 0.03, 0.028); rough = 0.45; cloth = 0.0; }
  // shirt hem / waistband shadow line
  col *= 1.0 - 0.18 * smoothstep(0.012, 0.0, abs(b.y - hemY));
  // armpits & sides under the arms
  ao *= 1.0 - 0.22 * smoothstep(0.12, 0.17, abs(b.x)) * smoothstep(1.2, 1.36, b.y) * smoothstep(1.47, 1.40, b.y);
  ao *= 1.0 - 0.25 * smoothstep(0.92, 0.84, b.y);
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
  ao *= 1.0 - 0.25 * smoothstep(0.02, 0.0, abs(b.x) - 0.07) * smoothstep(0.6, 0.85, b.y);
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
  col = skinC;
  // scalp: hair colour under every style; stubble shade for shaved heads
  float front = max(0.0, -b.z / 0.1);
  float backv = max(0.0, b.z / 0.12);
  float line = 1.64 + 0.048 * pow(min(front, 1.0), 1.5) - 0.035 * backv * backv;
  int hairBits = bits & ${(1 << GROUP.HAIR_SHORT - 1) | (1 << GROUP.HAIR_BOB - 1) | (1 << GROUP.HAIR_LONG - 1) | (1 << GROUP.HAIR_BUN - 1) | (1 << GROUP.HAIR_CURLY - 1) | (1 << GROUP.HAIR_PONY - 1)};
  float scalp = smoothstep(line - 0.004, line + 0.006, b.y);
  col = mix(col, hairC * (hairBits == 0 ? 1.4 : 0.8), scalp * (hairBits == 0 ? 0.55 : 1.0));
  // face (unscaled bind coordinates; face is at −z)
  if (b.z < -0.05) {
    float ax = abs(b.x);
    vec2 e = vec2((ax - 0.031) / 0.0135, (b.y - 1.633) / 0.0065);
    float eye = smoothstep(1.0, 0.6, length(e));
    col = mix(col, vec3(0.03, 0.025, 0.022), eye * 0.85);
    vec2 w = vec2((ax - 0.031) / 0.006, (b.y - 1.633) / 0.005);
    col = mix(col, vec3(0.55), smoothstep(1.0, 0.5, length(vec2(abs(e.x) - 0.55, e.y) * vec2(2.2, 1.0))) * eye * 0.0);
    float brow = smoothstep(1.0, 0.5, length(vec2((ax - 0.032) / 0.019, (b.y - 1.6505) / 0.0038)));
    col = mix(col, hairC * 0.7, brow * 0.75);
    float lips = smoothstep(1.0, 0.4, length(vec2(ax / 0.021, (b.y - 1.584) / 0.0055)));
    col = mix(col, col * vec3(0.78, 0.55, 0.52), lips * 0.85);
    // under the nose, around the eyes
    col *= 1.0 - 0.18 * smoothstep(1.0, 0.0, length(vec2((ax - 0.03) / 0.03, (b.y - 1.626) / 0.014)));
    rough = 0.45;
  }
  ao *= mix(0.72, 1.0, smoothstep(1.552, 1.575, b.y));
} else if (reg == ${REGION.SKIN}) {
  col = skinC; ao *= mix(0.7, 1.0, smoothstep(1.5, 1.56, b.y));
} else if (reg == ${REGION.HAIR}) {
  float strand = pNoise(vec2(atan(b.x, b.z) * 60.0, b.y * 6.0 + seed * 9.0));
  float strand2 = pNoise(vec2(atan(b.x, b.z) * 150.0, b.y * 3.0));
  col = hairC * (0.72 + 0.35 * strand + 0.15 * strand2);
  col *= mix(0.6, 1.0, smoothstep(1.4, 1.62, b.y));
  if (!gl_FrontFacing) col *= 0.4; // inside of the hair volume
  rough = 0.5;
} else if (reg == ${REGION.SKIRT}) {
  col = botC; cloth = 1.0;
  ao *= mix(0.75, 1.0, smoothstep(0.0, 0.15, vT));
} else if (reg == ${REGION.CAP}) {
  col = accC; cloth = 1.0;
} else if (reg == ${REGION.BAG}) {
  col = accC; rough = 0.55; cloth = 0.5;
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
    float pr = pNoise(b.xy * 55.0 + seed * 31.0) * pNoise(b.zy * 40.0 + 3.0);
    col = mix(col, mix(vec3(0.85, 0.82, 0.74), col * 0.3, step(0.5, seed)), smoothstep(0.25, 0.4, pr) * 0.8);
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
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough;');
  };
  mat.customProgramCacheKey = () => 'people-v1';
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  depth.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = VERT_HEAD + sh.vertexShader.replace('#include <begin_vertex>', BEGIN_VERTEX);
  };
  depth.customProgramCacheKey = () => 'people-depth-v1';
  return { material: mat, depthMaterial: depth, uniforms };
}
