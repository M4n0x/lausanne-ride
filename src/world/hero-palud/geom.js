// Triangle-soup builder for the hero-palud models (Node-safe: plain arrays, no three.js).
// One part per material (B.use('stone') …). Every vertex carries a linear RGB albedo, a UV in metres, a normal and
// (stone part) a masonry pattern code read by the stone shader (index.js): 0 dressed/smooth, 1 fine ashlar (molasse),
// 2 rusticated base (deep V joints), 3 ashlar (sandstone, long blocks), 4 vermiculated/rough rustication, 4.25 small rough blocks (rubble).
// Geometry is placed in a building frame: u along the façade, y up (absolute metres), c outward (towards the street).
import earcut from 'earcut';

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
export const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];

/** Deterministic hash → [0, 1). */
export function hash(a, b = 0, c = 0) {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * Building frame. o = [x, z] origin, t = [tx, tz] unit along the façade, n = [nx, nz] unit outward.
 * p(u, y, c) → world [x, y, z].
 */
export function makeFrame(o, t, n) {
  const F = (u, y, c) => [o[0] + u * t[0] + c * n[0], y, o[1] + u * t[1] + c * n[1]];
  F.o = o; F.t = t; F.n = n;
  F.inv = (p) => [(p[0] - o[0]) * t[0] + (p[2] - o[1]) * t[1], p[1], (p[0] - o[0]) * n[0] + (p[2] - o[1]) * n[1]];
  /** frame direction (du, dy, dc) → world direction */
  F.dir = (du, dy, dc) => [du * t[0] + dc * n[0], dy, du * t[1] + dc * n[1]];
  return F;
}

/** Sub-frame: rotated/translated frame inside F (for side walls): origin at (u0, c0) of F, along (du, dc) of F. */
export function subFrame(F, u0, c0, du, dc) {
  const o = F(u0, 0, c0);
  const L = Math.hypot(du, dc);
  const t = F.dir(du / L, 0, dc / L);
  // outward = along × up rotated: for F, n = rotate t by -90° in plan (t=(1,0) in F → n=(0,1) in F)
  const n = F.dir(-dc / L, 0, du / L);
  return makeFrame([o[0], o[2]], [t[0], t[2]], [n[0], n[2]]);
}

export class Builder {
  constructor() { this.parts = {}; this.F = null; this.uvp = null; this.np = null; this.pat = 0; this.use('stone'); }
  use(m) { const prev = this.m; this.m = m; this.p = this.parts[m] ??= { pos: [], col: [], uv: [], nrm: [], pat: [] }; return prev; }
  get triangles() { let t = 0; for (const p of Object.values(this.parts)) t += p.pos.length / 9; return t; }
  tri(a, b, c, col) {
    const P = this.p;
    P.pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    for (let k = 0; k < 3; k++) { P.col.push(col[0], col[1], col[2]); P.pat.push(this.pat); }
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    if (this.uvp) for (const p of [a, b, c]) P.uv.push(...this.uvp(p, nx, ny, nz));
    else {
      // box projection in the current frame (u along the façade, c outward): walls get (u, y) or (c, y)
      const F = this.F;
      const fu = F ? nx * F.t[0] + nz * F.t[1] : nx, fc = F ? nx * F.n[0] + nz * F.n[1] : nz;
      const ax = Math.abs(fu), ay = Math.abs(ny), az = Math.abs(fc);
      for (const p of [a, b, c]) {
        const q = F ? F.inv(p) : p;
        if (ay >= ax && ay >= az) P.uv.push(q[0], q[2]);
        else if (ax >= az) P.uv.push(fu > 0 ? -q[2] : q[2], q[1]);
        else P.uv.push(fc > 0 ? q[0] : -q[0], q[1]);
      }
    }
    if (this.np) for (const p of [a, b, c]) P.nrm.push(...this.np(p, nx, ny, nz));
    else for (let k = 0; k < 3; k++) P.nrm.push(nx, ny, nz);
  }
  quad(a, b, c, d, col) { this.tri(a, b, c, col); this.tri(a, c, d, col); }
  otri(a, b, c, col, want) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (nx * want[0] + ny * want[1] + nz * want[2] >= 0) this.tri(a, b, c, col); else this.tri(a, c, b, col);
  }
  /** Quad wound so its normal points along `want` (world direction). */
  oquad(a, b, c, d, col, want) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (nx * want[0] + ny * want[1] + nz * want[2] >= 0) this.quad(a, b, c, d, col); else this.quad(a, d, c, b, col);
  }
}

/** Box in frame coordinates. faces: string of letters to draw: f(ront +c) b(ack −c) l(−u) r(+u) t(op) d(own). */
export function box(B, F, u0, u1, y0, y1, c0, c1, col, faces = 'fblrt', topCol = col) {
  const P = (u, y, c) => F(u, y, c);
  if (faces.includes('f')) B.quad(P(u0, y0, c1), P(u1, y0, c1), P(u1, y1, c1), P(u0, y1, c1), col);
  if (faces.includes('b')) B.quad(P(u1, y0, c0), P(u0, y0, c0), P(u0, y1, c0), P(u1, y1, c0), col);
  if (faces.includes('l')) B.quad(P(u0, y0, c0), P(u0, y0, c1), P(u0, y1, c1), P(u0, y1, c0), col);
  if (faces.includes('r')) B.quad(P(u1, y0, c1), P(u1, y0, c0), P(u1, y1, c0), P(u1, y1, c1), col);
  if (faces.includes('t')) B.quad(P(u0, y1, c1), P(u1, y1, c1), P(u1, y1, c0), P(u0, y1, c0), topCol);
  if (faces.includes('d')) B.quad(P(u0, y0, c0), P(u1, y0, c0), P(u1, y0, c1), P(u0, y0, c1), col);
}

/** Round-arch outline (counter-clockwise in (u, y)): rectangle u0..u1 from y0 to the springing ys, semicircle above. */
export function archOutline(u0, u1, y0, ys, seg = 10, rise = null) {
  const r = (u1 - u0) / 2, cu = (u0 + u1) / 2, h = rise ?? r;
  const pts = [[u0, y0], [u1, y0], [u1, ys]];
  for (let i = 1; i < seg; i++) { const t = (Math.PI * i) / seg; pts.push([cu + r * Math.cos(t), ys + h * Math.sin(t)]); }
  pts.push([u0, ys]);
  return pts;
}
export const rectOutline = (u0, u1, y0, y1) => [[u0, y0], [u1, y0], [u1, y1], [u0, y1]];

/**
 * Wall plane at depth c spanning [u0,u1]×[y0,y1] with holes (outlines, counter-clockwise). Each hole gets reveals
 * `depth` deep (colour revealCol, pattern 0) and, if `back` is given, a back face (fn(B, outline, cBack)).
 */
export function wallWithHoles(B, F, u0, u1, y0, y1, c, holes, col, { depth = 0.25, revealCol = col, back = null, outline = null } = {}) {
  const outer = outline ?? rectOutline(u0, u1, y0, y1);
  const flat = [], holeIdx = [];
  for (const p of outer) flat.push(p[0], p[1]);
  for (const h of holes) {
    holeIdx.push(flat.length / 2);
    // holes must be clockwise for earcut? earcut handles orientation; keep as given
    for (const p of h) flat.push(p[0], p[1]);
  }
  const idx = earcut(flat, holeIdx, 2);
  const V = (i) => F(flat[2 * i], flat[2 * i + 1], c);
  for (let i = 0; i < idx.length; i += 3) {
    // orient so the normal points +c
    const a = V(idx[i]), b = V(idx[i + 1]), d = V(idx[i + 2]);
    const ua = flat[2 * idx[i]], ya = flat[2 * idx[i] + 1], ub = flat[2 * idx[i + 1]], yb = flat[2 * idx[i + 1] + 1], ud = flat[2 * idx[i + 2]], yd = flat[2 * idx[i + 2] + 1];
    const cross = (ub - ua) * (yd - ya) - (yb - ya) * (ud - ua);
    if (cross > 0) B.tri(a, b, d, col); else B.tri(a, d, b, col);
  }
  const pat = B.pat;
  for (const h of holes) {
    if (depth > 0) {
      B.pat = 0;
      const n = h.length;
      // signed area to know the winding
      let s = 0;
      for (let i = 0; i < n; i++) { const p = h[i], q = h[(i + 1) % n]; s += p[0] * q[1] - q[0] * p[1]; }
      for (let i = 0; i < n; i++) {
        const p = h[i], q = h[(i + 1) % n];
        const a = F(p[0], p[1], c), b = F(q[0], q[1], c), a2 = F(p[0], p[1], c - depth), b2 = F(q[0], q[1], c - depth);
        // reveal faces point into the opening
        if (s > 0) B.quad(a, b, b2, a2, revealCol); else B.quad(a, a2, b2, b, revealCol);
      }
      B.pat = pat;
    }
    if (back) back(B, h, c - depth);
  }
}

/** Convex polygon in the frame plane at depth c (normal +c, any winding). */
export function planeFan(B, F, pts, c, col) {
  let s = 0;
  for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; s += p[0] * q[1] - q[0] * p[1]; }
  if (s < 0) pts = pts.slice().reverse();
  const a = F(pts[0][0], pts[0][1], c);
  for (let i = 1; i < pts.length - 1; i++) B.tri(a, F(pts[i][0], pts[i][1], c), F(pts[i + 1][0], pts[i + 1][1], c), col);
}

/**
 * Horizontal moulding along u (u0..u1) on the wall plane: profile = [[dc, y], ...] from bottom (at the wall) going
 * out and up (absolute y). Ends capped when `caps`. Returns nothing.
 */
export function moulding(B, F, u0, u1, profile, col, { caps = true, c = 0 } = {}) {
  // a top that returns to the wall with only a slight rise (a weathering wash) is laid flat: from the street the
  // camera sits just above its plane, so it rasterises as a sunlit sub-pixel sliver that the shadow map breaks into
  // bright dashes (seen on the Hôtel de Ville string course)
  profile = profile.map((p) => p.slice());
  for (let i = 1; i < profile.length; i++) {
    const [ca, ya] = profile[i - 1], [cb, yb] = profile[i];
    if (cb < ca - 1e-6 && yb > ya && yb - ya < 0.5 * (ca - cb)) profile[i][1] = ya;
  }
  for (let i = 0; i < profile.length - 1; i++) {
    const [c0, y0] = profile[i], [c1, y1] = profile[i + 1];
    B.quad(F(u0, y0, c + c0), F(u1, y0, c + c0), F(u1, y1, c + c1), F(u0, y1, c + c1), col);
  }
  if (caps) {
    // closing back to the wall at the top
    const top = profile[profile.length - 1];
    if (top[0] > 0.001) B.quad(F(u0, top[1], c + top[0]), F(u1, top[1], c + top[0]), F(u1, top[1], c), F(u0, top[1], c), col);
    const poly = profile.map(([dc, y]) => [dc, y]);
    poly.push([0, top[1]]);
    if (profile[0][0] > 0.001) poly.unshift([0, profile[0][1]]);
    // end caps: fan in the (c, y) plane at u0 (facing −u) and u1 (facing +u)
    for (let i = 1; i < poly.length - 1; i++) {
      B.tri(F(u0, poly[0][1], c + poly[0][0]), F(u0, poly[i][1], c + poly[i][0]), F(u0, poly[i + 1][1], c + poly[i + 1][0]), col);
      B.tri(F(u1, poly[0][1], c + poly[0][0]), F(u1, poly[i + 1][1], c + poly[i + 1][0]), F(u1, poly[i][1], c + poly[i][0]), col);
    }
  }
}

/** Moulding following a closed or open polyline in (u, y) on the wall (arch archivolts, frames): width w, projection d. */
export function bandAlong(B, F, pts, w, d, col, { closed = false, c = 0 } = {}) {
  const n = pts.length;
  const segs = closed ? n : n - 1;
  // per-vertex outward offset (miter) in the plane
  const off = [];
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n], next = pts[(i + 1) % n], p = pts[i];
    let t0 = (!closed && i === 0) ? [next[0] - p[0], next[1] - p[1]] : [p[0] - prev[0], p[1] - prev[1]];
    let t1 = (!closed && i === n - 1) ? t0 : [next[0] - p[0], next[1] - p[1]];
    const l0 = Math.hypot(...t0) || 1, l1 = Math.hypot(...t1) || 1;
    t0 = [t0[0] / l0, t0[1] / l0]; t1 = [t1[0] / l1, t1[1] / l1];
    const nm = [-(t0[1] + t1[1]), t0[0] + t1[0]];
    const lm = Math.hypot(...nm) || 1;
    const cosA = Math.max(0.3, (nm[0] / lm) * -t0[1] + (nm[1] / lm) * t0[0]);
    off.push([(nm[0] / lm) * (w / cosA), (nm[1] / lm) * (w / cosA)]);
  }
  for (let i = 0; i < segs; i++) {
    const j = (i + 1) % n;
    const a = pts[i], b = pts[j];
    const ao = [a[0] + off[i][0], a[1] + off[i][1]], bo = [b[0] + off[j][0], b[1] + off[j][1]];
    const mo = [(off[i][0] + off[j][0]) / 2, (off[i][1] + off[j][1]) / 2];
    const outW = F.dir(mo[0], mo[1], 0), inW = F.dir(-mo[0], -mo[1], 0);
    B.oquad(F(a[0], a[1], c + d), F(b[0], b[1], c + d), F(bo[0], bo[1], c + d), F(ao[0], ao[1], c + d), col, F.dir(0, 0, 1));
    // the thin side faces shade mostly like the band's front: a sunlit 5 cm edge seen at grazing angles otherwise
    // rasterises as a bright sub-pixel line that the shadow map breaks into dashes
    const np = B.np, fr = F.dir(0, 0, 1);
    const tilt = (s) => { const l = Math.hypot(s[0], s[1], s[2]) || 1, v = [fr[0] + 0.35 * s[0] / l, fr[1] + 0.35 * s[1] / l, fr[2] + 0.35 * s[2] / l], m = Math.hypot(...v); return [v[0] / m, v[1] / m, v[2] / m]; };
    const no = tilt(outW), ni = tilt(inW);
    B.np = () => no;
    B.oquad(F(ao[0], ao[1], c + d), F(bo[0], bo[1], c + d), F(bo[0], bo[1], c), F(ao[0], ao[1], c), col, outW);
    B.np = () => ni;
    B.oquad(F(b[0], b[1], c + d), F(a[0], a[1], c + d), F(a[0], a[1], c), F(b[0], b[1], c), col, inW);
    B.np = np;
  }
}

/**
 * Surface of revolution around a vertical axis at world (x, z): profile [[r, y], ...] bottom → top, seg sides,
 * smooth normals. rot: start angle.
 */
export function revolve(B, x, z, profile, seg, col, { rot = 0, cap = true, colFn = null } = {}) {
  const ring = (r, y, k) => { const a = rot + (k / seg) * Math.PI * 2; return [x + r * Math.cos(a), y, z + r * Math.sin(a)]; };
  const np = B.np;
  for (let i = 0; i < profile.length - 1; i++) {
    const [r0, y0] = profile[i], [r1, y1] = profile[i + 1];
    // normal of the profile segment (dr, dy) → outward (dy, -dr)
    const dr = r1 - r0, dy = y1 - y0, L = Math.hypot(dr, dy) || 1;
    const nr = dy / L, ny = -dr / L;
    const prevN = i > 0 ? (() => { const [a0, b0] = profile[i - 1]; const e = r0 - a0, f = y0 - b0, m = Math.hypot(e, f) || 1; return [f / m, -e / m]; })() : [nr, ny];
    const nextN = i < profile.length - 2 ? (() => { const [a2, b2] = profile[i + 2]; const e = a2 - r1, f = b2 - y1, m = Math.hypot(e, f) || 1; return [f / m, -e / m]; })() : [nr, ny];
    // smooth only across gentle bends
    const sm = (a, b) => (a[0] * b[0] + a[1] * b[1] > 0.7 ? (() => { const s = [a[0] + b[0], a[1] + b[1]]; const m = Math.hypot(...s); return [s[0] / m, s[1] / m]; })() : b);
    const n0 = sm(prevN, [nr, ny]), n1 = sm(nextN, [nr, ny]);
    const c = colFn ? colFn(i) : col;
    for (let k = 0; k < seg; k++) {
      const a = ring(r0, y0, k), b = ring(r0, y0, k + 1), cc = ring(r1, y1, k + 1), d = ring(r1, y1, k);
      const ang = (q) => Math.atan2(q[2] - z, q[0] - x);
      B.np = (p) => {
        const t = ang(p), isTop = Math.abs(p[1] - y1) < 1e-6 && Math.abs(Math.hypot(p[0] - x, p[2] - z) - r1) < 1e-6;
        const nn = isTop ? n1 : n0;
        return [nn[0] * Math.cos(t), nn[1], nn[0] * Math.sin(t)];
      };
      if (r0 < 1e-6) B.tri(a, d, cc, c);
      else if (r1 < 1e-6) B.tri(a, b, d, c);
      else B.quad(a, d, cc, b, c);
    }
  }
  B.np = np;
  if (cap) {
    const [r, y] = profile[profile.length - 1];
    if (r > 1e-6) for (let k = 0; k < seg; k++) B.tri([x, y, z], ring(r, y, k + 1), ring(r, y, k), col);
  }
}

/** Pyramid / hip cap over a rectangle in frame coords with apex ridge: from (u0..u1, c0..c1) at y0 to an inset top. */
export function frustum(B, F, u0, u1, c0, c1, y0, y1, inset, col, { top = true, insetC = inset } = {}) {
  const b = [F(u0, y0, c1), F(u1, y0, c1), F(u1, y0, c0), F(u0, y0, c0)];
  const t = [F(u0 + inset, y1, c1 - insetC), F(u1 - inset, y1, c1 - insetC), F(u1 - inset, y1, c0 + insetC), F(u0 + inset, y1, c0 + insetC)];
  for (let k = 0; k < 4; k++) { const j = (k + 1) % 4; B.quad(b[k], b[j], t[j], t[k], col); }
  if (top) B.quad(t[0], t[1], t[2], t[3], col);
}

/** Stroke font (capitals used by the inscriptions), unit em: strokes of [x0,y0,x1,y1], width ~0.7. */
export const GLYPHS = {
  A: [[0, 0, 0.35, 1], [0.35, 1, 0.7, 0], [0.15, 0.4, 0.55, 0.4]],
  B: [[0, 0, 0, 1], [0, 1, 0.5, 1], [0.5, 1, 0.6, 0.85], [0.6, 0.85, 0.5, 0.52], [0, 0.52, 0.5, 0.52], [0.5, 0.52, 0.65, 0.35], [0.65, 0.35, 0.65, 0.15], [0.65, 0.15, 0.5, 0], [0.5, 0, 0, 0]],
  E: [[0, 0, 0, 1], [0, 1, 0.6, 1], [0, 0.5, 0.5, 0.5], [0, 0, 0.6, 0]],
  H: [[0, 0, 0, 1], [0.65, 0, 0.65, 1], [0, 0.5, 0.65, 0.5]],
  I: [[0.1, 0, 0.1, 1]],
  J: [[0.5, 1, 0.5, 0.2], [0.5, 0.2, 0.36, 0], [0.36, 0, 0.12, 0], [0.12, 0, 0, 0.18]],
  L: [[0, 0, 0, 1], [0, 0, 0.55, 0]],
  M: [[0, 0, 0, 1], [0, 1, 0.4, 0.3], [0.4, 0.3, 0.8, 1], [0.8, 1, 0.8, 0]],
  N: [[0, 0, 0, 1], [0, 1, 0.65, 0], [0.65, 0, 0.65, 1]],
  O: [[0.15, 0, 0.5, 0], [0.5, 0, 0.65, 0.2], [0.65, 0.2, 0.65, 0.8], [0.65, 0.8, 0.5, 1], [0.5, 1, 0.15, 1], [0.15, 1, 0, 0.8], [0, 0.8, 0, 0.2], [0, 0.2, 0.15, 0]],
  P: [[0, 0, 0, 1], [0, 1, 0.5, 1], [0.5, 1, 0.62, 0.86], [0.62, 0.86, 0.62, 0.64], [0.62, 0.64, 0.5, 0.5], [0.5, 0.5, 0, 0.5]],
  C: [[0.65, 0.85, 0.5, 1], [0.5, 1, 0.15, 1], [0.15, 1, 0, 0.8], [0, 0.8, 0, 0.2], [0, 0.2, 0.15, 0], [0.15, 0, 0.5, 0], [0.5, 0, 0.65, 0.15]],
  D: [[0, 0, 0, 1], [0, 1, 0.4, 1], [0.4, 1, 0.65, 0.75], [0.65, 0.75, 0.65, 0.25], [0.65, 0.25, 0.4, 0], [0.4, 0, 0, 0]],
  Q: [[0.15, 0, 0.5, 0], [0.5, 0, 0.65, 0.2], [0.65, 0.2, 0.65, 0.8], [0.65, 0.8, 0.5, 1], [0.5, 1, 0.15, 1], [0.15, 1, 0, 0.8], [0, 0.8, 0, 0.2], [0, 0.2, 0.15, 0], [0.4, 0.25, 0.7, -0.1]],
  R: [[0, 0, 0, 1], [0, 1, 0.5, 1], [0.5, 1, 0.62, 0.85], [0.62, 0.85, 0.62, 0.65], [0.62, 0.65, 0.5, 0.5], [0.5, 0.5, 0, 0.5], [0.3, 0.5, 0.65, 0]],
  S: [[0.62, 0.88, 0.5, 1], [0.5, 1, 0.12, 1], [0.12, 1, 0, 0.85], [0, 0.85, 0, 0.65], [0, 0.65, 0.12, 0.52], [0.12, 0.52, 0.53, 0.48], [0.53, 0.48, 0.65, 0.35], [0.65, 0.35, 0.65, 0.15], [0.65, 0.15, 0.53, 0], [0.53, 0, 0.12, 0], [0.12, 0, 0, 0.12]],
  T: [[0, 1, 0.7, 1], [0.35, 1, 0.35, 0]],
  U: [[0, 1, 0, 0.2], [0, 0.2, 0.15, 0], [0.15, 0, 0.5, 0], [0.5, 0, 0.65, 0.2], [0.65, 0.2, 0.65, 1]],
  V: [[0, 1, 0.35, 0], [0.35, 0, 0.7, 1]],
  F: [[0, 0, 0, 1], [0, 1, 0.6, 1], [0, 0.5, 0.5, 0.5]],
  G: [[0.65, 0.85, 0.5, 1], [0.5, 1, 0.15, 1], [0.15, 1, 0, 0.8], [0, 0.8, 0, 0.2], [0, 0.2, 0.15, 0], [0.15, 0, 0.5, 0], [0.5, 0, 0.65, 0.15], [0.65, 0.15, 0.65, 0.45], [0.65, 0.45, 0.38, 0.45]],
  X: [[0, 0, 0.65, 1], [0, 1, 0.65, 0]],
  Y: [[0, 1, 0.35, 0.48], [0.7, 1, 0.35, 0.48], [0.35, 0.48, 0.35, 0]],
  '-': [[0.1, 0.45, 0.4, 0.45]],
  '·': [[0.1, 0.45, 0.2, 0.45]],
  "'": [[0.12, 1, 0.06, 0.72]],
  '&': [[0.68, 0, 0.14, 0.7], [0.14, 0.7, 0.16, 0.92], [0.16, 0.92, 0.32, 1], [0.32, 1, 0.48, 0.9], [0.48, 0.9, 0.46, 0.7], [0.46, 0.7, 0.05, 0.36], [0.05, 0.36, 0.04, 0.14], [0.04, 0.14, 0.2, 0], [0.2, 0, 0.42, 0.04], [0.42, 0.04, 0.66, 0.42]],
  ' ': [],
};
const ADV = { I: 0.35, '·': 0.4, '-': 0.6, "'": 0.32, ' ': 0.45, M: 1.0 };

/** Incised / relief letters on the wall plane: text centred at uc, baseline y, letter height h. */
export function inscription(B, F, text, uc, y, h, c, col) {
  const sw = h * 0.11, adv = (ch) => (ADV[ch] ?? 0.85) * h;
  let w = 0;
  for (const ch of text) w += adv(ch);
  let u = uc - w / 2;
  for (const ch of text) {
    for (const [x0, y0, x1, y1] of GLYPHS[ch] || []) {
      const a = [u + x0 * h, y + y0 * h], b = [u + x1 * h, y + y1 * h];
      const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
      const nx = (-dy / L) * sw * 0.5, ny = (dx / L) * sw * 0.5, ex = (dx / L) * sw * 0.3, ey = (dy / L) * sw * 0.3;
      if (L < 1e-6) { B.quad(F(a[0] - sw / 2, a[1] - sw / 2, c), F(a[0] + sw / 2, a[1] - sw / 2, c), F(a[0] + sw / 2, a[1] + sw / 2, c), F(a[0] - sw / 2, a[1] + sw / 2, c), col); continue; }
      B.quad(F(a[0] - nx - ex, a[1] - ny - ey, c), F(b[0] - nx + ex, b[1] - ny + ey, c), F(b[0] + nx + ex, b[1] + ny + ey, c), F(a[0] + nx - ex, a[1] + ny - ey, c), col);
    }
    u += adv(ch);
  }
}
