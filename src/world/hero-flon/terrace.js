// Terrasse Jean-Monnet at Bel-Air, the square on the roof of house 800 (w19), as measured: pipeline/hero-flon/jean_monnet.{py,json} → flon.json `terrace`.
// Level red paving behind a railing between stone pillars, open towards the pavement of Bel-Air; five beds of wild flowers with timber decks to sit on, the
// glass lift under its flat canopy, a market tent, bins, the balustrades of the two escalators. The seven clipped trees stand in the trees layer
// (pipeline/trees/build.mjs), the steps of the escalators and their opening in the stairs layer (pipeline/stairs/by_hand.json 55346682).
// Node-safe (no three.js, no DOM). Owner: hero-flon agent.
import earcut from 'earcut';
import { hex, mul, mix, rnd, inside, outwardNormals } from './kit.js';
import { REGION, regionUV } from './layout.js';

const T = {
  paving: hex('#8d7368'), stone: hex('#b9b3a7'), pale: hex('#cfcac0'), white: hex('#e4e2dc'), soil: hex('#5c5a38'), meadow: hex('#5f7338'), wood: hex('#8d7f6c'), gap: hex('#4a4137'),
  iron: hex('#4a4d50'), steel: hex('#9a9ea1'), black: hex('#1b1c1d'), plate: hex('#4f5256'), canopy: hex('#cfd0ce'), glass: hex('#6f8486'), tent: hex('#f1f0ec'), bin: hex('#5d6063'),
};
const PILLAR = 5.3;                  // m from pillar to pillar of the railing
const STEP = 0.75;                   // m: strips of the walkable deck
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], len = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const along = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];

/** The level part of the paving: the outline with the line behind the open edge in place of the edge. */
export const levelRing = (d) => [...d.inner, ...d.outline.slice(d.edge.length - 1, -1)];

/** Height of the paving at (x, z), null off it. */
export function terraceHeight(d, x, z) {
  if (inside(levelRing(d), x, z)) return d.y;
  for (let i = 0; i + 1 < d.edge.length; i++) for (const [p, q, r] of edgeTriangles(d, i)) {
    const D = (q[0] - p[0]) * (r[2] - p[2]) - (r[0] - p[0]) * (q[2] - p[2]);
    if (Math.abs(D) < 1e-9) continue;
    const s = ((x - p[0]) * (r[2] - p[2]) - (r[0] - p[0]) * (z - p[2])) / D, t = ((q[0] - p[0]) * (z - p[2]) - (x - p[0]) * (q[2] - p[2])) / D;
    if (s >= -1e-6 && t >= -1e-6 && s + t <= 1 + 1e-6) return p[1] + s * (q[1] - p[1]) + t * (r[1] - p[1]);
  }
  return null;
}
/** Between edge point i and i + 1 the paving runs from the height of the pavement up to its own level. */
function edgeTriangles(d, i) {
  const o = (k) => [d.edge[k][0], d.edge[k][2], d.edge[k][1]], m = (k) => [d.inner[k][0], d.y, d.inner[k][1]];
  return [[o(i), o(i + 1), m(i + 1)], [o(i), m(i + 1), m(i)]];
}

/** The escalators: point s metres up the line, u to the right of it, h over the steps. */
export function escalator(d) {
  const { p: [x0, z0, x1, z1], half, y } = d.escalators, L = Math.hypot(x1 - x0, z1 - z0), t = [(x1 - x0) / L, (z1 - z0) / L];
  const height = (s) => { for (let k = 1; k < y.length; k++) if (s <= y[k][0]) return y[k - 1][1] + ((y[k][1] - y[k - 1][1]) * Math.max(0, s - y[k - 1][0])) / (y[k][0] - y[k - 1][0]); return y[y.length - 1][1]; };
  const at = (s, u, h = 0) => [x0 + t[0] * s - t[1] * u, height(s) + h, z0 + t[1] * s + t[0] * u];
  return { L, half, height, at, rails: [-(half - 0.08), 0, half - 0.08], from: 0.25, to: L - 0.25 };
}

/** What a rider stands on and runs into. */
export function terraceColliders(d, groundAt) {
  const decks = [], walls = [], polys = [], circles = [], Y = d.y, ring = levelRing(d);
  // the level part in strips across it, the edge towards the pavement piece by piece
  const ax = [0.83, 0.558], ch = [-ax[1], ax[0]], c = ring.map((p) => p[0] * ax[0] + p[1] * ax[1]);
  for (let s = Math.min(...c) + STEP / 2; s < Math.max(...c); s += STEP) {
    const hits = [];
    for (let i = 0; i < ring.length; i++) {
      const j = (i + 1) % ring.length;
      if ((c[i] > s) !== (c[j] > s)) { const q = along(ring[i], ring[j], (s - c[i]) / (c[j] - c[i])); hits.push(q[0] * ch[0] + q[1] * ch[1]); }
    }
    hits.sort((a, b) => a - b);
    for (let k = 0; k + 1 < hits.length; k += 2) {
      if (hits[k + 1] - hits[k] < 0.1) continue;
      const P = (h) => ({ x: ax[0] * s + ch[0] * h, y: Y, z: ax[1] * s + ch[1] * h });
      decks.push({ a: P(hits[k]), b: P(hits[k + 1]), width: STEP + 0.05 });
    }
  }
  for (let i = 0; i + 1 < d.edge.length; i++) for (let k = 0, n = Math.ceil(len(d.edge[i], d.edge[i + 1]) / 1.2); k < n; k++) {
    const u = (k + 0.5) / n, o = along(d.edge[i], d.edge[i + 1], u), m = along(d.inner[i], d.inner[i + 1], u), y = d.edge[i][2] + (d.edge[i + 1][2] - d.edge[i][2]) * u;
    decks.push({ a: { x: o[0], y, z: o[1] }, b: { x: m[0], y: Y, z: m[1] }, width: len(d.edge[i], d.edge[i + 1]) / n + 0.3 });
  }
  for (const r of d.rails) for (let i = 0; i + 1 < r.p.length; i++) {
    const [a, b] = [r.p[i], r.p[i + 1]];
    walls.push({ a, b, yMin: r.k === 'wall' ? Math.min(groundAt(...a), groundAt(...b), Y) - 1 : Y - 0.3, yMax: Y + d.railH, kind: 'railing' });
  }
  for (const b of d.beds) polys.push({ ring: b.ring, yMin: Y - 0.4, yMax: d.bedY + 0.45 });   // (with the plants in it: a kerb alone one could ride over)
  polys.push({ ring: d.lift.shaft, yMin: Y - 0.4, yMax: d.lift.top });
  for (const p of canopyPosts(d)) circles.push({ p, r: 0.09, yMin: Y - 0.4, yMax: d.lift.y[0] });
  for (const p of tentLegs(d)) circles.push({ p, r: 0.05, yMin: Y - 0.4, yMax: Y + d.tent.eave });
  for (const p of d.bins) circles.push({ p, r: 0.24, yMin: Y - 0.4, yMax: Y + 1.05 });
  const E = escalator(d);
  for (const u of E.rails) for (let k = 0, n = 12; k < n; k++) {
    const s0 = E.from + ((E.to - E.from) * k) / n, s1 = E.from + ((E.to - E.from) * (k + 1)) / n, a = E.at(s0, u), b = E.at(s1, u);
    walls.push({ a: [a[0], a[2]], b: [b[0], b[2]], yMin: Math.min(a[1], b[1]) - 0.5, yMax: Math.max(a[1], b[1]) + 0.85, kind: 'railing' });
  }
  return { decks, walls, polys, circles };
}

function canopyPosts(d) {
  const [a, b, c, e] = d.lift.canopy, m = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2], q = (p) => along(p, m, 0.09);
  return [q(a), q(b), along(q(b), q(c), 0.5), q(c), q(e), along(q(e), q(a), 0.5)];
}
const tentLegs = (d) => d.tent.ring;

/** A polyline between its sharp corners in equal steps of about `step`. */
function stations(p, step) {
  const out = [p[0]]; let from = 0;
  for (let i = 1; i < p.length; i++) {
    const u = sub(p[i], p[i - 1]), v = i + 1 < p.length ? sub(p[i + 1], p[i]) : null;
    if (v && (u[0] * v[0] + u[1] * v[1]) / (Math.hypot(...u) * Math.hypot(...v)) > 0.75) continue;
    const q = p.slice(from, i + 1), S = [0]; for (let k = 1; k < q.length; k++) S.push(S[k - 1] + len(q[k - 1], q[k]));
    const L = S[S.length - 1], n = Math.max(1, Math.round(L / step));
    for (let k = 1; k <= n; k++) { const s = (L * k) / n; let j = 1; while (j + 1 < S.length && S[j] < s) j++; out.push(along(q[j - 1], q[j], (s - S[j - 1]) / (S[j] - S[j - 1] || 1))); }
    from = i;
  }
  return out;
}

/** house: the house under it is drawn too (fnac.js), with its own wall to the Route de Bel-Air. */
export function buildTerrace(near, far, d, groundAt, house = false) {
  const Y = d.y, both = [near, far], ring = levelRing(d), up = [0, 1, 0], info = {};
  for (const k of both) {
    k.flat('paint', ring, Y, T.paving, 1, earcut);
    for (let i = 0; i + 1 < d.edge.length; i++) for (const t of edgeTriangles(d, i)) k.tri('paint', ...t, T.paving, up);
  }
  // the flat kerb from the open edge to the first pillar
  {
    const [a, b] = d.kerb, n = [(b[1] - a[1]) / len(a, b), -(b[0] - a[0]) / len(a, b)], F = near.frame(a, b, n, Y - 0.12);
    F.box('ashlar', 0, F.len, 0, 0.18, -0.55, 0.12, T.pale, true);
  }
  // railings
  const out = (a, b) => { const l = len(a, b), n = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; return inside(d.outline, (a[0] + b[0]) / 2 + n[0] * 0.3, (a[1] + b[1]) / 2 + n[1] * 0.3) ? [-n[0], -n[1]] : n; };
  const bars = regionUV(REGION.bars); let railM = 0;
  const grille = (F, u0, u1, y0, y1) => {
    const n = Math.max(1, Math.round((u1 - u0) / 1.9));
    for (let i = 0; i < n; i++) {
      const p = u0 + ((u1 - u0) * i) / n, q = u0 + ((u1 - u0) * (i + 1)) / n;
      near.atlas = (v) => bars(0.02 + 0.96 * Math.min(1, Math.max(0, ((v[0] - F.a[0]) * F.t[0] + (v[2] - F.a[1]) * F.t[2] - p) / (q - p))), 0.03 + 0.94 * Math.min(1, Math.max(0, (v[1] - F.y0 - y0) / (y1 - y0))));
      F.rect('paint', p, q, y0, y1, 0, [1, 1, 1]); near.atlas = null;
    }
  };
  for (const r of d.rails) {
    const glass = r.k === 'glass', P = stations(r.p, glass ? 3 : PILLAR);
    for (let i = 0; i + 1 < P.length; i++) {
      const a = P[i], b = P[i + 1], n = out(a, b), F = near.frame(a, b, n, Y), Ff = far.frame(a, b, n, Y), L = F.len; railM += L;
      if (r.k === 'wall') { // down to the street beside it
        const m = along(a, b, 0.5), low = Math.min(...[a, m, b].map((q) => groundAt(q[0] + n[0] * 0.6, q[1] + n[1] * 0.6))) - 0.4 - Y;
        if (!house || m[0] < -322) for (const f of [F, Ff]) f.rect('ashlar', 0, L, low, 0, 0.28, T.stone);
        F.box('ashlar', 0, L, -0.02, 0.1, -0.3, 0.33, T.pale); Ff.box('ashlar', 0, L, -0.02, 0.1, -0.3, 0.33, T.pale);
      } else if (!glass) { F.box('ashlar', 0, L, -0.42, 0.06, -0.25, 0.95, T.pale); Ff.box('ashlar', 0, L, -0.42, 0.06, -0.25, 0.95, T.pale); }
      else { F.box('paint', 0, L, -0.6, 0.38, -0.16, 0.2, T.white, true); Ff.box('paint', 0, L, -0.6, 0.38, -0.16, 0.2, T.white); }
      const y0 = glass ? 0.4 : 0.1, side = glass ? 0 : 0.27;
      grille(F, side, L - side, y0, d.railH - 0.04);
      F.box('metal', side, L - side, d.railH - 0.05, d.railH, -0.035, 0.035, T.iron);
      Ff.box('metal', side, L - side, d.railH - 0.08, d.railH, -0.04, 0.04, T.iron);
    }
    if (glass) continue;
    P.forEach((q, i) => {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l = len(a, b), t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
      for (const k of both) { k.beam('ashlar', [q[0] - t[0] * 0.27, q[1] - t[1] * 0.27], [q[0] + t[0] * 0.27, q[1] + t[1] * 0.27], 0.5, Y, Y + d.railH - 0.02, T.stone); }
      near.beam('ashlar', [q[0] - t[0] * 0.32, q[1] - t[1] * 0.32], [q[0] + t[0] * 0.32, q[1] + t[1] * 0.32], 0.6, Y + d.railH - 0.02, Y + d.railH + 0.08, T.pale);
    });
  }
  info.railM = Math.round(railM);
  info.beds = d.beds.length; info.plants = 0;
  d.beds.forEach((b, i) => { info.plants += bed(near, far, d, b, i); });
  lift(near, far, d); tent(near, far, d);
  for (const p of d.bins) {
    const oct = Array.from({ length: 8 }, (_, k) => [p[0] + 0.22 * Math.cos((k * Math.PI) / 4), p[1] + 0.22 * Math.sin((k * Math.PI) / 4)]);
    drum(near, 'metal', oct, Y, Y + 0.95, T.bin);
  }
  escalators(near, far, d);
  return info;
}

function drum(k, mat, ring, y0, y1, c) {
  const n = outwardNormals(ring);
  ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length]; k.quad(mat, [a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], c, [n[i][0], 0, n[i][1]]); });
  k.flat(mat, ring, y1, c, 1);
}

/** Parts of edge a → b that an edge of one of the decks lies on: [[from, to], ...]. */
function covered(a, b, decks) {
  const L = len(a, b), t = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], out = [], off = (p) => Math.abs((p[0] - a[0]) * t[1] - (p[1] - a[1]) * t[0]), at = (p) => (p[0] - a[0]) * t[0] + (p[1] - a[1]) * t[1];
  for (const D of decks) D.forEach((p, i) => { const q = D[(i + 1) % D.length]; if (off(p) < 0.08 && off(q) < 0.08) out.push([Math.min(at(p), at(q)), Math.max(at(p), at(q))]); });
  return out;
}

/** What is left of a convex polygon outside another one, in convex pieces. */
function without(poly, hole) {
  const N = outwardNormals(hole), out = [], half = (P, a, n, side) => {
    const g = (p) => side * ((p[0] - a[0]) * n[0] + (p[1] - a[1]) * n[1]), R = [];
    P.forEach((p, i) => { const q = P[(i + 1) % P.length], u = g(p), v = g(q); if (u >= 0) R.push(p); if ((u > 0) !== (v > 0) && Math.abs(u - v) > 1e-9) R.push(along(p, q, u / (u - v))); });
    return R.filter((p, i) => len(p, R[(i + 1) % R.length]) > 0.01);
  };
  const area = (P) => Math.abs(P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
  let rest = poly;
  hole.forEach((a, i) => { const p = half(rest, a, N[i], 1); if (p.length > 2 && area(p) > 0.05) out.push(p); rest = half(rest, a, N[i], -1); });
  return out;
}

function bed(near, far, d, b, no) {
  const Y = d.y, top = d.bedY, N = outwardNormals(b.ring);
  // the pale edge, in front of the plants
  b.ring.forEach((a, i) => {
    const q = b.ring[(i + 1) % b.ring.length], L = len(a, q); let runs = [[0, L]];
    for (const [c0, c1] of covered(a, q, b.decks)) runs = runs.flatMap(([r0, r1]) => [[r0, Math.min(r1, c0)], [Math.max(r0, c1), r1]]).filter(([r0, r1]) => r1 - r0 > 0.05);
    for (const [k, back] of [[near, true], [far, false]]) { const F = k.frame(a, q, N[i], Y); for (const [r0, r1] of runs) F.box('ashlar', r0, r1, 0, top - Y, -0.16, 0, T.pale, back); }
  });
  let earth = [b.ring];
  for (const D of b.decks) earth = earth.flatMap((p) => without(p, D));
  for (const p of earth) { near.flat('gravel', p, top - 0.1, T.soil, 1); far.flat('gravel', p, top + 0.12, T.meadow, 1); }
  // decks: boards along their longer side, on a dark base; over them the edge of the bed behind
  for (const D of b.decks) {
    const n = outwardNormals(D), y = d.deckY;
    D.forEach((a, i) => {
      const q = D[(i + 1) % D.length], L = len(a, q);
      for (const k of [near, far]) k.frame(a, q, n[i], Y).rect('paint', 0, L, 0, y - Y, 0, T.pale);
      const on = b.ring.some((r, j) => covered(r, b.ring[(j + 1) % b.ring.length], [[a, q]]).length);
      if (!on) near.frame(a, q, n[i], y).box('ashlar', 0, L, 0, top - y, 0, 0.12, T.pale, true);
    });
    near.flat('paint', D, y - 0.03, T.gap, 1); far.flat('paint', D, y, T.wood, 1);
    const long = len(D[0], D[1]) > len(D[1], D[2]), [a, bb, c, e] = long ? D : [D[1], D[2], D[3], D[0]], m = Math.max(3, Math.round(len(bb, c) / 0.16));
    for (let i = 0; i < m; i++) {
      const u0 = (i + 0.06) / m, u1 = (i + 0.94) / m, tone = mul(T.wood, 0.86 + 0.28 * rnd(no, i, 7)), P = (p, q, u) => { const v = along(p, q, u); return [v[0], y, v[1]]; };
      near.quad('paint', P(a, e, u0), P(bb, c, u0), P(bb, c, u1), P(a, e, u1), tone, [0, 1, 0]);
    }
  }
  // wild meadow: crossed cards of grasses and flowers, taller towards the middle
  const xs = b.ring.map((p) => p[0]), zs = b.ring.map((p) => p[1]), tiles = REGION.plants.map(regionUV), G = 0.62; let n = 0;
  for (let i = 0, x = Math.min(...xs); x < Math.max(...xs); x += G, i++) for (let j = 0, z = Math.min(...zs); z < Math.max(...zs); z += G, j++) {
    const px = x + rnd(i, j, no) * G, pz = z + rnd(j, i, no + 9) * G;
    const clear = Math.min(...b.ring.map((a, k) => -((px - a[0]) * N[k][0] + (pz - a[1]) * N[k][1])));   // m inside the edge (the beds are convex)
    if (clear < 0.3 || b.decks.some((D) => { const M = outwardNormals(D); return Math.max(...D.map((a, k) => (px - a[0]) * M[k][0] + (pz - a[1]) * M[k][1])) < 0.32; })) continue;
    const r = rnd(i, j, no + 20), tile = tiles[r < 0.5 ? 0 : r < 0.78 ? 1 : 2], h = (0.42 + 0.4 * rnd(i, j, no + 30)) * (0.8 + 0.25 * Math.min(1, clear / 1.5)), w = 0.5 + 0.12 * rnd(i, j, no + 31), g = rnd(i, j, no + 32) * Math.PI;
    const tone = mix([0.73, 0.77, 0.66], [1, 0.96, 0.87], rnd(i, j, no + 33));
    for (const q of [g, g + 1.35]) {
      const dx = Math.cos(q) * w, dz = Math.sin(q) * w, y0 = top - 0.14, V = [[px - dx, y0, pz - dz], [px + dx, y0, pz + dz], [px + dx, y0 + h, pz + dz], [px - dx, y0 + h, pz - dz]];
      near.atlas = (v) => tile(0.02 + 0.96 * (((v[0] - px) * dx + (v[2] - pz) * dz) / (w * w) * 0.5 + 0.5), 0.02 + 0.96 * ((v[1] - y0) / h));
      near.quad('paint', ...V, tone); near.atlas = null;
    }
    n++;
  }
  return n;
}

/** The lift from the street below: a glass shaft through a flat canopy on six steel posts. */
function lift(near, far, d) {
  const { canopy: C, y: [y0, y1], shaft: S, top } = d.lift, Y = d.y, n = outwardNormals(C), m = outwardNormals(S);
  for (const k of [near, far]) {
    C.forEach((a, i) => k.frame(a, C[(i + 1) % 4], n[i], y0).rect('metal', 0, len(a, C[(i + 1) % 4]), 0, y1 - y0, 0, T.canopy));
    k.flat('metal', C, y1, T.canopy, 1); k.flat('metal', C, y0, mul(T.canopy, 0.8), -1);
    S.forEach((a, i) => { const L = len(a, S[(i + 1) % 4]); k.frame(a, S[(i + 1) % 4], m[i], Y).rect('glass', 0, L, 0.05, top - Y, 0, T.glass); });
    k.flat('glass', S, top, T.glass, 1);
  }
  S.forEach((a, i) => { // steel frame of the shaft
    const F = near.frame(a, S[(i + 1) % 4], m[i], Y), L = F.len;
    for (const u of [0, L / 2, L]) F.box('metal', Math.max(0, u - 0.045), Math.min(L, u + 0.045), 0, top - Y, -0.03, 0.04, T.steel);
    for (const y of [0, 2.2, y1 - Y + 0.05, top - Y - 0.08]) F.box('metal', 0, L, y, y + 0.08, -0.03, 0.045, T.steel);
  });
  for (const p of canopyPosts(d)) near.beam('metal', [p[0] - 0.07, p[1]], [p[0] + 0.07, p[1]], 0.14, Y, y0, T.steel);
}

function tent(near, far, d) {
  const { ring: R, eave, top } = d.tent, Y = d.y, c = [R.reduce((s, p) => s + p[0], 0) / 4, Y + top, R.reduce((s, p) => s + p[1], 0) / 4], n = outwardNormals(R);
  R.forEach((a, i) => {
    const b = R[(i + 1) % 4];
    for (const k of [near, far]) { k.tri('paint', [a[0], Y + eave, a[1]], [b[0], Y + eave, b[1]], c, T.tent, [n[i][0], 1, n[i][1]]); k.frame(a, b, n[i], Y).rect('paint', 0, len(a, b), eave - 0.28, eave, 0, T.tent); }
    near.beam('metal', [a[0] - 0.025, a[1]], [a[0] + 0.025, a[1]], 0.05, Y, Y + eave, T.steel);
  });
}

/** Three balustrades with their black handrails, and the steel plate at the head. */
function escalators(near, far, d) {
  const E = escalator(d), S = [E.from, 1.05, 9.15, E.to], W = 0.07;
  for (const k of [near, far]) {
    for (const u of E.rails) for (let i = 0; i + 1 < S.length; i++) {
      const [a, b] = [S[i], S[i + 1]], P = (s, v, h) => E.at(s, u + v, h), side = (v) => { const p = E.at(a, u + v), q = E.at(a, u); return [p[0] - q[0], 0, p[2] - q[2]]; };
      for (const v of k === near ? [-W, W] : [W]) {
        k.quad('metal', P(a, v, -0.2), P(b, v, -0.2), P(b, v, 0.22), P(a, v, 0.22), T.steel, side(v));
        k.quad('metal', P(a, v * 0.5, 0.22), P(b, v * 0.5, 0.22), P(b, v * 0.5, 0.84), P(a, v * 0.5, 0.84), T.glass, side(v));
      }
      k.quad('metal', P(a, -W, 0.22), P(b, -W, 0.22), P(b, W, 0.22), P(a, W, 0.22), T.steel, [0, 1, 0]);
      if (k === near) k.strut('metal', P(a, 0, 0.87), P(b, 0, 0.87), 0.09, T.black);
    }
  }
  for (const u of E.rails) for (const s of [E.from, E.to]) near.strut('metal', E.at(s, u, 0.1), E.at(s, u, 0.9), 0.09, T.black);
  const h = E.half - 0.05, P = (s, u) => { const p = E.at(s, u); return [p[0], d.y + 0.022, p[2]]; };
  for (const k of [near, far]) k.quad('metal', P(E.L - 0.02, -h), P(E.L - 0.02, h), P(E.L + 1.6, h), P(E.L + 1.6, -h), T.plate, [0, 1, 0]);
}
