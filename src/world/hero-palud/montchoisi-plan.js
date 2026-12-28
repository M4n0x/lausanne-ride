// Piscine et patinoire de Montchoisi (Avenue du Servan 30, w24): where everything stands and how high. Read by the model (montchoisi.js), its colliders and the water
// (src/world/water/pools.js); no geometry here. Frame: u along the stand from the entrance to the changing rooms, c outward over the basins to the Avenue de l'Elysée.
// Laser 2025 (basins empty, the small one under the boards of the ice rink): roofs, decks, kerbs, floor of the big basin. Aerial photo 2023: basins, lanes, deck chairs, palms, tent.
import { makeFrame } from './geom.js';

const A = (37.55 * Math.PI) / 180;
export const moFrame = () => makeFrame([-34.7, 360.8], [Math.cos(A), Math.sin(A)], [-Math.sin(A), Math.cos(A)]);

export const MO = {
  water: 417.2,
  // [u0, u1, c0, c1]; floor: [u, height] from the entrance side to the deep end. No survey saw the floor of the small basin: ASSUMED 0.9 m under water (people stand in it)
  basins: { small: { at: [-1.8, 9, 5.1, 25.1], floor: [[-1.8, 416.3], [9, 416.2]] }, big: { at: [10.5, 60.2, 5.1, 25.1], floor: [[10.5, 415.6], [22, 415.3], [37, 414.15], [44, 411.97], [60.2, 412.05]] } },
  lanes: { c: [6.8, 9.27, 11.74, 14.21, 16.68, 19.15, 21.62, 24.09], u: [13, 58.7], cross: 35.8, w: 0.13, ropes: [8.03, 10.5, 12.97] },
  // the sunk field of the ice rink with both basins and the sun deck, and the walks round it (up to 0.3 m higher)
  field: { u0: -2.3, u1: 63, c0: 1.7, c1: 50.2, fence: 28.8 }, west: -9.6, east: 67.9, kerb: [50.2, 51.2, 417.82],
  roof: { ring: [[-1, -14], [33, -14.2], [50.5, -11.9], [65.2, -11.5], [65.2, 0.5], [-1, 0.5]], y: 428.41, fall: 0.0205, ribs: [0.6, 4.6, 8.6, 12.6, 16.6, 20.6, 24.6, 28.9, 32.3, 36.6, 40.6, 44.6, 48.6, 52.3, 56.2, 60.2, 64.6] },
  stand: { u0: 0, u1: 53, c0: -11.6, c1: -2.4, foot: 420.5, top: 421.5, rows: 9, glass: -5 },
  entrance: { u0: -5, u1: 12.5, c0: -19.5, c1: -14, y: 422.25, recess: [1.3, 7.35] },
  tower: { u0: -7, u1: -1, c0: -14, c1: -2, y: 423.2, parapet: 424.85 }, low: { u0: -10.5, u1: -7, c0: -12, c1: -2, y: 419.88 },
  annex: { ring: [[41.8, -13.6], [42, -17.5], [53, -15.6], [52.7, -12]], y: 422.1 },
  copper: { u0: 65.2, u1: 75.4, c0: -12.3, c1: -5, y: 427.6 }, link: { u0: 67, u1: 75.5, c0: -5, c1: 7.4, y: 424.58 },
  wing: { u0: 67.9, u1: 76.2, c0: 7.4, c1: 51.3, y: 422.06, back: 421.75 },
  chairs: [[29.7, [[3.5, 8.7], [11, 12.7], [15.8, 19.2], [21, 21.8], [24.2, 31.5], [40, 46.4], [49.2, 60.6]]], [47.6, [[1, 2.6], [3.7, 6.9], [13, 17.7], [21.6, 24.1], [26, 27.7], [29.2, 43.2], [44.4, 53.2]]]],
  palms: [[16, 35], [28.3, 35.5], [42.5, 35], [53.7, 35], [12.3, 43], [24.3, 43], [36.3, 43], [48.5, 43.3]],
  tent: [34.9, 38, 29, 32], parasols: [[34, 29.9, 'blue'], [61.6, 15.9, 'white'], [19.1, 41.6, 'blue']], masts: [5.2, 28.4, 57.3],
  // openings in the fences: [u, c] along their lines
  gates: { south: [[-2.3, -0.4], [61, 63]], west: [[1.7, 4.6], [27, 28.8]], east: [[1.7, 4.6], [26.4, 28.8]] },
};
/** Height of what one stands on at (u, c): field, sun deck, walks round them, terrace before the restaurant. */
export function deckY(u, c) {
  const M = MO.field;
  if (u < M.u0) return 417.55 - 0.0225 * (u - M.u0) * 0.9;
  if (c < M.c0) return 417.6 + 0.0027 * u;
  if (u > M.u1) return 417.78;
  return c > 27.2 ? 417.37 + 0.0029 * u : 417.29 + 0.0031 * u;
}
/** Water over the floor of a basin at u (m). */
export const depthAt = (B, u) => { const P = B.floor; for (let i = 0; i + 1 < P.length; i++) if (u <= P[i + 1][0] || i + 2 === P.length) { const [a, p] = P[i], [b, q] = P[i + 1]; return MO.water - (p + ((q - p) * (u - a)) / (b - a)); } };
