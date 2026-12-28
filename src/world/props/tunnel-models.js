// What stands on the Place du Tunnel since 2024, as geometry (plan and sizes: tunnel.js). Faces nobody sees are left out: undersides, the backs of planks.
import * as THREE from 'three';
import { PLANTERS, PLAY, EDGES, PAVILION as V, TUNNEL } from './tunnel.js';

export const TUNNEL_MATERIALS = {
  tLarch: ['#dcbd93', 0.76, 0], tLarchD: ['#c9a374', 0.8, 0], tGrey: ['#c9b898', 0.86, 0], tJoint: ['#4a3524', 0.95, 0], tSoil: ['#4a3a2b', 0.98, 0], tPale: ['#cdc2ac', 0.9, 0], tBlue: ['#2f8fd0', 0.6, 0],
  tSteel: ['#a4a8aa', 0.42, 0.75], tHull: ['#b9bec1', 0.6, 0.2], tShut: ['#a3a9ad', 0.55, 0.3], tRoofD: ['#4a4f54', 0.7, 0.2], tFoot: ['#c9c6bd', 0.88, 0],
};

/** Triangles from corners [x, y, z]; each face turned so that it looks towards `out`. */
function faces(k, mat, list) {
  const P = [], N = [];
  for (const [pts, out] of list) {
    const [a, b, c] = pts, u = b.map((v, i) => v - a[i]), v = c.map((w, i) => w - a[i]);
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const l = Math.hypot(...n); if (l < 1e-9) continue;
    const turn = n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0, q = turn ? [...pts].reverse() : pts;
    n = n.map((w) => (turn ? -w : w) / l);
    for (let i = 1; i + 1 < q.length; i++) for (const p of [q[0], q[i], q[i + 1]]) { P.push(...p); N.push(...n); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((P.length / 3) * 2), 2));
  k.add(g, mat);
}
const UP = [0, 1, 0], add = (a, b, f = 1) => a.map((v, i) => v + b[i] * f), mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

/** a beam or board with one corner at a and the edges u, v, w; `skip`: indices of faces left out (0: at a across u, 1: opposite, 2, 3: v, 4, 5: w) */
function beam(k, mat, a, u, v, w, skip = []) {
  const E = [u, v, w], L = [];
  for (let e = 0; e < 3; e++) for (const s of [0, 1]) {
    if (skip.includes(2 * e + s)) continue;
    const o = s ? add(a, E[e]) : a, p = E[(e + 1) % 3], q = E[(e + 2) % 3];
    L.push([[o, add(o, p), add(add(o, p), q), add(o, q)], E[e].map((c) => (s ? c : -c))]);
  }
  faces(k, mat, L);
}

/** a polygon [x, y, z] seen from above (cut into triangles: it may be bent and have any outline) */
function sheet(k, mat, ring) {
  const flat = ring.map(([x, , z]) => new THREE.Vector2(x, z));
  faces(k, mat, THREE.ShapeUtils.triangulateShape(flat, []).map((t) => [t.map((i) => ring[i]), UP]));
}
/** a body under a polygon: its top and its sides down to y0 */
function block(k, mat, ring, y0) {
  const c = [0, 1, 2].map((i) => ring.reduce((s, q) => s + q[i], 0) / ring.length);
  sheet(k, mat, ring);
  faces(k, mat, ring.map((a, i) => { const b = ring[(i + 1) % ring.length], n = [b[2] - a[2], 0, a[0] - b[0]], s = n[0] * (a[0] - c[0]) + n[2] * (a[2] - c[2]) < 0 ? -1 : 1; return [[a, b, [b[0], y0, b[2]], [a[0], y0, a[2]]], n.map((v) => v * s)]; }));
}

/** the outline of a thing in its own metres: corners [x, y, z], and the same outline w metres further in (mitred) */
function outline(name, ring) {
  const { at: [x0, z0], base } = TUNNEL[name], R = ring.map(([x, z, y]) => [x - x0, y - base, z - z0]), n = R.length;
  const turn = Math.sign(R.reduce((s, a, i) => { const b = R[(i + 1) % n]; return s + a[0] * b[2] - b[0] * a[2]; }, 0));
  const inward = R.map((a, i) => { const b = R[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[2] - a[2]); return [(-turn * (b[2] - a[2])) / l, 0, (turn * (b[0] - a[0])) / l]; });
  const inset = (w, dy = 0) => R.map((a, i) => { const p = inward[(i + n - 1) % n], q = inward[i], d = 1 + p[0] * q[0] + p[2] * q[2]; return [a[0] + ((p[0] + q[0]) * w) / d, a[1] + dy, a[2] + ((p[2] + q[2]) * w) / d]; });
  return { R, n, inward, inset };
}

/** Planks laid round an outline: `boards` of them one below the other outside, `rim` of them side by side on top, 14 cm each. */
function frame(k, o, boards, rim, foot) {
  const { n, inward, inset } = o, H = 0.14, gap = k.hi ? 0.012 : 0, nb = k.hi ? boards : 1, nr = k.hi ? rim : 1, W = 0.15 * rim, side = [], top = [], dark = [];
  const quad = (A, B, i, out) => { const j = (i + 1) % n; return [[A[i], A[j], B[j], B[i]], out]; };
  for (let b = 0; b < nb; b++) {
    const y0 = -0.045 - b * H, A = inset(0.02, y0), B = b === nb - 1 ? A.map((q) => [q[0], foot, q[2]]) : inset(0.02, y0 - H + gap);
    for (let i = 0; i < n; i++) side.push(quad(A, B, i, inward[i].map((v) => -v)));
  }
  for (let r = 0; r < nr; r++) {
    const w0 = (r * W) / nr, w1 = ((r + 1) * W) / nr - gap, A = inset(w0), B = inset(w1);
    for (let i = 0; i < n; i++) top.push(quad(A, B, i, UP));
  }
  const E = inset(0), F = inset(0, -0.045), I = inset(W - gap), J = inset(W - gap, -0.3);
  for (let i = 0; i < n; i++) { top.push(quad(E, F, i, inward[i].map((v) => -v))); side.push(quad(I, J, i, inward[i])); }
  if (k.hi) { const A = inset(0.045, -0.04), B = A.map((q) => [q[0], foot, q[2]]), C = inset(0.01, -0.02), D = inset(W - 0.02, -0.02); for (let i = 0; i < n; i++) dark.push(quad(A, B, i, inward[i].map((v) => -v)), quad(C, D, i, UP)); faces(k, 'tJoint', dark); }
  faces(k, 'tLarchD', side); faces(k, 'tLarch', top);
  return W;
}

/** A long slanted back on the rim of edge i, from share f to share t: one sits on the planks before it, looking out. */
function back(k, { R, n, inward }, [i, f, t]) {
  const a = mix(R[i], R[(i + 1) % n], f), b = mix(R[i], R[(i + 1) % n], t), along = b.map((v, m) => v - a[m]), q = inward[i], lean = [q[0] * 0.17, 0.37, q[2] * 0.17], m = k.hi ? 3 : 1;
  for (let j = 0; j < m; j++) beam(k, 'tLarch', add(add(a, q, 0.3), lean, j / m), along, lean.map((v) => (v / m) * (k.hi ? 0.94 : 1)), [q[0] * 0.035, -0.012, q[2] * 0.035]);
  if (k.hi) for (const s of [0.004, 0.996]) { // the cheeks at both ends
    const p = add(a, along, s), c = [p, add(p, q, 0.32), add(add(p, q, 0.32), lean), add(p, q, 0.62)].map((v, j) => add(j ? v : add(p, q, 0.3), UP, 0.002));
    faces(k, 'tLarchD', [[[c[1], c[2], c[3]], along.map((v) => (s < 0.5 ? -v : v))]]);
  }
}

const planter = (name) => (k) => {
  const { ring, backs } = PLANTERS[name], o = outline(name, ring), W = frame(k, o, 4, 3, -0.35);
  sheet(k, 'tSoil', o.inset(W - 0.03, -0.12));
  for (const b of backs) back(k, o, b);
};

function tunnelPlay(k) {
  const o = outline('tunnelPlay', PLAY.ring), { at: [x0, z0], base } = TUNNEL.tunnelPlay, own = (r) => r.map(([x, z, y]) => [x - x0, y - base, z - z0]);
  frame(k, o, 4, 2, -0.35);
  back(k, o, PLAY.back);
  sheet(k, 'tBlue', own(PLAY.blue));
  PLAY.decks.forEach((d, i) => block(k, i ? 'tLarch' : 'tGrey', own(d), -0.2));
  block(k, 'tPale', own(PLAY.pale), 0); block(k, 'tSoil', own(PLAY.bed), 0);
}

/** A timber edge along the ground, a beam from corner to corner. */
const edge = (name) => (k) => {
  const { ring, h, w, open } = EDGES[name], { at: [x0, z0], base } = TUNNEL[name], R = ring.map(([x, z, y]) => [x - x0, y - base, z - z0]), top = [], side = [];
  for (let i = 0; i < R.length - (open ? 1 : 0); i++) {
    const a = R[i], b = R[(i + 1) % R.length], l = Math.hypot(b[0] - a[0], b[2] - a[2]), u = [(b[0] - a[0]) / l, 0, (b[2] - a[2]) / l], s = [(-u[2] * w) / 2, 0, (u[0] * w) / 2], c = w / 2;
    const p = add(add(a, u, -c), UP, h), q = add(add(b, u, c), UP, h), low = (v) => [v[0], v[1] - h - 0.2, v[2]];
    top.push([[add(p, s), add(q, s), add(q, s, -1), add(p, s, -1)], UP]);
    for (const f of [1, -1]) side.push([[add(p, s, f), add(q, s, f), low(add(q, s, f)), low(add(p, s, f))], s.map((v) => v * f)]);
    if (k.hi) for (const [e, f] of [[p, -1], [q, 1]]) side.push([[add(e, s), add(e, s, -1), low(add(e, s, -1)), low(add(e, s))], u.map((v) => v * f)]);
  }
  faces(k, 'tGrey', top); faces(k, 'tLarchD', side);
};

function tunnelPavilion(k) {
  const [z0, y0, z1, y1] = V.roof, L = 2 * V.half, slope = (y1 - y0) / (z1 - z0), under = (z) => y0 + (z - z0) * slope - 0.14, X = V.posts, d = V.deck, R = V.row, box = (m, w, h, dd, x, y, z, o) => k.box(m, w, h, dd, x, y, z, o);
  beam(k, 'tLarch', [-V.half, y0 - 0.04, z0], [L, 0, 0], [0, 0.05, 0], [0, y1 - y0, z1 - z0]);
  beam(k, 'tLarchD', [-V.half, y0 - 0.14, z0 - 0.03], [L, 0, 0], [0, 0.17, 0], [0, 0, 0.035]); beam(k, 'tLarchD', [-V.half, y1 - 0.14, z1], [L, 0, 0], [0, 0.17, 0], [0, 0, 0.035]);
  if (k.hi) for (let i = 0; i <= 20; i++) beam(k, 'tLarch', [-V.half + 0.03 + (i * (L - 0.12)) / 20, y0 - 0.13, z0 + 0.02], [0.06, 0, 0], [0, 0.09, 0], [0, y1 - y0, z1 - z0 - 0.02], [3]);
  for (const s of [-1, 1]) {
    const z = s * R, y = under(z);
    box('tLarchD', L - 0.3, 0.22, 0.12, 0, y - 0.11, z);
    for (const x of X) {
      box('tLarch', 0.16, y + 0.1, 0.16, x, (y - 0.3) / 2, z);
      if (k.hi) for (const f of [-1, 1]) if (Math.abs(x + f * 0.7) < V.half - 0.3) k.bar('tLarchD', [x + f * 0.05, y - 0.85, z], [x + f * 0.72, y - 0.18, z], 0.055, 4);
    }
  }
  if (k.hi) for (const x of X) { beam(k, 'tLarchD', [x - 0.05, under(-R) - 0.2, -R], [0.1, 0, 0], [0, 0.16, 0], [0, 2 * R * slope, 2 * R]); }
  // the deck: from post to post, lower where the table stands
  const from = (X[0] + X[1]) / 2 + 1.7, n = k.hi ? 9 : 1, w = (2 * R + 0.3) / n, runs = [[from, 8.2, d], [-8.2, from, 0.12]];
  for (const [a, b, y] of runs) {
    for (let i = 0; i < n; i++) beam(k, 'tLarch', [a, y - 0.05, -R - 0.15 + i * w], [b - a, 0, 0], [0, 0.05, 0], [0, 0, w - (k.hi ? 0.012 : 0)], k.hi ? [2] : [2]);
    for (const s of [-1, 1]) box('tLarchD', b - a, y + 0.25, 0.06, (a + b) / 2, (y - 0.35) / 2, s * (R + 0.1));
  }
  box('tLarchD', 0.06, d + 0.2, 2 * R + 0.2, from, (d - 0.25) / 2, 0); box('tLarchD', 0.06, d + 0.2, 2 * R + 0.2, 8.17, (d - 0.25) / 2, 0);
  // waves to lie on: two boards leaning together, and a high back at the side of the table
  for (const x of [-1.6, 2.4, 6.2]) {
    const p = [[x - 1.3, d, 0], [x - 0.1, d + 0.5, 0], [x + 1.5, d, 0]], h = 2 * R - 0.3, z = -R + 0.15;
    for (let i = 0; i < 2; i++) { const a = p[i], b = p[i + 1]; faces(k, 'tLarch', [[[[a[0], a[1], z], [b[0], b[1], z], [b[0], b[1], z + h], [a[0], a[1], z + h]], UP]]); }
    for (const [q, s] of [[z, -1], [z + h, 1]]) faces(k, 'tLarchD', [[p.map((v) => [v[0], v[1], q]), [0, 0, s]]]);
  }
  beam(k, 'tLarch', [from + 0.02, d, -R], [0.3, 0, 0], [0.28, 0.55, 0], [0, 0, 2 * R - 0.2]);
  const t = V.table; // the table: its top, its trestles, two seats
  if (k.hi) for (let i = 0; i < 5; i++) box('tLarch', 2, 0.045, 0.15, t, 0.87, -0.32 + i * 0.16); else box('tLarch', 2, 0.045, 0.8, t, 0.87, 0);
  for (const s of [-1, 1]) { box('tLarch', 2, 0.05, 0.32, t, 0.57, s * 0.85); for (const x of [-0.75, 0.75]) k.bar('tLarchD', [t + x, 0.12, s * 0.7], [t + x, 0.86, -s * 0.3], 0.05, 4); }
}

function tunnelDeck(k) {
  const [w, h, l] = TUNNEL.tunnelDeck.s, n = k.hi ? 19 : 1, b = w / n;
  for (let i = 0; i < n; i++) beam(k, 'tGrey', [-w / 2 + i * b, h - 0.04, -l / 2], [b - (k.hi ? 0.012 : 0), 0, 0], [0, 0.04, 0], [0, 0, l], [2]);
  const m = k.hi ? 4 : 1; // the boards round it
  for (let j = 0; j < m; j++) { const y = -0.3 + (j * (h + 0.26)) / m, t = (h + 0.26) / m - (k.hi ? 0.012 : 0); for (const s of [-1, 1]) { k.box('tLarchD', w - 0.04, t, 0.04, 0, y + t / 2, s * (l / 2 - 0.04)); k.box('tLarchD', 0.04, t, l - 0.06, s * (w / 2 - 0.04), y + t / 2, 0); } }
  if (k.hi) k.box('tJoint', w - 0.12, h + 0.2, l - 0.14, 0, (h - 0.3) / 2, 0);
}

function tunnelKiosk(k) { // a small shop of sheet metal, shut: a roller blind to the square and one at its end, a flat dark roof that rises to the street
  const w = 3.9, d = 1.65, h = 2.25;
  k.box('tRoofD', w + 0.03, 0.4, d + 0.03, 0, -0.1, 0); k.box('tHull', w, h - 0.1, d, 0, 0.1 + (h - 0.1) / 2, 0);
  beam(k, 'tRoofD', [-2.5, h + 0.12, -1], [5, 0, 0], [0, 0.14, 0], [0, -0.1, 2]);
  for (const [x, l] of [[-0.75, 2]]) { k.box('tHull', l + 0.14, 1.34, 0.05, x, 1.5, d / 2 + 0.01); const n = k.hi ? 10 : 1; for (let i = 0; i < n; i++) k.box('tShut', l, 1.2 / n - (k.hi ? 0.018 : 0), 0.03, x, 0.9 + ((i + 0.5) * 1.2) / n, d / 2 + 0.035); }
  k.box('tShut', 0.03, 1.25, 1.2, -w / 2 - 0.01, 1.5, 0);
  if (k.hi) { k.box('tJoint', 0.012, 2, 0.012, 0.75, 1.15, d / 2 + 0.002); k.box('tJoint', 0.012, 2, 0.012, 1.7, 1.15, d / 2 + 0.002); k.box('tSteel', 0.03, 0.14, 0.04, 1.6, 1.1, d / 2 + 0.03); }
}

function slatBench(k) { // slats of larch on two frames of flat steel, arms at both ends; one looks to -z
  const L = 1.5, seat = 0.45, n = k.hi ? 5 : 1, m = k.hi ? 4 : 1;
  for (let i = 0; i < n; i++) k.box('tLarch', L, 0.035, 0.46 / n - (k.hi ? 0.014 : 0), 0, seat - i * 0.012 * (k.hi ? 1 : 0), -0.24 + ((i + 0.5) * 0.46) / n);
  for (let i = 0; i < m; i++) { const f = (i + 0.5) / m; k.box('tLarch', L, 0.4 / m - (k.hi ? 0.014 : 0), 0.03, 0, seat + 0.03 + f * 0.4, 0.23 + f * 0.13, { rx: 0.31 }); }
  for (const x of [-0.62, 0.62]) {
    k.box('tSteel', 0.05, seat + 0.1, 0.014, x, (seat - 0.15) / 2, -0.24); k.bar('tSteel', [x, -0.1, 0.33], [x, seat, 0.2], 0.02, 4); k.bar('tSteel', [x, seat - 0.03, 0.2], [x, 0.84, 0.38], 0.018, 4);
    if (k.hi) { k.box('tSteel', 0.045, 0.012, 0.5, x, seat - 0.055, 0); k.box('tSteel', 0.05, 0.015, 0.5, x * 1.17, 0.66, 0.02); k.bar('tSteel', [x * 1.17, seat, -0.22], [x * 1.17, 0.66, -0.22], 0.014, 4); }
  }
}

function larchTable(k) { // the picnic table, of the same light larch as all the rest here
  const n = k.hi ? 5 : 1;
  for (let i = 0; i < n; i++) k.box('tLarch', 1.9, 0.04, 0.72 / n - (k.hi ? 0.012 : 0), 0, 0.74, -0.36 + ((i + 0.5) * 0.72) / n);
  for (const s of [-1, 1]) for (let i = 0; i < (k.hi ? 2 : 1); i++) k.box('tLarch', 1.9, 0.04, k.hi ? 0.135 : 0.28, 0, 0.45, s * (k.hi ? 0.6 + i * 0.145 : 0.6725));
  for (const x of [-0.68, 0.68]) { k.box('tLarchD', 0.05, 0.09, 1.5, x, 0.385, 0); if (k.hi) k.box('tLarchD', 0.05, 0.08, 0.7, x, 0.68, 0); for (const s of [-1, 1]) k.bar('tLarchD', [x, -0.15, s * 0.62], [x, 0.7, s * 0.22], 0.045, 4); }
}

function timberCrate(k) { // a tub of planks, full of soil
  const w = 0.95, h = 0.66, n = k.hi ? 4 : 1, t = 0.05;
  for (let i = 0; i < n; i++) { const y0 = -0.1 + (i * (h + 0.1)) / n, l = (h + 0.1) / n - (k.hi ? 0.012 : 0); for (const s of [-1, 1]) { k.box('tLarch', w, l, t, 0, y0 + l / 2, (s * (w - t)) / 2); k.box('tLarch', t, l, w - 2 * t, (s * (w - t)) / 2, y0 + l / 2, 0); } }
  sheet(k, 'tSoil', [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => [x * (w / 2 - t), h - 0.07, z * (w / 2 - t)]));
}

function cylinderBin(k) {
  k.box('tFoot', 0.7, 0.32, 0.7, 0, -0.02, 0); k.cyl('tSteel', 0.23, 0.23, 0.8, 0, 0.53, 0, 20, true); k.cyl('tSteel', 0.23, 0.23, 0.1, 0, 1.03, 0, 20); k.cyl('black', 0.2, 0.2, 0.1, 0, 0.955, 0, 14, true);
}

function walkZoneBoard(k) { // pedestrians only: white board on two dark posts in a block of concrete
  k.box('tFoot', 1, 0.42, 0.55, 0, 0.14, 0, { r: 0.03 });
  for (const x of [-0.27, 0.27]) k.box('post', 0.05, 2.1, 0.05, x, 1.35, 0);
  k.box('white', 0.62, 0.86, 0.03, 0, 1.98, -0.035);
  for (const s of [1, -1]) { const z = s > 0 ? -0.053 : -0.018, disc = (m, r, o) => k.add(new THREE.CircleGeometry(r, k.hi ? 24 : 10).rotateY(s > 0 ? Math.PI : 0).translate(0, 2.08, z - s * o), m);
    disc('blue', 0.25, 0.002); if (k.hi) { k.box('white', 0.075, 0.13, 0.002, 0, 2.085, z - s * 0.005); for (const f of [-1, 1]) k.box('white', 0.03, 0.15, 0.002, f * 0.028, 1.96, z - s * 0.005, { rz: f * 0.25 }); disc2(k, s, z); k.box('black', 0.4, 0.03, 0.002, 0, 1.74, z - s * 0.002); k.box('black', 0.3, 0.03, 0.002, 0, 1.68, z - s * 0.002); } }
}
const disc2 = (k, s, z) => k.add(new THREE.CircleGeometry(0.035, 10).rotateY(s > 0 ? Math.PI : 0).translate(0, 2.2, z - s * 0.006), 'white');

export const TUNNEL_MODELS = {
  ...Object.fromEntries(Object.keys(PLANTERS).map((n) => [n, planter(n)])), ...Object.fromEntries(Object.keys(EDGES).map((n) => [n, edge(n)])),
  tunnelPlay, tunnelPavilion, tunnelDeck, tunnelKiosk, slatBench, larchTable, timberCrate, cylinderBin, walkZoneBoard,
};
