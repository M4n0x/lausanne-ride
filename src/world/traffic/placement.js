// Parked-car placement rules (the validator). Node-safe: used by pipeline/traffic/validate.mjs (which drops or
// moves every violator in parked.json) and by test/traffic-placement.test.js (which checks the shipped data).
//
// Every parked car is an oriented box (TYPES L × W, + mirrors). It must keep:
//   - ≥ GAP_CARS (0.5 m, body to body) from every other parked car;
//   - out of the driving lanes: ≥ moving half width + mirror + margin from every lane centreline and every
//     junction connector the simulation can drive (sim.js buildLanes / connector), so no moving vehicle can
//     touch it; next to a lane it must be parallel, perpendicular or at 45° to it (a bay or strip along the
//     kerb, never across the road);
//   - out of junction mouths (deg ≥ 3: widest arm's half width + 4 m), crossings (footway=crossing: 3 m),
//     steps, footways / paths / pedestrian ways / cycleways / platforms, robot-graph links, trolleybus poles,
//     dock keep-outs, bus-stop zones (11 m around the stop pole), hedges, and every piece of street furniture
//     in props.json (lamp posts, sign poles, meters, benches, bins, racks, tables, …) with 0.3 m to spare;
//   - off the painted cycle lanes, bus-stop zigzags and pedestrian strips (`painted`, from the street survey);
//   A car in a painted bay of the street survey (`bay`: parked.json `inBays`) stands where one stands in reality, and the rules made for guessed places give way to that (BAY): it may be
//   moved within its bay (BAY_END, BAY_SIDE), stands at the angle of the bay, on the pavement where the bay is painted there, up to its wheels at the kerb (placement-env.mjs wheelsHit), near
//   a corner or a bus stop, beside a narrow pavement; traffic passes it more closely, and the robot rides round it (robot/graph.js aside). All other rules hold for it too;
//   - out of solid obstacles: building footprints and walls, tree trunks, props, hero colliders (validate.mjs
//     builds them from the collider modules) — only what overlaps the car's height band counts.
import { TYPES, segRectDistance, dockKeepOut, carInKeepOut, footprintRing } from './format.js';
import { buildLanes, connector, tooSharp } from './sim.js';
import { shelterAt, shelterLine } from '../props/shelter-plan.js';

export const GAP_CARS = 0.5;
export const MIRROR = 0.1;          // mirrors stick out of the body width (TYPES W excludes them)
export const LANE_MARGIN = 0.3;     // free space between a moving vehicle's mirror and a parked car
export const MOVING_HALF = 0.99;    // widest moving car (delivery van) / 2
export const BUS_HALF = 1.28;       // tl bus / 2
export const JUNCTION_MOUTH = 4;    // m beyond the widest arm's half width
export const CROSSING_CLEAR = 3;
/**
 * A car in a painted bay (w20: 4,468 bays are measured, two in three of them stood empty because of rules made for cars parked by guess). By rule: how much less than the others it
 * must keep clear (m), or the clearance itself; null: the rule does not hold for it.
 *   lane: moving mirror to parked mirror 0.1 m; foot: room for a body between it and the middle of a pavement (people keep off it: people/obstacles.mjs)
 */
export const BAY = { lane: { less: 0.2 }, foot: { is: 0.35 }, 'robot on foot': { is: 0.6 }, robot: null, junction: null, busstop: null };
const clearOf = (c, s) => { const b = c.bay ? BAY[s[5]] : undefined; return b === undefined ? s[4] : b === null ? -1 : b.is === undefined ? s[4] - b.less : Math.min(s[4], b.is); };
/** between two cars that both stand in painted bays (body to body) */
export const GAP_BAYS = 0.3;
const FOOT_KINDS = new Set(['footway', 'path', 'cycleway', 'pedestrian', 'track', 'bridleway', 'living_street', 'platform']);

/** clearance a parked car must keep from the centreline of a lane (half the vehicle + mirror + margin) */
export const laneClearance = (el) => (el.bus ? BUS_HALF : MOVING_HALF) + MIRROR + LANE_MARGIN;

/** oriented box of a parked car: centre, unit axis (dx, dz) along the car, half length / half width */
export function carBox(c, pad = 0, mirrors = true) {
  const T = TYPES[c.type] ?? TYPES[0];
  return { x: c.x, z: c.z, h: c.heading, dx: Math.sin(c.heading), dz: -Math.cos(c.heading), hl: T.L / 2 + pad, hw: T.W / 2 + (mirrors ? MIRROR : 0) + pad };
}

function corners(b) {
  const { x, z, dx, dz, hl, hw } = b, rx = -dz, rz = dx;
  return [[x + dx * hl + rx * hw, z + dz * hl + rz * hw], [x + dx * hl - rx * hw, z + dz * hl - rz * hw],
    [x - dx * hl - rx * hw, z - dz * hl - rz * hw], [x - dx * hl + rx * hw, z - dz * hl + rz * hw]];
}

/** distance between two boxes (0 when they overlap) */
export function boxGap(a, b) {
  // separating axis test first: overlapping boxes → 0
  const axes = [[a.dx, a.dz], [-a.dz, a.dx], [b.dx, b.dz], [-b.dz, b.dx]];
  let separated = false;
  for (const [ux, uz] of axes) {
    const pa = Math.abs(a.dx * ux + a.dz * uz) * a.hl + Math.abs(-a.dz * ux + a.dx * uz) * a.hw;
    const pb = Math.abs(b.dx * ux + b.dz * uz) * b.hl + Math.abs(-b.dz * ux + b.dx * uz) * b.hw;
    if (Math.abs((b.x - a.x) * ux + (b.z - a.z) * uz) > pa + pb) { separated = true; break; }
  }
  if (!separated) return 0;
  const ca = corners(a);
  let d = Infinity;
  for (let i = 0; i < 4; i++) {
    const p = ca[i], q = ca[(i + 1) % 4];
    d = Math.min(d, segRectDistance(p[0], p[1], q[0], q[1], b.x, b.z, b.h, b.hl, b.hw));
  }
  return d;
}

const segBox = (s, b) => segRectDistance(s[0], s[1], s[2], s[3], b.x, b.z, b.h, b.hl, b.hw);

// ------------------------------------------------------------------ spatial grid of items with a bbox
class Grid {
  constructor(cell = 16) { this.cell = cell; this.map = new Map(); }
  add(item, minX, minZ, maxX, maxZ) {
    const c = this.cell;
    for (let ix = Math.floor(minX / c); ix <= Math.floor(maxX / c); ix++) {
      for (let iz = Math.floor(minZ / c); iz <= Math.floor(maxZ / c); iz++) {
        const k = ix * 65536 + iz;
        let a = this.map.get(k);
        if (!a) this.map.set(k, (a = []));
        a.push(item);
      }
    }
  }
  /** items whose cells overlap the box around (x, z) of radius r (may repeat) */
  near(x, z, r, fn) {
    const c = this.cell;
    for (let ix = Math.floor((x - r) / c); ix <= Math.floor((x + r) / c); ix++) {
      for (let iz = Math.floor((z - r) / c); iz <= Math.floor((z + r) / c); iz++) {
        const a = this.map.get(ix * 65536 + iz);
        if (a) for (const it of a) if (fn(it) === false) return false;
      }
    }
    return true;
  }
}
const segGridAdd = (grid, s) => grid.add(s, Math.min(s[0], s[2]) - s[4], Math.min(s[1], s[3]) - s[4], Math.max(s[0], s[2]) + s[4], Math.max(s[1], s[3]) + s[4]);

/**
 * Keep-out segments [ax, az, bx, bz, clearance, reason, dirX, dirZ] from the traffic network, roads.json,
 * docks, poles and (optionally) robot-graph links.
 *   opts: { net (parseNetwork), roads (roads.json), docks (docks.json), poles ([{x, z}]), graph (robot buildGraph) }
 */
export const PROP_R = {
  lamps: 0.25, benches: 1.0, postboxes: 0.35, recycling: 1.2, ticketm: 0.5, meters: 0.3, hydrants: 0.25,
  flags: 0.2, bins: 0.35, bollards: 0.15, signals: 0.2, planters: 0.5, racks: 1.3, signs: 0.15, tables: 0.9, roadsigns: 0.15,
  peds: 0.2, stops: 0.25,
};
export const BUS_STOP_ZONE = 11;

export function buildRules({ net, roads, docks = null, poles = [], graph = null, props = null, hedges = null, painted = [] }) {
  const segs = new Grid(16);
  const counts = {};
  const put = (ax, az, bx, bz, clear, reason) => {
    const l = Math.hypot(bx - ax, bz - az);
    const s = [ax, az, bx, bz, clear, reason, l > 1e-6 ? (bx - ax) / l : 0, l > 1e-6 ? (bz - az) / l : 0];
    segGridAdd(segs, s);
    counts[reason] = (counts[reason] || 0) + 1;
  };
  const putLine = (pts, clear, reason, stride = 2) => {
    for (let i = 0; i + stride < pts.length; i += stride) put(pts[i], pts[i + 1], pts[i + stride], pts[i + stride + 1], clear, reason);
  };
  for (const { pts, clear } of painted) putLine(pts, clear, 'paint');
  // a vehicle is a straight thing: where its way has a corner its nose goes on as it came for half its length, and its tail still points where it came from
  const putWay = (el) => {
    const p = el.pts, clear = laneClearance(el), half = el.bus ? 3 : 2.8;       // (the delivery van; a long bus bends, and takes the corner wide)
    putLine(p, clear, 'lane');
    for (let i = 2; i + 3 < p.length; i += 2) {
      const ax = p[i] - p[i - 2], az = p[i + 1] - p[i - 1], bx = p[i + 2] - p[i], bz = p[i + 3] - p[i + 1], a = Math.hypot(ax, az), b = Math.hypot(bx, bz);
      if (a < 1e-6 || b < 1e-6 || (ax * bx + az * bz) / (a * b) > 0.995) continue;
      put(p[i], p[i + 1], p[i] + (ax / a) * half, p[i + 1] + (az / a) * half, clear, 'lane');
      put(p[i], p[i + 1], p[i] - (bx / b) * half, p[i + 1] - (bz / b) * half, clear, 'lane');
    }
  };
  // driving lanes + every connector the simulation may build across a junction
  if (net) {
    const { lanes, junctions } = buildLanes(net);
    for (const el of lanes) putWay(el);
    const p = {}, q = {};
    const elPt = (el, s, o) => { // tangent at either end
      const n = el.cum.length;
      const i = s <= 0 ? 0 : n - 2;
      const dx = el.pts[2 * i + 2] - el.pts[2 * i], dz = el.pts[2 * i + 3] - el.pts[2 * i + 1], l = Math.hypot(dx, dz) || 1;
      o.dx = dx / l; o.dz = dz / l;
    };
    for (const j of junctions) {
      for (const a of j.inLanes) {
        const A = lanes[a];
        elPt(A, A.len, p);
        for (const b of j.outLanes) {
          const B = lanes[b];
          if (B.link === A.link && B.dir !== A.dir) continue;
          elPt(B, 0, q);
          if (tooSharp(j, p.dx * q.dx + p.dz * q.dz)) continue;
          const c = connector(net, A, B);
          putWay({ pts: c.pts, bus: A.bus && B.bus ? A.bus : B.bus });
        }
      }
      // junction mouth (3+ arms): no parking around it
      if (j.deg >= 3) {
        let hw = 0;
        for (const li of j.links) hw = Math.max(hw, net.links[li].width / 2);
        put(j.x, j.z, j.x, j.z, hw + JUNCTION_MOUTH, 'junction');
      }
    }
  }
  // pedestrian network: crossings, steps, footways
  for (const w of roads?.ways || []) {
    if (w.tunnel || w.indoor || w.area) continue;
    const width = w.width || 2;
    let clear = 0, reason = null;
    if (w.footway === 'crossing') { clear = Math.max(CROSSING_CLEAR, width / 2 + 1.5); reason = 'crossing'; }
    else if (w.kind === 'steps' || w.steps) { clear = Math.max(1.2, width / 2 + 0.5); reason = 'steps'; }
    else if (FOOT_KINDS.has(w.kind) || w.kind === 'footway') { clear = Math.max(1.0, width / 2 + 0.2); reason = 'foot'; }
    else if (w.kind === 'bus_stop') { clear = Math.max(2.5, width / 2 + 0.5); reason = 'busstop'; }
    if (reason) putLine(w.pts, clear, reason);
  }
  // robot graph (routes the robot rides that are not roads: links between dead ends, squares)
  if (graph) {
    const CAR = new Set(['primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'primary_link', 'secondary_link', 'tertiary_link', 'busway', 'living_street']);
    for (const [i, n] of graph.nodes.entries()) {
      for (const e of n.adj) {
        if (e.dir < 0 || e.to === i) continue;
        const b = graph.nodes[e.to];
        const w = e.way >= 0 ? graph.ways[e.way] : null;
        // (a surveyed width reaches from kerb to kerb, behind the parked cars: there the driving lanes above say how much stays free)
        put(n.x, n.z, b.x, b.z, w && CAR.has(w.kind) && !w.surveyed ? Math.max(1.1, w.width / 2 - 0.4) : 1.1, w && FOOT_KINDS.has(w.kind) && w.kind !== 'living_street' ? 'robot on foot' : 'robot');
      }
    }
  }
  for (const p of poles) put(p.x, p.z, p.x, p.z, 0.4, 'pole');
  if (props) {
    for (const [k, r] of Object.entries(PROP_R)) for (const p of props[k] || []) put(p.x, p.z, p.x, p.z, r + 0.3, 'prop');
    for (const p of props.stops || []) put(p.x, p.z, p.x, p.z, BUS_STOP_ZONE, 'busstop');
    for (const s of props.shelters || []) { put(...shelterLine(s), s.w / 2 + 0.3, 'prop'); if (s.name) put(...shelterAt(s, s.l / 2 - 1, -s.w / 2), ...shelterAt(s, s.l / 2 - 1, -s.w / 2), BUS_STOP_ZONE, 'busstop'); }      // (its name stands on it: no totem)
    for (const f of props.fountains || []) put(f.x, f.z, f.x, f.z, (f.r || 1) + 0.5, 'prop');
    for (const w of [...(props.walls || []), ...(props.fences || [])]) putLine(w.pts.flat(), 0.3, 'prop');
  }
  for (const h of hedges || []) put(h.x0, h.z0, h.x1, h.z1, h.width / 2 + 0.25, 'hedge');
  const keep = (docks?.docks || []).map(dockKeepOut);
  return { segs, keep, counts };
}

/**
 * Solid obstacles from a CollisionWorld (buildings, walls, trees, props, heroes; parked cars excluded).
 * Each entry: { kind: 'wall'|'circle'|'poly', ..., yMin, yMax }.
 */
export function obstaclesFromWorld(world) {
  const grid = new Grid(16);
  let n = 0;
  for (const w of world.walls) {
    if (w.id === 'car' || w.kind === 'bounds' || w.kind === 'roof') continue;
    grid.add({ t: 'wall', s: [w.x0, w.z0, w.x1, w.z1], yMin: w.yMin, yMax: w.yMax, kind: w.kind }, Math.min(w.x0, w.x1), Math.min(w.z0, w.z1), Math.max(w.x0, w.x1), Math.max(w.z0, w.z1)); n++;
  }
  for (const c of world.circles) {
    if (c.id === 'car' || c.kind === 'dock') continue; // docks: the keep-out rules cover them
    grid.add({ t: 'circle', x: c.x, z: c.z, r: c.r, yMin: c.yMin, yMax: c.yMax, kind: c.kind }, c.x - c.r, c.z - c.r, c.x + c.r, c.z + c.r); n++;
  }
  for (const p of world.polys) {
    if (p.id === 'car' || p.kind === 'roof') continue;
    grid.add({ t: 'poly', ring: p.ring, yMin: p.yMin, yMax: p.yMax, kind: p.kind }, p.minX, p.minZ, p.maxX, p.maxZ); n++;
  }
  return { grid, n };
}

function inRing(x, z, r) {
  let inside = false;
  const n = r.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = r[2 * i], zi = r[2 * i + 1], xj = r[2 * j], zj = r[2 * j + 1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

/**
 * Checker for one car against the static rules (not against other parked cars).
 * rules: buildRules(); obstacles: obstaclesFromWorld() or null; heightAt(x, z) for the obstacle height band.
 * Returns the first violated reason or null.
 */
export function createChecker(rules, obstacles = null, heightAt = null, surface = null) {
  return function check(c) {
    const b = carBox(c);
    const R = Math.hypot(b.hl, b.hw);
    let why = null;
    rules.segs.near(c.x, c.z, R + 12, (s) => {
      const d = segBox(s, b);
      if (d < clearOf(c, s)) { why = s[5]; return false; }
      // next to a lane: the car's axis must follow the kerb (parallel, 45° or perpendicular to the lane)
      if (!c.bay && s[5] === 'lane' && d < s[4] + 1.6 && (s[6] || s[7])) {
        const cos = Math.abs(b.dx * s[6] + b.dz * s[7]);
        const ang = Math.acos(Math.min(1, cos)) * 180 / Math.PI; // 0..90
        if (!(ang < 12 || ang > 78 || Math.abs(ang - 45) < 12)) { why = 'angle'; return false; }
      }
      return true;
    });
    if (why) return why;
    for (const k of rules.keep) if (carInKeepOut(c, k)) return 'dock';
    if (surface) { const r = surface(c); if (r) return r; }
    if (obstacles) {
      const T = TYPES[c.type] ?? TYPES[0];
      const y0 = heightAt ? heightAt(c.x, c.z) : 0;
      const lo = y0 + 0.15, hi = y0 + T.H;
      const ring = footprintRing(c.x, c.z, c.heading, c.type, 0.15);
      const pts = [[c.x, c.z], [ring[0], ring[1]], [ring[2], ring[3]], [ring[4], ring[5]], [ring[6], ring[7]]];
      const bb = carBox(c, 0.15);
      obstacles.grid.near(c.x, c.z, R + 1, (o) => {
        if (o.yMax < lo || o.yMin > hi) return true;
        if (o.t === 'wall') { if (segBox(o.s, bb) < 1e-6) { why = o.kind === 'building' ? 'building' : 'obstacle'; return false; } }
        else if (o.t === 'circle') { if (segRectDistance(o.x, o.z, o.x, o.z, bb.x, bb.z, bb.h, bb.hl, bb.hw) < o.r) { why = o.kind === 'tree' ? 'tree' : 'obstacle'; return false; } }
        else if (pts.some(([x, z]) => inRing(x, z, o.ring))) { why = o.kind === 'building' ? 'building' : 'obstacle'; return false; }
        return true;
      });
    }
    return why;
  };
}

/** index of placed parked cars for the pairwise ≥ GAP_CARS rule */
export function createCarIndex() {
  const grid = new Grid(12);
  const boxes = [];
  return {
    boxes,
    add(c) { const b = carBox(c, 0, false); b.car = c; boxes.push(b); grid.add(b, c.x - 3, c.z - 3, c.x + 3, c.z + 3); },
    /** smallest gap to any placed car (Infinity if none within reach) */
    gap(c, skip = null) {
      const b = carBox(c, 0, false); // body to body (mirrors sit above the neighbour's body line)
      let d = Infinity;
      grid.near(c.x, c.z, 4, (o) => { if (o.car !== skip) d = Math.min(d, boxGap(b, o)); });
      return d;
    },
    /** is a car too near to another one? */
    tight(c, skip = null, slack = 0) {
      const b = carBox(c, 0, false);
      return !grid.near(c.x, c.z, 4, (o) => o.car === skip || boxGap(b, o) >= (c.bay && o.car.bay ? GAP_BAYS : GAP_CARS) - slack);
    },
  };
}

// candidate moves (along the car, across it), smallest first
const MOVES = [];
for (const da of [0, 0.25, -0.25, 0.5, -0.5, 0.8, -0.8, 1.2, -1.2, 1.6, -1.6]) {
  for (const db of [0, 0.2, -0.2, 0.4, -0.4, 0.7, -0.7, 1.0, -1.0, 1.4, -1.4]) MOVES.push([da, db]);
}
MOVES.sort((p, q) => Math.hypot(p[0], p[1]) - Math.hypot(q[0], q[1]));
/** ... but not a car in a painted bay (`bay`): it stays between its lines or not at all */
const BAY_MOVES = [[0, 0]];
/** ... and a smaller one stands there where the first does not fit: hatch, supermini, city car */
const SMALLER = [0, 9, 8];
/** How far a car may stick out of its painted bay (`room`: the place of the street survey), m: at the ends (most bays are painted 4.2 to 4.5 m long, up to the kerb), at the sides */
export const BAY_END = 0.3, BAY_SIDE = 0.2;
/** [along, across] of a car from the middle of its bay, and how far it may be from there */
export function inRoom(c, type = c.type) {
  const T = TYPES[type] ?? TYPES[0], { x, z, L, W } = c.room, dx = Math.sin(c.heading), dz = -Math.cos(c.heading), square = W >= 2.15 || L <= 4.6;
  return { a: (c.x - x) * dx + (c.z - z) * dz, b: (c.z - z) * dx - (c.x - x) * dz, A: Math.max(0, (L - T.L) / 2 + (square ? BAY_END : BAY_SIDE)), B: Math.max(0, (W - T.W) / 2 + BAY_SIDE) };
}
/** outside its painted bay (it is shifted in, or goes) */
const strays = (c) => { if (!c.room) return false; const { a, b, A, B } = inRoom(c); return Math.abs(a) > A + 0.05 || Math.abs(b) > B + 0.05; };
/** the moves of a car within its bay, smallest first */
function roomMoves(c, type) {
  const { a, b, A, B } = inRoom(c, type), out = [];
  for (let i = -6; i <= 6; i++) for (let j = -3; j <= 3; j++) out.push([(A * i) / 6 - a, (B * j) / 3 - b]);
  return [[0, 0], ...out.sort((p, q) => Math.hypot(...p) - Math.hypot(...q))];
}

/**
 * Validate a list of parked cars: keep every car that passes, try to move each violator (≤ 1.6 m along,
 * ≤ 1.4 m across, or the smaller hatch in place), drop it otherwise. Earlier cars win pairwise conflicts.
 * snap(c): the car as the file will hold it (validate.mjs), so that what passes here passes there too.
 * Returns { cars (kept, possibly moved), moved, dropped: { reason: n } }.
 */
export function validateParked(cars, check, snap = (c) => c) {
  const index = createCarIndex();
  const out = [];
  const dropped = {};
  let moved = 0, retyped = 0;
  const fails = (c) => check(c) || (strays(c) ? 'bay' : index.tight(c) ? 'cars' : null);
  for (const c00 of cars) {
    const c0 = snap(c00);
    const first = fails(c0);
    if (!first) { index.add(c0); out.push(c0); continue; }
    let ok = null;
    const dx = Math.sin(c0.heading), dz = -Math.cos(c0.heading);
    for (const type of new Set(c0.bay ? [c0.type, ...SMALLER] : [c0.type, 0])) {
      for (const [da, db] of c0.room ? roomMoves(c0, type) : c0.bay ? BAY_MOVES : MOVES) {
        const c = snap({ ...c0, type, x: c0.x + dx * da - dz * db, z: c0.z + dz * da + dx * db });
        if (!fails(c)) { ok = c; break; }
      }
      if (ok) break;
    }
    if (ok) {
      if (ok.type !== c0.type) retyped++;
      if (ok.x !== c0.x || ok.z !== c0.z) moved++;
      index.add(ok); out.push(ok);
    } else dropped[first] = (dropped[first] || 0) + 1;
  }
  return { cars: out, moved, retyped, dropped };
}

/** every violation in a list of cars (for tests / reports): [{ i, reason }] */
export function violations(cars, check) {
  const index = createCarIndex();
  for (const c of cars) index.add(c);
  const out = [];
  cars.forEach((c, i) => {
    const r = check(c);
    if (r) { out.push({ i, reason: r, x: c.x, z: c.z }); return; }
    if (index.tight(c, c, 0.02)) out.push({ i, reason: 'cars', gap: index.gap(c, c), x: c.x, z: c.z });
  });
  return out;
}
