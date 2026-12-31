// The ground steps at the wall line (w15). Pure JS, Node-safe. Owner: walls.
//
// The heightfield is a 2 m grid, so the step between the ground behind a retaining wall and the ground in
// front of it used to be drawn as triangles up to 2 m wide: teeth sticking out of every diagonal wall.
// buildWallCuts() cuts the grid cells a wall crosses along the wall's face. Each side of the cut keeps the
// cell's own two triangles (same NE–SW diagonal) but has its own four corner heights: the real ones for the
// corners on its side, and the level of its own side carried on for the corners across the wall. So the
// height inside a cut cell stays "two planes", for Heightfield.getHeight and the full-resolution mesh alike.
//
// Grid vertices the bake left at a wrong level beside a wall (half way up in front of the face, or in the
// trough behind it that the backfill caps used to hide) are first set to the level of their side.
// Corners within 0.65 m behind a face or 0.35 m before it come last (w20): behind it they ask only corners that
// are settled and stand clear of every wall themselves, so one wrong level is not handed on along the wall.
//
//   cuts = { index: Uint16Array per grid cell (0 = plain, 1 = next to a cut cell, q + 2 = cut cell q), count,
//            cell(q): built when first asked for, buf: the same cells packed for getHeight (see pack()), changed }
//   cell = { k: grid cell, n: number of lines, L: [a, b, c]*n (a·fx + b·fz + c > 0 = bit set), H: per bit mask, the
//            offset of the piece's corner heights in `h` (−1: no such piece), h: [A, B, C, D]* }
import { COPING, FLUSH, PARAPET } from './format.js';
import { frontCell } from './fronts.js';

const INSET = 0.03;        // m: the cut runs this far behind the face, so the ground meets the wall itself
const BURIED = 0.4;        // m: the data's base is this far under the ground at the foot (pipeline/walls/build.py)
const ROOM = -1e4;         // base of a wall with a room or a tunnel behind it
const REACH = 3.3;         // m: vertices this close to a face may be moved to their side's level
const REACH_BACK = 4.5;   // m: ... up to here between two walls (a terrace takes the lower wall's top level)
const PAST_END = 1.0;      // m: ... also this far past a wall's end
const BESIDE = 0.65;       // m behind a face: the bake lays a corner so close on the wall's foot or leaves it where the survey smeared the step
const BEFORE = 0.35;       // m in front of it: a corner so close may stand on the wall
const SMEARED = 0.3;       // m behind it: so close, a corner half way up is the survey's mean of both levels; further back the ground may really fall towards the wall (against the laser of 2025)
const END = 2.9;           // m from a wall's end: a cell's diagonal. So far a cell that no wall crosses may share a corner with it
const EASY = 0.2;          // m over a cell: a step riders don't feel
const TRACK = 3.2;         // m: ground this close to a metro track is never filled above its rails
const TOOTH = 0.25;        // m: smaller differences are the ground's own
const CLIFF = 4.0;         // m: ground this far over a tunnel's headwall is the hill behind it and keeps its height
const ON_TOP = 0.3;        // m over a tunnel's ceiling: a wall from there up stands on the ground above it and cuts that
const STEEP = 1.2, MEET = 0.3; // where the ground climbs towards a wall it goes on climbing behind its line (cut cells), at most that steep and that many m over its foot
const WET = 0.5;           // m over the lake
const SLOPE = 7;           // so many corners of its side tell how steep it is
const OTHER = 1.5;         // m: from this height on the two sides of a wall are told apart by their level as well
const MIN_INSIDE = 0.1;    // m of wall inside the cell it ends in, for that cell to be cut
const MAX_LINES = 5;       // cut lines per cell
const LOW_ABUTMENT = 4;    // m: a small bridge's; the bank beside it keeps its slope (see build()), nothing moves past its ends
const HCELL = 4;           // m, hash cell
const SLOT = 16;           // floats per cell in `buf` (one cache line)

/** Is height h at the foot of a wall rather than on the ground it holds up? */
const trough = (h, foot, top) => h < foot + 0.4 * (top - foot);
/** The same behind wall `g`. What lies behind a tunnel's headwall lies on the tunnel: above its ceiling (paving hung down into the
 *  mouth of the subway at Place Chauderon). */
const dips = (h, g, foot, top) => g.over > -Infinity ? h < g.over : trough(h, foot, top);
const lerp = (a, b, t) => a + (b - a) * t;

/** Offsets (di, dj) of the 24 vertices round a vertex, nearest first. */
const RING = [];
for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) if (di || dj) RING.push([di, dj]);
RING.sort((a, b) => a[0] ** 2 + a[1] ** 2 - b[0] ** 2 - b[1] ** 2);
RING.splice(0, RING.length, ...RING.flat());

/** Walls that hold ground back: also the headwall of a tunnel mouth (w15: the grid's step up to the hill stood in front of
 *  the opening as spikes of ivy), not barrels or guards round a stairwell. */
export const holdsGround = (w) => w.kind !== 'barrel' && !w.guard;

/** The points of a wall as far as the ground is cut along it. A cut runs on to the edge of the cell the wall ends in, up to 2.8 m: where a
 *  stair or a path leads past that end, the step lay across it. `ease` [m at the first point, m at the last] stops the cut before
 *  (pipeline/walls/build.py `ease_ends`); the ground there keeps the slope the bake gave the way. */
function shortened(w) {
  if (!w.ease) return w.pts;
  const cut = (pts, d) => {
    for (let k = 0; k + 1 < pts.length; k++) {
      const a = pts[k], b = pts[k + 1], L = Math.hypot(b.x - a.x, b.z - a.z);
      if (d < L - 0.05) { const t = d / L; return [{ ...a, x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t), yb: lerp(a.yb, b.yb, t), yt: lerp(a.yt, b.yt, t) }, ...pts.slice(k + 1)]; }
      d -= L;
    }
    return [];
  };
  return cut(cut(w.pts, w.ease[0]).reverse(), w.ease[1]).reverse();
}

/** Segments of all walls with a hash for "nearest wall" and "is a wall between" queries. */
function indexWalls(walls) {
  const segs = [], grid = new Map(), cross = new Map();
  const put = (m, key, id) => { const l = m.get(key); if (l) l.push(id); else m.set(key, [id]); };
  walls.forEach((w, n) => {
    const P = holdsGround(w) ? shortened(w) : [];
    if (P.length < 2) return;
    const along = [0];                                   // m from the wall's start, per point
    for (let k = 1; k < P.length; k++) along.push(along[k - 1] + Math.hypot(P[k].x - P[k - 1].x, P[k].z - P[k - 1].z));
    const lift = w.kind === 'drop' || w.railed ? PARAPET : w.flush ? -FLUSH : COPING + 0.03, mouth = w.kind === 'portal';
    for (let k = 0; k + 1 < P.length; k++) {
      const a = P[k], b = P[k + 1];
      const ax = a.x - a.nx * INSET, az = a.z - a.nz * INSET, bx = b.x - b.nx * INSET, bz = b.z - b.nz * INSET;
      const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz);
      if (L < 1e-3) continue;
      const s = {
        w: n, ax, az, dx, dz, L, mx: ax + dx / 2, mz: az + dz / 2, nx: (-dz / L) * w.side, nz: (dx / L) * w.side, a, b,
        first: k === 0, last: k + 2 === P.length, e0: along[k], e1: along[P.length - 1] - along[k + 1],
        f0: mouth ? w.y0 ?? a.yb + 0.6 : a.yb + BURIED, f1: mouth ? w.y0 ?? b.yb + 0.6 : b.yb + BURIED, t0: a.yt - lift, t1: b.yt - lift,
        back: mouth ? REACH : Math.min(a.back, b.back), drop: w.kind === 'drop', room: !!w.room, mouth, low: !!w.flush && a.yt - a.yb < LOW_ABUTMENT + BURIED,
        over: mouth && w.open && w.y0 != null ? Math.min(w.y0 + w.open[1] + 0.1, a.yt - lift) : -Infinity,
      };
      const id = segs.push(s) - 1;
      const x0 = Math.min(ax, bx), x1 = Math.max(ax, bx), z0 = Math.min(az, bz), z1 = Math.max(az, bz);
      for (let i = Math.floor((x0 - REACH_BACK) / HCELL); i <= Math.floor((x1 + REACH_BACK) / HCELL); i++) {
        for (let j = Math.floor((z0 - REACH_BACK) / HCELL); j <= Math.floor((z1 + REACH_BACK) / HCELL); j++) {
          put(grid, (i + 4096) * 8192 + j + 4096, id);
        }
      }
      for (let i = Math.floor((x0 - 0.01) / HCELL); i <= Math.floor((x1 + 0.01) / HCELL); i++) {
        for (let j = Math.floor((z0 - 0.01) / HCELL); j <= Math.floor((z1 + 0.01) / HCELL); j++) put(cross, (i + 4096) * 8192 + j + 4096, id);
      }
    }
  });
  const none = [];
  const at = (x, z) => grid.get((Math.floor(x / HCELL) + 4096) * 8192 + Math.floor(z / HCELL) + 4096) ?? none;
  return { segs, at, cross };
}

/** Nearest point on a segment → out { d, t (unclamped), u (clamped), side: signed distance to the low side }. */
function toSeg(s, x, z, out) {
  const px = x - s.ax, pz = z - s.az, t = (px * s.dx + pz * s.dz) / (s.L * s.L), u = t < 0 ? 0 : t > 1 ? 1 : t;
  const ex = px - s.dx * u, ez = pz - s.dz * u;
  out.d = Math.hypot(ex, ez); out.t = t; out.u = u;
  // at a bend the nearest point is the shared corner: the corner's own normal tells the side
  const c = u === 0 && !s.first ? s.a : u === 1 && !s.last ? s.b : null;
  out.side = c ? (ex * c.nx + ez * c.nz) : px * s.nx + pz * s.nz;
  return out;
}

/** → (x, z, foot) => is it over a through-tunnel (past the ground its headwalls hold back)? Not for a wall whose foot stands on top of it (w19). */
function tunnelZones(walls) {
  const zones = []; // [x, z, ux, uz, half width, from, to, ceiling at x z, its rise per metre, length] with u along the tunnel
  for (const w of walls) {
    if (w.kind !== 'barrel') continue;
    for (let k = 0, n = w.pts.length - 1; k < n; k++) {
      const p = w.pts[k], r = w.pts[k + 1], L = Math.hypot(r.x - p.x, r.z - p.z);
      zones.push([p.x, p.z, (r.x - p.x) / L, (r.z - p.z) / L, (w.open?.[0] ?? 7) / 2 + 1, k === 0 ? REACH : 0, k === n - 1 ? L - REACH : L, p.yt, (r.yt - p.yt) / L, L]);
    }
  }
  return (x, z, foot = -Infinity) => {
    for (const [cx, cz, ux, uz, hw, t0, t1, ceiling, rise, L] of zones) {
      const dx = x - cx, dz = z - cz, t = dx * ux + dz * uz;
      if (foot > ceiling + rise * Math.min(L, Math.max(0, t)) + ON_TOP) continue;      // (right under the wall: a tunnel that falls away is soon far below, w28)
      if (t >= t0 && t <= t1 && Math.abs(dz * ux - dx * uz) <= hw) return true;
    }
    return false;
  };
}

/** Cells crossed by a wall → the lines through them: Map(cell → [{ a, b, c, … }]) in cell units (fx, fz). */
function cellLines({ cols, rows, res, x0, z0 }, segs, inTunnel) {
  const lines = new Map(); // cell → [{ a, b, c, len }] in cell units (fx, fz)
  for (const s of segs) {
    const gx = (s.ax - x0) / res, gz = (s.az - z0) / res, ex = s.dx / res, ez = s.dz / res;
    const i0 = Math.floor(Math.min(gx, gx + ex)), i1 = Math.floor(Math.max(gx, gx + ex));
    const j0 = Math.floor(Math.min(gz, gz + ez)), j1 = Math.floor(Math.max(gz, gz + ez));
    for (let j = Math.max(0, j0); j <= Math.min(rows - 2, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(cols - 2, i1); i++) {
      // clip the segment to the cell
      let t0 = 0, t1 = 1;
      for (let axis = 0; axis < 2; axis++) {
        const p = axis ? gz - j : gx - i, d = axis ? ez : ex;
        if (Math.abs(d) < 1e-12) { if (p < 0 || p > 1) t1 = -1; continue; }
        const u = -p / d, v = (1 - p) / d;
        t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v));
      }
      const len = (t1 - t0) * s.L;
      if (!(len > 1e-4) || inTunnel(x0 + (i + 0.5) * res, z0 + (j + 0.5) * res, Math.min(s.a.yb, s.b.yb) + BURIED)) continue;
      const k = j * cols + i, a = s.nx, b = s.nz, c = -(a * (gx - i) + b * (gz - j));
      let l = lines.get(k);
      if (!l) lines.set(k, (l = []));
      // the next piece of a straight wall (or a wall drawn twice) is the same line
      const m0x = gx - i + ex * t0, m0z = gz - j + ez * t0, m1x = gx - i + ex * t1, m1z = gz - j + ez * t1;
      const same = l.find((o) => o.a * a + o.b * b > 0.9 && Math.abs(o.a * m0x + o.b * m0z + o.c) < 0.005 && Math.abs(o.a * m1x + o.b * m1z + o.c) < 0.005);
      // a wall that ends just inside the cell leaves it whole (its slope lies past the wall's end)
      const thru = !((s.first && t0 === 0) || (s.last && t1 === 1)) || len >= MIN_INSIDE;
      const o = same ?? { a, b, c, len: 0, thru: false, cover: [], s };
      const u0 = o.a * m0z - o.b * m0x, u1 = o.a * m1z - o.b * m1x; // along the line: where a wall stands on it
      o.len += len; o.thru ||= thru; const yb = (t) => (s.room ? ROOM : lerp(s.a.yb, s.b.yb, t)), c0 = [u0, yb(t0), lerp(s.a.yt, s.b.yt, t0)], c1 = [u1, yb(t1), lerp(s.a.yt, s.b.yt, t1)];
      o.cover.push(u0 < u1 ? [...c0, ...c1] : [...c1, ...c0]); // [u, base, top] at both ends
      if (!same) l.push(o);
    }
  }
  return lines;
}

/** → (x, z, h) => rail level of the lowest metro track within TRACK of a vertex whose ground h is not over it. */
function trackLevels(tracks) {
  const grid = new Map();
  for (const { pts } of tracks) {
    for (let q = 0; q + 5 < pts.length; q += 3) {
      const s = pts.slice(q, q + 6), key = (v) => Math.floor(v / HCELL);
      for (let i = key(Math.min(s[0], s[3]) - TRACK); i <= key(Math.max(s[0], s[3]) + TRACK); i++) {
        for (let j = key(Math.min(s[1], s[4]) - TRACK); j <= key(Math.max(s[1], s[4]) + TRACK); j++) {
          const k = (i + 4096) * 8192 + j + 4096, l = grid.get(k);
          if (l) l.push(s); else grid.set(k, [s]);
        }
      }
    }
  }
  return (x, z, h) => {
    let y = Infinity;
    for (const [ax, az, ay, bx, bz, by] of grid.get((Math.floor(x / HCELL) + 4096) * 8192 + Math.floor(z / HCELL) + 4096) ?? []) {
      const dx = bx - ax, dz = bz - az, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      const v = lerp(ay, by, t);
      if (v < y && v > h - 0.5 && Math.hypot(x - ax - dx * t, z - az - dz * t) < TRACK) y = v;
    }
    return y;
  };
}

/** The part that needs no heights (done while they download). `grid`: { cols, rows, res, x0, z0 }; `tracks`: the
 *  metro's [{ pts: [x, z, y, …] }], which no filled ground may cover; `fronts`: cells before houses, of parseFronts(). */
export function prepareWallCuts(grid, walls, tracks = [], fronts = []) {
  const ix = indexWalls(walls), inTunnel = tunnelZones(walls);
  return { ...ix, inTunnel, fronts, railAt: trackLevels(tracks), lines: cellLines(grid, ix.segs, inTunnel) };
}

/** The corners the laser measured beside walls (meta.kept: their indices in the grid, each as the step from the one before; pipeline/terrain/beside_walls.py). */
export function keptCorners(meta) {
  let k = 0;
  return new Set((meta?.kept ?? []).map((d) => (k += d)));
}

export function buildWallCuts(hf, prepared) {
  const { cols, rows, res, x0, z0, data } = hf;
  const { segs, at, cross, lines, inTunnel, railAt, fronts = [] } = prepared;
  const q = {}, floor = hf.lakeLevel + 0.3; // never moves the shoreline
  const nearest = (x, z, out, wall = -1) => {
    out.seg = null; out.dist = Infinity;
    for (const id of at(x, z)) {
      const s = segs[id];
      if (wall >= 0 && s.w !== wall) continue;
      const ex = x - s.mx, ez = z - s.mz, far = out.dist + s.L / 2;
      if (ex * ex + ez * ez > far * far) continue;
      toSeg(s, x, z, q);
      if (q.d < out.dist - 1e-9) { out.dist = q.d; out.seg = s; out.t = q.t; out.u = q.u; out.side = q.side; }
    }
    return out;
  };
  /** The first wall between two points (true crossing), or null. */
  const between = (px, pz, qx, qz) => {
    const rx = qx - px, rz = qz - pz;
    let best = null, bt = 2;
    const i1 = Math.floor(Math.max(px, qx) / HCELL), j0 = Math.floor(Math.min(pz, qz) / HCELL), j1 = Math.floor(Math.max(pz, qz) / HCELL);
    for (let i = Math.floor(Math.min(px, qx) / HCELL); i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const list = cross.get((i + 4096) * 8192 + j + 4096);
      if (list) for (const id of list) {
        const s = segs[id], den = rx * s.dz - rz * s.dx;
        if (den < 1e-12 && den > -1e-12) continue;
        const ex = s.ax - px, ez = s.az - pz;
        const t = (ex * s.dz - ez * s.dx) / den, u = (ex * rz - ez * rx) / den;
        if (t >= 0 && t <= 1 && u >= -1e-3 && u <= 1 + 1e-3 && t < bt) { bt = t; best = s; }
      }
    }
    return best;
  };

  /** Ground level behind the nearest wall (other than `skip`) that has (x, z) on its high side, or -Infinity. */
  const terrace = (x, z, skip) => {
    let d = REACH_BACK, y = -Infinity;
    for (const id of at(x, z)) {
      const s = segs[id];
      if (s.w === skip) continue;
      toSeg(s, x, z, q);
      if (q.side >= 0 || q.d >= Math.min(d, s.back) || q.t < 0 || q.t > 1) continue;
      const t = q.u, e = q.d;
      const f = between(x, z, s.ax + s.dx * t - s.nx * 0.02, s.az + s.dz * t - s.nz * 0.02);
      if (!f) { d = e; y = lerp(s.t0, s.t1, t); }
    }
    return y;
  };

  // ---- 1. vertices beside a wall take the level of their side
  const raw = data.slice(); // probes read the bake, not what this pass has already moved
  const edge = new Uint8Array(cols * rows); // vertices right beside a wall: their own height says little, they are set last
  const cornerAt = (x, z) => Math.min(rows - 1, Math.max(0, Math.round((z - z0) / res))) * cols + Math.min(cols - 1, Math.max(0, Math.round((x - x0) / res)));
  const rawAt = (x, z) => raw[cornerAt(x, z)];
  /** Near an end of wall `g`, does vertex (i, j) belong to a cell that no wall crosses and that lies on one level in the bake, the
   *  foot's (low) or the top's? Then a pavement or a yard runs on there past the wall's end, and pulling this corner to the other
   *  level would put a bump or a pit of the wall's height into it (w18: walls stand right behind the pavements now). → the lowest of
   *  that cell's other corners, or -Infinity. */
  const runsOn = (i, j, low, foot, top, g, u) => {
    let y = -Infinity;
    if (Math.min(g.e0 + u * g.L, g.e1 + (1 - u) * g.L) > END) return y;
    for (let b = Math.max(0, j - 1); b <= Math.min(rows - 2, j); b++) for (let a = Math.max(0, i - 1); a <= Math.min(cols - 2, i); a++) {
      const k = b * cols + a;
      if (lines.has(k)) continue;
      let least = Infinity, one = true;
      for (const v of [k, k + 1, k + cols, k + cols + 1]) {
        one &&= trough(raw[v], foot, top) === low;
        if (v !== j * cols + i) least = Math.min(least, raw[v]);
      }
      if (one) y = Math.max(y, least);
    }
    return y;
  };
  /** Do the vertices round (i, j) on its side of the walls lie nearer to level y than to its own, h? Then its place on a terrace is a slip of the bake;
   *  else the lower wall only passes close by. (w20: of 127 vertices put up to the top of a wall behind them the laser of 2025 has 27 up there and 100 at
   *  the foot, heaps up to 7 m high. The strips too narrow to have such neighbours have their level from the laser, path_levels.json) */
  const onLevel = (i, j, x, z, h, y) => {
    const l = [];
    for (let b = Math.max(0, j - 1); b <= Math.min(rows - 1, j + 1); b++) for (let a = Math.max(0, i - 1); a <= Math.min(cols - 1, i + 1); a++) {
      if ((a !== i || b !== j) && !between(x, z, x0 + a * res, z0 + b * res)) l.push(raw[b * cols + a]);
    }
    l.sort((p, q) => p - q);
    return l.length > 0 && (l[(l.length - 1) >> 1] + l[l.length >> 1]) / 2 - h > 0.6 * (y - h);
  };
  const kept = keptCorners(hf.meta); // measured beside a wall by the laser: they are right as they are
  const N = {}, seenV = new Uint8Array(cols * rows), late = [];
  const sideOf = new Int16Array(cols * rows); // ± (wall + 1): nearest wall of a vertex, + on its low side
  let changed = 0;
  /** The level of vertex (i, j) beside its nearest wall N, if the bake has it on the wrong one. `last`: it stands right beside the wall (BESIDE, BEFORE);
   *  then only settled vertices clear of every wall are asked for the level. */
  const settleVertex = (k, i, j, x, z, last) => {
    const g = N.seg, h = raw[k];
    if (h < floor || kept.has(k)) return;
    const past = Math.max(-N.t, N.t - 1, 0) * g.L;
    if (past > (g.low ? 0 : PAST_END) && ((N.t < 0 && g.first) || (N.t > 1 && g.last))) return;
    const top = lerp(g.t0, g.t1, N.u);
    let foot = lerp(g.f0, g.f1, N.u);
    if (N.side >= 0) {
      // on a terrace: also behind a lower wall
      const up = Math.min(top, terrace(x, z, g.w));
      if (up > foot && (!trough(h, foot, up) || onLevel(i, j, x, z, h, up))) {
        foot = up;
        if (h < foot - TOOTH) {
          const y = Math.min(foot, railAt(x, z, h) - 0.15);
          if (y > h + 0.05 && trough(h, lerp(g.f0, g.f1, N.u), foot)) { data[k] = y; changed++; }
          return;
        }
      }
      if (h <= foot + TOOTH) return;
      const down = trough(h, foot, top), on = top > foot ? runsOn(i, j, down, foot, top, g, N.u) : -Infinity;
      if (on > -Infinity && !down && g.drop) return;
      // the ground further out: where it is higher too, the ground really rises there (a climbing road, a bank)
      let out = Infinity;
      for (const o of [2, 4]) {
        const px = x + g.nx * o, pz = z + g.nz * o;
        if (between(x, z, px, pz)) break;
        const c = cornerAt(px, pz);
        out = Math.min(out, raw[c]);
      }
      // (a pavement that runs on past the wall's end goes down to its foot only as far as one can ride)
      const y = Math.max(foot, out === Infinity ? foot : out, floor, down ? on - EASY : -Infinity);
      if (y < h - 0.05) { data[k] = y; changed++; }
    } else {
      if (h >= top - TOOTH || top <= foot) return;
      // the bake's trough (or a dip beside a way) fills up to the ground behind it, at most to the wall's top
      const down = dips(h, g, foot, top), beside = last && g.over === -Infinity && N.dist < SMEARED;
      if (N.dist > g.back ? !g.drop : !down && !beside) return;
      if (trough(h, foot, top) && runsOn(i, j, true, foot, top, g, N.u) > -Infinity) return;
      let y = N.dist > g.back || !down ? h : top;
      for (const o of [2, 3, 4, 5]) {
        const px = x - g.nx * o, pz = z - g.nz * o;
        if (between(x, z, px, pz)) break;
        const c = cornerAt(px, pz), v = last && !edge[c] ? data[c] : raw[c];
        if (dips(v, g, foot, top) || (beside && edge[c])) continue;
        y = Math.min(top, v);
        if (beside && !down) { // half way up: the level behind counts, carried on where the ground falls towards the wall
          const w = between(px, pz, px - g.nx * 2, pz - g.nz * 2) ? v : rawAt(px - g.nx * 2, pz - g.nz * 2);
          if (w > v) y = Math.min(top, v - Math.min(1.5, ((w - v) * o) / 2));
          if (y < h + 0.35) y = h;
        }
        break;
      }
      y = Math.min(y, railAt(x, z, h) - 0.15);
      if (y > h + 0.05) { data[k] = y; changed++; }
    }
  };
  for (const s of segs) {
    const xa = Math.min(s.ax, s.ax + s.dx) - REACH, xb = Math.max(s.ax, s.ax + s.dx) + REACH;
    const za = Math.min(s.az, s.az + s.dz) - REACH, zb = Math.max(s.az, s.az + s.dz) + REACH;
    for (let j = Math.max(0, Math.ceil((za - z0) / res)); j <= Math.min(rows - 1, Math.floor((zb - z0) / res)); j++) {
      for (let i = Math.max(0, Math.ceil((xa - x0) / res)); i <= Math.min(cols - 1, Math.floor((xb - x0) / res)); i++) {
        const k = j * cols + i;
        if (seenV[k] === 1) continue;
        seenV[k] = 1;
        const x = x0 + i * res, z = z0 + j * res;
        nearest(x, z, N);
        const g = N.seg;
        if (!g || N.dist > REACH) continue;
        if (inTunnel(x, z, lerp(g.f0, g.f1, N.u))) continue;
        sideOf[k] = N.side >= 0 ? g.w + 1 : -g.w - 1;
        if (N.dist < (N.side >= 0 ? BEFORE : BESIDE)) { edge[k] = 1; late.push(k); } else settleVertex(k, i, j, x, z, false);
      }
    }
  }
  for (const k of late) {
    const i = k % cols, j = (k - i) / cols, x = x0 + i * res, z = z0 + j * res;
    nearest(x, z, N);
    settleVertex(k, i, j, x, z, true);
  }

  // ---- 2. pieces and their corner heights, built when a cell is first asked for
  const index = new Uint16Array(cols * rows), cells = [], far = new Map();
  let more = 0; // floats for the cells with several lines
  const M = {};
  /** Level of one side of wall `s` carried on to vertex (i, j) on its other side: [from the vertices of that side that stand on
   *  its level, from all of them]. Where two walls meet, the point beside this one can lie just behind the other, and what it
   *  sees there is the other level (w15: a 4.8 m high spike before a tunnel's mouth, dents in the Montbenon terrace's edge). */
  const carried = (s, low, i, j) => {
    const key = ((j * cols + i) * 2 + (low ? 1 : 0)) * 8192 + s.w;
    let y = far.get(key);
    if (y !== undefined) return y;
    const x = x0 + i * res, z = z0 + j * res;
    nearest(x, z, N, s.w);
    const g = N.seg ?? s, u = N.seg ? N.u : 0.5;
    const foot = lerp(g.f0, g.f1, u), top = lerp(g.t0, g.t1, u);
    const cx = g.ax + g.dx * u, cz = g.az + g.dz * u; // the wall beside the vertex
    // the first few vertices on that side, going outwards
    const e = low ? 0.05 : -0.05;
    let sum = 0, sw = 0, got = 0, sumOn = 0, swOn = 0;
    const slope = []; // low side, the first corners: metres before the wall and along it, height, weight
    for (let q = 0; q < RING.length; q += 2) {
      const a = i + RING[q], b = j + RING[q + 1];
      if (a < 0 || b < 0 || a >= cols || b >= rows) continue;
      const vx = x0 + a * res, vz = z0 + b * res, ex = vx - cx, ez = vz - cz, d2 = ex * ex + ez * ez, sd = ex * g.nx + ez * g.nz;
      if ((sd >= 0) !== low && (sd > 0.5 || sd < -0.5)) continue;
      const own = sideOf[b * cols + a];
      if (own === s.w + 1 || own === -s.w - 1) { if (own > 0 !== low) continue; } else {
        nearest(vx, vz, M, s.w);
        if (!M.seg || (M.side >= 0) !== low) continue;
      }
      if (between(cx + g.nx * e, cz + g.nz * e, vx, vz)) continue;
      const w = 1 / (0.1 + d2 * d2), h = data[b * cols + a];
      if (low) slope.push([sd, ex * g.nz - ez * g.nx, h, 1 / (0.5 + d2)]);
      if (got === 4) { if (slope.length === SLOPE) break; continue; }
      sum += h * w; sw += w;
      if (top - foot < OTHER || (low ? h < lerp(foot, top, 0.35) : h > lerp(foot, top, 0.65))) { sumOn += h * w; swOn += w; }
      if (++got === 4 && !low) break;
    }
    // (the ground behind never stands over the coping, but over a tunnel's headwall it may be the top of a cliff)
    // (w20) The mean of the corners before a wall forgets that the ground may climb towards it: at the foot of a bank it sank by up to 2 m, right at the wall. So it
    // goes on at the slope those corners have, never higher than the foot. Against the laser of 2025, 0.5 m before every wall: of the places that move by more
    // than 0.25 m 9 in 10 come closer. (To hold the ground at the foot everywhere mends more, but a foot that is wrong then covers a pavement.)
    const climb = (h) => {
      // (not round a wall's end, where the ground beyond it counts as well, nor at the lake: its bed would climb out of the water before a quay)
      if (h >= foot || g.mouth || h < floor + WET || Math.min(g.e0 + u * g.L, g.e1 + (1 - u) * g.L) < END) return h;
      let W = 0, d = 0, l = 0, m = 0, dd = 0, dl = 0, ll = 0, dh = 0, lh = 0;
      const on = slope.filter((p) => Math.abs(p[2] - h) < 2.5);
      for (const [a, b, v, w] of on) { W += w; d += w * a; l += w * b; m += w * v; }
      if (!(W > 0)) return h;
      d /= W; l /= W; m /= W;
      for (const [a, b, v, w] of on) { dd += w * (a - d) ** 2; dl += w * (a - d) * (b - l); ll += w * (b - l) ** 2; dh += w * (a - d) * (v - m); lh += w * (b - l) * (v - m); }
      dd += 0.05 * W; ll += 0.05 * W; // the plane through them: what rises along the wall, like stairs beside it, is no climb towards it
      const det = dd * ll - dl * dl, k = Math.max(-STEEP, Math.min(0, (dh * ll - lh * dl) / det)), c = (lh - k * dl) / ll, D = Math.hypot(x - cx, z - cz);
      return Math.max(h, Math.min(m - k * (d + D) - c * l, foot + Math.min(MEET, foot - h) * Math.min(1, D)));
    };
    y = [[sumOn, swOn], [sum, sw]].map(([v, w]) => { const h = w > 0 ? v / w : low ? foot : top; return low ? climb(h) : Math.max(g.mouth && h > top + CLIFF ? h : Math.min(h, top), foot); });
    far.set(key, y);
    return y;
  };
  const DI = [0, 1, 0, 1], DJ = [0, 0, 1, 1];
  /** The corners carried over a wall (pairs) → one level each. The first only where the usual one would be a spike or a dent in
   *  this piece: neighbouring cells should choose alike, or the ground gets a crack between them. */
  const settle = (h, from, mine) => {
    let sum = 0, n = 0;
    for (let c = 0; c < 4; c++) if (mine[c]) { sum += h[from + c]; n++; }
    for (let c = 0; c < 4; c++) {
      const v = h[from + c];
      if (Array.isArray(v)) h[from + c] = n && Math.abs(v[1] - sum / n) > OTHER && Math.abs(v[0] - sum / n) < Math.abs(v[1] - sum / n) - 1 ? v[0] : v[1];
    }
  };
  for (const [k, all] of lines) {
    const ls = all.length === 1 ? all : all.sort((p, r) => r.len - p.len).slice(0, MAX_LINES);
    if (!ls.some((l) => l.thru)) continue;
    if (data[k] < floor && data[k + 1] < floor && data[k + cols] < floor && data[k + cols + 1] < floor) continue;
    if (cells.length > 65000) break;
    index[k] = cells.push({ k, ls: ls.filter((l) => l.thru), at: more }) + 1;
    const n = cells[cells.length - 1].ls.length;
    if (n > 1) more += 3 * n + 5 * (1 << n);
  }
  for (const f of fronts) if (index[f.k] === 0 && cells.length < 65000) index[f.k] = cells.push({ k: f.k, front: f }) + 1; // (w19: no wall runs through these)
  const base = cells.length * SLOT, buf = new Float32Array(base + more);
  cells.forEach((c, q) => { buf[q * SLOT + 12] = data[c.k + 1]; });
  for (const { k } of cells) for (const d of [-cols - 1, -cols, -cols + 1, -1, 1, cols - 1, cols, cols + 1]) if (index[k + d] === 0) index[k + d] = 1;

  /** Does the wall on this line (of a cell with no other) end inside the cell? */
  const endsHere = (l) => {
    const u = [];
    for (const [p, q, a] of [[l.a, l.b, 0], [l.a, l.b, 1]]) { // where the line leaves the unit square
      if (Math.abs(q) > 1e-9) { const fz = -(p * a + l.c) / q; if (fz >= 0 && fz <= 1) u.push(p * fz - q * a); }
      if (Math.abs(p) > 1e-9) { const fx = -(q * a + l.c) / p; if (fx >= 0 && fx <= 1) u.push(p * a - q * fx); }
    }
    return Math.min(...l.cover.map((c) => c[0])) > Math.min(...u) + 0.02 || Math.max(...l.cover.map((c) => c[3])) < Math.max(...u) - 0.02;
  };

  /** [x, z] of the middle of a piece of cell (i, j), or null if it has no such piece. */
  const middle = (L, n, mask, i, j) => {
    const poly = pieceOf(L, n, mask);
    if (!poly) return null;
    let mx = 0, mz = 0;
    for (const p of poly) { mx += p[0]; mz += p[1]; }
    return [x0 + (i + mx / poly.length) * res, z0 + (j + mz / poly.length) * res];
  };
  /** (w20) The wall whose end stands between a piece and one of its own corners, or null: it reaches so little into the cell that it does not cut it (MIN_INSIDE), but
   *  the corner lies on its other side. Where a side wall meets a tunnel's front beside a corner, a wedge as high as the hill stood in the opening. */
  const parted = ([mx, mz], vi, vj, wall) => {
    const w = between(mx, mz, x0 + vi * res, z0 + vj * res);
    return w && w.w !== wall ? w : null;
  };

  /** Cut cell number num: { k, n, L, H, h, R }. */
  const build = (num) => {
    const made = cells[num];
    if (made.n) return made;
    if (made.front) {
      const cell = frontCell(made.front, data, cols);
      pack(buf, num * SLOT, 0, cell, cell.H[0] < 0 ? [0, 0] : cell.H);
      return (cells[num] = cell);
    }
    const { k, ls } = made, i = k % cols, j = (k - i) / cols, n = ls.length, L = [];
    for (const l of ls) L.push(l.a, l.b, l.c);
    const cell = { k, n, L, H: new Int8Array(1 << n).fill(-1), h: [], R: null, ls };
    for (let mask = 0; mask < 1 << n; mask++) {
      if (n === 1) { // one wall: the corners across it take this side's level
        const low = mask === 1, on = ls[0];
        // (w17) where a small bridge's abutment ends, the bank beside the bridge keeps its slope and the street's side stands over it:
        // with the low side carried on up to the line, dark holes gaped in the lawn on both sides of the bridge
        const bank = low && on.s.low && endsHere(on);
        const from = (cell.H[mask] = cell.h.length), own = [], M1 = middle(L, n, mask, i, j);
        for (let c = 0; c < 4; c++) {
          const vi = i + DI[c], vj = j + DJ[c], v = on.a * DI[c] + on.b * DJ[c] + on.c;
          let mine = v > 0 === low;
          if (v < 0.01 && v > -0.01) { nearest(x0 + vi * res, z0 + vj * res, N, on.s.w); mine = N.side >= 0 === low; }
          const end = mine && !bank && M1 && parted(M1, vi, vj, on.s.w);
          own.push(mine && !end);
          cell.h.push(end ? carried(end, toSeg(end, M1[0], M1[1], q).side >= 0, vi, vj) : mine || bank ? data[vj * cols + vi] : carried(on.s, low, vi, vj));
        }
        settle(cell.h, from, own);
        continue;
      }
      const poly = pieceOf(L, n, mask);
      if (!poly) continue;
      let mx = 0, mz = 0;
      for (const p of poly) { mx += p[0]; mz += p[1]; }
      mx = x0 + (i + mx / poly.length) * res; mz = z0 + (j + mz / poly.length) * res;
      const C = {}, V = {};
      nearest(mx, mz, C);
      const from = (cell.H[mask] = cell.h.length), mine = [];
      for (let c = 0; c < 4; c++) {
        const vi = i + DI[c], vj = j + DJ[c], own = data[vj * cols + vi];
        const onLine = ls.some((l) => Math.abs(l.a * DI[c] + l.b * DJ[c] + l.c) < 0.01); // its side is the wall's word
        mine.push(maskOf(L, n, DI[c], DJ[c]) === mask && !onLine);
        if (mine[c] || !C.seg) { cell.h.push(own); continue; }
        const vx = x0 + vi * res, vz = z0 + vj * res, w = between(mx, mz, vx, vz), low = w && toSeg(w, mx, mz, q).side >= 0;
        // (w20: the word of the wall on the way to it. That of the one nearest to the piece let a corner of the bank into a tunnel's opening, where a side wall passes 5 cm beside it)
        if (w && onLine) nearest(vx, vz, V, w.w);
        if (w && !(onLine && (V.side >= 0) === low)) { cell.h.push(carried(w, low, vi, vj)); continue; }
        nearest(vx, vz, V, C.seg.w);
        if (V.seg && (V.side >= 0) !== (C.side >= 0)) cell.h.push(carried(C.seg, C.side >= 0, vi, vj));
        else cell.h.push(own);
      }
      settle(cell.h, from, mine);
    }
    // a point on a sliver too thin to be a piece takes a neighbouring piece's height
    const some = Array.from(cell.H, (o, m) => { for (let l = 0; o < 0 && l < n; l++) o = cell.H[m ^ (1 << l)]; return Math.max(o, 0); });
    pack(buf, num * SLOT, base + made.at, cell, some);
    return (cells[num] = cell);
  };
  return { index, count: cells.length, cell: build, buf, changed };
}

/**
 * The step along a cut where no wall hides it (past a wall's end, under its base, over its top): vertical faces, flat list of
 * [x0, z0, low0, high0, x1, z1, low1, high1, nx, nz (towards the low side)] in cell units.
 */
export function risers(cell) {
  if (cell.R) return cell.R;
  const { ls } = cell;
  const hides = (c, u, a0, b0, a1, b1) => {
    if (u < c[0] - 0.01 || u > c[3] + 0.01) return false;
    const t = (u - c[0]) / Math.max(c[3] - c[0], 1e-6);
    return Math.min(a0 + a1, b0 + b1) / 2 > lerp(c[1], c[4], t) + 0.05 && Math.max(a0 + a1, b0 + b1) / 2 < lerp(c[2], c[5], t) - 0.02;
  };
  const out = [];
  ls.forEach((l, q) => {
    for (let mask = 0; mask < cell.H.length; mask++) {
      const o0 = cell.H[mask], o1 = cell.H[mask | (1 << q)];
      if (mask & (1 << q) || o0 < 0 || o1 < 0) continue;
      const on = (pieceOf(cell.L, cell.n, mask) ?? []).filter((p) => Math.abs(l.a * p[0] + l.b * p[1] + l.c) < 1e-6);
      if (on.length < 2) continue;
      // along the line: the shared edge, split at the diagonal and at the ends of the wall
      const U = on.map((p) => l.a * p[1] - l.b * p[0]), ua = Math.min(...U), ub = Math.max(...U);
      const at = (u) => [-l.b * u - l.a * l.c, l.a * u - l.b * l.c];
      const cuts = [ua, ub];
      const den = l.a - l.b;
      if (Math.abs(den) > 1e-9) cuts.push((1 + (l.a + l.b) * l.c) / den);
      for (const c of l.cover) cuts.push(c[0], c[3]);
      const us = cuts.filter((u) => u >= ua && u <= ub).sort((p, r) => p - r);
      for (let k = 0; k + 1 < us.length; k++) {
        const u0 = us[k], u1 = us[k + 1], um = (u0 + u1) / 2;
        if (u1 - u0 < 0.005) continue;
        const p = at(u0), r = at(u1), e = 1e-9;
        const a0 = planeHeight(cell.h, o0, p[0], p[1] - e), a1 = planeHeight(cell.h, o0, r[0], r[1] - e);
        const b0 = planeHeight(cell.h, o1, p[0], p[1] - e), b1 = planeHeight(cell.h, o1, r[0], r[1] - e);
        if (Math.max(Math.abs(a0 - b0), Math.abs(a1 - b1)) < 0.001) continue; // (w17; it was 2 cm)
        // hidden: a wall stands here from below the low ground to above the high ground
        if (l.cover.some((c) => hides(c, um, a0, b0, a1, b1))) continue;
        // a wall with a room or a tunnel behind it (its base: ROOM): of the step only what stands over its top
        const room = l.cover.find((c) => c[1] === ROOM && um > c[0] - 0.01 && um < c[3] + 0.01), top = room ? Math.min(room[2], room[5]) - 0.05 : -Infinity;
        const face = (p, a0, b0, r, a1, b1) => {
          const s = a0 + a1 < b0 + b1 ? -1 : 1, low = (a, b) => Math.min(Math.max(a, b), Math.max(top, Math.min(a, b))); // (a, b) points to the piece with the bit set
          out.push(p[0], p[1], low(a0, b0), Math.max(a0, b0), r[0], r[1], low(a1, b1), Math.max(a1, b1), l.a * s, l.b * s);
        };
        const f = (a0 - b0) / (a0 - b0 - a1 + b1); // where the two profiles cross: each part is seen from its own low side
        if (f > 0.01 && f < 0.99) {
          const m = [lerp(p[0], r[0], f), lerp(p[1], r[1], f)], y = lerp(a0, a1, f);
          face(p, a0, b0, m, y, y); face(m, y, y, r, a1, b1);
        } else face(p, a0, b0, r, a1, b1);
      }
    }
  });
  return (cell.R = out);
}

/** Bit mask of a point (cell units) against a cell's cut lines. */
export function maskOf(L, n, fx, fz) {
  let m = 0;
  for (let l = 0; l < n; l++) if (L[3 * l] * fx + L[3 * l + 1] * fz + L[3 * l + 2] > 0) m |= 1 << l;
  return m;
}

/** Clip a convex polygon [[x, z], ...] to a·x + b·z + c >= 0 (sign = 1) or <= 0 (sign = -1). */
export function clip(poly, a, b, c, sign) {
  const out = [];
  for (let k = 0; k < poly.length; k++) {
    const p = poly[k], r = poly[(k + 1) % poly.length];
    const dp = (a * p[0] + b * p[1] + c) * sign, dr = (a * r[0] + b * r[1] + c) * sign;
    if (dp >= 0) out.push(p);
    if ((dp > 0 && dr < 0) || (dp < 0 && dr > 0)) { const t = dp / (dp - dr); out.push([p[0] + (r[0] - p[0]) * t, p[1] + (r[1] - p[1]) * t]); }
  }
  return out;
}

function area(poly) {
  let a = 0;
  for (let k = 0; k < poly.length; k++) { const p = poly[k], r = poly[(k + 1) % poly.length]; a += p[0] * r[1] - r[0] * p[1]; }
  return Math.abs(a) / 2;
}

const SQUARE = [[0, 0], [0, 1], [1, 1], [1, 0]]; // up-facing order (+y) in (x, z)
const MIN_AREA = 1e-6;

/** Polygon of the piece `mask` of a cut cell (cell units), or null when there is none. */
export function pieceOf(L, n, mask, from = SQUARE) {
  let poly = from;
  for (let l = 0; l < n && poly.length > 2; l++) poly = clip(poly, L[3 * l], L[3 * l + 1], L[3 * l + 2], mask & (1 << l) ? 1 : -1);
  return poly.length > 2 && area(poly) > MIN_AREA ? poly : null;
}

const HALF = [[[0, 0], [0, 1], [1, 0]], [[1, 0], [0, 1], [1, 1]]]; // triangles (A, C, B), (B, C, D)

/** Calls fn(poly, h, o, half) for every flat polygon of a cut cell; its corner heights are h[o … o + 3]. */
export function eachFace(cell, fn) {
  for (let mask = 0; mask < cell.H.length; mask++) {
    const o = cell.H[mask];
    if (o < 0) continue;
    for (let t = 0; t < 2; t++) { const p = pieceOf(cell.L, cell.n, mask, HALF[t]); if (p) fn(p, cell.h, o, t); }
  }
}

/** Height at (fx, fz) on the two triangles with corner heights h[o …] = A, B, C, D. */
export function planeHeight(h, o, fx, fz) {
  const B = h[o + 1], C = h[o + 2];
  if (fx + fz <= 1) return h[o] + (B - h[o]) * fx + (C - h[o]) * fz;
  return h[o + 3] + (C - h[o + 3]) * (1 - fx) + (B - h[o + 3]) * (1 - fz);
}

/**
 * Pack a cell for getHeight at o (0 there = not built yet). One line (almost all cells): 1, a, b, c, then the
 * heights A, B, C, D of the side with a·fx + b·fz + c <= 0 and of the other one; at 12 the grid's own height at
 * the NE corner. More lines: n, p, with [L…, per mask the place of its heights, heights] at p.
 */
function pack(buf, o, p, c, some) {
  if (c.n === 1) {
    buf.set(c.L, o + 1);
    for (let m = 0; m < 2; m++) for (let e = 0; e < 4; e++) buf[o + 4 + 4 * m + e] = c.h[some[m] + e];
  } else {
    const h0 = p + 3 * c.n + some.length;
    buf[o + 1] = p;
    buf.set([...c.L, ...some.map((m) => h0 + m), ...c.h], p);
  }
  buf[o] = c.n;
}

/** The grid's own height at the NE corner of cut cell `c`. */
export const cornerHeight = (cuts, c) => cuts.buf[c * SLOT + 12];

/** Height in cut cell number `c` at (fx, fz). */
export function cutHeight(cuts, c, fx, fz) {
  const { buf } = cuts, o = c * SLOT;
  if (buf[o] === 0) cuts.cell(c);
  const n = buf[o];
  if (n === 1) return planeHeight(buf, buf[o + 1] * fx + buf[o + 2] * fz + buf[o + 3] > 0 ? o + 8 : o + 4, fx, fz);
  const p = buf[o + 1];
  let m = 0;
  for (let l = 0; l < n; l++) if (buf[p + 3 * l] * fx + buf[p + 3 * l + 1] * fz + buf[p + 3 * l + 2] > 0) m |= 1 << l;
  return planeHeight(buf, buf[p + 3 * n + m], fx, fz);
}

/**
 * Cut cell number `c` in fours of numbers, for a shader (w20: the grass's ground.js): per line a, b, c and 1 if a wall stands on it (0: a cut inside a
 * house), then A, B, C, D of every piece in the order of the bit masks, as cutHeight() reads them. Written to `out` from `o` on; → number of lines, 0: no room.
 */
export function cutRecord(cuts, c, out, o) {
  const { n, L, ls } = cuts.cell(c), { buf } = cuts, at = c * SLOT;
  if (o + 4 * (n + (1 << n)) > out.length) return 0;
  for (let l = 0; l < n; l++, o += 4) { out[o] = L[3 * l]; out[o + 1] = L[3 * l + 1]; out[o + 2] = L[3 * l + 2]; out[o + 3] = ls[l].s ? 1 : 0; }
  for (let m = 0; m < 1 << n; m++) {
    const h = n === 1 ? at + 4 + 4 * m : buf[buf[at + 1] + 3 * n + m];
    for (let e = 0; e < 4; e++) out[o++] = buf[h + e];
  }
  return n;
}

/** Where the lines of a cell cross the grid edge from corner p to corner r (cell units) → ts in (0, 1). */
export function edgeCuts(cell, p, r, out) {
  for (let l = 0; l < cell.n; l++) {
    const a = cell.L[3 * l], b = cell.L[3 * l + 1], c = cell.L[3 * l + 2];
    const d0 = a * p[0] + b * p[1] + c, d1 = a * r[0] + b * r[1] + c;
    if ((d0 > 0) !== (d1 > 0)) out.push(d0 / (d0 - d1));
  }
  return out;
}
