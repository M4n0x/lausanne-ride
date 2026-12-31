// The water mirror of the Esplanade de Montbenon (opened in May 2024 in the place of the old basin; report 157) and the south edge of the esplanade round it: lines, heights, the
// opening in the ground, what stops the rider. Drawn by montbenon.js. Node-safe.
// Measured in the laser survey of April 2025: slab within 3 cm, walls, beams and bank within 5 cm. The joints of the beams, the posts and the railing: aerial photo of 2023.
const T = 18 * Math.PI / 180, COS = Math.cos(T), SIN = Math.sin(T);
/** The esplanade's own axes: u along its edge to the east, v up to the Palais de justice → [x, z], and back. */
export const at = (u, v) => [-600 + u * COS + v * SIN, -624.5 + u * SIN - v * COS];
export const uv = (x, z) => [(x + 600) * COS + (z + 624.5) * SIN, (x + 600) * SIN - (z + 624.5) * COS];
/** A direction in these axes → a normal of the map. */
export const dir = (du, dv, y = 0) => [du * COS + dv * SIN, y, du * SIN - dv * COS];
const between = (L, s) => { let i = 0; while (i + 2 < L.length && s > L[i + 1][0]) i++; const [a, p] = L[i], [b, q] = L[i + 1]; return p + (q - p) * Math.max(0, Math.min(1, (s - a) / (b - a))); };

export const MB = {
  osm: 44387371,                                          // the old basin on the map
  // the slab, a flat dish: level across it (by v) and towards its two ends (by u), the higher one counts; along its south and west side a lower step, `deep` m wide
  slab: { u: [-1.15, 36.04], v: [-0.54, 11.25], across: [[-0.54, 487.375], [1.2, 487.375], [3.7, 487.256], [4.2, 487.256], [10.5, 487.36], [11.25, 487.365]], ends: [[0, 487.35], [3, 487.256], [33, 487.256], [35.5, 487.35]],
    step: { u: [-0.36, 21.3], v: [0.28, 5.2], y: 487.16 } },
  water: 487.33,                                          // assumed: the dish filled to 4 cm under its lower rim (the laser saw it dry, in April)
  jets: { n: 24, u: [3.9, 32.1], v: 3.95, h: [0.45, 2] }, // number and heights: press, May 2024. Their places are assumed: in one row along the lowest line of the dish
  // the lawn beside it: a wall to sit on, with a lower step again in the east and round the corner
  seat: { u: [36.04, 46.5, 54.78, 55.57], v: [-0.54, 0.29, 0.42, 11.3], y: 487.385, step: 487.17 },
  // beams of concrete on feet, one bay from foot to foot: ends, sides, top (at both ends), first foot, foot of the feet
  bay: 2.365, thick: 0.43,
  beams: [{ u: [-14.34, 38.87], v: [-8.86, -7.88], y: [487.55, 487.55], foot0: -13.4, foot: 486.74 }, { u: [37.27, 56.35], v: [-5.07, -4.05], y: [487.56, 487.56], foot0: 38.37, foot: 486.74 },
    { u: [56.35, 65.75], v: [-14.03, -13.1], y: [487.525, 487.525], foot0: 57.6, foot: 486.66 }, { u: [52.12, 56.35], v: [-14.03, -13.1], y: [486.15, 487.525], foot0: 52.7, foot: [485.3, 486.62] },
    { u: [46.95, 50.8], v: [-16.4, -15.4], y: [484.86, 486.175], foot0: 48.2, foot: [483.9, 485.2] }, { u: [50.8, 54.03], v: [-16.4, -15.4], y: [486.175, 486.175], foot0: 51.6, foot: 485.3 }],
  ramp: [[-11.83, 486.715], [36.14, 483.938]],
  // walls of concrete that hold the esplanade: v of the face, its end over the square below
  wall: { v: -9.27, from: -10, end: 39.3, v2: -5.46, top: 486.785, endTop: 486.95, east: { u: [54.2, 63.2, 67.5], v: -14.46, v2: -15.03, top: 486.72 } },
  // the wide steps: foot, landing, head; the lower flight is wider by the strip under the beam in the south
  steps: { u: [46.97, 50.93, 52.47, 56.46], v: [-14.46, -5.44], low: -15.4, y: [483.96, 485.32, 486.68], n: 10, ledge: [54.2, -16.6] },
  // the bank under the ramp: upper edge [u, v, level], its foot; the way into the car park goes under it
  bank: { crest: [[-31.8, -13.47, 486.85], [-19.2, -13.47, 486.85], [-19.2, -12.26, 486.85], [-11.5, -12.26, 486.85], [35.9, -14.78, 484.13]], foot: 484.02, slope: 1.03, toe: -15.13, door: [-8.3, -4.4],
    west: [[-13.47, 485.27], [-5, 485.29], [-3, 485.45], [-1, 485.72], [1, 485.94], [3, 486.22], [5, 486.43], [7, 486.68], [9, 486.84]] },
  posts: [[-29.9, -16.5], [-20.7, -16.5], [-12.9, -15.7], [-3.5, -15.6], [5.3, -15.6], [16.3, -15.6], [26.3, -15.55]], post: 488.4,
  handrail: -9.42,
};
const { slab: S, steps: F } = MB, [, , DEEP] = MB.slab.across;
export const rampAt = (u) => between(MB.ramp, u);
/** Height of the slab, its lower step included. */
export const slabAt = (u, v) => (v < S.step.v[0] && u < S.step.u[1]) || (u < S.step.u[0] && v < S.step.v[1]) ? S.step.y : Math.max(between(S.across, v), between(S.ends, u));
/** Where the water lies: [u0, u1, v0, v1], the line at which the slab comes out of it. */
export const mirror = (() => {
  const meet = (L) => { const r = []; for (let i = 0; i + 1 < L.length; i++) { const [a, p] = L[i], [b, q] = L[i + 1]; if ((p > MB.water) !== (q > MB.water)) r.push(a + (b - a) * (MB.water - p) / (q - p)); } return r; };
  return [...meet(S.ends), ...meet(S.across)];
})();
export const depth = () => MB.water - DEEP[1];
const box = ([u0, u1, v0, v1]) => [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)];
/** The jets: [{ x, y, z, h, low, wave }]: they rise and fall one after the other between `low` and `h`. */
export const jets = () => Array.from({ length: MB.jets.n }, (_, i) => { const { n, u, v, h } = MB.jets, [x, z] = at(u[0] + (u[1] - u[0]) * i / (n - 1), v); return { x, y: MB.water, z, h: h[1], w: 0.24, low: h[0], wave: i * 0.52 }; });
export const sound = at(18, 3.95);

/** An opening in the ground as large as the slab (src/world/stairs/pits.js); who asks for the ground there stands on the slab. */
export const mirrorPool = () => ({
  id: 'montbenon', water: MB.water, ring: box([...S.u, ...S.v]), level: (x, z) => slabAt(...uv(x, z)),
  // before its steps the gravel runs level to their foot, in the west it climbs beside them: the corners of the grid under the slab take that level
  apron: (x, z, wet) => { const [u, v] = uv(x, z); if (!wet) return NaN; if (v - S.v[0] < 2.9 && v - S.v[0] < u - S.u[0] + 1.5) return 486.76; return u - S.u[0] < 2.9 ? between([[-0.6, 486.76], [0.8, 486.83], [2.5, 486.94], [4, 487.02], [5.5, 487.13], [8, 487.28], [10, 487.33], [12, 487.36]], v) : NaN; },
});

export function mirrorColliders(world) {
  const id = 'fountain:montbenon', low = 483, quad = (u0, u1, v0, v1, y1, kind = 'wall', y0 = low) => world.addPolygon(box([u0, u1, v0, v1]).flat(), { yMin: y0, yMax: y1, kind, id });
  const wall = (a, b, y1, kind = 'wall', y0 = low) => world.addWall(...at(...a), ...at(...b), { yMin: y0, yMax: y1, kind, id });
  // the low steps and the wall to sit on stop whoever comes over the gravel; from the lawn one rides onto the slab
  const [w, e] = S.u, [s] = S.v, { u: [, stepE], y } = S.step, G = MB.seat;
  wall([w, s], [stepE, s], y); wall([stepE, s], [G.u[3], s], y); wall([stepE, s + 0.02], [G.u[1], s + 0.02], G.y); wall([w, s], [w, 3.4], y); wall([G.u[1], G.v[1]], [G.u[2], G.v[1]], G.y); wall([G.u[3], s], [G.u[3], 8], G.step); wall([e, s], [e, s + 0.5], G.y);
  for (const b of MB.beams) { const n = b.y[0] === b.y[1] ? 1 : 4; for (let i = 0; i < n; i++) { const t = (j) => b.u[0] + (b.u[1] - b.u[0]) * j / n; quad(t(i), t(i + 1), ...b.v, b.y[0] + (b.y[1] - b.y[0]) * (i + 1) / n); } }
  // the ends of the beams: no gap between them
  wall([38.55, -7.9], [38.55, -5], 487.75, 'railing'); wall([52.3, -14], [52.3, -15.45], 486.35, 'railing');
  // the wide steps: wall in the north, the strip in the south that lies past the opening
  const p = (u, v, h) => { const [x, z] = at(u, v); return { x, z, y: h }; }, m = (F.low + F.v[0]) / 2, W = F.v[0] - F.low;
  wall([F.u[0], F.v[1]], [F.u[3], F.v[1]], MB.wall.top); wall([F.ledge[0], MB.wall.east.v], [F.u[3], MB.wall.east.v], MB.wall.east.top);
  world.addDeck([p(F.u[0], m, F.y[0]), p(F.u[1], m, F.y[1]), p(F.u[2], m, F.y[1])], W, { kind: 'steps', id });
  for (let i = 0; i < 2; i++) for (const o of [0]) wall([F.u[2 * i], MB.handrail + o], [F.u[2 * i + 1], MB.handrail + o], F.y[i + 1] + 0.95, 'railing');
  // nobody climbs the bank
  const B = MB.bank, toe = [[-33.3, 8], [-33.3, -13.47], [-33.3, -16.2], [-16.45, -16.2], [-16.4, B.toe], [B.door[0], B.toe], [B.door[0], -12.6], [B.door[1], -12.6], [B.door[1], B.toe], [35.9, B.toe]];
  for (let i = 0; i + 1 < toe.length; i++) wall(toe[i], toe[i + 1], i < 2 ? 486.8 : 485.6);
  for (const [u, v] of MB.posts) world.addCircle(...at(u, v), 0.09, { yMin: low, yMax: MB.post, kind: 'pole', id });
}
