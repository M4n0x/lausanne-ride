// Maternité of the CHUV, Avenue Pierre-Decker 2 (w19): the tall slab with its glazed top storey under a far roof, and the low entrance wing on the avenue. Owner: hero-palud.
// Outline, roofs, gangway, plant: 2025 laser survey. North and west fronts, colours, entrance: free photo of 2013. South and east fronts: the same rows of windows (no free photo).
// The lower buildings around stay as the survey and the houses layer have them; the surveyed outline still carries the collider.
import { box, rgb, planeFan, rectOutline } from './geom.js';
import { world, face, windows, deck, sides, rail, PANEL, SLAB, STRIP, LOUVRE, CURTAIN, WIN, SMOOTH } from './facade.js';

export const MT = {
  // roof edge of the slab and of the entrance wing: south-west, south-east, north-east, north-west
  slab: { plan: [[670.5, -1333.2], [727.1, -1329.6], [728.3, -1347.4], [671.6, -1351.0]], top: 610.4, walk: 606.05, inset: 1.5 },
  plant: { plan: [[694.1, -1339.5], [707.2, -1338.7], [707.8, -1348.5], [694.7, -1349.3]], y: 612.7 },
  wing: { plan: [[662, -1336], [670.4, -1335.5], [671.4, -1351], [681.8, -1350.4], [682.6, -1368.5], [683.4, -1377.3], [655.8, -1379.1], [654.1, -1352.1], [663, -1351.5]], top: 591 },
  // the drawn walls go down to the lowest ground or roof before them
  foot: [580.5, 580.5, 589, 586],
};
const K = { plaster: rgb('#bcb1a3'), agg: rgb('#a19e96'), panel: rgb('#8b979a'), blue: rgb('#5d7886'), sky: rgb('#4d7590'), pale: rgb('#b4bfc0'), mixed: rgb('#7f98a4'), soffit: rgb('#a98a66'), roof: rgb('#a19d94'), steel: rgb('#596a74'), dark: rgb('#17191b'), glass: rgb('#44545a'), plant: rgb('#8e989e'), white: rgb('#dadad5') };
/** Rings (world, flat) of the surveyed parts that go. */
export const mtHide = () => { const [a, b, c, d] = MT.slab.plan, e = 0.25; return [[a[0] - e, a[1] + e, b[0] + e, b[1] + e, c[0] + e, c[1] - e, d[0] - e, d[1] - e], MT.wing.plan.flat()]; };
const shrink = (P, e) => { const n = P.length, D = P.map((a, i) => { const b = P[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; }); return P.map((p, i) => { const u = D[(i + n - 1) % n], v = D[i]; return [p[0] + (v[0] - u[0]) * e, p[1] + (v[1] - u[1]) * e]; }); };

export function buildMaternite(B, { lod = 'near' } = {}) {
  const ctx = { B, near: lod === 'near' }, { near } = ctx, F = world(), M = MT.slab, roof = sides(F, M.plan), body = shrink(M.plan, M.inset), S = sides(F, body), y1 = M.walk - 0.25;
  // roof slab, its soffit, gangway with railing
  deck(ctx, F, M.plan, M.top, K.roof); for (const { F: Q, L } of roof) box(B, Q, 0, L, M.top - 0.3, M.top + 0.01, -0.1, 0, K.soffit, 'f');
  const ring = (P, R, y, col, up) => { B.F = F; B.use('stone'); B.pat = 0; P.forEach((a, i) => { const j = (i + 1) % P.length; B.oquad(F(a[0], y, a[1]), F(P[j][0], y, P[j][1]), F(R[j][0], y, R[j][1]), F(R[i][0], y, R[i][1]), col, [0, up, 0]); }); };
  ring(M.plan, body, M.top - 0.3, K.soffit, -1);
  const walk = shrink(M.plan, 0.35), G = sides(F, walk); ring(walk, body, M.walk, K.steel, 1); ring(walk, body, M.walk - 0.2, K.steel, -1);
  for (const s of G) { box(B, s.F, 0, s.L, M.walk - 0.2, M.walk, -0.1, 0, K.steel, 'f'); if (near) rail(ctx, { ...s, e0: 0, e1: 0 }, M.walk, M.walk + 1.05, 0, K.steel, 2.2); }
  S.forEach(({ F: Q, L }, i) => {
    // top storey: four rows of panes in thin light frames from the gangway to the roof, blue ones and pale ones in groups of three (photo of 2013)
    const n = Math.max(1, Math.round(L / 3.3)), g = L / n; if (!near) windows(ctx, Q, 0, L, M.walk, M.top - 0.3, 0, n * 3, K.mixed, CURTAIN, 4);
    else for (let k = 0; k < n; k++) windows(ctx, Q, k * g, (k + 1) * g, M.walk, M.top - 0.3, 0, 3, k % 2 ? K.sky : K.pale, CURTAIN, 4);
    // plaster below
    const f = MT.foot[i]; face(ctx, Q, 0, L, f, y1, 0, K.plaster, SMOOTH);
    if (i === 3) { // west end: thin slots beside a strip of glass
      B.use('paint'); if (near) for (const y of [603.2, 599.4]) for (let k = 0; k < 5; k++) planeFan(B, Q, rectOutline(L - 3.2 - k * 0.5, L - 3.1 - k * 0.5, y, y + 1.4), 0.02, K.dark);
      windows(ctx, Q, L * 0.42, L * 0.42 + 1.3, 594, 604.6, 0.03, 1, K.blue, WIN, 4); return;
    }
    const m = i === 2 ? 11 : Math.floor((L - 2) / 3.35), a = i === 2 ? 1.4 : (L - m * 3.35) / 2, rows = [[602.9, 604.0, LOUVRE], [598.4, 600.4, WIN], [594.6, 596.6, WIN], [591, 593, WIN], [587.4, 589.4, WIN], [583.8, 585.8, WIN]].filter((r) => r[0] > f + 1);
    for (const [y0, h, pat] of rows) {
      if (pat === LOUVRE) { for (let k = 0; k < m; k++) if (near) face(ctx, Q, a + k * 3.35 + 0.35, a + k * 3.35 + 3, y0, h, 0.02, K.steel, LOUVRE, (u, y) => [y, u]); } else if (near) for (let k = 0; k < m; k++) windows(ctx, Q, a + k * 3.35 + 0.35, a + k * 3.35 + 3, y0, h, 0.02, 2, K.white, WIN);
      else windows(ctx, Q, a, a + m * 3.35, y0, h, 0.03, m * 2, K.white, WIN);
    }
    if (near) { B.F = Q; B.use('stone'); B.pat = SMOOTH; for (let k = 0; k <= m; k++) box(B, Q, a + k * 3.35 - 0.12, a + k * 3.35 + 0.12, Math.max(f, 590), y1, 0, 0.07, K.plaster, 'flr'); }
    if (i === 2) { windows(ctx, Q, L - 5.4, L - 3.4, 597.4, 604.8, 0.03, 5, K.blue, STRIP); } // tall slots by the corner
  });
  for (const { F: Q, L } of sides(F, MT.plant.plan)) face(ctx, Q, 0, L, M.top, MT.plant.y, 0, K.plant, PANEL); deck(ctx, F, MT.plant.plan, MT.plant.y, K.plant);
  // entrance wing: concrete with a high attic, glass and piers below it, sliding door by the corner
  const W = MT.wing, T = sides(F, W.plan); deck(ctx, F, W.plan, W.top - 0.25, K.roof);
  T.forEach(({ F: Q, L }, i) => {
    if (i > 0 && i < 5 && i !== 4) return; const slab = (u, y) => [u * 0.4, y * 0.4]; B.use('stone');
    if (i !== 5) face(ctx, Q, 0, L, i ? 582 : 578.5, W.top, 0, K.agg, SLAB, slab);
    else {
      face(ctx, Q, 0, L, 588.9, W.top, 0, K.agg, SLAB, slab); windows(ctx, Q, 0, L - 5.4, 584, 588.9, -0.5, Math.round(L / 1.35), K.glass, CURTAIN); windows(ctx, Q, L - 4.7, L - 0.7, 584, 588.9, -0.9, 2, K.dark, CURTAIN);
      B.F = Q; B.use('stone'); B.pat = 0; B.oquad(Q(0, 588.9, 0), Q(L, 588.9, 0), Q(L, 588.9, -0.95), Q(0, 588.9, -0.95), K.agg, [0, -1, 0]);
      for (const [u0, u1] of [[0, 0.5], [5.2, 5.6], [10.4, 10.8], [15.6, 16], [21.2, 22.9], [L - 0.7, L]]) box(B, Q, u0, u1, 583, 588.9, -0.95, 0, K.agg, near ? 'flr' : 'f');
    }
    box(B, Q, 0, L, W.top - 0.02, W.top + 0.05, -0.35, 0.02, K.agg, 'ft'); box(B, Q, 0, L, W.top - 0.25, W.top, -0.35, -0.34, K.agg, 'b');
  });
  B.F = null; B.pat = 0; return B;
}
