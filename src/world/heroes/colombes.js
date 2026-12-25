// Sentier des Colombes at Rue Pierre-Viret (w19): the open tiled roof over two flights of stairs and a platform, with a fountain on
// its street side. Node-safe: geometry for index.js, colliders for colliders.js, both from the same numbers.
//
// swissBUILDINGS3D has this as a building (706), so it was a house on stilts. OSM: building=roof 44176014, stairs 302056850 (32 steps),
// 302056854 + 342157071 (30), 342158077 (16, open), platform 342158076, fountain 342158075. No free photo shows it: the heights and the
// lines of the walls are the laser points of 2025, which reach in under the eaves. The roof planes are fitted to 3,400 points (within
// 8 cm); the parapets, the steps' levels and the foot of the walls to the few dozen under them. Guessed: posts, beams, the
// fountain's stone and spout. pipeline/heroes/colombes.json has the same levels for the ground, the walls and the ways.
import { Builder, rgb } from './geom.js';

export const COLOMBES = { building: 706, ways: [302056850, 302056854, 342157071, 342158077], floor: 518.65, street: 514.1, path: 520.75 };
const { floor: FLOOR, street: ST } = COLOMBES;
const PATH_WALL = 521.2;                        // top of the wall between the path and the stairs under it

/** Two frames, u along the building (uphill in the north flight), v towards the street. P: platform, south flight, arm. Q: north flight. */
export const P = (u, v) => [15.6 + 0.387 * u - 0.922 * v, -959.3 + 0.922 * u + 0.387 * v];
export const Q = (u, v) => [13.56 + 0.447 * u - 0.894 * v, -966.88 + 0.894 * u + 0.447 * v];

// ---- flights: level of the walking line. North: a landing at u = -0.6, then 29 risers up to the platform
const NORTH = { u0: -0.6, u1: 7.8, y0: 514.57, n: 29, v0: -1.45, v1: 1.05 };
const SOUTH = { u0: 12.0, u1: 5.07, y0: 515.3, n: 22, v0: -3.6, v1: -1.7 };      // from the corner landing up into the platform
const ARM = { v0: 0.55, v1: -1.55, y0: ST, n: 8, u0: 11.85, u1: 14.04 };          // from the pavement up to that landing
const OPEN = { u0: 0, u1: -4.7, y0: FLOOR, n: 15, v0: -5.9, v1: -3.3, y1: COLOMBES.path };   // up to the path, without a roof
const lerp = (a, b, t) => a + (b - a) * t;
const northAt = (u) => lerp(NORTH.y0, FLOOR, (u - NORTH.u0) / (NORTH.u1 - NORTH.u0));
const southAt = (u) => lerp(SOUTH.y0, FLOOR, (u - SOUTH.u0) / (SOUTH.u1 - SOUTH.u0));
const armAt = (v) => lerp(ARM.y0, SOUTH.y0, (v - ARM.v0) / (ARM.v1 - ARM.v0));

// ---- roofs: planes y = y0 + gx (x - x0) + gz (z - z0) as fitted
const plane = (x0, z0, y0, gx, gz) => (x, z) => y0 + gx * (x - x0) + gz * (z - z0);
const HIP = [plane(18, -955.7, 522.49, 0.802, -0.333), plane(21.7, -957.5, 523.18, -0.999, 0.429),
  plane(21.1, -953, 521.97, -0.234, -0.624), plane(18.8, -959.5, 522.69, 0.408, 0.884)];
export const ROOFS = [
  { name: 'middle', frame: P, u: [-0.5, 9.0], v: [-6.45, 0.85], planes: HIP },
  { name: 'north', frame: Q, u: [-0.8, 8.0], v: [-1.5, 1.6], planes: [plane(14.8, -963.9, 519.44, 0.207, 0.379)] },
  { name: 'south', frame: P, u: [8.0, 11.75], v: [-3.58, -0.95], planes: [plane(21.6, -950.5, 519.3, -0.186, -0.441)] },
  { name: 'arm', frame: P, u: [11.5, 14.02], v: [-3.58, 1.55], planes: [plane(21, -947.5, 518.01, 0.521, -0.243)] },
];
const SLAB = 0.15;                              // tiles and boards
const topOf = (r, x, z) => Math.min(...r.planes.map((f) => f(x, z)));
const inFrame = (frame, x, z) => {              // (both frames are rotations, to a thousandth)
  const [ox, oz] = frame(0, 0), [ax, az] = frame(1, 0), [bx, bz] = frame(0, 1);
  return [(x - ox) * (ax - ox) + (z - oz) * (az - oz), (x - ox) * (bx - ox) + (z - oz) * (bz - oz)];
};
/** Top of the lowest roof over (x, z), or null. */
export function roofAt(x, z) {
  let y = null;
  for (const r of ROOFS) {
    const [u, v] = inFrame(r.frame, x, z);
    if (u < r.u[0] || u > r.u[1] || v < r.v[0] || v > r.v[1]) continue;
    const t = topOf(r, x, z);
    if (y === null || t < y) y = t;
  }
  return y;
}
/** Camera ceiling (ARCHITECTURE 5.6): under the timber. */
export const colombesCeiling = (x, z) => { const y = roofAt(x, z); return y === null ? null : y - SLAB - 0.3; };

// ---- masonry: [frame, along, from, to, face a, face b, level of the top at both ends, coping]. `along` = 'u' | 'v'
const PARAPET = 0.95;
const WALLS = [
  // north flight: street side with its parapet; the wall that holds the path
  [Q, 'u', -0.6, 7.45, 1.05, 1.4, northAt(-0.6) + PARAPET, northAt(7.45) + PARAPET],
  [Q, 'u', -2.2, 2.9, -1.85, -1.45, PATH_WALL, PATH_WALL],
  // platform: street front with the fountain, its south end
  [P, 'u', 0, 8.15, -0.5, -0.1, FLOOR + PARAPET, FLOOR + PARAPET],
  [P, 'v', -1.4, -0.5, 7.8, 8.15, FLOOR + PARAPET, FLOOR + PARAPET],
  // ... and the walls that hold the path behind it, up to under the eaves
  [P, 'u', -0.2, 8.4, -6.4, -6.15, PATH_WALL, PATH_WALL],
  [P, 'v', -6.15, -3.6, 8.15, 8.4, PATH_WALL, PATH_WALL],
  // south flight: street side with its parapet, the wall that holds the path
  [P, 'u', 8.15, 11.6, -1.7, -1.4, southAt(8.15) + PARAPET, southAt(11.6) + PARAPET],
  [P, 'u', 8.4, 14.34, -3.9, -3.6, 520.95, 520.95],
  // arm down to the pavement
  [P, 'v', -1.7, 0.55, 11.6, 11.85, armAt(-1.55) + PARAPET, armAt(0.55) + PARAPET],
  [P, 'v', -3.6, 2.3, 14.04, 14.34, 520.95, 519.85],
  // beside the open stair
  [P, 'u', -4.7, -0.2, -6.2, -5.9, 521.0, 521.0],
];
/** The wall between the north flight and the open stair. */
const WEDGE = [Q(2.9, -1.45), P(-4.7, -3.3), P(-0.1, -3.3), P(-0.1, -3.0), Q(7.6, -1.45)];
/** Where the north flight's street wall meets the front of the platform, 5° askew. */
const KNEE = [Q(7.4, 1.05), Q(7.4, 1.4), P(0.04, -0.1), P(0.04, -0.5)];
/** Walls round the south flight where it comes up through the platform: up to the floor, with a timber rail on it. */
const WELL = [['u', SOUTH.u1, 7.8, -1.7, -1.55], ['u', SOUTH.u1, 8.15, -3.75, -3.6]];
const FOUNTAIN = { u: 4.87, v: -0.1, a: 1.63, b: 1.17, rim: 0.55, water: 0.46 };
const BENCH = { u0: 6.9, u1: 8.1, v: 0.5 };
/** Posts: [frame, u, v, foot]. */
const POSTS = [
  ...[-0.4, 1.6, 3.6, 5.6, 7.3].map((u) => [Q, u, 1.22, northAt(Math.max(u, -0.6)) + PARAPET]),
  ...[0.25, 2.8, 5.35, 7.9].map((u) => [P, u, -0.3, FLOOR + PARAPET]),
  [P, 0.05, -3.15, PATH_WALL - 0.1], [P, 0.05, -6.05, FLOOR], [P, 7.95, -1.55, FLOOR + PARAPET], [P, 7.95, -3.75, FLOOR],
  ...[2.0, 4.1, 6.2, 8.2].map((u) => [P, u, -6.27, PATH_WALL]),
  ...[8.45, 10.0, 11.5].map((u) => [P, u, -1.55, southAt(u) + PARAPET]),
  [P, 11.72, 0.45, armAt(0.45) + PARAPET], [P, 11.72, 1.35, ST], [P, 13.88, 1.35, ST],
];

const C = {
  stone: '#a39b8a', stoneB: '#978f7f', coping: '#b1a998', step: '#9b958a', stepB: '#8f897e', riser: '#7d776c', floor: '#8f897d', timber: '#4b3729', board: '#5c4634',
  tile: '#6d4a3a', tileB: '#604033', ridge: '#54362b', iron: '#2b2b2a', bronze: '#6b5230', water: '#3f5a58', ring: '#a8a396',
};
const hash = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

/** The model. ground(x, z) → height of the pavement (the ring of paving round the fountain lies on it). */
export function buildColombes(ground = () => ST) {
  const B = new Builder('ashlar');
  const at = (q, y) => [q[0], y, q[1]];
  /** A straight solid from (a0, b0) to (a1, b1) in a frame; tops y0 at a0, y1 at a1. */
  const solid = (frame, along, a0, a1, b0, b1, yb, y0, y1, col, top = col, bottom = false) => {
    const F = along === 'u' ? (a, b) => frame(a, b) : (a, b) => frame(b, a);
    const low = Array.isArray(yb) ? yb : [yb, yb];
    B.hexa([at(F(a0, b0), low[0]), at(F(a1, b0), low[1]), at(F(a1, b1), low[1]), at(F(a0, b1), low[0]), at(F(a0, b0), y0), at(F(a1, b0), y1), at(F(a1, b1), y1), at(F(a0, b1), y0)], col, { top, bottom });
  };
  const beam = (a, b, w, h, col) => {           // a, b: [x, y, z] of its middle line
    const l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1e-6, nx = (-(b[2] - a[2]) / l) * w / 2, nz = ((b[0] - a[0]) / l) * w / 2;
    const s = (p, k, y) => [p[0] + nx * k, p[1] + y, p[2] + nz * k];
    B.hexa([s(a, 1, -h / 2), s(b, 1, -h / 2), s(b, -1, -h / 2), s(a, -1, -h / 2), s(a, 1, h / 2), s(b, 1, h / 2), s(b, -1, h / 2), s(a, -1, h / 2)], col, { bottom: true });
  };
  const prism = (ring, y0, y1, col, top) => {
    for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length]; B.quad(at(a, y0), at(b, y0), at(b, y1), at(a, y1), col); }
    for (let i = 1; i + 1 < ring.length; i++) B.tri(at(ring[0], y1), at(ring[i], y1), at(ring[i + 1], y1), top);
  };

  // ---- masonry and copings
  const FOOT = ST - 0.5;
  WALLS.forEach(([frame, along, a0, a1, b0, b1, y0, y1], i) => {
    B.use('ashlar');
    solid(frame, along, a0, a1, b0, b1, FOOT, y0, y1, rgb(i % 2 ? C.stone : C.stoneB));
    B.use('stone');
    solid(frame, along, a0 - 0.03, a1 + 0.03, b0 - 0.04, b1 + 0.04, [y0, y1], y0 + 0.1, y1 + 0.1, rgb(C.coping), rgb(C.coping, 1.04), true);
  });
  B.use('ashlar');
  prism(WEDGE, FOOT, PATH_WALL, rgb(C.stone), rgb(C.coping));
  solid(P, 'v', -6.15, -5.9, -0.2, 0.05, FOOT, PATH_WALL, PATH_WALL, rgb(C.stone));          // corner pier
  prism(KNEE, FOOT, FLOOR + PARAPET + 0.1, rgb(C.stone), rgb(C.coping));
  for (const [along, a0, a1, b0, b1] of WELL) solid(P, along, a0, a1, b0, b1, FOOT, FLOOR, FLOOR, rgb(C.stone));
  B.use('stone');
  solid(P, 'u', 0, 8.2, -0.1, 0.22, FOOT, ST + 0.25, ST + 0.25, rgb(C.stoneB), rgb(C.coping));             // plinth of the street front
  solid(P, 'u', 0, 8.2, -0.1, -0.04, FLOOR - 0.2, FLOOR, FLOOR, rgb(C.coping), rgb(C.coping), true);      // band at the floor
  solid(P, 'u', 8.2, 11.6, -1.4, -0.95, FOOT, ST + 0.47, ST + 0.47, rgb(C.stoneB), rgb(C.coping));         // ledge in the corner

  // ---- floors
  const slab = (frame, u0, u1, v0, v1, y, t = 0.2) => solid(frame, 'u', u0, u1, v0, v1, y - t, y, y, rgb(C.floor), rgb(C.floor), true);
  slab(P, 0, SOUTH.u1, -6.15, -0.5, FLOOR); slab(P, SOUTH.u1, 7.8, -1.7, -0.5, FLOOR); slab(P, SOUTH.u1, 8.15, -6.15, -3.6, FLOOR);
  { // the opening to the north flight lies askew between the two frames
    const a = Q(NORTH.u1 - 0.3, NORTH.v0), b = Q(NORTH.u1 - 0.3, NORTH.v1);
    prism([a, b, P(0.02, -0.4), P(0.02, -3.05)], FLOOR - 0.2, FLOOR - 0.001, rgb(C.floor), rgb(C.floor));
  }
  slab(P, SOUTH.u0 - 0.02, ARM.u1, SOUTH.v0, ARM.v1, SOUTH.y0, 1.6);

  // ---- steps: one block of stone each, the nosing 2 cm proud
  const flight = (frame, along, a0, a1, b0, b1, y0, y1, n, seed) => {
    const run = (a1 - a0) / (n - 1), rise = (y1 - y0) / n;
    for (let k = 0; k < n - 1; k++) {
      const top = y0 + rise * (k + 1), s = Math.sign(run);
      solid(frame, along, a0 + run * k, a0 + run * (k + 1) + s * 0.03, b0, b1, top - rise - 0.25, top - 0.045, top - 0.045, rgb(C.riser));
      solid(frame, along, a0 + run * k - s * 0.02, a0 + run * (k + 1) + s * 0.03, b0, b1, top - 0.05, top, top, rgb(C.step, 0.94), rgb(hash(seed + k) > 0.5 ? C.step : C.stepB, 0.94 + 0.12 * hash(seed + k + 40)), true);
    }
  };
  flight(Q, 'u', NORTH.u0, NORTH.u1, NORTH.v0, NORTH.v1, NORTH.y0, FLOOR, NORTH.n, 1);
  flight(P, 'u', SOUTH.u0, SOUTH.u1, SOUTH.v0, SOUTH.v1, SOUTH.y0, FLOOR, SOUTH.n, 50);
  flight(P, 'v', ARM.v0, ARM.v1, ARM.u0, ARM.u1, ARM.y0, SOUTH.y0, ARM.n, 90);
  flight(P, 'u', OPEN.u0, OPEN.u1, OPEN.v0, OPEN.v1, OPEN.y0, OPEN.y1, OPEN.n, 120);
  solid(P, 'u', OPEN.u1 - 0.35, OPEN.u1 + 0.02, OPEN.v0, OPEN.v1, OPEN.y1 - 0.5, OPEN.y1 + 0.02, OPEN.y1 + 0.02, rgb(C.step));
  // the three lowest steps go round the landing in front of the north flight, open to the pavement on two sides
  for (let k = 0; k < 3; k++) {
    const o = (2 - k) * 0.32, y = ST + (0.47 / 3) * (k + 1);
    solid(Q, 'u', -1.45 - o, NORTH.u0 + 0.05, NORTH.v0, 1.4 + o * 0.8, FOOT, y, y, rgb(C.riser), rgb(k % 2 ? C.step : C.stepB));
  }

  // ---- roofs
  const facets = [];
  for (const r of ROOFS) {
    const rect = [[r.u[0], r.v[0]], [r.u[1], r.v[0]], [r.u[1], r.v[1]], [r.u[0], r.v[1]]].map(([u, v]) => r.frame(u, v));
    r.planes.forEach((f, i) => {
      let ring = rect;
      r.planes.forEach((g, j) => { if (j !== i) ring = clip(ring, (x, z) => g(x, z) - f(x, z)); });
      if (ring.length > 2) facets.push({ r, f, ring, rect });
    });
  }
  const onEdge = (rect, a, b) => rect.some((p, i) => {
    const q = rect[(i + 1) % 4], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    return [a, b].every((c) => Math.abs((c[0] - p[0]) * (q[1] - p[1]) - (c[1] - p[1]) * (q[0] - p[0])) / l < 1e-6);
  });
  const ridges = new Set();
  facets.forEach(({ r, f, ring, rect }) => {
    const Y = (q, d = 0) => [q[0], f(q[0], q[1]) + d, q[1]];
    // tile courses run level: texture axes along and down the slope
    const gx = f(1, 0) - f(0, 0), gz = f(0, 1) - f(0, 0), g = Math.hypot(gx, gz), k = Math.hypot(1, g);
    B.use('tiles');
    B.uvp = (p) => [(-p[0] * gz + p[2] * gx) / g, ((p[0] * gx + p[2] * gz) / g) * k];
    for (let i = 1; i + 1 < ring.length; i++) B.tri(Y(ring[0]), Y(ring[i]), Y(ring[i + 1]), rgb(r.name === 'middle' ? C.tile : C.tileB));
    B.uvp = null;
    B.use('wood');
    for (let i = 1; i + 1 < ring.length; i++) B.tri(Y(ring[0], -SLAB), Y(ring[i + 1], -SLAB), Y(ring[i], -SLAB), rgb(C.board));
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length];
      if (onEdge(rect, a, b)) { B.use('wood'); B.quad(Y(a, -SLAB - 0.03), Y(b, -SLAB - 0.03), Y(b, 0.01), Y(a, 0.01), rgb(C.timber)); return; }
      const key = [a, b].map((q) => q.map((v) => v.toFixed(2)).join()).sort().join(';');
      if (ridges.has(key) || Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.1) return;
      ridges.add(key); B.use('tiles'); beam(Y(a, 0.03), Y(b, 0.03), 0.2, 0.1, rgb(C.ridge));
    });
    // rafters down the slope, every 0.7 m
    B.use('wood');
    const across = ring.map((q) => (-q[0] * gz + q[1] * gx) / g), lo = Math.min(...across), hi = Math.max(...across);
    for (let c = lo + 0.3; c < hi - 0.1; c += 0.7) {
      const cut = [];
      ring.forEach((a, i) => { const j = (i + 1) % ring.length, s = across[i], e = across[j]; if ((s - c) * (e - c) < 0) { const t = (c - s) / (e - s); cut.push([lerp(a[0], ring[j][0], t), lerp(a[1], ring[j][1], t)]); } });
      if (cut.length === 2 && Math.hypot(cut[0][0] - cut[1][0], cut[0][1] - cut[1][1]) > 0.5) beam(Y(cut[0], -SLAB - 0.06), Y(cut[1], -SLAB - 0.06), 0.09, 0.12, rgb(C.timber, 0.9));
    }
  });
  // boards where the arm's roof stands over the end of the south flight's
  B.use('wood');
  for (let v = -3.58; v < -1.0; v += 0.43) {
    const a = P(11.6, v), b = P(11.6, Math.min(v + 0.43, -0.95)), y = (r, q) => topOf(ROOFS[r], q[0], q[1]) - SLAB;
    B.quad(at(a, y(2, a)), at(b, y(2, b)), at(b, y(3, b)), at(a, y(3, a)), rgb(C.board, 0.95));
  }

  // ---- posts, plates, braces
  const under = (frame, u, v) => { const [x, z] = frame(u, v); return roofAt(x, z) - SLAB - 0.12; };
  const plate = (frame, a, b) => {
    const p = frame(...a), q = frame(...b), n = Math.max(1, Math.round(Math.hypot(p[0] - q[0], p[1] - q[1]) / 1.2));
    for (let i = 0; i < n; i++) {
      const s = i / n, e = (i + 1) / n, c = (t) => { const u = lerp(a[0], b[0], t), v = lerp(a[1], b[1], t); return at(frame(u, v), under(frame, u, v) - 0.08); };
      beam(c(s), c(e), 0.16, 0.18, rgb(C.timber));
    }
  };
  plate(Q, [-0.75, 1.22], [7.4, 1.22]); plate(Q, [-0.75, -1.4], [7.4, -1.4]);
  plate(P, [0.1, -0.3], [7.95, -0.3]); plate(P, [0.1, -6.27], [8.2, -6.27]); plate(P, [7.95, -0.3], [7.95, -6.2]); plate(P, [0.05, -0.3], [0.05, -6.2]);
  plate(P, [8.2, -1.55], [11.7, -1.55]); plate(P, [8.2, -3.5], [11.7, -3.5]); plate(P, [11.72, -1.4], [11.72, 1.5]); plate(P, [13.94, -3.4], [13.94, 1.5]);
  for (const [frame, u, v, foot] of POSTS) {
    const top = under(frame, u, v) - 0.1, [x, z] = frame(u, v);
    if (top - foot < 0.15) continue;
    if (foot === ST) { B.use('stone'); solid(frame, 'u', u - 0.16, u + 0.16, v - 0.16, v + 0.16, ST - 0.3, ST + 0.35, ST + 0.35, rgb(C.coping)); B.use('wood'); }
    solid(frame, 'u', u - 0.08, u + 0.08, v - 0.08, v + 0.08, foot, top, top, rgb(C.timber));
    if (top - foot < 1.2) continue;
    for (const s of [-1, 1]) {
      const e = frame(u + 0.5 * s, v), r = roofAt(e[0], e[1]);
      if (r !== null && Math.abs(r - SLAB - 0.3 - top) < 0.8) beam([x, top - 0.55, z], [e[0], r - SLAB - 0.32, e[1]], 0.08, 0.1, rgb(C.timber));
    }
  }

  // ---- timber rails round the stair in the floor, iron handrails
  const rail = (frame, line, h, mat, col, w) => {
    B.use(mat);
    for (let i = 0; i + 1 < line.length; i++) {
      const [u0, v0, y0] = line[i], [u1, v1, y1] = line[i + 1], a = at(frame(u0, v0), y0 + h), b = at(frame(u1, v1), y1 + h);
      beam(a, b, w, w, col);
      if (mat === 'wood') beam([a[0], a[1] - 0.45, a[2]], [b[0], b[1] - 0.45, b[2]], w * 0.7, w * 0.7, col);
      const n = Math.max(1, Math.round(Math.hypot(a[0] - b[0], a[2] - b[2]) / 1.3));
      for (let k = 0; k <= n; k++) { const t = k / n, u = lerp(u0, u1, t), v = lerp(v0, v1, t), y = lerp(y0, y1, t); solid(frame, 'u', u - w / 2, u + w / 2, v - w / 2, v + w / 2, y, y + h, y + h, col); }
    }
  };
  rail(P, [[SOUTH.u1, -1.62, FLOOR], [7.8, -1.62, FLOOR]], 0.95, 'wood', rgb(C.timber), 0.08);
  rail(P, [[SOUTH.u1, -3.68, FLOOR], [8.1, -3.68, FLOOR]], 0.95, 'wood', rgb(C.timber), 0.08);
  rail(P, [[-4.6, -6.05, 521.1], [-0.3, -6.05, 521.1]], 0.65, 'plain', rgb(C.iron), 0.035);
  rail(Q, [[-0.5, -1.38, northAt(-0.5)], [7.6, -1.38, northAt(7.6)]], 0.9, 'plain', rgb(C.iron), 0.035);
  rail(P, [[5.2, -3.5, southAt(5.2)], [11.9, -3.5, southAt(11.9)]], 0.9, 'plain', rgb(C.iron), 0.035);

  // ---- fountain: half a basin against the wall, a stone with the spout
  const f = FOUNTAIN, N = 20;
  const arc = (d, i, w = 0) => { const t = (Math.PI * i) / N; return P(f.u - (f.a - d) * Math.cos(t), f.v + w + (f.b - d) * Math.sin(t)); };
  const rim = ST + f.rim, wy = ST + f.water;
  B.use('stone');
  for (let i = 0; i < N; i++) {
    B.quad(at(arc(0, i), FOOT), at(arc(0, i + 1), FOOT), at(arc(0, i + 1), rim - 0.1), at(arc(0, i), rim - 0.1), rgb(C.stone));
    B.quad(at(arc(-0.04, i), rim - 0.1), at(arc(-0.04, i + 1), rim - 0.1), at(arc(-0.04, i + 1), rim), at(arc(-0.04, i), rim), rgb(C.coping));
    B.quad(at(arc(-0.04, i), rim - 0.1), at(arc(-0.04, i + 1), rim - 0.1), at(arc(0, i + 1), rim - 0.1), at(arc(0, i), rim - 0.1), rgb(C.stoneB));
    B.quad(at(arc(-0.04, i), rim), at(arc(-0.04, i + 1), rim), at(arc(0.18, i + 1), rim), at(arc(0.18, i), rim), rgb(C.coping, 1.04));
    B.quad(at(arc(0.18, i), wy - 0.3), at(arc(0.18, i + 1), wy - 0.3), at(arc(0.18, i + 1), rim), at(arc(0.18, i), rim), rgb(C.stoneB, 0.8));
  }
  solid(P, 'u', f.u - 0.42, f.u + 0.42, f.v, f.v + 0.24, FOOT, ST + 1.75, ST + 1.75, rgb(C.coping));
  solid(P, 'u', f.u - 0.5, f.u + 0.5, f.v, f.v + 0.3, ST + 1.75, ST + 1.9, ST + 1.9, rgb(C.coping, 1.03), rgb(C.coping, 1.05), true);
  B.use('glass');
  for (let i = 0; i < N; i++) B.tri(at(P(f.u, f.v + 0.02), wy), at(arc(0.18, i), wy), at(arc(0.18, i + 1), wy), rgb(C.water));
  B.use('plain');
  const spout = at(P(f.u, f.v + 0.2), ST + 1.25), mouth = at(P(f.u, f.v + 0.5), ST + 1.22);
  beam(spout, mouth, 0.045, 0.045, rgb(C.bronze));
  B.use('water');
  let prev = mouth;
  for (let i = 1; i <= 6; i++) { const t = i / 6, q = at(P(f.u, f.v + 0.5 + 0.16 * t), lerp(ST + 1.22, wy, t * t * 0.8 + t * 0.2)); beam(prev, q, 0.03, 0.03, rgb('#dfeaea')); prev = q; }
  // the round paving in front of it: two rings of light stone in the setts
  B.use('stone');
  for (const [r0, r1] of [[2.0, 2.16], [2.95, 3.15]]) for (let i = 0; i < 28; i++) {
    const p = (r, k) => { const t = 0.09 + ((Math.PI - 0.18) * k) / 28, q = P(f.u - r * Math.cos(t), f.v + r * Math.sin(t)); return at(q, ground(q[0], q[1]) + 0.075); };
    B.quad(p(r0, i), p(r0, i + 1), p(r1, i + 1), p(r1, i), rgb(C.ring, 0.94 + 0.12 * hash(i + r0 * 9)));
  }

  // ---- bench against the wall, under the eaves
  B.use('stone');
  for (const u of [BENCH.u0 + 0.2, BENCH.u1 - 0.2]) solid(P, 'u', u - 0.07, u + 0.07, BENCH.v - 0.2, BENCH.v + 0.2, ST - 0.1, ST + 0.4, ST + 0.4, rgb(C.stoneB));
  B.use('wood');
  for (const v of [-0.17, 0, 0.17]) solid(P, 'u', BENCH.u0, BENCH.u1, BENCH.v + v - 0.07, BENCH.v + v + 0.07, ST + 0.4, ST + 0.45, ST + 0.45, rgb('#6f543b'), rgb('#7a5e43'), true);
  B.use('stone');
  return B;
}

/** The part of a convex ring [[x, z], …] where f(x, z) ≥ 0 (f linear). */
function clip(ring, f) {
  const out = [];
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length], p = f(a[0], a[1]), q = f(b[0], b[1]);
    if (p >= 0) out.push(a);
    if (p * q < 0) { const t = p / (p - q); out.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t)]); }
  });
  return out;
}

/** Floors and walls. The ground under all of it lies at the pavement's level (pipeline/terrain/condition_corridors.py). */
export function colombesColliders(world) {
  world.removeById?.(`building:${COLOMBES.building}`);
  const pt = (frame, u, v, y) => { const [x, z] = frame(u, v); return { x, z, y }; };
  const deck = (pts, width) => world.addDeck(pts, width, { kind: 'stairs', id: 'colombes', railings: false });
  deck([pt(Q, -2.2, -0.2, ST), pt(Q, -1.4, -0.2, NORTH.y0), pt(Q, NORTH.u0, -0.2, NORTH.y0), pt(Q, NORTH.u1, -0.2, FLOOR), pt(Q, NORTH.u1 + 0.6, -0.2, FLOOR)], 2.5);
  deck([pt(P, 0, -3.32, FLOOR), pt(P, SOUTH.u1, -3.32, FLOOR)], 5.66);
  deck([pt(P, SOUTH.u1, -1.1, FLOOR), pt(P, 7.8, -1.1, FLOOR)], 1.2);
  deck([pt(P, SOUTH.u1, -4.88, FLOOR), pt(P, 8.15, -4.88, FLOOR)], 2.56);
  deck([pt(P, SOUTH.u1, -2.65, FLOOR), pt(P, SOUTH.u0, -2.65, SOUTH.y0), pt(P, ARM.u1, -2.65, SOUTH.y0)], 1.9);
  deck([pt(P, 12.945, -1.9, SOUTH.y0), pt(P, 12.945, ARM.v1, SOUTH.y0), pt(P, 12.945, ARM.v0, ST + 0.02)], 2.19);
  deck([pt(P, 0, -4.6, FLOOR), pt(P, OPEN.u1, -4.6, OPEN.y1), pt(P, OPEN.u1 - 0.5, -4.6, OPEN.y1)], 2.6);
  let walls = 0;
  const solid = (ring, yMax, yMin = ST - 1, kind = 'wall') => { world.addPolygon(ring, { yMin, yMax, kind, id: 'colombes' }); walls++; };
  for (const [frame, along, a0, a1, b0, b1, y0, y1] of WALLS) {
    const F = along === 'u' ? (a, b) => frame(a, b) : (a, b) => frame(b, a), n = Math.max(1, Math.ceil(Math.abs(y1 - y0) / 0.35));
    for (let i = 0; i < n; i++) {                // a sloping parapet: short level pieces
      const s = lerp(a0, a1, i / n), e = lerp(a0, a1, (i + 1) / n);
      solid([F(s, b0), F(e, b0), F(e, b1), F(s, b1)], Math.max(lerp(y0, y1, i / n), lerp(y0, y1, (i + 1) / n)) + 0.1);
    }
  }
  solid(WEDGE, PATH_WALL);
  solid(KNEE, FLOOR + PARAPET);
  for (const [, a0, a1, b0, b1] of WELL) solid([P(a0, b0), P(a1, b0), P(a1, b1), P(a0, b1)], FLOOR + PARAPET);
  world.addWall(...P(-4.6, -6.05), ...P(-0.3, -6.05), { yMin: 520, yMax: 521.75, kind: 'railing', id: 'colombes' });
  for (const [frame, u, v, foot] of POSTS) if (foot === ST || foot === FLOOR) { const [x, z] = frame(u, v); world.addCircle(x, z, 0.1, { yMin: foot - 0.3, yMax: foot + 2.6, kind: 'prop', id: 'colombes' }); }
  const f = FOUNTAIN;
  solid([...Array(9)].map((_, i) => P(f.u - f.a * Math.cos((Math.PI * i) / 8), f.v + f.b * Math.sin((Math.PI * i) / 8))), ST + f.rim + 0.1, ST - 1, 'prop');
  solid([P(BENCH.u0, 0.3), P(BENCH.u1, 0.3), P(BENCH.u1, 0.7), P(BENCH.u0, 0.7)], ST + 0.45, ST - 1, 'prop');
  return { decks: 7, walls };
}
