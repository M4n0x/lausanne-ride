// Roads: lays road surfaces on the ground so closely that the ground never shows through them. Pure JS.
// Owner: roads agent.
//
// The ground is a mesh of 2 m triangles (src/core/heightfield.js), also what riders stand on. A ribbon that only
// touches it at its own vertices runs under every crease in between: pale, green or cobbled patches on the asphalt
// (w15). A Patch starts from the plain ribbon or disc. It first shifts the vertices it has by a few cm so the
// creases stay in range, then adds a vertex at each crease that is still too far off. Two surfaces made of flat
// triangles are furthest apart at a grid vertex or where an edge of one crosses an edge of the other, so looking
// there is enough.

// The ground may stand UNDER over a road surface or lie OVER below it; places further off get a vertex where at
// least about SPOT m2 are affected (less where it is much worse: BIG).
const UNDER = 0.03, OVER = 0.045, SPOT = 0.4, BIG = 0.03;   // m, m, m2, m
const NEAR = 0.12;             // m: no new vertex this close to another one
const CLIFF = 1;              // rise per metre across the way from which the ground is a bank or wall, not street

const INNER = [[1 / 3, 1 / 3, 1 / 3], [0.8, 0.1, 0.1], [0.1, 0.8, 0.1], [0.1, 0.1, 0.8], [0.5, 0.5, 0], [0, 0.5, 0.5], [0.5, 0, 0.5]];

/** Growable triangle mesh in plan view with neighbours; vertices carry their place in the way
 * (lat: m off its centre line, al: m along it) and the centre point they belong to. */
export class Patch {
  constructor() {
    this.cap = 256; this.tcap = 512;
    for (const k of ['x', 'z', 'y', 'lat', 'al', 'cx', 'cz']) this[k] = new Float64Array(this.cap);
    this.V = new Int32Array(this.tcap * 3); this.N = new Int32Array(this.tcap * 3); this.seg = new Int32Array(this.tcap);
    this.bad = []; this.queued = new Uint8Array(this.tcap);     // triangles still to look at
    this.K = new Int32Array(4 * 4096); this.W = new Float64Array(4 * 4096); this.nk = 0; this.rec = false;
    this.hf = null;
    this.reset();
  }
  /** `len`: length of the way (0: no way, a disc). */
  reset(len = 0) { this.nv = 0; this.nt = 0; this.bank = false; this.len = len; }
  vert(x, z, y, lat, al, cx, cz) {
    if (this.nv === this.cap) {
      this.cap *= 2;
      for (const k of ['x', 'z', 'y', 'lat', 'al', 'cx', 'cz']) { const b = new Float64Array(this.cap); b.set(this[k]); this[k] = b; }
    }
    const i = this.nv++;
    this.x[i] = x; this.z[i] = z; this.y[i] = y; this.lat[i] = lat; this.al[i] = al; this.cx[i] = cx; this.cz[i] = cz;
    return i;
  }
  /** Triangle a, b, c with the neighbours across a–b, b–c, c–a (−1: none). `seg`: edges only flip inside one segment. */
  tri(a, b, c, n0, n1, n2, seg) {
    if (this.nt === this.tcap) {
      this.tcap *= 2;
      for (const [k, m] of [['V', 3], ['N', 3], ['seg', 1], ['queued', 1]]) { const q = new this[k].constructor(this.tcap * m); q.set(this[k]); this[k] = q; }
    }
    const t = this.nt++;
    this.queued[t] = 0;
    this.put(t, a, b, c, n0, n1, n2);
    this.seg[t] = seg;
    return t;
  }
  put(t, a, b, c, n0, n1, n2) {
    const { V, N } = this, i = 3 * t;
    V[i] = a; V[i + 1] = b; V[i + 2] = c; N[i] = n0; N[i + 1] = n1; N[i + 2] = n2;
  }
  relink(t, from, to) { if (t >= 0) { const { N } = this; for (let i = 3 * t; i < 3 * t + 3; i++) if (N[i] === from) { N[i] = to; return; } } }
  todo(t) { if (this.queued[t] === 0) { this.queued[t] = 1; this.bad.push(t); } }
  /** Remember a place: the surface there is a mix of a, b, c (shares 1−f−g, f, g) and should be at y. */
  note(t, a, b, c, f, g, y) {
    if (4 * this.nk === this.W.length) {
      const K = new Int32Array(this.K.length * 2), W = new Float64Array(this.W.length * 2);
      K.set(this.K); W.set(this.W); this.K = K; this.W = W;
    }
    const k = this.nk++;
    this.K[4 * k] = a; this.K[4 * k + 1] = b; this.K[4 * k + 2] = c; this.K[4 * k + 3] = t;
    this.W[4 * k] = 1 - f - g; this.W[4 * k + 1] = f; this.W[4 * k + 2] = g; this.W[4 * k + 3] = y;
  }
  /** Shift the vertices until every noted place is in range, as far as they can; triangles with one still out go to `bad`. */
  relax() {
    const { K, W, nk, y, nv } = this, y0 = y.slice(0, nv), up = UNDER - 0.002, lo = 0.002 - OVER;
    for (let sweep = 0; sweep < 6; sweep++) {
      let worst = 0;
      for (let k = 0; k < nk; k++) {
        const a = K[4 * k], b = K[4 * k + 1], c = K[4 * k + 2], wa = W[4 * k], wb = W[4 * k + 1], wc = W[4 * k + 2];
        const e = W[4 * k + 3] - wa * y[a] - wb * y[b] - wc * y[c];
        if (e <= up && e >= lo) continue;
        const d = e > up ? e - up : e - lo;
        if (d > worst) worst = d; else if (-d > worst) worst = -d;
        const s = d / (wa * wa + wb * wb + wc * wc);
        y[a] += Math.max(y0[a] - UNDER - y[a], Math.min(y0[a] + OVER - y[a], s * wa));
        y[b] += Math.max(y0[b] - UNDER - y[b], Math.min(y0[b] + OVER - y[b], s * wb));
        if (wc) y[c] += Math.max(y0[c] - UNDER - y[c], Math.min(y0[c] + OVER - y[c], s * wc));
      }
      if (worst < 0.002) break;
    }
    // triangles with a place still out of range
    for (let k = 0; k < nk; k++) {
      const t = K[4 * k + 3];
      if (this.queued[t]) continue;
      const e = W[4 * k + 3] - W[4 * k] * y[K[4 * k]] - W[4 * k + 1] * y[K[4 * k + 1]] - W[4 * k + 2] * y[K[4 * k + 2]];
      if (e > UNDER || e < -OVER) this.todo(t);
    }
  }
  area2(t) {
    const { V, x, z } = this, a = V[3 * t], b = V[3 * t + 1], c = V[3 * t + 2];
    return (z[b] - z[a]) * (x[c] - x[a]) - (x[b] - x[a]) * (z[c] - z[a]);
  }

  /**
   * Worst place of triangle t → how far it is out of range (0: fine), place in this.p*. `all` false: only the edges
   * no earlier triangle has looked at, and any place counts.
   */
  worst(t, all) {
    const { V, N, x, z, y, hf, off, rec } = this, i3 = 3 * t, a = V[i3], b = V[i3 + 1], c = V[i3 + 2];
    const D = (z[b] - z[a]) * (x[c] - x[a]) - (x[b] - x[a]) * (z[c] - z[a]);
    if (D * this.sign < 1e-4) return 0;              // folded over at a sharp bend: under its neighbours
    let err = 0, found = 0;
    const g = 1 / hf.res, ox = hf.x0, oz = hf.z0, { plain, grid, cols } = this;
    for (let e = 0; e < 3; e++) {
      const nb = N[i3 + e];
      if (!all && nb >= 0 && nb < t) continue;
      const p = V[i3 + e], q = V[i3 + (e + 1) % 3];
      const xp = x[p], zp = z[p], dx = x[q] - xp, dz = z[q] - zp, yp = y[p], dy = y[q] - yp;
      const L = Math.sqrt(dx * dx + dz * dz), m = L < 1e-9 ? 1 : NEAR / L;
      if (m >= 0.5) continue;
      const u0 = (xp - ox) * g, w0 = (zp - oz) * g, du = dx * g, dw = dz * g;
      for (let k = 0; k < 3; k++) {                  // grid lines west–east, north–south and the diagonals
        const s0 = k === 0 ? u0 : k === 1 ? w0 : u0 + w0, ds = k === 0 ? du : k === 1 ? dw : du + dw;
        if (ds < 1e-6 && ds > -1e-6) continue;
        const lo = Math.ceil(Math.min(s0, s0 + ds)), hi = Math.floor(Math.max(s0, s0 + ds));
        for (let s = lo; s <= hi; s++) {
          const f = (s - s0) / ds;
          if (f < m || f > 1 - m) continue;
          const px = xp + dx * f, pz = zp + dz * f, yl = yp + dy * f;
          let h = NaN;
          if (plain) {                               // on an edge of the grid's own triangles: between two of its vertices
            const u = u0 + du * f, i = k === 0 ? s : Math.floor(u), j = k === 0 ? Math.floor(w0 + dw * f) : k === 1 ? s : s - 1 - i;
            const v = j * cols + i;
            // (NaN: a cut cell, marked at its corner v + 1, or a neighbour of one)
            const r = k === 0 ? w0 + dw * f - j : u - i, hB = grid[v + 1], p0 = k === 2 ? grid[v + cols] : grid[v];
            h = hB !== hB ? hB : p0 + ((k === 0 ? grid[v + cols] : hB) - p0) * r;
          }
          let d = (h === h ? h : hf.getHeight(px, pz)) + off - yl;
          if (d <= err + UNDER && d >= -err - OVER) { if (rec) this.note(t, p, q, p, f, 0, yl + d); continue; }
          const w = this.want(px, pz, p, q, -1, f, 0);
          if (yl + d - w > 0.04) this.bank = true;
          if (rec) this.note(t, p, q, p, f, 0, w);
          d = w - yl; d = d > 0 ? d - UNDER : -d - OVER;
          if (d > err) { err = d; found = 1; this.pe = e; this.pf = f; this.px = px; this.pz = pz; this.py = w; }
        }
      }
    }
    // grid vertices inside
    const i0 = Math.ceil((Math.min(x[a], x[b], x[c]) - ox) * g), i1 = Math.floor((Math.max(x[a], x[b], x[c]) - ox) * g);
    const j0 = Math.ceil((Math.min(z[a], z[b], z[c]) - oz) * g), j1 = Math.floor((Math.max(z[a], z[b], z[c]) - oz) * g);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const px = ox + i * hf.res, pz = oz + j * hf.res;
      const w1 = ((pz - z[a]) * (x[c] - x[a]) - (px - x[a]) * (z[c] - z[a])) / D;
      const w2 = ((z[b] - z[a]) * (px - x[a]) - (x[b] - x[a]) * (pz - z[a])) / D;
      const w0 = 1 - w1 - w2;
      if (w0 < 0.02 || w1 < 0.02 || w2 < 0.02) continue;
      const yl = w0 * y[a] + w1 * y[b] + w2 * y[c];
      let d = (plain && grid[j * cols + i + 1] === grid[j * cols + i + 1] && grid[j * cols + i] === grid[j * cols + i] ? grid[j * cols + i] : hf.getHeight(px, pz)) + off - yl;
      if (d <= err + UNDER && d >= -err - OVER) { if (rec) this.note(t, a, b, c, w1, w2, yl + d); continue; }
      const w = this.want(px, pz, a, b, c, w1, w2);
      if (yl + d - w > 0.04) this.bank = true;
      if (rec) this.note(t, a, b, c, w1, w2, w);
      d = w - yl; d = d > 0 ? d - UNDER : -d - OVER;
      if (d > err) { err = d; found = 1; this.pe = -1; this.pf = w1; this.pg = w2; this.px = px; this.pz = pz; this.py = w; }
    }
    return found && Math.abs(D) * 0.5 * (err / (err + UNDER)) ** 2 * (1 + err / BIG) > (all ? SPOT : 0) ? err : 0;
  }
  /** Wanted surface height at (px, pz), a mix of the vertices a, b, c (shares 1−f−g, f, g). */
  want(px, pz, a, b, c, f, g) {
    const { cx, cz } = this, e = 1 - f - g;
    return this.target(px, pz, cx[a] * e + cx[b] * f + (g ? cx[c] * g : 0), cz[a] * e + cz[b] * f + (g ? cz[c] * g : 0));
  }

  /** Fit the surface to target(x, z, cx, cz), which is the ground + `off` except beside walls. */
  fit(hf, target, off) {
    this.hf = hf; this.target = target; this.off = off;
    // away from the map's edge and from tunnel mouths (build.js mouthField) heights come straight from the grid
    this.grid = hf.grid; this.cols = hf.cols; this.plain = true;
    for (let i = 0; i < this.nv && this.plain; i++) {
      const x = this.x[i], z = this.z[i];
      if (x < hf.x0 + 4 || z < hf.z0 + 4 || x > hf.x1 - 4 || z > hf.z1 - 4 || hf.nearMouth?.(x, z)) this.plain = false;
    }
    let s = 0;
    for (let t = 0; t < this.nt; t++) s += this.area2(t);
    this.sign = s < 0 ? -1 : 1;
    const { bad } = this;
    let far = 0;
    this.nk = 0; this.rec = true; this.bank = false;   // bank: somewhere the ground stands over the target
    for (let t = 0, n = this.nt; t < n; t++) if (this.worst(t, false) > 0) far++;
    this.rec = false;
    if (!far) return 0;
    this.relax();
    const max = this.nv + 30 * this.nt, from = this.nv;
    while (bad.length) {
      const t = bad.pop();
      this.queued[t] = 0;
      if (this.nv < max && this.worst(t, true) > 0) this.insert(t);
    }
    return this.nv - from;
  }

  /**
   * Emit triangle t (emit(a, b, c), vertex numbers) without what lies inside a bank or wall. A way is often wider
   * than the room beside one: there the bank is what one sees and rides on, so the surface behind it is not drawn.
   */
  trim(t, emit) {
    const { V } = this;
    if (this.bank) this.trimPart(V[3 * t], V[3 * t + 1], V[3 * t + 2], 3, emit); else emit(V[3 * t], V[3 * t + 1], V[3 * t + 2]);
  }
  /** Ground over the surface at a mix of three vertices. */
  above(a, b, c, fa, fb, fc) {
    const { x, z, y } = this;
    return this.hf.getHeight(fa * x[a] + fb * x[b] + fc * x[c], fa * z[a] + fb * z[b] + fc * z[c]) + this.off - fa * y[a] - fb * y[b] - fc * y[c];
  }
  trimPart(a, b, c, depth, emit) {
    const { x, z } = this;
    let n = 0, top = -Infinity;
    for (let k = 0; k < INNER.length; k++) {
      const f = INNER[k], d = this.above(a, b, c, f[0], f[1], f[2]);
      if (k === 4 && top < 0.01) break;        // clear of it at the centre and near all corners
      if (d > UNDER) n++;
      if (d > top) top = d;
    }
    if (n === INNER.length) return;
    if (top < 0.06) { emit(a, b, c); return; }
    if (depth > 0 && Math.abs((x[b] - x[a]) * (z[c] - z[a]) - (x[c] - x[a]) * (z[b] - z[a])) > 0.5) {
      // partly inside: the same plane in four pieces
      const ab = this.mid(a, b, 0.5), bc = this.mid(b, c, 0.5), ca = this.mid(c, a, 0.5);
      this.trimPart(a, ab, ca, depth - 1, emit); this.trimPart(ab, b, bc, depth - 1, emit);
      this.trimPart(ca, bc, c, depth - 1, emit); this.trimPart(ab, bc, ca, depth - 1, emit);
      return;
    }
    // small enough: cut it where the ground comes through (UNDER over it, so the cut itself is out of sight)
    const P = [a, b, c], d = [this.above(a, b, c, 0.98, 0.01, 0.01), this.above(a, b, c, 0.01, 0.98, 0.01), this.above(a, b, c, 0.01, 0.01, 0.98)], out = [];
    for (let k = 0; k < 3; k++) {
      const q = (k + 1) % 3, inn = d[k] <= UNDER, on = d[q] <= UNDER;
      if (inn) out.push(P[k]);
      if (inn !== on) out.push(this.mid(P[k], P[q], (UNDER - d[k]) / (d[q] - d[k])));
    }
    for (let k = 1; k + 1 < out.length; k++) emit(out[0], out[k], out[k + 1]);
  }
  /** New vertex on the line a–b (f = 0: a). */
  mid(a, b, f) {
    const m = (p) => p[a] + (p[b] - p[a]) * f;
    return this.vert(m(this.x), m(this.z), m(this.y), m(this.lat), m(this.al), m(this.cx), m(this.cz));
  }

  insert(t) {
    const { lat, al, cx, cz } = this, i3 = 3 * t, first = this.nt;
    const v = this.V, e = this.pe;
    if (e < 0) {
      const a = v[i3], b = v[i3 + 1], c = v[i3 + 2], f = this.pf, g = this.pg, h = 1 - f - g;
      const m = this.vert(this.px, this.pz, this.py, lat[a] * h + lat[b] * f + lat[c] * g, al[a] * h + al[b] * f + al[c] * g, cx[a] * h + cx[b] * f + cx[c] * g, cz[a] * h + cz[b] * f + cz[c] * g);
      const n0 = this.N[i3], n1 = this.N[i3 + 1], n2 = this.N[i3 + 2], sg = this.seg[t];
      const t1 = this.tri(b, c, m, n1, first + 1, t, sg), t2 = this.tri(c, a, m, n2, t, t1, sg);
      this.put(t, a, b, m, n0, t1, t2);
      this.relink(n1, t, t1); this.relink(n2, t, t2);
      this.todo(t); this.todo(t1); this.todo(t2);
      this.legal(t, m); this.legal(t1, m); this.legal(t2, m);
      return;
    }
    // on an edge: split the triangles on both sides
    const a = v[i3 + e], b = v[i3 + (e + 1) % 3], c = v[i3 + (e + 2) % 3], f = this.pf;
    const u = this.N[i3 + e], nb = this.N[i3 + (e + 1) % 3], nc = this.N[i3 + (e + 2) % 3], sg = this.seg[t];
    const m = this.vert(this.px, this.pz, this.py, lat[a] + (lat[b] - lat[a]) * f, al[a] + (al[b] - al[a]) * f, cx[a] + (cx[b] - cx[a]) * f, cz[a] + (cz[b] - cz[a]) * f);
    const t1 = this.tri(b, c, m, nb, t, -1, sg);     // t: c a m, t1: b c m
    this.put(t, c, a, m, nc, -1, t1);
    this.relink(nb, t, t1);
    this.todo(t); this.todo(t1);
    if (u >= 0) {
      const w = this.V, k = [0, 1, 2].find((q) => w[3 * u + q] === b && w[3 * u + (q + 1) % 3] === a);
      const d = w[3 * u + (k + 2) % 3], na = this.N[3 * u + (k + 1) % 3], nd = this.N[3 * u + (k + 2) % 3], su = this.seg[u];
      const u1 = this.tri(d, b, m, nd, t1, u, su);   // u: a d m, u1: d b m
      this.put(u, a, d, m, na, u1, t);
      this.relink(nd, u, u1);
      this.N[3 * t + 1] = u; this.N[3 * t1 + 2] = u1;
      this.todo(u); this.todo(u1);
      this.legal(u, m); this.legal(u1, m);
    }
    this.legal(t, m); this.legal(t1, m);
  }

  /** Flip the edge opposite vertex m of t (its edge 0: x, y, m) while the far corner lies in t's circle. */
  legal(t, m) {
    const { x, z } = this;
    for (let guard = 0; guard < 24; guard++) {
      const { V, N } = this, i = 3 * t;
      if (V[i + 2] !== m) return;
      const u = N[i], a = V[i], b = V[i + 1];
      if (u < 0 || this.seg[u] !== this.seg[t]) return;
      const k = V[3 * u] === b ? 0 : V[3 * u + 1] === b ? 1 : 2, d = V[3 * u + (k + 2) % 3];
      const ax = x[a] - x[d], az = z[a] - z[d], bx = x[b] - x[d], bz = z[b] - z[d], mx = x[m] - x[d], mz = z[m] - z[d];
      const A = ax * ax + az * az, B = bx * bx + bz * bz, M = mx * mx + mz * mz;
      const det = A * (bz * mx - bx * mz) - B * (az * mx - ax * mz) + M * (az * bx - ax * bz);
      if (det * this.sign <= 1e-9) return;
      // both new triangles the right way round
      const s1 = (z[d] - z[a]) * (x[m] - x[a]) - (x[d] - x[a]) * (z[m] - z[a]), s2 = (z[b] - z[d]) * (x[m] - x[d]) - (x[b] - x[d]) * (z[m] - z[d]);
      if (s1 * this.sign < 1e-3 || s2 * this.sign < 1e-3) return;
      const nbm = N[i + 1], nma = N[i + 2], nad = N[3 * u + (k + 1) % 3], ndb = N[3 * u + (k + 2) % 3];
      this.put(t, a, d, m, nad, u, nma); this.put(u, d, b, m, ndb, nbm, t);
      this.relink(nad, u, t); this.relink(nbm, t, u);
      this.todo(u);
      this.legal(u, m);
    }
  }
}

/**
 * Ground under a way, seen from its centre (cx, cz): the ground, but not up (or down) a wall or bank steeper than
 * CLIFF beside it: from its foot on the surface carries on level, as a rider sees it end at the wall.
 */
export function streetGround(hf) {
  return (x, z, cx, cz) => {
    const h = hf.getHeight(x, z), dx = x - cx, dz = z - cz, L = Math.hypot(dx, dz);
    if (L < 0.05) return h;
    const hc = hf.getHeight(cx, cz);
    if (Math.abs(h - hc) <= 0.1 + 0.15 * L) return h;
    const n = Math.ceil(L / 0.4), st = (CLIFF * L) / n + 0.02;
    let last = hc;
    for (let k = 1; k <= n; k++) {
      const q = k === n ? h : hf.getHeight(cx + (dx * k) / n, cz + (dz * k) / n);
      if (Math.abs(q - last) > st) return last;
      last = q;
    }
    return h;
  };
}
