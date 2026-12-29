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
import { partsById, inRing, triangleInRings } from '../src/world/buildings/hide.js';
import { lod2ById } from '../pipeline/hero-flon/lod2.mjs';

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

const BUDGET = { academie: [15_000, 1500], palace: [32_000, 2800], savoy: [75_000, 4400], mercier: [16_000, 2800], opera: [9000, 1500], arlaud: [9000, 1500], monrepos: [16_000, 2800], etraz: [14_000, 700], caroline: [24_000, 900], caroline8: [13_000, 800], parkingMontbenon: [6500, 120], parkingRepos: [12_000, 900], closelet: [5000, 400], edipresse: [45_000, 4000], galerieSud: [4500, 340], galerieNord: [4500, 250], petitBas: [9500, 1100], petitMitte: [21_500, 2800], petitHaut: [14_500, 2200], rhodanie2: [14_000, 1500], navigation16: [14_000, 1500], mauborget: [18_000, 2400], arcade: [10_000, 1400] };
// m between an old wall and the new one behind it: the ground floor of Rue Caroline 11 is open under the house, its shops stand 3.4 m back
// (Royal Savoy: the recesses beside the wings are 2.8 m deeper than the survey drew them)
// Houses with their own roof (known.js ownRoof): old walls that stand inside the new house on all four sides do not count.
// (Place de la Navigation 16-18: the survey drew the front up to 0.7 m before the balconies, the windows stand 1.75 m behind their edge)
// (Tour Edipresse: the surveyed walls went straight down, the lobby stands back 3 m under the first floor)
// m2 of old roof at least that a house with its own roof replaces; the smaller of them (one house of a surveyed block of three) by name
// (Place de la Riponne 4: three slopes of a block whose south side stays as surveyed)
const ROOF = { navigation16: 560, arcade: 200 };
// (car park Mon-Repos: the ground floor is an open hall, its back wall stands 7.4 m behind the front, the lanes of the car park end 12 m behind it)
// (Rue Caroline 8: the garage behind the open mouth is 7.6 m deep)
// (Place de la Riponne 4: the shops stand at the back of the walk, 3.2 m behind the arches)
const REACH = { arcade: 3.9, caroline8: 8.6, parkingRepos: 12.2, caroline: 3.8, savoy: 3.2, edipresse: 3.2, navigation16: 2.6 };
const LASER = {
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
const AIR = { arcade: 0.04, savoy: 0.025, navigation16: 0.01, mauborget: 0.01, caroline8: 0.05 };
const TIP = { academie: 571.7, mercier: 529.2, savoy: 461.0, opera: 506.35, arlaud: 517.0, monrepos: 531.1, etraz: 528.42, caroline: 540.05, caroline8: 538.95, parkingMontbenon: 484.81, parkingRepos: 512.98, closelet: 450.4, edipresse: 512.3, galerieSud: 519.5, galerieNord: 519.92, petitBas: 484.2, petitMitte: 493.3, petitHaut: 512.9, rhodanie2: 386.54, navigation16: 400.46, mauborget: 528.9, arcade: 519.85 }, UNDER = { palace: 526.4 };   // highest point of the model or, where the surveyed roof is higher, its limit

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
  test(`${key}: a new front wherever the old wall is gone, and only walls go`, async () => {
    const L = await lod2ById([...new Set(parts.map((p) => p.id))]), P = partsById(parts), holes = [], out = F.dir(0, 0, 1); let walls = 0, flat = 0, n_ = 0; const roof = [0, 0]; const reach = REACH[key] ?? 2.2;
    for (const [id, S] of L) for (const { v } of S) {
      const m = [0, 1, 2].map((k) => (v[0][k] + v[1][k] + v[2][k]) / 3); if (!triangleInRings(...v.flat(), P.get(id))) continue;
      const e = [0, 1, 2].map((k) => v[1][k] - v[0][k]), f = [0, 1, 2].map((k) => v[2][k] - v[0][k]), n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], A = Math.hypot(...n) / 2; if (A < 0.3) continue;
      if (Math.abs(n[1]) > A) { flat += A; if (h.ownRoof && m[1] > hf.getHeight(m[0], m[2]) + 2) { const y = top(T, m[0], m[2]), hit = Math.abs(y - m[1]) < 1.5 || y > m[1]; roof[1] += A; if (hit) roof[0] += A; else if (process.env.HOLES) console.log(F.inv(m).map((v) => v.toFixed(1)).join(' '), 'new', y.toFixed(1), A.toFixed(0)); } continue; } if (Math.abs(n[1]) > 0.1 * A) continue; walls += A;   // (steep roofs: seen from above, see the laser test)
      const d = Math.hypot(n[0], n[2]) || 1, N = [n[0] / d, 0, n[2] / d], g = hf.getHeight(m[0], m[2]); // the new wall stands within 2.2 m of the old one (under wide eaves), or before it (its short sides); 0.35 m at the eaves
      for (const [a, b] of [[1 / 3, 1 / 3], [0.15, 0.15], [0.7, 0.15], [0.15, 0.7]]) { const q = [0, 1, 2].map((k) => v[0][k] + e[k] * a + f[k] * b); if (q[1] < g + 0.5 || (h.ownRoof && [N, [-N[0], 0, -N[2]], [N[2], 0, -N[0]], [-N[2], 0, N[0]]].every((D) => [-1.5, 1.5].every((r) => meets(T, [q[0] + r * N[0], q[1], q[2] + r * N[2]], D, 60))))) continue; n_++; if (![[q[1], N], [q[1] - 0.35, N], [q[1], out], [q[1] - 0.35, out]].some(([y, D]) => meets(T, [q[0] - D[0] * reach, y, q[2] - D[2] * reach], D, 2 * reach))) holes.push([...q.map((x) => +x.toFixed(1)), id]); }
    }
    assert.ok(walls > 300, `walls taken away: ${walls.toFixed(0)} m²`); if (h.ownRoof) { assert.ok(roof[1] > (ROOF[key] ?? 800), `${roof[1]} m² of roof`); assert.ok(roof[0] / roof[1] > 0.93, `own roof over ${(100 * roof[0] / roof[1]).toFixed(1)} % of the old one`); } else assert.ok(flat < walls * 0.12, `roof taken away: ${flat.toFixed(0)} of ${walls.toFixed(0)} m²`); if (process.env.HOLES) { const o = F(0, 0, 0), t = F(1, 0, 0), n = F(0, 0, 1), loc = (q) => [(q[0] - o[0]) * (t[0] - o[0]) + (q[2] - o[2]) * (t[2] - o[2]), q[1], (q[0] - o[0]) * (n[0] - o[0]) + (q[2] - o[2]) * (n[2] - o[2])].map((x) => x.toFixed(1)).join('/'); console.log(key, 'holes u/y/c', holes.map(loc).join(' ')); }
    assert.ok(holes.length <= n_ * (AIR[key] ?? 0), `${holes.length} holes of ${n_} points: ${JSON.stringify(holes.slice(0, 5))}`);
  });
  test(`${key}: no wall, column or step across a way`, () => {
    const b = [Infinity, -Infinity, Infinity, -Infinity]; for (const P of T) for (let i = 0; i < 9; i += 3) { b[0] = Math.min(b[0], P[i]); b[1] = Math.max(b[1], P[i]); b[2] = Math.min(b[2], P[i + 2]); b[3] = Math.max(b[3], P[i + 2]); }
    let n = 0; // (area: the outline of a square runs along the houses, nobody walks on it)
    for (const w of ways) if (!w.tunnel && !w.bridge && !w.layer && !w.area) for (let i = 0; i + 3 < w.pts.length; i += 2) {
      const p = [w.pts[i], w.pts[i + 1]], q = [w.pts[i + 2], w.pts[i + 3]]; if (Math.max(p[0], q[0]) < b[0] || Math.min(p[0], q[0]) > b[1] || Math.max(p[1], q[1]) < b[2] || Math.min(p[1], q[1]) > b[3]) continue;
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      for (let s = 0; s <= l; s += 0.5) { const x = p[0] + ((q[0] - p[0]) * s) / l, z = p[1] + ((q[1] - p[1]) * s) / l; if (x < b[0] || x > b[1] || z < b[2] || z > b[3]) continue; const y = world.groundAt(x, z, hf.getHeight(x, z) + 1).y; n++;
        const near_ = T.filter((P) => Math.min(P[1], P[4], P[7]) < y + 1.7 && Math.max(P[1], P[4], P[7]) > y + 0.4 && Math.min(P[0], P[3], P[6]) < x + 1 && Math.max(P[0], P[3], P[6]) > x - 1 && Math.min(P[2], P[5], P[8]) < z + 1 && Math.max(P[2], P[5], P[8]) > z - 1);
        for (const h_ of [0.5, 1.6]) for (const c of cut(near_, y + h_)) assert.ok(off(c, [x, z]) > 0.3, `way ${w.id} ${w.kind} at ${x.toFixed(1)}, ${z.toFixed(1)}: the model stands on it`);
        assert.equal(world.collide(x, z, 0.3, y).hit, false, `way ${w.id} at ${x.toFixed(1)}, ${z.toFixed(1)} is blocked`); }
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
