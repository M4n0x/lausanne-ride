// Roads layer — streets, paths, squares, steps, curbs, markings and bridges. Owner: roads agent.
//
// Data (public/data/roads/, built by pipeline/roads/build_roads.py):
//   roads.json    ARCHITECTURE §6 — also exposed as ctx.roads for HUD / robot / docks
//   render.json   render hints (footways inside squares, lift/elevator bridge stubs)
//   bridges.json  bridge structures (deck stations, piers, arches) + collision decks
//   areas.bin.gz  paved squares pre-triangulated on the 2 m terrain grid
// Geometry is generated here (src/world/roads/build.js, pure JS) in time-sliced batches.
//
// Look (Wave 5, photoreal): CC0 PBR sets (public/data/materials/road-*, Poly Haven; pipeline/roads/
// materials.py) packed into two texture arrays after `ready` — albedo + roughness (1024²) and
// normal + AO (512²) — sampled with world-space planar / dominant-axis projection, real tile sizes,
// albedo calibrated to real-world values (asphalt ≈ 0.085). Until they arrive: flat calibrated colours.
// Breaking repetition: stochastic tile offsets (asphalt, gravel), two octaves of macro variation.
// Asphalt: lighter polished wheel tracks per lane (where the survey has the lanes: build.js laneCode), darker
// patches, sealed cracks, a sett gutter where a curb runs alongside, dirt toward the edges. Markings: Swiss white lines / yellow crossings, worn paint
// with the asphalt showing through. Curbs: granite kerb geometry (0.13 m) where sidewalks or squares
// meet carriageways (ctx.roads.curbs = kerb lines for the traffic layer). Drains and manholes: two
// instanced decal meshes (procedural cast-iron textures, our own work).
//
// Render cost: ONE material for all road geometry (kind per vertex: attribute rmat, + 16 / 32: setts along the
// right / left kerb), merged into
// TILES_X × TILES_Z spatial tiles (≤ 12 draw calls) + 2 decal draws. Each tile's index is ordered base
// first, detail last (steps, curbs, markings): beyond DETAIL_DIST from the tile the draw range stops
// before the detail. Ground-hugging geometry pulls its vertices toward the camera in view space
// (distance-proportional depth bias, per-vertex level) so roads never z-fight with the terrain LODs
// or with each other. Shadows: receive only.
import { turn } from '../../core/upload.js';
import { buildRoads, decodeAreas } from './build.js';
import { loadPbrImages } from '../../core/pbr.js';

const BIAS = 0.0011;          // view-space pull at level 0 (fraction of distance)
// The ground tiles lie on the heightfield (build.js OFF = 0: tyres, feet and wheels stand on it). They win
// against the terrain mesh by depth offset instead of a lift: -4 ≈ 4 px of the surface's own depth slope,
// i.e. a few cm of draping mismatch near the camera; things standing on the road lose ~4 px at the contact.
const GROUND_OFFSET = -4;
const BIAS_PER_LEVEL = 0.6;   // extra pull per level, relative to BIAS (0.32 lost to a few cm of draping mismatch between overlapping ways: QA w11 stfrancois-08, slopes-12)

// rmat = kind: 0 asphalt, 1 sidewalk (concrete pavers), 2 gravel, 3 setts, 4 granite steps, 5 wood,
// 6 granite curb, 7 markings (paint over asphalt), 8 bridge structure (vertex colour + stone detail, no bias)
// 9 ashlar (bridge stone), 10 concrete (bridge), 11 painted steel, 12 cast-iron balustrade (own mesh: discard),
// 13 stone slabs (squares: procedural courses, granite grain; info.x = course direction)
const KIND = { asphalt: 0, sidewalk: 1, gravel: 2, pavers: 3, steps: 4, wood: 5, curb: 6, markings: 7, structure: 8,
  ashlar: 9, concrete: 10, steel: 11, iron: 12, slabs: 13 };
const ORDER = ['structure', 'ashlar', 'concrete', 'steel', 'asphalt', 'sidewalk', 'gravel', 'pavers', 'slabs', 'wood', 'steps', 'curb', 'markings'];
const DETAIL = new Set(['steps', 'curb', 'markings']);
// bridge bodies are one mesh of their own that casts shadows (QA w9 stfrancois-15: car shadows fell through
// the Bessières deck onto the arch); the ground tiles only receive
const STRUCT = ['structure', 'ashlar', 'concrete', 'steel'];
const GROUND_ORDER = ORDER.filter((g) => !STRUCT.includes(g));
// texture layers (sets) and their calibration
const SETS = ['road-asphalt', 'road-pavers', 'road-gravel', 'road-setts', 'road-granite', 'road-wood', 'road-dressed', 'road-concrete'];
const TILE_M = [2.08, 1.8, 2.25, 1.4, 4.6, 2.0, 3.0, 2.71];          // metres per texture repeat (setts ~10–12 cm as at Palud; granite ~0.9 m blocks)
// target mean albedo (linear) per layer: real-world values, natural and slightly desaturated
const TARGET = [[0.20, 0.20, 0.20], [0.28, 0.27, 0.253], [0.27, 0.235, 0.19], [0.255, 0.245, 0.228],
  [0.30, 0.295, 0.285], [0.15, 0.125, 0.10],
  [0.25, 0.24, 0.222], [0.40, 0.40, 0.385]];  // dressed pale grey-beige ashlar (QA w11 flon-14), weathered light concrete
const ROUGH_DEF = [0.9, 0.85, 0.95, 0.8, 0.75, 0.8, 0.85, 0.8];
const N_STR = [1.0, 0.8, 1.0, 1.0, 0.7, 0.9, 0.9, 0.7];             // normal-map strength
const ALB_SIZE = 1024, NRM_SIZE = 512;
const TILES_X = 3, TILES_Z = 4, X0 = -1250, Z0 = -1500, TW = 2500 / TILES_X, TH = 3000 / TILES_Z;
const DETAIL_DIST = 350;      // m from the camera to a tile's box beyond which steps, curbs and markings are skipped
const DECAL_DIST = 260;       // m: drains / manholes collapse beyond this

const NOISE = /* glsl */ `
uint rdPcg(uint v) { uint s = v * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
float rdH(vec2 c) { ivec2 i = ivec2(floor(c)); return float(rdPcg(uint(i.x) + rdPcg(uint(i.y) ^ 0x9e3779b9u))) * (1.0 / 4294967295.0); }
float rdN(vec2 p) {
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(rdH(i), rdH(i + vec2(1, 0)), u.x), mix(rdH(i + vec2(0, 1)), rdH(i + vec2(1, 1)), u.x), u.y);
}`;

function placeholderArray(THREE, rgba) {
  const t = new THREE.DataArrayTexture(new Uint8Array(SETS.flatMap(() => rgba)), 1, 1, SETS.length);
  t.needsUpdate = true;
  return t;
}

function makeMaterial(THREE, uniforms, iron = false) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, side: THREE.DoubleSide });
  if (iron) mat.defines = { ROAD_IRON: 1 };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute float lvl;
attribute float rmat;
attribute vec4 info;
uniform float uRoadBias;
varying float vRoadMat;
varying vec3 vRoadW, vRoadN;
varying vec4 vRoadInfo;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vRoadMat = rmat; vRoadInfo = info;
vRoadW = (modelMatrix * vec4(transformed, 1.0)).xyz;
vRoadN = normalize(mat3(modelMatrix) * normal);`)
      // ground geometry pulls toward the camera (no z-fighting with the terrain LODs); structure doesn't
      .replace('#include <project_vertex>', `#include <project_vertex>
  float roadK = mod(rmat, 16.0), roadPull = roadK > 7.5 && roadK < 12.5 ? 0.0 : uRoadBias * (1.0 + ${BIAS_PER_LEVEL.toFixed(3)} * lvl);
  mvPosition.xyz *= 1.0 - roadPull;
  gl_Position = projectionMatrix * mvPosition;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
#define NSETS ${SETS.length}
uniform highp sampler2DArray uRoadAlb, uRoadNrm;
uniform float uRoadPbr;
uniform vec3 uRoadGain[NSETS], uRoadTarget[NSETS];
uniform float uRoadTile[NSETS], uRoadRoughDef[NSETS], uRoadNStr[NSETS];
varying float vRoadMat;
varying vec3 vRoadW, vRoadN;
varying vec4 vRoadInfo;
${NOISE}
// albedo+roughness and normal+AO of one layer; stochastic: blend two offset copies (no visible repeat)
void rdTex(vec2 uv, float layer, bool stoch, vec2 dx, vec2 dy, out vec4 A, out vec4 M) {
  if (!stoch) {
    A = textureGrad(uRoadAlb, vec3(uv, layer), dx, dy);
    M = textureGrad(uRoadNrm, vec3(uv, layer), dx, dy);
    return;
  }
  float l = rdN(uv * 0.45) * 8.0;
  float ia = floor(l), f = fract(l);
  vec2 oa = sin(vec2(3.0, 7.0) * ia), ob = sin(vec2(3.0, 7.0) * (ia + 1.0));
  vec4 a1 = textureGrad(uRoadAlb, vec3(uv + oa, layer), dx, dy), a2 = textureGrad(uRoadAlb, vec3(uv + ob, layer), dx, dy);
  vec4 m1 = textureGrad(uRoadNrm, vec3(uv + oa, layer), dx, dy), m2 = textureGrad(uRoadNrm, vec3(uv + ob, layer), dx, dy);
  float w = smoothstep(0.2, 0.8, f - 0.1 * dot(a1.rgb - a2.rgb, vec3(1.0)));
  A = mix(a1, a2, w); M = mix(m1, m2, w);
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
int roadKind = int(vRoadMat + 0.5), roadGut = roadKind >> 4;
roadKind &= 15;
int roadLayer = roadKind == 6 || roadKind == 8 || roadKind == 13 ? 4 : roadKind == 7 ? 0 : roadKind == 9 ? 6 : roadKind >= 10 ? 7 : roadKind;
float roadL = float(roadLayer);
vec3 roadNg = normalize(vRoadN) * (gl_FrontFacing ? 1.0 : -1.0);
// projection: planar from above, dominant axis on walls / risers / curb faces
vec3 roadAn = abs(roadNg);
vec2 roadP; vec3 roadT, roadB;
if (roadAn.y >= 0.55) { roadP = vRoadW.xz; roadT = vec3(1.0, 0.0, 0.0); roadB = vec3(0.0, 0.0, 1.0); }
else if (roadAn.x > roadAn.z) { float s = sign(roadNg.x); roadP = vec2(vRoadW.z * s, vRoadW.y); roadT = vec3(0.0, 0.0, s); roadB = vec3(0.0, 1.0, 0.0); }
else { float s = sign(roadNg.z); roadP = vec2(-vRoadW.x * s, vRoadW.y); roadT = vec3(-s, 0.0, 0.0); roadB = vec3(0.0, 1.0, 0.0); }
roadT = normalize(roadT - roadNg * dot(roadNg, roadT));
roadB = normalize(roadB - roadNg * dot(roadNg, roadB) - roadT * dot(roadT, roadB));
float roadTile = uRoadTile[roadLayer];
vec2 roadUv = roadP / roadTile;
vec2 roadDx = dFdx(roadUv), roadDy = dFdy(roadUv);
// slabs: courses 0.6 m deep along info.x, slabs 1.2 m (some 0.9 m), random bond; each slab shows the inside
// of one granite block of the texture (its own joints never show), so every slab differs
vec2 slabF = vec2(0.0), slabId = vec2(0.0), slabL = vec2(1.2, 0.6);
if (roadKind == 13) {
  float ca = cos(vRoadInfo.x), sa = sin(vRoadInfo.x);
  vec2 q = vec2(ca * vRoadW.x + sa * vRoadW.z, -sa * vRoadW.x + ca * vRoadW.z);
  float row = floor(q.y / 0.6);
  slabL.x = rdH(vec2(row, 7.0)) < 0.25 ? 0.9 : 1.2;
  float xo = q.x + rdH(vec2(row, 3.0)) * slabL.x;
  slabId = vec2(floor(xo / slabL.x), row);
  slabF = vec2(xo - slabId.x * slabL.x, q.y - row * 0.6);          // m inside the slab
  // granite tile: 5 x 5 blocks per repeat; 1 m of slab = 0.12 of a repeat (block interior 0.03..0.17)
  vec2 blk = floor(vec2(rdH(slabId + 1.0), rdH(slabId + 2.0)) * 5.0);
  roadUv = (blk + 0.15) / 5.0 + slabF * 0.105;
  vec2 qc = q * 0.105; roadDx = dFdx(qc); roadDy = dFdy(qc);
}
vec2 roadSUv = roadP / uRoadTile[3];                       // setts (gutter band)
vec2 roadSDx = dFdx(roadSUv), roadSDy = dFdy(roadSUv);
vec4 roadA = vec4(uRoadTarget[roadLayer], uRoadRoughDef[roadLayer]), roadM = vec4(0.5, 0.5, 1.0, 1.0);
if (uRoadPbr > 0.5) {
  rdTex(roadUv, roadL, roadLayer == 0 || roadLayer == 2, roadDx, roadDy, roadA, roadM);
  roadA.rgb *= uRoadGain[roadLayer];
  if (roadLayer == 0) roadA.rgb = max(mix(uRoadTarget[0], roadA.rgb, 1.7), 0.02);   // visible aggregate
}
vec3 roadAlb = roadA.rgb;
float roadRough = roadA.a;
float roadAO = mix(1.0, roadM.b, 0.7);
vec2 roadNt = (roadM.rg * 2.0 - 1.0) * uRoadNStr[roadLayer];
// macro variation (world space, the same for overlapping ribbons: no flicker at junctions)
float roadM1 = rdN(vRoadW.xz * 0.13), roadM2 = rdN(vRoadW.xz * 0.031 + 17.0), roadM3 = rdN(vRoadW.xz * 0.6 + 3.0);
roadAlb *= mix(0.9, 1.08, roadM1) * mix(0.93, 1.06, roadM2);
roadRough = clamp(roadRough + (roadM1 - 0.5) * 0.08, 0.05, 1.0);
float roadHw = vRoadInfo.z, roadLat = vRoadInfo.y;
float roadPx = max(length(fwidth(vRoadW.xz)), 1e-4);                 // metres per pixel
if (roadKind == 0 || roadKind == 7) {
  float ahw = roadHw;
  // lanes: n1 + 1 of them, lw apart, the first centre at l0; surveyed (m off the way's own line) or shared out evenly
  float n1 = max(0.0, floor(ahw / 1.5 + 0.5) - 1.0), lw = 2.0 * ahw / (n1 + 1.0), l0 = 0.5 * lw - ahw, lx = roadLat;
  if (roadKind == 0 && vColor.z > 0.5) {
    float code = floor(vColor.z - 0.5);
    n1 = mod(code, 8.0); code = floor(code / 8.0);
    lw = 2.0 + 0.1 * mod(code, 64.0); l0 = 0.1 * floor(code / 64.0) - 12.8; lx = vRoadInfo.w;
  }
  if (ahw > 0.5) {
    // wheel tracks: two per lane, ~0.85 m either side of the lane centre — polished, a bit lighter
    float lc = l0 + clamp(floor((lx - l0) / lw + 0.5), 0.0, n1) * lw;
    float track = (1.0 - smoothstep(0.15, 0.45, abs(abs(lx - lc) - 0.85))) * (0.55 + 0.45 * roadM3);
    roadAlb *= 1.0 + 0.12 * track;
    roadRough -= 0.12 * track;
    // dirt toward the edges
    roadAlb *= 1.0 - 0.18 * smoothstep(ahw - 1.0, ahw - 0.1, abs(roadLat)) * roadM3;
    // gutter: two rows of setts where a curb runs alongside
    if ((roadGut & (roadLat > 0.0 ? 1 : 2)) != 0) {
      float g = smoothstep(ahw - 0.36, ahw - 0.33, abs(roadLat));
      if (g > 0.0) {
        vec4 sA = vec4(uRoadTarget[3] * 0.8, 0.85), sM = vec4(0.5, 0.5, 1.0, 1.0);
        if (uRoadPbr > 0.5) { rdTex(roadSUv, 3.0, false, roadSDx, roadSDy, sA, sM); sA.rgb *= uRoadGain[3] * 0.8; }
        roadAlb = mix(roadAlb, sA.rgb, g); roadRough = mix(roadRough, sA.a, g); roadAO = mix(roadAO, sM.b, g);
        roadNt = mix(roadNt, (sM.rg * 2.0 - 1.0), g);
      }
    }
  }
  // patches of newer, darker asphalt with crisp edges
  // (subtle: big crisp two-tone blobs read as puddles, QA w9 stfrancois-27)
  float pn = rdN(vRoadW.xz * 0.085 + 31.0) * 0.7 + rdN(vRoadW.xz * 0.5) * 0.2 + rdN(vRoadW.xz * 2.3) * 0.1;
  float pw = fwidth(pn) + 0.012;
  float roadPatch = smoothstep(0.7 - pw, 0.7 + pw, pn);
  roadAlb *= 1.0 - 0.1 * roadPatch;
  roadNt *= 1.0 - 0.4 * roadPatch;
  // utility trenches: rectangles of newer asphalt with a bitumen seam (every Lausanne street has them). They follow
  // the street (vColor.xy: metres along the way, metres left), so bends don't break them; each lies in one half of
  // the carriageway, off the centre line and the gutters, and ends before the way does. Paint stays on top.
  if (roadKind == 0 && ahw > 1.5 && min(vColor.x, vColor.y) > 0.0) {
    float n = floor(vColor.x / 13.0), id = floor(vRoadInfo.x * 991.0);
    float h = rdH(vec2(n, id)), h2 = rdH(vec2(n + 71.0, id)), h3 = rdH(vec2(n + 137.0, id));
    float room = 0.5 * (ahw - 0.6);                                                      // half of what one side offers
    vec2 hsz = h2 < 0.45 ? vec2(1.5 + 4.0 * h3, 0.35 + 0.3 * h2) : vec2(0.7 + 1.6 * h3, 0.6 + 1.2 * h2);   // half length, half width
    hsz.y = min(hsz.y, room);
    vec2 c = vec2((n + 0.5) * 13.0 + (h2 - 0.5) * 2.0, 0.12 + room + (h3 - 0.5) * 2.0 * (room - hsz.y));
    if (fract(h * 57.0) < 0.5) c.y = -c.y;
    vec2 dq = abs(vec2(vColor.x, roadLat) - c) - hsz;
    float dist = max(dq.x, dq.y);
    float on = step(h, 0.42) * step(hsz.x + 1.0, c.x) * step(c.x + hsz.x + 1.0, vColor.x + vColor.y);
    float inside = on * clamp(0.5 - dist / roadPx, 0.0, 1.0);
    roadAlb *= 1.0 + inside * (h3 < 0.75 ? -0.26 : 0.14);
    float seam = on * clamp((0.014 - abs(dist)) / roadPx + 0.5, 0.0, 1.0) * min(1.0, 0.028 / roadPx);
    roadAlb *= 1.0 - 0.6 * seam;
  }
  // sealed cracks (bitumen-filled, ~12 mm wide, a bit glossy): along the lane joints in places, and
  // short irregular networks in rare spots. Coverage-based width, so they fade out instead of aliasing.
  float crack = 0.0;
  float cwPx = 0.012 / roadPx;                                          // crack width in pixels
  // lane-joint cracks only on two-lane streets, in short pieces (a continuous one read as a black seam
  // down the middle of the old-town streets: QA w9 oldtown-31)
  if (ahw > 3.0 && n1 > 0.5 && cwPx > 0.08) {
    float x = lx - l0 + 0.12 * (rdN(vRoadW.xz * 0.7 + 9.0) - 0.5);
    float dj = abs(x - (clamp(floor(x / lw), 0.0, n1 - 1.0) + 0.5) * lw);   // to the nearest lane joint (m)
    crack = clamp((max(0.006, 0.5 * roadPx) - dj) / roadPx + 0.5, 0.0, 1.0) * min(1.0, cwPx)
          * smoothstep(0.62, 0.7, rdN(vRoadW.xz * 0.05 + 21.0)) * smoothstep(0.45, 0.55, rdN(vRoadW.xz * 0.6 + 2.0));
  }
  if (cwPx > 0.08) {
    vec2 cp = vRoadW.xz * 1.1 + 5.0;
    float c0 = rdN(cp) - 0.5;
    vec2 cg = vec2(rdN(cp + vec2(0.01, 0.0)) - 0.5 - c0, rdN(cp + vec2(0.0, 0.01)) - 0.5 - c0) / (0.01 / 1.1);
    float dm = abs(c0) / max(length(cg), 1e-3);                         // metres to the iso-line
    // rare, and broken into short pieces (a whole iso-line read as pen-drawn closed loops: QA w9 ouchy-16)
    float pieces = smoothstep(0.55, 0.62, rdN(vRoadW.xz * 0.9 + 13.0));
    float net = clamp((max(0.006, 0.5 * roadPx) - dm) / roadPx + 0.5, 0.0, 1.0) * min(1.0, cwPx)
              * smoothstep(0.84, 0.88, rdN(vRoadW.xz * 0.045 + 3.0)) * pieces;
    crack = max(crack, net);
  }
  // sealed cracks read as a slight darkening, not ink (QA w9 stfrancois-27, gare-22, slopes-26)
  roadAlb = mix(roadAlb, roadAlb * 0.55, crack * 0.6);
  roadRough = mix(roadRough, 0.7, crack);
}
if (roadKind == 7) {
  // worn road paint (vertex colour = paint): the asphalt texture shows through, a few bare spots
  vec3 paint = vColor.rgb * 0.78 * mix(vec3(1.0), roadA.rgb / max(uRoadTarget[0], vec3(0.01)), 0.25);
  float wear = rdN(vRoadW.xz * 3.1 + vRoadInfo.x * 97.0) * 0.65 + rdN(vRoadW.xz * 11.0) * 0.35;
  // worn, not eaten away: bare spots stay half covered (they read as z-fighting blotches: QA w9 stfrancois-10)
  float cover = mix(0.55, 1.0, smoothstep(0.12, 0.3, wear)) * (0.92 + 0.08 * roadM1);
  roadAlb = mix(roadAlb, paint, cover);
  roadRough = mix(roadRough, 0.62, cover);
  roadNt *= 1.0 - 0.6 * cover;
} else if (roadKind == 8) {
  // bridges: keep the authored colours, add stone detail (normalised: mean 1)
  vec3 detail = uRoadPbr > 0.5 ? roadA.rgb / uRoadTarget[4] : vec3(1.0);
  roadAlb = vColor.rgb * mix(vec3(1.0), detail, 0.6) * mix(0.9, 1.08, roadM1);
  roadNt *= 0.5;
} else if (roadKind == 6) {
  roadAlb *= mix(0.8, 1.0, roadM3); // curb stones: some darker than others
} else if (roadKind == 9 || roadKind == 10) {
  // bridge masonry / concrete: tint (vertex colour), variation in the wall's own plane, weathering
  float w1 = rdN(roadP * vec2(0.35, 0.5) + 7.0), w2 = rdN(roadP * 1.7 + 3.0);
  roadAlb *= vColor.rgb * mix(0.82, 1.12, w1);
  float vert = 1.0 - roadAn.y;
  // rain-water streaks: long vertical bands, darker under the slab edge
  float streak = smoothstep(0.55, 0.85, rdN(vec2(roadP.x * 2.2, roadP.y * 0.12) + 11.0)) * vert;
  roadAlb *= 1.0 - (roadKind == 10 ? 0.35 : 0.22) * streak;
  if (roadKind == 9) {
    // lime bloom: some stones of the grey Meillerie limestone weather almost white
    float lime = smoothstep(0.7, 0.8, rdN(roadP * vec2(2.4, 3.6) + 41.0)) * smoothstep(0.35, 0.6, rdN(roadP * 0.25 + 9.0));
    roadAlb = mix(roadAlb, vec3(0.40, 0.39, 0.36) * min(vColor.rgb, vec3(1.3)), lime * 0.6);
    roadRough = mix(roadRough, 0.92, lime);
  } else {
    roadNt *= 0.8;
  }
} else if (roadKind == 13) {
  // slabs: warm grey granite, tone per slab, dark joints with grime, some stained / cracked slabs
  float h1 = rdH(slabId + 11.0), h2 = rdH(slabId + 23.0), h3 = rdH(slabId + 37.0);
  roadAlb = roadAlb / max(uRoadTarget[4], vec3(0.01)) * vec3(0.25, 0.228, 0.205);
  roadAlb *= mix(0.84, 1.12, h1) * vec3(1.0 + 0.04 * (h2 - 0.5), 1.0, 1.0 - 0.04 * (h2 - 0.5));
  // grime: dark smudges across slabs (chewing gum, tyres, rain), brighter worn walking lines
  float sm = smoothstep(0.55, 0.85, rdN(vRoadW.xz * 0.35 + 5.0)) * (0.6 + 0.4 * roadM3);
  roadAlb *= 1.0 - 0.22 * sm;
  // joints: 6 mm, dark, filled with dirt; coverage-filtered (average darkening far away)
  float dj = min(min(slabF.x, slabL.x - slabF.x), min(slabF.y, 0.6 - slabF.y));
  float jw = 0.004 + 0.003 * rdN(vRoadW.xz * 4.0);
  float jFar = 2.0 * jw * (1.0 / slabL.x + 1.0 / 0.6);
  float joint = mix(clamp((jw - dj) / roadPx + 0.5, 0.0, 1.0), jFar, smoothstep(0.01, 0.05, roadPx));
  float edge = 1.0 - smoothstep(0.0, 0.05, dj);                          // dirt along the slab edges
  roadAlb *= 1.0 - 0.12 * edge * (1.0 - smoothstep(0.02, 0.08, roadPx));
  roadAlb = mix(roadAlb, vec3(0.045, 0.043, 0.04), joint * 0.85);
  roadRough = mix(clamp(roadRough * 0.9 + 0.06 * (h3 - 0.5), 0.72, 0.92), 0.95, joint);
  // a few cracked slabs: one iso-line inside the slab
  if (h3 > 0.93 && roadPx < 0.02) {
    float c0 = rdN(slabF * 2.5 + slabId * 7.0) - 0.5;
    vec2 cg = vec2(dFdx(c0), dFdy(c0));
    float dc = abs(c0) / max(length(cg), 1e-4);                         // pixels to the crack
    roadAlb *= 1.0 - 0.7 * clamp(1.2 - dc, 0.0, 1.0);
  }
  // slabs never lie perfectly flat: a small tilt each (sheen differs slab to slab against the light)
  roadNt = roadNt * 0.6 + (vec2(h2, h3) - 0.5) * 0.05;
  float ca = cos(vRoadInfo.x), sa = sin(vRoadInfo.x);
  roadNt = vec2(ca * roadNt.x - sa * roadNt.y, sa * roadNt.x + ca * roadNt.y);
} else if (roadKind >= 11) {
  // painted steel / cast iron: paint colour, slight chalking and rust-brown run-off
  float w1 = rdN(roadP * vec2(0.6, 0.9) + 5.0);
  float rust = smoothstep(0.7, 0.9, rdN(vec2(roadP.x * 3.0, roadP.y * 0.4) + 23.0)) * (1.0 - roadAn.y);
  roadAlb = vColor.rgb * mix(0.88, 1.06, w1);
  roadAlb = mix(roadAlb, vec3(0.09, 0.05, 0.03), rust * 0.35);
  roadRough = mix(0.42, 0.7, w1 * 0.5 + rust * 0.5);
  roadNt *= 0.12;
}
// ground surfaces stay rough: asphalt and paving bloomed into white glare against the low sun
// (QA w9 slopes-10, ouchy-10); worn road paint a little smoother
if (roadKind < 8 || roadKind > 12) roadRough = max(roadRough, roadKind == 7 ? 0.7 : 0.8);
#ifdef ROAD_IRON
{
  // 1892 cast-iron balustrade, procedural: base bar, top rail, two mid rails, balusters every 12 cm,
  // a ring between each pair above the upper mid rail. Coverage-filtered, ordered dither (no blending).
  float s = vRoadInfo.y, h = vRoadInfo.z;
  float px = max(max(length(vec2(dFdx(s), dFdy(s))), length(vec2(dFdx(h), dFdy(h)))), 1e-4);
  #define RCOV(d, hw, per) mix(clamp(((hw) - (d)) / px + 0.5, 0.0, 1.0), min(1.0, 2.0 * (hw) / (per)), smoothstep((per) * 0.15, (per) * 0.6, px))
  float m = step(h, 0.07) + step(1.02, h);
  m += RCOV(abs(h - 0.14), 0.02, 1.0) + RCOV(abs(h - 0.64), 0.02, 1.0);
  float bx = abs(fract(s / 0.12) - 0.5) * 0.12;
  m += RCOV(bx, 0.009, 0.12) * step(0.07, h) * step(h, 1.02);
  vec2 q = vec2((fract(s / 0.24) - 0.5) * 0.24, h - 0.83);
  m += RCOV(abs(length(q) - 0.06), 0.008, 0.24) * step(0.66, h) * step(h, 1.0);
  m = clamp(m, 0.0, 1.0);
  ivec2 fc = ivec2(gl_FragCoord.xy) & 3;
  const float BAYER[16] = float[](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);
  if (m < (BAYER[fc.x + fc.y * 4] + 0.5) / 16.0) discard;
}
#endif
diffuseColor.rgb = roadAlb;
vec3 roadNW = normalize(roadT * roadNt.x + roadB * roadNt.y + roadNg * sqrt(max(0.05, 1.0 - dot(roadNt, roadNt))));`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(roadRough, 0.05, 1.0);')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(roadNW, 0.0)).xyz);')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= roadAO; reflectedLight.indirectSpecular *= roadAO;');
  };
  mat.customProgramCacheKey = () => (iron ? 'roads-pbr-v7-iron' : 'roads-pbr-v7');
  return mat;
}

/** Pack the sets in a worker (main-thread fallback, sliced): → { alb, nrm, means } */
function packInWorker(sets) {
  if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    let w;
    try { w = new Worker(new URL('./pack-worker.js', import.meta.url), { type: 'module' }); } catch { resolve(null); return; }
    w.onmessage = ({ data }) => { w.terminate(); resolve(data); };
    w.onerror = (e) => { w.terminate(); console.warn('[roads] pack worker', e.message); resolve(null); };
    // copies (cheap GPU-side) so the shared ImageBitmap cache stays usable
    Promise.all(sets.map(async (s) => ({
      albedo: s.albedo && await createImageBitmap(s.albedo), normal: s.normal && await createImageBitmap(s.normal), orm: s.orm && await createImageBitmap(s.orm),
    }))).then((copies) => w.postMessage({ sets: copies, alb: ALB_SIZE, nrm: NRM_SIZE, rough: ROUGH_DEF },
      copies.flatMap((c) => [c.albedo, c.normal, c.orm].filter(Boolean))));
  });
}

async function packOnMain(sets, yieldFn) {
  const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const pix = (img, n) => {
    const c = Object.assign(document.createElement('canvas'), { width: n, height: n });
    const g = c.getContext('2d', { willReadFrequently: true });
    if (img) g.drawImage(img, 0, 0, n, n);
    return g.getImageData(0, 0, n, n).data;
  };
  const A = ALB_SIZE, N = NRM_SIZE;
  const alb = new Uint8Array(A * A * 4 * sets.length), nrm = new Uint8Array(N * N * 4 * sets.length), means = [];
  for (let k = 0; k < sets.length; k++) {
    const s = sets[k], a = pix(s.albedo, A), o = s.orm ? pix(s.orm, A) : null, sum = [0, 0, 0];
    for (let i = 0; i < A * A; i++) {
      const j = i * 4, b = k * A * A * 4 + j;
      alb[b] = a[j]; alb[b + 1] = a[j + 1]; alb[b + 2] = a[j + 2]; alb[b + 3] = o ? o[j + 1] : Math.round(ROUGH_DEF[k] * 255);
      if ((i & 15) === 0) for (let c = 0; c < 3; c++) sum[c] += lin(a[j + c] / 255);
    }
    means.push(sum.map((v) => v / (A * A / 16)));
    await yieldFn();
    const nm = s.normal ? pix(s.normal, N) : null, om = s.orm ? pix(s.orm, N) : null;
    for (let i = 0; i < N * N; i++) {
      const j = i * 4, b = k * N * N * 4 + j;
      nrm[b] = nm ? nm[j] : 128; nrm[b + 1] = nm ? nm[j + 1] : 128; nrm[b + 2] = om ? om[j] : 255; nrm[b + 3] = 255;
    }
    await yieldFn();
  }
  return { alb, nrm, means };
}

/** Load the six PBR sets and pack them into the two texture arrays (after `ready`, off the main thread). */
async function loadArrays(THREE, ctx, yieldFn, marks = []) {
  const mark = (n) => marks.push([n, Math.round(performance.now())]);
  mark('start');
  const sets = await Promise.all(SETS.map((s) => loadPbrImages(s)));
  mark('decoded');
  if (sets.some((s) => !s?.albedo)) return null;
  // ImageBitmaps come flipped (row 0 = v 0), which is the DataArrayTexture row order too
  const packed = (await packInWorker(sets)) || (await packOnMain(sets, yieldFn));
  mark('packed');
  const gains = packed.means.map((m, k) => TARGET[k].map((t, c) => t / Math.max(1e-3, m[c])));
  const aniso = Math.min(8, ctx.renderer?.capabilities?.getMaxAnisotropy?.() || 4);
  const arr = (data, n, srgb) => {
    const t = new THREE.DataArrayTexture(data, n, n, SETS.length);
    t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true;
    return t;
  };
  // upload one layer per frame (25 MB + 6 MB in one go is a 50–80 ms task)
  const alb = arr(packed.alb, ALB_SIZE, true), nrm = arr(packed.nrm, NRM_SIZE, false);
  const frame = () => new Promise((r) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => r()) : setTimeout(r, 16)));
  if (ctx.renderer?.initTexture) {
    for (const t of [alb, nrm]) for (let k = 0; k < SETS.length; k += t === alb ? 1 : 3) {
      for (let j = k; j < Math.min(SETS.length, k + (t === alb ? 1 : 3)); j++) t.addLayerUpdate(j);
      t.needsUpdate = true;
      await turn(t === alb ? ALB_SIZE * ALB_SIZE * 4 : NRM_SIZE * NRM_SIZE * 12, { first: true });
      const t0 = performance.now();
      ctx.renderer.initTexture(t);
      mark(`up${t === alb ? 'A' : 'N'}${k}:${Math.round(performance.now() - t0)}`);
    }
    await frame();
    alb.image.data = null; nrm.image.data = null; // on the GPU now (32 MB)
  }
  return { alb, nrm, gains, sources: sets.map((s) => s.source) };
}

/** All groups -> TILES_X × TILES_Z tiles, each one vertex set, index = base groups then detail groups. */
async function mergeTiles(THREE, geos, yieldFn, order = GROUND_ORDER, single = false) {
  const nTiles = single ? 1 : TILES_X * TILES_Z;
  const tileOf = single ? () => 0 : (x, z) => {
    const ix = Math.max(0, Math.min(TILES_X - 1, Math.floor((x - X0) / TW)));
    const iz = Math.max(0, Math.min(TILES_Z - 1, Math.floor((z - Z0) / TH)));
    return iz * TILES_X + ix;
  };
  const per = order.map((g) => {
    const a = geos[g].arrays();
    const nt = a.index.length / 3, p = a.position, tiles = new Int32Array(nt), counts = new Int32Array(nTiles);
    for (let t = 0; t < nt; t++) {
      const i0 = a.index[3 * t], i1 = a.index[3 * t + 1], i2 = a.index[3 * t + 2];
      const k = tileOf((p[3 * i0] + p[3 * i1] + p[3 * i2]) / 3, (p[3 * i0 + 2] + p[3 * i1 + 2] + p[3 * i2 + 2]) / 3);
      tiles[t] = k; counts[k]++;
    }
    return { g, a, tiles, counts, remap: new Int32Array(a.position.length / 3) };
  });
  const out = [];
  for (let tile = 0; tile < nTiles; tile++) {
    await yieldFn(); // ≈ 10 ms per tile: keep the main thread responsive
    let nv = 0, ni = 0;
    for (const q of per) {
      if (!q.counts[tile]) continue;
      q.remap.fill(-1);
      for (let t = 0; t < q.tiles.length; t++) if (q.tiles[t] === tile) {
        for (let c = 0; c < 3; c++) { const v = q.a.index[3 * t + c]; if (q.remap[v] < 0) q.remap[v] = nv++; }
      }
      q.tileRemap = q.remap.slice();
      ni += q.counts[tile] * 3;
    }
    if (!ni) { out.push(null); continue; }
    const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), info = new Float32Array(nv * 4);
    const lvl = new Float32Array(nv), rmat = new Float32Array(nv), col = new Float32Array(nv * 3);
    const index = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    let k = 0, baseCount = 0;
    for (const q of per) {
      if (!q.counts[tile]) continue;
      const a = q.a, rm = q.tileRemap, kind = KIND[q.g];
      for (let v = 0; v < rm.length; v++) {
        const r = rm[v];
        if (r < 0) continue;
        for (let c = 0; c < 3; c++) {
          pos[3 * r + c] = a.position[3 * v + c]; nrm[3 * r + c] = a.normal[3 * v + c];
          // asphalt: metres along the way, metres left, laneCode
          col[3 * r + c] = a.color ? a.color[3 * v + c] : kind !== KIND.asphalt ? 1 : c < 2 ? a.uv[2 * v + c] : Math.floor(a.tags[v] / 4);
        }
        for (let c = 0; c < 4; c++) info[4 * r + c] = a.info[4 * v + c];
        lvl[r] = a.lvl[v]; rmat[r] = kind + (kind === KIND.asphalt ? 16 * (a.tags[v] % 4) : 0);
      }
      for (let t = 0; t < q.tiles.length; t++) if (q.tiles[t] === tile) {
        index[k++] = rm[a.index[3 * t]]; index[k++] = rm[a.index[3 * t + 1]]; index[k++] = rm[a.index[3 * t + 2]];
      }
      if (!DETAIL.has(q.g)) baseCount = k;
    }
    out.push({ position: pos, normal: nrm, info, lvl, rmat, color: col, index, baseCount });
  }
  return out;
}

// ------------------------------------------------------------------ drains + manholes (our own textures)
/** Cast-iron decal textures on canvases: albedo (+alpha), roughness, normal (from a height field). */
function decalTextures(THREE, type, aniso) {
  const n = 256;
  const H = new Float32Array(n * n), A = new Float32Array(n * n), R = new Float32Array(n * n), C = new Float32Array(n * n);
  const rnd = (i) => { const x = Math.sin(i * 12.9898) * 43758.5453; return x - Math.floor(x); };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = (x + 0.5) / n, v = (y + 0.5) / n, i = y * n + x;
    const grain = rnd(i) * 0.08;
    let h = 0.6, alpha = 1, iron = 1;
    if (type === 0) {
      // gully grate (0.55 × 0.32 m): frame + 9 slots across, bars polished on top
      const fx = Math.min(u, 1 - u), fy = Math.min(v, 1 - v);
      const frame = fx < 0.07 || fy < 0.12;
      const slot = ((u * 9) % 1) > 0.36 && !frame;
      h = frame ? 0.75 : slot ? 0.0 : 0.62;
      iron = slot ? 0 : 1;
    } else {
      // manhole (Ø 0.66 m): frame ring, cover with a raised grid of studs, rim
      const dx = u - 0.5, dy = v - 0.5, r = Math.hypot(dx, dy);
      if (r > 0.5) { alpha = 0; h = 0; }
      else if (r > 0.455) h = 0.7;                  // frame ring
      else if (r > 0.445) { h = 0.1; iron = 0.4; }   // joint
      else {
        const gx = Math.abs(((dx * 10 + 50) % 1) - 0.5), gy = Math.abs(((dy * 10 + 50) % 1) - 0.5);
        h = (Math.max(gx, gy) < 0.22 ? 0.72 : 0.55) - (r > 0.41 ? 0.03 : 0);
      }
    }
    H[i] = h + grain * 0.05;
    C[i] = iron;
    A[i] = alpha;
    // polished where it sticks out (tyres), rusty / dirty in the recesses
    R[i] = iron < 0.5 ? 0.95 : h > 0.68 ? 0.42 + grain : 0.7 + grain;
  }
  const mk = (fill, srgb) => {
    const c = document.createElement('canvas'); c.width = c.height = n;
    const g = c.getContext('2d'); const img = g.createImageData(n, n);
    for (let i = 0; i < n * n; i++) fill(i, img.data);
    g.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = aniso;
    return t;
  };
  const toS = (l) => Math.round(255 * (l <= 0.0031308 ? l * 12.92 : 1.055 * l ** (1 / 2.4) - 0.055));
  const map = mk((i, d) => {
    // cast iron ≈ 0.07, rust tint in the recesses, the slots / joint almost black
    const h = H[i], rust = (1 - Math.min(1, h / 0.6)) * 0.4;
    const l = C[i] < 0.5 ? 0.012 : 0.06 + (h > 0.68 ? 0.03 : 0) + rnd(i + 7) * 0.012;
    d[i * 4] = toS(l * (1 + rust * 0.9)); d[i * 4 + 1] = toS(l * (1 + rust * 0.3)); d[i * 4 + 2] = toS(l * (1 - rust * 0.2));
    d[i * 4 + 3] = Math.round(A[i] * 255);
  }, true);
  const rough = mk((i, d) => { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = Math.round(R[i] * 255); d[i * 4 + 3] = 255; }, false);
  const normal = mk((i, d) => {
    const x = i % n, y = (i / n) | 0;
    const hx = H[y * n + Math.min(n - 1, x + 1)] - H[y * n + Math.max(0, x - 1)];
    const hy = H[Math.min(n - 1, y + 1) * n + x] - H[Math.max(0, y - 1) * n + x];
    const s = 6;
    let nx = -hx * s, ny = hy * s, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    d[i * 4] = Math.round((nx * 0.5 + 0.5) * 255); d[i * 4 + 1] = Math.round((ny * 0.5 + 0.5) * 255); d[i * 4 + 2] = Math.round((nz * 0.5 + 0.5) * 255); d[i * 4 + 3] = 255;
  }, false);
  return { map, roughnessMap: rough, normalMap: normal };
}

function decalMeshes(THREE, ctx, decals, shadows) {
  const aniso = Math.min(8, ctx.renderer?.capabilities?.getMaxAnisotropy?.() || 4);
  const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const meshes = [];
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0), nrm = new THREE.Vector3();
  for (const type of [0, 1]) {
    const idx = [];
    for (let i = 0; i < decals.length; i += 7) if (decals[i + 4] === type) idx.push(i);
    if (!idx.length) continue;
    const tex = decalTextures(THREE, type, aniso);
    const mat = new THREE.MeshStandardMaterial({ ...tex, metalness: 0.25, roughness: 1, alphaTest: type === 1 ? 0.5 : 0, normalScale: new THREE.Vector2(1, 1) });
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
  float dist = length(mvPosition.xyz);
  mvPosition.xyz *= 1.0 - ${BIAS.toFixed(5)} * (1.0 + ${BIAS_PER_LEVEL.toFixed(3)} * 7.0);
  gl_Position = dist > ${DECAL_DIST.toFixed(1)} ? vec4(0.0, 0.0, -2.0, 1.0) : projectionMatrix * mvPosition;`);
    };
    // over the road tiles' polygon offset (see GROUND_OFFSET)
    mat.polygonOffset = true; mat.polygonOffsetFactor = GROUND_OFFSET - 1; mat.polygonOffsetUnits = GROUND_OFFSET - 1;
    mat.customProgramCacheKey = () => `roads-decal-${type}`;
    const im = new THREE.InstancedMesh(geo, mat, idx.length);
    im.name = type === 0 ? 'roads:drains' : 'roads:manholes';
    const [sx, sz] = type === 0 ? [0.32, 0.55] : [0.66, 0.66];
    idx.forEach((i, k) => {
      const h = decals[i + 3];
      nrm.set(decals[i + 5], 0, decals[i + 6]);
      nrm.y = Math.sqrt(Math.max(0.01, 1 - nrm.x * nrm.x - nrm.z * nrm.z));
      q2.setFromUnitVectors(up, nrm);
      q.setFromAxisAngle(up, -h).premultiply(q2);
      m.compose(p.set(decals[i], decals[i + 1], decals[i + 2]), q, s.set(sx, 1, sz));
      im.setMatrixAt(k, m);
    });
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere();
    im.receiveShadow = shadows;
    im.castShadow = false;
    im.renderOrder = 2;
    meshes.push(im);
  }
  return meshes;
}

// Vite's dev server sends *.gz with `Content-Encoding: gzip`, so the browser has already inflated it
// and assets.loadBinary's own gunzip fails; static hosts (GitHub Pages) send raw gzip bytes. Fetch it
// ourselves and gunzip only if the gzip magic is still there.
async function loadMaybeGzip(assets, rel) {
  const res = await fetch(assets.dataUrl(rel));
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${rel}`);
  const buf = await res.arrayBuffer();
  assets.stats?.log?.push({ rel, bytes: buf.byteLength });
  const u8 = new Uint8Array(buf, 0, 2);
  if (u8[0] !== 0x1f || u8[1] !== 0x8b) return buf;
  const stream = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).arrayBuffer();
}

export default {
  name: 'roads',
  async load(ctx) {
    const { THREE, scene, heightfield: hf, assets } = ctx;
    const t0 = performance.now();
    const root = new THREE.Group();
    root.name = 'layer:roads';
    scene.add(root);

    const [roads, render, bridges, areaBuf, heroes, markings, roofways] = await Promise.all([
      assets.loadJSON('roads/roads.json'),
      assets.loadJSON('roads/render.json').catch(() => null),
      assets.loadJSON('roads/bridges.json').catch(() => null),
      loadMaybeGzip(assets, 'roads/areas.bin.gz').catch((e) => { console.warn('[roads] areas', e); return null; }),
      // the heroes layer models the covered Escaliers du Marché; skip our own steps there (same deduped fetch)
      assets.loadJSON('heroes/heroes.json').catch(() => null),
      // Swiss markings laid out by pipeline/roads/markings.py
      loadMaybeGzip(assets, 'roads/markings.json.gz').then((b) => JSON.parse(new TextDecoder().decode(b)))
        .catch((e) => { console.warn('[roads] markings', e); return null; }),
      assets.loadJSON('buildings/roofways.json').catch(() => null),
    ]);
    ctx.roads = roads;
    ctx.progress?.('layer:roads', 0.3, 'Streets');
    const tFetch = performance.now();

    const yieldFn = () => new Promise((r) => setTimeout(r, 0));
    const { geos, stats, curbs, decals } = await buildRoads({
      roads, render, bridges, areaData: areaBuf ? decodeAreas(areaBuf) : null, hf, yieldFn, budgetMs: 14,
      skipSteps: new Set(heroes?.escaliers?.roadWays ?? []), markings, roofways,
    });
    roads.curbs = curbs; // kerb lines (road side) for the traffic layer: { way, side, pts: [x, z, ...] }
    ctx.progress?.('layer:roads', 0.8, 'Bridges');
    const tBuild = performance.now();

    const uniforms = {
      uRoadBias: { value: BIAS },
      uRoadAlb: { value: placeholderArray(THREE, [255, 255, 255, 230]) },
      uRoadNrm: { value: placeholderArray(THREE, [128, 128, 255, 255]) },
      uRoadPbr: { value: 0 },
      uRoadGain: { value: TARGET.map(() => new THREE.Vector3(1, 1, 1)) },
      uRoadTarget: { value: TARGET.map((t) => new THREE.Vector3(...t)) },
      uRoadTile: { value: TILE_M },
      uRoadRoughDef: { value: ROUGH_DEF },
      uRoadNStr: { value: N_STR },
    };
    const material = makeMaterial(THREE, uniforms);
    material.polygonOffset = true; material.polygonOffsetFactor = GROUND_OFFSET; material.polygonOffsetUnits = GROUND_OFFSET;
    const structMaterial = makeMaterial(THREE, uniforms);   // bridge bodies: real geometry, no offset
    const shadows = !!ctx.quality?.shadows;

    let tris = 0, meshes = 0;
    const tiles = [];
    const merged = await mergeTiles(THREE, geos, yieldFn);
    for (let t = 0; t < merged.length; t++) {
      const a = merged[t];
      if (!a) continue;
      const geom = new THREE.BufferGeometry();
      geom.setAttribute('position', new THREE.BufferAttribute(a.position, 3));
      geom.setAttribute('normal', new THREE.BufferAttribute(a.normal, 3));
      geom.setAttribute('info', new THREE.BufferAttribute(a.info, 4));
      geom.setAttribute('lvl', new THREE.BufferAttribute(a.lvl, 1));
      geom.setAttribute('rmat', new THREE.BufferAttribute(a.rmat, 1));
      geom.setAttribute('color', new THREE.BufferAttribute(a.color, 3));
      geom.setIndex(new THREE.BufferAttribute(a.index, 1));
      geom.computeBoundingSphere();
      geom.computeBoundingBox();
      const m = new THREE.Mesh(geom, material);
      m.name = `roads:tile:${t}`;
      m.receiveShadow = shadows;
      m.castShadow = false;
      m.matrixAutoUpdate = false;
      m.renderOrder = 1;
      root.add(m);
      tiles.push({ mesh: m, box: geom.boundingBox, total: a.index.length, base: a.baseCount, near: true });
      tris += a.index.length / 3;
      meshes++;
    }
    {
      const [a] = await mergeTiles(THREE, geos, yieldFn, STRUCT, true);
      if (a) {
        const geom = new THREE.BufferGeometry();
        for (const [k, n] of [['position', 3], ['normal', 3], ['info', 4], ['lvl', 1], ['rmat', 1], ['color', 3]]) geom.setAttribute(k, new THREE.BufferAttribute(a[k], n));
        geom.setIndex(new THREE.BufferAttribute(a.index, 1));
        geom.computeBoundingSphere();
        const m = new THREE.Mesh(geom, structMaterial);
        m.name = 'roads:structures';
        m.receiveShadow = shadows; m.castShadow = shadows; m.matrixAutoUpdate = false;
        root.add(m); meshes++; tris += a.index.length / 3;
      }
    }
    const decalMs = decalMeshes(THREE, ctx, decals, shadows);
    for (const d of decalMs) { root.add(d); meshes++; tris += d.count * 2; }
    // cast-iron balustrades of the big bridges: one small mesh with the discard variant of the material
    const ironMat = makeMaterial(THREE, uniforms, true);
    {
      const a = geos.iron.arrays();
      if (a.index.length) {
        const geom = new THREE.BufferGeometry();
        const nv = a.position.length / 3;
        geom.setAttribute('position', new THREE.BufferAttribute(a.position.slice(), 3));
        geom.setAttribute('normal', new THREE.BufferAttribute(a.normal.slice(), 3));
        geom.setAttribute('info', new THREE.BufferAttribute(a.info.slice(), 4));
        geom.setAttribute('lvl', new THREE.BufferAttribute(new Float32Array(nv), 1));
        geom.setAttribute('rmat', new THREE.BufferAttribute(new Float32Array(nv).fill(KIND.iron), 1));
        geom.setAttribute('color', new THREE.BufferAttribute(a.color.slice(), 3));
        geom.setIndex(new THREE.BufferAttribute(nv > 65535 ? a.index.slice() : Uint16Array.from(a.index), 1));
        geom.computeBoundingSphere();
        const m = new THREE.Mesh(geom, ironMat);
        m.name = 'roads:iron';
        m.receiveShadow = shadows; m.castShadow = false; m.matrixAutoUpdate = false;
        root.add(m); meshes++; tris += a.index.length / 3;
      }
    }
    root.updateMatrixWorld(true);
    const t1 = performance.now();
    const info = {
      ...stats, meshes, triangles: tris, curbLines: curbs.length,
      ms: { fetch: Math.round(tFetch - t0), build: Math.round(tBuild - tFetch), upload: Math.round(t1 - tBuild), total: Math.round(t1 - t0) },
    };
    if (ctx.params?.debug) console.info('[roads]', JSON.stringify(info));

    // PBR textures: after `ready`, never blocking it (flat calibrated colours until then)
    let pbr = null, pbrStarted = false;
    // ?nopbr: keep the flat colours (A/B comparisons)
    const noPbr = typeof location !== 'undefined' && new URLSearchParams(location.search).has('nopbr');
    const startPbr = () => {
      pbrStarted = true;
      loadArrays(THREE, ctx, yieldFn, info.pbrMarks = []).then((r) => {
        if (!r) return;
        pbr = r;
        uniforms.uRoadAlb.value.dispose(); uniforms.uRoadNrm.value.dispose();
        uniforms.uRoadAlb.value = r.alb; uniforms.uRoadNrm.value = r.nrm;
        r.gains.forEach((g, k) => uniforms.uRoadGain.value[k].set(...g));
        uniforms.uRoadPbr.value = 1;
        info.pbrMs = Math.round(performance.now() - t0);
      }).catch((e) => console.warn('[roads] PBR sets unavailable, flat colours', e));
    };

    const camPos = new THREE.Vector3();
    function update(dt, c = ctx) {
      if (!pbrStarted && c.state !== 'loading' && !noPbr) { pbrStarted = true; setTimeout(startPbr, 400); } // after the boot burst
      c.camera.getWorldPosition(camPos);
      for (const tl of tiles) {
        const d = tl.box.distanceToPoint(camPos);
        const near = d < DETAIL_DIST * (tl.near ? 1.1 : 1);
        if (near === tl.near) continue;
        tl.near = near;
        tl.mesh.geometry.setDrawRange(0, near ? tl.total : tl.base);
      }
    }
    update(0, ctx);
    return {
      info,
      uniforms,
      get pbr() { return !!pbr; },
      /** Tools: start the texture download now (normally on the first update after `ready`). */
      loadTextures() { if (!pbrStarted) { pbrStarted = true; startPbr(); } },
      update,
      dispose() {
        root.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
        material.dispose(); ironMat.dispose();
        for (const d of decalMs) { for (const k of ['map', 'roughnessMap', 'normalMap']) d.material[k]?.dispose(); d.material.dispose(); }
        uniforms.uRoadAlb.value.dispose(); uniforms.uRoadNrm.value.dispose();
        scene.remove(root);
      },
    };
  },
};
