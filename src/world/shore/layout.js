// The shore of the lake as measured (w19): what stands where. Shared by the drawn geometry (geometry.js), the ground the
// rider stands on (colliders.js) and the tests. Node-safe. Data: public/data/shore/shore.json (pipeline/shore/).
// Heights in the data are metres over the lake (data.lake).
import { OF, olympicPool } from './olympic-plan.js';
import { MB, mirrorPool, sound as mirrorSound } from './montbenon-plan.js';
import { fountainPools } from '../props/fountains.js';
import { turntablePool } from '../hero-gare/turntable-plan.js';
import { arcadesPool } from '../hero-palud/arcades-plan.js';

export const SHORE_FILE = 'shore/shore.json';
export const LIP = 0.025;        // m: coping over the paving
const RISE = 0.4;                // m: ... and at most this much where the 2 m grid is higher than the measured edge

/** How far (m) the point c is from a mesh: from the edge of the ball round it (below 0: c is in the midst of it), or from its place `at`. */
export const away = (c, ball, at = null) => (at ? Math.hypot(c.x - at[0], c.z - at[1]) : Math.hypot(c.x - ball.center.x, c.y - ball.center.y, c.z - ball.center.z) - ball.radius);
/** Is a mesh drawn from `d` m away? `reach`: not from farther; `from`: not from nearer (there a finer one stands in its place). */
export const drawn = (d, { reach, from = 0 }) => d < reach && (!from || d >= from);

/** Outline of a pedal boat [x, z, degrees] as drawn (geometry.js), `grow` m larger all round: 4.07 x 1.72 m, both floats pointed. */
export function pedaloRing([x, z, deg], grow = 0) {
  const h = (deg * Math.PI) / 180, f = [Math.sin(h), -Math.cos(h)], g = grow;
  return [[-2.02 - g, -0.86 - g], [1.55 + g, -0.86 - g], [2.05 + g, -0.64 - g], [2.05 + g, 0.64 + g], [1.55 + g, 0.86 + g], [-2.02 - g, 0.86 + g]].map(([a, b]) => [x + f[0] * a - f[1] * b, z + f[1] * a + f[0] * b]);
}

/** Frame of a deck: length L, unit axis t (a → b), n to its right, P(u, v) → [x, z], y(u) absolute. */
export function deckFrame(d, lake) {
  const dx = d.b[0] - d.a[0], dz = d.b[1] - d.a[1], L = Math.hypot(dx, dz), t = [dx / L, dz / L], n = [-t[1], t[0]];
  return {
    L, t, n, half: d.w / 2,
    P: (u, v) => [d.a[0] + t[0] * u + n[0] * v, d.a[1] + t[1] * u + n[1] * v],
    y: (u) => lake + d.ya + (d.yb - d.ya) * (u / L),
    has: (x, z, m = 0) => { const u = (x - d.a[0]) * t[0] + (z - d.a[1]) * t[1], v = (x - d.a[0]) * n[0] + (z - d.a[1]) * n[1]; return u > -m && u < L + m && Math.abs(v) < d.w / 2 + m; },
  };
}

/** Points of a shore's edge line: { x, z, y (absolute), nx, nz } with n towards the lake (right of the walk). */
export function edgePoints(s, lake) {
  const q = s.step ? quads(s.line, 3, s.step).flat() : s.line, n = q.length / 3, out = [];   // (`step`: the line is written with its corners only)
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
    const tx = q[b * 3] - q[a * 3], tz = q[b * 3 + 1] - q[a * 3 + 1], l = Math.hypot(tx, tz) || 1;
    out.push({ x: q[i * 3], z: q[i * 3 + 1], y: lake + q[i * 3 + 2], nx: -tz / l, nz: tx / l });
  }
  return out;
}

/** The parapet along the quays (w19, report 67), 0.7 to 0.9 m high, as the laser has it: per run { w, high, pts: [{ x, z, top (absolute),
 *  nx, nz }] } on its lake face. Between the runs: openings, with steps down to the water (layer `stairs`). */
export const parapets = (data) => data.shores.filter((s) => s.wall).map((s) => ({
  w: s.wall, high: s.high, pts: edgePoints({ line: s.face }, data.lake).map(({ y, ...p }) => ({ ...p, top: y })),
}));

/** The slim walls going down beside the steps at the openings: [{ a: {x, z, top}, b: {x, z, top}, w }], along their middle, head first. */
export const cheeks = (data) => (data.cheeks ?? []).map(([x0, z0, t0, x1, z1, t1, w]) => ({ a: { x: x0, z: z0, top: data.lake + t0 }, b: { x: x1, z: z1, top: data.lake + t1 }, w }));

/** Where (x, z) lies to the parapet: { d: metres to its lake face, v: metres to the lake's side of it (− = inland), x, z: the nearest point
 *  of the face, nx, nz: towards the lake, run, past: beyond the run's end } or null when it is further than `reach`. */
export function atParapet(runs, x, z, reach = 4) {
  let best = null, d = reach;
  for (const run of runs) for (let i = 0; i + 1 < run.pts.length; i++) {
    const a = run.pts[i], b = run.pts[i + 1], ex = b.x - a.x, ez = b.z - a.z, L = Math.hypot(ex, ez), t = ((x - a.x) * ex + (z - a.z) * ez) / (L * L), u = Math.max(0, Math.min(1, t));
    const qx = a.x + ex * u, qz = a.z + ez * u, e = Math.hypot(x - qx, z - qz);
    if (e < d) { d = e; best = { d, v: ((x - qx) * -ez + (z - qz) * ex) / L, x: qx, z: qz, nx: -ez / L, nz: ex / L, run, past: (t < 0 && i === 0) || (t > 1 && i + 2 === run.pts.length) }; }
  }
  return best;
}

const BANK = 0.45, DEEP = 0.4;   // m: the stones in front of the parapet begin this far under the paving; without stones (kind `wall`) the lake's bed lies there, this far under the water
/** The parapet and its openings as one line the ground is cut along (src/world/walls/cut.js: a `drop` wall's top is 1 m over the ground
 *  behind it, its base 0.4 m under the foot): level paving up to the wall, the bank and the steps in front of it. */
export function quayCuts(data) {
  const out = [];
  let run = null;
  for (const s of data.shores) {
    if (!s.wall) continue;
    const P = edgePoints(s, data.lake), l = run?.at(-1);
    if (!l || Math.hypot(P[0].x - l.x, P[0].z - l.z) > 4) out.push((run = []));
    for (const p of P) run.push({ x: p.x, z: p.z, y: p.y, foot: s.kind === 'wall' ? data.lake - DEEP : p.y - BANK });
  }
  return [...out.map((R) => cutLine('shore:parapet', R)), ...edgeCuts(data)];
}
/** A line the ground is cut along, the lake on the right: [{ x, z, y: the ground behind it, foot: before it }] (absolute). */
const cutLine = (id, R) => ({
  id, kind: 'drop', side: 1, open: null, pts: R.map(({ x, z, y, foot }, i) => {
    const a = R[Math.max(0, i - 1)], b = R[Math.min(R.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    return { x, z, yb: foot - 0.4, yt: y + 1, nx: -(b.z - a.z) / l, nz: (b.x - a.x) / l, back: 3.3 };
  }),
});

export const EDGE_LIP = 0.005, SLAB_UP = 0.005;   // m: edge stones and the walks of the moles over the measured paving; the ground is laid 2 cm under it (6 cm under a walk: pipeline/shore/shore.py)
/** The measured edges of the harbours, quays and moles alike (w19): [{ id, stone (width), up (over the paving), pts: [{ x, z, y, foot (absolute), nx, nz, bend }] }],
 *  the land on the right; (nx, nz) points inland, `bend`: as much longer is the way along it to a line beside this one (mitre). */
export function quayEdges(data) {
  return [...(data.quays ?? []), ...(data.moles ?? [])].map((q) => ({
    id: q.id, stone: q.stone, up: q.up ?? 0, pts: mitred(quads(q.line).map(([x, z, y, foot]) => ({ x, z, y: data.lake + y, foot: data.lake + foot }))),
  }));
}
const rows = (flat, n) => Array.from({ length: flat.length / n }, (_, i) => flat.slice(i * n, i * n + n));
/** The points of a line, n numbers each (x, z, ...), with more of them on the straight: one at least every `step` m. */
function quads(flat, n = 4, step = 4) {
  const P = rows(flat, n), out = P.slice(0, 1);
  for (let i = 0; i + 1 < P.length; i++) { const a = P[i], b = P[i + 1], m = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step - 1e-6)); for (let k = 1; k <= m; k++) out.push(a.map((v, j) => v + ((b[j] - v) * k) / m)); }
  return out;
}
function mitred(P) {
  const n = P.slice(1).map((b, i) => { const a = P[i], l = Math.hypot(b.x - a.x, b.z - a.z) || 1; return [-(b.z - a.z) / l, (b.x - a.x) / l]; });
  return P.map((p, i) => {
    const a = n[Math.max(0, i - 1)], b = n[Math.min(n.length - 1, i)], l = Math.hypot(a[0] + b[0], a[1] + b[1]) || 1, nx = (a[0] + b[0]) / l, nz = (a[1] + b[1]) / l;
    return { ...p, nx, nz, bend: 1 / Math.max(0.45, nx * b[0] + nz * b[1]) };
  });
}
/** The moles (w19): { id, wall (thickness), high (over the walk), back: the low wall's outer face from the head to the land [{ x, z, top, floor (paving inside it), nx, nz (inland), bend }], walk: outline of the
 *  concrete walk [{ x, z, y }] }. The harbour side is in quayEdges(). */
export const moles = (data) => (data.moles ?? []).map((m) => {
  const back = mitred(quads(m.back, 3).map(([x, z, y]) => ({ x, z, top: data.lake + y }))), n = m.back.length / 3, end = m.rest ? m.back.slice((n - m.rest) * 3) : null;
  let rest = false;                                         // from there on the wall is a kerb beside open paving at `level`
  for (const p of back) { rest ||= !!end && Math.hypot(p.x - end[0], p.z - end[1]) < 0.01; p.floor = rest ? data.lake + m.level : p.top - m.high; }
  return { id: m.id, wall: m.wall, high: m.high, lamps: m.lamps ?? [], back, walk: rows(m.walk, 3).map(([x, z, y]) => ({ x, z, y: data.lake + y })) };
});
/** Is (x, z) in the outline [{ x, z }]? */
export function within(P, x, z) {
  let on = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i].z > z) !== (P[j].z > z) && x < ((P[j].x - P[i].x) * (z - P[i].z)) / (P[j].z - P[i].z) + P[i].x) on = !on;
  return on;
}

const BESIDE = 0.35;             // m: the stones along a mole lie on a bank this far under its walk
/** The ground is cut along those edges and all round the moles, so the paving ends right at the stone and nothing of it looks out. */
function edgeCuts(data) {
  const E = quayEdges(data), M = moles(data), out = [];
  for (const e of E) {
    const m = M.find((q) => q.id === e.id), P = e.pts.map(({ x, z, y, foot }) => ({ x, z, y: y - e.up, foot }));
    if (m) for (const { x, z, floor } of m.back) if (Math.hypot(x - P.at(-1).x, z - P.at(-1).z) > 0.1) P.push({ x, z, y: floor, foot: floor - BESIDE });
    const first = P[0], joins = out.find((q) => Math.hypot(q.at(-1).x - first.x, q.at(-1).z - first.z) < 0.3);
    if (joins) joins.push(...P.slice(1)); else out.push(P);
  }
  return out.map((P) => cutLine('shore:quay', [...P].reverse()));
}

/** The flush coping along the paving's edge: per point the height, over whatever ground lies under the slab. */
export function copingPoints(s, lake, ground) {
  if (!(s.cope > 0)) return [];
  const P = edgePoints(s, lake);
  const top = P.map((p) => {
    let g = -Infinity;
    for (const d of [0, 0.33, 0.67, 1]) g = Math.max(g, ground(p.x - p.nx * s.cope * d, p.z - p.nz * s.cope * d));
    const back = ground(p.x - p.nx * (s.cope + 0.6), p.z - p.nz * (s.cope + 0.6));   // never a kerb over the paving that is drawn behind it
    return Math.max(Math.min(p.y, back + 0.12), Math.min(p.y + RISE, g)) + LIP;
  });
  return P.map((p, i) => ({ ...p, top: Math.max(top[i], (top[Math.max(0, i - 1)] + 2 * top[i] + top[Math.min(P.length - 1, i + 1)]) / 4) }));
}

const hash = (a, b, c = 0) => { const s = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453; return s - Math.floor(s); };

const WAY_CLEAR = 0.35;          // m from the edge of a walk to the middle of a stone

/** Is (x, z) on one of the walks and steps along the banks (data.ways, w19)? */
const onWalk = (ways, x, z) => ways.some(([a, b, c, d, half]) => {
  const ex = c - a, ez = d - b, u = Math.max(0, Math.min(1, ((x - a) * ex + (z - b) * ez) / (ex * ex + ez * ez || 1)));
  return Math.hypot(x - a - u * ex, z - b - u * ez) < half + WAY_CLEAR;
});

/** Blocks of stone on the banks: [{ x, y, z, r, seed }], y = where the middle of the block lies. */
export function stones(data, ground) {
  const out = [], frames = data.decks.map((d) => deckFrame(d, data.lake)), runs = parapets(data);
  data.shores.forEach((s, k) => {
    if (s.kind !== 'riprap') return;
    const P = edgePoints(s, data.lake), step = s.gap ?? 1, big = step > 1 ? 1.34 : 1;   // `gap`: the blocks of the moles are larger and lie wider apart (photo of 2023), none deep under water
    let along = 0;
    for (let i = 0; i + 1 < P.length; i++) {
      const a = P[i], b = P[i + 1], L = Math.hypot(b.x - a.x, b.z - a.z);
      for (; along < L; along += 0.82 * step) {
        const t = along / L, x0 = a.x + (b.x - a.x) * t, z0 = a.z + (b.z - a.z) * t, nx = a.nx + (b.nx - a.nx) * t, nz = a.nz + (b.nz - a.nz) * t;
        const from = s.both ? -s.w / 2 : 0.45, to = s.both ? s.w / 2 : s.w + 0.5;
        for (let d = from, j = 0; d <= to; d += 0.86 * step, j++) {
          const e = hash(x0, z0, j + k), f = hash(z0, x0, j + 9), x = x0 + nx * (d + (e - 0.5) * 0.5) - nz * (f - 0.5) * 0.7, z = z0 + nz * (d + (e - 0.5) * 0.5) + nx * (f - 0.5) * 0.7;
          const g = ground(x, z);
          if (!(g > data.lake - (s.gap ? 0.75 : 0.95)) || frames.some((q) => q.has(x, z, 0.3)) || onWalk(data.ways ?? [], x, z)) continue;
          const wall = atParapet(runs, x, z, 3);
          if (wall && wall.v < 0.2) continue;      // behind a parapet: on the paving of a lookout
          const r = (0.42 + 0.34 * hash(x, z, 3) * hash(z, x, 5) + (d > to * 0.6 ? 0.12 : 0)) * big;
          // the first row stays under the coping, the others lie on the bank a third deep
          let y = g + r * 0.22;
          if (!s.both && d < 0.9) y = Math.min(y, a.y - r * 0.55);
          if (y > data.lake + 2.6) continue;       // up in a garden, not on the bank
          out.push({ x, y, z, r, seed: Math.floor(e * 9973) });
        }
      }
      along -= L;
    }
  });
  return out;
}

/** The steps of the long basin: per station { x, z, nx, nz (away from the water), top (absolute) }. */
export function basinCurve(basin, lake) {
  const c = basin.curve, out = [];
  for (let i = 0; i < c.length; i += 5) out.push({ x: c[i], z: c[i + 1], nx: c[i + 2], nz: c[i + 3], top: lake + Math.max(c[i + 4], basin.water + 0.06) });
  return out;
}
export const basinRing = (basin) => {
  const ring = [];
  for (let i = 0; i < basin.curve.length; i += 5) ring.push([basin.curve[i], basin.curve[i + 1]]);
  for (let i = 2; i + 3 < basin.edge.length; i += 2) ring.push([basin.edge[i], basin.edge[i + 1]]);
  return ring;
};
/** The basin with its steps, and `past` m of what comes behind them. (The steps end square: at both ends the line goes back to the water's edge.) */
export const basinOutline = (basin, past = 0) => {
  const ring = basinRing(basin), c = basin.curve, n = c.length / 5, W = basin.tread * basin.treads + past;
  const back = Array.from({ length: n }, (_, i) => [c[5 * i] + c[5 * i + 2] * W, c[5 * i + 1] + c[5 * i + 3] * W]);
  return [ring[0], ...back, ring[n - 1], ...ring.slice(n)];
};
/** The basin as an opening in the ground (src/world/stairs/pits.js). */
/** Where water splashes, for the sound: [{ x, z, style }], style 1 with jets or wide, 0 a small one (as in props.json). */
export function splashes(data) {
  const out = data.basin.jets.map(([x0, z0, x1, z1]) => ({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, style: 1 }));
  out.push({ x: data.basin.spring[0], z: data.basin.spring[1], style: 1 });
  for (const f of data.fountains) {
    if (f.osm === OF.osm) { out.push({ x: OF.sound[0], z: OF.sound[1], style: 1 }); continue; }
    if (f.osm === MB.osm) { out.push({ x: mirrorSound[0], z: mirrorSound[1], style: 1 }); continue; }
    let x = 0, z = 0, r = 0; const n = f.ring.length / 2;
    for (let i = 0; i < n; i++) { x += f.ring[2 * i] / n; z += f.ring[2 * i + 1] / n; }
    for (let i = 0; i < n; i++) r = Math.max(r, Math.hypot(f.ring[2 * i] - x, f.ring[2 * i + 1] - z));
    out.push({ x, z, style: f.jets || r > 6 ? 1 : 0 });
  }
  return out;
}

export const basinPool = ({ basin: B, lake }) => ({ id: 'basin', water: lake + B.water, ring: basinRing(B), steps: basinCurve(B, lake), W: B.tread * B.treads });
/** All basins that lie in an opening of the ground, the pit of the old turntable, the open stairs north of the museums' square. */
export const groundPools = (data) => [basinPool(data), olympicPool(), mirrorPool(), ...fountainPools(), turntablePool(), arcadesPool()];
export const pairs = (flat) => { const r = []; for (let i = 0; i < flat.length; i += 2) r.push([flat[i], flat[i + 1]]); return r; };

/** Height of the ground round a fountain's outline (its rim stands on the highest of it). */
export function rimGround(f, ground) {
  let g = -Infinity, lo = Infinity;
  for (const [x, z] of pairs(f.ring)) { const y = ground(x, z); g = Math.max(g, y); lo = Math.min(lo, y); }
  return { hi: Math.min(g, lo + 0.5), lo };
}
/** Steps from the paving down to a deck: [{ a, b, y, t, from, to }]. The bathing deck's are drawn on the photo; a low jetty gets its own, a deck's width, from where the bank ends. */
export function deckSteps(d, lake, ground) {
  const F = deckFrame(d, lake);
  let a, b, g;
  if (d.steps) {
    [a, b] = d.steps;
    g = Math.max(ground(a[0] - F.t[0] * 0.8, a[1] - F.t[1] * 0.8), ground(b[0] - F.t[0] * 0.8, b[1] - F.t[1] * 0.8));
  } else {
    const N = Math.floor((F.L * 0.55 + 1) / 0.25), bank = Array.from({ length: N + 1 }, (_, i) => ground(...F.P(i * 0.25 - 1, 0)));
    g = Math.max(...bank);
    if (g - F.y(0) < 0.35) return null;
    const u = bank.findLastIndex((y) => y > g - 0.2) * 0.25 - 1;
    a = F.P(u, -F.half); b = F.P(u, F.half);
  }
  const y0 = F.y(0), rise = Math.max(0, g - y0), n = Math.max(1, Math.round(rise / 0.17) - 1);
  return Array.from({ length: n }, (_, i) => ({ a, b, t: F.t, y: y0 + (rise * (n - i)) / (n + 1), from: i * 0.32, to: (i + 1) * 0.32 }));
}
