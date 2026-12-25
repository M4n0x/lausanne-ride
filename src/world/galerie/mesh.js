// The Galerie Saint-François, drawn (w19): pure geometry, Node-safe. Owner: galerie. Three lists: `inside` (its light is baked into the colours),
// `letters` (quads on the picture of all texts, index.js) and `outside` (fronts, glass roof); `far` is what is left of it from afar.
import { at, U, R, HALF, LENGTH, COURT, FOOT, CROWN, EAVES, RIDGE, WEST, EAST, WELL, WEST_TOP, EAST_TOP, SOUTH, NORTH, ARCHES, NORTH_OUT, northFace, RIBS, RAILS, POST, SIGNS, NAMES, vault, arc } from './plan.js';
import { treads } from '../stairs/mesh.js';

// kinds of surface (aMat.x); aMat.yz: metres along and up or across
export const K = { PLASTER: 0, FLOOR: 1, GRANITE: 2, MARBLE: 3, SHOP: 4, UPPER: 5, METAL: 6, VAULT: 7, STUCCO: 8, LAMP: 9, SCREEN: 10, STONE: 11, SKYLIGHT: 12, FLUTES: 13 };
const CREAM = [0.6, 0.53, 0.4], GRANITE = [0.3, 0.27, 0.25], MARBLE = [0.045, 0.065, 0.055], BRASS = [0.36, 0.25, 0.1], GREEN = [0.02, 0.13, 0.095], DARK = [0.03, 0.028, 0.026], WHITE = [0.72, 0.68, 0.6], STONE = [0.54, 0.51, 0.45], ONE = [1, 1, 1];

export class Kit {
  constructor() { this.pos = []; this.nrm = []; this.col = []; this.mat = []; this.idx = []; }
  get triangles() { return this.idx.length / 3; }
  /** P: corners round the face [s, t, y]; n = its front [s, t, y]; c: one colour or one each */
  face(P, n, c, k, M = P.map((p) => (Math.abs(n[2]) > 0.7 ? [p[0], p[1]] : Math.abs(n[1]) > 0.7 ? [p[0], p[2]] : [p[1], p[2]]))) {
    const a = P[0], b = P[1], q = P[2], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [q[0] - a[0], q[1] - a[1], q[2] - a[2]];
    // (s, t, y) is right-handed the other way round than (x, y, z): U x R points down
    const front = (u[1] * v[2] - u[2] * v[1]) * n[0] + (u[2] * v[0] - u[0] * v[2]) * n[1] + (u[0] * v[1] - u[1] * v[0]) * n[2] >= 0, i0 = this.pos.length / 3;
    const l = Math.hypot(...n) || 1, N = [(n[0] * U[0] + n[1] * R[0]) / l, n[2] / l, (n[0] * U[1] + n[1] * R[1]) / l];
    P.forEach((p, i) => { const [x, z] = at(p[0], p[1]); this.pos.push(x, p[2], z); this.nrm.push(...N); this.col.push(...(typeof c[0] === 'number' ? c : c[i])); this.mat.push(k, ...M[i]); });
    for (let i = 1; i + 1 < P.length; i++) this.idx.push(i0, ...(front === FLIP ? [i0 + i + 1, i0 + i] : [i0 + i, i0 + i + 1]));
  }
}
// U x R in the plane (x, z) with y up: the sense of the frame
const FLIP = U[0] * R[1] - U[1] * R[0] > 0;

/** Light at a point inside: the sky through the glass, the open ends, the lamps of the halls */
export function light(s, t, y, floor) {
  const inC = Math.min(1, Math.max(0, (s - COURT[0] + 2.5) / 4)) * Math.min(1, Math.max(0, (COURT[1] + 2.5 - s) / 4)), up = Math.min(1, Math.max(0, (y - floor) / Math.max(3, FOOT - floor)));
  const ends = Math.exp(-Math.max(0, s) / 2.2) + Math.exp(-Math.max(0, LENGTH - s) / 2.2), edge = 1 - 0.22 * Math.max(0, Math.abs(t) / HALF - 0.6) * (y - floor < 0.3 ? 1.4 : 0.4);
  const sky = inC * (0.66 + 0.4 * up), hall = (1 - inC) * (0.52 + 0.1 * Math.sin(up * Math.PI)), v = Math.min(1.15, sky + hall + 0.45 * ends) * edge, w = 1 - inC;
  return [v * (1 + 0.1 * w), v, v * (1 - 0.16 * w)];
}
const steps = (a, b, d) => { const n = Math.max(1, Math.round((b - a) / d)); return Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n); };

/** flight: the way of the arcade (stairs/pits.js), for the levels. → { inside, letters: [{ P, n, text, look }], outside, far } */
export function buildGalerie(flight) {
  const I = new Kit(), out = new Kit(), far = new Kit(), letters = [], level = (s) => flight.height(Math.min(flight.L, Math.max(0, s)));
  const lit = (P, c, f = 1) => P.map((p) => { const l = light(p[0], p[1], p[2], level(p[0])); return [c[0] * l[0] * f, c[1] * l[1] * f, c[2] * l[2] * f]; });
  const face = (P, n, c, k, M, f) => I.face(P, n, lit(P, c, f), k, M);
  const box = (kit, [s0, s1], [t0, t1], [y0, y1], c, k, skip = '') => {
    const f = (id, P, n, m = 1) => { if (!skip.includes(id)) kit === I ? face(P, n, c, k, undefined, m) : kit.face(P, n, c.map((v) => v * m), k); };
    f('S', [[s0, t0, y0], [s0, t1, y0], [s0, t1, y1], [s0, t0, y1]], [-1, 0, 0]); f('N', [[s1, t0, y0], [s1, t1, y0], [s1, t1, y1], [s1, t0, y1]], [1, 0, 0]);
    f('W', [[s0, t0, y0], [s1, t0, y0], [s1, t0, y1], [s0, t0, y1]], [0, -1, 0], 0.92); f('E', [[s0, t1, y0], [s1, t1, y0], [s1, t1, y1], [s0, t1, y1]], [0, 1, 0], 0.92);
    f('T', [[s0, t0, y1], [s1, t0, y1], [s1, t1, y1], [s0, t1, y1]], [0, 0, 1]); f('B', [[s0, t0, y0], [s1, t0, y0], [s1, t1, y0], [s0, t1, y0]], [0, 0, -1], 0.6);
  };

  // ---- floor: tiles on the slopes, granite on the steps (as the bicycle rides on it)
  let last = null;
  for (const [a, b, H] of treads(flight)) {
    const slope = typeof H !== 'number', long = slope || b - a > 0.8, y = (s) => (slope ? H[0] + ((H[1] - H[0]) * (s - a)) / (b - a) : H);
    if (last !== null && Math.abs(y(a) - last) > 0.01) { const d = y(a) > last ? -1 : 1, lo = Math.min(last, y(a)), hi = Math.max(last, y(a)); face([[a, -HALF, lo], [a, HALF, lo], [a, HALF, hi], [a, -HALF, hi]], [d, 0, 0], GRANITE, K.GRANITE, undefined, 0.62); }
    const S = steps(a, b, 1.4), T = long ? [-HALF, -1.3, 1.3, HALF] : [-HALF, HALF];
    for (let i = 0; i + 1 < S.length; i++) for (let j = 0; j + 1 < T.length; j++) face([[S[i], T[j], y(S[i])], [S[i + 1], T[j], y(S[i + 1])], [S[i + 1], T[j + 1], y(S[i + 1])], [S[i], T[j + 1], y(S[i])]], [0, 0, 1], long ? ONE : GRANITE, long ? K.FLOOR : K.GRANITE);
    last = y(b);
  }
  // (to the edge of the opening in the ground)
  for (const [a, b] of [[-0.12, 0], [LENGTH, LENGTH + 0.14]]) out.face([[a, -HALF, level(a)], [b, -HALF, level(a)], [b, HALF, level(a)], [a, HALF, level(a)]], [0, 0, 1], GRANITE, K.GRANITE);

  // ---- both sides
  /** A shop front on the wall `sd` from a to b: plinth of marble, glass in brass, a transom, up to `top` */
  const shop = (sd, a, b, top, { fascia = null, plinth = 0.42 } = {}) => {
    const t = sd * HALF, n = [0, -sd, 0], W = (s0, s1, y0, y1, c, k, d = 0, M, f) => { const P = [[s0, t - sd * d, y0], [s1, t - sd * d, y0], [s1, t - sd * d, y1], [s0, t - sd * d, y1]]; face(P, n, c, k, M, f); };
    const lo = Math.min(level(a), level(b)) - 0.1, sill = Math.max(level(a), level(b)) + plinth, head = fascia ? fascia[0] : top, bar = Math.min(sill + 2.05, head - 0.35), seed = Math.round(a * 7) * 10 + (sd > 0 ? 5 : 0);
    const M = (s0, s1, y0, y1) => [[s0, y0 - sill], [s1, y0 - sill], [s1, y1 - sill], [s0, y1 - sill]].map(([p, q]) => [p - a + seed * 40, q]);
    W(a, b, lo, sill, MARBLE, K.MARBLE, 0.09); face([[a, t, sill], [b, t, sill], [b, t - sd * 0.09, sill], [a, t - sd * 0.09, sill]], [0, 0, 1], BRASS, K.METAL);
    for (const [s, e] of [[a, -1], [b, 1]]) face([[s, t, lo], [s, t - sd * 0.09, lo], [s, t - sd * 0.09, sill], [s, t, sill]], [e, 0, 0], MARBLE, K.MARBLE);      // (the next one stands higher or lower)
    for (const S = steps(a, b, 1.9), i = { v: 0 }; i.v + 1 < S.length; i.v++) W(S[i.v], S[i.v + 1], sill, head, ONE, K.SHOP, 0, M(S[i.v], S[i.v + 1], sill, head));
    const beam = (y0, y1, d, c = BRASS) => { W(a, b, y0, y1, c, K.METAL, d); for (const [y, s] of [[y0, -1], [y1, 1]]) face([[a, t, y], [b, t, y], [b, t - sd * d, y], [a, t - sd * d, y]], [0, 0, s], c, K.METAL, undefined, s < 0 ? 0.5 : 1); };
    beam(sill, sill + 0.05, 0.05); beam(bar, bar + 0.07, 0.06); beam(head - 0.06, head, 0.05);
    for (const s of steps(a, b, 2.1)) box(I, [Math.max(a, s - 0.028), Math.min(b, s + 0.028)], sd > 0 ? [t - 0.055, t] : [t, t + 0.055], [sill, head], BRASS, K.METAL, sd > 0 ? 'ETB' : 'WTB');
    if (!fascia) return;
    beam(fascia[0], fascia[1], 0.1, GREEN); beam(fascia[1], fascia[1] + 0.05, 0.13);
    W(a, b, fascia[1] + 0.05, top, ONE, K.UPPER); beam(top - 0.06, top, 0.05, DARK);
    for (const s of steps(a, b, 1.2)) box(I, [Math.max(a, s - 0.022), Math.min(b, s + 0.022)], sd > 0 ? [t - 0.05, t] : [t, t + 0.05], [fascia[1] + 0.05, top], DARK, K.METAL, sd > 0 ? 'ETB' : 'WTB');
  };
  const bends = flight.y.filter((_, i) => i % 2 === 0), bare = (sd, a, b, y1, k = K.PLASTER, c = CREAM) => { for (const S = [a, ...bends.filter((s) => s > a + 0.01 && s < b - 0.01), b].flatMap((s, i, A) => (i ? steps(A[i - 1], s, 1.5).slice(1) : [s])), i = { v: 0 }; i.v + 1 < S.length; i.v++) { const [p, q] = [S[i.v], S[i.v + 1]], t = sd * HALF, lo = Math.min(level(p), level(q)) - 0.2, [u, v] = [level(p) + 0.95, level(q) + 0.95];
    face([[p, t, u], [q, t, v], [q, t, y1], [p, t, y1]], [0, -sd, 0], c, k); face([[p, t, lo], [q, t, lo], [q, t, v], [p, t, u]], [0, -sd, 0], DARK, K.MARBLE); } };
  /** A pilaster on the wall: flutes above a black foot */
  const pilaster = (sd, s, w, y1, d = 0.14, k = K.FLUTES) => { const t = sd > 0 ? [HALF - d, HALF] : [-HALF, d - HALF], y = level(s); box(I, [s - w / 2, s + w / 2], t, [y - 0.2, y + 0.95], DARK, K.MARBLE, sd > 0 ? 'EB' : 'WB'); box(I, [s - w / 2, s + w / 2], t, [y + 0.95, y1], CREAM, k, sd > 0 ? 'EB' : 'WB'); };
  for (const sd of [-1, 1]) {
    bare(sd, 0.9, 2.6, SOUTH); shop(sd, 2.6, 7.7, SOUTH); pilaster(sd, 7.95, 0.5, SOUTH); shop(sd, 8.2, 13.2, SOUTH); bare(sd, 13.2, COURT[0], SOUTH);
    bare(sd, 7.7, 8.2, SOUTH);
    const P = [COURT[0], ...RIBS, ARCHES.heavy[0]];
    for (let i = 0; i + 1 < P.length; i++) shop(sd, P[i] + (i ? 0.16 : 0), P[i + 1] - (i + 2 < P.length ? 0.16 : 0), FOOT, { fascia: [502.5, 502.86] });
    for (const s of RIBS) face([[s - 0.16, sd * HALF, level(s) - 0.2], [s + 0.16, sd * HALF, level(s) - 0.2], [s + 0.16, sd * HALF, FOOT], [s - 0.16, sd * HALF, FOOT]], [0, -sd, 0], CREAM, K.PLASTER);
    bare(sd, ARCHES.heavy[1], 47.4, FOOT); shop(sd, 47.4, 51.2, FOOT, { fascia: [503.35, 503.65] }); bare(sd, 51.2, COURT[1], FOOT); pilaster(sd, 47.1, 0.42, FOOT - 0.35); pilaster(sd, 51.55, 0.42, FOOT - 0.35);
    shop(sd, 55.4, 63.1, NORTH, { plinth: 0.5 }); shop(sd, 63.1, 70.95, NORTH, { plinth: 0.5 });
  }

  // ---- overhead: the glass vault, slender arches, the ceilings of the halls with their stucco and lamps
  const N = 16, T = Array.from({ length: N + 1 }, (_, i) => -HALF * Math.cos((Math.PI * i) / N)), len = [0]; for (let i = 1; i <= N; i++) len.push(len[i - 1] + Math.hypot(T[i] - T[i - 1], vault(T[i]) - vault(T[i - 1])));
  const V = [COURT[0], ...RIBS, 44.65, COURT[1]].flatMap((s, i, A) => (i ? steps(A[i - 1], s, 3.6).slice(1) : [s]));
  for (let j = 0; j + 1 < V.length; j++) for (let i = 0; i < N; i++) { const m = (T[i] + T[i + 1]) / 2; I.face([[V[j], T[i], vault(T[i])], [V[j + 1], T[i], vault(T[i])], [V[j + 1], T[i + 1], vault(T[i + 1])], [V[j], T[i + 1], vault(T[i + 1])]], [0, -m * 0.5, -1], ONE, K.VAULT, [[V[j], len[i]], [V[j + 1], len[i]], [V[j + 1], len[i + 1]], [V[j], len[i + 1]]]); }
  for (const s of RIBS) {
    const D = 0.17, y = level(s), o = [[-HALF, y - 0.2], ...T.map((t) => [t, vault(t)]), [HALF, y - 0.2]], q = [[-HALF + D * 0.8, y - 0.2], ...T.map((t) => { const u = (t * (HALF - D)) / HALF; return [u, vault(u, D)]; }), [HALF - D * 0.8, y - 0.2]];
    for (let i = 0; i + 1 < o.length; i++) {
      const g = [q[i + 1][1] - q[i][1], q[i][0] - q[i + 1][0]], m = Math.sign(g[0] * -(q[i][0] + q[i + 1][0]) + g[1] * (503 - q[i][1])) || 1;
      face([[s - 0.13, ...q[i]], [s + 0.13, ...q[i]], [s + 0.13, ...q[i + 1]], [s - 0.13, ...q[i + 1]]], [0, g[0] * m, g[1] * m], CREAM, K.PLASTER);
      for (const e of [-1, 1]) face([[s + e * 0.13, ...q[i]], [s + e * 0.13, ...o[i]], [s + e * 0.13, ...o[i + 1]], [s + e * 0.13, ...q[i + 1]]], [e, 0, 0], CREAM, K.PLASTER, undefined, 0.88);
    }
  }
  for (const [a, b, y] of [[ARCHES.south[1], COURT[0], SOUTH], [ARCHES.end[1], ARCHES.north[0], NORTH]]) {
    const S = steps(a, b, 2.2);
    for (let i = 0; i + 1 < S.length; i++) for (const [t0, t1] of [[-HALF, 0], [0, HALF]]) face([[S[i], t0, y], [S[i + 1], t0, y], [S[i + 1], t1, y], [S[i], t1, y]], [0, 0, -1], WHITE, K.STUCCO, undefined, 1.05);
    for (const s of S.slice(1, -1)) for (const t of [-1.75, 1.75]) { const e = 0.085; I.face([[s - e, t - e, y - 0.012], [s + e, t - e, y - 0.012], [s + e, t + e, y - 0.012], [s - e, t + e, y - 0.012]], [0, 0, -1], ONE, K.LAMP, [[-1, -1], [1, -1], [1, 1], [-1, 1]]); }
  }

  // ---- walls across, with an arch in them
  /** n = [±1, 0, 0]; from the arch out to `w` on both sides, up to top(t) */
  const across = (kit, s, dir, A, w, top, c, k, base, f = 1) => {
    const L = arc(A), put = (P) => (kit === I ? face(P, [dir, 0, 0], c, k, undefined, f) : kit.face(P, [dir, 0, 0], c, k)), h = A[2];
    for (const e of [-1, 1]) { const T = [e * h, e * (h + w) / 2, e * w]; for (let i = 0; i < 2; i++) put([[s, T[i], base], [s, T[i + 1], base], [s, T[i + 1], top(T[i + 1])], [s, T[i], top(T[i])]]); }
    for (let i = 0; i + 1 < L.length; i++) put([[s, L[i][0], L[i][1]], [s, L[i + 1][0], L[i + 1][1]], [s, L[i + 1][0], top(L[i + 1][0])], [s, L[i][0], top(L[i][0])]]);
  };
  const reveal = (kit, s0, A0, s1, A1, c, k, y) => { const p = [[-A0[2], y], ...arc(A0), [A0[2], y]], q = [[-A1[2], y], ...arc(A1), [A1[2], y]];
    for (let i = 0; i + 1 < p.length; i++) { const g = [p[i + 1][1] - p[i][1], p[i][0] - p[i + 1][0]], m = Math.sign(g[0] * -(p[i][0] + p[i + 1][0]) + g[1] * (A0[3] - 1 - p[i][1])) || 1, z = typeof s1 === 'function' ? s1 : () => s1, P = [[s0, ...p[i]], [z(q[i][0]), ...q[i]], [z(q[i + 1][0]), ...q[i + 1]], [s0, ...p[i + 1]]], n = [0, g[0] * m, g[1] * m]; kit === I ? face(P, n, c, k, undefined, 0.94) : kit.face(P, n, c, k); } };
  const curve = (t) => Math.max(FOOT, vault(t)), E = ARCHES.end, H = ARCHES.heavy, SA = ARCHES.south, NA = ARCHES.north, no = [NORTH_OUT[0], NORTH_OUT[0], ...NORTH_OUT.slice(1)];
  across(I, H[0], -1, H, HALF, curve, CREAM, K.PLASTER, level(H[0]) - 0.2); across(I, H[1], 1, H, HALF, curve, CREAM, K.PLASTER, level(H[0]) - 0.2); reveal(I, H[0], H, H[1], H, CREAM, K.PLASTER, level(H[0]) - 0.2);
  across(I, E[0], -1, E, HALF, curve, CREAM, K.PLASTER, level(E[0]) - 0.2); across(I, E[1], 1, E, HALF, () => NORTH, CREAM, K.PLASTER, level(E[1]) - 0.2); reveal(I, E[0], E, E[1], E, CREAM, K.PLASTER, level(E[0]) - 0.2);
  for (const e of [-1, 1]) for (const A of [H, E]) for (const [s0, s1, sk] of [[A[0] - 0.12, A[0], 'NB'], ...(A === H ? [[A[1], A[1] + 0.12, 'SB']] : [])]) { const y = level(A[0]), t = e > 0 ? [A[2] + 0.06, HALF] : [-HALF, -A[2] - 0.06]; box(I, [s0, s1], t, [y + 0.95, FOOT - 0.5], CREAM, K.FLUTES, sk); box(I, [s0 - 0.02, s1 + 0.02], t, [FOOT - 0.5, FOOT - 0.2], CREAM, K.PLASTER, sk.slice(0, 1)); box(I, [s0 - 0.02, s1 + 0.02], t, [y - 0.2, y + 0.95], DARK, K.MARBLE, sk); }
  across(I, SA[1], 1, SA, HALF, () => SOUTH, STONE, K.STONE, level(0) - 0.2); across(I, NA[0], -1, NA, HALF, () => NORTH, STONE, K.STONE, level(71) - 0.2);
  // the glazed screen over the end of the south hall, a beam under it
  for (let i = 0; i < N; i++) face([[COURT[0], T[i], SOUTH - 0.02], [COURT[0], T[i + 1], SOUTH - 0.02], [COURT[0], T[i + 1], vault(T[i + 1])], [COURT[0], T[i], vault(T[i])]], [1, 0, 0], ONE, K.SCREEN);
  box(I, [COURT[0], COURT[0] + 0.16], [-HALF, HALF], [SOUTH - 0.03, SOUTH + 0.26], DARK, K.METAL, 'SEW');

  // ---- handrails in the middle, the post at the north entrance
  for (const [a, b] of RAILS) {
    const S = [a, b], w = 0.022, y = (s) => level(s) + 0.92;
    for (const s of S) box(I, [s - 0.022, s + 0.022], [-0.022, 0.022], [level(s) - 0.1, y(s)], DARK, K.METAL, 'B');
    for (const [o, m] of [[0, 1], [-0.42, 0.7]]) for (const e of [-1, 1]) { face([[a, e * w, y(a) + o - 0.025], [b, e * w, y(b) + o - 0.025], [b, e * w, y(b) + o + 0.025], [a, e * w, y(a) + o + 0.025]], [0, e, 0], DARK, K.METAL, undefined, m); if (e > 0) face([[a, -w, y(a) + o + 0.025], [b, -w, y(b) + o + 0.025], [b, w, y(b) + o + 0.025], [a, w, y(a) + o + 0.025]], [0, 0, 1], o ? DARK : BRASS, K.METAL); }
  }
  box(I, [POST - 0.035, POST + 0.035], [-0.035, 0.035], [level(POST) - 0.1, level(POST) + 1.0], DARK, K.METAL, 'B');

  // ---- signs over the shops, seen from both sides, and names on the glass
  for (const [s, sd, text, ground, ink] of SIGNS) {
    const y = level(s) + 2.45, t0 = sd * (HALF - 0.12), t1 = sd * (HALF - 0.74), [a, b] = [Math.min(t0, t1), Math.max(t0, t1)];
    box(I, [s - 0.025, s + 0.025], [a, b], [y, y + 0.56], BRASS, K.METAL, 'SN'); box(I, [s - 0.012, s + 0.012], sd > 0 ? [b, HALF] : [-HALF, a], [y + 0.46, y + 0.5], DARK, K.METAL, 'SN');
    for (const e of [-1, 1]) letters.push({ P: [[s + e * 0.027, e * a > e * b ? a : b, y], [s + e * 0.027, e * a > e * b ? b : a, y], [s + e * 0.027, e * a > e * b ? b : a, y + 0.56], [s + e * 0.027, e * a > e * b ? a : b, y + 0.56]], n: [e, 0, 0], text, ground, ink, size: [0.62, 0.56], light: 0.95 });
  }
  for (const [s, sd, text] of NAMES) { const w = text.length * 0.085, t = sd * (HALF - 0.012), y = level(s) + 2.1; letters.push({ P: [[s - sd * w, t, y], [s + sd * w, t, y], [s + sd * w, t, y + 0.24], [s - sd * w, t, y + 0.24]], n: [0, -sd, 0], text, ink: '#f1ead8', size: [2 * w, 0.24], light: 1 }); }

  // ---- outside: the glass roof, the arches of the fronts (the fronts themselves: hero-palud/galerie-fronts.js)
  const S0 = SA[0];
  for (const [kit, near] of [[out, true], [far, false]]) {
    // the glass over the vault and the walls of the houses beside it
    const G = [[WEST, EAVES], [0, RIDGE], [EAST, EAVES]], [a, b] = WELL, cuts = near ? steps(a, b, 14) : [a, b];
    for (let j = 0; j + 1 < cuts.length; j++) for (let i = 0; i < 2; i++) kit.face([[cuts[j], ...G[i]], [cuts[j + 1], ...G[i]], [cuts[j + 1], ...G[i + 1]], [cuts[j], ...G[i + 1]]], [0, i ? 0.15 : -0.15, 1], ONE, K.SKYLIGHT);
    kit.face([[a, WEST, EAVES - 0.1], [b, WEST, EAVES - 0.1], [b, WEST, WEST_TOP], [a, WEST, WEST_TOP]], [0, 1, 0], STONE, K.PLASTER);
    kit.face([[a, EAST - 0.4, EAVES - 0.1], [b, EAST - 1.2, EAVES - 0.1], [b, EAST - 1.2, EAST_TOP], [a, EAST - 0.4, EAST_TOP]], [0, -1, 0], STONE, K.PLASTER);
    for (const [s, n] of [[a, 1], [b, -1]]) kit.face([[s, WEST, EAVES - 0.1], [s, EAST, EAVES - 0.1], [s, EAST, EAST_TOP], [s, WEST, EAST_TOP]], [n, 0, 0], STONE, K.PLASTER);
    if (!near) { kit.face([[0.4, -SA[2], 495.4], [0.4, SA[2], 495.4], [0.4, SA[2], SA[4]], [0.4, -SA[2], SA[4]]], [-1, 0, 0], [0.05, 0.045, 0.04], K.METAL); kit.face([[71.2, -no[2], 502.1], [71.2, no[2], 502.1], [71.2, no[2], no[4]], [71.2, -no[2], no[4]]], [1, 0, 0], [0.07, 0.06, 0.045], K.METAL); }
  }
  reveal(out, S0, SA, SA[1], SA, STONE, K.STONE, 495.2); reveal(out, NA[0], NA, northFace, no, STONE, K.STONE, 501.8);
  const plate = (s, dir, t, y, w, h, o) => { const l = dir < 0 ? -1 : 1, z = typeof s === 'function' ? (v) => s(v) + 0.012 : () => s, p = (e, v) => [z(t + (e * l * w) / 2), t + (e * l * w) / 2, v]; letters.push({ P: [p(1, y), p(-1, y), p(-1, y + h), p(1, y + h)], n: [dir, 0, 0], size: [w, h], light: 0.95, ...o }); };
  plate(northFace, 1, 0, 506.36, 3.9, 0.42, { text: 'GALERIE ST-FRANÇOIS', ink: '#2c2a27' }); plate(S0 - 1.53, -1, -0.1, 501.4, 3.1, 0.82, { text: 'Darling', ink: '#e2392b', script: true });
  plate(S0 - 1.335, -1, 5.95, 497.55, 2.3, 0.42, { text: 'SUSHI SHOP', ink: '#f1efe9' });   // on the awning of the front
  for (const [s, d] of [[S0 - 0.012, -1], [northFace, 1]]) for (const t of [-3.4, 3.3]) plate(s, d, t * (d < 0 ? 1 : 1.04), d < 0 ? 498.0 : 504.6, 0.5, 0.24, { text: 'GALERIE|SAINT-FRANÇOIS', ground: '#1747b8', ink: '#ffffff' });
  return { inside: I, outside: out, far, letters };
}
export { CROWN };
