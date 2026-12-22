// Tiny triangle-soup builder for the hero models (Node-safe: plain arrays, no three).
// Every vertex carries a linear RGB colour and a "glow" (warm emissive amount) — one material for all heroes.

const toLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const cache = new Map();
/** '#rrggbb' (sRGB) → [r, g, b] linear. */
export function rgb(hex, mul = 1) {
  const k = hex + mul;
  let v = cache.get(k);
  if (!v) {
    const n = parseInt(hex.slice(1), 16);
    v = [toLin(((n >> 16) & 255) / 255) * mul, toLin(((n >> 8) & 255) / 255) * mul, toLin((n & 255) / 255) * mul];
    cache.set(k, v);
  }
  return v;
}

export class Builder {
  constructor() { this.pos = []; this.col = []; this.glow = []; }
  get triangles() { return this.pos.length / 9; }
  tri(a, b, c, col, glow = 0) {
    this.pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    for (let k = 0; k < 3; k++) { this.col.push(col[0], col[1], col[2]); this.glow.push(glow); }
  }
  quad(a, b, c, d, col, glow = 0) { this.tri(a, b, c, col, glow); this.tri(a, c, d, col, glow); }
  /** Box from 8 corners: c[0..3] bottom ring, c[4..7] top ring (same order). */
  hexa(c, col, { top = col, glow = 0, bottom = false, sides = [true, true, true, true] } = {}) {
    for (let k = 0; k < 4; k++) {
      if (!sides[k]) continue;
      const j = (k + 1) % 4;
      this.quad(c[k], c[j], c[j + 4], c[k + 4], col, glow);
    }
    this.quad(c[4], c[5], c[6], c[7], top, glow);
    if (bottom) this.quad(c[0], c[3], c[2], c[1], col, glow);
  }
}

/** A local frame: origin o, unit axes T (along), U (up), N (out). p(a, b, c) = o + aT + bU + cN. */
export function frame(o, T, U, N) {
  return (a, b, c) => [o[0] + a * T[0] + b * U[0] + c * N[0], o[1] + a * T[1] + b * U[1] + c * N[1], o[2] + a * T[2] + b * U[2] + c * N[2]];
}
/** Frame on a vertical wall with outward horizontal normal (nx, nz): T = up × N … (right-handed, a → right when facing the wall). */
export function wallFrame(o, nx, nz) {
  const l = Math.hypot(nx, nz) || 1;
  nx /= l; nz /= l;
  return frame(o, [-nz, 0, nx].map((v) => -v), [0, 1, 0], [nx, 0, nz]);
}

/** Axis-aligned box in frame coordinates. */
export function fbox(B, F, a0, a1, b0, b1, c0, c1, col, opt) {
  B.hexa([F(a0, b0, c0), F(a1, b0, c0), F(a1, b0, c1), F(a0, b0, c1), F(a0, b1, c0), F(a1, b1, c0), F(a1, b1, c1), F(a0, b1, c1)], col, opt);
}

/**
 * Pointed (gothic) arch outline, closed, counter-clockwise in (a, b): base from (−w/2, b0) to (w/2, b0), straight
 * jambs up to the springing line hs, two arcs of radius k·w (+ grow) meeting at the apex.
 * `grow` offsets the outline outward (same arc centres), so outlines with equal seg have matching vertices.
 */
export function archOutline(w, hs, { k = 1, seg = 6, grow = 0, b0 = 0 } = {}) {
  const r = w / 2, R = k * w;
  const cx = r - R; // centre of the right-hand arc (left of the axis for k > 0.5)
  const Rg = R + grow;
  const th = Math.acos(Math.min(1, (R - r) / Rg));
  const pts = [[-r - grow, b0 - grow], [r + grow, b0 - grow], [r + grow, hs]];
  for (let i = 1; i <= seg; i++) { const t = (th * i) / seg; pts.push([cx + Rg * Math.cos(t), hs + Rg * Math.sin(t)]); }
  pts[pts.length - 1][0] = 0;
  for (let i = seg - 1; i >= 0; i--) { const t = (th * i) / seg; pts.push([-(cx + Rg * Math.cos(t)), hs + Rg * Math.sin(t)]); }
  return pts;
}
export const archRise = (w, k = 1, grow = 0) => { const r = w / 2, R = k * w; return Math.sqrt((R + grow) ** 2 - (R - r) ** 2); };

export function circleOutline(r, seg, b = 0) {
  const pts = [];
  for (let i = 0; i < seg; i++) { const t = (i / seg) * Math.PI * 2; pts.push([r * Math.cos(t), b + r * Math.sin(t)]); }
  return pts;
}

/** Convex polygon (fan from its centroid) at depth c. */
export function fan(B, F, pts, c, col, glow = 0) {
  let ca = 0, cb = 0;
  for (const [a, b] of pts) { ca += a; cb += b; }
  ca /= pts.length; cb /= pts.length;
  const ctr = F(ca, cb, c);
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    B.tri(ctr, F(p[0], p[1], c), F(q[0], q[1], c), col, glow);
  }
}

/**
 * Moulded ring between two matching outlines: front face at depth c1, outer side from c0 to c1, inner reveal from
 * cIn to c1. closed=false leaves the last edge open (arches standing on a sill).
 */
export function ring(B, F, inner, outer, c0, c1, col, { cIn = c0, closed = true, side = col, glow = 0, skip = null } = {}) {
  const n = inner.length;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    if (skip && skip(i)) continue;
    const j = (i + 1) % n;
    const a = inner[i], b = inner[j], A = outer[i], Bo = outer[j];
    B.quad(F(a[0], a[1], c1), F(b[0], b[1], c1), F(Bo[0], Bo[1], c1), F(A[0], A[1], c1), col, glow);
    B.quad(F(A[0], A[1], c1), F(Bo[0], Bo[1], c1), F(Bo[0], Bo[1], c0), F(A[0], A[1], c0), side, glow);
    if (cIn !== c1) B.quad(F(a[0], a[1], cIn), F(b[0], b[1], cIn), F(b[0], b[1], c1), F(a[0], a[1], c1), side, glow);
  }
}

/** Cylinder / cone frustum around a vertical axis at (x, z). */
export function cyl(B, x, z, y0, y1, r0, r1, seg, col, { top = col, glow = 0, cap = true } = {}) {
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * Math.PI * 2, b = ((i + 1) / seg) * Math.PI * 2;
    const p = (r, t, y) => [x + r * Math.cos(t), y, z + r * Math.sin(t)];
    B.quad(p(r0, a, y0), p(r0, b, y0), p(r1, b, y1), p(r1, a, y1), col, glow);
    if (cap && r1 > 0) B.tri([x, y1, z], p(r1, b, y1), p(r1, a, y1), top, glow);
  }
}

/** Oriented box centred on (x, y0..y1, z), half sizes hx (along heading h) and hz. */
export function obox(B, x, z, y0, y1, hx, hz, h, col, opt) {
  const c = Math.cos(h), s = Math.sin(h);
  const P = (a, b, y) => [x + a * c - b * s, y, z + a * s + b * c];
  B.hexa([P(-hx, -hz, y0), P(hx, -hz, y0), P(hx, hz, y0), P(-hx, hz, y0), P(-hx, -hz, y1), P(hx, -hz, y1), P(hx, hz, y1), P(-hx, hz, y1)], col, opt);
}
