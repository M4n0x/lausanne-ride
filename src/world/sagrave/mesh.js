// Geometry of the gravel works and the boats on land (w19). Node-safe: plain arrays from the hero-lakeside kit, one part per material.
// `whole`: what one sees from afar (heaps, bins, cranes, walls); `fine`: rails, fences, lorries' wheels, boats on their trailers. Owner: sagrave.
import { Kit, hex, mul, mix, rnd } from '../hero-lakeside/kit.js';
import { YARD, BINS as FULL, ABC } from './heaps.js';
import { at, U, V, WALLS, GATES, FENCES, BINS, TOWER, SCALES, TRACK, CRANES, LORRIES, LOADER, BOLLARDS, TIMBERS, KINDS, FILL, MASTS, YARD_FENCE, LONG, ashore } from './plan.js';

import { parking } from './parking.js';

export const MATS = ['paint', 'concrete', 'gravel'];
const C = {
  wall: hex('#a9a69c'), bin: hex('#9d9a91'), dark: hex('#262829'), steel: hex('#8b9196'), rust: hex('#6b4a35'), crane: hex('#6f8f9b'), craneDark: hex('#3f5862'), glass: hex('#26323a'),
  scale: hex('#8f9291'), tyre: hex('#1d1e1f'), body: hex('#b4b7b8'), chassis: hex('#33373a'), yellow: hex('#d9a514'), timber: hex('#5b4a39'), white: hex('#e6e5df'), galv: hex('#a3a9ad'), room: hex('#b9bdb9'),
  deck: hex('#cfc7b4'), wood: hex('#8a5a34'), alu: hex('#c3c7c9'), tarp: hex('#5c6468'), rope: hex('#2f3133'),
};
const P = (u, v, y) => { const [x, z] = at(u, v); return [x, y, z]; };
const cellAt = (g, i, j) => { const c = g.rows[j]?.[i]; return c === undefined || c === '.' ? null : g.base + g.step * ABC.indexOf(c); };

/** Triangles over a grid of heights; corners without one are left out. col(u, v) → linear colour. */
function relief(k, g, col, lim = null) {
  const H = g.rows.length, W = g.rows[0].length, h = (i, j) => cellAt(g, i, j), nrm = (i, j) => {
    const c = h(i, j), a = (h(i + 1, j) ?? c) - (h(i - 1, j) ?? c), b = (h(i, j + 1) ?? c) - (h(i, j - 1) ?? c), n = [-(a * U[0] + b * V[0]) / 2, 1, -(a * U[1] + b * V[1]) / 2], l = Math.hypot(...n);
    return n.map((q) => q / l);
  };
  const p = (i, j) => { const [u, v] = lim ? lim(g.u + i, g.v + j) : [g.u + i, g.v + j]; return P(u, v, h(i, j)); };
  const c = (i, j) => mul(col(g.u + i, g.v + j), 0.9 + 0.2 * rnd(i, j, 7));
  for (let j = 0; j + 1 < H; j++) for (let i = 0; i + 1 < W; i++) {
    const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].filter(([a, b]) => h(a, b) !== null);
    for (let n = 1; n + 1 < q.length; n++) { const t = [q[0], q[n], q[n + 1]]; k.tri('gravel', ...t.map((e) => p(...e)), t.map((e) => c(...e)), [0, 1, 0], t.map((e) => nrm(...e))); }
  }
}

const wall = (k, u0, v0, u1, v1, w, y0, y1, col, mat = 'concrete') => k.beam(mat, at(u0, v0), at(u1, v1), w, y0, y1, col, false);
/** Box in the frame of a thing: f(a, b) → [x, z], a ahead, b to the right. */
const box = (k, f, a0, a1, b0, b1, y0, y1, col, mat = 'paint') => k.beam(mat, f(a0, (b0 + b1) / 2), f(a1, (b0 + b1) / 2), Math.abs(b1 - b0), y0, y1, col);
const turned = (x, z, rad) => { const s = Math.sin(rad), c = -Math.cos(rad); return (a, b) => [x + a * s - b * c, z + a * c + b * s]; };      // heading, clockwise from north
const wheel = (k, f, a, b, y, r, w) => {
  const n = 8, q = (i, e) => { const t = (i / n) * Math.PI * 2, [x, z] = f(a + r * Math.cos(t), b + e * w / 2); return [x, y + r + r * Math.sin(t), z]; }, m = (e) => { const [x, z] = f(a, b + e * w / 2); return [x, y + r, z]; };
  for (let i = 0; i < n; i++) {
    const o = q(i, 0), c = m(0); k.quad('paint', q(i, -1), q(i + 1, -1), q(i + 1, 1), q(i, 1), C.tyre, [o[0] - c[0], o[1] - c[1], o[2] - c[2]]);
    for (const e of [-1, 1]) { const g = m(e); k.tri('paint', g, q(i, e), q(i + 1, e), i % 2 ? C.tyre : mul(C.tyre, 1.6), [g[0] - c[0], 0, g[2] - c[2]]); }
  }
};

function bins(k, fine, ground) {
  const { u0, u1, v0, v1, top, wall: t, ledge, parts } = BINS, foot = Math.min(...[u0, u1].flatMap((u) => [v0, v1].map((v) => ground(...at(u, v))))) - 0.6;
  for (const v of [v0 + t / 2, v1 - t / 2]) wall(k, u0, v, u1, v, t, foot, top, C.bin);
  for (const u of [u0 + t / 2, ...parts, u1 - t / 2]) wall(k, u, v0 + t, u, v1 - t, t, 375.8, top, C.bin);
  for (const u of [u0 + t / 2, u1 - t / 2]) wall(k, u, v0 + t, u, v1 - t, t, foot, top, C.bin);
  wall(k, u0, v1 + 0.4, u1, v1 + 0.4, 0.8, ledge - 0.25, ledge, mul(C.bin, 0.95));
  relief(k, FULL, (u) => hex(FILL[parts.filter((p) => p < u).length]), (u, v) => [Math.max(u0 + 0.1, Math.min(u1 - 0.1, u)), Math.max(v0 + 0.1, Math.min(v1 - 0.1, v))]);
  const edges = [u0, ...parts, u1];
  for (const u of edges) wall(k, u, v0 - 0.2, u, v0, 0.45, foot, top - 0.5, mul(C.bin, 0.92));              // piers on the yard's side
  for (let i = 0; i + 1 < edges.length; i++) {                                                          // the outlets: a dark mouth with a slide of steel
    const m = (edges[i] + edges[i + 1]) / 2, y = 376.3;
    wall(fine, m - 0.7, v0 - 0.06, m + 0.7, v0 - 0.06, 0.12, y, y + 1.1, C.dark, 'paint');
    fine.quad('paint', P(m - 0.6, v0, y + 0.25), P(m + 0.6, v0, y + 0.25), P(m + 0.45, v0 - 0.95, y - 0.45), P(m - 0.45, v0 - 0.95, y - 0.45), C.rust, [0, 1, 0]);
    fine.quad('paint', P(m - 0.6, v0, y + 0.2), P(m + 0.6, v0, y + 0.2), P(m + 0.45, v0 - 0.95, y - 0.5), P(m - 0.45, v0 - 0.95, y - 0.5), C.rust, [0, -1, 0]);
  }
  // rail along the ledge
  for (let u = u0; u <= u1 + 0.01; u += (u1 - u0) / 26) fine.strut('paint', P(u, v1 + 0.75, ledge), P(u, v1 + 0.75, ledge + 1), 0.05, C.galv);
  for (const y of [0.55, 1]) fine.strut('paint', P(u0, v1 + 0.75, ledge + y), P(u1, v1 + 0.75, ledge + y), 0.045, C.galv);
}

function tower(k, fine, ground) {
  const { u0, u1, v0, v1, deck, room, head } = TOWER, f = (a, b) => at(a, b), g = ground(...at((u0 + u1) / 2, (v0 + v1) / 2));
  box(k, f, u0, u1, v0, v1, deck - 0.35, deck, C.craneDark);
  for (const u of [u0 + 0.3, u1 - 0.3]) for (const v of [v0 + 0.3, v1 - 0.4]) k.strut('paint', P(u, v, g - 0.3), P(u, v, deck - 0.3), 0.3, C.craneDark);
  box(k, f, room[0], room[1], room[2], room[3], deck, room[4], C.room); box(k, f, head[0], head[1], head[2], head[3], room[4], head[4], mul(C.room, 0.85));
  wall(fine, room[0] + 0.4, room[2] - 0.02, room[1] - 0.4, room[2] - 0.02, 0.05, deck + 0.9, deck + 1.9, C.glass, 'paint');
  for (const [a, b, c, d] of [[u0, v0, u1, v0], [u0, v0, u0, v1], [u1, v0, u1, v1]]) for (const y of [0.55, 1.05]) fine.strut('paint', P(a, b, deck + y), P(c, d, deck + y), 0.05, C.galv);
  // the funnel under the platform
  const m = [(u0 + u1) / 2, 21.8], w = [1.5, 0.4], ring = (r, y) => [[-r, -r], [r, -r], [r, r], [-r, r]].map(([a, b]) => P(m[0] + a, m[1] + b, y)), A = ring(w[0], deck - 0.35), B = ring(w[1], deck - 1.7), c = P(...m, deck);
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; k.quad('paint', A[i], A[j], B[j], B[i], C.rust, [A[i][0] + A[j][0] - 2 * c[0], -0.4, A[i][2] + A[j][2] - 2 * c[2]]); }
  for (let i = 0; i < 14; i++) { const v = v0 - 0.4 - i * 0.27, y = deck - (i + 1) * 0.29; if (y > g) wall(fine, u0 + 0.2, v, u0 + 1.1, v, 0.26, y - 0.04, y, C.galv, 'paint'); }       // steps up to it
}

/** A lattice beam from a to b (points [x, y, z]): four chords that taper, zigzag between them. */
function lattice(k, fine, a, b, wa, wb, side, col, n) {
  const d = b.map((q, i) => q - a[i]), l = Math.hypot(...d), up = [-d[0] * d[1], d[0] * d[0] + d[2] * d[2], -d[2] * d[1]], m = Math.hypot(...up) || 1;
  const q = (t, e, f) => { const w = (wa + (wb - wa) * t) / 2; return a.map((v, i) => v + d[i] * t + side[i] * w * e + (up[i] / m) * w * f); };
  for (const e of [-1, 1]) for (const f of [-1, 1]) k.strut('paint', q(0, e, f), q(1, e, f), 0.13, col);
  for (let i = 0; i < n; i++) for (const [e, f, g, h] of [[-1, -1, -1, 1], [1, -1, 1, 1], [-1, 1, 1, 1]]) fine.strut('paint', q(i / n, ...(i % 2 ? [e, f] : [g, h])), q((i + 1) / n, ...(i % 2 ? [g, h] : [e, f])), 0.07, col);
  return l;
}

function crane(k, fine, c, rail) {
  const [va, vb] = TRACK.v, vm = (va + vb) / 2, f = (a, b) => at(c.u + a * c.dir, vm + b), Q = (a, b, y) => { const [x, z] = f(a, b); return [x, rail + y, z]; };
  const w = (vb - va) / 2, side = [V[0], 0, V[1]];
  for (const e of [-1, 1]) {                                                                                                      // portal: bogies, legs, ties
    for (const a of [-5.1, 5.1]) { box(k, f, a - 1.1, a + 1.1, e * w - 0.3, e * w + 0.3, rail + 0.12, rail + 0.85, C.craneDark); k.strut('paint', Q(a, e * w, 0.7), Q(a * 0.8, e * w * 0.95, 2.4), 0.5, C.crane); k.strut('paint', Q(a * 0.8, e * w * 0.95, 2.3), Q(a * 0.22, e * 1.4, 3.6), 0.5, C.crane); }
    k.strut('paint', Q(-4.1, e * w * 0.95, 2.3), Q(4.1, e * w * 0.95, 2.3), 0.22, C.crane);
  }
  for (const a of [-4.1, 4.1]) k.strut('paint', Q(a, -w * 0.95, 2.3), Q(a, w * 0.95, 2.3), 0.3, C.crane);
  box(k, f, -2.3, 2.3, -2.2, 2.2, rail + 3.4, rail + 3.8, C.crane); box(k, f, -2.2, 2.2, -3.2, 3.2, rail + 4.4, rail + 4.55, C.craneDark);
  const [x, z] = f(0, 0); k.lathe('paint', x, z, [[1.15, rail + 3.8], [1.15, rail + 5.5], [1.5, rail + 5.6], [1.5, rail + 6.2]], 12, C.craneDark);
  box(k, f, -4, 3.6, -1.7, 1.7, rail + 6.2, rail + 6.5, C.craneDark);                                                              // machine: house, weight, driver's cabin, mast
  box(k, f, -5.4, -1.8, -1.7, 1.7, rail + 6.5, rail + 9.1, C.crane); box(k, f, -5.9, -5.4, -1.4, 1.4, rail + 6.7, rail + 8.6, C.craneDark);
  box(k, f, 2.0, 3.9, 0.7, 2.1, rail + 6.5, rail + 8.6, C.crane); box(fine, f, 2.4, 3.95, 0.66, 2.14, rail + 7.3, rail + 8.35, C.glass);
  for (const e of [-0.7, 0.7]) { k.strut('paint', Q(-1.4, e, 6.5), Q(0.4, e * 0.4, 11.3), 0.18, C.crane); k.strut('paint', Q(1.6, e, 6.5), Q(0.4, e * 0.4, 11.3), 0.18, C.crane); }
  const J = c.jib.map(([a, y]) => Q(a, 0, y));
  lattice(k, fine, J[0], J[1], 1.0, 0.75, side, C.crane, 9); lattice(k, fine, J[1], J[2], 0.7, 0.4, side, C.crane, 6);
  k.strut('paint', Q(0.4, 0, 11.3), J[1], 0.07, C.rope); k.strut('paint', Q(0.4, 0, 11.3), Q(-3.6, 0, 9.1), 0.07, C.rope);
  const tip = c.jib[2]; k.strut('paint', J[2], Q(tip[0], 0, c.grab), 0.06, C.rope);                                                // the grab: two shells on their yoke
  const y = c.grab; box(k, f, tip[0] - 0.35, tip[0] + 0.35, -0.5, 0.5, rail + y - 0.35, rail + y, C.craneDark);
  for (const e of [-1, 1]) { k.quad('paint', Q(tip[0], -0.75, y - 0.3), Q(tip[0], 0.75, y - 0.3), Q(tip[0] + e * 0.9, 0.75, y - 0.75), Q(tip[0] + e * 0.9, -0.75, y - 0.75), C.rust, [e * c.dir * U[0], 1, e * c.dir * U[1]]);
    k.quad('paint', Q(tip[0] + e * 0.9, -0.75, y - 0.75), Q(tip[0] + e * 0.9, 0.75, y - 0.75), Q(tip[0] + e * 0.12, 0.75, y - 1.45), Q(tip[0] + e * 0.12, -0.75, y - 1.45), C.rust, [e * c.dir * U[0], -0.7, e * c.dir * U[1]]);
    for (const b of [-0.75, 0.75]) { const n = [V[0] * Math.sign(b), 0, V[1] * Math.sign(b)]; k.quad('paint', Q(tip[0], b, y - 0.3), Q(tip[0] + e * 0.9, b, y - 0.75), Q(tip[0] + e * 0.12, b, y - 1.45), Q(tip[0], b, y - 1.45), C.rust, n); } }
}

function lorry(k, fine, { u, v, deg, kind, cab }, ground) {
  const [x, z] = at(u, v), rad = Math.atan2(U[0], -U[1]) + (deg * Math.PI) / 180, f = turned(x, z, rad), y = ground(x, z), c = hex(cab);
  box(k, f, -4.3, 4.1, -0.5, 0.5, y + 0.75, y + 1.05, C.chassis);
  box(k, f, 2.3, 4.3, -1.24, 1.24, y + 0.85, y + 3.0, c); box(fine, f, 3.6, 4.33, -1.15, 1.15, y + 1.9, y + 2.75, C.glass); box(fine, f, 4.2, 4.42, -1.2, 1.2, y + 0.45, y + 0.95, C.chassis);
  if (kind === 1) { const n = 10, p = (i, a) => { const t = (i / n) * Math.PI * 2, [px, pz] = f(a, 1.15 * Math.cos(t)); return [px, y + 2.25 + 1.05 * Math.sin(t), pz]; }, m = f(-1, 0);
    for (let i = 0; i < n; i++) { const q = p(i, -1); k.quad('paint', p(i, -4.4), p(i + 1, -4.4), p(i + 1, 2.0), p(i, 2.0), C.body, [q[0] - m[0], q[1] - y - 2.25, q[2] - m[1]]); for (const a of [-4.4, 2.0]) { const [mx, mz] = f(a, 0); k.tri('paint', [mx, y + 2.25, mz], p(i, a), p(i + 1, a), mul(C.body, 0.9), [mx - m[0], 0, mz - m[1]]); } } }
  else {
    for (const b of [-1.2, 1.2]) box(k, f, -4.4, 2.0, b - 0.05, b + 0.05, y + 1.15, y + 2.75, C.body);
    for (const a of [-4.4, 1.95]) box(k, f, a, a + 0.06, -1.2, 1.2, y + 1.15, y + 2.75, C.body);
    box(k, f, -4.4, 2.0, -1.2, 1.2, y + 1.05, y + 1.35, mul(C.body, 0.55));
    for (let a = -3.8; a < 1.9; a += 1.1) for (const b of [-1.28, 1.28]) box(fine, f, a, a + 0.1, b - 0.04, b + 0.04, y + 1.1, y + 2.7, mul(C.body, 0.8));
  }
  for (const a of [3.1, -1.4, -2.75, ...(kind ? [-4.0] : [])]) for (const b of [-1.05, 1.05]) wheel(fine, f, a, b, y, 0.5, 0.32);
}

function loader(k, fine, ground) {
  const [x, z] = at(LOADER.u, LOADER.v), f = turned(x, z, Math.atan2(U[0], -U[1])), y = ground(x, z);
  box(k, f, -3.4, -0.6, -1.1, 1.1, y + 1.0, y + 2.2, C.yellow); box(k, f, -0.9, 0.9, -0.8, 0.8, y + 1.2, y + 3.3, C.glass); box(k, f, -1, 1, -0.9, 0.9, y + 3.3, y + 3.45, C.yellow); box(k, f, 0.6, 2, -0.6, 0.6, y + 0.8, y + 1.7, C.yellow);
  for (const b of [-0.8, 0.8]) { const p = (a, h) => { const [px, pz] = f(a, b); return [px, y + h, pz]; }; k.strut('paint', p(1, 2), p(3.4, 0.8), 0.26, C.yellow); }
  const e = (a, b, h) => { const [px, pz] = f(a, b); return [px, y + h, pz]; };
  for (const [n, s] of [[1, 1], [-1, -1]]) { k.quad('paint', e(3.4, -1.5, 0.15), e(3.4, 1.5, 0.15), e(3.3, 1.5, 1.35), e(3.3, -1.5, 1.35), mul(C.steel, 0.7), [n * U[0], 0, n * U[1]]); k.quad('paint', e(3.4, -1.5, 0.15), e(3.4, 1.5, 0.15), e(4.7, 1.5, 0.1), e(4.7, -1.5, 0.1), mul(C.steel, 0.7), [0, s, 0]); }
  for (const a of [-2.3, 1.7]) for (const b of [-1.1, 1.1]) wheel(fine, f, a, b, y, 0.8, 0.6);
}

/** Posts with two or three wires and a tube on top. */
function fence(fine, a, b, h, step, ground, wires = 3) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / step)), p = (i, y) => { const x = a[0] + ((b[0] - a[0]) * i) / n, z = a[1] + ((b[1] - a[1]) * i) / n; return [x, ground(x, z) + y, z]; };
  for (let i = 0; i <= n; i++) fine.strut('paint', p(i, -0.2), p(i, h), 0.06, C.galv);
  for (let i = 0; i < n; i += 2) for (let w = 0; w <= wires; w++) fine.strut('paint', p(i, h * (1 - w / (wires + 0.6))), p(Math.min(n, i + 2), h * (1 - w / (wires + 0.6))), w ? 0.022 : 0.05, C.galv);
}
function gate(fine, [u0, v0, u1, v1, h], ground) {
  const a = at(u0, v0), b = at(u1, v1), g = Math.max(ground(...a), ground(...b)) + 0.08, p = (t, y) => [a[0] + (b[0] - a[0]) * t, g + y, a[1] + (b[1] - a[1]) * t], n = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.16);
  for (const y of [0, h]) fine.strut('paint', p(0, y), p(1, y), 0.08, C.steel);
  for (let i = 0; i <= n; i++) fine.strut('paint', p(i / n, 0), p(i / n, h), i % 12 ? 0.028 : 0.07, C.steel);
}

const ACROSS = [-1, -0.8, 0, 0.8, 1];
/** A boat on its trailer. Bow ahead. Hull in eight frames; under a cover the deck rises to a ridge. */
export function boat(k, b, ground) {
  const f = turned(b.x, b.z, b.rad), y = ground(b.x, b.z), L = b.len, c = hex(b.c), q = (a, s, h) => { const [x, z] = f(a, s); return [x, y + h, z]; };
  for (const s of [-1, 1]) k.strut('paint', q(-L * 0.36, s * 0.55, 0.45), q(L * 0.3, s * 0.3, 0.45), 0.08, C.galv);                  // the trailer: frame, pole, axle, wheels
  k.strut('paint', q(L * 0.28, 0, 0.45), q(L * 0.6, 0, 0.42), 0.08, C.galv); k.strut('paint', q(L * 0.56, 0, 0), q(L * 0.56, 0, 0.45), 0.06, C.galv); k.strut('paint', q(-L * 0.12, -0.85, 0.32), q(-L * 0.12, 0.85, 0.32), 0.08, C.galv);
  for (const s of [-0.9, 0.9]) wheel(k, f, -L * 0.12, s, y, 0.3, 0.18);
  if (b.kind === 4) return;
  const hull = (off, w, dep, len, col, top, ridge) => {
    const N = 7, frame = (i) => { const t = i / N, a = -len / 2 + len * t, wd = (w / 2) * Math.min(1, 0.86 + 0.3 * t) * (1 - Math.max(0, (t - 0.45) / 0.55) ** 2.2), keel = 0.5 + dep * 0.45 * Math.max(0, (t - 0.6) / 0.4) ** 2, sheer = 0.5 + dep * (1 + 0.16 * t * t);
      return { a, wd, keel, sheer }; };
    for (let i = 0; i < N; i++) {
      const A = frame(i), B = frame(i + 1), p = (F, s, h) => q(F.a, off + s * F.wd, h), mid = (F) => F.keel + (F.sheer - F.keel) * 0.35;
      for (const s of [-1, 1]) {
        const [sx, sz] = f(0, s), n = [sx - b.x, -0.5, sz - b.z];
        k.quad('paint', p(A, 0, A.keel), p(B, 0, B.keel), p(B, s * 0.75, mid(B)), p(A, s * 0.75, mid(A)), mul(col, 0.8), [n[0] * 0.5, -1, n[2] * 0.5]); k.quad('paint', p(A, s * 0.75, mid(A)), p(B, s * 0.75, mid(B)), p(B, s, B.sheer), p(A, s, A.sheer), col, n);
        k.quad('paint', p(A, s, A.sheer), p(B, s, B.sheer), p(B, 0, B.sheer + ridge * Math.sin((Math.PI * (i + 1.4)) / (N + 1.6))), p(A, 0, A.sheer + ridge * Math.sin((Math.PI * (i + 0.4)) / (N + 1.6))), top, [0, 1, 0]);
      }
    }
    const S = frame(0), back = f(-1, 0); for (const s of [-1, 1]) { const n = [back[0] - b.x, 0, back[1] - b.z]; k.quad('paint', q(S.a, off, S.keel), q(S.a, off + s * 0.75 * S.wd, S.keel + (S.sheer - S.keel) * 0.35), q(S.a, off + s * S.wd, S.sheer), q(S.a, off, S.sheer), mul(col, 0.9), n); }
  };
  const W = 0.32 * L + 0.3;
  if (b.kind === 3) {                                                                                                            // two slim hulls, trampoline, no mast
    for (const s of [-1.05, 1.05]) hull(s, 0.42, 0.45, L, c, c, 0.05);
    k.quad('paint', q(-L * 0.35, -1.05, 1.0), q(L * 0.12, -1.05, 1.0), q(L * 0.12, 1.05, 1.0), q(-L * 0.35, 1.05, 1.0), C.tarp, [0, 1, 0]);
    for (const a of [-L * 0.35, L * 0.12]) k.strut('paint', q(a, -1.05, 1.0), q(a, 1.05, 1.0), 0.09, C.alu);
    k.strut('paint', q(L * 0.1, 0, 1), q(L * 0.1, 0, L * 1.45), 0.09, C.alu); return;
  }
  const covered = b.kind === 0;
  hull(0, W, 0.18 * L * 0.8, L, covered ? mix(c, C.white, 0.15) : c, covered ? c : C.deck, covered ? 0.38 : 0.06);
  if (b.kind === 1) { const d = 0.5 + 0.144 * L; for (const s of [-1, 1]) k.quad('paint', q(L * 0.12, 0, d + 0.62), q(L * 0.12, s * W * 0.4, d + 0.5), q(L * 0.2, s * W * 0.4, d + 0.05), q(L * 0.24, 0, d + 0.05), C.glass, [f(1, 0)[0] - b.x, 0.5, f(1, 0)[1] - b.z]);
    box(k, f, -L * 0.3, -L * 0.02, -W * 0.3, W * 0.3, y + d - 0.15, y + d + 0.18, C.tarp); box(k, f, -L * 0.56, -L * 0.48, -0.16, 0.16, y + d - 0.5, y + d + 0.45, C.dark); }
  if (b.kind === 2) { const m = L * 1.35; k.strut('paint', q(L * 0.1, 0, 1), q(L * 0.1, 0, m), 0.08, C.alu); k.strut('paint', q(L * 0.1, 0, 1.75), q(-L * 0.38, 0, 1.7), 0.11, C.tarp);
    for (const [a, s] of [[L * 0.48, 0], [L * 0.02, W * 0.45], [L * 0.02, -W * 0.45], [-L * 0.48, 0]]) k.strut('paint', q(a, s, 1.2), q(L * 0.1, 0, m * 0.96), 0.014, C.steel); }
}

/** Everything: ground(x, z) → height. → { whole, fine, boats } kits */
export function buildSagrave(ground) {
  const whole = new Kit(MATS), fine = new Kit(MATS), boats = new Kit(MATS), kind = (u, v) => hex((KINDS.find(([a, b, c, d]) => u >= a && u <= c && v >= b && v <= d) ?? KINDS[1])[4]);
  relief(whole, YARD, kind);
  bins(whole, fine, ground); tower(whole, fine, ground);
  for (const [u0, v0, u1, v1, top, w] of WALLS) wall(whole, u0, v0, u1, v1, w, Math.min(ground(...at(u0, v0)), ground(...at(u1, v1))) - 0.8, top, C.wall);
  for (const [u0, v0, u1, v1] of SCALES) { const g = Math.max(...[[u0, v0], [u1, v0], [u0, v1], [u1, v1]].map((q) => ground(...at(...q)))); wall(fine, u0, (v0 + v1) / 2, u1, (v0 + v1) / 2, v1 - v0, g - 0.4, g + 0.06, C.scale); for (const v of [v0 + 0.05, v1 - 0.05]) wall(fine, u0, v, u1, v, 0.1, g - 0.3, g + 0.12, C.rust, 'paint'); }
  const rail = Math.max(...[20, 60, 100, 150].flatMap((u) => TRACK.v.map((v) => ground(...at(u, v))))) + 0.08;
  for (const v of TRACK.v) { wall(whole, TRACK.u0, v, TRACK.u1, v, 0.55, rail - 1.2, rail, C.wall); wall(fine, TRACK.u0, v, TRACK.u1, v, 0.08, rail, rail + 0.13, C.rust, 'paint'); for (const u of [TRACK.u0, TRACK.u1]) wall(fine, u - 0.2, v, u + 0.2, v, 0.5, rail, rail + 0.8, C.craneDark, 'paint'); }
  for (const c of CRANES) crane(whole, fine, c, rail + 0.13);
  for (const l of LORRIES) lorry(whole, fine, l, ground);
  loader(whole, fine, ground);
  for (const [u0, v0, u1, v1, h, step] of FENCES) fence(fine, at(u0, v0), at(u1, v1), h, step, ground);
  for (const g of GATES) gate(fine, g, ground);
  for (const u of BOLLARDS) { const [x, z] = at(u, 52.1), g = ground(x, z); fine.lathe('paint', x, z, [[0.17, g - 0.1], [0.13, g + 0.12], [0.12, g + 0.3], [0.2, g + 0.36], [0.17, g + 0.45], [0.001, g + 0.47]], 8, C.craneDark); }
  const quay = ground(...at(LONG / 2, 51.5));
  for (const u of TIMBERS) wall(fine, u - 0.12, 53.95, u + 0.12, 53.95, 0.24, quay - 3, quay - 0.1, C.timber, 'paint');
  for (const b of ashore()) boat(boats, b, ground);
  for (const [x, z, h, len] of MASTS) { const f = turned(x, z, (h * Math.PI) / 180), g = ground(x, z), p = (a, y) => { const [px, pz] = f(a, 0); return [px, g + y, pz]; }; boats.strut('paint', p(-len / 2, 0.95), p(len / 2, 0.95), 0.11, C.alu); for (const a of [-len * 0.3, len * 0.3]) boats.strut('paint', p(a, 0), p(a, 0.92), 0.07, C.timber); }
  fence(boats, YARD_FENCE.slice(0, 2), YARD_FENCE.slice(2), 1.8, 2.4, ground);
  parking(whole, fine, ground);
  return { whole, fine, boats };
}
