// Geometry kit of the cathedral model (Node-safe: typed arrays, no three).
//
// Everything is written in the cathedral's own axes: u along the nave (east +), y = metres above sea level, v south +,
// origin under the lantern spire (survey apex 134.52, −929.14; the nave runs 8.18° off the x axis). Parts are drawn in
// a "face" frame: a = to the right when you look at the wall from outside, b = height (absolute), c = outward.
// Openings are really cut: wall() leaves the hole, recess() steps back into it, so arcades and windows have depth.
// `near` false = the far model: same massing and silhouette, no mouldings, few sides.
import { rgb } from './geom.js';

export const AXIS = { x: 134.52, z: -929.14, c: 0.98982, s: 0.14231 };
/** Cathedral (u, v) → world [x, z]. */
export const toWorld = (u, v) => [AXIS.x + u * AXIS.c - v * AXIS.s, AXIS.z + u * AXIS.s + v * AXIS.c];

class Part {
  constructor(nv, ni) {
    this.pos = new Float32Array(nv * 3); this.nrm = new Int8Array(nv * 4); this.col = new Uint8Array(nv * 4);
    this.uv = new Float32Array(nv * 2); this.idx = new Uint32Array(ni); this.n = 0; this.ni = 0;
  }
  room(nv, ni) {
    if ((this.n + nv) * 3 > this.pos.length) {
      const g = (a) => { const b = new a.constructor(Math.max(a.length * 2, 1024)); b.set(a); return b; };
      this.pos = g(this.pos); this.nrm = g(this.nrm); this.col = g(this.col); this.uv = g(this.uv);
    }
    if (this.ni + ni > this.idx.length) { const b = new Uint32Array(this.idx.length * 2); b.set(this.idx); this.idx = b; }
  }
}

/** Arch curve from the right springing over the apex to the left one. k = arc radius / width: 0.5 round, 1 equilateral.
 *  g grows the outline outward (same centres), so all orders of one arch have matching points. */
const archCache = new Map();
export function archPts(w, k, seg, g = 0) {
  const key = `${w}|${k}|${seg}|${g}`;
  let out = archCache.get(key);
  if (out) return out;
  const R = k * w, cx = w / 2 - R, Rg = R + g, th = Math.acos(Math.max(-1, Math.min(1, (R - w / 2) / Rg)));
  out = [];
  for (let i = 0; i <= seg; i++) { const t = (th * i) / seg; out.push([i === seg ? 0 : cx + Rg * Math.cos(t), Rg * Math.sin(t)]); }
  for (let i = seg - 1; i >= 0; i--) out.push([-out[i][0], out[i][1]]);
  archCache.set(key, out);
  return out;
}
export const rise = (w, k, g = 0) => Math.sqrt((k * w + g) ** 2 - (k * w - w / 2) ** 2);

export class Kit {
  constructor(near = true) { this.near = near; this.parts = {}; this.use('stone'); this.color('#928b78'); this.face(0, 0, 0, 1); }
  use(m) { const prev = this.mat; this.mat = m; this.p = this.parts[m] ??= new Part(this.near ? 16384 : 4096, this.near ? 32768 : 8192); return prev; }
  color(hex, mul = 1) { const c = rgb(hex); this.cr = Math.min(255, Math.round(c[0] * mul * 255)); this.cg = Math.min(255, Math.round(c[1] * mul * 255)); this.cb = Math.min(255, Math.round(c[2] * mul * 255)); return this; }
  get triangles() { let t = 0; for (const p of Object.values(this.parts)) t += p.ni / 3; return t; }
  /** Wall frame at (u, v) with outward normal (nu, nv). */
  face(u, v, nu, nv) {
    const l = Math.hypot(nu, nv); nu /= l; nv /= l;
    this.fu = u; this.fv = v; this.nu = nu; this.nv = nv;
    [this.ox, this.oz] = toWorld(u, v);
    // T = (nv, −nu) in (u, v): right-handed with up and N
    this.tx = nv * AXIS.c + nu * AXIS.s; this.tz = nv * AXIS.s - nu * AXIS.c;
    this.nx = nu * AXIS.c - nv * AXIS.s; this.nz = nu * AXIS.s + nv * AXIS.c;
    this.uo = u * nv - v * nu; // texture runs on across coplanar frames
    return this;
  }
  /** Shift the frame inside itself (keeps the orientation). */
  shift(da, dc) { return this.face(this.fu + da * this.nv + dc * this.nu, this.fv - da * this.nu + dc * this.nv, this.nu, this.nv); }
  vtx(a, b, c, na, nb, nc, s, t) {
    const p = this.p, i = p.n * 3, j = p.n * 4;
    p.pos[i] = this.ox + a * this.tx + c * this.nx; p.pos[i + 1] = b; p.pos[i + 2] = this.oz + a * this.tz + c * this.nz;
    p.nrm[j] = Math.round((na * this.tx + nc * this.nx) * 127); p.nrm[j + 1] = Math.round(nb * 127); p.nrm[j + 2] = Math.round((na * this.tz + nc * this.nz) * 127);
    p.col[j] = this.cr; p.col[j + 1] = this.cg; p.col[j + 2] = this.cb; p.col[j + 3] = 255;
    p.uv[p.n * 2] = s; p.uv[p.n * 2 + 1] = t;
    return p.n++;
  }
  /** Planar quad (counter-clockwise from outside); a zero edge gives a triangle. Texture: courses run level. */
  quad(a0, b0, c0, a1, b1, c1, a2, b2, c2, a3, b3, c3) {
    const p = this.p; p.room(4, 6);
    const ux = a2 - a0, uy = b2 - b0, uz = c2 - c0, wx = a3 - a1, wy = b3 - b1, wz = c3 - c1;
    let na = uy * wz - uz * wy, nb = uz * wx - ux * wz, nc = ux * wy - uy * wx;
    const l = Math.hypot(na, nb, nc);
    if (l < 1e-9) return;
    na /= l; nb /= l; nc /= l;
    const h = Math.hypot(na, nc);
    let ha = 1, hc = 0, sl = 1, flat = h < 0.25;
    if (!flat) { ha = nc / h; hc = -na / h; sl = 1 / h; }
    const V = (a, b, c) => (flat ? this.vtx(a, b, c, na, nb, nc, a + this.uo, c) : this.vtx(a, b, c, na, nb, nc, a * ha + c * hc + this.uo, b * sl));
    const i0 = V(a0, b0, c0); V(a1, b1, c1); V(a2, b2, c2); V(a3, b3, c3);
    const I = p.idx;
    I[p.ni++] = i0; I[p.ni++] = i0 + 1; I[p.ni++] = i0 + 2; I[p.ni++] = i0; I[p.ni++] = i0 + 2; I[p.ni++] = i0 + 3;
  }
  /** Quad with its own texture coordinates [s0, t0, … s3, t3] (carved bands). */
  quadUv(a0, b0, c0, a1, b1, c1, a2, b2, c2, a3, b3, c3, uv) {
    const p = this.p, i = p.n;
    this.quad(a0, b0, c0, a1, b1, c1, a2, b2, c2, a3, b3, c3);
    if (p.n > i) p.uv.set(uv, i * 2);
  }
  tri(a0, b0, c0, a1, b1, c1, a2, b2, c2) {
    this.quad(a0, b0, c0, a1, b1, c1, a2, b2, c2, a2, b2, c2);
    this.p.ni -= 3; // drop the empty second half
  }
  /** Box; `f` lists the faces to draw: f(ront) r(ight) l(eft) t(op) b(ottom) k (back). */
  box(a0, a1, b0, b1, c0, c1, f = 'frlt') {
    if (f.includes('f')) this.quad(a0, b0, c1, a1, b0, c1, a1, b1, c1, a0, b1, c1);
    if (f.includes('r')) this.quad(a1, b0, c1, a1, b0, c0, a1, b1, c0, a1, b1, c1);
    if (f.includes('l')) this.quad(a0, b0, c0, a0, b0, c1, a0, b1, c1, a0, b1, c0);
    if (f.includes('t')) this.quad(a0, b1, c1, a1, b1, c1, a1, b1, c0, a0, b1, c0);
    if (f.includes('b')) this.quad(a0, b0, c0, a1, b0, c0, a1, b0, c1, a0, b0, c1);
    if (f.includes('k')) this.quad(a1, b0, c0, a0, b0, c0, a0, b1, c0, a1, b1, c0);
  }
  /**
   * Wall in the plane c, from a0 to a1, b0 up to `top` (number or polyline [[a, b], …]), with arched holes
   * {a, b (sill), w, hs (springing, absolute), k, seg, g}: left to right, not overlapping.
   */
  wall(a0, a1, b0, top, holes = [], c = 0, back = false) {
    const T = typeof top === 'number' ? null : top;
    const tb = (x) => {
      if (!T) return top;
      for (let i = 1; i < T.length; i++) if (x <= T[i][0] + 1e-6) { const p = T[i - 1], q = T[i], d = q[0] - p[0]; return d < 1e-6 ? q[1] : p[1] + ((q[1] - p[1]) * (x - p[0])) / d; }
      return T[T.length - 1][1];
    };
    const strip = (x0, y0, x1, y1) => { // from the lower line up to the top
      const cuts = [x0];
      if (T) for (const p of T) if (p[0] > x0 + 1e-4 && p[0] < x1 - 1e-4) cuts.push(p[0]);
      cuts.push(x1);
      for (let i = 1; i < cuts.length; i++) {
        const p = cuts[i - 1], q = cuts[i], f = (x) => y0 + ((y1 - y0) * (x - x0)) / (x1 - x0 || 1);
        if (back) this.quad(q, f(q), c, p, f(p), c, p, tb(p), c, q, tb(q), c);
        else this.quad(p, f(p), c, q, f(q), c, q, tb(q), c, p, tb(p), c);
      }
    };
    let x = a0;
    for (const h of holes) {
      const g = h.g ?? 0, hw = h.w / 2 + g, L = h.a - hw, R = h.a + hw;
      if (L > x + 1e-4) strip(x, b0, L, b0);
      if (h.b > b0 + 1e-4) {
        if (back) this.quad(R, b0, c, L, b0, c, L, h.b, c, R, h.b, c); else this.quad(L, b0, c, R, b0, c, R, h.b, c, L, h.b, c);
      }
      const P = archPts(h.w, h.k, h.seg, g);
      for (let i = P.length - 1; i > 0; i--) strip(h.a + P[i][0], h.hs + P[i][1], h.a + P[i - 1][0], h.hs + P[i - 1][1]);
      x = R;
    }
    if (a1 > x + 1e-4) strip(x, b0, a1, b0);
  }
  /** Inside faces of an arched hole from depth c1 (front) back to c0. */
  reveal(h, c0, c1, { sill = true, g = h.g ?? 0 } = {}) {
    const P = archPts(h.w, h.k, h.seg, g), hw = h.w / 2 + g;
    this.quad(h.a + hw, h.b, c1, h.a + hw, h.hs, c1, h.a + hw, h.hs, c0, h.a + hw, h.b, c0);
    this.quad(h.a - hw, h.hs, c1, h.a - hw, h.b, c1, h.a - hw, h.b, c0, h.a - hw, h.hs, c0);
    for (let i = 1; i < P.length; i++) this.quad(h.a + P[i - 1][0], h.hs + P[i - 1][1], c1, h.a + P[i][0], h.hs + P[i][1], c1, h.a + P[i][0], h.hs + P[i][1], c0, h.a + P[i - 1][0], h.hs + P[i - 1][1], c0);
    if (sill) this.quad(h.a - hw, h.b, c1, h.a + hw, h.b, c1, h.a + hw, h.b, c0, h.a - hw, h.b, c0);
  }
  /** Flat band between two growths of one arch, in the plane c (jambs included unless jamb = false). */
  archBand(h, g0, g1, c, { jamb = true } = {}) {
    const P = archPts(h.w, h.k, h.seg, g0), Q = archPts(h.w, h.k, h.seg, g1), w0 = h.w / 2 + g0, w1 = h.w / 2 + g1;
    if (jamb) {
      this.quad(h.a + w0, h.b, c, h.a + w1, h.b, c, h.a + w1, h.hs, c, h.a + w0, h.hs, c);
      this.quad(h.a - w1, h.b, c, h.a - w0, h.b, c, h.a - w0, h.hs, c, h.a - w1, h.hs, c);
    }
    for (let i = 1; i < P.length; i++) this.quad(h.a + P[i - 1][0], h.hs + P[i - 1][1], c, h.a + Q[i - 1][0], h.hs + Q[i - 1][1], c, h.a + Q[i][0], h.hs + Q[i][1], c, h.a + P[i][0], h.hs + P[i][1], c);
  }
  /** Projecting arch moulding (hood, archivolt): face at c1, sides back to c0. */
  archMould(h, g0, g1, c0, c1, opt = {}) {
    this.archBand(h, g0, g1, c1, { jamb: !!opt.jamb });
    const P = archPts(h.w, h.k, h.seg, g0), Q = archPts(h.w, h.k, h.seg, g1);
    for (let i = 1; i < P.length; i++) {
      this.quad(h.a + Q[i - 1][0], h.hs + Q[i - 1][1], c1, h.a + Q[i - 1][0], h.hs + Q[i - 1][1], c0, h.a + Q[i][0], h.hs + Q[i][1], c0, h.a + Q[i][0], h.hs + Q[i][1], c1);
      this.quad(h.a + P[i - 1][0], h.hs + P[i - 1][1], c0, h.a + P[i - 1][0], h.hs + P[i - 1][1], c1, h.a + P[i][0], h.hs + P[i][1], c1, h.a + P[i][0], h.hs + P[i][1], c0);
    }
  }
  /** Glass (or any fill) in an arched opening, in the plane c. */
  pane(h, c, g = h.g ?? 0) {
    const P = archPts(h.w, h.k, h.seg, g), hw = h.w / 2 + g;
    this.quad(h.a - hw, h.b, c, h.a + hw, h.b, c, h.a + hw, h.hs, c, h.a - hw, h.hs, c);
    for (let i = 0, j = P.length - 1; i < j - 0; i++, j--) if (j - i > 1) this.quad(h.a + P[j][0], h.hs + P[j][1], c, h.a + P[i][0], h.hs + P[i][1], c, h.a + P[i + 1][0], h.hs + P[i + 1][1], c, h.a + P[j - 1][0], h.hs + P[j - 1][1], c);
  }
  /**
   * Surface of revolution about the vertical axis at (a, c). prof = [[r, b], …] bottom → top. Smooth around, creased
   * between the profile's segments; flat = one normal per side (octagons). from/to in turns, 0 = +a towards +c.
   */
  lathe(a, c, prof, seg, { flat = false, rot = 0, from = 0, to = 1 } = {}) {
    const p = this.p, n = Math.max(1, Math.round(seg * (to - from)));
    for (let s = 1; s < prof.length; s++) {
      const [r0, y0] = prof[s - 1], [r1, y1] = prof[s];
      if (r0 < 1e-6 && r1 < 1e-6) continue;
      const dl = Math.hypot(r1 - r0, y1 - y0) || 1, nr = (y1 - y0) / dl, ny = (r0 - r1) / dl, rm = Math.max(r0, r1);
      p.room(4 * n + 4, 6 * n);
      const tri = r1 < 1e-6 ? 1 : r0 < 1e-6 ? 2 : 0;
      for (let i = 0; i <= (flat ? n - 1 : n); i++) {
        const t0 = (from + ((to - from) * i) / n + rot) * 2 * Math.PI, t1 = (from + ((to - from) * (i + 1)) / n + rot) * 2 * Math.PI;
        if (flat) {
          const tm = (t0 + t1) / 2, k = Math.cos((t1 - t0) / 2), dm = Math.hypot((r1 - r0) * k, y1 - y0) || 1, mr = (y1 - y0) / dm, my = ((r0 - r1) * k) / dm;
          const C = Math.cos(tm) * mr, S = Math.sin(tm) * mr, half = rm * Math.sin((t1 - t0) / 2);
          // seen from outside: t0 is on the right (t grows from +a towards +c, i.e. to the left)
          const i0 = this.vtx(a + r0 * Math.cos(t1), y0, c + r0 * Math.sin(t1), C, my, S, -half * (r0 / rm) + i * half * 2, y0 + (tri ? 0 : 0));
          this.vtx(a + r0 * Math.cos(t0), y0, c + r0 * Math.sin(t0), C, my, S, half * (r0 / rm) + i * half * 2, y0);
          this.vtx(a + r1 * Math.cos(t0), y1, c + r1 * Math.sin(t0), C, my, S, half * (r1 / rm) + i * half * 2, y0 + dm);
          this.vtx(a + r1 * Math.cos(t1), y1, c + r1 * Math.sin(t1), C, my, S, -half * (r1 / rm) + i * half * 2, y0 + dm);
          this.idx4(i0, i0 + 1, i0 + 2, i0 + 3, tri);
        } else {
          const C = Math.cos(t0), S = Math.sin(t0), q = (from + ((to - from) * i) / n) * 2 * Math.PI * rm;
          const i0 = this.vtx(a + r0 * C, y0, c + r0 * S, C * nr, ny, S * nr, q, y0);
          this.vtx(a + r1 * C, y1, c + r1 * S, C * nr, ny, S * nr, q, y1);
          if (i < n) this.idx4(i0 + 2, i0, i0 + 1, i0 + 3, tri);
        }
      }
    }
  }
  idx4(a, b, c, d, tri = 0) {
    const p = this.p, I = p.idx;
    if (tri !== 2) { I[p.ni++] = a; I[p.ni++] = b; I[p.ni++] = c; }
    if (tri !== 1) { I[p.ni++] = a; I[p.ni++] = c; I[p.ni++] = d; }
  }
  /** Column with moulded base, shaft, flaring capital and abacus (far: a four-sided shaft). */
  col(a, c, b0, b1, r, { seg = 8, cap = true, rough = false } = {}) {
    if (!this.near) { this.lathe(a, c, [[r * 1.15, b0], [r * 1.15, b1]], 4, { flat: true, rot: 0.125 }); return; }
    const h = b1 - b0, ch = cap ? Math.min(3.4 * r, h * 0.2) : 0, bh = Math.min(1.6 * r, h * 0.1);
    if (rough) { this.lathe(a, c, [[r, b0], [r, b1]], seg); return; }
    this.lathe(a, c, [[r * 1.5, b0], ...(r > 0.1 ? [[r * 1.5, b0 + bh * 0.45]] : []), [r, b0 + bh], [r, b1 - ch], [r * 1.65, b1 - ch * 0.22]], seg);
    if (cap) this.box(a - r * 1.8, a + r * 1.8, b1 - ch * 0.22, b1, c - r * 1.8, c + r * 1.8, 'frlb');
  }
  /** Moulding extruded along a: prof = [[c, b offset], …] from bottom to top. */
  mould(a0, a1, b, prof, caps = true) {
    for (let i = 1; i < prof.length; i++) {
      const [c0, y0] = prof[i - 1], [c1, y1] = prof[i];
      this.quad(a0, b + y0, c0, a1, b + y0, c0, a1, b + y1, c1, a0, b + y1, c1);
    }
    if (!caps) return;
    let m = 0; for (const q of prof) m = Math.max(m, q[0]);
    const y0 = prof[0][1], y1 = prof[prof.length - 1][1];
    this.quad(a1, b + y0, m * 0.8, a1, b + y0, 0, a1, b + y1, 0, a1, b + y1, m * 0.8);
    this.quad(a0, b + y0, 0, a0, b + y0, m * 0.8, a0, b + y1, m * 0.8, a0, b + y1, 0);
  }
  /** Moulding round a closed (or open) polygon [[u, v], …] in plan (cathedral axes), mitred; prof [[outset, y], …]. */
  ringMould(poly, prof, closed = true) {
    const n = poly.length;
    let A = 0;
    for (let i = 0; i < n; i++) { const p = poly[i], q = poly[(i + 1) % n]; A += p[0] * q[1] - q[0] * p[1]; }
    const P = A > 0 ? poly : [...poly].reverse(); // (u, v) with v south: positive = clockwise from above
    const nor = (p, q) => { const d = [q[0] - p[0], q[1] - p[1]], l = Math.hypot(...d) || 1; return [d[1] / l, -d[0] / l]; };
    const off = (i, o) => {
      const p = P[i], a = closed || i > 0 ? nor(P[(i + n - 1) % n], p) : null, b = closed || i < n - 1 ? nor(p, P[(i + 1) % n]) : null;
      const m = a && b ? [a[0] + b[0], a[1] + b[1]] : a || b, k = a && b ? (2 * o) / (m[0] ** 2 + m[1] ** 2) : o;
      return [p[0] + m[0] * k, p[1] + m[1] * k];
    };
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const j = (i + 1) % n, N = nor(P[i], P[j]);
      this.face(P[i][0], P[i][1], N[0], N[1]);
      const loc = (q) => { const du = q[0] - this.fu, dv = q[1] - this.fv; return [du * this.nv - dv * this.nu, du * this.nu + dv * this.nv]; };
      for (let s = 1; s < prof.length; s++) {
        const [o0, y0] = prof[s - 1], [o1, y1] = prof[s];
        const p0 = loc(off(j, o0)), p1 = loc(off(i, o0)), p2 = loc(off(i, o1)), p3 = loc(off(j, o1));
        this.quad(p0[0], y0, p0[1], p1[0], y0, p1[1], p2[0], y1, p2[1], p3[0], y1, p3[1]);
      }
    }
  }
  /** Vertical walls round a polygon, optional flat lid. */
  prism(poly, b0, b1, lid = false) {
    this.ringMould(poly, [[0, b0], [0, b1]]);
    if (!lid) return;
    this.face(0, 0, 0, 1); // a = u, c = v
    let u = 0, v = 0; for (const p of poly) { u += p[0] / poly.length; v += p[1] / poly.length; }
    for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length], s = (p[0] - u) * (q[1] - v) - (q[0] - u) * (p[1] - v); if (s < 0) this.tri(u, b1, v, p[0], b1, p[1], q[0], b1, q[1]); else this.tri(u, b1, v, q[0], b1, q[1], p[0], b1, p[1]); }
  }
  /** Sloping (weathered) top of a buttress step: from the front edge (c1, b) up to the back (c0, b + h), with a drip. */
  weather(a0, a1, b, h, c0, c1, lip = 0.07) {
    const l = this.near ? lip : 0;
    if (l) this.box(a0 - l, a1 + l, b - 0.14, b, c0, c1 + l, 'frlb');
    this.quad(a0 - l, b, c1 + l, a1 + l, b, c1 + l, a1 + l, b + h, c0, a0 - l, b + h, c0);
    this.tri(a1 + l, b, c1 + l, a1 + l, b, c0, a1 + l, b + h, c0);
    this.tri(a0 - l, b, c0, a0 - l, b, c1 + l, a0 - l, b + h, c0);
  }
  /** Saddle-back cap (little gable facing out), ridge along c. */
  gablet(a0, a1, b, h, c0, c1, o = 0.08) {
    const m = (a0 + a1) / 2, l = this.near ? o : 0.02;
    this.tri(a0, b, c1, a1, b, c1, m, b + h, c1);
    const t = this.near ? 0.1 : 0, dy = (l * h) / (m - a0);
    this.quad(a1 + l, b - dy + t, c1 + l, a1 + l, b - dy + t, c0, m, b + h + t, c0, m, b + h + t, c1 + l);
    this.quad(a0 - l, b - dy + t, c0, a0 - l, b - dy + t, c1 + l, m, b + h + t, c1 + l, m, b + h + t, c0);
    if (t) { // slab edge on the front
      this.quad(a0 - l, b - dy, c1 + l, m, b + h, c1 + l, m, b + h + t, c1 + l, a0 - l, b - dy + t, c1 + l);
      this.quad(m, b + h, c1 + l, a1 + l, b - dy, c1 + l, a1 + l, b - dy + t, c1 + l, m, b + h + t, c1 + l);
      this.quad(a0 - l, b - dy, c0, a0 - l, b - dy, c1 + l, a0 - l, b - dy + t, c1 + l, a0 - l, b - dy + t, c0);
      this.quad(a1 + l, b - dy, c1 + l, a1 + l, b - dy, c0, a1 + l, b - dy + t, c0, a1 + l, b - dy + t, c1 + l);
    }
  }
  /** Leafy cross finial (fleuron) standing at (a, c), h high. */
  fleuron(a, c, b, h) {
    if (!this.near) { this.lathe(a, c, [[h * 0.12, b], [0, b + h]], 3, { flat: true }); return; }
    if (h < 1.3) { this.lathe(a, c, [[h * 0.12, b], [h * 0.07, b + h * 0.4], [h * 0.2, b + h * 0.58], [h * 0.1, b + h * 0.75], [0, b + h]], 4, { flat: true }); return; }
    this.lathe(a, c, [[h * 0.16, b], [h * 0.07, b + h * 0.2], [h * 0.08, b + h * 0.45], [h * 0.17, b + h * 0.55], [h * 0.09, b + h * 0.68], [h * 0.12, b + h * 0.85], [0, b + h]], 5);
    const y = b + h * 0.5, r = h * 0.3, t = h * 0.08;
    this.box(a - r, a + r, y, y + t * 2, c - t, c + t, 'frltbk'); this.box(a - t, a + t, y, y + t * 2, c - r, c + r, 'frltbk');
  }
  /** Roof plane through 3–4 points given in (u, y, v): counter-clockwise from above. */
  roof(...pts) {
    this.face(0, 0, 0, 1); // a = u, c = v
    const [p, q, r, s = pts[2]] = pts;
    if (pts.length === 3) this.tri(...p, ...q, ...r); else this.quad(...p, ...q, ...r, ...s);
  }
}
