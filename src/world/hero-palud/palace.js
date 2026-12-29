// Lausanne Palace (1915, w19): the grand hotel in the Rue du Grand-Chêne, its front to the street. Owner: hero-palud. The surveyed volume and roofs stay (merged block 1044);
// new are the wall with its bays, cornices, balconies and red awnings, the central pavilion with its round gable, the dormers, the porch on six columns, the lower west part.
// Compared once more with nine photos of the front (report 82): clean warm ashlar over a grey banded base, scrolled iron rails without flower boxes (2017, 2019), round awnings
// over the arched windows, curtains, brackets under cornices and gable, carving, Ionic columns of granite, four flags. The planting on the porch is in the laser of 2025.
// Outline, floors (balcony slabs), bays, gable, dormers, porch: 2025 laser survey. Windows, awnings, flower boxes, lettering, door: free photos of the porch and the street.
// The real shops and their signs stay in the ground floor (keepShops). The side to the lake is not on any free photo close enough: it keeps its surveyed look.
// Frame: u along the street front to the west, y up, c outward to the street (north).
import { box, bandAlong, hash, inscription, makeFrame, mix, revolve, rgb, subFrame } from './geom.js';
import { wall, band, railing } from './kit.js';
import { front, rectRing, spin } from './fronts.js';
import { FLAG_MODE } from '../flags/geometry.js';

const L = Math.hypot(90.2, 4.0), T = [-90.2 / L, -4.0 / L];
export const PL = {
  frame: { o: [-189.3, -601.5], t: T, n: [-T[1], T[0]] },
  base: 494.4, floors: [502.45, 505.15, 508.6, 511.8], cornice: 514.6, attic: 518.0, eave: 520.9, ends: [-0.07, 38.3, 52.0, 57.4, 90.32], // (the end walls of the survey stand 5 and 9 cm further out than the front was drawn)
 
  bays: [[0.4, 5.0], [9.9, 14.5], [18.9, 23.5], [27.9, 32.5]], bayC: 0.95, wallC: 0.3,
  pavilion: { u: [38.3, 52.0], c: 0.6, spring: 518.7, crown: 524.45, mid: 45.15, r: 6.05 }, west: { bay: [69.8, 79.4], c: 0.75, cornice: 514.35, top: 519.5, set: -0.45 },
  porch: { u: [38.4, 51.8], c: 5.3, floor: 496.75, y0: 501.75, y1: 503.3, cols: [39.2, 40.45, 43.6, 46.7, 49.75, 51.0], cc: 4.55, r: 0.34 },
};
export const plFrame = () => makeFrame(PL.frame.o, PL.frame.t, PL.frame.n);
export const plHide = () => { const F = plFrame(), r = (q, keepShops) => ({ ring: rectRing(F, q), keepShops }); return [r([0.25, 18.4, -0.4, 0.7], true), r([18.4, 23.6, -0.9, 0.7]), r([23.6, 38.3, -0.4, 0.7], true), r([38.3, 50.4, -0.9, 1.7]), r([50.4, 57.45, -0.4, 0.7], true), r([57.45, 90.6, -1.7, 0.7], true)]; };

const K = { stone: rgb('#c3b192'), trim: rgb('#c4b8a0'), carve: rgb('#aea088'), grey: rgb('#a8a294'), greyT: rgb('#b5afa1'), granite: rgb('#a5a39c'), coffer: rgb('#c2a262'), slate: rgb('#474140'), bar: rgb('#d9d6cc'), curtain: rgb('#8d8c85'), red: rgb('#a3222c'), green: rgb('#46592f'), bloom: rgb('#8f3a35'), wood: rgb('#54372a'), gold: rgb('#c49a3f'), iron: rgb('#232527'), carpet: rgb('#9c2026'), white: rgb('#eceae4') };
const S = { pat: 14, col: K.stone, trim: K.trim, bar: K.bar, reveal: K.trim }, G = { pat: 15, col: K.grey, trim: K.greyT, bar: rgb('#2f3a35'), reveal: K.greyT };
const HEAD = [2.15, 2.25, 2.45, 2.2], win = (at, k, w = 1.3, more = {}) => ({ at, w, y0: PL.floors[k] + 0.04, y1: PL.floors[k] + HEAD[k], cols: 2, rows: 1, tall: true, depth: 0.32, barW: 0.04, trimW: 0.13, sill: false, ...(k === 2 && { arch: true, rise: 0.42, seg: 3, trimSeg: 3 }), blind: K.red, ...more });

/** Arched head: outline of a wall [u0, u1] from y0, springing at ys, crown at y1. */
const arched = (u0, u1, y0, ys, y1, n = 12) => [[u0, y0], [u1, y0], ...Array.from({ length: n + 1 }, (_, i) => { const a = (Math.PI * i) / n; return [(u0 + u1) / 2 + ((u1 - u0) / 2) * Math.cos(a), ys + (y1 - ys) * Math.sin(a)]; })];
/** Body standing out of the roof with a round head: front at c1 with openings, sides and top back to c0. */
function pod(ctx, F, u0, u1, y0, ys, y1, c0, c1, ops, o = {}) {
  const { B, near } = ctx, P = arched(u0, u1, y0, ys, y1, near ? o.n ?? 7 : 4); wall(ctx, F, u0, u1, y0, y1, { ...S, c: c1 }, ops, P);
  B.F = F; B.use('paint'); const m = [(u0 + u1) / 2, ys]; for (let i = 1; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; if (i === P.length - 1 && a[0] === b[0] && a[1] === b[1]) continue; B.oquad(F(a[0], a[1], c1), F(b[0], b[1], c1), F(b[0], b[1], c0), F(a[0], a[1], c0), K.slate, F.dir((a[0] + b[0]) / 2 - m[0], Math.max(0, (a[1] + b[1]) / 2 - m[1]) + 0.01, 0)); }
  B.use('stone'); B.pat = -1; bandAlong(B, F, P.slice(2), o.w ?? 0.22, o.d ?? 0.18, K.trim, { c: c1 });
}
const quadF = (B, F, p, col, n) => B.oquad(...p.map((q) => F(...q)), col, F.dir(...n));
/** Iron rail with scrolls between its bars, from (u0, c0) out to depth c1 and along to u1. */
function ironwork({ B, near }, F, u0, u1, y, c0, c1) {
  const h = 0.95, k = K.iron, L = u1 - u0; B.F = F; B.use('paint'); B.pat = -1; const f = (a, b, p, q) => quadF(B, F, [[a, p, c1], [b, p, c1], [b, q, c1], [a, q, c1]], k, [0, 0, 1]);
  f(u0, u1, y + h - 0.06, y + h); f(u0, u1, y + 0.1, y + 0.14); if (!near) { f(u0, u1, y + 0.4, y + 0.6); return; }
  quadF(B, F, [[u0, y + h, c1], [u1, y + h, c1], [u1, y + h, c1 - 0.06], [u0, y + h, c1 - 0.06]], k, [0, 1, 0]); f(u0, u1, y + h - 0.2, y + h - 0.175);
  const n = Math.max(2, Math.round(L / 0.6)), w = L / n; for (let i = 0; i <= n; i++) { const u = u0 + i * w, e = i % n ? 0.013 : 0.025; f(u - e, u + e, y, y + h); }
  for (let i = 0; i < n; i++) { const m = u0 + (i + 0.5) * w, s = i % 2 ? 1 : -1; let p = null; for (let j = 0; j <= 7; j++) { const a = -Math.PI / 2 + j * 0.95, r = 0.225 - j * 0.022, q = (R) => [m + s * R * 0.95 * Math.cos(a), y + 0.45 + R * 1.25 * Math.sin(a), c1], v = [q(r), q(r - 0.03)]; if (p) quadF(B, F, [p[0], v[0], v[1], p[1]], k, [0, 0, 1]); p = v; } }
  for (const [u, s] of [[u0, -1], [u1, 1]]) for (const [p, q, a, b] of [[y + h - 0.06, y + h, c0, c1], [y + 0.1, y + 0.14, c0, c1], ...[0.25, 0.5, 0.75].map((t) => [y, y + h, c0 + (c1 - c0) * t - 0.012, c0 + (c1 - c0) * t + 0.012])]) quadF(B, F, [[u, p, a], [u, p, b], [u, q, b], [u, q, a]], k, [s, 0, 0]);
}
/** Scrolled stone bracket under a balcony, its top at y. */
function bracket({ B }, F, u, y, c, w = 0.13, k = 1) {
  const P = [[0.66, 0], [0.66, -0.16], [0.46, -0.3], [0.36, -0.52], [0.12, -0.66], [0, -0.68]].map(([d, h]) => [c + d * k, y + h * k]); B.F = F; B.use('stone'); B.pat = -1;
  for (let i = 0; i + 1 < P.length; i++) { const [a, b] = [P[i], P[i + 1]]; quadF(B, F, [[u - w, a[1], a[0]], [u + w, a[1], a[0]], [u + w, b[1], b[0]], [u - w, b[1], b[0]]], i % 2 ? K.carve : K.trim, [0, -(a[0] - b[0]) - 0.01, a[1] - b[1]]); if (i) for (const s of [-1, 1]) B.otri(F(u + s * w, y, c), F(u + s * w, a[1], a[0]), F(u + s * w, b[1], b[0]), K.trim, F.dir(s, 0, 0)); }
  for (const s of [-1, 1]) B.otri(F(u + s * w, y, c), F(u + s * w, P[0][1], P[0][0]), F(u + s * w, P[1][1], P[1][0]), K.trim, F.dir(s, 0, 0));
}
/** Row of small brackets under a cornice whose underside is at y. */
function modillions({ B, near }, F, a, b, y, c, d, h = 0.17, step = 0.62) { if (!near) return; B.F = F; B.use('stone'); B.pat = -1; const n = Math.max(1, Math.round((b - a) / step)), w = (b - a) / n; for (let i = 0; i < n; i++) box(B, F, a + (i + 0.5) * w - 0.09, a + (i + 0.5) * w + 0.09, y - h, y, c, c + d, K.trim, 'flrd'); }
/** Carved field: leaves and scrolls as small raised tips inside inside(u, y). */
function carving({ B, near }, F, [u0, u1, y0, y1], c, inside, s = 0.2, col = K.carve) {
  if (!near) return; B.F = F; B.use('stone'); B.pat = -1; const nu = Math.max(1, Math.round((u1 - u0) / s)), ny = Math.max(1, Math.round((y1 - y0) / s));
  for (let i = 0; i < nu; i++) for (let j = 0; j < ny; j++) {
    const k = hash(i, j, 5), u = u0 + ((i + 0.5 + (j % 2 ? 0.25 : -0.25)) * (u1 - u0)) / nu, y = y0 + ((j + 0.5) * (y1 - y0)) / ny; if (!inside(u, y)) continue;
    const a = k * 6.3, r = s * (0.55 + 0.35 * hash(j, i, 9)), P = [0, 1, 2, 3].map((q) => { const e = a + (q * Math.PI) / 2, m = q % 2 ? 0.5 : 1; return [u + Math.cos(e) * r * m, y + Math.sin(e) * r * m, c + 0.005]; }), t = [u + Math.cos(a) * r * 0.25, y + Math.sin(a) * r * 0.25, c + s * 0.42];
    for (let q = 0; q < 4; q++) { const v = P[q], x = P[(q + 1) % 4]; B.otri(F(...v), F(...x), F(...t), mix(col, K.trim, k), F.dir((v[0] + x[0]) / 2 - u, (v[1] + x[1]) / 2 - y, 0.12)); }
  }
}
/** Flower boxes along a rail: short pieces of leaves and red blossoms of uneven height. */
function boxes({ B, near }, F, u0, u1, y, c, step = 1.4) {
  const n = near ? Math.max(1, Math.round((u1 - u0) / step)) : 1, w = (u1 - u0) / n; B.F = F; B.use('paint'); B.pat = -1;
  for (let i = 0; i < n; i++) { const a = u0 + i * w, k = hash(Math.round(a * 7), Math.round(y * 5)), h = 0.12 + 0.14 * k; box(B, F, a + 0.02, a + w - 0.02, y, y + h, c, c + 0.2 + 0.08 * k, near && k > 0.62 ? mix(K.green, K.bloom, 0.75) : mix(K.green, [0, 0, 0], 0.25 * (1 - k)), 'ft'); }
}

function porch(ctx) {
  const { B, near } = ctx, F = plFrame(), P = PL.porch, [u0, u1] = P.u, m = (u0 + u1) / 2; B.F = F;
  for (const u of P.cols) { // granite shafts on a moulded foot, Ionic capitals
    const [x, , z] = F(u, 0, P.cc), top = P.y0 - 0.4, r = P.r; B.use('stone'); revolve(B, x, z, near ? [[r, P.floor + 0.2], [r * 0.98, P.floor + 1.6], [r * 0.84, top]] : [[r + 0.08, P.floor - 0.4], [r * 0.85, top]], near ? 14 : 5, K.granite, { cap: false }); B.pat = -1;
    if (near) { revolve(B, x, z, [[r + 0.13, P.floor - 0.4], [r + 0.13, P.floor + 0.06], [r + 0.04, P.floor + 0.11], [r + 0.08, P.floor + 0.17], [r, P.floor + 0.22]], 12, K.greyT, { cap: false }); revolve(B, x, z, [[r * 0.84, top - 0.06], [r * 0.95, top - 0.02], [r * 0.95, top + 0.16]], 10, K.greyT, { cap: false }); }
    box(B, F, u - r - 0.1, u + r + 0.1, P.y0 - 0.12, P.y0, P.cc - r - 0.08, P.cc + r + 0.08, K.greyT, 'fblrd'); if (!near) continue;
    for (const s of [-1, 1]) { const vu = u + s * (r + 0.02), vy = P.y0 - 0.25, R = 0.155, N = 9, q = (i, c, k = 1) => F(vu + R * k * Math.cos((i / N) * 6.2832), vy + R * k * Math.sin((i / N) * 6.2832), c), c1 = P.cc + r + 0.06, c0 = P.cc - r - 0.06; for (let i = 0; i < N; i++) { B.oquad(q(i, c1), q(i + 1, c1), q(i + 1, c0), q(i, c0), K.greyT, F.dir(Math.cos(((i + 0.5) / N) * 6.2832), Math.sin(((i + 0.5) / N) * 6.2832), 0)); B.otri(F(vu, vy, c1 + 0.03), q(i, c1), q(i + 1, c1), i % 2 ? K.grey : K.greyT, F.dir(0, 0, 1)); } }
    box(B, F, u - r, u + r, P.y0 - 0.3, P.y0 - 0.12, P.cc - r - 0.03, P.cc + r + 0.03, K.greyT, 'f');
  }
  // entablature: architrave in two steps, frieze with carved ends and the name on a plain slab, cornice on brackets
  B.use('stone'); B.pat = -1; const c0 = PL.pavilion.c, c1 = P.c - 0.3, y2 = P.y0 + 0.3, y3 = P.y1 - 0.34; box(B, F, u0, u1, P.y0, y2, c0, c1, K.greyT, 'flr'); box(B, F, u0 - 0.05, u1 + 0.05, y2 - 0.07, y2, c0, c1 + 0.05, K.greyT, 'flrtd'); box(B, F, u0 + 0.03, u1 - 0.03, y2, y3, c0, c1 - 0.03, K.grey, 'flr');
  box(B, F, u0 - 0.12, u1 + 0.12, y3, y3 + 0.12, c0, c1 + 0.12, K.greyT, 'flrd'); box(B, F, u0 - 0.3, u1 + 0.3, y3 + 0.12, P.y1, c0, P.c + 0.1, K.greyT, 'flrtd'); modillions(ctx, F, u0 - 0.1, u1 + 0.1, y3 + 0.12, c1 + 0.12, 0.2, 0.1, 0.4);
  box(B, F, m - 4.15, m + 4.15, y2 + 0.05, y3 - 0.05, c1 - 0.03, c1 + 0.03, K.granite, 'flrtd'); for (const s of [-1, 1]) { const a = m + s * 5.35; carving(ctx, F, [a - 0.9, a + 0.9, y2 + 0.1, y3 - 0.1], c1 - 0.03, () => true, 0.2, K.grey); }
  B.use('paint'); inscription(B, F, 'LAVSANNE-PALACE', m, y2 + 0.18, 0.54, c1 + 0.04, K.gold);
  quadF(B, F, [[u0, P.y0, c0], [u1, P.y0, c0], [u1, P.y0, c1], [u0, P.y0, c1]], K.coffer, [0, -1, 0]); if (near) { for (const c of [1.0, 2.3, 3.6, 4.7]) box(B, F, u0 + 0.1, u1 - 0.1, P.y0 - 0.12, P.y0, c, c + 0.18, K.trim, 'fbd'); for (let i = 0; i <= 6; i++) { const u = u0 + 0.3 + ((u1 - u0 - 0.6) * i) / 6; box(B, F, u - 0.09, u + 0.09, P.y0 - 0.12, P.y0, 0.7, c1, K.trim, 'lrd'); } }
  B.use('paint'); box(B, F, u0, u1, P.y1, P.y1 + 0.55, P.c - 0.95, P.c - 0.35, mix(K.green, [0, 0, 0], 0.35), 'ft'); boxes(ctx, F, u0, u1, P.y1 + 0.55, P.c - 0.9, 0.45); boxes(ctx, F, u0, u1, P.y1 + 0.2, P.c - 0.4, 0.5);
  // red carpet over the three steps, slanting flag poles (animated cloth specs in palaceFlags())
  for (const i of [0, 1, 2]) { B.use('stone'); box(B, F, m - 1.5, m + 1.5, P.floor - 0.5, P.floor + 0.05 + i * 0.13, 0.3, PL.pavilion.c + 0.95 - i * 0.28, K.greyT, 'flrt'); B.use('paint'); box(B, F, m - 0.8, m + 0.8, P.floor, P.floor + 0.06 + i * 0.13, 0.3, PL.pavilion.c + 0.96 - i * 0.28, K.carpet, 'ft'); }
  for (const [u] of PALACE_FLAGS) {
    const p = [u, P.y1 + 0.4, P.c - 0.5], q = [u, P.y1 + 3.1, P.c + 1.5];
    if (near) {
      for (const d of [[0.03, 0], [0, 0.03]]) B.oquad(F(p[0] - d[0], p[1] - d[1], p[2]), F(p[0] + d[0], p[1] + d[1], p[2]), F(q[0] + d[0], q[1] + d[1], q[2]), F(q[0] - d[0], q[1] - d[1], q[2]), K.iron, F.dir(d[1] ? 1 : 0, 0, d[1] ? 0 : 1));
      box(B, F, u - 0.055, u + 0.055, q[1] - 0.055, q[1] + 0.055, q[2] - 0.055, q[2] + 0.055, K.gold, 'fblrtd'); // gilt finial tip
    }
  }
}

const PALACE_FLAGS = [[41.5, 'ch'], [43.2, 'vd'], [46.85, 'white'], [48.8, 'navy']];
/** Animated cloth-flag specs for the four slanting poles over the Lausanne Palace entrance portico. */
export function palaceFlags() {
  const F = plFrame(), P = PL.porch;
  const down = F.dir(0, -2.7, -2.0);
  const fly = F.dir(-0.55, -0.50, 0.67); // orthogonal to the slanted pole, draping gently downward and downwind
  return PALACE_FLAGS.map(([u, pattern]) => ({
    anchor: F(u, P.y1 + 0.4 + 2.7 * 0.96 - 0.025, P.c - 0.5 + 2.0 * 0.96),
    fly, down,
    width: 1.45, height: 1.45,
    pattern, mode: FLAG_MODE.SLANT,
    segU: 18, segV: 14, far: 450,
  }));
}

export function buildPalace(B, { lod = 'near' } = {}) {
  const near = lod === 'near', ctx = { B, near, plain: -1 }, F = plFrame(), f = PL.floors, y0 = PL.base, wc = PL.wallC, [e0, e1, e2, e3, e4] = PL.ends, A = PL.pavilion, W = PL.west;
  const at = (o) => o.at.map((u) => ({ ...o, u })), lunette = (a, b, y) => ({ u: (a + b) / 2, w: b - a, y0: y, y1: 501.35, arch: true, rise: Math.min(1.5, 501.25 - y), cols: 4, rows: 1, barW: 0.05, trimW: 0.22, sill: false, seg: 8, trimSeg: 8 });
  /** Wall piece at depth c with openings and what hangs on them. */
  const piece = (a, b, ya, yb, c, rows, s = S) => { const O = rows.flatMap(at); front(ctx, F, [[a, 0], [b, 0]], { y0: ya, y1: yb, style: { ...s, c }, rows: O.map((o) => ({ ...o, at: [o.u - a], blind: null })) }); if (near) dress(O, c); return O; };
  const dress = (O, c) => { B.F = F; B.use('paint'); for (const o of O) if (o.tall) { const d = c - (o.depth ?? 0.22), y1 = o.y1 - (o.rise ?? 0), ym = o.y0 + (y1 - o.y0) * 0.76, r = o.w / 2, n = Math.max(1, (o.cols ?? 2) >> 1), g = o.w / n; for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const e = o.u - r + g * (i + 0.5) + (s * g) / 2, q = e - s * g * (0.2 + 0.16 * hash(Math.round(o.u * 11) + i, Math.round(o.y0 * 7), s)); quadF(B, F, [[Math.min(e, q), o.y0, d + 0.012], [Math.max(e, q), o.y0, d + 0.012], [Math.max(e, q), y1, d + 0.012], [Math.min(e, q), y1, d + 0.012]], K.curtain, [0, 0, 1]); } box(B, F, o.u - r, o.u + r, ym - 0.045, ym + 0.045, d, d + 0.06, K.bar, 'f'); } };
  /** Cloth awnings: a slope with a short valance; round ones over arched windows. */
  const awnings = (O, c) => { for (const o of O) if (o.blind) { const m = B.use('paint'), h = o.w / 2 + 0.06, k = o.blind, d = 0.7, y = o.y1 + 0.03; B.F = F;
    if (o.arch) { const b = o.y1 - (o.rise ?? 0) - 0.12, H = (o.rise ?? 0) + 0.2, n = near ? 8 : 2, P = (i, f) => { const a = (Math.PI * i) / n; return [o.u - h * Math.cos(a), b + H * Math.sin(a) * Math.cos(f), c + 0.03 + d * Math.sin(a) * Math.sin(f)]; }; for (let i = 0; i < n; i++) { for (const [f, g] of near ? [[0, 0.55], [0.55, 1.1], [1.1, Math.PI / 2]] : [[0, Math.PI / 2]]) quadF(B, F, [P(i, f), P(i + 1, f), P(i + 1, g), P(i, g)], k, [-Math.cos((Math.PI * (i + 0.5)) / n), 0.6, 0.8]); const p = P(i, Math.PI / 2), q = P(i + 1, Math.PI / 2); if (near) quadF(B, F, [p, q, [q[0], q[1] - 0.14, q[2]], [p[0], p[1] - 0.14, p[2]]], k, [-Math.cos((Math.PI * (i + 0.5)) / n), 0, 0.8]); } }
    else { quadF(B, F, [[o.u - h, y, c + 0.04], [o.u + h, y, c + 0.04], [o.u + h, y - 0.36, c + d], [o.u - h, y - 0.36, c + d]], k, [0, 1, 0.7]); quadF(B, F, [[o.u - h, y - 0.36, c + d], [o.u + h, y - 0.36, c + d], [o.u + h, y - 0.52, c + d], [o.u - h, y - 0.52, c + d]], k, [0, 0, 1]); if (near) for (const s of [-1, 1]) B.otri(F(o.u + s * h, y, c + 0.04), F(o.u + s * h, y - 0.36, c + d), F(o.u + s * h, y - 0.36, c + 0.04), k, F.dir(s, 0, 0)); }
    B.use(m); } };
  const bal = (a, b, y, c) => {
    B.F = F; B.use('stone'); B.pat = -1; box(B, F, a, b, y - 0.13, y, c, c + 0.84, K.trim, near ? 'flrtd' : 'fd');
    if (near) { box(B, F, a + 0.07, b - 0.07, y - 0.24, y - 0.13, c, c + 0.74, K.carve, 'flrd'); const n = Math.max(1, Math.round((b - a - 0.7) / 2.5)); for (let i = 0; i <= n; i++) bracket(ctx, F, a + 0.35 + ((b - a - 0.7) * i) / n, y - 0.24, c); }
    ironwork(ctx, F, a + 0.05, b - 0.05, y, c, c + 0.78);
  };
  const ctxCornice = (a, b, y0, y1, d, c) => { band(ctx, F, a, b, y0, y1, d, K.trim, c); if (near) band(ctx, F, a, b, y0 - 0.24, y0 - 0.17, d * 0.3, K.trim, c); modillions(ctx, F, a, b, y0, c, d * 0.72); };

  // ground floor: rustic stone, round glazed heads over the shops, glazed arches where no shop stands
  const arch = (a, b, y = 495.6) => ({ u: (a + b) / 2, w: b - a, y0: y, y1: 501.2, arch: true, rise: 1.35, cols: 4, rows: 4, barW: 0.05, trimW: 0.24, sill: false, seg: 8, trimSeg: 8 });
  wall(ctx, F, e0, e1, y0, 502.0, { ...G, c: -0.36 }, [   // (set back to the line of the real shop windows)
    lunette(3.4, 11.3, 499.3), arch(13.4, 17.6), arch(19.2, 22.2), arch(23.2, 28.8, 496.2), lunette(30.1, 37.2, 500.1)].map((o) => (o.w > 6 ? { ...o, rise: 1.1, cols: 6 } : o)));
  wall(ctx, F, e2, e4, y0, 502.0, G, [{ ...lunette(52.4, 56.6, 500.1), rise: 0.95 }, lunette(60.6, 67.0, 500.15), arch(70.6, 74.2, 497.1), arch(75.0, 78.6, 497.1), arch(80.8, 84.4, 497.1), arch(85.2, 88.6, 497.1)]);
  band(ctx, F, e0, e1, 501.75, 502.15, 0.86, K.greyT, -0.36); band(ctx, F, e2, e4, 501.75, 502.15, 0.5, K.greyT);

  // east part: plain wall with pairs of windows between four bays; cornice, upper storey, second cornice
  const between = [[6.4, 8.5], [15.6, 17.8], [24.6, 26.8], [34.0, 36.6]], bayW = ([a, b]) => [a + 1.25, b - 1.25];
  awnings(piece(e0, e1, 502.0, PL.attic, wc, [...[0, 1, 2, 3].map((k) => win(between.flat(), k, 1.15)), { ...win(between.flat(), 3, 1.15), y0: 515.35, y1: 517.2, trim: false }]), wc);
  for (const [a, b] of between) for (const y of [f[1], f[2], f[3]]) bal(a - 0.8, b + 0.8, y, wc);
  for (const b of PL.bays) {
    const w = bayW(b), c = PL.bayC; awnings(piece(b[0], b[1], 502.0, PL.attic, c, [...[0, 1, 2, 3].map((k) => win(w, k)), { ...win(w, 3), y0: 515.3, y1: 517.3 }]), c);
    B.F = F; B.use('stone'); B.pat = -1; for (const [u, s] of [[b[0], 'l'], [b[1], 'r']]) box(B, F, Math.min(u, u), u, 502.0, PL.attic, 0, c, K.stone, s); box(B, F, b[0], b[1], 501.7, 502.02, 0, c + 0.1, K.trim, 'flrd');
    for (const y of f) bal(b[0] + 0.25, b[1] - 0.25, y, c);
    pod(ctx, F, b[0], b[1], 518.0, 520.0, 521.95, -1.0, c - 0.25, [{ u: (b[0] + b[1]) / 2, w: 2.3, y0: 518.4, y1: 520.6, cols: 3, rows: 2, barW: 0.04, trimW: 0.14 }]);
    box(B, F, b[0] - 0.15, b[1] + 0.15, PL.cornice - 0.35, PL.cornice, 0, c + 0.6, K.trim, 'flrtd'); modillions(ctx, F, b[0], b[1], PL.cornice - 0.35, c, 0.42); for (const u of w) carving(ctx, F, [u - 0.75, u + 0.75, 511.02, 511.42], c, (x, y) => ((x - u) / 0.75) ** 2 + ((y - 511.02) / 0.4) ** 2 < 1.1, 0.19); B.use('stone'); box(B, F, b[0] - 0.1, b[1] + 0.1, PL.attic - 0.3, PL.attic, 0, c + 0.35, K.trim, 'flrtd');
  }
  for (const [a, b] of between) pod(ctx, F, (a + b) / 2 - 0.95, (a + b) / 2 + 0.95, 518.0, 520.0, 520.95, -1.0, 0.3, [{ u: (a + b) / 2, w: 1.15, y0: 518.4, y1: 520.05, cols: 2, rows: 2, barW: 0.04, trimW: 0.1 }], { n: 4 });
  // short piece west of the pavilion, one storey system
  awnings(piece(e2, e3, 502.0, PL.attic, wc, [...[0, 1, 2, 3].map((k) => win([54.9], k, 1.5)), { ...win([54.9], 3, 1.5), y0: 515.35, y1: 517.2, trim: false }]), wc); for (const y of f) bal(53.4, 56.4, y, wc);
  pod(ctx, F, 53.9, 55.9, 518.0, 520.0, 520.95, -1.0, 0.3, [{ u: 54.9, w: 1.2, y0: 518.4, y1: 520.05, cols: 2, rows: 2, barW: 0.04, trimW: 0.1 }], { n: 4 });
  for (const [a, b] of [[e0, e1], [e2, e3]]) { for (const [p, q] of a === e0 ? [[e0, 0.4], ...between.map(([x, y], i) => [PL.bays[i][1], PL.bays[i + 1]?.[0] ?? e1])] : [[a, b]]) { ctxCornice(p, q, PL.cornice - 0.35, PL.cornice, 0.75, wc); band(ctx, F, p, q, 510.95, 511.1, 0.12, K.trim, wc); } band(ctx, F, a, b, PL.attic - 0.3, PL.attic, 0.5, K.trim, wc); B.F = F; B.use('paint'); box(B, F, a, b, PL.attic, PL.eave, -0.5, 0.02, K.slate, 'flrt'); }

  // central pavilion: three wide windows with a balcony on every floor, small ones beside, round gable
  const m3 = [A.mid - 2.4, A.mid, A.mid + 2.4], side = [A.mid - 5.3, A.mid + 5.3], [a0, a1] = A.u, up = [f[1], f[2], 512.1, 515.8], hd = [2.35, 2.5, 2.2, 2.1];
  const O = [{ at: [A.mid], w: 2.9, y0: PL.porch.floor + 0.4, y1: 501.2, arch: true, bar: K.wood, cols: 4, rows: 2, barW: 0.075, trimW: 0.3, depth: 0.5, sill: false }, { at: [A.mid - 3.1, A.mid + 3.1], w: 1.0, y0: PL.porch.floor + 0.1, y1: 499.4, arch: true, kind: 'door', leaf: K.wood, trimW: 0.15, sill: false }, { at: [A.mid - 3.1, A.mid + 3.1], w: 0.8, y0: 500.0, y1: 501.3, arch: true, cols: 2, rows: 2, trimW: 0.12, sill: false }];
  piece(a0, a1, y0, PL.porch.y0, A.c, O, G);
  const upper = [...up.map((y, k) => ({ at: m3, w: 1.75, y0: y + 0.04, y1: y + hd[k], cols: 2, rows: 1, tall: true, depth: 0.32, barW: 0.045, trimW: 0.15, sill: false, blind: K.red, ...(k === 1 && { arch: true, rise: 0.5, seg: 3, trimSeg: 3 }) })), ...[505.9, 509.4, 512.7, 516.3].map((y) => ({ at: side, w: 0.95, y0: y, y1: y + 1.35, cols: 2, rows: 1, barW: 0.05, trimW: 0.1 })), { at: [A.mid], w: 2.0, y0: 520.5, y1: 521.6, arch: true, rise: 0.75, cols: 4, rows: 1, barW: 0.04, trimW: 0.2, seg: 8 }];
  const round = (r, n, d = 0) => arched(A.mid - r, A.mid + r, 0, A.spring, A.crown - d, n).slice(2), arc = round(A.r, near ? 16 : 8), P = [[a0, PL.porch.y0], [a1, PL.porch.y0], [a1, A.spring], ...arc, [a0, A.spring]], U = upper.flatMap(at); wall(ctx, F, a0, a1, PL.porch.y0, A.crown, { ...S, c: A.c }, U, P); if (near) dress(U, A.c); awnings(U, A.c); ctxCornice(a0, a1, 511.42, 511.68, 0.42, A.c); for (const u of m3) carving(ctx, F, [u - 1.0, u + 1.0, 510.6, 511.2], A.c, (x, y) => y > 510.75 - 0.35 * Math.abs(x - u), 0.2);
  for (const y of up) bal(A.mid - 3.75, A.mid + 3.75, y, A.c);
  B.F = F; B.use('stone'); B.pat = -1; for (const [u, s] of [[a0, 'l'], [a1, 'r']]) box(B, F, u, u, PL.porch.y0 - 7, A.spring, -0.5, A.c, K.stone, s);
  bandAlong(B, F, round(A.r + 0.34, near ? 16 : 8, -0.34), 0.36, 1.0, K.trim, { c: A.c }); if (near) bandAlong(B, F, round(A.r - 0.75, 12, 0.75), 0.2, 0.3, K.trim, { c: A.c });
  for (let i = 0; i + 1 < arc.length; i++) { const [a, b] = [arc[i], arc[i + 1]], g = (q, c) => F(A.mid + (q[0] - A.mid) * 1.06, A.spring + (q[1] - A.spring) * 1.06, c); B.use('paint'); B.oquad(g(a, A.c + 1.05), g(b, A.c + 1.05), g(b, -2.2), g(a, -2.2), K.slate, F.dir((a[0] + b[0]) / 2 - A.mid, a[1] - A.spring + 0.05, 0)); }
  B.use('stone'); for (const s of [-1, 1]) { box(B, F, A.mid + s * 5.9 - 0.75, A.mid + s * 5.9 + 0.75, A.spring - 0.75, A.spring - 0.4, 0, A.c + 0.75, K.trim, 'flrtd'); box(B, F, A.mid + s * 2.2 - 0.5, A.mid + s * 2.2 + 0.5, 520.6, 522.4, A.c, A.c + 0.12, K.trim, 'flrtd'); } box(B, F, A.mid - 0.8, A.mid + 0.8, 522.3, 523.6, A.c, A.c + 0.18, K.trim, 'flrtd');
  if (near) { // brackets under the arch, carved shell and garlands round the oval window, trophies on the cornice beside the gable
    const at2 = (r, w, c) => F(A.mid + r * Math.cos(w), A.spring + r * ((A.crown - A.spring) / A.r) * Math.sin(w), c); B.F = F; B.use('stone'); B.pat = -1;
    for (let i = 0; i < 27; i++) { const w = 0.06 + ((Math.PI - 0.12) * i) / 26, e = 0.016, [r0, r1] = [A.r - 0.3, A.r + 0.02], [c0, c1] = [A.c, A.c + 0.72], d = F.dir(-Math.cos(w), -Math.sin(w), 0); B.oquad(at2(r0, w - e, c0), at2(r0, w + e, c0), at2(r0, w + e, c1), at2(r0, w - e, c1), K.trim, d); B.oquad(at2(r0, w - e, c1), at2(r0, w + e, c1), at2(r1, w + e, c1), at2(r1, w - e, c1), K.trim, F.dir(0, 0, 1)); for (const s of [-1, 1]) B.oquad(at2(r0, w + s * e, c0), at2(r0, w + s * e, c1), at2(r1, w + s * e, c1), at2(r1, w + s * e, c0), K.trim, F.dir(-Math.sin(w) * s, Math.cos(w) * s, 0)); }
    carving(ctx, F, [A.mid - 4.4, A.mid + 4.4, 518.6, 523.1], A.c, (u, y) => { const x = Math.abs(u - A.mid), q = Math.hypot(x / 5.1, (y - A.spring) / 4.75); return q < 0.95 && !(x < 1.25 && y > 520.2 && y < 521.85) && y > 518.55 && (x < 1.25 ? y > 521.85 : y > 519.2 || x > 3.7) && !(x < 3.6 && y < 519); }, 0.34);
    for (const s of [-1, 1]) { modillions(ctx, F, A.mid + s * 5.95 - 0.7, A.mid + s * 5.95 + 0.7, A.spring - 0.75, A.c, 0.6, 0.2, 0.45); for (const [du, y, r, h, c] of [[6.75, 518.3, 0.5, 1.5, 0.5], [6.95, 518.3, 0.36, 2.1, 0.15], [6.45, 518.3, 0.3, 1.2, 0.95]]) spin(ctx, F, A.mid + s * du, c, [[r * 0.8, y], [r, y + h * 0.25], [r * 0.7, y + h * 0.5], [r * 0.85, y + h * 0.68], [r * 0.35, y + h * 0.9], [0.02, y + h]], K.carve, 7, 'stone'); }
  }
  porch(ctx);
  // the brasserie's dark green awning over its three arches
  { const g = rgb('#1f3a2c'), a = 22.8, b = 29.2; B.F = F; B.use('paint'); B.pat = -1; B.oquad(F(a, 499.9, 0.1), F(b, 499.9, 0.1), F(b, 498.9, 1.75), F(a, 498.9, 1.75), g, F.dir(0, 1, 0.5)); B.oquad(F(a, 498.9, 1.75), F(b, 498.9, 1.75), F(b, 498.45, 1.75), F(a, 498.45, 1.75), g, F.dir(0, 0, 1)); B.oquad(F(a, 499.88, 0.1), F(b, 499.88, 0.1), F(b, 498.88, 1.75), F(a, 498.88, 1.75), g, F.dir(0, -1, -0.5)); for (const [u, s] of [[a, -1], [b, 1]]) B.otri(F(u, 499.9, 0.1), F(u, 498.9, 1.75), F(u, 498.9, 0.1), g, F.dir(s, 0, 0)); }

  // lower west part: flat top, bay of three windows, attic set back
  const wf = [502.6, 505.6, 508.6, 511.35], wh = [2.2, 2.2, 2.2, 1.75], [b0, b1] = W.bay, wrow = (at_, w) => wf.map((y, k) => ({ at: at_, w, y0: y + 0.04, y1: y + wh[k], cols: 2, rows: 1, tall: true, depth: 0.32, barW: 0.04, trimW: 0.13, sill: false, blind: K.red }));
  for (const [a, b, us] of [[e3, b0, [59.4, 62.6, 65.0, 67.4]], [b1, e4, [81.8, 84.2, 86.6]]]) { awnings(piece(a, b, 502.0, W.cornice, wc - 0.05, wrow(us, 1.35)), wc - 0.05); const g = us.slice(-3); for (const y of wf.slice(0, 4)) bal(g[0] - 1.1, g[2] + 1.1, y, wc - 0.05); }
  { const us = [b0 + 1.9, (b0 + b1) / 2, b1 - 1.9]; awnings(piece(b0, b1, 502.0, W.cornice, W.c, wrow(us, 1.6)), W.c); B.F = F; B.use('stone'); B.pat = -1; for (const [u, s] of [[b0, 'l'], [b1, 'r']]) box(B, F, u, u, 502.0, W.cornice, 0, W.c, K.stone, s); box(B, F, b0, b1, 501.7, 502.02, 0, W.c + 0.1, K.trim, 'flrd'); for (const y of wf) bal(us[0] - 1.1, us[2] + 1.1, y, W.c); }
  band(ctx, F, e3, e4, W.cornice - 0.1, W.cornice + 0.3, 0.45, K.trim, 0.25); band(ctx, F, b0, b1, W.cornice - 0.1, W.cornice + 0.3, 0.45, K.trim, W.c);
  B.F = F; B.use('stone'); box(B, F, e3, e4, W.cornice + 0.28, W.cornice + 0.3, W.set - 1.3, 0.7, K.greyT, 't'); railing(ctx, F, [[e3, 0.4], [e4 - 0.2, 0.4]], W.cornice + 0.3, 0.9, K.iron, 0.5);
  piece(e3, e4, W.cornice + 0.3, W.top + 0.12, W.set, [{ at: [59.4, 62.6, 65.0, 67.4, 71.7, 74.6, 77.5, 81.8, 84.2, 86.6], w: 1.6, y0: 514.85, y1: 517.0, cols: 2, rows: 1, barW: 0.04, trim: false, sill: false }], { ...S, pat: -1, col: K.trim });
  box(B, F, e4, e4, y0, W.cornice, -1.7, wc, K.stone, 'r'); box(B, F, e4, e4, W.cornice, W.top + 0.12, -1.8, W.set, K.trim, 'r'); box(B, F, e0, e0, y0, PL.eave, -0.4, wc, K.stone, 'l');
  if (near) for (const u of [e0 + 0.1, e3]) spin(ctx, F, u, 0.05, [[0.12, 520.9], [0.12, 521.6], [0.02, 522.4]], K.slate, 6);
  B.F = null; return B;
}

/** The six columns of the porch. */
export function plColliders() {
  const F = plFrame(), P = PL.porch; return { decks: [], circles: P.cols.map((u) => { const [x, , z] = F(u, 0, P.cc); return { p: [x, z], r: P.r + 0.06, y0: P.floor - 1.5, y1: P.y0 }; }) };
}
