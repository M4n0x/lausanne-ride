// hero-flon geometry kit (Node-safe: no three.js, no DOM). Flat arrays per material part, merged into one
// BufferGeometry per material by index.js. Owner: hero-flon agent.
//
// Every triangle gets: position, normal, colour (linear albedo), uv and uv1.
//   uv1 = world metres (u along the face's horizontal tangent, v = height; top faces: x, z): PBR detail maps.
//   uv  = the same world metres, except for the 'paint' part, where it is the atlas coordinate of the current
//         façade mapping (kit.atlas = fn(p) → [u, v]) or the atlas' white texel when none is set.
// Façade frames (kit.frame): o = bottom-left corner on the footprint line at ground level, t = unit tangent along
// the wall, n = outward unit normal. A point is (u along the wall, y above the base, w out of the wall plane).

export const WHITE_UV = [0.95, 0.05]; // inside the white block [1536..2048]² of the paint atlas (see paint.js)

const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
/** '#rrggbb' (sRGB) → linear [r, g, b] */
export function hex(h) {
  const v = parseInt(h.slice(1), 16);
  return [lin(((v >> 16) & 255) / 255), lin(((v >> 8) & 255) / 255), lin((v & 255) / 255)];
}
export const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
export const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** Deterministic hash → [0, 1). */
export function rnd(a, b = 0, c = 0) {
  let h = (Math.imul(a | 0, 73856093) ^ Math.imul(b | 0, 19349663) ^ Math.imul(c | 0, 83492791)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 3266489917) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

class Part {
  constructor() { this.pos = []; this.nrm = []; this.col = []; this.uv = []; this.uv1 = []; }
  get triangles() { return this.pos.length / 9; }
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

export class Kit {
  constructor(names) {
    this.parts = {};
    for (const n of names) this.parts[n] = new Part();
    this.atlas = null; // paint atlas mapping fn(p) → [u, v]
    this.shop = null; // { kind, floor }: glass emitted meanwhile is a shop window (SHOP kinds, layout.js)
  }

  get triangles() { let t = 0; for (const p of Object.values(this.parts)) t += p.triangles; return t; }

  /** One triangle. n: face normal hint (the winding is flipped to agree); vn: optional per-vertex normals. */
  tri(mat, a, b, c, col, n = null, vn = null) {
    const P = this.parts[mat];
    let fn = norm(cross(sub(b, a), sub(c, a)));
    if (n && dot(fn, n) < 0) { [b, c] = [c, b]; if (vn) vn = [vn[0], vn[2], vn[1]]; fn = [-fn[0], -fn[1], -fn[2]]; }
    const up = Math.abs(fn[1]) > 0.7;
    let tx = -fn[2], tz = fn[0];
    const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
    const pts = [a, b, c];
    for (let i = 0; i < 3; i++) {
      const p = pts[i];
      P.pos.push(p[0], p[1], p[2]);
      const q = vn ? vn[i] : fn;
      P.nrm.push(q[0], q[1], q[2]);
      const cc = Array.isArray(col[0]) ? col[i] : col;
      P.col.push(cc[0], cc[1], cc[2]);
      const w = up ? [p[0], p[2]] : [p[0] * tx + p[2] * tz, p[1]];
      P.uv1.push(w[0], w[1]);
      if (mat === 'paint') { const t = this.atlas ? this.atlas(p) : WHITE_UV; P.uv.push(t[0], t[1]); }
      // shop glazing: uv = (metres along the wall, −2000 − 100·kind − metres above the shop floor) for the interior mapping
      // of the glass material (index.js); other glass keeps the world-metre uv (v > −1500). (w17: it was −1e5·(kind + 1),
      // which leaves a height only 1-3 cm of precision: lamps, shelves and pictures behind the glass were torn to streaks)
      else if (mat === 'glass' && this.shop && !up) P.uv.push(w[0], -2000 - 100 * this.shop.kind - Math.max(0, p[1] - this.shop.floor));
      else P.uv.push(w[0], w[1]);
    }
  }

  /** Quad p0 p1 p2 p3 (in order around the edge). */
  quad(mat, p0, p1, p2, p3, col, n = null) {
    this.tri(mat, p0, p1, p2, col, n);
    this.tri(mat, p0, p2, p3, col, n);
  }

  /** Façade frame from footprint corner a → b (outward normal n = [nx, nz]) with base height y0. */
  frame(a, b, n, y0) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const t = [(b[0] - a[0]) / L, 0, (b[1] - a[1]) / L];
    const N = [n[0], 0, n[1]];
    const kit = this;
    const F = {
      len: L, t, n: N, y0, a, b,
      P(u, y, w = 0) { return [a[0] + t[0] * u + N[0] * w, y0 + y, a[1] + t[2] * u + N[2] * w]; },
      /** flat rectangle at depth w facing out (dir = +1) or in (dir = −1) */
      rect(mat, u0, u1, ya, yb, w, col, dir = 1) {
        kit.quad(mat, F.P(u0, ya, w), F.P(u1, ya, w), F.P(u1, yb, w), F.P(u0, yb, w), col, dir > 0 ? N : [-N[0], 0, -N[2]]);
      },
      /** box u0..u1 × ya..yb × w0..w1 (w out of the wall); back face (w0) omitted unless back */
      box(mat, u0, u1, ya, yb, w0, w1, col, back = false) {
        const p = (u, y, w) => F.P(u, y, w);
        const T = t, mT = [-t[0], 0, -t[2]], mN = [-N[0], 0, -N[2]];
        kit.quad(mat, p(u0, ya, w1), p(u1, ya, w1), p(u1, yb, w1), p(u0, yb, w1), col, N);
        kit.quad(mat, p(u0, yb, w0), p(u1, yb, w0), p(u1, yb, w1), p(u0, yb, w1), col, [0, 1, 0]);
        kit.quad(mat, p(u0, ya, w0), p(u1, ya, w0), p(u1, ya, w1), p(u0, ya, w1), col, [0, -1, 0]);
        kit.quad(mat, p(u0, ya, w0), p(u0, ya, w1), p(u0, yb, w1), p(u0, yb, w0), col, mT);
        kit.quad(mat, p(u1, ya, w0), p(u1, ya, w1), p(u1, yb, w1), p(u1, yb, w0), col, T);
        if (back) kit.quad(mat, p(u0, ya, w0), p(u1, ya, w0), p(u1, yb, w0), p(u0, yb, w0), col, mN);
      },
      /** wall rectangle u0..u1 × ya..yb at depth w with rectangular holes [{u0,u1,y0,y1}] */
      wall(mat, u0, u1, ya, yb, holes, col, w = 0) {
        const us = new Set([u0, u1]), ys = new Set([ya, yb]);
        for (const h of holes) { us.add(Math.max(u0, Math.min(u1, h.u0))); us.add(Math.max(u0, Math.min(u1, h.u1))); ys.add(Math.max(ya, Math.min(yb, h.y0))); ys.add(Math.max(ya, Math.min(yb, h.y1))); }
        const U = [...us].sort((p, q) => p - q), Y = [...ys].sort((p, q) => p - q);
        for (let j = 0; j + 1 < Y.length; j++) {
          // merge runs of solid cells along the row (only the holes crossing this row are tested)
          const cy = (Y[j] + Y[j + 1]) / 2;
          const row = holes.filter((h) => cy > h.y0 && cy < h.y1);
          let start = null;
          for (let i = 0; i + 1 < U.length; i++) {
            const cu = (U[i] + U[i + 1]) / 2;
            const solid = !row.some((h) => cu > h.u0 && cu < h.u1);
            if (solid && start === null) start = U[i];
            if ((!solid || i + 2 === U.length) && start !== null) {
              const end = solid ? U[i + 1] : U[i];
              if (end - start > 1e-4 && Y[j + 1] - Y[j] > 1e-4) F.rect(mat, start, end, Y[j], Y[j + 1], w, col);
              start = null;
            }
          }
        }
      },
      /** reveals of a hole (wall thickness d into the wall) */
      reveal(mat, h, d, col) {
        const mT = [-t[0], 0, -t[2]];
        kit.quad(mat, F.P(h.u0, h.y0, 0), F.P(h.u0, h.y0, -d), F.P(h.u0, h.y1, -d), F.P(h.u0, h.y1, 0), col, t);
        kit.quad(mat, F.P(h.u1, h.y0, 0), F.P(h.u1, h.y0, -d), F.P(h.u1, h.y1, -d), F.P(h.u1, h.y1, 0), col, mT);
        kit.quad(mat, F.P(h.u0, h.y1, 0), F.P(h.u1, h.y1, 0), F.P(h.u1, h.y1, -d), F.P(h.u0, h.y1, -d), col, [0, -1, 0]);
        kit.quad(mat, F.P(h.u0, h.y0, 0), F.P(h.u1, h.y0, 0), F.P(h.u1, h.y0, -d), F.P(h.u0, h.y0, -d), col, [0, 1, 0]);
      },
      /** triangle in façade coordinates [[u,y,w]×3] */
      tri(mat, A, B, C, col, dir = 1) { kit.tri(mat, F.P(...A), F.P(...B), F.P(...C), col, dir > 0 ? N : [-N[0], 0, -N[2]]); },
    };
    return F;
  }

  /** Horizontal polygon (ring [[x,z],...]) at height y, facing up (dir 1) or down (−1). Fan/ear-free: convex or via earcut fn. */
  flat(mat, ring, y, col, dir = 1, earcut = null) {
    const n = [0, dir, 0];
    if (earcut) {
      const idx = earcut(ring.flat());
      for (let i = 0; i < idx.length; i += 3) this.tri(mat, [ring[idx[i]][0], y, ring[idx[i]][1]], [ring[idx[i + 1]][0], y, ring[idx[i + 1]][1]], [ring[idx[i + 2]][0], y, ring[idx[i + 2]][1]], col, n);
      return;
    }
    for (let i = 1; i + 1 < ring.length; i++) this.tri(mat, [ring[0][0], y, ring[0][1]], [ring[i][0], y, ring[i][1]], [ring[i + 1][0], y, ring[i + 1][1]], col, n);
  }

  /** Oriented box between two plan points a → b (centre line), width wd, heights ya..yb. */
  beam(mat, a, b, wd, ya, yb, col) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6;
    const n = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L];
    const s = [a[0] - n[0] * wd / 2, a[1] - n[1] * wd / 2], e = [b[0] - n[0] * wd / 2, b[1] - n[1] * wd / 2];
    const F = this.frame(s, e, n, 0);
    F.box(mat, 0, L, ya, yb, 0, wd, col, true);
  }

  /** Strut between two 3D points with a square section s (for diagonals, rafters). */
  strut(mat, A, B, s, col) {
    const d = norm(sub(B, A));
    let u = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const v1 = norm(cross(d, u)), v2 = norm(cross(d, v1));
    const h = s / 2;
    const c = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([p, q]) => [v1[0] * p * h + v2[0] * q * h, v1[1] * p * h + v2[1] * q * h, v1[2] * p * h + v2[2] * q * h]);
    for (let i = 0; i < 4; i++) {
      const a = c[i], b = c[(i + 1) % 4];
      const nn = norm([a[0] + b[0], a[1] + b[1], a[2] + b[2]]);
      this.quad(mat, [A[0] + a[0], A[1] + a[1], A[2] + a[2]], [B[0] + a[0], B[1] + a[1], B[2] + a[2]], [B[0] + b[0], B[1] + b[1], B[2] + b[2]], [A[0] + b[0], A[1] + b[1], A[2] + b[2]], col, nn);
    }
  }
}

/** Outward normals of a ring [[x,z],...]: [nx, nz] per edge i → i+1 (point-in-polygon test, any winding). */
export function outwardNormals(ring) {
  const n = ring.length;
  let area = 0;
  for (let i = 0; i < n; i++) { const a = ring[i], b = ring[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
  // shoelace sign in (x, z): area > 0 → the interior lies to the left of a → b when walking in +x/+z axes,
  // i.e. at (−dz, dx); the outward normal is the other side, (dz, −dx).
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
