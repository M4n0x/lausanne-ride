// Well-known houses with new fronts on their surveyed volume (w19, src/world/hero-palud/known.js). For every one of them: budgets, finite geometry, a new front wherever
// the old wall is taken away, only walls taken away, no wall or column across a way, and the added parts against the 2025 laser survey.
// The heights were read from the survey once and written down here ([u, c, height] in the frame of the house); reads public/data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { assets } from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { Builder } from '../src/world/hero-palud/geom.js';
import { KNOWN, knownParts } from '../src/world/hero-palud/known.js';
import { PL, palaceFlags } from '../src/world/hero-palud/palace.js';
import { parseFootprints, FOOTPRINTS_FILE } from '../src/world/buildings/colliders.js';
import { loadMaybeGz } from '../src/world/buildings/load.js';
import { partsById, inRing, triangleInRings } from '../src/world/buildings/hide.js';
import { lod2ById } from '../pipeline/hero-flon/lod2.mjs';
import { ownWalls } from '../pipeline/buildings/own_walls.mjs';

const hf = await Heightfield.load(), world = new CollisionWorld(hf), data = await assets.loadJSON('hero-palud/palud.json'), ways = (await assets.loadJSON('roads/roads.json')).ways;
for (const m of ['stairs', 'hero-palud']) await (await import(`../src/world/${m}/colliders.js`)).registerColliders(world, { assets, heightfield: hf, config: {} });
const make = (h, lod) => { const B = new Builder(); h.build(B, { lod }); return B; };
/** Triangles of a model as [x, y, z] x 3, with their bounds. */
const tris = (B) => Object.values(B.parts).flatMap(({ pos: P }) => Array.from({ length: P.length / 9 }, (_, i) => P.slice(9 * i, 9 * i + 9)));
function top(T, x, z) {
  let best = -Infinity;
  for (const P of T) {
    const x1 = P[0] - x, z1 = P[2] - z, x2 = P[3] - x, z2 = P[5] - z, x3 = P[6] - x, z3 = P[8] - z, a = x2 * z3 - x3 * z2, b = x3 * z1 - x1 * z3, c = x1 * z2 - x2 * z1;
    if (!((a >= 0 && b >= 0 && c >= 0) || (a <= 0 && b <= 0 && c <= 0)) || Math.abs(a + b + c) < 1e-9) continue;
    best = Math.max(best, (a * P[1] + b * P[4] + c * P[7]) / (a + b + c));
  }
  return best;
}
/** Does a ray from p along d (at most `far` m) meet a triangle? (Moeller-Trumbore) */
function meets(T, p, d, far) {
  for (const P of T) {
    const e = [P[3] - P[0], P[4] - P[1], P[5] - P[2]], f = [P[6] - P[0], P[7] - P[1], P[8] - P[2]], h = [d[1] * f[2] - d[2] * f[1], d[2] * f[0] - d[0] * f[2], d[0] * f[1] - d[1] * f[0]], a = e[0] * h[0] + e[1] * h[1] + e[2] * h[2]; if (Math.abs(a) < 1e-9) continue;
    const s = [p[0] - P[0], p[1] - P[1], p[2] - P[2]], u = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / a; if (u < -1e-4 || u > 1.0001) continue;
    const q = [s[1] * e[2] - s[2] * e[1], s[2] * e[0] - s[0] * e[2], s[0] * e[1] - s[1] * e[0]], v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / a; if (v < -1e-4 || u + v > 1.0001) continue;
    const t = (f[0] * q[0] + f[1] * q[1] + f[2] * q[2]) / a; if (t > 0 && t < far) return true;
  }
  return false;
}
/** Where the triangles cut the level y: [[x, z], [x, z]] each. */
const cut = (T, y) => T.flatMap((P) => { const s = []; for (let i = 0; i < 3; i++) { const a = 3 * i, b = 3 * ((i + 1) % 3); if ((P[a + 1] > y) !== (P[b + 1] > y)) { const t = (y - P[a + 1]) / (P[b + 1] - P[a + 1]); s.push([P[a] + (P[b] - P[a]) * t, P[a + 2] + (P[b + 2] - P[a + 2]) * t]); } } return s.length === 2 ? [s] : []; });
const off = ([a, b], [x, z]) => { const d = [b[0] - a[0], b[1] - a[1]], t = Math.max(0, Math.min(1, ((x - a[0]) * d[0] + (z - a[1]) * d[1]) / (d[0] ** 2 + d[1] ** 2 || 1))); return Math.hypot(a[0] + d[0] * t - x, a[1] + d[1] * t - z); };

const BUDGET = { ruchonnet3: [30_000, 2800], ruchonnet1: [30_000, 2500], ruchonnet: [32_000, 3000], ruchonnet19: [20_000, 1500], ruchonnet15: [20_000, 1500], centrale31: [18_000, 2500], cinemaModerne: [7500, 1500], eyeHospital: [4500, 350], police: [22_000, 2900], mercerie: [36_000, 3600], academie: [15_000, 1500], palace: [32_000, 2800], savoy: [75_000, 4400], mercier: [16_000, 2800], opera: [9000, 1500], arlaud: [9000, 1500], monrepos: [16_000, 2800], etraz: [14_000, 700], caroline: [24_000, 900], caroline8: [13_000, 800], parkingMontbenon: [6500, 120], parkingRepos: [12_000, 900], closelet: [5000, 400], edipresse: [45_000, 4000], galerieSud: [4500, 340], galerieNord: [4500, 250], petitBas: [9500, 1100], petitMitte: [21_500, 2800], petitHaut: [14_500, 2200], rhodanie2: [14_000, 1500], navigation16: [14_000, 1500], mauborget: [18_000, 2400], arcade: [10_000, 1400], palmiers: [34_000, 4300], grandpont1: [3600, 320], conservatoire: [31_000, 4700] };
// m between an old wall and the new one behind it: the ground floor of Rue Caroline 11 is open under the house, its shops stand 3.4 m back
// (Royal Savoy: the recesses beside the wings are 2.8 m deeper than the survey drew them)
// Houses with their own roof (known.js ownRoof): old walls that stand inside the new house on all four sides do not count.
// (Place de la Navigation 16-18: the survey drew the front up to 0.7 m before the balconies, the windows stand 1.75 m behind their edge)
// (Tour Edipresse: the surveyed walls went straight down, the lobby stands back 3 m under the first floor)
// m2 of old roof at least that a house with its own roof replaces; the smaller of them (one house of a surveyed block of three) by name
// (Place de la Riponne 4: three slopes of a block whose south side stays as surveyed)
// (Cinéma Moderne: its whole surveyed roof measures 589 m², that of Avenue Louis-Ruchonnet 19 573 m², that of number 15 763 m²)
// (Avenue Louis-Ruchonnet 1: 661 m² at the end of a block, the rest belongs to its neighbours)
const ROOF = { ruchonnet1: 640, centrale31: 550, navigation16: 560, arcade: 200, cinemaModerne: 560, ruchonnet19: 540, ruchonnet15: 740 };
// (car park Mon-Repos: the ground floor is an open hall, its back wall stands 7.4 m behind the front, the lanes of the car park end 12 m behind it)
// (Rue Caroline 8: the garage behind the open mouth is 7.6 m deep)
// (Place de la Riponne 4: the shops stand at the back of the walk, 3.2 m behind the arches)
// (opera: the survey had a niche in the back of the stage that is not there: its inner walls stood 2.6 m behind the steel front)
const REACH = { opera: 2.9, arcade: 3.9, caroline8: 8.6, parkingRepos: 12.2, caroline: 3.8, savoy: 3.2, edipresse: 3.2, navigation16: 2.6 };
const LASER = {
  // Avenue Louis-Ruchonnet 3 to 9: flat roofs with their ridges, glass roofs over the stairs, dormers (points on smooth pieces of roof, one every 3.6 m)
  ruchonnet3: [[12.89, -14.09, 475.51], [13, -11.02, 475.87], [13.23, -6.82, 477.39], [12.82, -3.87, 475.49], [13.52, -1.79, 475.43], [16.45, -13.93, 475.61], [16.58, -11.45, 475.82], [17.14, -8.11, 475.62], [16.75, -4, 475.37], [16.92, -1.87, 475.17], [20.31, -14.2, 475.57], [20.35, -11.31, 475.83], [20.05, -7.47, 477.05], [20.41, -3.88, 475.38], [20.59, -1.72, 475.17], [23.3, -14.16, 475.53], [23.77, -11.23, 475.79], [23.47, -7.83, 477.08], [23.33, -3.6, 475.36], [24.02, -1.66, 475.19], [27.73, -13.83, 475.58], [27.14, -10.92, 475.86], [27.33, -7.46, 476.58], [26.96, -3.86, 475.6], [26.98, -1.62, 475.36], [31.21, -14.54, 474.46], [30.94, -10.92, 474.87], [31.49, -6.9, 476.59], [31.09, -3.89, 474.63], [31.39, -1.52, 474.56], [34.44, -14.4, 474.48], [34.5, -10.93, 474.92], [35.09, -7.65, 474.74], [34.53, -4.01, 474.51], [34.76, 0.1, 471.25], [37.64, -14.48, 474.48], [38.22, -11.12, 474.93], [38.16, -7.3, 476.22], [38.15, -3.99, 474.53], [38.32, -1.17, 474.21], [42.35, -14.49, 474.5], [41.71, -11.69, 474.87], [41.18, -7.84, 476.28], [41.64, -3.98, 474.58], [42.33, -1.28, 474.25], [45.41, -14.54, 474.48], [45.45, -11.29, 474.93], [44.12, -7.78, 474.78], [45.02, -3.84, 474.76], [45.42, -1.43, 474.63], [49.39, -14.45, 473.63], [48.89, -11.49, 473.97], [48.94, -7.64, 475.4], [49.2, -4.31, 473.85], [48.82, -1.46, 473.7], [53, -14.17, 473.66], [52.42, -11.19, 473.94], [52.68, -7.73, 474], [52.48, -4.05, 473.65], [52.71, -1.14, 473.27], [56.76, -13.69, 473.72], [55.96, -11.06, 473.95], [56.31, -7.56, 475.53], [56.17, -4.17, 473.62], [55.84, -1.1, 473.28], [59.18, -13.83, 473.69], [59.98, -10.83, 473.96], [59.53, -7.79, 475.55], [60.22, -4.27, 473.66], [60.18, -1.13, 473.26], [63.43, -14.18, 473.63], [62.75, -11.26, 473.98], [63.45, -8.76, 474.08], [63.72, -4.07, 473.84], [63.66, -1.33, 473.67], [67.03, -13.91, 472.91], [66.91, -11.27, 473.11], [66.39, -8.69, 473.24], [66.95, -4.16, 473.09], [67.66, -0.72, 472.18], [70.68, -14, 472.92], [70.21, -11.48, 473.1], [70.76, -7.36, 473.15], [71.29, -4.58, 472.88], [74.09, -13.98, 472.93], [74.2, -11.25, 473.14], [74.17, -7.51, 473.18], [74.02, -4.66, 472.9], [77.84, -13.8, 472.92], [77.87, -11.08, 473.15], [77.75, -7.65, 473.18], [77.67, -4.76, 472.89], [81.29, -13.9, 472.89], [81.41, -11.28, 472.97], [80.87, -7.5, 473.08], [81.33, -4.13, 473.03], [83.76, -1.18, 469.86]],
  // Avenue Louis-Ruchonnet 1: both roofs with their rims and slopes, what stands on them (points on smooth pieces of roof, one every 3.4 m)
  ruchonnet1: [[1.51, -13.83, 464.97], [1.83, -11.36, 464.91], [1.3, -7.73, 464.9], [0.74, -3.93, 464.88], [1.06, -0.72, 464.89], [3.59, -14.14, 465], [4.42, -11.18, 464.86], [4.29, -7.8, 464.84], [4.52, -4.06, 464.81], [4.37, -1.03, 464.87], [7.82, -11.26, 464.88], [7.66, -7.82, 464.75], [7.49, -4.28, 464.75], [7.95, -0.53, 464.91], [11.32, -11.67, 464.98], [11.27, -7.54, 464.78], [11.26, -4.17, 464.78], [11.08, -0.38, 464.92], [14.74, -11.24, 464.95], [14.85, -7.71, 464.86], [14.42, -4.38, 464.87], [14.78, -0.94, 464.89], [17.92, -10.86, 465.01], [18.02, -7.62, 464.92], [17.9, -4.53, 464.91], [18.25, -0.65, 464.94], [21.76, -10.7, 465.01], [21.51, -7.79, 464.85], [21.21, -4.24, 464.85], [21.37, -1.05, 464.88], [24.37, -9.93, 464.97], [24.73, -7.65, 464.82], [24.73, -4, 464.81], [24.56, -0.59, 464.85], [28.09, -7.41, 464.86], [28.46, -4.07, 464.73], [28.3, -1.37, 464.74], [31.63, -7.61, 464.91], [31.79, -4.43, 464.75], [31.61, -1.46, 464.79], [35.03, -7.69, 464.96], [35.04, -4.27, 464.79], [35.33, -1.26, 464.86], [38.29, -7.61, 465.01], [38.32, -4.24, 464.97], [38.46, -0.83, 465.01], [42.08, -7.43, 458.3], [41.77, -4.42, 458.61], [41.61, -0.86, 458.38], [44.68, -6.9, 458.31], [44.98, -4.58, 458.65], [45.04, -0.96, 458.42], [48.46, -6.35, 458.32], [48.51, -4.29, 458.6], [48.72, -0.78, 458.44], [52.04, -4.27, 458.53], [52, -1.1, 458.49], [55.32, -4.22, 458.44], [55.12, -0.89, 458.49], [58.52, -4.33, 458.34], [58.47, -1.13, 458.59]],
  // Avenue Louis-Ruchonnet 15 and 17: flat roof of the annex, eaves, upper edge of the mansard, slopes and ridges of the wings, glass roof over the yard (points on smooth pieces of roof, one every 4.4 m)
  ruchonnet15: [[-14.29, -9.12, 461.35], [-15.26, -5.07, 461.38], [-15.32, -0.71, 461.38], [-10.16, -32.54, 467.9], [-11.13, -27.5, 467.93], [-11.32, -22.54, 468.32], [-11.18, -17.06, 461.37], [-10.92, -14.06, 461.36], [-11.16, -9.71, 461.38], [-11.15, -5.2, 461.37], [-11.07, -0.7, 461.35], [-6.27, -31.79, 471.6], [-6.57, -27.15, 472.35], [-6.79, -22.78, 471.57], [-6.7, -13.9, 461.35], [-6.79, -9.49, 461.4], [-6.69, -5.36, 461.38], [-6.73, -0.71, 461.38], [-2.72, -31.05, 471.62], [-1.61, -26.73, 472.46], [-3.29, -22.67, 471.72], [-1.07, -19.35, 468], [-2.34, -13.95, 461.43], [-2.39, -9.5, 461.42], [-2.34, -5.35, 461.44], [-2.25, -1.11, 461.44], [2.81, -32.05, 467.94], [2.11, -27.31, 472.4], [2.28, -22.8, 471.89], [2.01, -19.34, 471.84], [2.14, -13.85, 471.82], [1.97, -9.7, 471.8], [2.16, -5.51, 471.85], [2.21, -0.88, 471.63], [6.4, -27.18, 472.22], [7.23, -22.75, 472.46], [6.81, -18.5, 472.58], [6.6, -13.96, 472.56], [6.47, -9.61, 472.54], [6.39, -5.19, 472.32], [6.57, -0.78, 471.61], [10.84, -27.23, 471.89], [10.95, -22.64, 471.85], [11.15, -18.26, 471.82], [11.25, -13.55, 472.44], [10.92, -9.85, 471.86], [10.95, -5.04, 471.84], [11.04, -0.82, 471.65], [14.27, -26.15, 468.07], [14.54, -23.43, 467.79], [14.2, -17.52, 461.23], [14.06, -4.41, 468.27], [14.42, -0.49, 467.94]],
  // Avenue Louis-Ruchonnet 19: the four slopes, flat middle, skylight, chimney, balconies of the top floor, parapet of a north bay
  ruchonnet19: [[0.28, -15.44, 475.23], [2.4, -16.7, 475.72], [4.72, -15.3, 476.32], [8.7, -16.14, 476.25], [12.94, -16.14, 476.24], [21.3, -15.3, 476.22], [23.76, -16.14, 475.6], [0.28, -19.9, 475.23], [8.7, -18.46, 475.61], [12.52, -18.46, 475.63], [17.36, -19.3, 475.42], [22.92, -19.02, 475.48], [25.04, -19.16, 475.3], [8.28, -21.02, 474.82], [3.1, -12.72, 475.91], [8.28, -12.86, 477], [17.78, -12.3, 476.95], [23.06, -13.28, 475.78], [2.82, -10, 475.86], [8, -9.58, 476.96], [12.66, -10.7, 477.12], [18.06, -9.44, 476.94], [22.5, -10.14, 475.91], [25.46, -10.42, 475.19], [0.7, -7.96, 475.32], [7.44, -7.4, 476.93], [12.66, -7.54, 477.18], [18.06, -8.1, 476.94], [25.04, -6.84, 475.3], [2.4, -4.18, 475.75], [5.7, -5.16, 476.45], [12.8, -5.3, 476.49], [19.9, -4.46, 476.29], [23.9, -4.46, 475.54], [0.28, -1.86, 475.24], [7.58, -2.7, 475.82], [13.5, -2.7, 475.82], [20.74, -2.28, 475.71], [13.5, -0.5, 475.24], [25.04, -0.08, 475.15], [17.3, -16.28, 477.31], [1.44, 1.32, 472.1], [3.24, 1.18, 472.11], [10.24, 1.04, 472.09], [13.18, 1.88, 472.09], [14.9, 1.6, 472.13], [22.96, 1.46, 472.12], [18.46, -21.44, 472.75], [19.58, -21.44, 472.82]],
  // Avenue Louis-Ruchonnet 23 to 31: tiles of the two wings and of the middle, dormers, boxes, balconies
  ruchonnet: [[-0.6, -21.9, 476.32], [-0.6, -6.7, 476.27], [-0.6, -1.0, 476.29], [1.3, -4.8, 477.66], [3.2, -16.2, 479.07], [3.2, -6.7, 479.07], [5.1, -16.2, 480.52], [5.1, -6.7, 480.48], [7.0, -10.5, 480.75], [8.9, -21.9, 479.31], [8.9, -14.3, 479.25], [12.7, -25.7, 476.5], [12.7, -2.9, 478.05], [14.6, -2.9, 478.07], [16.5, -8.6, 478.64], [16.5, -1.0, 477.03], [20.3, 0.9, 476.09], [22.2, 0.9, 476.1], [24.1, 0.9, 476.09], [26.0, -1.0, 478.15], [27.9, -4.8, 479.05], [29.8, 0.9, 476.11], [31.7, 0.9, 476.11], [33.6, -1.0, 477.07], [35.5, 0.9, 476.12], [43.1, -6.7, 479.67], [46.9, -12.4, 476.62], [46.9, 0.9, 476.06], [48.8, -4.8, 479.07], [50.7, -21.9, 478.33], [50.7, -8.6, 480.08], [52.6, -20.0, 479.7], [52.6, -4.8, 479.69], [54.5, -23.8, 479.22], [54.5, -8.6, 481.09], [56.4, -20.0, 480.23], [56.4, -12.4, 480.2], [56.4, -6.7, 480.19], [58.3, -6.7, 478.82], [58.3, 0.9, 476.41], [60.2, -21.9, 477.43], [60.2, 0.9, 476.39]],
  // (frame = world) the even place nearest to every node of a grid of 7 m: leaning edges, slopes, raised middle, lift houses (left out: its court, the machines in it, which are drawn near only, and the houses next door)
  // Cinéma Moderne: gravel roof that rises to the west, three places on the canopy
  centrale31: [[145.9, -785.2, 505.39], [145.7, -783.2, 505.35], [145.3, -781.0, 505.33], [145.5, -778.4, 505.36], [145.5, -768.8, 512.56], [145.3, -766.2, 512.63], [145.9, -764.0, 512.73], [145.9, -761.6, 512.64], [145.7, -759.6, 512.54], [146.1, -757.0, 512.56], [147.9, -785.6, 505.41], [147.9, -783.6, 505.36], [147.9, -780.8, 505.35], [147.7, -779.0, 505.36], [147.5, -770.4, 512.34], [147.9, -768.8, 513.12], [148.3, -766.2, 513.95], [148.1, -764.0, 513.82], [147.7, -761.4, 513.57], [148.1, -759.2, 512.87], [147.5, -757.0, 512.78], [150.3, -785.6, 505.41], [150.1, -783.2, 505.39], [149.9, -780.8, 505.4], [149.7, -779.0, 505.48], [150.5, -770.8, 512.33], [150.3, -768.8, 513.23], [150.3, -766.4, 514.5], [150.3, -764.0, 514.98], [150.3, -761.8, 513.98], [150.1, -759.2, 512.63], [150.3, -756.8, 509.38], [152.7, -787.2, 505.43], [152.7, -785.6, 505.36], [152.7, -783.2, 505.33], [152.7, -780.8, 505.35], [152.7, -771.2, 512.42], [152.7, -768.8, 513.41], [152.7, -766.4, 514.66], [152.7, -764.0, 515.13], [152.7, -761.8, 514.99], [152.7, -759.4, 512.59], [152.7, -757.0, 509.39], [155.1, -787.4, 505.39], [155.1, -785.6, 505.34], [155.1, -783.2, 505.34], [155.1, -780.8, 505.31], [155.1, -778.4, 505.5], [155.7, -776.4, 505.32], [154.9, -771.0, 512.42], [154.7, -768.8, 513.57], [155.1, -766.4, 514.85], [155.1, -764.0, 515.12], [155.1, -761.6, 514.86], [155.1, -759.6, 512.51], [155.1, -757.4, 509.43], [157.5, -787.8, 505.36], [157.9, -785.8, 505.32], [157.7, -783.4, 505.32], [157.5, -780.8, 505.38], [157.3, -778.2, 505.4], [157.3, -775.8, 505.4], [157.5, -771.2, 512.62], [157.3, -768.8, 514.8], [157.5, -766.4, 515.11], [157.5, -764.0, 515.12], [157.5, -762.4, 514.95], [157.3, -758.8, 509.38], [159.5, -788.0, 505.47], [159.7, -785.6, 505.36], [159.9, -783.0, 505.36], [160.1, -780.6, 505.41], [159.9, -778.4, 505.39], [159.9, -776.0, 505.35], [159.9, -773.8, 505.46], [159.9, -771.4, 512.87], [159.9, -768.8, 514.16], [159.9, -766.6, 515.28], [159.9, -764.2, 515.07], [160.5, -761.8, 513.05], [160.3, -759.2, 509.38], [161.7, -782.8, 505.47], [162.3, -781.2, 505.53], [162.3, -778.4, 505.39], [162.3, -776.0, 505.37], [161.9, -773.8, 505.36], [162.3, -771.2, 513.35], [162.5, -768.8, 513.97], [162.1, -766.8, 514.61], [162.3, -763.8, 513.87], [162.3, -761.8, 512.83], [162.3, -759.2, 509.39], [164.3, -775.6, 505.48], [164.7, -773.6, 509.4], [164.5, -771.2, 512.53], [164.7, -768.8, 512.87], [164.7, -766.4, 513.34], [164.7, -764.0, 513.56], [164.5, -762.2, 512.72], [164.5, -759.4, 509.42], [166.9, -770.4, 509.32], [167.1, -768.8, 509.43], [167.5, -766.6, 509.37], [166.9, -763.4, 512.84], [167.7, -761.0, 509.38], [166.3, -760.0, 509.46], [168.7, -766.2, 509.33], [169.1, -761.8, 509.39]],
  cinemaModerne: [[0.84, -3.28, 442.96], [5.1, -1.69, 442.93], [11.61, -2.94, 442.96], [18.02, -4.31, 442.91], [0.47, -9, 443.14], [4.65, -10.14, 443.11], [11.34, -10.86, 442.98], [15.6, -12.28, 442.91], [1.54, -12.77, 443.16], [5.73, -15.7, 443.06], [12.21, -16.48, 442.94], [-0.31, -21.53, 443.16], [6.92, -23.79, 443.03], [11.92, -24.86, 442.92], [0.07, -29.58, 443.1], [4.34, -30.08, 443], [10.56, -32.42, 442.92], [0.61, -35.36, 442.98], [5.42, -35.44, 442.92], [15.08, 0.88, 438.28], [17.92, 0.28, 438.26], [20.6, -2.87, 438.31]],
  eyeHospital: [[10, -5, 509.97], [20, -8, 509.97], [30, -11, 509.98], [5, -11, 509.98], [40, -5, 510.86], [50, -10, 510.85], [45, -12, 510.85], [5, -17, 510.84], [25, -16, 510.81], [50, -16.5, 510.84], [20, -0.6, 511.02], [45, -0.6, 511.03], [0.7, -7, 511.03], [55.7, -7, 511.01], [47, -18.3, 511.18], [48.5, -2.95, 512.45]],
  police: [[206, -1213, 532.34], [206, -1206, 532.25], [206, -1199, 532.36], [206, -1191.5, 532.27], [206, -1185.5, 531.89], [213, -1227, 531.92], [213, -1220, 532.08], [212.5, -1213, 532.42], [213, -1185, 531.87], [213, -1178, 533.93], [220, -1227, 532.12], [220, -1220, 533.12], [220, -1213, 533.21], [220, -1205.5, 533.12], [220, -1199, 533.1], [220, -1178, 532.25], [227, -1234, 531.67], [227, -1227, 532.24], [227, -1219.5, 533.2], [226.5, -1213, 533.9], [227, -1206, 533.85], [227, -1199, 533.72], [227, -1192, 533.01], [227, -1178, 532.21], [227, -1171.5, 531.66], [234, -1227, 532.12], [234, -1220, 533.14], [234, -1213, 533.18], [234, -1206, 533.18], [234, -1199, 533.23], [233.5, -1192.5, 532.89], [234, -1178, 532.22], [234, -1171.5, 531.67], [240.5, -1227, 531.98], [241, -1220, 531.98], [241.5, -1213, 532.13], [241, -1178, 532.2], [241, -1171, 532.27], [247.5, -1213, 532.15], [248, -1206.5, 533.78], [248, -1199, 532.12], [248, -1192, 532.4], [248, -1185, 532.07], [247.5, -1178, 531.74]],
  // old hospital, Rue Mercerie 24: eaves, slopes, ridges and hips of the three wings, terrace beside the stairs
  mercerie: [[-2, 16.6, 526.11], [6, 16.6, 526.16], [15, 16.6, 526.2], [-13, 13, 529.09], [-6, 13, 529.6], [3, 13, 529.4], [11, 13, 529.38], [17, 13, 529.27], [-7, 7.45, 534.84], [0, 7.45, 534.85], [5, 7.45, 534.82], [11, 7.45, 534.74], [-3, 1, 528.66], [5.5, 1, 528.68], [0, 3.5, 531.13], [9, 2, 529.75], [16.1, -10, 530.37], [16.1, -5, 530.39], [16.1, 0, 530.33], [-11.1, -10, 530.57], [-11.1, -5, 530.81], [-11.1, 1, 530.83], [18.8, -8, 527.89], [18.8, 3, 527.77], [13.5, -9, 528.18], [13, -1, 527.87], [-8.5, -9, 528.46], [-8.5, -3, 528.49], [-14, -6, 527.96], [-14, 1, 528.07], [19, 12, 527.72], [17, 8, 529.66], [-13.5, 9, 528.5], [14, -14, 527.53], [18, -13.7, 527.63], [-13, -13.7, 527.92], [21.9, 3, 514.54], [21.9, 10, 514.57], [21.9, -0.5, 514.52]],
  // Hôtel Alpha-Palmiers (frame: the map): planted roofs, gallery round the garden, west block, street house, low roof in the west, terrace of the deep yard
  palmiers: [[-312, -529.5, 482.86], [-303, -528, 482.04], [-289.5, -528, 480.36], [-309, -520.5, 468.61], [-321, -519, 482.04], [-291, -519, 479.31], [-313.5, -513, 468.82], [-298.5, -513, 469.04], [-279, -513, 478.04], [-322.5, -510, 484.38], [-288, -507, 468.92], [-313.5, -504, 469.06], [-279, -501, 477.13], [-321, -496.5, 484.37], [-289.5, -496.5, 468.97], [-307.5, -492, 469.12], [-282, -492, 477.07], [-273, -490.5, 482.75], [-261, -490.5, 482.76], [-292.5, -487.5, 477.04], [-330, -486, 468.22], [-307.5, -483, 477.03], [-277.5, -483, 482.75], [-318, -480, 477.01], [-294, -478.5, 482.72], [-285, -478.5, 482.77], [-307.5, -472.5, 482.74], [-319.5, -471, 482.78], [-328.5, -469.5, 482.75], [-268.5, -499, 468.36], [-333.5, -475, 487.22]],
  // music school, Rue de la Grotte 2: metal roofs, glass ridges and their ends, deck and pyramid of the pavilion, lift house, both roof terraces with their parapets, footbridges, curved gables
  conservatoire: [[-20, -6, 499.22], [-34, -6, 499.24], [-20, -9, 499.36], [-26, -14.72, 501.51], [-15, -14.72, 501.56], [-20, -12.5, 500.79], [-30, -17, 500.85], [-26, -22.5, 499.19], [-34, -20.5, 499.35], [-62, -6, 499.25], [-78, -9, 499.35], [-70, -14.72, 501.59], [-62, -17, 500.88], [-78, -22.5, 499.21], [-54, -24.5, 499.59], [-42, -5, 499.57], [-52, -14.72, 504.38], [-44, -14.72, 504.3], [-48.05, -10.5, 503.16], [-48.2, -20, 503.72], [-5, -25, 494.77], [-2.2, -27.5, 494.75], [-90, -20, 494.67], [-92.5, -8, 494.68], [-0.4, -24, 495.75], [-0.4, -10, 495.75], [-94.6, -12, 495.9], [-6, -34, 494.74], [-90, -32, 494.77], [-48.05, -2.6, 501.52], [-48.05, -26.8, 501.59]],
  // Rue du Grand-Pont 1: thin roof along the street and along the walkway, canopy over the parapet
  grandpont1: [[-1.14, -5, 495.71], [-1.46, -7, 495.72], [-1.78, -9, 495.71], [-2.1, -11, 495.73], [-2.42, -13, 495.71], [-2.74, -15, 495.72], [-3.06, -17, 495.71], [-3.38, -19, 495.71], [-3.7, -21, 495.71], [-3.82, -23, 495.7], [0.8, -3.4, 495.7], [3, -3.4, 495.71], [6, -3.4, 495.68], [9, -3.4, 495.69], [0.8, -0.4, 495.66]],
  // Avenue de Rhodanie 2: roof edge along the straight front, round the corner and over the wing; parapet of the wing
  rhodanie2: [[3, -0.22, 386.53], [6, -0.22, 386.53], [12, -0.22, 386.54], [17.83, -0.92, 386.58], [23.06, -3.69, 386.54], [26.97, -8.07, 386.53], [28.28, -10.7, 386.54], [29.44, -16.5, 386.58], [-1.94, -2.3, 386.56], [-6.14, -6.59, 386.59], [-14.47, 0.6, 380.77], [-10.47, 0.62, 380.75], [-6.47, 0.64, 380.77], [-2.47, 0.65, 380.77]],
  // Place de la Navigation 16-18: terrace of the fifth floor, both roofs, band over the shops, roof edge of the low shops
  navigation16: [[10, -0.5, 394.08], [14, -0.5, 394.12], [22, -0.5, 394.1], [23.5, -3, 394.12], [8, -14, 400.27], [12, -14, 400.17], [14, -10, 400.21], [16, -14, 397.35], [3.2, -14, 397.06], [2.5, -24, 397.07], [4, 1, 379.37], [8, 1, 379.38], [12, 1, 379.37], [27, 1.5, 379.41], [31, 1.5, 379.43], [35, 1.5, 379.41], [39, 1.5, 379.42]],
  // Rue Mauborget 4-12, Rue des Terreaux 2-10: ridges and slopes of the wings, flat top of the pavilion, canopy of the shop
  mauborget: [[27, -10, 517.29], [18, -5, 517.57], [37, -24, 520.99], [11, 2, 499.73], [3, -7, 517.99], [23, -17, 517.41], [9, -5, 521.51], [-19, -29, 518.25], [-6, -20, 517.67], [1, -16, 517.21], [-25, -37, 517.09], [0, -13, 517.56], [-1, -11, 517.86]],
  // Place de la Riponne 4: eaves and slopes to the square, dormers, slopes and dormers of the bend, of the west and the east end, glass pyramid, plant and vent on the ridge
  arcade: [[1, 0.85, 512.89], [4, 0.85, 512.84], [8, 0.85, 512.86], [12, 0.85, 512.87], [15, 0.85, 512.89], [19, 0.85, 512.83], [23, 0.85, 512.87], [25, 0.85, 512.9], [3, -2, 514.72], [3, -5, 515.9], [11, -3, 515.41], [11, -6, 517.55], [15.1, -4, 516.1], [18.8, -6, 517.53], [22.5, -3, 515.44], [8.7, -7, 518.23], [13.19, -1, 516.24], [16.97, -1, 516.2], [20.64, -1, 516.19], [24.42, -1, 516.15],
    [27.38, 1.93, 513.04], [29.6, 3.94, 512.96], [31.83, 5.95, 512.94], [29.92, -0.89, 515.45], [32.15, 1.12, 515.55], [33.63, 2.46, 515.23], [37.09, 1.32, 516.2], [36.52, 0.75, 516.22], [38.73, -1.43, 516.22], [33.62, 2.22, 515.38], [1.68, -5.54, 516.22], [1.99, -9.26, 516.23], [2.31, -13.03, 516.16], [2.63, -7.3, 514.73], [3.95, -11, 515.29], [12.85, -9.35, 519.63], [10, -9, 518.87], [23.3, -8.2, 519.35]],
  // Tour Edipresse: roof, lift house; roofs of the pavilions, the plant on the western one
  edipresse: [[2, -2, 507.1], [10, -4, 507.1], [10, -21, 507.1], [4, -12, 509.6], [6, -10, 509.6], [15, -12, 466.8], [32, -12, 466.9], [22, -20, 466.7], [-4, -12, 466.6], [-9, -18, 466.6], [24, -26, 468.1], [24, -30.4, 469.0], [24, -32.9, 469.0]],
  // Le Closelet: attic beside the round gable, the gable, roof edge along the Avenue d'Ouchy
  closelet: [[1, -0.2, 448.87], [2, -0.2, 448.87], [11, -0.2, 448.92], [12, -0.2, 448.9], [4.3, -0.2, 449.85], [5, -0.2, 450.28], [6, -0.2, 450.39], [7, -0.2, 450.31], [8, -0.2, 450.0]],
  // the ledge under the roof edge, beside the letters
  parkingMontbenon: [[8, 0.2, 482.98], [20, 0.2, 482.98], [35, 0.2, 482.98], [88, 0.2, 482.98], [104, 0.2, 482.98], [121, 0.2, 482.98]],
  // car park Mon-Repos: parapet, railing, white board over the entrance, blue board, yellow band of the station
  parkingRepos: [[32, 0, 512.03], [44, 0, 512.02], [56, 0.05, 512.03], [68, 0.05, 512.03], [80, 0, 512.02], [92, 0.05, 512.03], [102, 0, 512.05], [40, -0.43, 512.97], [70, -0.43, 512.98], [90, -0.43, 512.96]],
  // Rue Caroline 8: canopy along the bent front, slab of the eaves, parapet of the green middle
  caroline8: [[14, 2.3, 521.82], [16, 2.3, 521.86], [18, 2.3, 521.88], [22.56, 1.79, 521.82], [26.64, 0.55, 521.87], [30.51, -1.44, 521.78], [33.94, -3.5, 521.86], [37.37, -5.56, 521.86], [40.8, -7.62, 521.84], [46.37, -10.96, 521.83], [1.5, 0.3, 536.63], [12, 0.3, 536.63], [15.5, 0.3, 536.6], [18, 0.05, 537.55], [20.01, -0.05, 537.57], [21.99, -0.33, 537.56], [23.92, -0.85, 537.5], [25.82, -1.5, 537.54]],
  // roof edge to the street and to the west, both canopies, roof edge of the north wing
  caroline: [[2, 0.05, 539.98], [8, 0.05, 540.03], [15, 0.05, 539.92], [22, 0.05, 539.97], [27, 0.05, 540.09], [-18.41, -25.82, 539.96], [-15.95, -35.04, 539.96], [-47.43, 23.65, 519.61], [-40.63, 18.34, 519.59], [-34.76, 13.77, 519.61], [-20.4, 4.69, 520.51], [-19.31, 4.27, 520.53], [14.93, -44.61, 534.45], [5.37, -47.99, 534.48]],
  // number 4: edge of the terrace, roof of the set-back floor; number 2: ledges, terrace, roof slab of the bays, lift tower
  etraz: [[10, 0.6, 525], [18, 0.6, 525], [15, -1.8, 528], [29, 1.35, 522.3], [29, 0.7, 522.3], [44, 0.7, 522.3], [34, 1.5, 525.25], [36.4, 2.4, 525.3], [39, 2.2, 525.25], [30, 0.2, 525.1], [45, 0.2, 525.1], [36.4, -1.5, 528.4], [36.4, 0.3, 528.4], [35, -4.5, 528.4], [37.8, -4.5, 528.4]],
  // pediment, attic, edge of the stage tower
  opera: [[19.2, -33.8, 506.37], [8.1, -42.6, 506.29], [8.1, -38.6, 506.24], [17.1, -1.2, 498.76], [19.5, -1.2, 500.33], [21.9, -1.2, 499.58], [23.1, -1.2, 498.7]],
  arlaud: [[8.6, -4.9, 517.0], [17.2, -4.9, 517.0], [8.9, -0.95, 514.45], [16.7, -0.95, 514.4], [-0.2, -8.5, 514.1], [25.9, -8.5, 514.1]],
  monrepos: [[14, 2, 515.97], [16, 2, 515.98], [14, 4, 515.97], [9, -22.8, 515.96], [12, -22.9, 515.96], [0.4, -0.3, 529.1], [24.3, -0.4, 529.14], [0.4, -15.6, 529.0], [16.4, -5.8, 531.1], [12.4, 0.3, 528.82], [12.4, -16.4, 528.71]],
  // the six pinnacles, the roofs behind the towers
  mercier: [[29.59, 0.11, 524.7], [48.78, 0.26, 524.7], [52.4, 3.63, 524.7], [54.8, 23.72, 524.7], [33.79, 26.99, 524.7], [51.2, 27.29, 524.6], [52.25, 12.75, 520.92], [52.25, 14.25, 521.03], [52.75, 13.25, 521.06], [52.75, 14.75, 520.96], [46.25, 25.75, 520.97], [46.25, 26.25, 520.96], [46.75, 26.25, 521.01], [47.25, 25.75, 521.0], [47.25, 26.25, 520.99]],
  // tower roof: eaves, spirelets, lantern; (the tip: TIP)
  academie: [[26.57, -3.77, 552.59], [27.02, -3.32, 552.95], [27.92, -3.77, 552.58], [27.92, -3.32, 552.96], [28.37, -3.32, 553.13], [28.82, -3.32, 552.98], [29.72, -3.77, 552.6], [29.27, -0.62, 561.7], [29.27, -0.17, 561.69], [30.17, -3.32, 552.91], [30.17, -1.52, 554.54], [30.62, -2.87, 553.04], [30.62, 0.73, 552.99], [31.07, -2.42, 552.68], [31.07, -1.97, 552.68]],
  // porch: roof and flowers; round gable of the pavilion
  palace: [[39.15, 2.55, 503.29], [40.25, 3.65, 503.32], [40.25, 4.75, 504.1], [41.35, 2.55, 503.38], [41.35, 4.75, 504.09], [43.55, 3.65, 503.31], [45.75, 2.55, 503.31], [45.75, 4.75, 504.12], [47.95, 3.65, 503.32], [50.15, 2.55, 503.29], [39.35, 0.05, 521.2], [41.55, 0.05, 523.59], [42.65, 0.05, 524.24], [44.85, -1.05, 524.85], [45.95, 0.05, 524.6], [47.05, 0.05, 524.33], [48.15, 0.05, 523.84]],
  // terrace of the tower with its glazed storey, porch: the slope and the two gables; then the roofs: eaves, slopes and ridges of the wings and the middle parts,
  // attic, lift houses, terraces and halls to the garden
  savoy: [[4, -10, 436.8], [4, -16, 436.76], [9, -10, 436.32], [63, -10, 436.43], [63, -16, 436.39], [58, -10, 436.58], [6, -12, 437.89], [60.3, -12, 437.88], [6, -21.3, 436.0], [60, -21.3, 435.82], [20, -3.8, 430.11], [20, -6.5, 433.88], [47, -6.5, 433.92], [20, -10, 435.33], [44, -10, 435.27], [20, -14.2, 436.71], [48, -14.2, 436.61], [18, -21.4, 433.75], [50, -21.4, 433.71], [15.2, -10.4, 437.99], [48.2, -10.6, 436.55], [33.5, -21.5, 437.37], [18, -31, 415.52], [22, -33, 415.4], [29.2, -11.8, 442.04], [25.5, -13.5, 438.18], [26.5, -17.5, 440.84], [27.5, -16.5, 440.72], [28.5, -14.5, 440.78], [29.5, -18.5, 440.85], [29.5, -13.5, 440.83], [30.5, -17.5, 440.83], [30.5, -12.5, 441.98], [31.5, -17.5, 440.84], [31.5, -12.5, 442.04], [32.5, -17.5, 440.61], [33.5, -15.5, 440.7], [34.5, -14.5, 440.83], [35.5, -17.5, 440.63], [35.5, -12.5, 441.96], [36.5, -17.5, 440.63], [36.5, -12.5, 441.99], [37.5, -16.5, 440.7], [38.5, -13.5, 440.75], [39.5, -15.5, 440.66], [40.5, -16.5, 440.61], [26.5, -0.7, 419.08], [26.5, 0.3, 417.62], [28.5, 1.3, 417.83], [29.5, 1.3, 416.84], [30.5, 1.3, 416.71], [31.5, 1.3, 416.78], [32.5, 1.3, 416.82], [33.5, 1.3, 416.79], [34.5, 1.3, 416.8], [35.5, 1.3, 416.8], [36.5, 1.3, 416.8], [37.5, 1.3, 417.65], [40.5, 0.3, 417.53]],
  // both fronts of the Galerie Saint-François: balcony, cornice, attic; cornice, curved gable, attic beside it
  galerieSud: [[0.92, 1.42, 502.61], [3.42, 1.42, 502.45], [8.42, 1.42, 502.26], [0.92, 0.9, 517.16], [5.92, 0.9, 517.05], [11.42, 0.9, 517.07], [17.42, 0.9, 517.14], [3.42, 0.3, 517.38], [9.92, 0.3, 517.27], [17.42, 0.3, 517.24], [0.92, -0.25, 519.53], [5.92, -0.25, 519.59], [11.42, -0.25, 519.59], [15.42, -0.25, 519.48]],
  galerieNord: [[2.42, 1.35, 517.17], [14.42, 1.35, 517.15], [16.9, 1.35, 517.2], [9.42, 1.35, 519.3], [7.92, 1.35, 519.47], [6.42, 1.35, 519.07], [4.92, 1.35, 517.93], [2.42, 0.2, 519.61], [4.92, -0.1, 519.84], [14.42, 0.2, 519.87], [11.92, 0.2, 519.86], [15.6, 0, 519.92]],
  // Rue du Petit-Chêne (frame = world): cornices and ledges of the houses from the station up to Saint-François
  petitBas: [[-378.58, -388.57, 474.35], [-375.02, -407.87, 471.45], [-374.02, -411.04, 471.37], [-372.33, -423.52, 484.35], [-371.15, -423.27, 484.19], [-369.1, -428.96, 484.21], [-310.09, -447.69, 470.25], [-331.85, -422.57, 470.09], [-336.41, -407.33, 470.12]],
  petitMitte: [[-255.33, -487.69, 479.07], [-254.23, -487.9, 478.96], [-250.06, -489.3, 478.92], [-243.85, -492.3, 484.07], [-241.39, -492.87, 482.15], [-225.25, -499.82, 482.07], [-222.35, -501.66, 482.37], [-214.45, -505.88, 481.96], [-204, -511.99, 481.88]],
  petitHaut: [[-183.29, -533.43, 491.58], [-175.75, -545.2, 491.69], [-159.56, -507.52, 496.1], [-183.06, -514.81, 496.2], [-169.69, -496.57, 496.15], [-159.95, -557.33, 495.77], [-158.94, -559.3, 495.76], [-157.96, -561.27, 495.77], [-153.99, -577.49, 512.89], [-151.62, -580.09, 501.17], [-145.63, -594.27, 500.93]],
};

// share of the old wall that may end in the open: where the walls stand back under the eaves, the outermost strip of the old corners does
// (Place de la Navigation 16-18: the top floor to the avenue stands 3.6 m back, laser; the survey drew one wall up to the roof;
// Rue Mauborget: the drum of the old dome in the court stood upright where the new glass slopes, a step of the old roof is under the new one)
// (Rue Caroline 8: the survey cut the lower corner of the house off by half a metre; in the laser the neighbour's wall goes on there in one line)
// (Place de la Riponne 4: the walk is cut out of the surveyed house itself, few old walls are left; at its two corners they stood 0.3 to 0.8 m outside the new ones, under the eaves)
// (police headquarters: the north-west corner of the raised roof stood 0.3 m further out)
// (Avenue Louis-Ruchonnet 23 to 31: the survey's south-east corner stood 0.23 m beside the one wall and 0.32 m before the other)
// (Avenue Louis-Ruchonnet 15: the survey's north-east corner stood 0.56 m beside the wall over the yard and half a metre before the one along the avenue, its south-west corner 0.5 to 0.9 m outside both walls, all under the eaves; the laser has points on the new walls up to the new corners and none on the old ones)
// (Avenue Louis-Ruchonnet 1: the survey's south-east corner stood 1.3 m before the south wall, beside the end of the east wall: one point of 69 since the city build has divided the old wall there)
// (Avenue Louis-Ruchonnet 3: the survey drew the annex before it 2 m too high; in the laser its terrace lies at 456.15, over it only the leaves of a vine)
const AIR = { ruchonnet3: 0.01, ruchonnet1: 0.015, ruchonnet15: 0.025, ruchonnet: 0.01, arcade: 0.04, savoy: 0.025, navigation16: 0.01, mauborget: 0.01, caroline8: 0.05, police: 0.003 };
// Walls of the old survey that do not exist, by name (lines on the map, x z x z ...): the laser of 2025 has no point on any of them. Everywhere else such a house may not have a single hole.
// (w20y: it was a share of the places before; how many of them lie on those walls changes with the level the walls of a block start from)
// Hôtel Alpha-Palmiers: a back 10 m before the real one, walls inside the house and through its court (where the real ones stand: test/palmiers.test.js);
// music school: the side of the garage door, cut 1.4 m deep into the front where the wall goes through now, and the return of the same niche at the other end
// eye hospital: two returns, 0.4 m wide, where the surveyed link begins behind the wing: the real wing ends 0.2 m further in and 0.4 m further back
const PHANTOM = {
  palmiers: [
    [-273.3, -498.7, -276.1, -508.6, -276.8, -513.5, -285.8, -522, -286.9, -522.8, -288.7, -524.1, -294.3, -527.5, -302.8, -530.9, -310.9, -533, -314.3, -533.9, -315, -533.7],
    [-278.2, -497, -279.9, -500.3], [-290.6, -505, -292.9, -508], [-294.5, -482.5, -296.3, -482.9], [-300.7, -480.5, -301.6, -481.3], [-331.3, -472.1, -331.7, -472.1], [-297.8, -518.5, -301.5, -520.8],
    [-308.5, -523.5, -309.8, -523.9], [-311.3, -524.3, -313.3, -523.7, -312.8, -522.6, -318.1, -510.6, -318.6, -510.7], [-316.3, -533.3, -322.5, -524.4, -324.2, -520.8, -326.1, -514.6],
    [-325.9, -515.4, -326.3, -518.1, -329.8, -518.6], [-326.6, -480.2, -327.4, -482.6, -329, -490.8]],
  conservatoire: [[-14, -504.9, -15.8, -505.3], [-16.3, -495, -18.1, -495.4]],
  eyeHospital: [[-909, -1182.6, -908.7, -1182.4], [-863.4, -1150.7, -863, -1150.3]],
};
// Courts the old survey laid a flat roof over, as rings on the map: the laser of 2025 sees the ground there, and the model has to be open too.
// Police headquarters: a sheet at 528 m over the whole court, more than 3,500 points of the laser on its ground at 517.1, cars in it in the aerial picture
const OPEN = { police: [239, -1209.6, 244.45, -1209.6, 244.55, -1199.6, 240.4, -1183.25, 216.05, -1183.3, 210.5, -1198.3, 210.5, -1208, 215.8, -1208] };
const phantom = (key, x, z) => PHANTOM[key]?.some((l) => { for (let i = 0; i + 3 < l.length; i += 2) if (off([[l[i], l[i + 1]], [l[i + 2], l[i + 3]]], [x, z]) < 0.3) return true; return false; });
// (Rue du Grand-Pont 1: 495.74 the roof, 496.0 the sign of the metro, drawn near only)
const TIP = { ruchonnet3: 477.82, ruchonnet1: 466.5, ruchonnet: 482.05, ruchonnet19: 477.85, ruchonnet15: 475.3, centrale31: 516.05, cinemaModerne: 444.6, eyeHospital: 512.45, police: 535, mercerie: 535.2, academie: 571.7, mercier: 529.2, savoy: 461.0, opera: 506.35, arlaud: 517.0, monrepos: 531.1, etraz: 528.42, caroline: 540.05, caroline8: 538.95, parkingMontbenon: 484.81, parkingRepos: 512.98, closelet: 450.4, edipresse: 512.3, galerieSud: 519.5, galerieNord: 519.92, petitBas: 484.2, petitMitte: 493.3, petitHaut: 512.9, rhodanie2: 386.54, navigation16: 400.46, mauborget: 528.9, arcade: 519.85, palmiers: 487.24, grandpont1: 495.87, conservatoire: 507.25 }, UNDER = { palace: 526.4 };   // highest point of the model or, where the surveyed roof is higher, its limit

for (const [key, h] of Object.entries(KNOWN)) {
  const near = make(h, 'near'), far = make(h, 'far'), T = tris(near), F = h.frame(), parts = knownParts(key, data[key]?.blocks ?? []);
  test(`${key}: budgets, finite geometry, stands on a surveyed house`, () => {
    assert.ok(near.triangles <= BUDGET[key][0], `near ${near.triangles}`); assert.ok(far.triangles <= BUDGET[key][1], `far ${far.triangles}`);
    for (const B of [near, far]) for (const p of Object.values(B.parts)) for (const a of ['pos', 'nrm', 'uv', 'col']) assert.ok(p[a].every(Number.isFinite), a);
    assert.ok(parts.length && !data[key].blocks.includes(null), 'no block');
  });
  test(`${key}: what is added stands as in the laser survey`, () => {
    for (const [lod, t] of [['near', T], ['far', tris(far)]]) {
      const y = t.reduce((m, P) => Math.max(m, P[1], P[4], P[7]), -Infinity); assert.ok(TIP[key] ? Math.abs(y - TIP[key]) < 0.2 : y < UNDER[key], `${lod}: highest point ${y.toFixed(2)}`);
      const e = LASER[key].map(([u, c, y]) => { const p = F(u, 0, c); return [Math.abs(top(t, p[0], p[2]) - y), u, c]; }).sort((a, b) => a[0] - b[0]);
      assert.ok(e[e.length >> 1][0] < 0.2, `${lod}: median ${e[e.length >> 1][0]}`); assert.ok(e.at(-1)[0] < 0.55, `${lod}: ${JSON.stringify(e.at(-1))}`);
    }
  });
  if (h.cut) test(`${key}: hides nothing of the surveyed house, its openings are cut out of the mesh`, () => assert.equal(partsById(parts), null)); // (that a new wall stands in each of them: test/passerelle-grand-pont.test.js)
  else test(`${key}: a new front wherever the old wall is gone, and only walls go`, async () => {
    const L = await lod2ById([...new Set(parts.map((p) => p.id))]), P = partsById(parts), holes = [], out = F.dir(0, 0, 1); let walls = 0, flat = 0, n_ = 0; const roof = [0, 0]; const reach = REACH[key] ?? 2.2;
    for (const [id, S] of L) for (const { v } of S) {
      const m = [0, 1, 2].map((k) => (v[0][k] + v[1][k] + v[2][k]) / 3); if (!triangleInRings(...v.flat(), P.get(id))) continue;
      const e = [0, 1, 2].map((k) => v[1][k] - v[0][k]), f = [0, 1, 2].map((k) => v[2][k] - v[0][k]), n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], A = Math.hypot(...n) / 2; if (A < 0.3) continue;
      if (Math.abs(n[1]) > A) { flat += A; if (h.ownRoof && m[1] > hf.getHeight(m[0], m[2]) + 2) { const y = top(T, m[0], m[2]), hit = Math.abs(y - m[1]) < 1.5 || y > m[1]; if (y === -Infinity && OPEN[key] && inRing(m[0], m[2], OPEN[key])) continue; roof[1] += A; if (hit) roof[0] += A; else if (process.env.HOLES) console.log(F.inv(m).map((v) => v.toFixed(1)).join(' '), 'new', y.toFixed(1), A.toFixed(0)); } continue; } if (Math.abs(n[1]) > 0.1 * A) continue; walls += A;   // (steep roofs: seen from above, see the laser test)
      const d = Math.hypot(n[0], n[2]) || 1, N = [n[0] / d, 0, n[2] / d], g = hf.getHeight(m[0], m[2]); // the new wall stands within 2.2 m of the old one (under wide eaves), or before it (its short sides); 0.35 m at the eaves
      for (const [a, b] of [[1 / 3, 1 / 3], [0.15, 0.15], [0.7, 0.15], [0.15, 0.7]]) { const q = [0, 1, 2].map((k) => v[0][k] + e[k] * a + f[k] * b); if (q[1] < g + 0.5 || (h.ownRoof && [N, [-N[0], 0, -N[2]], [N[2], 0, -N[0]], [-N[2], 0, N[0]]].every((D) => [-1.5, 1.5].every((r) => meets(T, [q[0] + r * N[0], q[1], q[2] + r * N[2]], D, 60))))) continue; n_++; if (![[q[1], N], [q[1] - 0.35, N], [q[1], out], [q[1] - 0.35, out]].some(([y, D]) => meets(T, [q[0] - D[0] * reach, y, q[2] - D[2] * reach], D, 2 * reach)) && !phantom(key, q[0], q[2])) holes.push([...q.map((x) => +x.toFixed(1)), id]); }
    }
    assert.ok(walls > 300, `walls taken away: ${walls.toFixed(0)} m²`); if (h.ownRoof) { assert.ok(roof[1] > (ROOF[key] ?? 800), `${roof[1]} m² of roof`); assert.ok(roof[0] / roof[1] > 0.93, `own roof over ${(100 * roof[0] / roof[1]).toFixed(1)} % of the old one`); } else assert.ok(flat < walls * 0.12, `roof taken away: ${flat.toFixed(0)} of ${walls.toFixed(0)} m²`); if (process.env.HOLES) { const o = F(0, 0, 0), t = F(1, 0, 0), n = F(0, 0, 1), loc = (q) => [(q[0] - o[0]) * (t[0] - o[0]) + (q[2] - o[2]) * (t[2] - o[2]), q[1], (q[0] - o[0]) * (n[0] - o[0]) + (q[2] - o[2]) * (n[2] - o[2])].map((x) => x.toFixed(1)).join('/'); console.log(key, 'holes u/y/c', holes.map(loc).join(' ')); }
    assert.ok(holes.length <= n_ * (AIR[key] ?? 0), `${holes.length} holes of ${n_} points: ${JSON.stringify(process.env.HOLES ? holes : holes.slice(0, 5))}`);
  });
  if (h.divide) test(`${key}: a wall of the block that runs on beside the model is divided where the model begins`, async () => {
    // (the game takes a triangle away by its middle: at Rue Caroline 8 a wall 29 m long stood through the new front, w27; a wall that runs from one ring of a block into the next lies within the model)
    const L = await lod2ById([...new Set(parts.map((p) => p.id))]), bad = []; let seen = 0; const whole = parts.filter((p) => !p.details);
    for (const id of new Set(whole.map((p) => p.id))) { const rings = whole.filter((p) => p.id === id).map((p) => p.ring); for (const { v } of L.get(id) ?? []) {
      const e = [0, 1, 2].map((k) => v[1][k] - v[0][k]), f = [0, 1, 2].map((k) => v[2][k] - v[0][k]), n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; if (Math.abs(n[1]) > 0.3 * Math.hypot(...n)) continue;
      const [a, b] = [[0, 1], [1, 2], [2, 0]].map(([i, j]) => [v[i], v[j]]).sort((p, q) => Math.hypot(q[0][0] - q[1][0], q[0][2] - q[1][2]) - Math.hypot(p[0][0] - p[1][0], p[0][2] - p[1][2]))[0], l = Math.hypot(a[0] - b[0], a[2] - b[2]);
      let within = 0; for (let s = 0.05; s < l; s += 0.1) if (rings.some((ring) => inRing(a[0] + ((b[0] - a[0]) * s) / l, a[2] + ((b[2] - a[2]) * s) / l, ring))) within += 0.1;
      if (within > 1.3) { seen++; if (l - within > 1) bad.push(`${within.toFixed(1)} of ${l.toFixed(1)} m at (${a[0].toFixed(1)}, ${a[2].toFixed(1)})`); }
    } }
    assert.ok(seen > 3, `${seen} walls in the rings`); assert.deepEqual(bad, []);
  });
  test(`${key}: no wall, column or step across a way`, () => {
    const b = [Infinity, -Infinity, Infinity, -Infinity]; for (const P of T) for (let i = 0; i < 9; i += 3) { b[0] = Math.min(b[0], P[i]); b[1] = Math.max(b[1], P[i]); b[2] = Math.min(b[2], P[i + 2]); b[3] = Math.max(b[3], P[i + 2]); }
    let n = 0; // (area: the outline of a square runs along the houses, nobody walks on it)
    const ends = new Set(ways.filter((w) => w.kind === 'steps').flatMap((w) => [w.pts.slice(0, 2), w.pts.slice(-2)]).map(String)), stairs = (w) => w.kind === 'steps' || ends.has(String(w.pts.slice(0, 2))) || ends.has(String(w.pts.slice(-2)));
    for (const w of ways) if (!w.tunnel && !w.bridge && !w.layer && !w.area) for (let i = 0; i + 3 < w.pts.length; i += 2) {
      const p = [w.pts[i], w.pts[i + 1]], q = [w.pts[i + 2], w.pts[i + 3]]; if (Math.max(p[0], q[0]) < b[0] || Math.min(p[0], q[0]) > b[1] || Math.max(p[1], q[1]) < b[2] || Math.min(p[1], q[1]) > b[3]) continue;
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      for (let s = 0; s <= l; s += 0.5) { const x = p[0] + ((q[0] - p[0]) * s) / l, z = p[1] + ((q[1] - p[1]) * s) / l; if (x < b[0] || x > b[1] || z < b[2] || z > b[3]) continue; const y = world.groundAt(x, z, hf.getHeight(x, z) + 1).y; n++;
        const near_ = T.filter((P) => Math.min(P[1], P[4], P[7]) < y + 1.7 && Math.max(P[1], P[4], P[7]) > y + 0.4 && Math.min(P[0], P[3], P[6]) < x + 1 && Math.max(P[0], P[3], P[6]) > x - 1 && Math.min(P[2], P[5], P[8]) < z + 1 && Math.max(P[2], P[5], P[8]) > z - 1);
        for (const h_ of [0.5, 1.6]) for (const c of cut(near_, y + h_)) assert.ok(off(c, [x, z]) > 0.3, `way ${w.id} ${w.kind} at ${x.toFixed(1)}, ${z.toFixed(1)}: the model stands on it`);
        // (the landing of open stairs lies on a block over the ground: whoever comes along the way stands on the block)
        const block = world.collide(x, z, 0.3, y), over = block.hit && stairs(w) && `${block.id}`.startsWith('stairs:') ? world.groundAt(x, z, y + 5).y : y;
        assert.equal(world.collide(x, z, 0.3, over).hit, false, `way ${w.id} at ${x.toFixed(1)}, ${z.toFixed(1)} is blocked`); }
    }
    assert.ok(n >= 0);
  });
}

test('every model finds the surveyed house it stands for (Avenue d\'Ouchy 3 lost it: the old walls stood in the windows of the gym)', () => {
  assert.deepEqual(Object.keys(data).filter((k) => data[k]?.block === null || data[k]?.blocks?.includes(null)), []);
  assert.equal(data.ouchy3.block, 1472);
});

test('the real shops and signs of a ground floor stay where a house keeps them', () => {
  const all = knownParts('palace', [7]), shops = partsById(all, true)?.get(7) ?? [], every = partsById(all).get(7);
  assert.equal(every.length, all.length); assert.equal(shops.length, all.filter((p) => !p.keepShops).length); assert.ok(shops.length < every.length);
  const F = KNOWN.palace.frame(), at = (u) => { const p = F(u, 0, 0); return [p[0], p[2]]; }; // the shops at the east end stay, the hotel's own door goes
  assert.equal(shops.some((r) => inRing(...at(7), r)), false); assert.equal(every.some((r) => inRing(...at(7), r)), true); assert.equal(shops.some((r) => inRing(...at(45), r)), true);
});

test('Lausanne Palace: front as on the photos (report 82): clean ashlar over a banded base, round and flat awnings, scrolled rails without flowers, four flags', () => {
  const h = KNOWN.palace, near = make(h, 'near'), far = make(h, 'far'), F = h.frame();
  const list = (B, m) => { const p = B.parts[m], o = []; for (let i = 0; i < p.pos.length; i += 9) o.push({ v: [0, 3, 6].map((k) => F.inv([p.pos[i + k], p.pos[i + k + 1], p.pos[i + k + 2]])), col: p.col.slice(i, i + 3), pat: p.pat[i / 3], ny: p.nrm[i + 1] }); return o; };
  const area = (t) => { const [a, b, c] = t.v, u = [0, 1, 2].map((k) => b[k] - a[k]), w = [0, 1, 2].map((k) => c[k] - a[k]); return Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2; }, sum = (l) => l.reduce((s, t) => s + area(t), 0);
  for (const B of [near, far]) { // no blotchy stone anywhere: 14 above, 15 in the ground floor, -1 for trims
    const s = list(B, 'stone'); assert.ok(sum(s.filter((t) => t.pat === 14 && Math.min(...t.v.map((p) => p[1])) > 501)) > 700); assert.ok(sum(s.filter((t) => t.pat === 15 && Math.max(...t.v.map((p) => p[1])) < 502.1)) > 250); assert.equal(s.filter((t) => ![14, 15, -1].includes(t.pat)).length, 0);
  }
  const paint = list(near, 'paint'), red = paint.filter((t) => t.col[0] > 0.3 && t.col[1] < 0.04 && t.v.every((p) => p[2] < 2)), green = paint.filter((t) => t.col[1] > 1.15 * t.col[0] && t.col[1] > 1.5 * t.col[2] && t.v.every((p) => p[1] > 504.6));
  assert.equal(green.length, 0, 'flower boxes on the balconies');
  const over = (u, y) => red.filter((t) => t.v.every((p) => Math.abs(p[0] - u) < 1.1 && Math.abs(p[1] - y) < 0.9)), mid = PL.pavilion.mid; // round over the arched windows of the second floor, flat on the first
  assert.ok(over(mid, PL.floors[2] + 2.4).length > 40, `round awning: ${over(mid, PL.floors[2] + 2.4).length}`); const flat = over(mid, PL.floors[1] + 2.3).length; assert.ok(flat > 3 && flat < 12, `flat awning: ${flat}`);
  const rail = paint.filter((t) => Math.max(...t.col) < 0.03 && t.v.every((p) => p[0] > mid - 3.8 && p[0] < mid + 3.8 && p[1] > PL.floors[1] - 0.05 && p[1] < PL.floors[1] + 1 && p[2] > 1.2)); assert.ok(rail.length > 150, `scrolled rail: ${rail.length}`);
  const flags = palaceFlags();
  assert.deepEqual(flags.map((f) => f.pattern), ['ch', 'vd', 'white', 'navy']);
  for (const [i, u] of [41.5, 43.2, 46.85, 48.8].entries()) {
    const p = F.inv(flags[i].anchor);
    assert.ok(Math.abs(p[0] - u) < 0.05 && p[2] > 5 && p[1] > PL.porch.y1 + 2.0, `flag at ${u}: ${p}`);
  }
});

test('Royal Savoy (report 113): own roofs with chimneys and turrets, the stone gate on the avenue as in the laser, its pillars stop the rider and its drive is free', async () => {
  const { SV } = await import('../src/world/hero-palud/savoy.js'), { RF } = await import('../src/world/hero-palud/savoy-roof.js');
  const T = tris(make(KNOWN.savoy, 'near')), F = KNOWN.savoy.frame(), at = (u, c) => { const p = F(u, 0, c); return [p[0], p[2]]; }, A = SV.gate, q = (s) => at(A.a[0] + s * Math.SQRT1_2, A.a[1] + s * Math.SQRT1_2);
  for (const [u, c, y] of [...RF.chimneys, ...SV.tower.turrets.filter((t) => t[2]).map(([u, c, , y]) => [u, c, y + 2.4])]) { const [x, z] = at(u, c), h = Math.max(...T.flatMap((P) => [0, 3, 6].filter((i) => Math.hypot(P[i] - x, P[i + 2] - z) < 0.4).map((i) => P[i + 1]))); assert.ok(Math.abs(h - y) < 0.3, `chimney or turret at ${u}, ${c}: ${h}`); }
  for (const [s, y] of [[4, 416.3], [12.4, 416.3], [6.5, 419.7], [9.8, 419.7]]) { const [x, z] = q(s); assert.ok(Math.abs(top(T, x, z) - y) < 0.3, `gate at ${s}: ${top(T, x, z)}`); } // laser 2025
  for (const s of [...A.tall, ...A.low]) { const [x, z] = q(s); assert.ok(world.insideSolid(x, z, hf.getHeight(x, z)), `pillar at ${s}`); }
  for (const s of [7.6, 8.1, 8.6]) { const [x, z] = q(s); assert.ok(!world.collide(x, z, 0.35, hf.getHeight(x, z)).hit && !world.insideSolid(x, z, hf.getHeight(x, z)), `drive at ${s}`); }
  // the terrace goes on under the cloth roof, level, up to the house (laser: 411.9), and nobody rides off its side
  for (const [u, c] of [[13, -30], [16, -33], [20, -31], [20, -35]]) { const [x, z] = at(u, c); assert.ok(Math.abs(world.groundAt(x, z, 412).y - 411.9) < 0.15, `terrace at ${u}, ${c}: ${world.groundAt(x, z, 412).y}`); }
  assert.ok(world.collide(...at(11.7, -33.5), 0.35, 411.97).hit, 'side of the terrace');
  for (const [u, c] of SV.planters) assert.ok(world.collide(...at(u, c), 0.3, hf.getHeight(...at(u, c))).hit, `tub at ${u}, ${c}`);
});

test('Royal Savoy as on the photos (report 113): dormers in every roof, sun blinds on the avenue side, yellow walls up to the deck of the tower, pale rough stone below, and the light version keeps the outline', async () => {
  const { K, SV } = await import('../src/world/hero-palud/savoy.js'), { DORMERS } = await import('../src/world/hero-palud/savoy-roof.js'), { panes } = await import('../src/world/hero-palud/glass.js');
  const near = make(KNOWN.savoy, 'near'), far = make(KNOWN.savoy, 'far'), F = KNOWN.savoy.frame(), same = (P, v, c) => [0, 1, 2].every((k) => Math.abs(P.col[3 * v + k] - c[k]) < 1e-6);
  // one upright pane in the steep part of a roof = one dormer: [u0, u1, c0, c1] of the glass, how many
  const at = (B, y0, y1) => { const g = B.parts.glass, w = panes(g), m = new Map(); for (let v = 0; v < w.room.length; v++) { const p = F.inv([g.pos[3 * v], g.pos[3 * v + 1], g.pos[3 * v + 2]]), k = [w.room[v], w.pane[4 * v + 2].toFixed(3), w.pane[4 * v + 3].toFixed(3), F.inv([g.pos[3 * v] + g.nrm[3 * v], 0, g.pos[3 * v + 2] + g.nrm[3 * v + 2]]).map((x, i) => (i === 1 ? 0 : Math.round(x - p[i])))].join(), foot = p[1] - w.pane[4 * v + 1], q = m.get(k) ?? { u: [Infinity, -Infinity], c: [Infinity, -Infinity], foot, h: w.pane[4 * v + 3], w: 2 * w.pane[4 * v + 2] }; q.u = [Math.min(q.u[0], p[0]), Math.max(q.u[1], p[0])]; q.c = [Math.min(q.c[0], p[2]), Math.max(q.c[1], p[2])]; m.set(k, q); } return [...m.values()].filter((q) => q.foot > y0 && q.foot < y1 && q.h > 0.9 && q.w > 0.8 && q.w < 1.9); };
  for (const [lod, B] of [['near', near], ['far', far]]) {
    const D = at(B, 430.35, 431.2), T = at(B, 443, 444.5), n = (u0, u1, c0, c1) => D.filter((q) => q.u[0] > u0 && q.u[1] < u1 && q.c[0] > c0 && q.c[1] < c1).length;
    assert.equal(n(-2, 13.5, -3.2, 0), DORMERS.street, `${lod}: north-east wing, street`); assert.equal(n(53, 68, -3, 0), DORMERS.street, `${lod}: south-west wing, street`);
    assert.equal(n(-2, 1.2, -25, -1), DORMERS.end, `${lod}: end on the avenue`); assert.equal(n(65.3, 68, -25, -1), DORMERS.end, `${lod}: south-west end`);
    assert.equal(n(13.2, 25, -5, -3), DORMERS.middle, `${lod}: middle part, north-east`); assert.equal(n(42, 53, -5, -3), DORMERS.middle, `${lod}: middle part, south-west`); assert.equal(T.length, DORMERS.tower, `${lod}: tower`);
  }
  const cloth = (B, u0, u1) => { const P = B.parts.paint; let n = 0; for (let v = 0; v < P.col.length / 3; v += 3) if (same(P, v, K.cloth)) { const p = F.inv(P.pos.slice(3 * v, 3 * v + 3)); if (p[0] > u0 && p[0] < u1) n++; } return n; };
  assert.ok(cloth(near, -1, 0.95) >= 60 && cloth(far, -1, 0.95) >= 30, 'sun blinds of the avenue side'); assert.equal(cloth(near, 66.3, 68), 0, 'the other end has them rolled up');
  // tones: yellow walls, the tower too; rough stone much paler than the grey of old, and its own pattern
  assert.ok(K.wall[0] > 2 * K.wall[2] && K.trim[0] < 2 * K.trim[2]); assert.ok(Math.min(...K.stone) > 0.35);
  for (const B of [near, far]) { const P = B.parts.stone; let high = 0, rough = 0; for (let v = 0; v < P.pat.length; v += 3) { const p = F.inv(P.pos.slice(3 * v, 3 * v + 3)); if (same(P, v, K.wall) && p[0] > 25 && p[0] < 42 && p[1] > 432.7) high++; if (P.pat[v] === 17) { rough++; assert.ok(same(P, v, K.stone)); assert.ok(p[1] < 420.1); } } assert.ok(high > 10, 'the tower is yellow up to its deck'); assert.ok(rough > 10, 'rough stone'); }
  // outline of the light version: seen from the street and from the avenue, walls, roofs and turrets of both are as high (metal spikes are too thin to count)
  const top_ = (B, dir) => { const m = new Map(); for (const P of [B.parts.stone, B.parts.roof]) for (let v = 0; v < P.pos.length / 9; v++) for (let s = 0; s <= 1; s += 0.25) for (const [i, j] of [[0, 1], [1, 2], [2, 0]]) { const q = F.inv([0, 1, 2].map((k) => P.pos[9 * v + 3 * i + k] * (1 - s) + P.pos[9 * v + 3 * j + k] * s)); if (q[2] > 2 || q[2] < -26) continue; const b = Math.floor(q[dir] / 1.5); m.set(b, Math.max(m.get(b) ?? -Infinity, q[1])); } return m; };
  for (const dir of [0, 2]) { const a = top_(near, dir), b = top_(far, dir), d = [...a.keys()].filter((k) => k * 1.5 > (dir ? -24 : 0) && k * 1.5 < (dir ? -2 : 65)).map((k) => Math.abs(a.get(k) - (b.get(k) ?? 0))).sort((x, y) => x - y); assert.ok(d[Math.floor(d.length * 0.9)] < 1.2, `outline ${dir}: ${d.slice(-5).map((x) => x.toFixed(2))}`); }
});

test('the outlines show every hand-made house where its own walls stand, and show it once: all that is set down beside houses keeps clear of them', async () => {
  // (w36: a row of bicycles had been put into the wall of the Avenue Louis-Ruchonnet 5: the survey's outline was cut away there for the model, and to the pipeline the house was gone)
  // Houses the survey drew elsewhere or not at all, whose outlines were cut away before that rule (m2 of their ground without an outline; nothing has been set down there)
  const BARE = { palmiers: 970, police: 600, parkingRepos: 104, opera: 38, mercerie: 27 }, found = [];
  const rings = parseFootprints(await loadMaybeGz(assets, FOOTPRINTS_FILE)).map(({ ring }) => { const P = Array.from({ length: ring.length / 2 }, (_, i) => [ring[2 * i], ring[2 * i + 1]]); return { P, box: [0, 1].flatMap((k) => [Math.min(...P.map((p) => p[k])), Math.max(...P.map((p) => p[k]))]) }; });
  const within = (P, x, z) => P.reduce((c, [a, b], i) => { const [u, w] = P[(i + P.length - 1) % P.length]; return (b > z) !== (w > z) && x < ((u - a) * (z - b)) / (w - b) + a ? !c : c; }, false);
  for (const name of Object.keys(KNOWN)) {
    let bare = 0, twice = 0; for (const { ring: W } of ownWalls(name)) { const [x0, x1, z0, z1] = [0, 1].flatMap((k) => [Math.min(...W.map((p) => p[k])), Math.max(...W.map((p) => p[k]))]);
      for (let x = x0; x < x1; x += 0.5) for (let z = z0; z < z1; z += 0.5) if (within(W, x, z) && W.every((p, i) => off([p, W[(i + 1) % W.length]], [x, z]) > 0.3)) { const n = rings.filter(({ P, box: b }) => x > b[0] && x < b[1] && z > b[2] && z < b[3] && within(P, x, z)).length; if (!n) bare += 0.25; if (n > 1) twice += 0.25; } }
    if (bare > (BARE[name] ?? 5)) found.push(`${name}: ${bare} m2 of the house without an outline`); if (twice > 5) found.push(`${name}: ${twice} m2 of the house in two outlines`);
  }
  assert.deepEqual(found, [], '"walls" in pipeline/buildings/collider_patches.json');
});
