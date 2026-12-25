// The forecourt of the Palais de Rumine towards the Place de la Riponne (Node-safe: model and colliders read the same numbers).
// Measured in the laser points of 2019/2025 and the aerial photo of 2023, in the frame of palud.json (u along the front to the south, c out):
//   - a sandy terrace on 503.8 m in front of the pavilion, about 5.5 m deep, its edge bowed out
//   - down to the square (501.0 m) one flight of 17 steps that goes round both ends, mitred at the corners
//   - at both ends of the pavilion a landing on 505.7 m, level with the terraces in front of the wings, and twelve steps along the
//     facade between it and the sandy terrace, behind a parapet that follows them and ends in a pier with a ball
//   - six steps up to the portal (504.9 m)
//   - in front of the wings a colonnade along the edge of their terraces, 12 degrees askew to the facade, from a round pier at the
//     end blocks to the columns with the sphinxes
import { box, subFrame, rgb, mix } from './geom.js';
import { PORTAL, LINK, linkPiers } from './rumine-front.js';

export const PERRON = {
  square: 501.0, terrace: 503.8, landing: 505.7, portal: 504.9, steps: 17,
  wall: 13.25,                                   // the pavilion's front
  // the edge of the terrace and the foot of the flight, point by point [u, c]: every step is a line between the two
  top: [[43.2, 17.5], [43.7, 18.4], [48, 18.75], [52, 19.3], [57, 19.45], [61, 19.0], [64.6, 18.4], [65.0, 17.5]],
  toe: [[37.3, 17.5], [37.9, 23.6], [45, 24.0], [52, 23.3], [57, 23.3], [62, 23.4], [70.9, 23.3], [71.3, 17.5]],
  strip: [0.3, 1.2, 1.6, 1.8, 1.5, 0.8],         // light granite in front of toe[1..6], m
  // stairs along the facade: u at the landing, u at the terrace; landing from there out to `end`, its outer wall `out`
  sides: [{ up: 40.5, down: 45.0, end: 35.55, out: 34.9 }, { up: 67.1, down: 63.0, end: 72.7, out: 73.35 }],
  sideN: 12, c0: 13.25, c1: 16.65, cOut: 17.55, back: 11.0,
  podium: { u0: 50.6, u1: 56.9, c0: 14.6, c1: 17.0, n: 6 },
};
const RISE = (PERRON.terrace - PERRON.square) / PERRON.steps, N = PERRON.steps - 1;
const lerp = (a, b, t) => a + (b - a) * t;
/** The edge between the steps after `s` (0 the terrace, 1 the foot) of the way down. */
const line = (s) => PERRON.top.map((p, i) => [lerp(p[0], PERRON.toe[i][0], s), lerp(p[1], PERRON.toe[i][1], s)]);
function inside(P, u, c) {
  let r = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > c) !== (P[j][1] > c) && u < ((P[j][0] - P[i][0]) * (c - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) r = !r;
  return r;
}
/** The square's level along the foot (it falls 1 cm per metre to the south). */
export const squareAt = (u) => PERRON.square + 0.02 - 0.0095 * (u - 55);

/** Height of the flight as a ramp through the middle of its steps at (u, c), c > 17.5; null outside of it. */
export function flightAt(u, c) {
  if (!inside(line(1), u, c)) return null;
  let a = 0, b = 1;
  if (inside(line(0), u, c)) return PERRON.terrace;
  for (let k = 0; k < 16; k++) { const m = (a + b) / 2; if (inside(line(m), u, c)) b = m; else a = m; }
  return PERRON.terrace - RISE * (a * N + 0.5);
}

/** The surface people walk on, at (u, c): landings, side stairs, portal steps, terrace, flight; null elsewhere. */
export function perronAt(u, c) {
  const P = PERRON;
  if (c > 17.5) return flightAt(u, c);
  if (c < P.c0) return null;
  const q = P.podium;
  if (u >= q.u0 && u <= q.u1 && c < q.c1) return P.portal - (P.portal - P.terrace) * Math.max(0, (c - q.c0) / (q.c1 - q.c0));
  for (const s of P.sides) {
    const t = (u - s.up) / (s.down - s.up);
    if (t < 0 && (u - s.end) / (s.up - s.end) >= 0 && c <= P.c1) return P.landing;
    if (t >= 0 && t <= 1 && c <= P.c1) return lerp(P.landing, P.terrace, t);
  }
  return u > P.sides[0].up && u < P.sides[1].up ? P.terrace : null;
}

/** Parapet pieces [u0, u1, c0, c1, top]: round the landings, down the side stairs, the pier at the foot. */
function parapets() {
  const P = PERRON, out = [];
  for (const s of P.sides) {
    const d = Math.sign(s.down - s.up), seg = (a, b, c0, c1, y, slope = false) => out.push([Math.min(a, b), Math.max(a, b), c0, c1, y, slope]);
    seg(s.out, s.end, P.back + 2.8, P.cOut, P.landing + 0.95);
    seg(s.end, s.up, P.c1, P.cOut, P.landing + 0.95);
    for (let k = 0; k < 4; k++) seg(lerp(s.up, s.down, k / 4), lerp(s.up, s.down, (k + 1) / 4), P.c1, P.cOut, lerp(P.landing, P.terrace, (k + 0.5) / 4) + 0.95, true);
    seg(s.down, s.down + d * 0.9, P.c1 - 0.05, P.cOut + 0.05, P.terrace + 1.15);
  }
  return out;
}

const K = { step: rgb('#a39e90'), riser: rgb('#7d796e'), sand: rgb('#b3a78e'), wall: rgb('#655f54'), coping: rgb('#8f8776'), granite: rgb('#b9b6ad') };

export function buildPerron(B, F, { near }) {
  const P = PERRON, up = F.dir(0, 1, 0), at = ([u, c], y) => F(u, y, c);
  const flat = (a, b, c, d, y, col) => B.oquad(at(a, y), at(b, y), at(c, y), at(d, y), col, up);
  B.F = F; B.use('stone'); B.pat = 0;
  // the flight
  if (near) {
    let from = line(0), y = P.terrace;
    for (let k = 1; k <= P.steps; k++) {
      const to = k > N ? null : line(k / N), yb = k > N ? P.square - 0.35 : y - RISE;
      for (let i = 0; i + 1 < from.length; i++) {
        const a = from[i], b = from[i + 1], o = F.dir(-(b[1] - a[1]), 0, b[0] - a[0]);
        B.oquad(at(a, yb), at(b, yb), at(b, y), at(a, y), K.riser, o);
        if (to) flat(a, b, to[i + 1], to[i], yb, K.step);
      }
      from = to; y = yb;
    }
  } else {
    const a = line(0), b = line(1);
    for (let i = 0; i + 1 < a.length; i++) B.oquad(at(a[i], P.terrace), at(a[i + 1], P.terrace), at(b[i + 1], P.square), at(b[i], P.square), mix(K.step, K.riser, 0.4), up);
  }
  // the strip of light granite in front of it, on the square
  const outer = P.strip.map((d, i) => [P.toe[i + 1][0], P.toe[i + 1][1] + d]);
  for (let i = 1; i + 2 < P.toe.length; i++) {
    const a = P.toe[i], b = P.toe[i + 1], y = (p) => squareAt(p[0]) + 0.03;
    B.oquad(at(a, y(a)), at(b, y(b)), at(outer[i], y(b)), at(outer[i - 1], y(a)), K.granite, up);
  }
  // sandy terrace, its edge of stone 0.45 m wide
  for (let i = 0; i + 1 < P.top.length; i++) {
    const a = P.top[i], b = P.top[i + 1], a1 = [a[0], a[1] - 0.45], b1 = [b[0], b[1] - 0.45];
    flat(a, b, b1, a1, P.terrace, K.step); flat(a1, b1, [b[0], P.wall], [a[0], P.wall], P.terrace, K.sand);
  }
  // stairs along the facade, landings
  for (const s of P.sides) {
    const n = near ? P.sideN : 3, d = (s.down - s.up) / n;
    for (let k = 0; k < n - 1 + (near ? 0 : 1); k++) {
      const a = s.up + k * d, b = a + d, y = P.landing - ((k + 1) * (P.landing - P.terrace)) / (near ? P.sideN : n);
      box(B, F, Math.min(a, b), Math.max(a, b), P.terrace - 0.1, y, P.c0, P.c1, K.riser, 'lr', K.step); flat([a, P.c0], [b, P.c0], [b, P.c1], [a, P.c1], y, K.step);
    }
    const a = Math.min(s.end, s.up), b = Math.max(s.end, s.up);
    box(B, F, a, b, P.terrace - 0.1, P.landing, P.back, P.c1, K.riser, 'lrt', K.step);
  }
  // steps to the portal
  const q = P.podium, h = (P.portal - P.terrace) / q.n, r = (q.c1 - q.c0) / (q.n - 1);
  for (let k = 0; k < q.n; k++) box(B, F, q.u0, q.u1, P.terrace - 0.05, P.portal - k * h, k ? q.c0 + (k - 1) * r : P.wall - 0.6, q.c0 + k * r, K.riser, 'flrt', K.step);
  // the walls round the landings with their parapets, down to the ground outside
  for (const [u0, u1, c0, c1, y, slope] of parapets()) {
    if (slope) continue;
    B.pat = 2; box(B, F, u0, u1, P.square - 0.6, y - 0.16, c0, c1, K.wall, 'fblr');
    B.pat = 0; box(B, F, u0 - 0.06, u1 + 0.06, y - 0.16, y, c0 - 0.06, c1 + 0.06, K.coping, 'fblrtd');
  }
  // beside the side stairs the parapet falls in one straight line (photos of 2005 and 2026), it does not step down
  for (const s of P.sides) {
    const a = s.up, b = s.down, ya = P.landing + 0.95, yb = P.terrace + 0.95, dir = Math.sign(b - a), V = (u, y, c) => F(u, y, c), lo = P.square - 0.6;
    for (const [c, o] of [[P.cOut, 1], [P.c1, -1]]) {
      B.pat = 2; B.oquad(V(a, lo, c), V(b, lo, c), V(b, yb - 0.16, c), V(a, ya - 0.16, c), K.wall, F.dir(0, 0, o));
      B.pat = 0; B.oquad(V(a, ya - 0.16, c + o * 0.06), V(b, yb - 0.16, c + o * 0.06), V(b, yb, c + o * 0.06), V(a, ya, c + o * 0.06), K.coping, F.dir(0, 0, o));
    }
    B.oquad(V(a, ya, P.c1 - 0.06), V(b, yb, P.c1 - 0.06), V(b, yb, P.cOut + 0.06), V(a, ya, P.cOut + 0.06), K.coping, F.dir(dir * 0.4, 1, 0));
    if (near) posters(B, F, (s.end + s.up) / 2 + dir * 0.6, P.cOut + 0.04);
  }
  for (const s of P.sides) ball(B, F(s.down + Math.sign(s.down - s.up) * 0.45, P.terrace + 1.5, (P.c1 + P.cOut) / 2), 0.36, near ? 10 : 5);
}
/** White board with three posters of exhibitions on the wall of a landing (both sides, photos of 2005 and 2026). */
function posters(B, F, u, c) {
  B.use('paint');
  box(B, F, u - 1.5, u + 1.5, 503.15, 504.85, c, c + 0.09, rgb('#d9dad6'), 'fblrtd');
  [['#23272e', '#b8463a'], ['#c9d0cf', '#3f6f8f'], ['#d8c832', '#3b4a35']].forEach(([a, b], k) => {
    const x = u - 1.38 + k * 0.94;
    box(B, F, x, x + 0.88, 503.3, 504.7, c + 0.09, c + 0.095, rgb(a), 'f'); box(B, F, x + 0.18, x + 0.7, 503.6 + 0.15 * k, 504.2 + 0.12 * k, c + 0.095, c + 0.1, rgb(b), 'f');
  });
  B.use('stone');
}
function ball(B, [x, y, z], r, n) {
  const p = (i, j) => { const a = (2 * Math.PI * i) / n, b = Math.PI * (j / (n / 2)) - Math.PI / 2; return [x + r * Math.cos(b) * Math.cos(a), y + r * Math.sin(b), z + r * Math.cos(b) * Math.sin(a)]; };
  for (let i = 0; i < n; i++) for (let j = 0; j < Math.floor(n / 2); j++) { const m = p(i + 0.5, j + 0.5); B.oquad(p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1), K.coping, [m[0] - x, m[1] - y, m[2] - z]); }
}

/** What carries and stops people here: { decks: [{ pts: [[u, c, y], …], width }], solids: [[u0, u1, c0, c1, y0, y1], …] }. */
export function perronColliders(ground = () => Infinity) {
  const P = PERRON, decks = [];
  // terrace and flight in strips that run out from the facade; half as wide at the ends, where the steps fall sideways
  const strips = [];
  for (const [a, b, W] of [[P.toe[0][0], P.top[1][0], 0.45], [P.top[1][0], P.top[6][0], 0.9], [P.top[6][0], P.toe[7][0], 0.45]]) { const n = Math.round((b - a) / W); for (let i = 0; i < n; i++) strips.push([a + ((i + 0.5) * (b - a)) / n, (b - a) / n]); }
  for (const [u, w] of strips) {
    const mid = u > P.sides[0].down - 1.4 && u < P.sides[1].down + 1.4, pts = [];
    if (mid) pts.push([u, P.c0, P.terrace]);
    for (let c = 17.55; c < 25; c += 0.4) { const y = flightAt(u, c); if (y === null) { if (pts.length) pts.push([u, c, P.square]); break; } pts.push([u, c, y]); }
    if (pts.length < 2) continue;
    // who is put on the ground under it (walkers of the map's paths) comes up over two ramps in between
    for (const f of [1 / 3, 2 / 3, 1]) decks.push({ width: w + 0.06, pts: pts.map(([a, c, y]) => { const g = Math.min(y, ground(a, c)); return [a, c, g + f * (y - g)]; }) });
  }
  const cm = (P.c0 + P.c1) / 2, cw = P.c1 - P.c0;
  for (const s of P.sides) decks.push({ width: cw, pts: [[s.end, cm, P.landing], [s.up, cm, P.landing], [s.down, cm, P.terrace]] });
  const q = P.podium, um = (q.u0 + q.u1) / 2;
  decks.push({ width: q.u1 - q.u0, pts: [[um, P.wall - 0.5, P.portal], [um, q.c0, P.portal], [um, q.c1, P.terrace]] });
  // what stands on the terraces: the pedestals of the portal's columns, the piers of the arches between the two tall columns and the pavilion
  const feet = [-1, 1].map((s) => { const m = 53.8 + s * PORTAL.u, w = PORTAL.half; return [m - w, m + w, P.wall + PORTAL.c - w, P.wall + PORTAL.c + w, P.square, 511.7]; });
  const piers = linkPiers().map((q) => [...q, P.square, LINK.top]);
  return { decks, solids: [...parapets().map(([a, b, c, d, y]) => [a, b, c, d, P.square - 0.6, y]), ...feet, ...piers] };
}

/** The colonnade in front of each wing: its middle line [u, c] from the round pier to the column with the sphinx. */
export const COLONNADE = { runs: [[[0.6, 6.3], [32.7, 13.1]], [[107.0, 6.3], [74.9, 13.1]]], half: 0.62, height: 4.75, piers: [[-1.7, 5.7], [109.3, 5.7]], pier: 1.45, sill: 0.55 };
/** Frame along one run (u from the northern end, c out), and its length. */
export function colonnadeFrame(F, run) {
  const [a, b] = run[0][0] < run[1][0] ? run : [run[1], run[0]], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  return { F: subFrame(F, a[0], a[1], (b[0] - a[0]) / L, (b[1] - a[1]) / L), L };
}
/** Column positions along a run of length L. */
export function columnsOf(L) {
  const n = Math.round(L / 1.95);
  return Array.from({ length: n + 1 }, (_, i) => (i * L) / n);
}
