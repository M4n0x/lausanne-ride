// Building material: one MeshStandardMaterial for every wall and roof, patched with a procedural
// facade shader (no textures, no extra draw calls).
//
// Per-vertex inputs (pipeline/buildings, see README "Facades"):
//   aCol  u8 sRGB rgb + info (kind << 6 | seed6): kind 0 roof, 1 wall with windows, 2 plain wall, 3 stone
//   aU    u16 (×0.01): windowed walls: bay units (integer bays per facade, so no window is cut at a corner);
//         other walls: metres along the facade; shed roofs: metres along the shed's long axis
//   aExt  u16 v, u16 flags: v = (metres + 100) × 100: above the facade's street level (walls) or across the
//         shed (shed roofs); flags = bay width cm (bits 0-9) | 1024 shopfront | 2048 shed roof | 4096 facade
//         | 8192 tall (neo-Gothic lancet windows, pitch 3.8 m, plinth 4.4 m, ashlar courses: the châteaux)
//
// Facade layout per building (seed-derived, must match facade_dims() in pipeline/buildings/build.py):
//   ground floor ("plinth") 3.4–3.9 m: darker rusticated stone, a string course on top, small windows and a
//   door, or wide shop windows under a sign fascia where OSM/Overture has a shop or café;
//   upper floors every 2.95–3.25 m: ~1.2 × 1.6 m windows centred in each bay, stone surround, dark reveal,
//   white frame + mullion, sill, optional shutters; glass = dark interior + environment reflection.
// Level of detail: frames / reveals / shutters / joints fade out from 110 to 170 m (no shimmer); the window
// rhythm itself is box-filtered against its pixel footprint and fades to the averaged facade tint once a
// bay gets smaller than a few pixels (the aerial look).

export const FACADE_CACHE_KEY = 'buildings-facade-v2';

const VERT_HEAD = /* glsl */`
attribute vec4 aCol;
attribute float aU;
attribute vec2 aExt;
varying vec4 vBCol;
varying vec3 vBWorld;
varying float vBU;
varying float vBV;
flat varying float vBF;`;

const VERT_BODY = /* glsl */`
vBCol = aCol;
vBU = aU * 0.01;
vBF = aExt.y;
vBV = aExt.x * 0.01 - 100.0;
vBWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;`;

const FRAG_HEAD = /* glsl */`
varying vec4 vBCol;
varying vec3 vBWorld;
varying float vBU;
varying float vBV;
flat varying float vBF;
float bHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
// anti-aliased box: 1 where |d| < h, edge filtered over w (pixel footprint)
float bBox(float d, float h, float w) { return clamp((h - abs(d)) / max(w, 1e-4) + 0.5, 0.0, 1.0); }
// anti-aliased step: 1 where x < e
float bBelow(float x, float e, float w) { return clamp((e - x) / max(w, 1e-4) + 0.5, 0.0, 1.0); }
vec3 bLin(vec3 c) { return c * c; }   // cheap sRGB -> linear for constants
// window opening: rectangle, or (tall = 1) a pointed lancet arch on top (neo-Gothic châteaux)
float bOpening(float x, float y, float hw, float hh, float wx, float wy, float tall) {
  float m = bBox(x, hw, wx) * bBox(y, hh, wy);
  float yc = hh - 1.732 * hw;
  float arch = y < yc ? 1.0 : bBelow(length(vec2(abs(x) + hw, y - yc)), 2.0 * hw, max(wx, wy));
  return m * mix(1.0, arch, tall);
}
// Sandstone courses (~0.45 m) with staggered blocks. Returns albedo multiplier.
float bStone(float u, float v) {
  float row = floor(v / 0.45);
  float col = floor(u / 0.95 + 0.5 * mod(row, 2.0));
  float h = bHash(vec2(row, col));
  vec2 fw = fwidth(vec2(u / 0.95, v / 0.45));
  float fade = 1.0 - smoothstep(0.25, 0.6, max(fw.x, fw.y));
  float joint = (1.0 - bBox(fract(v / 0.45) - 0.5, 0.45, fw.y)) * 0.10 * fade;
  return (0.95 + 0.09 * h * fade) * (1.0 - joint);
}
// glass: dark interior, a little sky gradient, some lit rooms / curtains (env reflection comes from the
// low roughness in the lighting pass)
vec3 bGlass(float lit, float curtain, float y01) {
  vec3 g = mix(vec3(0.022, 0.026, 0.034), vec3(0.05, 0.055, 0.065), y01);
  g = mix(g, vec3(0.16, 0.145, 0.12), curtain * step(y01, 0.55));
  return mix(g, vec3(0.42, 0.30, 0.16), lit);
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
float bTall = floor(bFlags / 8192.0);
vec3 bAlbedo = pow(vBCol.rgb, vec3(2.2));
vec3 bN = normalize(cross(dFdx(vBWorld), dFdy(vBWorld)));
float bIsWall = 1.0 - smoothstep(0.3, 0.4, abs(bN.y));
float bDist = length(vViewPosition);
float bNear = 1.0 - smoothstep(110.0, 170.0, bDist);   // fine detail
float bGlassAmt = 0.0;
float bRough = -1.0;
vec3 bGlow = vec3(0.0);   // lit shop interiors (emissive)
// derivatives up front (outside branches)
float bV = vBV;
float bWv = fwidth(bV);
float bWu = fwidth(vBU);
if (bKind > 0.5 && bKind < 2.5 && bFacade > 0.5) {
  // ---------------------------------------------------------------- plastered facade
  float pitch = bTall > 0.5 ? 3.8 : 2.95 + 0.05 * mod(bSeed, 7.0);
  float plinthH = bTall > 0.5 ? 4.4 : 3.4 + 0.1 * mod(floor(bSeed / 8.0), 6.0);
  float hA = bHash(vec2(bSeed, 3.1));
  float hB = bHash(vec2(bSeed, 7.7));
  vec3 wall = bAlbedo;
  if (bTall > 0.5) wall *= bStone(vBU * max(bBay, 1.0), bV);   // ashlar courses (u in bays -> metres)
  vec3 col = wall;
  float inPl = bBelow(bV, plinthH, bWv);
  // ground-floor stone: darker, cooler, rusticated joints
  vec3 stone = wall * vec3(0.70, 0.70, 0.69);
  float joint = (1.0 - bBox(fract(bV / 0.42) - 0.5, 0.46, bWv / 0.42)) * bNear;
  stone *= 1.0 - 0.16 * joint;
  col = mix(col, stone, inPl);
  // string course on top of the ground floor (lighter ledge + shadow line under it)
  float ledge = bBox(bV - (plinthH + 0.11), 0.11, bWv);
  float shade = bBox(bV - (plinthH - 0.04), 0.05, bWv) * (0.4 + 0.6 * bNear);
  col = mix(col, wall * 1.06, ledge);
  col *= 1.0 - 0.35 * shade;
  // eaves-level shadow band is left to the real shadows
  if (bKind < 1.5 && bBay > 0.5) {
    float bayIdx = floor(vBU);
    float xm = (fract(vBU) - 0.5) * bBay;          // metres from the bay centre
    float wx = bWu * bBay;                          // pixel footprint across the wall, metres
    float rhythm = 1.0 - smoothstep(0.35, 0.9, max(wx, bWv));   // bay smaller than ~3 px -> averaged
    // ---- upper floors
    float ww = bTall > 0.5 ? min(1.15, bBay - 0.8) : min(1.1 + 0.25 * hA, bBay - 0.7);
    float wh = bTall > 0.5 ? pitch - 1.25 : min(1.5 + 0.3 * hB, pitch - 1.15);
    float sillH = bTall > 0.5 ? 0.7 : 0.9;
    float hw = 0.5 * ww, hh = 0.5 * wh;
    float fl = (bV - plinthH) / pitch;
    float flIdx = floor(fl);
    float ym = fract(fl) * pitch - (sillH + hh);      // metres from the window centre
    float up = 1.0 - inPl;
    float win = bOpening(xm, ym, hw, hh, wx, bWv, bTall) * up;
    float surround = bOpening(xm, ym, hw + 0.13, hh + 0.13, wx, bWv, bTall) * up - win;
    float inner = bOpening(xm, ym - 0.03, hw - 0.07, hh - 0.08, wx, bWv, bTall) * up;
    float reveal = win - inner;
    float frame = (bBox(xm, 0.03, wx) + bBox(ym - hh * 0.35, 0.03, bWv)) * inner;
    float sill = bBox(xm, hw + 0.08, wx) * bBox(ym + hh + 0.13, 0.05, bWv) * up;
    float hasShut = step(0.55, bHash(vec2(bSeed, 11.3))) * (1.0 - bTall);
    float sw = min(hw, 0.5 * bBay - hw - 0.12);
    float shut = hasShut * step(0.28, sw) * bBox(abs(xm) - hw - 0.15 - 0.5 * sw, 0.5 * sw, wx) * bBox(ym, hh + 0.04, bWv) * up;
    float hs = bHash(vec2(bSeed, 5.9));
    vec3 shutCol = hs < 0.35 ? vec3(0.13, 0.20, 0.13) : hs < 0.6 ? vec3(0.32, 0.33, 0.31) : hs < 0.8 ? vec3(0.22, 0.20, 0.12) : vec3(0.55, 0.50, 0.42);
    float louvre = 1.0 - 0.3 * (1.0 - bBox(fract(ym / 0.09) - 0.5, 0.35, bWv / 0.09)) * bNear;
    float rnd = bHash(vec2(bayIdx, flIdx) + bSeed * 1.37);
    float lit = step(0.9, rnd) * 0.6;
    float curtain = step(0.75, bHash(vec2(bayIdx * 1.3, flIdx) + bSeed));
    float y01 = clamp(ym / wh + 0.5, 0.0, 1.0);
    vec3 glass = bGlass(lit, curtain, y01);
    // surround: molasse-grey stone frame around the opening
    vec3 surCol = mix(wall, bLin(vec3(0.70, 0.69, 0.62)), 0.55);
    // ---- ground floor: shop windows under a fascia, or small windows + a door
    float gy = bV;
    float shopWin = 0.0, door = 0.0, gWin = 0.0, fascia = 0.0;
    if (bShop > 0.5) {
      shopWin = bBox(xm, 0.5 * bBay - 0.28, wx) * bBox(gy - 0.35 - 0.5 * (plinthH - 1.15), 0.5 * (plinthH - 1.15), bWv);
      fascia = bBox(gy - (plinthH - 0.5), 0.24, bWv);
    } else {
      float isDoor = step(0.8, bHash(vec2(bayIdx, bSeed * 0.7)));
      door = isDoor * bBox(xm, 0.6, wx) * bBox(gy - 1.2, 1.2, bWv);
      gWin = (1.0 - isDoor) * bBox(xm, hw * 0.85, wx) * bBox(gy - 0.5 * (plinthH + 0.6), 0.5 * (plinthH - 1.9), bWv);
    }
    vec3 signCol = bLin(fract(rnd * 7.0) < 0.25 ? vec3(0.16, 0.30, 0.22) : fract(rnd * 7.0) < 0.5 ? vec3(0.42, 0.12, 0.14)
                 : fract(rnd * 7.0) < 0.75 ? vec3(0.13, 0.17, 0.30) : vec3(0.18, 0.18, 0.18));
    // ---- composite: detailed (near), simple (mid), averaged (far)
    vec3 det = col;
    det = mix(det, surCol, surround);
    det = mix(det, shutCol * (louvre), shut * (1.0 - win));
    det = mix(det, wall * 0.42, reveal);
    det = mix(det, glass, inner);
    det = mix(det, vec3(0.80, 0.79, 0.76), frame);
    det = mix(det, wall * 1.1, sill);
    // shop window: dark reflective glass, warm lit interior towards the bottom (displays)
    float sy = clamp((gy - 0.35) / max(plinthH - 1.15, 0.5), 0.0, 1.0);
    vec3 shopLit = vec3(0.30, 0.22, 0.13) * (0.45 + 0.55 * bHash(vec2(bayIdx, 2.0) + bSeed));
    float shopInt = 1.0 - smoothstep(0.15, 0.85, sy);
    vec3 shopGlass = mix(vec3(0.020, 0.022, 0.026), shopLit, shopInt * 0.8);
    det = mix(det, signCol, fascia);
    det = mix(det, bLin(vec3(0.20, 0.20, 0.21)), bBox(xm, 0.5 * bBay - 0.2, wx) * bBox(gy - 0.35 - 0.5 * (plinthH - 1.15), 0.5 * (plinthH - 1.15) + 0.08, bWv) * bShop - shopWin);
    det = mix(det, shopGlass, shopWin);
    det = mix(det, bLin(vec3(0.27, 0.19, 0.13)), door);
    det = mix(det, glass, gWin * (1.0 - door));
    vec3 simple = mix(col, glass, win);
    simple = mix(simple, shopGlass, shopWin);
    simple = mix(simple, signCol, fascia);
    simple = mix(simple, bLin(vec3(0.27, 0.19, 0.13)), door);
    simple = mix(simple, glass, gWin);
    float frac = ww * wh / (bBay * pitch);
    vec3 avg = mix(col, vec3(0.06, 0.065, 0.07), frac * 0.85);
    vec3 nearCol = mix(simple, det, bNear);
    bAlbedo = mix(avg, nearCol, rhythm);
    bGlassAmt = (inner + shopWin + gWin) * rhythm;
    bGlow = shopLit * shopInt * shopWin * rhythm * 0.35;
  } else {
    bAlbedo = col;
  }
} else if (bKind > 2.5) {
  // ---------------------------------------------------------------- historic stone (cathedral, châteaux, churches)
  bAlbedo *= mix(1.0, bStone(vBU, vBWorld.y), bIsWall);
} else if (bKind < 0.5 && bShed > 0.5) {
  // ---------------------------------------------------------------- train-shed / platform canopy
  // ribs across the long axis every 2.4 m, glazed bands along it, standing-seam metal between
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
  bGlassAmt = band * (1.0 - mull) * fade * (gl_FrontFacing ? 1.0 : 0.0);
  bRough = mix(0.5, 0.12, bGlassAmt);
}
if (bKind < 0.5 && bShed < 0.5) {
  // roofs: faint tile/gravel grain so large roofs are not flat colour
  float bG = bHash(floor(vBWorld.xz * 1.7));
  vec2 bFw = fwidth(vBWorld.xz * 1.7);
  bAlbedo *= 1.0 + (bG - 0.5) * 0.08 * (1.0 - smoothstep(0.3, 0.8, max(bFw.x, bFw.y)));
  // underside of an eave / overhang (back face of an outward-wound roof): a plastered / timber soffit,
  // not the tile colour
  if (!gl_FrontFacing) bAlbedo = bLin(vec3(0.80, 0.75, 0.66));
}
diffuseColor.rgb *= bAlbedo;`;

const FRAG_ROUGH = /* glsl */`
roughnessFactor = bRough >= 0.0 ? bRough : mix(roughnessFactor, 0.12, bGlassAmt);`;

// eaves, passage ceilings and LOD2 undersides only see the dark ground hemisphere: fake the bounce light
// off the sunlit street (more for back faces, i.e. surfaces seen from their inner side)
const FRAG_EMISSIVE = /* glsl */`
float bDown = smoothstep(0.2, 0.9, -bN.y);
totalEmissiveRadiance += bAlbedo * bDown * (gl_FrontFacing ? 0.10 : 0.24) + bGlow;`;

export function createBuildingMaterial(THREE) {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.88,
    metalness: 0.0,
    flatShading: true,
    side: THREE.DoubleSide, // roof overhangs are single surfaces; keep them visible from below
  });
  // The pipeline winds every triangle outward (CCW = front): render only back faces into the shadow
  // map so lit facades never shadow themselves (no acne), while buildings still cast full shadows.
  mat.shadowSide = THREE.BackSide;
  mat.name = 'buildings';
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_HEAD}`)
      // No normal attribute (flat shading uses screen-space derivatives); give the shadow normal-bias
      // a defined direction instead of normalize(vec3(0)) = NaN (diagonal shadow artifacts).
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERT_BODY}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG_HEAD}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${FRAG_COLOR}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${FRAG_ROUGH}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${FRAG_EMISSIVE}`);
  };
  mat.customProgramCacheKey = () => FACADE_CACHE_KEY;
  return mat;
}

/** Decode the ext flags word (shared with tests / tools). */
export function decodeFacadeFlags(f) {
  return { bay: (f & 1023) / 100, shop: !!(f & 1024), shed: !!(f & 2048), facade: !!(f & 4096), tall: !!(f & 8192) };
}

/** Same per-building dimensions as the shader / pipeline facade_dims(). */
export function facadeDims(seed6, tall = false) {
  if (tall) return { pitch: 3.8, plinth: 4.4, module: 2.9 };
  return {
    pitch: 2.95 + 0.05 * (seed6 % 7),
    plinth: 3.4 + 0.1 * ((seed6 >> 3) % 6),
    module: 2.6 + 0.08 * ((seed6 >> 1) % 6),
  };
}
