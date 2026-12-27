// Hôpital Nestlé, Avenue Pierre-Decker 5 (w19): new fronts on the surveyed volume (its roofs and its collider stay): the white grid of the east block on the avenue, the ochre wing beside
// it, and the west end with three tall strips of glass over an open porch. Owner: hero-palud. Planes, roofs, porch: 2025 laser survey. Colours, rows, bays, porch: two free photos of 2011.
// The number of storeys is counted on the photo, their height is the measured one divided by it. East end and the fronts to the garden: no free photo (the east end is plain, the garden stays).
import { box, rgb } from './geom.js';
import { world, face, windows, SLAB, WIN, CURTAIN, SMOOTH } from './facade.js';
import { edge, runLength, strips, DETAIL } from './fronts.js';

export const NS = {
  // fronts from their left to their right end, seen from outside; y0 lowest ground before them, y1 underside of the eaves
  white: { run: [[732.9, -1412.6], [790.0, -1408.8]], y0: 584, y1: 606, rows: 5, first: 588.0, pitch: 3.62, h: 2.1, bays: 22 },
  end: { run: [[790.0, -1408.8], [791.2, -1424.5]], y0: 584, y1: 606 },
  ochre: [{ run: [[628.5, -1419.3], [707.8, -1414.1]], y1: 602 }, { run: [[707.9, -1415.7], [732.9, -1414.0]], y1: 602 }],
  // west end: tower (left, front, right), the walls beside it, the hall behind the porch (left and right side)
  tower: { runs: [[[629.3, -1432.55], [625.6, -1432.8]], [[625.6, -1432.8], [625.0, -1424.2]], [[625.0, -1424.2], [628.8, -1424.0]]], y0: 589.8, y1: 604 },
  attic: { runs: [[[641.2, -1431.75], [629.3, -1432.55]], [[628.8, -1424.0], [640.65, -1423.17]]], y0: 601.5, y1: 604 }, // the tower goes on over the roof of the wing
  beside: [[[629.6, -1437.2], [629.3, -1432.5]], [[628.8, -1424.0], [628.5, -1419.3]]],
  hall: { runs: [[[629.4, -1434.2], [620.5, -1434.8]], [[619.7, -1423.2], [628.7, -1422.6]]], y1: 589.8,
    lost: [[[629.43, -1434.18], [625.57, -1432.79], [629.32, -1432.54]], [[625, -1424.21], [619.46, -1422.98], [628.65, -1422.37]], [[625, -1424.21], [628.67, -1422.62], [628.76, -1423.96]]] },
  back: { run: [[631.5, -1465.8], [629.6, -1437.2]], y1: 598 },
  porch: { x: [612.2, 620.0], z: [-1434.0, -1424.8], roof: 589.5, floor: 586.2 },
};
const K = { white: rgb('#d3d0c6'), ochre: rgb('#c3ae88'), light: rgb('#c6bca6'), dark: rgb('#1b1d1e'), glass: rgb('#3e4d55'), blue: rgb('#3f5f80'), sash: rgb('#8d989b') };
const PORCH = () => { const { x: [a, b], z: [c, d] } = NS.porch; return { west: [[a + 0.3, c], [a - 0.3, d]], north: [[b, c], [a + 0.3, c]], south: [[a - 0.3, d], [b - 0.2, d]], back: [[620.5, -1434.8], [619.7, -1423.2]] }; };
const RUNS = () => { const P = PORCH(); return [NS.white.run, NS.end.run, ...NS.ochre.map((o) => o.run), ...NS.tower.runs, ...NS.attic.runs, ...NS.beside, ...NS.hall.runs, NS.back.run, P.west, P.north, P.south, P.back]; };
/** Rings (world, flat) of the walls that go. */
export const nsHide = () => strips(world(), RUNS(), 0.3, 0.6);
/** … of the doors and balconies that hung on them (details only: deeper, they are asked for half a metre behind the wall). */
export const nsDetails = () => strips(world(), RUNS(), DETAIL, 0.6);

export function buildNestle(B, { lod = 'near' } = {}) {
  const ctx = { B, near: lod === 'near' }, { near } = ctx, F = world(), slab = (u, y) => [u * 0.4, y * 0.4];
  // flat edge of the surveyed roofs that goes with the wall below it
  const eave = (run, y, inner = 0.42) => { const Q = edge(F, run); B.F = Q; B.use('stone'); B.pat = SMOOTH; box(B, Q, -0.6, runLength(run) + 0.6, y - 0.2, y - 0.03, -inner, 0.75, K.light, 'flrtd'); };
  { // white block: rows of wide windows between thin piers
    const s = NS.white, Q = edge(F, s.run), L = runLength(s.run), w = (L - 0.5) / s.bays; face(ctx, Q, 0, L, s.y0, s.y1, 0, K.white, SLAB, slab);
    for (let r = 0; r < s.rows; r++) { const y = s.first + r * s.pitch; if (!near) windows(ctx, Q, 0.25, L - 0.25, y, y + s.h, 0.03, s.bays, K.sash, WIN); else for (let k = 0; k < s.bays; k++) windows(ctx, Q, 0.25 + k * w + 0.28, 0.25 + (k + 1) * w - 0.28, y, y + s.h, 0.03, 1, K.sash, WIN); }
    if (near) { B.F = Q; B.use('stone'); B.pat = SMOOTH; for (let k = 0; k <= s.bays; k++) box(B, Q, 0.25 + k * w - 0.14, 0.25 + k * w + 0.14, s.y0, s.y1 - 0.5, 0, 0.16, K.white, 'flr'); }
  }
  face(ctx, edge(F, NS.end.run), 0, runLength(NS.end.run), NS.end.y0, NS.end.y1, 0, K.white, SLAB, slab); eave(NS.end.run, NS.end.y1);
  for (const o of [...NS.ochre, NS.back]) { // ochre wings: four rows of windows with light surrounds
    const Q = edge(F, o.run), L = runLength(o.run), n = Math.round((L - 1) / 3.3), w = (L - 1) / n; face(ctx, Q, 0, L, 584, o.y1, 0, K.ochre, SMOOTH); eave(o.run, o.y1);
    for (let y = 588; y + 2 < o.y1; y += 3.5) { if (!near) windows(ctx, Q, 0.5, L - 0.5, y, y + 1.75, 0.03, n, K.sash, WIN); else for (let k = 0; k < n; k++) { const u = 0.5 + (k + 0.5) * w; face(ctx, Q, u - 0.95, u + 0.95, y - 0.14, y + 1.88, 0.02, K.light, SMOOTH); windows(ctx, Q, u - 0.82, u + 0.82, y, y + 1.75, 0.04, 2, K.sash, WIN); } }
  }
  { // west end: three tall strips of glass in the tower
    const T = NS.tower; T.runs.forEach((run) => face(ctx, edge(F, run), 0, runLength(run), T.y0, T.y1, 0, K.ochre, SMOOTH)); const Q = edge(F, T.runs[1]), m = runLength(T.runs[1]) / 2;
    for (const k of [-1, 0, 1]) { const u = m + k * 1.6; windows(ctx, Q, u - 0.62, u + 0.62, 590.1, 601, 0.04, 3, K.blue, CURTAIN, near ? 6 : 1); windows(ctx, Q, u - 0.62, u + 0.62, 601.4, 602.9, 0.04, 3, K.blue, CURTAIN); }
    B.F = Q; B.use('stone'); B.pat = SMOOTH; box(B, Q, -0.3, 2 * m + 0.3, 603.85, 604.02, -0.42, 0.35, K.light, 'flrtd'); // edge of its roof, lost with the wall
    for (const run of NS.attic.runs) { const R = edge(F, run), L = runLength(run); face(ctx, R, 0, L, NS.attic.y0, NS.attic.y1, 0, K.ochre, SMOOTH); B.F = R; B.use('stone'); B.pat = SMOOTH; box(B, R, 0, L, 603.85, 604.02, -0.42, 0.35, K.light, 'flrtd'); }
    for (const run of NS.beside) { const R = edge(F, run), L = runLength(run); face(ctx, R, 0, L, 584, 602, 0, K.ochre, SMOOTH); eave(run, 602); for (const u of [L / 2 - 0.95, L / 2 + 0.95]) windows(ctx, R, u - 0.55, u + 0.55, 590.6, 592.2, 0.03, 1, K.sash, WIN); }
    for (const run of NS.hall.runs) { const R = edge(F, run), L = runLength(run); face(ctx, R, 0, L, 583, NS.hall.y1, 0, K.ochre, SMOOTH); windows(ctx, R, 1.2, L - 1.2, 587, 588.8, 0.03, 4, K.sash, WIN); eave(run, NS.hall.y1, 0); }
  }
  // the pieces of the hall's flat roof beside the tower that go with its walls
  B.F = F; B.use('stone'); B.pat = SMOOTH; for (const t of NS.hall.lost) B.otri(...t.map(([x, z]) => F(x, NS.hall.y1 + 0.02, z)), K.light, [0, 1, 0]);
  { // porch: ceiling with glass bricks between beams, two piers, wall with the doors
    const p = NS.porch, P = PORCH(), Q = edge(F, P.back), L = runLength(P.back); face(ctx, Q, 0, L, 583, p.roof, 0, K.ochre, SMOOTH); windows(ctx, Q, L / 2 - 1.9, L / 2 + 1.9, p.floor - 0.1, 588.5, 0.04, 4, K.glass, CURTAIN);
    const W = edge(F, P.west), l = runLength(P.west); B.F = W; B.use('stone'); B.pat = SMOOTH; box(B, W, 0, l, 588.95, p.roof, -7.6, 0.02, K.ochre, 'flrd');
    for (const u of [0, l - 1.1]) box(B, W, u, u + 1.1, 583, 588.95, -1.3, 0.02, K.ochre, near ? 'fblr' : 'fl');
    if (near) for (let k = 0; k < 5; k++) { const u = 1.3 + k * 1.42, [a, b] = [W(u, 588.93, -6.6), W(u + 1.05, 588.93, -6.6)], [c, d] = [W(u + 1.05, 588.93, -0.8), W(u, 588.93, -0.8)]; B.oquad(a, b, c, d, K.sash, [0, -1, 0]); }
  }
  B.F = null; B.pat = 0; return B;
}
/** The two piers of the porch; everything else is the surveyed outline. */
export function nsColliders() {
  const P = PORCH(), W = edge(world(), P.west), l = runLength(P.west), at = (u, c) => { const p = W(u, 0, c); return [p[0], p[2]]; };
  return { decks: [], solids: [0, l - 1.1].map((u) => ({ ring: [at(u, 0), at(u + 1.1, 0), at(u + 1.1, -1.3), at(u, -1.3)], y0: 583, y1: 589 })) };
}
