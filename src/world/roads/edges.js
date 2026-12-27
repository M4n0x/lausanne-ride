// The real cross-section of a street (w18). Pure JS. Owner: roads agent.
//
// roads.json `e` = [s, l, r, pl, pr, ...]: s dm along the way; l, r cm from its line to the left / right kerb; pl, pr cm of
// pavement behind that kerb (0: none, -1: a kerb with a verge behind it). Surveyed (pipeline/roads/street_survey.py).
// The line stays where OSM has it, on the painted centre line: the two sides differ. Side +1 = right of the way's
// direction = (-tz, tx) in (x, z). A way without `e` is width / 2 wide on both sides.

const plain = (w) => ({ measured: false, s: [0], l: [w.width / 2], r: [w.width / 2], pl: [0], pr: [0] });
const cache = new WeakMap();

export class Section {
  constructor(w) {
    const e = w.e, n = e ? e.length / 5 : 0;
    this.measured = n > 0;
    if (!n) { Object.assign(this, plain(w)); this.widest = w.width / 2; return; }
    for (const [k, i, f] of [['s', 0, 10], ['l', 1, 100], ['r', 2, 100], ['pl', 3, 100], ['pr', 4, 100]]) this[k] = Array.from({ length: n }, (_, j) => e[5 * j + i] / f);
    this.widest = Math.max(...this.l, ...this.r);
    this.hint = 0;
  }
  _at(s) {
    const S = this.s, n = S.length;
    let i = Math.min(this.hint || 0, n - 2);
    if (n < 2) { this.i = 0; this.f = 0; return; }
    while (i > 0 && S[i] > s) i--;
    while (i < n - 2 && S[i + 1] < s) i++;
    this.hint = this.i = i;
    this.f = Math.max(0, Math.min(1, (s - S[i]) / (S[i + 1] - S[i] || 1)));
  }
  _v(a) { return this.f ? a[this.i] + (a[this.i + 1] - a[this.i]) * this.f : a[this.i]; }
  /** m from the line to the kerb on `side` (+1 right, -1 left), s m along the way. */
  kerb(s, side) { this._at(s); return this._v(side > 0 ? this.r : this.l); }
  /** m of pavement behind that kerb; 0: none. */
  pavement(s, side) { this._at(s); return Math.max(0, this._v(side > 0 ? this.pr : this.pl)); }
  /** Is there a kerb of its own there (with a pavement or a verge behind it)? */
  kerbed(s, side) { if (!this.measured) return false; this._at(s); return this._v(side > 0 ? this.pr : this.pl) < -0.005 || this._v(side > 0 ? this.pr : this.pl) > 0.3; }
  /** Stretches [from, to] with a pavement on `side`. */
  strips(side) {
    const p = side > 0 ? this.pr : this.pl, S = this.s, out = [];
    let a = null;
    for (let i = 0; i < S.length; i++) {
      if (p[i] > 0.3) { if (a === null) a = S[i]; if (i === S.length - 1 && S[i] - a > 1) out.push([a, S[i]]); }
      else if (a !== null) { if (S[i - 1] - a > 1) out.push([a, S[i - 1]]); a = null; }
    }
    return out;
  }
}

/** The section of a way (kept: asked for many times). */
export function sectionOf(w) {
  let c = cache.get(w);
  if (!c) cache.set(w, c = new Section(w));
  return c;
}

const mids = new WeakMap();
/**
 * A way as the line midway between its real kerbs: { pts: [x, z, ...], half: [half width there, ...], kerbs: [[x, z on the left one, x, z on the right one], ...] }.
 * Without a survey: its own line, width / 2 and no kerbs.
 */
export function middle(w) {
  let m = mids.get(w);
  if (m) return m;
  const c = sectionOf(w), P = w.pts, n = P.length / 2;
  if (!c.measured || n < 2) m = { pts: P, half: new Array(n).fill((w.width || 2) / 2) };
  else {
    const cum = [0];
    for (let i = 1; i < n; i++) cum.push(cum[i - 1] + Math.hypot(P[2 * i] - P[2 * i - 2], P[2 * i + 1] - P[2 * i - 1]));
    const L = cum[n - 1], at = [...new Set([...cum, ...c.s.filter((s) => s > 0 && s < L)].map((s) => Math.round(s * 100) / 100))].sort((a, b) => a - b);
    const q = at.map((s) => {
      let i = 0;
      while (i < n - 2 && cum[i + 1] < s) i++;
      const f = Math.min(1, (s - cum[i]) / (cum[i + 1] - cum[i] || 1)), x = P[2 * i] + (P[2 * i + 2] - P[2 * i]) * f, z = P[2 * i + 1] + (P[2 * i + 3] - P[2 * i + 1]) * f;
      // (square to the line there: at a vertex to the mean direction, as street.py point())
      const a = Math.max(0, f < 0.02 ? i - 1 : i), b = Math.min(n - 1, f > 0.98 ? i + 2 : i + 1), dx = P[2 * b] - P[2 * a], dz = P[2 * b + 1] - P[2 * a + 1], l = Math.hypot(dx, dz) || 1;
      const kl = c.kerb(s, -1), kr = c.kerb(s, 1), t = (kr - kl) / 2;
      return [x - (dz / l) * t, z + (dx / l) * t, (kl + kr) / 2, x + (dz / l) * kl, z - (dx / l) * kl, x - (dz / l) * kr, z + (dx / l) * kr];
    });
    const keep = new Set([0, q.length - 1]), todo = [[0, q.length - 1]];
    while (todo.length) {                                 // Douglas-Peucker in x, z and the half width, 5 cm
      const [a, b] = todo.pop(), A = q[a], B = q[b], dx = B[0] - A[0], dz = B[1] - A[1], l2 = dx * dx + dz * dz || 1e-9;
      let far = 0.05, k = -1;
      for (let i = a + 1; i < b; i++) {
        const f = Math.max(0, Math.min(1, ((q[i][0] - A[0]) * dx + (q[i][1] - A[1]) * dz) / l2)), e = Math.max(...[0, 1, 2].map((j) => Math.abs(q[i][j] - A[j] - f * (B[j] - A[j]))));
        if (e > far) { far = e; k = i; }
      }
      if (k > 0) { keep.add(k); todo.push([a, k], [k, b]); }
    }
    const r = [...keep].sort((a, b) => a - b).map((i) => q[i]);
    m = { pts: r.flatMap(([x, z]) => [x, z]), half: r.map(([, , h]) => h), kerbs: r.map((v) => v.slice(3)) };
  }
  mids.set(w, m);
  return m;
}
/**
 * A way in pieces, for every layer that asks "how far is the street's edge" (edgeGap): { x0, z0, x1, z1, half, q }: a stretch of its middle line, the
 * half width (at the wider end) and, for a surveyed street, the corners of the carriageway between the kerbs there: left, right, right, left.
 */
export function pieces(w) {
  const m = middle(w), p = m.pts, out = [];
  if (m.pieces) return m.pieces;
  for (let i = 0; i + 3 < p.length; i += 2) {
    const k = i / 2;
    out.push({ x0: p[i], z0: p[i + 1], x1: p[i + 2], z1: p[i + 3], half: Math.max(m.half[k], m.half[k + 1]), q: m.kerbs ? [...m.kerbs[k], m.kerbs[k + 1][2], m.kerbs[k + 1][3], m.kerbs[k + 1][0], m.kerbs[k + 1][1]] : null });
  }
  return m.pieces = out;
}
const toSeg = (x, z, ax, az, bx, bz) => {
  const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
};
/** m from (x, z) to the edge of a piece, negative on it (then: to the nearer kerb). */
export function edgeGap(p, x, z) {
  const q = p.q;
  if (!q) return toSeg(x, z, p.x0, p.z0, p.x1, p.z1) - p.half;
  let on = false;
  for (let i = 0, j = 6; i < 8; j = i, i += 2) if ((q[i + 1] > z) !== (q[j + 1] > z) && x < ((q[j] - q[i]) * (z - q[i + 1])) / (q[j + 1] - q[i + 1]) + q[i]) on = !on;
  const kerb = Math.min(toSeg(x, z, q[0], q[1], q[6], q[7]), toSeg(x, z, q[2], q[3], q[4], q[5]));
  return on ? -kerb : Math.min(kerb, toSeg(x, z, q[0], q[1], q[2], q[3]), toSeg(x, z, q[4], q[5], q[6], q[7]));
}

/**
 * Where two ways of one street meet end to end they share the normal there, so kerbs and lanes go on without a seam.
 * → Map(way id → [normal at its start, at its end]), each [x, z] pointing right of the way, or null (nothing goes on there).
 */
export function joints(ways) {
  const at = new Map(), out = new Map();
  for (const w of ways) {
    const n = w.pts.length / 2;
    for (const end of [0, 1]) {
      const a = end ? n - 1 : 0;
      let b = end ? n - 2 : 1;
      while (b > 0 && b < n - 1 && Math.hypot(w.pts[2 * b] - w.pts[2 * a], w.pts[2 * b + 1] - w.pts[2 * a + 1]) < 1e-3) b += end ? -1 : 1;
      const dx = w.pts[2 * b] - w.pts[2 * a], dz = w.pts[2 * b + 1] - w.pts[2 * a + 1], l = Math.hypot(dx, dz);
      if (l < 1e-3) continue;
      const node = w.nodes[a];
      if (!at.has(node)) at.set(node, []);
      at.get(node).push({ w, end, dx: dx / l, dz: dz / l });
    }
  }
  for (const list of at.values()) {
    const pairs = [];
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const p = list[i], q = list[j], dot = p.dx * q.dx + p.dz * q.dz;
      if (dot < -0.7) pairs.push([(p.w.name && p.w.name === q.w.name ? 0 : 1) + dot, p, q]);
    }
    const used = new Set();
    for (const [, p, q] of pairs.sort((a, b) => a[0] - b[0])) {
      if (used.has(p) || used.has(q)) continue;
      used.add(p).add(q);
      const tx = q.dx - p.dx, tz = q.dz - p.dz, l = Math.hypot(tx, tz), nx = -tz / l, nz = tx / l;
      for (const e of [p, q]) {
        const dir = e.end ? -1 : 1, c = nx * -e.dz * dir + nz * e.dx * dir, k = Math.sign(c) / Math.max(0.45, Math.abs(c));
        if (!out.has(e.w.id)) out.set(e.w.id, [null, null]);
        out.get(e.w.id)[e.end] = [nx * k, nz * k];
      }
    }
  }
  return out;
}

/**
 * A rounded street corner (render.json `corners`): Q where the two kerb lines would meet, u and v the directions away from it
 * along them, R the radius of the kerb, pu and pv the pavement behind it where the arc begins and ends (-1: open asphalt, no kerb).
 */
export class Corner {
  constructor([node, x, z, ux, uz, vx, vz, R, pu = 0, pv = 0]) {
    const half = Math.acos(Math.max(-1, Math.min(1, ux * vx + uz * vz))) / 2, l = Math.hypot(ux + vx, uz + vz) || 1;
    Object.assign(this, { node, x, z, R, T: R / Math.tan(half), rays: [[ux, uz], [vx, vz]], p: [Math.max(0, pu), Math.max(0, pv)], bare: pu < 0 });
    this.cx = x + ((ux + vx) / l) * (R / Math.sin(half)); this.cz = z + ((uz + vz) / l) * (R / Math.sin(half));
    this.open = half > 0.17 && half < 1.5 && this.T < 30;     // (else hardly a corner)
  }
  /** Where the arc begins (k = 0, on u) and ends (1, on v). */
  tangent(k) { const [dx, dz] = this.rays[k]; return [this.x + dx * this.T, this.z + dz * this.T]; }
  /** Is a point of one of the kerb lines cut off by the arc? */
  cuts(x, z) {
    const rx = x - this.x, rz = z - this.z;
    return this.rays.some(([dx, dz]) => { const a = rx * dx + rz * dz; return a > -0.6 && a < this.T - 0.05 && Math.abs(rx * dz - rz * dx) < 0.7; });
  }
  /** Points of the arc, u to v: [x, z, outward x, z (to the pavement), share]. */
  arc(tol = 0.065) {
    const [ax, az] = this.tangent(0), [bx, bz] = this.tangent(1), a0 = Math.atan2(az - this.cz, ax - this.cx);
    let d = Math.atan2(bz - this.cz, bx - this.cx) - a0;
    if (d > Math.PI) d -= 2 * Math.PI; else if (d < -Math.PI) d += 2 * Math.PI;
    const n = Math.max(2, Math.ceil(Math.abs(d) / (2 * Math.acos(Math.max(0, 1 - tol / this.R))))), out = [];
    for (let i = 0; i <= n; i++) { const a = a0 + (d * i) / n, c = Math.cos(a), s = Math.sin(a); out.push([this.cx + c * this.R, this.cz + s * this.R, -c, -s, i / n]); }
    return out;
  }
  /** Does (x, z) lie on the asphalt between the two kerb lines and the arc, or less than `room` m behind the arc? */
  drives(x, z, room = 0) {
    const dx = x - this.cx, dz = z - this.cz, [[ux, uz], [vx, vz]] = this.rays, det = ux * vz - uz * vx, rx = x - this.x, rz = z - this.z;
    if (Math.abs(det) < 1e-6 || dx * dx + dz * dz < Math.max(0, this.R - room) ** 2) return false;
    const a = (rx * vz - rz * vx) / det, b = (ux * rz - uz * rx) / det;
    return a >= 0 && b >= 0 && a <= this.T && b <= this.T;
  }
  /** m of pavement behind the arc, f from its beginning (0) to its end (1). */
  pavement(f) { return this.p[0] && this.p[1] ? this.p[0] + (this.p[1] - this.p[0]) * f : 0; }
  /** Does (x, z) lie on that pavement? */
  paves(x, z, room = 0) {
    const dx = x - this.cx, dz = z - this.cz, r = Math.hypot(dx, dz), p = Math.max(this.p[0], this.p[1]);
    if (!this.p[0] || !this.p[1] || r > this.R + room || r < this.R - p - room) return false;
    return this.rays.every(([ux, uz]) => dx * ux + dz * uz <= room);
  }
}
