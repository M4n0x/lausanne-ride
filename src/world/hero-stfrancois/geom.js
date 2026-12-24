// Triangle-soup builder for the Place Saint-François hero models (Node-safe: plain arrays, no three).
// Adapted from src/world/heroes/geom.js (same conventions): one part per material (B.use('stone') …); every
// vertex carries a linear RGB albedo (textured materials divide it by their set's mean albedo), a UV in metres
// and a normal. UVs: box projection on the face's dominant axis, or B.uvp(p) → [u, v] when set.
// Normals: the face normal, or B.np(p) → [nx, ny, nz] when set (smooth columns, cones).

const toLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const cache = new Map();
/** '#rrggbb' (sRGB) → [r, g, b] linear, times mul. */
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
export const hash = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

/** Growable float array (avoids huge JS arrays of boxed numbers). */
class FA {
  constructor(n = 4096) { this.a = new Float32Array(n); this.n = 0; }
  grow(k) { if (this.n + k > this.a.length) { const b = new Float32Array(Math.max(this.a.length * 2, this.n + k)); b.set(this.a.subarray(0, this.n)); this.a = b; } }
  push3(x, y, z) { this.grow(3); const a = this.a; a[this.n++] = x; a[this.n++] = y; a[this.n++] = z; }
  push2(x, y) { this.grow(2); const a = this.a; a[this.n++] = x; a[this.n++] = y; }
  get array() { return this.a.subarray(0, this.n); }
}

export class Builder {
  constructor(mat = 'stone') { this.parts = {}; this.uvp = null; this.np = null; this.tint = null; this.vm = null; this.use(mat); }
  use(m) {
    const prev = this.m;
    this.m = m;
    this.p = this.parts[m] ??= { pos: new FA(), col: new FA(), uv: new FA(), nrm: new FA() };
    return prev;
  }
  get triangles() { let t = 0; for (const p of Object.values(this.parts)) t += p.pos.n / 9; return t; }
  tri(a, b, c, col) {
    const P = this.p;
    P.pos.push3(a[0], a[1], a[2]); P.pos.push3(b[0], b[1], b[2]); P.pos.push3(c[0], c[1], c[2]);
    const t = this.tint;
    const r = t ? col[0] * t[0] : col[0], g = t ? col[1] * t[1] : col[1], bl = t ? col[2] * t[2] : col[2];
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    // contact shadow baked into the albedo: soffits (cornices, balconies, hoods) see little sky, and B.vm(p) grades
    // single vertices (reveals, the wall under a cornice)
    const sh = ny < -0.6 ? 0.5 : ny < -0.25 ? 0.75 : 1;
    for (const p of [a, b, c]) { const k = this.vm ? sh * this.vm(p) : sh; P.col.push3(r * k, g * k, bl * k); }
    let q = this.uvp && [this.uvp(a), this.uvp(b), this.uvp(c)];
    // faces across the mapped wall (window reveals, sills) would smear its texture: they are mapped in their own plane,
    // carrying on from the wall at the edge they share with it
    if (q && Math.abs((q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[2][0] - q[0][0]) * (q[1][1] - q[0][1])) < 0.35 * l) {
      const h = Math.hypot(nx, nz);
      const tx = h > 0.3 ? -nz / h : 1, tz = h > 0.3 ? nx / h : 0, s0 = q[0][0] - (a[0] * tx + a[2] * tz);
      q = h > 0.3 ? [a, b, c].map((p, i) => [p[0] * tx + p[2] * tz + s0, q[i][1]]) : [a, b, c].map((p) => [p[0], p[2]]);
    }
    if (q) for (const v of q) P.uv.push2(v[0], v[1]);
    else {
      const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
      for (const p of [a, b, c]) {
        if (ay >= ax && ay >= az) P.uv.push2(p[0], p[2]);
        else if (ax >= az) P.uv.push2(p[2] * (nx > 0 ? -1 : 1), p[1]);
        else P.uv.push2(p[0] * (nz > 0 ? 1 : -1), p[1]);
      }
    }
    if (this.np) for (const p of [a, b, c]) { const q = this.np(p); P.nrm.push3(q[0], q[1], q[2]); }
    else for (let k = 0; k < 3; k++) P.nrm.push3(nx, ny, nz);
  }
  quad(a, b, c, d, col) { this.tri(a, b, c, col); this.tri(a, c, d, col); }
  /** Box from 8 corners: c[0..3] bottom ring, c[4..7] top ring (same order, counter-clockwise from above). */
  hexa(c, col, { top = col, bottom = false, sides = [true, true, true, true] } = {}) {
    for (let k = 0; k < 4; k++) {
      if (!sides[k]) continue;
      const j = (k + 1) % 4;
      this.quad(c[k], c[j], c[j + 4], c[k + 4], col);
    }
    if (top) this.quad(c[4], c[5], c[6], c[7], top);
    if (bottom) this.quad(c[0], c[3], c[2], c[1], col);
  }
}

/** Local frame: p(a, b, c) = o + a·T + b·U + c·N. */
export function frame(o, T, U, N) {
  return (a, b, c) => [o[0] + a * T[0] + b * U[0] + c * N[0], o[1] + a * T[1] + b * U[1] + c * N[1], o[2] + a * T[2] + b * U[2] + c * N[2]];
}
/** Frame on a vertical wall: s → right when facing the wall from outside, y absolute up, c out of the wall.
 *  Wall plane: x·nx + z·nz = d. */
export function wallFrame(nx, nz, d) {
  // right vector R = (nz, −nx) (facing the wall, i.e. looking along −n); origin on the plane at s = 0
  return (s, y, c) => [nx * (d + c) + nz * s, y, nz * (d + c) - nx * s];
}

/** Axis-aligned box in frame coordinates (a: along, b: up, c: out). */
export function fbox(B, F, a0, a1, b0, b1, c0, c1, col, opt) {
  B.hexa([F(a0, b0, c1), F(a1, b0, c1), F(a1, b0, c0), F(a0, b0, c0), F(a0, b1, c1), F(a1, b1, c1), F(a1, b1, c0), F(a0, b1, c0)], col, opt);
}

/** Polygon (convex or star-shaped from its centroid) at depth c, fan from the centroid. Facing +c when CCW in (a, b). */
export function fan(B, F, pts, c, col) {
  let ca = 0, cb = 0;
  for (const [a, b] of pts) { ca += a; cb += b; }
  ca /= pts.length; cb /= pts.length;
  const ctr = F(ca, cb, c);
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    B.tri(ctr, F(p[0], p[1], c), F(q[0], q[1], c), col);
  }
}

/** Side band of a closed/open outline between depths c0 (back) and c1 (front); normals point away from the
 *  outline's inside when `outward`, towards it otherwise (reveals). Outline CCW in (a, b). */
export function band(B, F, pts, c0, c1, col, { closed = true, outward = true } = {}) {
  const n = pts.length;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const p = pts[i], q = pts[(i + 1) % n];
    if (outward) B.quad(F(p[0], p[1], c1), F(p[0], p[1], c0), F(q[0], q[1], c0), F(q[0], q[1], c1), col);
    else B.quad(F(p[0], p[1], c0), F(p[0], p[1], c1), F(q[0], q[1], c1), F(q[0], q[1], c0), col);
  }
}

/** Flat ring between two matching outlines (same vertex count) at depth c (frame faces +c). */
export function flatRing(B, F, inner, outer, c, col, { closed = true } = {}) {
  const n = inner.length;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const j = (i + 1) % n;
    B.quad(F(inner[i][0], inner[i][1], c), F(outer[i][0], outer[i][1], c), F(outer[j][0], outer[j][1], c), F(inner[j][0], inner[j][1], c), col);
  }
}

/** Opening outline (CCW, starting bottom-left): rectangle, round arch ('round'), segmental ('seg'),
 *  pointed gothic ('pointed') of width w from b0 to b1 (top of the opening), centred on a = ac. */
export function openingOutline(ac, w, b0, b1, shape = 'rect', { seg = 8, grow = 0 } = {}) {
  const r = w / 2 + grow, y0 = b0 - grow;
  if (shape === 'rect') return [[ac - r, y0], [ac + r, y0], [ac + r, b1 + grow], [ac - r, b1 + grow]];
  if (shape === 'round') {
    const ys = b1 - w / 2; // springing
    const pts = [[ac - r, y0], [ac + r, y0]];
    for (let i = 0; i <= seg; i++) { const t = (Math.PI * i) / seg; pts.push([ac + r * Math.cos(t), ys + r * Math.sin(t)]); }
    return pts;
  }
  if (shape === 'seg') {
    const rise = Math.min(w * 0.18, b1 - b0), ys = b1 - rise; // segmental arch of rise `rise`
    const R = ((w / 2) ** 2 + rise * rise) / (2 * rise), cy = b1 - R; // circle centre below
    const th = Math.asin(Math.min(1, (w / 2) / R));
    const Rg = R + grow;
    const pts = [[ac - r, y0], [ac + r, y0], [ac + r, ys]];
    for (let i = 1; i < seg; i++) { const t = Math.PI / 2 - th + (2 * th * i) / seg; pts.push([ac + Rg * Math.cos(t), cy + Rg * Math.sin(t)]); }
    pts.push([ac - r, ys]);
    return pts;
  }
  // pointed: two arcs of radius k·w (k = 0.75 → slightly acute)
  const k = 0.8, R = k * w, ys = b1 - Math.sqrt(R * R - (R - w / 2) ** 2);
  const cxR = ac + w / 2 - R, cxL = ac - w / 2 + R; // centres of the right / left arcs
  const Rg = R + grow;
  const th = Math.acos(Math.min(1, (R - w / 2) / Rg));
  const pts = [[ac - r, y0], [ac + r, y0]];
  const h = Math.max(2, seg >> 1);
  for (let i = 0; i <= h; i++) { const t = (th * i) / h; pts.push([cxR + Rg * Math.cos(t), ys + Rg * Math.sin(t)]); }
  pts[pts.length - 1][0] = ac;
  for (let i = h - 1; i >= 0; i--) { const t = (th * i) / h; pts.push([cxL - Rg * Math.cos(t), ys + Rg * Math.sin(t)]); }
  return pts;
}

/** Cylinder / cone frustum around a vertical axis at (x, z); smooth side normals. a0..a1: angle range. */
export function cyl(B, x, z, y0, y1, r0, r1, seg, col, { top = col, cap = true, a0 = 0, a1 = Math.PI * 2 } = {}) {
  const k = (r0 - r1) / Math.max(1e-6, y1 - y0);
  const kn = 1 / Math.hypot(1, k);
  B.np = (p) => { const dx = p[0] - x, dz = p[2] - z, h = Math.hypot(dx, dz) || 1; return [(dx / h) * kn, k * kn, (dz / h) * kn]; };
  for (let i = 0; i < seg; i++) {
    const a = a0 + ((a1 - a0) * i) / seg, b = a0 + ((a1 - a0) * (i + 1)) / seg;
    const p = (r, t, y) => [x + r * Math.cos(t), y, z + r * Math.sin(t)];
    if (r1 > 1e-6) B.quad(p(r0, b, y0), p(r0, a, y0), p(r1, a, y1), p(r1, b, y1), col);
    else B.tri(p(r0, b, y0), p(r0, a, y0), [x, y1, z], col);
  }
  B.np = null;
  if (cap && top && r1 > 1e-6) for (let i = 0; i < seg; i++) {
    const a = a0 + ((a1 - a0) * i) / seg, b = a0 + ((a1 - a0) * (i + 1)) / seg;
    B.tri([x, y1, z], [x + r1 * Math.cos(b), y1, z + r1 * Math.sin(b)], [x + r1 * Math.cos(a), y1, z + r1 * Math.sin(a)], top);
  }
}

/** Lathe: profile [[r, y], ...] bottom → top around a vertical axis at (x, z). */
export function lathe(B, x, z, prof, seg, col, { a0 = 0, a1 = Math.PI * 2, capTop = true } = {}) {
  for (let i = 0; i + 1 < prof.length; i++) {
    const [r0, y0] = prof[i], [r1, y1] = prof[i + 1];
    if (Math.abs(y1 - y0) < 1e-6 && Math.abs(r1 - r0) < 1e-6) continue;
    if (Math.abs(y1 - y0) < 1e-4) { // flat annulus
      const up = r1 < r0;
      for (let k = 0; k < seg; k++) {
        const a = a0 + ((a1 - a0) * k) / seg, b = a0 + ((a1 - a0) * (k + 1)) / seg;
        const P = (r, t) => [x + r * Math.cos(t), y0, z + r * Math.sin(t)];
        if (up) B.quad(P(r0, b), P(r0, a), P(r1, a), P(r1, b), col); else B.quad(P(r0, a), P(r0, b), P(r1, b), P(r1, a), col);
      }
      continue;
    }
    cyl(B, x, z, Math.min(y0, y1), Math.max(y0, y1), y1 > y0 ? r0 : r1, y1 > y0 ? r1 : r0, seg, col, { cap: false, a0, a1 });
  }
  const [rt, yt] = prof[prof.length - 1];
  if (capTop && rt > 1e-6) cyl(B, x, z, yt - 1e-4, yt, rt, rt, seg, col, { cap: true, a0, a1 });
}

/** Oriented box centred on (x, z), y0..y1, half sizes hx (along heading h: x' = cos h, z' = sin h) and hz. */
export function obox(B, x, z, y0, y1, hx, hz, h, col, opt) {
  const c = Math.cos(h), s = Math.sin(h);
  const P = (a, b, y) => [x + a * c - b * s, y, z + a * s + b * c];
  B.hexa([P(-hx, -hz, y0), P(hx, -hz, y0), P(hx, hz, y0), P(-hx, hz, y0), P(-hx, -hz, y1), P(hx, -hz, y1), P(hx, hz, y1), P(-hx, hz, y1)], col, opt);
}

/** Extrude a moulding profile [[c, y], ...] (c = projection out of the wall, bottom → top) along s0..s1 in
 *  wall frame F, with end caps (`caps`: 'both' | 'none'). */
export function moulding(B, F, s0, s1, prof, col, { caps = true, uv = null } = {}) {
  const prevUv = B.uvp;
  for (let i = 0; i + 1 < prof.length; i++) {
    const [c0, y0] = prof[i], [c1, y1] = prof[i + 1];
    B.quad(F(s0, y0, c0), F(s1, y0, c0), F(s1, y1, c1), F(s0, y1, c1), col);
  }
  if (caps) {
    const n = prof.length;
    // caps: polygon between the profile and the wall (c = 0)
    for (let i = 0; i + 1 < n; i++) {
      const [c0, y0] = prof[i], [c1, y1] = prof[i + 1];
      B.quad(F(s0, y0, 0), F(s0, y0, c0), F(s0, y1, c1), F(s0, y1, 0), col);
      B.quad(F(s1, y1, 0), F(s1, y1, c1), F(s1, y0, c0), F(s1, y0, 0), col);
    }
  }
  const [cT, yT] = prof[prof.length - 1];
  if (cT > 0.005) B.quad(F(s0, yT, cT), F(s1, yT, cT), F(s1, yT, 0), F(s0, yT, 0), col); // top wash
  B.uvp = prevUv;
}

/** Ear-clipping-free triangulation of a simple polygon by fan (caller guarantees star-shaped) or earcut. */
export function polyFill(B, F, pts, c, col, earcut) {
  const flat = [];
  for (const p of pts) flat.push(p[0], p[1]);
  const idx = earcut(flat);
  for (let i = 0; i < idx.length; i += 3) {
    const a = pts[idx[i]], b = pts[idx[i + 1]], d = pts[idx[i + 2]];
    // keep CCW (front = +c)
    const cr = (b[0] - a[0]) * (d[1] - a[1]) - (d[0] - a[0]) * (b[1] - a[1]);
    if (cr >= 0) B.tri(F(a[0], a[1], c), F(b[0], b[1], c), F(d[0], d[1], c), col);
    else B.tri(F(a[0], a[1], c), F(d[0], d[1], c), F(b[0], b[1], c), col);
  }
}
