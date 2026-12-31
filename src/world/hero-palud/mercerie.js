// The old hospital at the Rue Mercerie 24 (1766-71, today the Gymnase de la Mercerie; w28): three wings of molasse round a court that is open to the street. Owner: hero-palud.
// Giant pilasters over three storeys, round shafts in the corners, a rusticated storey with seven round niches to the south, a limestone plinth and a gate with a gilded fence to the north.
// Plan and heights: mercerie-plan.js; roof, dormers, bell: mercerie-roof.js; test: test/mercerie.test.js. ctx = { B, near }, frames as in geom.js.
import { box, revolve, rgb, planeFan, archOutline, wallWithHoles, bandAlong, makeFrame, subFrame } from './geom.js';
import { wall, railing } from './kit.js';
import { rectRing } from './fronts.js';
import { MC, mcFrame, mcSides, mcSteps } from './mercerie-plan.js';
import { hospitalRoof } from './mercerie-roof.js';

export { mcFrame, mcAt, mcColliders } from './mercerie-plan.js';
export const mcHide = () => [rectRing(mcFrame(), [-16.75, 20.95, -15.65, 16.95])];

const Y = MC.y, R = MC.round, BLOCKS = 14, GRAIN = 14.3, BANDS = 15, RUBBLE = 17, SMOOTH = -1;
export const K = {
  stone: rgb('#b0a489'), trim: rgb('#b9ae95'), base: rgb('#b4a383'), lime: rgb('#9c9b94'), rough: rgb('#a7a297'), dark: rgb('#5d5a52'), lead: rgb('#35312e'), copper: rgb('#8b9d95'), patina: rgb('#8fb3ad'),
  iron: rgb('#27312f'), gold: rgb('#d8a336'), white: rgb('#e4e4de'), red: rgb('#74201a'), black: rgb('#141516'), oak: rgb('#4c3a2c'), brown: rgb('#33291f'), tile: rgb('#926d59'), plaster: rgb('#8b8171'), slot: rgb('#6b614d'), teal: rgb('#26393d'),
  blue: rgb('#2a63a8'), poster: rgb('#b3262a'), sheet: rgb('#cfd6d2'), grey: rgb('#7f8a8e'),
};
const WALL = { pat: BLOCKS, col: K.stone, trim: K.trim, bar: K.white, reveal: K.trim };
/** The frame of a front, d further out. */
const ahead = (Q, d) => { const [x, , z] = Q(0, 0, d); return makeFrame([x, z], Q.t, Q.n); };
const cut = (P, near, keep) => (near ? P : keep.map((i) => P[i < 0 ? P.length + i : i]));

/**
 * Moulding along a front, mitred where it runs round a corner: profile [[before the wall, height], …] from below. `s`: [from, to], `k`: +1 / -1 / 0 how its two ends follow a corner
 * (outer, inner, none), `cap`: ends closed.
 */
function mould({ B }, F, P, col, { s, k = [0, 0], cap = false, pat = GRAIN } = {}) {
  B.F = F; B.use('stone'); B.pat = pat; const at = ([d, y], e) => F(e ? s[1] + k[1] * d : s[0] - k[0] * d, y, d);
  for (let i = 0; i + 1 < P.length; i++) B.quad(at(P[i], 0), at(P[i], 1), at(P[i + 1], 1), at(P[i + 1], 0), col);
  if (cap) for (const e of [0, 1]) if (!k[e]) for (let i = 1; i + 1 < P.length; i++) B.otri(at([0, P[0][1]], e), at(P[i], e), at(P[i + 1], e), col, F.dir(e ? 1 : -1, 0, 0));
}
/** The same round three sides of a pilaster w wide whose shaft stands d before the wall. */
function wrap({ B }, Q, s, w, d, P, col, pat = GRAIN) {
  B.F = Q; B.use('stone'); B.pat = pat;
  for (let i = 0; i + 1 < P.length; i++) {
    const [[a, y0], [b, y1]] = [P[i], P[i + 1]], l0 = s - w / 2 - a, r0 = s + w / 2 + a, l1 = s - w / 2 - b, r1 = s + w / 2 + b;
    B.quad(Q(l0, y0, d + a), Q(r0, y0, d + a), Q(r1, y1, d + b), Q(l1, y1, d + b), col);
    B.quad(Q(l0, y0, 0), Q(l0, y0, d + a), Q(l1, y1, d + b), Q(l1, y1, 0), col); B.quad(Q(r0, y0, d + a), Q(r0, y0, 0), Q(r1, y1, 0), Q(r1, y1, d + b), col);
  }
}
/** And round the shaft in an outer corner: a quarter circle from the end of the front Q (L long) to the next one; profile [[over the shaft, y], …]. */
function shaft({ B, near }, Q, L, P, col, pat = GRAIN) {
  const n = near ? 6 : 3, at = (i, [d, y]) => { const a = (Math.PI / 2) * (i / n); return Q(L - R + Math.sin(a) * (R + d), y, Math.cos(a) * (R + d) - R); }, np = B.np; B.F = Q; B.use('stone'); B.pat = pat;
  B.np = (p) => { const [u, , c] = Q.inv(p), l = Math.hypot(u - L + R, c + R) || 1; return Q.dir((u - L + R) / l, 0, (c + R) / l); };
  for (let j = 0; j + 1 < P.length; j++) { if (P[j][1] === P[j + 1][1]) B.np = np; for (let i = 0; i < n; i++) B.quad(at(i, P[j]), at(i + 1, P[j]), at(i + 1, P[j + 1]), at(i, P[j + 1]), col); }
  B.np = np;
}
/** Square bar between two places [u, y, c] of a frame. */
export function rod({ B }, F, p, q, r, col, material = 'paint') {
  const d = [0, 1, 2].map((i) => q[i] - p[i]), l = Math.hypot(...d); if (l < 1e-6) return; const t = d.map((v) => v / l), a = Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], x = (m, n) => [m[1] * n[2] - m[2] * n[1], m[2] * n[0] - m[0] * n[2], m[0] * n[1] - m[1] * n[0]];
  let s = x(t, a); const m = Math.hypot(...s); s = s.map((v) => (v / m) * r); const w = x(s, t), C = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([i, j]) => [0, 1, 2].map((k) => i * s[k] + j * w[k])), was = B.use(material); B.F = F; B.pat = 0;
  for (let i = 0; i < 4; i++) { const g = C[i], h = C[(i + 1) % 4], n = [0, 1, 2].map((k) => g[k] + h[k]); B.oquad(F(...p.map((v, k) => v + g[k])), F(...q.map((v, k) => v + g[k])), F(...q.map((v, k) => v + h[k])), F(...p.map((v, k) => v + h[k])), col, F.dir(...n)); }
  B.use(was);
}

const PIL = MC.pilaster;
const FOOT = [[0.24, Y.foot], [0.24, 515.36], [0.16, 515.38], [0.19, 515.46], [0.15, 515.55], [0.07, 515.6], [0.07, 515.7], [0, Y.shaft]];
const HEAD = [[0, Y.neck], [0.05, 523.52], [0.05, 523.6], [0, 523.63], [0, 523.82], [0.05, 523.86], [0.15, 524.04], [0.17, 524.06], [0.17, Y.cap]];
const PEDESTAL = [[0.34, Y.ledge[1]], [0.34, 514.6], [0.25, 514.7], [0.22, 515.02], [0.27, 515.1], [0.27, Y.foot], [0.1, Y.foot]];
const LEDGE = [[MC.base, Y.ledge[0]], [0.62, Y.ledge[0]], [0.7, 514.26], [0.7, 514.4], [0.54, 514.52], [0.3, 514.65], [0.17, 514.76], [0.1, 514.88]]; // its top runs up to the panels in a hollow curve
const PANEL = [[0.1, 514.88], [0.1, 515.1], [0.16, 515.13], [0.16, Y.foot], [0, Y.foot]];
const ENTABLATURE = [[0, Y.cap], [0.05, Y.cap], [0.05, 524.27], [0.09, 524.27], [0.09, 524.4], [0.15, 524.43], [0.15, 524.48], [0.07, Y.frieze], [0.07, 525.17], [0.12, Y.bed], [0.14, 525.26], [0.26, 525.32], [0.36, 525.45], [0.44, 525.53], [0.79, 525.55], [0.79, 525.78], [0.86, 525.82], [0.86, Y.eaves]];
const GUTTER = [[0.86, 525.84], [0.92, 525.86], [0.95, 525.95], [1.05, 526.02], [1.05, Y.gutter], [0.97, Y.gutter]];

/** Pilasters of a front, [place, width, how far before the wall]: between any two windows and at both ends; the middle bay of the court stands further out. */
const pilasters = ({ name, L, e0, e1, axes }) => {
  const w = name === 'south' ? 0.85 : 0.95, all = name === 'back' ? [...axes, MC.middle.s].sort((a, b) => a - b) : axes, mid = all.slice(1).map((s, i) => [(s + all[i]) / 2, w, name === 'back' && (i === 1 || i === 2) ? PIL + MC.middle.before : PIL]);
  return [[e0 > 0 ? R + 0.45 : 0.45, 0.9, PIL], ...mid, [e1 > 0 ? L - R - 0.45 : L - 0.45, 0.9, PIL]];
};

/** Three storeys of one front from the ledge up to the gutter. */
function storeys(ctx, S) {
  const { B, near } = ctx, { name, F: Q, L, e0, e1, axes } = S, a = e0 > 0 ? R : 0, b = L - (e1 > 0 ? R : 0), M = MC.middle, w = MC.window;
  const ops = axes.flatMap((u) => MC.rows.map(([y0, y1], i) => ({ u, w, y0, y1, cols: 2, rows: i < 2 ? 4 : 3, barW: 0.03, head: true, trimW: 0.2, depth: 0.4, drape: i ? 0 : 1, rail: i > 0 })));
  const own = name !== 'back' ? [] : [{ u: M.s, w: 1.02, y0: M.top[0], y1: M.top[1], cols: 2, rows: 3, barW: 0.03, head: true, trimW: 0.29, depth: 0.4, rail: true, c: M.before }, { u: M.s, w: 1.02, y0: M.arch[0], y1: M.arch[1], arch: true, cols: 2, rows: 4, barW: 0.03, trimW: 0.3, depth: 0.4, c: M.before },
    { u: M.s, w: 1.5, y0: M.door[0], y1: M.door[1], kind: 'door', leaf: K.oak, panes: 1, trimW: 0.22, depth: 0.45, c: M.before }];
  if (own.length) { // the middle bay of the court
    const [p, q] = [M.s - M.half, M.s + M.half]; wall(ctx, Q, a, p, Y.foot, Y.cap, WALL, ops.filter((o) => o.u < p)); wall(ctx, Q, q, b, Y.foot, Y.cap, WALL, ops.filter((o) => o.u > q)); wall(ctx, Q, p, q, 513, Y.cap, { ...WALL, c: M.before }, own); B.use('stone'); B.pat = GRAIN; box(B, Q, p, q, 513, Y.cap, 0, M.before, K.stone, 'lr'); ops.push(...own);
  } else wall(ctx, Q, a, b, Y.foot, Y.cap, WALL, ops);
  if (near) for (const o of ops) {
    if (!o.kind && !o.arch && o.y1 - o.y0 > 2) { const y = o.y0 + (o.y1 - o.y0) * 0.75; B.F = Q; B.use('paint'); B.pat = 0; box(B, Q, o.u - w / 2, o.u + w / 2, y - 0.055, y + 0.055, -0.4, -0.32, K.white, 'ftd'); } const c = o.c ?? 0;
    if (o.kind !== 'door') { const e = [o.u - o.w / 2, o.u + o.w / 2], y = o.y0 + MC.sill; B.F = Q; B.use('stone'); B.pat = GRAIN; B.oquad(Q(e[0], o.y0 + 0.01, c + 0.02), Q(e[1], o.y0 + 0.01, c + 0.02), Q(e[1], y, c - 0.36), Q(e[0], y, c - 0.36), K.trim, Q.dir(0, 1, 0.4)); B.use('paint'); B.pat = 0; box(B, Q, e[0], e[1], y - 0.02, y + 0.06, c - 0.4, c - 0.33, K.white, 'ft'); }
    if (o.rail) railing(ctx, Q, [[o.u - o.w / 2, c - 0.05], [o.u + o.w / 2, c - 0.05]], o.y0 + 0.08, 0.6, K.iron, 0.13);
  }
  const keep = (P, ...i) => cut(P, near, i), end = [e0 < 0 ? -1 : 0, e1 < 0 ? -1 : 0], whole = { s: [0, L], k: [e0, e1] };
  for (const [s, v, d] of pilasters(S)) {
    const corner = (e0 > 0 && s < 1) || (e1 > 0 && s > L - 1); if (!near) { wrap(ctx, Q, s, v, d, [[0.2, corner ? Y.foot : 514.5], [0.2, 515.5]], K.trim); wrap(ctx, Q, s, v, d, [[0, 515.5], [0, 523.9], [0.17, 524]], K.stone); continue; }
    wrap(ctx, Q, s, v, d, FOOT, K.trim); wrap(ctx, Q, s, v, d, [[0, Y.shaft], [0, Y.neck]], K.stone, BLOCKS); wrap(ctx, Q, s, v, d, HEAD, K.trim); if (!corner) wrap(ctx, Q, s, v + 0.02, d, PEDESTAL, K.trim);
  }
  if (e1 > 0) for (const [P, col, pat] of [[keep(FOOT, 0, 1, -1), K.trim], [[[0, Y.shaft], [0, Y.neck]], K.stone, BLOCKS], [keep(HEAD, 0, 5, -2, -1), K.trim]]) shaft(ctx, Q, L, P, col, pat);
  // the pedestal of a corner carries both pilasters and the shaft between them; the entablature stands back over the shaft
  const block = PEDESTAL.map(([d, y]) => [d + PIL, y]), back = ENTABLATURE.map(([d, y]) => [d - 0.05, y]);
  for (const [e, s] of [[0, [0, R + 1.05]], [1, [L - R - 1.05, L]]]) if ([e0, e1][e] > 0) {
    const k = e ? [0, 1] : [1, 0]; mould(ctx, Q, keep(block, 1, 3, -2, -1), K.trim, { s, k, cap: true }); mould(ctx, Q, [[0.37, Y.foot], [0, Y.foot]], K.trim, { s, k });
    if (near) mould(ctx, Q, back, K.trim, { s: e ? [L - R, L] : [0, R], k });
  }
  mould(ctx, Q, near ? PANEL : [PANEL[0], PANEL[3], PANEL[4]], K.trim, { s: [a, b], k: end }); mould(ctx, Q, keep(LEDGE, 0, 2, 3, -1), K.trim, whole);
  mould(ctx, Q, keep(ENTABLATURE, 0, 8, 14, 15, -1), K.trim, near ? { s: [a, b], k: end, cap: true } : whole); mould(ctx, Q, keep(GUTTER, 0, 3, 4, 5), K.lead, whole);
}

/** Rusticated stone: level grooves every 0.37 m. */
const banded = (B, F, h = 0.37) => { B.F = F; B.use('stone'); B.pat = BANDS; const old = B.uvp; B.uvp = (p) => { const q = F.inv(p); return [(q[0] - q[2]) * 1.2, ((q[1] - Y.ledge[0]) * 0.5) / h + 60]; }; return () => { B.uvp = old; B.pat = 0; }; };

/** Storey to the south: seven niches, hollowed out like a shell round an arched window over a small one. */
function arcade(ctx, { F: Q, L, e0, e1 }) {
  const { B, near } = ctx, N = MC.niches, [r, q] = N.r, c0 = MC.base, y0 = N.ground, y1 = Y.ledge[0], n = near ? 12 : 6, a0 = -e0 * c0, a1 = L + e1 * c0, U = N.u.map((u) => u - MC.sides[0][1][0]).sort((a, b) => a - b);
  const arc = (u, k) => [[u + k, y0], ...Array.from({ length: n + 1 }, (_, i) => [u + k * Math.cos((Math.PI * i) / n), N.spring + k * Math.sin((Math.PI * i) / n)]), [u - k, y0]]; // right jamb, arch, left jamb
  let off = banded(B, Q); wallWithHoles(B, Q, a0, a1, y0, y1, c0, [], K.base, { depth: 0, outline: [[a0, y0], ...U.flatMap((u) => arc(u, r).reverse()), [a1, y0], [a1, y1], [a0, y1]] }); off();
  for (const [i, u] of U.entries()) {
    const A = arc(u, r), I = arc(u, q), m = near ? 4 : 1, bend = Array.from({ length: m + 1 }, (_, j) => (Math.PI / 2) * (j / m)), at = (k, t) => [I[k][0] + (A[k][0] - I[k][0]) * Math.cos(t), I[k][1] + (A[k][1] - I[k][1]) * Math.cos(t), c0 - N.depth * Math.sin(t)];
    B.F = Q; B.use('stone'); B.pat = BANDS; const old = B.uvp;
    for (let k = 0; k + 1 < A.length; k++) for (let j = 0; j < m; j++) {
      const P = [at(k, bend[j]), at(k + 1, bend[j]), at(k + 1, bend[j + 1]), at(k, bend[j + 1])], jamb = k === 0 || k + 2 === A.length; // (the grooves run round in the jambs, and into the depth in the arch)
      const v = (p) => { const [x, y] = Q.inv(p); return jamb ? ((y - y1) * 0.5) / 0.37 + 60 : (Math.atan2(y - N.spring, x - u) / Math.PI) * 5.5 + 40.25; }; B.uvp = (p) => [Q.inv(p)[2] * 0.6, v(p)];
      B.oquad(...P.map((p) => Q(...p)), K.base, Q.dir(u - (P[0][0] + P[2][0]) / 2, P[0][1] > N.spring + 0.01 ? N.spring - P[0][1] : 0, 0.6));
    }
    B.uvp = old; const c = c0 - N.depth, door = i === U.length - 1 - N.door, w = 1.2;
    const ops = [{ u, w, y0: 510.25, y1: 512.6, arch: true, cols: 2, rows: 3, barW: 0.035, depth: 0.36, trim: false }, door ? { u, w: 1.2, y0: 506, y1: 509.5, arch: true, kind: 'door', leaf: K.white, panes: 1, depth: 0.36, trim: false } : { u, w: 1.06, y0: 507.25, y1: 508.55, cols: 2, rows: 2, barW: 0.035, depth: 0.36, trim: false, drape: 1 }];
    wall(ctx, Q, u - q, u + q, y0, N.spring + q, { ...WALL, pat: GRAIN, col: K.base, c }, ops, near ? archOutline(u - q, u + q, y0, N.spring, n) : null);
    if (!near) continue;
    B.F = Q; B.use('stone'); B.pat = GRAIN; box(B, Q, u - q, u + q, 510.1, 510.25, c, c + 0.12, K.trim, 'ftd'); if (!door) box(B, Q, u - q, u + q, 507.1, 507.25, c, c + 0.12, K.trim, 'ftd');
    // voussoirs: smooth stones round the arch with a groove between any two, the key reaching up to the ledge
    const e = c0 + 0.006, ring = (a, b, r0, r1) => { const P = [[a, r0], [a, r1], [b, r1], [b, r0]].map(([t, k]) => Q(u + k * Math.sin(t), N.spring + k * Math.cos(t), e)); B.oquad(...P, K.base, Q.dir(0, 0, 1)); }, groove = (t, r1) => { const g = [Math.cos(t) * 0.017, -Math.sin(t) * 0.017], x = [Math.sin(t), Math.cos(t)]; B.oquad(...[[-1, r + 0.005], [1, r + 0.005], [1, r1], [-1, r1]].map(([s, k]) => Q(u + k * x[0] + s * g[0], N.spring + k * x[1] + s * g[1], e + 0.006)), K.slot, Q.dir(0, 0, 1)); };
    for (let k = -5; k < 5; k++) ring((k * Math.PI) / 16.5, ((k + 1) * Math.PI) / 16.5, r, 1.82); ring(-0.13, 0.13, r, 2.2);
    for (const t of [0.13, 0.42, 0.72, 0.98]) for (const s of [-1, 1]) groove(s * t, t < 0.2 ? 2.2 : 1.82);
    if (door) { wrap(ctx, Q, u, 0.55, c0, [[0, 513.2], [0.04, 513.35], [0.1, 513.7], [0.22, 514.03], [0.22, Y.ledge[0]]], K.dark); B.use('stone'); B.pat = GRAIN; bandAlong(B, Q, [[u - 0.6, 506], ...Array.from({ length: 9 }, (_, k) => [u - 0.6 * Math.cos((Math.PI * k) / 8), 508.9 + 0.6 * Math.sin((Math.PI * k) / 8)]), [u + 0.6, 506]], 0.16, 0.07, K.trim, { c }); }
  }
  // plinth of the piers
  const edges = [a0, ...U.flatMap((u) => [u - r, u + r]), a1]; for (let i = 0; i < edges.length; i += 2) { B.F = Q; B.use('stone'); B.pat = GRAIN; box(B, Q, edges[i], edges[i + 1], y0, 506.6, c0, c0 + 0.04, K.base, 'ft'); }
}

/** What stands under the ledge of the other fronts: limestone to the street and in the court, rough stone and rustication where the ground falls. */
function plinth(ctx, { name, F: Q, L, e0, e1, axes }) {
  const { B, near } = ctx, c = MC.base, y1 = Y.ledge[0], low = { east: 504.6, eastNorth: 512.6, eastCourt: 512.4, back: 512.4, westCourt: 512.2, westNorth: 511, west: 505.4 }[name], face = (a, b, y0, pat, col, ops = []) => { const S = { ...WALL, pat, col, c, reveal: K.dark }; wall(ctx, Q, a, b, y0, y1, S, ops); };
  const a = -e0 * c, b = L + e1 * c;
  if (name === 'east') { const off = banded(B, Q), s = 3; wallWithHoles(B, Q, a, s, low, y1, c, [], K.base, { depth: 0 }); off(); face(s, b, low, RUBBLE, K.rough); return; }
  if (name === 'west') { const off = banded(B, Q), s = 18.5; wallWithHoles(B, Q, s, b, low, y1, c, [], K.base, { depth: 0 }); off(); face(a, s, 509, RUBBLE, K.rough); return; }
  const court = Y.court, cellar = name === 'westNorth' ? { w: 0.9, y0: 512.65, y1: 513.68, kind: 'dark' } : name === 'eastNorth' ? null : { w: 1.1, y0: court + 0.27, y1: court + 0.76, cols: 2, rows: 1, barW: 0.02 };
  if (near && name === 'westNorth') notices(ctx, Q, c);
  face(a, b, low, GRAIN, K.lime, near && cellar ? axes.filter((u) => name !== 'back' || Math.abs(u - MC.middle.s) > 5).map((u) => ({ ...cellar, u, depth: 0.3, trim: false })) : []);
}

/** Three notice boards on the foot of the west wing: white sheets behind glass, the head of the first blue, of the others red. */
function notices({ B }, Q, c) {
  B.F = Q; B.use('paint'); B.pat = SMOOTH;
  for (const [s, w, y0, head] of [[0.88, 1.06, 512.25, K.blue], [3.94, 1.1, 511.95, K.poster], [7.14, 1.0, 511.65, K.poster]]) {
    box(B, Q, s, s + w, y0, y0 + 1.4, c, c + 0.06, K.lead, 'flrtb'); box(B, Q, s + 0.04, s + w - 0.04, y0 + 0.04, y0 + 1.36, c + 0.06, c + 0.065, K.white, 'f'); box(B, Q, s + 0.04, s + w - 0.04, y0 + 1.12, y0 + 1.36, c + 0.065, c + 0.07, head, 'f');
    for (const [a, y, l, h, col] of [[0.1, 0.62, 0.4, 0.42, K.sheet], [0.56, 0.72, 0.36, 0.32, head], [0.1, 0.14, 0.26, 0.38, K.grey], [0.42, 0.14, 0.5, 0.48, K.sheet]]) box(B, Q, s + a, s + a + l, y0 + y, y0 + y + h, c + 0.065, c + 0.069, col, 'f');
  }
}

/** Middle of the court: frieze with triglyphs and rosettes, round gable with the clock, hood over the door. */
function middle(ctx, { F }) {
  const { B, near } = ctx, M = MC.middle, Q = ahead(F, M.before), m = M.s, n = near ? 18 : 8, lo = Math.asin((M.sill - M.yc) / (M.R + 0.06)), P = (r, t, c) => Q(m - r * Math.cos(t), M.yc + r * Math.sin(t), c), T = Array.from({ length: n + 1 }, (_, i) => lo + ((Math.PI - 2 * lo) * i) / n), front = Q.dir(0, 0, 1);
  const cornice = [[0.18, 525.5], [0.3, 525.62], [0.42, 525.7], [0.82, 525.74], [0.82, 525.98], [0.92, 526.05], [0.92, M.sill], [0.25, M.sill]]; mould(ctx, Q, near ? cornice : cornice.slice(3), K.trim, { s: [m - 2.45, m + 2.45], k: [1, 1] });
  B.F = Q; B.use('stone'); B.pat = GRAIN;
  for (let i = 0; i < n; i++) { // stone arch, its underside, the field behind it; the lead on top runs back into the roof
    const [t, v] = [T[i], T[i + 1]], up = Q.dir(-Math.cos((t + v) / 2), Math.sin((t + v) / 2), 0), dn = up.map((k) => -k); B.use('stone');
    B.oquad(P(M.R, t, 0.86), P(M.R, v, 0.86), P(M.R - 0.2, v, 0.86), P(M.R - 0.2, t, 0.86), K.trim, front); B.oquad(P(M.R - 0.2, t, 0.86), P(M.R - 0.2, v, 0.86), P(M.R - 0.36, v, 0.5), P(M.R - 0.36, t, 0.5), K.trim, front); B.oquad(P(M.R - 0.36, t, 0.5), P(M.R - 0.36, v, 0.5), P(M.R - 0.36, v, 0.28), P(M.R - 0.36, t, 0.28), K.trim, dn);
    const y = (a) => Math.max(M.sill, M.yc + (M.R - 0.36) * Math.sin(a)), x = (a) => m - (M.R - 0.36) * Math.cos(a); B.oquad(Q(x(t), M.sill, 0.28), Q(x(v), M.sill, 0.28), Q(x(v), y(v), 0.28), Q(x(t), y(t), 0.28), K.stone, front);
    B.use('paint'); B.oquad(P(M.R + 0.06, t, 1), P(M.R + 0.06, v, 1), P(M.R + 0.06, v, -2.9), P(M.R + 0.06, t, -2.9), K.lead, up); B.oquad(P(M.R - 0.03, t, 1), P(M.R - 0.03, v, 1), P(M.R + 0.06, v, 1), P(M.R + 0.06, t, 1), K.lead, front);
  }
  const disc = (r, c, col, k = near ? 20 : 8) => { B.use('paint'); planeFan(B, Q, Array.from({ length: k }, (_, i) => [m + r * Math.cos((2 * Math.PI * i) / k), M.clock + r * Math.sin((2 * Math.PI * i) / k)]), c, col); };
  disc(0.53, 0.34, K.gold); disc(0.5, 0.345, K.black); disc(0.3, 0.35, K.gold); disc(0.28, 0.355, K.red); B.use('stone');
  mould(ctx, Q, [[0.18, 524.5], [0.18, 525.5]], K.trim, { s: [m - 2.2, m + 2.2], cap: true });
  if (!near) return;
  B.F = Q; B.pat = GRAIN; const circle = (u, y, r, w, d, c, k) => bandAlong(B, Q, Array.from({ length: k }, (_, i) => [u + r * Math.cos((-2 * Math.PI * i) / k), y + r * Math.sin((-2 * Math.PI * i) / k)]), w, d, K.trim, { closed: true, c });
  circle(m, M.clock, 0.54, 0.12, 0.1, 0.28, 20); B.use('paint');
  for (let i = 0; i < 12; i++) { const t = (Math.PI * i) / 6, [s, k] = [Math.sin(t), Math.cos(t)], q = (a, r) => Q(m + s * r + k * a, M.clock + k * r - s * a, 0.352), g = i % 3 ? 0.022 : 0.036; B.oquad(q(-g, 0.33), q(g, 0.33), q(g, 0.47), q(-g, 0.47), K.gold, front); }
  for (const [t, r, g] of [[0.6, 0.44, 0.018], [3.68, 0.31, 0.026]]) { const [s, k] = [Math.sin(t), Math.cos(t)], q = (a, b) => Q(m + s * b + k * a, M.clock + k * b - s * a, 0.36); B.oquad(q(-g, -0.08), q(g, -0.08), q(g * 0.5, r), q(-g * 0.5, r), K.gold, front); }
  B.use('stone'); const leaf = (u, y, a, l, w) => { const s = Math.sin(a), k = Math.cos(a), q = (p, o, c) => Q(m + u + k * p - s * o, y + s * p + k * o, c), tip = q(l, 0, 0.3), root = q(0, 0, 0.3), rib = q(l * 0.45, 0, 0.41); for (const e of [-1, 1]) { const side = q(l * 0.4, e * w, 0.29); B.oquad(root, rib, tip, side, K.trim, Q.dir(-s * e * 0.6, k * e * 0.6, 1)); } };
  for (const e of [-1, 1]) for (const [u, y, a, l, w] of [[0.75, 526.35, 0.5, 0.55, 0.13], [0.72, 526.75, 0.9, 0.5, 0.12], [0.85, 527.05, 0.3, 0.55, 0.13], [0.7, 527.35, 1, 0.42, 0.1], [1.05, 527.25, 0.1, 0.45, 0.11], [1.15, 526.5, 0.35, 0.55, 0.13], [1.2, 526.85, -0.1, 0.5, 0.12], [1.6, 526.45, 0.5, 0.45, 0.11], [1.65, 526.75, -0.35, 0.42, 0.1], [2.05, 526.35, 0.15, 0.45, 0.1], [2.0, 526.6, -0.2, 0.35, 0.09], [0.35, 526.4, 1.2, 0.2, 0.07]]) leaf(e * u, y, e > 0 ? a : Math.PI - a, l, w);
  for (let i = -2; i <= 2; i++) { const u = m + i * 0.9; box(B, Q, u - 0.17, u + 0.17, 524.62, 525.42, 0.18, 0.24, K.trim, 'flrtd'); B.use('paint'); for (const k of [-0.06, 0.06]) box(B, Q, u + k - 0.018, u + k + 0.018, 524.64, 525.36, 0.18, 0.243, K.slot, 'f'); B.use('stone'); for (let k = -2; k <= 2; k++) box(B, Q, u + k * 0.075 - 0.025, u + k * 0.075 + 0.025, 524.5, 524.58, 0.18, 0.24, K.trim, 'flrd'); box(B, Q, u - 0.2, u + 0.2, 524.58, 524.62, 0.18, 0.25, K.trim, 'flrtd'); }
  for (const i of [-1.5, -0.5, 0.5, 1.5]) { circle(m + i * 0.9, 525.02, 0.2, 0.08, 0.05, 0.18, 12); circle(m + i * 0.9, 525.02, 0.05, 0.06, 0.07, 0.18, 8); }
  for (let u = m - 2.35; u < m + 2.36; u += 0.147) box(B, Q, u - 0.04, u + 0.04, 525.52, 525.62, 0.2, 0.32, K.trim, 'flrd');
  // carved stones and sills round the windows, hood over the door
  wrap(ctx, Q, m, 0.3, 0, [[0.02, 524], [0.08, 524.1], [0.08, 524.3], [0.12, 524.36]], K.trim); wrap(ctx, Q, m, 1.75, 0.02, [[0, 518.86], [0.1, 518.9], [0.14, 519], [0.14, 519.08], [0, 519.1]], K.trim); wrap(ctx, Q, m, 1.5, 0, [[0.03, 518.45], [0.05, 518.5], [0.05, 518.82]], K.trim);
  const hood = Array.from({ length: 9 }, (_, i) => { const t = 0.72 - (1.44 * i) / 8; return [m - 1.5 * Math.sin(t), 516.93 + 1.5 * Math.cos(t)]; }); bandAlong(B, Q, hood, 0.17, 0.3, K.trim); planeFan(B, Q, [...hood, [m, hood[0][1]]], 0.1, K.stone);
  wrap(ctx, Q, m, 1.9, 0, [[0, 517.72], [0.1, 517.76], [0.26, 517.9], [0.3, 517.92], [0.3, 518.04], [0, 518.06]], K.trim); wrap(ctx, Q, m, 0.3, 0.1, [[0, 517.9], [0.12, 518.05], [0.16, 518.4], [0.18, 518.5], [0, 518.55]], K.trim);
}

/** Landing and two flights before the door of the court, with their railing. */
function stairs(ctx, F) {
  const { B, near } = ctx, S = MC.stairs, [c0, c1] = S.c, T = mcSteps(), h = 0.93, e = c0 + 0.06; B.F = F; B.use('stone'); B.pat = GRAIN;
  for (const [i, [a, b, y]] of T.entries()) box(B, F, a, b, 512.8, y, c0, c1, K.lime, i && near ? 'blrt' : near ? 'bt' : 'blrt');
  if (!near) return;
  const n = S.n, top = S.y + h, foot = Y.court + 0.16 + h, [a, b] = S.u, l = (n - 1) * S.tread, line = [[a - l + 0.15, foot], [a + 0.05, top], [b - 0.05, top], [b + l - 0.15, foot]];
  for (let i = 0; i < 3; i++) { const [p, q] = [line[i], line[i + 1]]; for (const d of [0, -0.12, -0.78]) rod(ctx, F, [p[0], p[1] + d, e], [q[0], q[1] + d, e], d ? 0.013 : 0.022, K.iron); const m = Math.round(Math.abs(q[0] - p[0]) / 0.14); for (let k = 0; k <= m; k++) { const u = p[0] + ((q[0] - p[0]) * k) / m, y = p[1] + ((q[1] - p[1]) * k) / m; rod(ctx, F, [u, y - 0.86, e], [u, y, e], k % m ? 0.009 : 0.025, K.iron); } }
  B.use('paint'); box(B, F, 1.9, 3, Y.court + 0.25, Y.court + 1, c0 - 0.012, c0 - 0.01, K.black, 'b'); for (let k = 0; k <= 6; k++) rod(ctx, F, [1.9 + k * 0.183, Y.court + 0.25, c0 - 0.03], [1.9 + k * 0.183, Y.court + 1, c0 - 0.03], 0.012, K.iron);
}

/** Terrace on its own low house beside the stairs to the south-east. */
function terrace(ctx, F) {
  const { B, near } = ctx, T = MC.terrace, P = T.ring, foot = T.foot, up = [0, 1, 0]; B.F = F;
  for (let i = 0; i + 1 < P.length; i++) {
    const [a, b] = [P[i], P[i + 1]], d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...d), out = [d[1] / l, -d[0] / l], flat = i === 4 || i === 3, at = (p, y, k = 0) => F(p[0] + out[0] * k, y, p[1] + out[1] * k), n = F.dir(out[0], 0, out[1]);
    if (near && i === 3) wall(ctx, subFrame(F, b[0], b[1], 0, -1), 0, l, foot, 514.2, { ...WALL, col: K.base, reveal: K.dark }, [{ u: b[1] - 10.77, w: 0.94, y0: 511.48, y1: 513, cols: 2, rows: 2, depth: 0.25, trim: false }, { u: b[1] - 8.4, w: 1, y0: 509.9, y1: 513.1, arch: true, kind: 'door', leaf: K.teal, depth: 0.3, trim: false }]);
    else { B.use('stone'); B.pat = near ? (flat ? BLOCKS : RUBBLE) : 0; B.oquad(at(a, foot), at(b, foot), at(b, 514.2), at(a, 514.2), flat ? K.base : K.rough, n); } B.pat = GRAIN;
    for (const [y0, y1, k] of near ? [[514.2, 514.42, 0.08], [514.42, 515.28, 0.02], [515.28, T.top, 0.07]] : [[514.2, T.top, 0.03]]) { B.oquad(at(a, y0, k), at(b, y0, k), at(b, y1, k), at(a, y1, k), y1 > 514.5 && y1 < 515.35 ? K.plaster : K.dark, n); B.oquad(at(a, y1, k), at(b, y1, k), at(b, y1), at(a, y1), K.dark, up); }
    B.oquad(at(a, T.top), at(b, T.top), at(b, T.top, -0.36), at(a, T.top, -0.36), K.dark, up); B.oquad(at(a, T.floor, -0.35), at(b, T.floor, -0.35), at(b, T.top, -0.35), at(a, T.top, -0.35), K.plaster, n.map((v) => -v));
  }
  B.use('stone'); B.pat = GRAIN; for (const [u0, u1, c0, c1] of [[20.3, 22.8, -1.35, 7.7], [20.3, 23.45, 7.7, 13.4]]) B.oquad(F(u0, T.floor, c0), F(u1, T.floor, c0), F(u1, T.floor, c1), F(u0, T.floor, c1), K.lime, up);
}

/** Gate to the street: two pillars, two piers of rusticated limestone, the fence with every other bar gilded at its tip, the leaves turned into the court. */
function gate(ctx, F) {
  const { B, near } = ctx, G = MC.gate, foot = 511.2, c = G.c; B.F = F;
  const pillar = ([a, b], [c0, c1, top], cap) => {
    B.use('stone'); B.pat = near ? RUBBLE : 0; box(B, F, a + 0.08, b - 0.08, foot, top - 0.5, c0 + 0.08, c1 - 0.08, K.rough, 'fblr'); B.pat = GRAIN;
    if (cap) { box(B, F, a, b, foot, 513.05, c0, c1, K.lime, 'fblrt'); box(B, F, a - 0.02, b + 0.02, top - 0.62, top - 0.5, c0 - 0.02, c1 + 0.02, K.dark, 'fblrd'); box(B, F, a - 0.09, b + 0.09, top - 0.5, top - 0.24, c0 - 0.09, c1 + 0.09, K.dark, 'fblrd'); const m = [(a + b) / 2, (c0 + c1) / 2], C = [[a - 0.09, c0 - 0.09], [b + 0.09, c0 - 0.09], [b + 0.09, c1 + 0.09], [a - 0.09, c1 + 0.09]]; for (let i = 0; i < 4; i++) { const [p, q] = [C[i], C[(i + 1) % 4]]; B.oquad(F(p[0], top - 0.24, p[1]), F(q[0], top - 0.24, q[1]), F(m[0] + (q[0] - m[0]) * 0.3, top, m[1] + (q[1] - m[1]) * 0.3), F(m[0] + (p[0] - m[0]) * 0.3, top, m[1] + (p[1] - m[1]) * 0.3), K.dark, [0, 1, 0]); } box(B, F, m[0] - (b - a + 0.18) * 0.15, m[0] + (b - a + 0.18) * 0.15, top - 0.02, top, m[1] - 0.2, m[1] + 0.2, K.dark, 't'); return; }
    if (near) for (let y = foot + 0.05, i = 0; y < top - 0.5; y += 0.42, i++) { const w = i % 2 ? 0.55 : 0.8; for (const [p, q] of [[a + 0.02, a + w], [b - w, b - 0.02]]) box(B, F, p, q, y, Math.min(y + 0.38, top - 0.5), c0 + 0.02, c1 - 0.02, K.rough, 'fblrtd'); }
    box(B, F, a - 0.05, b + 0.05, top - 0.5, top - 0.38, c0 - 0.05, c1 + 0.05, K.dark, 'fblrd'); box(B, F, a - 0.12, b + 0.12, top - 0.38, top, c0 - 0.12, c1 + 0.12, K.dark, 'fblrtd');
  };
  for (const p of G.posts) pillar(p, G.post, true); for (const p of G.piers) pillar(p, G.pier, false);
  const tip = (at, big) => { const [u, y, v] = at, k = big ? 1 : 0.55; for (const [p, q] of [[[u - 0.045 * k, y, v], [u + 0.045 * k, y, v]], [[u, y, v - 0.045 * k], [u, y, v + 0.045 * k]]]) { B.use('paint'); B.tri(F(...p), F(...q), F(u, y + 0.24 * k, v), K.gold); B.tri(F(...p), F(...q), F(u, y - 0.09 * k, v), K.gold); } };
  /** Bars from p to q (places [u, c]) between the heights y0 and y1; tips: 1 on every other bar. */
  const bars = (p, q, y0, y1, tips) => {
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.round(l / 0.145), at = (t, y) => [p[0] + (q[0] - p[0]) * t, y, p[1] + (q[1] - p[1]) * t];
    for (const y of [y1, y0 + 0.92, y0 + 0.72, y0 + 0.08]) rod(ctx, F, at(0, y), at(1, y), y === y1 ? 0.03 : 0.018, K.iron); if (!near) return;
    for (let i = 0; i <= n; i++) { rod(ctx, F, at(i / n, y0), at(i / n, y1 + (tips ? 0.2 : 0)), i % n ? 0.011 : 0.022, K.iron); if (tips && i % 2 === 1) tip(at(i / n, y1 + 0.22), true); }
  };
  for (const [a, b, y] of G.plinth) { B.use('stone'); B.pat = GRAIN; box(B, F, a, b, foot, y, c - 0.18, c + 0.18, K.lime, 'fbt'); bars([a, c], [b, c], y, G.rail, true); }
  const [u0, u1] = [G.posts[0][1], G.posts[1][0]], m = (u0 + u1) / 2, r = G.rail; rod(ctx, F, [u0, r, c], [u1, r, c], 0.045, K.iron);
  for (const u of [u0 + 0.05, u1 - 0.05]) bars([u, c], [u, c + G.leaf], 512.85, r - 0.12, false);
  if (!near) return;
  // crest over the gate: two fields with a rosette, scrolls down to the pillars, a gilded bud on top
  for (const s of [-1, 1]) {
    for (const [p, q] of [[[0.06, 0.06], [0.06, 0.55]], [[0.5, 0.06], [0.5, 0.5]], [[0.06, 0.55], [0.5, 0.5]], [[0.2, 0.15], [0.2, 0.42]], [[0.38, 0.15], [0.38, 0.42]], [[0.2, 0.42], [0.38, 0.42]], [[0.2, 0.15], [0.38, 0.15]], [[0.5, 0.3], [0.72, 0.34]], [[0.72, 0.34], [0.95, 0.2]], [[0.95, 0.2], [1.2, 0.12]], [[0.62, 0.32], [0.75, 0.12]], [[0.75, 0.12], [0.98, 0.1]], [[1.2, 0.12], [1.33, 0.24]], [[0.05, 0.6], [0.2, 0.72]], [[0.2, 0.72], [0.12, 0.84]]]) rod(ctx, F, [m + s * p[0], r + p[1], c], [m + s * q[0], r + q[1], c], 0.02, K.iron);
    B.use('paint'); box(B, F, m + s * 0.29 - 0.06, m + s * 0.29 + 0.06, r + 0.22, r + 0.35, c - 0.03, c + 0.03, K.iron, 'fblrtd');
  }
  const [x, , z] = F(m, 0, c); B.use('paint'); revolve(B, x, z, [[0.05, r + 0.55], [0.11, r + 0.72], [0.04, r + 0.95]], 6, K.iron, { cap: false }); revolve(B, x, z, [[0.01, r + 0.93], [0.045, r + 0.98], [0.01, r + 1.04]], 6, K.gold, { cap: false });
}

/** Rain pipes: [front, place along it, foot]. */
const PIPES = [['south', 8.3, 506], ['south', 26.5, 506], ['east', 1.75, 506], ['east', 29.4, 513.6], ['westCourt', 0.12, 513], ['westCourt', 12.05, 513], ['eastCourt', 13.65, 513], ['west', 1.75, 510.5]];

export function buildMercerie(B, { lod }) {
  const near = lod === 'near', ctx = { B, near, plain: GRAIN }, F = mcFrame(), S = mcSides(F), side = Object.fromEntries(S.map((s) => [s.name, s]));
  for (const s of S) { storeys(ctx, s); if (s.name === 'south') arcade(ctx, s); else plinth(ctx, s); }
  middle(ctx, side.back); stairs(ctx, F); terrace(ctx, F); gate(ctx, F); hospitalRoof(ctx, F, K);
  if (near) for (const [name, s, y] of PIPES) { const Q = side[name].F, c = name === 'south' ? 0.27 : 0.2, low = 0.77; for (const [p, q] of [[[s, 525.95, 0.9], [s, 525.6, 0.9]], [[s, 525.6, 0.9], [s, 524.9, c]], [[s, 524.9, c], [s, 515.45, c]], [[s, 515.45, c], [s, 514.5, low]], [[s, 514.5, low], [s, 514.15, low]], [[s, 514.15, low], [s, 513.85, 0.53]], [[s, 513.85, 0.53], [s, y, 0.53]]]) rod(ctx, Q, p, q, 0.055, K.lead); }
}
