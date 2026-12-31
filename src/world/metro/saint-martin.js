// The Pont Saint-Martin: the bridge of the métro m2 (2007) under the Pont Bessières, across the car park and the Rue Saint-Martin. Owner: metro agent.
//
// Node-safe: no three.js, no DOM; the plan (structures.js planStructures) and with it the colliders take their numbers from here.
//
// Measured (report 155) in three street photographs of Wikimedia Commons whose cameras are fitted to the arch above it and to the stairs beside it:
// "Fresque Titeuf" twice, from the street south of it, "Ponts Bessières et Saint-Martin" from the other side. They agree to 10 cm. Two forks carry
// a trough of concrete; a fork is two arms that curve out, 79 cm thick, and between them a web that lies 27 cm back on both faces: a groove down to
// the ground, an opening under the girder. The laser sees nothing of all this, it lies right under the road.
// Metres; heights over the bed of the rails, depths under the girder's underside at the fork.

/** Forks stand so far from the bridge's north-west end, where the south-west track (k = 0) comes out of the hill. */
export const FORKS = [24, 56];
/** The bridge's middle and its edges, to the right of each track (k = 0 the south-west one, k = 1 the north-east one, which runs the other way). */
const MIDDLE = [-2.17, -0.79], EDGE = [2.52, 3.82];
/** Underside of the girder under the bed, by the distance from the next fork. */
const DEPTH = [[0, 1.65], [1, 1.62], [3, 1.49], [5, 1.37], [7.5, 1.28], [10, 1.22], [16, 1.2]];
/** The edge: its foot and top over the bed, how thick it is, how the underside climbs to it. */
const FOOT = -0.35, TOP = 0.7, THICK = 0.28, SLOPE = 0.605;
/** A fork: thickness; half its width, of the space between its arms and of the web's upper edge, each by the depth; the web's place behind the faces. */
const THIN = 0.79, WEB = 0.27;
const OUTER = [[-0.1, 2.56], [0, 2.5], [0.25, 2.34], [0.5, 2.19], [0.75, 2.01], [1, 1.86], [1.25, 1.73], [1.5, 1.62], [2, 1.5], [2.8, 1.36], [4.1, 1.24]];
const INNER = [[-0.1, 1.42], [0, 1.36], [0.46, 1.15], [0.8, 0.95], [1.1, 0.8], [1.45, 0.67], [1.84, 0.56], [2.2, 0.45], [2.5, 0.37], [3, 0.32]];
const SADDLE = [[0.96, 0.87], [1.04, 0.72], [1.2, 0.48], [1.29, 0.33], [1.34, 0.16], [1.36, 0]];
/** Mesh and handrail on the edge, posts every 2 m. */
const MESH = 0.83, RAIL = 1.22, POSTS = 2;

/** Value of a table [[x, y], …] at x, straight between its rows. */
function along(rows, x) {
  if (x <= rows[0][0]) return rows[0][1];
  for (let i = 1; i < rows.length; i++) if (x <= rows[i][0]) { const [a, p] = rows[i - 1], [b, q] = rows[i]; return p + (q - p) * (x - a) / (b - a); }
  return rows[rows.length - 1][1];
}

/** Middle of the bridge beside a point of a track's path. */
export const middleOf = (P, k) => [P.x + P.rx * MIDDLE[k], P.z + P.rz * MIDDLE[k]];
/** Inner face of the edge beside track k: up to here one could walk. */
export const edgeOf = (k) => EDGE[k] - THICK;
/** A fork as the plan keeps it: x, z its middle, `bed` the height of the rails' bed over it, `ground` under it. The box is the foot, for the colliders. */
export function fork(x, z, heading, bed, ground) {
  const top = bed - DEPTH[0][1];
  return { x, z, heading, w: THIN, d: 2 * along(OUTER, 9), y0: ground - 1, y1: top - 2.8, top, pont: true };
}

/** Strip along a path between two edges, each p → [m to the right, height]; its front is to the right of a → b. */
function strip(B, P, a, b, col, rm) {
  let last = -1;
  P.forEach((p, i) => {
    const [ao, ah] = a(p), [bo, bh] = b(p), l = Math.hypot(bo - ao, bh - ah) || 1, no = (bh - ah) / l, nh = -(bo - ao) / l;
    const j = B.vert(p.x + p.rx * ao, ah, p.z + p.rz * ao, p.rx * no, nh, p.rz * no, col, rm); B.vert(p.x + p.rx * bo, bh, p.z + p.rz * bo, p.rx * no, nh, p.rz * no, col, rm);
    if (i) B.idx.push(last, j, j + 1, last, j + 1, last + 1);
    last = j;
  });
}

/** The half of the girder that carries track k, with its edge, the walkway behind it, mesh and handrail. `forks`: the plan's; C, RM: the colours of structures.js. */
export function girder(B, P, k, forks, C, RM) {
  const deep = (p) => along(DEPTH, Math.min(...forks.map((f) => Math.abs((p.x - f.x) * p.tx + (p.z - f.z) * p.tz)))), e = EDGE[k], i = e - THICK, m = MIDDLE[k] - 0.1;
  const slab = (p) => [e - (deep(p) + FOOT) / SLOPE, p.y - deep(p)], on = (o, h) => (p) => [o, p.y + h];
  strip(B, P, (p) => [m, p.y - deep(p)], slab, C.concrete, RM.concrete);
  strip(B, P, slab, on(e, FOOT), C.concrete, RM.concrete);
  strip(B, P, on(e, FOOT), on(e, TOP), C.concrete, RM.concrete);
  strip(B, P, on(e, TOP), on(i, TOP), C.concrete, RM.concrete);
  strip(B, P, on(i, TOP), on(i, TOP - 0.04), C.concrete, RM.concrete);
  strip(B, P, on(i, TOP - 0.04), on(1.6, TOP - 0.04), C.grating, RM.grating);
  strip(B, P, on(1.6, TOP - 0.04), on(1.6, 0.02), C.concreteDark, RM.concrete);
  guard(B, P, e - THICK / 2, C, RM);
}

/** Black lattice between flat posts, the handrail free above it. The lattice: slats as wide as the gaps between them, seen from both sides. */
function guard(B, P, o, C, RM) {
  const at = (p, h) => [p.x + p.rx * o, p.y + TOP + h, p.z + p.rz * o], black = [0.05, 0.052, 0.055], step = MESH / 11;
  for (let k = 0; k < 11; k++) for (const [a, b] of [[k * step, (k + 0.5) * step], [(k + 0.5) * step, k * step]]) strip(B, P, (p) => [o, p.y + TOP + a], (p) => [o, p.y + TOP + b], black, RM.grating);
  for (let i = 1; i < P.length; i++) B.bar(at(P[i - 1], RAIL), at(P[i], RAIL), 0.022, C.railing, RM.metal);
  let next = 0;
  P.forEach((p, i) => { const s = p.s - P[0].s; if (s + 1e-6 < next && i < P.length - 1) return; next = s + POSTS - 0.1; B.bar(at(p, 0), at(p, RAIL), 0.022, C.railing, RM.metal); });
}

/** One fork of the plan. */
export function meshFork(B, f, C, RM) {
  const fx = Math.sin(f.heading), fz = -Math.cos(f.heading), rx = -fz, rz = fx, foot = f.top - f.y0, t = THIN / 2, w = t - WEB;
  const at = (u, h, c) => [f.x + rx * u + fx * c, f.top - h, f.z + rz * u + fz * c], q = (...p) => B.quad(...p, C.concrete, RM.concrete);
  const down = [...new Set([...OUTER, ...INNER].map((r) => r[0])), foot].sort((a, b) => a - b).filter((h) => h <= foot);
  for (let j = 1; j < down.length; j++) {
    const a = down[j - 1], b = down[j], [oa, ob, ia, ib] = [along(OUTER, a), along(OUTER, b), along(INNER, a), along(INNER, b)];
    // both arms: front, back, the side outwards and the one between them
    q(at(ib, b, t), at(ob, b, t), at(oa, a, t), at(ia, a, t)); q(at(-ob, b, t), at(-ib, b, t), at(-ia, a, t), at(-oa, a, t));
    q(at(ob, b, -t), at(ib, b, -t), at(ia, a, -t), at(oa, a, -t)); q(at(-ib, b, -t), at(-ob, b, -t), at(-oa, a, -t), at(-ia, a, -t));
    q(at(ob, b, t), at(ob, b, -t), at(oa, a, -t), at(oa, a, t)); q(at(-ob, b, -t), at(-ob, b, t), at(-oa, a, t), at(-oa, a, -t));
    q(at(ib, b, -t), at(ib, b, t), at(ia, a, t), at(ia, a, -t)); q(at(-ib, b, t), at(-ib, b, -t), at(-ia, a, -t), at(-ia, a, t));
  }
  // the web: from its saddle down
  const rim = [...SADDLE.map(([h, u]) => [-u, h]), ...SADDLE.slice(0, -1).reverse().map(([h, u]) => [u, h])];
  for (let j = 1; j < rim.length; j++) {
    const [ua, ha] = rim[j - 1], [ub, hb] = rim[j];
    q(at(ua, ha, w), at(ub, hb, w), at(ub, hb, -w), at(ua, ha, -w));
    q(at(ua, 3, w), at(ub, 3, w), at(ub, hb, w), at(ua, ha, w)); q(at(ub, 3, -w), at(ua, 3, -w), at(ua, ha, -w), at(ub, hb, -w));
  }
  const g = along(INNER, 9); q(at(-g, foot, w), at(g, foot, w), at(g, 3, w), at(-g, 3, w)); q(at(g, foot, -w), at(-g, foot, -w), at(-g, 3, -w), at(g, 3, -w));
}
