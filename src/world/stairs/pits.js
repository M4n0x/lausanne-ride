// Stairs lie in an opening of the ground (w19). Pure JS, Node-safe. Owner: stairs. Data: pipeline/stairs/ -> stairs/stairs.json.
//
// A flight is a line with a width and a measured height at every metre. Under it the 2 m grid says nothing useful: the ground
// is cut out (geometry.js draws the cells beside it in pieces, `Pits.faces`), and Heightfield.getHeight gives the line through the
// middle of the treads, for the bicycle, people and the robot alike. Beside it each side keeps its own level: a corner of the
// grid that lies under the flight or across it counts with the surveyed ground of this side (`l`, `r`).
//
//   stairs.json = { flights: [{ id, p: [x, z, ...], w, y: [s, height, ...], n: [steps of each piece of y], l, r: [ground beside it at even
//     distances from start to end], m: material, h: handrail bits, shut: ends (1 start, 2 end) at a wall under the terrace,
//     hall: of these the ends that are open up to the terrace's slab (another layer builds what lies behind),
//     row: [sides] where the next strip of one broad flight lies (CHUV): no edge and no wall there, its treads as they are given,
//     open: [[side, from s, to s]] ways in from the side, nowing: [[end, side]] no wall across there, gap: [[side, from s, to s]] no railing,
//     steel: 1 an open stair of gratings over the ground (mesh.js steelFlight), ... }], wells: [{ id, x, z, r, y: floor, g: ground round it, ... }],
//     solids: [{ id, p: convex ring, y: [foot, top], rail: [edges with a railing] (left out: none), c: colour of its walls, under: 1 when it is open below, own: 1 when a model draws it,
//       h: heights of its four corners, the two at the foot first: a leaning face instead of a level top (w20) }] }: a terrace beside a flight that no other layer has

// Basins with an outline are openings, too (`pools`, from shore/shore.json: src/world/shore/layout.js basinPool).
import earcut from 'earcut';

export const STAIRS_FILE = 'stairs/stairs.json';
export const EDGE = 0.24;         // m: the edge stone or wall beside the treads
const UNDER = 0.12;               // m: the opening reaches this far under it
export const JOINT = 0.01;        // m: ...and so far past a strip of a broad flight where the next one lies: its treads are drawn 2 JOINT wide of it
const TILE = 8;                   // grid cells per tile of the first, rough test
const JOIN = 0.6;                 // m: an end takes the level of the ground before it when it is within this
const FRONT = 1.0;                // m from an end the side's own level begins (before it: the ground in front), unless a wall stands there
const SHARP = 0.8, WING = 2.2;    // m: from this step between a side and the ground before an end on, a wall stands across; so far out

const lerp = (Y, s) => { // Y = [s, h, ...]
  if (s <= Y[0]) return Y[1];
  for (let k = 2; k < Y.length; k += 2) if (s <= Y[k]) { const d = Y[k] - Y[k - 2]; return d < 1e-6 ? Y[k + 1] : Y[k - 1] + (Y[k + 1] - Y[k - 1]) * (s - Y[k - 2]) / d; }
  return Y[Y.length - 1];
};

export class Flight {
  constructor(d) {
    Object.assign(this, d);
    this.y = d.y.slice();
    const n = d.p.length / 2, P = this.P = [];
    for (let k = 0; k < n; k++) P.push({ x: d.p[2 * k], z: d.p[2 * k + 1], s: 0 });
    for (let k = 1; k < n; k++) P[k].s = P[k - 1].s + Math.hypot(P[k].x - P[k - 1].x, P[k].z - P[k - 1].z);
    this.L = P[n - 1].s;
    this.half = d.w / 2;
    // mitre at every point: (mx, mz) = the way to the right, as long as it takes to be `1` off both pieces
    const dir = (a, b) => { const l = Math.hypot(b.x - a.x, b.z - a.z) || 1; return [(b.x - a.x) / l, (b.z - a.z) / l]; };
    for (let k = 0; k < n; k++) {
      const u = dir(P[Math.max(k - 1, 0)], P[Math.max(k, 1)]), v = dir(P[Math.min(k, n - 2)], P[Math.min(k + 1, n - 1)]);
      let mx = -(u[1] + v[1]), mz = u[0] + v[0]; const l = Math.hypot(mx, mz) || 1; mx /= l; mz /= l;
      const c = Math.max(0.35, mx * -u[1] + mz * u[0]);
      P[k].mx = mx / c; P[k].mz = mz / c; P[k].tx = v[0]; P[k].tz = v[1];
    }
    const R = this.half + EDGE + 3;
    this.box = [Math.min(...P.map((p) => p.x)) - R, Math.min(...P.map((p) => p.z)) - R, Math.max(...P.map((p) => p.x)) + R, Math.max(...P.map((p) => p.z)) + R];
  }

  /** The point s metres along and t to the right (along the mitre at bends). */
  at(s, t, out = {}) {
    const P = this.P; let k = 0;
    while (k + 2 < P.length && s > P[k + 1].s) k++;
    const a = P[k], b = P[k + 1], f = (s - a.s) / (b.s - a.s || 1);
    out.x = a.x + (b.x - a.x) * f + (a.mx + (b.mx - a.mx) * f) * t;
    out.z = a.z + (b.z - a.z) * f + (a.mz + (b.mz - a.mz) * f) * t;
    const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    out.tx = (b.x - a.x) / l; out.tz = (b.z - a.z) / l;
    return out;
  }

  height(s) { return lerp(this.y, s); }

  /** Surveyed ground beside it: side 1 right, -1 left; NaN: not surveyed, or the top of a wall that stands free (`top`: that one). */
  beside(side, s, top = false) {
    const G = side > 0 ? this.r : this.l;
    if (!G?.length || (!top && this.isFree(side))) return NaN;
    const f = Math.min(1, Math.max(0, s / this.L)) * (G.length - 1), k = Math.min(G.length - 2, Math.floor(f));
    return G.length < 2 ? G[0] : G[k] + (G[k + 1] - G[k]) * (f - k);
  }

  isFree(side) { return !!(side > 0 ? this.fr : this.fl); }

  /** Nearest place on the line: { s, t (right +), d (distance), over (m past an end) } */
  locate(x, z, out) {
    let best = Infinity;
    const P = this.P;
    for (let k = 0; k + 1 < P.length; k++) {
      const a = P[k], b = P[k + 1], l = b.s - a.s;
      if (l < 1e-6) continue;
      const ux = (b.x - a.x) / l, uz = (b.z - a.z) / l, rx = x - a.x, rz = z - a.z, u = rx * ux + rz * uz, v = ux * rz - uz * rx;
      const c = Math.min(l, Math.max(0, u)), d = Math.hypot(u - c, v);
      if (d < best - 1e-9) {
        best = d; out.s = a.s + c; out.d = d; out.over = (k === 0 && u < 0) ? -u : (k + 2 === P.length && u > l) ? u - l : 0; out.end = u < 0 ? 0 : 1;
        out.t = out.over ? v : (v < 0 ? -d : d);
      }
    }
    return out;
  }

  /** Does the opening reach (x, z), `d` from the line? At a bend it is cut square, its outer corner lies farther out than half the width. */
  covers(x, z, d) {
    const r = this.half + UNDER;
    return d <= r || (this.P.length > 2 && d < r / 0.35 && (this.quads ??= this.P.slice(1).map((_, k) => this.quad(k))).some((q) => inConvex(q, x, z)));
  }

  /** Corners of the opening over piece k: a convex ring [x, z] x 4. */
  quad(k, grow = UNDER) {
    const a = this.P[k], b = this.P[k + 1], [l, r] = [-1, 1].map((side) => this.half + (this.row?.includes(side) ? JOINT : grow));
    // (a strip of a broad flight has no edge stone over the margin: its opening ends under its own treads, sideways and at both ends)
    const o = this.row && !k ? JOINT : 0, e = this.row && k + 2 === this.P.length ? JOINT : 0, ax = a.x + a.tx * o, az = a.z + a.tz * o, bx = b.x - b.tx * e, bz = b.z - b.tz * e;
    return [[ax - a.mx * l, az - a.mz * l], [ax + a.mx * r, az + a.mz * r], [bx + b.mx * r, bz + b.mz * r], [bx - b.mx * l, bz - b.mz * l]];
  }
}

const inConvex = (R, x, z) => {
  let sg = 0;
  for (let i = 0; i < R.length; i++) {
    const a = R[i], b = R[(i + 1) % R.length], c = (b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0]);
    if (Math.abs(c) < 1e-9) continue;
    if (sg && Math.sign(c) !== sg) return false;
    sg = Math.sign(c);
  }
  return true;
};

/** Convex polygon A without convex ring R → convex pieces. */
export function without(A, R) {
  let area = 0;
  for (let i = 0; i < R.length; i++) { const a = R[i], b = R[(i + 1) % R.length]; area += a[0] * b[1] - b[0] * a[1]; }
  const sg = Math.sign(area), out = [];
  let rest = A;
  for (let i = 0; i < R.length && rest; i++) {
    const a = R[i], b = R[(i + 1) % R.length], f = (p) => sg * ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])); // > 0 inside
    const inn = [], ou = [];
    for (let k = 0; k < rest.length; k++) {
      const p = rest[k], q = rest[(k + 1) % rest.length], fp = f(p), fq = f(q);
      if (fp >= 0) inn.push(p);
      if (fp <= 0) ou.push(p);
      if ((fp > 0 && fq < 0) || (fp < 0 && fq > 0)) { const t = fp / (fp - fq), m = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; inn.push(m); ou.push(m); }
    }
    if (inn.length < 3 || size(inn) < 1e-6) return [A];     // nothing of A lies in R
    if (ou.length >= 3 && size(ou) > 1e-6) out.push(ou);
    rest = inn;
  }
  return out;
}
/** Convex polygon A on both sides of the line through (x, z) across (tx, tz). */
function parted(A, [x, z, tx, tz]) {
  const S = [[], []];
  for (let k = 0; k < A.length; k++) {
    const p = A[k], q = A[(k + 1) % A.length], a = (p[0] - x) * tx + (p[1] - z) * tz, b = (q[0] - x) * tx + (q[1] - z) * tz;
    if (a >= 0) S[0].push(p); if (a <= 0) S[1].push(p);
    if (a * b < 0) { const t = a / (a - b), m = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; S[0].push(m); S[1].push(m); }
  }
  return S.filter((P) => P.length > 2 && size(P) > 1e-6);
}
const size = (P) => { let s = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; s += a[0] * b[1] - b[0] * a[1]; } return Math.abs(s) / 2; };

/**
 * A basin let into the ground: { id, water, ring: [[x, z], ...] of the water, steps: [{ x, z, nx, nz, top }, ...] along the side where
 * steps lead up from it, away from the water, W: how far, level: its floor as a function of (x, z) where one can ride over it }. The ground is cut out along
 * its outline; whatever asks for a height there gets the floor or the slope of the steps.
 */
export class Pool {
  constructor(d) {
    Object.assign(this, d);
    this.floor = d.water - 0.1;
    const S = this.steps ?? [], at = (p, w) => [p.x + p.nx * w, p.z + p.nz * w], out = this.W + 0.3;
    const box = (ring, r) => [0, 1].map((k) => Math.min(...ring.map((p) => p[k])) - r).concat([0, 1].map((k) => Math.max(...ring.map((p) => p[k])) + r));
    this.flight = S.slice(1).map((b, i) => { const ring = [at(S[i], 0), at(b, 0), at(b, out), at(S[i], out)]; return { a: S[i], b, ring, box: box(ring, 3.5) }; });
    const t = earcut(this.ring.flat()), P = this.ring;
    this.pieces = [...this.flight.map((f) => f.ring), ...Array.from({ length: t.length / 3 }, (_, i) => [P[t[3 * i]], P[t[3 * i + 1]], P[t[3 * i + 2]]])];
    this.boxes = this.pieces.map((r) => box(r, 3));
    this.box = box(this.pieces.flat(), 3);
  }

  /** The place on the steps: { d: m from the water's edge, top }, or null beside them. `reach`: also this far behind them. */
  onSteps(x, z, reach = 0.3) {
    let best = null;                         // (in a hollow bend the pieces lie across each other: the nearest one counts)
    for (const { a, b, box } of this.flight) {
      if (x < box[0] || x > box[2] || z < box[1] || z > box[3]) continue;
      // (x, z) = a + f (b - a) + d (na + f (nb - na)): the sides of the piece fan out, f solves a quadratic
      const ux = b.x - a.x, uz = b.z - a.z, px = x - a.x, pz = z - a.z, mx = b.nx - a.nx, mz = b.nz - a.nz;
      const A = uz * mx - ux * mz, B = px * mz - pz * mx - ux * a.nz + uz * a.nx, C = px * a.nz - pz * a.nx, D = B * B - 4 * A * C;
      if (D < 0) continue;
      const q = -0.5 * (B + (B < 0 ? -1 : 1) * Math.sqrt(D));
      for (const f of [C / q, q / A]) {
        if (!(f > -1e-6 && f < 1 + 1e-6)) continue;
        const nx = a.nx + mx * f, nz = a.nz + mz * f, d = ((px - ux * f) * nx + (pz - uz * f) * nz) / (nx * nx + nz * nz);
        if (d > -1e-6 && d <= this.W + reach && !(best?.d <= d)) best = { d, top: a.top + (b.top - a.top) * f };
      }
    }
    return best;
  }

  height(x, z) {
    const s = this.onSteps(x, z);
    if (s) return this.water + (s.top - this.water) * Math.min(1, s.d / this.W);
    return inRing(this.ring, x, z) ? this.level?.(x, z) ?? this.floor : NaN;
  }
}
const inRing = (R, x, z) => {
  let c = false;
  for (let i = 0, j = R.length - 1; i < R.length; j = i++) { const a = R[i], b = R[j]; if ((a[1] > z) !== (b[1] > z) && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) c = !c; }
  return c;
};

const Q = {};
export class Pits {
  constructor(hf, json) {
    this.hf = hf;
    this.pools = (json?.pools ?? []).map((d) => new Pool(d));
    this.flights = (json?.flights ?? []).map((d) => new Flight(d));
    this.solids = json?.solids ?? [];
    this.wells = (json?.wells ?? []).map((w) => ({ ...w, ring: Array.from({ length: 48 }, (_, i) => [w.x + (w.r + 0.1) * Math.cos(i * Math.PI / 24), w.z + (w.r + 0.1) * Math.sin(i * Math.PI / 24)]),
      box: [w.x - w.r - 3, w.z - w.r - 3, w.x + w.r + 3, w.z + w.r + 3] }));
    this.tw = Math.ceil(hf.cols / TILE); this.tiles = new Uint8Array(this.tw * Math.ceil(hf.rows / TILE));
    this.lists = new Map();
    this.cells = new Map();   // grid cell → { holes: [ring], f: [flights], w: [wells] }
    const mark = (o, kind, [x0, z0, x1, z1] = o.box) => {
      const S = TILE * hf.res;
      for (let j = Math.floor((z0 - hf.z0) / S); j <= Math.floor((z1 - hf.z0) / S); j++) for (let i = Math.floor((x0 - hf.x0) / S); i <= Math.floor((x1 - hf.x0) / S); i++) {
        if (i < 0 || j < 0 || i >= this.tw || (j * this.tw + i) >= this.tiles.length) continue;
        const k = j * this.tw + i; this.tiles[k] = 1;
        if (!this.lists.has(k)) this.lists.set(k, { f: [], w: [], p: [] });
        const l = this.lists.get(k)[kind]; if (!l.includes(o)) l.push(o);
      }
    };
    const touch = (ring, o, kind) => {
      const X = ring.map((p) => (p[0] - hf.x0) / hf.res), Z = ring.map((p) => (p[1] - hf.z0) / hf.res);
      for (let j = Math.max(0, Math.floor(Math.min(...Z))); j <= Math.min(hf.rows - 2, Math.floor(Math.max(...Z))); j++) for (let i = Math.max(0, Math.floor(Math.min(...X))); i <= Math.min(hf.cols - 2, Math.floor(Math.max(...X))); i++) {
        const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], w = ring.map((p, q) => [X[q], Z[q]]), left = without(c, w);
        if (left.length === 1 && left[0] === c) continue;
        const k = j * hf.cols + i;
        if (!this.cells.has(k)) this.cells.set(k, { holes: [], f: [], w: [], p: [] });
        const e = this.cells.get(k); e.holes.push(w.map(([a, b]) => [a - i, b - j])); if (!e[kind].includes(o)) e[kind].push(o);
      }
    };
    for (const f of this.flights) { mark(f, 'f'); for (let k = 0; k + 1 < f.P.length; k++) touch(f.quad(k), f, 'f'); }
    for (const w of this.wells) { mark(w, 'w'); touch(w.ring, w, 'w'); }
    this.dry = new Map();     // grid vertex under a basin → the ground as surveyed; the grid itself goes down: from far off it is drawn whole
    for (const p of this.pools) {
      p.pieces.forEach((r, i) => { mark(p, 'p', p.boxes[i]); touch(r, p, 'p'); });
      const [x0, z0, x1, z1] = p.box;
      for (let j = Math.max(0, Math.ceil((z0 - hf.z0) / hf.res)); j <= Math.min(hf.rows - 1, (z1 - hf.z0) / hf.res); j++) for (let i = Math.max(0, Math.ceil((x0 - hf.x0) / hf.res)); i <= Math.min(hf.cols - 1, (x1 - hf.x0) / hf.res); i++) {
        const X = hf.x0 + i * hf.res, Z = hf.z0 + j * hf.res, y = p.height(X, Z), k = j * hf.cols + i, set = (h) => { hf.data[k] = h; if (hf.grid !== hf.data && hf.grid[k] === hf.grid[k]) hf.grid[k] = h; };
        if (y === y) { const l = p.apron?.(X, Z, true); this.dry.set(k, l < hf.data[k] || (p.flush && l === l) ? l : hf.data[k]); set(Math.min(hf.data[k], y - (y > p.floor && !p.level ? 0.4 : 0.05))); continue; }
        const l = p.apron?.(X, Z); if (l < hf.data[k]) { set(l); continue; }
        // (the survey's grid is a mean over the steps and the ground behind them: that goes on level with the top step)
        const s = p.onSteps(X, Z, 3), f = s ? Math.min(1, (p.W + 3 - s.d) / 1.4) : 0;
        if (f > 0) set(hf.data[k] + (s.top - hf.data[k]) * f);
      }
    }
    this.fitEnds();
    // where a terrace beside a flight ends at its foot (or falls away beside its head) there is a wall across, `wings`: the cells it runs through
    // are parted along it, each part at its own level
    for (const f of this.flights) {
      f.wings = [];
      if (f.fixed) continue;
      for (const end of [0, 1]) for (const side of [-1, 1]) {
        if (f.nowing?.some(([e, s]) => e === end && s === side)) continue;   // (a path passes there)
        if (f.shut & (end + 1)) continue;     // (the ground over a pit's end wall is one level with its sides)
        if (f.row?.includes(side)) continue;
        const s = end ? f.L : 0, out = end ? 1 : -1, y = f.height(s), g = f.beside(side, end ? f.L - 0.4 : 0.4), at = (o, t) => { const p = f.at(s + out * o, side * t, {}); return this.under(p.x, p.z); };
        if (!(Math.abs(g - y) > SHARP) || Math.abs(at(0.8, f.half + 0.5) - y) > 0.5 * Math.abs(g - y)) continue;
        let w = f.half + EDGE; while (w < f.half + EDGE + WING && Math.abs(at(0.4, w + 0.25) - g) > 0.5) w += 0.25;
        f.wings.push({ end, side, g, y, w });
        const p = f.at(s, side * f.half, {}), q = f.at(s, side * w, {}), n = Math.ceil((w - f.half) / 0.2);
        for (let k = 0; k <= n; k++) {
          const c = Math.floor((p.z + (q.z - p.z) * k / n - hf.z0) / hf.res) * hf.cols + Math.floor((p.x + (q.x - p.x) * k / n - hf.x0) / hf.res);
          if (!this.cells.has(c)) this.cells.set(c, { holes: [], f: [f], w: [], p: [] });
          const e = this.cells.get(c), L = [(p.x - hf.x0) / hf.res - c % hf.cols, (p.z - hf.z0) / hf.res - Math.floor(c / hf.cols), p.tx, p.tz];
          e.lines ??= []; if (!e.lines.some((v) => v[4] === f && v[5] === end)) e.lines.push([...L, f, end]);
        }
      }
    }
  }

  /** The ground as if there were no stairs. */
  under(x, z) { const { hf } = this, p = hf.pits; hf.pits = null; const h = hf.getHeight(x, z); hf.pits = p; return h; }

  /** Top of the terrace block at (x, z), when that is within JOIN of y; undefined: none. (w20: a flight that leads to a landing of masonry took the level of the ground under it, 0.5 m lower) */
  block(x, z, y) {
    for (const { p, y: [, top], h } of this.solids) {
      if (h || Math.abs(top - y) >= JOIN) continue;
      let side = 0, inside = true;
      for (let i = 0, n = p.length; i < n && inside; i += 2) {
        const c = (p[(i + 2) % n] - p[i]) * (z - p[i + 1]) - (p[(i + 3) % n] - p[i + 1]) * (x - p[i]);
        if (Math.abs(c) > 1e-9) { if (side && Math.sign(c) !== side) inside = false; side = Math.sign(c); }
      }
      if (inside) return top;
    }
    return undefined;
  }

  /** Both ends of a flight on the level of the ground they lead to; the rest moves along. */
  fitEnds() {
    const { hf } = this, own = hf.pits; hf.pits = this;
    for (const f of this.flights) {
      f.fall = [0, 0];                          // how the ground rises away from each end (m per m), for the corners behind it
      if (f.fixed) continue;
      const Y = f.y, Y0 = Y.slice(), m = Y.length - 1, y0 = Y[1], y1 = Y[m], mono = Math.abs(y1 - y0) > 0.3, to = [y0, y1];
      const before = (e, d) => { f.at(e ? f.L + d : -d, 0, Q); return this.block(Q.x, Q.z, e ? y1 : y0) ?? hf.getHeight(Q.x, Q.z); };
      hf.pits = f.row ? this : null;            // (before a broad flight the grid's corners lie under its strips: the ground as it is drawn there)
      f.ends = [before(0, 0.3) - y0, before(1, 0.3) - y1]; hf.pits = this;
      f.landing = [0, 1].map((e) => { f.at(e ? f.L + 0.3 : -0.3, 0, Q); return this.block(Q.x, Q.z, e ? y1 : y0) !== undefined; });   // (w20x: masonry stands there, no ground)
      for (const e of [0, 1]) if (!(f.shut & (e + 1)) && Math.abs(f.ends[e]) < JOIN) to[e] += f.ends[e];
      if (f.own || f.row) {                     // (measured step by step: only the outermost pieces give way)
        Y[1] = to[0]; Y[m] = to[1];
        if (f.row) { if (Y0[3] === y0) Y[3] = to[0]; if (Y0[m - 2] === y1) Y[m - 2] = to[1]; } // (the whole tread, not its edge alone)
      }
      else for (let k = 1; k <= m; k += 2) { const t = mono ? Math.min(1, Math.max(0, (Y0[k] - y0) / (y1 - y0))) : Y0[k - 1] / f.L; Y[k] = Y0[k] + (to[0] - y0) * (1 - t) + (to[1] - y1) * t; }
      // the corners behind an end lie so that the ground meets it: how high it comes is linear in `fall`
      for (const e of [0, 1]) {
        const h0 = before(e, 0.03); f.fall[e] = 0.1; const h1 = before(e, 0.03);
        f.fall[e] = Math.abs(h1 - h0) > 1e-4 ? Math.max(-0.6, Math.min(0.6, (to[e] - h0) / (h1 - h0) * 0.1)) : 0;
      }
    }
    hf.pits = own;
  }

  /** Height of the flight or the well's floor at (x, z), NaN beside them. */
  heightIn(x, z, list) {
    let d = Infinity, h = NaN;
    for (const f of list.f) {
      const b = f.box;
      if (x < b[0] || x > b[2] || z < b[1] || z > b[3]) continue;
      f.locate(x, z, Q);
      if (Q.over < 1e-6 && Q.d < d && f.covers(x, z, Q.d)) { d = Q.d; h = f.height(Q.s); }  // (where two meet: the nearer one)
    }
    if (h === h) return h;
    for (const w of list.w) if (Math.hypot(x - w.x, z - w.z) <= w.r + 0.1) return w.y;
    for (const p of list.p) {
      const b = p.box, h = x < b[0] || x > b[2] || z < b[1] || z > b[3] ? NaN : p.height(x, z);
      if (h === h) return h;
    }
    return NaN;
  }

  /** What Heightfield.getHeight asks first; undefined: the plain ground. (gx, gz) = the point in cells. */
  height(x, z, i, j, fx, fz) {
    const list = this.lists.get((j >> 3) * this.tw + (i >> 3)); if (!list) return undefined;
    const h = this.heightIn(x, z, list);
    if (h === h) return h;
    const k = j * this.hf.cols + i, e = this.cells.get(k);
    if (!e || (this.hf.cutIndex !== null && this.hf.cutIndex[k] > 1)) return undefined;
    const c = this.corners(k, e, x, z);
    return fx + fz <= 1 ? c[0] + (c[1] - c[0]) * fx + (c[2] - c[0]) * fz : c[3] + (c[2] - c[3]) * (1 - fx) + (c[1] - c[3]) * (1 - fz);
  }

  /** The four corners of a cell beside a flight as the ground at (x, z) sees them: its own side's level where one lies under or across it. */
  corners(k, e, x, z) {
    const { hf } = this, i = k % hf.cols, j = (k - i) / hf.cols, C = [];
    let f = null, best = Infinity;
    for (const g of e.f) { g.locate(x, z, Q); if (Q.d - g.half < best) { best = Q.d - g.half; f = g; } }
    let side = 0, before = -1;                 // before: the end this point lies in front of
    if (f) { f.locate(x, z, Q); side = Q.t < 0 ? -1 : 1; if (Q.over > 0) before = Q.end; }
    const top = before >= 0 && f.landing?.[before] ? this.block(x, z, f.height(before ? f.L : 0)) : undefined;   // (on the block of a landing: a sliver of the terrace beside the flight stood 7 m high on it)
    for (let q = 0; q < 4; q++) {
      const a = i + (q & 1), b = j + (q >> 1), X = hf.x0 + a * hf.res, Z = hf.z0 + b * hf.res;
      let h = this.dry.get(b * hf.cols + a) ?? hf.data[b * hf.cols + a];
      for (const p of e.p) {                   // behind the steps the ground goes on as high as they are
        const s = p.onSteps(x, z, 3.2), c = s && s.d > p.W && p.onSteps(X, Z);
        if (c) h = c.top;
      }
      for (const w of e.w) if (Math.hypot(X - w.x, Z - w.z) <= w.r + 0.3) h = w.g;
      if (f) {
        f.locate(X, Z, Q);
        if (before >= 0 && f.row) {            // in front of a broad flight: a corner under any of its strips takes that strip's end
          const v = e.f.find((v) => v.row && (v.locate(X, Z, Q), Q.over < 0.2 && Math.abs(Q.t) < v.half + EDGE));
          if (v) { C.push(v.height(before ? v.L : 0)); continue; }
          f.locate(X, Z, Q);
        }
        const near = Q.s < f.L - Q.s ? 0 : 1, wing = f.wings?.find((v) => v.side === side && v.end === (before >= 0 ? before : near));
        const at = Math.min(Q.s, f.L - Q.s), across = Q.t * side < f.half + EDGE, g = f.beside(side, Q.s);
        if (before >= 0 && (f.shut & (before + 1) || f.landing?.[before])) { if (across && at < 3) { h = f.beside(side, Q.s); if (top !== undefined) h = Math.min(h, top - 0.06); } }   // (under a terrace, or round the block of a landing: the side's own level goes on)
        else if (wing && before >= 0) { if (Q.over < 1e-6 && at < 3) h = wing.y; } // (behind the wall across: the level in front of it goes on)
        else if (wing && (across || Q.over > 0) && at < 3) h = Q.over > 0 || at < FRONT ? wing.g : g;
        else if (before >= 0 && across && Q.over < 0.2) h = f.height(before ? f.L : 0) - (f.fall?.[before] ?? 0) * (before ? f.L - Q.s : Q.s); // (the ground before the end, carried on under it)
        else if (across && Q.over < 0.2) { const v = at < FRONT && !f.landing?.[near] ? f.height(Q.s) : g; if (v === v) h = v; }
      }
      C.push(h);
    }
    return C;
  }

  /** The ground left of cell k: calls fn(poly in cell units, corner heights). `own`: the pieces of a cell a wall has cut already. */
  faces(k, fn, own = null) {
    const e = this.cells.get(k), { hf } = this, i = k % hf.cols, j = (k - i) / hf.cols;
    const base = own ?? [{ p: [[0, 0], [0, 1], [1, 0]], h: null }, { p: [[1, 0], [0, 1], [1, 1]], h: null }];
    for (const { p, h, half } of base) {
      let parts = [p];
      for (const r of e.holes) parts = parts.flatMap((q) => without(q, r));
      if (!h) for (const l of e.lines ?? []) parts = parts.flatMap((q) => parted(q, l));
      for (const q of parts) {
        const c = h ?? (() => { let x = 0, z = 0; for (const v of q) { x += v[0] / q.length; z += v[1] / q.length; } return this.corners(k, e, hf.x0 + (i + x) * hf.res, hf.z0 + (j + z) * hf.res); })();
        fn(q, c, half ?? (p[2][0] === 1 && p[2][1] === 1 && p[0][0] === 1 ? 1 : 0));
      }
    }
  }

  /** What is left of a convex polygon (in cell units) beside the openings of its cell. */
  around(e, poly) {
    let parts = [poly];
    for (const r of e.holes) parts = parts.flatMap((q) => without(q, r));
    for (const l of e.lines ?? []) parts = parts.flatMap((q) => parted(q, l));
    return parts;
  }

  /** The outlines of the stairs' and wells' openings a triangle [[x, z] x 3] may reach into, or null. */
  rings([a, b, c]) {
    const { hf } = this, S = TILE * hf.res, x0 = Math.min(a[0], b[0], c[0]), x1 = Math.max(a[0], b[0], c[0]), z0 = Math.min(a[1], b[1], c[1]), z1 = Math.max(a[1], b[1], c[1]);
    let R = null;
    const add = (r) => { if (Math.min(...r.map((p) => p[0])) < x1 && Math.max(...r.map((p) => p[0])) > x0 && Math.min(...r.map((p) => p[1])) < z1 && Math.max(...r.map((p) => p[1])) > z0 && !R?.includes(r)) (R ??= []).push(r); };
    for (let j = Math.floor((z0 - hf.z0) / S); j <= Math.floor((z1 - hf.z0) / S); j++) for (let i = Math.floor((x0 - hf.x0) / S); i <= Math.floor((x1 - hf.x0) / S); i++) {
      if (i < 0 || i >= this.tw || !this.tiles[j * this.tw + i]) continue;
      const l = this.lists.get(j * this.tw + i);
      for (const f of l.f) if (f.box[0] < x1 && f.box[2] > x0 && f.box[1] < z1 && f.box[3] > z0) for (const r of (f.quads ??= f.P.slice(1).map((_, k) => f.quad(k)))) add(r);
      for (const w of l.w) add(w.ring);
    }
    return R;
  }

  /** The ground for what is draped over it (streets, paths, paving): in an opening it dives under the treads. */
  sunk() {
    const { hf, tiles, tw } = this, f = Object.create(hf), th = tiles.length / tw;
    f.getHeight = (x, z) => {                  // (asked millions of times while the streets are laid: most of the town has no opening near)
      const i = Math.floor((x - hf.x0) / hf.res) >> 3, j = Math.floor((z - hf.z0) / hf.res) >> 3;
      return hf.getHeight(x, z) - (i >= 0 && i < tw && j >= 0 && j < th && tiles[j * tw + i] !== 0 && this.inside(x, z) ? 0.25 : 0);
    };
    /** The ground itself where no opening is near the box. */
    f.around = (x0, z0, x1, z1) => {
      const S = 8 * hf.res, at = (v, o, n) => Math.max(0, Math.min(n - 1, Math.floor((v - o) / S)));
      for (let j = at(z0, hf.z0, th); j <= at(z1, hf.z0, th); j++) for (let i = at(x0, hf.x0, tw); i <= at(x1, hf.x0, tw); i++) if (tiles[j * tw + i] !== 0) return f;
      return hf;
    };
    return f;
  }

  /** Is (x, z) in an opening? */
  inside(x, z) {
    const { hf } = this, i = Math.floor((x - hf.x0) / hf.res), j = Math.floor((z - hf.z0) / hf.res), l = this.lists.get((j >> 3) * this.tw + (i >> 3));
    if (!l) return false;
    const h = this.heightIn(x, z, l);
    return h === h;
  }
}
export { inConvex };
