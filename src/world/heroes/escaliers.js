// Escaliers du Marché: the covered wooden stairs between the Rue de la Mercerie and the cathedral, as measured (w19). Node-safe.
// Data: heroes.json `escaliers` (pipeline/heroes/escaliers.json, by hand: treads, walls and roofs from the laser survey of 2025). The ground is open along
// the flights as along every stair (src/world/stairs/pits.js): the way up is the ground itself. Here is what one sees (wooden steps, walls, posts,
// roofs that rise with the stairs and are flat across them) and what holds a rider; render, colliders, camera ceiling and tests read one layout().
import { Flight, EDGE } from '../stairs/pits.js';
import { treads } from '../stairs/mesh.js';
import { Builder, rgb, obox, cyl } from './geom.js';

const THICK = 0.32;            // m: a wall beside the treads; posts stand on its middle
const POST = 0.085;            // m: half a post
export const LANDING = 0.8;    // m: a level strip longer than this is paved (by the roads layer), not a step
const SLAB = 0.1, RAFTER = 0.11, BEAM = 0.2;
export const ROOF = SLAB + RAFTER + BEAM;   // m from the top of the tiles down to the underside of the beams
const INSET = 0.38;            // m: a beam lies this far in from the edge of its roof at least

// Real albedo (sRGB), from the photos: brown flat tiles, wood nearly black under the roofs and worn orange where people touch it, treads grey-brown
// with warm fronts, sandstone; the wall over the yard is white roughcast.
const C = {
  tile: ['#87654f', '#7c5c49', '#735444', '#8c6b55'], ridge: '#6b5040', slab: '#4b3022', board: '#6b4936', rafter: '#382c24', beam: '#3a2f27', post: '#42342a', brace: '#3b3028', verge: '#2f2620', gutter: '#4d3626',
  tread: ['#766a5c', '#6d6154', '#7d7162'], worn: '#8b7f6e', nose: '#82674f', riser: ['#755440', '#7d5b46', '#6b4c39'], foot: '#5e574d',
  stone: ['#918878', '#8a8172', '#978e7e'], cap: '#a29a89', granite: ['#93908a', '#8b8882'], graniteCap: '#a5a29b', plaster: '#c9c2b6', ashlar: '#b0a184', edge: '#857d70', rail: '#7a563c', iron: '#1f2022', lampFrame: '#262422', lamp: '#ffd9a0',
};
const hash = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const pick = (list, i) => list[Math.floor(hash(i) * list.length) % list.length];

/** One roof: rows across the stairs, [left x, z, right x, z, top of the tiles]. */
export class Roof {
  constructor(d) {
    this.d = d;
    this.rows = d.rows.map(([ax, az, bx, bz, y]) => ({ l: [ax, y, az], r: [bx, y, bz] }));
    this.faces = this.rows.slice(1).flatMap((q, k) => { const p = this.rows[k]; return [[p.l, p.r, q.r], [p.l, q.r, q.l]]; });
    const X = this.rows.flatMap((p) => [p.l[0], p.r[0]]), Z = this.rows.flatMap((p) => [p.l[2], p.r[2]]);
    this.box = [Math.min(...X), Math.min(...Z), Math.max(...X), Math.max(...Z)];
  }

  /** Top of the tiles over (x, z); NaN beside the roof. */
  at(x, z) {
    const b = this.box;
    if (x < b[0] || x > b[2] || z < b[1] || z > b[3]) return NaN;
    for (const [a, p, q] of this.faces) {
      const ux = p[0] - a[0], uz = p[2] - a[2], vx = q[0] - a[0], vz = q[2] - a[2], det = ux * vz - uz * vx;
      if (Math.abs(det) < 1e-9) continue;
      const u = ((x - a[0]) * vz - (z - a[2]) * vx) / det, v = (ux * (z - a[2]) - uz * (x - a[0])) / det;
      if (u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6) return a[1] + (p[1] - a[1]) * u + (q[1] - a[1]) * v;
    }
    return NaN;
  }

  /** The point `m` metres in from the left (from the right: `-m`) edge at row k + f; y: top of the tiles. */
  edge(k, f, m) {
    const p = this.rows[k], q = this.rows[Math.min(k + 1, this.rows.length - 1)], mix = (a, b) => a.map((v, i) => v + (b[i] - v) * f), l = mix(p.l, q.l), r = mix(p.r, q.r);
    const w = Math.hypot(r[0] - l[0], r[2] - l[2]) || 1, t = m >= 0 ? m / w : 1 + m / w;
    return l.map((v, i) => v + (r[i] - v) * t);
  }
}

/** Everything both drawn and solid: flights with their opening, roofs, walls [{ f, side, kind, thick, at: [{ s, y: treads, top, out: foot outside }] }], posts. */
export function layout({ flights = [], roofs = [], retaining = [] }, hf) {
  const F = flights.map((d) => ({ d, f: hf.pits?.flights.find((q) => q.id === d.id) ?? new Flight(d) })), R = roofs.map((d) => new Roof(d)), q = {};
  const under = (x, z, y) => { let best = NaN; for (const r of R) { const t = r.at(x, z); if (t > y + 1 && !(t >= best)) best = t; } return best; };
  const walls = [];
  for (const { d, f } of F) for (const [side, a, b, kind, h] of d.walls ?? []) {
    const n = Math.max(1, Math.round((b - a) / 0.5)), S = [...new Set([...Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n), ...f.P.map((p) => p.s).filter((s) => s > a + 0.05 && s < b - 0.05)])].sort((u, v) => u - v).filter((s, i, A) => !i || s - A[i - 1] > 0.06);
    let at = S.map((s) => {
      const y = f.height(s), g = f.beside(side, s), high = Number.isFinite(g) ? Math.max(y, Math.min(g, kind === 'terrace' ? Infinity : y + 1.2)) : y;
      f.at(s, side * (f.half + THICK + 0.25), q);
      const low = Math.min(hf.getHeight(q.x, q.z), y);
      f.at(s, side * f.half * 0.8, q);     // (the roof ends at the house's wall)
      const top = kind === 'ashlar' ? under(q.x, q.z, y) - SLAB - 0.02 : high + h;
      return { s, y, top, out: low - 0.45 };
    });
    if (kind === 'ashlar') { // past the end of the roof: as high as where it ends
      const roofed = at.filter((o) => Number.isFinite(o.top)), near = (s) => roofed.reduce((u, v) => (Math.abs(v.s - s) < Math.abs(u.s - s) ? v : u));
      at = roofed.length ? at.map((o) => (Number.isFinite(o.top) ? o : { ...o, top: Math.max(o.y, near(o.s).top) })) : [];
    }
    if (kind !== 'ashlar') at = at.map((o, i) => { // its top runs evenly, not up and down with single stones of the survey
      const N = at.slice(Math.max(0, i - 2), i + 3), m = N.reduce((u, v) => u + v.s, 0) / N.length, y = N.reduce((u, v) => u + v.top, 0) / N.length, k = N.reduce((u, v) => u + (v.s - m) * (v.top - y), 0) / (N.reduce((u, v) => u + (v.s - m) ** 2, 0) || 1);
      return { ...o, top: Math.max(o.y + 0.15, y + k * (o.s - m)) };
    });
    if (at.length) walls.push({ f, side, kind, thick: THICK, at: thin(at) });
  }
  // walls that stand by themselves: a line of no width, its low side on the right
  for (const d of retaining) {
    const p = d.p, f = new Flight({ id: d.id, p: p.flatMap((v) => [v[0], v[1]]), w: 0, y: [0, p[0][2], 1e-3, p[0][2]], n: [0] });
    f.y = f.P.flatMap((v, k) => [v.s, p[k][2]]);
    walls.push({ f, side: -1, kind: d.kind, rail: !!d.rail, thick: d.thick ?? THICK, at: f.P.map((v, k) => { const w = d.thick ?? THICK; f.at(v.s, -w - 0.25, q); return { s: v.s, y: p[k][2], top: p[k][4], out: Math.min(p[k][3], hf.getHeight(q.x, q.z)) - 0.45 }; }) });
  }
  /** Top of the wall over (s, side) of a flight, or null. */
  const wallAt = (f, side, s) => {
    for (const w of walls) if (w.f === f && w.side === side && s >= w.at[0].s - 0.05 && s <= w.at.at(-1).s + 0.05) {
      let k = 0; while (k + 2 < w.at.length && s > w.at[k + 1].s) k++;
      const a = w.at[k], b = w.at[k + 1]; return a.top + (b.top - a.top) * Math.min(1, Math.max(0, (s - a.s) / (b.s - a.s || 1)));
    }
    return null;
  };
  const posts = [];
  for (const r of R) {
    const { f } = F.find((v) => v.d.id === r.d.flight) ?? {};
    const add = (x, z, tx, tz, wall, side, s) => {
      const g = hf.getHeight(x, z), t = r.at(x, z);
      if (!(t > g + 1)) return;
      posts.push({ x, z, tx, tz, r, f, side, s, wall, foot: (wall ?? g) - 0.03, top: t - ROOF });
    };
    if (f) for (const [side, a, b, gap] of r.d.posts ?? []) {
      const n = Math.max(1, Math.round((b - a) / gap));
      for (let i = 0; i <= n; i++) { const s = a + ((b - a) * i) / n; f.at(s, side * (f.half + THICK / 2), q); add(q.x, q.z, q.tx, q.tz, wallAt(f, side, s), side, s); }
    }
    const L = r.d.at ?? [];
    L.forEach(([x, z], i) => { const a = L[Math.max(0, i - 1)], b = L[Math.min(L.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l) add(x, z, (b[0] - a[0]) / l, (b[1] - a[1]) / l, null, 0, 0); else { f.locate(x, z, q); const s = q.s; f.at(s, 0, q); add(x, z, q.tx, q.tz, null, 0, s); } });
  }
  return { flights: F, roofs: R, walls, posts, under, wallAt };
}

/** Stations of a wall without those on a straight line between their neighbours. */
function thin(at) {
  const keep = [at[0]];
  for (let a = 0; a < at.length - 1;) {
    let b = a + 1;
    while (b + 1 < at.length && at[b + 1].s - at[a].s < 5 && at.slice(a + 1, b + 1).every((o) => ['top', 'out', 'y'].every((k) => Math.abs(at[a][k] + ((at[b + 1][k] - at[a][k]) * (o.s - at[a].s)) / (at[b + 1].s - at[a].s) - o[k]) < (k === 'top' ? 0.02 : 0.12)))) b++;
    keep.push(at[b]); a = b;
  }
  return keep;
}

/** Underside of the beams over (x, z) for the camera (ctx.cameraCeilings), null beside the roofs. */
export function escaliersCeiling({ roofs = [] }) {
  const R = roofs.map((d) => new Roof(d));
  return (x, z) => { let y = null; for (const r of R) { const t = r.at(x, z); if (t === t && (y === null || t - ROOF < y)) y = t - ROOF; } return y; };
}

/** Walls and posts. The way up needs nothing: the heightfield has the treads. */
export function escaliersColliders(world, data, hf) {
  const L = layout(data, hf), q = {}, counts = { walls: 0, posts: 0 };
  for (const { f, side, kind, rail, thick, at } of L.walls) for (let i = 0; i + 1 < at.length; i++) {
    const a = at[i], b = at[i + 1], cuts = [a.s, ...f.P.map((p) => p.s).filter((s) => s > a.s + 0.01 && s < b.s - 0.01), b.s];
    for (let k = 0; k + 1 < cuts.length; k++) for (const t of [0.02, thick]) {
      f.at(cuts[k], side * (f.half + t), q); const x = q.x, z = q.z; f.at(cuts[k + 1], side * (f.half + t), q);
      // a rider can't step over it from either side: as high as a railing over the treads, and over its own top where one stands on it
      world.addWall(x, z, q.x, q.z, { yMin: Math.min(a.out, b.out), yMax: Math.max(Math.min(a.top, b.top) + (kind === 'iron' || rail ? 0.9 : 0), Math.max(a.y, b.y) + 0.9), kind: 'wall', id: `escaliers:${f.id}` });
      counts.walls++;
    }
  }
  for (const p of L.posts) { world.addCircle(p.x, p.z, POST + 0.03, { yMin: p.foot - 0.5, yMax: p.top, kind: 'prop', id: 'escaliers-post' }); counts.posts++; }
  return counts;
}

// ------------------------------------------------------------------ drawing
/** Square timber from a to b: half width w along `side`, half thickness t across both. */
export function strut(B, a, b, side, w, t, col) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], sx = side[0] * w, sy = side[1] * w, sz = side[2] * w;
  let ux = sy * dz - sz * dy, uy = sz * dx - sx * dz, uz = sx * dy - sy * dx;
  const ul = Math.hypot(ux, uy, uz) || 1;
  ux = (ux / ul) * t; uy = (uy / ul) * t; uz = (uz / ul) * t;
  const c = (p, i, j) => [p[0] + sx * i + ux * j, p[1] + sy * i + uy * j, p[2] + sz * i + uz * j];
  B.hexa([c(a, -1, -1), c(b, -1, -1), c(b, 1, -1), c(a, 1, -1), c(a, -1, 1), c(b, -1, 1), c(b, 1, 1), c(a, 1, 1)], col, { bottom: true });
}

/** Beam along points on its upper edge: half width w, height h down from there. */
function beam(B, P, w, h, col) {
  for (let i = 0; i + 1 < P.length; i++) {
    const a = P[i], b = P[i + 1], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, nx = (-(b[2] - a[2]) / l) * w, nz = ((b[0] - a[0]) / l) * w;
    const c = (p, s, y) => [p[0] + nx * s, p[1] + y, p[2] + nz * s];
    B.hexa([c(a, -1, -h), c(b, -1, -h), c(b, 1, -h), c(a, 1, -h), c(a, -1, 0), c(b, -1, 0), c(b, 1, 0), c(a, 1, 0)], col, { bottom: true });
  }
}
const down = (p, h) => [p[0], p[1] - h, p[2]];

// The wood texture has seven planks side by side on 2 m, their joints here; planks lie across the stairs, so `u` runs along them.
const JOINTS = [0.033, 0.333, 0.625, 0.908, 1.192, 1.475, 1.75], HOLE = 0.016;

function steps(B, f, no) {
  const T = treads(f), q = {}, h = f.half + 0.02, P = (s, t, y, u = 0) => { f.at(s, t, q); return Object.assign([q.x, y, q.z], { uv: [u, t + 0.37 * no] }); };
  const top = (t, end) => (typeof t[2] === 'number' ? t[2] : t[2][end]);
  let count = 0;
  B.use('wood'); B.uvp = (p) => p.uv;
  for (let k = 0; k < T.length; k++) {
    const [a, b] = T[k], y0 = top(T[k], 0), y1 = top(T[k], 1);
    if (b - a <= LANDING) { // two planks, worn paler along the middle of the way
      const cut = [a, ...f.P.map((p) => p.s).filter((s) => s > a + 0.01 && s < b - 0.01), b], j = Math.floor(hash(no + 11 * k) * 5), u0 = JOINTS[j] + 0.012, u1 = JOINTS[j + 2] - 0.012;
      const col = rgb(pick(C.tread, no + k), 0.92 + 0.16 * hash(no + 3 * k)), mid = rgb(C.worn, 0.9 + 0.12 * hash(no + 5 * k));
      for (let i = 0; i + 1 < cut.length; i++) {
        const v = cut[i], w = cut[i + 1], g = (s) => (s - a) / (b - a || 1), y = (s) => y0 + (y1 - y0) * g(s), u = (s) => u0 + (u1 - u0) * g(s);
        for (const [t0, t1, c] of [[-h, -0.45, col], [-0.45, 0.45, mid], [0.45, h, col]]) B.quad(P(v, t0, y(v), u(v)), P(w, t0, y(w), u(w)), P(w, t1, y(w), u(w)), P(v, t1, y(v), u(v)), c);
      }
    }
    if (k + 1 < T.length) { // the front of the higher one: a rounded nosing that stands out a little over a board as high as the step
      const lo = Math.min(y1, top(T[k + 1], 0)), hi = Math.max(y1, top(T[k + 1], 0)), d = top(T[k + 1], 0) > y1 ? -1 : 1;
      if (hi - lo < 0.01) continue;
      const nose = b + d * 0.03, face = Math.min(0.045, (hi - lo) * 0.4), c = rgb(C.nose, 0.94 + 0.14 * hash(no + 7 * k)), j = JOINTS[Math.floor(hash(no + 13 * k) * 6)] + 0.03;
      B.quad(P(nose, -h, hi - face, j), P(nose, h, hi - face, j), P(nose, h, hi, j + face), P(nose, -h, hi, j + face), c);
      B.quad(P(nose, -h, hi, j), P(nose, h, hi, j), P(b, h, hi + 0.001, j + 0.03), P(b, -h, hi + 0.001, j + 0.03), c);
      B.quad(P(nose, -h, hi - face, j), P(nose, h, hi - face, j), P(b, h, hi - face, j + 0.03), P(b, -h, hi - face, j + 0.03), rgb(C.verge));
      B.quad(P(b, -h, lo - 0.02, j), P(b, h, lo - 0.02, j), P(b, h, hi - face, j + 0.2), P(b, -h, hi - face, j + 0.2), rgb(pick(C.riser, no + 9 * k), 0.9 + 0.2 * hash(no + 9 * k)));
      // two round holes in each board
      if (hi - lo > 0.1) for (const t of [-0.5, 0.5]) {
        const e = t + 0.25 * (hash(no + 17 * k + t) - 0.5), y = lo + 0.055, s = b + d * 0.004, R = [0, 1, 2, 3, 4, 5].map((i) => P(s, e + HOLE * Math.cos((i * Math.PI) / 3), y + HOLE * Math.sin((i * Math.PI) / 3))), c = rgb('#0c0a09');
        for (let i = 1; i < 5; i++) B.tri(R[0], R[i], R[i + 1], c);
      }
      count++;
    }
  }
  B.uvp = null;
  // both ends go into the ground
  B.use('stone');
  for (const [s, y] of [[0, top(T[0], 0)], [f.L, top(T.at(-1), 1)]]) B.quad(P(s, -h, y - 0.4), P(s, h, y - 0.4), P(s, h, y), P(s, -h, y), rgb(C.foot));
  return count;
}

/** Cross-section of a wall's head: [share of the thickness, m under its top]. */
const HEAD = [[0, 0.1], [0.12, 0.03], [0.35, 0], [0.65, 0], [0.88, 0.03], [1, 0.1]];

function wall(B, w, no) {
  const { f, side, kind, thick, at } = w, q = {}, P = (s, u, y) => { f.at(s, side * (f.half + u), q); return [q.x, y, q.z]; };
  const flat = kind === 'ashlar', head = flat ? [[0, 0], [1, 0]] : HEAD;
  const face = (i) => (Array.isArray(C[kind]) ? pick(C[kind], no + i) : C[kind] ?? pick(C.stone, no + i)), front = face(0), back = kind === 'iron' ? C.plaster : face(1), cap = kind === 'granite' ? C.graniteCap : C.cap;
  for (let i = 0; i + 1 < at.length; i++) {
    const a = at[i], b = at[i + 1];
    B.use(flat ? 'ashlar' : 'stone');
    B.quad(P(a.s, 0, a.y - 0.45), P(b.s, 0, b.y - 0.45), P(b.s, 0, b.top - head[0][1]), P(a.s, 0, a.top - head[0][1]), rgb(front, 0.95 + 0.08 * hash(no + i)));
    B.quad(P(a.s, thick, a.out), P(b.s, thick, b.out), P(b.s, thick, b.top - head[0][1]), P(a.s, thick, a.top - head[0][1]), rgb(back, 0.95 + 0.08 * hash(no + i + 5)));
    for (let k = 0; k + 1 < head.length; k++) {
      const [u, d] = head[k], [v, e] = head[k + 1];
      B.quad(P(a.s, u * thick, a.top - d), P(b.s, u * thick, b.top - d), P(b.s, v * thick, b.top - e), P(a.s, v * thick, a.top - e), rgb(flat ? C.ashlar : cap, 0.95 + 0.08 * hash(no + i)));
    }
  }
  for (const o of [at[0], at.at(-1)]) { // both ends closed
    const y = Math.min(o.out, o.y - 0.45), c = rgb(front);
    B.quad(P(o.s, 0, y), P(o.s, thick, y), P(o.s, thick, o.top - head[0][1]), P(o.s, 0, o.top - head[0][1]), c);
    if (!flat) for (let k = 0; k + 1 < head.length; k++) { const [u, d] = head[k], [v, e] = head[k + 1]; B.quad(P(o.s, u * thick, o.top - 0.1), P(o.s, v * thick, o.top - 0.1), P(o.s, v * thick, o.top - e), P(o.s, u * thick, o.top - d), c); }
  }
  if (kind === 'iron' || w.rail) railing(B, at, (s, y) => P(s, thick * 0.5, y));
}

/** Wrought iron: upright bars between a rail over the wall and a handrail. */
function railing(B, at, P) {
  const col = rgb(C.iron), H = 0.86, top = (s) => { let k = 0; while (k + 2 < at.length && s > at[k + 1].s) k++; const a = at[k], b = at[k + 1]; return a.top + ((b.top - a.top) * (s - a.s)) / (b.s - a.s || 1); };
  B.use('paint');
  const a = at[0].s + 0.08, b = at.at(-1).s - 0.08, n = Math.max(1, Math.round((b - a) / 0.14)), line = (h) => at.map((o, i) => { const s = i === 0 ? a : i === at.length - 1 ? b : o.s; return P(s, top(s) + h); });
  beam(B, line(H), 0.022, 0.014, col); beam(B, line(0.1), 0.012, 0.012, col);
  // straight and wavy bars in turn
  for (let i = 0; i <= n; i++) {
    const s = a + ((b - a) * i) / n, post = i % 9 === 0, r = post ? 0.016 : 0.008, y0 = top(s) - 0.02, y1 = top(s) + H - 0.01, wave = !post && i % 2 ? 6 : 1;
    const ring = (k) => { const p = P(s + (wave > 1 && k > 0 && k < wave ? (k % 2 ? 0.014 : -0.014) : 0), y0 + ((y1 - y0) * k) / wave); return [[-r, -r], [r, -r], [r, r], [-r, r]].map(([u, v]) => [p[0] + u, p[1], p[2] + v]); };
    for (let k = 0, g = ring(0); k < wave; k++) { const h = ring(k + 1); for (let e = 0; e < 4; e++) { const o = (e + 1) % 4; B.quad(g[e], g[o], h[o], h[e], col); } g = h; }
  }
}

/** Where no wall stands beside the treads: a flush edge stone over the rim of the opening. */
function edges(B, L, { f }, hf) {
  const q = {}, n = Math.ceil(f.L / 0.4), W = EDGE - 0.02;
  B.use('stone');
  for (const side of [-1, 1]) for (let i = 0; i < n; i++) {
    const a = (f.L * i) / n, b = (f.L * (i + 1)) / n;
    if (L.wallAt(f, side, (a + b) / 2) !== null) continue;
    const c = (s) => { f.at(s, side * (f.half + W + 0.04), q); const y = f.height(s), g = hf.getHeight(q.x, q.z); return { y, top: Math.abs(g - y) < 0.7 ? Math.max(y, g) + 0.012 : y + 0.012 }; }, A = c(a), Bb = c(b), P = (s, u, y) => { f.at(s, side * (f.half + u), q); return [q.x, y, q.z]; }, col = rgb(C.edge, 0.95 + 0.1 * hash(i));
    B.quad(P(a, 0, A.top), P(b, 0, Bb.top), P(b, W, Bb.top), P(a, W, A.top), col);
    B.quad(P(a, 0, A.y - 0.4), P(b, 0, Bb.y - 0.4), P(b, 0, Bb.top), P(a, 0, A.top), col);
    B.quad(P(a, W, A.y - 0.5), P(b, W, Bb.y - 0.5), P(b, W, Bb.top), P(a, W, A.top), col);
  }
}

function roof(B, r, no) {
  const R = r.rows, n = R.length, up = [0], add = (p, q) => Math.hypot((p.l[0] + p.r[0] - q.l[0] - q.r[0]) / 2, p.l[1] - q.l[1], (p.l[2] + p.r[2] - q.l[2] - q.r[2]) / 2);
  for (let k = 1; k < n; k++) up.push(up[k - 1] + add(R[k], R[k - 1]));
  const lift = (p, y) => [p[0], p[1] + y, p[2]], rise = (k) => R[k + 1].l[1] > R[k].l[1];
  const width = (p) => Math.hypot(p.r[0] - p.l[0], p.r[2] - p.l[2]);
  // tiles: courses across the slope, counted from the eaves
  B.use('tiles');
  for (let k = 0; k + 1 < n; k++) {
    const a = R[k], b = R[k + 1], uv = new Map(), M = 4, V = (j) => (rise(k) ? up[j] : up[n - 1] - up[j]);
    for (let i = 0; i < M; i++) {
      const at = (p, j, u) => { const v = p.l.map((c, q) => c + (p.r[q] - c) * u); uv.set(v, [u * width(p) - width(p) / 2, V(j)]); return v; };
      B.uvp = (p) => uv.get(p);
      B.quad(at(a, k, i / M), at(a, k, (i + 1) / M), at(b, k + 1, (i + 1) / M), at(b, k + 1, i / M), rgb(pick(C.tile, no + 5 * k + i), 0.93 + 0.14 * hash(no + 3 * k + 7 * i)));
    }
    B.uvp = null;
  }
  B.use('wood');
  for (let k = 0; k + 1 < n; k++) {
    const a = R[k], b = R[k + 1];
    // battens from below, 9 cm wide, laid across the rafters
    const S = [[a, 'l', k], [a, 'r', k], [b, 'r', k + 1], [b, 'l', k + 1]].map(([p, e, j]) => Object.assign(lift(p[e], -SLAB), { uv: [up[j] * 3, e === 'l' ? 0 : width(p)] }));
    B.uvp = (p) => p.uv; B.quad(S[0], S[1], S[2], S[3], rgb(C.board, 0.95 + 0.1 * hash(no + k))); B.uvp = null;
    // the verges: a dark board along each side
    for (const e of ['l', 'r']) B.quad(lift(a[e], -0.2), lift(b[e], -0.2), lift(b[e], 0.025), lift(a[e], 0.025), rgb(C.verge));
    // rafters up the slope
    const m = Math.max(3, Math.round((width(a) + width(b)) / 2 / 0.62));
    for (let i = 0; i < m; i++) {
      const u = (i + 0.5) / m, p = a.l.map((c, q) => c + (a.r[q] - c) * u), q = b.l.map((c, j) => c + (b.r[j] - c) * u);
      beam(B, [lift(p, -SLAB), lift(q, -SLAB)], 0.038, RAFTER, rgb(C.rafter, 0.92 + 0.16 * hash(no + i + 3 * k)));
    }
  }
  // a board across both ends, and a gutter under the eaves
  for (const [k, j] of [[0, 1], [n - 1, n - 2]]) {
    const p = R[k], eave = R[j].l[1] > p.l[1];
    B.use('wood');
    B.quad(lift(p.l, eave ? -0.13 : -0.22), lift(p.r, eave ? -0.13 : -0.22), lift(p.r, eave ? 0 : 0.03), lift(p.l, eave ? 0 : 0.03), rgb(C.verge));
    if (!eave || r.d.gutter === 0) continue;
    const w = width(p), nx = (p.r[2] - p.l[2]) / w, nz = -(p.r[0] - p.l[0]) / w, out = (R[j].l[0] - p.l[0]) * nx + (R[j].l[2] - p.l[2]) * nz > 0 ? -1 : 1, rad = 0.065;
    B.use('paint');
    const ring = (e) => Array.from({ length: 6 }, (_, i) => { const a = Math.PI * (i / 5), d = rad - rad * Math.cos(a); return [e[0] + nx * out * d, e[1] - 0.05 - rad * Math.sin(a), e[2] + nz * out * d]; }), A = ring(p.l), Z = ring(p.r);
    for (let i = 0; i < 5; i++) B.quad(A[i], Z[i], Z[i + 1], A[i + 1], rgb(C.gutter));
  }
  // ridge tiles where both sides fall away
  B.use('tiles');
  for (let k = 1; k + 1 < n; k++) if (R[k].l[1] > R[k - 1].l[1] && R[k].l[1] > R[k + 1].l[1]) {
    const p = R[k], w = width(p), nx = (p.r[2] - p.l[2]) / w, nz = -(p.r[0] - p.l[0]) / w, S = [[-0.16, -0.05], [-0.09, 0.05], [0, 0.085], [0.09, 0.05], [0.16, -0.05]], c = (e, [d, y]) => [e[0] + nx * d, e[1] + y, e[2] + nz * d];
    for (let i = 0; i < 4; i++) B.quad(c(p.l, S[i]), c(p.r, S[i]), c(p.r, S[i + 1]), c(p.l, S[i + 1]), rgb(C.ridge));
  }
}

function frames(B, L, r, no) {
  const mine = L.posts.filter((p) => p.r === r), { f } = L.flights.find((v) => v.d.id === r.d.flight) ?? {}, q = {};
  const under = (x, z) => r.at(x, z) - SLAB - RAFTER;     // upper edge of the beams
  B.use('wood');
  // a beam on each side along the flight, over the posts, as far as the roof goes
  for (const side of f ? [-1, 1] : []) {
    let run = [];
    const done = () => { if (run.length > 1) beam(B, run, 0.08, BEAM, rgb(C.beam)); run = []; }, t = side * (f.half + THICK / 2);
    for (let s = -0.6; s <= f.L + 0.601; s += 0.3) {
      f.at(Math.min(f.L, Math.max(0, s)), t, q);
      const o = s < 0 ? s : s > f.L ? s - f.L : 0, x = q.x + q.tx * o, z = q.z + q.tz * o, y = under(x, z);
      if (y === y && y > f.height(s) + 1) run.push([x, y, z]); else done();
    }
    done();
  }
  // ... and across, from post to post or from a post to the wall on the other side
  const seen = new Set();
  for (const p of mine) {
    if (!p.side || seen.has(p)) continue;
    const o = mine.find((v) => v.side === -p.side && Math.abs(v.s - p.s) < 0.7 && !seen.has(v));
    seen.add(p); if (o) seen.add(o);
    f.at(p.s, -p.side * (f.half + THICK / 2), q);
    const e = o ?? { x: q.x, z: q.z }, y = under(e.x, e.z), a = [p.x, p.top + BEAM, p.z], b = [e.x, y === y ? y : a[1], e.z];
    beam(B, [a, b], 0.075, 0.18, rgb(C.beam, 1.06));
  }
  const free = mine.filter((p) => !p.side);
  if (free.length > 1) beam(B, [free[0], ...free, free.at(-1)].map((p, i, A) => { const e = i === 0 ? -0.5 : i === A.length - 1 ? 0.5 : 0; return [p.x + p.tx * e, p.top + BEAM, p.z + p.tz * e]; }), 0.085, BEAM, rgb(C.beam));
  mine.forEach((p, i) => {
    const hd = Math.atan2(p.tz, p.tx), n = [-p.tz, 0, p.tx], col = rgb(C.post, 0.92 + 0.16 * hash(no + i)), base = p.foot + (p.wall === null ? 0.3 : 0.17);
    B.use('stone'); obox(B, p.x, p.z, p.foot - 0.3, base, 0.16, 0.16, hd, rgb(C.cap, 0.96));
    B.use('wood');
    obox(B, p.x, p.z, base - 0.02, p.top + 0.02, POST, POST, hd, col);
    obox(B, p.x, p.z, p.top - 0.5, p.top + 0.01, 0.112, 0.112, hd, col, { bottom: true });
    const arm = (dx, dz, side) => {
      const x = p.x + dx * 0.68, z = p.z + dz * 0.68, y = under(x, z);
      if (y === y && y - BEAM > p.top - 0.7) strut(B, [p.x + dx * 0.08, p.top - 0.72, p.z + dz * 0.08], [x, Math.min(y - BEAM * 0.6, p.top + 0.5), z], side, 0.05, 0.06, rgb(C.brace));
    };
    for (const d of [-1, 1]) arm(p.tx * d, p.tz * d, n);
    if (p.side) arm(p.tz * p.side, -p.tx * p.side, [p.tx, 0, p.tz]);     // inwards, under the beam across
  });
  // upright boards that close the side between a wall and the roof
  for (const [side, a, b] of r.d.boards ?? []) {
    const n = Math.round((b - a) / 0.16), P = (s) => { f.at(s, side * (f.half + THICK / 2), q); const x = q.x, z = q.z; return [x, z, (L.wallAt(f, side, s) ?? f.height(s)) - 0.05, under(x, z)]; };
    for (let i = 0; i < n; i++) { const u = P(a + ((b - a) * i) / n), v = P(a + ((b - a) * (i + 0.94)) / n); if (u[3] === u[3] && v[3] === v[3]) B.quad([u[0], u[2], u[1]], [v[0], v[2], v[1]], [v[0], v[3], v[1]], [u[0], u[3], u[1]], rgb(C.board, 0.72 + 0.3 * hash(no + 11 * i))); }
  }
  // lanterns under the rafters
  for (const s of r.d.lamps ?? []) {
    f.at(s, 0, q);
    const y1 = under(q.x, q.z), y = y1 - 0.5, hd = Math.atan2(q.tz, q.tx), x = q.x, z = q.z;
    if (y1 !== y1) continue;
    B.use('paint');
    obox(B, x, z, y + 0.33, y1, 0.01, 0.01, hd, rgb(C.lampFrame));
    obox(B, x, z, y + 0.28, y + 0.34, 0.11, 0.11, hd, rgb(C.lampFrame), { bottom: true }); obox(B, x, z, y - 0.03, y, 0.09, 0.09, hd, rgb(C.lampFrame), { bottom: true });
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) obox(B, x + (a * q.tx - b * q.tz) * 0.085, z + (a * q.tz + b * q.tx) * 0.085, y, y + 0.28, 0.01, 0.01, hd, rgb(C.lampFrame));
    B.use('lamp'); obox(B, x, z, y, y + 0.28, 0.075, 0.075, hd, rgb(C.lamp));
  }
}

function handrails(B, L, { d, f }) {
  const q = {};
  B.use('wood');
  for (const [side, a, b] of d.hand ?? []) {
    const n = Math.max(1, Math.round((b - a) / 0.9)), P = (s, t, h) => { f.at(s, side * (f.half - t), q); return [q.x, f.height(s) + h, q.z]; };
    beam(B, Array.from({ length: n + 1 }, (_, i) => P(a + ((b - a) * i) / n, 0.1, 0.95)), 0.035, 0.085, rgb(C.rail));
    for (let i = 0; i <= n; i += 2) { const s = a + ((b - a) * i) / n; f.at(s, 0, q); strut(B, P(s, 0.1, 0.87), P(s, -0.06, 0.72), [q.tx, 0, q.tz], 0.018, 0.018, rgb(C.iron)); }
  }
}

/** builder: drawn near the stairs only; masonry: the house's own wall beside them, with the parapets. */
export function buildEscaliers(data, hf) {
  const B = new Builder('stone'), M = new Builder('ashlar'), L = layout(data, hf);
  let count = 0;
  L.flights.forEach((v, i) => { count += steps(B, v.f, 100 * i); edges(B, L, v, hf); handrails(B, L, v); });
  L.walls.forEach((w, i) => wall(w.kind === 'ashlar' ? M : B, w, 31 * i));
  L.roofs.forEach((r, i) => { roof(B, r, 57 * i); frames(B, L, r, 91 * i); });
  B.use('stone');
  return { builder: B, masonry: M, info: { steps: count, posts: L.posts.length, walls: L.walls.length, roofs: L.roofs.length } };
}
