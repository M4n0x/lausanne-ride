// Materials of the Gare hero (browser). Seven: stone, roof, metal, glass, glazing, dark, sign → ≤ 7 draw calls per LOD.
// stone: vertex albedo × facade-molasse grain (CC0, divided by its mean) + procedural courses in the shader (vertex
//   attribute `jt`: 0 smooth, 1 ashlar 0.5 m courses, 2 rusticated 0.62 m with chamfered V joints, 3 granite plinth),
//   per-block tint, joint bevels (derivative bump), soiling near the pavement, streaks.
// roof: roof-tiles set (CC0). glass: canvas atlas (textures.js). glazing: alpha-blended wired glass, casts no shadow.
import { pbrMaps } from '../../core/pbr.js';
import { glazingAtlas, glazingTile, metalTile, signAtlas } from './textures.js';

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
float gh1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float gh2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float gnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(gh2(i), gh2(i + vec2(1, 0)), f.x), mix(gh2(i + vec2(0, 1)), gh2(i + vec2(1, 1)), f.x), f.y);
}
// courses: returns (height 0..-1 at joints, block tint, joint mask)
vec3 gareCourses(vec2 st, float style, float px) {
  if (style < 0.5) return vec3(0.0, 1.0, 0.0);
  bool rustic = style > 1.5 && style < 2.5, granite = style > 2.5;
  float rowH = granite ? 0.78 : (rustic ? 0.62 : 0.5);
  float row = floor(st.y / rowH);
  float fy = st.y - row * rowH;
  float bl = (granite ? 1.9 : (rustic ? 1.55 : 1.2)) * (0.8 + 0.45 * gh1(row + 3.1));
  float sx = st.x + gh1(row + 17.3) * bl;
  float col = floor(sx / bl);
  float fx = sx - col * bl;
  float d = min(min(fx, bl - fx), min(fy, rowH - fy));
  float w = rustic ? 0.045 : (granite ? 0.006 : 0.005);
  float aa = max(px, 0.002);
  float m = 1.0 - smoothstep(w, w + aa, d);
  float h = rustic ? -clamp((0.05 - d) / 0.05, 0.0, 1.0) : -m;
  float tint = 0.93 + 0.12 * gh2(vec2(row, col));
  // fade joints when they get smaller than a pixel
  float fade = 1.0 - smoothstep(0.015, 0.06, px);
  return vec3(h * fade, tint, m * fade);
}
vec3 gareBump(vec3 p, vec3 n, float h) {
  vec3 sx = dFdx(p), sy = dFdy(p);
  float hx = dFdx(h), hy = dFdy(h);
  vec3 r1 = cross(sy, n), r2 = cross(n, sx);
  float det = dot(sx, r1);
  vec3 grad = sign(det) * (hx * r1 + hy * r2);
  return normalize(abs(det) * n - grad);
}
`;

/** (w20) The glass roofs on the square (square.js: vertex attribute jt = 1) are pale and milky: their own colour, four fifths opaque, lit from above on both
 *  sides (the light comes through). The panes of the platform hall keep the dark wired glass of the picture. */
function milkyGlass(m) {
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float jt; varying float vMilk;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMilk = jt;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vMilk;')
      .replace('#include <color_fragment>', '#include <color_fragment>\nif (vMilk > 0.5) diffuseColor = vec4(vColor.rgb * (gl_FrontFacing ? 1.0 : 0.72), 0.8);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (vMilk > 0.5) normal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);');
  };
  m.customProgramCacheKey = () => 'hero-gare-glazing-v2';
}

function stoneShader(m, uniforms) {
  m.onBeforeCompile = (s) => {
    s.uniforms.uGround = uniforms.uGround;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${STONE_VERT_PARS}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vJt = jt; vSt = uv; vWy = position.y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${STONE_FRAG_PARS}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  float gPx = length(fwidth(vSt));
  vec3 gC = gareCourses(vSt, vJt, gPx);
  float gStyle = vJt;
  float gMot = gnoise(vSt * vec2(0.35, 0.5)) * 0.6 + gnoise(vSt * 2.3) * 0.4;
  float gDirt = 1.0 - 0.16 * (1.0 - smoothstep(uGround + 0.2, uGround + 2.2, vWy));
  float gStreak = gStyle > 0.5 ? 1.0 - 0.05 * smoothstep(0.55, 0.9, gnoise(vec2(vSt.x * 2.5, vSt.y * 0.08))) : 1.0;
  float gGran = gStyle > 2.5 ? 0.85 + 0.3 * gh2(floor(vSt * 90.0)) : 1.0;
  diffuseColor.rgb *= gC.y * (0.94 + 0.12 * gMot) * gDirt * gStreak * gGran * (1.0 - 0.28 * gC.z);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, 1.0, 0.5 * gC.z);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  normal = gareBump(-vViewPosition, normal, gC.x * (gStyle > 1.5 && gStyle < 2.5 ? 0.03 : 0.004));');
  };
  m.customProgramCacheKey = () => 'hero-gare-stone';
}

export function createMaterials(ctx) {
  const { THREE } = ctx;
  const uniforms = { uGround: { value: 447.4 } };
  const std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
  const mats = {
    // stone, roofs, window voids and panes are double-sided (shadows as before: back faces): the shell is single-skin,
    // and a camera beside the passages (or under an eave) saw through it into the hollow (visual QA gare-w12-13)
    stone: std({ roughness: 0.86, side: THREE.DoubleSide, shadowSide: THREE.BackSide }),
    roof: std({ roughness: 0.78, side: THREE.DoubleSide, shadowSide: THREE.BackSide }),
    metal: std({ roughness: 0.55, metalness: 0.2, side: THREE.DoubleSide }),
    glass: std({ roughness: 1, metalness: 0.0, side: THREE.DoubleSide, shadowSide: THREE.BackSide }),
    glazing: std({ roughness: 0.18, metalness: 0.0, transparent: true, opacity: 1, depthWrite: false, side: THREE.DoubleSide }),
    dark: std({ roughness: 0.9, side: THREE.DoubleSide, shadowSide: THREE.BackSide }),
    sign: new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.1, alphaTest: 0.5, side: THREE.DoubleSide }),
  };
  stoneShader(mats.stone, uniforms);
  milkyGlass(mats.glazing);
  for (const [k, m] of Object.entries(mats)) m.name = `hero-gare:${k}`;
  const textures = [];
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
    clock = { draw: () => { sa.drawClock(clockTime()); ts.needsUpdate = true; } };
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
  return { mats, uniforms, textures, clock, startPbr };
}

/** The game is set at the golden hour (SKY in sky/index.js): the clock runs from 19:55 at load, at real speed. */
const T0 = typeof performance !== 'undefined' ? performance.now() : 0;
function clockTime() {
  const d = new Date(2026, 5, 20, 19, 55, 0);
  return new Date(d.getTime() + ((typeof performance !== 'undefined' ? performance.now() : 0) - T0));
}
