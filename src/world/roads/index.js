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
// patches, sealed cracks, dust and a dark seam in the gutter where a curb runs alongside, dirt toward the edges. Markings: Swiss white lines / yellow crossings, worn paint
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
import { buildMips, turn } from '../../core/upload.js';
import { GRID_PAVING, TARGET } from './build.js';
import { SLATS, SLOTS } from './bessieres-top.js';
import { coverPicture, PAINT_GLSL, WARM_ASPHALT } from '../terrain/cover.js';
import { back } from '../terrain/ground-shader.js';
import { streetMeshes, streetFiles, KIND } from './street-mesh.js';
import { dataUrl } from '../../core/assets.js';
import { streetTones } from './tones.js';
import { loadPbrImages } from '../../core/pbr.js';
import { cutArrays } from '../subways/cut.js';
import { loadRooms } from '../subways/openings.js';
import { COLOMBES } from '../heroes/colombes.js';
import { SHADOW_NEAR_LAYER } from '../sky/math.js';
import { ROCKFACE } from '../walls/rockface.js';

const BIAS = 0.0011;          // view-space pull at level 0 (fraction of distance)
// The ground tiles lie on the heightfield (build.js OFF = 0: tyres, feet and wheels stand on it). They win
// against the terrain mesh by depth offset instead of a lift: -4 ≈ 4 px of the surface's own depth slope,
// i.e. a few cm of draping mismatch near the camera; things standing on the road lose ~4 px at the contact.
const GROUND_OFFSET = -4;
const BIAS_PER_LEVEL = 0.6;   // extra pull per level, relative to BIAS (0.32 lost to a few cm of draping mismatch between overlapping ways: QA w11 stfrancois-08, slopes-12)
// (paint on the ground itself, lvl < 0: near the camera no more than paint on asphalt has over the asphalt, two levels: 4.6 of them were 4 cm at 5 m; and pushed back with the ground, which lies 7 cm further away in the depth buffer than it is. Else the occlusion takes the paint for a board: a dark edge)

// texture layers (sets) and their calibration
const SETS = ['road-asphalt', 'road-pavers', 'road-gravel', 'road-setts', 'road-granite', 'road-wood', 'road-dressed', 'road-concrete'];
const TILE_M = [2.08, 1.8, 2.25, 1.4, 4.6, 2.0, 3.0, 2.71];          // metres per texture repeat (setts ~10–12 cm as at Palud; granite ~0.9 m blocks)
const ROUGH_DEF = [0.9, 0.85, 0.95, 0.8, 0.75, 0.8, 0.85, 0.8];
const N_STR = [1.0, 0.8, 1.0, 1.0, 0.7, 0.9, 0.9, 0.7];             // normal-map strength
const ALB_SIZE = 1024, NRM_SIZE = 512;
const DETAIL_DIST = 350;      // m from the camera to a tile's box beyond which steps, curbs and markings are skipped
const RAIL_DIST = 300;        // m from the camera to a tile's box beyond which its railings are skipped (a handrail is a third of a pixel wide there)
const DECAL_DIST = 260;       // m: drains / manholes collapse beyond this

const NOISE = /* glsl */ `
uint rdPcg(uint v) { uint s = v * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
float rdH(vec2 c) { ivec2 i = ivec2(floor(c)); return float(rdPcg(uint(i.x) + rdPcg(uint(i.y) ^ 0x9e3779b9u))) * (1.0 / 4294967295.0); }
float rdN(vec2 p) {   // rdH at the four corners; the two rows are hashed once each
  vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  ivec2 i = ivec2(floor(p));
  uint a = rdPcg(uint(i.y) ^ 0x9e3779b9u), b = rdPcg(uint(i.y + 1) ^ 0x9e3779b9u), x = uint(i.x);
  vec4 h = vec4(rdPcg(x + a), rdPcg(x + 1u + a), rdPcg(x + b), rdPcg(x + 1u + b)) * (1.0 / 4294967295.0);
  return mix(mix(h.x, h.y, u.x), mix(h.z, h.w, u.x), u.y);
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
  float roadK = mod(rmat, 16.0), roadPull = roadK > 7.5 && roadK < 12.5 ? 0.0 : uRoadBias * (lvl < 0.0 ? mix(1.2, 4.6, smoothstep(12.0, 60.0, -mvPosition.z)) : 1.0 + ${BIAS_PER_LEVEL.toFixed(3)} * lvl);
  if (vRoadW.x > ${WARM_ASPHALT.box[0].toFixed(1)} && vRoadW.z > ${WARM_ASPHALT.box[1].toFixed(1)} && vRoadW.x < ${WARM_ASPHALT.box[2].toFixed(1)} && vRoadW.z < ${WARM_ASPHALT.box[3].toFixed(1)}) roadPull *= 0.12;   // (report 113) one asphalt over ways and ground: nothing to win, and the pull drew a dark seam round each way
  mvPosition.xyz *= 1.0 - roadPull;
  gl_Position = projectionMatrix * mvPosition;
  if (lvl < 0.0) ${back(0.07)}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
#define NSETS ${SETS.length}
uniform highp sampler2DArray uRoadAlb, uRoadNrm;
uniform float uRoadPbr;
uniform sampler2D uCovCol; uniform vec4 uCovWin;${PAINT_GLSL}
uniform sampler2D uRoadTones; uniform vec4 uRoadTonesAt;
uniform vec3 uRoadGain[NSETS], uRoadTarget[NSETS];
uniform float uRoadTile[NSETS], uRoadRoughDef[NSETS], uRoadNStr[NSETS];
varying float vRoadMat;
varying vec3 vRoadW, vRoadN;
varying vec4 vRoadInfo;
${NOISE}
${ROCKFACE}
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
  float w = smoothstep(0.2, 0.8, f - 0.1 * dot(a1.rgb - a2.rgb, vec3(1.0)));
  A = mix(a1, a2, w);
  M = textureGrad(uRoadNrm, vec3(uv + (w < 1.0 ? oa : ob), layer), dx, dy);
  if (w > 0.0 && w < 1.0) M = mix(M, textureGrad(uRoadNrm, vec3(uv + ob, layer), dx, dy), w);   // (two copies only where both show)
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
int roadKind = int(vRoadMat + 0.5), roadGut = roadKind >> 4;
roadKind &= 15;
if (roadKind == 13 && vRoadInfo.x > 5.0) roadKind = 14;   // slabs' square laid in pavers between bands (build.js GRID_PAVING), or in plain rows (+ 20: ROW_PAVING)
float roadLay = vRoadInfo.x > 15.0 ? vRoadInfo.x - 20.0 : vRoadInfo.x - 10.0;
int roadLayer = roadKind == 15 ? 0 : roadKind == 14 ? 1 : roadKind == 6 || roadKind == 8 || roadKind == 13 ? 4 : roadKind == 7 ? 0 : roadKind == 9 ? (vRoadInfo.w > 0.5 ? 4 : 6) : roadKind >= 10 ? 7 : roadKind;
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
if (roadKind == 14) {
  float ca = cos(roadLay), sa = sin(roadLay);
  vec2 q = vRoadW.xz - vec2(${GRID_PAVING.at.map((v) => v.toFixed(2)).join(', ')});
  roadP = vec2(ca * q.x + sa * q.y, -sa * q.x + ca * q.y);
}
float roadTile = uRoadTile[roadLayer] * (roadKind == 15 ? 0.62 : 1.0);   // (a pavement's asphalt is finer)
// boards lie across a deck: info.x = its direction
if (roadKind == 5) { float ca = cos(vRoadInfo.x), sa = sin(vRoadInfo.x); roadP = vec2(ca * vRoadW.x + sa * vRoadW.z, ca * vRoadW.z - sa * vRoadW.x); roadT = vec3(ca, 0.0, sa); roadB = vec3(-sa, 0.0, ca); }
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
vec4 roadA = vec4(uRoadTarget[roadLayer], uRoadRoughDef[roadLayer]), roadM = vec4(0.5, 0.5, 1.0, 1.0);
if (uRoadPbr > 0.5) {
  rdTex(roadUv, roadL, roadLayer == 0 || roadLayer == 2, roadDx, roadDy, roadA, roadM);
  roadA.rgb *= uRoadGain[roadLayer];
  if (roadLayer == 0) roadA.rgb = max(mix(uRoadTarget[0], roadA.rgb, roadKind == 15 ? 1.15 : 1.7), 0.02);   // visible aggregate
}
vec3 roadAlb = roadA.rgb;
float roadRough = roadA.a;
float roadAO = mix(1.0, roadM.b, 0.7);
vec2 roadNt = (roadM.rg * 2.0 - 1.0) * uRoadNStr[roadLayer];
// macro variation (world space, the same for overlapping ribbons: no flicker at junctions)
float roadM1 = rdN(vRoadW.xz * 0.13), roadM2 = rdN(vRoadW.xz * 0.031 + 17.0), roadM3 = rdN(vRoadW.xz * 0.6 + 3.0);
roadAlb *= mix(0.9, 1.08, roadM1) * mix(0.93, 1.06, roadM2);
roadRough = clamp(roadRough + (roadM1 - 0.5) * 0.08, 0.05, 1.0);
// setts, slabs, gravel beside a street: as pale as the aerial photo has them there (vColor.z x the carriageways: pavement.js)
if (roadKind > 0 && roadKind < 4 && vColor.z > 0.0) roadAlb *= 0.2 * vColor.z / uRoadTarget[roadLayer].g;
// carriageways, drives, car parks: old asphalt is pale, new asphalt dark, as in the aerial photo (tones.js)
if (roadKind == 0) roadAlb *= 2.55 * texture(uRoadTones, (vRoadW.xz - uRoadTonesAt.xy) * uRoadTonesAt.zw).r;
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
    // the asphalt runs right up to the granite of the curb: a little dust in the gutter, a dark seam at the stone (w20: every street had two rows of
    // setts there by rule; on 24 open street photos from all over the town there is not one)
    if ((roadGut & (roadLat > 0.0 ? 1 : 2)) != 0) {
      float ge = ahw - abs(roadLat);                                                      // m to the curb
      roadAlb *= mix(vec3(1.0), vec3(1.1, 1.07, 1.02), (1.0 - smoothstep(0.1, 0.36, ge)) * (0.3 + 0.7 * roadM3));
      roadAlb *= 1.0 - 0.4 * (1.0 - smoothstep(0.012, 0.03 + roadPx, ge));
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
    float h = rdH(vec2(n, id));
    if (h <= 0.42) {                                                                     // there is one in this stretch
    float h2 = rdH(vec2(n + 71.0, id)), h3 = rdH(vec2(n + 137.0, id));
    float room = 0.5 * (ahw - 0.6);                                                      // half of what one side offers
    vec2 hsz = h2 < 0.45 ? vec2(1.5 + 4.0 * h3, 0.35 + 0.3 * h2) : vec2(0.7 + 1.6 * h3, 0.6 + 1.2 * h2);   // half length, half width
    hsz.y = min(hsz.y, room);
    vec2 c = vec2((n + 0.5) * 13.0 + (h2 - 0.5) * 2.0, 0.12 + room + (h3 - 0.5) * 2.0 * (room - hsz.y));
    if (fract(h * 57.0) < 0.5) c.y = -c.y;
    vec2 dq = abs(vec2(vColor.x, roadLat) - c) - hsz;
    float dist = max(dq.x, dq.y);
    float on = step(hsz.x + 1.0, c.x) * step(c.x + hsz.x + 1.0, vColor.x + vColor.y);
    float inside = on * clamp(0.5 - dist / roadPx, 0.0, 1.0);
    roadAlb *= 1.0 + inside * (h3 < 0.75 ? -0.26 : 0.14);
    float seam = on * clamp((0.014 - abs(dist)) / roadPx + 0.5, 0.0, 1.0) * min(1.0, 0.028 / roadPx);
    roadAlb *= 1.0 - 0.6 * seam;
    }
  }
  // sealed cracks (bitumen-filled, ~12 mm wide, a bit glossy): along the lane joints in places, and
  // short irregular networks in rare spots. Coverage-based width, so they fade out instead of aliasing.
  float crack = 0.0;
  float cwPx = 0.012 / roadPx;                                          // crack width in pixels
  // lane-joint cracks only on two-lane streets, in short pieces (a continuous one read as a black seam
  // down the middle of the old-town streets: QA w9 oldtown-31)
  // (first where there are any at all, by the broad noise: most of a street has none)
  if (ahw > 3.0 && n1 > 0.5 && cwPx > 0.08) {
    float some = smoothstep(0.62, 0.7, rdN(vRoadW.xz * 0.05 + 21.0));
    if (some > 0.0) {
      float x = lx - l0 + 0.12 * (rdN(vRoadW.xz * 0.7 + 9.0) - 0.5);
      float dj = abs(x - (clamp(floor(x / lw), 0.0, n1 - 1.0) + 0.5) * lw);   // to the nearest lane joint (m)
      crack = clamp((max(0.006, 0.5 * roadPx) - dj) / roadPx + 0.5, 0.0, 1.0) * min(1.0, cwPx) * some * smoothstep(0.45, 0.55, rdN(vRoadW.xz * 0.6 + 2.0));
    }
  }
  float netted = cwPx > 0.08 ? smoothstep(0.84, 0.88, rdN(vRoadW.xz * 0.045 + 3.0)) : 0.0;
  // rare, and broken into short pieces (a whole iso-line read as pen-drawn closed loops: QA w9 ouchy-16)
  float pieces = netted > 0.0 ? smoothstep(0.55, 0.62, rdN(vRoadW.xz * 0.9 + 13.0)) : 0.0;
  if (pieces > 0.0) {
    vec2 cp = vRoadW.xz * 1.1 + 5.0;
    float c0 = rdN(cp) - 0.5;
    vec2 cg = vec2(rdN(cp + vec2(0.01, 0.0)) - 0.5 - c0, rdN(cp + vec2(0.0, 0.01)) - 0.5 - c0) / (0.01 / 1.1);
    float dm = abs(c0) / max(length(cg), 1e-3);                         // metres to the iso-line
    float net = clamp((max(0.006, 0.5 * roadPx) - dm) / roadPx + 0.5, 0.0, 1.0) * min(1.0, cwPx) * netted * pieces;
    crack = max(crack, net);
  }
  // sealed cracks read as a slight darkening, not ink (QA w9 stfrancois-27, gare-22, slopes-26)
  roadAlb = mix(roadAlb, roadAlb * 0.55, crack * 0.6);
  roadRough = mix(roadRough, 0.7, crack);
}
if (roadKind == 15) {
  // asphalt of a pavement: no wheels on it. Its tone is measured from joint to joint; trenches and patches of another age with a bitumen seam,
  // hairline cracks, dirt along the house and the kerb, covers. All of it filtered to the pixel.
  roadAlb *= vColor.z > 0.0 ? vColor.z : 1.07;
  roadNt *= 0.6;
  float away = vRoadInfo.w < 0.0 ? -roadLat : roadLat;                                  // m from its middle towards the houses
  float along = vColor.x, id = floor(vRoadInfo.x * 991.0) + (vRoadInfo.w < 0.0 ? 500.0 : 0.0);
  float blot = rdN(vRoadW.xz * 0.9 + 41.0) * 0.6 + rdN(vRoadW.xz * 3.7 + 7.0) * 0.4;
  roadAlb *= mix(0.94, 1.05, blot);
  if (roadHw > 0.3 && min(along, vColor.y) > 0.0) {
    float seam = 0.0;
    for (int k = 0; k < 2; k++) {
      float cell = k == 0 ? 23.0 : 8.7, n = floor(along / cell);
      vec2 q = vec2(n + float(k) * 1709.0, id);
      float h = rdH(q), h2 = rdH(q + vec2(71.0, 0.0)), h3 = rdH(q + vec2(137.0, 0.0)), h4 = rdH(q + vec2(211.0, 0.0));
      vec2 hsz = k == 0 ? vec2(3.0 + 7.5 * h3, 0.2 + 0.25 * h2) : vec2(0.35 + 1.1 * h3 * h3, h2 < 0.4 ? 9.0 : 0.25 + 0.4 * h2);   // half length, half width (9: from kerb to house)
      vec2 mid = vec2((n + 0.5) * cell + (h2 - 0.5) * (cell - 2.0 * hsz.x), hsz.y > roadHw ? 0.0 : (h4 - 0.5) * 2.0 * (roadHw - hsz.y));
      vec2 dq = abs(vec2(along, roadLat) - mid) - hsz;
      float dist = max(dq.x, dq.y), on = step(h, k == 0 ? 0.34 : 0.2) * step(mid.x + hsz.x + 0.5, along + vColor.y);
      roadAlb *= 1.0 + on * clamp(0.5 - dist / roadPx, 0.0, 1.0) * (h4 < 0.72 ? -0.1 - 0.13 * h3 : 0.09);
      seam = max(seam, on * clamp((0.011 - abs(dist)) / roadPx + 0.5, 0.0, 1.0) * min(1.0, 0.022 / roadPx));
    }
    roadAlb *= 1.0 - 0.5 * seam;
    // a cover here and there: round caps of valves, square lids of chambers
    float n = floor(along / 16.3), h = rdH(vec2(n + 37.0, id)), h2 = rdH(vec2(n + 53.0, id)), h3 = rdH(vec2(n + 97.0, id));
    vec2 cq = vec2(along - (n + 0.12 + 0.76 * h2) * 16.3, roadLat - (h3 - 0.5) * 2.0 * max(0.0, roadHw - 0.42));
    float r = h < 0.2 ? 0.085 : 0.3, dc = h < 0.2 ? length(cq) - r : max(abs(cq.x), abs(cq.y)) - r;
    float lid = step(h, 0.32) * clamp(0.5 - dc / roadPx, 0.0, 1.0) * min(1.0, 2.0 * r / roadPx);
    float rim = clamp((0.012 - abs(dc + 0.012)) / roadPx + 0.5, 0.0, 1.0) * min(1.0, 0.024 / roadPx);
    roadAlb = mix(roadAlb, vec3(0.105, 0.1, 0.095) * (0.75 + 0.5 * roadA.g / uRoadTarget[0].g) * (1.0 - 0.5 * rim), lid * 0.9);
  }
  if (roadHw > 0.3) {
    // dirt where nobody walks: a broad uneven band along the house or hedge, a narrow one behind the kerb stone
    float house = smoothstep(roadHw - 0.38 - 0.3 * roadM3, roadHw, away), kerb = smoothstep(roadHw - 0.16, roadHw - 0.02, -away);
    roadAlb *= mix(vec3(1.0), vec3(0.76, 0.77, 0.73), house * (0.45 + 0.55 * blot)) * (1.0 - 0.2 * kerb);
  }
  // stains
  roadAlb *= 1.0 - 0.13 * smoothstep(0.66, 0.84, rdN(vRoadW.xz * 0.42 + 63.0)) * (0.4 + 0.6 * blot);
  // hairline cracks, in some stretches only, broken into pieces
  float fine = 0.005 / roadPx;
  float some = fine > 0.12 ? smoothstep(0.6, 0.7, rdN(vRoadW.xz * 0.06 + 27.0)) : 0.0;
  float pieces = some > 0.0 ? smoothstep(0.46, 0.56, rdN(vRoadW.xz * 0.8 + 19.0)) : 0.0;
  if (pieces > 0.0) {
    vec2 cp = vRoadW.xz * 1.45 + 11.0;
    float c0 = rdN(cp) - 0.5;
    vec2 cg = vec2(rdN(cp + vec2(0.01, 0.0)) - 0.5 - c0, rdN(cp + vec2(0.0, 0.01)) - 0.5 - c0) / (0.01 / 1.45);
    float dm = abs(c0) / max(length(cg), 1e-3);
    float net = clamp((max(0.0025, 0.5 * roadPx) - dm) / roadPx + 0.5, 0.0, 1.0) * min(1.0, fine) * some * pieces;
    roadAlb *= 1.0 - 0.5 * net;
  }
} else if (roadKind == 7) {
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
} else if (roadKind == 4 && vColor.r > 1.0) {
  roadAlb *= vColor.rgb; // treads of a paler stone (tone, pipeline/stairs/by_hand.json)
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
  if (roadKind == 9 && vRoadInfo.w > 2.5) {
    // big squared stones with rough faces in pale mortar (bessieres-pier.js): lat, hw = m along and up the face, vertex colour = their mean colour
    vec2 q = vRoadInfo.yz, ex = dFdx(roadP), ey = dFdy(roadP);
    vec4 r = rockFace(q, max(length(dFdx(q)), length(dFdy(q))), vec4(0.305, 0.64, 0.06, 0.028));
    float det = ex.x * ey.y - ex.y * ey.x, hx = dFdx(r.z), hy = dFdy(r.z);
    vec2 rise = abs(det) > 1e-12 ? vec2(hx * ey.y - hy * ex.y, hy * ex.x - hx * ey.x) / det : vec2(0.0);
    roadAlb = rockColour(vColor.rgb, r, vec2(0.2, 0.5), vColor.rgb * vec3(0.76, 0.73, 0.65)) * mix(0.95, 1.05, w1) * (1.0 - 0.15 * streak);
    roadNt = -rise * min(1.0, 0.85 / max(length(rise), 1e-4));
    roadRough = 0.93;
  } else if (roadKind == 9 && vRoadInfo.w > 0.5) {
    // coursed rubble (grandpont.js): lat, hw = m along and across the courses; seed = share of pale stones among the dark ones.
    // off = 2 (arched.js): larger squared stones in pale mortar
    float large = step(1.5, vRoadInfo.w);
    vec2 q = vRoadInfo.yz; float qpx = 0.5 * (length(dFdx(q)) + length(dFdy(q)));                 // m of wall in a pixel
    float ch = mix(0.17, 0.225, large), cy = q.y / ch + mix(1.0, 0.25, large) * (1.1 * rdN(vec2(q.y * 1.2, 7.0)) + 0.55 * rdN(q * vec2(0.6, 0.4))), ci = floor(cy), cw = mix(0.24, 0.46, rdH(vec2(ci, 71.0))) * mix(1.0, 1.45, large);   // (courses of 13 to 24 cm)
    float cx = q.x / cw + 31.0 * rdH(vec2(ci, 5.0)), sx = floor(cx); sx -= step(cx - sx, 0.55 * rdH(vec2(sx, ci)));
    float jx = min(cx - sx - 0.55 * rdH(vec2(sx, ci)), sx + 1.0 + 0.55 * rdH(vec2(sx + 1.0, ci)) - cx) * cw, jy = fract(cy), sp = step(rdH(vec2(sx + 9.0, ci * 3.0)), 0.28 - 0.2 * large);       // some stones lie two and two in one course
    if (sp > 0.5) { jy *= 2.0; sx += 0.37 * floor(jy); jy = 0.5 * min(fract(jy), 1.0 - fract(jy)); } else jy = min(jy, 1.0 - jy);
    jy *= ch;
    float s1 = rdH(vec2(sx * 11.0 + 1.0, ci + 211.0)), s2 = rdH(vec2(sx * 7.0 + 57.0, ci * 5.0 + 3.0)), away = smoothstep(0.045, 0.15, qpx);
    float s3 = rdH(vec2(sx * 5.0 + 23.0, ci * 7.0 + 91.0));
    vec3 dark = mix(vec3(0.078, 0.084, 0.094), vec3(0.178, 0.180, 0.182), s2) * mix(vec3(1.0), vec3(1.16, 0.98, 0.79), step(0.68, s3)), pale = mix(vec3(0.23, 0.225, 0.21), vec3(0.37, 0.36, 0.33), s2);   // (blue-grey, one in three brownish)
    float joint = 1.0 - smoothstep(0.003 + 0.005 * large, 0.012 + 0.006 * large + qpx, min(jx, jy));
    vec3 stone = s1 < vRoadInfo.x ? pale : dark;
    stone = mix(stone * (1.0 - 0.4 * joint), mix(stone, vec3(0.40, 0.395, 0.375), joint * 0.85), large);
    stone = mix(stone, 0.92 * mix(vec3(0.130, 0.130, 0.128), vec3(0.300, 0.292, 0.270), vRoadInfo.x), away);
    vec3 grain = uRoadPbr > 0.5 ? roadA.rgb / uRoadTarget[4] : vec3(1.0);
    roadAlb = stone * vColor.rgb * mix(vec3(1.0), grain, 0.45) * mix(0.86, 1.1, w1) * (1.0 - 0.2 * streak);
    roadNt = roadNt * 0.6 + (vec2(s2, s1) - 0.5) * 0.3 * (1.0 - away);
    roadRough = 0.88;
  } else if (roadKind == 9) {
    // lime bloom: some stones of the grey Meillerie limestone weather almost white
    float lime = smoothstep(0.7, 0.8, rdN(roadP * vec2(2.4, 3.6) + 41.0)) * smoothstep(0.35, 0.6, rdN(roadP * 0.25 + 9.0));
    roadAlb = mix(roadAlb, vec3(0.40, 0.39, 0.36) * min(vColor.rgb, vec3(1.3)), lime * 0.6);
    roadRough = mix(roadRough, 0.92, lime);
  } else if (vRoadInfo.w > 0.5) {
    // concrete under a coat of paint (bessieres-pier.js): its own colour, hardly a cloud in it
    roadAlb = vColor.rgb * uRoadTarget[7] * mix(0.95, 1.04, w2) * (1.0 - 0.06 * streak);
    roadNt *= 0.25;
    roadRough = 0.8;
  } else {
    roadNt *= 0.8;
    if (vRoadInfo.y > 0.5) {   // a wall beside stairs (src/world/stairs/mesh.js): lat = 1 + m under its top, hw = m over the ground at its foot
      float dn = vRoadInfo.y - 1.0, up = vRoadInfo.z;
      float blot = rdN(roadP * vec2(0.9, 0.7) + 19.0) * 0.65 + rdN(roadP * 3.7 + 31.0) * 0.35;
      float run = smoothstep(0.42, 0.8, rdN(vec2(roadP.x * 3.3, roadP.y * 0.22) + 5.0)) * exp(-dn * 0.7) * vert;
      float foot = (1.0 - smoothstep(0.0, 0.45 + 0.9 * blot, up)) * vert;
      roadAlb *= mix(0.50, 0.74, blot) * vec3(1.0, 0.965, 0.90) * (1.0 - 0.42 * run) * (1.0 - 0.38 * foot);
      roadAlb *= mix(vec3(1.0), vec3(0.93, 1.0, 0.86), 0.7 * foot);                       // moss in the damp
    }
  }
} else if (roadKind == 13) {
  // slabs: the square's own stone (measured on the aerial photo) or warm grey granite, tone per slab, dark joints with grime, some stained / cracked slabs
  float h1 = rdH(slabId + 11.0), h2 = rdH(slabId + 23.0), h3 = rdH(slabId + 37.0);
  vec3 grain = roadAlb / max(uRoadTarget[4], vec3(0.01));
  roadAlb = vColor.r > 0.004 ? mix(vec3(dot(grain, vec3(0.333))), vec3(1.0), 0.45) * vColor.rgb : grain * vec3(0.25, 0.228, 0.205);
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
  if (h3 > 0.93 && roadPx < 0.02 && vColor.r < 0.004) {
    float c0 = rdN(slabF * 2.5 + slabId * 7.0) - 0.5;
    vec2 cg = vec2(dFdx(c0), dFdy(c0));
    float dc = abs(c0) / max(length(cg), 1e-4);                         // pixels to the crack
    roadAlb *= 1.0 - 0.7 * clamp(1.2 - dc, 0.0, 1.0);
  }
  // slabs never lie perfectly flat: a small tilt each (sheen differs slab to slab against the light)
  roadNt = roadNt * 0.6 + (vec2(h2, h3) - 0.5) * 0.05;
  float ca = cos(vRoadInfo.x), sa = sin(vRoadInfo.x);
  roadNt = vec2(ca * roadNt.x - sa * roadNt.y, sa * roadNt.x + ca * roadNt.y);
} else if (roadKind == 14) {
  // light concrete pavers; bands of darker ones, their edges filtered to the pixel
  vec3 stone = roadAlb / max(uRoadTarget[1], vec3(0.01));
  roadAlb = stone * (vColor.r > 0.004 ? vColor.rgb : vec3(0.27, 0.265, 0.255));
  vec2 gs = vec2(${GRID_PAVING.step.map((v) => v.toFixed(2)).join(', ')}), g = abs(mod(roadP - vec2(${GRID_PAVING.first.map((v) => v.toFixed(2)).join(', ')}) + 0.5 * gs, gs) - 0.5 * gs);
  float gw = max(roadPx, 0.02);
  vec2 gb = clamp((${GRID_PAVING.half.toFixed(2)} - g) / gw + 0.5, 0.0, 1.0) * smoothstep(3.0, 1.0, roadPx);
  roadAlb *= 1.0 - 0.24 * max(gb.x, gb.y) * step(vRoadInfo.x, 15.0);
  roadAlb *= 1.0 - 0.12 * smoothstep(0.55, 0.85, rdN(vRoadW.xz * 0.35 + 5.0));
  // (w19) the painting of 2025 lies on the stones: their grain and joints show through (pipeline/cover/riponne.json)
  vec2 cq = (vRoadW.xz - uCovWin.xy) * uCovWin.z;
  if (uCovWin.w > 0.5 && min(cq.x, cq.y) > 0.0 && max(cq.x, cq.y) < 1.0) {
    vec4 paint = coverPaint(textureLod(uCovCol, cq, max(log2(roadPx / 0.16), 0.0)).rgb, roadPx);
    roadAlb = mix(roadAlb, pow(paint.rgb, vec3(2.2)) * mix(vec3(1.0), stone, 0.7), 0.94 * paint.a);
  }
  float ca = cos(roadLay), sa = sin(roadLay);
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
// (report 113) a drive of warm asphalt: the cover picture says where. One tone from edge to edge, on the carriageway and the footways over it: no gutter, no trenches, only the grain
if ((roadKind == 0 || roadKind == 15) && uCovWin.w > 0.5 && vRoadW.x > ${WARM_ASPHALT.box[0].toFixed(1)} && vRoadW.z > ${WARM_ASPHALT.box[1].toFixed(1)} && vRoadW.x < ${WARM_ASPHALT.box[2].toFixed(1)} && vRoadW.z < ${WARM_ASPHALT.box[3].toFixed(1)}) {
  vec2 cq = (vRoadW.xz - uCovWin.xy) * uCovWin.z;
  if (min(cq.x, cq.y) > 0.0 && max(cq.x, cq.y) < 1.0) {
    vec3 cw = textureLod(uCovCol, cq, 0.0).rgb;
    // its outline runs a little ragged, as asphalt meets asphalt, and not in steps of the picture's 16 cm
    vec2 e = vec2(0.14, 0.05) * uCovWin.z, j = (vec2(rdN(vRoadW.xz * 4.0), rdN(vRoadW.xz * 4.0 + 19.0)) - 0.5) * 0.3 * uCovWin.z;
    float w = 0.0;
    for (int i = 0; i < 4; i++) { w += 0.25 * coverWarm(textureLod(uCovCol, cq + j + e, 0.0).rgb); e = vec2(-e.y, e.x); }
    roadAlb = mix(roadAlb, warmGround(cw, roadPx) * mix(1.0, roadA.g / max(uRoadTarget[0].g, 0.01), 0.4), w); roadAO = mix(roadAO, 1.0, w);
  }
}
// ground surfaces stay rough: asphalt and paving bloomed into white glare against the low sun
// (QA w9 slopes-10, ouchy-10); worn road paint a little smoother
if (roadKind < 8 || roadKind > 12) roadRough = max(roadRough, roadKind == 7 ? 0.7 : 0.8);
#ifdef ROAD_IRON
{
  // railings one looks through, procedural: info.w = which. Coverage-filtered, ordered dither (no blending).
  float s = vRoadInfo.y, h = vRoadInfo.z, m = 1.0;
  float px = max(max(length(vec2(dFdx(s), dFdy(s))), length(vec2(dFdx(h), dFdy(h)))), 1e-4);
  #define RCOV(d, hw, per) mix(clamp(((hw) - (d)) / px + 0.5, 0.0, 1.0), min(1.0, 2.0 * (hw) / (per)), smoothstep((per) * 0.15, (per) * 0.6, px))
  if (vRoadInfo.w > ${SLOTS - 0.5}) {
    // front of a hollow post (bessieres-top.js): a ladder of 22 slots, 6 cm wide; s from its middle
    px = max(length(vec2(dFdx(h), dFdy(h))), 1e-4);
    float slot = RCOV(abs(fract((h - 0.52) / 0.0264) - 0.5) * 0.0264, 0.0066, 0.0264) * step(abs(s), 0.03) * step(0.52, h) * step(h, 1.1);
    roadAlb *= 1.0 - 0.88 * slot;
  } else if (vRoadInfo.w > ${SLATS - 0.5}) {
    // a grille of upright bars, 2 x 2 cm, 40 to a field of 3 m: a look that goes through it at an angle moves along it on its way (t), so the
    // gaps are open from in front and close at 70 degrees; what one sees of a bar then is its side
    px = max(length(vec2(dFdx(s), dFdy(s))), 1e-4);
    vec3 look = normalize(cameraPosition - vRoadW);
    float al = dot(vRoadW, roadT), along = dot(look, roadT), way = dFdx(al) * dFdx(s) + dFdy(al) * dFdy(s) < 0.0 ? -1.0 : 1.0;
    float t = 0.02 * along * way / max(dot(look, roadNg), 0.02), lo = min(t, 0.0) - 0.01, hi = max(t, 0.0) + 0.01, mid = 0.5 * (lo + hi);
    float x = (fract((s - mid) / 0.075) - 0.5) * 0.075;                  // from the middle of what the nearest bar hides
    m = max(RCOV(abs(x), 0.5 * (hi - lo), 0.075), step(h, 0.187));       // (they stand on a bar that lies along the foot)
    float front = mix(clamp((0.01 - abs(x + mid)) / px + 0.5, 0.0, 1.0), 0.02 / (hi - lo), smoothstep(0.011, 0.045, px));
    roadNt.x = mix(0.95 * sign(along), roadNt.x, max(front, step(h, 0.187)));
  } else {
    // 1892 cast-iron balustrade: base bar, top rail, two mid rails, balusters every 12 cm, a ring between each pair above the upper mid rail
    m = step(h, 0.07) + step(1.02, h);
    m += RCOV(abs(h - 0.14), 0.02, 1.0) + RCOV(abs(h - 0.64), 0.02, 1.0);
    float bx = abs(fract(s / 0.12) - 0.5) * 0.12;
    m += RCOV(bx, 0.009, 0.12) * step(0.07, h) * step(h, 1.02);
    vec2 q = vec2((fract(s / 0.24) - 0.5) * 0.24, h - 0.83);
    m += RCOV(abs(length(q) - 0.06), 0.008, 0.24) * step(0.66, h) * step(h, 1.0);
    m = clamp(m, 0.0, 1.0);
  }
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
  mat.customProgramCacheKey = () => (iron ? 'roads-pbr-v20-iron' : 'roads-pbr-v20');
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

/** Starts street-worker.js, two of them where the machine has the cores; → Promise of what they made, or null (no worker here, or it failed: then the main thread builds). */
function startStreets() {
  if (typeof Worker === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const start = () => new Worker(new URL('./street-worker.js', import.meta.url), { type: 'module' });
    const job = { root: new URL(dataUrl(''), location.href).href, ways: COLOMBES.ways };
    let w, help = null;
    try { w = start(); } catch { resolve(null); return; }
    const end = (out, why) => { w.terminate(); help?.terminate(); if (why) console.warn('[roads] street worker', why); resolve(out); };
    w.onmessage = ({ data }) => end(data.error ? null : data, data.error);
    w.onerror = (e) => end(null, e.message);
    if (!(navigator.hardwareConcurrency >= 6)) { w.postMessage(job); return; }
    const { port1, port2 } = new MessageChannel();
    try { help = start(); help.onerror = (e) => end(null, e.message); help.postMessage({ ...job, port: port2, helper: true }, [port2]); } catch { w.postMessage(job); return; }
    w.postMessage({ ...job, port: port1 }, [port1]);
  });
}
let early = startStreets(); // with the module, while the main thread still starts the game: it has the longest way to go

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
    alb.mipmapsAutoUpdate = nrm.mipmapsAutoUpdate = false;   // once, when all layers are there
    for (const t of [alb, nrm]) for (let k = 0; k < SETS.length; k += t === alb ? 1 : 3) {
      for (let j = k; j < Math.min(SETS.length, k + (t === alb ? 1 : 3)); j++) t.addLayerUpdate(j);
      t.needsUpdate = true;
      await turn(t === alb ? ALB_SIZE * ALB_SIZE * 4 : NRM_SIZE * NRM_SIZE * 12, { first: true });
      const t0 = performance.now();
      ctx.renderer.initTexture(t);
      mark(`up${t === alb ? 'A' : 'N'}${k}:${Math.round(performance.now() - t0)}`);
    }
    for (const t of [alb, nrm]) buildMips(ctx.renderer, t);
    await frame();
    alb.image.data = null; nrm.image.data = null; // on the GPU now (32 MB)
  }
  return { alb, nrm, gains, sources: sets.map((s) => s.source) };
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

export default {
  name: 'roads',
  async load(ctx) {
    const { THREE, scene, heightfield: hf, assets } = ctx;
    const t0 = performance.now();
    const root = new THREE.Group();
    root.name = 'layer:roads';
    scene.add(root);

    const roads = await assets.loadJSON('roads/roads.json');
    ctx.roads = roads;
    ctx.progress?.('layer:roads', 0.3, 'Streets');
    const tFetch = performance.now();

    const yieldFn = () => new Promise((r) => setTimeout(r, 0));
    const made = early ?? startStreets(); early = null;
    const { ground, body, rails: railTiles, iron: ironArrays, stats, curbs, decals } = await made
      ?? await streetMeshes(await streetFiles(assets), hf, { ways: COLOMBES.ways, yieldFn });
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
      ...coverPicture(ctx),
      ...streetTones(ctx),
    };
    const material = makeMaterial(THREE, uniforms);
    material.polygonOffset = true; material.polygonOffsetFactor = GROUND_OFFSET; material.polygonOffsetUnits = GROUND_OFFSET;
    // only from above: seen from below at a flat angle, that offset pulled the underside through the edge of a deck before it (w19, behind report 21)
    material.side = THREE.FrontSide; material.shadowSide = THREE.DoubleSide;
    const structMaterial = makeMaterial(THREE, uniforms);   // bridge bodies: real geometry, no offset
    const shadows = !!ctx.quality?.shadows;

    let tris = 0, meshes = 0;
    const tiles = [];
    const merged = ground;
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
      if (a.baseCount > 0 && a.baseCount < a.index.length) geom.userData.sections = [a.baseCount, a.index.length];   // far away only the first is drawn (update)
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
    const rails = [], sizes = { position: 3, normal: 3, info: 4, lvl: 1, rmat: 1, color: 3 }, rooms = await loadRooms(assets);
    for (const kind of ['structures', 'rails']) for (const tile of kind === 'rails' ? railTiles : body) {
      if (!tile) continue;
      const a = cutArrays(tile, sizes, rooms); // (an abutment of the Pont Chauderon stood in the subway behind it)
      const geom = new THREE.BufferGeometry();
      for (const [k, n] of Object.entries(sizes)) geom.setAttribute(k, new THREE.BufferAttribute(a[k], n));
      geom.setIndex(new THREE.BufferAttribute(a.index, 1));
      geom.computeBoundingSphere();
      const m = new THREE.Mesh(geom, structMaterial);
      m.name = `roads:${kind}`;
      m.receiveShadow = shadows; m.castShadow = shadows; m.matrixAutoUpdate = false;
      if (kind === 'rails') { m.layers.set(SHADOW_NEAR_LAYER); geom.computeBoundingBox(); rails.push({ mesh: m, box: geom.boundingBox }); }
      root.add(m); meshes++; tris += a.index.length / 3;
    }
    const decalMs = decalMeshes(THREE, ctx, decals, shadows);
    for (const d of decalMs) { root.add(d); meshes++; tris += d.count * 2; }
    // cast-iron balustrades of the big bridges: one small mesh with the discard variant of the material
    const ironMat = makeMaterial(THREE, uniforms, true);
    {
      const a = ironArrays;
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
      for (const r of rails) r.mesh.visible = r.box.distanceToPoint(camPos) < RAIL_DIST * (r.mesh.visible ? 1.05 : 1);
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
