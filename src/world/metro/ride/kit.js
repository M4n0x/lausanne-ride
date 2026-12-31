// Builds the rooms one rides through: plates with their light baked into the colours. Pure typed arrays (Node-safe).
// Attributes: position, color (colour x light), aMat = [kind, u, v] (m along and across, or the place in the sheet of signs), aSlide = [x, y, z, which doors].
export const TILE = 0, CONCRETE = 1, PLAIN = 2, LAMP = 3, STEEL = 4, BOARDS = 5, SIGN = 6, WOOD = 7, HOLES = 8, DAY = 9, SEAT = 10, SPECK = 11, SLAB = 12, MASONRY = 13, FORM = 14, PANEL = 15, ROOF = 16;
/** daylight in the street is about 1; down here it is far darker, and the eye gets used to it (as in the subways, world/subways/mesh.js) */
export const SHARE = 0.12;

const NONE = [0, 0, 0, 0], UV = [[0, 0], [1, 0], [1, 1], [0, 1]];

/** the way a plate faces */
function across([a, b, c, d]) {
  const x = c[0] - a[0], y = c[1] - a[1], z = c[2] - a[2], u = d[0] - b[0], v = d[1] - b[1], w = d[2] - b[2], n = [y * w - z * v, z * u - x * w, x * v - y * u], l = Math.hypot(...n) || 1;
  return n.map((e) => e / l);
}

export class Kit {
  constructor(light = () => 1) { this.pos = []; this.col = []; this.mat = []; this.slide = []; this.idx = []; this.n = 0; this.light = light; this.moves = NONE; this.own = null; this.grain = 1; }
  /** P: four corners round the plate; L: their places for the light (default P). `own`: light that is not the hall's (daylight outside); `grain`: a finer or coarser pattern */
  quad(P, c, kind = PLAIN, uv = UV, f = 1, L = P) {
    const lit = this.own ?? (kind === LAMP || kind === DAY || kind === ROOF ? 1 : null), n = lit === null && this.light.length > 1 ? across(L) : null;
    for (let k = 0; k < 4; k++) {
      const v = (lit ?? this.light(L[k], n)) * f;
      this.pos.push(P[k][0], P[k][1], P[k][2]); this.col.push(c[0] * v, c[1] * v, c[2] * v); this.mat.push(kind, uv[k][0], uv[k][1]); this.slide.push(...this.moves);
    }
    const i = this.n; if (this.grain !== 1) for (let v = this.mat.length - 12; v < this.mat.length; v += 3) { this.mat[v + 1] /= this.grain; this.mat[v + 2] /= this.grain; }
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3); this.n += 4;
  }
  arrays() {
    return { position: new Float32Array(this.pos), color: new Float32Array(this.col), aMat: new Float32Array(this.mat), aSlide: new Float32Array(this.slide), index: new Uint32Array(this.idx) };
  }
}

/** Plates in the frame of the line: s along it, o to the right of track 0, y over its rails */
export class LineKit extends Kit {
  constructor(L, light) { super(light); this.L = L; }
  /** the strip between a = (o, y) and b from s0 to s1, in pieces of `step`; (o, y, o', y'): it ends at another place than it begins */
  strip(s0, s1, a, b, c, kind = PLAIN, f = 1, step = 2, across = 0) {
    const n = Math.max(1, Math.ceil((s1 - s0) / step - 0.01)), wide = Math.hypot(b[0] - a[0], b[1] - a[1]), m = across ? Math.max(1, Math.ceil(wide / across)) : 1, L = this.L;
    for (let i = 0; i < n; i++) for (let k = 0; k < m; k++) {
      const s = s0 + ((s1 - s0) * i) / n, e = s0 + ((s1 - s0) * (i + 1)) / n, g = k / m, h = (k + 1) / m;
      const at = (p, t, c) => p[c] + ((p[c + 2] ?? p[c]) - p[c]) * t, P = (w, x, t) => [x, at(a, t, 0) + (at(b, t, 0) - at(a, t, 0)) * w, at(a, t, 1) + (at(b, t, 1) - at(a, t, 1)) * w];
      const Q = [P(g, s, i / n), P(g, e, (i + 1) / n), P(h, e, (i + 1) / n), P(h, s, i / n)];
      this.quad(Q.map((q) => L.point(...q)), c, kind, [[s, wide * g], [e, wide * g], [e, wide * h], [s, wide * h]], f, Q);
    }
  }
  /** a plate across the line at s: o0..o1, y0..y1 */
  across(s, o0, o1, y0, y1, c, kind = PLAIN, f = 1, uv = null) {
    if (o1 - o0 < 0.01 || y1 - y0 < 0.01) return;
    const n = Math.max(1, Math.round((o1 - o0) / 1.6)), P = (o, y) => this.L.point(s, o, y);
    for (let i = 0; i < n; i++) { const a = o0 + ((o1 - o0) * i) / n, b = o0 + ((o1 - o0) * (i + 1)) / n; this.quad([P(a, y0), P(b, y0), P(b, y1), P(a, y1)], c, kind, uv ?? [[a, y0], [b, y0], [b, y1], [a, y1]], f, [[s, a, y0], [s, b, y0], [s, b, y1], [s, a, y1]]); }
  }
  /** a box along the line; faces that nobody sees are left out by `skip` ('b' bottom, 't' top) */
  box(s0, s1, o0, o1, y0, y1, c, kind = PLAIN, f = 1, skip = 'b', step = 4) {
    this.strip(s0, s1, [o0, y0], [o0, y1], c, kind, f * 0.9, step); this.strip(s0, s1, [o1, y0], [o1, y1], c, kind, f * 0.9, step);
    if (!skip.includes('t')) this.strip(s0, s1, [o0, y1], [o1, y1], c, kind, f, step);
    if (!skip.includes('b')) this.strip(s0, s1, [o0, y0], [o1, y0], c, kind, f * 0.7, step);
    this.across(s0, o0, o1, y0, y1, c, kind, f * 0.8); this.across(s1, o0, o1, y0, y1, c, kind, f * 0.8);
  }
  /** a sign on a wall along the line at o, read from the side `face` (+1: from the right, -1: from the left, seen up the hill) */
  sign(s, w, o, y0, y1, face, r, f = 1) { // r: [u0, v0, u1, v1] in the sheet
    const P = (d, y) => this.L.point(s + d * face, o, y), v = [[s, o, y0], [s, o, y0], [s, o, y1], [s, o, y1]];
    this.quad([P(-w / 2, y0), P(w / 2, y0), P(w / 2, y1), P(-w / 2, y1)], [1, 1, 1], SIGN, [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]], f, v);
  }
  /** the same across the line at s; `to`: which way its reader looks (+1 up the hill) */
  signAcross(s, o, w, y0, y1, to, r, f = 1) {
    const P = (d, y) => this.L.point(s, o + d * to, y), v = [[s, o, y0], [s, o, y0], [s, o, y1], [s, o, y1]];
    this.quad([P(-w / 2, y0), P(w / 2, y0), P(w / 2, y1), P(-w / 2, y1)], [1, 1, 1], SIGN, [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]], f, v);
  }
  /** a round post or a drum */
  post(s, o, r, y0, y1, c, kind = PLAIN, n = 10, f = 1) {
    const at = (i) => { const a = (i / n) * 2 * Math.PI; return [s + Math.cos(a) * r, o + Math.sin(a) * r]; }, m = Math.max(1, Math.round((y1 - y0) / 1.5));
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const [a, b] = at(i), [d, e] = at(i + 1), lo = y0 + ((y1 - y0) * j) / m, hi = y0 + ((y1 - y0) * (j + 1)) / m, Q = [[a, b, lo], [d, e, lo], [d, e, hi], [a, b, hi]], w = (2 * Math.PI * r) / n;
      this.quad(Q.map((q) => this.L.point(...q)), c, kind, [[w * i, lo], [w * i + w, lo], [w * i + w, hi], [w * i, hi]], f, Q);
    }
  }
  /** a round plate lying at height y */
  disc(s, o, y, r, c, kind = PLAIN, f = 1) { const v = (i) => [s + Math.cos((i * Math.PI) / 4) * r, o + Math.sin((i * Math.PI) / 4) * r, y]; for (const i of [1, 3, 5]) this.plate([v(0), v(i), v(i + 1), v(i + 2)], c, kind, f); }
  /** a thin bar from a to b, [s, o, y] each: two plates crossing */
  bar(a, b, r, c, kind = STEEL, f = 1) {
    const d = b.map((v, i) => v - a[i]), l = Math.hypot(...d), u = Math.abs(d[2]) > 0.8 * l ? [0, 1, 0] : [0, 0, 1], n = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]], m = Math.hypot(...n), e = n.map((v) => (v / m) * r), g = [(e[1] * d[2] - e[2] * d[1]) / l, (e[2] * d[0] - e[0] * d[2]) / l, (e[0] * d[1] - e[1] * d[0]) / l];
    for (const w of [e, g]) this.plate([a.map((v, i) => v - w[i]), b.map((v, i) => v - w[i]), b.map((v, i) => v + w[i]), a.map((v, i) => v + w[i])], c, kind, f);
  }
  /** a beam across the hall: its underside and both faces */
  beam(s0, s1, o0, o1, y0, y1, c, kind = PLAIN, f = 1) { this.strip(s0, s1, [o0, y0], [o1, y0], c, kind, f, 4, 1.4); this.across(s0, o0, o1, y0, y1, c, kind, f); this.across(s1, o0, o1, y0, y1, c, kind, f); }
  /** any plate given as four corners [s, o, y] */
  plate(Q, c, kind = PLAIN, f = 1, uv = null) { const l = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), w = l(Q[0], Q[1]), h = l(Q[1], Q[2]); this.quad(Q.map((q) => this.L.point(...q)), c, kind, uv ?? [[0, 0], [w, 0], [w, h], [0, h]], f, Q); }
}
