// Hedges (grass layer, one instanced draw call). Owner: grass agent.
//
// One instance = one LiDAR hedge segment (aSeg = x0, z0, x1, z1; aDim = height, width, y0, y1), or a plant of a bed (width below 0, see VERT).
// The unit geometry (x 0..1 along the hedge, y 0..1 up, z −0.5..0.5 across) has two parts:
//   body   a lumpy rounded core, up to LEAF_GAP inside the hedge's size, shaded as the dark leafy interior (the gaps)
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
const FULL = [[-0.44, 0], [-0.5, 0.3], [-0.52, 0.6], [-0.47, 0.84], [-0.3, 0.96], [0, 1.0], [0.3, 0.96], [0.47, 0.84], [0.52, 0.6], [0.5, 0.3], [0.44, 0]];

const LEAN = [[-0.46, 0], [-0.5, 0.62], [0, 1.0], [0.5, 0.62], [0.46, 0]];

function profileNormals(PROF) {
  return PROF.map((_, i) => {
    const a = PROF[Math.max(0, i - 1)], b = PROF[Math.min(PROF.length - 1, i + 1)];
    const dz = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dz, dy) || 1;
    return [-dy / l, dz / l]; // outward (z, y)
  });
}

/** Unit hedge geometry: body + leaf cards. aCard = (corner u, corner v, size m, tile); size 0 = body. */
export function hedgeGeometry(THREE, cards = CARDS, rings = RINGS, size = CARD_SIZE, caps = 0.24) {
  const lean = rings === 0, PROF = lean ? LEAN : FULL, pn = profileNormals(PROF);   // rings 0: a far bush, 40 triangles of body
  const pos = [], nor = [], card = [], extra = [], idx = [];
  const push = (p, n, c, e) => { pos.push(...p); nor.push(...n); card.push(...c); extra.push(...e); return pos.length / 3 - 1; };
  // extra rings near the ends: the rounded-off ends need them
  const XS = lean ? [0, 0.18, 0.5, 0.82, 1] : [0, 0.025, 0.06, ...Array.from({ length: rings - 2 }, (_, k) => (k + 1) / (rings - 1)), 0.94, 0.975, 1].sort((a, b) => a - b);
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
  const L = cardLayout(cards, PROF, pn, 0x51ed, size, caps);
  for (let k = 0; k < cards; k++) {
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

const n = (v) => v.toFixed(2);
const NOISE = /* glsl */ `
uint hPcg(uint v) { uint s = v * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
float hH(vec3 c) { ivec3 i = ivec3(floor(c)); return float(hPcg(uint(i.x) + hPcg(uint(i.y) + hPcg(uint(i.z) ^ 0x9e3779b9u)))) * (1.0 / 4294967295.0); }
float hN(vec3 p) {
  vec3 i = floor(p), f = fract(p); vec3 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hH(i), hH(i + vec3(1,0,0)), u.x), mix(hH(i + vec3(0,1,0)), hH(i + vec3(1,1,0)), u.x), u.y),
             mix(mix(hH(i + vec3(0,0,1)), hH(i + vec3(1,0,1)), u.x), mix(hH(i + vec3(0,1,1)), hH(i + vec3(1,1,1)), u.x), u.y), u.z);
}
`;

// atlas tile (trees-foliage, 4 × 3, row 0 at the top) per species and per-card random r
const SPECIES = /* glsl */ `
float hTile(float sp, float r) {
  if (sp < 0.0) return 8.0;                                      // (w29) a single yew or conifer: needles
  if (sp < 0.28) return r < 0.5 ? 0.0 : 3.0;                     // yew (the atlas has no fine needles: small dark leaves)
  if (sp < 0.8) return r < 0.34 ? 0.0 : (r < 0.67 ? 1.0 : 3.0);  // cherry laurel / privet
  return r < 0.5 ? 4.0 : 5.0;                                    // beech
}
// linear albedo multiplier per species: atlas tiles 0/1/3 average (0.10, 0.15, 0.055) → hedge (0.04, 0.068, 0.025)
vec3 hTint(float sp) {
  if (sp < 0.0) return vec3(0.47, 0.53, 0.42);
  if (sp < 0.28) return vec3(0.27, 0.36, 0.42);
  if (sp < 0.8) return vec3(0.4, 0.46, 0.44);
  return vec3(0.5, 0.5, 0.42);
}
`;

/** The core's leaves against those of the cards: out of focus behind, the back and the front layer; and its share of the light that comes through leaves. */
export const CORE = { base: 0.46, back: 0.7, front: 0.95, through: 0.62 };

/** m between the body and the leaf cards over it */
export const LEAF_GAP = 0.14;

/** (w23) A low clipped hedge, box or yew under `full` m, wholly from `low` m on: its leaves lie close on it. As large, as steep and as far out as on a tall
 *  one, single sprigs stood in the air over its top. Shares taken off the gap, the way out, the tilt and the size of a card. */
export const LOW = { low: 0.6, full: 1.2, gap: 0.8, out: 0.9, tilt: 0.72, size: 0.45 };
/** How far (m) the tip of the steepest, largest leaf card stands over the body on top of a hedge `h` m high: the sums of VERT below. */
export function standOff(h, { size = CARD_SIZE[1], tilt = 0.9, out = 0.12 } = {}) {
  const t = Math.min(1, Math.max(0, (h - LOW.low) / (LOW.full - LOW.low))), k = 1 - t * t * (3 - 2 * t), T = tilt * (1 - LOW.tilt * k);
  return Math.min(0.24 * h, LEAF_GAP * (1 - LOW.gap * k)) + out * Math.min(1, Math.max(0.3, h / 0.7)) * (1 - LOW.out * k) + 0.5 * size * (1 - LOW.size * k) * T / Math.hypot(1, T);
}

const VERT = /* glsl */ `
// (w19) aDim.y below 0: a plant of a bed, its kind in the tens: -10 clipped box, -20 rose, -30 shrub, -40 a yew cut to a dome, (w20) -50 yellow and red flowers, -60 yellow perennials, -70 pale grasses, (w29) -80 a spire of a yew, -90 and -100 a hedge cut square, -110 begonias. Knee-high ones have small leaves and lumps
float hWide = aDim.y < 0.0 ? -aDim.y - 10.0 * floor(-aDim.y * 0.1) : aDim.y;
vHedgeKind = aDim.y < 0.0 ? floor(-aDim.y * 0.1) : 0.0;
float hSmall = clamp(aDim.x / 0.7, 0.3, 1.0);
float hLow = vHedgeKind < 1.5 ? 1.0 - smoothstep(${n(LOW.low)}, ${n(LOW.full)}, aDim.x) : 0.0;     // see LOW
vec2 hA = aSeg.xy, hB = aSeg.zw;
vec2 hDir = hB - hA; float hLen = max(length(hDir), 1e-3); hDir /= hLen;
vec2 hSide = vec2(-hDir.y, hDir.x);
vec2 hMid0 = (hA + hB) * 0.5;
vHedgeSp = clamp((hN(vec3(hMid0.x, 7.0, hMid0.y) * 0.04) - 0.25) * 2.0, 0.0, 1.0);
bool hDome = vHedgeKind > 3.5 && vHedgeKind < 4.5; if (hDome) vHedgeSp = -1.0;           // yew
// (w29, props/casino-garden.js) a spire of an upright yew; a hedge of hornbeam cut square, on the ground or as a beam over an opening, which has an underside: the lowest three tenths of the profile
bool hSpire = vHedgeKind > 7.5 && vHedgeKind < 8.5, hTrim = vHedgeKind > 8.5 && vHedgeKind < 10.5, hBeam = hTrim && vHedgeKind > 9.5;
if (hSpire) vHedgeSp = -1.0; if (hTrim) vHedgeSp = 0.9;
vec3 hq = position, hqn = normal;
if (hTrim) {
  float foot = hBeam ? 0.3 : 0.0; bool under = hBeam && position.y < foot, up = position.y > 0.9599;
  hq = under ? vec3(position.x, 0.0, sign(position.z) * 0.5 * position.y / foot) : vec3(position.x, min((position.y - foot) / (0.96 - foot), 1.0), clamp(position.z / 0.6, -0.5, 0.5));
  if (abs(normal.x) < 0.5) hqn = under ? vec3(0.0, -1.0, 0.0) : up && abs(position.z) < 0.299 ? vec3(0.0, 1.0, 0.0) : normalize(vec3(0.0, up ? 0.7 : 0.0, position.z < 0.0 ? -1.0 : 1.0));
}
float isCard = step(0.001, aCard.z);
// height varies along the hedge (uneven trimming, different plants), continuous across segments
vec2 hMid = hA + hDir * (position.x * hLen);
float hVar = 1.0 + (hN(vec3(hMid.x, 0.0, hMid.y) * 0.35) - 0.5) * (hDome || hTrim || hSpire ? 0.04 : 0.3);
float hH0 = aDim.x * hVar;
// the body is the dark interior: a bit smaller than the hedge, the cards make up the outer leaves. (w19) By a hand and a half at most: a quarter less all
// round left half a metre of air under the outer leaves of a tall hedge, and near the camera they were loose bits floating over it.
float core = 1.0, hTip = 1.0;
vec2 hIn = mix(1.0 - min(vec2(0.24), ${LEAF_GAP.toFixed(2)} * (1.0 - ${n(LOW.gap)} * hLow) * (hTrim ? 0.4 : 1.0) / vec2(0.5 * hWide, hH0)), vec2(1.0), isCard);   // across, up
// rounded ends (≈ 35 cm): free ends look clipped, joints between segments overlap and hide it
float endD = min(position.x, 1.0 - position.x) * hLen;
bool hRound = aDim.y < -30.0 && aDim.y > -80.0 && hWide > 1.05;                       // (w19) a free bush of the city: round, its ends as deep as it is half wide
float hOver = hTrim ? 0.0 : hSpire ? 0.75 * hWide : hRound ? 0.6 * hWide : 0.5 * hSmall;
if (hDome) {     // round from above, upright at its foot, closing in to a round top
  float e = 1.0 - clamp(min(position.x, 1.0 - position.x) * (hLen + hOver) / (0.5 * hWide), 0.0, 1.0), y4 = position.y * position.y;
  core *= max(0.3, sqrt(1.0 - e * e)) * (1.0 - 0.34 * y4 * position.y); hH0 *= mix(0.8, 1.0, sqrt(1.0 - e * e));
} else if (hSpire) {     // a slim column, over its last fifth it draws in to a tip as thick as an arm
  float e = 1.0 - clamp(min(position.x, 1.0 - position.x) * 2.0, 0.0, 1.0), y4 = position.y * position.y; y4 *= y4; hTip = 1.0 - 0.7 * y4 * y4;
  core *= max(0.3, sqrt(1.0 - e * e)) * hTip;
} else if (hRound) { float e = 1.0 - clamp(min(position.x, 1.0 - position.x) * (hLen + hOver) / (0.5 * hWide), 0.0, 1.0); core *= max(0.3, sqrt(1.0 - e * e)); }
else if (!hTrim) core *= mix(0.6, 1.0, smoothstep(0.0, 0.45 * hSmall, endD));
float ySurf = hq.y * mix((hDome || hSpire ? 1.0 : core) * hIn.y, 1.0, 1.0 - hq.y);       // feet keep their footprint
float hAlong = position.x * (hLen + hOver) - 0.5 * hOver; if (hDome) hAlong = 0.5 * hLen + (hAlong - 0.5 * hLen) * (1.0 - 0.34 * position.y * position.y * position.y);
if (hSpire) hAlong = 0.5 * hLen + (hAlong - 0.5 * hLen) * hTip * hIn.x;
if (hTrim && hLen < 1.6 && isCard < 0.5) hAlong = 0.5 * hLen + (hAlong - 0.5 * hLen) * (1.0 - 0.28 / hLen);      // (a post of it: free on all four sides)
vec2 hP = hA + hDir * hAlong + hSide * hq.z * hWide * core * hIn.x;
float hY = mix(aDim.z, aDim.w, position.x) + ySurf * hH0 - 0.05;
vec3 hW = vec3(hP.x, hY, hP.y);
vec3 hn = normalize(vec3(hSide.x * hqn.z + hDir.x * hqn.x, hqn.y, hSide.y * hqn.z + hDir.y * hqn.x));
// lumps: 1–2 m bulges and 40 cm knobs; the top is trimmed but never flat
float lump = (hN(hW * 0.9) - 0.5) * 0.42 + (hN(hW * 2.5 + 3.0) - 0.5) * 0.22;
lump *= hDome || hSpire ? 0.3 : hTrim || (vHedgeKind > 0.5 && vHedgeKind < 1.5) ? 0.12 : hSmall;
float feet = smoothstep(0.0, 0.25, hq.y);
hW += hn * lump * feet;
vHedgeLump = lump;
vec3 cardN = hn;
if (isCard > 0.5) {
  // card frame: around the surface normal, tilted by up to ~65°, random roll
  vec3 up0 = abs(hn.y) > 0.9 ? vec3(hDir.x, 0.0, hDir.y) : vec3(0.0, 1.0, 0.0);
  vec3 t1 = normalize(cross(up0, hn)), t2 = cross(hn, t1);
  float hRoll = hSpire ? 0.12 * sin(aCardX.x) : aCardX.x, c = cos(hRoll), s = sin(hRoll);      // (the shoots of an upright yew point up)
  vec3 r1 = t1 * c + t2 * s, r2 = -t1 * s + t2 * c;
  cardN = normalize(hn + r1 * aCardX.y * (hTrim ? 0.55 : 1.0 - ${n(LOW.tilt)} * hLow));
  r2 = normalize(cross(cardN, r1));
  r1 = cross(r2, cardN);
  hW += hn * aCardX.z * hSmall * (hTrim || hSpire ? 0.35 : 1.0 - ${n(LOW.out)} * hLow);
  float hLeaf = hSpire ? min(0.36 * aCard.z, 0.85 * hWide) * (0.4 + 0.6 * hTip) : aCard.z * (hDome ? 0.9 : hTrim ? 0.5 : vHedgeKind > 0.5 ? 0.55 : 1.0 - ${n(LOW.size)} * hLow);
  hW += (r1 * aCard.x * (hSpire ? 0.75 : 1.0) + r2 * aCard.y * (hSpire ? 1.3 : 1.0)) * 0.5 * hLeaf;
  // leaves flutter
  hW += cardN * sin(uTime * 2.3 + dot(hW, vec3(3.1, 1.7, 2.3))) * 0.01;
  vHedgeUv = vec2((aCard.x + 1.0) * 0.5, (aCard.y + 1.0) * 0.5);
  vHedgeTile = aCard.w;
}
hW.xz += vec2(0.7, 0.4) * sin(uTime * 1.3 + hW.x * 0.4 + hW.z * 0.3) * 0.012 * position.y;
vHedgeW = hW;
vHedgeH = hBeam ? 0.35 + 0.65 * hq.y : hq.y;
vHedgeCard = isCard;
vHedgeN = hn;
// lit with the lumpy surface normal (rounded clusters), cards add their own tilt
vec3 objectNormal = normalize(mix(hn, cardN, 0.45));
`;

const LEAF_UV = /* glsl */ `
vec2 hLeafUv(float tile, vec2 uv) {
  return vec2((mod(tile, 4.0) + 0.01 + uv.x * 0.98) / 4.0, (2.0 - floor(tile / 4.0) + 0.01 + uv.y * 0.98) / 3.0);
}
// (w29) a yew cut to a dome has too few cards for shoots of their true length (a hand): each card carries four, every other one turned. gx, gy: how the place on the card changes from
// pixel to pixel, becomes how the place in the picture does (the jump from one shoot to the next must not count)
vec2 hTwigs(vec2 uv, float kind, inout vec2 gx, inout vec2 gy) {
  bool four = kind > 3.5 && kind < 4.5; vec2 k = vec2(0.98 / 4.0, 0.98 / 3.0) * (four ? 2.0 : 1.0); gx *= k; gy *= k;
  if (!four) return uv;
  vec2 c = min(floor(uv * 2.0), 1.0), q = uv * 2.0 - c;
  return mod(c.x + c.y, 2.0) > 0.5 ? vec2(1.0 - q.x, q.y) : q;
}
`;

const FRAG_COLOR = /* glsl */ `
float hl3 = hN(vHedgeW * 1.3 + 9.0);
vec3 leafTint = hTint(vHedgeSp) * mix(vec3(0.86, 0.9, 0.95), vec3(1.08, 1.08, 0.95), hl3);   // per-plant shift
bool hGold = vHedgeKind > 7.5 && vHedgeKind < 8.5;                       // (w29) an upright yew: dark, its young shoots yellow-green, most of them near the tips (photo, aerial photo)
if (hGold) leafTint = mix(vec3(0.4, 0.36, 0.22), vec3(1.55, 1.3, 0.5), smoothstep(0.42, 1.05, vHedgeH + 0.35 * (hl3 - 0.5)));
else if (vHedgeKind > 8.5 && vHedgeKind < 10.5) leafTint *= vec3(1.0, 0.82, 1.1);      // hornbeam
float depthAO = mix(0.55, 1.0, smoothstep(0.0, 0.6, vHedgeH));           // darker, barer bottom
if (vHedgeCard > 0.5) {
  vec4 leaf;
  if (uHasLeaf > 0.5) {
    vec2 gx = dFdx(vHedgeUv), gy = dFdy(vHedgeUv), luv = hTwigs(vHedgeUv, vHedgeKind, gx, gy);
    leaf = textureGrad(uLeaf, hLeafUv(hTile(vHedgeSp, vHedgeTile), luv), gx, gy);
    // keep thin leaves from dissolving with distance (mip alpha)
    vec2 tx = gx * vec2(textureSize(uLeaf, 0)), ty = gy * vec2(textureSize(uLeaf, 0));
    leaf.a *= 1.0 + max(0.0, 0.5 * log2(max(dot(tx, tx), dot(ty, ty)))) * 0.25;
  } else {
    // fallback until the atlas arrives: lumpy blob of leaf noise
    vec2 q = vHedgeUv * 2.0 - 1.0;
    float n = hN(vec3(vHedgeUv * 9.0, vHedgeTile * 7.0));
    leaf = vec4(vec3(0.1, 0.15, 0.055) * (0.6 + 0.8 * n), step(length(q) + (n - 0.5) * 0.7, 0.85));
  }
  bool hLow = vHedgeKind > 10.5, hBed = hLow || (vHedgeKind > 4.5 && vHedgeKind < 7.5);      // flowers of a bed: many, small, each of its own colour; (w29) begonias, 11: red, white and pink over dark leaves
  if ((vHedgeKind > 1.5 && vHedgeKind < 2.5) || hBed) {
    leafTint = !hBed ? vec3(0.62, 0.66, 0.5) : hLow ? vec3(0.62, 0.55, 0.45) : vHedgeKind > 6.5 ? vec3(1.9, 1.25, 1.7) : vec3(0.95, 0.95, 0.6);                  // rose leaves: lighter than a hedge
    if (fract(vHedgeTile * 7.7) < (!hBed ? 0.3 : vHedgeKind > 5.5 && vHedgeKind < 6.5 ? 0.7 * smoothstep(0.45, 0.62, hN(vHedgeW * 0.9)) : 0.55) && vHedgeH > (hBed ? 0.5 : 0.35)) {         // blooms: round, full, one colour per bush
      vec2 q = fract(vHedgeUv * 2.0) * 2.0 - 1.0;
      float d = length(q), h = hH(vec3(floor(vHedgeW.xz * (hBed ? 4.0 : 0.5)), 3.0));
      vec3 bloom = hLow ? (h < 0.5 ? vec3(0.52, 0.03, 0.03) : h < 0.76 ? vec3(0.7, 0.64, 0.58) : vec3(0.6, 0.2, 0.24)) : hBed ? (vHedgeKind > 6.5 ? vec3(0.6, 0.5, 0.3) * (0.75 + 0.5 * h) : vHedgeKind < 5.5 && h > 0.58 ? vec3(0.5, 0.03, 0.02) : vec3(0.75, 0.45, 0.02))
        : h < 0.5 ? vec3(0.74, 0.72, 0.64) : h < 0.72 ? vec3(0.66, 0.26, 0.31) : h < 0.88 ? vec3(0.42, 0.02, 0.03) : vec3(0.72, 0.48, 0.14);
      leaf = vec4(bloom, step(d, 0.62));
      leaf.rgb *= 0.65 + 0.35 * smoothstep(0.1, 0.55, d); leafTint = vec3(1.0);
    }
  }
  if (leaf.a < 0.5) discard;
  diffuseColor.rgb *= leaf.rgb * leafTint * depthAO;
} else {
  // the core, seen through the gaps: leaves in shade, in two depths over more of them out of focus. (w19) Never black: a bush of three metres has too few cards
  // to cover it, and the deep shade between them read as a black lump with bright leaves stuck on
  float fine = hN(vHedgeW * 23.0), knob = hN(vHedgeW * 6.0);
  vec3 hc = (vHedgeSp < 0.0 ? vec3(0.064, 0.106, 0.062) : vec3(0.1, 0.15, 0.055)) * leafTint * (${CORE.base.toFixed(2)} * (0.55 + 0.9 * fine) * (0.7 + 0.6 * knob));
  if (uHasLeaf > 0.5) {
    // side or top, with a ragged border between them; by the face itself, not by its smoothed normal (w20: on shoulders and wild bushes the leaves
    // were laid from above on steep sides and ran down them in streaks)
    // (from the place seen from the camera: right in front of it, map coordinates are too coarse for the difference of two pixels)
    vec3 face = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)) + vec3(0.0, 1e-20, 0.0));
    vec3 w3 = abs((vec4(face, 0.0) * viewMatrix).xyz) + (knob - 0.5) * 0.25;
    vec2 q0 = w3.y > max(w3.x, w3.z) ? vHedgeW.xz : (w3.x > w3.z ? vHedgeW.zy : vHedgeW.xy);
    // (w20) one cluster to a cell, but no lattice: the cells are bent, each layer lies turned another way and its rows are shifted. Upright and straight as
    // they were they showed as rows and columns of bright tufts on every bush
    q0 += (vec2(hN(vHedgeW * 1.4 + 5.0), hN(vHedgeW * 1.4 + 23.0)) - 0.5) * 0.35;
    vec2 qx = dFdx(vHedgeW.xz + vHedgeW.y) * 0.7, qy = dFdy(vHedgeW.xz + vHedgeW.y) * 0.7;
    vec2 tx = qx * vec2(textureSize(uLeaf, 0)), ty = qy * vec2(textureSize(uLeaf, 0));
    float mip = max(0.0, 0.5 * log2(max(dot(tx, tx), dot(ty, ty)))), cover = 0.0;
    for (int k = 1; k >= 0; k--) {
      vec2 q = (k == 0 ? mat2(0.88, 0.47, -0.47, 0.88) * 2.7 : mat2(0.75, -0.66, 0.66, 0.75) * 3.6) * q0;       // clusters of ~37 and ~28 cm, as large as the cards'
      q.x += 7.0 * hH(vec3(floor(q.y), float(k), 41.0));
      vec2 cell = floor(q); float r = hH(vec3(cell, float(k)));
      q = fract(q); if (fract(r * 7.0) > 0.5) q = q.yx; if (fract(r * 13.0) > 0.5) q.x = 1.0 - q.x;   // the same cluster never twice alike
      vec4 l = textureGrad(uLeaf, hLeafUv(hTile(vHedgeSp, r), q), qx, qy);
      l.a *= 1.0 + mip * 0.25;                                   // (as the cards) thin leaves do not dissolve with distance
      hc = mix(hc, l.rgb * leafTint * (k == 0 ? ${CORE.front.toFixed(2)} : ${CORE.back.toFixed(2)}) * (0.75 + 0.5 * knob), smoothstep(0.3, 0.55, l.a));
      cover = max(cover, l.a);
    }
    // seen edge-on the core would draw a smooth outline: it breaks up into leaves there
    if (cover < 0.5 && abs(dot(vHedgeN, normalize(cameraPosition - vHedgeW))) < 0.5) discard;
  }
  diffuseColor.rgb *= hc * depthAO;
}
`;

const VARY = 'varying vec3 vHedgeW;\nvarying float vHedgeH, vHedgeCard, vHedgeTile, vHedgeLump, vHedgeSp, vHedgeKind;\nvarying vec2 vHedgeUv;\nvarying vec3 vHedgeN;\n';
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
  reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.0, 1.15, 0.5) * directionalLights[0].color * (0.04 + 0.18 * pow(toSun, 4.0)) * mix(${CORE.through.toFixed(2)}, 1.0, vHedgeCard);
}
#endif`);
  };
  mat.customProgramCacheKey = () => 'ca-monte-hedge-v19';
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
    vec2 gx = dFdx(vHedgeUv), gy = dFdy(vHedgeUv), luv = hTwigs(vHedgeUv, vHedgeKind, gx, gy);
    float a = uHasLeaf > 0.5 ? textureGrad(uLeaf, hLeafUv(hTile(vHedgeSp, vHedgeTile), luv), gx, gy).a
                             : step(length(vHedgeUv * 2.0 - 1.0), 0.8);
    if (a < 0.5) discard;
  }`);
  };
  mat.customProgramCacheKey = () => 'ca-monte-hedge-depth-v11';
  return mat;
}
