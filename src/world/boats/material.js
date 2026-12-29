// One PBR material for every boat (moored kit LODs, lake boats, steamer): MeshStandardMaterial +
// onBeforeCompile. Owner: boats agent.
//   per vertex   aPart (PART id → albedo / roughness / metalness / procedural detail), aMask (required
//                BITS), aAux (swing / flag / rail height), aMorph(+N) (motorboat hull morph)
//   per instance iHull, iCover (linear colours), iInfo (morph 0/1, phase, bob amplitude, sail swing rad),
//                iVar (rig height, finish, bow-line gap, parts shown)
// Vertex: hides parts the instance lacks (degenerate triangles), swings sails/boom about the mast,
// flutters flags, and bobs/pitches/rolls the boat on the same swell the water layer renders
// (its heightAt() formula, time synced from water.time).
// Fragment: gelcoat with waterline grime, non-skid deck, teak planks with caulking, canvas weave and
// folds, sail panel seams, steamer saloon windows, gilded paddle-box rays, Swiss / Vaud flags,
// see-through railings (discard; same in the shadow depth pass).
import { PART } from './builder.js';

export const PART_TABLE = {
  // part: [sRGB, roughness, metalness]
  [PART.HULL]: ['#e9e8e2', 0.26, 0], [PART.STRIPE]: ['#1d2f52', 0.3, 0], [PART.BOOT]: ['#1a1c22', 0.35, 0],
  [PART.ANTIFOUL]: ['#3b2a26', 0.85, 0], [PART.DECK]: ['#d3d0c6', 0.78, 0], [PART.TEAK]: ['#a38f74', 0.74, 0],
  [PART.SUPER]: ['#e3e1d9', 0.3, 0], [PART.GLASS]: ['#141c22', 0.05, 0], [PART.ALU]: ['#b5b8bb', 0.32, 0.9],
  [PART.STEEL]: ['#cfd0d2', 0.2, 1], [PART.COVER]: ['#1d2f52', 0.86, 0], [PART.SAIL]: ['#eceae2', 0.62, 0],
  [PART.ROPE]: ['#dbd5c4', 0.9, 0], [PART.FENDER]: ['#e2e3df', 0.45, 0], [PART.BLACK]: ['#1e1f21', 0.5, 0],
  [PART.VARNISH]: ['#6a3f22', 0.3, 0], [PART.SWHITE]: ['#e6e4dd', 0.42, 0], [PART.WINDOWS]: ['#e6e4dd', 0.42, 0],
  [PART.PADDLE]: ['#e6e4dd', 0.42, 0], [PART.FUNNEL]: ['#cdb07a', 0.55, 0], [PART.FUNNEL_TOP]: ['#1b1b1b', 0.6, 0],
  [PART.GOLD]: ['#b8923f', 0.35, 1], [PART.FLAG_CH]: ['#c8102e', 0.86, 0], [PART.FLAG_VD]: ['#10853e', 0.86, 0],
  [PART.RAIL]: ['#e6e4dd', 0.42, 0], [PART.RED]: ['#b0302a', 0.6, 0], [PART.PILE]: ['#6f6b62', 0.85, 0],
  [PART.SDECK]: ['#9c8768', 0.78, 0], [PART.CONCRETE]: ['#a7a39a', 0.88, 0], [PART.PONTOON_SIDE]: ['#7d7a73', 0.8, 0],
  [PART.SIGN]: ['#1c3561', 0.4, 0], [PART.ROCK]: ['#a39d90', 0.9, 0], [PART.GREEN]: ['#1f6b38', 0.45, 0],
};
export const NPARTS = Math.max(...Object.keys(PART_TABLE).map(Number)) + 1;

const VERT_HEAD = /* glsl */`
attribute vec3 aPMA;    // part id, required BITS, aux
#define aPart aPMA.x
#define aMask aPMA.y
#define aAux aPMA.z
attribute vec3 aMorph;
attribute vec3 aMorphN;
attribute vec3 iHull;
attribute vec3 iCover;
attribute vec4 iInfo;
attribute vec4 iVar;   // mast height factor, finish bits, bow-line gap (m), shown BITS
#define iBits iVar.w
uniform float uTime;
uniform vec2 uPivots; // mast z, tack z (kit frame)
varying float vPart;
varying float vAux;
varying vec3 vLocal;
varying vec3 vLocalN;
varying vec3 vHull;
varying vec3 vCover;
varying vec2 vFlagUV;
varying float vFlagAO;
varying float vSeed;
varying float vFinish;
mat3 bobR = mat3(1.0);
float bobH = 0.0;
void boatBob(vec3 o) {
  float t = uTime, amp = iInfo.z, ph = iInfo.y;
  // the water layer's swell (heightAt) and its slope
  float a1 = 0.27 * (0.8 * o.x - 0.6 * o.z) - 1.62 * t;
  float a2 = 0.61 * (0.3 * o.x + 0.95 * o.z) - 2.45 * t + 1.3;
  float a3 = 1.05 * (0.95 * o.x - 0.3 * o.z) - 3.2 * t + 4.1;
  float h = 0.05 * sin(a1) + 0.03 * sin(a2) + 0.015 * sin(a3);
  float dx = 0.05 * 0.27 * 0.8 * cos(a1) + 0.03 * 0.61 * 0.3 * cos(a2) + 0.015 * 1.05 * 0.95 * cos(a3);
  float dz = -0.05 * 0.27 * 0.6 * cos(a1) + 0.03 * 0.61 * 0.95 * cos(a2) - 0.015 * 1.05 * 0.3 * cos(a3);
  // own rocking (wakes, wind on the rig), phase per boat
  float roll = amp * (1.6 * -dx + 0.016 * sin(t * 1.13 + ph) + 0.008 * sin(t * 2.3 + ph * 2.1));
  float pitch = amp * (1.2 * dz + 0.007 * sin(t * 0.87 + ph * 1.7));
  bobH = amp * (h + 0.02 * sin(t * 0.95 + ph * 3.1));
  float cr = cos(roll), sr = sin(roll), cp = cos(pitch), sp = sin(pitch);
  mat3 rz = mat3(cr, sr, 0.0, -sr, cr, 0.0, 0.0, 0.0, 1.0);
  mat3 rx = mat3(1.0, 0.0, 0.0, 0.0, cp, sp, 0.0, -sp, cp);
  bobR = rz * rx;
}
bool boatShown() {
  int ib = int(iBits + 0.5), vm = int(aMask + 0.5);
  return (ib & vm) == vm;
}
vec2 boatSwing(vec2 xz) {
  if (aAux > 0.5 && aAux < 2.5) {
    float a = iInfo.w * (aAux > 1.5 ? 0.8 : 1.0);
    vec2 piv = vec2(0.0, aAux > 1.5 ? uPivots.y : uPivots.x);
    vec2 q = xz - piv;
    float c = cos(a), s = sin(a);
    return piv + vec2(c * q.x + s * q.y, -s * q.x + c * q.y);
  }
  return xz;
}
vec3 boatFlagOff(float u, float v, float W, float seed) {
  float uc = clamp(u, 0.0, 1.0), vc = 1.0 - clamp(v, 0.0, 1.0); // vc = 0 at top, 1 at bottom
  float gust = clamp(0.66 + 0.22 * sin(uTime * 0.55 + seed * 1.7) + 0.14 * sin(uTime * 1.31 + seed * 3.9), 0.30, 1.15);
  float env = pow(max(uc, 1e-6), 1.15);
  float whip = uc * uc * uc;
  float spd = (4.8 + 2.6 * gust) / sqrt(max(W * 0.55, 0.65));
  // Rich ~1.75-wavelength diagonal billowing folds + secondary cross-ripple + fly-edge snap
  float ph1 = uc * 10.6 - vc * 3.1 - uTime * spd + seed * 6.2831;
  float ph2 = uc * 18.2 + vc * 3.8 - uTime * spd * 1.63 + seed * 11.7;
  float ph3 = uc * 28.5 - vc * 5.2 - uTime * spd * 2.31 + seed * 19.3;
  float amp = W * (0.145 + 0.075 * gust);
  float wave = sin(ph1) + 0.44 * sin(ph2) + 0.22 * whip * sin(ph3);
  float dx = amp * env * wave;
  float yaw = 0.14 * sin(uTime * 0.48 + seed * 5.3) + 0.07 * sin(uTime * 1.17 + seed * 9.1);
  dx += W * uc * sin(yaw);
  // Natural gravity drape + curved trailing-edge vertical S-ripple
  float sag = 0.36 - 0.21 * gust;
  float dy = -sag * W * (0.38 * uc + 0.62 * uc * uc) * (0.82 + 0.36 * vc)
           + amp * 0.26 * env * (cos(ph1 * 0.92 + 0.6) + 0.35 * sin(ph2 + 1.1));
  // Inextensible arc-length contraction + dynamic fly-edge trailing curl
  float slopeE = amp / max(W, 0.5);
  float curlZ = -0.055 * W * uc * uc * (0.5 + 0.5 * cos(ph1 * 2.0 + vc * 2.2));
  float dz = -W * uc * min(0.32, 0.48 * sag * sag * uc + 3.2 * slopeE * slopeE * env) + curlZ;
  return vec3(dx, dy, dz);
}
`;

const BEGIN_VERTEX = /* glsl */`
vec3 transformed = position + aMorph * iInfo.x;
{
  int vm = int(aMask + 0.5);
  // rig height varies per boat (mast, rigging, covers, sails above the cabin top)
  if ((vm & 14) != 0 && transformed.y > 1.7) transformed.y = 1.7 + (transformed.y - 1.7) * iVar.x;
  // bow lines reach the pontoon / quay face, whatever the boat's length
  if (aAux > 2.5 && aAux < 3.5) {
    float sz = length(instanceMatrix[2].xyz), sy = length(instanceMatrix[1].xyz);
    transformed.z = -4.95 - max(iVar.z, 0.3) / max(sz, 0.1);
    transformed.y = 0.5 / max(sy, 0.1);
  }
}
transformed.xz = boatSwing(transformed.xz);
if (aAux >= 10.0) {
  float fW = max(aMorph.z, 1.0);
  transformed += boatFlagOff(aMorph.x, aMorph.y, fW, iInfo.y + aPart * 0.37);
}
vLocal = transformed;
vPart = aPart;
vAux = aAux;
vHull = iHull;
vCover = iCover;
vSeed = iInfo.y;
vFlagUV = aMorph.xy;
vFinish = iVar.y;
if (!boatShown()) transformed = vec3(0.0);
`;

const PROJECT_VERTEX = /* glsl */`
boatBob(instanceMatrix[3].xyz);
vec4 mvPosition = instanceMatrix * vec4(transformed, 1.0);
vec3 bO = instanceMatrix[3].xyz;
mvPosition.xyz = bO + bobR * (mvPosition.xyz - bO) + vec3(0.0, bobH, 0.0);
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;
`;

// Steamer saloon / wheelhouse panes: a sky-and-lake reflection (Fresnel, floored so the glass never reads
// as a flat black void) over a dim, warm, lamp-lit saloon that varies window to window.
const GLASS_EMISSIVE = /* glsl */`
if (bGlass > 0.5) {
  vec3 gV = normalize(vViewPosition);
  float gCos = clamp(abs(dot(normal, gV)), 0.0, 1.0);
  vec3 gR = inverseTransformDirection(reflect(-gV, normal), viewMatrix);
  vec3 gSky = mix(vec3(0.34, 0.42, 0.52), vec3(0.12, 0.22, 0.42), smoothstep(0.0, 0.7, gR.y));
  vec3 gRefl = gR.y > -0.03 ? gSky : mix(vec3(0.03, 0.05, 0.07), vec3(0.16, 0.18, 0.18), smoothstep(-0.35, -0.03, gR.y));
  float gF = 0.04 + 0.96 * pow(1.0 - gCos, 5.0);
  float lamp = smoothstep(0.55, 0.95, bWinY) * (0.6 + 0.4 * bWinVar);   // ceiling lamps / bright far-side panes
  float seat = 1.0 - smoothstep(0.0, 0.35, bWinY);                      // seat backs and tables below the sill
  vec3 gIn = vec3(0.10, 0.065, 0.035) * (0.45 + 0.9 * bWinVar) * (1.0 + 1.6 * lamp) * (1.0 - 0.6 * seat);
  totalEmissiveRadiance += gIn * (1.0 - gF) + gRefl * max(gF, 0.14);
}
`;

const FRAG_HEAD = /* glsl */`
uniform vec4 uPartCol[${NPARTS}];
uniform float uPartMet[${NPARTS}];
uniform vec3 uPaddle; // steamer paddle hub: z, y, radius
uniform float uTime;
varying float vPart;
varying float vAux;
varying vec3 vLocal;
varying vec3 vLocalN;
varying vec3 vHull;
varying vec3 vCover;
varying vec2 vFlagUV;
varying float vFlagAO;
varying float vSeed;
varying float vFinish;
float bHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float bNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(bHash(i), bHash(i + vec2(1, 0)), f.x), mix(bHash(i + vec2(0, 1)), bHash(i + vec2(1, 1)), f.x), f.y);
}
float bAlong() { return abs(vLocalN.x) > abs(vLocalN.z) ? vLocal.z : vLocal.x; }
bool boatHole() {
  int part = int(vPart + 0.5);
  if (part != ${PART.RAIL}) return false;
  float h = vAux;
  if (h > 0.93 || h < 0.05 || abs(h - 0.5) < 0.025) return false;
  return fract(bAlong() / 0.17) > 0.2;
}
vec3 boatPerturb(vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float fd) {
  vec3 sx = normalize(dFdx(surf_pos)), sy = normalize(dFdy(surf_pos));
  vec3 r1 = cross(sy, surf_norm), r2 = cross(surf_norm, sx);
  float det = dot(sx, r1) * fd;
  vec3 grad = sign(det) * (dHdxy.x * r1 + dHdxy.y * r2);
  return normalize(abs(det) * surf_norm - grad);
}
`;

const FRAG_COLOR = /* glsl */`
if (boatHole()) discard;
float bGlass = 0.0, bWinY = 0.0, bWinVar = 0.0; // steamer window panes (see GLASS_EMISSIVE)
int bPart = int(vPart + 0.5);
vec4 bpc = uPartCol[bPart];
vec3 bCol = bpc.rgb;
float bRough = bpc.a;
float bMet = uPartMet[bPart];
float bH = 0.0;          // bump height (m-ish units, scaled per pattern)
vec3 lp = vLocal;
float n1 = bNoise(lp.xz * 1.7 + vSeed * 13.0);
float n2 = bNoise(lp.zy * vec2(0.9, 6.0) + vSeed * 7.0);
int bFin = int(vFinish + 0.5);
if (bPart == ${PART.DECK} && (bFin & 2) != 0) bPart = ${PART.TEAK}, bCol = uPartCol[${PART.TEAK}].rgb, bRough = uPartCol[${PART.TEAK}].a;
if (bPart == ${PART.HULL} && (bFin & 1) != 0) {
  // varnished carvel planking
  float py = lp.y / 0.17;
  float seam = smoothstep(0.08, 0.0, abs(fract(py) - 0.5) - 0.42);
  float plank = bHash(vec2(floor(py), floor(lp.z / 2.7 + bHash(vec2(floor(py), 4.0)) * 3.0)));
  bCol = vHull * (0.82 + 0.3 * plank) * (0.93 + 0.1 * bNoise(vec2(lp.z * 9.0, py * 2.0)));
  bCol = mix(bCol, bCol * 0.45, seam);
  bH = -0.0015 * seam;
  bRough = 0.22;
} else if (bPart == ${PART.HULL}) {
  bCol = vHull;
  // waterline grime, faint vertical run streaks, sun-faded gelcoat
  float wl = smoothstep(0.0, 0.32, lp.y);
  bCol *= mix(0.78, 1.0, wl) * (0.97 + 0.03 * n1);
  bCol *= 1.0 - 0.06 * smoothstep(0.55, 0.9, n2) * (1.0 - wl * 0.5);
  bRough = mix(0.42, 0.24, wl);
} else if (bPart == ${PART.STRIPE}) {
  float lh = dot(vHull, vec3(0.2126, 0.7152, 0.0722));
  float lc = dot(vCover, vec3(0.2126, 0.7152, 0.0722));
  bCol = lh < 0.2 ? vec3(0.78, 0.76, 0.7) : (lc < 0.06 ? vCover : bpc.rgb);
} else if (bPart == ${PART.COVER}) {
  bCol = vCover * (0.92 + 0.12 * n1);
  float folds = sin(lp.z * 7.0 + 2.0 * sin(lp.y * 5.0 + vSeed)) * 0.5 + 0.5;
  bH = 0.006 * folds;
  bCol *= 0.9 + 0.1 * folds;
} else if (bPart == ${PART.DECK}) {
  vec2 g = fract(lp.xz * 9.0) - 0.5;
  float fw = fwidth(lp.x * 9.0) + fwidth(lp.z * 9.0);
  bH = 0.0004 * (1.0 - smoothstep(0.15, 0.3, length(g))) * (1.0 - smoothstep(0.08, 0.25, fw));
  bCol *= 0.94 + 0.08 * n1;
} else if (bPart == ${PART.TEAK} || bPart == ${PART.SDECK}) {
  float pw = bPart == ${PART.SDECK} ? 0.11 : 0.07;
  float px = lp.x / pw;
  float seam = smoothstep(0.06, 0.0, abs(fract(px) - 0.5) - 0.44) * (1.0 - smoothstep(0.15, 0.5, fwidth(px)));
  float plank = bHash(vec2(floor(px), floor(lp.z / 3.1 + bHash(vec2(floor(px), 1.0)))));
  bCol *= (0.85 + 0.25 * plank) * (0.92 + 0.12 * bNoise(vec2(px * 3.0, lp.z * 14.0)));
  bCol = mix(bCol, vec3(0.03, 0.028, 0.025), seam * 0.85);
  bH = -0.002 * seam;
  bRough = mix(bRough, 0.9, seam);
} else if (bPart == ${PART.SAIL}) {
  float seam = smoothstep(0.02, 0.0, abs(fract(lp.y / 0.95) - 0.5) - 0.48);
  bCol *= 1.0 - 0.07 * seam;
} else if (bPart == ${PART.WINDOWS}) {
  // saloon windows (main deck) and wheelhouse windows
  float y = lp.y;
  float along = bAlong();
  bool band1 = y > 2.0 && y < 3.5;
  bool band3 = y > 7.75 && y < 8.8; // the wheelhouse
  bool band2 = band3 || (y > 5.1 && y < 6.3);
  float per = band3 ? 0.62 : band2 ? 0.95 : 1.48;
  float u = fract(along / per + 0.5) - 0.5;
  float wHalf = band3 ? 0.42 : band2 ? 0.33 : 0.38;
  bool win = (band1 || band2) && abs(u) < wHalf;
  if (band1 && win) { // rounded tops
    float yt = 3.5 - 0.18 * (1.0 - sqrt(max(0.0, 1.0 - (u / wHalf) * (u / wHalf))));
    win = y < yt;
  }
  if (win) {
    bCol = mix(vec3(0.012, 0.016, 0.02), vec3(0.05, 0.035, 0.02), bNoise(vec2(along * 0.7, y)) * 0.6);
    bRough = 0.05;
    bGlass = 1.0;
    bWinY = band3 ? (y - 7.75) / 1.05 : band2 ? (y - 5.1) / 1.2 : (y - 2.0) / 1.5;
    bWinVar = bHash(vec2(floor(along / per + 0.5), band2 ? 3.0 : 1.0));
  } else {
    bH = 0.003 * smoothstep(0.42, 0.46, abs(u)) * (band1 ? 1.0 : 0.0);
  }
} else if (bPart == ${PART.PADDLE}) {
  vec2 q = vec2(lp.z - uPaddle.x, lp.y - uPaddle.y);
  float r = length(q) / uPaddle.z;
  float ang = atan(q.y, q.x);
  float slot = q.y > 0.1 && r > 0.36 && r < 0.84 ? step(0.3, abs(fract(ang / 6.2831853 * 26.0) - 0.5)) : 0.0;
  float gold = max(step(0.93, r), step(r, 0.2));
  if (slot > 0.5) { bCol = vec3(0.03, 0.03, 0.035); bRough = 0.8; } // open slots of the paddle box, like a fan
  if (gold > 0.5) { bCol = vec3(0.5, 0.36, 0.12); bMet = 1.0; bRough = 0.35; }
  bH = 0.004 * gold;
} else if (bPart == ${PART.FLAG_CH} || bPart == ${PART.FLAG_VD}) {
  vec2 uv = vFlagUV; // u along the fly, v up
  if (bPart == ${PART.FLAG_CH}) {
    // Official Swiss federal cross: arm width 6/32, total span 20/32 (calibrated outdoor cloth white)
    vec2 c = abs(uv - 0.5);
    bool cross = (c.x < 0.09375 && c.y < 0.3125) || (c.y < 0.09375 && c.x < 0.3125);
    if (cross) bCol = vec3(0.78, 0.76, 0.70);
  } else if (uv.y > 0.5) {
    bCol = vec3(0.78, 0.76, 0.70);
  }
  // Woven bunting grain, hoist heading tape and stitched hem (anti-aliased via fwidth)
  float fPx = max(length(dFdx(uv)), length(dFdy(uv)));
  float fFine = 1.0 - smoothstep(0.001, 0.005, fPx);
  float fw = (sin(uv.x * 420.0) * 0.5 + sin(uv.y * 420.0) * 0.5) * 0.016 * fFine;
  float hem = 1.0 - smoothstep(0.015, 0.024, min(min(1.0 - uv.x, uv.y), 1.0 - uv.y));
  float tape = 1.0 - smoothstep(0.024, 0.032, uv.x);
  bCol = mix(bCol, vec3(0.74, 0.72, 0.67), tape * 0.85);
  bCol *= (1.0 + fw) * (1.0 - 0.04 * hem);
  bH = 0.0;
} else if (bPart == ${PART.RAIL}) {
  if (vAux > 0.93) bCol = uPartCol[${PART.VARNISH}].rgb, bRough = 0.3;
} else if (bPart == ${PART.SWHITE} || bPart == ${PART.SUPER}) {
  bCol *= 0.96 + 0.05 * n1;
  bCol *= mix(0.85, 1.0, smoothstep(0.0, 0.5, lp.y));
} else if (bPart == ${PART.FENDER} || bPart == ${PART.ROPE}) {
  bCol = mix(bCol, vCover, step(0.6, bHash(vec2(vSeed, 3.0))) * 0.85);
} else if (bPart == ${PART.CONCRETE}) {
  float slab = step(0.97, fract(dot(lp.xz, vec2(0.7071)) / 3.0));
  bCol *= (0.9 + 0.14 * bNoise(lp.xz * 0.8)) * (1.0 - 0.25 * slab) * (0.95 + 0.08 * bNoise(lp.xz * 9.0));
} else if (bPart == ${PART.PONTOON_SIDE}) {
  bCol *= mix(0.55, 1.0, smoothstep(-0.1, 0.25, lp.y));
} else if (bPart == ${PART.ROCK}) {
  // limestone riprap: per-boulder tone, speckle, lichen on top, wet and algae-dark at the waterline
  float rb = bNoise(floor(lp.xz / 1.3) * 3.7);
  bCol *= (0.72 + 0.4 * rb) * (0.88 + 0.2 * bNoise(lp.xz * 5.0 + lp.y * 3.0));
  bCol = mix(bCol, vec3(0.36, 0.38, 0.27), smoothstep(0.6, 1.0, vLocalN.y) * 0.25 * bNoise(lp.xz * 0.9));
  float wetR = 1.0 - smoothstep(0.05, 0.5, lp.y);
  bCol = mix(bCol, vec3(0.13, 0.15, 0.10), wetR * 0.8);
  bRough = mix(0.9, 0.35, wetR);
  bH = 0.01 * bNoise(lp.xz * 7.0 + lp.y * 5.0);
} else if (bPart == ${PART.FUNNEL}) {
  bCol *= 0.93 + 0.08 * n2;
}
diffuseColor.rgb = bCol;
`;

export function createBoatMaterial(THREE, { paddle = [0, 0, 1], pivots = [-1.2, -4.3] } = {}) {
  const lin = (hex) => new THREE.Color(hex); // ColorManagement converts sRGB → linear
  const col = [], met = [];
  for (let i = 0; i < NPARTS; i++) {
    const [hex, r, m] = PART_TABLE[i] || ['#ff00ff', 0.5, 0];
    const c = lin(hex);
    col.push(new THREE.Vector4(c.r, c.g, c.b, r));
    met.push(m);
  }
  const uniforms = {
    uTime: { value: 0 },
    uPivots: { value: new THREE.Vector2(...pivots) },
    uPartCol: { value: col },
    uPartMet: { value: met },
    uPaddle: { value: new THREE.Vector3(...paddle) },
  };
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0, side: THREE.DoubleSide });
  mat.name = 'boats';
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = VERT_HEAD + sh.vertexShader
      .replace('#include <beginnormal_vertex>', `vec3 objectNormal = normalize(normal + aMorphN * iInfo.x);
vFlagAO = 1.0;
if (aAux >= 10.0) {
  float fW = max(aMorph.z, 1.0), fH = aPart == ${PART.FLAG_CH}.0 ? fW : fW * 0.667, fSeed = iInfo.y + aPart * 0.37;
  float u0 = max(0.0, aMorph.x - 0.015), u1 = min(1.0, aMorph.x + 0.015);
  float v0 = max(0.0, aMorph.y - 0.015), v1 = min(1.0, aMorph.y + 0.015);
  vec3 du = (vec3(0.0, 0.0, fW * (u1 - u0)) + boatFlagOff(u1, aMorph.y, fW, fSeed) - boatFlagOff(u0, aMorph.y, fW, fSeed));
  vec3 dv = (vec3(0.0, fH * (v1 - v0), 0.0) + boatFlagOff(aMorph.x, v1, fW, fSeed) - boatFlagOff(aMorph.x, v0, fW, fSeed));
  objectNormal = normalize(cross(du, dv));
  vFlagAO = clamp(1.0 - 0.32 * (1.0 - abs(objectNormal.x)), 0.70, 1.0);
}
objectNormal.xz = boatSwing(objectNormal.xz);
vLocalN = objectNormal;
boatBob(instanceMatrix[3].xyz);`)
      .replace('#include <defaultnormal_vertex>', THREE.ShaderChunk.defaultnormal_vertex.replace(
        'transformedNormal = normalMatrix * transformedNormal;', 'transformedNormal = normalMatrix * (bobR * transformedNormal);'))
      .replace('#include <begin_vertex>', BEGIN_VERTEX)
      .replace('#include <project_vertex>', PROJECT_VERTEX);
    sh.fragmentShader = FRAG_HEAD + sh.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + FRAG_COLOR)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = bRough;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = bMet;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + GLASS_EMISSIVE)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ vec2 dH = vec2(dFdx(bH), dFdy(bH)) * 40.0; normal = boatPerturb(-vViewPosition, normal, dH, faceDirection); }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
if (vAux >= 10.0) {
  reflectedLight.indirectDiffuse *= vFlagAO;
  vec3 fSun = directionalLights[0].direction;
  float fBack = saturate(-dot(normal, fSun));
  float fFwd = pow(saturate(dot(-geometryViewDir, fSun)), 3.0);
  float fLum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
  vec3 fGlow = diffuseColor.rgb * mix(vec3(1.22), vec3(0.92), smoothstep(0.35, 0.78, fLum));
  reflectedLight.directDiffuse += fGlow * directionalLights[0].color * RECIPROCAL_PI * (0.38 * fBack + 0.25 * fFwd * (0.3 + 0.7 * fBack)) * vFlagAO;
  reflectedLight.directSpecular *= 0.22;
}
#endif`);
  };
  mat.customProgramCacheKey = () => 'boats-v5';

  // shadow pass: same hiding, swing, bob and railing holes
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  depth.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = VERT_HEAD + sh.vertexShader
      .replace('#include <begin_vertex>', 'vLocalN = normal;\n' + BEGIN_VERTEX)
      .replace('#include <project_vertex>', PROJECT_VERTEX);
    sh.fragmentShader = FRAG_HEAD.replace(/uniform vec4 uPartCol[^\n]*\n|uniform float uPartMet[^\n]*\n/g, '') + sh.fragmentShader
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (boatHole()) discard;');
  };
  depth.customProgramCacheKey = () => 'boats-depth-v1';
  return { material: mat, depthMaterial: depth, uniforms };
}
