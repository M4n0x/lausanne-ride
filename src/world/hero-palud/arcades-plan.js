// Plateforme 10, north side of the museums' square (w30): numbers of the wall under the avenue with its seven arches, the opening into the hill, the broad stairs with the front under them,
// the lift tower, the old wall of the goods yard with its fourteen glazed arches; what stops or carries the rider there. Drawn by arcades.js. No house of the survey belongs to them:
// PLACES in index.js. Node-safe (src/world/shore/layout.js takes the opening in the ground from here). Owner: hero-palud.
// Faces and heights: laser survey of April 2025 (planes through its points, 2 to 5 cm). Doors, glass, joints, railings: free photographs of June 2022, March 2025 and April 2026 whose
// cameras were fitted to corners of that survey. Number of the old arches: site plan of the museums. Guessed: what lies behind the railing of the opening, the lift's upper door, how
// thick the old wall is.
import { makeFrame } from './geom.js';

const frame = (o, t) => makeFrame(o, t, [-t[1], t[0]]);
/** (along, height, out of the wall) → world. WEST: the wall with the seven arches, from its west end. STAIR: up the stairs, outwards to the south. FRONT: the wall under them, from their foot. */
export const WEST = frame([-744.17, -512.04], [0.7623, 0.6472]), STAIR = frame([-706.44, -477.28], [0.9426, 0.3338]), FRONT = frame([-706.44, -477.28], [0.9203, 0.3912]);
/** The old wall: its line at the panes. It bends out behind the sixth arch and leans back; OLD(s, y, c): c from that line, FACE(s, y, c): c from its stones. */
export const LINE = frame([-681.3, -466.8], [0.93094, 0.36516]), BEND = 33.675, bend = (s) => Math.max(0, 0.0093 * (s - 33.7)), lean = (y) => 0.2925 - 0.064 * (y - 450);
export const OLD = (s, y, c) => LINE(s, y, c + bend(s)), FACE = (s, y, c = 0) => LINE(s, y, c + bend(s) + lean(y));

const at = (R, s) => { let i = 0; while (i + 2 < R.length && s > R[i + 1][0]) i++; const [a, b] = [R[i], R[i + 1]]; return a[1] + ((b[1] - a[1]) * Math.max(0, Math.min(1, (s - a[0]) / (b[0] - a[0])))); };
export const FOOT = 446.9, FLOOR = 447.13;                         // so deep all walls go; the paving at them

// ---- the stairs: five flights of nine steps. The line through the middle of the treads starts at `at`, 0.166 m up on 0.311 m
export const RUN = 2.8 / 9, RISE = 1.494 / 9, STEPS = 9, NORTH = -4.7, INNER = -1.12;                // NORTH: the wall beside them; INNER: the south edge of the last flight, over the strip
export const FLIGHTS = [0.35, 4.295, 8.24, 12.185, 16.13].map((u, i) => ({ at: u, y: 447.17 + 1.494 * i, inner: i === 4 })), HEAD = 454.64, STRIP = 453.146, EAST = 26.75;
export const riser = (f, i) => f.at + (i + 0.5) * RUN, line = (u) => FLIGHTS.reduce((y, f) => (u > f.at ? f.y + Math.min(1, (u - f.at) / (STEPS * RUN)) * STEPS * RISE : y), FLIGHTS[0].y);
/** Edge of the front, and of the last flight: where the front stands u metres up the stairs, and back. */
export const SLANT = Math.cos(0.0616), south = (u) => 0.0617 * u;
/** The noses of the steps and the landings between them as points [u, height]: the edge of the concrete lies 0.19 m under that line, the top of the railing 0.92 m over it. */
export const NOSE = [[0.35 - RUN / 2, 447.17], ...FLIGHTS.flatMap((f) => [[f.at - RUN / 2, f.y], [riser(f, STEPS - 1), f.y + STEPS * RISE]]).slice(1)];
export const nose = (u) => at(NOSE, u), UNDER = 0.19, OVER = 0.92, RAIL = { strip: 454.11, head: 455.75, wall: [[-7, 455.45], [18.8, 455.77]] };
export const HAND = { d: -4.62, over: 0.88, from: 0.3, to: 18.75 };   // the handrail along the wall

// ---- the wall under the avenue: seven arches 5.392 m apart; its top level with the pavement, a joint at 451.63
export const WALL = { from: -0.2, to: 43.51, corner: -6.5, end: 18.8, west: 454.36, top: [[-6.5, 454.38], [6, 454.5], [16, 454.64], [18.8, 454.68]], joint: 451.63, coping: 0.28, rail: 0.1 };
export const wallTop = (u) => at(WALL.top, u);
export const ARCH = { half: 1.825, spring: 449.37, deep: 0.8, beam: [449.3, 449.55], pane: [447.78, 449.22] }, MIDDLES = Array.from({ length: 7 }, (_, k) => 6.085 + 5.392 * k);
/** What stands in each arch, from its middle: teal, red (a door or a strip), post, dark, green; the first one is hidden by a porch. */
export const FILLING = [
  [[-1.825, 1.825, 'dark']],
  [[-1.75, -0.73, 'teal'], [-0.73, -0.55, 'post'], [-0.55, 0.53, 'door'], [0.53, 0.77, 'post'], [0.77, 0.94, 'red'], [0.94, 1.75, 'teal']],
  [[-1.75, -0.83, 'teal'], [-0.83, -0.62, 'red'], [-0.62, -0.38, 'post'], [-0.38, 0.73, 'door'], [0.73, 0.88, 'post'], [0.88, 1.75, 'teal']],
  [[-1.75, -0.67, 'dark'], [-0.67, -0.57, 'post'], [-0.57, 0.66, 'dark'], [0.66, 0.86, 'post'], [0.86, 1.75, 'dark']],
  [[-1.75, -0.9, 'dark'], [-0.9, -0.75, 'post'], [-0.75, 0.77, 'dark'], [0.77, 0.92, 'post'], [0.92, 1.75, 'dark']],
  [[-1.75, -0.92, 'green'], [-0.92, -0.7, 'post'], [-0.7, 0.25, 'green'], [0.25, 0.48, 'post'], [0.48, 1.75, 'green']],
  [[-1.75, -0.56, 'green'], [-0.56, -0.38, 'post'], [-0.38, 0.76, 'green'], [0.76, 1.01, 'post'], [1.01, 1.75, 'green']],
];
export const PORCH = { ring: [[3.47, 0], [4.54, 1.7], [7.94, 1.7], [7.94, 0]], top: 450.15, door: [6.2, 7.23, 449.67] };
/** The opening into the hill: a railing across, behind it a floor and steps that go down along its right side. */
export const MOUTH = { u: [-6, 0.38], y: 447.2, lintel: 451.65, rail: -4.85, top: 448.3, floor: -6.5, back: -12, steps: 12 };

// ---- the front under the stairs
export const DOORS = { s: [9.57, 9.91, 10.38, 11.7, 11.89, 13.4, 14.57, 15.63, 16.8, 17.91, 19.02], y: [446.99, 448.1, 449.2] };       // louvred leaves
export const BOXES = { s: [19.85, 21.4, 21.7], y: [447.58, 448.5], out: 0.47, rows: 3, cols: 5, leg: 0.42 }, LIFT = { s: [23.28, 24.69], top: 449.22, deep: 0.5 }, SIGNS = [[24.89, 25.25, 448.26, 448.68], [25.31, 25.96, 448.38, 448.69]];
export const CANOPY = { s: [20, 24.7], y: [450.02, 450.22], out: 0.4 }, PILASTER = [26.75, 27.22, 453], JOINTS = { level: 450, upright: 14.9 };
/** The lift tower: outer face of its parapet [u, u, v, v], height; the lower head over the door to the avenue. */
export const TOWER = { r: [22.4, 25.24, -4.9, -1.5], top: 458.7, roof: 458.33, thick: 0.18, head: [22.5, 25.2, -5.6, 456.9] };

// ---- the old wall: arches 5.3 m apart, their sides 2.075 m from the middle, over 449.36 m part of a circle
export const VAULT = { n: 14, step: 5.3, first: 4.525, half: 2.075, spring: 449.36, r: 2.149, y: 448.801, end: 77.5, start: 0.1 }, vaultAt = (k) => VAULT.first + VAULT.step * k;
export const GLAZING = { half: 2, r: 2.0833, y: 448.7767, post: 0.67, wide: 0.075, beam: [449.17, 449.32], sill: 447.12, deep: 0.07 }, BLOCK = { y: [448.88, 449.36], out: 0.05, in: 0.04 }, KEY = { half: 0.18, up: 0.6, out: 0.06 };
export const LEDGE = { y: [452.07, 452.27], out: 0.13 }, OLDPIPE = { y: 451.58, from: 2.4, out: 0.07 }, NICHE = { s: [0.93, 1.57], y: [451.36, 452.02], out: 0.03 };
export const CREST = [[0, 453], [8, 453.1], [14, 453.25], [28, 453.35], [32, 453.15], [39, 453.05], [44, 452.78], [51, 452.72], [56, 453.35], [72, 453.42], [77.5, 452.65]], crest = (s) => at(CREST, s);

/**
 * The two low houses that stand on the old wall over its last arches, with the court between them; in the axes of LINE: s along the wall, c out of it. Edges and level of the roofs, floor of the court, the beam
 * across it: laser of 2025, which also sees the glass over the rear half of the court together with the floor under it. The broad edge round each roof terrace, the wall that divides the court, awning:
 * aerial of 2023. Openings, posts, render, railing, the windows in the east: photograph of March 2025, taken from the east along the wall (heights to 5 cm, places along the wall to half a metre). Guessed: how many posts divide the panes, what stands in the court.
 * The survey draws their walls down to the square, 0.2 to 0.5 m in front of the arches: lowsHide() is the outline that src/world/buildings leaves out of that block.
 */
export const LOWS = {
  foot: 451.9, head: 456.35, eave: 457.15, roof: 457.47, top: 457.53, edge: 1.05, panes: 0.45, sill: 453.3,
  houses: [{ s: [55.55, 61.95], c: -0.02, roof: [55.2, 62.18], out: 0.42, open: [56.7, 61.8] }, { s: [66.25, 73.85], c: 0.33, roof: [66.02, 74.19], out: 0.45, open: [66.42, 71.3], corner: [72.2, 0.11] }],
  court: { y: 453.2, wall: [64.05, 64.15, 455.25], beam: [-2.65, -2.55, 456.76, 457.0], glass: 456.97, awning: [64.2, 66.2, -4.1] },
  windows: { s: 73.85, c: [[-2, -0.62], [-4.05, -2.6]], y: [455.2, 456.45] }, rail: { s: [67.1, 73.12], c: -0.6, y: 458.53 },
  // round the western roof terrace a parapet of grey cloth between thin posts [their places along the front, along the west side], foot and top; a creeper over the west wall [from, to out of the wall], how thick; the rainwater pipe at the corner; a closed parasol on the
  // eastern roof [s, c, foot of the cloth, tip]: photographs of December 2019 and April 2026, laid out with their solved cameras (5 cm). The side over the court is assumed to look the same.
  parapet: { s: [56.25, 57.42, 58.6, 59.76, 60.9, 61.95], c: [-0.9, -2.02, -3.15, -4.28, -5.4], y: [457.55, 458.5] }, creeper: { c: [-4.5, -0.6], y: 457.08, out: 0.3 }, spout: { c: -0.42, y: 457.02 }, parasol: [69.9, -0.98, 458.05, 460.3],
};
/** Roofs and floor of the court end 5 cm inside the walls of the large house and its annex behind them (ruchonnet15-plan.js; its corner is at s 60.16), which reach down to the old wall. */
export const behind = (s) => (s < CORNER ? -5.596 - 0.0098 * (s - 55.08) : -5.701 + 0.0059 * (s - CORNER)), CORNER = 60.16;
export const lowsHide = () => [[54.6, 1.2], [74.8, 1.2], [74.8, -5.13], [59.24, -4.85], [59.24, -5.82], [54.6, -5.74]].flatMap(([s, c]) => { const p = LINE(s, 0, c); return [p[0], p[2]]; });
/** Shrubs on the roof terraces, for src/world/grass: { x0, z0, x1, z1, base, width, height, kind }. */
export const lowsPlants = () => [[57.2, -1.4, 58.3, -1.4, 1.3], [58.7, -1.45, 60.2, -1.4, 1.5], [56.75, -2.1, 56.75, -3.7, 1.1], [60.9, -1.5, 61.2, -2.8, 1.7], [71.4, -1.15, 72.6, -1.2, 1]].map(([s, c, s1, c1, height]) => { const [x0, , z0] = LINE(s, 0, c), [x1, , z1] = LINE(s1, 0, c1); return { x0, z0, x1, z1, base: [LOWS.roof - 0.02, LOWS.roof - 0.02], width: 0.8, height, kind: 3 }; });

/** The opening in the ground under stairs, strip and the place at their head (src/world/stairs/pits.js): the ground ends at the walls round them, one rides on what the model draws. */
export function arcadesPool() {
  const p = (u, v) => { const q = STAIR(u, 0, v); return [q[0], q[2]]; }, u0 = 0.45, u1 = EAST + 0.05;
  return { id: 'arcades', water: 446, flush: true, ring: [p(u0, NORTH), p(u1, NORTH), p(u1, south(u1)), p(u0, south(u0))], level: (x, z) => { const [u, , v] = STAIR.inv([x, 0, z]); return v > INNER ? Math.min(line(u), STRIP) : line(u); } };
}

const steps = (a, b, most) => { const n = Math.max(1, Math.ceil(Math.abs(b - a) / most)); return Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n); };
/** What stops the rider: walls, railings, porch, letter boxes, lift tower. Nobody rides into the arches or through the opening; the heights of stairs and strip are those of the opening in the ground. */
export function arcadesColliders() {
  const solids = [], rails = [], xz = (F, s, d) => { const p = F(s, 0, d); return [p[0], p[2]]; }, solid = (F, ring, y0, y1, kind = 'wall') => solids.push({ ring: ring.map(([s, d]) => xz(F, s, d)), y0, y1, kind });
  const rail = (F, [s, d], [s1, d1], y0, y1) => rails.push({ a: xz(F, s, d), b: xz(F, s1, d1), y0, y1 }), box = (F, s0, s1, d0, d1, y0, y1, kind) => solid(F, [[s0, d1], [s1, d1], [s1, d0], [s0, d0]], y0, y1, kind);
  box(WEST, WALL.from, WALL.to, -ARCH.deep, 0, FOOT, WALL.west - 0.06); rail(WEST, [WALL.from, -WALL.rail], [WALL.to, -WALL.rail], 454, 455.45);
  for (const [a, b] of [[WALL.corner, MOUTH.u[0]], [MOUTH.u[1], 9], [9, WALL.end]]) box(STAIR, a, b, NORTH - 0.4, NORTH, FOOT, Math.min(wallTop(a), wallTop(b)) - 0.06);
  rail(STAIR, [WALL.corner, NORTH - WALL.rail], [WALL.end, NORTH - WALL.rail], 454.1, 455.6); rail(STAIR, [MOUTH.u[0], MOUTH.rail], [MOUTH.u[1], MOUTH.rail], 447, MOUTH.top);
  solid(WEST, PORCH.ring, FOOT, PORCH.top, 'building');
  // the front with the railing on it, in short pieces as it climbs
  const S = [...steps(0.35, 14.99, 0.75), ...steps(14.99, 26.8, 6).slice(1)]; for (let i = 0; i + 1 < S.length; i++) { const m = (S[i] + S[i + 1]) / 2, up = m < 14.99, y = nose(Math.min(m * SLANT, 14.99)); rail(FRONT, [S[i], -0.03], [S[i + 1], -0.03], FOOT, up ? y + OVER : RAIL.strip); }
  for (const [a, b] of [...steps(FLIGHTS[4].at, 18.93, 0.75).map((u, i, L) => [u, L[i + 1]]).slice(0, -1), [18.93, TOWER.r[0]], [TOWER.r[0], 26.6]]) rail(STAIR, [a, INNER + 0.02], [b, INNER + 0.02], STRIP - 0.5, b <= 18.94 ? nose((a + b) / 2) + OVER : RAIL.head);
  box(FRONT, BOXES.s[0], BOXES.s[2], 0, BOXES.out, FOOT, BOXES.y[1], 'prop'); box(FRONT, ...PILASTER.slice(0, 2), -0.4, 0.03, FOOT, PILASTER[2]);
  { const [u0, u1, v0, v1] = TOWER.r; box(STAIR, u0, u1, TOWER.head[2], v1, STRIP, TOWER.top, 'building'); }
  return { decks: [], solids, rails };
}
export function vaultsColliders() {
  const xz = (s, d) => { const p = OLD(s, 0, d); return [p[0], p[2]]; };
  return { decks: [], solids: [[VAULT.start, BEND], [BEND, VAULT.end]].map(([a, b]) => ({ ring: [xz(a, 0.42), xz(b, 0.42), xz(b, -0.4), xz(a, -0.4)], y0: FOOT, y1: 452.6, kind: 'wall' })) };
}

// ---- the fence along the railway: laser survey of April 2025 (straight within 10 cm, its top level), photos of September 2024 and April 2026 for its look
/** Flat upright bars painted beige on a low kerb. Pieces from corner to corner: where they start, which way they run (19 degrees: along the tracks), how long; `kerb`: [along, top of the kerb] over the ground
 *  there. From the south-west corner of the art museum along the gravel, round the buffer stops, on beside the path along the mudac to where that path begins to climb. */
const TRACKS = [0.94552, 0.32557], corner = (a, b) => [-744.5 + a * TRACKS[0] - b * TRACKS[1], -437.5 + a * TRACKS[1] + b * TRACKS[0]];
export const RAILSIDE = {
  top: 448.56, bar: { step: 0.125, wide: 0.015, deep: 0.05 }, post: { every: 2, wide: 0.06, deep: 0.06 }, out: 0.08, back: 0.2,
  runs: [
    { at: corner(-0.4, -0.03), dir: [-TRACKS[0], -TRACKS[1]], kerb: [[0, 447.09], [10, 447.09], [15.5, 447.15], [30, 447.1], [39.5, 447.22], [52.25, 447.2]] },
    { at: corner(-52.65, -0.03), dir: [TRACKS[1], -TRACKS[0]], kerb: [[0, 447.22], [2, 447.24], [5, 447.14], [12.7, 447.12]] },
    { at: corner(-52.65, -12.73), dir: [-TRACKS[0], -TRACKS[1]], kerb: [[0, 447.15], [9, 447.09], [42, 447.1], [49, 447.16], [59, 447.23], [73, 447.29], [81, 447.21], [89.5, 447.17], [92.35, 447.3]] },
  ].map((r) => ({ ...r, F: frame(r.at, r.dir), end: r.kerb.at(-1)[0] })),       // (F(along, y, d): d towards the square and the path)
};
export const kerbAt = at;
export const railsideColliders = () => ({ decks: [], solids: [], rails: RAILSIDE.runs.map(({ F, end }) => ({ a: [0, 2].map((k) => F(0, 0, 0)[k]), b: [0, 2].map((k) => F(end, 0, 0)[k]), y0: 446.6, y1: RAILSIDE.top })) });
