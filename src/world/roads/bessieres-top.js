// What stands on the deck of the Pont Charles-Bessières (w28): its railing, the four obelisks with their blocks of stone, the railing that goes on along the
// pavement beyond them and the gate pillar at which that ends. Pure JS, Node-safe: bridges.js draws it, colliders.js makes it solid.
//
// The railing (2003) had been closed sheets leaning out over the valley. In the laser of 2025 and on street photos of 2017 (KartaView, CC BY-SA 4.0) it is a grille
// of upright steel bars, 13 to a metre, that leans in over the pavement, on a sill of pale stone: hollow posts every 3 m with a ladder of slots in their front, a flat rail
// at 1.2 m, above it two tubes further and further in, held by pairs of thin arms at the posts and half-way between them. From in front one looks
// through it into the valley, at a flat angle it closes: index.js (ROAD_IRON) works that out per pixel, here each field is one surface.
// The obelisks are 10.9 m high: plinth, four balls, a block, a grooved band, a shaft with a panel in each face, a cap with a ball in a niche.
//
// s: m along the street from the south end of the deck, v: m from the bridge's real middle, h: m over the pavement.
import { WALK_UP } from './build.js';

/** Pattern numbers of the see-through railings (info.w; index.js ROAD_IRON): 0 the balusters of cast iron. */
export const SLATS = 2, SLOTS = 3;

/** m to the right of the street's line: both railings and all obelisks are symmetrical to this one, turned by 0.13 degrees. */
export const middle = (s) => 0.215 - 0.00231 * (s - 1.2);
const RAIL = {
  bay: 3, sill: 0.15, band: 0.32, front: 7.73, back: 8.09, walk: [7.60, 7.64],      // walk: where the drawn pavements end, m from the street's line: the sill begins there at the latest
  slats: (h) => 7.984 - 0.258 * h, foot: 0.17, bar: [7.69, 7.745, 1.165, 1.215], post: (h) => 7.71 - 0.05 * (h - 0.165), half: 0.05,
  tubes: [[7.575, 1.365], [7.345, 1.557]], r: 0.022, hold: 7.58, top: 1.55,
  arm: [[7.725, 1.21, 0.05], [7.605, 1.385, 0.045], [7.365, 1.545, 0.028]],                       // the middle of an arm at rail, lower and upper tube, and how deep it is there
};
const OBELISK = { s: [1.2, 85.69], v: 8.115, block: [0.8, 1.75, -0.82, 0.05, 1.32] };           // block: along from, to, across from (towards the street), to, height
// heights and half sizes (along, across) of an obelisk from below: straight or tapering pieces
const PIECES = [
  [0, 0.80, 0.87, 1.97, 0.80, 0.87], [1.97, 0.70, 0.75, 2.32, 0.70, 0.75], [2.32, 0.58, 0.64, 2.52, 0.58, 0.64], [2.52, 0.45, 0.50, 2.88, 0.45, 0.50], [2.88, 0.71, 0.75, 4.44, 0.68, 0.72],
  [4.44, 0.80, 0.84, 4.93, 0.80, 0.84], [4.93, 0.58, 0.62, 9.74, 0.41, 0.44], [9.74, 0.45, 0.48, 9.92, 0.45, 0.48], [9.92, 0.39, 0.42, 10.74, 0.39, 0.42], [10.74, 0.39, 0.42, 10.93, 0, 0],
];
const PILLAR = { s: [116.97, 118.43], v: [7.34, 8.62] };                                       // of the gate to the school's court
const STONE = [0.92, 0.85, 0.75], EDGE = [1.0, 0.93, 0.83], GROOVE = [0.4, 0.36, 0.31], SILL = [1.12, 1.05, 0.93], BAND = [0.11, 0.125, 0.15], BRONZE = [0.055, 0.046, 0.036], PLATE = [1.75, 1.75, 1.72], GREY = [0.86, 0.84, 0.80];

/** Posts from a to b, one every 3 m, and one at the end. */
const posts = (a, b) => { const out = []; for (let s = a; s < b - 0.3; s += RAIL.bay) out.push(s); return [...out, b]; };

/**
 * The layout: { at(s, side, v, h) → [x, y, z], obelisks: [{ s, side, x, z, tx, tz, y, ring, blocks }], runs: [{ side, posts, from, to, end }], rails: walls for a rider
 * [{ a: [x, z], b: [x, z], y0, y1 }], pillar }. X: the station chain carried on beyond both ends (bridges.js extChain).
 */
export function bessieresTop(X, hf) {
  // (straight from end to end: the street's line bends by 3 cm on the way)
  const A = X.at(0), B = X.at(X.L), tx = (B.x - A.x) / X.L, tz = (B.z - A.z) / X.L, place = (s, side, v) => { const u = middle(s) + side * v; return [A.x + tx * s - tz * u, A.z + tz * s + tx * u]; };
  const floor = (s, side) => (s > -0.3 && s < X.L + 0.3 ? X.at(s).y + WALK_UP : hf.getHeight(...place(s, side, 7.4)));
  const at = (s, side, v, h) => { const [x, z] = place(s, side, v); return [x, floor(s, side) + h, z]; };
  const ring = (side, s0, s1, v0, v1) => [[s0, v0], [s1, v0], [s1, v1], [s0, v1]].map(([s, v]) => place(s, side, v));
  const [n0, n1, a0, a1, tall] = OBELISK.block, [, along, deep] = PIECES[0];
  const obelisks = OBELISK.s.flatMap((s) => [-1, 1].map((side) => {
    const [x, z] = place(s, side, OBELISK.v), V = OBELISK.v;
    const blocks = [-1, 1].map((g) => { const e = [s + g * n0, s + g * n1].sort((p, q) => p - q), y = floor(s, side); return { s: e, v: [V + a0, V + a1], y, y1: y + tall, ring: ring(side, ...e, V + a0, V + a1) }; });
    return { s, side, x, z, tx, tz, y: floor(s, side), ring: ring(side, s - along, s + along, V - deep, V + deep), blocks };
  }));
  // from the block of one obelisk to that of the other; beyond them along the pavement: to the gate in the north-west, to the pit of the metro's lift in the south-west
  const [S, N] = OBELISK.s, [w0] = PILLAR.s, runs = [
    ...[-1, 1].map((side) => ({ side, posts: posts(S + n1 - 0.05, N - n1 - 0.04), from: S + along, to: N - along })),
    { side: -1, posts: posts(N + n1 + 0.01, w0 - 2.5), from: N + along, to: w0, open: w0, knee: N + n1 + 0.01 },
    { side: -1, posts: [-4.85, -3.6, -0.6], from: -4.85, to: S - along, knee: -0.6 },
  ];
  const rails = runs.flatMap(({ side, from, to }) => {
    const n = Math.ceil((to - from) / 4);
    return Array.from({ length: n }, (_, k) => [from + ((to - from) * k) / n, from + ((to - from) * (k + 1)) / n]).map(([p, q]) => {
      const y = [floor(p, side), floor(q, side)]; return { a: place(p, side, RAIL.hold), b: place(q, side, RAIL.hold), y0: Math.min(...y) - 0.3, y1: Math.max(...y) + RAIL.top };
    });
  });
  const py = floor((PILLAR.s[0] + PILLAR.s[1]) / 2, -1), pillar = { y: py, ring: ring(-1, PILLAR.s[0] - 0.12, PILLAR.s[1] + 0.12, PILLAR.v[0] - 0.12, PILLAR.v[1] + 0.12), y1: py + 2.25 };
  return { at, floor, obelisks, runs, rails, pillar };
}

/** Everything of it: g = the geometry groups of build.js. C: its colours. */
export function drawBessieresTop(g, top, C) {
  for (const run of top.runs) drawRailing(g, top, run, C);
  for (const o of top.obelisks) drawObelisk(g, top, o);
  const { s: [s0, s1], v: [v0, v1] } = PILLAR, m = (s0 + s1) / 2, w = (v0 + v1) / 2, a = (s1 - s0) / 2, b = (v1 - v0) / 2;
  const q = (ds, dv, h) => { const [x, , z] = top.at(m + ds, -1, w + dv, 0); return [x, top.pillar.y + h, z]; };
  frustum(g.concrete, q, [-0.6, a + 0.12, b + 0.12, 0.38, a + 0.12, b + 0.12], GREY); frustum(g.concrete, q, [0.38, a, b, 1.88, a - 0.03, b - 0.03], GREY);
  frustum(g.concrete, q, [1.88, a - 0.15, b - 0.15, 2.15, a - 0.15, b - 0.15], GREY); frustum(g.concrete, q, [2.15, a - 0.15, b - 0.15, 2.27, 0, 0], GREY);
}

/** Four sides of a block or a tapering piece and its top; q(ds, dv, h) → point. [h0, half along, half across, h1, half along, half across] */
function frustum(geo, q, [h0, a0, b0, h1, a1, b1], color, lid = true) {
  const R = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  R.forEach(([i, j], k) => { const [m, n] = R[(k + 1) % 4]; geo.quad(q(i * a0, j * b0, h0), q(m * a0, n * b0, h0), q(m * a1, n * b1, h1), q(i * a1, j * b1, h1), color); });
  if (lid && a1 > 0) geo.quad(...R.map(([i, j]) => q(i * a1, j * b1, h1)), color);
}

function drawRailing(g, top, { side, posts: S, from, to, open, knee }, C) {
  const R = RAIL, steel = C.slat, pale = C.slatPost;
  // (into the gate pillar it runs on in the line of its last posts: the drive falls away before the pillar)
  const [p1, p2] = S.slice(-2), y1 = top.floor(p1, side), y2 = top.floor(p2, side), fall = (y2 - y1) / (p2 - p1);
  const q = (s, v, h) => { const p = top.at(s, side, v, h); if (open && s > p2) p[1] += y2 + fall * (s - p2) - top.floor(s, side); return p; };
  const front = (s) => Math.min(R.front, R.walk[side < 0 ? 0 : 1] - side * middle(s));
  // in pieces of two fields, straight over the rise of the deck to within 5 mm: sill, rail, tubes; beyond an obelisk they turn down to the pavement behind its block
  const ends = [from, ...S.filter((s, i) => s === knee || (open && s === p2) || (i % 2 === 0 && i > 0 && i < S.length - 1)), to];
  for (let i = 0; i + 1 < ends.length; i++) {
    const [a, b] = [ends[i], ends[i + 1]], [v0, v1, h0, h1] = R.bar, p = Math.max(a, S[0]), r = Math.min(b, open ?? S.at(-1));
    const low = b === open ? -0.3 : -0.02;
    g.concrete.quad(q(a, front(a), low), q(b, front(b), low), q(b, front(b), R.sill), q(a, front(a), R.sill), SILL);
    g.concrete.quad(q(a, front(a), R.sill), q(b, front(b), R.sill), q(b, R.back, R.sill), q(a, R.back, R.sill), SILL);
    // (over the valley its outer side is the dark band along the edge of the deck; what lies under it: bessieres-arch.js)
    const deck = !open && !knee; (deck ? g.steel : g.concrete).quad(q(a, R.back, deck ? -R.band : -0.16), q(b, R.back, deck ? -R.band : -0.16), q(b, R.back, R.sill), q(a, R.back, R.sill), deck ? BAND : SILL);
    g.steel.quad(q(p, v0, h0), q(r, v0, h0), q(r, v0, h1), q(p, v0, h1), steel);
    g.steel.quad(q(p, v0, h1), q(r, v0, h1), q(r, v1, h1), q(p, v1, h1), steel);
    for (const [v, h] of R.tubes) {
      const c = [[-R.r, 0], [0, R.r], [R.r, 0], [0, -R.r]];
      c.forEach(([dv, dh], k) => { const [ev, eh] = c[(k + 1) % 4]; g.steel.quad(q(a, v + dv, h + dh), q(b, v + dv, h + dh), q(b, v + ev, h + eh), q(a, v + ev, h + eh), pale); });
    }
  }
  const arms = (s, half) => {
    for (const d of [-half, half]) for (let k = 0; k < 2; k++) {
      // (one surface for a plate of 5 x 1.2 cm, laid across it from corner to corner: as wide as the plate from in front and from the side)
      const [[v0, h0, w0], [v1, h1, w1]] = [R.arm[k], R.arm[k + 1]], l = Math.hypot(v1 - v0, h1 - h0), nv = (h1 - h0) / l / 2, nh = (v0 - v1) / l / 2;
      g.steel.quad(q(s + d - 0.006, v0 - nv * w0, h0 - nh * w0), q(s + d + 0.006, v0 + nv * w0, h0 + nh * w0), q(s + d + 0.006, v1 + nv * w1, h1 + nh * w1), q(s + d - 0.006, v1 - nv * w1, h1 - nh * w1), pale);
    }
  };
  const hi = R.bar[2], pattern = (n, ...a) => { const off = g.iron.off; g.iron.off = n; g.iron.quadI(...a); g.iron.off = off; };
  S.forEach((s, i) => {
    const w = R.half, lo = R.sill, F = [R.post(lo), R.post(hi)], B = [R.slats(lo), R.slats(hi)];
    pattern(SLOTS, q(s - w, F[0], lo), q(s + w, F[0], lo), q(s + w, F[1], hi), q(s - w, F[1], hi), pale, [-w, lo], [w, lo], [w, hi], [-w, hi]);
    for (const d of [-w, w]) g.steel.quad(q(s + d, F[0], lo), q(s + d, B[0], lo), q(s + d, B[1], hi), q(s + d, F[1], hi), pale);
    g.steel.quad(q(s - 0.13, 7.65, lo + 0.018), q(s + 0.13, 7.65, lo + 0.018), q(s + 0.13, 7.96, lo + 0.018), q(s - 0.13, 7.96, lo + 0.018), pale);
    arms(s, w - 0.006);
    const e = i + 1 < S.length ? S[i + 1] : open; if (!e) return;
    const v = [R.slats(R.foot), R.slats(hi)];
    pattern(SLATS, q(s, v[0], R.foot), q(e, v[0], R.foot), q(e, v[1], hi), q(s, v[1], hi), steel, [0, R.foot], [e - s, R.foot], [e - s, hi], [0, hi]);
    if (e - s > 2) arms((s + e) / 2, 0.035);
  });
}

function drawObelisk(g, top, o) {
  const T = [o.tx, o.tz], N = [-o.tz * o.side, o.tx * o.side], q = (ds, dv, h) => [o.x + T[0] * ds + N[0] * dv, o.y + h, o.z + T[1] * ds + N[1] * dv], geo = g.concrete;
  PIECES.forEach((p, k) => frustum(geo, q, k ? p : [-0.2, ...p.slice(1)], k === 5 || k === 7 ? EDGE : STONE, PIECES[k + 1]?.[1] < p[4]));      // (a top where the next piece is narrower)
  // (the undersides of what stands out over the piece below it: the block, the band, the moulding)
  for (const [h, a, b] of [[2.88, 0.71, 0.75], [4.44, 0.80, 0.84], [9.74, 0.45, 0.48]]) geo.quad(...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => q(i * a, j * b, h)), STONE);
  for (const i of [-1, 1]) for (const j of [-1, 1]) ball(geo, (x, y, z) => q(i * 0.62 + x, j * 0.62 + z, 2.68 + y), 0.2, STONE, 7, [-1, -0.6, 0, 0.6, 1]);
  // what is cut into its four faces: [half along there, half across there] of the piece at height h, `out` in front of it; l: to the right along the face
  const wide = (h, k) => { const [h0, a0, b0, h1, a1, b1] = PIECES[k], f = (h - h0) / (h1 - h0); return [a0 + (a1 - a0) * f, b0 + (b1 - b0) * f]; };
  for (let f = 0; f < 4; f++) {
    const e = f % 2, g2 = f < 2 ? 1 : -1, face = (k, out) => (l, h) => { const w = wide(h, k); return e ? q(g2 * (w[0] + out), l, h) : q(l, g2 * (w[1] + out), h); };
    const strip = (p, l0, h0, l1, h1, w) => { const L = Math.hypot(l1 - l0, h1 - h0), x = -(h1 - h0) / L * w / 2, y = (l1 - l0) / L * w / 2; geo.quad(p(l0 - x, h0 - y), p(l1 - x, h1 - y), p(l1 + x, h1 + y), p(l0 + x, h0 + y), GROOVE); };
    const shaft = face(6, 0.004), band = face(5, 0.004);
    // the panel of the shaft: narrower as it goes up, an arch at its head
    for (const i of [-1, 1]) { strip(shaft, i * 0.40, 5.1, i * 0.26, 9.2, 0.035); strip(shaft, i * 0.26, 9.2, 0, 9.5, 0.035); }
    strip(shaft, -0.40, 5.1, 0.40, 5.1, 0.035);
    for (const h of [4.56, 4.69, 4.82]) for (const i of [-1, 1]) strip(band, i * 0.24, h, i * (e ? 0.84 : 0.80), h, 0.03);
    for (const i of [-1, 1]) strip(band, -0.17, 4.685 - i * 0.17, 0.17, 4.685 + i * 0.17, 0.045);
    // the niche with its ball: a hole in the cap, deep enough that the ball stands in it
    const cap = (l, h, d) => (e ? q(g2 * (0.39 - d), l, h) : q(l, g2 * (0.42 - d), h));
    geo.quad(cap(-0.24, 10.10, -0.003), cap(0.24, 10.10, -0.003), cap(0.24, 10.52, -0.003), cap(-0.24, 10.52, -0.003), GROOVE);
    ball(geo, (x, y, z) => cap(x, 10.31 + z, 0.1 - y), 0.18, STONE, 7, [0.5, 0.8, 1]);
  }
  // a tablet of bronze towards the street; the lamps: a white plate either side that throws the light down, held by a bracket
  geo.quad(q(-0.5, -0.885, 0.07), q(0.42, -0.885, 0.07), q(0.42, -0.885, 1.53), q(-0.5, -0.885, 1.53), BRONZE);
  for (const i of [-1, 1]) {
    const p = (ds, dv, h) => q(i * ds, dv, h);
    geo.quad(p(0.95, -0.64, 4.24), p(1.7, -0.64, 4.24), p(1.7, 0.64, 4.24), p(0.95, 0.64, 4.24), PLATE);
    frustum(geo, (ds, dv, h) => p(1.3 + ds, dv, h), [3.95, 0.12, 0.24, 4.02, 0.18, 0.3], BRONZE);
    for (const [a, h, b, k, w] of [[0.68, 3.72, 1.3, 3.96, 0.03], [0.68, 4.1, 0.96, 4.23, 0.03]]) geo.quad(p(a, -w, h), p(a, w, h), p(b, w, k), p(b, -w, k), BRONZE);
  }
  for (const b of o.blocks) { const m = (b.s[0] + b.s[1]) / 2 - o.s, w = (b.v[0] + b.v[1]) / 2 - OBELISK.v; frustum(geo, (ds, dv, h) => q(m + ds, w + dv, h + b.y - o.y), [-0.2, (b.s[1] - b.s[0]) / 2, (b.v[1] - b.v[0]) / 2, OBELISK.block[4], (b.s[1] - b.s[0]) / 2, (b.v[1] - b.v[0]) / 2], STONE); }
}

/** A ball, or the part of one over the lowest of `levels` (sine of their height), n sides. at(x, y, z) → point; y points up, or out of the wall it sits in. */
function ball(geo, at, r, color, n, levels) {
  const c = at(0, 0, 0), V = new Map(), v = (l, k) => {
    const y = levels[l], w = Math.sqrt(Math.max(0, 1 - y * y)), key = w < 1e-6 ? `${l}` : `${l}/${k % n}`;
    if (!V.has(key)) { const a = (2 * Math.PI * k) / n, p = at(r * w * Math.cos(a), r * y, r * w * Math.sin(a)), d = p.map((q, i) => (q - c[i]) / r); V.set(key, { p, d, i: geo.v(...p, ...d, 0, 0, 0, color) }); }
    return V.get(key);
  };
  const t = (a, b, c) => {       // (seen from outside the normals point at one: the turn of the corners has to say the same)
    if (a === b || b === c || a === c) return;
    const u = b.p.map((q, i) => q - a.p[i]), w = c.p.map((q, i) => q - a.p[i]), out = (u[1] * w[2] - u[2] * w[1]) * a.d[0] + (u[2] * w[0] - u[0] * w[2]) * a.d[1] + (u[0] * w[1] - u[1] * w[0]) * a.d[2];
    geo.t(a.i, ...(out > 0 ? [b.i, c.i] : [c.i, b.i]));
  };
  for (let l = 0; l + 1 < levels.length; l++) for (let k = 0; k < n; k++) { const q = [v(l, k), v(l, k + 1), v(l + 1, k + 1), v(l + 1, k)]; t(q[0], q[1], q[2]); t(q[0], q[2], q[3]); }
}
