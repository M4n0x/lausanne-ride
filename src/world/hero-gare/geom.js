// Indexed mesh builder for the Gare hero (Node-safe: typed arrays, no three.js).
// Coordinates are the station frame: x = u (along the building, west → east), y = absolute height, z = v (north →
// south). One part per material (B.use('stone') …). Every vertex: position, normal, linear RGB albedo, uv (metres)
// and `jt` (stone joint style: 0 smooth, 1 ashlar, 2 rusticated, 3 granite plinth; other materials: free use).
// UVs: walls get (metres along the wall, height), roofs (metres along the eave, metres up the slope); B.uvFn
// overrides (e.g. window panes 0..1).

const toLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const cache = new Map();
/** '#rrggbb' (sRGB) → linear [r, g, b] × mul. */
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
/** Deterministic hash → [0, 1). */
export function hash(a, b = 0, c = 0) {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** Colour jitter: multiply each channel by 1 ± amt (same factor, slight hue drift). */
export function jitter(col, seed, amt = 0.06) {
  const f = 1 + (hash(seed, 7) - 0.5) * 2 * amt, g = 1 + (hash(seed, 11) - 0.5) * amt * 0.5;
  return [col[0] * f * g, col[1] * f, col[2] * f / g];
}

class Part {
  constructor() {
    this.cap = 1024; this.n = 0; this.icap = 2048; this.ni = 0;
    this.pos = new Float32Array(this.cap * 3); this.nrm = new Float32Array(this.cap * 3);
    this.col = new Float32Array(this.cap * 3); this.uv = new Float32Array(this.cap * 2); this.jt = new Float32Array(this.cap);
    this.idx = new Uint32Array(this.icap);
  }
  grow(nv, ni) {
    if (this.n + nv > this.cap) {
      const c = Math.max(this.cap * 2, this.n + nv);
      const g = (a, k) => { const b = new Float32Array(c * k); b.set(a); return b; };
      this.pos = g(this.pos, 3); this.nrm = g(this.nrm, 3); this.col = g(this.col, 3); this.uv = g(this.uv, 2); this.jt = g(this.jt, 1);
      this.cap = c;
    }
    if (this.ni + ni > this.icap) {
      const c = Math.max(this.icap * 2, this.ni + ni);
      const b = new Uint32Array(c); b.set(this.idx); this.idx = b; this.icap = c;
    }
  }
  get triangles() { return this.ni / 3; }
}

export class Builder {
  constructor() { this.parts = {}; this.jt = 0; this.uvFn = null; this.use('stone'); }
  use(m) { const prev = this.m; this.m = m; this.p = this.parts[m] ??= new Part(); return prev; }
  get triangles() { let t = 0; for (const p of Object.values(this.parts)) t += p.triangles; return t; }

  /** Raw vertex → index. */
  v(p, n, c, uv) {
    const P = this.p, i = P.n++;
    P.pos[3 * i] = p[0]; P.pos[3 * i + 1] = p[1]; P.pos[3 * i + 2] = p[2];
    P.nrm[3 * i] = n[0]; P.nrm[3 * i + 1] = n[1]; P.nrm[3 * i + 2] = n[2];
    P.col[3 * i] = c[0]; P.col[3 * i + 1] = c[1]; P.col[3 * i + 2] = c[2];
    P.uv[2 * i] = uv[0]; P.uv[2 * i + 1] = uv[1]; P.jt[i] = this.jt;
    return i;
  }
  _uv(p, n) {
    if (this.uvFn) return this.uvFn(p, n);
    const hl = Math.hypot(n[0], n[2]);
    if (Math.abs(n[1]) < 0.6 && hl > 1e-6) { // wall: tangent = up × n (to the right when facing the wall)
      const tx = -n[2] / hl, tz = n[0] / hl;
      return [p[0] * tx + p[2] * tz, p[1]];
    }
    if (hl < 0.02) return [p[0], p[2]]; // flat
    // slope: along the eave (horizontal, ⟂ slope direction) and up the slope (true length)
    const dx = n[0] / hl, dz = n[2] / hl, cosA = Math.abs(n[1]);
    return [p[0] * -dz + p[2] * dx, -(p[0] * dx + p[2] * dz) / Math.max(0.2, cosA) * Math.sign(n[1])];
  }
  /** Planar polygon (convex, CCW seen from the front) with face normal; optional per-vertex uvs. */
  poly(pts, col, uvs = null, nrm = null) {
    const n = nrm || faceNormal(pts);
    this.p.grow(pts.length, (pts.length - 2) * 3);
    const base = this.p.n;
    for (let k = 0; k < pts.length; k++) this.v(pts[k], n, col, uvs ? uvs[k] : this._uv(pts[k], n));
    const P = this.p;
    for (let k = 1; k + 1 < pts.length; k++) { P.idx[P.ni++] = base; P.idx[P.ni++] = base + k; P.idx[P.ni++] = base + k + 1; }
  }
  quad(a, b, c, d, col, uvs) { this.poly([a, b, c, d], col, uvs); }
  tri(a, b, c, col) { this.poly([a, b, c], col); }

  /** Axis-aligned box [x0,x1]×[y0,y1]×[z0,z1]. faces: 'xXyYzZ' subset (x = −x side …). */
  box(x0, x1, y0, y1, z0, z1, col, faces = 'xXyYzZ') {
    if (faces.includes('x')) this.quad([x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [x0, y0, z0], col);
    if (faces.includes('X')) this.quad([x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], col);
    if (faces.includes('y')) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], col);
    if (faces.includes('Y')) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], col);
    if (faces.includes('z')) this.quad([x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0], col);
    if (faces.includes('Z')) this.quad([x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [x0, y0, z1], col);
  }
  /** Beam of rectangular section w × h between p0 and p1 (h along `up` projected ⟂ the axis). ends: cap them. */
  beam(p0, p1, w, h, col, up = [0, 1, 0], ends = false) {
    const ax = sub(p1, p0), L = len(ax);
    if (L < 1e-4) return;
    const d = scale(ax, 1 / L);
    let s = cross(d, up);
    if (len(s) < 1e-4) s = cross(d, [1, 0, 0]);
    s = norm(s); const t = cross(s, d);
    const c = (p, a, b) => [p[0] + s[0] * a + t[0] * b, p[1] + s[1] * a + t[1] * b, p[2] + s[2] * a + t[2] * b];
    const hw = w / 2, hh = h / 2;
    const A = [c(p0, -hw, -hh), c(p0, hw, -hh), c(p0, hw, hh), c(p0, -hw, hh)];
    const B = [c(p1, -hw, -hh), c(p1, hw, -hh), c(p1, hw, hh), c(p1, -hw, hh)];
    for (let k = 0; k < 4; k++) { const j = (k + 1) % 4; this.quad(A[k], A[j], B[j], B[k], col); }
    if (ends) { this.quad(A[3], A[2], A[1], A[0], col); this.quad(B[0], B[1], B[2], B[3], col); }
  }
  /** Vertical cylinder (smooth), angles a0..a1 (radians, 0 = +x, π/2 = +z), outward or inward faces. */
  cyl(cx, cz, r, y0, y1, col, { a0 = 0, a1 = 2 * Math.PI, seg = 24, inward = false, top = false, uvScale = 1 } = {}) {
    const n = Math.max(2, seg);
    this.p.grow((n + 1) * 2, n * 6);
    const P = this.p, base = P.n;
    for (let k = 0; k <= n; k++) {
      const a = a0 + (a1 - a0) * (k / n), ca = Math.cos(a), sa = Math.sin(a);
      const nn = inward ? [-ca, 0, -sa] : [ca, 0, sa];
      const s = r * (a - a0) * uvScale;
      this.v([cx + r * ca, y0, cz + r * sa], nn, col, [s, y0]);
      this.v([cx + r * ca, y1, cz + r * sa], nn, col, [s, y1]);
    }
    for (let k = 0; k < n; k++) {
      const i = base + 2 * k;
      if (inward) { P.idx[P.ni++] = i; P.idx[P.ni++] = i + 1; P.idx[P.ni++] = i + 3; P.idx[P.ni++] = i; P.idx[P.ni++] = i + 3; P.idx[P.ni++] = i + 2; }
      else { P.idx[P.ni++] = i; P.idx[P.ni++] = i + 2; P.idx[P.ni++] = i + 3; P.idx[P.ni++] = i; P.idx[P.ni++] = i + 3; P.idx[P.ni++] = i + 1; }
    }
    if (top) {
      const pts = [];
      for (let k = n; k >= 0; k--) { const a = a0 + (a1 - a0) * (k / n); pts.push([cx + r * Math.cos(a), y1, cz + r * Math.sin(a)]); }
      if (a1 - a0 < 2 * Math.PI - 1e-3) pts.push([cx, y1, cz]);
      this.poly(pts, col, null, [0, 1, 0]);
    }
  }
  /** Profile swept along a plan polyline path [[x, z], …] at base height y, mitred at corners. profile: [[out, up], …]
   *  traced like a cornice silhouette (from the wall bottom, up and out, back to the wall at the top): the outward
   *  normal is to the right of the trace. Offsets go to (−dz, dx) × side of the travel direction (dx, dz), i.e. for a
   *  path running +x, side = +1 pushes toward +z. */
  sweep(path, y, profile, col, { closed = false, side = 1 } = {}) {
    const n = path.length;
    const offs = [];
    for (let i = 0; i < n; i++) {
      const prev = path[closed ? (i - 1 + n) % n : Math.max(0, i - 1)], next = path[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
      const d0 = norm2(sub2(path[i], prev.length ? prev : path[i])), d1 = norm2(sub2(next, path[i]));
      const da = i === 0 && !closed ? d1 : d0, db = i === n - 1 && !closed ? d0 : d1;
      const na = [-da[1] * side, da[0] * side], nb = [-db[1] * side, db[0] * side];
      let m = [na[0] + nb[0], na[1] + nb[1]];
      const ml = Math.hypot(m[0], m[1]) || 1; m = [m[0] / ml, m[1] / ml];
      const k = 1 / Math.max(0.3, m[0] * na[0] + m[1] * na[1]);
      offs.push([m[0] * k, m[1] * k]);
    }
    const segs = closed ? n : n - 1;
    for (let i = 0; i < segs; i++) {
      const j = (i + 1) % n;
      for (let q = 0; q + 1 < profile.length; q++) {
        const [o0, h0] = profile[q], [o1, h1] = profile[q + 1];
        const P = (pi, o, h) => [path[pi][0] + offs[pi][0] * o, y + h, path[pi][1] + offs[pi][1] * o];
        const a = P(i, o0, h0), b = P(j, o0, h0), c = P(j, o1, h1), d = P(i, o1, h1);
        if (side > 0) this.quad(a, b, c, d, col); else this.quad(a, d, c, b, col);
      }
    }
  }
}

export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const len = (a) => Math.hypot(a[0], a[1], a[2]);
export const norm = (a) => scale(a, 1 / (len(a) || 1));
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const sub2 = (a, b) => [a[0] - b[0], a[1] - b[1]];
export const norm2 = (a) => { const l = Math.hypot(a[0], a[1]) || 1; return [a[0] / l, a[1] / l]; };
export function faceNormal(pts) {
  // Newell's method
  let nx = 0, ny = 0, nz = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]);
  }
  const l = Math.hypot(nx, ny, nz) || 1;
  return [nx / l, ny / l, nz / l];
}
