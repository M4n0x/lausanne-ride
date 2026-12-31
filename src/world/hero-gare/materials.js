// Materials of the Gare hero (browser). Seven: stone, roof, metal, glass, glazing, lit, sign → ≤ 7 draw calls per LOD.
// stone: vertex albedo × facade-molasse grain (CC0, divided by its mean) + procedural courses in the shader (vertex
//   attribute `jt`: 0 smooth, 1 ashlar 0.5 m courses, 2 rusticated 0.62 m with chamfered V joints, 3 granite plinth,
//   4 the stones of an arch, 5 carving from a height picture: hall-carving.js, 6 ashlar of the halls inside, courses of 0.4 m
//   with thin reddish joints, 7 plaster, 8 long courses over open joints with faces combed upright, their v counts the courses, 9 roughcast), per-block tint, joint bevels (derivative bump), soiling near the pavement, streaks.
// metal: sheet with seams (canvas picture), or by `jt` painted iron without them: 2 plain, 1 the edge of the glass roofs with its row of panels, 3 upright ribs; under the
//   platform roofs 4 = boards of 12 cm, 5 = two rows of rivets along the middle of a plate, 6 = trapezoidal sheet with its ribs down the slope, half a metre apart.
// roof: flat tiles drawn in the shader (the roughness of the roof-tiles set, CC0). glass: canvas atlas (textures.js). glazing: alpha-blended wired glass, casts no shadow.
// lit: what shines or carries a picture inside the halls (hall-pictures.js): its own colour, no light falls on it.
// sign: pictures of the sign canvas; where `jt` is over 1 a fence of upright bars on one sheet (barsShader).
import { pbrMaps } from '../../core/pbr.js';
import { glazingAtlas, glazingTile, metalTile, signAtlas } from './textures.js';
import { hallAtlas } from './hall-pictures.js';
import { carvings } from './hall-carving.js';
import { barsShader } from '../../core/bars.js';

const STONE_SET = { set: 'facade-molasse', size: 2.0, mean: [0.531, 0.526, 0.482] };
const ROOF_SET = { set: 'roof-tiles', size: 2.0, mean: [0.2815, 0.1051, 0.0541] };

const STONE_VERT_PARS = /* glsl */`
attribute float jt;
varying float vJt;
varying vec2 vSt;
varying float vWy;
`;
const STONE_FRAG_PARS = /* glsl */`
varying float vJt;
varying vec2 vSt;
varying float vWy;
uniform float uGround;
uniform sampler2D uOrn;
float gh1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float gh2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float gnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(gh2(i), gh2(i + vec2(1, 0)), f.x), mix(gh2(i + vec2(0, 1)), gh2(i + vec2(1, 1)), f.x), f.y);
}
vec2 gBlock, gSlope;                                // the stone the point lies on; rise of the carving to the next pixel (right, up)
// courses: returns (height 0..-1 at joints, block tint, joint mask)
vec3 gareCourses(vec2 st, float style, float px) {
  if (style < 0.5) return vec3(0.0, 1.0, 0.0);
  bool rustic = style > 1.5 && style < 2.5, granite = style > 2.5 && style < 3.5, hall = style > 5.5;
  if (hall) st.y -= 0.12;
  float rowH = granite ? 0.78 : (rustic ? 0.62 : (hall ? 0.4 : 0.5));
  float row = floor(st.y / rowH);
  float fy = st.y - row * rowH;
  float bl = (granite ? 1.9 : (rustic ? 1.55 : (hall ? 1.15 : 1.2))) * (0.8 + 0.45 * gh1(row + 3.1));
  float sx = st.x + gh1(row + 17.3) * bl;
  float col = floor(sx / bl);
  float fx = sx - col * bl;
  float d = min(min(fx, bl - fx), min(fy, rowH - fy));
  float w = rustic ? 0.045 : (hall ? 0.004 : 0.007);
  float aa = max(px, 0.002);
  float m = (1.0 - smoothstep(w, w + aa, d)) * w / (w + 0.5 * aa);          // (a joint thinner than a pixel is a fainter line, not a wider one)
  float h = rustic ? -clamp((0.05 - d) / 0.05, 0.0, 1.0) : -m;
  float tint = (hall ? 0.96 : 0.93) + (hall ? 0.07 : 0.12) * gh2(vec2(row, col)); gBlock = vec2(row, col);
  float fade = 1.0 - smoothstep(rustic ? 0.03 : 0.1, rustic ? 0.09 : 0.25, px);
  return vec3(h * fade, tint, m * fade);
}
// the stones of an arch: st = metres out from its edge (or along the vault), metres along the arch
vec3 gareArch(vec2 st, float px) {
  float row = floor(st.y / 0.43), fy = st.y - row * 0.43, sx = st.x + (st.x < -0.001 ? 0.42 * mod(row, 2.0) : 0.0), col = floor(sx / 0.85), fx = sx - col * 0.85;
  float d = min(min(fx, 0.85 - fx), min(fy, 0.43 - fy)), m = 1.0 - smoothstep(0.006, 0.006 + max(px, 0.002), d), fade = 1.0 - smoothstep(0.015, 0.06, px);
  return vec3(-m * fade, 0.93 + 0.12 * gh2(vec2(row, col)), m * fade);
}
// long courses over open joints, their faces combed upright: st = metres along, courses (a joint where one begins)
vec3 gareBands(vec2 st) {
  vec2 px = fwidth(st); float y = fract(st.y), d = min(y, 1.0 - y) * 0.37, py = max(px.y * 0.37, 0.002), qx = max(px.x, 0.002), row = floor(st.y);
  float joint = (1.0 - smoothstep(0.012, 0.012 + py, d)) * 0.012 / (0.012 + 0.5 * py);
  float bl = 1.15 + 0.5 * gh1(row + 5.1), sx = st.x + gh1(row + 2.3) * bl, col = floor(sx / bl), fx = sx - col * bl;
  float up = (1.0 - smoothstep(0.003, 0.003 + qx, min(fx, bl - fx))) * 0.003 / (0.003 + 0.5 * qx) * step(0.02, d);
  float close = 1.0 - smoothstep(0.003, 0.0095, px.x), comb = 1.0 - smoothstep(0.15, 0.75, 2.0 * abs(fract(st.x * 30.0 + 1.4 * gnoise(vec2(st.x * 5.0, st.y * 2.5))) - 0.5));
  gBlock = vec2(row, col);
  return vec3(-0.55 * joint - 0.12 * comb * close, (0.95 + 0.08 * gh2(gBlock)) * (1.0 - 0.24 * mix(0.45, comb, close)) * (1.0 - 0.62 * joint) * (1.0 - 0.3 * up) * 1.12, 0.0);
}
vec3 gareRough(vec2 st) {
  float px = length(fwidth(st)), n = 0.6 * (gnoise(st * 62.0) - 0.5) * (1.0 - smoothstep(0.004, 0.01, px)) + 0.4 * (gnoise(st * 131.0) - 0.5) * (1.0 - smoothstep(0.002, 0.005, px)) + 0.3 * (gnoise(st * 17.0) - 0.5) * (1.0 - smoothstep(0.014, 0.034, px));
  return vec3(0.28 * n, 1.0 + 0.42 * n, 0.0);
}
vec3 gareStone(vec2 st, float style) {
  vec2 dx = dFdx(st), dy = dFdy(st);
  if (style > 8.5) return gareRough(st);
  if (style > 7.5) return gareBands(st);
  if (style > 6.5) return vec3(0.0, 1.0, 0.0);
  if (style > 4.5 && style < 5.5) {                                               // (the slope from two more points of the picture: differences between pixels go in blocks of 2 x 2)
    float o = textureGrad(uOrn, st, dx, dy).r; gSlope = vec2(textureGrad(uOrn, st + dx, dx, dy).r, textureGrad(uOrn, st + dy, dx, dy).r) - o;
    return vec3(0.0, o < 0.5 ? 0.14 + 1.72 * o : 0.96 + 0.08 * o, 0.0);
  }
  if (style < 3.5 || style > 5.5) return gareCourses(st, style, length(fwidth(st)));
  return gareArch(st, length(fwidth(st)));
}
vec3 gareBump(vec3 p, vec3 n, vec2 h) {
  vec3 sx = dFdx(p), sy = dFdy(p);
  vec3 r1 = cross(sy, n), r2 = cross(n, sx);
  float det = dot(sx, r1);
  if (abs(det) < 0.02 * length(sx) * length(sy)) return n;                        // (seen from the side: no slope to be had)
  vec3 grad = sign(det) * (h.x * r1 + h.y * r2);
  return normalize(abs(det) * n - grad);
}
`;

/** (w20) The glass roofs on the square (square.js: vertex attribute jt = 1) are pale and milky: their own colour, four fifths opaque, lit from above on both
 *  sides (the light comes through). The panes of the platform hall keep the dark wired glass of the picture. (w29) 2 = the old glass roofs before the building:
 *  grey from above, dark from below; 3 = panes of their domes that show the sky from below; 4 = clear panes of doors and screens, up to 4.8 the more dust on them. */
function milkyGlass(m) {
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float jt; varying float vMilk;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMilk = jt;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vMilk;')
      .replace('#include <color_fragment>', '#include <color_fragment>\nif (vMilk > 0.5) diffuseColor = vMilk < 1.5 ? vec4(vColor.rgb * (gl_FrontFacing ? 1.0 : 0.72), 0.8) : vMilk > 3.5 ? vec4(vColor.rgb, 0.16 + max(vMilk - 4.0, 0.0)) : vec4(vColor.rgb * (gl_FrontFacing ? 1.0 : vMilk > 2.5 ? 0.9 : 0.25), 0.94);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (vMilk > 0.5 && vMilk < 3.5 && (vMilk < 1.5 || !gl_FrontFacing)) normal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nif (vMilk > 3.5 || (vMilk > 1.5 && !gl_FrontFacing)) { material.specularColor = vec3(0.0); material.specularF90 = 0.0; }');          // (no mirror image on the side the light does not come from)
  };
  m.customProgramCacheKey = () => 'hero-gare-glazing-v6';
}

/** Colours and directions are read where the pixel lies on the face: at the edge of a narrow one they would otherwise run on far beyond its corners (single white dots). */
function onFace(m) {
  const own = m.onBeforeCompile; m.onBeforeCompile = (s, r) => {
    own.call(m, s, r); for (const [k, part] of [['vertexShader', 'vertex'], ['fragmentShader', 'fragment']]) s[k] = s[k].replace(`#include <color_pars_${part}>`, 'centroid varying vec4 vColor;').replace(`#include <normal_pars_${part}>`, 'centroid varying vec3 vNormal;');
  };
}

function stoneShader(m, uniforms) {
  m.onBeforeCompile = (s) => {
    s.uniforms.uGround = uniforms.uGround; s.uniforms.uOrn = uniforms.uOrn;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${STONE_VERT_PARS}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vJt = jt; vSt = uv; vWy = position.y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${STONE_FRAG_PARS}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  float gStyle = floor(vJt + 0.5);
  gBlock = vec2(0.0); gSlope = vec2(0.0); vec3 gC = gareStone(vSt, gStyle);
  float gHue = gh2(gBlock + 7.7), gPink = step(0.84, gh2(gBlock + 3.3));          // beige, greyish and now and then a pink one
  vec3 gTone = gStyle > 0.5 && gStyle < 1.5 ? mix(mix(vec3(1.035, 0.99, 0.93), vec3(0.965, 1.0, 1.05), gHue), vec3(1.05, 0.945, 0.92), 0.8 * gPink) : gStyle > 5.5 && gStyle < 6.5 ? mix(vec3(1.03, 0.996, 0.95), vec3(0.98, 1.0, 1.03), gHue) * mix(vec3(1.0), vec3(1.02, 0.98, 0.88), 0.8 * gPink) * mix(vec3(1.0), vec3(1.0, 0.8, 0.71), gC.z) : vec3(1.0);
  float gMot = gnoise(vSt * vec2(0.35, 0.5)) * 0.6 + gnoise(vSt * 2.3) * 0.4;
  float gDirt = 1.0 - (gStyle > 5.5 && gStyle < 7.5 ? 0.0 : 0.16) * (1.0 - smoothstep(uGround + 0.2, uGround + 2.2, vWy));
  float gStreak = gStyle > 0.5 && gStyle < 5.5 ? 1.0 - 0.05 * smoothstep(0.55, 0.9, gnoise(vec2(vSt.x * 2.5, vSt.y * 0.08))) : 1.0;
  float gGran = gStyle > 2.5 && gStyle < 3.5 ? 0.85 + 0.3 * gh2(floor(vSt * 90.0)) : 1.0;
  diffuseColor.rgb = vColor.rgb * mix(vec3(1.0), diffuseColor.rgb / max(vColor.rgb, vec3(1e-3)), gStyle > 6.5 ? 0.0 : gStyle > 4.5 ? 0.2 : 0.35);         // (dressed limestone is much calmer than the picture of rough sandstone)
  diffuseColor.rgb *= gTone * gC.y * (gStyle > 6.5 && gStyle < 7.5 ? 1.0 : 0.94 + 0.12 * gMot) * gDirt * gStreak * gGran * (1.0 - (gStyle > 5.5 ? 0.3 : 0.42) * gC.z);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, 1.0, 0.5 * gC.z);')
      .replace('#include <normal_fragment_maps>', '  vec3 gEven = normal;\n#include <normal_fragment_maps>\n  if (gStyle > 7.5) normal = normalize(mix(normal, gEven, 0.65));\n  float gDeep = gC.x * (gStyle > 1.5 && gStyle < 2.5 ? 0.03 : gStyle > 7.5 ? 0.02 : 0.004);\n  normal = gareBump(-vViewPosition, normal, gStyle > 4.5 && gStyle < 5.5 ? gSlope * 0.055 * (1.0 - 2.0 * (vJt - gStyle)) : vec2(dFdx(gDeep), dFdy(gDeep)));');
  };
  m.customProgramCacheKey = () => 'hero-gare-stone-v9';
}

const METAL_FRAG_PARS = /* glsl */`
varying float vMt;
varying vec2 vSt;
float gm1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float gmSoft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(gm1(i), gm1(i + vec2(1.0, 0.0)), f.x), mix(gm1(i + vec2(0.0, 1.0)), gm1(i + vec2(1.0, 1.0)), f.x), f.y); }
// height (0 … 1) of the cast ornament (metres along, metres up): 1 a row of eight-sided panels, 3 upright ribs, 4 boards, 5 rivets, 6 trapezoidal sheet, 7 grating with meshes of 33 mm, 8 chequer plate
float gareIron(vec2 st, float style, float px) {
  if (style > 7.5) { vec2 p = vec2(st.x + st.y, st.x - st.y) * 23.6, c = floor(p), f = fract(p) - 0.5; f = mod(c.x + c.y, 2.0) < 0.5 ? f : f.yx; return mix(0.24, 1.0 - smoothstep(0.55, 1.0, length(f / vec2(0.5, 0.17))), 1.0 - smoothstep(0.006, 0.018, px)); }
  if (style > 6.5) { vec2 q = abs(fract(st * 30.3) - 0.5); float a = 0.02 + 15.0 * px; return mix(0.3, max(smoothstep(0.43 - a, 0.43 + a, q.x), 0.7 * smoothstep(0.45 - a, 0.45 + a, q.y)), 1.0 - smoothstep(0.007, 0.018, px)); }
  if (style > 5.5) { float x = abs(fract(st.x * 2.0) - 0.5); return mix(0.62, 1.0 - smoothstep(0.13, 0.13 + max(0.05, 3.0 * px), x), 1.0 - smoothstep(0.06, 0.2, px)); }
  if (style > 4.5) { vec2 q = vec2(mod(st.x, 0.085) - 0.0425, abs(st.y) - 0.055); float e = min(px / 0.015, 2.0), l = length(q) / 0.015;
    return 0.5 + (0.5 - 0.5 * smoothstep(0.35 - 0.3 * e, 1.0 + 0.5 * e, l) - 0.3 * smoothstep(0.7, 1.1, l) * (1.0 - smoothstep(1.3, 1.9 + 0.6 * e, l))) / (1.0 + 0.7 * e * e) * (1.0 - smoothstep(0.016, 0.026, px)); }
  if (style > 3.5) { float y = min(fract(st.y * 8.333), 1.0 - fract(st.y * 8.333)) * 0.12; return mix(0.9, smoothstep(0.002, 0.007 + px, y), 1.0 - smoothstep(0.01, 0.045, px)); }
  if (style > 2.5) {                                                              // ribs 5 cm apart, over them three fine mouldings
    float rib = mix(0.64, abs(sin(st.x * 62.83)), 1.0 - smoothstep(0.01, 0.035, px)), l = min(abs(st.y - 0.372), abs(st.y - 0.398));
    return st.y < 0.355 && st.y > 0.03 ? rib : 0.72 - 0.62 * (1.0 - smoothstep(0.006, 0.006 + max(px, 0.004), l)) * (0.012 / (0.012 + 0.5 * px));
  }
  vec2 q = abs(vec2(mod(st.x, 0.296) - 0.148, st.y - 0.2));                      // eight-sided panels 21 x 19 cm, a line round each, two fine mouldings above and one below
  float d = max(max(q.x - 0.105, q.y - 0.094), (q.x + q.y - 0.15) * 0.707), w = 0.005 + 0.5 * px, k = 0.005 / w;
  float l = max(1.0 - smoothstep(0.5 * w, 1.5 * w, abs(d)), 0.6 * (1.0 - smoothstep(0.5 * w, 1.5 * w, abs(d - 0.02))));
  l = max(l, 0.8 * (1.0 - smoothstep(0.5 * w, 1.5 * w, min(abs(st.y - 0.045), min(abs(st.y - 0.315), abs(st.y - 0.34))))));
  return (d < 0.0 ? 0.85 : 0.75) - 0.75 * l * min(1.0, 2.0 * k);
}
vec3 gmBump(vec3 p, vec3 n, float h) {
  vec3 sx = dFdx(p), sy = dFdy(p), r1 = cross(sy, n), r2 = cross(n, sx);
  float det = dot(sx, r1); if (abs(det) < 0.02 * length(sx) * length(sy)) return n;      // (a side that looks down, canopy.js under(), has no relief: 0 / 0)
  return normalize(abs(det) * n - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2));
}
`;
/** (w29) Painted iron: its own colour without the seams of the sheet, ornament as relief. */
function ironShader(m) {
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float jt; varying float vMt; varying vec2 vSt;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vMt = jt; vSt = uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${METAL_FRAG_PARS}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  float gMs = floor(vMt + 0.5), gMh = 0.5;
  if (gMs > 0.5) {
    if (gMs < 1.5 || gMs > 2.5) gMh = gareIron(vSt, gMs, length(fwidth(vSt)));
    float gMt = gMs > 3.5 && gMs < 4.5 ? 0.9 + 0.16 * gm1(vec2(floor(vSt.y * 8.333), floor(vSt.x * 0.27 + 0.37 * floor(vSt.y * 8.333)))) : gMs > 7.5 ? 0.78 + 0.44 * gmSoft(vSt * 1.9) : gMs > 5.5 ? 1.0 : 0.93 + 0.12 * gmSoft(vSt * 2.6);          // (every board its own tone)
    diffuseColor.rgb = diffuse * vColor.rgb * gMt * (gMs > 1.5 && gMs < 2.5 ? 1.0 : gMs > 7.5 ? 0.93 + 0.3 * gMh : gMs > 6.5 ? 0.22 + 0.83 * gMh : gMs > 5.5 ? 0.74 + 0.36 * gMh : gMs > 4.5 ? 0.72 + 0.56 * gMh : gMs > 3.5 ? 0.6 + 0.42 * gMh : gMs < 1.5 ? 0.6 + 0.5 * gMh : 0.62 + 0.52 * gMh);
  }`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  if (gMs > 0.5) normal = gmBump(-vViewPosition, normal, gMh * (gMs > 7.5 ? 0.004 : gMs > 6.5 ? 0.0 : gMs > 5.5 ? 0.035 : gMs > 4.5 ? 0.012 : gMs > 3.5 ? 0.004 : gMs > 2.5 ? 0.01 : gMs < 1.5 ? 0.008 : 0.0));');
  };
  m.customProgramCacheKey = () => 'hero-gare-metal-v9';
}

/** (w29) Flat tiles in the place of the picture of round ones: rows of 15.5 cm, 17 cm wide, each second row shifted by a half; a shadow under every row, a gap between
 *  two tiles, every tile its own tone. uv = metres along the eave, metres up the slope. */
function tileShader(m) {
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vSt;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vSt = uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec2 vSt;
float gt1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec3 gareTiles(vec2 st, float px) {                 // height, tone, shadow
  float row = floor(st.y / 0.155), y = st.y / 0.155 - row, x = st.x / 0.17 + 0.5 * mod(row, 2.0), col = floor(x), fx = x - col;
  float near = 1.0 - smoothstep(0.03, 0.12, px), a = max(px / 0.155, 0.02), low = 1.0 - smoothstep(0.07, 0.07 + a, y), gap = 1.0 - smoothstep(0.035, 0.035 + a, min(fx, 1.0 - fx));
  float tone = 0.86 + 0.28 * mix(0.5, gt1(vec2(row, col)), 1.0 - smoothstep(0.08, 0.3, px));
  return vec3((1.0 - 0.75 * y) * near, tone * (0.93 + 0.14 * gt1(floor(st * vec2(0.35, 0.5)))), max(low * 0.55, gap * 0.4) * (0.25 + 0.75 * near));
}
vec3 gtBump(vec3 p, vec3 n, float h) {
  vec3 sx = dFdx(p), sy = dFdy(p), r1 = cross(sy, n), r2 = cross(n, sx);
  float det = dot(sx, r1); if (abs(det) < 0.02 * length(sx) * length(sy)) return n;      // (a side that looks down, canopy.js under(), has no relief: 0 / 0)
  return normalize(abs(det) * n - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2));
}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n  vec3 gT = gareTiles(vSt, length(fwidth(vSt)));\n  diffuseColor.rgb = vColor.rgb * gT.y * (1.0 - gT.z);')
      .replace('#include <normal_fragment_maps>', '\n  normal = gtBump(-vViewPosition, normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0), gT.x * 0.012);');
  };
  m.customProgramCacheKey = () => 'hero-gare-tiles-v3';
}

export function createMaterials(ctx) {
  const { THREE } = ctx;
  const plain = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1); plain.needsUpdate = true;
  const uniforms = { uGround: { value: 447.4 }, uOrn: { value: plain } };
  const std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
  const mats = {
    // stone, roofs, window voids and panes are double-sided (shadows as before: back faces): the shell is single-skin,
    // and a camera beside the passages (or under an eave) saw through it into the hollow (visual QA gare-w12-13)
    stone: std({ roughness: 0.86, normalScale: new THREE.Vector2(0.45, 0.45), side: THREE.DoubleSide, shadowSide: THREE.BackSide }),
    roof: std({ roughness: 0.78, side: THREE.DoubleSide, shadowSide: THREE.BackSide }),
    metal: std({ roughness: 0.55, metalness: 0.2, side: THREE.DoubleSide }),
    glass: std({ roughness: 1, metalness: 0.0, side: THREE.DoubleSide, shadowSide: THREE.BackSide }),
    glazing: std({ roughness: 0.18, metalness: 0.0, transparent: true, opacity: 1, depthWrite: false, side: THREE.DoubleSide }),
    lit: new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, alphaTest: 0.35 }),
    sign: new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, alphaTest: 0.5, alphaToCoverage: true, side: THREE.DoubleSide }),
  };
  stoneShader(mats.stone, uniforms);
  milkyGlass(mats.glazing);
  ironShader(mats.metal);
  tileShader(mats.roof);
  barsShader(mats.sign);
  for (const m of [mats.stone, mats.metal, mats.roof]) onFace(m);
  for (const m of [mats.metal, mats.sign]) m.defines.THIN = '';                                                  // (bars, plates and boards of one sheet: sky/chunks.js)
  for (const [k, m] of Object.entries(mats)) m.name = `hero-gare:${k}`;
  const textures = [plain];
  // canvas textures
  let clock = null;
  if (typeof document !== 'undefined' || typeof OffscreenCanvas !== 'undefined') {
    const ga = glazingAtlas();
    const tc = new THREE.CanvasTexture(ga.color); tc.colorSpace = THREE.SRGBColorSpace; tc.anisotropy = 8;
    const tr = new THREE.CanvasTexture(ga.rough); tr.anisotropy = 8;
    const tg = new THREE.CanvasTexture(ga.glow); tg.colorSpace = THREE.SRGBColorSpace; tg.anisotropy = 8;
    mats.glass.map = tc; mats.glass.roughnessMap = tr;
    mats.glass.emissiveMap = tg; mats.glass.emissive.setRGB(1, 1, 1); mats.glass.emissiveIntensity = 0.55;
    textures.push(tg);
    const gt = new THREE.CanvasTexture(glazingTile()); gt.colorSpace = THREE.SRGBColorSpace;
    gt.wrapS = gt.wrapT = THREE.RepeatWrapping; gt.repeat.set(1 / 0.6, 1 / 1.2); gt.anisotropy = 8;
    mats.glazing.map = gt;
    const mt = new THREE.CanvasTexture(metalTile()); mt.colorSpace = THREE.SRGBColorSpace;
    mt.wrapS = mt.wrapT = THREE.RepeatWrapping; mt.repeat.set(1 / 4, 1 / 4); mt.anisotropy = 8;
    mats.metal.map = mt;
    textures.push(mt);
    const sa = signAtlas();
    sa.drawClock(clockTime());
    const ts = new THREE.CanvasTexture(sa.canvas); ts.colorSpace = THREE.SRGBColorSpace; ts.anisotropy = 8;
    mats.sign.map = ts;
    // every half minute only the dial goes to the graphics card, not the whole atlas
    const td = new THREE.CanvasTexture(sa.dial), at = new THREE.Vector2(0, sa.canvas.height - 256);
    clock = { draw: () => { sa.drawClock(clockTime()); if (ctx.renderer) ctx.renderer.copyTextureToTexture(td, ts, null, at); else ts.needsUpdate = true; }, quays: () => { sa.quays(); ts.needsUpdate = true; } };
    textures.push(tc, tr, gt, ts);
  }
  // CC0 PBR sets (after ready; neutral maps until then)
  const pbr = (m, d) => pbrMaps(ctx, m, d.set, {
    repeat: [1 / d.size, 1 / d.size],
    start: false,
    apply: (r) => {
      if (r.maps.roughnessMap) m.roughness = 1;
      m.color.setRGB(1 / d.mean[0], 1 / d.mean[1], 1 / d.mean[2]);
    },
  });
  const loads = [pbr(mats.stone, STONE_SET), pbr(mats.roof, ROOF_SET)];
  const startPbr = () => { for (const load of loads) load(); };
  /** The pictures of the halls and the signs of the platforms, drawn when the near model is built (before its first frame). */
  const startHalls = () => { if (mats.lit.map || !clock) return; clock.quays(); const t = new THREE.CanvasTexture(hallAtlas()); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; mats.lit.map = t; mats.lit.needsUpdate = true; const o = new THREE.CanvasTexture(carvings()); o.anisotropy = 8; uniforms.uOrn.value = o; textures.push(t, o); };
  return { mats, uniforms, textures, clock, startPbr, startHalls };
}

/** The game is set at the golden hour (SKY in sky/index.js): the clock runs from 19:55 at load, at real speed. */
const T0 = typeof performance !== 'undefined' ? performance.now() : 0;
function clockTime() {
  const d = new Date(2026, 5, 20, 19, 55, 0);
  return new Date(d.getTime() + ((typeof performance !== 'undefined' ? performance.now() : 0) - T0));
}
