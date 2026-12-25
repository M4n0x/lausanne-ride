// The Place de la Riponne since summer 2025 (w19): the wooden deck with its round stage in place of the fountain, the raised part behind it, the row of
// frames with the water channel, the green island behind its paling, the lamps. Numbers only, Node-safe. Owner: riponne.
// Measured on street photos of 30 January 2026 (Panoramax), tied to lamps and the drain channel (aerial photo 2023), houses and ground (laser 2025):
//   deck, tiers and stage to 0.1-0.3 m, frames, drum and table to about 0.3 m, paling and gravel to about 0.5 m.
// Estimated: the far side of the raised part (no photo shows it) and the paling between z = -1029 and -1015.
// Heights: measured over the ground of the laser survey of 2025. The square was laid anew after 2021; the game's ground (2021) lies LOWER m deeper under the deck.
export const CENTRE = [-72, -1008], LOWER = 0.2;
const down = (y) => +(y - LOWER).toFixed(3);

/** Tiers: foot of the lowest one, from its south-western to its north-eastern end; every tier TREAD further in and SKEW further to the south-west. */
export const FRONT = [[-70.43, -992.2], [-63.53, -1000.25]], TREAD = 0.65, SKEW = 0.72, TOPS = [500.7, 500.85, 500.99, 501.13].map(down);
export const DECK = TOPS[3], FOOT = 500;
const L = Math.hypot(FRONT[1][0] - FRONT[0][0], FRONT[1][1] - FRONT[0][1]);
/** Along the tiers (to the north-east) and into the deck. */
export const T = [(FRONT[1][0] - FRONT[0][0]) / L, (FRONT[1][1] - FRONT[0][1]) / L], N = [T[1], -T[0]];
/** Front edge of tier k (0 = lowest): [south-western, north-eastern end] */
export const tier = (k) => [[FRONT[0][0] + N[0] * TREAD * k - T[0] * SKEW * k, FRONT[0][1] + N[1] * TREAD * k - T[1] * SKEW * k], [FRONT[1][0] + N[0] * TREAD * k, FRONT[1][1] + N[1] * TREAD * k]];
/** The rest of the deck's outline, on from the north-eastern end of its front edge (two corners lie under the stage). */
export const BACK = [[-67.9, -1002.6], [-70, -1002.6], [-74.6, -999.5], [-77.9, -997.2], [-78.4, -995.9]];
export const STAGE = { x: -72.07, z: -1000.15, r: 3.54, top: down(501.5), sides: 32 };

/** The raised part: eaves all round, a ridge from the peak over the corner towards the stage, two slabs to sit on. [x, y, z] */
export const RAISED = {
  eaves: [[-78.5, down(501.28), -1003.5], [-81.3, down(501.22), -1008.3], [-87, down(501.45), -1002.8], [-83, down(501.5), -995.9], [-77.1, down(501.35), -999.1]],
  ridge: [[-79.9, down(502.0), -1001.7], [-83.6, down(502.0), -1001]],
  slabs: [{ x: -79.7, z: -999.95, l: 6, w: 1.7, y: down(502.02) }, { x: -79.9, z: -1000.05, l: 3.2, w: 1, y: down(502.24) }], along: [-0.85, 0.527],
};
export const FRAMES = { from: [-72.95, -993.25], to: [-77.0, -995.4], n: 5, h: 1.42 }, DRUM = { x: -77.4, z: -996.3, r: 0.4, h: 0.95 }, TABLE = { x: -72.3, z: -992.75, top: down(501.98) };

/** The paling round the garden below the Palais de Rumine: from the north to the stairs of the university. */
export const PALING = [[-46.75, -1040.75], [-49.5, -1037.5], [-52, -1033.75], [-53, -1029], [-55, -1023], [-56.8, -1017], [-57.5, -1012], [-56.8, -1008.5], [-56.75, -1005.25], [-55, -1001.5], [-53, -997.6], [-49.4, -994.6]], PALING_H = 1.15;
/** The way out of the stair of the underpass (its head is at -48.3, -1021.3) must cross the paling: an opening of 3 m, its place estimated (on no photo). */
export const GATE = [[-55.63, -1020.9], [-56.53, -1017.9]];
/** The paling in straight runs [a, b], open at the gate. */
export const RUNS = PALING.slice(1).flatMap((b, i) => { const a = PALING[i]; return a[1] < GATE[0][1] && b[1] > GATE[1][1] ? [[a, GATE[0]], [GATE[1], b]] : [[a, b]]; });
export const BENCH = { x: -55.6, z: -1000.7, l: 2.2, dir: [0.42, 0.907] };
/** Lamps with two bent arms (aerial photo; all four stand on the photos of 2026). */
export const LAMPS = [[-67.19, -1006.43], [-76.99, -986.06], [-57.44, -1026.94], [-47.38, -1047.56]], LAMP_H = 7.3;
/** So many of them, from the first, are solid: the mapped path runs within a metre of the others, and nothing may pinch the line riders follow (as in props/colliders.js). */
export const FREE_LAMPS = 2;

export const circle = (x, z, r, n, a0 = 0) => Array.from({ length: n }, (_, i) => [x + r * Math.cos(a0 + (i * 2 * Math.PI) / n), z + r * Math.sin(a0 + (i * 2 * Math.PI) / n)]);
/** What one cannot ride or walk through: outlines [[x, z] ...] */
export const deckRing = () => [tier(0)[0], tier(0)[1], tier(3)[1], ...BACK, tier(3)[0]];
export const solids = () => [deckRing(), circle(STAGE.x, STAGE.z, STAGE.r, 16), RAISED.eaves.map(([x, , z]) => [x, z])];
