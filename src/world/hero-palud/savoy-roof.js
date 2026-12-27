// Roofs of the Hôtel Royal Savoy (w19, report 113): the two wings with steep curved flanks under a hipped top, the middle parts with their attic to the garden, the pointed roof of the tower,
// dormers with curved hoods, chimneys of red and pale bands, the white letters over the garden. Owner: hero-palud. Every edge, ridge and chimney: 2025 laser survey; look: photos (savoy.js).
import { box, planeFan, inscription } from './geom.js';
import { spin, edge } from './fronts.js';

export const RF = {
  // eaves rectangle [u0, u1, c0, c1]; the flank rises inside it by FLANK, then the hipped top to the ridge
  wings: [[-1.1, 13.0, -25.3, -1.3], [53.1, 67.4, -24.95, -0.8]], ridge: 437.95, slope: 0.575,
  chimneys: [[1.3, -21.9, 437.6], [2.6, -23.1, 437.2], [10.0, -23.0, 437.2], [11.0, -21.8, 437.6], [11.0, -7.1, 437.3], [55.9, -21.3, 437.6], [57.0, -22.8, 437.2], [64.3, -22.6, 437.2], [65.6, -21.2, 437.6]],
};
const FLANK = [[0, 429.9], [0.55, 430.1], [1.0, 430.45], [1.35, 431.3], [1.58, 432.8], [1.75, 434.95]];

/** Dormers of the wings and the middle parts, u along the eaves edge from its left end (counted on the photos): the test counts them in the model. */
export const DORMERS = { street: 2, garden: 2, end: 5, middle: 3, attic: 2, tower: 4 };
/** Dormer on the wall frame Q (plane = the eaves edge): its front `d` behind it. Over it a tiled hood with broken corners that stands well out on two struts, or a stone gable (`gable`), or a hood with a pointed cap (`spire`). */
function dormer({ B, near, dormers }, Q, K, u, { w = 1.3, y0 = 430.65, h = 2.3, d = 0.95, gable = false, spire = false, out = 0.62 }) {
  const y1 = y0 + h, r = w / 2, f = r + 0.17, back = -2.3, tile = (a, b, c, e, n, col = K.tile) => { B.use('roof'); B.pat = 0; B.oquad(a, b, c, e, col, n); }; B.F = Q; dormers?.push([u, y0, y1, Q]);
  B.use('stone'); B.pat = -1; box(B, Q, u - f, u + f, y0 - 0.5, y1, back, -d, K.trim, 'f'); B.use(gable ? 'stone' : 'roof'); B.pat = gable ? -1 : 0; box(B, Q, u - f, u + f, y0 - 0.5, y1, back, -d, gable ? K.trim : K.tileDark, 'lr');
  B.use('glass'); B.pat = near ? 1 : 0; planeFan(B, Q, [[u - r, y0 + 0.1], [u + r, y0 + 0.1], [u + r, y1 - 0.12], [u - r, y1 - 0.12]], -d + 0.03, K.glassy); B.use('paint'); B.pat = 0;
  if (near) {
    const g0 = -d + 0.03, bar = (a, b, p, q, t = 0.05) => box(B, Q, a, b, p, q, g0, g0 + t, K.bar, 'f'); bar(u - 0.05, u + 0.05, y0 + 0.1, y1 - 0.12); bar(u - r, u + r, y1 - 0.76, y1 - 0.69); for (const s of [u - r, u + r - 0.07]) bar(s, s + 0.07, y0 + 0.1, y1 - 0.12); bar(u - r, u + r, y0 + 0.1, y0 + 0.2); bar(u - r, u + r, y1 - 0.2, y1 - 0.12);
    B.use('stone'); B.pat = -1; for (const [a, b] of [[u - f, u - r], [u + r, u + f]]) box(B, Q, a, b, y0 - 0.1, y1 - 0.05, -d, -d + 0.12, K.trim, 'flr'); box(B, Q, u - f - 0.08, u + f + 0.08, y0 - 0.06, y0 + 0.08, -d, -d + 0.26, K.trim, 'flrtd');
    if (!gable) tile(Q(u - f - 0.1, y0 - 0.05, -d + 0.02), Q(u + f + 0.1, y0 - 0.05, -d + 0.02), Q(u + f + 0.35, y0 - 0.5, -d + 0.72), Q(u - f - 0.35, y0 - 0.5, -d + 0.72), Q.dir(0, 1, 1)); // the tiles run out in a curve under the sill
  }
  const H = gable ? [[-r - 0.45, y1 - 0.1], [0, y1 + 1.15], [r + 0.45, y1 - 0.1]] : near ? [[-r - 0.72, y1 - 0.66], [-r - 0.4, y1 - 0.1], [-r * 0.55, y1 + 0.34], [r * 0.55, y1 + 0.34], [r + 0.4, y1 - 0.1], [r + 0.72, y1 - 0.66]] : [[-r - 0.6, y1 - 0.5], [0, y1 + 0.4], [r + 0.6, y1 - 0.5]];
  B.use('stone'); B.pat = -1; planeFan(B, Q, [[u - f, y1 - 0.05], [u + f, y1 - 0.05], ...H.slice(1, -1).reverse().map(([x, y]) => [u + Math.max(-f, Math.min(f, x)), y])], -d, K.trim);
  const e = (gable ? 0.3 : out) - d;
  for (let i = 0; i + 1 < H.length; i++) {
    const [p, q] = [H[i], H[i + 1]], n = Q.dir(p[1] - q[1], q[0] - p[0], 0), at = (k, dy, c) => Q(u + k[0], k[1] + dy, c); tile(at(p, 0.1, e), at(q, 0.1, e), at(q, 0.1, back), at(p, 0.1, back), n); if (!near) continue;
    B.use('paint'); B.oquad(at(p, -0.07, e), at(q, -0.07, e), at(q, 0.11, e), at(p, 0.11, e), K.board, Q.dir(0, 0, 1)); B.oquad(at(p, -0.07, e), at(q, -0.07, e), at(q, -0.07, -d), at(p, -0.07, -d), K.soffit, Q.dir(q[1] - p[1], p[0] - q[0], 0));
  }
  if (near && !gable) for (const s of [-1, 1]) { const x = u + s * (f + 0.02), t = 0.05; B.use('paint'); for (const m of [-t, t]) B.oquad(Q(x + m, y1 - 1.25, -d + 0.02), Q(x + m, y1 - 1.05, -d + 0.02), Q(x + m, y1 - 0.12, e - 0.06), Q(x + m, y1 - 0.3, e - 0.06), K.board, Q.dir(m, 0, 0)); B.oquad(Q(x - t, y1 - 1.25, -d + 0.02), Q(x + t, y1 - 1.25, -d + 0.02), Q(x + t, y1 - 0.3, e - 0.06), Q(x - t, y1 - 0.3, e - 0.06), K.board, Q.dir(0, -1, 1)); }
  if (spire) { const y = y1 + 0.4, t = Q(u, y1 + 2.5, -1.35), q = [[-0.75, -0.75], [0.75, -0.75], [0.75, -1.95], [-0.75, -1.95]].map(([a, c]) => Q(u + a, y, c)); B.use('roof'); B.pat = 0; for (let i = 0; i < 4; i++) B.otri(q[i], q[(i + 1) % 4], t, K.tileDark, Q.dir([0, 1, 0, -1][i], 0.3, [1, 0, -1, 0][i])); if (near) spin({ B, near }, Q, u, -1.35, [[0.13, y1 + 2.35], [0.16, y1 + 2.5], [0.07, y1 + 2.7], [0.12, y1 + 2.85], [0.02, y1 + 3.5]], K.zinc, 6); }
}
/** Row of small windows under the upper roof: a box standing out of the flank. */
function strip({ B, near }, Q, K, u0, u1, n, { y0 = 433.75, y1 = 434.75, d = 1.62 } = {}) {
  B.F = Q; B.use('paint'); B.pat = 0; box(B, Q, u0, u1, y0 - 0.12, y1 + 0.12, -2.6, -d, K.zinc, 'flr'); box(B, Q, u0 - 0.15, u1 + 0.15, y1 + 0.12, y1 + 0.24, -2.9, -d + 0.15, K.tileDark, 'flrtd'); B.use('glass'); const w = (u1 - u0) / n;
  if (near) for (let i = 0; i < n; i++) box(B, Q, u0 + i * w + 0.08, u0 + (i + 1) * w - 0.08, y0, y1, -d, -d + 0.02, K.glassy, 'f'); else box(B, Q, u0, u1, y0, y1, -d, -d + 0.02, K.glassy, 'f');
}
function chimney({ B, near }, F, K, u, c, top) {
  const r = 0.46, y0 = 430.6, y1 = top - 0.75, n = near ? 13 : 3; B.F = F; B.use('stone'); B.pat = -1;
  if (near) for (let i = 0; i < n; i++) { const a = y0 + ((y1 - y0) * i) / n; box(B, F, u - r, u + r, a, a + (y1 - y0) / n, c - r, c + r, i % 2 ? K.cream : K.brick, 'fblr'); } else box(B, F, u - r, u + r, y0, y1, c - r, c + r, K.brick, 'fblr');
  if (near) box(B, F, u - r - 0.12, u + r + 0.12, y1, y1 + 0.2, c - r - 0.12, c + r + 0.12, K.trim, 'fblrtd'); if (near) box(B, F, u - r + 0.08, u + r - 0.08, y1 + 0.2, y1 + 0.45, c - r + 0.08, c + r - 0.08, K.cream, 'fblr');
  B.use('roof'); B.pat = 0; const e = r + 0.12, t = F(u, top, c), q = [[-e, -e], [e, -e], [e, e], [-e, e]].map(([a, b]) => F(u + a, y1 + 0.45, c + b)); for (let i = 0; i < 4; i++) B.otri(q[i], q[(i + 1) % 4], t, K.tileDark, [0, 1, 0]);
}

const N0 = (F, a, b, c, d) => edge(F, [[a, b], [c, d]]);
export function roofs(ctx, F, SV, K) {
  const { B, near } = ctx, up = [0, 1, 0]; B.F = F; B.pat = 0;
  const quad = (a, b, c, d, col = K.tile, n = up, m = 'roof') => { B.F = F; B.use(m); B.pat = 0; B.oquad(...[a, b, c, d].map(([u, y, v]) => F(u, y, v)), col, n); }, tri = (a, b, c, n = up) => { B.F = F; B.use('roof'); B.pat = 0; B.otri(...[a, b, c].map(([u, y, v]) => F(u, y, v)), K.tile, n); };
  const prof = near ? FLANK : [FLANK[0], FLANK[2], FLANK[5]];
  /** Flank along an eaves line, seen from above with the house to its left: mitred at the corners. */
  const flank = (line, P, closed = false) => {
    const n = line.length, dir = (i) => { const a = line[i % n], b = line[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; }, inn = ([x, z]) => [-z, x];
    const off = line.map((p, i) => { const a = closed || i > 0 ? inn(dir((i + n - 1) % n)) : null, b = closed || i + 1 < n ? inn(dir(i)) : null; if (!a || !b) return a ?? b; const k = 1 + a[0] * b[0] + a[1] * b[1]; return [(a[0] + b[0]) / k, (a[1] + b[1]) / k]; });
    for (let i = 0; i + (closed ? 0 : 1) < n; i++) { const j = (i + 1) % n, N = inn(dir(i)), q = (k, [d, y]) => [line[k][0] + off[k][0] * d, y, line[k][1] + off[k][1] * d]; quad(q(i, [0, P[0][1]]), q(j, [0, P[0][1]]), q(j, [0.35, P[0][1] - 0.22]), q(i, [0.35, P[0][1] - 0.22]), K.zinc, F.dir(-N[0], -0.5, -N[1]), 'paint'); quad(q(i, [0.35, P[0][1] - 0.22]), q(j, [0.35, P[0][1] - 0.22]), q(j, [2.2, P[0][1] - 0.12]), q(i, [2.2, P[0][1] - 0.12]), K.soffit, [0, -1, 0], 'paint');
      for (let k = 0; k + 1 < P.length; k++) { const s = P[k + 1][1] - P[k][1], h = P[k + 1][0] - P[k][0]; quad(q(i, P[k]), q(j, P[k]), q(j, P[k + 1]), q(i, P[k + 1]), k > 2 ? K.tileDark : K.tile, F.dir(-N[0] * s, h, -N[1] * s)); } }
  };
  // wings
  const D = FLANK.at(-1)[0], Y = FLANK.at(-1)[1];
  for (const [i, [a, b, c, d]] of RF.wings.entries()) {
    flank([[a, c], [b, c], [b, d], [a, d]], prof, true); const m = (a + b) / 2, run = (RF.ridge - Y) / RF.slope, y = RF.ridge, p = [[a + D, Y, c + D], [b - D, Y, c + D], [b - D, Y, d - D], [a + D, Y, d - D]], r = [[m, y, c + D + run], [m, y, d - D - run]];
    quad(p[3], p[0], r[0], r[1]); quad(p[1], p[2], r[1], r[0]); tri(p[0], p[1], r[0]); tri(p[2], p[3], r[1]);
    if (near) for (const [e, w] of [[N0(F, a, d, b, d), b - a], [N0(F, b, c, a, c), b - a], [N0(F, b, d, b, c), d - c], [N0(F, a, c, a, d), d - c]]) { B.F = e; B.use('paint'); B.pat = 0; box(B, e, D, w - D, Y - 0.1, Y + 0.12, -D - 0.14, -D + 0.1, K.zinc, 'ftd'); } // metal edge where the steep roof ends
    if (near) for (const q of r) spin(ctx, F, q[0], q[2], [[0.18, y - 0.05], [0.1, y + 0.35], [0.2, y + 0.6], [0.09, y + 0.85], [0.02, y + 1.5]], K.zinc, 6);
    const N = edge(F, [[a, d], [b, d]]), S = edge(F, [[b, c], [a, c]]), l = b - a, end = i ? edge(F, [[b, d], [b, c]]) : edge(F, [[a, c], [a, d]]), le = d - c;
    for (const Q of [N, S]) { const o = Q === N ? 2.4 : 2.05; for (const u of [m - a - o, m - a + o]) dormer(ctx, Q, K, u, {}); strip(ctx, Q, K, l / 2 - 1.9, l / 2 + 1.9, 4); }
    for (const u of [3.9, 7.4, le - 7.4, le - 3.9]) dormer(ctx, end, K, u, {}); if (i) dormer(ctx, end, K, le / 2, { w: 1.7, spire: true }); else dormer(ctx, end, K, le / 2, { w: 1.9, h: 5.3, d: 1.7, gable: true }); strip(ctx, end, K, 4.4, 9.4, 4); strip(ctx, end, K, le - 9.4, le - 4.4, 4);
  }
  // middle parts: flank to the street with its corner at the recess, the roof behind it, the attic to the garden
  const PM = FLANK.map(([d, y]) => [d * 0.58, 429.9 + (y - 429.9) * 0.625]), pm = near ? PM : [PM[0], PM[2], PM[5]], yM = PM.at(-1)[1], dM = PM.at(-1)[0];
  for (const [u0, u1, uo, s] of [[12, 25, 14.6, 1], [42, 54.2, 51.4, -1]]) {
    const e = -3.4, ci = -6.0, inner = s > 0 ? [[25, e], [uo, e], [uo, ci], [12.2, ci]] : [[53.9, ci], [uo, ci], [uo, e], [42, e]]; flank(inner, pm);
    const uc = uo + s * dM, a = s > 0 ? uc : u0, b = s > 0 ? u1 : uc, c1 = e - dM, c2 = ci - dM, C = [[-11.2, 435.65], [-14.2, 436.95], [-16.6, 436.3], [-20.7, 436.0]];
    quad([a, yM, c1], [b, yM, c1], [b, C[0][1], C[0][0]], [a, C[0][1], C[0][0]]); const [n0, n1] = s > 0 ? [u0, uc] : [uc, u1]; quad([n0, yM, c2], [n1, yM, c2], [n1, C[0][1], C[0][0]], [n0, C[0][1], C[0][0]]); tri([uc, yM, c1], [uc, yM, c2], [uc, C[0][1], C[0][0]], F.dir(-s, 0, 0));
    const w0 = s > 0 ? 9.0 : u0, w1 = s > 0 ? u1 : 57.2; for (let i = 0; i + 1 < C.length; i++) quad([w0, C[i][1], C[i][0]], [w1, C[i][1], C[i][0]], [w1, C[i + 1][1], C[i + 1][0]], [w0, C[i + 1][1], C[i + 1][0]], i > 1 ? K.zinc : K.tile, up, i > 1 ? 'paint' : 'roof');
    // the garden side: flank, balcony before three windows, flat roof, the glazed band of 2015 set back
    const g = SV.mid[0][2] - 0.85, Pg = pm.map(([d, y], i) => [d, i ? y : 429.95]); flank([[u0, g], [u1, g]], Pg); quad([u0, yM, g + dM], [u1, yM, g + dM], [u1, 433.85, -21.5], [u0, 433.85, -21.5]); quad([u0, 433.85, -21.5], [u1, 433.85, -21.5], [u1, 433.85, -20.7], [u0, 433.85, -20.7], K.zinc, up, 'paint');
    const Q = edge(F, [[u1, g], [u0, g]]), l = u1 - u0; B.F = Q; B.use('paint'); box(B, Q, 0, l, 433.85, 436.0, -4.5, g + 20.7, K.zinc, 'f'); B.use('glass'); const n = near ? 12 : 1; for (let i = 0; i < n; i++) box(B, Q, 0.3 + (i * (l - 0.6)) / n + (near ? 0.07 : 0), 0.3 + ((i + 1) * (l - 0.6)) / n - (near ? 0.07 : 0), 434.6, 435.65, 0, g + 20.75, K.glassy, 'f');
    const m = l / 2; for (const u of [m - 4.2, m + 4.2]) dormer(ctx, Q, K, u, { d: 0.8, y0: 430.4, h: 2.2, w: 1.15 }); B.F = Q; B.use('paint'); B.pat = 0; box(B, Q, m - 2.75, m + 2.75, 430.0, 433.0, -2.2, -0.65, K.white, 'flr'); box(B, Q, m - 2.95, m + 2.95, 433.0, 433.2, -2.6, -0.3, K.tileDark, 'flrtd'); B.use('glass'); for (let i = 0; i < 3; i++) box(B, Q, m - 2.45 + i * 1.8, m - 1.15 + i * 1.8, 430.2, 432.7, -0.65, -0.62, K.glassy, 'f');
    B.use('paint'); box(B, Q, m - 2.9, m + 2.9, 429.95, 430.1, -0.6, 0.35, K.trim, 'flrtd'); if (near) { box(B, Q, m - 2.9, m + 2.9, 431.0, 431.05, 0.28, 0.33, K.iron, 'fbt'); for (let i = 0; i <= 26; i++) { const u = m - 2.88 + i * 0.2215; box(B, Q, u - 0.012, u + 0.012, 430.1, 431.0, 0.3, 0.31, K.iron, 'f'); } }
    if (s < 0) { B.F = F; B.use('paint'); box(B, F, 41.9, 44, 433.8, 436.4, -23.2, -20.6, K.zinc, 'fblrt'); }
    // the letters on their frame
    B.F = F; const R = edge(F, [[u1, -18.3], [u0, -18.3]]); B.use('paint'); B.pat = 0; const [word, uc_] = s > 0 ? ['SAVOY', 17.4] : ['ROYAL', 50.0], x = u1 - uc_; inscription(B, R, word, x, 436.5, 1.4, 0, K.white); if (near) { inscription(B, R, word, x, 436.5, 1.4, -0.12, K.white); box(B, R, x - 3.4, x + 3.4, 436.4, 436.46, -0.14, 0.02, K.zinc, 'fbt'); }
    // dormers to the street, the little house with its own hipped roof
    const W = edge(F, s > 0 ? [[uo, e], [u1, e]] : [[u0, e], [uo, e]]), lw = Math.abs(u1 - uo) * (s > 0 ? 1 : 0) + (s > 0 ? 0 : uo - u0); for (const u of [lw / 2 - 2.6, lw / 2, lw / 2 + 2.6]) dormer(ctx, W, K, u + s * 0.35, { d: 0.8, y0: 430.45, h: 2.05, w: 1.15, out: 0.28 });
    const [p, q, r, v, y0, y1] = s > 0 ? [13.2, 17.3, -12.2, -8.5, 437.3, 438.1] : [45.8, 50.6, -12.6, -8.5, 436.0, 436.85]; B.F = F; B.use('paint'); box(B, F, p + 0.25, q - 0.25, 433.5, y0, r + 0.25, v - 0.25, K.zinc, 'fblr'); B.use('glass'); box(B, F, p + 0.7, q - 0.7, y0 - 0.95, y0 - 0.2, v - 0.25, v - 0.22, K.glassy, 'f');
    const h = [[p, y0, r], [q, y0, r], [q, y0, v], [p, y0, v]], t = [(p + q) / 2, y1, (r + v) / 2]; for (let i = 0; i < 4; i++) tri(h[i], h[(i + 1) % 4], t); quad(...h, K.soffit, [0, -1, 0], 'paint');
  }
  // tower: square roof with a curved foot, four dormers, finial, flag
  { const [a, b, c, d] = [28.45, 38.35, -12.9, -2.75], u = (a + b) / 2, v = (c + d) / 2, P = near ? [[1, 441.85], [0.9, 442.1], [0.76, 442.6], [0.57, 444.5], [0.04, 451.8]] : [[1, 441.85], [0.76, 442.6], [0.04, 451.8]], hu = (b - a) / 2, hv = (d - c) / 2, R = (k, y) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => [u + x * hu * k, y, v + z * hv * k]);
    for (let i = 0; i + 1 < P.length; i++) { const p = R(...P[i]), q = R(...P[i + 1]); for (let k = 0; k < 4; k++) { const n = [[0, -1], [1, 0], [0, 1], [-1, 0]][k]; quad(p[k], p[(k + 1) % 4], q[(k + 1) % 4], q[k], i ? K.tileDark : K.tile, F.dir(n[0] * 2, 1, n[1] * 2)); } }
    quad(...R(1, 441.8), K.soffit, [0, -1, 0], 'paint'); B.F = F; B.use('stone'); B.pat = -1; box(B, F, a + 0.75, b - 0.75, 441.3, 441.8, c + 0.75, d - 0.75, K.trim, 'fblr');
    for (const [run, w] of [[[[a, d], [b, d]], hv], [[[b, d], [b, c]], hu], [[[b, c], [a, c]], hv], [[[a, c], [a, d]], hu]]) { const Q = edge(F, run), m = w === hv ? hu : hv; dormer(ctx, Q, K, m, { w: 0.95, y0: 443.6, h: 1.25, d: 1.3 }); if (near) { B.F = Q; B.use('roof'); B.pat = 0; for (const t of [-1, 1]) B.otri(Q(m, 449.3, -3.4), Q(m + t * 0.35, 448.6, -3.4), Q(m, 449.1, -4.2), K.tileDark, Q.dir(t, 1, 0)); } }
    spin(ctx, F, u, v, [[0.32, 451.9], [0.36, 452.2], [0.16, 452.5], [0.2, 452.9], [0.05, 453.3], [0.04, 461.0]], K.zinc, 6);
    B.F = F; B.use('paint'); B.pat = 0; const n = near ? 6 : 1, wave = (i) => 0.16 * Math.sin((i / n) * 5), cloth = (x0, x1, y0, y1, e, col) => { for (let i = 0; i < n; i++) { const p = i / n, q = (i + 1) / n, X = (t) => u + 0.06 + 2.3 * t, g = [Math.max(p, x0), Math.min(q, x1)]; if (g[1] <= g[0]) continue; const w = (t) => { const f = t * n - i; return wave(i) + (wave(i + 1) - wave(i)) * f; }; B.oquad(F(X(g[0]), y0 - g[0] * 0.5, v + w(g[0]) + e), F(X(g[1]), y0 - g[1] * 0.5, v + w(g[1]) + e), F(X(g[1]), y1 - g[1] * 0.5, v + w(g[1]) + e), F(X(g[0]), y1 - g[0] * 0.5, v + w(g[0]) + e), col, F.dir(0, 0, e || 1)); } };
    cloth(0, 1, 458.5, 460.8, 0, K.red); if (near) for (const e of [-0.02, 0.02]) { cloth(0.25, 0.75, 459.42, 459.88, e, K.white); cloth(0.4, 0.6, 458.95, 460.35, e, K.white); } }
  for (const [u, c, t] of RF.chimneys) chimney(ctx, F, K, u, c, t);
}
