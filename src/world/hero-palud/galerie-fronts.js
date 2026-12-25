// The two fronts of the Galerie Saint-François (1907-09, G. Epitaux), w19: `galerieSud` on the Avenue Benjamin-Constant, `galerieNord` on the Rue de Bourg. Owner: hero-palud.
// The arcade itself, its arches, name plates and glass roof: src/world/galerie. Roofs, sides and colliders stay as surveyed; the real shops at street level, too (keepShops).
// Laser survey of 2025: width of both fronts, canopy, balcony, cornices, attics, ledge, outline of the curved gable. After photos (straight-on, scaled to those heights; good to
// about 0.3 m): everything between them. In the north the photo shows the middle 10 m only: the bays on either side, and what the attic behind the gable is made of, are invented.
// Frames: u along the front from its left end as seen from the street, y up, c outward; c = 0 is the face the arches of the arcade end in.
import { box, makeFrame, subFrame, moulding, bandAlong, planeFan, wallWithHoles, rectOutline, revolve, rgb, hash } from './geom.js';
import { rectRing } from './fronts.js';
import { at, R, U, ARCHES, NORTH_OUT, SOUTH_FACE, northFace, arc } from '../galerie/plan.js';

export const GS = { left: -9.5, width: 18.78, canopy: [1.4, 505.98, 506.86], balcony: [1.5, 502.35], cornice: [1.12, 517.05, 517.52], attic: 519.5, awnings: [[-7.7, -3.85], [3.95, 7.95]] };
export const GN = { left: 8.42, width: 17.7, ledge: [1.72, 509.5], cornice: [1.58, 517.15], attic: [[0.9, 517.1], [0.62, 519.4], [0.3, 519.72], [-0.6, 519.92]], gable: [0.15, [[-4.9, 517.15], [-4.35, 517.3], [-3.7, 517.85], [-3, 518.5], [-2.3, 519], [-1.6, 519.32], [-0.8, 519.5], [0, 519.55], [0.8, 519.5], [1.6, 519.32], [2.3, 519], [3, 518.5], [3.7, 517.85], [4.35, 517.3], [4.9, 517.15]]] };
export const gsFrame = () => makeFrame(at(SOUTH_FACE, GS.left), R, U.map((v) => -v));
export const gnFrame = () => { const a = at(northFace(GN.left), GN.left), b = at(northFace(GN.left - GN.width), GN.left - GN.width), l = Math.hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; return makeFrame(a, t, [-t[1], t[0]]); };
const S = (t) => t - GS.left, N = (t) => GN.left - t;
export const gsHide = () => [{ ring: rectRing(gsFrame(), [0.4, 17.78, -0.95, 0.5]), keepShops: true }];
export const gnHide = () => [{ ring: rectRing(gnFrame(), [0.22, 17.4, -0.95, 0.5]), keepShops: true }];

const C = { stone: rgb('#cdc7b8'), pale: rgb('#d6d1c3'), shade: rgb('#aea797'), relief: rgb('#bdb6a5'), bronze: rgb('#4b4d43'), green: rgb('#66715f'), post: rgb('#c9b48c'), bar: rgb('#b9b4a6'), wood: rgb('#6e4630'), iron: rgb('#2a2b2c'), slate: rgb('#514b45'), zinc: rgb('#8d8c86'), soffit: rgb('#b7b0a0'), dark: rgb('#17181a'), cloth: rgb('#1d1e20'), board: rgb('#dad8d0') };
const GLASS = [rgb('#26313a'), rgb('#36424b'), rgb('#1d262c'), rgb('#4a555c')], pane = (a, b) => GLASS[Math.floor(hash(Math.round(a * 7), Math.round(b * 5)) * 4)];

function kit(B, near) {
  const on = (m, pat = m === 'stone' ? -1 : 0) => { B.use(m); B.pat = pat; };
  const ash = (F, u0, u1, y0, y1, c0, c1, col = C.stone, faces = 'flr') => { B.F = F; on('stone'); box(B, F, u0, u1, y0, y1, c0, c1, col, faces); };
  const plain = (F, u0, u1, y0, y1, c0, c1, col = C.pale, faces = 'flrtd', m = 'stone') => { B.F = F; on(m); box(B, F, u0, u1, y0, y1, c0, c1, col, near ? faces : faces.replace(/[bd]/g, '')); };
  /** Glass in an outline with `cols` x `rows` bars */
  const glazed = (F, h, c, cols, rows, bar = C.bar) => {
    B.F = F; on('glass'); const X = h.map((p) => p[0]), Y = h.map((p) => p[1]), u0 = Math.min(...X), u1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y); planeFan(B, F, h, c, pane(u0, y0)); if (!near) return;
    // a bar ends at the outline
    const top = (u) => { let y = y0; h.forEach((p, i) => { const q = h[(i + 1) % h.length]; if (Math.abs(p[0] - q[0]) > 1e-6 && u >= Math.min(p[0], q[0]) - 1e-6 && u <= Math.max(p[0], q[0]) + 1e-6) y = Math.max(y, p[1] + ((q[1] - p[1]) * (u - p[0])) / (q[0] - p[0])); }); return y; };
    const half = (y) => { let a = u1, b = u0; h.forEach((p, i) => { const q = h[(i + 1) % h.length]; if (Math.abs(p[1] - q[1]) > 1e-6 && y >= Math.min(p[1], q[1]) && y <= Math.max(p[1], q[1])) { const u = p[0] + ((q[0] - p[0]) * (y - p[1])) / (q[1] - p[1]); a = Math.min(a, u); b = Math.max(b, u); } }); return [a, b]; };
    on('paint'); for (let i = 1; i < cols; i++) { const u = u0 + ((u1 - u0) * i) / cols, w = i * 2 === cols ? 0.035 : 0.022; box(B, F, u - w, u + w, y0, top(u), c, c + 0.04, bar, 'f'); }
    for (let i = 1; i < rows; i++) { const y = y0 + ((y1 - y0) * i) / rows, [a, b] = half(y); box(B, F, a, b, y - 0.022, y + 0.022, c, c + 0.035, bar, 'f'); }
  };
  /** Wall with openings [{ h: outline, d: depth, cols, rows, bar }]; d 0: only the hole */
  const wall = (F, u0, u1, y0, y1, c, ops, col = C.stone) => {
    B.F = F; on('stone');
    const holes = ops.filter((o) => near || !o.d); wallWithHoles(B, F, u0, u1, y0, y1, c, holes.map((o) => o.h), col, { depth: 0 });
    for (const o of ops) if (o.d) { if (near) { on('stone'); let s = 0; const h = o.h, n = h.length; h.forEach((p, i) => { const q = h[(i + 1) % n]; s += p[0] * q[1] - q[0] * p[1]; }); h.forEach((p, i) => { const q = h[(i + 1) % n], a = F(p[0], p[1], c), b = F(q[0], q[1], c), a2 = F(p[0], p[1], c - o.d), b2 = F(q[0], q[1], c - o.d); if (s > 0) B.quad(a, b, b2, a2, C.shade); else B.quad(a, a2, b2, b, C.shade); }); } if (!o.open) glazed(F, o.h, near ? c - o.d : c + 0.03, o.cols ?? 2, o.rows ?? 3, o.bar); }
  };
  /** A hanging garland between two points */
  const garland = (F, u0, u1, y, sag, c, w = 0.13) => { if (!near) return; B.F = F; on('stone'); const n = 6, P = Array.from({ length: n + 1 }, (_, i) => { const f = i / n; return [u0 + (u1 - u0) * f, y - sag * 4 * f * (1 - f)]; }); bandAlong(B, F, P, w, 0.09, C.relief, { c }); };
  const spin = (F, u, c, P, seg = 8, col = C.pale) => { if (!near) return; const [x, , z] = F(u, 0, c); B.F = F; on('stone'); revolve(B, x, z, P, seg, col); };
  const prof = (F, u0, u1, P, col, m = 'stone', c = 0) => { B.F = F; on(m); moulding(B, F, u0, u1, P, col, { c }); };
  return { on, ash, plain, glazed, wall, garland, spin, prof };
}
/** Hole for an arch of the arcade, down to y; as an outline round it from bottom left, anticlockwise. `m`: t to u */
const archHole = (A, y, m, near) => { const L = arc(A, near ? 14 : 6).map(([t, v]) => [m(t), v]).sort((a, b) => b[0] - a[0]); return [[L.at(-1)[0], y], [L[0][0], y], ...L]; };
const basket = (u0, u1, y0, ys, y1, p = 2.7, n = 12) => { const c = (u0 + u1) / 2, h = (u1 - u0) / 2; return [[u0, y0], [u1, y0], ...Array.from({ length: n + 1 }, (_, i) => { const a = (Math.PI * i) / n, x = Math.cos(a), s = Math.sin(a), q = 2 / p; return [c + h * Math.sign(x) * Math.abs(x) ** q, ys + (y1 - ys) * Math.abs(s) ** q]; })]; };
const oval = (u, y, w, h, p = 2.8, n = 14) => Array.from({ length: n }, (_, i) => { const a = (2 * Math.PI * i) / n, x = Math.cos(a), s = Math.sin(a), q = 2 / p; return [u + (w / 2) * Math.sign(x) * Math.abs(x) ** q, y + (h / 2) * Math.sign(s) * Math.abs(s) ** q]; });

// ---- Avenue Benjamin-Constant: shops and arch, first floor behind the long balcony, canopy, three floors of bays between pillars, cornice, attic
const ROWS = [[506.95, 508.75], [509.75, 511.85], [512.95, 515.15]], TOP = 516.4, BACK = -0.32;
export function buildGalerieSud(B, { lod }) {
  const near = lod === 'near', F = gsFrame(), W = GS.width, K = kit(B, near), { ash, plain, wall, glazed, garland, spin, prof } = K;
  const shops = [[-7.5, -4.2], [4.0, 7.9]].map(([a, b]) => [S(a), S(b)]), wins = [[-7.9, -4.55], [-2.65, 2.4], [4.25, 7.75]].map(([a, b]) => [S(a), S(b)]);
  wall(F, 0, W, 494.6, 505.85, 0, [{ h: archHole(ARCHES.south, 494.7, S, near), d: 0 }, ...shops.map(([a, b]) => ({ h: rectOutline(a, b, 494.7, 499.85), d: 0 })), ...wins.map(([a, b], i) => ({ h: basket(a, b, 501.5, 503.1, 504.4, 2.7, near ? 12 : 6), d: 0.35, cols: i === 1 ? 8 : 5, rows: 3, bar: C.iron }))]);
  for (const [a, b] of shops) { // over and behind the real shop window: dark glass in a frame of steel
    plain(F, a, b, 494.7, 498.95, -0.3, -0.16, C.dark, 'f', 'paint'); glazed(F, rectOutline(a, b, 498.95, 499.85), -0.1, 5, 1, C.iron); if (near) plain(F, a, b, 498.92, 499.02, -0.16, -0.03, C.iron, 'ftd', 'paint');
    if (near) for (const [p, q, o] of [[a, a, 1], [b, b, -1]]) { B.F = F; K.on('stone'); B.oquad(F(p, 494.7, 0), F(q, 494.7, -0.16), F(q, 499.85, -0.16), F(p, 499.85, 0), C.shade, F.dir(o, 0, 0)); }
    if (near) { K.on('stone'); B.oquad(F(a, 499.85, 0), F(b, 499.85, 0), F(b, 499.85, -0.16), F(a, 499.85, -0.16), C.shade, [0, -1, 0]); }
  }
  // their awnings: the right one as on the photo; on the edge of the left one hangs the sign of the pub (public/data/signs), so it has one, too
  for (const [a, b] of GS.awnings.map((A) => A.map(S))) {
    const y = 498.86, e = 1.31, v = 498, w = 497.52, q = (P, n) => B.oquad(...P.map((p) => F(...p)), C.cloth, F.dir(...n)); B.F = F; K.on('paint');
    q([[a, v, e], [b, v, e], [b, y, -0.05], [a, y, -0.05]], [0, 1, 0.5]); q([[a, w, e], [b, w, e], [b, v, e], [a, v, e]], [0, 0, 1]); if (!near) continue; q([[a, v, e - 0.02], [b, v, e - 0.02], [b, y - 0.03, -0.05], [a, y - 0.03, -0.05]], [0, -1, -0.5]); q([[a, w, e - 0.02], [b, w, e - 0.02], [b, v, e - 0.02], [a, v, e - 0.02]], [0, 0, -1]);
    for (const [u, d] of [[a, -1], [b, 1]]) for (const s of [d, -d]) B.otri(F(u, v, e), F(u, y, -0.05), F(u, v, -0.05), C.cloth, F.dir(s, 0, 0));
  }
  // the four pillars of the lower floors with the scrolls that carry the balcony
  const piers = [[-9.5, -8.2], [-4.05, -2.75], [2.75, 3.85], [8.1, 9.28]].map(([a, b]) => [S(a), S(b)]);
  for (const [a, b] of piers) {
    const m = (a + b) / 2, w = 0.27; if (near) { bandAlong(B, F, [[m - 0.34, 495.6], [m - 0.34, 498.2], [m + 0.34, 498.2], [m + 0.34, 495.6]], 0.05, 0.03, C.shade); }
    prof(F, m - w, m + w, near ? [[0.05, 498.4], [0.24, 498.55], [0.3, 499.1], [0.42, 499.7], [0.72, 500.3], [1.05, 500.65], [1.3, 501.15]] : [[0.05, 498.4], [0.42, 499.7], [1.3, 501.15]], C.pale);
    plain(F, m - 0.3, m + 0.3, 502.2, 504.9, 0, 0.2, C.pale, 'flr'); prof(F, m - 0.38, m + 0.38, [[0.2, 504.8], [0.34, 505.05], [0.4, 505.45], [0.62, 505.8]], C.pale);
    if (near) plain(F, m - 0.36, m + 0.36, 501.12, 502.32, 1.25, 1.54, C.pale, 'flrt');
  }
  // the balcony: a hollow curve under it, parapet with a row of small shields
  const [bc, by] = GS.balcony;
  for (const [a, b, lo] of [[piers[0][1] - 0.4, piers[1][0] + 0.35, 500.25], [piers[1][1] - 0.35, piers[2][0] + 0.35, 501], [piers[2][1] - 0.35, piers[3][0] + 0.4, 500.25]]) prof(F, a, b, near ? [[0.02, lo], [0.1, lo + 0.45 * (501 - lo)], [0.4, lo + 0.8 * (501.05 - lo)], [0.9, 501.06], [bc - 0.08, 501.12]] : [[0.02, lo], [bc - 0.08, 501.12]], C.shade);
  plain(F, 0.05, W - 0.1, 501.12, 501.3, 0, bc, C.pale, 'flrd'); plain(F, 0.05, W - 0.1, 501.3, by, bc - 0.16, bc, C.stone, 'fblrt');
  if (near) { plain(F, 0.02, W - 0.06, by - 0.1, by + 0.02, bc - 0.2, bc + 0.05, C.pale, 'fbtd'); for (let u = 0.5; u < W - 0.4; u += 0.62) if (Math.abs(u - S(0)) > 1.75) plain(F, u - 0.17, u + 0.17, 501.42, 502.0, bc, bc + 0.04, C.relief, 'flrt'); }
  // garlands and heads over the arched windows
  for (const [a, b] of wins) { const n = b - a > 4 ? 4 : 2, w = (b - a + 0.5) / n; for (let i = 0; i < n; i++) garland(F, a - 0.25 + i * w, a - 0.25 + (i + 1) * w, 505.45, 0.42, 0.01, 0.2); spin(F, (a + b) / 2, 0.05, [[0.02, 504.62], [0.2, 504.75], [0.27, 505.05], [0.2, 505.38], [0.02, 505.55]]); }
  // the canopy of slates
  const [cc, c0, c1] = GS.canopy, slate = (P, col, n) => { B.F = F; K.on('paint'); B.oquad(F(-0.02, P[0][1], P[0][0]), F(W, P[0][1], P[0][0]), F(W, P[1][1], P[1][0]), F(-0.02, P[1][1], P[1][0]), col, F.dir(0, ...n)); };
  slate([[cc, c0], [0.35, 506.3]], C.slate, [1, 0.3]); slate([[0.35, 506.3], [BACK - 0.05, c1]], C.slate, [1, 0.5]); slate([[cc, c0 - 0.13], [cc, c0]], C.slate, [0, 1]); slate([[0, 505.85], [cc, c0 - 0.13]], C.soffit, [-1, 0]);
  for (const [u, d] of [[-0.02, -1], [W, 1]]) { B.oquad(F(u, 505.85, 0), F(u, c0 - 0.13, cc), F(u, c0, cc), F(u, 506.3, 0.35), C.slate, F.dir(d, 0, 0)); B.oquad(F(u, 505.85, 0), F(u, 506.3, 0.35), F(u, c1, BACK), F(u, 505.85, BACK), C.slate, F.dir(d, 0, 0)); }
  if (near) for (let u = 0.3; u < W; u += 0.6) { B.oquad(F(u, c0 + 0.02, cc), F(u + 0.05, c0 + 0.02, cc), F(u + 0.05, 506.32, 0.35), F(u, 506.32, 0.35), C.iron, [0, 1, 0]); }

  // three floors: pillars, between them flat windows and a bay of three sides
  const strip = (Q, w, cols, edge = 0.09) => { // one side of a bay, from the canopy to the cornice
    B.F = Q; let y = 506.3; for (const [a, b] of [...ROWS, [TOP, TOP]]) { plain(Q, 0, w, y, a, 0, 0, a === TOP ? C.green : C.bronze, 'f', 'paint'); if (near && w > 0.7 && a !== ROWS[0][0]) { plain(Q, w / 2 - 0.2, w / 2 + 0.2, (y + a) / 2 - 0.26, (y + a) / 2 + 0.26, 0, 0.05, a === TOP ? C.green : C.bronze, 'flrt', 'paint'); } if (a !== TOP) { glazed(Q, rectOutline(0, w, a, b), 0.005, cols, 3); if (near) { for (const u of [0, w - edge]) plain(Q, u, u + edge, a, b, 0, 0.05, C.post, 'flr', 'paint'); plain(Q, 0, w, a - 0.09, a, 0, 0.08, C.shade, 'ftd', 'paint'); plain(Q, 0, w, a + 0.3, a + 0.33, 0.1, 0.12, C.iron, 'f', 'paint'); } } y = b; }
  };
  const flat = (u0, u1, cols) => strip(subFrame(F, u0, BACK, 1, 0), u1 - u0, cols);
  const bow = (u, h, g, d = 0.62) => { if (!near) return; for (const [a, b] of [[[u - h, BACK], [u - g, BACK + d]], [[u - g, BACK + d], [u + g, BACK + d]], [[u + g, BACK + d], [u + h, BACK]]]) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); strip(subFrame(F, a[0], a[1], b[0] - a[0], b[1] - a[1]), l, l > 0.95 ? 3 : 2); } };
  const P = [[-9.5, -7.75], [-4.55, -2.75], [2.3, 3.95], [7.2, 9.28]].map(([a, b]) => [S(a), S(b)]);
  for (const [i, u, h, g] of [[0, S(-6.12), 1.22, 0.62], [1, S(-0.2), 1.3, 0.55], [2, S(5.58), 1.22, 0.62]]) { const a = P[i][1], b = P[i + 1][0]; if (near) { flat(a, u - h, i === 1 ? 2 : 1); flat(u + h, b, i === 1 ? 2 : 1); } else flat(a, b, 1); bow(u, h, g); }
  P.forEach(([a, b], i) => {
    ash(F, a, b, 506.3, TOP, BACK, 0.12, C.pale); if (!near) return; const m = (a + b) / 2, r = (b - a) / 2;
    for (const e of [-1, 1]) plain(F, m + e * r * 0.62 - 0.05, m + e * r * 0.62 + 0.05, 507.2, 513.6, 0.12, 0.17, C.relief, 'flr');
    for (let k = 0; k < 5; k++) plain(F, a - 0.03, b + 0.03, 513.75 + k * 0.3, 513.95 + k * 0.3, 0.12, 0.19, C.relief, 'flrtd'); prof(F, a - 0.08, b + 0.08, [[0.12, 515.2], [0.3, 515.4], [0.34, 515.9], [0.5, TOP]], C.pale); garland(F, a + 0.1, b - 0.1, 515.85, 0.35, 0.34, 0.16);
    if (i === 1 || i === 2) { plain(F, m - 0.4, m + 0.4, 506.5, 507.85, 0.12, 0.62, C.stone, 'flrt'); spin(F, m, 0.4, [[0.31, 507.85], [0.29, 508.3], [0.2, 508.95], [0.27, 509.3], [0.24, 509.5], [0.08, 509.6], [0.13, 509.72], [0.14, 509.86], [0.06, 509.98], [0.01, 510]], 9, C.relief); }
  });
  // cornice and attic
  const [kc, k0, k1] = GS.cornice; B.F = F; K.on('stone');
  const across = (p, q, col, n, m = 'stone') => { B.F = F; K.on(m); B.oquad(F(-0.12, p[1], p[0]), F(W + 0.08, p[1], p[0]), F(W + 0.08, q[1], q[0]), F(-0.12, q[1], q[0]), col, F.dir(0, ...n)); };
  across([BACK, TOP], [kc - 0.12, k0 - 0.3], C.soffit, [-1, 0.2]); across([kc - 0.12, k0 - 0.3], [kc, k0], C.pale, [0, 1]); across([kc, k0], [-0.3, k1], C.zinc, [1, 0.2], 'paint');
  for (const [u, d] of [[-0.12, -1], [W + 0.08, 1]]) { K.on('stone'); B.oquad(F(u, TOP, BACK), F(u, k0 - 0.3, kc - 0.12), F(u, k0, kc), F(u, k1, -0.3), C.pale, F.dir(d, 0, 0)); }
  plain(F, 0.02, W - 0.05, k1 - 0.1, GS.attic - 0.15, -0.6, -0.28, C.pale, 'f');
  if (near) for (const [a, b] of [[-9.5, -8.7], [-4.3, -3.4], [2.7, 3.5], [8.2, 9.25]]) plain(F, S(a), S(b), k1 - 0.1, GS.attic - 0.12, -0.28, -0.12, C.pale, 'flr');
  glazed(F, rectOutline(S(-3.2), S(0.6), 518, 518.65), -0.26, 12, 2); plain(F, -0.05, W, GS.attic - 0.15, GS.attic, -0.7, 0.06, C.zinc, 'flrtd', 'paint');
}

// ---- Rue de Bourg: arch between two shops, three small windows with round corners, ledge, two floors, cornice and curved gable
export function buildGalerieNord(B, { lod }) {
  const near = lod === 'near', F = gnFrame(), W = GN.width, K = kit(B, near), { ash, plain, wall, glazed, garland, spin, prof } = K, M = [-1.95, 0, 1.95].map(N);
  const side = [[8.05, 4.62], [-4.58, -7.95]].map(([a, b]) => [N(a), N(b)]), heads = [505.95, 505.2], O = [NORTH_OUT[0], 0, ...NORTH_OUT.slice(1)];
  wall(F, 0, W, 500.9, 509, 0, [{ h: archHole(O, 501, N, near), d: 0 }, ...side.map(([a, b], i) => ({ h: rectOutline(a, b, 501, heads[i]), d: 0 })), ...side.map(([a, b]) => ({ h: rectOutline(a, b, 506.3, 508.6), d: 0.25, cols: 4, rows: 2, bar: C.iron })), ...M.map((u) => ({ h: oval(u, 507.6, 0.92, 1.05, 2.8, near ? 14 : 8), d: 0.3, cols: 3, rows: 3, bar: C.wood }))]);
  for (const [i, [a, b]] of side.entries()) { // (behind and over the real shop windows)
    const y = i ? 504.32 : 505.15; plain(F, a, b, 501, y, -0.3, -0.18, C.dark, 'f', 'paint'); plain(F, a, b, y, heads[i], -0.3, -0.155, C.board, 'f', 'paint'); if (i) plain(F, a - 0.05, b + 0.05, 505.2, 506.05, 0, 0.1, C.dark, 'flrtd', 'paint');
    if (near) for (const [u, o] of [[a, 1], [b, -1]]) { K.on('stone'); B.oquad(F(u, 501, 0), F(u, 501, -0.18), F(u, heads[i], -0.18), F(u, heads[i], 0), C.shade, F.dir(o, 0, 0)); }
    if (near) B.oquad(F(a, heads[i], 0), F(b, heads[i], 0), F(b, heads[i], -0.18), F(a, heads[i], -0.18), C.shade, [0, -1, 0]);
  }
  if (near) {
    B.F = F; K.on('stone'); const L = arc(O).map(([t, y]) => [N(t), y]); bandAlong(B, F, L[0][0] > L.at(-1)[0] ? L.reverse() : L, 0.32, 0.05, C.pale);
    for (const u of M) { bandAlong(B, F, oval(u, 507.6, 0.98, 1.12).reverse(), 0.24, 0.12, C.pale, { closed: true }); prof(F, u - 0.17, u + 0.17, [[0.1, 508.15], [0.2, 508.3], [0.34, 508.95]], C.pale); garland(F, u - 0.75, u - 0.2, 508.75, 0.2, 0.02, 0.12); garland(F, u + 0.2, u + 0.75, 508.75, 0.2, 0.02, 0.12); }
  }
  for (const t of [4.1, -4.1]) { // consoles under the ledge: a fluted tongue, a scroll with a disc
    const u = N(t), w = 0.5; prof(F, u - w, u + w, near ? [[0.02, 505.95], [0.16, 506], [0.2, 507.25], [0.5, 507.5], [0.8, 507.8], [0.85, 508.7], [1.1, 508.95]] : [[0.05, 505.95], [0.2, 507.25], [0.85, 507.8], [1.1, 508.95]], C.pale); if (!near) continue;
    for (const e of [-0.33, -0.11, 0.11, 0.33]) plain(F, u + e - 0.05, u + e + 0.05, 506.08, 507.2, 0.18, 0.23, C.relief, 'flr'); K.on('stone'); planeFan(B, F, oval(u, 508.25, 0.6, 0.6, 2, 12), 0.88, C.relief);
  }
  const [lc, ly] = GN.ledge; plain(F, 0, W, ly - 0.42, ly, 0, lc, C.bronze, 'flrt', 'paint'); plain(F, 0, W, ly - 0.44, ly - 0.42, 0, lc, C.soffit, 'd'); prof(F, 0, W, [[0.02, 508.75], [0.3, 508.98], [0.5, ly - 0.42]], C.pale);
  // two floors: three windows between flat strips, one on either side of the pillars
  const op = (u, w, y0, y1, arch) => ({ h: arch ? basket(u - w / 2, u + w / 2, y0, y1 - 0.2, y1, 2.2, near ? 6 : 2) : rectOutline(u - w / 2, u + w / 2, y0, y1), d: 0.28, cols: 4, rows: 3, bar: C.wood });
  const far = [N(6.45), N(-6.4)]; wall(F, 0, W, ly - 0.02, 516.5, 0, [...M.map((u) => op(u, 1.24, 509.8, 511.5)), ...M.map((u) => op(u, 1.24, 512.75, 514.6, true)), ...far.map((u) => op(u, 1.9, 509.8, 511.5)), ...far.map((u) => op(u, 1.9, 512.75, 514.6, true))], C.pale);
  if (near) {
    for (const [u, w] of [...M.map((v) => [v, 1.24]), ...far.map((v) => [v, 1.9])]) for (const [y0, y1] of [[509.8, 511.5], [512.75, 514.6]]) {
      const h = w / 2; for (const e of [-1, 1]) plain(F, u + e * (h + 0.17) - 0.09, u + e * (h + 0.17) + 0.09, y0 - 0.1, y1 + 0.18, 0, 0.09, C.stone, 'flr'); prof(F, u - h - 0.3, u + h + 0.3, [[0.02, y1 + 0.16], [0.12, y1 + 0.22], [0.18, y1 + 0.34]], C.pale); plain(F, u - h - 0.26, u + h + 0.26, y0 - 0.14, y0, 0, 0.2, C.pale); plain(F, u - h, u + h, y0 + 0.26, y0 + 0.29, 0.04, 0.07, C.iron, 'ftd', 'paint');
      if (y0 > 512) { garland(F, u - h * 0.8, u + h * 0.8, 512.42, 0.24, 0.02, 0.15); prof(F, u - 0.13, u + 0.13, [[0.08, y1 - 0.1], [0.2, y1 + 0.1], [0.26, y1 + 0.42]], C.relief); }
    }
    for (const t of [3.85, -3.85]) { const u = N(t); // groups of children on the ledge
      plain(F, u - 0.6, u + 0.6, ly, ly + 0.25, 0.05, 0.75, C.stone, 'flrt'); for (const [e, c, h, r] of [[-0.28, 0.35, 1.35, 0.25], [0.26, 0.42, 1.6, 0.26], [0.02, 0.2, 1.95, 0.22]]) { const y = ly + 0.2 + h - 0.75; spin(F, u + e, c, [[r * 0.9, ly + 0.2], [r * 1.25, y - 0.25], [r * 0.85, y + 0.05], [r, y + 0.3], [r * 0.4, y + 0.42]], 7, C.relief); spin(F, u + e * 1.15, c + 0.04, [[0.02, y + 0.38], [0.14, y + 0.46], [0.16, y + 0.58], [0.1, y + 0.7], [0.01, y + 0.74]], 7, C.relief); } }
  }
  for (const t of [3.85, -3.85]) { const u = N(t); ash(F, u - 0.5, u + 0.5, 513.4, 516.5, 0, 0.26, C.pale, 'flrd'); if (!near) continue;
    for (const e of [-0.3, 0, 0.3]) plain(F, u + e - 0.09, u + e + 0.09, 513.75, 515.1, 0.26, 0.31, C.relief, 'flrtd'); prof(F, u - 0.6, u + 0.6, [[0.26, 515.2], [0.42, 515.4], [0.42, 515.6], [0.6, 516.3]], C.pale); spin(F, u, 0.2, [[0.02, 512.75], [0.2, 512.92], [0.3, 513.2], [0.2, 513.42], [0.02, 513.45]], 8, C.relief); }
  // cornice on blocks
  const [kc, ky] = GN.cornice; prof(F, 0, W, near ? [[0.02, 516.05], [0.16, 516.15], [0.22, 516.4], [0.3, 516.72], [kc - 0.2, 516.76], [kc - 0.14, 516.95], [kc, 517.02], [kc, ky]] : [[0.02, 516.05], [0.3, 516.72], [kc, 516.8], [kc, ky]], C.pale);
  if (near) for (let i = 0, n = 26; i < n; i++) { const u = 0.35 + ((W - 0.7) * i) / (n - 1); plain(F, u - 0.13, u + 0.13, 516.34, 516.75, 0.2, kc - 0.35, C.stone, 'flrd'); }
  // the attic on it: a steep face of slate, over it an almost flat roof of metal
  const at_ = GN.attic; B.F = F; K.on('paint'); for (let i = 0; i + 1 < at_.length; i++) { const [p, q] = [at_[i], at_[i + 1]]; B.oquad(F(0, p[1], p[0]), F(W, p[1], p[0]), F(W, q[1], q[0]), F(0, q[1], q[0]), i ? C.zinc : C.slate, F.dir(0, 1, 1)); for (const [u, d] of [[0, -1], [W, 1]]) B.oquad(F(u, p[1], p[0]), F(u, q[1], q[0]), F(u, q[1], -0.6), F(u, p[1], -0.6), C.slate, F.dir(d, 0, 0)); }
  // the gable: field, a curved cornice on blocks, lead on its edge
  const [g0, G0] = GN.gable, GF = 0.93, G = (near ? G0 : G0.filter((_, i) => i % 2 === 0)).map(([t, y]) => [N(g0) + t, y]), low = (p, d) => { const k = N(g0); return [k + (p[0] - k) * (1 - d * 0.17), Math.max(ky - 0.02, p[1] - d)]; };
  B.F = F; K.on('stone'); for (let i = 0; i + 1 < G.length; i++) {
    const [p, q] = [G[i], G[i + 1]], [a, b] = [low(p, 0.32), low(q, 0.32)], n = [p[1] - q[1], q[0] - p[0]], f = (v, c) => F(v[0], v[1], c), up = F.dir(n[0], n[1], 0), down = F.dir(-n[0], -n[1], 0);
    K.on('stone'); B.oquad(F(a[0], ky - 0.02, GF), F(b[0], ky - 0.02, GF), f(b, GF), f(a, GF), C.pale, F.dir(0, 0, 1)); B.oquad(f(a, kc - 0.1), f(b, kc - 0.1), f(q, kc), f(p, kc), C.pale, F.dir(0, 0, 1)); B.oquad(f(a, GF), f(b, GF), f(b, kc - 0.1), f(a, kc - 0.1), C.soffit, down);
    K.on('paint'); B.oquad(f(p, kc + 0.02), f(q, kc + 0.02), f(q, 0.3), f(p, 0.3), C.zinc, up); if (!near) continue;
    const s = low(p, 0.95), e = low(q, 0.95), s2 = low(p, 0.8), e2 = low(q, 0.8); if (Math.min(s[1], e[1]) > ky + 0.1) { K.on('stone'); B.oquad(f(s, GF + 0.08), f(e, GF + 0.08), f(e2, GF + 0.08), f(s2, GF + 0.08), C.relief, F.dir(0, 0, 1)); B.oquad(f(s, GF), f(e, GF), f(e, GF + 0.08), f(s, GF + 0.08), C.shade, down); }
    for (const t of [0.28, 0.78]) { const h = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], y = h[1] - 0.36; if (y < ky + 0.02) continue; plain(F, h[0] - 0.12, h[0] + 0.12, y, h[1] + 0.05, GF, kc - 0.16, C.stone, 'flrd'); }
  }
}
