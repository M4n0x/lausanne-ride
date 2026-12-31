// The new children's hospital of the CHUV, Rue du Bugnon 50 (w19): a block of four storeys over the hall of the metro and a long lower wing towards the slab. Owner: hero-palud.
// Outline, roofs, plant, boxes and light wells on the roofs, terrace before the west front, lift towers: 2025 laser survey. White bands, dark ribbons of windows with yellow, green and blue
// panels, round corners, open porch with the red letters in the north, dark glass below: free photo of spring 2026, which shows the west and north fronts. The south front, the east front
// and all of the long wing carry the same bands at the same heights (no free photo): their storeys near the ground are plain. The metro station and its doors belong to the layer `metro`.
import { subFrame, box, planeFan, rgb, hash, inscription } from './geom.js';
import { world, face, windows, deck, sides, rect, blockOf, SLAB, STRIP, LOUVRE, PANEL, CURTAIN } from './facade.js';

export const HE = {
  // corners south-west, south-east, north-east, north-west of the roofs
  main: { plan: [[573.3, -1305.9], [611.9, -1302.4], [616.4, -1371.6], [585.9, -1374.0]], top: 598.95, r: 2.6, patio: { r: [590.1, 597.4, -1341.6, -1332.6], y: 591.2 } },
  wing: { plan: [[612.2, -1302.4], [727.2, -1292.4], [727.4, -1295.6], [744.9, -1296.0], [746.4, -1324.1], [614.4, -1333.9]], top: 587.5 },
  // upper edge of the white bands and their height; windows between them
  bands: [[598.95, 1.9], [595.2, 1.85], [591.4, 1.9], [587.5, 2.0], [583.3, 1.7]], base: 579.4,
  plant: { r: [600.2, 608, -1364.4, -1313], y: 603.9 },
  // terrace over the hall before the west front, its outer edge on the street; the bay of the metro door in it
  ledge: { y: 578.76, line: [[582.2, -1376.3], [576.0, -1333.6], [574.4, -1322.8], [573.45, -1315.9], [572.1, -1306.2]], bay: { x: 578.4, y: 577.6, z: [-1322.6, -1315.6] } },
  porch: { floor: 583.16, foot: 581.3, head: 585.5, depth: 3.6, posts: [4.2, 11.6, 19] },
  lifts: [{ r: [582.2, 587, -1382.7, -1377.9], y0: 578, y1: 587.45 }, { r: [601.9, 605.8, -1378.1, -1374], y0: 583.1, y1: 587.4 }],
};
const K = {
  white: rgb('#e4e4e0'), panel: rgb('#6d7072'), agg: rgb('#96938b'), roof: rgb('#9a9a9c'), dark: rgb('#17191b'), glass: rgb('#3b4a4c'), pane: rgb('#8fa09f'), plain: rgb('#9c9992'), grey: rgb('#90949b'), steel: rgb('#c5c8c9'), red: rgb('#b5202c'), clear: rgb('#71878a'),
  col: [rgb('#c9a440'), rgb('#6e9a70'), rgb('#8298bf')],
};
/** Plan with its corners `at` rounded by r in n pieces. */
function rounded(P, r, n, at = P.map((_, i) => i)) {
  return P.flatMap((b, i) => {
    if (!at.includes(i)) return [b];
    const to = (q) => { const l = Math.hypot(q[0] - b[0], q[1] - b[1]); return [b[0] + ((q[0] - b[0]) * r) / l, b[1] + ((q[1] - b[1]) * r) / l]; }, a = to(P[(i + P.length - 1) % P.length]), c = to(P[(i + 1) % P.length]);
    return Array.from({ length: n + 1 }, (_, k) => { const t = k / n, s = 1 - t; return [0, 1].map((j) => s * s * a[j] + 2 * s * t * b[j] + t * t * c[j]); });
  });
}
/** Bands and ribbons of windows down one side; `from`, `to`: numbers of the bands, y0 foot. */
function storeys(ctx, S, from, y0, { open = false } = {}) {
  const { F: Q, L } = S, { B, near } = ctx, W = HE.bands, id = Math.round(L * 10);
  for (let k = from; k < W.length; k++) {
    if (open && k === W.length - 1) return;
    const [y, h] = W[k]; face(ctx, Q, 0, L, y - h, y, 0, K.white, SLAB, (u, v) => [u * 0.33, v * 0.33]);
    if (open && k === W.length - 2) return;
    const b = k + 1 < W.length ? W[k + 1][0] : HE.base; if (b < y0) continue;
    windows(ctx, Q, 0, L, b, y - h, -0.1, Math.max(1, Math.round(L / 1.22)), K.panel, STRIP);
    if (near && L > 4) for (let u = 1.6 + 2 * hash(id, k), i = 0; u < L - 0.7; u += 3.2 + 1.5 * hash(id, k, i), i++) face(ctx, Q, u, u + 0.6, b + 0.04, y - h - 0.03, -0.03, K.col[(i + k * 2) % 3], 0);
  }
  face(ctx, Q, 0, L, y0, HE.base, 0, K.plain, SLAB, (u, v) => [u * 0.4, v * 0.4]);
}

export function buildEnfants(B, { lod = 'near' } = {}) {
  const ctx = { B, near: lod === 'near' }, F = world(), { near } = ctx, M = HE.main, W = HE.wing, P = rounded(M.plan, M.r, near ? 5 : 2), n = near ? 6 : 3, S = sides(F, P), G = HE.ledge, R = HE.porch;
  const under = (S1, from = 0, d = 0.12) => { const { F: Q, L } = S1; B.F = Q; B.use('stone'); B.pat = 0; for (const [y, h] of HE.bands.slice(from)) B.oquad(Q(0, y - h, 0), Q(L, y - h, 0), Q(L, y - h, -d), Q(0, y - h, -d), K.grey, [0, -1, 0]); };
  // sides in the order south, east, north, west; the round corners between them
  const north = 3 * n - 1, west = 4 * n - 1;
  S.forEach((s, i) => {
    if (i === north) { storeys(ctx, s, 0, 0, { open: true }); return; }
    storeys(ctx, s, 0, i === west || (i > north && i < west) ? 578.6 : i >= 2 * n - 1 ? 580 : 572); if (near && s.L > 4) under(s);
  });
  for (const { F: Q, L } of S) box(B, Q, 0, L, M.top - 0.02, M.top + 0.07, -0.3, 0.02, K.dark, near ? 'fbt' : 'ft');
  // roof round the patio, which is open down to the lowest floor but one: its walls carry the bands of the fronts
  const pt = M.patio, [px0, px1, pz0, pz1] = pt.r, near0 = P.reduce((b, p, i) => (Math.hypot(p[0] - px0, p[1] - pz1) < Math.hypot(P[b][0] - px0, P[b][1] - pz1) ? i : b), 0), hole = [[px0, pz1], [px1, pz1], [px1, pz0], [px0, pz0], [px0, pz1]];
  const area = (q) => q.reduce((s, a, i) => { const c = q[(i + 1) % q.length]; return s + a[0] * c[1] - c[0] * a[1]; }, 0), hl = Math.sign(area(P)) === Math.sign(area(hole.slice(0, 4))) ? hole.slice().reverse() : hole;
  deck(ctx, F, [...P.slice(0, near0 + 1), ...hl, ...P.slice(near0)], M.top - 0.03, K.roof); deck(ctx, F, rect(pt.r), pt.y, K.roof);
  for (const [ax, az, bx, bz] of [[px1, pz0, px0, pz0], [px0, pz0, px0, pz1], [px0, pz1, px1, pz1], [px1, pz1, px1, pz0]].map(([a, b, c, d]) => [c, d, a, b])) {
    const l = Math.hypot(bx - ax, bz - az), Q = subFrame(F, ax, az, bx - ax, bz - az);
    for (const [y, h] of HE.bands.slice(0, 2)) { face(ctx, Q, 0, l, y - h, y, 0, K.white, SLAB, (u, v) => [u * 0.33, v * 0.33]); windows(ctx, Q, 0, l, Math.max(pt.y, y - 3.75), y - h, 0, Math.max(1, Math.round(l / 1.22)), K.panel, STRIP); }
  }
  // edge of the patio, plant behind louvres
  B.use('stone'); B.pat = 0; for (const [a, b, c, d] of [[px0 - 0.3, px1 + 0.3, pz0 - 0.3, pz0], [px0 - 0.3, px1 + 0.3, pz1, pz1 + 0.3], [px0 - 0.3, px0, pz0, pz1], [px1, px1 + 0.3, pz0, pz1]]) box(B, F, a, b, M.top - 0.05, M.top + 0.25, c, d, K.steel, near ? 'fblrt' : 't');
  const pl = HE.plant; for (const { F: Q, L } of sides(F, rect(pl.r))) face(ctx, Q, 0, L, M.top - 0.05, pl.y, 0, K.grey, LOUVRE); deck(ctx, F, rect(pl.r), pl.y, K.grey);
  // porch of the emergency: floor, back, ends, ceiling, white columns, letters
  { const { F: Q, L } = S[north], d = -R.depth; windows(ctx, Q, 0, L, R.floor, R.head, d, Math.round(L / 1.6), K.glass, CURTAIN); B.F = Q; B.use('stone'); B.pat = 0;
    B.oquad(Q(0, R.head, 0), Q(L, R.head, 0), Q(L, R.head, d), Q(0, R.head, d), K.white, [0, -1, 0]); B.oquad(Q(0, R.floor, 0.1), Q(L, R.floor, 0.1), Q(L, R.floor, d), Q(0, R.floor, d), K.roof, [0, 1, 0]);
    box(B, Q, 0, 0.3, R.floor, R.head, d, 0, K.white, 'flr'); box(B, Q, L - 0.3, L, R.floor, R.head, d, 0, K.white, 'flr'); box(B, Q, 0, L, R.foot, R.floor, -0.1, 0, K.white, 'fd'); windows(ctx, Q, 0, L, 577.5, R.foot, -0.35, Math.round(L / 1.6), K.glass, CURTAIN); B.F = Q; B.use('stone'); B.pat = 0; // white band, the glass of the hall below it
    for (const u of R.posts) box(B, Q, u - 0.18, u + 0.18, R.floor, R.head, -0.75, -0.4, K.white, near ? 'fblr' : 'f');
    if (near) { B.use('paint'); inscription(B, Q, 'URGENCES PEDIATRIE', L - 6.2, 586.15, 0.74, 0.05, K.red); 
      // sign of the metro on the band below: a red disc with three slanting strokes
      const u = L - 8.7, y = 582.45, disc = Array.from({ length: 20 }, (_, k) => [u + 0.42 * Math.cos((k * Math.PI) / 10), y + 0.42 * Math.sin((k * Math.PI) / 10)]); planeFan(B, Q, disc, 0.03, K.red);
      for (const s of [-0.19, 0, 0.19]) planeFan(B, Q, [[u + s - 0.17, y - 0.2], [u + s - 0.06, y - 0.2], [u + s + 0.17, y + 0.2], [u + s + 0.06, y + 0.2]], 0.04, K.white); } }
  // terrace over the hall and the wall below it on the street, with the bay of the metro door
  { const g = G.line, b = G.bay, up = [P[3 * n], ...P.slice(3 * n + 1), P[0]]; deck(ctx, F, [...g, ...up.slice().reverse()].reverse(), G.y, K.roof);
    for (let i = 0; i + 1 < g.length; i++) { const Q = subFrame(F, g[i][0], g[i][1], g[i + 1][0] - g[i][0], g[i + 1][1] - g[i][1]), L = Math.hypot(g[i + 1][0] - g[i][0], g[i + 1][1] - g[i][1]); face(ctx, Q, 0, L, i === 2 ? b.y : 569, G.y, 0, K.agg, SLAB, (u, v) => [u * 0.4, v * 0.4]); }
    for (let i = 0; i + 1 < g.length; i++) { const Q = subFrame(F, g[i][0], g[i][1], g[i + 1][0] - g[i][0], g[i + 1][1] - g[i][1]), L = Math.hypot(g[i + 1][0] - g[i][0], g[i + 1][1] - g[i][1]); if (near) { windows(ctx, Q, 0, L, G.y, G.y + 1, -0.08, Math.max(1, Math.round(L / 1.5)), K.pane, CURTAIN); const m = B.use('paint'); box(B, Q, 0, L, G.y + 0.98, G.y + 1.03, -0.13, -0.04, K.steel, 'fbt'); B.use(m); } }
    const [z0, z1] = b.z, c = [[574.4, z0], [b.x, z0 + 0.3], [b.x - 1, z1 + 0.3], [573.45, z1 - 0.3]];
    for (let i = 0; i < 3; i++) { const Q = subFrame(F, c[i][0], c[i][1], c[i + 1][0] - c[i][0], c[i + 1][1] - c[i][1]); face(ctx, Q, 0, Math.hypot(c[i + 1][0] - c[i][0], c[i + 1][1] - c[i][1]), 570, b.y, 0, K.plain, SLAB); }
    B.F = F; B.use('stone'); B.pat = 0; B.oquad(...c.map(([x, z]) => F(x, b.y, z)), K.white, [0, -1, 0]); }
  // long wing
  const T = sides(F, W.plan); T.forEach((s, i) => { if (i === 5) return; storeys(ctx, s, 3, i < 3 ? 569 : 578); if (near && s.L > 4) under(s, 3); box(B, s.F, 0, s.L, W.top - 0.02, W.top + 0.07, -0.3, 0.02, K.dark, near ? 'fbt' : 'ft'); });
  deck(ctx, F, W.plan, W.top - 0.05, K.roof);
  blockOf(ctx, F, { r: [732.5, 744.3, -1296.1, -1290.6], y0: 574, top: 585.6, layers: [['slab', 2], ['plain', 9]], roof: { col: K.roof }, col: K });
  B.F = F; B.use('stone'); B.pat = 0;
  for (const [x, z] of [[623.1, -1317.6], [654.7, -1313.6], [685.9, -1312], [717, -1310.6]]) { box(B, F, x - 2.6, x + 2.6, W.top - 0.05, W.top + 0.3, z - 4.8, z + 4.8, K.steel, near ? 'fblrt' : 't'); box(B, F, x - 2.2, x + 2.2, W.top, W.top + 0.31, z - 4.4, z + 4.4, K.dark, 't'); }
  for (const [a, b, c, d, y] of [[630, 635.8, -1318.4, -1312.2, 590.4], [640.2, 646.2, -1314, -1308, 590.35], [691, 695.8, -1314, -1310.2, 590.3], [702.8, 706.6, -1311, -1305.4, 590.4], [731.8, 737.4, -1317, -1298.6, 589.15]]) box(B, F, a, b, W.top - 0.05, y, c, d, K.steel, 'fblrt');
  // glass lift towers of the metro
  for (const { r: [a, b, c, d], y0, y1 } of HE.lifts) {
    const S1 = sides(F, rect([a, b, c, d])), m = Math.max(1, Math.round((y1 - y0) / 2.4)), h = (y1 - y0) / m;
    if (!near) { for (const { F: Q, L } of S1) windows(ctx, Q, 0, L, y0, y1, 0, 2, K.clear, CURTAIN, m); deck(ctx, F, rect([a, b, c, d]), y1, K.dark); continue; }
    // clear panes in thin steel frames; one sees the shaft with its two rails and the cabin (photo of 2026)
    for (const { F: Q, L } of S1) {
      B.F = Q; B.pat = 0; B.use('pane'); box(B, Q, 0.05, L - 0.05, y0, y1 - 0.12, -0.03, -0.03, K.clear, 'f'); B.use('paint');
      for (const u of [0, L / 2 - 0.03, L - 0.07]) box(B, Q, u, u + 0.07, y0, y1, -0.08, 0, K.steel, 'flr');
      for (let k = 0; k <= m; k++) { const y = Math.min(y0 + k * h, y1 - 0.12); box(B, Q, 0, L, y, y + (k % 2 ? 0.05 : 0.12), -0.08, 0.01, K.steel, 'ftd'); }
    }
    const x = (a + b) / 2, z = (c + d) / 2, r = 0.95; B.F = F; B.use('paint'); B.pat = 0; box(B, F, x - r, x + r, y0 + 0.1, y0 + 2.5, z - r, z + r, K.grey, 'fblrt');
    for (const s of [-1, 1]) box(B, F, x + s * (r + 0.12) - 0.05, x + s * (r + 0.12) + 0.05, y0, y1 - 0.12, z - 0.08, z + 0.08, K.dark, 'fblr');
    box(B, F, a, b, y1 - 0.1, y1, c, d, K.steel, 'td');
  }
  B.F = null; B.pat = 0; return B;
}

/** Terrace and porch carry, the drawn walls behind them, the lift towers and the columns stop; the rest is the surveyed outline.
 *  The glass lift towers stand free on the terrace of the metro hall (laser: 2 to 4 m boxes, tops at 587.4 m): kind 'wall', no house. */
export function heColliders() {
  const F = world(), P = HE.main.plan, S = sides(F, P), N = S[2], at = (Q, u, c) => { const p = Q(u, 0, c); return [p[0], p[2]]; }, R = HE.porch, G = HE.ledge.line, y0 = 568, y1 = 599, d = R.depth, r = 2.4;
  const mid = (a, b, t, y) => ({ x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, y }), u = (k) => at(N.F, k, -d / 2 + 0.05), [p, q] = [u(0.3), u(N.L - 0.3)];
  const w = [584.4, -1366], wl = (z) => 573.3 + ((585.9 - 573.3) * (-1305.9 - z)) / (1374 - 1305.9);
  return {
    decks: [{ pts: [mid(p, q, 0, R.floor), mid(p, q, 1, R.floor)], width: d + 0.2 }, { pts: [{ x: 583.9, z: -1374, y: HE.ledge.y }, { x: 579.1, z: -1346, y: HE.ledge.y }], width: 3.8 }],
    circles: R.posts.map((k) => ({ p: at(N.F, k, -0.58), r: 0.24, y0: R.floor - 1, y1: R.head })),
    solids: [{ ring: [at(N.F, r, -d), [wl(-1346) + 0.1, -1346], [598.5, -1346], [603, -1366], at(N.F, r, -d)].slice(0, 4).concat([at(N.F, 15, -d)]), y0, y1 }, { ring: [at(N.F, 0, -d), at(N.F, N.L, -d), at(N.F, N.L, -d - 0.3), at(N.F, 0, -d - 0.3)], y0, y1 }, { ring: [[wl(-1370.4), -1370.4], [wl(-1370.4) + 0.3, -1370.4], [wl(-1346) + 0.3, -1346], [wl(-1346), -1346]], y0, y1 },
      { ring: [[wl(-1373.8), -1373.8], [wl(-1373.8) + 0.3, -1373.8], [wl(-1370.4) + 0.3, -1370.4], [wl(-1370.4), -1370.4]], y0, y1 }, { ring: [at(N.F, 0, 0), at(N.F, 0.3, 0), at(N.F, 0.3, -d), at(N.F, 0, -d)], y0, y1 },
      { ring: [[582.2, -1376.3], [582.35, -1376.3], [578.4, -1348.9], [578.25, -1348.9]], y0, y1: HE.ledge.y + 1 }, { ring: [G[3], G[4], [G[4][0] + 3, G[4][1]], [G[3][0] + 3, G[3][1]]], y0, y1: HE.ledge.y }, ...HE.lifts.map(({ r: [a, b, c, e], y0: k0, y1: k1 }) => ({ ring: rect([a, b, c, e]), y0: k0, y1: k1, kind: 'wall' }))],
  };
}
