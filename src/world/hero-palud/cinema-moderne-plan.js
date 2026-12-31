// Cinéma Moderne, corner of the Avenue William-Fraisse and the Chemin des Epinettes (w28): numbers, what goes of the survey, colliders. Owner: hero-palud. Model: cinema-moderne.js.
// Outline, roof, cornices, hoods, canopy, steps: laser survey of 2025. Doors, pilasters, entrance, tubes, colours: one free photograph of January 2026 from across the avenue, its camera fitted to the laser.
// The long side along the Chemin des Epinettes is on no free picture: the laser met three hoods and the doors under them; its pilasters repeat those of the avenue.
// Frame: u along the avenue from the south-west corner, y up, c outward to the avenue. s: the same along the walls to both streets, unrolled (ciStreet), d: metres before them.
import { makeFrame } from './geom.js';

const A = (-56.01 * Math.PI) / 180, T = [Math.cos(A), Math.sin(A)], TURN = (107 * Math.PI) / 180, M = [14.425, -4.8], R = 4.8, ARC = M[0] + R * TURN;
const E = [M[0] + R * Math.sin(TURN), M[1] + R * Math.cos(TURN)], SIDE = [E, [15.33, -18.25], [13.15, -25.79], [10.79, -32.58], [7.44, -38.58]];
export const CI = {
  frame: { o: [-613.472, -265.584], t: T, n: [-T[1], T[0]] }, foot: 431.5, round: { m: M, r: R, turn: TURN, s: [M[0], ARC] },
  y: { plinth: 434.47, base: [434.7, 434.86], neck: 439.41, capital: 439.65, white: 439.64, attic: [441.3, 442.35], metal: [440.9, 440.95], eaves: [442.8, 442.91] },
  pilasters: [0.53, 4.31, 7.85, 11.65, 12.75, 22.73, 23.82, 29.17, 33.01, 37.78, 41.62, 47.05, 50.89, 57.36], half: 0.41,
  // doors: middle, threshold, steps [out to, half width, height]
  doors: [{ s: 2.48, y: 433.0, steps: [[0.7, 1.25, 432.56], [0.35, 0.95, 432.76]] }, { s: 9.8, y: 433.95, steps: [[1.2, 2, 433.17], [0.9, 1.75, 433.34], [0.6, 1.47, 433.55], [0.3, 1.15, 433.76]], rails: [8.82, 10.68], number: '2' }, { s: 31.09, y: 434.12 }, { s: 39.7, y: 434.12 }, { s: 48.97, y: 434.12 }],
  door: { half: 0.82, head: 437.4, leaf: 436.45, back: -0.28, frame: 0.2, hood: 1.24 },
  // entrance in the round corner: stone panels, opening, showcases [ends], board with letters, name, steps [out to, from, to, height]
  gate: { stone: [14.1, 21.85], y: [434.42, 438.12], open: [16.42, 18.46], head: 436.42, back: -0.95, night: [-0.24, -0.88], floor: 434.09, cases: [[15.08, 16.28], [18.6, 19.8]], case: [434.5, 436.4], board: [15.15, 19.72, 436.6, 437.25], text: ['CINEMAS & CABINS', 15.62, 19.13, 436.88, 0.31], name: ['MODERNE', 15.8, 19.4, 437.32, 0.5], steps: [[1.25, 14.05, 16.6, 433.57], [0.95, 14.35, 18.2, 433.75], [0.65, 14.65, 19.6, 433.92], [0.35, 15, 20.6, 434.09]] },
  canopy: { r: 7.05, west: 13.07, east: -4.92, y: [438.1, 438.42], floor: 438.265, rim: [6.45, 6.75, 438.39] }, // rim: its upper side rises between these two radii
  // tubes over the canopy, traced from the unrolled photograph
  crown: { rings: [[17.03, 442.3], [17.6, 442.43], [18.17, 442.3]], r: 0.145, foot: [17.58, 441.47, 0.37, 0.12], rays: [[16.98, 442.16, 17.17, 441.5], [17.1, 442.17, 17.34, 441.56], [17.54, 442.29, 17.48, 441.58], [17.65, 442.29, 17.67, 441.58], [18.1, 442.17, 17.82, 441.56], [18.22, 442.16, 17.98, 441.5]] },
  scrolls: [
    [[14.68, 441.58], [14.72, 441.75], [14.62, 441.92], [14.45, 441.95], [14.28, 441.85], [14.21, 441.65], [14.25, 441.48], [14.4, 441.36], [14.6, 441.38], [14.9, 441.55], [15.2, 441.75], [15.5, 441.95], [15.75, 442.15], [15.95, 442.27], [16.15, 442.26], [16.35, 442.15], [16.45, 441.98], [16.4, 441.78], [16.25, 441.68], [16.08, 441.7], [15.95, 441.82], [15.92, 441.95], [15.97, 442.03]],
    [[19.22, 442.02], [19.25, 441.9], [19.18, 441.75], [19, 441.67], [18.83, 441.78], [18.75, 441.95], [18.8, 442.12], [18.93, 442.24], [19.1, 442.28], [19.3, 442.22], [19.6, 442.05], [19.9, 441.85], [20.2, 441.65], [20.5, 441.48], [20.75, 441.45], [21, 441.55], [21.13, 441.75], [21.1, 441.93], [20.98, 442.04], [20.8, 442.06], [20.65, 441.98], [20.56, 441.85], [20.58, 441.72]],
  ],
  vees: { s: 14.95, step: 1.26, n: 5, half: 0.27, y: [438.9, 440.45] },
  // walls to the court and to the house next door, from the end of the long side round to the avenue; the last piece closes the corner behind the restaurant
  back: [[7.44, -38.58], [-1.13, -37.03], [-1.3, -28], [-1.75, -27.4], [-0.53, -20.1], [0.74, -12.4], [-1.93, -11.86]], west: [[-0.84, -6], [0, 0]], gap: [[-1.5, -5.95], [-0.84, -6]], next: [[-1.93, -11.86], [-0.9, -6.9], [-0.84, -6]],
  // height of the roof over 442 m on a grid (rows c, columns u)
  roof: { u: [-1, 0.5, 5, 9.5, 14, 18.5], c: [0, -2.25, -5.25, -8.25, -12.5, -20.25, -27.75, -33.75, -38.5], y: [[0.91, 0.92, 0.92, 0.92, 0.91, 0.9], [0.93, 0.96, 0.95, 0.95, 0.93, 0.9], [0.97, 1.02, 1.01, 1, 0.95, 0.91], [1.13, 1.11, 1.06, 1.01, 0.95, 0.91], [1.2, 1.19, 1.1, 1, 0.94, 0.9], [1.21, 1.16, 1.06, 0.98, 0.91, 0.9], [1.13, 1.11, 1.02, 0.94, 0.91, 0.9], [1.03, 1, 0.94, 0.92, 0.91, 0.9], [0.95, 0.91, 0.9, 0.9, 0.9, 0.9]] },
  over: 0.44, // how far the edge of the roof stands out over the streets
  chimney: { box: [12.5, 13.62, -2.05, -1.0, 443.66], cap: [12.62, 13.5, -1.95, -1.06, 443.99, 444.36], flue: [13.05, -1.5, 444.6] },
  vent: { base: [0.35, 1.72, -1.88, -0.28, 443.28], at: [1, -1.05], rings: [[0.37, 443.28], [0.4, 443.55], [0.58, 443.98], [0.55, 444.06], [0.36, 444.2], [0.36, 444.27]] },
  skylight: [10.1, 11.05, -1.1, -0.2, 443.25, 443.44], // box, top of its dome
  hatches: [[6.15, -24.4, 443.34], [6.9, -20.2, 443.36], [8.5, -11.65, 443.36], [7.68, -15.87, 443.35], [9.25, -7.36, 443.36], [9.97, -3.1, 443.33], [10.82, -25.25, 443.62]],
};
export const ciFrame = () => makeFrame(CI.frame.o, CI.frame.t, CI.frame.n);

// ---- the walls to the streets, unrolled
const LEN = SIDE.slice(1).map((q, i) => Math.hypot(q[0] - SIDE[i][0], q[1] - SIDE[i][1])), DIR = SIDE.slice(1).map((q, i) => [(q[0] - SIDE[i][0]) / LEN[i], (q[1] - SIDE[i][1]) / LEN[i]]);
export const BENDS = LEN.reduce((L, l) => [...L, L.at(-1) + l], [ARC]); // s of the end of the round corner, of the bends and of the north-west corner
/** Place on the walls at s and the direction out of them: [u, c, nu, nc]; in a bend the one between both walls. */
export function ciStreet(s) {
  if (s <= M[0]) return [s, 0, 0, 1];
  if (s <= ARC) { const a = (s - M[0]) / R; return [M[0] + R * Math.sin(a), M[1] + R * Math.cos(a), Math.sin(a), Math.cos(a)]; }
  let i = 0; while (i + 1 < LEN.length && s > BENDS[i + 1] + 1e-6) i++;
  const t = s - BENDS[i], [p, d] = [SIDE[i], DIR[i]], n = [-d[1], d[0]]; let m = n;
  if (i + 1 < LEN.length && Math.abs(t - LEN[i]) < 1e-6) { const e = DIR[i + 1], q = [n[0] - e[1], n[1] + e[0]], k = 2 / (q[0] ** 2 + q[1] ** 2); m = [q[0] * k, q[1] * k]; }
  return [p[0] + d[0] * t, p[1] + d[1] * t, m[0], m[1]];
}
/** Height of the roof. */
export function ciRoof(u, c) {
  const { u: U, c: C, y: Y } = CI.roof, find = (L, v) => { let i = 0; while (i + 2 < L.length && (L[1] > L[0] ? v > L[i + 1] : v < L[i + 1])) i++; return [i, Math.max(0, Math.min(1, (v - L[i]) / (L[i + 1] - L[i])))]; };
  const [i, p] = find(U, u), [j, q] = find(C, c); return 442 + (Y[j][i] * (1 - p) + Y[j][i + 1] * p) * (1 - q) + (Y[j + 1][i] * (1 - p) + Y[j + 1][i + 1] * p) * q;
}

const ring = (P) => { const F = ciFrame(); return P.map(([u, c]) => { const p = F(u, 0, c); return [p[0], p[2]]; }); };
export const ciAt = () => ring([[8, -12]]);
/** What goes of the surveyed block: the hall and its old canopy. To the streets the ring lies before the walls; to the west and to the court it follows them from within:
 *  the walls of the house next door that rise over the roof, its eaves and the roofs in the court begin right there. */
export const ciHide = () => [ring([[-0.1, 0.75], [0.12, -0.3], [-1.36, -5.9], [-0.72, -6.2], [-0.8, -6.9], [-1.38, -9.9], [-1.86, -12.1], [0.9, -12.78], [0.28, -17.1], [-1.42, -26], [-1.32, -27.9], [-0.62, -37.1], [7.3, -38.75], [7.8, -39.4], [10.45, -34.6], [12.55, -29.8], [14.3, -24.5], [18.3, -10.9], [19.95, -5.4], [20.9, -5.3], [20.9, -3.2], [19.9, -0.9], [18.3, 0.7], [15.5, 1.5], [12.9, 1.5], [12.7, 0.75]]).flat()];
/** The survey's volume stands 0.25 m behind the walls; the steps before the doors. */
export function ciColliders() {
  const walk = (s0, s1, d) => { const S = [s0, ...[...Array.from({ length: 13 }, (_, i) => M[0] + (R * TURN * i) / 12), ...BENDS.slice(1)].filter((s) => s > s0 + 0.05 && s < s1 - 0.05), s1]; return S.map((s) => { const [u, c, nu, nc] = ciStreet(s); return [u + nu * d, c + nc * d]; }); };
  const steps = [...CI.doors.filter((d) => d.steps && d.y > 433.5).map((d) => [...walk(d.s - d.steps[0][1] + 0.2, d.s + d.steps[0][1] - 0.2, d.steps[0][0]), ...walk(d.s - d.steps[0][1] + 0.2, d.s + d.steps[0][1] - 0.2, -0.3).reverse()]), [...walk(14.15, 16.4, 1.2), ...walk(16.4, 18, 0.85), ...walk(14.15, 18, -0.3).reverse()]];
  return { decks: [], rails: [], solids: [{ ring: ring([...walk(0, BENDS.at(-1), 0), ...CI.back.slice(1), ...CI.next.slice(1)]), y0: 430, y1: 442.9, kind: 'building' }, ...steps.map((P) => ({ ring: ring(P), y0: 431, y1: 433.9, kind: 'building' }))] };
}
