// hero-ouchy: triangle-soup builder (Node-safe: plain arrays, no three). Adapted from src/world/heroes/geom.js.
// One part per material (stone, roof, glass, paint). Every vertex carries: position, normal, uv (metres), a linear
// albedo (col) and two shader codes (k = [kind, extra]) read by materials.js.
// Winding: pass `want` (a direction) to tri/quad and the triangle is flipped to face it, so every face is wound
// to match its normal (the materials are double-sided; three.js flips the normal of back faces).

const toLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const cache = new Map();
/** '#rrggbb' (sRGB) → [r, g, b] linear, times mul. */
export function rgb(hex, mul = 1) {
  const key = hex + mul;
  let v = cache.get(key);
  if (!v) {
    const n = parseInt(hex.slice(1), 16);
    v = [toLin(((n >> 16) & 255) / 255) * mul, toLin(((n >> 8) & 255) / 255) * mul, toLin((n & 255) / 255) * mul];
    cache.set(key, v);
  }
  return v;
}
/** Clay tiles: the pattern 'terracotta' has this colour on the mean of its tiles, and the vertex colour tints it (materials.js): clay('#...') is the tint for a roof of that colour. */
export const CLAY = rgb('#c09a83');
export const clay = (hex) => rgb(hex).map((v, i) => v / CLAY[i]);
export const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const scale3 = (a, s) => [a[0] * s, a[1] * s, a[2] * s];

/** Deterministic hash → [0, 1). */
export function hash(a, b = 0, c = 0) {
  let h = 0x811c9dc5;
  for (const v of [a, b, c]) {
    h = Math.imul(h ^ (v | 0), 0x01000193);
    h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
  }
  return (h >>> 0) / 4294967296;
}

export class Builder {
  constructor() {
    this.parts = {};
    this.col = [0.5, 0.5, 0.5];
    this.k = [0, 0];
    this.uvf = null; // (p, n) → [u, v]
    this.np = null; // (p) → normal (smooth surfaces)
    this.use('stone');
  }
  use(m) {
    this.m = m;
    this.p = this.parts[m] ??= { pos: [], nrm: [], uv: [], col: [], k: [] };
    return this;
  }
  set(m, col, kind = 0, extra = 0) { this.use(m); this.col = col; this.k = [kind, extra]; return this; }
  get triangles() { let t = 0; for (const p of Object.values(this.parts)) t += p.pos.length / 9; return t; }
  tri(a, b, c, want = null) {
    let ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    let vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-10) return;
    nx /= l; ny /= l; nz /= l;
    if (want && nx * want[0] + ny * want[1] + nz * want[2] < 0) { const t = b; b = c; c = t; nx = -nx; ny = -ny; nz = -nz; }
    const P = this.p, n = [nx, ny, nz];
    for (const q of [a, b, c]) {
      P.pos.push(q[0], q[1], q[2]);
      if (this.np) { const m = this.np(q); P.nrm.push(m[0], m[1], m[2]); } else P.nrm.push(nx, ny, nz);
      let uv;
      if (this.uvf) uv = this.uvf(q, n);
      else {
        const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
        uv = ay >= ax && ay >= az ? [q[0], q[2]] : ax >= az ? [q[2], q[1]] : [q[0], q[1]];
      }
      P.uv.push(uv[0], uv[1]);
      P.col.push(this.col[0], this.col[1], this.col[2]);
      P.k.push(this.k[0], this.k[1]);
    }
  }
  quad(a, b, c, d, want = null) { this.tri(a, b, c, want); this.tri(a, c, d, want); }
  /** Convex polygon (fan). */
  poly(pts, want = null) { for (let i = 1; i + 1 < pts.length; i++) this.tri(pts[0], pts[i], pts[i + 1], want); }
  /**
   * Box in a frame F(a, b, c) → [x, y, z]; faces oriented outward. skip: set of face names to omit
   * ('a0','a1','b0','b1','c0','c1').
   */
  box(F, a0, a1, b0, b1, c0, c1, skip = null) {
    const P = (a, b, c) => F(a, b, c);
    const ctr = P((a0 + a1) / 2, (b0 + b1) / 2, (c0 + c1) / 2);
    const faces = {
      a0: [P(a0, b0, c0), P(a0, b1, c0), P(a0, b1, c1), P(a0, b0, c1)],
      a1: [P(a1, b0, c0), P(a1, b0, c1), P(a1, b1, c1), P(a1, b1, c0)],
      b0: [P(a0, b0, c0), P(a0, b0, c1), P(a1, b0, c1), P(a1, b0, c0)],
      b1: [P(a0, b1, c0), P(a1, b1, c0), P(a1, b1, c1), P(a0, b1, c1)],
      c0: [P(a0, b0, c0), P(a1, b0, c0), P(a1, b1, c0), P(a0, b1, c0)],
      c1: [P(a0, b0, c1), P(a0, b1, c1), P(a1, b1, c1), P(a1, b0, c1)],
    };
    for (const [name, q] of Object.entries(faces)) {
      if (skip && skip.includes(name)) continue;
      const fc = [(q[0][0] + q[2][0]) / 2, (q[0][1] + q[2][1]) / 2, (q[0][2] + q[2][2]) / 2];
      this.quad(q[0], q[1], q[2], q[3], [fc[0] - ctr[0], fc[1] - ctr[1], fc[2] - ctr[2]]);
    }
  }
  /** Frustum / cylinder around a vertical axis, smooth normals, outward. */
  cyl(x, z, y0, y1, r0, r1, seg, { cap = false, a0 = 0, a1 = Math.PI * 2, uvR = null } = {}) {
    const k = (r0 - r1) / Math.max(1e-6, y1 - y0), kn = 1 / Math.hypot(1, k);
    const prevNp = this.np, prevUv = this.uvf;
    this.np = (p) => { const dx = p[0] - x, dz = p[2] - z, h = Math.hypot(dx, dz) || 1; return [(dx / h) * kn, k * kn, (dz / h) * kn]; };
    const R = uvR ?? Math.max(r0, r1);
    this.uvf = (p) => [Math.atan2(p[2] - z, p[0] - x) * R, p[1]];
    const full = Math.abs(a1 - a0 - Math.PI * 2) < 1e-6;
    for (let i = 0; i < seg; i++) {
      let ta = a0 + ((a1 - a0) * i) / seg, tb = a0 + ((a1 - a0) * (i + 1)) / seg;
      const p = (r, t, y) => [x + r * Math.cos(t), y, z + r * Math.sin(t)];
      const tm = (ta + tb) / 2;
      // keep the atan2 seam out of the uv: fold the last segment of a full ring
      if (full && Math.sin(ta) < 0 && Math.sin(tb) >= 0 && Math.cos(tm) < 0) { /* seam segment: uv jump is tolerated */ }
      this.quad(p(r0, ta, y0), p(r0, tb, y0), p(r1, tb, y1), p(r1, ta, y1), [Math.cos(tm), 0.0001, Math.sin(tm)]);
    }
    this.np = prevNp; this.uvf = prevUv;
    if (cap && r1 > 0) for (let i = 0; i < seg; i++) {
      const ta = a0 + ((a1 - a0) * i) / seg, tb = a0 + ((a1 - a0) * (i + 1)) / seg;
      this.tri([x, y1, z], [x + r1 * Math.cos(ta), y1, z + r1 * Math.sin(ta)], [x + r1 * Math.cos(tb), y1, z + r1 * Math.sin(tb)], [0, 1, 0]);
    }
  }
}

/** Wall facet frame: P(u, y, out) on the facet plane (u along the tangent, out along the outward normal). */
export function facetFrame(f) {
  const nx = f.n[0], nz = f.n[1], tx = -nz, tz = nx, d = f.d;
  return { nx, nz, tx, tz, d, P: (u, y, o = 0) => [tx * u + nx * (d + o), y, tz * u + nz * (d + o)], N: [nx, 0, nz], T: [tx, 0, tz] };
}

/** Frame at an origin with horizontal axis T (unit [tx, tz]), up, and N = outward [nx, nz]: F(a, b, c). */
export function frame(o, tx, tz, nx, nz) {
  return (a, b, c) => [o[0] + a * tx + c * nx, o[1] + b, o[2] + a * tz + c * nz];
}

// ---------------------------------------------------------------------------------------- polygon clipping
/** Split convex polygon (2D [[u, y]...]) by the line a·u + b·y = c → [inside (≤ c), outside (> c)]. */
function splitPoly(poly, a, b, c) {
  const inn = [], out = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length];
    const dp = a * p[0] + b * p[1] - c, dq = a * q[0] + b * q[1] - c;
    const E = 1e-9; // a corner on the line belongs to both sides (left out of one, that side loses a triangle)
    if (dp <= E) inn.push(p);
    if (dp >= -E) out.push(p);
    if ((dp < -E && dq > E) || (dp > E && dq < -E)) {
      const t = dp / (dp - dq), m = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
      inn.push(m); out.push(m);
    }
  }
  return [solid(inn) ? inn : null, solid(out) ? out : null];
}
const solid = (p) => { let a = 0; for (let i = 1; i + 1 < p.length; i++) a += (p[i][0] - p[0][0]) * (p[i + 1][1] - p[0][1]) - (p[i + 1][0] - p[0][0]) * (p[i][1] - p[0][1]); return Math.abs(a) > 1e-9; };

/** Convex polygon minus axis-aligned rectangles [u0, u1, y0, y1] → convex pieces. */
export function subtractRects(poly, rects) {
  let pieces = [poly];
  for (const r of rects) {
    const next = [];
    for (const pc of pieces) {
      // quick reject
      let mu = Infinity, Mu = -Infinity, my = Infinity, My = -Infinity;
      for (const p of pc) { mu = Math.min(mu, p[0]); Mu = Math.max(Mu, p[0]); my = Math.min(my, p[1]); My = Math.max(My, p[1]); }
      if (Mu <= r[0] || mu >= r[1] || My <= r[2] || my >= r[3]) { next.push(pc); continue; }
      let rest = pc;
      for (const [a, b, c] of [[-1, 0, -r[0]], [1, 0, r[1]], [0, -1, -r[2]], [0, 1, r[3]]]) {
        if (!rest) break;
        const [inn, out] = splitPoly(rest, a, b, c);
        if (out) next.push(out);
        rest = inn;
      }
    }
    pieces = next;
  }
  return pieces;
}
