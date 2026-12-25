// Ancienne Académie (1579-1587, w19), today the Gymnase de la Cité: long molasse house on the north-west edge of the Cité, with its square stair tower and slate spire. Owner: hero-palud.
// The surveyed roofs of the two wings stay (merged block 643); new are the walls with their windows (fronts.js), the tower, which the survey knows as a plain shaft, and the stepped gable.
// Heights, outline, spire: 2025 laser survey. Windows, string courses, clock, spirelets, doors: free photos from the court, the cathedral and the Rue Cité-Devant.
// No photo shows the side to the valley and the end walls: the same storeys and windows as on the court.
// Frame: u along the court front to the north-east, y up, c outward to the court (south-east).
import { box, planeFan, makeFrame, rgb } from './geom.js';
import { band } from './kit.js';
import { edge, front, strips, rectRing, squareRoof, spin } from './fronts.js';

export const AC = {
  frame: { o: [55.6, -1013.7], t: [0.58389, -0.81184], n: [0.81184, 0.58389] },
  base: 530.6, eave: 545.3, tower: { r: [25.45, 30.95, -3.5, 1.5], at: [28.1, -0.6], y: 552.35, tip: 571.7 },
  // runs of the walls, left end first as seen from outside: court (left and right of the tower), wing on the court, its end on the street, its back, valley side
  runs: { courtS: [[2.1, -1.05], [25.45, -0.7]], courtN: [[30.95, -0.65], [50.72, -0.3]], wing: [[50.72, -0.3], [56.0, 22.4]], street: [[56.0, 22.4], [68.5, 19.5]], back: [[68.5, 19.5], [62.3, -7.5]], valley: [[53.9, -15.4], [2.1, -16.3]] },
  gable: { u: 2.1, c0: -16.3, c1: -1.1, ridge: -8.5, y: 545.6, top: 555.6 },
};
export const acFrame = () => makeFrame(AC.frame.o, AC.frame.t, AC.frame.n);
/** Hidden parts of the block: the walls, and the tower with its shaft. */
export const acHide = () => { const F = acFrame(); return [...strips(F, Object.values({ ...AC.runs, back: [AC.runs.back[0], [62.46, -6.8]] })), rectRing(F, [24.85, 31.55, -4.1, 1.75])]; };

const K = { stone: rgb('#bbb5a1'), light: rgb('#c9c3b0'), slate: rgb('#3a3e43'), bar: rgb('#dfe2e2'), clock: rgb('#b0735a'), gold: rgb('#c9a45c'), door: rgb('#7a3b24'), iron: rgb('#26282a') };
const S = { pat: 1, col: K.stone, trim: K.light, bar: K.bar, reveal: K.light };
const small = (y0, y1, w = 1.75, mull = 2) => ({ w, y0, y1, mull, cols: (mull + 1) * 2, rows: 4, barW: 0.045, depth: 0.2, trimW: 0.1, sill: true });
const arched = { w: 1.6, y0: 541.75, y1: 544.35, arch: true, rise: 0.32, cols: 4, rows: 6, barW: 0.045, trimW: 0.12 };
const storeys = (at) => [{ at, ...small(532.55, 534.3) }, { at, ...small(536.6, 538.45) }, { at, ...arched }];
const bands = [[535.6, 535.8, 0.1], [541.05, 541.25, 0.1], [545.0, 545.35, 0.22]];

function tower(ctx) {
  const { B, near } = ctx, F = acFrame(), T = AC.tower, [u0, u1, c0, c1] = T.r, y = T.y, [U, C] = T.at;
  const sides = [[[u0, c1], [u1, c1]], [[u1, c1], [u1, c0]], [[u1, c0], [u0, c0]], [[u0, c0], [u0, c1]]];
  const slit = (u, y0, h = 1.2, w = 0.62) => ({ at: [u], w, y0, y1: y0 + h, cols: 2, rows: 3, trimW: 0.1, depth: 0.25 }), top = (u) => ({ at: [u], ...small(549.65, 550.85, 1.5, 1), rows: 3 });
  const rows = [[top(2.75), slit(2.75, 543.6), slit(2.75, 539.85), slit(2.75, 536.15), { at: [4.35], w: 1.0, y0: 531.8, y1: 533.9, kind: 'door', leaf: K.door, trimW: 0.16, sill: false }], [top(2.5), slit(1.6, 546.6), slit(1.6, 540.6), slit(1.6, 536.8), { at: [1.3], w: 0.95, y0: 531.9, y1: 533.9, kind: 'door', leaf: K.door, trimW: 0.16, sill: false }], [top(2.75)], [top(2.5), slit(3.4, 546.9), slit(3.4, 541.8)]];
  sides.forEach((r, k) => {
    const Q = front(ctx, F, r, { y0: AC.base, y1: y - 0.1, style: S, rows: rows[k], bands: [[545.85, 546.05, 0.1], [549.3, 549.5, 0.1], ...(k === 2 ? [] : [[535.6, 535.8, 0.1]])] });
    if (k === 0 || k === 1) { // painted sun and dial
      B.F = Q; B.use('paint'); const m = k ? 2.5 : 2.75, d = (r, y1, c, n = 24) => planeFan(B, Q, Array.from({ length: n }, (_, i) => [m + r * Math.cos((i * 2 * Math.PI) / n), y1 + r * Math.sin((i * 2 * Math.PI) / n)]), c, r > 1 ? K.light : K.clock);
      if (k === 0) { box(B, Q, m - 1.35, m + 1.35, 546.2, 549.15, 0, 0.03, K.clock, 'f'); d(1.18, 547.7, 0.04, near ? 24 : 10); d(0.86, 547.7, 0.05, near ? 24 : 8); if (near) { box(B, Q, m - 0.035, m + 0.035, 547.6, 548.75, 0.06, 0.09, K.gold, 'flr'); box(B, Q, m - 0.75, m + 0.06, 547.66, 547.73, 0.06, 0.09, K.gold, 'ftd'); for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6, x = m + 1.02 * Math.sin(a), v = 547.7 + 1.02 * Math.cos(a); box(B, Q, x - 0.05, x + 0.05, v - 0.09, v + 0.09, 0.05, 0.07, K.clock, 'f'); } } }
    }
  });
  // slate roof: flared eaves, steep body, open lantern, spire
  B.F = F; B.use('paint'); box(B, F, U - 3.3, U + 3.3, y - 0.14, y, C - 3.3, C + 3.3, K.slate, 'fblrd');
  squareRoof(ctx, F, U, C, [[3.3, y], [2.35, 553.6], [1.85, 555.5], [1.4, 557.6], [1.2, 558.6]], K.slate); squareRoof(ctx, F, U, C, [[1.35, 558.6], [0.01, 558.75]], K.slate);
  box(B, F, U - 1.35, U + 1.35, 558.45, 558.6, C - 1.35, C + 1.35, K.slate, 'fblrd');
  for (const a of [-1, 1]) for (const b of [-1, 1]) box(B, F, U + a * 0.85 - 0.13, U + a * 0.85 + 0.13, 558.6, 561.3, C + b * 0.85 - 0.13, C + b * 0.85 + 0.13, K.slate, 'fblr');
  if (near) box(B, F, U - 0.85, U + 0.85, 559.4, 559.5, C - 0.85, C + 0.85, K.slate, 'fblr');
  box(B, F, U - 1.35, U + 1.35, 561.3, 561.42, C - 1.35, C + 1.35, K.slate, 'fblrd'); squareRoof(ctx, F, U, C, [[1.35, 561.42], [0.72, 562.3], [0.52, 564.2], [0.3, 567.2], [0.05, 569.9]], K.slate);
  spin(ctx, F, U, C, [[0.05, 569.7], [0.17, 569.95], [0.17, 570.1], [0.04, 570.3], [0.025, T.tip]], K.iron, 6);
  if (near) { box(B, F, U - 0.45, U + 0.45, 570.75, 570.81, C - 0.02, C + 0.02, K.iron, 'fbt'); box(B, F, U + 0.1, U + 0.55, 571.2, 571.45, C - 0.01, C + 0.01, K.gold, 'fb'); }
  for (const [a, b] of [[-1, 0], [1, 0], [0, 1]]) { // three spirelets, over the middle of the free sides (laser survey: none towards the roof)
    const e = 2.5, u = U + a * e, c = C + b * e; spin(ctx, F, u, c, [[0.3, 552.7], [0.5, 553.6], [0.5, 555.0]], K.slate, 8); spin(ctx, F, u, c, [[0.74, 554.95], [0.42, 555.5], [0.2, 557.3], [0.05, 558.7], [0.14, 558.85], [0.14, 558.98], [0.02, 559.2], [0.015, 559.8]], K.slate, 8);
  }
}

export function buildAcademie(B, { lod = 'near' } = {}) {
  const near = lod === 'near', ctx = { B, near }, F = acFrame(), R = AC.runs, y0 = AC.base, y1 = AC.eave + 0.4, g = { y0, y1, style: S, bands, base: [532.0, 0.08, K.light] };
  front(ctx, F, R.courtS, { ...g, rows: storeys([2.3, 6.0, 9.7, 13.4, 17.1, 20.8]) });
  const N = [3.95, 7.3, 10.75, 14.4, 17.95];
  front(ctx, F, R.courtN, { ...g, rows: [{ at: [1.35], ...small(532.55, 534.3, 1.1, 1) }, { at: [1.35], ...small(536.6, 538.45, 1.1, 1) }, { at: [1.35], ...arched, w: 1.1, cols: 3, rise: 0.22 }, { at: N.filter((_, i) => i !== 3), ...small(532.55, 534.3) }, { at: [N[3]], w: 1.35, y0: 531.9, y1: 534.4, kind: 'door', leaf: K.door, panes: 1, sill: false }, { at: N, ...small(536.6, 538.45) }, { at: N, ...arched }] });
  front(ctx, F, R.wing, { ...g, rows: storeys([3.7, 7.2, 10.7, 14.2, 17.7, 21.2]) });
  front(ctx, F, R.street, { ...g, rows: storeys([2.3, 6.4, 10.5]) });
  front(ctx, F, R.back, { ...g, rows: storeys([2.4, 6.0, 9.6, 19.2, 22.8, 25.6]) });
  front(ctx, F, R.valley, { ...g, rows: storeys(Array.from({ length: 13 }, (_, i) => 2.4 + i * 3.9)) });
  // stepped gable over the lower house to the south
  const G = AC.gable, n = 8; B.use('stone');
  for (const [a, z] of [[G.c1, G.ridge], [G.c0, G.ridge]]) for (let i = 0; i < n; i++) { const p = a + ((z - a) * i) / n, q = a + ((z - a) * (i + 1)) / n, t = G.y + ((G.top - G.y) * (i + 1)) / n; B.pat = near ? 1 : 0; box(B, F, G.u - 0.35, G.u + 0.25, G.y - 1.2, t, Math.min(p, q), Math.max(p, q), K.stone, 'fblr'); B.pat = 0; box(B, F, G.u - 0.42, G.u + 0.32, t, t + 0.14, Math.min(p, q) - 0.04, Math.max(p, q) + 0.04, K.light, near ? 'fblrtd' : 'lrt'); }
  tower(ctx);
  B.F = null; return B;
}
