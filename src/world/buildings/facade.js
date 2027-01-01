// Building material (Wave 5, photoreal): one MeshStandardMaterial program for every wall and roof, patched
// with a procedural + PBR facade shader. Each 2×2-chunk group gets its own material *instance* (same program,
// only the orthophoto uniforms differ), so the draw-call count does not change.
//
// Per-vertex inputs (pipeline/buildings, see README "Facades"):
//   aCol  u8 sRGB rgb + info (kind << 6 | seed6): kind 0 roof, 1 wall with windows, 2 plain wall, 3 stone
//   aU    u16 (×0.01): windowed walls: bay units (integer bays per facade); other walls: metres along the
//         facade; shed roofs: metres along the shed's long axis; other roofs: see roofs.js ORIGIN (with aExt.x)
//   aExt  u16 × 4: x = (v + 100) × 100, v = metres above the facade's street level (walls) / across the shed;
//         y = flags: bay width cm (bits 0-9) | 1024 shopfront | 2048 shed roof | 4096 facade | 8192 tall
//         (neo-Gothic) | 16384 balconies | 32768 stone/molasse material; 2048 with 4096: a front after a street photo
//         (w25, looks.json): its seed says pitch and shutters (LOOK_SHUTTERS), nothing of it is drawn by lot;
//         (kinds 2 / 3 with a bay width: church windows, see the end of FRAG_COLOR)
//         z = era << 13 | house door << 11 (1: these triangles are the bay of a house door, entrances.py; churches: portal, see FRAG_COLOR) | facade height × 20 (walls); w = roof height above the DTM × 2 (roofs) / balcony code (walls:
//         bits 0-1 pattern + 1, bit 2 parity, bits 3-10 bay count (pattern 2) or bay of a house door + 1, bits 11-14 top balcony floor); without the balcony flag:
//         bit 0 a school, bits 1-7 bay of its entrance or first house door + 1 (0 none), bits 8-15 bay of a second house door + 1
//
// Looks:
//   walls  CC0 plaster / molasse PBR detail (albedo, normal, roughness, AO; DataArrayTextures, loaded after
//          `ready`) under the per-building tint; rusticated ground floor; string course + cornice in relief
//          (derivative bump); rain streaks under sills and the cornice, splash dirt at the foot, AO at the
//          base and under the eaves; windows with stone surround, sill and frame in relief, a parallax reveal
//          and interior mapping (rooms with floor, ceiling, side and back walls, curtains, blinds) behind glass
//          that reflects the sky (low roughness, Fresnel from the standard BRDF); shutters; shopfronts with
//          sign bands; balcony doors where the pipeline placed balconies (instanced, details.js).
//   roofs  one colour and material per building on all its faces (roofs.js, code in ext.z): plain tiles in rows of 15 cm
//          with lighter and darker single tiles, slate, seamed metal, gravel, patina. The SWISSIMAGE orthophoto (the
//          terrain's imagery textures, shifted by the per-group lean × roof height) only adds its light and dark pattern,
//          relative to its own surroundings, so the photo's shade does not count twice. Also the parts of roofs.js:
//          chimneys, dormer windows, skylights.
//   far    windows box-filtered then averaged; details fade from 110 to 170 m; PBR detail mips to its mean.

import { pbrArrays } from '../../core/pbr-arrays.js';
import { ROOF_LIGHT } from './roof-light.js';
export const FACADE_CACHE_KEY = 'buildings-facade-v28';
export const PBR_SETS = ['facade-plaster', 'facade-molasse'];

const VERT_HEAD = /* glsl */`
attribute vec4 aCol;
attribute float aU;
attribute vec4 aExt;
varying vec4 vBCol;
varying vec3 vBWorld;
varying float vBU;
varying float vBV;
varying float vBR;
flat varying float vBF;
flat varying float vBH;
flat varying float vBB;
flat varying float vBE;
flat varying float vBM;
flat varying float vBD;`;

const VERT_BODY = /* glsl */`
vBCol = aCol;
vBU = aU * 0.01;
vBF = aExt.y;
vBV = aExt.x * 0.01 - 100.0;
vBH = mod(aExt.z, 2048.0) * 0.05;
vBD = mod(floor(aExt.z / 2048.0 + 0.0002), 4.0);
vBE = floor(aExt.z / 8192.0 + 0.01);
vBB = aExt.w;
vBR = mod(aExt.w, 4096.0) * 0.5;
vBM = mod(floor(aExt.w / 4096.0 + 0.01), 2.0);
vBWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;`;

const FRAG_HEAD = /* glsl */`
varying vec4 vBCol;
varying vec3 vBWorld;
varying float vBU;
varying float vBV;
varying float vBR;
flat varying float vBF;
flat varying float vBH;
flat varying float vBB;
flat varying float vBE;
flat varying float vBM;
flat varying float vBD;
uniform float uBPbr;
uniform sampler2DArray uBAlb;   // albedo + roughness
uniform sampler2DArray uBNrm;   // normal + ambient occlusion
uniform vec3 uBMean[3];
uniform float uBScale[3];
uniform float uBImgOn;
uniform sampler2D uBImg0;
uniform sampler2D uBImg1;
uniform sampler2D uBImg2;
uniform sampler2D uBImg3;
uniform vec4 uBImgRect[4];
uniform vec4 uBGrid;    // xMin, zMin, chunk size, -
uniform vec2 uBCell;    // chunk index (cx, cz) of the group's first (north-west) chunk
uniform vec2 uBLean;    // orthophoto lean: metres of image shift per metre of roof height
uniform sampler2D uBSt;  // street level (terrain heightfield, every 2nd vertex: 4 m), R32F (setStreetData)
uniform sampler2D uBPm;  // shopfront panels (2 m cells): R 0 none / 1 + heading (0..253 = 0..2π), G wall offset, RG8
uniform float uBStOn;
uniform vec4 uBStG;      // street texture: x0, z0 (first vertex), width, height (texels)
uniform vec4 uBPmG;      // panel mask: x0, z0 (cell corner), width, height
float bStreet(vec2 p) { return textureLod(uBSt, ((p - uBStG.xy) * 0.25 + 0.5) / uBStG.zw, 0.0).r; }
// 1 where a panel facing like this wall (outward nH) stands in the 2 m cell; cells keep the panel's heading
// and the signed distance of its wall line from the cell centre (G: cm + 128): only that wall matches
float bPanel(vec2 p, vec2 nH) {
  vec2 c = (p - uBPmG.xy) * 0.5;
  vec2 m = textureLod(uBPm, c / uBPmG.zw, 0.0).rg * 255.0;
  float pv = floor(m.x + 0.5);
  float a = (pv - 1.0) / 253.0 * 6.2831853;
  vec2 n = vec2(sin(a), -cos(a));
  vec2 cc = uBPmG.xy + (floor(c) + 0.5) * 2.0;           // cell centre
  float dl = dot(p - cc, n) + (floor(m.y + 0.5) - 128.0) * 0.01;
  return step(0.5, pv) * step(0.9, dot(nH, n)) * step(abs(dl), 0.3);
}
float bHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
// (w20) the gravel of a flat roof, mean 1: stones, handfuls and patches, each only as long as a pixel can show it. It was a chequer of 7 cm squares,
// all of them square to the map. bRnd after Dave Hoskins' hash12: the sine above has no decimals left for cell 30,000
float bRnd(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float bSpeck(vec2 p, float f, float fw) {
  float a = 1.0 - smoothstep(0.3, 0.9, fw * f);
  if (a <= 0.0) return 0.0;
  p *= f;
  vec2 i = floor(p), u = fract(p);
  u = u * u * (3.0 - 2.0 * u);
  return (mix(mix(bRnd(i), bRnd(i + vec2(1, 0)), u.x), mix(bRnd(i + vec2(0, 1)), bRnd(i + vec2(1, 1)), u.x), u.y) - 0.5) * a;
}
float bGravel(vec2 p, float fw) {
  vec2 q = mat2(0.829, 0.559, -0.559, 0.829) * p, o = mat2(0.342, 0.940, -0.940, 0.342) * p;   // (turned, each its own way: no lattice)
  return 1.0 + 0.42 * bSpeck(q, 31.0, fw) + 0.42 * bSpeck(o, 23.0, fw) + 0.22 * bSpeck(q + 7.7, 8.3, fw) + 0.16 * bSpeck(o + 3.1, 1.9, fw);
}
float bNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(bHash(i), bHash(i + vec2(1, 0)), f.x), mix(bHash(i + vec2(0, 1)), bHash(i + vec2(1, 1)), f.x), f.y);
}
// anti-aliased box: 1 where |d| < h, box-filtered over the pixel footprint w. Exact coverage, so a box thinner than a
// pixel fades to its mean (2h / w) instead of flickering between 0.5 + h/w and h/w with the sub-pixel phase (the
// stippled mullions and frames at distance, QA w12 flon-17, oldtown-24)
float bBox(float d, float h, float w) { w = max(w, 1e-4); return clamp(min((h - abs(d)) / w + 0.5, 2.0 * h / w), 0.0, 1.0); }
// anti-aliased step: 1 where x < e
float bBelow(float x, float e, float w) { return clamp((e - x) / max(w, 1e-4) + 0.5, 0.0, 1.0); }
// box-filtered periodic lines: coverage of lines wid wide (in periods) centred on the integers, averaged
// over a pixel footprint fw (in periods). Energy-conserving: a sub-pixel joint fades to wid instead of
// staying at half contrast (which drew dotted seams, QA w9)
float bLineI(float x, float wid) { return floor(x) * wid + min(fract(x), wid); }
float bLines(float x, float wid, float fw) {
  fw = max(fw, 1e-3);
  float a = x + 0.5 * wid - 0.5 * fw, b = x + 0.5 * wid + 0.5 * fw;
  return clamp((bLineI(b, wid) - bLineI(a, wid)) / fw, 0.0, 1.0);
}
vec3 bLin(vec3 c) { return c * c; }   // cheap sRGB -> linear for constants
// window opening: rectangle; type 1: a pointed lancet arch on top (neo-Gothic châteaux); 2: a round arch
float bOpening(float x, float y, float hw, float hh, float wx, float wy, float tall) {
  float m = bBox(x, hw, wx) * bBox(y, hh, wy);
  if (tall < 0.5) return m;
  if (tall < 1.5) {
    float yc = hh - 1.732 * hw;
    return m * (y < yc ? 1.0 : bBelow(length(vec2(abs(x) + hw, y - yc)), 2.0 * hw, max(wx, wy)));
  }
  float yr = hh - hw;
  return m * (y < yr ? 1.0 : bBelow(length(vec2(x, y - yr)), hw, max(wx, wy)));
}
// floor pitch + ground-floor height by era (= pipeline facade_dims)
vec2 bDims(float s, float tall, float era, float school, float look) {
  if (look > 0.5) return vec2(2.6 + 0.15 * mod(s, 8.0), era < 0.5 ? 3.5 : era < 1.5 ? 3.2 : era < 2.5 ? 4.3 : era < 3.5 ? 3.6 : era < 4.5 ? 3.1 : 3.8);
  if (school > 0.5) return era > 3.5 ? vec2(3.5, 3.8) : vec2(4.0, 4.4);   // class rooms are high
  if (tall > 0.5) return vec2(3.8, 4.4);
  float s8 = floor(s / 8.0);
  if (era > 0.5 && era < 1.5) return vec2(2.7 + 0.05 * mod(s, 5.0), 3.0 + 0.1 * mod(s8, 5.0));
  if (era > 1.5 && era < 2.5) return vec2(3.25 + 0.05 * mod(s, 6.0), 4.3 + 0.1 * mod(s8, 5.0));
  if (era > 3.5 && era < 4.5) return vec2(2.75 + 0.03 * mod(s, 5.0), 3.0 + 0.1 * mod(s8, 4.0));
  if (era > 4.5 && era < 5.5) return vec2(3.1 + 0.05 * mod(s, 5.0), 3.6 + 0.1 * mod(s8, 5.0));
  if (era > 5.5) return vec2(3.0, 3.0);
  return vec2(2.95 + 0.05 * mod(s, 7.0), 3.4 + 0.1 * mod(s8, 6.0));
}
// Ashlar courses (~0.45 m) with staggered blocks. Returns albedo multiplier.
float bStone(float u, float v) {
  float row = floor(v / 0.45);
  float col = floor(u / 0.95 + 0.5 * mod(row, 2.0));
  float h = bHash(vec2(row, col));
  vec2 fw = fwidth(vec2(u / 0.95, v / 0.45));
  float fade = 1.0 - smoothstep(0.25, 0.6, max(fw.x, fw.y));
  float joint = bLines(v / 0.45, 0.1, fw.y) * 0.10 * fade;
  return (0.93 + 0.12 * h * fade) * (1.0 - joint);
}
// Interior mapping: a room box behind the glass. p = point on the glass (x from the bay centre, y above the
// floor line, metres), d = view ray in facade space (x along, y up, z out of the wall; d.z < 0), room size.
vec3 bRoom(vec3 p, vec3 d, float W, float Hc, float D, float rid) {
  vec3 inv = 1.0 / d;
  float tx = ((d.x > 0.0 ? 0.5 * W : -0.5 * W) - p.x) * inv.x;
  float ty = ((d.y > 0.0 ? Hc : 0.0) - p.y) * inv.y;
  float tz = (-D - p.z) * inv.z;
  float t = min(min(tx, ty), tz);
  vec3 h = p + d * t;
  float r1 = bHash(vec2(rid, 1.7)), r2 = bHash(vec2(rid, 4.1)), r3 = bHash(vec2(rid, 9.3));
  vec3 wallC = mix(vec3(0.55, 0.52, 0.47), mix(vec3(0.45, 0.50, 0.52), vec3(0.62, 0.50, 0.40), r2), r1 * 0.7);
  vec3 c;
  if (t == ty) {
    c = d.y > 0.0 ? vec3(0.62, 0.60, 0.56) : mix(vec3(0.30, 0.20, 0.12), vec3(0.42, 0.36, 0.30), r3)
        * (0.9 + 0.1 * step(0.5, fract(h.x * 5.0 + h.z * 0.3)));
  } else if (t == tx) {
    c = wallC * 0.85;
    float pic = bBox(h.z + D * 0.5, 0.35, 0.02) * bBox(h.y - 1.6, 0.3, 0.02) * step(0.5, r3);
    c = mix(c, vec3(0.20, 0.16, 0.12), pic);
  } else {
    c = wallC;
    // furniture: a dark sideboard / sofa, a door, a lamp-lit spot
    float furn = bBox(h.x - (r2 - 0.5) * W * 0.4, W * 0.25, 0.02) * step(h.y, 0.55 + 0.35 * r3);
    c = mix(c, mix(vec3(0.12, 0.10, 0.09), vec3(0.30, 0.18, 0.12), r1), furn);
    float door = bBox(h.x + (r2 - 0.5) * W * 0.6, 0.45, 0.02) * step(h.y, 2.1) * step(0.6, r1);
    c = mix(c, vec3(0.50, 0.46, 0.40), door);
  }
  // daylight falls off into the room
  float depth = clamp(-h.z / D, 0.0, 1.0);
  return c * mix(0.9, 0.35, depth);
}
// bump: perturb a (world-space) normal by screen-space height derivatives (three's perturbNormalArb)
vec3 bBump(vec3 sx, vec3 sy, vec3 n, vec2 dH) {
  vec3 r1 = cross(sy, n), r2 = cross(n, sx);
  float det = dot(sx, r1);
  vec3 g = sign(det) * (dH.x * r1 + dH.y * r2);
  return normalize(abs(det) * n - g);
}`;

const FRAG_COLOR = /* glsl */`
float bInfo = floor(vBCol.a * 255.0 + 0.5);
float bKind = floor(bInfo / 64.0 + 0.01);
float bSeed = bInfo - bKind * 64.0;
float bFlags = floor(vBF + 0.5);
float bBay = mod(bFlags, 1024.0) * 0.01;
float bShop = mod(floor(bFlags / 1024.0), 2.0);
float bShed = mod(floor(bFlags / 2048.0), 2.0);
float bFacade = mod(floor(bFlags / 4096.0), 2.0);
float bLook = bShed * bFacade;   // a front after a street photo (a shed roof is no facade)
bShed -= bLook;
float bTall = mod(floor(bFlags / 8192.0), 2.0);
float bBalc = mod(floor(bFlags / 16384.0), 2.0);
float bStoneM = floor(bFlags / 32768.0);
// construction era (pipeline: GWR year / old-town district): 0 unknown, 1 old town (< 1850), 2 Belle Époque
// (1850-1918), 3 interwar, 4 post-war (1946-75), 5 modern, 6 small timber structure, 7 garages
float bEra = vBE;
float eOld = step(abs(bEra - 1.0), 0.1), eBelle = step(abs(bEra - 2.0), 0.1), eInter = step(abs(bEra - 3.0), 0.1);
float ePost = step(abs(bEra - 4.0), 0.1), eMod = step(abs(bEra - 5.0), 0.1);
vec3 bAlbedo = pow(vBCol.rgb, vec3(2.2));
vec3 bVtx = bAlbedo;
vec3 bP = vBWorld;
// screen-space derivatives of the world position, taken on the camera-relative view position: world coordinates
// (hundreds of metres) leave float32 a few per cent of a near pixel's step, which made the flat normal, the window
// parallax and the bump jitter per 2x2 quad (ragged glass edges, 'spray-painted' frames close up, QA w12 flon-17)
vec3 bDx = -(vec4(dFdx(vViewPosition), 0.0) * viewMatrix).xyz, bDy = -(vec4(dFdy(vViewPosition), 0.0) * viewMatrix).xyz;
vec3 bN = normalize(cross(bDx, bDy));                 // faces the camera
// direct (sun) light on this pixel, set by the window recesses: head / side shadows in the reveal, and the room
// behind the glass, which the sun striking the facade does not light (QA w12 oldtown-19, slopes-28)
float bDirK = 1.0;         // direct diffuse
float bSunK = 1.0;         // direct specular (recess shadow)
float bFront = gl_FrontFacing ? 1.0 : 0.0;
float bIsWall = 1.0 - smoothstep(0.3, 0.4, abs(bN.y));
float bDist = length(vViewPosition);
float bNear = 1.0 - smoothstep(110.0, 170.0, bDist);   // fine detail
float bGlassAmt = 0.0;
float bLamp = 0.0;         // passage ceiling lamps (emitted light)
float bRough = -1.0;
float bAO = 1.0;
float bHgt = 0.0;          // relief (m) for the derivative bump
vec2 bTilt = vec2(0.0);    // the same as a step to the next pixel right and up, for relief without jumps (roof tiles)
vec3 bTanN = vec3(0.0, 0.0, 1.0);   // PBR normal-map sample (tangent space)
float bUseN = 0.0;
// ---- wall frame + coordinates (derivatives up front, outside branches)
float bV = vBV;
float bWv = fwidth(bV);
float bWu = fwidth(vBU);
float bUm = (bKind > 0.5 && bBay > 0.5 && bShed < 0.5) ? vBU * bBay : vBU;   // metres along the facade
vec3 bTw = normalize(vec3(-bN.z, 0.0, bN.x) + 1e-5);
{ // orient the horizontal tangent along increasing u
  float du1 = dFdx(bUm), du2 = dFdy(bUm);
  vec3 tc = cross(bDy, bN) * du1 + cross(bN, bDx) * du2;
  bTw *= dot(bTw, tc) < 0.0 ? -1.0 : 1.0;
}
// ---- PBR detail samples (layer 0 plaster, 1 molasse, 2 roof tiles)
// Belle Époque ashlar (bStoneM, windowed) is smooth dressed limestone: the plaster detail + drawn courses, not
// the rough molasse layer (that read as grey rubble, Wave 8)
float bLayer = bKind > 2.5 ? 1.0 : 0.0;
vec2 bUvW = vec2(bUm, bP.y) * uBScale[int(bLayer)];
// only what the branches below read: nothing on roofs and sheds, the colour on kiosks and garages. A triangle is of one kind, so the texture
// derivatives inside these branches are sound
vec4 bPN = vec4(0.5, 0.5, 1.0, 1.0);   // normal, ambient occlusion
vec3 bPDet = vec3(1.0);
float bPRough = 1.0;
if (uBPbr > 0.5 && bKind > 0.5) {
  vec4 bPA = texture(uBAlb, vec3(bUvW, bLayer));
  bPDet = clamp(bPA.rgb / max(uBMean[int(bLayer)], vec3(0.05)), 0.0, 2.0);
  bPRough = bPA.a;
  if (!(bKind < 2.5 && bFacade > 0.5 && bEra > 5.5)) bPN = texture(uBNrm, vec3(bUvW, bLayer));
}
float bRoof = bKind < 0.5 && bShed < 0.5 ? floor(vBH * 20.0 + 0.5) : 0.0;   // roof material code (roofs.js ROOF)
if (bKind > 0.5 && bKind < 2.5 && bFacade > 0.5 && bEra > 5.5) {
  // ================================================================ small structures (kiosks, pavilions, sheds,
  // chalets: vertical timber boards, a door, a high window; garages: a row of up-and-over doors)
  float dTop = vBH - bV;
  vec3 wall = bAlbedo * mix(vec3(1.0), bPDet, 0.4);
  float macro = bNoise(vec2(bUm * 0.3, bP.y * 0.3) + bSeed);
  if (bEra < 6.5) {
    float bi = floor(bUm / 0.14);
    float fadeB = 1.0 - smoothstep(0.3, 0.7, bWu / 0.14);
    float groove = (1.0 - bBox(fract(bUm / 0.14) - 0.5, 0.42, bWu / 0.14)) * fadeB;
    wall *= (0.86 + 0.24 * bHash(vec2(bi, bSeed)) * fadeB) * (1.0 - 0.45 * groove) * (0.9 + 0.15 * macro);
    wall = mix(wall, wall * vec3(0.78, 0.80, 0.84), (1.0 - smoothstep(0.0, 0.7, bV)) * 0.6);   // grey, damp foot
    float cell = floor(bUm / 6.5);
    float uc = bUm - cell * 6.5;
    float hd = bHash(vec2(cell, bSeed + 2.0));
    hd *= step(vBD, 0.5);   // (a door of the register: details.js)
    float door = step(0.35, hd) * bBox(uc - 1.6, 0.45, bWu) * bBelow(bV, 2.05, bWv);
    float winB = step(0.25, hd) * step(2.6, vBH) * bBox(uc - 4.2, 0.8, bWu) * bBox(bV - 1.75, 0.38, bWv);
    float trim = clamp(step(0.35, hd) * bBox(uc - 1.6, 0.53, bWu) * bBelow(bV, 2.12, bWv) - door
               + step(0.25, hd) * step(2.6, vBH) * bBox(uc - 4.2, 0.88, bWu) * bBox(bV - 1.75, 0.46, bWv) - winB, 0.0, 1.0);
    wall = mix(wall, bLin(vec3(0.80, 0.78, 0.74)), trim * step(0.5, bHash(vec2(bSeed, 1.3))));
    wall = mix(wall, bLin(vec3(0.22, 0.24, 0.24)) * (0.9 + 0.1 * bNoise(vec2(bUm * 3.0, bV * 9.0))), door);
    wall = mix(wall, vec3(0.03, 0.035, 0.04), winB);
    bGlassAmt = winB * bFront * bNear;
    float fascia = bBelow(dTop, 0.22, bWv);
    wall = mix(wall, bLin(vec3(0.17, 0.17, 0.18)), fascia);
    bHgt += 0.012 * (1.0 - groove) - 0.05 * door - 0.05 * winB + 0.03 * fascia;
  } else {
    float cell = floor(bUm / 3.0);
    float uc = bUm - (cell + 0.5) * 3.0;
    float door = bBox(uc, 1.2, bWu) * bBelow(bV, 2.1, bWv);
    float hd = bHash(vec2(cell, bSeed));
    vec3 dc = hd < 0.4 ? bLin(vec3(0.62, 0.62, 0.60)) : hd < 0.7 ? bLin(vec3(0.52, 0.44, 0.35)) : bLin(vec3(0.76, 0.73, 0.66));
    float rib = 1.0 - 0.25 * (1.0 - bBox(fract(bV / 0.1) - 0.5, 0.3, bWv / 0.1)) * bNear;
    wall *= 0.9 + 0.15 * macro;
    wall = mix(wall, dc * rib, door);
    float lintel = bBox(uc, 1.3, bWu) * bBox(bV - 2.2, 0.1, bWv);
    wall = mix(wall, wall * 0.85, lintel);
    bHgt += -0.06 * door + 0.03 * lintel;
  }
  bAO *= 1.0 - 0.3 * (1.0 - smoothstep(0.0, 0.8, bV));
  bAO *= 1.0 - 0.35 * (1.0 - smoothstep(0.0, 0.6, dTop));
  bAlbedo = wall;
  bRough = mix(0.85, 0.08, bGlassAmt);
} else if (bKind > 0.5 && bKind < 2.5 && bFacade > 0.5) {
  // ================================================================ facade
  // a school (w19): the balcony word of a front without balconies: 1 | (bay of the entrance + 1) << 1
  float bSch = bKind < 1.5 && bBalc < 0.5 ? floor(vBB + 0.5) : 0.0, bSchool = mod(bSch, 2.0), bEnt = mod(floor(bSch / 2.0), 128.0) - 1.0, bEnt2 = floor(bSch / 256.0) - 1.0;
  if (bKind < 1.5 && bBalc > 0.5 && mod(vBB + 0.5, 4.0) < 3.0) bEnt = mod(floor((vBB + 0.5) / 8.0), 256.0) - 1.0;
  vec2 bPP = bDims(bSeed, bTall, bEra, bSchool, bLook);
  float pitch = bPP.x, plinthH = bPP.y;
  float hA = bHash(vec2(bSeed, 3.1));
  float hB = bHash(vec2(bSeed, 7.7));
  float dTop = vBH - bV;                                   // metres below the eaves
  vec3 wall = bAlbedo * mix(vec3(1.0), bPDet, 0.85);
  // old town: a block of narrow houses (2-3 bays each), each in its own plaster colour, a downpipe between
  float houseEdge = 0.0, bHouse = 0.0;                     // bHouse: which house of the block (shutters)
  if (eOld > 0.5 && bKind < 1.5 && bBay > 0.5 && bStoneM < 0.5 && bLook < 0.5) {
    float hb = 2.0 + floor(bHash(vec2(bSeed, 21.0)) * 2.0);
    float hIdx = floor(floor(vBU) / hb);
    float hc = bHash(vec2(hIdx + floor(dot(bVtx, vec3(97.0, 61.0, 31.0)) + 0.37), bSeed + 31.0));
    vec3 pc = hc < 0.24 ? vec3(0.90, 0.892, 0.868) : hc < 0.38 ? vec3(0.867, 0.838, 0.79) : hc < 0.48 ? vec3(0.835, 0.745, 0.58)
            : hc < 0.58 ? vec3(0.863, 0.71, 0.65) : hc < 0.65 ? vec3(0.824, 0.655, 0.58) : hc < 0.76 ? vec3(0.757, 0.745, 0.722)
            : hc < 0.81 ? vec3(0.886, 0.839, 0.71) : hc < 0.9 ? vec3(0.812, 0.824, 0.827) : vec3(0.83, 0.825, 0.81);
    pc = pow(pc, vec3(2.2)) * (0.95 + 0.1 * bHash(vec2(hIdx, bSeed + 5.0)));
    // the first house keeps its own colour: the pipeline gives each real house one (GWR entry / known look)
    if (hIdx > 0.5) wall *= pc / max(bVtx, vec3(0.03));
    bHouse = hIdx + floor(dot(bVtx, vec3(97.0, 61.0, 31.0)) + 0.37);
    houseEdge = bBox((vBU - hIdx * hb) * bBay, 0.05, bWu * bBay) * step(0.5, hIdx) * bNear;
  }
  if (bTall > 0.5 || (bStoneM > 0.5 && eInter < 0.5)) wall *= bStone(bUm, bV);  // ashlar courses (a school of the thirties is plastered)
  // large-scale weathering: patchy tone, rain streaks under the cornice, splash dirt at the foot
  float macro = bNoise(vec2(bUm * 0.15, bP.y * 0.12) + bSeed);
  wall *= 0.92 + 0.12 * macro;
  float streakN = bNoise(vec2(bUm * 3.1 + bSeed * 7.0, bP.y * 0.08));
  float topStreak = (1.0 - smoothstep(0.0, 3.5 + 2.0 * hA, dTop)) * smoothstep(0.35, 0.9, streakN);
  float foot = 1.0 - smoothstep(0.0, 0.9 + 0.6 * hB, bV);
  wall *= (1.0 - 0.16 * topStreak) * (1.0 - 0.22 * foot);
  wall = mix(wall, wall * vec3(0.91, 0.93, 0.90), foot * 0.5);   // damp at the foot
  // pale plaster: soft knee on the albedo (linear luminance over 0.40 -> slope 0.3, white ~0.52 = sRGB ~0.75) so
  // sunlit white facades keep their window frames and mullions instead of blowing out (QA w12 oldtown-19, slopes-28)
  float wL = dot(wall, vec3(0.2126, 0.7152, 0.0722));
  wall *= wL > 0.40 ? (0.40 + (wL - 0.40) * 0.3) / wL : 1.0;
  vec3 col = wall;
  col = mix(col, bLin(vec3(0.42, 0.43, 0.44)), houseEdge);    // zinc downpipe on the party wall
  bHgt += 0.05 * houseEdge;
  float inPl = bBelow(bV, plinthH, bWv);
  // ground-floor stone: darker, cooler, in staggered blocks (level grooves alone read as wooden boards, w15)
  // (old town: grey-green molasse with thin joints, six houses in ten plastered down to a low plinth; Belle Époque:
  // deep rustication; interwar, post-war and modern: plain darker base)
  vec3 stone = mix(wall * vec3(0.74, 0.74, 0.72), bLin(vec3(0.61, 0.605, 0.57)) * (0.9 + 0.2 * macro), eOld * 0.85);
  stone = mix(stone, wall, bLook);   // (measured: the ground floor has a colour of its own in the mesh)
  float hG = bHash(vec2(bSeed + bHouse * 7.0, 5.3));
  float plain = eOld * max(step(hG, 0.6), bLook);
  float blocks = (1.0 - ePost - eMod - eInter) * (1.0 - plain) * (bEra < 0.5 ? step(0.6, hG) : 1.0) * bNear * max(1.0 - bLook, bStoneM);
  vec3 bl = mix(vec3(0.33 + 0.09 * hB, 0.8, 0.013), vec3(0.45, 1.2, 0.028), eBelle);   // course, block, joint (m)
  float bWm = bWu * ((bKind < 1.5 && bBay > 0.5) ? bBay : 1.0);                          // pixel footprint along the wall (m)
  float cRow = floor(bV / bl.x);
  float cU = bUm / bl.y + 0.5 * mod(cRow, 2.0) + 0.22 * bHash(vec2(cRow, bSeed));
  float joint = max(bLines(bV / bl.x, bl.z / bl.x, bWv / bl.x), bLines(cU, bl.z / bl.y, bWm / bl.y)) * blocks;
  stone *= 1.0 + (bHash(vec2(floor(cU), cRow + bSeed)) - 0.5) * 0.13 * blocks * (1.0 - smoothstep(0.3, 0.8, max(bWv / bl.x, bWm / bl.y)));
  stone *= 1.0 - (0.2 + 0.1 * eBelle) * joint;
  float inSt = mix(inPl, bBelow(bV, 0.4 + 0.7 * hB, bWv), plain);
  col = mix(col, stone, inSt);
  // joint relief only where the joint spans ~3 px: a thinner step makes the screen-space derivative
  // bump draw dotted bright lines along every course (QA w9 seams)
  float plJ = inSt * joint * (1.0 - smoothstep(0.18 * bl.z, 0.45 * bl.z, max(bWv, bWm)));
  bHgt += inSt * 0.04 - (0.006 + 0.014 * eBelle) * plJ;
  // string course over the ground floor, cornice under the eaves (relief + shadow line)
  float ledge = bBox(bV - (plinthH + 0.12), 0.12, bWv) * (1.0 - plain * step(hB, 0.6));
  col = mix(col, wall * 1.05, ledge);
  bHgt += 0.10 * ledge;
  float cH = mix(0.28, 0.5, eBelle) * (1.0 - ePost - eMod) + 0.06 * (ePost + eMod);
  float corn = bBox(dTop - cH, cH, bWv) * step(6.0, vBH);
  float cornShadow = bBox(dTop - 2.0 * cH - 0.06, 0.06, bWv) * step(6.0, vBH) * (1.0 - ePost - eMod);
  col = mix(col, (ePost + eMod) > 0.5 ? bLin(vec3(0.35, 0.35, 0.36)) : wall * 1.08, corn);
  bHgt += (0.16 + 0.14 * eBelle) * corn * smoothstep(0.0, 2.0 * cH, dTop);
  // Belle Époque: dentil frieze under the cornice
  float dent = eBelle * bBox(dTop - 2.0 * cH - 0.22, 0.1, bWv) * step(0.5, fract(bUm / 0.32)) * step(6.0, vBH) * bNear;
  col = mix(col, wall * 0.9, dent);
  // modern: cladding panel joints
  float pj = eMod * bNear * clamp((1.0 - bBox(fract(bUm / 1.25) - 0.5, 0.48, bWu * max(bBay, 1.0) / 1.25))
           + (1.0 - bBox(fract(bV / 1.5) - 0.5, 0.48, bWv / 1.5)), 0.0, 1.0);
  col *= 1.0 - 0.25 * pj;
  // AO: foot of the wall, under the eaves / cornice
  bAO *= 1.0 - 0.35 * (1.0 - smoothstep(0.0, 1.2, bV));
  bAO *= 1.0 - 0.45 * (1.0 - smoothstep(0.0, 1.6, dTop)) * step(3.0, vBH);
  bAO *= 1.0 - 0.3 * cornShadow;
  if (bKind < 1.5 && bBay > 0.5) {
    float bayIdx = floor(vBU);
    float xm = (fract(vBU) - 0.5) * bBay;          // metres from the bay centre
    float wx = bWu * bBay;                          // pixel footprint across the wall, metres
    float rhythm = 1.0 - smoothstep(0.35, 0.9, max(wx, bWv));   // bay smaller than ~3 px -> averaged
    // ---- the street in front of this bay (QA w11 oldtown-17, ouchy-21, stfrancois-16): the highest street level
    // over the bay, in facade metres (gS). Openings it would slice are lifted (shop windows) or left out (windows),
    // and the fascia band goes where the ground floor is buried. pnl: a shopfront panel stands here (shopfronts
    // layer): no procedural shop windows, arches or fascia behind it (QA w11 stfrancois-15, oldtown-18, flon-25)
    // bLow: this pixel can touch the ground floor or what lies under it. The upper storeys need none of that (no opening, frame or fascia of the
    // ground floor reaches higher than plinthH - 0.26)
    bool bLow = bV < plinthH + 0.5 * max(bWv, 1e-4) + 0.1;
    float gS = -1000.0, pnl = 0.0;
    vec2 bDoorAt = vec2(0.0);                       // a step in front of the bay: the street at a house door
    if (uBStOn > 0.5) {
      vec2 nH = normalize(bN.xz + vec2(1e-5));
      vec2 tH = normalize(bTw.xz + vec2(1e-5));
      vec2 b0 = bP.xz - tH * ((fract(vBU) - 0.5) * bBay), bc = b0 + nH * 1.2;
      float hwb = max(0.5 * bBay - 0.25, 0.2);
      gS = max(bStreet(bc - tH * hwb), bStreet(bc + tH * hwb)) - (bP.y - bV);
      bDoorAt = b0 + nH * 0.5;
      // per bay (centre and both edges), so no window is cut where a 2 m mask cell ends
      if (bLow) pnl = max(bPanel(b0, nH), max(bPanel(b0 - tH * hwb, nH), bPanel(b0 + tH * hwb, nH)));
    }
    // ---- upper floors
    float ww = min(1.1 + 0.25 * hA, bBay - 0.7), wh = min(1.5 + 0.3 * hB, pitch - 1.15), sillH = 0.9;
    if (eOld > 0.5) { ww = min(0.95 + 0.2 * hA, bBay - 0.6); wh = min(1.45 + 0.2 * hB, pitch - 1.0); sillH = 0.85; }
    else if (eBelle > 0.5) { ww = min(1.15 + 0.15 * hA, bBay - 0.8); wh = min(2.1, pitch - 1.2); sillH = 0.75; }
    else if (eInter > 0.5) { ww = min(1.2 + 0.2 * hA, bBay - 0.7); wh = min(1.45, pitch - 1.2); }
    else if (ePost > 0.5) { ww = hA > 0.55 ? bBay - 0.12 : bBay - 0.5; wh = min(1.35 + 0.1 * hB, pitch - 1.3); sillH = 0.95; }
    else if (eMod > 0.5) { ww = bBay - 0.3; wh = pitch - 0.75; sillH = 0.35; }
    if (bTall > 0.5) { ww = min(1.15, bBay - 0.8); wh = pitch - 1.25; sillH = 0.7; }
    if (bSchool > 0.5) { // rows of large windows; before the war in threes, one class room each
      if (bEra > 3.5) { ww = bBay - 0.3; wh = 2.0; sillH = 0.9; }
      else { ww = min(1.75, bBay - 0.85); wh = 2.45; sillH = 0.95; xm += 0.2 * (mod(bayIdx, 3.0) - 1.0); }
    }
    float fl = (bV - plinthH) / pitch;
    float flIdx = floor(fl);
    float yFl = fract(fl) * pitch;                  // metres above this floor
    // old town: a slightly irregular rhythm (per bay and per floor) and window widths
    float upF = step(plinthH, bV);
    xm -= eOld * upF * ((bHash(vec2(bayIdx, bSeed + 0.5)) - 0.5) * 0.3 + (bHash(vec2(bayIdx + 7.0 * flIdx, bSeed)) - 0.5) * 0.08);
    ww *= 1.0 + eOld * (bHash(vec2(bayIdx, bSeed + 3.3)) - 0.5) * 0.16;
    // balcony bays become French doors (sill at the floor)
    float bc = floor(vBB + 0.5);
    float pat = mod(bc, 4.0), par = mod(floor(bc / 4.0), 2.0), nb = mod(floor(bc / 8.0), 256.0), fmax = mod(floor(bc / 2048.0), 16.0);
    float ends = floor(bc / 32768.0);              // balconies on the first and the top balcony floor only
    float isBal = bBalc * step(0.5, pat) * step(flIdx, fmax - 1.0) * step(0.0, flIdx);
    isBal *= mix(1.0, max(step(flIdx, 0.5), step(fmax - 1.5, flIdx)), ends);
    isBal *= pat < 1.5 ? 1.0 : pat < 2.5 ? step(abs(mod(bayIdx, 2.0) - par), 0.1) : step(abs(bayIdx - (nb - 1.0) * 0.5), 1.0);
    float sill = mix(sillH, 0.03, isBal);
    // a top storey lower than the others keeps its windows, lower ones (under 0.7 m: none)
    // (flat roofs of concrete and glass houses: a parapet's height of wall over them)
    float eaveY = vBH - plinthH - flIdx * pitch - 0.16 - 0.3 * (ePost + eMod);
    if (sillH + wh > eaveY && eaveY - sillH > 0.7) wh = eaveY - sillH;
    float wTop = sillH + wh;
    float hh = 0.5 * (wTop - sill), hw = 0.5 * ww;
    float ym = yFl - (sill + hh);                   // metres from the window centre
    float up = 1.0 - inPl;
    up *= step(gS + 0.15, plinthH + flIdx * pitch + sill);     // a window the street would cut: plain wall
    up *= step(plinthH + flIdx * pitch + wTop + 0.05, vBH);     // ... or the eaves (QA w13 stfrancois-20)
    float win = bOpening(xm, ym, hw, hh, wx, bWv, bTall) * up;
    float sW = eOld > 0.5 ? 0.17 : eBelle > 0.5 ? 0.16 : eInter > 0.5 ? 0.08 : (ePost + eMod) > 0.5 ? 0.0 : 0.14;
    float surround = sW > 0.0 ? bOpening(xm, ym, hw + sW, hh + sW, wx, bWv, bTall) * up - win : 0.0;
    float sillB = bBox(xm, hw + 0.1, wx) * bBox(ym + hh + 0.06, 0.06, bWv) * up * (1.0 - isBal) * (1.0 - eMod);
    float lintel = bBox(xm, hw + 0.14, wx) * bBox(ym - hh - 0.2, 0.08, bWv) * up * step(0.5, hA) * (1.0 - eBelle) * step(0.01, sW);
    // Belle Époque: pediments (triangular on the first floor, segmental on the second, a cornice above
    // the others) and a keystone
    float ped = 0.0;
    if (eBelle > 0.5 && bSchool < 0.5) {
      float py = ym - hh - sW;
      float pw = hw + sW + 0.1;
      float inW = bBox(xm, pw, wx) * step(0.0, py);
      float tri = inW * bBelow(py, 0.08 + 0.34 * (1.0 - abs(xm) / pw), bWv);
      float seg = inW * bBelow(py, 0.10 + 0.16 * sqrt(max(0.0, 1.0 - (xm * xm) / (pw * pw))), bWv);
      float hood = inW * bBelow(py, 0.14, bWv);
      ped = (flIdx < 0.5 ? tri : flIdx < 1.5 ? seg : hood) * up;
      ped = max(ped, bBox(xm, 0.11, wx) * bBox(ym - hh - 0.1, 0.13, bWv) * up * step(1.5, flIdx));
    }
    // rain streaks below each sill
    float below = -(ym + hh + 0.12);
    float streak = up * (1.0 - isBal) * step(0.0, below) * (1.0 - smoothstep(0.0, 1.8 + hB, below))
                 * bBox(xm, hw * 0.9, wx) * smoothstep(0.3, 0.8, bNoise(vec2(xm * 7.0 + bayIdx * 3.0, flIdx)));
    col *= 1.0 - 0.18 * streak * bNear;
    bAO *= 1.0 - 0.35 * bBox(ym + hh + 0.2, 0.08, bWv) * bBox(xm, hw + 0.1, wx) * up * (1.0 - isBal);   // under the sill
    bAO *= 1.0 - 0.3 * bBox(ym - hh - sW - 0.03, 0.05, bWv) * bBox(xm, hw + sW, wx) * up * eBelle * step(0.5, ped + 0.6); // under pediments
    // interwar: a plain band at sill level around the facade
    float iband = eInter * up * bBox(yFl - (sillH - 0.12), 0.1, bWv);
    col = mix(col, wall * 1.06, iband);
    bHgt += 0.025 * iband;
    // post-war: exposed concrete frame (slab edges, piers between bays)
    if (ePost > 0.5) {
      float pier = (1.0 - bBox(xm, 0.5 * bBay - 0.15, wx)) * step(0.45, hB);
      float slab = bBelow(yFl, 0.24, bWv);
      float frame = clamp(pier + slab, 0.0, 1.0) * up * (1.0 - bLook);
      col = mix(col, bLin(vec3(0.66, 0.65, 0.61)) * (0.88 + 0.18 * macro), frame);
      bHgt += 0.05 * frame;
    }
    float pShut = eOld > 0.5 ? 0.82 : eBelle > 0.5 ? 0.25 : (ePost + eMod) > 0.5 ? 0.0 : 0.45;
    float hasShut = step(1.0 - pShut, bHash(vec2(bSeed + bHouse, 11.3))) * (1.0 - bTall) * (1.0 - bStoneM);
    float lk = floor(bSeed / 8.0);
    hasShut = mix(hasShut, step(0.5, lk), bLook);
    float sw = min(hw, 0.5 * bBay - hw - 0.12);
    float shut = hasShut * step(0.28, sw) * bBox(abs(xm) - hw - 0.15 - 0.5 * sw, 0.5 * sw, wx) * bBox(ym, hh + 0.04, bWv) * up;
    float hs = bHash(vec2(bSeed + bHouse, 5.9));
    vec3 shutCol = hs < 0.35 ? vec3(0.07, 0.12, 0.08) : hs < 0.6 ? vec3(0.20, 0.21, 0.20) : hs < 0.8 ? vec3(0.16, 0.13, 0.08) : vec3(0.45, 0.42, 0.36);
    // old town: green / teal, grey, off-white, oxblood or plain wood (escaliers-1, palud-1)
    if (eOld > 0.5) shutCol = hs < 0.3 ? bLin(vec3(0.20, 0.36, 0.28)) : hs < 0.42 ? bLin(vec3(0.12, 0.31, 0.31))
                           : hs < 0.6 ? bLin(vec3(0.55, 0.58, 0.60)) : hs < 0.75 ? bLin(vec3(0.84, 0.84, 0.82))
                           : hs < 0.88 ? bLin(vec3(0.46, 0.17, 0.14)) : bLin(vec3(0.45, 0.32, 0.20));
    if (bLook > 0.5) shutCol = bLin(lk < 1.5 ? vec3(0.88, 0.87, 0.85) : lk < 2.5 ? vec3(0.62, 0.63, 0.63) : lk < 3.5 ? vec3(0.27, 0.40, 0.32) : lk < 4.5 ? vec3(0.45, 0.33, 0.23)
                                  : lk < 5.5 ? vec3(0.50, 0.21, 0.17) : lk < 6.5 ? vec3(0.45, 0.53, 0.60) : vec3(0.76, 0.69, 0.56));
    float louvre = 1.0 - 0.35 * (1.0 - bBox(fract(ym / 0.07) - 0.5, 0.33, bWv / 0.07)) * bNear;
    float rid = bayIdx * 13.0 + flIdx * 7.0 + bSeed * 1.37;
    vec3 surCol = mix(wall, bLin(vec3(0.68, 0.67, 0.635)) * (0.9 + 0.2 * macro), bStoneM > 0.5 ? 0.2 : 0.55);
    if (eOld > 0.5) surCol = mix(wall, bLin(vec3(0.63, 0.625, 0.585)) * (0.88 + 0.24 * macro), 0.9);    // molasse surrounds
    else if (eBelle > 0.5) surCol = mix(wall * vec3(1.04, 1.02, 0.97), bLin(vec3(0.80, 0.775, 0.725)), bStoneM > 0.5 ? 0.15 : 0.5);
    else if (eInter > 0.5) surCol = wall * 1.05;
    // ---- ground floor: shop windows under a fascia, or small windows + a door
    float gy = bV;
    float shopWin = 0.0, door = 0.0, gWin = 0.0, fascia = 0.0, shopFrame = 0.0;
    // the opening this fragment can belong to: centre height, half width, half height (gWin, shopWin and door below)
    float gC = 0.0, gHw = hw * 0.85, gHh = 0.0;
    float arcS = 2.0 * eBelle * step(plinthH + 0.8, vBH);     // arched shop windows: not on a one-storey annex
    vec3 doorCol = bLin(vec3(0.27, 0.19, 0.13)), signCol = wall;
    if (bLow) {
    float rnd = bHash(vec2(bayIdx, bSeed));
    // shop window: sill 0.35 m over the floor line, or 8 cm over the highest street of the bay; head plinth - 0.8
    // under the fascia, or plinth - 0.35 where the street is too high for one (the window keeps >= 1 m of glass)
    float fasOK = step(gS + 2.3, plinthH - 0.74);
    float sBot = max(0.35, gS + 0.08), sHalf = 0.5 * (min(plinthH - 0.35 - 0.45 * fasOK, vBH - 0.55) - sBot);
    // Lower storeys (QA w13 flon-13, slopes-13): where the street falls along the facade, the wall between it and the
    // ground-floor line is no blank plinth: whole storeys fit below, and the lowest one follows the street bay by bay
    // (shop windows, garages, a coach door, cellar windows), as on Lausanne's slopes. nS = storeys below this bay.
    float drop = gS > -900.0 ? max(-gS, 0.0) : 0.0;
    float nS = floor((drop + 0.7) / pitch);
    // a panel stands in the storey on the street: the storeys above it keep their windows
    if (bV > (1.0 - nS) * pitch) pnl *= step(nS, 0.5);
    if (bV < 0.0) {
      float sN = ceil(-bV / pitch - 1e-4);                 // 1 = the storey right under the ground floor
      float fS = -sN * pitch, hS = pitch;                  // its floor line and height
      float r1 = bHash(vec2(bayIdx + 19.0 * sN, bSeed + 2.0)), rB = bHash(vec2(bSeed, 41.0 + floor(vBH)));
      float low = step(nS - 0.5, sN) * step(sN, nS + 0.5);  // the storey on the street
      if (sN <= nS + 0.5 && low < 0.5) {
        gC = fS + 1.65; gHh = 0.72;                         // a storey between: ordinary windows
      } else if (low > 0.5) {
        float g0 = max(gS, fS), head = fS + hS - 0.45;
        float roomH = head - g0;
        float gar = (ePost + eMod + eInter) * step(0.35, rB) + (1.0 - ePost - eMod - eInter) * step(0.75, rB);
        if (bShop > 0.5 && roomH > 1.7) {
          float b1 = g0 + 0.35 * step(gS, fS + 0.1) + 0.08;
          gC = 0.5 * (b1 + head - 0.2); gHh = 0.5 * (head - 0.2 - b1); gHw = 0.5 * bBay - 0.28;
          shopWin = (1.0 - pnl) * bBox(xm, gHw, wx) * bBox(gy - gC, gHh, bWv);
          shopFrame = (1.0 - pnl) * bBox(xm, gHw + 0.08, wx) * bBox(gy - gC, gHh + 0.08, bWv) - shopWin;
        } else if (gar > 0.5 && roomH > 2.05 && bBay > 2.3 && mod(bayIdx + floor(rB * 13.0), 4.0) < 2.5) {
          // garages: up-and-over doors on the street, metal, ribbed
          gHw = min(0.5 * bBay - 0.2, 1.3); gHh = 1.05; gC = g0 + 1.05;
          door = bBox(xm, gHw, wx) * bBox(gy - gC, gHh, bWv);
          doorCol = rB < 0.6 ? bLin(vec3(0.66, 0.66, 0.64)) : rB < 0.8 ? bLin(vec3(0.44, 0.40, 0.35)) : bLin(vec3(0.36, 0.42, 0.40));
          doorCol *= 1.0 - 0.3 * (1.0 - bBox(fract((gy - g0) / 0.21) - 0.5, 0.42, bWv / 0.21)) * bNear;
        } else if (r1 < 0.2 && roomH > 2.3 && bBay > 2.0) {
          // a coach / cellar door: two boarded leaves
          gHw = min(0.5 * bBay - 0.35, 0.95); gHh = 1.15; gC = g0 + 1.15;
          door = bBox(xm, gHw, wx) * bBox(gy - gC, gHh, bWv);
          doorCol = dot(shutCol, vec3(0.33)) > 0.12 ? bLin(vec3(0.33, 0.25, 0.18)) : mix(shutCol, bLin(vec3(0.30, 0.22, 0.15)), 0.4);
          doorCol *= 1.0 - 0.35 * bBox(gy - gC - 0.35, 0.05, bWv) * bNear;   // ledge
          doorCol *= (0.85 + 0.15 * step(0.5, fract(xm / 0.28))) * (1.0 - 0.6 * bBox(xm, 0.012, wx) * bNear);
        } else if (r1 < 0.86) {
          float b1 = max(fS + 0.95, gS + 0.35);
          gHh = 0.5 * (head - 0.15 - b1); gC = b1 + gHh;
          if (gHh < 0.55) { gHh = min(gHh, 0.28); gC = head - 0.15 - gHh; gHw = min(gHw, 0.5); }   // only a cellar light
        }
      } else if (sN < 1.5 && drop > 1.25) {
        gHh = 0.2; gHw = min(gHw, 0.42); gC = -0.65;        // less than a storey: a cellar light in the plinth
        if (gS + 0.3 > gC - gHh || r1 > 0.7) gHh = 0.0;
      }
      if (gHh > 0.15 && door + shopWin + shopFrame <= 0.0 && bShop * low < 0.5) gWin = bBox(xm, gHw, wx) * bBox(gy - gC, gHh, bWv);
    } else if (bShop > 0.5 && nS < 0.5) {
      gC = sBot + sHalf; gHh = sHalf; gHw = 0.5 * bBay - 0.28;
      float okS = step(1.0, 2.0 * sHalf) * (1.0 - pnl);
      shopWin = okS * bOpening(xm, gy - sBot - sHalf, 0.5 * bBay - 0.28, sHalf, wx, bWv, arcS);
      shopFrame = okS * bOpening(xm, gy - sBot - sHalf, 0.5 * bBay - 0.2, sHalf + 0.08, wx, bWv, arcS) - shopWin;
      fascia = (1.0 - pnl) * fasOK * bBox(gy - (plinthH - 0.5), 0.24, bWv);
    } else {
      // street doors are instanced on the piers with their sill on the local street (details.js, QA w10)
      // (its head stays under the eaves of a low building)
      float hd = min(plinthH - 0.35, vBH - 0.3);
      gHh = 0.5 * (hd - 1.25); gC = 1.25 + gHh;
      gWin = (1.0 - pnl) * step(gS + 0.25, 1.25) * step(0.3, gHh) * bBox(xm, gHw, wx) * bBox(gy - gC, gHh, bWv);
    }
    // the bay of a street door (instanced, details.js) has no window beside / behind it (QA w13 gare-08, ouchy-23)
    if (bSchool > 0.5) gWin *= 1.0 - step(abs(bayIdx - bEnt), 0.1);
    float doorBay = max(step(0.5, vBD), (1.0 - bSchool) * max(step(abs(bayIdx - bEnt), 0.1), step(abs(bayIdx - bEnt2), 0.1)));
    if (doorBay > 0.5) {
      float gD = uBStOn > 0.5 ? bStreet(bDoorAt) - (bP.y - bV) : 0.0;
      float isD = step(gC - gHh, gD + 2.7) * step(gD - 0.3, gC + gHh);
      gWin *= 1.0 - isD; door *= 1.0 - isD;
    }
    // garage and cellar doors sit in a frame (stone on old houses, a thin dark reveal on new ones)
    if (bV < 0.0 && gHh > 1.0 && bShop < 0.5 && gWin <= 0.0) {
      float isG = step(0.5, bBox(xm, gHw + 0.14, wx) * bBox(gy - gC - 0.07, gHh + 0.07, bWv)) * (1.0 - door);
      surround = max(surround, isG * step(0.01, sW));
      bAO *= 1.0 - 0.45 * isG * step(sW, 0.01);
      bAO *= 1.0 - 0.35 * door * smoothstep(gHh - 0.3, gHh, gy - gC);        // shadow of the lintel
    }
    // stone surrounds on the windows below the first floor
    if (gHh > 0.15 && gWin <= 0.0 && door + shopWin + shopFrame <= 0.0 && inPl > 0.5 && sW > 0.0 && bShop < 0.5 && pnl < 0.5) {
      float isD2 = doorBay;
      surround = max(surround, bBox(xm, gHw + 0.13, wx) * bBox(gy - gC, gHh + 0.13, bWv) * (1.0 - isD2) * step(gS + 0.26, gC - gHh));
    }
    // fascia: painted timber / metal in the muted tones of Lausanne's shop bands (charcoal, bronze, olive grey,
    // slate, or the wall's own stone) instead of saturated primaries (QA w11 stfrancois-17)
    float rc7 = fract(rnd * 7.0);
    signCol = rc7 < 0.3 ? bLin(vec3(0.17, 0.17, 0.17)) : rc7 < 0.5 ? bLin(vec3(0.27, 0.22, 0.16))
                 : rc7 < 0.65 ? bLin(vec3(0.24, 0.26, 0.22)) : rc7 < 0.8 ? bLin(vec3(0.22, 0.24, 0.27)) : wall * 0.78;
    }
    // ---- glass: parallax reveal + interior room (near only)
    float glassA = win + shopWin + gWin;
    vec3 glassCol = vec3(0.03, 0.035, 0.04);
    float revealA = 0.0;
    if (bNear > 0.0 && glassA > 0.0) {
      vec3 V = normalize(cameraPosition - bP);
      vec3 Nw = bN;
      vec3 d = -vec3(dot(V, bTw), V.y, dot(V, Nw));
      d.z = min(d.z, -0.05);
      // glass 0.16 m behind the wall face (0.1 m for shop windows)
      float rec = shopWin > 0.5 ? 0.10 : 0.16 + 0.1 * eOld + 0.04 * eBelle - 0.06 * (ePost + eMod);
      vec2 off = d.xy * (rec / -d.z);
      bool shopG = shopWin > 0.5;
      float gxm = xm + off.x;
      bool lowG = shopG || gWin > 0.5;
      float gym = (lowG ? gy - gC : ym) + off.y;
      float ghw = lowG ? gHw : hw;
      float ghh = lowG ? gHh : hh;
      float gArch = bV < 0.0 || gWin > 0.5 ? 0.0 : shopG ? arcS : bTall;
      float inGlass = bOpening(gxm, gym, ghw, ghh, wx, bWv, gArch);
      revealA = 1.0 - inGlass;
      // room behind: floor at the floor line
      float floorY = lowG ? (bV < 0.0 ? mod(bV, pitch) : gy) : yFl;
      vec3 p = vec3(gxm, floorY + off.y, -rec);
      float W = shopG ? bBay : bBay;
      vec3 room = bRoom(p, d, W, shopG && bV > 0.0 ? plinthH - 0.2 : pitch - 0.3, shopG ? 6.0 : 4.0 + 2.0 * bHash(vec2(rid, 2.0)), rid);
      // curtains / blinds / sheers at the glass
      float rc = bHash(vec2(rid, 6.6));
      float yg = (gym + ghh) / (2.0 * ghh);           // 0 bottom .. 1 top of the glass
      if (!shopG) {
        if (rc < 0.25) room = mix(room, vec3(0.62, 0.60, 0.55) * (0.85 + 0.15 * step(0.5, fract(yg * 2.0 * ghh / 0.05))), step(1.0 - 0.3 - 0.6 * bHash(vec2(rid, 8.0)), yg));   // blind
        else if (rc < 0.55) room = mix(room, mix(vec3(0.70, 0.66, 0.58), vec3(0.55, 0.30, 0.25), step(0.8, bHash(vec2(rid, 3.0)))) * (0.85 + 0.15 * sin(gxm * 40.0)), step(ghw * 0.55, abs(gxm)));   // curtains
        else if (rc < 0.75) room = mix(room, vec3(0.75, 0.74, 0.70), 0.55);   // sheer
      } else {
        // displays: bright goods near the front
        // lit shop: warm interior, displays and shelves of goods, a bright ceiling band, lettering on the glass
        float gk = bHash(vec2(rid, 1.0));
        vec3 goods = mix(vec3(0.85, 0.70, 0.52), vec3(0.55, 0.62, 0.75), gk) * (0.55 + 0.6 * bNoise(vec2(gxm * 5.0, gym * 4.0)));
        room = room * vec3(1.6, 1.45, 1.25) + vec3(0.05, 0.04, 0.02);
        room = mix(room, goods, 0.75 * step(gym, -ghh + 1.0) * step(0.3, fract(gxm / 0.9 + gk)));
        room = mix(room, vec3(1.0, 0.95, 0.85), step(ghh - 0.25, gym) * 0.6);
        room = mix(room, vec3(0.95), bBox(gym - ghh * 0.55, 0.07, bWv) * bBox(gxm, ghw * 0.45, wx) * step(0.5, bNoise(vec2(gxm * 9.0, 3.0))) * 0.8);
      }
      // roller shutters (interwar wood slats, post-war metal) / modern textile screens, partly lowered
      float rollP = ePost * 0.7 + eInter * 0.45 * step(0.5, bHash(vec2(bSeed, 4.4))) + eMod * 0.3;
      float roll = shopG ? 0.0 : step(1.0 - rollP, bHash(vec2(rid, 12.0))) * (0.15 + 0.8 * bHash(vec2(rid, 13.0)));
      float rollM = step(1.0 - roll, yg) * step(0.001, roll) * inGlass;
      vec3 rollC = eMod > 0.5 ? bLin(vec3(0.36, 0.36, 0.35)) : ePost > 0.5
                 ? (bHash(vec2(bSeed, 9.0)) < 0.5 ? bLin(vec3(0.74, 0.72, 0.66)) : bLin(vec3(0.62, 0.60, 0.55)))
                 : bLin(vec3(0.50, 0.38, 0.26));
      rollC *= 0.85 + 0.15 * step(0.5, fract(yg * 2.0 * ghh / 0.06));
      // frame + mullions (white painted wood / dark metal for shops)
      float fr = shopG ? 0.04 : 0.035;
      float frm = (1.0 - bBox(gxm, ghw - 0.05, wx)) + (1.0 - bBox(gym, ghh - 0.05, bWv)) + bBox(gxm, fr, wx) * (shopG ? 0.0 : 1.0)
                + (shopG ? bBox(abs(gxm) - ghw * 0.5, 0.03, wx) + bBox(gym + ghh - 0.45, 0.03, bWv) : 0.0)
                + bBox(gym - ghh * 0.4, fr, bWv) * (shopG || bTall > 0.5 ? 0.0 : 1.0);
      frm = clamp(frm, 0.0, 1.0) * inGlass;
      // the room seen through the pane is far dimmer than the facade (lit only through its windows): at 0.55 pale
      // blinds and sheers read as bright as the plaster and whole facades washed out (QA w12 oldtown-19, gare-20)
      // by day a real window is dark from the street, with the sky in its upper part (20 photos, wave 15)
      vec3 refl = mix(vec3(0.03, 0.033, 0.038), bLin(vec3(0.50, 0.58, 0.68)), smoothstep(-ghh * 0.2, ghh * 1.3, gym));
      glassCol = room * 0.15 + refl * 0.13;
      if (shopG) {
        // shop glass reads as glass, not as a pale wall inside an arch (QA w12 flon-12, Lausanne Palace): the lit room
        // dimmed behind the pane, plus the street / sky reflected in it (dark at the foot, sky-blue at the head)
        glassCol = room * 0.30 + refl * 0.18;
      }
      vec3 frC = shopG || eMod > 0.5 ? vec3(0.06, 0.06, 0.065) : ePost > 0.5 ? bLin(vec3(0.62, 0.60, 0.56)) : vec3(0.72, 0.71, 0.68);
      glassCol = mix(glassCol, frC, frm);
      glassCol = mix(glassCol, rollC, rollM * (1.0 - frm));
      // reveal: the side of the opening (stone), in its own shade
      vec3 revCol = (shopG ? wall * 0.6 : surCol * 0.55);
      glassCol = mix(glassCol, revCol, revealA);
      bGlassAmt = inGlass * (1.0 - frm) * (1.0 - rollM) * glassA * rhythm * bNear;
      bHgt += 0.03 * frm;
      // sun in the recess: the glass lies rec behind the wall face, and a point on it is sunlit when its ray to the
      // sun leaves through the opening (head and jamb shadows). Reveal pixels: the jamb facing the sun is lit, the
      // head never, the sill always. The room behind the glass gets no direct sun (it is lit through the window,
      // not by the sun striking the facade): sunlit pale facades keep dark glass and crisp frames (QA w12 oldtown-19)
      float sunVis = 1.0;
#if NUM_DIR_LIGHTS > 0
      vec3 Lw = (vec4(directionalLights[0].direction, 0.0) * viewMatrix).xyz;
      vec3 Ls = vec3(dot(Lw, bTw), Lw.y, dot(Lw, Nw));
      if (Ls.z > 0.02) {
        vec2 sh = Ls.xy * (rec / Ls.z);
        float gLit = bOpening(gxm + sh.x, gym + sh.y, ghw, ghh, wx, bWv, gArch);
        float jamb = step(abs(gym) - ghh, abs(gxm) - ghw);
        float rLit = mix(step(gym, 0.0), step(0.0, -sign(gxm) * Ls.x), jamb);
        sunVis = mix(gLit, rLit, revealA);
      }
#endif
      float rv = glassA * rhythm;
      bSunK = mix(1.0, sunVis, rv);
      bDirK = bSunK * (1.0 - 0.6 * inGlass * (1.0 - frm) * (1.0 - rollM) * rv);
    }
    // ---- composite: detailed (near), simple (mid), averaged (far)
    vec3 det = col;
    det = mix(det, surCol, surround * (1.0 - bStoneM * 0.0));
    det = mix(det, shutCol * louvre, shut * (1.0 - win));
    det = mix(det, wall * 1.1, sillB + lintel * 0.6);
    det = mix(det, surCol * 1.05, ped);
    det = mix(det, signCol, fascia);
    det = mix(det, bLin(vec3(0.14, 0.14, 0.15)), clamp(shopFrame, 0.0, 1.0) * bShop);
    det = mix(det, doorCol * (0.9 + 0.1 * bNoise(vec2(xm * 2.0, gy * 9.0))), door);
    det = mix(det, glassCol, glassA * (1.0 - door));
    bHgt += 0.02 * plJ * clamp(win + gWin + shopWin + glassA + door, 0.0, 1.0);   // no joints across openings
    bHgt += (eInter > 0.5 ? 0.012 : 0.05) * surround + 0.09 * sillB + 0.04 * lintel + 0.025 * shut + 0.06 * fascia - 0.04 * door + 0.08 * ped;
    vec3 simple = mix(col, vec3(0.05, 0.055, 0.06), win + gWin);
    simple = mix(simple, vec3(0.06, 0.06, 0.06), shopWin);
    simple = mix(simple, signCol, fascia);
    simple = mix(simple, doorCol, door);
    float frac = ww * (wh + 0.3 * bBalc) / (bBay * pitch);
    vec3 avg = mix(col, vec3(0.06, 0.065, 0.07), frac * 0.85);
    vec3 nearCol = mix(simple, det, bNear);
    bAlbedo = mix(avg, nearCol, rhythm);
    if (bGlassAmt <= 0.0) bGlassAmt = (win + shopWin + gWin) * rhythm * (1.0 - bNear) * 0.6;
    bHgt *= rhythm;
    // the same soft knee as the plaster, on what the bays add: white frames, sills, blinds and sheers were up to
    // linear 0.75, brighter than the kneed wall, and read as glare on sunlit facades (QA w12 oldtown-19)
    float aL = dot(bAlbedo, vec3(0.2126, 0.7152, 0.0722));
    bAlbedo *= aL > 0.40 ? (0.40 + (aL - 0.40) * 0.3) / aL : 1.0;
  } else {
    if (bStoneM > 0.5) {
      // a retaining structure: a pale coping stone over the ashlar
      float cop = bBelow(dTop, 0.22, bWv), copS = bBox(dTop - 0.27, 0.05, bWv);
      col = mix(col, wall * 1.18, cop) * (1.0 - 0.35 * copS);
      bHgt += 0.07 * cop;
    }
    bAlbedo = col;
  }
  bUseN = uBPbr * bFront * step(bGlassAmt, 0.3);   // glass is flat: the plaster normal map made panes sparkle
  bTanN = bPN.xyz * 2.0 - 1.0;
  bAO *= mix(1.0, bPN.a, uBPbr);
  bRough = mix(0.9, mix(0.75, 1.0, bPRough), uBPbr);
  bRough = mix(bRough, 0.05, bGlassAmt);
} else if (bKind > 2.5 || (bKind > 0.5 && bStoneM > 0.5)) {
  // ================================================================ historic stone (cathedral, châteaux, churches)
  bAlbedo *= mix(1.0, bStone(bUm, bP.y), bIsWall) * mix(vec3(1.0), bPDet, 0.9);
  if (vBM > 0.5 && bFacade < 0.5) {
    // copper-clad spire faces (steep roof faces come through as walls): green patina, darker run-off
    // (these faces have no metres along the wall; measured near by, not from the middle of the map: see the roofs)
    float ua = dot(mod(bP.xz, 64.0), vec2(-bN.z, bN.x));
    float pn = bNoise(vec2(ua * 2.0, bP.y * 0.4));
    float st = bNoise(vec2(ua * 6.0, bP.y * 0.05));
    bAlbedo = mix(bLin(vec3(0.44, 0.64, 0.56)), bLin(vec3(0.30, 0.46, 0.41)), pn) * (1.0 - 0.25 * smoothstep(0.5, 0.9, st));
  } else if (bFacade > 0.5) {
    // weathered molasse: dark rain streaks from the ledges and eaves, green-grey lichen (north faces, low
    // down), lighter / yellow patches, grime and damp at the foot
    float dTop = vBH - bV;
    float sn = bNoise(vec2(bUm * 2.3 + bSeed * 3.0, bP.y * 0.05));
    float sn2 = bNoise(vec2(bUm * 0.7, bP.y * 0.25 + 5.0));
    float streaks = smoothstep(0.45, 0.85, sn) * (0.5 + 0.5 * (1.0 - smoothstep(0.0, 8.0, dTop)));
    float north = 1.0 - smoothstep(-0.6, 0.2, bN.z);              // -z = north
    float lich = smoothstep(0.55, 0.8, bNoise(vec2(bUm, bP.y) * 0.9 + 17.0)) * (0.35 + 0.65 * north)
               * (0.5 + 0.5 * (1.0 - smoothstep(2.0, 12.0, bV)));
    float foot = 1.0 - smoothstep(0.0, 1.6, bV);
    vec3 a = bAlbedo;
    a *= 1.0 - 0.48 * streaks * bIsWall;
    a = mix(a, a * vec3(0.76, 0.86, 0.68), lich * 0.65 * bIsWall);
    a = mix(a, a * vec3(1.1, 1.06, 0.88), smoothstep(0.62, 0.9, sn2) * 0.45 * bIsWall);
    a *= (1.0 - 0.3 * foot) * (0.9 + 0.2 * sn2);
    bAlbedo = a;
    bAO *= 1.0 - 0.3 * foot;
  }
  bUseN = uBPbr * bFront * bIsWall;
  bTanN = bPN.xyz * 2.0 - 1.0;
  bRough = 0.85;
} else if (bKind > 0.5) {
  // ================================================================ plain walls, wall caps, passages
  bAlbedo *= mix(vec3(1.0), bPDet, 0.7);
  if (bFacade > 0.5) {
    // blank side walls get the windowed fronts' weathering (patchy tone, streaks under the eaves, damp foot, a darker
    // base course) and the same plaster knee: a white gable was brighter than its own front (QA w12 ouchy-31, oldtown-19)
    float dTop = vBH - bV;
    float macro = bNoise(vec2(vBU * 0.15, bP.y * 0.12) + bSeed);
    float topStreak = (1.0 - smoothstep(0.0, 4.0, dTop)) * smoothstep(0.35, 0.9, bNoise(vec2(vBU * 3.1 + bSeed * 7.0, bP.y * 0.08)));
    float foot = 1.0 - smoothstep(0.0, 1.2, bV);
    bAlbedo *= (0.92 + 0.12 * macro) * (1.0 - 0.16 * topStreak) * (1.0 - 0.2 * foot);
    bAlbedo = mix(bAlbedo, bAlbedo * vec3(0.80, 0.80, 0.77), bBelow(bV, 0.45, bWv) * step(2.5, vBH));
    float pL = dot(bAlbedo, vec3(0.2126, 0.7152, 0.0722));
    bAlbedo *= pL > 0.40 ? (0.40 + (pL - 0.40) * 0.3) / pL : 1.0;
  }
  if (bFacade < 0.5 && bFlags > 0.5 && bFlags < 1.5 && uBStOn > 0.5) {
    // passage lining: recessed lamps in the ceiling, a tiled dado with a rail on the walls (QA w13 flon-24, stfrancois-19)
    if (bIsWall < 0.5) {
      vec2 lp = (fract(bP.xz / vec2(2.8)) - 0.5) * 2.8;
      float lf = max(fwidth(bP.x), fwidth(bP.z));
      float r = length(lp);
      float ring = bBelow(r, 0.17, lf) , lamp = bBelow(r, 0.13, lf);
      bAlbedo *= 1.0 + 0.5 * (1.0 - smoothstep(0.1, 1.1, r)) * bNear;
      bAlbedo = mix(bAlbedo, vec3(0.05), ring);
      bLamp = lamp;
    } else {
      float h = bP.y - bStreet(bP.xz);
      float w = fwidth(h);
      float along = dot(mod(bP.xz, 16.0), bTw.xz);   // no metres along the wall here: measured near by (see the roofs)
      float dado = bBelow(h, 1.25, w);
      float jt = max(bLines(h / 0.3125, 0.035, w / 0.3125), bLines(along / 0.625, 0.018, fwidth(along) / 0.625));
      bAlbedo = mix(bAlbedo, bAlbedo * 0.62 * (1.0 - 0.3 * jt * bNear), dado);
      bAlbedo = mix(bAlbedo, bLin(vec3(0.20, 0.21, 0.22)), bBox(h - 1.29, 0.04, w));
    }
  }
  bUseN = uBPbr * bFront * bIsWall;
  bTanN = bPN.xyz * 2.0 - 1.0;
  bAO *= 1.0 - 0.3 * (1.0 - smoothstep(0.0, 1.0, bV)) * bFacade;
} else if (bShed > 0.5) {
  // ================================================================ train-shed / platform canopy
  float a = vBU, c = bV;
  vec2 fw = vec2(bWu, bWv);
  float rib = (1.0 - bBox(fract(a / 2.4) - 0.5, 0.5 - 0.09 / 2.4, fw.x / 2.4));
  float band = bBox(fract(c / 11.0) - 0.5, 0.18, fw.y / 11.0);
  float mull = (1.0 - bBox(fract(a / 1.2) - 0.5, 0.5 - 0.03 / 1.2, fw.x / 1.2)) * band;
  float seam = (1.0 - bBox(fract(c / 0.55) - 0.5, 0.42, fw.y / 0.55)) * (1.0 - band) * bNear;
  float fade = 1.0 - smoothstep(0.3, 0.8, fw.x / 2.4);
  vec3 metal = mix(bLin(vec3(0.58, 0.60, 0.62)), bAlbedo, 0.25) * (1.0 - 0.12 * seam);
  vec3 glassR = vec3(0.07, 0.09, 0.11);
  if (!gl_FrontFacing) { metal = bLin(vec3(0.66, 0.67, 0.68)); glassR = bLin(vec3(0.75, 0.80, 0.84)); }
  vec3 shed = mix(metal, glassR, band * (1.0 - mull));
  shed = mix(shed, bLin(vec3(0.30, 0.31, 0.33)), max(rib, mull) * fade);
  vec3 avgShed = mix(metal, glassR, 0.36 * 0.9);
  bAlbedo = mix(avgShed, shed, fade);
  bGlassAmt = band * (1.0 - mull) * fade * bFront;
  bRough = mix(0.5, 0.12, bGlassAmt);
} else {
  // ================================================================ roofs: material + the photo's pattern, tiles
  // metres along the eaves and down the slope. All of this stays inside the branch, walls don't pay for it; a triangle
  // is all roof or all wall, so the derivatives are sound here
  // measured from the building's own corner (roofs.js ORIGIN): bSl is only good to 3e-4, times 1000 m that is two rows of tiles.
  // A flat roof has no direction to speak of: always the same one
  vec2 bSl = abs(bN.y) > 0.9976 ? vec2(0.0, 1.0) : normalize(bN.xz + 1e-6);
  vec2 bO = vBU > 1.0 && vBV < -50.0 ? floor(vec2(vBU, vBV + 100.0) * 100.0 + 0.5) - 2000.0 : vec2(0.0);
  vec2 bUvR = vec2(dot(bP.xz - bO, vec2(-bSl.y, bSl.x)), dot(bP.xz - bO, bSl) / max(abs(bN.y), 0.3));
  if (vBV > -50.0) bUvR.x = vBU;   // chimneys and dormers bring their own
  vec2 bFwR = fwidth(bUvR);
  // ---- orthophoto (roofs): the pixel over the mean of its surroundings
  vec2 bPr = bP.xz + uBLean * vBR;
  vec2 bPrDx = dFdx(bPr), bPrDy = dFdy(bPr);
  vec3 bPat = vec3(1.0);
  if (uBImgOn > 0.5 && bRoof > 0.5 && bRoof < 5.5 && vBR > 0.2 && vBM < 0.5 && gl_FrontFacing) {   // (copper and undersides have a colour of their own)
    vec2 cc = floor((bPr - uBGrid.xy) / uBGrid.z) - uBCell;
    int ci = int(clamp(cc.x, 0.0, 1.0) + 2.0 * clamp(cc.y, 0.0, 1.0));
    vec4 r = uBImgRect[ci];
    vec2 sz = r.zw - r.xy;
    vec2 uv = vec2((bPr.x - r.x) / sz.x, 1.0 - (bPr.y - r.y) / sz.y);
    vec2 gx = vec2(bPrDx.x / sz.x, -bPrDx.y / sz.y), gy = vec2(bPrDy.x / sz.x, -bPrDy.y / sz.y);
    vec2 wx = vec2(5.0 / sz.x, 0.0), wy = vec2(0.0, 5.0 / sz.y);
    vec3 a, b;
    if (ci == 0) { a = textureGrad(uBImg0, uv, gx, gy).rgb; b = textureGrad(uBImg0, uv, wx, wy).rgb; }
    else if (ci == 1) { a = textureGrad(uBImg1, uv, gx, gy).rgb; b = textureGrad(uBImg1, uv, wx, wy).rgb; }
    else if (ci == 2) { a = textureGrad(uBImg2, uv, gx, gy).rgb; b = textureGrad(uBImg2, uv, wx, wy).rgb; }
    else { a = textureGrad(uBImg3, uv, gx, gy).rgb; b = textureGrad(uBImg3, uv, wx, wy).rgb; }
    bPat = clamp(a / max(b, vec3(0.02)), 0.55, 1.6);
  }
  if (vBM > 0.5) {
    // copper spire: green patina, darker run-off streaks
    float ua = bUvR.x;
    float pn = bNoise(vec2(ua * 2.0, bP.y * 0.4));
    float st = bNoise(vec2(ua * 6.0, bP.y * 0.05));
    bAlbedo = mix(bLin(vec3(0.44, 0.64, 0.56)), bLin(vec3(0.30, 0.46, 0.41)), pn) * (1.0 - 0.25 * smoothstep(0.5, 0.9, st));
  } else if (bRoof > 5.5) {
    // ---- parts: chimneys, dormers, skylights
    float str = bNoise(vec2(bUvR.x * 3.0 + bSeed, bP.y * 0.7));
    if (bRoof < 6.5) bAlbedo *= 0.84 + 0.24 * str;                                                    // render, weathered
    else if (bRoof < 7.5) {
      vec2 q = vec2(bUvR.x / 0.26, bP.y / 0.075), fq = fwidth(q);
      float row = floor(q.y), fade = 1.0 - smoothstep(0.4, 0.9, max(fq.x, fq.y));
      float h = bHash(vec2(floor(q.x + 0.5 * mod(row, 2.0)), row));
      bAlbedo *= (1.0 + (h - 0.5) * 0.4 * fade) * (0.88 + 0.2 * str);
      bAlbedo = mix(bAlbedo, bLin(vec3(0.66, 0.63, 0.58)), 0.6 * bLines(q.y, 0.16, fq.y));
    } else if (bRoof < 8.5) bAlbedo *= 0.85 + 0.25 * str;
    else if (bRoof < 9.5) {
      // dormer front: painted timber around one or more casements
      float W = bBay, H = vBB * 0.01, n = max(1.0, floor(W / 1.5)), cw = W / n;
      float x = mod(vBU, cw) - 0.5 * cw, hw = min(0.5 * cw - 0.16, 0.55), hh = min(0.5 * H - 0.14, 0.75);
      float y = vBV - (H - 0.12 - hh);
      float open = bBox(x, hw, bWu) * bBox(y, hh, bWv), pane = bBox(x, hw - 0.05, bWu) * bBox(y, hh - 0.05, bWv);
      float bars = max(bBox(x, 0.03, bWu), max(bBox(y - hh * 0.33, 0.014, bWv), bBox(y + hh * 0.33, 0.014, bWv)));
      vec3 frame = bHash(vec2(bSeed, 4.4)) < 0.75 ? bLin(vec3(0.84, 0.83, 0.80)) : bLin(vec3(0.42, 0.24, 0.20));
      float glass = pane * (1.0 - bars);
      bAlbedo = mix(mix(bAlbedo, frame, open), mix(vec3(0.030, 0.034, 0.040), vec3(0.09, 0.11, 0.13), smoothstep(-hh, hh, y)), glass);
      bGlassAmt = glass * bNear;
    } else if (bRoof < 10.5) bAlbedo *= 0.92 + 0.12 * str;
    else {
      float x = vBU, e = min(bBay * 0.5 - abs(x), vBB * 0.005 - abs(vBV)), f = 1.0 - bBelow(e, 0.07, max(bWu, bWv));
      bAlbedo = mix(bLin(vec3(0.28, 0.27, 0.26)), vec3(0.045, 0.06, 0.085), f);
      bGlassAmt = f * bNear;
    }
    if (bRoof < 7.5 && vBV > -50.0) bAlbedo = mix(bAlbedo, vec3(0.216, 0.195, 0.168), 1.0 - smoothstep(-0.5, 0.5, (-0.11 - vBV) / max(bWv, 0.005)));   // a chimney's cap
    bRough = mix(0.85, 0.12, bGlassAmt);
  } else {
    // ---- the roof itself. Weathering in streaks down the slope and in patches keeps a far roof from looking like paint
    float fwM = max(bFwR.x, bFwR.y), wear = 1.0;
    if (fwM < 2.0) wear += 0.22 * (1.0 - smoothstep(1.2, 2.0, fwM)) * (bNoise(bUvR * vec2(0.55, 0.22) + bSeed) - 0.5);
    if (bFwR.x < 0.34) wear += 0.14 * (1.0 - smoothstep(0.12, 0.34, bFwR.x)) * (bNoise(bUvR * vec2(2.6, 0.35) + bSeed * 3.0) - 0.5);
    bool tiled = bRoof < 1.5;
    float level = roofLevel(bN.y, bRoof);
    bAlbedo *= roofPattern(bPat, level, step(4.5, bRoof)) * mix(wear, 1.0, 0.5 * level);
    bRough = tiled ? 0.88 : bRoof < 2.5 ? 0.62 : bRoof < 3.5 ? 0.5 : 0.92;
    if (bRoof > 0.5 && bRoof < 2.5) {
      if (fwM < 0.24) {   // further away every term below is at its mean
      // plain tiles: 17 cm wide, 15 cm of each showing, half a tile offset from row to row; slates a little larger
      vec2 q = bUvR / (tiled ? vec2(0.17, 0.15) : vec2(0.22, 0.17)), fq = bFwR / (tiled ? vec2(0.17, 0.15) : vec2(0.22, 0.17));
      float row = floor(q.y), qx = q.x + 0.5 * mod(row, 2.0), fade = 1.0 - smoothstep(0.35, 1.0, max(fq.x, fq.y));
      float h = bHash(mod(vec2(floor(qx), row), 512.0));
      // single tiles: replaced ones lighter, burnt or mossy ones darker; more of both on an old (greyish) roof
      float age = tiled ? 1.0 - smoothstep(0.35, 1.1, (bVtx.r - bVtx.b) / max(bVtx.g, 0.02) * 0.5) : 0.4;
      float one = (h - 0.5) * 0.22 + (step(0.93, h) * 0.22 - step(h, 0.07) * 0.14) * (0.5 + 0.7 * age);
      bAlbedo *= 1.0 + one * fade;
      if (tiled) bAlbedo = mix(bAlbedo, bAlbedo * vec3(1.18, 0.96, 0.84), step(0.80, fract(h * 7.3)) * fade * 0.7);
      float gap = bLines(qx, 0.07, fq.x);
      // the lower edge of a row stands 12 mm proud and shades the next one
      bAlbedo *= (1.0 - 0.42 * bLines(q.y, 0.13, fq.y) * (1.0 - smoothstep(0.6, 1.4, fq.y))) * (1.0 - 0.22 * gap * fade);
      // every tile lies a little askew: up to 2 degrees each way, all of it as one. (w17: it used to be a height with a 12 mm jump at
      // each row; the jump fell on single pixels and turned them to the sun or into the shade: grain on every roof against the light)
      vec2 skew = vec2(fract(h * 17.3) - 0.5, h - 0.5) * 0.014 * (1.0 - smoothstep(0.2, 0.5, max(fq.x, fq.y))) * step(abs(bN.y), 0.995);
      bTilt = vec2(dot(dFdx(bUvR), skew), dot(dFdy(bUvR), skew)) / 0.19;
      }
    } else if (bRoof > 2.5 && bRoof < 3.5 || (bRoof > 4.5 && abs(bN.y) < 0.97)) {
      bAlbedo *= 1.0 - 0.3 * bLines(bUvR.x / 0.6, 0.06, bFwR.x / 0.6) * (1.0 - smoothstep(0.3, 1.0, bFwR.x / 0.6));   // standing seams
      if (bRoof > 4.5) bRough = 0.65;
    } else {
      bAlbedo *= bGravel(bP.xz, fwM);
    }
  }
  // underside of an eave / overhang (back face of an outward-wound roof): a plastered / timber soffit
  // in its own shadow: a mid timber / plaster tone and occluded, not a bright paper triangle at the eaves
  // (QA w12 slopes-21, ouchy-19)
  if (!gl_FrontFacing) { bAlbedo = bLin(vec3(0.42, 0.38, 0.33)); bAO *= 0.55; }
}
  // ---- church windows (kinds 2 and 3 with bays, pipeline church_facades): one row of tall leaded windows, pointed (tall
  // bit), round (balcony bit) or square; ext.w = sill | head << 8 (dm over the floor line). Door code: 1 portal + rose,
  // 2 rose, 3 portal, in the middle bay, which is bay 32
  if (bKind > 1.5 && bBay > 0.5 && bFacade > 0.5) {
    float code = floor(vBB + 0.5), y0 = mod(code, 256.0) * 0.1, y1 = floor(code / 256.0) * 0.1;
    float arch = bTall > 0.5 ? 1.0 : bBalc > 0.5 ? 2.0 : 0.0;
    float mid = step(0.5, vBD) * step(abs(floor(vBU) - 32.0), 0.1);
    float rose = mid * step(vBD, 2.5), portal = mid * (1.0 - step(abs(vBD - 2.0), 0.1));
    float x = (fract(vBU) - 0.5) * bBay, wx = bWu * bBay, px = max(wx, bWv);
    float hw = arch < 0.5 ? min(0.12 * bBay, 0.3) : min(0.21 * bBay, 0.72), hh = 0.5 * (y1 - y0), y = bV - y0 - hh;
    // glass 0.35 m behind the wall face: what the eye sees through the opening, the rest is reveal
    vec3 V = normalize(cameraPosition - bP);
    vec2 off = -vec2(dot(V, bTw), V.y) * 0.35 / max(dot(V, bN), 0.2) * bNear;
    float r = min(1.5, 0.3 * bBay), rs = length(vec2(x, bV - y1 - 0.5 - r)), rg = length(vec2(x, bV - y1 - 0.5 - r) + off);
    float win = bOpening(x, y, hw, hh, wx, bWv, arch) * (1.0 - portal);
    float glass = bOpening(x + off.x, y + off.y, hw - 0.05, hh - 0.05, wx, bWv, arch);
    float ring = bBelow(rs, r, px) * rose;
    float sur = max(bOpening(x, y, hw + 0.2, hh + 0.2, wx, bWv, arch) * (1.0 - portal), bBelow(rs, r + 0.25, px) * rose);
    vec2 q = vec2(x, y) + off;
    float lead = max(bLines((q.x + q.y * 0.6) / 0.24, 0.1, px / 0.24), bLines((q.x - q.y * 0.6) / 0.24, 0.1, px / 0.24));
    float bar = max(step(0.55, hw) * bBox(q.x, 0.06, wx), bLines(q.y / 1.1, 0.05, bWv / 1.1));
    vec3 pane = mix(vec3(0.035, 0.042, 0.05), vec3(0.075, 0.06, 0.05), bHash(floor(vec2(q.x + q.y * 0.6, q.x - q.y * 0.6) / 0.24)) * bNear);
    pane = mix(pane, vec3(0.012), lead * 0.7 * bNear);
    vec3 wall = bAlbedo, stone = mix(bAlbedo, bLin(vec3(0.70, 0.685, 0.64)), 0.6);
    bAlbedo = mix(bAlbedo, stone, sur);
    bAlbedo = mix(bAlbedo, mix(wall * 0.45, mix(pane, stone * 0.7, bar), glass), win);
    // rose: eight petals round a hub
    float an = atan(x + off.x, bV - y1 - 0.5 - r + off.y) * 8.0 / 6.2831853, sp = abs(fract(an) - 0.5) * 6.2831853 / 8.0 * rg;
    float tr = max(max(bBelow(rg, 0.2 * r, px) - bBelow(rg, 0.12 * r, px), 1.0 - bBelow(rg, 0.93 * r, px)), bBelow(sp, 0.045, px) * step(0.2 * r, rg));
    bAlbedo = mix(bAlbedo, mix(pane, stone * 0.75, tr), ring);
    // portal: boarded doors in a stone frame, on the street in front of it
    float gD = uBStOn > 0.5 ? bStreet(bP.xz - bTw.xz * x + bN.xz * 0.5) - (bP.y - bV) : 0.0;
    float dy = bV - gD - 1.5, dArch = arch < 0.5 ? 0.0 : arch;
    float door = bOpening(x, dy, 0.9, 1.5, wx, bWv, dArch) * portal, dfr = bOpening(x, dy, 1.25, 1.85, wx, bWv, dArch) * portal;
    bAlbedo = mix(bAlbedo, stone * 0.95, dfr);
    bAlbedo = mix(bAlbedo, bLin(vec3(0.27, 0.18, 0.12)) * (0.8 + 0.2 * step(0.5, fract(x / 0.22))) * (1.0 - 0.6 * bBox(x, 0.015, wx)), door);
    bGlassAmt = max(win * glass * (1.0 - bar), ring * (1.0 - tr)) * 0.5 * bNear;
    bHgt += 0.05 * (max(sur, dfr) - max(max(win, ring), door)) * bNear;
    bUseN *= step(max(win, ring), 0.3);
    bRough = mix(bRough, 0.25, max(win * glass, ring));
  }
diffuseColor.rgb *= bAlbedo;`;

const FRAG_ROUGH = /* glsl */`
roughnessFactor = bRough >= 0.0 ? bRough : mix(roughnessFactor, 0.05, bGlassAmt);`;

// normals: PBR detail map (walls: tangent = along the facade, bitangent = up; roofs: tile rows along the
// eaves) and the relief bump, applied in world space, then back to view space
const FRAG_NORMAL = /* glsl */`
{
  vec3 nW = bN;
  if (bUseN > 0.5) {
    vec3 T, B;
    T = bTw; B = vec3(0.0, 1.0, 0.0);
    vec3 tn = bTanN; tn.xy *= 0.8;
    nW = normalize(T * tn.x + B * tn.y + nW * tn.z);
  }
  if (bKind > 0.5 || bHgt > 0.0 || bTilt != vec2(0.0)) {
    // limit the relief slope to ~0.5 per pixel: a 1-px step otherwise tilts the normal by up to 70 degrees
    // and the 2x2-quad derivatives turn thin features into bright dotted lines
    vec2 dH = vec2(dFdx(bHgt), dFdy(bHgt)) + bTilt;
    float bPx = max(length(bDx), length(bDy));
    // and a step much smaller than a pixel lands in one half of a quad only: zigzag lines along cornices and string
    // courses from about 30 m on, so the relief fades out as the pixels grow
    float bLim = 0.5 * bPx * mix(1.0, 0.12, smoothstep(0.012, 0.045, bPx));
    nW = bBump(bDx, bDy, nW, clamp(dH, -bLim, bLim));
  }
  if (bFront > 0.5) normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
}`;

// eaves, passage ceilings and LOD2 undersides only see the dark ground hemisphere: more indirect light
// there (bounce off the sunlit street); baked AO on the indirect terms
const FRAG_AO = /* glsl */`
{
  float bDown = smoothstep(0.2, 0.9, -bN.y);
  reflectedLight.indirectDiffuse *= bAO * (1.0 + bDown * (bFront > 0.5 ? 0.8 : 0.4));
  reflectedLight.indirectSpecular *= mix(1.0, bAO, 0.7);
  // roofs see the whole sky and their sunlit neighbours, which the ambient light of a street level scene leaves out
  if (bRoof > 0.5) reflectedLight.indirectDiffuse = roofSky(reflectedLight.indirectDiffuse, roofLevel(bN.y, bRoof));
  // back faces of the (single-surface) roofs: a real eave is a slab whose underside the sun hardly reaches
  if (bFront < 0.5) { reflectedLight.directDiffuse *= 0.3; reflectedLight.directSpecular *= 0.3; }
  // facade glass: the sun's glint on a 0.05-rough pane is a blown-out white blob; cap it at about the brightness of
  // sunlit white plaster (directDiffuse / albedo = the sun's irradiance / pi on this pixel)
  if (bGlassAmt > 0.0 && (bKind > 0.5 || bRoof > 5.5)) {
    vec3 bE = reflectedLight.directDiffuse / max(material.diffuseColor, vec3(1e-3));
    reflectedLight.directSpecular = mix(reflectedLight.directSpecular, min(reflectedLight.directSpecular, bE * 0.5), bGlassAmt);
  }
  reflectedLight.indirectDiffuse += vec3(1.0, 0.93, 0.80) * 0.9 * bLamp;
  reflectedLight.directDiffuse *= bDirK;
  reflectedLight.directSpecular *= bSunK;
}`;

/** Uniforms shared by every group's material (PBR arrays, grid). */
export function createSharedUniforms(THREE, grid) {
  return {
    uBPbr: { value: 0 },
    uBAlb: { value: null },
    uBNrm: { value: null },
    uBMean: { value: [new THREE.Vector3(0.5, 0.5, 0.5), new THREE.Vector3(0.5, 0.5, 0.5), new THREE.Vector3(0.5, 0.5, 0.5)] },
    uBScale: { value: [0.4, 0.5, 0.5] },
    uBGrid: { value: new THREE.Vector4(grid.xMin, grid.zMin, grid.chunk, 0) },
  };
}

// Street level + shopfront panel mask for the ground floors (shared by every building material; set once the
// heightfield is known, by the shopfronts layer: setStreetData / setPanelMask). Off until then.
export const STREET_U = {
  uBSt: { value: null }, uBPm: { value: null }, uBStOn: { value: 0 },
  uBStG: { value: [0, 0, 1, 1] }, uBPmG: { value: [0, 0, 1, 1] },
};

/** Street-level texture from the heightfield (every 2nd vertex, 4 m) and an empty 2 m panel mask. -> mask */
export function setStreetData(THREE, renderer, hf) {
  if (!hf?.data || STREET_U.uBStOn.value) return STREET_U.mask || null;
  const W = Math.ceil(hf.cols / 2), H = Math.ceil(hf.rows / 2);
  const d = new Float32Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) d[j * W + i] = hf.data[Math.min(2 * j, hf.rows - 1) * hf.cols + Math.min(2 * i, hf.cols - 1)];
  const t = new THREE.DataTexture(d, W, H, THREE.RedFormat, THREE.FloatType);
  const lin = renderer?.extensions?.has?.('OES_texture_float_linear');
  t.minFilter = t.magFilter = lin ? THREE.LinearFilter : THREE.NearestFilter;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  const MW = hf.cols, MH = hf.rows;
  const m = new THREE.DataTexture(new Uint8Array(MW * MH * 2), MW, MH, THREE.RGFormat, THREE.UnsignedByteType);
  m.minFilter = m.magFilter = THREE.NearestFilter;
  m.generateMipmaps = false;
  m.unpackAlignment = 1;      // 2-byte texels, rows of 2·hf.cols bytes
  m.needsUpdate = true;
  STREET_U.uBSt.value = t;
  STREET_U.uBPm.value = m;
  STREET_U.uBStG.value = [hf.x0, hf.z0, W, H];
  STREET_U.uBPmG.value = [hf.x0 - hf.res / 2, hf.z0 - hf.res / 2, MW, MH];
  STREET_U.uBStOn.value = 1;
  STREET_U.mask = { tex: m, data: m.image.data, x0: hf.x0 - hf.res / 2, z0: hf.z0 - hf.res / 2, W: MW, H: MH, res: hf.res };
  return STREET_U.mask;
}

/** Rasterize wall segments [x0, z0, x1, z1] × n (Float32Array, stride 4; outward = (dz, -dx)) into the panel mask,
 * 1 m in from the ends; each cell keeps the panel's outward heading, so a wall round the corner doesn't match. */
export function setPanelMask(mask, segs, n) {
  if (!mask) return;
  const D = mask.data;
  D.fill(0);
  for (let k = 0; k < n; k++) {
    const x0 = segs[4 * k], z0 = segs[4 * k + 1], x1 = segs[4 * k + 2], z1 = segs[4 * k + 3];
    const L = Math.hypot(x1 - x0, z1 - z0);
    if (L < 1.4) continue;
    const tx = (x1 - x0) / L, tz = (z1 - z0) / L;
    const hd = Math.atan2(tz, tx);   // outward (tz, -tx) = (sin h, -cos h)
    const val = 1 + Math.round((((hd / (2 * Math.PI)) % 1) + 1) % 1 * 253);
    for (let s = Math.min(1.0, L / 2); s <= L - Math.min(1.0, L / 2) + 1e-6; s += 0.5) {
      const x = x0 + tx * s, z = z0 + tz * s;
      const i = Math.floor((x - mask.x0) / mask.res), j = Math.floor((z - mask.z0) / mask.res);
      if (i < 0 || j < 0 || i >= mask.W || j >= mask.H) continue;
      // signed distance of the cell centre from the wall line, along the outward normal (tz, -tx)
      const cx = mask.x0 + (i + 0.5) * mask.res, cz = mask.z0 + (j + 0.5) * mask.res;
      const dc = (cx - x) * tz - (cz - z) * tx;
      if (Math.abs(dc) > 1.27) continue;
      D[2 * (j * mask.W + i)] = val;
      D[2 * (j * mask.W + i) + 1] = 128 + Math.round(dc * 100);
    }
  }
  mask.tex.needsUpdate = true;
}

/**
 * One material per group; all share the program (FACADE_CACHE_KEY) and the `shared` uniforms.
 * `cell` = [cx, cz] of the group's north-west chunk; the group's orthophoto uniforms are returned in
 * material.userData.img (set .value of uBImg0..3 / uBImgRect / uBImgOn / uBLean).
 */
export function createBuildingMaterial(THREE, shared = createSharedUniforms(THREE, { xMin: -1250, zMin: -1500, chunk: 250 }), cell = [0, 0]) {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.88,
    metalness: 0.0,
    flatShading: true,
    side: THREE.DoubleSide, // roof overhangs are single surfaces; keep them visible from below
  });
  // (both sides cast, the lit ones pushed back a little: core/warm.js depthFor)
  mat.name = 'buildings';
  const img = {
    uBImgOn: { value: 0 },
    uBImg0: { value: null }, uBImg1: { value: null }, uBImg2: { value: null }, uBImg3: { value: null },
    uBImgRect: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 1, 1)) },
    uBCell: { value: new THREE.Vector2(cell[0], cell[1]) },
    uBLean: { value: new THREE.Vector2(0, 0) },
  };
  mat.userData.img = img;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared, img, STREET_U);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_HEAD}`)
      // No normal attribute (flat shading uses screen-space derivatives); give the shadow normal-bias
      // a defined direction instead of normalize(vec3(0)) = NaN (diagonal shadow artifacts).
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERT_BODY}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${ROOF_LIGHT}\n${FRAG_HEAD}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${FRAG_COLOR}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${FRAG_ROUGH}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${FRAG_NORMAL}`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>\n${FRAG_AO}`);
  };
  mat.customProgramCacheKey = () => FACADE_CACHE_KEY;
  return mat;
}

/**
 * Load the facade / roof PBR sets (after `ready`) into two DataArrayTextures (core/pbr-arrays.js) and
 * switch the shader to PBR detail.
 */
export async function loadFacadePbr(ctx, shared, loadPbrImages) {
  const imgs = await Promise.all(PBR_SETS.map((s) => loadPbrImages(s)));
  if (imgs.some((i) => !i || !i.albedo || !i.normal || !i.orm)) return null;
  const { albedo, normal } = await pbrArrays(ctx, imgs);
  imgs.forEach((im, k) => {
    const s = im.source || {};
    if (s.meanAlbedoLinear) shared.uBMean.value[k].set(...s.meanAlbedoLinear);
    if (s.sizeM) shared.uBScale.value[k] = 1 / s.sizeM;
  });
  shared.uBAlb.value = albedo;
  shared.uBNrm.value = normal;
  shared.uBPbr.value = 1;
  return { sets: PBR_SETS, bytes: [albedo, normal].reduce((n, t) => n + t.image.width * t.image.height * t.image.depth * 4, 0), textures: [albedo, normal] };
}

/** Decode the ext flags word (shared with tests / tools). */
export function decodeFacadeFlags(f) {
  return {
    bay: (f & 1023) / 100, shop: !!(f & 1024), shed: (f & 6144) === 2048, look: (f & 6144) === 6144, facade: !!(f & 4096), tall: !!(f & 8192),
    balcony: !!(f & 16384), stone: !!(f & 32768),
  };
}

/** Construction eras (ext.z bits 13-15; pipeline ERA_*). */
export const ERAS = ['unknown', 'old', 'belle', 'interwar', 'postwar', 'modern', 'small', 'garage'];

/** Decode ext.z of a facade vertex: { era, doors (1: the bay of a house door), height (m) }. */
export function decodeFacadeExtZ(z) {
  return { era: z >> 13, doors: (z >> 11) & 3, height: (z & 2047) * 0.05 };
}

/** Shutters of a front after a photo (seed >> 3); 0 none. The colours stand in the shader too; pipeline/buildings/looks.py has the same names. */
export const LOOK_SHUTTERS = ['none', 'white', 'grey', 'green', 'brown', 'red', 'blue', 'beige'];

/** Same per-building dimensions as the shader (bDims) / pipeline facade_dims(), by era index. */
export function facadeDims(seed6, tall = false, era = 0, school = false, look = false) {
  if (look) return { pitch: 2.6 + 0.15 * (seed6 % 8), plinth: [3.5, 3.2, 4.3, 3.6, 3.1, 3.8][era] ?? 3.5, module: 1.9 };
  if (school) return { ...facadeDims(seed6, tall, era), ...(era > 3 ? { pitch: 3.5, plinth: 3.8 } : { pitch: 4.0, plinth: 4.4 }) };
  if (tall) return { pitch: 3.8, plinth: 4.4, module: 2.9 };
  const s3 = seed6 >> 3, s1 = seed6 >> 1;
  switch (era) {
    case 1: return { pitch: 2.7 + 0.05 * (seed6 % 5), plinth: 3.0 + 0.1 * (s3 % 5), module: 2.3 + 0.08 * (s1 % 6) };
    case 2: return { pitch: 3.25 + 0.05 * (seed6 % 6), plinth: 4.3 + 0.1 * (s3 % 5), module: 2.6 + 0.1 * (s1 % 5) };
    case 4: return { pitch: 2.75 + 0.03 * (seed6 % 5), plinth: 3.0 + 0.1 * (s3 % 4), module: 2.8 + 0.1 * (s1 % 6) };
    case 5: return { pitch: 3.1 + 0.05 * (seed6 % 5), plinth: 3.6 + 0.1 * (s3 % 5), module: 2.7 + 0.1 * (s1 % 5) };
    case 6: case 7: return { pitch: 3.0, plinth: 3.0, module: 2.6 };
    default: return {
      pitch: 2.95 + 0.05 * (seed6 % 7),
      plinth: 3.4 + 0.1 * (s3 % 6),
      module: 2.6 + 0.08 * (s1 % 6),
    };
  }
}
