// Hôtel de la Paix (w19, report 59), Avenue Benjamin-Constant 5: the open terrace on its stepped edge over the restaurant and over the ground floor that stands back. Owner: hero-palud.
// The survey has a closed box here; it goes, the walls and roofs above it stay as surveyed (they are on no free photo). Levels, edges, rails, lamps, slope and bays of the green awnings:
// 2025 laser survey and aerial photo. Stepped edge, board ceiling, beige slabs with pale ribs, brown awnings over the clipped bushes, glass rail: free street photos of 2024.
// Guessed: how far the ground floor stands back (1.6 m), its doors and shop windows, the doors to the terrace.
// Two runs with a small bend: u to the east, y up, c outward to the street. `A` = the pavilion and the long part, `B` = the higher terrace at the east end.
import { box, makeFrame, revolve, rgb } from './geom.js';
import { wall, railing } from './kit.js';

const run = ([x0, z0], [x1, z1], o) => { const L = Math.hypot(x1 - x0, z1 - z0), t = [(x1 - x0) / L, (z1 - z0) / L]; return { ...o, F: makeFrame([x0, z0], t, [-t[1], t[0]]) }; };
export const PH = {
  A: run([174.6, -554.4], [208.6, -547.6], {
    u0: -0.75, u1: 34.75, floor: 507.72, lip: 508.0, edge: 0.74, soffit: 506.75, steps: 507.1, rail: [0.35, 508.6], ground: [501.0, 0.0475], shut: 20.2,
    back: [[-0.75, 9.45, -2.8], [9.45, 34.75, -3.37]], green: { c: [0.35, -3.05], y: [510.66, 511.85], bays: [10.0, 15.4, 20.4, 23.6, 27.2, 30.6, 33.9] }, lamps: [0.8, 509.4, [3.2, 7.0, 10.4, 14.1, 17.5, 21.2, 24.8, 28.4, 32.0]],
    top: { c: [-3.72, -5.1], y: [525.45, 525.9], bays: [[10.9, 13.7], [14.1, 16.8], [17.4, 21.8], [22.3, 26.4], [26.9, 30.0], [30.4, 33.4]] },
  }),
  B: run([208.6, -547.6], [226.2, -545.5], {
    u0: -0.1, u1: 18.0, floor: 508.78, lip: 509.0, edge: 0.3, soffit: 507.72, steps: 507.78, rail: [-0.2, 509.6], ground: [502.62, 0.05], shut: null, end: 17.7,
    back: [[-0.1, 17.9, -3.37]], green: { c: [-0.35, -3.12], y: [511.1, 511.88], bays: [0.7, 3.8, 7.6, 12.5, 18.0] }, lamps: [0.36, 510.4, [0.6, 4.2, 8.1, 11.4, 15.2]],
    top: { c: [-3.6, -5.1], y: [525.45, 525.9], bays: [[1.1, 5.8], [6.2, 11.0], [11.9, 14.9], [15.7, 18.2]] },
  }),
  inner: -1.6,
};
export const phGround = (R, u) => R.ground[0] + R.ground[1] * u;
const xz = (F, u, c) => { const p = F(u, 0, c); return [p[0], p[2]]; };

/** What goes from the surveyed block (rings, world, flat): the box under the terrace with its walls, doors, awnings and signs. */
export const phHide = () => { const { A, B } = PH, ring = (R, a, b, c) => [[a, c], [b, c], [b, 2.4], [a, 2.4]].flatMap(([u, v]) => xz(R.F, u, v)); return [ring(A, -1.1, 9.45, -2.6), ring(A, 9.45, 34.9, -3.25), ring(B, -0.3, 18.5, -3.25)]; };
/** What is taken out of the collider: the pavement under the terrace (pipeline/buildings/collider_patches.json). */
export const phOpen = () => [[PH.A, PH.A.shut, PH.inner], [PH.A, 34.9, PH.inner], [PH.B, PH.B.end, PH.inner], [PH.B, 18.6, PH.inner], [PH.B, 18.6, 1], [PH.B, 0, 1], [PH.A, PH.A.shut, 1]].map(([R, u, c]) => xz(R.F, u, c));
/** Lowest ceiling over (x, z) for the camera, or null. */
export const phCeiling = () => (x, z) => {
  for (const R of [PH.A, PH.B]) { const [u, , c] = R.F.inv([x, 0, z]); if (u > (R.shut ?? R.u0) && u < R.u1 && c > PH.inner && c < R.edge) return R.soffit - 0.25; }
  return null;
};

const K = {
  edge: rgb('#d8d0bb'), white: rgb('#d5d0c4'), board: rgb('#4a4038'), slab: rgb('#a08f7b'), rib: rgb('#d2c9b8'), wall: rgb('#c2b59e'), trim: rgb('#d2c9b8'), frame: rgb('#2f2a26'), bar: rgb('#cfcabf'), glass: rgb('#262c2f'), rail: rgb('#71858f'), steel: rgb('#2b2f33'),
  brown: rgb('#51443d'), hem: rgb('#cfc8bd'), green: rgb('#1f5f59'), greenDark: rgb('#184a46'), shop: rgb('#1f4a3a'), bush: rgb('#2f4a26'), trough: rgb('#3f4347'), floor: rgb('#b3a892'), pave: rgb('#6b6a68'), lamp: rgb('#e4dfd0'), paper: rgb('#c9c4b6'),
};
const up = [0, 1, 0], down = [0, -1, 0];

/** Cloth from (c0, y0) outside up to (c1, y1), seen from both sides, with a hem hanging down. */
function cloth({ B }, F, u0, u1, [c0, c1], [y0, y1], col, hem, hemCol) {
  const p = [F(u0, y0, c0), F(u1, y0, c0), F(u1, y1, c1), F(u0, y1, c1)]; B.F = F; B.use('paint'); B.pat = 0;
  B.oquad(...p, col, up); B.oquad(...p.map(([x, y, z]) => [x, y - 0.02, z]), col, down);
  for (const s of [1, -1]) B.oquad(F(u0, y0 - hem, c0 + 0.01 * s), F(u1, y0 - hem, c0 + 0.01 * s), F(u1, y0, c0 + 0.01 * s), F(u0, y0, c0 + 0.01 * s), hemCol, F.dir(0, 0, s));
}

/** Stepped edge, ceiling and floor of the terrace, glass rail, lamps, steel frame with the green awnings, wall behind with its glazed doors. */
function terrace(ctx, R) {
  const { B, near } = ctx, { F, u0, u1, edge, steps, lip, floor, soffit } = R, inner = PH.inner, n = near ? 4 : 1; B.F = F; B.use('paint'); B.pat = 0;
  for (let i = 0; i < n; i++) { const a = steps + ((lip - steps) * i) / n, b = steps + ((lip - steps) * (i + 1)) / n, c = edge - 0.075 * (n - 1 - i); box(B, F, u0, u1, a, b, -0.4, c, K.edge, i === n - 1 ? 'flrtd' : 'flrd'); }
  if (steps - soffit > 0.1) box(B, F, u0, u1, soffit, steps, -0.4, edge - 0.3, K.white, 'flr');
  const under = R === PH.B ? K.board : K.white; B.oquad(F(u0, soffit, inner), F(u1, soffit, inner), F(u1, soffit, edge - 0.3), F(u0, soffit, edge - 0.3), under, down);
  if (near && R === PH.B) for (let c = inner + 0.3; c < edge - 0.35; c += 0.3) B.oquad(F(u0, soffit - 0.006, c), F(u1, soffit - 0.006, c), F(u1, soffit - 0.006, c + 0.02), F(u0, soffit - 0.006, c + 0.02), K.frame, down);
  B.oquad(F(u0, floor, -3.5), F(u1, floor, -3.5), F(u1, floor, -0.4), F(u0, floor, -0.4), K.floor, up); for (const [u, f] of [[u0, 'l'], [u1, 'r']]) box(B, F, u, u, soffit, floor, -3.5, -0.4, K.edge, f);
  const [rc, ry] = R.rail; box(B, F, u0 + 0.05, u1 - 0.05, floor + 0.08, ry - 0.06, rc - 0.02, rc, K.rail, 'fb'); box(B, F, u0 + 0.05, u1 - 0.05, ry - 0.06, ry, rc - 0.04, rc + 0.02, K.steel, near ? 'fbt' : 'f');
  if (near) {
    for (let k = 0, m = Math.round((u1 - u0) / 1.35); k <= m; k++) { const u = u0 + 0.08 + ((u1 - u0 - 0.16) * k) / m; box(B, F, u - 0.025, u + 0.025, floor, ry, rc - 0.05, rc + 0.03, K.steel, 'flr'); }
    for (const u of [u0 + 0.05, u1 - 0.05]) { const Q = u < 1 ? [[u, -2.7], [u, rc]] : [[u, rc], [u, -2.7]]; railing(ctx, F, Q, floor, ry - floor, K.steel, 0.24); }
    const [lc, ly, at] = R.lamps; for (const u of at) { const [x, , z] = F(u, 0, lc); box(B, F, u - 0.03, u + 0.03, steps + 0.25, ly - 0.42, lc - 0.03, lc + 0.03, K.steel, 'fblr'); revolve(B, x, z, [[0.07, ly - 0.42], [0.15, ly - 0.1], [0.17, ly - 0.08], [0.02, ly]], 6, K.lamp, { cap: false }); }
  }
  // steel frame and cloth
  const G = R.green, g = G.bays;
  for (let i = 0; i < g.length; i++) {
    const u = g[i], w = 0.06; if (near) { box(B, F, u - w, u + w, floor, G.y[0], G.c[0] - 0.12, G.c[0], K.steel, 'fblr'); const a = [F(u - w, G.y[0] - 0.16, G.c[0]), F(u - w, G.y[1] - 0.16, G.c[1]), F(u + w, G.y[1] - 0.16, G.c[1]), F(u + w, G.y[0] - 0.16, G.c[0])], b = a.map(([x, y, z]) => [x, y + 0.14, z]); B.oquad(...a, K.steel, down); B.oquad(a[0], a[1], b[1], b[0], K.steel, F.dir(-1, 0, 0)); B.oquad(a[3], a[2], b[2], b[3], K.steel, F.dir(1, 0, 0)); }
    if (i) cloth(ctx, F, g[i - 1] + 0.07, u - 0.07, G.c, G.y, K.green, 0.22, K.greenDark);
  }
  box(B, F, g[0] - 0.06, g.at(-1) + 0.06, G.y[0] - 0.42, G.y[0] - 0.24, G.c[0] - 0.1, G.c[0] - 0.02, K.steel, 'fbtd');
  for (const [a, b] of R.top.bays) cloth(ctx, F, a, b, R.top.c, R.top.y, K.green, 0.15, K.greenDark); // before the top floor that stands back
  for (const [a, b, c] of R.back) { const m = Math.max(1, Math.round((b - a) / 1.75)), st = (b - a) / m; wall(ctx, F, a, b, floor - 0.1, 512.0, { pat: -1, col: K.wall, trim: K.trim, bar: K.bar, c }, Array.from({ length: m }, (_, i) => ({ u: a + (i + 0.5) * st, w: 1.05, y0: floor + 0.08, y1: floor + 2.55, cols: 2, rows: 1, barW: 0.045, trim: false, sill: false, depth: 0.15 }))); }
  if (R === PH.A) { B.F = F; B.use('stone'); B.pat = -1; box(B, F, 9.45, 9.45, floor, 512, -3.45, -2.8, K.wall, 'r'); cloth(ctx, F, 1.2, 8.4, [-1.6, -2.78], [511.95, 512.85], K.green, 0.2, K.greenDark); }
}

/** Restaurant of the west part: glass between dark posts, brown awnings with a pale hem, a trough with clipped bushes. */
function restaurant(ctx, R) {
  const { B, near } = ctx, F = R.F, a = R.u0, b = R.shut, g = (u) => phGround(R, u), c = -0.12, top = R.soffit, n = 18, s = (b - a) / n; B.F = F; B.use('stone'); B.pat = -1;
  box(B, F, a, b, g(a) - 0.6, g(b) + 0.35, c - 0.3, c, K.slab, 'f'); for (const [u, f] of [[a, 'l'], [b, 'r']]) box(B, F, u, u, g(a) - 0.6, top, -2.9, c, K.slab, f);
  B.use('glass'); B.pat = 0; box(B, F, a, b, g(a) + 0.35, top, c - 0.1, c - 0.1, K.glass, 'f'); B.use('paint'); box(B, F, a, b, top - 0.3, top, c - 0.1, c + 0.02, K.frame, 'fd');
  for (let i = 0; i <= n; i += near ? 1 : 3) { const u = Math.min(b - 0.06, Math.max(a + 0.06, a + i * s)); box(B, F, u - 0.06, u + 0.06, g(a), top, c - 0.1, c + 0.03, K.frame, 'flr'); }
  if (near) for (let i = 0; i < n; i++) box(B, F, a + i * s, a + (i + 1) * s, g(a + i * s) + 2.35, g(a + i * s) + 2.43, c - 0.1, c, K.frame, 'f');
  for (let i = 0; i < 6; i++) { const p = a + ((b - a) * i) / 6 + 0.04, q = a + ((b - a) * (i + 1)) / 6 - 0.04; cloth(ctx, F, p, q, [1.85, 0.42], [504.75, 506.6], K.brown, 0.2, K.brown); box(B, F, p, q, 504.68, 504.75, 1.85, 1.87, K.hem, 'f'); }
  // (left open: the way in at the second awning from the east)
  for (const [p, q] of [[a + 0.3, 13.6], [16.4, b - 0.2]]) {
    for (let u = p; u < q - 0.1;) { const e = Math.min(q, u + 3.4); box(B, F, u, e, g(u) - 0.4, g(e) + 0.55, -0.1, 0.45, K.trough, 'flrt'); u = e; }
    const m = near ? Math.round((q - p) / 0.72) : 0; for (let i = 0; i < m; i++) { const u = p + ((i + 0.5) * (q - p)) / m, [x, , z] = F(u, 0, 0.18), y = g(u) + 0.5, r = 0.36 + 0.05 * Math.sin(i * 2.4); revolve(B, x, z, [[r * 0.6, y], [r, y + 0.3], [r * 0.85, y + 0.55], [0.02, y + 0.72]], 7, K.bush, { cap: false }); }
    if (!near) box(B, F, p, q, g(p), g(q) + 1.1, -0.1, 0.4, K.bush, 'ft');
  }
}

/** Ground floor that stands back: beige slabs between pairs of pale ribs, shop windows, doors; pavement before it. */
function recess(ctx, R, u0, u1, open) {
  const { B, near } = ctx, F = R.F, c = PH.inner, g = (u) => phGround(R, u), top = R.soffit, n = Math.round((u1 - u0) / 1.6), s = (u1 - u0) / n; B.F = F; B.use('paint'); B.pat = 0;
  box(B, F, u0, u1, g(u0) - 0.6, top, c, c, K.slab, 'f');
  for (let i = 0; i < n; i++) {
    const a = u0 + i * s + 0.16, b = a + s - 0.32, y = g(a + s / 2), k = open[i] ?? '.'; B.use('paint'); B.pat = 0;
    if (k === 'w' || k === 'd') { // shop window, or glazed door with a light over it
      const y0 = k === 'd' ? y + 0.04 : y + 0.55, y2 = Math.min(top - 0.35, y + 3.6); B.use('glass'); box(B, F, a, b, y0, y2, c, c + 0.015, K.glass, 'f'); B.use('paint');
      box(B, F, a, b, y + 2.45, y + 2.57, c, c + 0.09, K.white, 'ftd'); if (near) { for (const [p, q] of [[a, a + 0.06], [b - 0.06, b], ...(k === 'd' ? [[(a + b) / 2 - 0.03, (a + b) / 2 + 0.03]] : [])]) box(B, F, p, q, y0, y2, c, c + 0.06, K.frame, 'flr'); box(B, F, a, b, y2 - 0.06, y2, c, c + 0.06, K.frame, 'fd'); }
      if (k === 'w' && i % 3 === 1) box(B, F, a, b, y + 2.62, y2, c + 0.02, c + 0.07, K.shop, 'flrd'); // green field over the window (its words: too small on the photos)
    } else if (k === 's' && near) { const m = (a + b) / 2; box(B, F, m - 0.3, m + 0.3, y + 1.05, y + 1.95, c, c + 0.09, K.frame, 'flrtd'); box(B, F, m - 0.23, m + 0.23, y + 1.13, y + 1.87, c + 0.09, c + 0.092, K.paper, 'f'); }
  }
  B.use('paint'); B.pat = 0; for (let i = 0; i <= n; i++) for (const d of near ? [-0.1, 0.1] : [0]) { const u = Math.max(u0 + 0.05, Math.min(u1 - 0.05, u0 + i * s + d)), w = near ? 0.045 : 0.12; box(B, F, u - w, u + w, g(u) - 0.3, top, c, c + 0.12, K.rib, 'flr'); }
  B.use('paint'); for (let u = u0; u < u1 - 0.01;) { const e = Math.min(u1, u + 5); for (const [p, q, h0, h1] of [[c, -0.7, 0.32, 0.05], [-0.7, 0.15, 0.05, 0.04]]) B.oquad(F(u, g(u) + h0, p), F(e, g(e) + h0, p), F(e, g(e) + h1, q), F(u, g(u) + h1, q), K.pave, up); u = e; } // (the ground of the game rises under the old wall)
}

export function buildPaix(B, { lod = 'near' } = {}) {
  const ctx = { B, near: lod === 'near' }, { A, B: E } = PH;
  terrace(ctx, A); terrace(ctx, E); restaurant(ctx, A); recess(ctx, A, A.shut, A.u1 - 0.05, 'wwdwwwwdw'); recess(ctx, E, 0, E.end, 'wwdww..sss.');
  B.F = E.F; B.use('stone'); B.pat = -1; box(B, E.F, E.end, E.end, 502.5, E.soffit, -3.6, PH.inner, K.slab, 'r'); B.pat = 0;
  return B;
}
