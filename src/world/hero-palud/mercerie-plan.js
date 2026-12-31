// The old hospital at the Rue Mercerie 24 (mercerie.js): plan, heights and what stops a rider. Owner: hero-palud. No drawing in here (used by the colliders and the pipeline too).
// Measured in the laser survey of 2025 (walls, terrace, gate, stairs, roof) and on two photographs, from the street and from the Pont Bessières (windows, mouldings, dormers).
// Frame: origin in the main roof, u to the east, c to the south; heights over the sea.
import { makeFrame, subFrame } from './geom.js';

const row = (n, a, d) => Array.from({ length: n }, (_, i) => +(a + d * i).toFixed(2));
export const MC = {
  frame: { o: [118, -808], t: [0.98129, -0.19252], n: [0.19252, 0.98129] },
  // fronts between the corners of the upper walls, walked so that the outside lies to the right; axes of the windows from the left end, seen from outside
  sides: [
    ['south', [-15.8, 16.03], row(13, 2.49, 2.577)], ['east', [20.31, 16.03], row(9, 2.59, 3.225)], ['eastNorth', [20.26, -14.88], [2.6, 5.75]], ['eastCourt', [12.03, -14.88], [2.62, 5.72, 8.81, 11.9]],
    ['back', [11.36, -1.14], [1.95, 5.42, 12.38, 15.85]], ['westCourt', [-6.56, -1.14], [2.3, 5.33, 8.36, 11.3]], ['westNorth', [-6.86, -14.75], [2.5, 5.55]], ['west', [-15.1, -14.75], row(9, 2.66, 3.229)],
  ],
  inner: ['back', 'westCourt'], // these start in a corner of the court, every other one at an outer corner
  round: 0.5,                   // radius of the shafts in the outer corners
  base: 0.46,                   // the storey under the ledge stands this far before the walls above it
  y: { ledge: [514.2, 514.42], foot: 515.2, shaft: 515.8, neck: 523.5, cap: 524.16, frieze: 524.5, bed: 525.2, eaves: 525.88, gutter: 526.1, court: 513.1 },
  rows: [[515.3, 517.7], [518.88, 521.2], [522.22, 523.92]], window: 1.07, sill: 0.2, // (the stone sill rises to the glass)
  pilaster: 0.1,                // how far they stand before the wall
  niches: { u: [17.61, 12.46, 7.31, 2.15, -3, -8.16, -13.31], r: [1.38, 0.68], spring: 511.98, depth: 0.7, ground: 505.4, door: 3 },
  middle: { s: 8.9, before: 0.13, half: 2.2, top: [522.22, 523.97], arch: [519, 521.75], door: [514.5, 517.55], R: 3.5, yc: 524.64, sill: 526.16, clock: 527.15 }, // on the back of the court
  bell: [2.55, -1.55],
  stairs: { u: [1.4, 3.5], c: [-3.9, -1.2], y: 514.5, n: 8, tread: 0.33 },
  // terrace beside the stairs to the south-east: outer edge from the house round to the house, floor, top of the parapet
  terrace: { ring: [[20.6, -1.35], [22.8, -1.35], [22.8, 7.7], [23.45, 7.7], [23.45, 13.4], [20.6, 13.4]], floor: 514.58, top: 515.4, foot: 504.8 },
  gate: {
    c: -13.9, posts: [[0.03, 1.28], [4.07, 5.32]], post: [-14.5, -13.35, 517.5], piers: [[-6.62, -5.1], [10.4, 11.75]], pier: [-14.28, -13.4, 517.7],
    rail: 516.6, tip: 517.02, plinth: [[-5.1, 0.03, 512.85], [5.32, 10.4, 513.08]], leaf: 1.38,
  },
};
export const mcFrame = () => makeFrame(MC.frame.o, MC.frame.t, MC.frame.n);
/** The eight fronts: { name, F (left end, seen from outside), L, e0, e1 (+1 outer corner, -1 corner of the court), axes }. */
export function mcSides(F = mcFrame()) {
  const S = MC.sides, n = S.length, turn = (i) => (MC.inner.includes(S[i % n][0]) ? -1 : 1);
  return S.map(([name, a, axes], i) => { const b = S[(i + 1) % n][1], d = [b[0] - a[0], b[1] - a[1]]; return { name, F: subFrame(F, a[0], a[1], d[0], d[1]), L: Math.hypot(d[0], d[1]), e0: turn(i), e1: turn(i + 1), axes }; });
}
/** Corners of the house moved out by d (in the frame). */
export function mcOutline(d) {
  const P = MC.sides.map((s) => s[1]), n = P.length;
  return P.map((p, i) => {
    const a = P[(i + n - 1) % n], b = P[(i + 1) % n], u = [p[0] - a[0], p[1] - a[1]], v = [b[0] - p[0], b[1] - p[1]], l = Math.hypot(...u), m = Math.hypot(...v);
    const nu = [-u[1] / l, u[0] / l], nv = [-v[1] / m, v[0] / m], k = d / (1 + nu[0] * nv[0] + nu[1] * nv[1]); return [p[0] + (nu[0] + nv[0]) * k, p[1] + (nu[1] + nv[1]) * k];
  });
}
export const mcAt = () => { const F = mcFrame(); return [[3, 8], [16, -6], [-11, -6]].map(([u, c]) => { const p = F(u, 0, c); return [p[0], p[2]]; }); };
/** Stairs before the door of the court: [u0, u1, height] of every step, both ways down from the landing. */
export function mcSteps() {
  const { u, y, n, tread } = MC.stairs, h = (y - MC.y.court) / n, S = [[u[0], u[1], y]];
  for (let i = 1; i < n; i++) S.push([u[0] - i * tread, u[0] - (i - 1) * tread, y - i * h], [u[1] + (i - 1) * tread, u[1] + i * tread, y - i * h]);
  return S;
}
/** Gate, fence, stairs and terrace: the house itself keeps the collider of the survey. */
export function mcColliders() {
  const F = mcFrame(), P = (u, c) => { const p = F(u, 0, c); return [p[0], p[2]]; }, box = (u0, u1, c0, c1, y0, y1, kind = 'building') => ({ ring: [P(u0, c0), P(u1, c0), P(u1, c1), P(u0, c1)], y0, y1, kind });
  const G = MC.gate, S = MC.stairs, w = S.u[0] - (S.n - 1) * S.tread, e = S.u[1] + (S.n - 1) * S.tread, foot = 511;
  return {
    decks: [],
    solids: [...G.posts.map(([a, b]) => box(a, b, G.post[0], G.post[1], foot, G.post[2])), ...G.piers.map(([a, b]) => box(a, b, G.pier[0], G.pier[1], foot, G.pier[2])), box(w, e, S.c[0], S.c[1], 512, S.y + 0.95, 'wall'),
      { ring: MC.terrace.ring.map(([u, c]) => P(u, c)), y0: MC.terrace.foot, y1: MC.terrace.top, kind: 'building' }],
    rails: [...G.plinth.map(([a, b]) => ({ a: P(a, G.c), b: P(b, G.c), y0: foot, y1: G.rail })), ...[[G.posts[0][1] + 0.05], [G.posts[1][0] - 0.05]].map(([u]) => ({ a: P(u, G.c), b: P(u, G.c + G.leaf), y0: foot, y1: G.rail }))],
  };
}
