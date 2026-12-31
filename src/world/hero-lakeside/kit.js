// hero-lakeside geometry kit (Node-safe: no three.js, no DOM). Flat arrays per material part; index.js turns each
// part into one BufferGeometry. Owner: hero-lakeside agent. (Same idea as hero-flon/kit.js, own copy.)
//
// Every triangle gets position, normal, colour (linear albedo) and uv in metres:
//   walls: u along the horizontal tangent, v = height; slopes: v runs up the slope (slate courses stay level);
//   flat faces: (x, z). kit.uvScale multiplies the metres (rubble at ×3.5 reads as foliage clumps); kit.uvConst
//   pins every uv to one texel (smooth render, painted metal); explicit per-vertex uvs win (cylinders, lathes).
// Façade frames (kit.frame): o = corner a at height y0, t = unit tangent a → b, n = outward unit normal.
// A point is (u along the wall, y above y0, w out of the wall plane).

const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
/** '#rrggbb' (sRGB) → linear [r, g, b] */
export function hex(h) {
  const v = parseInt(h.slice(1), 16);
  return [lin(((v >> 16) & 255) / 255), lin(((v >> 8) & 255) / 255), lin((v & 255) / 255)];
}
export const mul = (c, k) => [Math.min(1, c[0] * k), Math.min(1, c[1] * k), Math.min(1, c[2] * k)];
export const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** Deterministic hash → [0, 1). */
export function rnd(a, b = 0, c = 0) {
  let h = (Math.imul(a | 0, 73856093) ^ Math.imul(b | 0, 19349663) ^ Math.imul(c | 0, 83492791)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 3266489917) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

class Part {
  constructor() { this.pos = []; this.nrm = []; this.col = []; this.uv = []; }
  get triangles() { return this.pos.length / 9; }
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

const POINT = 0.0015;        // m: a ring of a round body as small as this is a point

export class Kit {
  constructor(names) {
    this.parts = {};
    for (const n of names) this.parts[n] = new Part();
    this.uvScale = 1;
    this.uvConst = null;
  }

  get triangles() { let t = 0; for (const p of Object.values(this.parts)) t += p.triangles; return t; }

  /** One triangle. n: normal hint (the winding is flipped to agree); vn: per-vertex normals; uvs: per-vertex uvs. */
  tri(mat, a, b, c, col, n = null, vn = null, uvs = null) {
    const P = this.parts[mat];
    let fn = norm(cross(sub(b, a), sub(c, a)));
    if (!Number.isFinite(fn[0]) || (fn[0] === 0 && fn[1] === 0 && fn[2] === 0)) return; // degenerate
    if (Math.hypot(...cross(sub(b, a), sub(c, a))) < 1e-9) return;
    if (n && dot(fn, n) < 0) {
      [b, c] = [c, b];
      if (vn) vn = [vn[0], vn[2], vn[1]];
      if (uvs) uvs = [uvs[0], uvs[2], uvs[1]];
      if (Array.isArray(col[0])) col = [col[0], col[2], col[1]];
      fn = [-fn[0], -fn[1], -fn[2]];
    }
    let t = null, bt = null;
    if (Math.abs(fn[1]) < 0.999) {
      t = norm([-fn[2], 0, fn[0]]);
      bt = cross(t, fn); // up the face
      if (bt[1] < 0) bt = [-bt[0], -bt[1], -bt[2]];
    }
    const pts = [a, b, c];
    const s = this.uvScale;
    for (let i = 0; i < 3; i++) {
      const p = pts[i];
      P.pos.push(p[0], p[1], p[2]);
      const q = vn ? norm(vn[i]) : fn;
      P.nrm.push(q[0], q[1], q[2]);
      const cc = Array.isArray(col[0]) ? col[i] : col;
      P.col.push(cc[0], cc[1], cc[2]);
      if (this.uvConst) P.uv.push(this.uvConst[0], this.uvConst[1]);
      else if (uvs) P.uv.push(uvs[i][0] * s, uvs[i][1] * s);
      else if (t) P.uv.push(dot(p, t) * s, dot(p, bt) * s);
      else P.uv.push(p[0] * s, p[2] * s);
    }
  }

  quad(mat, p0, p1, p2, p3, col, n = null) {
    this.tri(mat, p0, p1, p2, col, n);
    this.tri(mat, p0, p2, p3, col, n);
  }

  /** Convex (or star-shaped from p[0]) polygon as a fan. */
  poly(mat, pts, col, n = null) {
    for (let i = 1; i + 1 < pts.length; i++) this.tri(mat, pts[0], pts[i], pts[i + 1], col, n);
  }

  /** Façade frame from plan corner a → b (outward normal n = [nx, nz]) with base height y0. */
  frame(a, b, n, y0 = 0) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const t = [(b[0] - a[0]) / L, 0, (b[1] - a[1]) / L];
    const N = [n[0], 0, n[1]];
    const kit = this;
    const mN = [-N[0], 0, -N[2]], mT = [-t[0], 0, -t[2]];
    const F = {
      len: L, t, n: N, y0, a, b,
      P(u, y, w = 0) { return [a[0] + t[0] * u + N[0] * w, y0 + y, a[1] + t[2] * u + N[2] * w]; },
      rect(mat, u0, u1, ya, yb, w, col, dir = 1) {
        kit.quad(mat, F.P(u0, ya, w), F.P(u1, ya, w), F.P(u1, yb, w), F.P(u0, yb, w), col, dir > 0 ? N : mN);
      },
      /** box u0..u1 × ya..yb × w0..w1 (w out of the wall); the back face (w0) only when back; top = false where something stands on it */
      box(mat, u0, u1, ya, yb, w0, w1, col, back = false, bottom = true, top = true) {
        const p = F.P;
        kit.quad(mat, p(u0, ya, w1), p(u1, ya, w1), p(u1, yb, w1), p(u0, yb, w1), col, N);
        if (top) kit.quad(mat, p(u0, yb, w0), p(u1, yb, w0), p(u1, yb, w1), p(u0, yb, w1), col, [0, 1, 0]);
        if (bottom) kit.quad(mat, p(u0, ya, w0), p(u1, ya, w0), p(u1, ya, w1), p(u0, ya, w1), col, [0, -1, 0]);
        kit.quad(mat, p(u0, ya, w0), p(u0, ya, w1), p(u0, yb, w1), p(u0, yb, w0), col, mT);
        kit.quad(mat, p(u1, ya, w0), p(u1, ya, w1), p(u1, yb, w1), p(u1, yb, w0), col, t);
        if (back) kit.quad(mat, p(u0, ya, w0), p(u1, ya, w0), p(u1, yb, w0), p(u0, yb, w0), col, mN);
      },
      /** sloped-top box (buttress set-off): front top at y1f, back top at y1b */
      wedge(mat, u0, u1, ya, w0, w1, yTopBack, yTopFront, col) {
        const p = F.P;
        kit.quad(mat, p(u0, ya, w1), p(u1, ya, w1), p(u1, yTopFront, w1), p(u0, yTopFront, w1), col, N);
        kit.quad(mat, p(u0, yTopBack, w0), p(u1, yTopBack, w0), p(u1, yTopFront, w1), p(u0, yTopFront, w1), col, [N[0], 1, N[2]]);
        kit.poly(mat, [p(u0, ya, w0), p(u0, ya, w1), p(u0, yTopFront, w1), p(u0, yTopBack, w0)], col, mT);
        kit.poly(mat, [p(u1, ya, w0), p(u1, ya, w1), p(u1, yTopFront, w1), p(u1, yTopBack, w0)], col, t);
      },
      /**
       * Wall plane at depth w with rectangular holes [{u0,u1,y0,y1}], clipped to an outline: for every y the solid
       * span is [lo(y), hi(y)] (linear pieces, e.g. a gable) — pass outline = { lo, hi, ys: [extra y breaks] }.
       */
      wall(mat, u0, u1, ya, yb, holes, col, w = 0, outline = null) {
        const us = new Set([u0, u1]), ys = new Set([ya, yb, ...(outline?.ys ?? [])].filter((y) => y >= ya && y <= yb));
        for (const h of holes) {
          us.add(Math.max(u0, Math.min(u1, h.u0))); us.add(Math.max(u0, Math.min(u1, h.u1)));
          ys.add(Math.max(ya, Math.min(yb, h.y0))); ys.add(Math.max(ya, Math.min(yb, h.y1)));
        }
        const U = [...us].sort((p, q) => p - q), Y = [...ys].sort((p, q) => p - q);
        for (let j = 0; j + 1 < Y.length; j++) {
          const y0 = Y[j], y1 = Y[j + 1];
          if (y1 - y0 < 1e-4) continue;
          let start = null;
          for (let i = 0; i + 1 < U.length; i++) {
            const cu = (U[i] + U[i + 1]) / 2, cy = (y0 + y1) / 2;
            const solid = !holes.some((h) => cu > h.u0 && cu < h.u1 && cy > h.y0 && cy < h.y1);
            if (solid && start === null) start = U[i];
            if ((!solid || i + 2 === U.length) && start !== null) {
              const end = solid ? U[i + 1] : U[i];
              if (end - start > 1e-4) {
                if (!outline) F.rect(mat, start, end, y0, y1, w, col);
                else {
                  // clip the cell to lo(y) ≤ u ≤ hi(y) (linear within the band)
                  const l0 = Math.max(start, outline.lo(y0)), l1 = Math.max(start, outline.lo(y1));
                  const h0 = Math.min(end, outline.hi(y0)), h1 = Math.min(end, outline.hi(y1));
                  if (h0 - l0 > 1e-4 || h1 - l1 > 1e-4) {
                    const pts = [];
                    if (h0 - l0 > 1e-4) pts.push(F.P(l0, y0, w), F.P(h0, y0, w)); else pts.push(F.P((l0 + h0) / 2, y0, w));
                    if (h1 - l1 > 1e-4) pts.push(F.P(h1, y1, w), F.P(l1, y1, w)); else pts.push(F.P((l1 + h1) / 2, y1, w));
                    kit.poly(mat, pts, col, N);
                  }
                }
              }
              start = null;
            }
          }
        }
      },
      /** jambs, head and sill of a rectangular hole (depth d into the wall) */
      reveal(mat, h, d, col, sill = true, head = true) {
        kit.quad(mat, F.P(h.u0, h.y0, 0), F.P(h.u0, h.y0, -d), F.P(h.u0, h.y1, -d), F.P(h.u0, h.y1, 0), col, t);
        kit.quad(mat, F.P(h.u1, h.y0, 0), F.P(h.u1, h.y0, -d), F.P(h.u1, h.y1, -d), F.P(h.u1, h.y1, 0), col, mT);
        if (head) kit.quad(mat, F.P(h.u0, h.y1, 0), F.P(h.u1, h.y1, 0), F.P(h.u1, h.y1, -d), F.P(h.u0, h.y1, -d), col, [0, -1, 0]);
        if (sill) kit.quad(mat, F.P(h.u0, h.y0, 0), F.P(h.u1, h.y0, 0), F.P(h.u1, h.y0, -d), F.P(h.u0, h.y0, -d), col, [0, 1, 0]);
      },
      tri(mat, A, B, C, col, dir = 1) { kit.tri(mat, F.P(...A), F.P(...B), F.P(...C), col, dir > 0 ? N : mN); },
      poly(mat, pts, col, dir = 1) { kit.poly(mat, pts.map((q) => F.P(...q)), col, dir > 0 ? N : mN); },
    };
    return F;
  }

  /** Horizontal polygon (ring [[x,z],...]) at height y, facing up (dir 1) or down (−1); convex or star-shaped. */
  flat(mat, ring, y, col, dir = 1) {
    this.poly(mat, ring.map((p) => [p[0], y, p[1]]), col, [0, dir, 0]);
  }

  /** Oriented box between plan points a → b (centre line), width wd, heights ya..yb. */
  beam(mat, a, b, wd, ya, yb, col, bottom = true) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6;
    const n = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L];
    const s = [a[0] - n[0] * wd / 2, a[1] - n[1] * wd / 2], e = [b[0] - n[0] * wd / 2, b[1] - n[1] * wd / 2];
    this.frame(s, e, n, 0).box(mat, 0, L, ya, yb, 0, wd, col, true, bottom);
  }

  /** Strut between two 3D points, square section s. */
  strut(mat, A, B, s, col) {
    const d = norm(sub(B, A));
    const u = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const v1 = norm(cross(d, u)), v2 = norm(cross(d, v1));
    const h = s / 2;
    const c = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([p, q]) => [v1[0] * p * h + v2[0] * q * h, v1[1] * p * h + v2[1] * q * h, v1[2] * p * h + v2[2] * q * h]);
    for (let i = 0; i < 4; i++) {
      const a = c[i], b = c[(i + 1) % 4];
      const nn = norm([a[0] + b[0], a[1] + b[1], a[2] + b[2]]);
      this.quad(mat, [A[0] + a[0], A[1] + a[1], A[2] + a[2]], [B[0] + a[0], B[1] + a[1], B[2] + a[2]], [B[0] + b[0], B[1] + b[1], B[2] + b[2]], [A[0] + b[0], A[1] + b[1], A[2] + b[2]], col, nn);
    }
  }

  /**
   * Surface of revolution around the vertical axis at (cx, cz): profile [[r, y], ...] bottom → top, seg segments,
   * smooth normals, uv = (arc length, profile length). rFn(r, angle, k) optionally modulates the radius (fluting).
   * out = true: normals point away from the axis.
   */
  lathe(mat, cx, cz, profile, seg, col, { a0 = 0, a1 = Math.PI * 2, out = true, rFn = null, colFn = null } = {}) {
    const full = Math.abs(a1 - a0 - Math.PI * 2) < 1e-6;
    const rows = profile.length;
    const vs = [];
    let acc = 0;
    const pl = [0];
    for (let j = 1; j < rows; j++) { acc += Math.hypot(profile[j][0] - profile[j - 1][0], profile[j][1] - profile[j - 1][1]); pl.push(acc); }
    for (let i = 0; i <= seg; i++) {
      const ang = a0 + ((a1 - a0) * i) / seg;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const row = [];
      for (let j = 0; j < rows; j++) {
        let r = profile[j][0];
        if (rFn) r = rFn(r, ang, i, j); else if (r < POINT) r = 0;     // (one triangle per side is enough there: the other one has no area and is left out)
        row.push({ p: [cx + ca * r, profile[j][1], cz + sa * r], ca, sa, r, u: ang * Math.max(0.3, profile[j][0]), v: pl[j] });
      }
      vs.push(row);
    }
    // normals: from the profile slope (dr, dy) per row
    const nAt = (i, j) => {
      const j0 = Math.max(0, j - 1), j1 = Math.min(rows - 1, j + 1);
      const dr = profile[j1][0] - profile[j0][0], dy = profile[j1][1] - profile[j0][1];
      let nr = dy, ny = -dr; // perpendicular to the profile, outward
      const L = Math.hypot(nr, ny) || 1; nr /= L; ny /= L;
      const q = vs[i][j];
      const s = out ? 1 : -1;
      return [q.ca * nr * s, ny * s, q.sa * nr * s];
    };
    for (let i = 0; i < seg; i++) {
      for (let j = 0; j + 1 < rows; j++) {
        const A = vs[i][j], B = vs[i + 1][j], C = vs[i + 1][j + 1], D = vs[i][j + 1];
        if (Math.abs(profile[j][0] - profile[j + 1][0]) < 1e-6 && Math.abs(profile[j][1] - profile[j + 1][1]) < 1e-6) continue;
        const nA = nAt(i, j), nB = nAt(i + 1, j), nC = nAt(i + 1, j + 1), nD = nAt(i, j + 1);
        const c = colFn ? colFn(i, j) : col;
        const hint = norm([nA[0] + nC[0], nA[1] + nC[1], nA[2] + nC[2]]);
        this.tri(mat, A.p, B.p, C.p, c, hint, [nA, nB, nC], [[A.u, A.v], [B.u, B.v], [C.u, C.v]]);
        this.tri(mat, A.p, C.p, D.p, c, hint, [nA, nC, nD], [[A.u, A.v], [C.u, C.v], [D.u, D.v]]);
      }
    }
    return full;
  }
}

/** Outward normals of a ring [[x,z],...]: [nx, nz] per edge i → i+1 (any winding). */
export function outwardNormals(ring) {
  const n = ring.length;
  let area = 0;
  for (let i = 0; i < n; i++) { const a = ring[i], b = ring[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
  const s = area > 0 ? 1 : -1;
  return ring.map((a, i) => {
    const b = ring[(i + 1) % n];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(s * (b[1] - a[1])) / L, (-s * (b[0] - a[0])) / L];
  });
}

/** Point in polygon (ring [[x,z],...]). */
export function inside(ring, x, z) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j];
    if ((a[1] > z) !== (b[1] > z) && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}

/** Rotated local frame: plan (a, b) ↔ world (x, z). a along the heading deg (from +x towards +z), b = a + 90°. */
export function localFrame(ox, oz, deg) {
  const th = (deg * Math.PI) / 180, c = Math.cos(th), s = Math.sin(th);
  return {
    c, s,
    W: (a, b) => [ox + a * c - b * s, oz + a * s + b * c],
    L: (x, z) => [(x - ox) * c + (z - oz) * s, -(x - ox) * s + (z - oz) * c],
    /** world direction of local (da, db) */
    D: (da, db) => [da * c - db * s, da * s + db * c],
  };
}
