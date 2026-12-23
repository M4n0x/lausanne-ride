// Hedges (grass layer, one instanced draw call). Owner: grass agent.
//
// One instance = one LiDAR hedge segment (aSeg = x0, z0, x1, z1; aDim = height, width, y0, y1).
// The unit geometry (x 0..1 along the hedge, y 0..1 up, z −0.5..0.5 across) has two parts:
//   body   a lumpy rounded core, ~85 % of the hedge's size, shaded as the dark leafy interior (the gaps)
//   cards  CARDS alpha-cut leaf-cluster cards scattered over the body surface, pushed out by up to
//          ~15 cm and tilted, sized in metres (never stretched by the segment length); they carry the
//          visible leaves and break the outline. Texture: the trees layer's CC0 leaf atlas
//          (materials/trees-foliage, already loaded for the trees; procedural blobs until it arrives).
// World-space noise (continuous across segments) bulges the body and the cards together, varies the
// trimmed top by ±15 cm and the height along the hedge.
// Species (Lausanne garden hedges, reports/grass/ref/): a slow world-space noise picks one per ~25 m —
// yew (dark needles), cherry laurel / privet (dark glossy green, the most common), beech (lighter, matt).
// Colours are calibrated on street photos: sunlit hedge faces read sRGB ≈ (40, 50, 25), i.e. the leaves are
// ~2× darker than the trees' atlas; laurel and privet are glossy (sky glints), so cards are smoother.
// Shadows: the mesh lives on SHADOW_NEAR_LAYER and casts into the two finest sun cascades with
// hedgeDepthMaterial (same vertex code, cut-out leaves); only the instances within SHADOW_R are drawn there.
import { cardLayout } from './format.js';

export const CARDS = 560;          // leaf cards per segment (segments are ≤ 5 m)
const CARD_SIZE = [0.3, 0.5];     // m: small clusters → 3–5 cm leaves like privet / laurel at street distance
const RINGS = 13;
// rounded, slightly bellied profile (z across, y up), bottom open
const PROF = [[-0.44, 0], [-0.5, 0.3], [-0.52, 0.6], [-0.47, 0.84], [-0.3, 0.96], [0, 1.0], [0.3, 0.96], [0.47, 0.84], [0.52, 0.6], [0.5, 0.3], [0.44, 0]];

function profileNormals() {
  return PROF.map((_, i) => {
    const a = PROF[Math.max(0, i - 1)], b = PROF[Math.min(PROF.length - 1, i + 1)];
    const dz = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dz, dy) || 1;
    return [-dy / l, dz / l]; // outward (z, y)
  });
}

/** Unit hedge geometry: body + leaf cards. aCard = (corner u, corner v, size m, tile); size 0 = body. */
export function hedgeGeometry(THREE) {
  const pn = profileNormals();
  const pos = [], nor = [], card = [], extra = [], idx = [];
  const push = (p, n, c, e) => { pos.push(...p); nor.push(...n); card.push(...c); extra.push(...e); return pos.length / 3 - 1; };
  // extra rings near the ends: the rounded-off ends need them
  const XS = [0, 0.025, 0.06, ...Array.from({ length: RINGS - 2 }, (_, k) => (k + 1) / (RINGS - 1)), 0.94, 0.975, 1].sort((a, b) => a - b);
  for (let r = 0; r < XS.length; r++) {
    const x = XS[r];
    PROF.forEach(([z, y], i) => push([x, y, z], [0, pn[i][1], pn[i][0]], [0, 0, 0, 0], [0, 0, 0, 0]));
  }
  const P = PROF.length;
  for (let r = 0; r < XS.length - 1; r++) for (let i = 0; i < P - 1; i++) {
    const a = r * P + i, b = a + 1, c = a + P, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  for (const [x, nx] of [[0, -1], [1, 1]]) {
    const base = pos.length / 3;
    PROF.forEach(([z, y]) => push([x, y, z], [nx, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]));
    for (let i = 1; i < P - 1; i++) nx < 0 ? idx.push(base, base + i, base + i + 1) : idx.push(base, base + i + 1, base + i);
  }
  // leaf cards on the surface (profile + end caps), sampled by area
  const L = cardLayout(CARDS, PROF, pn, 0x51ed, CARD_SIZE);
  for (let k = 0; k < CARDS; k++) {
    const [x, y, z, nx, ny, nz, size, rot, tilt, out, tile] = L.slice(k * 11, k * 11 + 11);
    const t = tile; // 0..1: the fragment shader picks the species' atlas tile from it
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([cu, cv]) =>
      push([x, y, z], [nx, ny, nz], [cu, cv, size, t], [rot, tilt, out, 0]));
    idx.push(corners[0], corners[1], corners[2], corners[0], corners[2], corners[3]);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aCard', new THREE.Float32BufferAttribute(card, 4));
  g.setAttribute('aCardX', new THREE.Float32BufferAttribute(extra, 4));
  g.setIndex(idx);
  return g;
}

const NOISE = /* glsl */ `
uint hPcg(uint v) { uint s = v * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
float hH(vec3 c) { ivec3 i = ivec3(floor(c)); return float(hPcg(uint(i.x) + hPcg(uint(i.y) + hPcg(uint(i.z) ^ 0x9e3779b9u)))) * (1.0 / 4294967295.0); }
float hN(vec3 p) {
  vec3 i = floor(p), f = fract(p); vec3 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hH(i), hH(i + vec3(1,0,0)), u.x), mix(hH(i + vec3(0,1,0)), hH(i + vec3(1,1,0)), u.x), u.y),
             mix(mix(hH(i + vec3(0,0,1)), hH(i + vec3(1,0,1)), u.x), mix(hH(i + vec3(0,1,1)), hH(i + vec3(1,1,1)), u.x), u.y), u.z);
}
`;

// atlas tile (trees-foliage, 4 × 4, row 0 at the top) per species and per-card random r
const SPECIES = /* glsl */ `
float hTile(float sp, float r) {
  if (sp < 0.28) return r < 0.5 ? 0.0 : 3.0;                     // yew (the atlas has no fine needles: small dark leaves)
  if (sp < 0.8) return r < 0.34 ? 0.0 : (r < 0.67 ? 1.0 : 3.0);  // cherry laurel / privet
  return r < 0.5 ? 4.0 : 5.0;                                    // beech
}
// linear albedo multiplier per species: atlas tiles 0/1/3 average (0.10, 0.15, 0.055) → hedge (0.04, 0.068, 0.025)
vec3 hTint(float sp) {
  if (sp < 0.28) return vec3(0.27, 0.36, 0.42);
  if (sp < 0.8) return vec3(0.4, 0.46, 0.44);
  return vec3(0.5, 0.5, 0.42);
}
`;

const VERT = /* glsl */ `
vec2 hA = aSeg.xy, hB = aSeg.zw;
vec2 hDir = hB - hA; float hLen = max(length(hDir), 1e-3); hDir /= hLen;
vec2 hSide = vec2(-hDir.y, hDir.x);
vec2 hMid0 = (hA + hB) * 0.5;
vHedgeSp = clamp((hN(vec3(hMid0.x, 7.0, hMid0.y) * 0.04) - 0.25) * 2.0, 0.0, 1.0);
float isCard = step(0.001, aCard.z);
// height varies along the hedge (uneven trimming, different plants), continuous across segments
vec2 hMid = hA + hDir * (position.x * hLen);
float hVar = 1.0 + (hN(vec3(hMid.x, 0.0, hMid.y) * 0.35) - 0.5) * 0.3;
float hH0 = aDim.x * hVar;
// the body is the dark interior: a bit smaller than the hedge, the cards make up the outer leaves
float core = mix(0.8, 1.0, isCard);
// rounded ends (≈ 35 cm): free ends look clipped, joints between segments overlap and hide it
float endD = min(position.x, 1.0 - position.x) * hLen;
core *= mix(0.6, 1.0, smoothstep(0.0, 0.45, endD));
float ySurf = position.y * mix(core, 1.0, 1.0 - position.y);       // feet keep their footprint
vec2 hP = hA + hDir * (position.x * (hLen + 0.5) - 0.25) + hSide * position.z * aDim.y * core;
float hY = mix(aDim.z, aDim.w, position.x) + ySurf * hH0 - 0.05;
vec3 hW = vec3(hP.x, hY, hP.y);
vec3 hn = normalize(vec3(hSide.x * normal.z + hDir.x * normal.x, normal.y, hSide.y * normal.z + hDir.y * normal.x));
// lumps: 1–2 m bulges and 40 cm knobs; the top is trimmed but never flat
float lump = (hN(hW * 0.9) - 0.5) * 0.42 + (hN(hW * 2.5 + 3.0) - 0.5) * 0.22;
float feet = smoothstep(0.0, 0.25, position.y);
hW += hn * lump * feet;
vHedgeLump = lump;
vec3 cardN = hn;
if (isCard > 0.5) {
  // card frame: around the surface normal, tilted by up to ~65°, random roll
  vec3 up0 = abs(hn.y) > 0.9 ? vec3(hDir.x, 0.0, hDir.y) : vec3(0.0, 1.0, 0.0);
  vec3 t1 = normalize(cross(up0, hn)), t2 = cross(hn, t1);
  float c = cos(aCardX.x), s = sin(aCardX.x);
  vec3 r1 = t1 * c + t2 * s, r2 = -t1 * s + t2 * c;
  cardN = normalize(hn + r1 * aCardX.y);
  r2 = normalize(cross(cardN, r1));
  r1 = cross(r2, cardN);
  hW += hn * aCardX.z;
  hW += (r1 * aCard.x + r2 * aCard.y) * aCard.z * 0.5;
  // leaves flutter
  hW += cardN * sin(uTime * 2.3 + dot(hW, vec3(3.1, 1.7, 2.3))) * 0.01;
  vHedgeUv = vec2((aCard.x + 1.0) * 0.5, (aCard.y + 1.0) * 0.5);
  vHedgeTile = aCard.w;
}
hW.xz += vec2(0.7, 0.4) * sin(uTime * 1.3 + hW.x * 0.4 + hW.z * 0.3) * 0.012 * position.y;
vHedgeW = hW;
vHedgeH = position.y;
vHedgeCard = isCard;
vHedgeN = hn;
// lit with the lumpy surface normal (rounded clusters), cards add their own tilt
vec3 objectNormal = normalize(mix(hn, cardN, 0.45));
`;

const LEAF_UV = /* glsl */ `
vec2 hLeafUv(float tile, vec2 uv) {
  return vec2((mod(tile, 4.0) + 0.01 + uv.x * 0.98) / 4.0, (3.0 - floor(tile / 4.0) + 0.01 + uv.y * 0.98) / 4.0);
}
`;

const FRAG_COLOR = /* glsl */ `
float hl3 = hN(vHedgeW * 1.3 + 9.0);
vec3 leafTint = hTint(vHedgeSp) * mix(vec3(0.86, 0.9, 0.95), vec3(1.08, 1.08, 0.95), hl3);   // per-plant shift
float depthAO = mix(0.55, 1.0, smoothstep(0.0, 0.6, vHedgeH));           // darker, barer bottom
if (vHedgeCard > 0.5) {
  vec4 leaf;
  if (uHasLeaf > 0.5) {
    vec2 tuv = hLeafUv(hTile(vHedgeSp, vHedgeTile), vHedgeUv);
    leaf = texture2D(uLeaf, tuv);
    // keep thin leaves from dissolving with distance (mip alpha)
    vec2 texel = tuv * vec2(textureSize(uLeaf, 0));
    float mip = max(0.0, 0.5 * log2(max(dot(dFdx(texel), dFdx(texel)), dot(dFdy(texel), dFdy(texel)))));
    leaf.a *= 1.0 + mip * 0.25;
  } else {
    // fallback until the atlas arrives: lumpy blob of leaf noise
    vec2 q = vHedgeUv * 2.0 - 1.0;
    float n = hN(vec3(vHedgeUv * 9.0, vHedgeTile * 7.0));
    leaf = vec4(vec3(0.1, 0.15, 0.055) * (0.6 + 0.8 * n), step(length(q) + (n - 0.5) * 0.7, 0.85));
  }
  if (leaf.a < 0.5) discard;
  diffuseColor.rgb *= leaf.rgb * leafTint * depthAO;
} else {
  // the core: leaves too (the same atlas, triplanar, 0.8 m per tile), deep shade where the atlas is empty
  // the core is seen through the gaps: inner leaves in shade, dappled at two scales, never a flat shell
  float hl1 = hN(vHedgeW * 11.0) * 0.6 + hN(vHedgeW * 31.0 + 5.0) * 0.4;
  vec3 hc = vec3(0.045, 0.075, 0.026) * (0.6 + 1.1 * hl1 * hl1);
  if (uHasLeaf > 0.5) {
    vec3 w3 = pow(abs(vHedgeN), vec3(3.0)); w3 /= (w3.x + w3.y + w3.z);
    vec3 p = vHedgeW / 0.4;
    vec4 acc = vec4(0.0);
    vec2 pl[3]; pl[0] = p.zy; pl[1] = p.xz; pl[2] = p.xy;
    float wt[3]; wt[0] = w3.x; wt[1] = w3.y; wt[2] = w3.z;
    for (int k = 0; k < 3; k++) {
      if (wt[k] < 0.05) continue;
      vec2 f = fract(pl[k]);
      vec2 tuv = hLeafUv(hTile(vHedgeSp, hH(vec3(floor(pl[k]), float(k)))), f);
      acc += wt[k] * textureGrad(uLeaf, tuv, dFdx(pl[k]) * 0.24, dFdy(pl[k]) * 0.24);
    }
    hc = mix(hc, acc.rgb * leafTint * 1.15, smoothstep(0.1, 0.35, acc.a));
  }
  hc *= mix(0.75, 1.0, smoothstep(-0.15, 0.15, vHedgeLump)) * (0.55 + 0.9 * hN(vHedgeW * 5.0 + 2.0)); // mottle: clumps of leaves, not a smooth blob
  diffuseColor.rgb *= hc * depthAO;
}
`;

const VARY = 'varying vec3 vHedgeW;\nvarying float vHedgeH, vHedgeCard, vHedgeTile, vHedgeLump, vHedgeSp;\nvarying vec2 vHedgeUv;\nvarying vec3 vHedgeN;\n';
const VERT_HEAD = `#include <common>
attribute vec4 aSeg, aDim, aCard, aCardX;
uniform float uTime;
${VARY}${NOISE}`;

export function makeHedgeMaterial(THREE, u) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75, metalness: 0, side: THREE.DoubleSide });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);
    const vary = VARY;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', VERT_HEAD)
      .replace('#include <beginnormal_vertex>', `vHedgeUv = vec2(0.0); vHedgeTile = 0.0;\n${VERT}`)
      .replace('#include <begin_vertex>', 'vec3 transformed = hW;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform sampler2D uLeaf;\nuniform float uHasLeaf;\n${vary}${NOISE}${SPECIES}${LEAF_UV}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${FRAG_COLOR}`)
      // laurel / privet leaves are glossy (sky glints like the photos), yew and beech matt; the core is deep shade
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vHedgeCard > 0.5 ? (vHedgeSp > 0.28 && vHedgeSp < 0.8 ? 0.62 : 0.78) : 0.95;')
      // both faces of a card lit like its outward side (no black backs)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
// leaves are small, curled and partly shaded by each other: a smooth-surface specular lobe over a whole
// card blows sunlit hedge tops out to white (visual QA slopes-09); keep a modest glint only
reflectedLight.directSpecular *= 0.35;
reflectedLight.indirectSpecular *= 0.5;
#if NUM_DIR_LIGHTS > 0
{
  // light through the outer leaves when looking towards the sun
  float toSun = saturate(dot(-geometryViewDir, directionalLights[0].direction));
  reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.0, 1.15, 0.5) * directionalLights[0].color * (0.04 + 0.18 * pow(toSun, 4.0)) * vHedgeCard;
}
#endif`);
  };
  mat.customProgramCacheKey = () => 'ca-monte-hedge-v5';
  return mat;
}

/** Shadow depth for the hedges: same vertex code; leaf cards cut out by the atlas alpha (dappled edges). */
export function makeHedgeDepthMaterial(THREE, u) {
  const mat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', VERT_HEAD)
      .replace('#include <begin_vertex>', `vHedgeUv = vec2(0.0); vHedgeTile = 0.0;\n${VERT}\nvec3 transformed = hW;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform sampler2D uLeaf;\nuniform float uHasLeaf;\n${VARY}${NOISE}${SPECIES}${LEAF_UV}`)
      .replace('void main() {', `void main() {
  if (vHedgeCard > 0.5) {
    float a = uHasLeaf > 0.5 ? texture2D(uLeaf, hLeafUv(hTile(vHedgeSp, vHedgeTile), vHedgeUv)).a
                             : step(length(vHedgeUv * 2.0 - 1.0), 0.8);
    if (a < 0.5) discard;
  }`);
  };
  mat.customProgramCacheKey = () => 'ca-monte-hedge-depth-v1';
  return mat;
}
