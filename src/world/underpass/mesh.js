// The arch of the Avenue d'Ouchy, drawn (w19): vault, fronts, walls, girders, deck edges, railings, shelter, lamps. Shapes: plan.js. Pure geometry. Owner: underpass.
import { at, floor, ceiling, west, east, north, vault, walkY, WEST, EAST, LANE, SOUTH, FACE, RINGS, HALF, R, CROWN, VOUSSOIR, GIRDER, SOFFIT, SPAN_IN, SOUTH_EAST, WALK, DECK_TO, BED, LAMPS, SHELTER, WING, YARD } from './plan.js';

// what a surface is made of: attribute aMat = [kind, m along it, m up or across]
export const CONCRETE = 0, RUBBLE = 1, ASHLAR = 2, COFFER = 3, PLAIN = 4, LAMP = 5, GRAVEL = 6, MURAL = 7, GLASS = 8, MESH = 9;
const STONE = [0.37, 0.345, 0.29], BROWN = [0.25, 0.205, 0.15], DARK = [0.15, 0.14, 0.12], VAULT = [0.3, 0.285, 0.255], PALE = [0.42, 0.40, 0.35], GREY = [0.34, 0.33, 0.31], STEEL = [0.16, 0.18, 0.18], ASPHALT = [0.2, 0.193, 0.184], BALLAST = [0.2, 0.18, 0.155];

export class Kit {
  constructor() { this.pos = []; this.nrm = []; this.col = []; this.mat = []; this.idx = []; }
  /** corners round the face; n (or one for each corner) decides which side is the front */
  quad(P, n, c, m, uv) {
    const each = Array.isArray(n[0]) ? n : [n, n, n, n], [a, b, d] = [P[0], P[1], P[3]], u = b.map((v, k) => v - a[k]), w = P[2].map((v, k) => v - d[k]), h = d.map((v, k) => v - a[k]);
    const e = Math.hypot(...u) > Math.hypot(...w) ? u : w, f = Math.hypot(...h) > 1e-6 ? h : P[2].map((v, k) => v - b[k]);
    const front = (e[1] * f[2] - e[2] * f[1]) * each[0][0] + (e[2] * f[0] - e[0] * f[2]) * each[0][1] + (e[0] * f[1] - e[1] * f[0]) * each[0][2] >= 0, i = this.pos.length / 3;
    P.forEach((p, k) => { this.pos.push(...p); this.nrm.push(...each[k]); this.col.push(...c); this.mat.push(m, ...uv[k]); });
    if (front) this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3); else this.idx.push(i, i + 2, i + 1, i, i + 3, i + 2);
  }
  /** a box between two points [a, i] on plan, w wide across them */
  box([a0, i0], [a1, i1], w, y0, y1, c, m, y2 = y0, y3 = y1) {
    const l = Math.hypot(a1 - a0, i1 - i0), ta = (a1 - a0) / l, ti = (i1 - i0) / l, na = -ti * w / 2, ni = ta * w / 2;
    const p = (e, s, y) => pt(e ? a1 + na * s : a0 + na * s, e ? i1 + ni * s : i0 + ni * s, y), U = [[0, 0], [l, 0], [l, y1 - y0], [0, y1 - y0]], W = [[0, 0], [l, 0], [l, w], [0, w]], E = [[0, 0], [w, 0], [w, y1 - y0], [0, y1 - y0]];
    for (const s of [-1, 1]) this.quad([p(0, s, y0), p(1, s, y2), p(1, s, y3), p(0, s, y1)], dir(na * s, ni * s), c, m, U);
    this.quad([p(0, -1, y1), p(1, -1, y3), p(1, 1, y3), p(0, 1, y1)], [0, 1, 0], c, m, W);
    this.quad([p(0, -1, y0), p(1, -1, y2), p(1, 1, y2), p(0, 1, y0)], [0, -1, 0], c, m, W);
    this.quad([p(0, -1, y0), p(0, 1, y0), p(0, 1, y1), p(0, -1, y1)], dir(-ta, -ti), c, m, E); this.quad([p(1, -1, y2), p(1, 1, y2), p(1, 1, y3), p(1, -1, y3)], dir(ta, ti), c, m, E);
  }
}
const pt = (a, i, y) => { const [x, z] = at(a, i); return [x, y, z]; };
const dir = (a, i, y = 0) => { const [x0, z0] = at(0, 0), [x, z] = at(a, i), l = Math.hypot(x - x0, y, z - z0) || 1; return [(x - x0) / l, y / l, (z - z0) / l]; };
const mul = (c, k) => c.map((v) => v * k), rnd = (k) => { const v = Math.sin(k * 127.1 + 3.7) * 43758.5453; return v - Math.floor(v); };
const rect = (a0, b0, a1, b1) => [[a0, b0], [a1, b0], [a1, b1], [a0, b1]];

/** → { solid: Kit, clear: Kit } (clear: glass and wire mesh) */
export function buildArch() {
  const s = new Kit(), clear = new Kit();
  // ---- the vault, ring by ring, clipped by the walls; the step between two of them
  const ACROSS = 20, over = vault;
  RINGS.forEach(([i0, i1, c], k) => {
    const rows = Math.ceil((i1 - i0) / 2.8), I = Array.from({ length: rows + 1 }, (_, r) => i0 + ((i1 - i0) * r) / rows), a = (i, j) => { const w = west(i) - 0.05, e = (i < 31.5 ? east(i) : 34.35) + 0.05; return w + ((e - w) * j) / ACROSS; };
    const n = (v) => dir((over(k, v + 0.05) - over(k, v - 0.05)) / 0.1, 0, -1), m = (v) => [R * Math.asin(Math.max(-1, Math.min(1, (v - c) / R)))];
    for (let r = 0; r < rows; r++) for (let j = 0; j < ACROSS; j++) {
      const q = [[I[r], j], [I[r], j + 1], [I[r + 1], j + 1], [I[r + 1], j]].map(([i, g]) => [a(i, g), i]);
      s.quad(q.map(([v, i]) => pt(v, i, over(k, v))), q.map(([v]) => n(v)), VAULT, COFFER, q.map(([v, i]) => [...m(v), i]));
    }
    const next = k < 3 ? (v) => over(k + 1, v) : () => GIRDER;
    for (let j = 0; j < ACROSS; j++) {
      // seen from the lower one's side, towards the higher; it reaches 6 cm up behind it
      const v0 = a(i1, j), v1 = a(i1, j + 1), [p0, p1, q0, q1] = [over(k, v0), over(k, v1), next(v0), next(v1)], y = [Math.min(p0, q0), Math.min(p1, q1), Math.max(p1, q1) + 0.06, Math.max(p0, q0) + 0.06];
      s.quad([pt(v0, i1, y[0]), pt(v1, i1, y[1]), pt(v1, i1, y[2]), pt(v0, i1, y[3])], dir(0, q0 + q1 < p0 + p1 ? -1 : 1), mul(VAULT, 0.9), ASHLAR, [[v0, y[0]], [v1, y[1]], [v1, y[2]], [v0, y[3]]]);
    }
  });
  // ---- south front: voussoirs, the wall over them, the slab with its railing
  const c = RINGS[0][2], V = 44, top = Math.asin(HALF / R);
  for (let k = 0; k < V; k++) {
    const t0 = -top + (2 * top * k) / V, t1 = -top + (2 * top * (k + 1)) / V, p = (t, r, i) => pt(c + r * Math.sin(t), i, CROWN - R + r * Math.cos(t)), r1 = R + VOUSSOIR * (0.94 + 0.12 * rnd(k)), tint = mul(STONE, 0.82 + 0.4 * rnd(k + 60)), i = FACE - 0.06;
    s.quad([p(t0, R, i), p(t1, R, i), p(t1, r1, i), p(t0, r1, i)], dir(0, -1), tint, ASHLAR, rect(k * 7.3 + 0.03, 0.02, k * 7.3 + 0.5, VOUSSOIR));
    s.quad([p(t0, R, i), p(t1, R, i), p(t1, R, FACE + 0.02), p(t0, R, FACE + 0.02)], dir(0, 0, -1), tint, PLAIN, rect(0, 0, 0.5, 0.1));
    const a0 = c + R * Math.sin(t0), a1 = c + R * Math.sin(t1), e = (t) => Math.min(SOUTH.y0 + 0.05, CROWN - R + (R + VOUSSOIR * 0.8) * Math.cos(t));
    s.quad([pt(a0, FACE, e(t0)), pt(a1, FACE, e(t1)), pt(a1, FACE, SOUTH.y0 + 0.05), pt(a0, FACE, SOUTH.y0 + 0.05)], dir(0, -1), mul(STONE, 0.9), ASHLAR, [[a0, e(t0)], [a1, e(t1)], [a1, SOUTH.y0], [a0, SOUTH.y0]]);
  }
  s.box([SOUTH.from, (SOUTH.out + SOUTH.in) / 2], [SOUTH.to, (SOUTH.out + SOUTH.in) / 2], SOUTH.in - SOUTH.out, SOUTH.y0, SOUTH.y1, PALE, CONCRETE);
  for (let k = 0; k + 1 < SOUTH_EAST.length; k++) {
    const [[a, o, n], [b, p, m]] = [SOUTH_EAST[k], SOUTH_EAST[k + 1]], { y0, y1 } = SOUTH, l = Math.hypot(b - a, p - o), out = dir(p - o, a - b), inn = dir(n - m, b - a), U = rect(a, 0, a + l, y1 - y0);
    s.quad([pt(a, o, y0), pt(b, p, y0), pt(b, p, y1), pt(a, o, y1)], out, PALE, CONCRETE, U); s.quad([pt(a, n, y0 - 0.3), pt(b, m, y0 - 0.3), pt(b, m, y1), pt(a, n, y1)], inn, PALE, CONCRETE, U);
    for (const [y, up] of [[y1, 1], [y0, -1]]) s.quad([pt(a, o, y), pt(b, p, y), pt(b, m, y), pt(a, n, y)], [0, up, 0], PALE, CONCRETE, [[a, o], [b, p], [b, m], [a, n]]);
    if (k + 2 === SOUTH_EAST.length) s.quad([pt(b, p, y0), pt(b, m, y0), pt(b, m, y1), pt(b, p, y1)], dir(b - a, p - o), PALE, CONCRETE, rect(0, 0, 1.1, y1 - y0));
  }
  s.box([41.1, 0.55], [42.8, 0.55], 1.3, 439.7, SOUTH.y0 + 0.02, mul(BROWN, 1.25), ASHLAR);
  const flat = (a0, a1, i0, i1, y0, y1, col, m) => s.quad([pt(a0, i0, y0), pt(a1, i0, y1), pt(a1, i1, y1), pt(a0, i1, y0)], [0, 1, 0], col, m, rect(a0, i0, a1, i1));
  flat(YARD[0], YARD[2], YARD[1], YARD[3], YARD[4], YARD[4], GREY, CONCRETE);
  { const { from: A, to: B, deep, y } = WING, l = Math.hypot(B[0] - A[0], B[1] - A[1]);                       // the wing wall, the ground behind it
    s.quad([pt(...A, 439.7), pt(...B, 439.7), pt(...B, y), pt(...A, y)], dir(0, -1), GREY, CONCRETE, rect(0, 0, l, y - 439.7));
    s.quad([pt(...A, y), pt(B[0] + 0.7, B[1], y), pt(B[0] + 0.7, deep, y), pt(A[0], deep, y)], [0, 1, 0], BALLAST, GRAVEL, rect(...A, B[0] + 0.7, deep)); }
  s.quad([pt(17.35, FACE - 0.01, 439.8), pt(17.72, FACE - 0.01, 439.8), pt(17.72, FACE - 0.01, SOUTH.y0), pt(17.35, FACE - 0.01, SOUTH.y0)], dir(0, -1), STONE, ASHLAR, rect(17.35, 439.8, 17.72, SOUTH.y0));
  // its side towards the street wall, which ends 0.8 m behind the front: without it one looks through the slit between the two (report 96)
  s.quad([pt(17.35, FACE - 0.01, 439.8), pt(17.35, 1.6, 439.8), pt(17.35, 1.6, SOUTH.y0), pt(17.35, FACE - 0.01, SOUTH.y0)], dir(-1, 0), mul(STONE, 0.92), ASHLAR, rect(0, 439.8, 1.1, SOUTH.y0));
  const rail = (A, B, y0, y1, posts, wires, h) => {                                                         // posts and thin rails between two places
    const l = Math.hypot(B[0] - A[0], B[1] - A[1]), n = Math.round(l / posts), p = (f) => [A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f], y = (f) => y0 + (y1 - y0) * f;
    for (let k = 0; k <= n; k++) { const q = p(k / n); s.box([q[0] - 0.025, q[1]], [q[0] + 0.025, q[1]], 0.05, y(k / n) - 0.3, y(k / n) + h, STEEL, PLAIN); }
    for (const w of wires) s.box(A, B, 0.03, y0 + w - 0.015, y0 + w + 0.015, STEEL, PLAIN, y1 + w - 0.015, y1 + w + 0.015);
  };
  rail([SOUTH.from, SOUTH.out + 0.06], [SOUTH.to, SOUTH.out + 0.06], SOUTH.y1, SOUTH.y1, 2.11, [0.3, 0.55, 0.8, 1.03], 1.05);
  for (let k = 0; k + 1 < SOUTH_EAST.length; k++) { const [[a, o], [b, p]] = [SOUTH_EAST[k], SOUTH_EAST[k + 1]]; rail([a, o + 0.06], [b, p + 0.06], SOUTH.y1, SOUTH.y1, 2.11, [0.3, 0.55, 0.8, 1.03], 1.05); }
  // the deck behind it, over the ground's own steps: walkway, ballast
  flat(13, 42.8, SOUTH.in - 0.02, 5, 446.51, 446.51, GREY, CONCRETE); flat(13, 42.8, 5, 9.7, 446.8, 446.78, BALLAST, GRAVEL);
  s.quad([pt(13, 5, 446.4), pt(42.8, 5, 446.4), pt(42.8, 5, 446.8), pt(13, 5, 446.8)], dir(0, -1), GREY, CONCRETE, rect(13, 0, 42.8, 0.4));
  // ---- walls from the street up into the vault, a pale band along the springing
  const wall = (P, side, band, to = null) => {
    let run = 0;
    for (let k = 0; k + 1 < P.length; k++) {
      const [A, B] = [P[k], P[k + 1]], L = Math.hypot(B[0] - A[0], B[1] - A[1]), nn = dir(-(B[1] - A[1]) * side, (B[0] - A[0]) * side);
      const cuts = [0, 1, ...[9.9, 18.2, 26.4, SPAN_IN].map((v) => (v - A[1]) / (B[1] - A[1] || 1e-9)).filter((f) => f > 0.001 && f < 0.999)].sort((x, y) => x - y);
      for (let q = 0; q + 1 < cuts.length; q++) {
        const p = (f) => [A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f], [f, g] = [cuts[q], cuts[q + 1]], [a, b] = [p(f), p(g)], up = (v, e) => to ?? ceiling(v[0], v[1] + e) + 0.12, y = [floor(...a) - 0.3, floor(...b) - 0.3, up(b, -0.01), up(a, 0.01)];
        const face = [pt(...a, y[0]), pt(...b, y[1]), pt(...b, y[2]), pt(...a, y[3])];
        s.quad(face, nn, DARK, RUBBLE, [[run + L * f, y[0]], [run + L * g, y[1]], [run + L * g, y[2]], [run + L * f, y[3]]]);
        if (band && a[1] < SPAN_IN) s.box(a, b, 0.2, band - 0.12, band + 0.12, mul(PALE, 0.62), CONCRETE);
      }
      run += L;
    }
  };
  wall(WEST, -1, 443.9); wall(EAST, 1, 443.4); wall(LANE, 1, 0, SOFFIT + 0.05);
  wall(LANE.map(([a, i]) => [a + 0.22, i - 0.45]), 1, 0, SOFFIT + 0.05);      // for its shadow: a single face let a line of sun through along its foot
  // ---- north part: slab on girders, the edge of the deck with walkway and mesh railing
  const n0 = 9.35, edge = (a) => [a, north(a)], C = 12;
  for (let k = 0; k < C; k++) {
    const a0 = n0 + ((DECK_TO - n0) * k) / C, a1 = n0 + ((DECK_TO - n0) * (k + 1)) / C, w = (a) => Math.min(north(a), Math.max(SPAN_IN, a > 34.3 ? LANE[0][1] + (a - 34.3) * 0.5138 : SPAN_IN));
    const back = (a) => w(a) - 0.6;      // in behind the wall: no joint for the sun
    s.quad([pt(a0, back(a0), SOFFIT), pt(a1, back(a1), SOFFIT), pt(...edge(a1), SOFFIT), pt(...edge(a0), SOFFIT)], [0, -1, 0], mul(GREY, 0.8), CONCRETE, [[a0, back(a0)], [a1, back(a1)], edge(a1), edge(a0)]);
    for (const f of [0.5]) { const a = a0 + (a1 - a0) * f; if (north(a) - w(a) > 0.6) s.box([a, w(a)], [a, north(a) - 0.3], 0.5, GIRDER, SOFFIT + 0.02, mul(GREY, 0.75), CONCRETE); }
    const y = [GIRDER, GIRDER, walkY(a1) + 0.06, walkY(a0) + 0.06];
    s.quad([pt(...edge(a0), y[0]), pt(...edge(a1), y[1]), pt(...edge(a1), y[2]), pt(...edge(a0), y[3])], dir(0.052, 1), PALE, CONCRETE, [[a0, y[0]], [a1, y[1]], [a1, y[2]], [a0, y[3]]]);
    const b = (a) => [a, north(a) - WALK];
    s.quad([pt(...edge(a0), y[3]), pt(...edge(a1), y[2]), pt(...b(a1), y[2]), pt(...b(a0), y[3])], [0, 1, 0], ASPHALT, CONCRETE, [edge(a0), edge(a1), b(a1), b(a0)]);
    s.quad([pt(...b(a0), 446.6), pt(...b(a1), 446.6), pt(...b(a1), y[2]), pt(...b(a0), y[3])], dir(-0.052, -1), GREY, CONCRETE, [[a0, 0], [a1, 0], [a1, 1.4], [a0, 1.4]]);
  }
  // the bed of the tracks up to the walkway, closed towards the street in the west
  { const L = [BED.from, n0, 20, 30, 40, BED.to], back = (a) => (a < n0 ? north(n0) - WALK : north(a) - WALK) + 0.05, dip = 0.3;
    for (let k = 0; k + 1 < L.length; k++) {
      const [a, b] = [L[k], L[k + 1]], lie = (i, j, d) => s.quad([pt(a, i(a), BED.y(a) - d), pt(b, i(b), BED.y(b) - d), pt(b, j(b), BED.y(b)), pt(a, j(a), BED.y(a))], [0, 1, 0], BALLAST, GRAVEL, [[a, i(a)], [b, i(b)], [b, j(b)], [a, j(a)]]);
      lie(() => BED.i, () => BED.level, dip); lie(() => BED.level, back, 0);
    }
    s.quad([pt(BED.from, back(n0), 440.5), pt(n0, back(n0), 440.5), pt(n0, back(n0), BED.y(n0)), pt(BED.from, back(n0), BED.y(n0))], dir(0, 1), DARK, RUBBLE, rect(BED.from, 440.5, n0, BED.y(n0))); }
  s.quad([pt(n0, SPAN_IN, GIRDER), pt(34.3, SPAN_IN, GIRDER), pt(34.3, SPAN_IN, SOFFIT), pt(n0, SPAN_IN, SOFFIT)], dir(0, 1), GREY, CONCRETE, rect(n0, 0, 34.3, 0.4));
  const A = [n0 + 0.1, north(n0) - 0.12], B = [DECK_TO - 0.1, north(DECK_TO) - 0.12], yA = walkY(n0) + 0.06, yB = walkY(DECK_TO) + 0.06;
  s.box(A, B, 0.22, yA - 0.02, yA + 0.14, PALE, CONCRETE, yB - 0.02, yB + 0.14);
  rail(A, B, yA, yB, 2, [0.2, 1.15], 1.17);
  clear.quad([pt(...A, yA + 0.2), pt(...B, yB + 0.2), pt(...B, yB + 1.15), pt(...A, yA + 1.15)], dir(0, 1), [0.3, 0.32, 0.32], MESH, rect(0, 0, 39, 0.95));
  clear.quad([pt(SOUTH.from, SOUTH.out + 0.07, SOUTH.y1 + 0.1), pt(SOUTH.to, SOUTH.out + 0.07, SOUTH.y1 + 0.1), pt(SOUTH.to, SOUTH.out + 0.07, SOUTH.y1 + 1.03), pt(SOUTH.from, SOUTH.out + 0.07, SOUTH.y1 + 1.03)], dir(0, -1), [0.3, 0.32, 0.32], MESH, rect(0, 0, 38, 0.93));
  // ---- lamps, shelter, bench, signs, pictures (invented ones)
  for (const [a, i] of LAMPS) { const y = Math.min(ceiling(a - 0.1, i), ceiling(a + 0.1, i)) - 0.02; s.box([a, i - 0.6], [a, i + 0.6], 0.16, y - 0.1, y + 0.08, [1, 0.72, 0.4], LAMP); }
  const { from, to, deep, y: roof } = SHELTER, e = (i, d) => [east(i) - d, i], glass = (p, q, y0, y1) => { const n = dir(-(q[1] - p[1]), q[0] - p[0]); clear.quad([pt(...p, y0), pt(...q, y0), pt(...q, y1), pt(...p, y1)], n, [0.5, 0.58, 0.58], GLASS, rect(0, 0, 1, 1)); };
  s.box(e(from - 0.15, deep / 2), e(to + 0.15, deep / 2), deep + 0.15, roof - 0.12, roof, [0.3, 0.31, 0.31], PLAIN);
  for (const i of [from, (from + to) / 2, to]) for (const d of [0.12, deep - 0.05]) { const [a, v] = e(i, d), y = floor(a, v); s.box([a - 0.035, v], [a + 0.035, v], 0.07, y, roof - 0.1, STEEL, PLAIN); }
  glass(e(from, deep - 0.08), e(from, 0.15), 440.65, roof - 0.15); glass(e(from, 0.14), e(to, 0.14), 440.75, roof - 0.15);
  s.box(e(from + 0.7, 0.5), e(to - 0.7, 0.5), 0.42, 440.98, 441.05, [0.3, 0.17, 0.08], PLAIN); for (const i of [from + 1, to - 1]) s.box(e(i - 0.05, 0.5), e(i + 0.05, 0.5), 0.35, 440.5, 440.99, STEEL, PLAIN);
  s.box([34.9, 16.75], [34.9, 17.25], 0.1, 440.72, 443.1, [0.75, 0.76, 0.76], PLAIN);
  s.box(e(5.2, 0.24), e(9.6, 0.24), 0.45, 440.1, 440.78, mul(PALE, 0.7), CONCRETE);
  const hang = (P, i0, i1, side, y0, y1, colour, m = PLAIN) => {                                           // a panel on a wall between i0 and i1
    const p = (i) => [P(i) + 0.06 * side, i], a = p(i0), b = p(i1), n = dir((b[1] - a[1]) * side, -(b[0] - a[0]) * side);
    s.quad([pt(...a, y0), pt(...b, y0), pt(...b, y1), pt(...a, y1)], n, colour, m, rect(0, 0, i1 - i0, y1 - y0));
  };
  hang(east, 1.2, 4.8, -1, 440.15, 441.75, [0.5, 0.5, 0.5], MURAL);
  const poster = (P, i0, i1, side, y0, y1, k) => { hang(P, i0 - 0.05, i1 + 0.05, side * 0.8, y0 - 0.05, y1 + 0.05, [0.55, 0.56, 0.56]); hang(P, i0, i1, side, y0, y1, k); };
  const RED = [0.45, 0.05, 0.04], BLUE = [0.05, 0.16, 0.4], SAND = [0.62, 0.5, 0.28], WHITE = [0.68, 0.68, 0.66];
  poster(east, 5.1, 6.2, -1, 440.95, 442.6, WHITE); poster(east, 7.5, 8.6, -1, 440.95, 442.6, RED); poster(east, 25, 28.4, -1, 441.7, 443.1, SAND);
  poster(west, 26.2, 28.6, 1, 442.2, 443.5, WHITE); poster(west, 29.2, 31.6, 1, 442.2, 443.5, WHITE);
  // on the wall beside the arch: three posters, a warning with an arrow, the round sign on the front
  const plate = (P, colour) => s.quad(P.map(([a, y]) => pt(a, -0.18, y)), dir(0, -1), colour, PLAIN, rect(0, 0, 1, 1));
  const box = (a0, a1, y0, y1, colour, i = -0.12) => s.box([a0, i], [a1, i], 0.08, y0, y1, colour, PLAIN);
  box(39.9, 40.75, 443.15, 443.6, WHITE); plate([[39.85, 443.65], [40.8, 443.65], [40.325, 444.5], [40.325, 444.5]], RED); s.quad([[40.03, 443.75], [40.62, 443.75], [40.325, 444.28], [40.325, 444.28]].map(([a, y]) => pt(a, -0.2, y)), dir(0, -1), WHITE, PLAIN, rect(0, 0, 1, 1));
  const disc = (a, y, r, i, colour) => { for (let k = 0; k < 8; k++) { const t = (k * Math.PI) / 4, q = t + Math.PI / 4, p = (v) => pt(a + r * Math.sin(v), i, y + r * Math.cos(v)); s.quad([pt(a, i, y), p(t), p((t + q) / 2), p(q)], dir(0, -1), colour, PLAIN, rect(0, 0, 1, 1)); } };
  disc(35, 446, 0.42, 0.36, RED); disc(35, 446, 0.31, 0.34, WHITE);
  return { solid: s, clear };
}
