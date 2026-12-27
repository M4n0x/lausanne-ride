// The block Rue des Terreaux 2-10, Rue Mauborget 4-12 (about 1900, restored 2012-2019), w19, report 132. Owner: hero-palud. Replaces the street fronts and all roofs of the surveyed block; its houses in the court stay.
// Laser 2025: lines of the fronts, cornices 511.7 / 511.2 / 514.6, parapet 514.55, ridges 518 and 521, pavilion 521.4, square towers, round dome, axes of all dormers, balconies, terrace 501.1, canopy 499.8, dome in the court.
// Free photo of 2020 from the Grand-Pont: storeys, three giant arches with iron infill, small windows beside them, banded ground floor, mezzanine, urns, slate, zinc edges, iron crests, letters of the corner shop.
// ASSUMED: Mauborget 4 above its balconies, the front of Terreaux 10 below its big gable, walls to the court, the rooms behind the glass, the roof terrace behind the pavilion.
// Frames: one per street, u along the front seen from outside (left to right), y up, c outward from the wall. Corner: u 0 at the Rue des Terreaux. The other shops keep their real signs (pipeline/signs).
import { box, makeFrame, rgb, hash, rectOutline, wallWithHoles, revolve } from './geom.js';
import { wall, band, railing } from './kit.js';
import { balcony, squareRoof, spin, strips, DETAIL } from './fronts.js';
import { room, centred } from './etraz.js';

const line = (a, b, off) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n = [-t[1], t[0]]; return { o: [a[0] + n[0] * off, a[1] + n[1] * off], t, n, L: l }; };
const LINE = { terreaux: line([-427.7, -941.7], [-395.8, -924.6], -0.25), corner: line([-395.8, -924.6], [-376.3, -931.0], -0.25), mauborget: line([-376.3, -931.0], [-356.9, -966.4], -0.25) };
const frameOf = ({ o, t, n }) => makeFrame(o, t, n);
/** Where line P moved out by c meets line Q moved out by d: [x, z]. */
const meet = (P, c, Q, d) => { const a = [P.o[0] + c * P.n[0], P.o[1] + c * P.n[1]], b = [Q.o[0] + d * Q.n[0], Q.o[1] + d * Q.n[1]], k = P.t[0] * Q.t[1] - P.t[1] * Q.t[0], s = ((b[0] - a[0]) * Q.t[1] - (b[1] - a[1]) * Q.t[0]) / k; return [a[0] + s * P.t[0], a[1] + s * P.t[1]]; };
const uOf = (P, [x, z]) => (x - P.o[0]) * P.t[0] + (z - P.o[1]) * P.t[1];

export const MB = {
  lines: LINE, base: 492.6, belt: 500.25, cornice: 511.72, parapet: 514.55,
  floors: [[501.2, 503.6], [504.9, 507.3], [508.6, 510.75]], mezzanine: [497.45, 499.5],
  corner: { axes: [4.25, 10, 15.75], w: 3.45, crown: 510.35, slab: 500.3, rail: 501.12, shop: 499.2, roof: { u: [2.1, 18.3], top: [3.7, 16.7], y: 521.4, c: [-0.85, -3.3, -7.8] }, canopy: { u: [-0.2, 20.2], c: [0.3, 3.75], y: [499.72, 499.86] } },
  terreaux: { from: -3.9, party: 11.1, axes: [14.2, 19.1, 23.3, 27.6, 32.3], middle: [-0.6, 4.0, 8.8], west: [-15, -12.5, -10, -6.2], westEnd: -15.2, westCornice: 511.2, passage: [-2.1, 2.0, 497.0], out: [-5.3, -1.0, 498.0, -13.2], pier: -5.95, towers: [14.2, 32.5] },
  mauborget: { party: 22.4, end: 40.1, axes: [3.0, 8.0, 12.1, 16.0, 19.7], balcony: [10.5, 17.6], upper: [24.9, 29.5, 33.7, 37.8], cornice: 514.55, passage: [23.1, 26.8, 499.7], out: [23.0, 26.6, 499.6, -10.0], towers: [3.1] },
  depth: { terreaux: -13.0, corner: -15.0, mauborget: -14.0 }, tower: { u: -17.3, c: -3.2, r: 3.5 }, court: { at: [-394.2, -953.4], r: 5.9, y: [502.2, 504.5, 506.7, 508.6] },
};
export const mbFrame = () => frameOf(LINE.corner);
/** The names the model writes itself. */
export const mbNames = () => ['Fooby'];

const at = (P, u, c) => [P.o[0] + u * P.t[0] + c * P.n[0], P.o[1] + u * P.t[1] + c * P.n[1]];
/** Rings (world, flat): the strip along the three streets from 1.2 m before the walls to the court. */
export function mbHide() {
  const { terreaux: T, corner: C, mauborget: M } = LINE, d = MB.depth, e = 0.9, t = MB.tower, w = Array.from({ length: 9 }, (_, i) => { const a = Math.PI * (0.5 + i / 8); return at(T, t.u + (t.r + e) * Math.cos(a), t.c + (t.r + e) * Math.sin(a)); });
  return [
    [at(T, t.u, e), ...w.slice(1), at(T, MB.terreaux.from, -11.4), at(T, MB.terreaux.from, e)].flat(),
    [at(T, MB.terreaux.from, e), meet(T, e, C, e), meet(C, e, M, e), at(M, MB.mauborget.party, e), at(M, MB.mauborget.party, d.mauborget - 0.6), meet(C, d.corner - 0.6, M, d.mauborget - 0.6), meet(T, d.terreaux - 0.6, C, d.corner - 0.6), at(T, MB.terreaux.pier, d.terreaux - 0.6), at(T, MB.terreaux.pier, -12.6), at(T, MB.terreaux.from, -12.6)].flat(),
    [at(M, MB.mauborget.party, e), at(M, MB.mauborget.end, e), at(M, MB.mauborget.end, -8.6), at(M, 27.4, -8.6), at(M, 27.4, -9.4), at(M, MB.mauborget.party, -9.4)].flat(),
    Array.from({ length: 12 }, (_, i) => [MB.court.at[0] + 5.5 * Math.cos((i * Math.PI) / 6), MB.court.at[1] + 5.5 * Math.sin((i * Math.PI) / 6)]).flat(), // the old dome in the court (the flat roof round it stays)
  ];
}

/** Awnings, doors and balconies of the survey before the three fronts. */
export const mbDetails = () => { const { terreaux: T, corner: C, mauborget: M } = LINE; return strips(makeFrame([0, 0], [1, 0], [0, 1]), [[at(T, MB.terreaux.westEnd - 2, 0), at(T, T.L, 0)], [at(C, 0, 0), at(C, C.L, 0)], [at(M, 0, 0), at(M, MB.mauborget.end, 0)]], DETAIL, 1.4); };

const K = {
  wall: rgb('#cfcabd'), trim: rgb('#d9d4c8'), base: rgb('#bdb096'), baseT: rgb('#c6baa1'), plinth: rgb('#c9c3b4'), slate: rgb('#5c6471'), zinc: rgb('#7c8a95'), metal: rgb('#8d949a'), iron: rgb('#1d1f22'), frame: rgb('#e9e7e0'), dark: rgb('#26282b'),
  canopy: rgb('#5f7f7a'), steel: rgb('#24443f'), white: rgb('#dfe0dc'), court: rgb('#c6c0b2'), wood: rgb('#6b4a30'), sill: rgb('#a9824f'), deck: rgb('#8a7358'), leaf: rgb('#4c6a34'), glass: rgb('#2b3a40'), brick: rgb('#8a5544'), grey: rgb('#b9b6ad'),
};
const UPPER = { pat: 1, col: K.wall, trim: K.trim, bar: K.frame }, BANDED = { pat: 2, col: K.wall, trim: K.trim, bar: K.frame }, GROUND = { pat: 2, col: K.base, trim: K.baseT, bar: K.dark };

/** Surface along bent fronts: runs = [{ P, a, b }] (a, b: ends of the open sides), profile = [[c, y], …], c a number or one per run. Joints are mitred, open ends closed. */
function loft(B, runs, profile, col, caps = true, joint = null) {
  const c = (k, i) => (Array.isArray(profile[k][0]) ? profile[k][0][i] : profile[k][0]), n = runs.length;
  const V = profile.map(([, y], k) => [at(runs[0].P, runs[0].a, c(k, 0)), ...runs.slice(1).map((r, i) => meet(runs[i].P, c(k, i), r.P, c(k, i + 1))), at(runs[n - 1].P, runs[n - 1].b, c(k, n - 1))].map(([x, z]) => [x, y, z]));
  for (let k = 0; k + 1 < V.length; k++) for (let i = 0; i < n; i++) { const { P } = runs[i], dc = c(k + 1, i) - c(k, i), dy = profile[k + 1][1] - profile[k][1]; B.F = frameOf(P); const f = Array.isArray(col[0]) ? col[k] : col; B.oquad(V[k][i], V[k][i + 1], V[k + 1][i + 1], V[k + 1][i], f, B.F.dir(0, -dc + (dc === 0 && dy === 0 ? 1 : 0), dy)); }
  if (caps) for (const [i, s] of [[0, -1], [n, 1]]) { const r = runs[i ? n - 1 : 0], w = frameOf(r.P).dir(s, 0, 0), y = Math.min(...profile.map((p) => p[1])); for (let k = 0; k + 1 < V.length; k++) { const p = V[k][i], q = V[k + 1][i]; B.oquad([p[0], y, p[2]], [q[0], y, q[2]], q, p, joint ?? K.court, w); } }
}

/** Stone dormer standing on the parapet: window, curved head (`ped`: a gable with an oculus above it), slate behind. */
function dormer(ctx, F, u, { w = 1.7, win = 1.0, sill = 512.0, head = 514.35, eave = 515.0, top = 515.95, back = 2.6, big = null, c = 0.12, cols = 2 }) {
  const { B, near } = ctx, h = w / 2, n = near ? 6 : 2, arc = (r, y, t, m) => Array.from({ length: m + 1 }, (_, i) => { const a = (Math.PI * i) / m; return [u + r * Math.cos(a), y + (t - y) * Math.sin(a)]; });
  const crown = arc(h, eave, top, n), out = [[u - h, MB.cornice], [u + h, MB.cornice], ...crown];
  wall(ctx, F, u - h, u + h, MB.cornice, top, { pat: near ? 0 : -1, col: K.trim, trim: null, bar: K.frame, c }, [{ u, w: win, y0: sill, y1: head, arch: !!big, rise: big ? 0.3 : undefined, seg: 4, cols, rows: 2, depth: 0.25, sill: false }], out);
  B.F = F; B.use('stone'); B.pat = -1; for (const s of [-1, 1]) B.oquad(F(u + s * h, MB.cornice, c), F(u + s * h, eave, c), F(u + s * h, eave, -0.6), F(u + s * h, MB.cornice, -0.6), K.trim, F.dir(s, 0, 0));
  B.use('paint'); for (const s of [-1, 1]) B.oquad(F(u + s * h, MB.parapet, -0.6), F(u + s * h, eave, -0.6), F(u + s * h, eave, -back), F(u + s * h, MB.parapet, -back), K.slate, F.dir(s, 0, 0));
  for (let i = 0; i < crown.length - 1; i++) { const [p, q] = [crown[i], crown[i + 1]]; B.oquad(F(p[0], p[1], c + 0.1), F(q[0], q[1], c + 0.1), F(q[0], q[1], -back), F(p[0], p[1], -back), K.zinc, F.dir((p[0] + q[0]) / 2 - u, 1, 0)); }
  if (near) { B.use('stone'); box(B, F, u - h - 0.1, u + h + 0.1, eave - 0.14, eave + 0.02, c - 0.1, c + 0.22, K.trim, 'flrtd'); for (const s of [-1, 1]) box(B, F, u + s * (h - 0.14) - 0.14, u + s * (h - 0.14) + 0.14, MB.cornice, eave - 0.14, c, c + 0.09, K.trim, 'flr'); }
  if (big) { // second stage: oculus between scrolls, round gable, finial
    const g = big.w / 2, o = big.eye, eye = near ? Array.from({ length: 10 }, (_, i) => [u + 0.36 * Math.cos((i * Math.PI) / 5), o + 0.36 * Math.sin((i * Math.PI) / 5)]) : null, up = arc(g, big.eave, big.top, n), y0 = eave - 0.05;
    B.use('stone'); wallWithHoles(B, F, u - g, u + g, y0, big.top, c + 0.12, eye ? [eye] : [], K.trim, { depth: 0.2, outline: [[u - g, y0], [u + g, y0], ...up] });
    if (near) { B.use('glass'); B.pat = 0; const e = eye.map(([a, b]) => F(a, b, c - 0.06)); for (let i = 1; i + 1 < e.length; i++) B.otri(e[0], e[i], e[i + 1], K.glass, F.dir(0, 0, 1)); B.use('stone'); B.pat = -1; for (const s of [-1, 1]) B.otri(F(u + s * g, y0 + 0.1, c + 0.05), F(u + s * h, y0 + 0.1, c + 0.05), F(u + s * g, o + 0.35, c + 0.05), K.trim, F.dir(0, 0, 1)); box(B, F, u - g - 0.1, u + g + 0.1, big.eave - 0.1, big.eave + 0.04, c, c + 0.3, K.trim, 'flrtd'); }
    B.use('paint'); for (const s of [-1, 1]) B.oquad(F(u + s * g, y0, c + 0.12), F(u + s * g, big.eave, c + 0.12), F(u + s * g, big.eave, -back), F(u + s * g, y0, -back), K.slate, F.dir(s, 0, 0));
    for (let i = 0; i < up.length - 1; i++) { const [p, q] = [up[i], up[i + 1]]; B.oquad(F(p[0], p[1], c + 0.2), F(q[0], q[1], c + 0.2), F(q[0], q[1], -back), F(p[0], p[1], -back), K.zinc, F.dir((p[0] + q[0]) / 2 - u, 1, 0)); }
    if (near) spin(ctx, F, u, c, [[0.16, big.top - 0.05], [0.09, big.top + 0.15], [0.17, big.top + 0.32], [0.02, big.top + 0.55]], K.trim, 6, 'stone');
  } else if (near && w > 1.6) spin(ctx, F, u, c, [[0.12, top - 0.03], [0.14, top + 0.2], [0.02, top + 0.4]], K.trim, 5, 'stone');
}

/** Square slate tower with a zinc rim, a round window and an iron crest. */
function tower(ctx, F, u, c, half, top, foot = MB.parapet) {
  const { B, near } = ctx; squareRoof(ctx, F, u, c, [[half, foot], [half * 0.82, foot + (top - foot) * 0.4], [half * 0.56, top - 0.3]], K.slate); squareRoof(ctx, F, u, c, [[half * 0.6, top - 0.3], [half * 0.52, top], [0.01, top + 0.02]], K.zinc);
  if (!near) return; const h = half * 0.5; railing(ctx, F, [[u - h, c - h], [u + h, c - h], [u + h, c + h], [u - h, c + h], [u - h, c - h]], top, 0.75, K.zinc, 0.24);
  for (const [a, b] of [[-h, -h], [h, -h], [h, h], [-h, h]]) spin(ctx, F, u + a, c + b, [[0.07, top], [0.06, top + 0.95], [0.12, top + 1.05], [0.02, top + 1.2]], K.zinc, 5);
  B.use('paint'); const y = foot + (top - foot) * 0.6, d = c + half * 0.76; box(B, F, u - 0.32, u + 0.32, y - 0.32, y + 0.32, d - 0.5, d, K.zinc, 'flrt'); B.use('glass'); B.pat = 0; box(B, F, u - 0.17, u + 0.17, y - 0.17, y + 0.17, d, d + 0.01, K.glass, 'f');
}

const urn = (ctx, F, u, c, y) => { const { B } = ctx; B.F = F; B.use('stone'); B.pat = -1; box(B, F, u - 0.45, u + 0.45, MB.cornice, y, c - 0.35, c + 0.16, K.trim, 'flrt'); if (ctx.near) spin(ctx, F, u, c - 0.05, [[0.16, y], [0.12, y + 0.2], [0.38, y + 0.55], [0.36, y + 0.72], [0.16, y + 0.85], [0.2, y + 1.15], [0.02, y + 1.5]], K.trim, 7, 'stone'); };

/** Cornice with modillions along one front. */
function cornice(ctx, F, a, b, y) {
  const { B, near } = ctx; B.F = F; B.use('stone'); B.pat = -1;
  if (near) { const n = Math.round((b - a) / 0.95); for (let i = 0; i < n; i++) { const u = a + ((i + 0.5) * (b - a)) / n; box(B, F, u - 0.11, u + 0.11, y - 0.52, y - 0.3, 0.06, 0.66, K.trim, 'flrd'); } box(B, F, a, b, y - 0.75, y - 0.62, 0, 0.12, K.trim, 'ftd'); }
}

/** Storeys of a wing over shops: rows of windows at `axes`, quoins at the ends. */
function wing(ctx, F, a, b, axes, { ground, top, floors = MB.floors, mezz = MB.mezzanine, notch = null, skipLow = [], shopW = 2.9, door = [] }) {
  const { B, near } = ctx, S = MB.belt, up = [], low = [];
  for (const [k, [y0, y1]] of floors.entries()) for (const u of axes) up.push({ u, w: 1.15, y0, y1, cols: 2, rows: 2, depth: 0.24, trimW: 0.16, hood: near && k < 2, sill: true });
  B.home = true; wall(ctx, F, a, b, S, top - 0.6, UPPER, up); B.home = false;
  for (const [i, u] of axes.entries()) { if (skipLow.includes(i)) continue; const y = ground(u); if (mezz) low.push({ u, w: 1.7, y0: Math.max(mezz[0], y + 2.75), y1: mezz[1], cols: 3, rows: 1, depth: 0.3, trim: false, sill: false }); low.push(door.includes(i) ? { u, w: 1.5, y0: y + 0.05, y1: y + 2.45, kind: 'door', leaf: K.wood, panes: 1, depth: 0.5, trim: false } : { u, w: shopW, y0: y + 0.5, y1: Math.min(y + 2.6, 496.95 + Math.max(0, y - 494.2)), cols: 2, rows: 1, depth: 0.3, trim: false, sill: false }); }
  const o = notch ? [[a, MB.base], [notch[0], MB.base], [notch[0], notch[2]], [notch[1], notch[2]], [notch[1], MB.base], [b, MB.base], [b, S], [a, S]] : null;
  wall(ctx, F, a, b, MB.base, S, GROUND, low, o);
  band(ctx, F, a, b, S - 0.28, S, 0.2, K.trim); if (near && !notch) band(ctx, F, a, b, MB.base, ground((a + b) / 2) + 0.42, 0.05, K.plinth);
  if (near) { B.use('stone'); B.pat = 2; for (const u of [a, b - 0.7]) box(B, F, u, u + 0.7, S, top - 0.75, 0, 0.07, K.trim, 'flr'); }
  cornice(ctx, F, a, b, top);
}
/** Walls and ceiling of a drive through the house, from its opening in the street front [u0, u1, height] to the one at the court [u0, u1, height, c]. */
function through(B, F, [a, b, y], [a1, b1, y1, c]) {
  B.F = F; B.use('stone'); B.pat = -1; for (const [u, v, s] of [[a, a1, 1], [b, b1, -1]]) B.oquad(F(u, MB.base, 0), F(v, MB.base, c), F(v, y1, c), F(u, y, 0), K.court, F.dir(s, 0, 0));
  B.oquad(F(a, y, 0), F(b, y, 0), F(b1, y1, c), F(a1, y1, c), K.grey, [0, -1, 0]);
}

function cornerFront(ctx, a, b) {
  const { B, near } = ctx, F = frameOf(LINE.corner), C = MB.corner, r = C.w / 2, ground = (u) => 493.9 + 0.04 * u; B.F = F;
  const small = MB.floors.flatMap(([y0, y1]) => [0.72, 19.75].map((u) => ({ u, w: 0.62, y0: y0 + 0.75, y1: y1 - 0.1, cols: 1, rows: 2, depth: 0.2, trim: false, sill: false })));
  B.home = true; wall(ctx, F, a, b, C.slab, MB.cornice - 0.6, BANDED, [...C.axes.map((u) => ({ u, w: C.w, y0: C.slab, y1: C.crown, arch: true, rise: 1.55, seg: 10, cols: 3, rows: 3, depth: 0.7, trimSeg: 10, trimW: 0.3, bar: K.iron, barW: 0.06, sill: false })), ...small]); B.home = false;
  for (const u of C.axes) { // iron between the storeys, a wide and a narrow balcony, shield over the arch
    B.F = F; B.use('paint'); B.pat = 0; const c = near ? -0.62 : 0.05; for (const [y0, y1] of [[503.65, 504.6], [507.2, 508.0]]) { box(B, F, u - r, u + r, y0, y1, c - 0.1, c, K.iron, 'ftd'); if (near) for (const x of [-1.15, 0, 1.15]) box(B, F, u + x - 0.46, u + x + 0.46, y0 + 0.15, y1 - 0.12, c, c + 0.03, K.dark, 'f'); }
    if (!near) continue;
    const bow = (w, d) => Array.from({ length: 7 }, (_, i) => [u - w + (2 * w * i) / 6, -0.6 + d * Math.sin((Math.PI * i) / 6) ** 0.5]), P = bow(r - 0.05, 1.15);
    B.use('stone'); B.pat = -1; for (let i = 0; i + 1 < P.length; i++) { const [p, q] = [P[i], P[i + 1]]; B.oquad(F(p[0], 504.6, p[1]), F(q[0], 504.6, q[1]), F(q[0], 504.6, -0.62), F(p[0], 504.6, -0.62), K.trim, [0, 1, 0]); B.oquad(F(p[0], 504.44, p[1]), F(q[0], 504.44, q[1]), F(q[0], 504.44, -0.62), F(p[0], 504.44, -0.62), K.iron, [0, -1, 0]); B.oquad(F(p[0], 504.44, p[1]), F(q[0], 504.44, q[1]), F(q[0], 504.6, q[1]), F(p[0], 504.6, p[1]), K.trim, F.dir(0, 0, 1)); }
    railing(ctx, F, P, 504.6, 0.95, K.iron, 0.16);
    B.use('stone'); B.pat = -1; box(B, F, u - 0.95, u + 0.95, 507.85, 508.0, -0.62, 0.45, K.trim, 'flrtd'); railing(ctx, F, [[u - 0.9, -0.6], [u - 0.9, 0.4], [u + 0.9, 0.4], [u + 0.9, -0.6]], 508.0, 0.95, K.iron, 0.16);
    B.use('stone'); B.pat = -1; const y = C.crown + 0.12; box(B, F, u - 0.34, u + 0.34, y, y + 0.85, 0, 0.42, K.trim, 'flrtd'); for (const s of [-1, 1]) { box(B, F, u + s * 0.68 - 0.36, u + s * 0.68 + 0.36, y + 0.12, y + 0.62, 0, 0.24, K.trim, 'flrtd'); box(B, F, u + s * 1.3 - 0.28, u + s * 1.3 + 0.28, y - 0.1, y + 0.32, 0, 0.16, K.trim, 'flrtd'); }
  }
  for (const u of [1.75, 7.12, 12.88, 18.25]) { B.F = F; B.use('stone'); B.pat = near ? 2 : -1; box(B, F, u - 0.55, u + 0.55, 501.9, 509.3, 0, 0.32, K.wall, 'flr'); B.pat = -1; box(B, F, u - 0.68, u + 0.68, 500.3, 501.9, 0, 0.46, K.trim, 'flrt'); box(B, F, u - 0.62, u + 0.62, 509.3, 509.95, 0, 0.44, K.trim, 'flrtd'); if (near) for (const s of [-1, 1]) box(B, F, u + s * 0.5 - 0.2, u + s * 0.5 + 0.2, 509.15, 509.6, 0.3, 0.6, K.trim, 'flrtd'); }
  // terrace over the shop with its stone rail
  B.use('stone'); B.pat = -1; box(B, F, 0.55, 19.5, C.slab - 0.42, C.slab, 0, 1.15, K.trim, 'flrtd'); box(B, F, 0.6, 19.45, C.rail - 0.16, C.rail, 0.8, 1.1, K.trim, 'fbtlrd'); box(B, F, 0.6, 19.45, C.slab, C.slab + 0.14, 0.82, 1.08, K.trim, 'fbt');
  if (near) { for (let u = 0.95; u < 19.3; u += 0.31) { const post = [1.75, 7.12, 12.88, 18.25].some((p) => Math.abs(p - u) < 0.55); if (!post) box(B, F, u - 0.07, u + 0.07, C.slab + 0.14, C.rail - 0.16, 0.88, 1.02, K.trim, 'fblr'); } for (const p of [1.75, 7.12, 12.88, 18.25]) box(B, F, p - 0.5, p + 0.5, C.slab, C.rail, 0.8, 1.12, K.trim, 'fblr'); } else box(B, F, 0.6, 19.45, C.slab, C.rail, 0.9, 1.0, K.trim, 'fb');
  // the shop: two windows and the glazed entrance between banded piers
  const shops = C.axes.map((u, i) => ({ u: u - 0.02, w: 3.8, y0: i === 1 ? ground(u) + 0.03 : ground(u) + 0.75, y1: C.shop })), holes = near ? shops.map((s) => rectOutline(s.u - s.w / 2, s.u + s.w / 2, s.y0, s.y1)) : [];
  B.use('stone'); B.pat = near ? 2 : -1; wallWithHoles(B, F, a, b, MB.base, C.slab, 0, holes, K.base, { depth: 0.35, revealCol: K.baseT }); B.pat = -1;
  for (const [i, s] of shops.entries()) {
    const u0 = s.u - s.w / 2, u1 = s.u + s.w / 2, c = -0.35; B.F = F;
    if (!near) { B.use('glass'); B.pat = 0; box(B, F, u0, u1, s.y0, s.y1, 0.02, 0.04, K.glass, 'f'); if (i === 1) { B.use('paint'); box(B, F, u0 + 0.8, u1 - 0.8, 497.75, 498.35, 0.05, 0.06, K.white, 'f'); } continue; }
    room(B, F, u0, u1, s.y0, s.y1, c - 0.06, 3.4, i + 71, K.sill); B.use('pane'); B.pat = -1; box(B, F, u0, u1, s.y0, s.y1, c, c, K.glass, 'f');
    B.use('paint'); for (const x of [u0, u1 - 0.08]) box(B, F, x, x + 0.08, s.y0, s.y1, c, c + 0.1, K.dark, 'flr'); box(B, F, u0, u1, 496.95, 497.05, c, c + 0.1, K.dark, 'ftd'); box(B, F, u0, u1, s.y1 - 0.1, s.y1, c, c + 0.1, K.dark, 'fd');
    if (i === 1) { for (const x of [-0.95, 0, 0.95]) box(B, F, s.u + x - 0.035, s.u + x + 0.035, s.y0, 496.95, c, c + 0.08, K.dark, 'flr'); centred(B, F, 'FOOBY', s.u, 497.75, 0.62, c + 0.03, K.white, 0.24); }
    else { box(B, F, u0, u1, s.y0, s.y0 + 0.12, c, c + 0.32, K.sill, 'ft'); centred(B, F, 'WE LOVE FOOD', s.u, 498.0, 0.24, c + 0.03, K.white, 0.17); }
  }
  B.use('stone'); if (near) for (const [p, q] of [[a, 2.2], [6.25, 8.0], [12.0, 13.75], [17.75, b]]) box(B, F, p, q, MB.base, ground((p + q) / 2) + 0.95, 0, 0.06, K.plinth, 'flrt');
  canopy(ctx, F); cornice(ctx, F, a, b, MB.cornice);
}

/** Glass roof on steel arms over the pavement. */
function canopy({ B, near }, F) {
  const { u: [a, b], c: [p, q], y: [y0, y1] } = MB.corner.canopy; B.F = F; B.use('paint'); B.pat = 0;
  B.oquad(F(a, y0, p), F(b, y0, p), F(b, y1, q), F(a, y1, q), K.canopy, [0, 1, 0]); B.oquad(F(a, y0 - 0.03, p), F(b, y0 - 0.03, p), F(b, y1 - 0.03, q), F(a, y1 - 0.03, q), K.canopy, [0, -1, 0]); box(B, F, a, b, y1 - 0.16, y1, q - 0.05, q, K.steel, 'fb');
  if (!near) return;
  const n = 22; for (let i = 0; i <= n; i++) { const u = a + ((b - a) * i) / n; B.oquad(F(u, y0 - 0.17, p), F(u, y0, p), F(u, y1, q), F(u, y1 - 0.17, q), K.steel, F.dir(1, 0, 0)); B.oquad(F(u, y0 - 0.17, p), F(u, y0, p), F(u, y1, q), F(u, y1 - 0.17, q), K.steel, F.dir(-1, 0, 0)); }
  for (const u of [1.2, 7.12, 12.88, 18.8]) for (const s of [-0.35, 0.35]) for (const e of [-1, 1]) B.oquad(F(u + s, 498.75, 0.02), F(u + s, 499.05, 0.02), F(u + s, y1 - 0.1, 2.9), F(u + s, y1 - 0.28, 2.9), K.steel, F.dir(e, 0, 0));
}

function terreaux(ctx, end) {
  const { B, near } = ctx, F = frameOf(LINE.terreaux), T = MB.terreaux, ground = (u) => 493.55 + 0.009 * Math.max(0, u);
  wing(ctx, F, T.party, end, T.axes, { ground, top: MB.cornice, door: [2] });
  wing(ctx, F, T.from, T.party, T.middle, { ground, top: MB.cornice, notch: T.passage, skipLow: [0] }); through(B, F, T.passage, T.out);
  wing(ctx, F, T.westEnd, T.from, T.west, { ground, top: T.westCornice, floors: MB.floors.map(([a, b]) => [a - 0.35, b - 0.4]), shopW: 2.1 });
  const u = 23.3; for (const [y, d, stone] of [[500.55, 1.5, K.trim], [504.3, 1.2, null], [507.95, 1.2, null]]) balcony(ctx, F, u - 1.3, u + 1.3, y, d, K.trim, stone);
  for (const y of [500.6, 504.2, 507.9, 511.2]) balcony(ctx, F, -16, -9, y, 1.2, K.trim, null, 0.2);
  // bow window of the middle house: two storeys of glass, a balcony on top, a round-headed door
  const m = T.middle[1], Q = [[m - 1.55, 0], [m - 1.0, 0.95], [m + 1.0, 0.95], [m + 1.55, 0]]; B.F = F;
  for (let i = 0; i < 3; i++) { const [p, q] = [Q[i], Q[i + 1]], d = [q[1] - p[1], p[0] - q[0]].map((v) => -v), P = (a, y) => F(p[0] + (q[0] - p[0]) * a, y, p[1] + (q[1] - p[1]) * a), n = F.dir(d[0], 0, d[1]), s = n.map((v) => v * 0.03), O = (a, y) => P(a, y).map((v, k) => v + s[k]);
    B.use('stone'); B.pat = -1; B.oquad(P(0, 500.3), P(1, 500.3), P(1, 507.95), P(0, 507.95), K.trim, n); B.use('glass'); B.pat = 0; for (const [y0, y1] of [[501.2, 503.7], [504.9, 507.2]]) B.oquad(O(0.12, y0), O(0.88, y0), O(0.88, y1), O(0.12, y1), K.glass, n);
    B.use('stone'); B.pat = -1; B.otri(P(0, 500.3), P(1, 500.3), F(m, 499.3, 0), K.trim, F.dir(0, -1, 0.3)); B.otri(P(0, 507.95), P(1, 507.95), F(m, 507.95, 0), K.trim, [0, 1, 0]); }
  railing(ctx, F, Q.map(([a, c]) => [a, c + 0.05]), 507.95, 0.95, K.iron, 0.16);
  // roofs of the street side: towers behind the big dormers, the tent roof over the bow window
  for (const t of T.towers) tower(ctx, F, t, -2.2, 2.05, 520.2);
  squareRoof(ctx, F, m, -2.6, [[2.0, 516.4], [1.7, 517.6], [0.9, 518.9], [0.08, 519.6]], K.zinc); if (near) spin(ctx, F, m, -2.6, [[0.08, 519.5], [0.22, 519.9], [0.05, 520.2], [0.03, 521.3]], K.zinc, 6);
  for (const x of T.axes) dormer(ctx, F, x, T.towers.some((t) => Math.abs(t - x) < 0.5) ? { w: 2.0, win: 1.1, eave: 515.3, top: 516.6 } : {});
  dormer(ctx, F, m, { w: 2.9, win: 1.7, sill: 512.1, head: 514.6, eave: 515.5, top: 516.6, back: 3.2, cols: 3, big: { w: 1.6, eye: 516.55, eave: 517.2, top: 518.3 } }); for (const x of [T.middle[0], T.middle[2]]) dormer(ctx, F, x, {});
  dormer(ctx, F, T.west[1], { w: 6.0, win: 3.4, sill: 511.9, head: 514.2, eave: 515.2, top: 517.0, back: 4, cols: 4, c: 0.1 }); dormer(ctx, F, T.west[3], {});
}

function cornerTower(ctx) { // round corner of Terreaux 10 with its dome; from the middle of the fifth of its eight sides on it stands in the house next door
  const { B, near } = ctx, F = frameOf(LINE.terreaux), t = MB.tower, top = MB.terreaux.westCornice, n = 8, V = Array.from({ length: n + 1 }, (_, i) => { const a = Math.PI * (0.5 + i / n); return [t.u + t.r * Math.cos(a), t.c + t.r * Math.sin(a)]; }); V[5] = [V[4][0] + 0.5 * (V[5][0] - V[4][0]), V[4][1] + 0.5 * (V[5][1] - V[4][1])];
  for (let i = 0; i < 5; i++) { const [q, p] = [V[i], V[i + 1]], L = Math.hypot(q[0] - p[0], q[1] - p[1]), a = F(p[0], 0, p[1]), b = F(q[0], 0, q[1]), G = frameOf(line([a[0], a[2]], [b[0], b[2]], 0)), odd = i % 2 === 1;
    B.home = true; wall(ctx, G, 0, L, MB.belt, top, UPPER, odd ? MB.floors.map(([y0, y1]) => ({ u: L / 2, w: 0.9, y0: y0 - 0.35, y1: y1 - 0.4, cols: 2, rows: 2, trimW: 0.12, depth: 0.2 })) : []); B.home = false; wall(ctx, G, 0, L, MB.base, MB.belt, GROUND, odd ? [{ u: L / 2, w: 1.0, y0: 494.2, y1: 496.7, cols: 1, rows: 1, trim: false, sill: false }] : []); }
  const front = [[t.u, 0], [MB.terreaux.westEnd, 0]]; wall(ctx, F, front[0][0], front[1][0], MB.base, top, UPPER, []);
  spin(ctx, F, t.u, t.c, [[t.r, top - 0.5], [t.r + 0.6, top - 0.05], [t.r + 0.6, top + 0.05], [t.r - 0.05, top + 0.08], [t.r - 0.05, 514.4], [t.r + 0.1, 514.5]], K.trim, 18, 'stone');
  spin(ctx, F, t.u, t.c, [[t.r + 0.05, 514.5], [t.r + 0.02, 516.2], [3.15, 518.2], [2.45, 520], [1.6, 521.2], [1.05, 521.9], [1.15, 522.1], [0.8, 522.3], [0.8, 523.9], [1.0, 524.05], [0.85, 524.7], [0.35, 525.4], [0.12, 525.9], [0.2, 526.3], [0.05, 526.7], [0.03, 528.9]], K.slate, 16);
  if (near) { B.use('glass'); B.pat = 0; for (const a of [0.3, 0.55, 0.8, 1.05, 1.3]) { const w = Math.PI * a, c = t.r + 0.08, q = (d, y) => F(t.u + c * Math.cos(w + d), y, t.c + c * Math.sin(w + d)); B.oquad(q(-0.13, 512.1), q(0.13, 512.1), q(0.13, 514), q(-0.13, 514), K.glass, F.dir(Math.cos(w), 0, Math.sin(w))); } }
}

function mauborget(ctx, start) {
  const { B, near } = ctx, F = frameOf(LINE.mauborget), M = MB.mauborget, ground = (u) => 494.95 + 0.053 * u;
  wing(ctx, F, start, M.party, M.axes, { ground, top: MB.cornice, door: [2], shopW: 2.7 });
  for (const y of [504.25, 507.9]) { balcony(ctx, F, M.balcony[0], M.balcony[1], y, 0.95, K.trim, null, 0.16); if (near) for (const u of [12.8, 15.3]) { B.use('stone'); B.pat = -1; box(B, F, u - 0.12, u + 0.12, y - 0.6, y - 0.18, 0, 0.7, K.trim, 'flrd'); } }
  for (const t of M.towers) tower(ctx, F, t, -2.2, 2.05, 520.2);
  for (const u of M.axes) dormer(ctx, F, u, u < 4 ? { w: 2.0, win: 1.1, eave: 515.3, top: 516.6 } : {});
  // number 4: one storey more, balconies one above the other over the covered way
  const rows = [...MB.floors, [511.9, 513.75]]; wing(ctx, F, M.party, M.end, M.upper, { ground, top: M.cornice, floors: rows, notch: M.passage, skipLow: [0], mezz: null, shopW: 2.9 }); through(B, F, M.passage, M.out);
  for (const y of [505.0, 508.0, 511.4]) balcony(ctx, F, 23.4, 26.4, y, 0.95, K.trim, null, 0.16);
  const up = M.cornice - MB.cornice, H = (u, y, c) => F(u, y + up, c); Object.assign(H, { o: F.o, t: F.t, n: F.n, dir: F.dir, inv: (p) => F.inv(p) });
  for (const u of M.upper.slice(1)) dormer(ctx, H, u, { eave: 514.45, head: 514.0, top: 514.95 }); dormer(ctx, H, M.upper[0], { w: 3.4, win: 1.8, eave: 514.9, top: 516.4, cols: 3 });
}

function roofs(ctx, cut) {
  const { B, near } = ctx, { terreaux: T, corner: C, mauborget: M } = LINE, P = MB.parapet, d = MB.depth, all = [{ P: T, a: MB.terreaux.from }, { P: C }, { P: M, b: MB.mauborget.party }], tri = [d.terreaux, d.corner, d.mauborget], R = MB.corner.roof;
  const west = [{ P: T, a: MB.terreaux.westEnd, b: MB.terreaux.from }], four = [{ P: M, a: MB.mauborget.party, b: MB.mauborget.end }], eave = (y, q) => [[0, y - 0.6], [0.55, y - 0.3], [0.9, y - 0.12], [0.9, y], [q, y + 0.03]];
  for (const [r, y, top] of [[all, MB.cornice, P], [west, MB.terreaux.westCornice, P - 0.2], [four, MB.mauborget.cornice, MB.mauborget.cornice + 0.45]]) { B.use('stone'); B.pat = -1; loft(B, r, eave(y, -0.02), K.trim, false); loft(B, r, [[-0.02, y], [-0.02, top - 0.12]], K.trim, false); B.use('paint'); loft(B, r, [[-0.02, top - 0.12], [0.1, top - 0.1], [0.1, top], [-0.5, top]], K.zinc, false); }
  if (near) for (const [F, a, b] of [[frameOf(T), MB.terreaux.from, cut[0]], [frameOf(M), cut[1], MB.mauborget.party]]) { B.F = F; B.use('stone'); B.pat = -1; for (let u = a + 0.6; u < b - 0.8; u += 1.05) box(B, F, u, u + 0.75, 512.3, 514.0, -0.02, 0.03, K.wall, 'f'); }
  B.use('paint'); B.pat = 0;
  loft(B, all, [[-0.5, P], [-1.7, 517.15], [-6.3, 518.0], [tri.map((v) => v + 0.2), 517.3], [tri.map((v) => v - 0.15), 517.1], [tri.map((v) => v - 0.15), 516.85]], [K.slate, K.metal, K.metal, K.zinc, K.zinc]);
  loft(B, west, [[-0.5, P - 0.2], [-1.6, 516.75], [-4.5, 517.3], [-10.8, 516.9]], [K.slate, K.metal, K.metal]);
  loft(B, four, [[-0.5, 515], [-1.5, 519.8], [-6.3, 521.0], [-8.4, 520.6]], [K.slate, K.metal, K.metal], true, K.wall);
  // walls to the court
  const far = { B, near: false, plain: -1 }, wl = { pat: -1, col: K.court, trim: null, bar: K.frame }, p = meet(T, d.terreaux, C, d.corner), q = meet(C, d.corner, M, d.mauborget), side = (a, b, y0, y1, n) => { const l = line(a, b, 0), G = frameOf(l), O = []; if (n) for (const f of [497.6, 501.2, 504.9, 508.6, 512.2]) if (f > y0 + 0.5) for (let i = 0; i < n; i++) O.push({ u: ((i + 0.5) * l.L) / n, w: 1.05, y0: f, y1: f + 2 }); wall(far, G, 0, l.L, y0, y1, wl, near ? O : []); };
  const { from, pier, out: [u0, u1, yo, co] } = MB.terreaux, rear = (u, c = co) => at(T, u, c); // the drive comes out under the house next door (its roof at the court is the surveyed one, eaves at 515)
  side(rear(u1, d.terreaux), rear(u1), MB.base, 517.2, 0); side(rear(u1), rear(from), yo, 517.2, 1); side(rear(from), rear(u0), yo, 515.1, 0); side(rear(u0), rear(pier), MB.base, 515.1, 0); side(rear(from), rear(from, -10.8), 514.4, 517.2, 0);
  side(p, at(T, u1, d.terreaux), MB.base, 517.2, 5); side(q, p, MB.base, 517.2, 3); side(at(M, MB.mauborget.party, d.mauborget), q, MB.base, 517.2, 5); side(at(M, MB.mauborget.out[0], d.mauborget), at(M, MB.mauborget.party, d.mauborget), MB.base, 514.3, 0);
  side(at(T, MB.terreaux.from, -10.8), at(T, MB.terreaux.westEnd - 1, -10.8), 500, 516.95, 0); { const { passage: [a, b, y] } = MB.mauborget, z = (u) => at(M, u, -8.4); side(z(MB.mauborget.end), z(b), 500, 520.6, 0); side(z(b), z(a), y, 520.6, 0); side(z(a), z(MB.mauborget.party), 500, 520.6, 0); }
  // pavilion over the corner front: steep slate, white edges, flat zinc top
  const F = frameOf(C), [a, b] = R.u, [e, f] = R.top, [c0, c1, c2] = R.c, up = [0, 1, 0]; B.F = F; B.use('paint');
  B.oquad(F(a, P, c0), F(b, P, c0), F(f, R.y - 0.25, c1), F(e, R.y - 0.25, c1), K.slate, F.dir(0, 0.4, 1)); for (const [m, n, s] of [[a, e, -1], [b, f, 1]]) B.oquad(F(m, P, c0), F(n, R.y - 0.25, c1), F(n, R.y - 0.25, c2), F(m, P, c2), K.slate, F.dir(s, 0.3, 0)); B.oquad(F(a, P, c2), F(b, P, c2), F(f, R.y - 0.25, c2), F(e, R.y - 0.25, c2), K.metal, F.dir(0, 0, -1));
  box(B, F, e - 0.12, f + 0.12, R.y - 0.27, R.y, c2 - 0.1, c1 + 0.12, K.zinc, 'fblrtd');
  if (near) { for (const [m, n] of [[a, e], [b, f]]) { const g = m < n ? 0.16 : -0.16; B.oquad(F(m, P, c0 + 0.03), F(m + g, P, c0 + 0.03), F(n + g, R.y - 0.25, c1 + 0.03), F(n, R.y - 0.25, c1 + 0.03), K.white, F.dir(0, 0.4, 1)); } for (const u of [7.1, 12.9]) { const y = 518.95, c = -2.35; box(B, F, u - 0.42, u + 0.42, y - 0.42, y + 0.42, c - 0.6, c + 0.22, K.zinc, 'flrt'); B.use('glass'); box(B, F, u - 0.22, u + 0.22, y - 0.22, y + 0.22, c, c + 0.23, K.glass, 'f'); B.use('paint'); } }
  for (const u of MB.corner.axes) dormer(ctx, F, u, { w: 3.0, win: 1.6, sill: 511.95, head: 514.75, eave: 515.4, top: 516.4, back: 2.4, cols: 3, big: { w: 1.5, eye: 516.6, eave: 517.2, top: 517.85 } });
  for (const u of [1.55, 7.12, 12.88, 18.6]) urn(ctx, F, u, 0.05, 514.75);
  B.F = F; B.use('paint'); B.pat = 0; for (const [m, n] of [[4.2, 9.6], [10.4, 15.6]]) { box(B, F, m, n, 517.6, 518.5, -12.4, c2, K.deck, 'blrt'); if (near) { railing(ctx, F, [[n, c2], [n, -12.4], [m, -12.4], [m, c2]], 518.5, 0.95, K.iron, 0.3); for (let i = 0; i < 4; i++) { const u = m + 0.6 + i * 1.4; B.use('paint'); box(B, F, u, u + 0.9, 518.5, 519.0 + 0.4 * hash(i, 3), -12.2, -11.7, K.leaf, 'fblrt'); } } }
  // chimneys and roof windows of the wings
  const G = frameOf(M), H = frameOf(T); for (const [g, u, c, y] of [[G, 13.5, -5.2, 519.5], [H, 25.5, -5.4, 519.2], [H, 10.9, -6, 519.4]]) { B.F = g; B.use('stone'); B.pat = -1; box(B, g, u - 0.35, u + 0.35, 516.9, y, c - 1.1, c + 1.1, K.brick, 'fblr'); box(B, g, u - 0.45, u + 0.45, y, y + 0.14, c - 1.2, c + 1.2, K.grey, 'fblrtd'); }
  if (near) for (const [g, us] of [[H, [8.2, 17.5, 21.5, 26.6, 30]], [G, [6.2, 9.6, 15.6, 18.6]]]) for (const u of us) { B.F = g; B.use('paint'); const y = (c) => 517.15 + ((-1.7 - c) * 0.85) / 4.6 + 0.09; B.oquad(g(u - 0.5, y(-2.2), -2.2), g(u + 0.5, y(-2.2), -2.2), g(u + 0.5, y(-3.6), -3.6), g(u - 0.5, y(-3.6), -3.6), K.white, up); B.use('glass'); B.pat = 0; B.oquad(g(u - 0.4, y(-2.3) + 0.02, -2.3), g(u + 0.4, y(-2.3) + 0.02, -2.3), g(u + 0.4, y(-3.5) + 0.02, -3.5), g(u - 0.4, y(-3.5) + 0.02, -3.5), K.glass, up); }
}

/** Eight-sided glass dome over the hall in the court. */
function dome({ B, near }) {
  const { at: [x, z], r, y } = MB.court, S = [[r, y[0]], [r, y[1]], [r * 0.6, y[2]], [r * 0.52, y[2] + 0.45], [0, y[3]]], p = (k, i, e = 0) => { const a = (i * Math.PI) / 4 + 0.39 - 0.32; return [x + (S[k][0] + e) * Math.cos(a), S[k][1] + e, z + (S[k][0] + e) * Math.sin(a)]; };
  B.F = null; B.pat = 0; for (let i = 0; i < 8; i++) { const a = ((i + 0.5) * Math.PI) / 4 + 0.07, w = [Math.cos(a), 1, Math.sin(a)]; for (let k = 0; k < 4; k++) { B.use(k === 0 || k === 2 ? 'paint' : 'glass'); B.oquad(p(k, i), p(k, i + 1), p(k + 1, i + 1), p(k + 1, i), k === 0 ? K.zinc : k === 2 ? K.metal : K.glass, w); }
    if (near) { B.use('paint'); for (const k of [1, 3]) for (const t of [0, 0.5]) { const m = (j) => { const q = p(k + j, i, 0.05), s = p(k + j, i + 1, 0.05); return q.map((v, h) => v + (s[h] - v) * t); }, q = m(0), s = m(1), n = [-Math.sin(a) * 0.05, 0, Math.cos(a) * 0.05], sh = (v, e) => v.map((c, h) => c + e * n[h]); B.oquad(sh(q, -1), sh(q, 1), sh(s, 1), sh(s, -1), K.zinc, w); } } }
}

export function buildMauborget(B, { lod }) {
  const ctx = { B, near: lod === 'near', plain: -1 }, { terreaux: T, corner: C, mauborget: M } = LINE, p = meet(T, 0, C, 0), q = meet(C, 0, M, 0), cut = [uOf(T, p), uOf(M, q)];
  cornerFront(ctx, uOf(C, p), uOf(C, q)); terreaux(ctx, cut[0]); mauborget(ctx, cut[1]); cornerTower(ctx); roofs(ctx, cut); dome(ctx); B.pat = 0;
}
