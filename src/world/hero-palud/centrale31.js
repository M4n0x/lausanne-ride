// Rue Centrale 31 (w29): the salmon coloured house of the thirties at the foot of the Escaliers des Grandes-Roches. Owner: hero-palud. Numbers and sources: centrale31-plan.js.
// Four floors over a row of shops: loggias and round balconies with a pale coping, windows in broad pale frames, a bay with groups of three; over them a terrace behind glass, the attic, a tiled roof. Behind it a wing with rows of windows round a court.
import earcut from 'earcut';
import { box, hash, rgb, subFrame, wallWithHoles } from './geom.js';
import { LOUVRE, SMOOTH, face } from './facade.js';
import { railing, wall } from './kit.js';
import { write, textWidth } from './capitole-text.js';
import { rod } from './mercerie.js';
import { CE, ceBow, ceEast, ceFrame, ceSide } from './centrale31-plan.js';

const K = {
  salmon: rgb('#d2af8b'), pale: rgb('#c9c7ba'), concrete: rgb('#bdbbae'), under: rgb('#b9b4a6'), frame: rgb('#e6e7e3'), iron: rgb('#2c2f30'), blind: rgb('#5d8570'), copper: rgb('#8f9897'), sheet: rgb('#808c88'), gravel: rgb('#757471'), tile: rgb('#554741'), slab: rgb('#9e9991'), glass: rgb('#6b5637'),
  black: rgb('#1d1e1f'), red: rgb('#b8292a'), letter: rgb('#eadfc4'), shade: rgb('#2b2f66'), fascia: rgb('#8d9296'), awning: rgb('#cfc6b0'), grey: rgb('#a09f98'), lamp: rgb('#e0a040'), plinth: rgb('#6f6e69'), dark: rgb('#26282a'), chimney: rgb('#a3988c'), box: rgb('#8b8e8d'),
};
const { y: Y, sills: SILLS, parapet: PA } = CE, W = { pat: SMOOTH, col: K.salmon, trim: K.frame, bar: K.frame, reveal: K.frame, c: 0 };
const part = (p, q, m) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [p[0] + ((q[0] - p[0]) * m) / l, p[1] + ((q[1] - p[1]) * m) / l]; }, piece = (i) => [CE.front[i], CE.front[i + 1]], on = (i, m) => part(...piece(i), m);

// ---- drawing
/** A profile [[d, y], …], from below, along a line [[u, c], …] of Q walked with the outside on the right hand: corners mitred, shallow ones smooth. caps: 'l', 'r' close its ends; flute: grooves upright. */
export function sweep({ B }, Q, P, prof, col, { mat = 'stone', pat = SMOOTH, closed = false, caps = '', flute = 0 } = {}) {
  const n = P.length, m = closed ? n : n - 1, S = Array.from({ length: m }, (_, i) => { const a = P[i], b = P[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(a[1] - b[1]) / l, (b[0] - a[0]) / l, l]; }), run = [0]; for (const s of S) run.push(run.at(-1) + s[2]);
  const J = P.map((_, i) => { const a = S[i - 1] ?? (closed ? S[m - 1] : S[i]), b = S[i] ?? S[i - 1], k = a[0] * b[0] + a[1] * b[1], l = Math.hypot(a[0] + b[0], a[1] + b[1]); return { m: [(a[0] + b[0]) / (1 + k), (a[1] + b[1]) / (1 + k)], n: k > 0.82 ? [(a[0] + b[0]) / l, (a[1] + b[1]) / l] : null }; });
  const { np, uvp } = B, V = (i, s, [d, y], [nd, ny], run_) => { const p = P[i % n], j = J[i % n], q = j.n ?? s, v = Q(p[0] + j.m[0] * d, y, p[1] + j.m[1] * d); v.n = Q.dir(q[0] * nd, ny, q[1] * nd); v.uv = flute ? [y * 0.2, run_ * flute] : [run_, y + d]; return v; };
  B.F = Q; B.use(mat); B.pat = mat === 'stone' ? pat : 0; B.np = (p) => p.n; B.uvp = (p) => p.uv;
  for (let k = 0; k + 1 < prof.length; k++) { const a = prof[k], b = prof[k + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), w = [(b[1] - a[1]) / l, (a[0] - b[0]) / l]; for (let i = 0; i < m; i++) B.quad(V(i, S[i], a, w, run[i]), V(i + 1, S[i], a, w, run[i + 1]), V(i + 1, S[i], b, w, run[i + 1]), V(i, S[i], b, w, run[i]), col); }
  B.np = np; B.uvp = uvp; const I = caps ? earcut(prof.flat()) : [];
  for (const [e, i, s] of [['l', 0, -1], ['r', n - 1, 1]]) if (caps.includes(e)) { const g = S[Math.min(i, m - 1)], at = ([d, y]) => Q(P[i][0] + g[0] * d, y, P[i][1] + g[1] * d); for (let k = 0; k < I.length; k += 3) B.otri(at(prof[I[k]]), at(prof[I[k + 1]]), at(prof[I[k + 2]]), col, Q.dir(g[1] * s, 0, -g[0] * s)); }
  B.pat = 0;
}
/** A level or sloping face over corners [u, y, c]; up: 1 seen from above, -1 from below. */
export function sheet({ B }, Q, P, col, { mat = 'stone', pat = SMOOTH, up = 1 } = {}) {
  B.F = Q; B.use(mat); B.pat = mat === 'stone' ? pat : 0; const I = earcut(P.flatMap((p) => [p[0], p[2]])); for (let i = 0; i < I.length; i += 3) B.otri(Q(...P[I[i]]), Q(...P[I[i + 1]]), Q(...P[I[i + 2]]), col, [0, up, 0]); B.pat = 0;
}
export const level = (ctx, Q, P, y, col, o) => sheet(ctx, Q, P.map((p) => [p[0], y, p[1]]), col, o);
const plain = (ctx, Q, u0, u1, y0, y1, c, col, pat = SMOOTH) => face(ctx, Q, u0, u1, y0, y1, c, col, pat);
export const paint = ({ B }, Q, u0, u1, y0, y1, c0, c1, col, faces = 'f', mat = 'paint') => { B.F = Q; B.use(mat); B.pat = 0; box(B, Q, u0, u1, y0, y1, c0, c1, col, faces); };

// ---- the floors over the shops
/** Windows with their slab, guard and here and there a blind let down. */
function dress(ctx, Q, u, w, s, h) {
  const { B, near } = ctx, [x, , z] = Q(u, 0, 0), k = hash(Math.round(x * 10), Math.round(z * 10), Math.round(s * 10));
  if (!near) { plain(ctx, Q, u - w / 2 - 0.17, u + w / 2 + 0.17, s - 0.12, s + h + 0.17, 0.015, K.frame); return; }
  B.F = Q; B.use('stone'); B.pat = SMOOTH; box(B, Q, u - w / 2 - 0.2, u + w / 2 + 0.2, s - 0.12, s, 0, 0.12, K.pale, 'flrtd'); B.pat = 0;
  railing(ctx, Q, [[u - w / 2 - 0.08, 0.02], [u - w / 2 - 0.08, 0.1], [u + w / 2 + 0.08, 0.1], [u + w / 2 + 0.08, 0.02]], s, 0.36, K.iron, 0.15);
  if (k < 0.4) face(ctx, Q, u - w / 2, u + w / 2, s + h - 0.25 - k, s + h, -0.07, K.blind, LOUVRE); else paint(ctx, Q, u - w / 2, u + w / 2, s + h - 0.07, s + h, -0.1, -0.05, K.dark, 'fd');
}
const tall = (u, w, s, h) => ({ u, w, y0: s, y1: s + h, cols: 2, rows: 1, depth: 0.24, trimW: 0.17, sill: false, head: true }), leaf = (u, s, w = 1.3) => ({ u, w, y0: s - PA.floor, y1: s + 1.7, cols: 2, rows: 1, depth: 0.14, trimW: 0.08, sill: false, head: true });
/** Wall of the upper floors from u0 to u1 with one window at u on every floor. */
function windowed(ctx, Q, u0, u1, y0, y1, u, w, h) { wall(ctx, Q, u0, u1, y0, y1, W, SILLS.map((s) => tall(u, w, s, h))); for (const s of SILLS) dress(ctx, Q, u, w, s, h); }

/** Parapet of a loggia or balcony along its outline: coping, two steps at its foot, floor, underside, low iron railing. The lowest is of concrete, with a band of flutes. */
function parapet(ctx, Q, bow, back, s, first) {
  const { near } = ctx, col = first ? K.concrete : K.salmon, f = (d, y) => [d, s + y];
  if (!near) { sweep(ctx, Q, bow, [f(0, -PA.foot), f(0, 0), f(-PA.thick, 0)], col); level(ctx, Q, [...bow, ...back], s - PA.foot, K.under, { up: -1 }); level(ctx, Q, [...bow, ...back], s - PA.floor, K.slab); return; }
  sweep(ctx, Q, bow, first ? [f(-0.06, -PA.foot), f(-0.06, -0.75), f(0, -0.75), f(0, -0.45), f(0.05, -0.43), f(0.05, -0.1)] : [f(-0.06, -PA.foot), f(-0.06, -0.74), f(-0.03, -0.74), f(-0.03, -0.64), f(0, -0.64), f(0, -0.1)], col);
  sweep(ctx, Q, bow, [f(first ? 0.05 : 0, -0.1), f(first ? 0.09 : 0.04, -0.1), f(first ? 0.09 : 0.04, 0), f(-PA.thick, 0)], K.pale); sweep(ctx, Q, bow, [f(-PA.thick, 0), f(-PA.thick, -PA.floor)], col);
  if (first) sweep(ctx, Q, bow, [f(0.004, -0.75), f(0.004, -0.45)], col, { pat: LOUVRE, flute: 4 });
  level(ctx, Q, [...bow, ...back], s - PA.foot, K.under, { up: -1 }); level(ctx, Q, [...bow, ...back], s - PA.floor, K.slab);
}
/** A line a little inside an outline that begins and ends at the wall. */
const inside = (P, d) => { const c = P.reduce((a, p) => a + p[0], 0) / P.length; return P.map(([u, w]) => [u + Math.sign(c - u) * Math.min(d, Math.abs(c - u)), Math.max(0, w - d)]); };

function floors(ctx, F) {
  const { B, near } = ctx, n = near ? 5 : 2, top = Y.wall - 0.05, y0 = Y.slab[0], L = CE.loggia, sideOf = (i) => ceSide(F, piece(i));
  for (const [i, u, w] of CE.windows) { const [Q, l] = sideOf(i); windowed(ctx, Q, i ? 0 : 0.3, l, y0, i ? top : Y.attic, u, w, 1.7); }
  sweep(ctx, F, CE.corner, [[0, y0], [0, Y.attic]], K.salmon);
  for (const i of [7, 8]) { const [Q, l] = sideOf(i); wall(ctx, Q, 0, l, y0, top, W); }
  for (const [i, a, b] of CE.bays) {
    const [Q, l] = sideOf(i), back = [[b, -L.deep], [a, -L.deep]]; wall(ctx, Q, 0, a, y0, top, W); wall(ctx, Q, b, l, y0, top, W);
    wall(ctx, Q, a, b, y0, top, { ...W, c: -L.deep }, SILLS.flatMap((s) => [0.27, 0.73].map((k) => leaf(a + (b - a) * k, s))));
    B.F = Q; B.use('stone'); B.pat = SMOOTH; for (const [u, e] of [[a, 1], [b, -1]]) B.oquad(Q(u, y0, 0), Q(u, y0, -L.deep), Q(u, top, -L.deep), Q(u, top, 0), K.salmon, Q.dir(e, 0, 0)); B.pat = 0;
    for (const [k, s] of SILLS.entries()) { const bow = ceBow(a, b, L.out, [L.round, L.round], 0, 0, n); parapet(ctx, Q, bow, back, s, !k); if (near) railing(ctx, Q, inside(ceBow(a, b, L.out, [L.round, L.round], 0, 0, 3), 0.06), s, PA.rail, K.iron, 0.2); }
    level(ctx, Q, [[a, 0], [b, 0], ...back], top, K.under, { up: -1 });
  }
}

/** The east side of the main house: pilaster, balconies, bay with groups of three windows, last window. */
function east(ctx, F) {
  const { B, near } = ctx, [Q] = ceSide(F, CE.east), top = Y.wall - 0.05, { s: [a, b], out, round: r } = CE.balcony, V = CE.bay, y0 = Y.slab[0], col = K.salmon, [p, , q] = Q.inv(F(CE.front.at(-1)[0], 0, CE.front.at(-1)[1]));
  B.F = Q; B.use('stone'); B.pat = SMOOTH; B.oquad(Q(p, y0, q), Q(a, y0, 0), Q(a, top, 0), Q(p, top, q), col, Q.dir(1, 0, 0.3)); B.oquad(Q(V.s[0], V.foot, 0), Q(V.s[0], V.foot, V.out), Q(V.s[0], top, V.out), Q(V.s[0], top, 0), col, Q.dir(-1, 0, 0)); B.oquad(Q(V.s[1], V.foot, V.out), Q(V.s[1], V.foot, 0), Q(V.s[1], top, 0), Q(V.s[1], top, V.out), col, Q.dir(1, 0, 0));
  wall(ctx, Q, a, b, y0, top, W, SILLS.flatMap((s) => [1.35, 3.55].map((u) => leaf(u, s))));
  for (const [k, s] of SILLS.entries()) { parapet(ctx, Q, ceBow(a, b, out, r, q, V.out, near ? 7 : 3), [[b, 0], [a, 0]], s, !k); if (near) railing(ctx, Q, inside(ceBow(a, b, out, r, q, V.out, 4), 0.06), s, PA.rail, K.iron, 0.2); }
  // the bay: a pale panel with three small windows on every floor
  const S = subFrame(Q, V.s[0], V.out, 1, 0), l = V.s[1] - V.s[0], [f0, f1, h] = V.frame, rows = V.sills.map((s) => [[f0, s - 0.1], [f1, s - 0.1], [f1, s + h + 0.1], [f0, s + h + 0.1]]); B.F = S; B.use('stone'); B.pat = SMOOTH;
  wallWithHoles(B, S, 0, l, V.foot, top, 0, near ? rows : [], col, { depth: 0 }); B.pat = 0; level(ctx, S, [[0, 0], [l, 0], [l, -V.out], [0, -V.out]], V.foot, K.under, { up: -1 });
  for (const s of V.sills) { wall(ctx, S, f0, f1, s - 0.1, s + h + 0.1, { ...W, col: K.frame, trim: null, c: 0.05 }, V.at.map((u) => ({ u, w: V.w, y0: s, y1: s + h, cols: 1, rows: 1, depth: 0.2, trim: false, sill: false }))); if (near) { B.F = S; B.use('stone'); B.pat = SMOOTH; box(B, S, f0, f1, s - 0.1, s + h + 0.1, -0.2, 0.05, K.frame, 'lrtd'); box(B, S, f0 - 0.04, f1 + 0.04, s - 0.16, s - 0.1, 0, 0.1, K.pale, 'flrtd'); B.pat = 0; } }
  windowed(ctx, Q, V.s[1], CE.end, y0, top, CE.french[0], CE.french[1], CE.french[2]);
}

/** Bands along the whole front: slab over the shops, string course under the fourth floor, edge of the terrace. */
function bands(ctx, F) {
  const { near } = ctx, P = CE.front, [A, C, D] = CE.bays, E = (s, d) => ceEast(s, d), V = CE.bay, o = { caps: near ? 'lr' : '' };
  const free = [[...CE.corner, P[1], on(1, A[1])], [on(1, A[2]), P[2], P[3], on(3, C[1])], [on(3, C[2]), P[4], P[5], on(5, D[1])], [on(5, D[2]), ...P.slice(6)]], [y0, y1, y2] = Y.slab;
  for (const L of free) {
    sweep(ctx, F, L, near ? [[0, y0], [0.02, y0], [0.02, y1], [0.1, y1 + 0.02], [0.1, y2 - 0.1], [0.14, y2 - 0.1], [0.14, y2], [0, y2]] : [[0.05, y0], [0.1, y2], [0, y2]], K.concrete, o); if (near) sweep(ctx, F, L, [[0.024, y0], [0.024, y1]], K.concrete, { pat: LOUVRE, flute: 4 });
    if (near) sweep(ctx, F, L, [[0, SILLS[3] - 0.12], [0.1, SILLS[3] - 0.12], [0.1, SILLS[3]], [0, SILLS[3]]], K.pale, o);
  }
  if (near) sweep(ctx, F, [E(V.s[0], V.out), E(V.s[1], V.out), E(V.s[1], 0), E(CE.end, 0)], [[0, SILLS[3] - 0.12], [0.1, SILLS[3] - 0.12], [0.1, SILLS[3]], [0, SILLS[3]]], K.pale, o);
  // edge of the terrace, its floor, the railing of brown glass
  const edge = [[148.95, -756.3], ...P.slice(2), E(V.s[0], 0), E(V.s[0], V.out), E(V.s[1], V.out), E(V.s[1], 0), E(CE.end, 0)], [e0, e1] = Y.edge;
  sweep(ctx, F, edge, near ? [[0, 508.95], [0.1, 509], [0.13, 509.1], [0.28, 509.17], [0.32, 509.26], [0.45, e0], [0.45, e1], [0, e1], [0, Y.terrace - 0.01]] : [[0, 508.95], [0.13, 509.1], [0.45, e0], [0.45, e1], [0, e1]], K.salmon, { caps: 'lr' });
  level(ctx, F, [...edge, CE.attic[3], CE.attic[2], CE.attic[1], CE.attic[0]], Y.terrace, K.slab);
  for (const [L, d] of [[[[149.02, -756.34], ...P.slice(2)], -0.06], [[E(0.2, 0), E(CE.end - 0.1, 0)], -0.2]]) rails(ctx, F, L, d);
}
/** Railing of the terrace: low kerb, panes between flat posts, a dark handrail. */
function rails(ctx, F, L, d) {
  const { B, near } = ctx; sweep(ctx, F, L, [[d + 0.05, Y.terrace], [d + 0.05, Y.terrace + 0.12], [d - 0.05, Y.terrace + 0.12], [d - 0.05, Y.terrace]], K.pale);
  sweep(ctx, F, L, [[d, Y.terrace + 0.12], [d, Y.rail - 0.09]], K.glass, { mat: near ? 'pane' : 'paint' }); sweep(ctx, F, L, [[d + 0.04, Y.rail - 0.09], [d + 0.04, Y.rail], [d - 0.04, Y.rail], [d - 0.04, Y.rail - 0.09]], K.iron, { mat: 'paint' });
  if (near) for (let i = 0; i + 1 < L.length; i++) { const [Q, l] = ceSide(F, [L[i], L[i + 1]]), n = Math.max(1, Math.round(l / 1.5)); for (let k = i ? 1 : 0; k <= n; k++) paint(ctx, Q, (l * k) / n - 0.025, (l * k) / n + 0.025, Y.terrace + 0.1, Y.rail - 0.05, d - 0.03, d + 0.03, K.iron, 'fblr'); } B.pat = 0;
}

// ---- attic and roof
function attic(ctx, F) {
  const { near } = ctx, w = (u, b) => ({ u, w: b, y0: 510.1, y1: 511.45, cols: b > 1.5 ? 3 : 2, rows: 1, depth: 0.16, trimW: 0.1, sill: false, head: true }), [a0, a1, a2, a3] = CE.attic, T = CE.turret, y = [Y.terrace, Y.attic];
  for (const [p, q, ops] of [[T[0], T[1], []], [T[1], T[2], []], [a0, a1, [w(2.3, 1.6), w(5.9, 1.6)]], [a1, a2, [w(2.6, 1.6), w(6, 1.3), w(9.2, 1.6)]], [a2, a3, [w(4.09, 1.3), w(6.89, 2)]]]) { const [Q, l] = ceSide(F, [p, q]); wall(ctx, Q, 0, l, ...y, W, ops); }
  const [Q] = ceSide(F, piece(0)); wall(ctx, subFrame(Q, 0, 0.005, 1, 0), 0.75, 1.95, 510, 511.6, W, [{ u: 1.35, w: 1.1, y0: 510.2, y1: 511.45, cols: 2, rows: 1, depth: 0.2, trimW: 0.1, sill: false, head: true }]);
  // the backs: over the wing, over the low terrace, down to the court; the side of number 29
  const N = CE.north, foot = [CE.wing.top, CE.low.y, Y.foot, Y.foot];
  N.slice(1).forEach((q, i) => { const p = N[i], [R, l] = ceSide(F, [p, q]), c = i ? 0 : Math.hypot(a3[0] - p[0], a3[1] - p[1]); if (!i) wall(ctx, R, 0, c, foot[0], Y.terrace + 0.12, W); const m = Math.max(1, Math.floor((l - c) / 2.6)); wall(ctx, R, c, l, i ? Y.foot : foot[i], Y.attic, W, SILLS.filter((s) => s > foot[i] + 0.4).concat(i > 1 ? [495.3] : [], near ? [510] : []).flatMap((s) => Array.from({ length: m }, (_, k) => ({ u: c + ((l - c) * (k + 0.5)) / m, w: 1.05, y0: s + 0.1, y1: s + 1.45, cols: 2, rows: 1, depth: 0.16, trimW: 0.1, sill: false, head: true })))); });
  const [R, l] = ceSide(F, CE.west); wall(ctx, R, 0, l, Y.foot, Y.attic, W);
}

function roof(ctx, F) {
  const { B, near } = ctx, R = CE.roof, faces = [['V', 'SJ', 'AS', 'A', 'R'], ['SJ', 'SE', 'B', 'AS'], ['NJ', 'NW', 'A', 'AN'], ['NE', 'NJ', 'AN', 'B'], ['NW', 'Ta', 'P', 'R', 'A'], ['SE', 'NE', 'B'], ['V', 'R', 'P', 'T1'], ['Ta', 'Tb', 'P'], ['Tb', 'Tc', 'P'], ['Tc', 'T1', 'P'], ['A', 'AS', 'B', 'AN']].map((f) => f.map((k) => R[k])), tri = [];
  for (const P of faces) { sheet(ctx, F, P, K.tile, { mat: 'roof' }); const I = earcut(P.flatMap((p) => [p[0], p[2]])); for (let i = 0; i < I.length; i += 3) tri.push([P[I[i]], P[I[i + 1]], P[I[i + 2]]]); }
  /** Height and slope [y, dy/dx, dy/dz] of the tiles at a place. */
  const tiles = (x, z) => { for (const [a, b, c] of tri) { const d = (b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2]), v = ((x - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (z - a[2])) / d, w = ((b[0] - a[0]) * (z - a[2]) - (x - a[0]) * (b[2] - a[2])) / d; if (v < -1e-6 || w < -1e-6 || v + w > 1 + 1e-6) continue; return [a[1] + v * (b[1] - a[1]) + w * (c[1] - a[1]), ((b[1] - a[1]) * (c[2] - a[2]) - (c[1] - a[1]) * (b[2] - a[2])) / d, ((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / d]; } return [R.A[1], 0, 0]; };
  const at = (k) => [R[k][0], R[k][2]], eaves = ['Ta', 'Tb', 'Tc', 'T1', 'V', 'SJ', 'SE', 'NE', 'NJ', 'NW'].map(at), [w0, w1] = CE.west;
  sweep(ctx, F, eaves, near ? [[-0.25, 511.74], [-0.1, 511.8], [-0.06, 511.92], [0.1, 512], [0.14, 512.1], [0.38, 512.16]] : [[-0.25, 511.74], [0.38, 512.16]], K.pale, { caps: 'lr' }); sweep(ctx, F, eaves, near ? [[0.38, 512.16], [0.42, 512.2], [0.42, 512.36], [0.05, 512.33]] : [[0.38, 512.16], [0.42, 512.36], [0.05, 512.33]], K.copper, { mat: 'paint' });
  // towards number 29 no gutter: the edge of the tiles over the party wall, sheet on what the wall is wider
  sweep(ctx, F, [at('NW'), at('Ta')], [[-0.45, 511.74], [0, 511.74], [0, 512.33]], K.pale); sheet(ctx, F, [[w0[0], 511.76, w0[1]], [R.NW[0], 511.76, w0[1]], [w1[0], 511.76, w1[1]]], K.copper, { mat: 'paint' });
  // light well of green sheet on the south slope, the box of the lift on the north
  const C = CE.flat, skirt = (P, tops, col) => P.forEach((p, i) => { const j = (i + 1) % P.length, q = P[j], lo = (v) => tiles(...v)[0] - 0.25, [Q] = ceSide(F, [p, q]); B.F = Q; B.use('paint'); B.pat = 0; B.quad(F(p[0], lo(p), p[1]), F(q[0], lo(q), q[1]), F(q[0], tops[j], q[1]), F(p[0], tops[i], p[1]), col); });
  sheet(ctx, F, C, K.sheet, { mat: 'paint' }); skirt(C.map((p) => [p[0], p[2]]), C.map((p) => p[1]), K.sheet); level(ctx, F, CE.block, CE.blockTop, K.box); skirt(CE.block, CE.block.map(() => CE.blockTop), K.box);
  for (const [x0, x1, z0, z1, top] of CE.chimneys) { B.F = F; B.use('stone'); B.pat = SMOOTH; const lo = Math.min(...[[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map((p) => tiles(...p)[0])) - 0.2; box(B, F, x0, x1, lo, top - 0.1, z0, z1, K.chimney, 'fblr'); box(B, F, x0 - 0.05, x1 + 0.05, top - 0.1, top, z0 - 0.05, z1 + 0.05, K.pale, near ? 'fblrtd' : 'fblrt'); B.pat = 0; }
  if (!near) return;
  for (const [[x, z, top], r] of [[CE.fan, 0.28], [CE.flue, 0.11]]) { const lo = tiles(x, z)[0] - 0.2; rod(ctx, F, [x, lo, z], [x, top, z], r, K.box); paint(ctx, F, x - r * 1.5, x + r * 1.5, top - 0.06, top + 0.02, z - r * 1.5, z + r * 1.5, K.box, 'fblrtd'); }
  for (const [x, z] of CE.lights) { // roof windows in their slope
    const [y, gx, gz] = tiles(x, z), g = Math.hypot(gx, gz) || 1, a = [-gz / g, gx / g], b = [-gx / g, -gz / g], n = [-gx, 1, -gz], at = (s, t, h) => { const p = [x + a[0] * s + b[0] * t, z + a[1] * s + b[1] * t]; return F(p[0] + n[0] * h, y + gx * (p[0] - x) + gz * (p[1] - z) + h, p[1] + n[2] * h); };
    B.F = F; B.use('paint'); const O = [[-0.42, -0.55], [0.42, -0.55], [0.42, 0.55], [-0.42, 0.55]]; B.oquad(...O.map(([s, t]) => at(s, t, 0.09)), K.dark, n); O.forEach((p, i) => { const q = O[(i + 1) % 4]; B.oquad(at(...p, 0), at(...q, 0), at(...q, 0.09), at(...p, 0.09), K.dark, [p[0] + q[0], 0.2, p[1] + q[1]]); }); B.use('glass'); B.pat = 0; B.oquad(...O.map(([s, t]) => at(s * 0.82, t * 0.86, 0.1)), rgb('#2a3a44'), n);
  }
}

// ---- the wing round the court
/** Rows of windows between pale piers on one side: units [from, to] of four casements over fixed panes. */
function rows(ctx, Q, l, y0, units, dy = 0) {
  const { B, near } = ctx, g = CE.wing, a = units[0][0] - 0.15, b = units.at(-1)[1] + 0.15, top = g.top; B.F = Q; B.use('stone'); B.pat = SMOOTH;
  const R = g.rows.map(([s, h]) => [s + dy - 0.12, h + dy + 0.12]); wallWithHoles(B, Q, l[0], l[1], y0, top, 0, R.map(([s, h]) => [[a, s], [b, s], [b, h], [a, h]]), K.salmon, { depth: 0 }); B.pat = 0;
  for (const [s, h] of R) {
    const ops = units.map(([p, q]) => ({ u: (p + q) / 2, w: q - p, y0: s + 0.12, y1: h - 0.12, cols: 4, rows: 1, depth: 0.2, trim: false, sill: false, head: true })); wall(ctx, Q, a, b, s, h, { ...W, col: K.frame, trim: null, c: near ? 0.03 : 0 }, ops);
    if (near) { for (const [p, q] of units) paint(ctx, Q, p, q, s + 0.12 + (h - s - 0.24) * 0.72 - 0.035, s + 0.12 + (h - s - 0.24) * 0.72 + 0.035, -0.17, -0.12, K.frame, 'ftd'); B.F = Q; B.use('stone'); B.pat = SMOOTH; box(B, Q, a, b, s, h, -0.2, 0.03, K.frame, 'lrtd'); box(B, Q, a - 0.05, b + 0.05, s - 0.07, s, 0, 0.09, K.pale, 'flrtd'); B.pat = 0; }
  }
}
function wing(ctx, F) {
  const g = CE.wing, U = g.units, X = CE.eastShops, { B, near } = ctx, top = g.top;
  { const [Q] = ceSide(F, CE.east), end = 28.6; rows(ctx, Q, [CE.end, end], g.grey, U.east);
    // its foot: grey plaster with a door, a hatch, two lamps and low windows
    const [d0, d1, dy] = X.entrance, [h0, h1, hy0, hy1] = X.hatch, low = X.low.flatMap(([u, w]) => [[493.5, 494.5], [495.4, 496.9]].map(([y0, y1]) => ({ u, w, y0, y1, cols: 4, rows: 1, depth: 0.18, trimW: 0.06, sill: false, head: true })));
    wall(ctx, Q, CE.end, end, Y.foot, g.grey, { ...W, col: K.grey }, [{ u: (d0 + d1) / 2, w: d1 - d0, y0: 491.9, y1: dy, kind: 'door', leaf: K.dark, panes: 1, depth: 0.45, trim: false, bar: K.black }, { u: (h0 + h1) / 2, w: h1 - h0, y0: hy0, y1: hy1, kind: 'dark', depth: 0.5, trim: false }, ...low]);
    for (const [u0, u1, y] of X.lamps) paint(ctx, Q, u0, u1, y - 0.05, y + 0.05, -0.35, near ? -0.2 : 0.04, K.lamp, 'fdt', 'neon'); if (near) sweep(ctx, Q, [[CE.end, 0], [end, 0]], [[0, g.grey - 0.06], [0.05, g.grey - 0.06], [0.05, g.grey], [0, g.grey]], K.pale, { caps: 'r' }); }
  for (const [k, side, foot] of [['north', g.north, Y.foot], ['courtN', g.courtN, Y.foot], ['courtE', g.courtE, Y.foot]]) { const [Q, l] = ceSide(F, side); rows(ctx, Q, [0, l], foot, U[k]); }
  { const [Q, l] = ceSide(F, g.west); wall(ctx, Q, 0, l, Y.foot, top, W); } for (const s of [g.south, g.step]) { const [Q, l] = ceSide(F, s); wall(ctx, Q, 0, l, CE.low.y, top, W, l > 3 ? [{ u: l / 2, w: 1.1, y0: CE.low.y + 0.1, y1: CE.low.y + 2.3, cols: 2, rows: 1, depth: 0.16, trimW: 0.08, sill: false, head: true }] : []); }
  const ring = [ceEast(CE.end, 0), ceEast(28.6, 0), g.north[1], g.west[1], g.courtN[1], g.courtE[1], g.south[1], g.step[1]]; level(ctx, F, ring, top, K.gravel);
  sweep(ctx, F, ring, near ? [[0, top - 0.16], [0.07, top - 0.16], [0.07, g.edge], [-0.24, g.edge], [-0.24, top]] : [[0.05, top - 0.16], [0.05, g.edge], [-0.2, g.edge]], K.copper, { mat: 'paint' });
  { const { ring: O, y, bow } = CE.low, [Q, l] = ceSide(F, [O[3], O[0]]); level(ctx, F, O, y, K.slab); wall(ctx, Q, 0, l, Y.foot, y - 0.02, W); level(ctx, F, bow, y, K.slab); level(ctx, F, bow, y - 0.22, K.under, { up: -1 }); sweep(ctx, F, bow, [[0, y - 0.22], [0, y]], K.pale); if (near) railing(ctx, F, bow, y, 0.9, K.iron, 0.14); } B.pat = 0;
}

// ---- shops
function shops(ctx, F) {
  const { B, near } = ctx, S = CE.shops, [m0, m1] = CE.mezzanine, [b0, b1] = CE.board, P = S.at, soffit = Y.slab[0], pier = 0.17;
  for (let i = 0; i + 1 < P.length; i++) {
    const [Q, l] = ceSide(F, [P[i], P[i + 1]]), foot = S.plinth[i], head = S.head[i], last = i === P.length - 2, u0 = pier, u1 = l - (last ? 0.05 : pier), D = S.doors[i], from = D ? D[1] + 0.08 : u0, frame = { trim: false, sill: false, bar: K.black, rows: 1, barW: 0.035, head: true };
    // pale stone from pier to pier; openings of the shop, of a door set back, of the low floor over them
    const shop = last || !D ? [{ ...frame, u: (from + u1) / 2, w: u1 - from, y0: foot, y1: head, depth: 0.06, cols: last ? 1 : 3 }] : [], door = D ? [{ ...frame, u: (D[0] + D[1]) / 2, w: D[1] - D[0], y0: D[3], y1: head, depth: D[2], kind: 'door', leaf: K.dark, panes: 1 }] : [];
    wall(ctx, Q, 0, l, Y.foot, soffit, { ...W, col: K.concrete, reveal: last ? K.black : K.concrete, trim: null }, [...shop, ...door, { u: (u0 + u1) / 2, w: u1 - u0, y0: m0, y1: m1, trim: false, sill: false, depth: 0.12, cols: 4, rows: 1, head: true }]);
    if (shop.length) paint(ctx, Q, from, u1, Y.foot, foot, 0, 0.03, K.plinth, 'fltr', 'stone');
    if (near) { paint(ctx, Q, u0, u1, m0 + 0.36, m0 + 0.42, -0.1, -0.05, K.frame, 'ftd'); B.F = Q; B.use('stone'); B.pat = SMOOTH; box(B, Q, 0, l, CE.sill - 0.13, CE.sill, 0, 0.16, K.pale, 'fdtr'); B.pat = 0; }
    const other = CE.boards.others.find(([k]) => k === i)?.[1]; if (last) sign(ctx, Q, ...CE.boards.south, [b0, b1], true); else { paint(ctx, Q, u0, u1, b0, b1, 0, 0.05, K.fascia, near ? 'flrtd' : 'f'); if (other) sign(ctx, Q, other, u0, u1, [b0, b1], false); }
    const w = S.awnings[i]; if (w) { const [y0, out, y1] = w, a = 0.06; B.F = Q; B.use('paint'); B.oquad(Q(u0, y0, a), Q(u1, y0, a), Q(u1, y1, out), Q(u0, y1, out), K.awning, Q.dir(0, 1, 0.4)); B.oquad(Q(u0, y1, out), Q(u1, y1, out), Q(u1, y1 - 0.16, out), Q(u0, y1 - 0.16, out), K.awning, Q.dir(0, 0, 1)); if (near) { rod(ctx, Q, [u0, y1, out], [u1, y1, out], 0.025, K.frame); for (const u of [u0 + 0.12, u1 - 0.12]) rod(ctx, Q, [u, y1 - 0.25, 0.05], [u, y1 - 0.01, out - 0.02], 0.016, K.frame); } }
  }
  // underside of the first floor before and over the shops
  level(ctx, F, [...CE.corner, ...CE.front.slice(1), ceEast(CE.pillarEnd, CE.set), ...P.slice().reverse()], soffit, K.under, { up: -1 });
  // the pillar at the corner, then the east side of the shops up to the wing
  const [pa, pb] = CE.pillar, [Q] = ceSide(F, CE.east), [p, , q] = Q.inv(F(pb[0], 0, pb[1])), e = CE.pillarEnd, g = CE.set, X = CE.eastShops, y0 = Y.foot; B.F = Q; B.use('stone'); B.pat = SMOOTH;
  const L = [pa, pb, ceEast(0, q), ceEast(e, 0), ceEast(e, g)]; sweep(ctx, F, L, [[0, y0], [0, soffit]], K.concrete); if (near) for (let y = 491.9; y < 497; y += 0.95) sweep(ctx, F, L.slice(0, 4), [[0.004, y], [0.004, y + 0.018]], K.plinth, { mat: 'paint' });
  const D = X.door, wins = [...X.windows.map(([a, b]) => [a + 0.12, b - 0.12])], cut = wins.flatMap(([a, b]) => (D[0] > a - 0.2 && D[0] < b ? [[D[1] + 0.06, b]] : [[a, b]])), H = S.head.at(-1) - 0.05, T = subFrame(Q, 0, g, 1, 0);
  wall(ctx, T, e, CE.end, y0, soffit, { ...W, col: K.concrete, reveal: K.black, trim: null }, [...cut.map(([a, b]) => ({ u: (a + b) / 2, w: b - a, y0: 492.05, y1: H, trim: false, sill: false, depth: 0.12, bar: K.black, head: true, rows: 1, cols: b - a > 3 ? 3 : 1, barW: 0.035 })), { u: (D[0] + D[1]) / 2, w: D[1] - D[0], y0: 491.75, y1: H, kind: 'door', leaf: K.dark, panes: 1, depth: 0.12, bar: K.black, trim: false }, ...X.windows.map(([a, b]) => ({ u: (a + b) / 2, w: b - a - 0.24, y0: m0, y1: m1, trim: false, sill: false, depth: 0.12, cols: Math.round((b - a) / 0.9), rows: 1, head: true }))]);
  if (near) { B.F = T; B.use('stone'); B.pat = SMOOTH; box(B, T, e, CE.end, CE.sill - 0.13, CE.sill, 0, 0.16, K.pale, 'frdt'); B.pat = 0; for (const [a, b] of X.windows) paint(ctx, T, a + 0.12, b - 0.12, m0 + 0.36, m0 + 0.42, -0.1, -0.05, K.frame, 'ftd'); }
  for (const [text, a, b] of CE.boards.east) sign(ctx, T, text, a - 0.15, b + 0.15, [b0, b1], true); level(ctx, Q, [[p, q], [e, 0.001], [CE.end, 0.001], [CE.end, g], [e, g]], soffit, K.under, { up: -1 });
}
/** The name over a shop: cream letters with a blue shadow on red, or plain dark ones on the metal. */
function sign(ctx, Q, text, a, b, [y0, y1], red) {
  const { B, near } = ctx, h = (y1 - y0) * (red ? 0.62 : 0.5), k = Math.min(red ? 9 : 1.6, (b - a - 0.3) / textWidth(text, h)), m = (a + b) / 2, y = y0 + (y1 - y0 - h) / 2, S = Object.assign((u, v, c) => Q(m + (u - m) * k, v, c), { dir: Q.dir });
  if (red) paint(ctx, Q, a, b, y0, y1, 0, 0.06, K.red, 'flrtd'); B.F = Q; B.use('paint'); B.pat = 0; if (red && near) write(B, S, text, m + 0.018 / k, y - 0.018, h, 0.066, K.shade, h * 0.2, true); write(B, S, text, m, y, h, red ? 0.072 : 0.056, red ? K.letter : K.dark, h * (red ? 0.19 : 0.14), true);
}

export function buildCentrale31(B, { lod }) {
  const F = ceFrame(), ctx = { B, near: lod === 'near', plain: SMOOTH };
  floors(ctx, F); east(ctx, F); bands(ctx, F); attic(ctx, F); roof(ctx, F); wing(ctx, F); shops(ctx, F); B.F = F; B.pat = 0;
}
