// CollisionWorld — the single source of truth for "where can the bike be".
// Pure JS (no three.js / DOM) so the Node robot tester uses exactly the same rules.
//
// Ground:     terrain heightfield + elevated decks (bridges, piers, platforms).
// Obstacles:  vertical walls (segments, e.g. building footprints, railings, retaining walls)
//             and circles (tree trunks, dock posts, lamp posts), each with a vertical
//             extent [yMin, yMax] in metres a.s.l. so things under bridges don't block riders on top.
// Traffic:    `moving`, the bodies of the cars and buses near the rider, renewed every picture (world/traffic). Only who asks for
//             them meets them (collideMoving, raycastMoving): the bike and its camera.
// Water:      terrain at or below the lake level is water (unless a deck is above it).
//
// Layers register their obstacles in their `colliders.js` (see ARCHITECTURE.md). Keep this API
// stable — the bike agent may optimise internals but must not change signatures.

import { lift } from './domes.js';

export const STEP_UP = 0.6;          // max ledge (m) the bike rolls up onto without being blocked
export const BODY_CLEARANCE = 0.15;  // obstacles whose top is below feet+this are ignored (kerbs)
export const BODY_HEIGHT = 1.8;      // rider height used for vertical overlap tests
// Tunnel floors (addTunnel) run under the hill the heightfield still models. A floor holds anything whose
// feet are within TUNNEL_REACH above it (the terrain over it is then ignored); higher up, e.g. a rider on
// the street over the tunnel, the terrain wins as usual. Every road tunnel has ≥ 3.9 m of headroom.
export const TUNNEL_REACH = 2.6;

// What a hop may get over or land on (bike-physics.js): low walls, railings and thin posts are cleared when they are lower than the feet, benches and
// planters can be stood on. `hard`: everything else (roofs, fountains, boats, loose props) stops the rider as if he were on the ground.
const STAND = new Set(['park', 'metro:stop:bench', 'metro:stop:seat']);
const CLEARED = new Set(['wall', 'railing', 'fence']);
const THIN = 0.35;                   // m: a round thing wider than this is a basin or a tub, not a post

const CELL_BITS = 13;
const CELL_OFF = 4096;
const key = (ix, iz) => ((ix + CELL_OFF) << CELL_BITS) | (iz + CELL_OFF);

/** Per point of a strip's axis: the corner on its right-hand side, `half` m out; how far (m) a straight piece must run on past
 *  the point to fill the outer side of the bend there (0 at both ends); the directions u, v of the pieces before and after it. */
function mitre(points, half) {
  const dir = (a, b) => { const l = Math.hypot(b.x - a.x, b.z - a.z) || 1; return [(b.x - a.x) / l, (b.z - a.z) / l]; };
  if (points.length < 2) return [];
  return points.map((p, k) => {
    const u = k > 0 ? dir(points[k - 1], p) : dir(p, points[1]), v = k < points.length - 1 ? dir(p, points[k + 1]) : u;
    const turn = Math.min(Math.abs(Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1])), 2);
    const nx = -(u[1] + v[1]), nz = u[0] + v[0], l = Math.hypot(nx, nz) || 1, r = half / Math.cos(turn / 2);
    return { x: (nx / l) * r, z: (nz / l) * r, over: half * Math.tan(turn / 2), u, v };
  });
}

/** The ends of the i-th piece of a strip (points `at` of mitre(), l m long). p0, p1: how far (share of l) it goes on past each end,
 *  so that joints and deck ends are seamless: 2 %, between two pieces 0.1 m at most (2 % of a 170 m slope is a step). e0, e1:
 *  the same on the outer side of the bend there; u0 / v1: direction of the piece before / after it. */
function joints(at, i, l) {
  const a = at[i], b = at[i + 1], inner = Math.min(0.02, 0.1 / l);
  return { p0: i > 0 ? inner : 0.02, p1: i + 2 < at.length ? inner : 0.02, e0: a.over / l, e1: b.over / l, u0x: a.u[0], u0z: a.u[1], v1x: b.v[0], v1z: b.v[1] };
}

/** Is (x, z), at t (0..1) along strip piece d, over it lengthwise? On the outer side of a bend as far as where the next piece
 *  begins, never over that piece (on stairs it lies lower or higher). */
function overPiece(d, t, x, z) {
  if (t >= -d.p0 && t <= 1 + d.p1) return true;
  if (t < 0) return t >= -d.e0 && (x - d.x0) * d.u0x + (z - d.z0) * d.u0z >= 0;
  return t <= 1 + d.e1 && (x - d.x1) * d.v1x + (z - d.z1) * d.v1z <= 0;
}

/** A tunnel's side wall from a to b in pieces [from, to (0..1), top]: where the hill over it is lower than its top (a street right over
 *  the crown), it ends 0.2 m under the ground, or riders up there run into it (w19). Lower than HEADROOM over the floor the ground is
 *  the road's own cutting at the mouth: the wall keeps its height. */
const HEADROOM = 2.2;
function buried(hf, ax, az, bx, bz, floor, top) {
  if (!hf?.getHeight) return [[0, 1, top]];
  const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 2)), out = [];
  for (let k = 0; k < n; k++) {
    let y = top;
    for (const t of [k / n, (k + 0.5) / n, (k + 1) / n]) {
      const g = hf.getHeight(ax + (bx - ax) * t, az + (bz - az) * t);
      if (g > floor(t) + HEADROOM) y = Math.min(y, g - 0.2);
    }
    const last = out[out.length - 1];
    if (last && last[2] === y) last[1] = (k + 1) / n;
    else out.push([k / n, (k + 1) / n, y]);
  }
  return out;
}

export class CollisionWorld {
  /** @param {import('../core/heightfield.js').Heightfield} heightfield */
  constructor(heightfield, { cellSize = 16 } = {}) {
    this.hf = heightfield;
    this.lakeLevel = heightfield?.lakeLevel ?? 372.13;
    this.cell = cellSize;
    this.grid = new Map();
    this.walls = [];
    this.circles = [];
    this.decks = [];
    this.polys = [];
    this.tunnels = [];
    this.moving = [];       // { x, z: middle, dx, dz: unit vector along it, hl, hw: half length and width, yMin, yMax, vx, vz: m/s, kind, id }
    this.subways = false;   // are there tunnels in which only their own walls count (`own`, w19)?
    this._gone = new Set(); // ids taken out by removeById
    this._gc = {};
    this._q = 0;
  }

  // ------------------------------------------------------------------ building the world
  _cellsFor(minX, minZ, maxX, maxZ, fn) {
    const c = this.cell;
    const ix0 = Math.floor(minX / c), ix1 = Math.floor(maxX / c);
    const iz0 = Math.floor(minZ / c), iz1 = Math.floor(maxZ / c);
    for (let ix = ix0; ix <= ix1; ix++) for (let iz = iz0; iz <= iz1; iz++) fn(key(ix, iz));
  }

  _bucket(k) {
    let b = this.grid.get(k);
    if (!b) { b = { walls: [], circles: [], decks: [], polys: [] }; this.grid.set(k, b); }
    return b;
  }

  /**
   * Take every wall and polygon with this id out of the world, now and when it is added later (w14: a layer that
   * replaces a generic building by an open hall; layers register in any order).
   */
  removeById(id) {
    this._gone.add(id);
    for (const b of this.grid.values()) {
      b.walls = b.walls.filter((i) => this.walls[i].id !== id);
      b.polys = b.polys.filter((i) => this.polys[i].id !== id);
    }
  }

  /** Vertical wall segment. opts: { yMin=-Inf, yMax=+Inf, kind='wall', id } */
  addWall(x0, z0, x1, z1, opts = {}) {
    const w = { x0, z0, x1, z1, yMin: opts.yMin ?? -Infinity, yMax: opts.yMax ?? Infinity, kind: opts.kind ?? 'wall', id: opts.id ?? null, own: !!opts.own, hard: opts.hard ?? !CLEARED.has(opts.kind ?? 'wall'), _q: 0 };
    const idx = this.walls.push(w) - 1;
    if (w.id !== null && this._gone.has(w.id)) return idx;
    this._cellsFor(Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1), (k) => this._bucket(k).walls.push(idx));
    return idx;
  }

  /**
   * Closed polygon obstacle (e.g. building footprint). ring: [[x,z], ...] or flat [x0,z0,x1,z1,...].
   * Adds one wall per edge and remembers the polygon for insideSolid().
   * opts: { yMin, yMax, kind='building', id, walls=true }
   */
  addPolygon(ring, opts = {}) {
    const flat = Array.isArray(ring[0]) ? ring.flat() : Array.from(ring);
    let n = flat.length / 2;
    if (n >= 2 && flat[0] === flat[2 * n - 2] && flat[1] === flat[2 * n - 1]) n--; // drop closing dup
    if (n < 3) return -1;
    const kind = opts.kind ?? 'building';
    let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
    for (let i = 0; i < n; i++) {
      const x = flat[2 * i], z = flat[2 * i + 1];
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
    }
    const poly = { ring: Float64Array.from(flat.slice(0, 2 * n)), minX, minZ, maxX, maxZ, yMin: opts.yMin ?? -Infinity, yMax: opts.yMax ?? Infinity, kind, id: opts.id ?? null, stand: kind === 'prop' && STAND.has(opts.id), _q: 0 };
    const idx = this.polys.push(poly) - 1;
    if (poly.id !== null && this._gone.has(poly.id)) return idx;
    this._cellsFor(minX, minZ, maxX, maxZ, (k) => this._bucket(k).polys.push(idx));
    if (opts.walls !== false) {
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        this.addWall(flat[2 * i], flat[2 * i + 1], flat[2 * j], flat[2 * j + 1], { yMin: poly.yMin, yMax: poly.yMax, kind, id: poly.id, hard: !poly.stand });
      }
    }
    return idx;
  }

  /** A low dome in the road (domes.js): the ground is higher there, nobody is stopped. */
  addDome(q) {
    this._cellsFor(q.x - q.r, q.z - q.r, q.x + q.r, q.z + q.r, (k) => (this._bucket(k).domes ??= []).push(q));
  }

  /** Round obstacle (trunk, post). opts: { yMin, yMax, kind='prop', id } */
  addCircle(x, z, r, opts = {}) {
    const c = { x, z, r, yMin: opts.yMin ?? -Infinity, yMax: opts.yMax ?? Infinity, kind: opts.kind ?? 'prop', id: opts.id ?? null, hard: r > THIN, _q: 0 };
    const idx = this.circles.push(c) - 1;
    this._cellsFor(x - r, z - r, x + r, z + r, (k) => this._bucket(k).circles.push(idx));
    return idx;
  }

  /**
   * Elevated walkable surface along a centreline (bridge deck, pier, raised platform).
   * points: [{x, z, y}, ...] (y = deck top, m a.s.l.), width: total width (m).
   * opts: { kind='deck', id, railings=false, railingHeight=1.1 }
   * Railings become short wall pieces along both edges, active only near deck height.
   */
  addDeck(points, width, opts = {}) {
    const half = width / 2;
    const kind = opts.kind ?? 'deck';
    const id = opts.id ?? null;
    const first = this.decks.length, at = mitre(points, half);
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i], b = points[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const d = { x0: a.x, z0: a.z, y0: a.y, x1: b.x, z1: b.z, y1: b.y, half, kind, id, _q: 0, tun: false, top0: 0, top1: 0, ...joints(at, i, l) };
      const idx = this.decks.push(d) - 1;
      this._cellsFor(Math.min(a.x, b.x) - half, Math.min(a.z, b.z) - half, Math.max(a.x, b.x) + half, Math.max(a.z, b.z) + half,
        (k) => this._bucket(k).decks.push(idx));
      if (opts.railings) {
        const len = Math.hypot(b.x - a.x, b.z - a.z);
        if (len < 1e-6) continue;
        const nx = -(b.z - a.z) / len, nz = (b.x - a.x) / len;
        const pieces = Math.max(1, Math.ceil(len / 4));
        const rh = opts.railingHeight ?? 1.1;
        for (let p = 0; p < pieces; p++) {
          const t0 = p / pieces, t1 = (p + 1) / pieces;
          const xa = a.x + (b.x - a.x) * t0, za = a.z + (b.z - a.z) * t0, ya = a.y + (b.y - a.y) * t0;
          const xb = a.x + (b.x - a.x) * t1, zb = a.z + (b.z - a.z) * t1, yb = a.y + (b.y - a.y) * t1;
          for (const s of [1, -1]) {
            this.addWall(xa + nx * half * s, za + nz * half * s, xb + nx * half * s, zb + nz * half * s,
              { yMin: Math.min(ya, yb) - 0.3, yMax: Math.max(ya, yb) + rh, kind: 'railing', id });
          }
        }
      }
    }
    return { first, count: this.decks.length - first };
  }

  /**
   * Floor of a road tunnel under the terrain (w13): points [{x, z, y: floor, top: ceiling}, ...] along the
   * axis, width = wall to wall. A rider near the floor rides it (groundAt ignores the hill above); one on
   * the hill rides the hill. Side walls from below the floor to the ceiling keep riders and cameras in.
   * opts: { id, walls = true, wallCut = 0, parts } (wallCut: m the side walls stop short of each end of `points`, or [m at the first, m at the last]; parts(ax, az,
   * bx, bz) → [[from, to], …]: what stands of a side wall, where another tunnel branches off).
   * own (w19): inside it only walls added with `own` stand in the way, not the houses over it, whose walls reach down through it.
   * reach: feet up to this far over the floor stand on it (default TUNNEL_REACH; a low one under a street: its clear height).
   */
  addTunnel(points, width, opts = {}) {
    const half = width / 2, id = opts.id ?? null;
    const first = this.decks.length, at = mitre(points, half);
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i], b = points[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const d = { x0: a.x, z0: a.z, y0: a.y, x1: b.x, z1: b.z, y1: b.y, half, kind: 'tunnel', id, _q: 0, tun: true, own: !!opts.own, reach: Math.min(TUNNEL_REACH, opts.reach ?? TUNNEL_REACH), top0: a.top, top1: b.top, ...joints(at, i, l) };
      const idx = this.decks.push(d) - 1;
      this._cellsFor(Math.min(a.x, b.x) - half, Math.min(a.z, b.z) - half, Math.max(a.x, b.x) + half, Math.max(a.z, b.z) + half,
        (k) => this._bucket(k).decks.push(idx));
    }
    if (opts.walls !== false) {
      const [cut0, cut1] = Array.isArray(opts.wallCut) ? opts.wallCut : [opts.wallCut ?? 0, opts.wallCut ?? 0];
      let s0 = 0;
      const total = points.reduce((t, p, i) => (i ? t + Math.hypot(p.x - points[i - 1].x, p.z - points[i - 1].z) : 0), 0);
      for (let i = 0; i < points.length - 1; i++) {
        const a = points[i], b = points[i + 1];
        const len = Math.hypot(b.x - a.x, b.z - a.z);
        const ta = Math.max(0, (cut0 - s0) / (len || 1)), tb = Math.min(1, (total - cut1 - s0) / (len || 1));
        s0 += len;
        if (len < 1e-6 || tb <= ta) continue;
        for (const s of [1, -1]) { // from corner to corner: closed on the outer side of a bend, no fin on the inner one
          const ax = a.x + at[i].x * s, az = a.z + at[i].z * s, ex = b.x + at[i + 1].x * s - ax, ez = b.z + at[i + 1].z * s - az;
          const wx = ax + ex * ta, wz = az + ez * ta, dx = ex * (tb - ta), dz = ez * (tb - ta);
          for (const [p, q] of opts.parts?.(wx, wz, wx + dx, wz + dz) ?? [[0, 1]]) {
            const yMin = Math.min(a.y, b.y) - 0.5, top = Math.max(a.top, b.top), floor = (t) => a.y + (b.y - a.y) * (ta + (tb - ta) * (p + (q - p) * t));
            for (const [f, g, yMax] of buried(this.hf, wx + dx * p, wz + dz * p, wx + dx * q, wz + dz * q, floor, top)) {
              this.addWall(wx + dx * (p + (q - p) * f), wz + dz * (p + (q - p) * f), wx + dx * (p + (q - p) * g), wz + dz * (p + (q - p) * g),
                { yMin, yMax, kind: 'wall', id: id ?? 'tunnel' });
            }
          }
        }
      }
    }
    this.tunnels.push({ id, half, points });
    if (opts.own) this.subways = true;
    return { first, count: this.decks.length - first };
  }

  /** Walls around a rectangle (map edge). rect: {xMin, xMax, zMin, zMax} */
  addBounds(rect, opts = {}) {
    const { xMin, xMax, zMin, zMax } = rect;
    const o = { kind: 'bounds', ...opts };
    this.addWall(xMin, zMin, xMax, zMin, o);
    this.addWall(xMax, zMin, xMax, zMax, o);
    this.addWall(xMax, zMax, xMin, zMax, o);
    this.addWall(xMin, zMax, xMin, zMin, o);
  }

  // ------------------------------------------------------------------ queries
  /**
   * Surface under (x, z) for something whose feet are at yRef:
   * the highest of {terrain, decks} that is <= yRef + STEP_UP (terrain if none qualifies).
   * Pass yRef = Infinity to get the topmost surface (spawning).
   * Tunnel floors (addTunnel) replace the terrain for feet within TUNNEL_REACH of them.
   * Returns { y, kind: 'terrain'|'deck'|'water', id, onDeck, deckKind, ceil } (ceil: tunnel ceiling or Infinity).
   */
  groundAt(x, z, yRef = Infinity, out = {}) {
    let ht = this.hf ? this.hf.getHeight(x, z) : 0;
    let bestY = -Infinity, bestKind = null, bestId = null;
    let tunY = -Infinity, tunTop = Infinity, tunId = null;
    const limit = yRef + STEP_UP;
    const b = this.grid.get(key(Math.floor(x / this.cell), Math.floor(z / this.cell)));
    if (b?.domes) ht += lift(b.domes, x, z);
    if (b && b.decks.length) {
      for (const idx of b.decks) {
        const d = this.decks[idx];
        const dx = d.x1 - d.x0, dz = d.z1 - d.z0;
        const l2 = dx * dx + dz * dz;
        let t = l2 > 0 ? ((x - d.x0) * dx + (z - d.z0) * dz) / l2 : 0;
        if (t < 0 || t > 1) {
          if (!overPiece(d, t, x, z)) continue;
          t = Math.min(1, Math.max(0, t));
        }
        const px = d.x0 + dx * t, pz = d.z0 + dz * t;
        if ((x - px) ** 2 + (z - pz) ** 2 > d.half * d.half) continue;
        const y = d.y0 + (d.y1 - d.y0) * t;
        if (d.tun) {
          if (y <= limit && yRef < y + d.reach && y > tunY) { tunY = y; tunTop = d.top0 + (d.top1 - d.top0) * t; tunId = d.id; }
        } else if (y <= limit && y > bestY) { bestY = y; bestKind = d.kind; bestId = d.id; }
      }
    }
    if (tunY > -Infinity && !(bestKind !== null && bestY > tunY)) {
      out.y = tunY; out.kind = 'deck'; out.deckKind = 'tunnel'; out.id = tunId; out.onDeck = true; out.ceil = tunTop;
      return out;
    }
    out.ceil = Infinity;
    if (bestKind !== null && (bestY >= ht - 0.05 || tunY > -Infinity)) {
      out.y = bestY; out.kind = 'deck'; out.deckKind = bestKind; out.id = bestId; out.onDeck = true;
      return out;
    }
    out.y = ht;
    out.kind = ht <= this.lakeLevel + 0.05 ? 'water' : 'terrain';
    out.deckKind = null; out.id = null; out.onDeck = false;
    return out;
  }

  /**
   * Is (x, y, z) inside a tunnel (in its floor's footprint, between 1 m under the floor and the ceiling)?
   * Fills out { floor, ceil, id }. For cameras: there they stay under the ceiling and ignore the hill above.
   */
  tunnelAt(x, z, y, out) {
    if (!this.tunnels.length) return false;
    const b = this.grid.get(key(Math.floor(x / this.cell), Math.floor(z / this.cell)));
    if (!b) return false;
    let found = false;
    for (const idx of b.decks) {
      const d = this.decks[idx];
      if (!d.tun) continue;
      const dx = d.x1 - d.x0, dz = d.z1 - d.z0, l2 = dx * dx + dz * dz;
      let t = l2 > 0 ? ((x - d.x0) * dx + (z - d.z0) * dz) / l2 : 0;
      if (!overPiece(d, t, x, z)) continue;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const px = d.x0 + dx * t, pz = d.z0 + dz * t;
      if ((x - px) ** 2 + (z - pz) ** 2 > d.half * d.half) continue;
      const f = d.y0 + (d.y1 - d.y0) * t, c = d.top0 + (d.top1 - d.top0) * t;
      if (!(y >= f - 1 && y <= c)) continue; // (NaN: outside)
      if (!found || f > out.floor) { out.floor = f; out.ceil = c; out.id = d.id; }
      found = true;
    }
    return found;
  }

  /** Tunnel ceiling over (x, z) for something at height y, Infinity outside tunnels. */
  ceilingAt(x, z, y) {
    return this.tunnelAt(x, z, y, this._gc) ? this._gc.ceil : Infinity;
  }

  /** Terrain under (x, z) for something at height y, or the tunnel floor when it is inside a tunnel. */
  floorAt(x, z, y) {
    if (this.tunnelAt(x, z, y, this._gc)) return this._gc.floor;
    return this.hf ? this.hf.getHeight(x, z) : 0;
  }

  /** The nearest point of a subway's floor (`own` tunnels), `inside` m within its walls, at most `reach` m away: { x, z, y } or null (robot/graph.js) */
  subwayNear(x, z, reach, inside = 1.1) {
    let best = null, bd = reach;
    if (this.subways) for (const d of this.decks) {
      if (!d.own) continue;
      const dx = d.x1 - d.x0, dz = d.z1 - d.z0, l = Math.hypot(dx, dz) || 1, t = Math.min(1, Math.max(0, ((x - d.x0) * dx + (z - d.z0) * dz) / (l * l)));
      const cx = d.x0 + dx * t, cz = d.z0 + dz * t, m = Math.max(0.1, d.half - inside), v = Math.max(-m, Math.min(m, ((z - cz) * dx - (x - cx) * dz) / l)), px = cx - (dz / l) * v, pz = cz + (dx / l) * v, q = Math.hypot(px - x, pz - z);
      if (q < bd - 1e-9 || !best && q <= bd) { bd = q; best = { x: px, z: pz, y: d.y0 + (d.y1 - d.y0) * t }; }
    }
    return best;
  }

  /** Is (x, z) with the feet at yFeet in a tunnel of the kind `own`? */
  inOwn(x, z, yFeet) {
    if (!this.subways || !(yFeet > -Infinity)) return false;
    const b = this.grid.get(key(Math.floor(x / this.cell), Math.floor(z / this.cell)));
    if (!b) return false;
    for (const idx of b.decks) {
      const d = this.decks[idx];
      if (!d.own) continue;
      const dx = d.x1 - d.x0, dz = d.z1 - d.z0, l2 = dx * dx + dz * dz;
      let t = l2 > 0 ? ((x - d.x0) * dx + (z - d.z0) * dz) / l2 : 0;
      if (!overPiece(d, t, x, z)) continue;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      if ((x - d.x0 - dx * t) ** 2 + (z - d.z0 - dz * t) ** 2 > d.half * d.half) continue;
      const f = d.y0 + (d.y1 - d.y0) * t;
      if (yFeet > f - 1 && yFeet < f + d.reach) return true;
    }
    return false;
  }

  _verticalHit(o, yFeet) {
    return o.yMax > yFeet + BODY_CLEARANCE && o.yMin < yFeet + BODY_HEIGHT;
  }

  _stops(o, yFeet, yLow, yTop) {
    return o.yMin < yTop + BODY_HEIGHT && (o.yMax > yFeet + BODY_CLEARANCE || (o.hard && o.yMax > yLow + BODY_CLEARANCE));
  }

  /** Top of the highest bench or planter under (x, z) that feet at yRef are on or over; −Infinity: none. */
  topAt(x, z, yRef) {
    const b = this.grid.get(key(Math.floor(x / this.cell), Math.floor(z / this.cell)));
    let top = -Infinity;
    if (b) for (const idx of b.polys) {
      const p = this.polys[idx];
      if (!p.stand || p.yMax <= top || p.yMax > yRef + BODY_CLEARANCE || x < p.minX || x > p.maxX || z < p.minZ || z > p.maxZ) continue;
      if (pointInRing(x, z, p.ring)) top = p.yMax;
    }
    return top;
  }

  /**
   * Push a circle (x, z, radius) at feet height yFeet out of walls and circles.
   * Returns { hit, x, z, dx, dz, nx, nz, kind, id } where (x, z) is the corrected position,
   * (nx, nz) the normal of the deepest contact (pointing away from the obstacle).
   * For someone who hops: yLow, the ground under them (what is `hard` stops them as if they stood there), and yTop, their real feet (what
   * stands between those and yFeet counts too: a railing does not end where the ground falls away under it).
   */
  collide(x, z, radius, yFeet, out = {}, yLow = yFeet, yTop = yFeet) {
    let cx = x, cz = z;
    const own = this.inOwn(x, z, yFeet);
    let hit = false, bestDepth = 0, nX = 0, nZ = 0, kind = null, id = null;
    for (let iter = 0; iter < 3; iter++) {
      const q = ++this._q;
      let moved = false;
      const c = this.cell;
      const ix0 = Math.floor((cx - radius) / c), ix1 = Math.floor((cx + radius) / c);
      const iz0 = Math.floor((cz - radius) / c), iz1 = Math.floor((cz + radius) / c);
      for (let ix = ix0; ix <= ix1; ix++) for (let iz = iz0; iz <= iz1; iz++) {
        const b = this.grid.get(key(ix, iz));
        if (!b) continue;
        for (const idx of b.walls) {
          const w = this.walls[idx];
          if (w._q === q) continue; w._q = q;
          if ((own && !w.own) || !this._stops(w, yFeet, yLow, yTop)) continue;
          const dx = w.x1 - w.x0, dz = w.z1 - w.z0;
          const l2 = dx * dx + dz * dz;
          let t = l2 > 0 ? ((cx - w.x0) * dx + (cz - w.z0) * dz) / l2 : 0;
          t = t < 0 ? 0 : t > 1 ? 1 : t;
          const px = w.x0 + dx * t, pz = w.z0 + dz * t;
          let ex = cx - px, ez = cz - pz;
          const d2 = ex * ex + ez * ez;
          if (d2 >= radius * radius) continue;
          let d = Math.sqrt(d2);
          if (d < 1e-6) { // exactly on the line: push along the segment normal
            const l = Math.sqrt(l2) || 1; ex = -dz / l; ez = dx / l; d = 0;
          } else { ex /= d; ez /= d; }
          const depth = radius - d;
          cx += ex * depth; cz += ez * depth; moved = true; hit = true;
          if (depth > bestDepth) { bestDepth = depth; nX = ex; nZ = ez; kind = w.kind; id = w.id; }
        }
        for (const idx of b.circles) {
          const o = this.circles[idx];
          if (o._q === q) continue; o._q = q;
          if (own || !this._stops(o, yFeet, yLow, yTop)) continue;
          let ex = cx - o.x, ez = cz - o.z;
          const rr = radius + o.r;
          const d2 = ex * ex + ez * ez;
          if (d2 >= rr * rr) continue;
          let d = Math.sqrt(d2);
          if (d < 1e-6) { ex = 1; ez = 0; d = 0; } else { ex /= d; ez /= d; }
          const depth = rr - d;
          cx += ex * depth; cz += ez * depth; moved = true; hit = true;
          if (depth > bestDepth) { bestDepth = depth; nX = ex; nZ = ez; kind = o.kind; id = o.id; }
        }
      }
      if (!moved) break;
    }
    out.hit = hit; out.x = cx; out.z = cz; out.dx = cx - x; out.dz = cz - z;
    out.nx = nX; out.nz = nZ; out.kind = kind; out.id = id;
    return out;
  }

  /** Like collide(), against the bodies in `moving`; out.body: the one touched deepest, out.depth: how deep. */
  collideMoving(x, z, radius, yFeet, out = {}) {
    let cx = x, cz = z, deepest = 0;
    out.body = null; out.nx = out.nz = 0;
    for (const b of this.moving) {
      if (!this._verticalHit(b, yFeet)) continue;
      const X = cx - b.x, Z = cz - b.z, u = X * b.dx + Z * b.dz, w = Z * b.dx - X * b.dz; // along it, across it
      if (Math.abs(u) >= b.hl + radius || Math.abs(w) >= b.hw + radius) continue;
      let eu = u - Math.max(-b.hl, Math.min(b.hl, u)), ew = w - Math.max(-b.hw, Math.min(b.hw, w)), d = Math.hypot(eu, ew);
      if (d >= radius) continue;
      if (d > 1e-6) { eu /= d; ew /= d; } else { // in it: out by the nearest side
        const su = b.hl - Math.abs(u), sw = b.hw - Math.abs(w);
        d = -Math.min(su, sw); eu = su < sw ? Math.sign(u) || 1 : 0; ew = su < sw ? 0 : Math.sign(w) || 1;
      }
      const nx = eu * b.dx - ew * b.dz, nz = eu * b.dz + ew * b.dx, depth = radius - d;
      cx += nx * depth; cz += nz * depth;
      if (depth > deepest) { deepest = depth; out.body = b; out.nx = nx; out.nz = nz; }
    }
    out.hit = !!out.body; out.depth = deepest; out.x = cx; out.z = cz;
    return out;
  }

  /** How far a horizontal ray (ux, uz: unit vector) gets before one of the bodies in `moving`, Infinity: none in the way. soft: kinds that don't count. */
  raycastMoving(x, z, ux, uz, maxDist, yFeet, soft = null) {
    let best = Infinity;
    for (const b of this.moving) {
      if (soft?.has(b.kind) || !this._verticalHit(b, yFeet)) continue;
      const X = x - b.x, Z = z - b.z;
      let t0 = 0, t1 = maxDist;
      for (const [p, v, h] of [[X * b.dx + Z * b.dz, ux * b.dx + uz * b.dz, b.hl], [Z * b.dx - X * b.dz, uz * b.dx - ux * b.dz, b.hw]]) {
        if (Math.abs(v) < 1e-9) { if (Math.abs(p) > h) t1 = -1; continue; }
        const a = (-h - p) / v, c = (h - p) / v;
        t0 = Math.max(t0, Math.min(a, c)); t1 = Math.min(t1, Math.max(a, c));
      }
      if (t0 <= t1) best = Math.min(best, t0);
    }
    return best;
  }

  /** The polygon obstacle containing (x, z) at feet height yFeet, or null. */
  insideSolid(x, z, yFeet = -Infinity) {
    const b = this.grid.get(key(Math.floor(x / this.cell), Math.floor(z / this.cell)));
    if (!b || this.inOwn(x, z, yFeet)) return null;
    for (const idx of b.polys) {
      const p = this.polys[idx];
      if (x < p.minX || x > p.maxX || z < p.minZ || z > p.maxZ) continue;
      if (yFeet !== -Infinity && !this._verticalHit(p, yFeet)) continue;
      if (pointInRing(x, z, p.ring)) return p;
    }
    return null;
  }

  /**
   * First obstacle hit by a horizontal ray. Returns { dist, kind, id, nx, nz } or null.
   * Used by the robot (look-ahead) and the camera rig (avoid clipping into buildings).
   */
  raycast(x, z, dirX, dirZ, maxDist, yFeet = -Infinity) {
    const len = Math.hypot(dirX, dirZ) || 1;
    const ux = dirX / len, uz = dirZ / len;
    const q = ++this._q;
    let best = null;
    const own = this.inOwn(x, z, yFeet);
    const step = this.cell * 0.5;
    const visited = new Set();
    for (let s = 0; s <= maxDist + step; s += step) {
      const px = x + ux * Math.min(s, maxDist), pz = z + uz * Math.min(s, maxDist);
      for (const [ox, oz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const k = key(Math.floor(px / this.cell) + ox, Math.floor(pz / this.cell) + oz);
        if (visited.has(k)) continue; visited.add(k);
        const b = this.grid.get(k);
        if (!b) continue;
        for (const idx of b.walls) {
          const w = this.walls[idx];
          if (w._q === q) continue; w._q = q;
          if ((own && !w.own) || (yFeet !== -Infinity && !this._verticalHit(w, yFeet))) continue;
          const t = raySeg(x, z, ux, uz, w.x0, w.z0, w.x1, w.z1);
          if (t !== null && t <= maxDist && (!best || t < best.dist)) {
            const sx = w.x1 - w.x0, sz = w.z1 - w.z0; const sl = Math.hypot(sx, sz) || 1;
            let nx = -sz / sl, nz = sx / sl; if (nx * ux + nz * uz > 0) { nx = -nx; nz = -nz; }
            best = { dist: t, kind: w.kind, id: w.id, nx, nz };
          }
        }
        for (const idx of b.circles) {
          const o = this.circles[idx];
          if (o._q === q) continue; o._q = q;
          if (own || (yFeet !== -Infinity && !this._verticalHit(o, yFeet))) continue;
          const t = rayCircle(x, z, ux, uz, o.x, o.z, o.r);
          if (t !== null && t <= maxDist && (!best || t < best.dist)) {
            const hx = x + ux * t - o.x, hz = z + uz * t - o.z; const hl = Math.hypot(hx, hz) || 1;
            best = { dist: t, kind: o.kind, id: o.id, nx: hx / hl, nz: hz / hl };
          }
        }
      }
      if (best && best.dist < s - step) break;
    }
    return best;
  }

  stats() {
    return { walls: this.walls.length, circles: this.circles.length, decks: this.decks.length, polys: this.polys.length, cells: this.grid.size };
  }
}

export function pointInRing(x, z, ring) {
  let inside = false;
  const n = ring.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = ring[2 * i], zi = ring[2 * i + 1], xj = ring[2 * j], zj = ring[2 * j + 1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

function raySeg(ox, oz, ux, uz, x0, z0, x1, z1) {
  const sx = x1 - x0, sz = z1 - z0;
  const den = ux * sz - uz * sx;
  if (Math.abs(den) < 1e-12) return null;
  const t = ((x0 - ox) * sz - (z0 - oz) * sx) / den;
  const u = ((x0 - ox) * uz - (z0 - oz) * ux) / den;
  return t >= 0 && u >= 0 && u <= 1 ? t : null;
}

function rayCircle(ox, oz, ux, uz, cx, cz, r) {
  const fx = ox - cx, fz = oz - cz;
  const b = fx * ux + fz * uz;
  const c = fx * fx + fz * fz - r * r;
  const disc = b * b - c;
  if (disc < 0) return null;
  const t = -b - Math.sqrt(disc);
  return t >= 0 ? t : (c < 0 ? 0 : null);
}

export default CollisionWorld;
