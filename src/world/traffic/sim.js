// Moving traffic simulation. Node-safe (no three.js, no DOM) so the tests can drive it.
//
// Network → directed lanes (right-hand traffic, offset from the way centreline, trimmed back from junctions)
// joined by Bézier connectors across junctions. Cars follow the Intelligent Driver Model (safe time gap,
// comfortable braking) against: the car ahead on their path (across connectors), a stop line at busy
// junctions (one incoming lane at a time; minor roads also wait for main-road cars about to arrive),
// curve speed limits ahead, and the player's bike when it is in front of them. Cars spawn and despawn in a
// ring around the camera. tl buses run their real lines (lines.json: OSM route relations) on a timetable
// (one departure per headway per direction, a virtual position along the line at ~15 km/h incl. stops);
// a bus is materialised when its virtual position enters the ring, stops at every stop (decelerate, doors,
// 15–30 s dwell), and returns to its timetable slot once it has left the ring again.
// Traffic lights: opts.signals (vehicle heads with the props layer's junction axis + cycle offset) are matched
// to the lane ends they face; opts.signalState(t, axis) (props/signals.js vehicleState) at opts.signalTime()
// holds cars at the stop line on red, red+amber and on amber when they can still stop comfortably.
// Where the two directions of a street lie nearer together than two cars are wide (cars parked along it, or a lane of three metres), cars
// drive in one direction at a time: el.against, claim() (w19; before, two of them stood nose to nose until one left the ring).
import { TYPES, BUS, LINK_FLAGS, TYPE_WEIGHTS, COLOUR_WEIGHTS, BUS_SECTIONS, BELLOWS, isBus } from './format.js';

const ROLL_HALF = 0.77; // m from the centre line to a wheel

const RANK = { primary: 5, primary_link: 4, secondary: 4, secondary_link: 3, tertiary: 3, tertiary_link: 2, residential: 1, unclassified: 1, busway: 3 };
const SPAWN_W = { primary: 5, primary_link: 2, secondary: 4, secondary_link: 2, tertiary: 2.2, tertiary_link: 1.5, residential: 0.35, unclassified: 0.3, busway: 0 };
/** m of lane, times its weight above, for each car at most (w20): one car every 22 m on a main road, 27 on a secondary one, 50 on a tertiary one, some 300 in a quarter. Before, 150 cars drove
 *  round the rider wherever the rider was: in the quarters by the edge of the map they stood nose to tail (43 % of them still, 6 km/h). */
const ROOM = 110;
const A_MAX = 1.4, B_COMF = 2.2, S0 = 2.2, T_GAP = 1.25, B_MAX = 7.5, A_LAT = 1.9;
const PASS = 1.85, PASS_BUS = 2.2;       // m between the middles of two lanes under which two cars (a bus and a car) don't get past each other
const SHORT = 14;                        // m of a lane a car needs to stop before the next one
const TURN_AWAY = 25;                    // s a car waits for such a street before it takes another way
const ASKED = 8;                         // s it still counts as waiting for it (now and then the junction before it isn't free, and then it does not ask)
const PULL_OVER = 0.15;                   // m to the right a car stands that waits for it: those who come out of it get past its front (w20)

function rngOf(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
const pickW = (rand, w) => { let r = rand() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < w.length; i++) { r -= w[i]; if (r <= 0) return i; } return w.length - 1; };

// ------------------------------------------------------------------ path elements (lanes and connectors)
function makeEl(xs, zs, ys, extra) {
  const n = xs.length;
  const pts = new Float64Array(2 * n), cum = new Float64Array(n);
  for (let i = 0; i < n; i++) { pts[2 * i] = xs[i]; pts[2 * i + 1] = zs[i]; if (i) cum[i] = cum[i - 1] + Math.hypot(xs[i] - xs[i - 1], zs[i] - zs[i - 1]); }
  return { pts, cum, len: cum[n - 1], ys: ys ? Float64Array.from(ys) : null, vmax: new Float64Array(n), cars: [], ...extra };
}

/** position on an element at arc length s (clamped) → writes out.x, out.z, out.y (NaN = on the ground), out.dx, out.dz */
export function elPoint(el, s, out) {
  const { pts, cum } = el;
  const n = cum.length;
  if (s <= 0) s = 0; else if (s >= el.len) s = el.len;
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m; }
  const L = cum[hi] - cum[lo] || 1e-9, t = (s - cum[lo]) / L;
  const x0 = pts[2 * lo], z0 = pts[2 * lo + 1], x1 = pts[2 * hi], z1 = pts[2 * hi + 1];
  out.x = x0 + (x1 - x0) * t; out.z = z0 + (z1 - z0) * t;
  out.dx = (x1 - x0) / L; out.dz = (z1 - z0) / L;
  out.y = el.ys ? el.ys[lo] + (el.ys[hi] - el.ys[lo]) * t : NaN;
  out.seg = lo;
  return out;
}

/** A line moved `off` m to the right (a number, or one for each of its points) */
function offsetPolyline(pts, off) {
  const n = pts.length / 2, xs = new Array(n), zs = new Array(n);
  for (let i = 0; i < n; i++) {
    let rx = 0, rz = 0;
    for (const [a, b] of [[i - 1, i], [i, i + 1]]) {
      if (a < 0 || b >= n) continue;
      const dx = pts[2 * b] - pts[2 * a], dz = pts[2 * b + 1] - pts[2 * a + 1], l = Math.hypot(dx, dz) || 1;
      rx += -dz / l; rz += dx / l; // right of travel (x east, z south)
    }
    const l = Math.hypot(rx, rz) || 1;
    rx /= l; rz /= l;
    // miter: divide by cos of half the turn (clamped)
    let m = 1;
    if (i > 0 && i < n - 1) {
      const ax = pts[2 * i] - pts[2 * i - 2], az = pts[2 * i + 1] - pts[2 * i - 1], la = Math.hypot(ax, az) || 1;
      const c = Math.max(0.5, (-az / la) * rx + (ax / la) * rz);
      m = 1 / c;
    }
    const o = (typeof off === 'number' ? off : off[i]) * m;
    xs[i] = pts[2 * i] + rx * o; zs[i] = pts[2 * i + 1] + rz * o;
  }
  return [xs, zs];
}

/** A link's line with a point at every knot of a lane's curve (format.js `bend`): { pts, ys, by: [m further to the right, ...] } */
function withKnots(pts, ys, knots) {
  const n = pts.length / 2, cum = [0], S = [], P = [], Y = ys ? [] : null, by = [];
  for (let i = 1; i < n; i++) cum.push(cum[i - 1] + Math.hypot(pts[2 * i] - pts[2 * i - 2], pts[2 * i + 1] - pts[2 * i - 1]));
  const L = cum[n - 1];
  for (let i = 0; i < knots.length; i += 2) S.push(Math.min(L, knots[i] / 10));
  const at = [...cum, ...S.filter((s) => cum.every((c) => Math.abs(c - s) > 0.15))].sort((a, b) => a - b);
  let i = 0, k = 0;
  for (const s of at) {
    while (i < n - 2 && cum[i + 1] < s) i++;
    while (k < S.length - 2 && S[k + 1] < s) k++;
    const f = (s - cum[i]) / (cum[i + 1] - cum[i] || 1), g = Math.max(0, Math.min(1, (s - S[k]) / (S[k + 1] - S[k] || 1)));
    P.push(pts[2 * i] + (pts[2 * i + 2] - pts[2 * i]) * f, pts[2 * i + 1] + (pts[2 * i + 3] - pts[2 * i + 1]) * f); Y?.push(ys[i] + (ys[i + 1] - ys[i]) * f);
    by.push((knots[2 * k + 1] + (knots[2 * k + 3] - knots[2 * k + 1]) * g) / 100);
  }
  return { pts: P, ys: Y, by };
}

function trimPolyline(xs, zs, ys, t0, t1, least = 1) {
  // keep arc length [t0, total − t1], if that is `least` m or more
  const n = xs.length, cum = [0];
  for (let i = 1; i < n; i++) cum.push(cum[i - 1] + Math.hypot(xs[i] - xs[i - 1], zs[i] - zs[i - 1]));
  const L = cum[n - 1], a = t0, b = L - t1;
  if (b - a < least) return [xs, zs, ys];
  const at = (s) => {
    let i = 1; while (i < n - 1 && cum[i] < s) i++;
    const t = (s - cum[i - 1]) / (cum[i] - cum[i - 1] || 1);
    return [xs[i - 1] + (xs[i] - xs[i - 1]) * t, zs[i - 1] + (zs[i] - zs[i - 1]) * t, ys ? ys[i - 1] + (ys[i] - ys[i - 1]) * t : 0];
  };
  const X = [], Z = [], Y = [];
  const p0 = at(a); X.push(p0[0]); Z.push(p0[1]); Y.push(p0[2]);
  for (let i = 0; i < n; i++) if (cum[i] > a + 0.05 && cum[i] < b - 0.05) { X.push(xs[i]); Z.push(zs[i]); Y.push(ys ? ys[i] : 0); }
  const p1 = at(b); X.push(p1[0]); Z.push(p1[1]); Y.push(p1[2]);
  return [X, Z, ys ? Y : null];
}

/** curve speed limit per vertex from the turn angle and neighbouring segment lengths */
function curveLimits(el, vLink) {
  const { pts, cum, vmax } = el;
  const n = cum.length;
  for (let i = 0; i < n; i++) {
    let v = vLink;
    if (i > 0 && i < n - 1) {
      const ax = pts[2 * i] - pts[2 * i - 2], az = pts[2 * i + 1] - pts[2 * i - 1];
      const bx = pts[2 * i + 2] - pts[2 * i], bz = pts[2 * i + 3] - pts[2 * i + 1];
      const la = Math.hypot(ax, az) || 1, lb = Math.hypot(bx, bz) || 1;
      const ang = Math.acos(Math.max(-1, Math.min(1, (ax * bx + az * bz) / (la * lb))));
      if (ang > 0.02) {
        const R = Math.min(la, lb, 30) / (2 * Math.sin(ang / 2)) + 1.5;
        v = Math.min(v, Math.max(3, Math.sqrt(A_LAT * R)));
      }
    }
    vmax[i] = v;
  }
}

// ------------------------------------------------------------------ network build
/**
 * (w19) Where a street goes on in the next link its lanes lie a little further left or right: the kerbs change, a row of bays begins. The two lanes met
 * at a right angle there, 0.3 to 4 m aside within nothing (590 places), and cars stood across the street for a moment. Both lead over to each other now, over
 * 8 m of way and EASE m more per m aside, up to 40 % of the lane. At a real junction only what is too steep for the way across it.
 */
const EASE = 7, STEEP = 0.18;
export function easeJoins(lanes, junctions) {
  const p = {}, taken = new Set();
  const way = (el, s) => { elPoint(el, s, p); return [p.x, p.z, p.dx, p.dz]; };
  const moves = [], pairs = [];
  for (const A of lanes) {
    if (junctions[A.to].round) continue;       // (they meet on the way round it)
    let best = null, bd = Infinity;
    const [, , ux, uz] = way(A, Math.max(0, A.len - 6)), [x, z] = way(A, A.len);
    for (const id of junctions[A.to].outLanes) {
      const B = lanes[id];
      if (B.link === A.link || taken.has(id) || (A.nl === B.nl ? A.k !== B.k : Math.min(A.k, B.nl - 1) !== Math.min(B.k, A.nl - 1))) continue;
      const [, , vx, vz] = way(B, Math.min(B.len, 6)), dot = ux * vx + uz * vz;
      if (dot < 0.955) continue;                      // (straight on: up to 17 degrees)
      const [bx, bz] = way(B, 0), tx = ux + vx, tz = uz + vz, l = Math.hypot(tx, tz), side = ((bz - z) * tx - (bx - x) * tz) / l, along = Math.max(0, ((bx - x) * tx + (bz - z) * tz) / l);
      if (Math.abs(side) < bd) { bd = Math.abs(side); best = { A, B, side, along, nx: -tz / l, nz: tx / l }; }
    }
    if (!best) continue;
    taken.add(best.B.id); pairs.push(best);
    const over = Math.abs(best.side) - STEEP * best.along;
    if (over > 0.1 && Math.abs(best.side) < 8) moves.push({ ...best, by: Math.sign(best.side) * over });
  }
  for (const { A, B, by, nx, nz } of moves) {
    // (the longer one takes the greater part; but none leaves its roadway for it (w20: 2.8 m deep on the pavement at the end of the Avenue Auguste-Verdeil): what one cannot take the other does)
    const a = Math.min(0.4 * A.len, 40), b = Math.min(0.4 * B.len, 40), f = a / (a + b), far = Math.abs(by), side = Math.sign(by);
    const roomA = side > 0 ? Math.max(0, A.half - 0.6 - A.off) : Infinity, roomB = side < 0 ? Math.max(0, B.half - 0.6 - B.off) : Infinity;
    const byA = Math.min(roomA, Math.max(far * f, far - roomB)), byB = Math.min(roomB, far - byA);
    shiftEnd(A, true, nx * side * byA, nz * side * byA, Math.min(a, 8 + EASE * far));
    shiftEnd(B, false, -nx * side * byB, -nz * side * byB, Math.min(b, 8 + EASE * far));
  }
  // a street that gets a lane more or loses one: that lane begins further on, or ends sooner, so that a car changes to it in a slant and not on the spot
  const room = (free, others, last) => {
    if (free.nl < 2 || junctions[last ? free.to : free.from].deg !== 2) return;
    const [x, z, ux, uz] = way(free, last ? free.len : 0);
    let far = 0;
    for (const id of others) {
      const O = lanes[id], [ox, oz, vx, vz] = way(O, last ? 0 : O.len);
      if (O.link !== free.link && ux * vx + uz * vz > 0.9) far = Math.max(far, Math.abs((oz - z) * ux - (ox - x) * uz) - STEEP * Math.abs((ox - x) * ux + (oz - z) * uz));
    }
    if (far > 0.3) trimEnd(free, last, Math.min(0.45 * free.len, 5 * far));
  };
  const led = new Set();
  for (const { A, B } of pairs) { led.add(A.id); led.add(B.id + 0.5); }
  for (const el of lanes) {
    if (!led.has(el.id)) room(el, junctions[el.to].outLanes, true);
    if (!led.has(el.id + 0.5)) room(el, junctions[el.from].inLanes, false);
  }
  return moves.length;
}
/** Takes `by` m off one end of a lane. */
function trimEnd(el, last, by) {
  const xy = [[], []];
  for (let i = 0; i < el.pts.length; i += 2) { xy[0].push(el.pts[i]); xy[1].push(el.pts[i + 1]); }
  const [xs, zs, ys] = trimPolyline(...xy, el.ys, last ? 0 : by, last ? by : 0), { pts, cum, len, vmax } = makeEl(xs, zs, ys, {});
  Object.assign(el, { pts, cum, len, vmax, ys: ys ? Float64Array.from(ys) : null });
  if (!last) el.t0 += by;
  curveLimits(el, el.speed);
}
/** Moves one end of a lane by (dx, dz), fading out over `run` m. */
function shiftEnd(el, last, dx, dz, run) {
  const L = el.len, at = new Set([0, L, ...el.cum]), n = Math.max(2, Math.ceil(run / 2.5)), p = {};
  for (let k = 0; k <= n; k++) at.add(last ? L - (run * k) / n : (run * k) / n);
  const S = [...at].sort((a, b) => a - b).filter((s, i, a) => i === 0 || s - a[i - 1] > 0.05 || s === L), xs = [], zs = [], ys = el.ys ? [] : null;
  for (const s of S) {
    elPoint(el, s, p);
    const t = Math.max(0, 1 - (last ? L - s : s) / run), w = t * t * (3 - 2 * t);
    xs.push(p.x + dx * w); zs.push(p.z + dz * w); ys?.push(p.y);
  }
  const { pts, cum, len, vmax } = makeEl(xs, zs, ys, {});
  Object.assign(el, { pts, cum, len, vmax, ys });
  curveLimits(el, el.speed);
}

/** m along a line from its beginning in the middle of a small roundabout to its outer circle; 0.6 m of the line stay */
function outside(xs, zs, { x, z, out }) {
  let s = 0, at = 0;
  for (let i = 1; i < xs.length; i++) {
    const l = Math.hypot(xs[i] - xs[i - 1], zs[i] - zs[i - 1]), n = Math.max(1, Math.ceil(l / 0.25));
    for (let k = 1; k <= n; k++) if (Math.hypot(xs[i - 1] + ((xs[i] - xs[i - 1]) * k) / n - x, zs[i - 1] + ((zs[i] - zs[i - 1]) * k) / n - z) < out) at = s + (l * k) / n;
    s += l;
    if (s > at + 6) { for (; ++i < xs.length;) s += Math.hypot(xs[i] - xs[i - 1], zs[i] - zs[i - 1]); break; }      // (a street that comes near once more further on)
  }
  return Math.min(at, Math.max(0.7 * s, s - 0.6));
}

export function buildLanes(net) {
  const lanes = [];
  const J = net.junctions.map((j) => ({ ...j, links: [], inLanes: [], outLanes: [], active: new Map(), inside: new Set(), prio: null, eta: Infinity, etaNext: Infinity, maxRank: 0, deg: 0 }));
  net.links.forEach((l, li) => { J[l.a].links.push(li); J[l.b].links.push(li); });
  for (const j of J) {
    j.maxRank = 0; j.hw = 0;
    for (const li of j.links) { j.maxRank = Math.max(j.maxRank, RANK[net.links[li].kind] ?? 1); }
    j.deg = new Set(j.links).size;
  }
  const degree = (ji) => J[ji].deg;
  const halfW = (ji, except) => { let m = 0; for (const li of J[ji].links) if (li !== except) m = Math.max(m, net.links[li].width / 2); return m; };
  net.links.forEach((l, li) => {
    const n = l.pts.length / 2;
    if (n < 2) return;
    const total = l.lf + l.lb;
    if (!total) return;
    // parking strips (pkR / pkL, right / left of the pts direction) take the kerb side of the carriageway: the
    // lanes share what is left, centred on it (narrow residential streets with parking: lanes down to 2 m)
    const pkR = l.pkR || 0, pkL = l.pkL || 0, c0 = (pkL - pkR) / 2;
    const lw = Math.max(pkR || pkL ? 2.0 : 2.5, Math.min(3.4, (l.width - pkR - pkL) / total));
    let len = 0;
    for (let i = 1; i < n; i++) len += Math.hypot(l.pts[2 * i] - l.pts[2 * i - 2], l.pts[2 * i + 1] - l.pts[2 * i - 1]);
    for (const dir of [1, -1]) {
      const nl = dir > 0 ? l.lf : l.lb;
      if (!nl) continue;
      const pts = dir > 0 ? l.pts : reversePts(l.pts);
      const ys = l.ys ? (dir > 0 ? l.ys : [...l.ys].reverse()) : null;
      const from = dir > 0 ? l.a : l.b, to = dir > 0 ? l.b : l.a;
      // (w19: a car does not drive up to the last metre of a dead end: it stood before the door of the station at the end of the Passage des Saugettes)
      const back = (ji) => (degree(ji) >= 3 ? halfW(ji, li) + 1.2 : degree(ji) === 1 && Math.abs(J[ji].x) < 1230 && Math.abs(J[ji].z) < 1480 ? 12 : 0);
      const t0 = Math.min(0.35 * len, back(from)), t1 = Math.min(0.35 * len, back(to));
      const busLane = nl > 1 && !!(l.flags & (dir > 0 ? LINK_FLAGS.busLane : LINK_FLAGS.busLaneBack));
      for (let k = 0; k < nl; k++) {
        // k = 0: rightmost lane
        let off;
        if (l.at?.[dir > 0 ? 0 : 1]?.length === nl) off = l.at[dir > 0 ? 0 : 1][k];      // where they are painted (pipeline/traffic/lanes.py)
        else if (l.lb === 0 || l.lf === 0) off = (nl * lw) / 2 - (k + 0.5) * lw + (dir > 0 ? c0 : -c0);
        // two-way: the divider sits where the lane counts put it (1 + 3 lanes on 13 m: 3.25 m right of the
        // centreline), so the outer lanes of the wider side stay on the carriageway
        else off = ((dir > 0 ? l.lb : l.lf) - nl) * lw / 2 + Math.max(0.95, (nl - k - 0.5) * lw) + (dir > 0 ? c0 : -c0);
        const knots = l.bend?.[dir > 0 ? 0 : 1]?.[k], q = knots ? withKnots(pts, ys, knots) : null;      // (w20: aside where the street gets narrower or something stands there)
        const [xs0, zs0] = q ? offsetPolyline(q.pts, q.by.map((v) => v + off)) : offsetPolyline(pts, off);
          // (at a small roundabout a lane begins and ends on its outer circle, where the give-way teeth are)
        const r0 = J[from].round ? outside(xs0, zs0, J[from].round) : t0, r1 = J[to].round ? outside([...xs0].reverse(), [...zs0].reverse(), J[to].round) : t1;
        const [xs, zs, yy] = trimPolyline(xs0, zs0, q ? q.ys : ys, r0, r1, J[from].round || J[to].round ? 0.5 : 1);
        const el = makeEl(xs, zs, yy, {
          type: 'lane', id: lanes.length, link: li, dir, k, nl, off, from, to, kind: l.kind, rank: RANK[l.kind] ?? 1,
          speed: l.speed, bus: !!(l.flags & LINK_FLAGS.bus), t0: r0, half: l.width / 2,
          busOnly: !!(l.flags & LINK_FLAGS.busOnly) || (dir < 0 && !!(l.flags & LINK_FLAGS.contraBus)) || (k === 0 && busLane),
          first: busLane ? 1 : 0,       // the rightmost lane cars may use
          dest: !!(l.flags & LINK_FLAGS.destination), conns: new Map(),
          // how far left a car may swing out to pass the bike: into the opposite / next lane, else only within
          // its own lane (parked cars keep placement.js laneClearance from every lane centreline)
          passRoom: (l.lf && l.lb) || k < nl - 1 ? 1.6 : 0.3,
          against: null, claims: null, askedAt: -Infinity, asker: null,        // (streets where only one car fits, below)
        });
        curveLimits(el, l.speed);
        let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
        for (let i = 0; i < xs.length; i++) { minX = Math.min(minX, xs[i]); maxX = Math.max(maxX, xs[i]); minZ = Math.min(minZ, zs[i]); maxZ = Math.max(maxZ, zs[i]); }
        el.cx = (minX + maxX) / 2; el.cz = (minZ + maxZ) / 2; el.r = Math.hypot(maxX - minX, maxZ - minZ) / 2;
        lanes.push(el);
        J[from].outLanes.push(el.id);
        J[to].inLanes.push(el.id);
      }
    }
  });
  easeJoins(lanes, J);
  // streets where only one car fits: each lane knows those the other way and who has a claim on it
  const both = new Map();
  for (const el of lanes) { if (!both.has(el.link)) both.set(el.link, [[], []]); both.get(el.link)[el.dir > 0 ? 0 : 1].push(el); }
  const single = new Set(), byBus = new Set();
  for (const [li, [f, b]] of both) {
    if (!f.length || !b.length) continue;
    // (as they lie beside each other, and where they lead aside round parked cars; there the curves need a little tolerance)
    const off = Math.min(...f.map((e) => e.off)) + Math.min(...b.map((e) => e.off)), near = net.links[li].bend ? Math.min(...f.flatMap((e) => b.map((o) => nearest(e, o)))) + 0.15 : off;
    if (Math.min(off, near) < PASS) single.add(li);
    else if (net.links[li].flags & LINK_FLAGS.bus && Math.min(off, near) < PASS_BUS) { single.add(li); byBus.add(li); }     // (w20: two cars do get past each other there)
  }
  // (a piece of street too short to stop in belongs to the narrow one behind it: who drives into it cannot wait there)
  for (const li of [...single]) for (const j of [net.links[li].a, net.links[li].b]) for (const o of J[j].links) {
    const [f, b] = both.get(o) ?? [[], []];
    if (f.length && b.length && f[0].len < SHORT) single.add(o);
  }
  for (const li of single) {
    const [f, b] = both.get(li);
    for (const e of f) { e.against = b; e.claims = new Set(); e.forBus = byBus.has(li); }
    for (const e of b) { e.against = f; e.claims = new Set(); e.forBus = byBus.has(li); }
  }
  // merges: an out lane fed by several in lanes at a 2-way junction (lanes 2 → 1) needs the junction rule too
  for (const j of J) {
    const outByLink = new Map();
    for (const o of j.outLanes) outByLink.set(lanes[o].link, (outByLink.get(lanes[o].link) || 0) + 1);
    const inByLink = new Map();
    for (const i of j.inLanes) inByLink.set(lanes[i].link, (inByLink.get(lanes[i].link) || 0) + 1);
    j.merge = false;
    for (const [li, n] of inByLink) for (const [lo, m] of outByLink) if (li !== lo && n > m) j.merge = true;
  }
  return { lanes, junctions: J };
}
/** How near two lanes come to each other, m */
function nearest(A, B) {
  let d = Infinity;
  for (const [p, q] of [[A.pts, B.pts], [B.pts, A.pts]]) for (let i = 0; i < p.length; i += 2) for (let k = 0; k + 3 < q.length; k += 2) {
    const dx = q[k + 2] - q[k], dz = q[k + 3] - q[k + 1], t = Math.max(0, Math.min(1, ((p[i] - q[k]) * dx + (p[i + 1] - q[k + 1]) * dz) / (dx * dx + dz * dz || 1)));
    d = Math.min(d, Math.hypot(p[i] - q[k] - dx * t, p[i + 1] - q[k + 1] - dz * t));
  }
  return d;
}
function reversePts(p) { const o = []; for (let i = p.length / 2 - 1; i >= 0; i--) o.push(p[2 * i], p[2 * i + 1]); return o; }

/** Does nobody turn from one lane into another whose direction differs by this (dot product)? More than about 127 degrees; round a roundabout one gets everywhere. */
export const tooSharp = (j, dot) => !j.round && dot < -0.6;

/**
 * The way through a small roundabout, from the end of a lane to the start of the next, the dome always on the left: a curve on to the ring, along it
 * (seen from above against the clock), a curve off it. → { xs, zs, exit: m along it where it begins to leave, a: where round the middle it begins, turn: how far it goes, rad }. Who takes the first exit does not reach the ring.
 */
const LEAD = 0.85;       // rad round the middle that the curve on to the ring takes, and the one off it
export function roundWay({ x, z, r, ring, out }, [ax, az, tax, taz], [bx, bz, tbx, tbz]) {
  const TAU = 2 * Math.PI, a = Math.atan2(az - z, ax - x), da = Math.hypot(ax - x, az - z), db = Math.hypot(bx - x, bz - z);
  const turn = (((a - Math.atan2(bz - z, bx - x)) % TAU) + TAU) % TAU, f = Math.min(1, turn / (2 * LEAD)), R = ring + (1 - f) * (Math.min(da, db, out) - ring);
  const xs = [ax], zs = [az], on = a - LEAD * f, off = a - turn + LEAD * f;
  const curve = (x0, z0, ux, uz, x1, z1, vx, vz) => {
    const d = 0.4 * Math.hypot(x1 - x0, z1 - z0);
    for (let k = 1; k <= 6; k++) {
      const t = k / 6, u = 1 - t, A = u * u * u, B = 3 * u * u * t, C = 3 * u * t * t, D = t * t * t;
      xs.push(A * x0 + B * (x0 + ux * d) + C * (x1 - vx * d) + D * x1); zs.push(A * z0 + B * (z0 + uz * d) + C * (z1 - vz * d) + D * z1);
    }
  };
  const at = (w) => [x + R * Math.cos(w), z + R * Math.sin(w), Math.sin(w), -Math.cos(w)];
  curve(ax, az, tax, taz, ...at(on));
  for (let k = 1, n = Math.ceil((on - off) / 0.25 - 1e-6); k <= n; k++) { const p = at(on + ((off - on) * k) / n); xs.push(p[0]); zs.push(p[1]); }
  const [ox, oz, vx, vz] = at(off);
  curve(ox, oz, vx, vz, bx, bz, tbx, tbz);
  const [X, Z] = smooth(xs, zs, [tax, taz, tbx, tbz], x, z, Math.min(R, ring));
  let exit = 0;                 // (from where it begins to leave: where the next `LEAD` round the middle are the last)
  for (let i = 1, w = 0; i < X.length; i++) {
    w += ((Math.atan2(Z[i - 1] - z, X[i - 1] - x) - Math.atan2(Z[i] - z, X[i] - x)) % TAU + 1.5 * TAU) % TAU - TAU / 2;
    if (w > turn - LEAD) break;
    exit += Math.hypot(X[i] - X[i - 1], Z[i] - Z[i - 1]);
  }
  return { xs: X, zs: Z, exit: f < 1 ? 0 : exit, a, turn };
}
/** The same way with its bends evened out, a point about every metre: ends and directions there stay, and it keeps `r` m off the middle (x, z). */
function smooth(xs, zs, [tax, taz, tbx, tbz], x, z, r) {
  const cum = [0];
  for (let i = 1; i < xs.length; i++) cum.push(cum[i - 1] + Math.hypot(xs[i] - xs[i - 1], zs[i] - zs[i - 1]));
  const L = cum[cum.length - 1], n = Math.max(6, Math.round(L)), h = L / n, X = [xs[0] - tax * h], Z = [zs[0] - taz * h];
  for (let i = 0, k = 1; i <= n; i++) {
    while (k < cum.length - 1 && cum[k] < i * h) k++;
    const t = (i * h - cum[k - 1]) / (cum[k] - cum[k - 1] || 1);
    X.push(xs[k - 1] + (xs[k] - xs[k - 1]) * t); Z.push(zs[k - 1] + (zs[k] - zs[k - 1]) * t);
  }
  const m = X.length - 1;
  X.push(X[m] + tbx * h); Z.push(Z[m] + tbz * h);
  for (let turn = 0; turn < 60; turn++) for (let i = 2; i < m; i++) {
    for (const P of [X, Z]) P[i] += 0.8 * (0.85 * (4 * (P[i - 1] + P[i + 1]) - P[i - 2] - P[i + 2]) / 6 + 0.15 * (P[i - 1] + P[i + 1]) / 2 - P[i]);
    const d = Math.hypot(X[i] - x, Z[i] - z);
    if (d < r && d > 0.1) { X[i] = x + ((X[i] - x) * r) / d; Z[i] = z + ((Z[i] - z) * r) / d; }
  }
  return [X.slice(1, m + 1), Z.slice(1, m + 1)];
}

let connUid = 0;
/** Bézier connector across junction j from the end of lane A to the start of lane B (cached on A). */
export function connector(net, A, B) {
  let c = A.conns.get(B.id);
  if (c) return c;
  const n = A.pts.length / 2;
  const ax = A.pts[2 * n - 2], az = A.pts[2 * n - 1], bx = B.pts[0], bz = B.pts[1];
  const p = {};
  elPoint(A, A.len, p); const tax = p.dx, taz = p.dz;
  elPoint(B, 0, p); const tbx = p.dx, tbz = p.dz;
  const j = net.junctions[A.to], way = j.round ? roundWay(j.round, [ax, az, tax, taz], [bx, bz, tbx, tbz]) : null;
  const xs = way?.xs ?? [], zs = way?.zs ?? [];
  // turns: run straight on to the tangent intersection and turn on a kerb-sized arc there (right ~6 m, left
  // ~11 m) instead of one wide curve from the trimmed lane ends, which cut across kerb corners and islands
  // at wide junctions (QA slopes-w11-11, ouchy-w11-08)
  let sx = ax, sz = az, ex = bx, ez = bz, tang = 0;
  if (!way) {
    const cr = tax * tbz - taz * tbx, dot = tax * tbx + taz * tbz, ang = Math.acos(Math.max(-1, Math.min(1, dot)));
    if (ang > 0.35 && ang < 2.6 && Math.abs(cr) > 1e-3) {
      // P = A + tA·s = B − tB·u
      const wx = bx - ax, wz = bz - az, sP = (wx * tbz - wz * tbx) / cr, uP = (wx * taz - wz * tax) / cr;
      const R = cr > 0 ? 6 : 11, tau = R * Math.tan(ang / 2);
      if (sP > tau + 0.5 && uP > tau + 0.5 && sP < 40 && uP < 40) {
        sx = ax + tax * (sP - tau); sz = az + taz * (sP - tau);
        ex = bx - tbx * (uP - tau); ez = bz - tbz * (uP - tau);
        tang = (4 / 3) * Math.tan(ang / 4) * R; // cubic control length of a circular arc
        xs.push(ax); zs.push(az);
      }
    }
  }
  const chord = Math.hypot(ex - sx, ez - sz);
  const d = tang || Math.max(Math.min(0.5, chord * 0.6), chord * 0.42);
  const steps = Math.max(2, Math.min(8, Math.ceil(chord / 2.5)));
  for (let i = 0; !way && i <= steps; i++) {
    const t = i / steps, u = 1 - t;
    const c1x = sx + tax * d, c1z = sz + taz * d, c2x = ex - tbx * d, c2z = ez - tbz * d;
    xs.push(u * u * u * sx + 3 * u * u * t * c1x + 3 * u * t * t * c2x + t * t * t * ex);
    zs.push(u * u * u * sz + 3 * u * u * t * c1z + 3 * u * t * t * c2z + t * t * t * ez);
  }
  if (tang) { xs.push(bx); zs.push(bz); }
  const yA = A.ys ? A.ys[A.ys.length - 1] : NaN, yB = B.ys ? B.ys[0] : NaN;
  const ys = Number.isFinite(yA) || Number.isFinite(yB) ? xs.map((_, i) => {
    const t = i / (xs.length - 1), a = Number.isFinite(yA) ? yA : yB, b = Number.isFinite(yB) ? yB : yA;
    return a + (b - a) * t;
  }) : null;
  c = makeEl(xs, zs, ys, { uid: ++connUid, type: 'conn', from: A.id, to: B.id, junction: A.to, rank: A.rank, speed: Math.min(A.speed, B.speed) });
  // turn speed from the heading change over the connector length
  const ang = Math.acos(Math.max(-1, Math.min(1, tax * tbx + taz * tbz)));
  const R = ang > 0.05 ? c.len / ang : 1e3;
  c.turn = Math.sign(tax * tbz - taz * tbx) * ang; // > 0: right turn (x east, z south)
  if (way) { c.exit = way.exit; c.a = way.a; c.turnRound = way.turn; }
  const v = Math.max(2.5, Math.min(c.speed, Math.sqrt(A_LAT * (way ? j.round.ring : R))));
  c.vmax.fill(v);
  A.conns.set(B.id, c);
  (B.inConns ||= []).push(c);
  return c;
}

/**
 * Match traffic-light heads to the lanes they control: the head faces the oncoming driver (its heading points
 * back along the lane), stands within 22 m of the lane end (near-side or far-side head) and 12 m to the side.
 * Sets el.sig = { axis, offset } on matched lanes; returns the count.
 */
export function attachSignals(lanes, heads) {
  let n = 0;
  for (const el of lanes) {
    if (el.type !== 'lane' || el.len < 4) continue;
    const m = el.cum.length;
    const ex = el.pts[2 * m - 2], ez = el.pts[2 * m - 1];
    let dx = ex - el.pts[2 * m - 4], dz = ez - el.pts[2 * m - 3];
    const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    let best = null, bestScore = Infinity;
    for (const h of heads) {
      const fx = Math.sin(h.heading), fz = -Math.cos(h.heading);
      if (fx * dx + fz * dz > -0.6) continue;                 // must face the driver
      const ax = h.x - ex, az = h.z - ez;
      const along = ax * dx + az * dz, lat = -ax * dz + az * dx;
      if (along < -10 || along > 22 || Math.abs(lat) > 12) continue;
      const score = Math.abs(along) + Math.abs(lat) * 0.5;
      if (score < bestScore) { bestScore = score; best = h; }
    }
    if (best) { el.sig = { axis: best.axis, offset: best.offset }; n++; }
  }
  return n;
}

// ------------------------------------------------------------------ simulation
export function createTraffic(net, opts = {}) {
  const { lanes, junctions } = buildLanes(net);
  const signalState = opts.signalState ?? null;
  const useCarGuard = opts.carGuard !== false; // tools: measure without it
  const signalTime = opts.signalTime ?? (() => time);
  const signalLanes = opts.signals && signalState ? attachSignals(lanes, opts.signals) : 0;
  const rand = rngOf(opts.seed ?? 7);
  const heightAt = opts.heightAt ?? (() => 0);
  const roadAt = opts.roadAt ?? heightAt;       // (x, z, cx, cz): the drawn road at a wheel, seen from the middle of the lane (roads/drape.js streetGround)
  const maxCars = opts.maxCars ?? 150;
  const maxBuses = opts.maxBuses ?? 5;
  const V_SCHED = 4.2; // timetable speed along a line incl. stops (m/s ≈ 15 km/h)
  // ---- tl lines: runs of lanes (rightmost lane of each hop)
  const laneOf = new Map();
  for (const el of lanes) if (el.k === 0) laneOf.set(el.link * 2 + (el.dir > 0 ? 1 : 0), el);
  const runs = [];
  for (const line of opts.lines || []) {
    let cur = null;
    const flush = () => { if (cur && cur.len > 200) runs.push(cur); cur = null; };
    line.hops.forEach(([li, d], hi) => {
      const el = laneOf.get(li * 2 + (d > 0 ? 1 : 0));
      if (!el) { flush(); return; }
      if (cur && lanes[cur.lanes[cur.lanes.length - 1]].to !== el.from) flush();
      if (!cur) cur = { line, lanes: [], cum: [], hopIdx: [], len: 0, stops: [], id: runs.length + 1000 * (hi + 1) };
      cur.hopIdx.push(hi);
      cur.cum.push(cur.len);
      cur.lanes.push(el.id);
      cur.len += el.len + 6; // + connector
    });
    flush();
  }
  runs.forEach((r, i) => {
    r.id = i;
    const byHop = new Map(r.hopIdx.map((h, k) => [h, k]));
    for (const st of r.line.stops) {
      const k = byHop.get(st.hop);
      if (k === undefined) continue;
      const el = lanes[r.lanes[k]];
      const s = Math.max(14, Math.min(el.len - 2, st.s - (el.t0 || 0)));
      if (el.len < 16) continue;
      r.stops.push({ k, s, name: st.name, at: r.cum[k] + s });
    }
    r.stops.sort((a, b) => a.at - b.at);
    // timetable phase per run: hashed (xorshift's first outputs from small seeds are tiny, which put every
    // line in phase and bunched the buses at the run starts)
    let h = Math.imul((i + 1) ^ 0x5bd1e995, 0x9e3779b1); h ^= h >>> 15; h = Math.imul(h, 0x85ebca77); h ^= h >>> 13;
    r.offset = ((h >>> 0) / 4294967296) * r.line.headway;
  });
  const blockedSlot = new Map(); // `${run}:${k}` -> time until which that timetable slot stays virtual
  let R = opts.radius ?? 330;
  let candR = R;
  const cars = [];
  let nextId = 1, time = 0, warm = false;
  const lastView = { x: Infinity, z: Infinity };
  const tmp = {}, tmp2 = {};
  let candidates = [], candW = [], candBus = [], candBusW = [], candAt = { x: 1e9, z: 1e9 }, most = maxCars;
  const stats = { spawned: 0, despawned: 0, deadEnd: 0, ghosted: 0, playerBrakes: 0, signalLanes, redStops: 0 };

  function refreshCandidates(cx, cz) {
    candidates = []; candW = []; candBus = []; candBusW = [];
    let room = 0;
    for (const el of lanes) {
      if (Math.hypot(el.cx - cx, el.cz - cz) - el.r > R || el.len < 12) continue;
      if (!el.busOnly) {
        const w = (SPAWN_W[el.kind] ?? 0.3) * (el.dest ? 0.2 : 1), p = el.pts;
        candidates.push(el); candW.push(el.len * w);
        for (let i = 3; i < p.length; i += 2) if (Math.hypot((p[i - 3] + p[i - 1]) / 2 - cx, (p[i - 2] + p[i]) / 2 - cz) < R) room += Math.hypot(p[i - 1] - p[i - 3], p[i] - p[i - 2]) * w;
      }
      if (el.bus && el.len > 30) { candBus.push(el); candBusW.push(el.len * (RANK[el.kind] ?? 1)); }
    }
    candAt = { x: cx, z: cz };
    most = Math.min(maxCars, Math.max(8, Math.round(room / ROOM)));
  }

  /** next element after lane `el` for car `car` (connector to a chosen out lane), or null at a dead end */
  function chooseNext(car, el) {
    const j = junctions[el.to];
    if (car.route) {
      const r = car.route.run, k = car.route.planned + 1;
      if (k >= r.lanes.length) return null;
      const o = lanes[r.lanes[k]];
      if (o.from !== el.to) return null;
      car.route.planned = k;
      return [connector(net, el, o), o];
    }
    const opts2 = [], w = [];
    elPoint(el, el.len, tmp);
    const hx = tmp.dx, hz = tmp.dz;
    for (const oid of j.outLanes) {
      const o = lanes[oid];
      if (o.link === el.link && o.dir !== el.dir) continue; // no U-turn
      if (o.busOnly && !car.bus || o === car.not) continue;
      elPoint(o, 0, tmp2);
      const dot = hx * tmp2.dx + hz * tmp2.dz;
      if (tooSharp(j, dot)) continue;
      const cross = hx * tmp2.dz - hz * tmp2.dx; // > 0 right
      // lane discipline: right turns from/to the rightmost lane, left turns to the leftmost
      const turnRight = cross > 0.35, turnLeft = cross < -0.35;
      const first = car.bus ? 0 : o.first;
      if (turnRight && o.k !== first) continue;
      if (turnLeft && o.k !== o.nl - 1) continue;
      if (!turnRight && !turnLeft && o.k !== Math.min(Math.max(el.k - (car.bus ? 0 : el.first), 0) + first, o.nl - 1)) continue;
      let wt = (dot > 0.8 ? 3 : 1) * (0.5 + (RANK[o.kind] ?? 1)) * (o.dest ? 0.15 : 1);
      if (car.bus) wt *= o.bus ? 20 : 0.02;
      if (o.against && !clear(o, car)) wt *= 0.1;
      opts2.push(o); w.push(wt);
    }
    if (!opts2.length) return null;
    const o = opts2[pickW(rand, w)];
    return [connector(net, el, o), o];
  }

  /** adds the next connector and lane to the car's way; false where it ends */
  function planOne(car) {
    const last = car.els[car.els.length - 1];
    if (last.type !== 'lane' || last === car.deadEnd) return false;
    const nx = chooseNext(car, last);
    if (!nx) { car.deadEnd = last; return false; }
    car.els.push(nx[0], nx[1]);
    if (car.route) car.elK.push(-1, car.route.planned);
    return true;
  }
  function plan(car) {
    // make sure there are at least 2 elements after the current one
    while (car.els.length - car.ci < 3 && planOne(car)) { /* on */ }
  }

  // ---- streets where only one car fits (el.against): a car takes them piece by piece, each once nobody has it the other way, together with those that follow
  // it. (w20: before, it took the whole row at the first piece, and the other end stood empty for the half minute it needed to get there.) The rest of its row
  // stays known (car.row): nobody takes a piece if that would make two or more of them wait for each other
  /** do these two not get past each other in the street of lane el? */
  const clash = (el, a, b) => a !== b && (!el.forBus || a.bus || b.bus);
  const clear = (el, car) => { for (const o of el.against) for (const c of o.claims) if (clash(el, car, c)) return false; return true; };
  const waitsFor = (c, car, mine, seen) => {
    if (seen.has(c)) return false;
    seen.add(c);
    for (const w of c.row) for (const o of w.against) {
      if (mine.includes(o) && clash(w, c, car)) return true;
      for (const q of o.claims) if (clash(w, c, q) && waitsFor(q, car, mine, seen)) return true;
    }
    return false;
  };
  /** the row of such streets that begins with element i of the car's way (a lane) */
  function rowFrom(car, i) {
    const row = [];
    for (let k = i; row.length < 12; k += 2) {
      if (k >= car.els.length && !planOne(car)) break;
      if (!car.els[k].against) break;
      row.push(car.els[k]);
    }
    return row;
  }
  /** it waits for that row, for all of it: those who drive only the farther ones towards it have to know too */
  function ask(car, row) {
    car.wish = row;
    car.since = Math.min(car.since, time);
    for (const e of row) if (!(time - e.askedAt < ASKED) || car.since <= e.asker.since) { e.asker = car; e.askedAt = time; }        // (who has waited longest)
    return false;
  }
  /** the car asks for its row from element i on */
  function claim(car, i) {
    const row = rowFrom(car, i);
    let n = 1; while (n < row.length && row[n - 1].len < SHORT) n++;      // so many now: the last one long enough to wait in for the next
    // someone has waited longer, and we would come its way: it is its turn, unless it needs the piece we stand in
    const since = Math.min(car.since, time);
    const turn = row.some((e) => e.against.some(({ askedAt, asker }) => time - askedAt < ASKED && asker.since < Math.min(since, time - 6) && clash(e, car, asker)
      && !car.claims?.some((c) => c.against.some((w) => asker.wish.includes(w)))));
    const mine = car.claims ? [...car.claims, ...row.slice(0, n)] : row.slice(0, n), seen = new Set([car]);
    if (turn || row.some((e, k) => e.against.some((o) => { for (const c of o.claims) if (clash(e, car, c) && (k < n || waitsFor(c, car, mine, seen))) return true; return false; }))) return ask(car, row);
    for (const e of row.slice(0, n)) { e.claims.add(car); e.askedAt = -Infinity; }
    (car.claims ||= []).push(...row.slice(0, n));
    car.row = row;
    return true;
  }
  /** it gives back the streets it has left (all: every one of them) */
  function giveBack(car, all) {
    car.claims = car.claims.filter((e) => {
      if (!all && car.els.indexOf(e, Math.max(0, car.ci - 1)) >= 0) return true;     // (until its tail is out of it)
      e.claims.delete(car);
      return false;
    });
    if (!car.claims.length) car.claims = car.row = null;
  }

  function insertSorted(el, car) {
    const a = el.cars;
    let i = a.length;
    while (i > 0 && a[i - 1].s > car.s) i--;
    a.splice(i, 0, car);
  }
  function removeFrom(el, car) { const i = el.cars.indexOf(car); if (i >= 0) el.cars.splice(i, 1); }

  function spawn(el, s, bus = false, route = null) {
    const type = route ? route.run.line.type : bus ? BUS : pickW(rand, TYPE_WEIGHTS);
    const T = TYPES[type];
    const front = T.WB / 2 + T.FO, rear = T.L - front;
    if (s - rear < 1 || s + front > el.len - 1) return null;
    for (const o of el.cars) if (Math.abs(o.s - s) < (o.L + T.L) / 2 + 10) return null;
    elPoint(el, s, tmp2);
    for (const o of cars) if (Math.abs(o.x - tmp2.x) < 40 && Math.hypot(o.x - tmp2.x, o.z - tmp2.z) < (o.L + T.L) / 2 + 6) return null;
    const car = {
      id: nextId++, type, colour: bus ? 0 : pickW(rand, COLOUR_WEIGHTS), bus, T, L: T.L, front, rear,
      els: [el], ci: 0, s, v: Math.min(el.speed * 0.8, el.vmax[0]), a: 0, drive: 0.88 + 0.2 * rand(), wait: 0, braking: false,
      reserved: -1, resConn: null, ahead: null, releaseAt: -1, deadEnd: null, guardT: 0, lat: 0, yielding: false, x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0, steer: 0, wheelRot: rand() * 6, dist: 0,
      // bus trailing sections: [{ x, y, z, h, p }], timetable slot, stops
      secs: bus ? (BUS_SECTIONS[type] || []).slice(1).map(() => ({ x: 0, y: 0, z: 0, h: 0, p: 0 })) : null,
      route, elK: null, dwell: 0, dwellT: 0, doors: false, stopIdx: 0,
      claims: null, row: null, wish: null, since: Infinity, shut: 0, not: null,              // the narrow streets it holds, s it has waited for one, the one it turned away from
    };
    if (route) {
      car.elK = [route.k];
      route.planned = route.k;
      // next stop: first one ahead of the spawn point
      const at = route.run.cum[route.k] + s;
      car.stopIdx = route.run.stops.findIndex((st) => st.at > at + 2);
      if (car.stopIdx < 0) car.stopIdx = route.run.stops.length;
    }
    if (el.against && !claim(car, 0)) return null;
    insertSorted(el, car);
    plan(car);
    cars.push(car);
    stats.spawned++;
    pose(car);
    return car;
  }

  /** a car on the opposite lane of the same link within 45 m ahead (no overtaking then) */
  function oncoming(car, el) {
    const l = net.links[el.link];
    if (!l.lf || !l.lb) return false; // one-way: the other lanes go our way
    for (const o of cars) {
      if (o === car) continue;
      const oe = o.els[o.ci];
      const dx = o.x - car.x, dz = o.z - car.z;
      if (dx * dx + dz * dz > 60 * 60) continue;
      const fwd = dx * Math.sin(car.heading) - dz * Math.cos(car.heading);
      const opp = Math.cos(o.heading - car.heading) < -0.3;
      if (opp && fwd > -5 && (oe.link === el.link || oe.type === 'conn')) return true;
    }
    return false;
  }

  function despawn(car) {
    if (car.route) blockedSlot.set(car.route.key, time + 150);
    for (const el of car.els) removeFrom(el, car);
    if (car.reserved >= 0) release(car);
    if (car.ahead) giveUp(car);
    if (car.claims) giveBack(car, true);
    const i = cars.indexOf(car);
    if (i >= 0) cars.splice(i, 1);
    stats.despawned++;
  }

  function release(car) {
    const j = junctions[car.reserved];
    const n = (j.active.get(car.resConn) || 1) - 1;
    if (n > 0) j.active.set(car.resConn, n); else j.active.delete(car.resConn);
    j.inside.delete(car);
    car.reserved = -1; car.resConn = null; car.releaseAt = -1;
  }

  function reserve(car, c) {
    const j = junctions[c.junction];
    j.active.set(c, (j.active.get(c) || 0) + 1); j.inside.add(car);
    car.reserved = c.junction; car.resConn = c; car.ahead = null;
    if (j.prio === c) j.prio = null;
  }

  /** Who has waited for some seconds is let in next. (A ring has to empty first before a long bus fits in.) */
  function waits(car, j, c, dt) {
    car.wait += dt;
    if (j.round && lanes[c.from].cars.length && lanes[c.from].cars[lanes[c.from].cars.length - 1] !== car) return;       // (only the first of them)
    if (car.wait > (j.round && !car.bus ? 10 : 5) && (!j.prio || time > j.prioUntil)) { j.prio = c; j.prioUntil = time + (j.round ? 9 : 3); }
  }

  /** The place on a roundabout that a car has got from before the short lane leading there (`ahead`) */
  function giveUp(car) { junctions[car.ahead.junction].inside.delete(car); car.ahead = null; }

  /**
   * The same at a small roundabout (w19): who is on it goes first. A car drives in when nobody who will pass its entry is less than about three seconds away
   * from there, the ring is not full, and its exit has room for it and for those on their way there. (By the rule of the crossroads four of them locked the ring.)
   */
  function mayGoRound(j, c, car) {
    const queue = lanes[c.from].cars;
    if (queue.length && queue[queue.length - 1] !== car) return false;       // (the first of those who wait)
    if (car.ahead === c) return true;
    const { x, z, ring } = j.round, TAU = 2 * Math.PI, B = lanes[c.to], back = (w) => ((w % TAU) + TAU) % TAU;
    if (j.prio && time < j.prioUntil && j.prio.from !== c.from) return false;
    let sum = car.L, room = B.cars.length ? B.cars[0].s - B.cars[0].rear : B.len;
    for (const o of j.inside) {
      const q = o.ahead?.junction === c.junction ? o.ahead : o.resConn, el = o.els[o.ci];
      sum += o.L + 2;
      if (el !== q && el.id !== q.from && q !== o.ahead) continue;           // (it is out already but for its tail)
      if (q.to === c.to) room -= o.L + 2;
      const w = el === q ? Math.atan2(o.z - z, o.x - x) : q.a, here = back(w - c.a), left = back(w - q.a + q.turnRound);
      if (here < left && here * ring < 5 + 3 * Math.max(o.v, 2)) return false;
    }
    if (j.inside.size && sum > 0.65 * TAU * ring) return false;
    return !(B.len > car.L + 8 && room < car.L + 2.5 && !(B.cars.length && B.cars[0].v > 3));
  }

  /** can a car take connector c through junction j now? (no conflicting movement inside, priority waiter respected) */
  function canEnter(j, c, car) {
    if (j.round) return mayGoRound(j, c, car);
    for (const a of j.active.keys()) if (a !== c && conflicts(a, c)) return false;
    if (j.prio && time < j.prioUntil && j.prio !== c && conflicts(j.prio, c)) return false;
    // don't block the box: room for the whole car after the junction
    const B = lanes[c.to];
    let room = B.cars.length ? B.cars[0].s - B.cars[0].rear : B.len;
    for (const o of c.cars) room -= o.L + 2;
    if (B.len > car.L + 8 && room < car.L + 2.5 && !(B.cars.length && B.cars[0].v > 3)) return false;
    return true;
  }
  const conflictCache = new Map();
  function conflicts(a, b) {
    const key = a.uid < b.uid ? `${a.uid}|${b.uid}` : `${b.uid}|${a.uid}`;
    let r = conflictCache.get(key);
    if (r === undefined) { r = a.to === b.to || a.from === b.from || polyClose(a, b, 2.2); conflictCache.set(key, r); }
    return r;
  }

  /** point at path distance d from the current element start (walks the element list both ways) */
  function pathPoint(car, d, out) {
    let i = car.ci;
    while (d < 0 && i > 0) { i--; d += car.els[i].len; }
    while (d > car.els[i].len && i < car.els.length - 1) { d -= car.els[i].len; i++; }
    const el = car.els[i];
    if (d < 0 || d > el.len) {
      // beyond the known path: extrapolate along the end tangent
      const e = d < 0 ? 0 : el.len;
      elPoint(el, e, out);
      const k = d - e;
      out.x += out.dx * k; out.z += out.dz * k;
    } else elPoint(el, d, out);
    out.ground = !Number.isFinite(out.y);     // else on a deck or in a tunnel, whose lanes carry their own height
    if (out.ground) out.y = heightAt(out.x, out.z);
    return out;
  }
  /** Sideways lean on a cross slope, so the uphill wheels don't sink into the road (right side up > 0). */
  function rollAt(x, z, h) {
    const rx = Math.cos(h) * ROLL_HALF, rz = Math.sin(h) * ROLL_HALF;
    return Math.max(-0.2, Math.min(0.2, Math.atan2(roadAt(x + rx, z + rz, x, z) - roadAt(x - rx, z - rz, x, z), 2 * ROLL_HALF)));
  }
  /** Lays a car on its four wheels: where the cross slope changes along its length one height per axle and the lean in the middle let a wheel
   *  sink up to 0.4 m into the road (w19). pF, pR: the middles of its axles, (ux, uz) its direction. */
  function onWheels(car, ux, uz, base) {
    const rx = -uz * ROLL_HALF, rz = ux * ROLL_HALF;
    const ox = -uz * car.lat, oz = ux * car.lat;             // (while it passes a bicycle it drives beside the middle of its lane)
    const at = (p, k) => roadAt(p.x + ox + k * rx, p.z + oz + k * rz, p.x + ox, p.z + oz);
    const fl = at(pF, -1), fr = at(pF, 1), rl = at(pR, -1), rr = at(pR, 1);
    car.y = (fl + fr + rl + rr) / 4;
    car.pitch = Math.atan2((fl + fr - rl - rr) / 2, base);
    car.roll = Math.max(-0.2, Math.min(0.2, Math.atan2((fr + rr - fl - rl) / 2, 2 * ROLL_HALF)));
  }

  const pF = {}, pR = {}, pJ = {}, pB = {};
  function pose(car) {
    const T = car.T;
    if (!car.bus) {
      pathPoint(car, car.s + T.WB / 2, pF);
      const steerDx = pF.dx, steerDz = pF.dz;
      pathPoint(car, car.s - T.WB / 2, pR);
      const dx = pF.x - pR.x, dz = pF.z - pR.z, l = Math.hypot(dx, dz) || 1;
      car.x = (pF.x + pR.x) / 2; car.z = (pF.z + pR.z) / 2; car.y = (pF.y + pR.y) / 2;
      car.heading = Math.atan2(dx, -dz);
      car.pitch = Math.atan2(pF.y - pR.y, l);
      const cr = (dx / l) * steerDz - (dz / l) * steerDx;
      car.steer = Math.max(-0.6, Math.min(0.6, Math.asin(Math.max(-1, Math.min(1, cr)))));
      if (car.lat) { car.x += Math.cos(car.heading) * car.lat; car.z += Math.sin(car.heading) * car.lat; car.heading -= car.lat * 0.0; }
      car.roll = 0;
      if (pF.ground && pR.ground) onWheels(car, dx / l, dz / l, l);
      return;
    }
    // bus: front section on its two axles; each trailing section hangs from the hinge behind the one before
    // (hinge in the middle of the bellows) and its single axle follows the path
    const secs = BUS_SECTIONS[car.type];
    pathPoint(car, car.s + T.WB / 2, pF);
    pathPoint(car, car.s - T.WB / 2, pR);
    let dx = pF.x - pR.x, dz = pF.z - pR.z, l = Math.hypot(dx, dz) || 1;
    car.x = (pF.x + pR.x) / 2; car.z = (pF.z + pR.z) / 2; car.y = (pF.y + pR.y) / 2;
    car.heading = Math.atan2(dx, -dz);
    car.steer = Math.max(-0.7, Math.min(0.7, Math.asin(Math.max(-1, Math.min(1, (dx / l) * pF.dz - (dz / l) * pF.dx)))));
    car.pitch = Math.asin(Math.max(-0.5, Math.min(0.5, (pF.y - pR.y) / T.WB)));   // (the path between the axles is shorter in a tight bend)
    car.roll = pF.ground && pR.ground ? rollAt(car.x, car.z, car.heading) : 0;
    let ux = dx / l, uz = dz / l;
    let ax = pR.x, az = pR.z, ay = pR.y;                       // last axle of the previous section
    let back = secs[0].L - secs[0].axles[secs[0].axles.length - 1] + BELLOWS / 2; // axle → hinge
    let sPath = car.s - T.WB / 2;
    for (let k = 1; k < secs.length; k++) {
      const sec = secs[k], o = car.secs[k - 1];
      const jx = ax - ux * back, jz = az - uz * back, jy = ay - Math.sin(k > 1 ? car.secs[k - 2].p : car.pitch) * back;
      const toAxle = BELLOWS / 2 + sec.axles[0];
      sPath -= back + toAxle;
      pathPoint(car, sPath, pB);
      dx = jx - pB.x; dz = jz - pB.z; l = Math.hypot(dx, dz) || 1;
      ux = dx / l; uz = dz / l;
      o.x = jx - ux * toAxle; o.z = jz - uz * toAxle;
      o.y = Number.isFinite(pB.y) ? pB.y : heightAt(o.x, o.z);
      o.h = Math.atan2(dx, -dz);
      o.p = Math.asin(Math.max(-0.5, Math.min(0.5, (jy - o.y) / toAxle)));   // both sections at one height in the joint (w19)
      o.r = pB.ground ? rollAt(o.x, o.z, o.h) : 0;
      ax = o.x; az = o.z; ay = o.y;
      back = sec.L - sec.axles[0] + BELLOWS / 2;
    }
  }

  /** IDM acceleration against an obstacle `gap` metres ahead moving at `vl` */
  const idm = (v, v0, gap, vl, s0 = S0) => {
    const free = 1 - Math.pow(v / Math.max(v0, 0.1), 4);
    if (gap === Infinity) return A_MAX * free;
    const ss = s0 + Math.max(0, v * T_GAP + (v * (v - vl)) / (2 * Math.sqrt(A_MAX * B_COMF)));
    return A_MAX * (free - (ss / Math.max(gap, 0.1)) ** 2);
  };

  // ---- collision radar: every vehicle body (bus sections too), the bike + chase camera, pedestrians, in a grid;
  // a car samples its own path ahead and brakes for the first body that would touch it. This catches what the
  // lane/junction rules miss (crossing connectors in big squares, long buses swinging through a junction, the
  // rider stopped in the lane, people crossing). Deadlocks: of two cars that block each other the lower id goes.
  const RG = 12, rgrid = new Map();
  let rboxes = [];
  const rput = (b) => {
    const r = Math.max(b.hl, b.hw);
    for (let ix = Math.floor((b.x - r) / RG); ix <= Math.floor((b.x + r) / RG); ix++) {
      for (let iz = Math.floor((b.z - r) / RG); iz <= Math.floor((b.z + r) / RG); iz++) {
        const k = ix * 65536 + iz;
        let a = rgrid.get(k);
        if (!a) rgrid.set(k, (a = []));
        a.push(b);
      }
    }
  };
  const box = (x, z, h, hl, hw, owner, v) => ({ x, z, dx: Math.sin(h), dz: -Math.cos(h), hl, hw, owner, v, h, _q: 0 });
  /** separating-axis test of two boxes made by box() (no allocation: it runs for every moving car) */
  const sepAxis = (a, b, tx, tz, ax, az) => {
    const ra = a.hl * Math.abs(a.dx * ax + a.dz * az) + a.hw * Math.abs(-a.dz * ax + a.dx * az);
    const rb = b.hl * Math.abs(b.dx * ax + b.dz * az) + b.hw * Math.abs(-b.dz * ax + b.dx * az);
    return Math.abs(tx * ax + tz * az) > ra + rb;
  };
  const obbOverlap = (a, b) => {
    const tx = b.x - a.x, tz = b.z - a.z;
    return !(sepAxis(a, b, tx, tz, a.dx, a.dz) || sepAxis(a, b, tx, tz, -a.dz, a.dx) || sepAxis(a, b, tx, tz, b.dx, b.dz) || sepAxis(a, b, tx, tz, -b.dz, b.dx));
  };
  const setBox = (o, x, z, h, hl, hw) => { o.x = x; o.z = z; o.dx = Math.sin(h); o.dz = -Math.cos(h); o.hl = hl; o.hw = hw; return o; };
  const gNext = box(0, 0, 0, 1, 1, null, 0), gNow = box(0, 0, 0, 1, 1, null, 0), gBike = box(0, 0, 0, 1, 1, 'player', 0);
  /**
   * Car–car guard (QA slopes-w12-03: cars clipping through cars): the body at the next position must not run
   * into another vehicle body ahead of it that it does not already touch. Returns the blocking car or null.
   * Bodies are a little narrower than the real width (rounded sides), so cars in tight opposite lanes still pass.
   */
  const gF = {}, gR = {}, gP = box(0, 0, 0, 1, 1, null, 0); // gP: the body at its next position
  /** SAT penetration depth of two boxes (> 0: overlapping by that much along the shallowest axis) */
  const depthAxis = (a, b, tx, tz, ax, az) => {
    const ra = a.hl * Math.abs(a.dx * ax + a.dz * az) + a.hw * Math.abs(-a.dz * ax + a.dx * az);
    const rb = b.hl * Math.abs(b.dx * ax + b.dz * az) + b.hw * Math.abs(-b.dz * ax + b.dx * az);
    return ra + rb - Math.abs(tx * ax + tz * az);
  };
  const depth = (a, b) => {
    const tx = b.x - a.x, tz = b.z - a.z;
    return Math.min(depthAxis(a, b, tx, tz, a.dx, a.dz), depthAxis(a, b, tx, tz, -a.dz, a.dx), depthAxis(a, b, tx, tz, b.dx, b.dz), depthAxis(a, b, tx, tz, -b.dz, b.dx));
  };
  /**
   * first vehicle (not `car`) that the step from gNow to gP (next pose; gNext = the swept box between them) runs
   * into: a body we don't touch yet that the swept box hits ahead of us, or one we touch (or that a turning body
   * swings into: a bus front section through a junction, QA slopes-w12-03) that the next pose penetrates deeper.
   * Of two that have been stuck on each other a while, the lower id goes (no deadlock).
   */
  function guardScan(car, r) {
    const hx = gNow.dx, hz = gNow.dz;
    for (let ix = Math.floor((gNext.x - r) / RG); ix <= Math.floor((gNext.x + r) / RG); ix++) {
      for (let iz = Math.floor((gNext.z - r) / RG); iz <= Math.floor((gNext.z + r) / RG); iz++) {
        const a = rgrid.get(ix * 65536 + iz);
        if (!a) continue;
        for (let k = 0; k < a.length; k++) {
          const b = a[k], o = b.owner;
          if (!o || typeof o !== 'object' || o === car) continue;
          const bw = b.hw, bl = b.hl;
          b.hw = bw - 0.08; b.hl = bl - 0.05;
          const dNow = depth(gNow, b), dNext = depth(gP, b);
          let blocked;
          if (dNow <= 0) blocked = dNext > 0 || ((b.x - gNow.x) * hx + (b.z - gNow.z) * hz > 0 && obbOverlap(gNext, b));
          else blocked = dNext > dNow + 1e-3 && !(car.guardT > 3 && car.id < o.id);
          b.hw = bw; b.hl = bl;
          if (blocked) return o;
        }
      }
    }
    return null;
  }
  function carGuard(car, stepD) {
    const T = car.T, hw = T.W / 2 - 0.08;
    // the body (a bus: its front section only; checking the trailing sections stopped buses across junctions on
    // top of cars waiting at the lane mouth: worse than their swing)
    const sh = Math.sin(car.heading), ch = Math.cos(car.heading);
    const hl = car.bus ? BUS_SECTIONS[car.type][0].L / 2 : T.L / 2;
    const off = car.bus ? T.WB / 2 + T.FO - hl : car.front - hl;
    setBox(gNow, car.x + sh * off, car.z - ch * off, car.heading, hl, hw);
    // the body where the path takes it (merging lanes converge sideways, curves turn it, a bus front swings out)
    pathPoint(car, car.s + stepD + T.WB / 2, gF); pathPoint(car, car.s + stepD - T.WB / 2, gR);
    const h = Math.atan2(gF.x - gR.x, -(gF.z - gR.z));
    const cx = (gF.x + gR.x) / 2 + Math.sin(h) * off, cz = (gF.z + gR.z) / 2 - Math.cos(h) * off;
    setBox(gP, cx, cz, h, hl, hw);
    setBox(gNext, (cx + gNow.x) / 2, (cz + gNow.z) / 2, h, hl + stepD / 2, hw); // swept: stretched back to now
    return guardScan(car, hl + stepD + 3);
  }
  /** put(x, z, heading, half length, half width, y, nose, tail) for every body of a vehicle: a car's one, the sections of a bus, longer by half the
   *  bellows at both ends (nose, tail: m of that which are air, at the ends of the bus) */
  function eachBody(c, put) {
    const T = c.T, off = c.front - T.L / 2;
    if (!c.bus) { put(c.x + Math.sin(c.heading) * off, c.z - Math.cos(c.heading) * off, c.heading, T.L / 2, T.W / 2, c.y, 0, 0); return; }
    const secs = BUS_SECTIONS[c.type], half = BELLOWS / 2, last = secs.length - 1;
    const a0 = T.WB / 2 + T.FO - secs[0].L / 2;
    put(c.x + Math.sin(c.heading) * a0, c.z - Math.cos(c.heading) * a0, c.heading, secs[0].L / 2 + half, T.W / 2, c.y, half, last ? 0 : half);
    secs.slice(1).forEach((sec, k) => {
      const o = c.secs[k], a = sec.axles[0] - sec.L / 2;
      put(o.x + Math.sin(o.h) * a, o.z - Math.cos(o.h) * a, o.h, sec.L / 2 + half, T.W / 2, o.y, 0, k + 1 < last ? 0 : half);
    });
  }
  /** The bodies of the vehicles within about r of (x, z) as CollisionWorld.moving wants them: what the bike runs into. A van is high enough to hide the rider. */
  function bodies(x, z, r) {
    const out = [];
    for (const c of cars) {
      const reach = r + (c.bus ? c.T.L : 0);
      if (Math.abs(c.x - x) > reach || Math.abs(c.z - z) > reach) continue;
      const H = c.T.H, kind = c.bus ? 'bus' : H > 2.2 ? 'van' : 'car';
      eachBody(c, (bx, bz, h, hl, hw, y, nose, tail) => {
        const dx = Math.sin(h), dz = -Math.cos(h), to = (tail - nose) / 2;
        out.push({ x: bx + dx * to, z: bz + dz * to, dx, dz, hl: hl - (nose + tail) / 2, hw, yMin: y - 0.5, yMax: y + H, vx: dx * c.v, vz: dz * c.v, kind, id: c.bus ? 'bus' : 'car', car: c.id });
      });
    }
    return out;
  }
  function buildRadar(player, others, cam) {
    rgrid.clear();
    rboxes = [];
    for (const c of cars) eachBody(c, (x, z, h, hl, hw) => rboxes.push(box(x, z, h, hl, hw, c, c.v)));
    if (player && Number.isFinite(player.x)) {
      const ph = player.heading ?? 0;
      rboxes.push(box(player.x, player.z, ph, 1.0, 0.45, 'player', (player.speed || 0)));
      // the chase camera hangs behind the bike: queue behind it, not through it
      if (cam && Math.hypot(cam.x - player.x, cam.z - player.z) < 10 && Math.abs((cam.y ?? player.y ?? 0) - (player.y ?? 0)) < 5) {
        const dx = player.x - cam.x, dz = player.z - cam.z, L = Math.hypot(dx, dz) || 1;
        rboxes.push(box((player.x + cam.x) / 2, (player.z + cam.z) / 2, Math.atan2(dx, -dz), L / 2 + 0.6, 0.75, 'player', player.speed || 0));
      }
    }
    for (const o of others || []) rboxes.push(box(o.x, o.z, 0, o.r ?? 0.35, o.r ?? 0.35, 'ped', 0));
    for (const b of rboxes) rput(b);
  }
  const rp = {}, near = [];
  let qStamp = 1, frameNo = 0;
  /** first body on the car's path ahead: { d (m from the front bumper), v, owner } or null */
  function radar(car) {
    const D = Math.min(32, 5 + car.v * 1.2 + (car.v * car.v) / 6);
    near.length = 0;
    const cx = car.x, cz = car.z, rr = D + car.front + 2;
    const hx = Math.sin(car.heading), hz = -Math.cos(car.heading);
    for (let ix = Math.floor((cx - rr) / RG); ix <= Math.floor((cx + rr) / RG); ix++) {
      for (let iz = Math.floor((cz - rr) / RG); iz <= Math.floor((cz + rr) / RG); iz++) {
        const a = rgrid.get(ix * 65536 + iz);
        if (!a) continue;
        for (const b of a) {
          if (b.owner === car || b._q === qStamp) continue;
          b._q = qStamp;
          const dx = b.x - cx, dz = b.z - cz, reach = rr + b.hl;
          if (dx * dx + dz * dz > reach * reach) continue;
          if (dx * hx + dz * hz < car.front - b.hl - 1) continue; // wholly behind our front bumper
          near.push(b);
        }
      }
    }
    qStamp++;
    if (!near.length) return null;
    const hw = car.T.W / 2 + 0.05;
    for (let k = 0; k <= D; k += 0.9) {
      pathXZ(car, car.s + car.front + k, rp);
      // the lateral swing when passing the bike moves the whole car
      const px = rp.x - rp.dz * car.lat, pz = rp.z + rp.dx * car.lat;
      for (const b of near) {
        const ux = px - b.x, uz = pz - b.z;
        const lim = b.hl + hw + 0.5;
        if (ux * ux + uz * uz > lim * lim) continue;
        const o = b.owner, wide = o?.lat > 0.05 && !o.v ? hw - 0.1 : hw;                 // (it has pulled over for us: past it slowly, at arm's length)
        const u = Math.abs(ux * b.dx + uz * b.dz) - b.hl, w = Math.abs(-ux * b.dz + uz * b.dx) - b.hw;
        if (u > wide || w > wide || Math.hypot(Math.max(0, u), Math.max(0, w)) > wide) continue;
        if (o && typeof o === 'object') {
          if (o.blockBy === car.id && car.id < o.id) continue;           // it waits for us
          // a car right behind us on our own path isn't ahead
          if ((b.x - car.x) * Math.sin(car.heading) - (b.z - car.z) * Math.cos(car.heading) < 0 && k < 1) continue;
        }
        return { d: k, v: Math.max(0, b.v * (rp.dx * b.dx + rp.dz * b.dz)), owner: o };
      }
    }
    return null;
  }
  function pathXZ(car, d, out) {
    let i = car.ci;
    while (d > car.els[i].len && i < car.els.length - 1) { d -= car.els[i].len; i++; }
    const el = car.els[i];
    if (d > el.len) { elPoint(el, el.len, out); const k = d - el.len; out.x += out.dx * k; out.z += out.dz * k; }
    else elPoint(el, d, out);
    return out;
  }

  function stepCar(car, dt, player) {
    const el = car.els[car.ci];
    const v = car.v;
    // ---- desired speed: link limit × driver factor, curve limits ahead
    let v0 = el.speed * car.drive;
    {
      let d = -car.s - car.front;
      for (let i = car.ci; i < car.els.length && d < 60; i++) {
        const e = car.els[i];
        const n = e.cum.length;
        for (let k = 0; k < n; k++) {
          const dk = d + e.cum[k];
          if (dk < -1) continue;
          if (dk > 60) break;
          const lim = Math.sqrt(e.vmax[k] * e.vmax[k] + 2 * B_COMF * Math.max(0, dk));
          if (lim < v0) v0 = lim;
        }
        d += e.len;
      }
    }
    let acc = idm(v, v0, Infinity, 0);
    // ---- leader along the path
    {
      let gap = Infinity, vl = 0;
      const a = el.cars, idx = a.indexOf(car);
      if (idx >= 0 && idx < a.length - 1) { const o = a[idx + 1]; gap = o.s - o.rear - (car.s + car.front); vl = o.v; }
      else {
        let d = el.len - car.s - car.front;
        for (let i = car.ci + 1; i < car.els.length && d < 90; i++) {
          const e = car.els[i];
          if (e.cars.length) { const o = e.cars[0]; gap = d + o.s - o.rear; vl = o.v; break; }
          d += e.len;
        }
      }
      // merging: cars on the other connectors into the same lane that are closer to the merge point
      if (el.type === 'conn' && car.els[car.ci + 1]?.inConns) {
        const mine = el.len - car.s;
        for (const sib of car.els[car.ci + 1].inConns) {
          if (sib === el) continue;
          for (const o of sib.cars) {
            const rem = sib.len - o.s;
            if (rem >= mine - 0.1) continue;
            const g = mine - rem - o.rear - car.front;
            if (g < gap) { gap = g; vl = o.v; }
          }
        }
      }
      if (gap < Infinity) acc = Math.min(acc, idm(v, v0, gap, vl));
    }
    // ---- bus stops: brake to the stop, doors, dwell, pull out
    if (car.route) {
      const r = car.route.run;
      if (car.dwell > 0) {
        car.dwell -= dt;
        car.doors = car.dwell > 1.5 && car.dwellT - car.dwell > 1.2;
        acc = -B_MAX;
        if (car.dwell <= 0) { car.dwell = 0; car.doors = false; car.stopIdx++; }
      } else if (car.stopIdx < r.stops.length) {
        const st = r.stops[car.stopIdx];
        // distance from the bus front to the stop point along the planned elements
        let d = null, acc0 = -car.s - car.front;
        for (let i = car.ci; i < car.els.length; i++) {
          if (car.elK[i] === st.k) { d = acc0 + st.s; break; }
          if (car.elK[i] > st.k) break;
          acc0 += car.els[i].len;
        }
        const curK = car.elK[car.ci] >= 0 ? car.elK[car.ci] : car.elK[car.ci - 1] ?? -1;
        if (d === null && curK > st.k) car.stopIdx++;          // passed it (spawned behind / skipped)
        else if (d !== null && d < -4) car.stopIdx++;
        else if (d !== null && d < 90) {
          acc = Math.min(acc, idm(v, v0, Math.max(0.05, d + 0.4), 0, 0.3));
          if (d < 1.2 && v < 0.4) { car.dwellT = car.dwell = 15 + 15 * rand(); car.v = 0; acc = -B_MAX; }
        }
      }
    }
    // ---- traffic lights on this lane or the next ones (within 70 m): red, red+amber, or amber when a
    // comfortable stop is still possible → the stop line (lane end) is an obstacle
    let held = false, green = false;
    if (signalState) {
      let d = -car.s - car.front;
      for (let i = car.ci; i < car.els.length && d < 70; i++) {
        const e = car.els[i], nx = car.els[i + 1];
        d += e.len;
        if (e.type !== 'lane' || !e.sig || !nx || nx.type !== 'conn') continue;
        const st = signalState(signalTime() + e.sig.offset, e.sig.axis);
        const canStop = d > (v * v) / (2 * 3.2) + 0.8 || (v < 1 && d > -0.3);
        if (car.resConn === nx) {                                       // reserved on green:
          if (i === car.ci && (st.r || st.a) && canStop) release(car);  // still behind the line → stop after all
          else break;                                                   // committed
        }
        if (st.r || (st.a && canStop)) {
          acc = Math.min(acc, idm(v, v0, Math.max(0.05, d + 0.3), 0, 0.5));
          if (i === car.ci) { held = true; if (v < 0.3 && d < 1.5) car.redWait = (car.redWait || 0) + dt; }
        } else if (i === car.ci) green = !!st.g;
        break;
      }
    }
    // ---- junction ahead: stop line unless we hold / get the junction
    const nxt = car.els[car.ci + 1], into = nxt?.type === 'conn' ? lanes[nxt.to] : null;
    const tight = !!into?.against && !into.claims.has(car);      // it leads into a street where only one car fits
    let aside = 0;
    // (w20) behind one who has not got the junction himself nobody asks for it: those the first one waits for could not come out
    const before = nxt?.type === 'conn' ? el.cars[el.cars.indexOf(car) + 1] : null, behind = !!before && before.reserved !== nxt.junction;
    if (el.type === 'lane') {
      const toEnd = el.len - car.s - car.front;
      if (!nxt) {
        // dead end / network edge: stop at the end
        acc = Math.min(acc, idm(v, v0, toEnd + 1, 0, 0.5));
      }
      if (el.type === 'lane' && nxt && nxt.type === 'conn' && car.resConn !== nxt) {
        const j = junctions[nxt.junction];
        if (car.ahead && car.ahead !== nxt) giveUp(car);
        if (car.reserved >= 0 && toEnd < 30) release(car); // still holding the previous junction: let it go
        if (!held && car.redWait) { stats.redStops++; car.redWait = 0; }
        if (!held && !behind && car.reserved < 0 && (j.deg >= 3 || j.merge || green || tight) && toEnd < Math.max(14, (v * v) / (2 * B_COMF) + 8)) {
          const mainComing = !green && !j.round && el.rank < j.maxRank && j.eta < 3.2;
          const free = !mainComing && canEnter(j, nxt, car), shut = free && tight && !claim(car, car.ci + 2);
          if (!free && !mainComing && tight && car.since < Infinity && car.wish?.[0] === into) ask(car, car.wish);      // (w20) the junction is taken, mostly by those who come out of that street: it still waits for it
          if (free && !shut) {
            reserve(car, nxt); car.wait = 0;
          } else {
            acc = Math.min(acc, idm(v, v0, toEnd + 0.5, 0, 0.6));
            if (tight) aside = car.bus ? PULL_OVER : Math.max(0, PULL_OVER - Math.max(0, car.T.W - 1.83) / 2);   // (a broad one less: it stands beside parked cars)
            if (shut) {
              car.shut += dt;
              if (car.shut > TURN_AWAY && !car.route) {      // it takes another way, if there is one
                car.not = into; car.shut = 0;
                car.els.length = car.ci + 1;
                if (car.row) car.row = [...car.claims];
                plan(car);
                car.not = null;
                if (!car.els[car.ci + 1]) { car.deadEnd = null; plan(car); }
              }
            } else if (v < 0.5) {
              waits(car, j, nxt, dt);
            }
          }
        }
        if (el.rank >= j.maxRank && v > 1) j.etaNext = Math.min(j.etaNext, toEnd / v);
      }
    }
    // a lane of a few metres ends at a small roundabout before the whole car is on it: from further back it stops there, or gets its place, if no other car is between
    const short = (e) => e.type === 'lane' && e.len < 6 && !!junctions[e.to].round;
    for (let i = car.ci + 1, d = el.len - car.s - car.front, a = el.cars; d < Math.max(14, (v * v) / (2 * B_COMF) + 8) && (i < car.els.length || (short(car.els[i - 1]) && planOne(car))); i++) {
      const c = car.els[i];
      if (i > car.ci + 1 && short(car.els[i - 1])) {
        const j = junctions[c.junction];
        if (car.ahead === c) break;
        if (mayGoRound(j, c, car)) { car.ahead = c; j.inside.add(car); }
        else { acc = Math.min(acc, idm(v, v0, d + 0.5, 0, 0.6)); if (v < 0.5) waits(car, j, c, dt); }
        break;
      }
      if (i === car.ci + 1 ? a[a.length - 1] !== car : a.length) break;
      d += c.len; a = c.cars;
    }
    // ---- the player's bike in front of the car: overtake with 1.5 m if the oncoming lane is clear, else follow it
    let latTarget = v > 0.3 || car.lat < 0 ? aside : car.lat;
    car.yielding = false;
    if (player) {
      const dx = player.x - car.x, dz = player.z - car.z;
      if (dx * dx + dz * dz < 45 * 45) {
        const sh = Math.sin(car.heading), ch = Math.cos(car.heading);
        const fwd = dx * sh - dz * ch, lat = dx * ch + dz * sh + car.lat; // lat > 0: right of the lane centre
        const hw = car.T.W / 2;
        if (fwd > -car.rear - 2 && fwd < 42 && Math.abs(lat) < hw + 1.6 + 0.035 * Math.max(0, fwd) && Math.abs((player.y ?? car.y) - car.y) < 4) {
          const vp = Math.max(0, (player.speed || 0) * Math.cos((player.heading ?? 0) - car.heading));
          // room to pass on the left: car centre at most 1.6 m left of its lane, 1.5 m from the bike
          const need = lat - hw - 1.5;
          // (once beside the bike it finishes passing, whatever comes the other way: it never swings back onto the rider)
          const beside = car.lat < -0.3 && fwd < car.front + 0.5;
          const canPass = !car.bus && el.type === 'lane' && need > -el.passRoom && (beside || !oncoming(car, el));
          if (canPass && fwd < 30) {
            latTarget = Math.min(0, need);
            if (Math.abs(lat) < hw + 1.5 && fwd > 0) acc = Math.min(acc, idm(v, Math.min(v0, vp + 5), fwd + 6, vp + 5, 1));
          } else if (fwd > 0 && Math.abs(lat) < hw + 0.9 + 0.035 * fwd) {
            acc = Math.min(acc, idm(v, v0, fwd - car.front - 0.4, vp, 3.5));
            car.yielding = true;
            stats.playerBrakes++;
          }
        }
      }
    }
    car.lat += Math.max(-0.9 * dt, Math.min(0.9 * dt, latTarget - car.lat));
    // ---- collision radar (see buildRadar)
    let hardStop = false;
    car.blockBy = 0;
    // the radar runs every other frame per car (halves its cost); in between the last hit is carried forward
    let hit;
    if ((frameNo + car.id) & 1 || !car.radarAt) { hit = radar(car); car.radarAt = hit ? { d: hit.d, v: hit.v, owner: hit.owner } : null; car.radarFresh = true; }
    else { hit = car.radarAt; if (hit) hit.d -= Math.max(0, v - hit.v) * dt; car.radarFresh = false; }
    if (hit) {
      acc = Math.min(acc, idm(v, v0, Math.max(0.05, hit.d - 0.7), hit.v, 0.9));
      if (typeof hit.owner === 'object') car.blockBy = hit.owner.id;
      if (hit.d < 0.9) hardStop = true;
      if (hit.owner === 'player' || hit.owner === 'ped') stats.playerBrakes++;
      if (v < 0.5) car.wait += dt;
    }
    // stuck for long: let it through (rare gridlock)
    if (car.wait > 14) {
      if (car.reserved < 0 && nxt?.type === 'conn' && !tight && !behind && !junctions[nxt.junction].round) { reserve(car, nxt); stats.ghosted++; }
      car.wait = 0;
    }
    acc = Math.max(-B_MAX, Math.min(A_MAX, acc));
    car.a = acc;
    car.v = Math.max(0, v + acc * dt);
    if (hardStop) { car.v = 0; car.a = Math.min(0, acc); } // something is right at the bumper: never drive into it
    if (car.v === 0 && acc < 0) car.a = 0;
    car.braking = false;
    // last guard: the car's body at its next position must not overlap the rider's (bike + 0.3 m). Stops dead
    // unless the rider is already behind its rear axle (driving away from it).
    if (player && car.v > 0 && Number.isFinite(player.x)) {
      const dx = player.x - car.x, dz = player.z - car.z;
      if (dx * dx + dz * dz < 400 && Math.abs((player.y ?? car.y) - car.y) < 3) {
        const sh = Math.sin(car.heading), ch = Math.cos(car.heading), step = car.v * dt + 0.3;
        const off = car.front - car.T.L / 2 + step / 2;
        const cb = setBox(gNext, car.x + sh * off, car.z - ch * off, car.heading, (car.bus ? car.front : car.T.L / 2) + step / 2, car.T.W / 2 + 0.3);
        const pb = setBox(gBike, player.x, player.z, player.heading ?? 0, 0.95, 0.35);
        if (dx * sh - dz * ch > -car.rear + 0.5 && obbOverlap(cb, pb)) { car.v = 0; car.a = 0; car.braking = true; stats.bikeGuard = (stats.bikeGuard || 0) + 1; }
      }
    }
    // and never into another vehicle (merges, crossing paths in squares, lanes that pinch at junctions)
    if (useCarGuard && car.v > 0) {
      const o = carGuard(car, car.v * dt + 0.25);
      if (o) {
        car.v = 0; car.a = 0; car.braking = true; car.guardT += dt; stats.carGuard = (stats.carGuard || 0) + 1;
        car.blockBy = o.id;
      } else car.guardT = 0;
    }
    car.braking = car.braking || acc < -0.6 || (car.v < 0.2 && acc <= 0);
    const ds = car.v * dt;
    car.s += ds;
    car.dist += ds;
    car.wheelRot = (car.wheelRot + ds / car.T.R) % (Math.PI * 2);
    // ---- advance along elements
    while (car.s > car.els[car.ci].len) {
      const cur = car.els[car.ci];
      const nx = car.els[car.ci + 1];
      if (!nx) { car.s = cur.len; car.v = 0; break; }
      removeFrom(cur, car);
      car.s -= cur.len;
      car.ci++;
      insertSorted(nx, car);
      if (nx.type === 'conn' && car.reserved >= 0 && car.resConn !== nx) release(car); // short lane: free the last junction
      if (nx.type === 'lane' && car.reserved >= 0) car.releaseAt = Math.min(car.rear + 1, nx.len * 0.6);
      while (car.ci > 3) { car.els.shift(); car.elK?.shift(); car.ci--; } // keep 3 behind (bus rear sections)
      if (car.claims) giveBack(car, false);
      if (nx.type === 'conn') { car.shut = 0; car.since = Infinity; }
      plan(car);
    }
    // hard safety: never drive into the car ahead (IDM handles the normal case; this catches merges and spawns)
    {
      const cur = car.els[car.ci], a = cur.cars, i = a.indexOf(car);
      let o = i >= 0 && i < a.length - 1 ? a[i + 1] : null, extra = 0;
      if (!o) {
        extra = cur.len;
        for (let k = car.ci + 1; k < car.els.length && extra < car.front + 25; k++) {
          const e = car.els[k];
          if (e.cars.length) { o = e.cars[0]; break; }
          extra += e.len;
        }
      } else extra = 0;
      if (o) {
        const gap = extra + o.s - o.rear - (car.s + car.front);
        if (gap < 0.4) {
          const back = Math.min(0.4 - gap, Math.max(0, car.s));
          car.s -= back;
          car.v = Math.min(car.v, o.v);
        }
      }
    }
    if (car.releaseAt > 0 && car.reserved >= 0 && car.els[car.ci].type === 'lane' && car.s > car.releaseAt) release(car);
    // keep the element's car list ordered (cars can't overtake, but spawns can land anywhere)
    const a = car.els[car.ci].cars, i = a.indexOf(car);
    if (i > 0 && a[i - 1].s > car.s) { a.splice(i, 1); insertSorted(car.els[car.ci], car); }
  }

  /**
   * Advance the simulation. view: { x, z, r?, cam? } (camera ground position; cam = camera {x, y, z} for the
   * chase-camera keep-out), player: { x, z, y, heading, speed } | null, visible(x, z): optional frustum test
   * (no pop-in in view), others: [{ x, z, r }] people near the road, dt in s.
   */
  let curPlayer = null, lastPlayer = null, lastPlayerOn = false;
  function step(dt, view, player = null, visible = null, others = null) {
    time += dt;
    curPlayer = player;
    dt = Math.min(dt, 0.1);
    // the rider appears somewhere (teleport, respawn, start of the ride): clear the cars around the new spot
    if (player && Number.isFinite(player.x)) {
      if (!lastPlayerOn || Math.hypot(player.x - lastPlayer.x, player.z - lastPlayer.z) > 8) {
        for (let i = cars.length - 1; i >= 0; i--) {
          const c = cars[i];
          if (Math.hypot(c.x - player.x, c.z - player.z) < 15 + (c.bus ? c.front + c.rear : 0)) { despawn(c); stats.clearedForRider = (stats.clearedForRider || 0) + 1; }
        }
      }
      if (!lastPlayer) lastPlayer = { x: 0, z: 0 };
      lastPlayer.x = player.x; lastPlayer.z = player.z; lastPlayerOn = true;
    } else lastPlayerOn = false;
    frameNo++;
    buildRadar(player, others, view.cam);
    for (const j of junctions) { j.eta = j.etaNext; j.etaNext = Infinity; }
    // a jump (teleport, camera cut): refill the whole ring at once instead of trickling in from the edge
    if (Math.hypot(view.x - lastView.x, view.z - lastView.z) > 120) warm = false;
    lastView.x = view.x; lastView.z = view.z;
    if (view.r) R = view.r;
    if (Math.hypot(view.x - candAt.x, view.z - candAt.z) > 40 || Math.abs(R - candR) > 40) { candR = R; refreshCandidates(view.x, view.z); }
    for (let i = 0; i < cars.length; i++) stepCar(cars[i], dt, player);
    // despawn
    for (let i = cars.length - 1; i >= 0; i--) {
      const c = cars[i];
      const d = Math.hypot(c.x - view.x, c.z - view.z);
      const atEnd = !car_next(c) && c.s >= c.els[c.ci].len - c.front - 1.5;
      if (d > R + 60 || (atEnd && (d > 70 || !visible || !visible(c.x, c.z))) || (c.wait > 10 && d > 90) || (c.guardT > 8 && (d > 60 || !visible || !visible(c.x, c.z)))) {
        if (atEnd) stats.deadEnd++;
        despawn(c);
      }
    }
    // spawn (all at once on the first step, then a few per frame outside the view)
    const buses = cars.reduce((n, c) => n + (c.bus ? 1 : 0), 0);
    let budget = warm ? 6 : 4000;
    let busTarget = Math.min(maxBuses, Math.round(candBus.reduce((a, e) => a + e.len, 0) / 900));
    if (runs.length) spawnTimetable(view, visible, buses);
    else for (let b = buses; b < busTarget && budget > 0 && candBus.length; b++, budget--) trySpawn(candBus, candBusW, true, view, visible);
    let tries = warm ? 12 : 6000;
    while (cars.length < most && tries-- > 0 && budget > 0 && candidates.length) {
      if (trySpawn(candidates, candW, false, view, visible)) budget--;
    }
    warm = true;
    for (const c of cars) pose(c);
    void busTarget;
  }
  const car_next = (c) => c.els[c.ci + 1];

  /** timetable: materialise the virtual buses whose position is inside the ring (nearest first, so that
   *  when the cap is reached it is the far buses that wait, not whole lines late in the list) */
  const cand = [];
  function spawnTimetable(view, visible, nBus) {
    if (nBus >= maxBuses) return;
    const live = new Set();
    for (const c of cars) if (c.route) live.add(c.route.key);
    cand.length = 0;
    for (const r of runs) {
      if (Math.hypot(lanes[r.lanes[0]].cx - view.x, lanes[r.lanes[0]].cz - view.z) > r.len + R) continue;
      const H = r.line.headway, T = r.len / V_SCHED;
      const t0 = time + r.offset;
      for (let n = Math.ceil((t0 - T) / H); n <= Math.floor(t0 / H); n++) {
        const key = `${r.id}:${n}`;
        if (live.has(key) || (blockedSlot.get(key) ?? -1) > time) continue;
        const at = (t0 - n * H) * V_SCHED;
        const k = laneAt(r, at), el = lanes[r.lanes[k]];
        elPoint(el, clampS(el.len, at - r.cum[k]), tmp);
        const d = Math.hypot(tmp.x - view.x, tmp.z - view.z);
        if (d > R) continue;
        cand.push({ d, r, at, key });
      }
    }
    cand.sort((a, b) => a.d - b.d);
    for (const o of cand) {
      if (spawnOnRun(o, view, visible) && ++nBus >= maxBuses) break;
    }
    cand.length = 0;
  }
  const laneAt = (r, at) => { let k = 0; while (k + 1 < r.lanes.length && r.cum[k + 1] <= at) k++; return k; };
  const clampS = (len, s) => Math.max(0, Math.min(len - 1, s));
  /** put a timetable bus near its virtual position: an 18–25 m bus does not fit on every short lane between
   *  two junctions, so slide along the run (±45 m) to the first spot where it fits, out of sight */
  const SLIDE = [0, -12, 12, -24, 24, -36, 36, -45, 45];
  function spawnOnRun(o, view, visible) {
    const { r, at, key } = o;
    const T = TYPES[r.line.type], front = T.WB / 2 + T.FO, rear = T.L - front;
    for (const dd of SLIDE) {
      const a = at + dd;
      if (a < 0 || a > r.len) continue;
      const k = laneAt(r, a), el = lanes[r.lanes[k]];
      if (el.len < T.L + 2.5) continue;
      const s = Math.max(rear + 1.05, Math.min(el.len - 1.05 - front, a - r.cum[k]));
      elPoint(el, s, tmp);
      const d = Math.hypot(tmp.x - view.x, tmp.z - view.z);
      if (d > R) continue;
      if (warm && (d < 90 || (visible && d < 260 && visible(tmp.x, tmp.z)))) continue;
      if (curPlayer && Math.hypot(tmp.x - curPlayer.x, tmp.z - curPlayer.z) < 20) continue;
      const c = spawn(el, s, true, { run: r, k, key, planned: k });
      if (c) return c;
    }
    return null;
  }

  function trySpawn(list, w, bus, view, visible) {
    const el = list[pickW(rand, w)];
    const s = rand() * el.len;
    elPoint(el, s, tmp);
    const d = Math.hypot(tmp.x - view.x, tmp.z - view.z);
    if (d > R) return null;
    if (rand() > 1.15 - 0.8 * (d / R)) return null; // denser near the camera, where it shows
    if (curPlayer && Math.hypot(tmp.x - curPlayer.x, tmp.z - curPlayer.z) < 16) return null;
    if (Math.hypot(tmp.x - view.x, tmp.z - view.z) < 12) return null; // never on top of the camera
    if (warm) {
      if (d < 90) return null;
      if (visible && d < 260 && visible(tmp.x, tmp.z)) return null;
    }
    return spawn(el, s, bus);
  }

  return {
    lanes, junctions, cars, stats, step, pose, spawn, despawn, runs, bodies,
    get time() { return time; },
    /** for tests / tools: remove every car */
    clear() { for (const c of [...cars]) despawn(c); warm = false; },
    reset() { warm = false; },
    get radius() { return R; },
  };
}

/** true if two polylines come closer than d anywhere (segments sampled at their vertices + midpoints) */
function polyClose(a, b, d) {
  const d2 = d * d;
  const segDist2 = (px, pz, x0, z0, x1, z1) => {
    const dx = x1 - x0, dz = z1 - z0, l2 = dx * dx + dz * dz;
    const t = l2 > 0 ? Math.max(0, Math.min(1, ((px - x0) * dx + (pz - z0) * dz) / l2)) : 0;
    const ex = x0 + dx * t - px, ez = z0 + dz * t - pz;
    return ex * ex + ez * ez;
  };
  const na = a.pts.length / 2, nb = b.pts.length / 2;
  for (const [P, nP, Q, nQ] of [[a.pts, na, b.pts, nb], [b.pts, nb, a.pts, na]]) {
    for (let i = 0; i < nP; i++) {
      const px = P[2 * i], pz = P[2 * i + 1];
      for (let k = 0; k < nQ - 1; k++) if (segDist2(px, pz, Q[2 * k], Q[2 * k + 1], Q[2 * k + 2], Q[2 * k + 3]) < d2) return true;
    }
  }
  return false;
}

/** which way a connector turns: −1 left, 1 right, 0 straight on (less than 30°) */
const turnOf = (el) => (Math.abs(el.turn || 0) < 0.52 ? 0 : Math.sign(el.turn));
/** The indicator a driver has on: −1 left, 1 right, 0 none. On before (25 m) and in a turn, passing a bicycle, a bus pulling out of its stop. */
export function indicator(car) {
  const el = car.els[car.ci], next = car.els[car.ci + 1];
  if (car.dwell > 0) return car.dwell < 3 ? -1 : 1;
  // (round a roundabout: right, before the exit; a driver who takes the first one has it on from before)
  if (el.exit !== undefined) return car.s > el.exit - 4 ? 1 : 0;
  if (next?.exit !== undefined) return !next.exit && el.len - car.s < 25 + car.front ? 1 : 0;
  if (el.type === 'conn') return turnOf(el);
  if (next?.type === 'conn' && el.len - car.s < 25 + car.front) return turnOf(next);
  return car.lat < -0.4 ? -1 : 0;
}

/** Kerb-side (right) door centres of a bus in world xz, 0.45 m out from the body (where people board). */
export function busDoors(c) {
  const doors = [];
  const secs = BUS_SECTIONS[c.type];
  if (!secs) return doors;
  const lat = c.T.W / 2 + 0.45;
  secs.forEach((sec, k) => {
    const o = k === 0 ? { x: c.x, z: c.z, h: c.heading } : c.secs[k - 1];
    if (!o) return;
    const sh = Math.sin(o.h), ch = -Math.cos(o.h), rx = Math.cos(o.h), rz = Math.sin(o.h);
    const ahead = k === 0 ? (sec.axles[0] + sec.axles[1]) / 2 : sec.axles[0]; // section origin → its front
    for (const [a, b] of sec.doors) {
      const f = ahead - (a + b) / 2;
      doors.push({ x: o.x + sh * f + rx * lat, z: o.z + ch * f + rz * lat });
    }
  });
  return doors;
}
