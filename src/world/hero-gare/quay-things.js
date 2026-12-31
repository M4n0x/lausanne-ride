// What stands on platforms 3 to 8 (w30): glass waiting rooms, double benches under a board, frames with timetables and maps, bins, sorting boxes, orange ticket stamps, smoking signs, the steel cabins at the west
// end; white lines at the heads of the stairs; between the tracks boards, low signals and the lid of a cable duct. Places and sizes: quay-plan.js. Far: only what is big.
import { rgb } from './geom.js';
import { faceEast, faceNorth, faceSouth, faceWest, fbox, picture, polyDir, signUV } from './facade.js';
import { litAt } from './hall-pictures.js';
import { pipe, tape } from './canopy.js';
import { BLUE } from './quay-pictures.js';
import { DUCT, guides, STAIR_SIGN, things, trackside } from './quay-plan.js';

const C = {
  lid: rgb('#8f9492'), under: rgb('#b0b1ab'), sill: rgb('#a4a8a6'), plinth: rgb('#87837a'), steel: rgb('#7c8181'), door: rgb('#727777'), joint: rgb('#23282a'), dusk: rgb('#3a4548'), slat: rgb('#c4b489'),
  block: rgb('#8f8c85'), post: rgb('#474b4e'), frame: rgb('#5b6063'), seat: rgb('#191b1d'), chrome: rgb('#aeb3b5'), blue: rgb(BLUE), orange: rgb('#cf5f20'), slot: rgb('#1a1b1c'), foot: rgb('#7c8284'),
  bin: rgb('#7f8485'), concrete: rgb('#98948b'), pillar: rgb('#8e9393'), leaf: rgb('#6c7070'), dark: rgb('#26292a'), signal: rgb('#141516'), duct: rgb('#b1a998'),
};
const PLAIN = 2, CLEAR = 4, ALONG = [1, 0, 0], ACROSS = [0, 0, 1], UP = [0, 1, 0], DOWN = [0, -1, 0], TUBE = [1, 1.02, 1.04];

export function buildThings(B, D, near) {
  B.use('metal'); B.jt = PLAIN;
  for (const t of things(D)) { const make = MAKE[t.kind]; if (near) make(B, t); else FAR[t.kind]?.(B, t); }
  if (!near) return;
  for (const g of guides(D)) { B.use('sign'); B.jt = 0; polyDir(B, [[g.u - 0.185, g.y, g.v0], [g.u - 0.185, g.y, g.v1], [g.u + 0.185, g.y, g.v1], [g.u + 0.185, g.y, g.v0]], [1, 1, 1], UP, signUV('ribs')); B.use('metal'); B.jt = PLAIN; }
  for (const t of trackside()) (t.kind === 'signal' ? signal : forbidden)(B, t);
  const y = 447.05; tape(B, DUCT.map(([u, v]) => [u, y, v]), 0.27, ACROSS, C.duct, UP); for (const k of [-1, 1]) tape(B, DUCT.map(([u, v]) => [u, y - 0.05, v + k * 0.135]), 0.1, UP, C.duct, [0, 0, k]);
  { const s = STAIR_SIGN, F = faceEast(s.u); picture(B, F, s.v - s.w / 2, s.v + s.w / 2, s.y0, s.y1, 0, 'stair'); B.use('metal'); B.jt = PLAIN; }
}

/** A pane of clear glass between two corners at the foot, y0 to y1; dir: where it looks. */
export function pane(B, a, b, y0, y1, dir) { const was = B.use('glazing'), jt = B.jt; B.jt = CLEAR; polyDir(B, [[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]], [0.16, 0.18, 0.19], dir); B.jt = jt; B.use(was); }

/** A waiting room (photo of November 2015): a flat lid with a light edge; along both sides a plinth of concrete with a sill and frameless panes over it; at the west end glass to the floor with a bar, at the east end glass
 *  in the south and a closed panel of steel with a door in the north; benches of pale slats along the plinths, two rows of lamps. Its columns stand up through the lid. */
function room(B, t) {
  const { y, h, l, w } = t, [u0, u1, v0, v1] = [t.u - l / 2, t.u + l / 2, t.v - w / 2, t.v + w / 2], T = y + h, H = T - 0.2, S = y + 0.87, g = v0 + 0.42 * w, n = Math.round(l / 1.2), o = 0.06;
  B.box(u0 - o, u1 + o, H, T, v0 - o, v1 + o, C.lid, 'xXzZY'); B.box(u0 - o, u1 + o, H, T, v0 - o, v1 + o, C.under, 'y');
  for (const k of [-1, 1]) {
    const out = k < 0 ? v0 : v1, [a, b] = k < 0 ? [v0, v0 + 0.12] : [v1 - 0.12, v1], F = k < 0 ? faceNorth(v0) : faceSouth(v1), end = k < 0 ? u1 - 0.05 : u1 - 0.06;
    B.box(u0 + 0.05, end, y, S, a, b, C.plinth, 'xXzZ'); fbox(B, F, u0 + 0.05, end, S, S + 0.035, -0.12, 0.04, C.sill, 'fud'); B.box(u0 + 0.05, end, S, S + 0.035, k < 0 ? b : a, k < 0 ? b : a, C.sill, k < 0 ? 'Z' : 'z');
    pane(B, [u0 + 0.05, out - k * 0.05], [end, out - k * 0.05], S + 0.035, H, [0, 0, k]);
    for (let i = 1; i < n; i++) { const u = u0 + (l * i) / n; tape(B, [[u, S + 0.035, out - k * 0.045], [u, H, out - k * 0.045]], 0.014, ALONG, C.joint, [0, 0, k]); }
    // the bench: a seat and a back of slats
    const p = k < 0 ? b : a, seat = y + 0.44, [e, f] = [u0 + 0.5, u1 - 0.6]; polyDir(B, [[e, seat, p], [f, seat, p], [f, seat, p - k * 0.42], [e, seat, p - k * 0.42]], C.slat, UP); polyDir(B, [[e, seat, p - k * 0.42], [f, seat, p - k * 0.42], [f, seat - 0.09, p - k * 0.4], [e, seat - 0.09, p - k * 0.4]], C.slat, [0, 0, -k]);
    polyDir(B, [[e, seat + 0.2, p - k * 0.04], [f, seat + 0.2, p - k * 0.04], [f, S + 0.1, p - k * 0.012], [e, S + 0.1, p - k * 0.012]], C.slat, [0, 0, -k]); polyDir(B, [[e, S + 0.036, p - k * 0.01], [f, S + 0.036, p - k * 0.01], [f, S + 0.1, p - k * 0.01], [e, S + 0.1, p - k * 0.01]], C.slat, [0, 0, k]);
    // the lamps
    const m = Math.round(l / 1.5), c = t.v + k * w * 0.2; for (let i = 0; i < m; i++) { const u = u0 + (l * (i + 0.5)) / m; tubes(B, u - 0.6, u + 0.6, H - 0.05, H - 0.001, c); }
  }
  // the west end: two joints, a bar on both sides; the east end
  pane(B, [u0 + 0.02, v0 + 0.05], [u0 + 0.02, v1 - 0.05], y + 0.02, H, [-1, 0, 0]); for (const q of [0.36, 0.72]) tape(B, [[u0 + 0.015, y + 0.02, v0 + q * w], [u0 + 0.015, H, v0 + q * w]], 0.014, ACROSS, C.joint, [-1, 0, 0]);
  for (const k of [-1, 1]) B.box(u0 + 0.02 + k * 0.07 - 0.014, u0 + 0.02 + k * 0.07 + 0.014, S + 0.02, S + 0.05, v0 + 0.06, v1 - 0.06, C.chrome, 'xXyYzZ');
  pane(B, [u1 - 0.02, g + 0.06], [u1 - 0.02, v1 - 0.05], y + 0.02, H, [1, 0, 0]); B.box(u1 + 0.02, u1 + 0.05, S - 0.01, S + 0.025, g + 0.06, v1 - 0.03, C.sill, 'xXyYZ');
  B.box(u1 - 0.05, u1, y, H, v0, g, C.steel, 'xXzZ'); B.box(u1 - 0.06, u1 + 0.02, y, H, g, g + 0.06, C.sill, 'xXzZ'); fbox(B, faceEast(u1), v0 + 0.1, g - 0.1, y + 0.03, H - 0.1, 0.002, 0.014, C.door, 'flrd'); { const m = (v0 + g) / 2; fbox(B, faceEast(u1), m - 0.09, m + 0.09, y + 1.5, y + 1.68, 0.014, 0.02, C.blue, 'flrdu'); }
  for (const [u, v] of [[u0, v0], [u0, v1 - 0.05], [u1 - 0.05, v1 - 0.05]]) B.box(u, u + 0.05, y, H, v, v + 0.05, C.steel, 'xXzZ');
}
/** A tube of light along the platform, y0 to y1, 6 cm wide. */
function tubes(B, a, b, y0, y1, v) {
  const uv = Array(4).fill(litAt('white', 0.5, 0.5)), w = 0.03; B.use('lit'); B.jt = 0; polyDir(B, [[a, y0, v - w], [b, y0, v - w], [b, y0, v + w], [a, y0, v + w]], TUBE, DOWN, uv);
  for (const k of [-1, 1]) polyDir(B, [[a, y0, v + k * w], [b, y0, v + k * w], [b, y1, v + k * w], [a, y1, v + k * w]], TUBE, [0, 0, k], uv); B.use('metal'); B.jt = PLAIN;
}

/** Benches of black wire back to back under a board (photo of June 2019): two blocks of concrete, a post on each, between the posts the name of the town and under it a poster on both sides. */
function bench(B, t) {
  const { u, v, y, l, w, board = 'poster' } = t, a = 1.38, top = y + t.h, block = y + 0.45, seat = y + 0.43, N = faceNorth(v), S = faceSouth(v);
  for (const k of [-1, 1]) { const [p, q] = [u + k * (a - 0.06), u + k * (l / 2)]; B.box(Math.min(p, q), Math.max(p, q), y, block, v - w / 2, v + w / 2, C.block, 'xXzZY'); B.box(u + k * a - 0.06, u + k * a + 0.06, block, top, v - 0.06, v + 0.06, C.post, 'xXzZY'); }
  const e = a - 0.06; B.box(u - e, u + e, top - 0.29, top - 0.02, v - 0.034, v + 0.034, C.blue, 'yY'); B.box(u - e, u + e, y + 0.63, y + 1.93, v - 0.045, v + 0.045, C.frame, 'yYzZ');
  for (const F of [N, S]) { picture(B, F, u - e, u + e, top - 0.29, top - 0.02, 0.034, 'strip'); if (board === 'netmap') picture(B, F, u - 0.98, u + 0.98, y + 0.66, y + 1.9, 0.048, 'netmap'); else picture(B, F, u - e + 0.03, u + e - 0.03, y + 0.66, y + 1.9, 0.048, 'poster'); }
  for (const k of [-1, 1]) {
    const P = [[0.07, 0], [0.5, 0], [0.585, -0.045], [0.61, -0.16]].map(([d, h]) => [seat + h, v + k * d]);
    for (const [i, dir] of [[0, UP], [1, [0, 1, k]]]) { const q = [[u - e, ...P[i]], [u + e, ...P[i]], [u + e, ...P[i + 1]], [u - e, ...P[i + 1]]]; B.use('sign'); B.jt = 0; polyDir(B, q, [1, 1, 1], dir, i ? edgeUV() : signUV('seat')); }
    B.use('metal'); B.jt = PLAIN; polyDir(B, [[u - e, ...P[2]], [u + e, ...P[2]], [u + e, ...P[3]], [u - e, ...P[3]]], C.seat, [0, 0, k]);
  }
  B.box(u - e, u + e, seat - 0.13, seat - 0.05, v - 0.05, v + 0.05, C.seat, 'zZ'); for (const c of [-0.55, 0.55]) B.box(u + c - 0.03, u + c + 0.03, y, seat - 0.05, v - 0.25, v + 0.25, C.seat, 'xXzZ');
}
/** The rounded front of the seats takes the front rows of the picture of their wire. */
function edgeUV() { const [a, b, c, d] = signUV('seat'), k = 0.18, m = (p, q) => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]; return [m(a, d), m(b, c), b, a]; }

/** Two frames of chromed tube in a row along the platform, a blue head with an i, under it a timetable or a map. */
function frame(B, t) {
  const { v, y, h } = t; for (const k of [-1, 1]) {
    const c = t.u + k * 0.575, [a, b] = [c - 0.5, c + 0.5], g = 0.024, i = c - 0.335; pipe(B, [[a, y, v], [a, y + h - 0.02, v], [b, y + h - 0.02, v], [b, y, v]], g, C.chrome, 5);
    B.box(a + g, b - g, y + 0.3, y + 0.34, v - 0.014, v + 0.014, C.chrome, 'yYzZ'); B.box(a + g, b - g, y + 0.72, y + 2.01, v - 0.03, v + 0.03, C.blue, 'xXyY'); B.box(a + g, b - g, y + 2.14, y + 2.46, v - 0.03, v + 0.03, C.blue, 'xXyYzZ');
    for (const F of [faceNorth(v), faceSouth(v)]) { picture(B, F, a + g, b - g, y + 0.72, y + 2.01, 0.03, k < 0 ? 'times' : 'plan'); picture(B, F, i - 0.13, i + 0.13, y + 2.17, y + 2.43, 0.033, 'info'); } B.use('metal'); B.jt = PLAIN;
  }
}

/** A round bin of steel: the dark opening goes all round under its lid. */
function bin(B, { u, v, y, h }) {
  B.cyl(u, v, 0.21, y + 0.02, y + h - 0.24, C.bin, { seg: 10 }); B.cyl(u, v, 0.18, y + h - 0.24, y + h - 0.09, C.slot, { seg: 8 }); B.cyl(u, v, 0.21, y + h - 0.09, y + h, C.bin, { seg: 10, top: true });
}
/** A steel box for four kinds of waste, its printed fronts to both tracks. */
function sorting(B, { u, v, y, l, w, h }) {
  const [a, b, c, d] = [u - l / 2, u + l / 2, v - w / 2, v + w / 2]; B.box(a + 0.05, b - 0.05, y, y + 0.1, c + 0.06, d - 0.06, C.dark, 'xXzZ'); B.box(a, b, y + 0.1, y + h, c, d, C.bin, 'xXY');
  for (const F of [faceNorth(c), faceSouth(d)]) picture(B, F, a, b, y + 0.1, y + h, 0, 'sorting'); B.use('metal'); B.jt = PLAIN;
}
/** An orange box that stamps tickets, on a grey foot: its slot and its small light look up and down the platform. */
function validator(B, { u, v, y, h }) {
  B.box(u - 0.07, u + 0.07, y, y + h - 0.43, v - 0.15, v + 0.15, C.foot, 'xXzZ'); B.box(u - 0.11, u + 0.11, y + h - 0.43, y + h, v - 0.21, v + 0.21, C.orange);
  for (const [F, k] of [[faceWest(u), 1], [faceEast(u), -1]]) { fbox(B, F, v + k * 0.02 - 0.09, v + k * 0.02 + 0.09, y + h - 0.2, y + h - 0.12, 0.11, 0.125, C.slot, 'flrdu'); const w = v - k * 0.13; B.use('lit'); B.jt = 0; polyDir(B, [F.P(w - 0.02, y + h - 0.13, 0.112), F.P(w + 0.02, y + h - 0.13, 0.112), F.P(w + 0.02, y + h - 0.09, 0.112), F.P(w - 0.02, y + h - 0.09, 0.112)], [1.3, 0.5, 0.25], F.N, Array(4).fill(litAt('white', 0.5, 0.5))); B.use('metal'); B.jt = PLAIN; }
}
/** The sign of a smoking zone in a bow of tube on a slab, behind it a column for the ash with a slanting lid. */
function smoking(B, { u, v, y, l, w, h }) {
  const s = y + 0.12, c = u + 0.2, r = 0.022, a = 0.23, o = 0.09; B.box(u - l / 2, u + l / 2, y, s, v - w / 2, v + w / 2, C.concrete, 'xXzZY');
  pipe(B, [[c, s, v - a], [c, y + h - o, v - a], [c, y + h, v - a + o], [c, y + h, v + a - o], [c, y + h - o, v + a], [c, s, v + a]], r, C.chrome, 5);
  B.box(c - 0.012, c + 0.012, y + h - 0.79, y + h - 0.14, v - a + 0.03, v + a - 0.03, C.blue, 'yYzZ'); for (const F of [faceWest(c), faceEast(c)]) picture(B, F, v - a + 0.03, v + a - 0.03, y + h - 0.79, y + h - 0.14, 0.012, 'smoke'); B.use('metal'); B.jt = PLAIN;
  const [p, q, t0, t1] = [u - 0.26, u + 0.06, s + 0.86, s + 0.95], z = 0.2; B.box(p, q, s, t0, v - z, v + z, C.bin, 'xX'); for (const k of [-1, 1]) polyDir(B, [[p, s, v + k * z], [q, s, v + k * z], [q, t0, v + k * z], [p, t1, v + k * z]], C.bin, [0, 0, k]);
  polyDir(B, [[p, t0, v - z], [p, t0, v + z], [p, t1, v + z], [p, t1, v - z]], C.bin, [-1, 0, 0]); polyDir(B, [[p, t1, v - z], [p, t1, v + z], [q, t0, v + z], [q, t0, v - z]], C.sill, [0.3, 1, 0]); polyDir(B, [[p + 0.06, t1 - 0.013, v - 0.13], [p + 0.06, t1 - 0.013, v + 0.13], [q - 0.06, t0 + 0.021, v + 0.13], [q - 0.06, t0 + 0.021, v - 0.13]], C.slot, [0.3, 1, 0]);
}

/** A cabin of brushed steel with round corners under a lid of concrete (photos of 2022): at its east end a double door with a row of slots, a vent over it; a bar all round at the height of the hips. */
function cabin(B, { y, h, ring: P }, near = true) {
  const H = y + h - 0.24, T = y + h, o = 0.12, sides = P.map((a, i) => { const b = P[(i + 1) % 4], L = Math.hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; return { a, t, L, n: [t[1], -t[0]] }; });
  const at = (s, t, d, q) => [s.a[0] + s.t[0] * t + s.n[0] * d, q, s.a[1] + s.t[1] * t + s.n[1] * d], out = (s) => [s.n[0], 0, s.n[1]];                       // (t metres along a side, d metres out of it)
  const face = (s, t0, t1, y0, y1, d, col) => polyDir(B, [at(s, t0, d, y0), at(s, t1, d, y0), at(s, t1, d, y1), at(s, t0, d, y1)], col, out(s));
  const lid = (q) => sides.map((s, i) => { const r = sides[(i + 3) % 4]; return [s.a[0] + (s.n[0] + r.n[0]) * o, q, s.a[1] + (s.n[1] + r.n[1]) * o]; }), [lo, hi] = [lid(H), lid(T)];
  polyDir(B, hi, C.concrete, UP); sides.forEach((s, i) => { const j = (i + 1) % 4; face(s, 0, s.L, y, H, 0, C.steel); polyDir(B, [lo[i], lo[j], hi[j], hi[i]], C.concrete, out(s)); }); if (!near) return;
  polyDir(B, lo, C.concrete, DOWN);
  sides.forEach((s, i) => { face(s, -0.03, 0.34, y, H, 0.03, C.pillar); face(s, s.L - 0.34, s.L + 0.03, y, H, 0.03, C.pillar); if (i) face(s, 0.34, s.L - 0.34, y + 0.9, y + 1.02, 0.02, C.pillar); });
  const s = sides[0], m = s.L / 2; face(s, 0.34, s.L - 0.34, y, H, 0.004, C.dark); for (const [t0, t1] of [[0.42, m - 0.008], [m + 0.008, s.L - 0.42]]) face(s, t0, t1, y + 0.03, y + 2.1, 0.012, C.leaf); face(s, m - 0.16, m + 0.16, y + 2.24, y + 2.5, 0.012, C.slot);
  for (const k of [-1, 1]) for (let i = 0; i < 5; i++) { const c = m + k * (0.13 + i * 0.125); face(s, c - 0.035, c + 0.035, y + 0.82, y + 1.12, 0.018, C.slot); }
}

/** A board between two tracks: nobody crosses them here. */
function forbidden(B, { u, v, y, l, w, y0, y1 }) {
  const [a, b] = [u - l / 2, u + l / 2]; B.box(a, b, y0, y1, v - w / 2, v + w / 2, C.frame, 'xXyY'); for (const F of [faceNorth(v), faceSouth(v)]) picture(B, F, a, b, y0, y1, w / 2, 'tracks');
  B.use('metal'); B.jt = PLAIN; for (const k of [-0.6, 0.6]) B.box(u + k - 0.03, u + k + 0.03, y - 0.05, y0, v - 0.03, v + 0.03, C.post, 'xXzZ');
}
/** A low signal beside a track: a black case with a hood that points at the driver, two lamps side by side. */
function signal(B, { u, v, y, l, w, lit: on }) {
  const [a, b, c, d] = [u - l / 2, u + l / 2, v - w / 2, v + w / 2], f = y + 0.12, h = y + 0.5; B.box(u - 0.04, u + 0.04, y - 0.05, f, v - 0.12, v + 0.12, C.dark, 'xXzZ'); B.box(a, b, f, f + 0.2, c, d, C.signal, 'xXzZ');
  for (const [k, e] of [[-1, c], [1, d]]) polyDir(B, [[a, f + 0.2, e], [b + 0.09, f + 0.2, e], [a, h, v + k * 0.05]], C.signal, [0, 0.3, k]); polyDir(B, [[b + 0.09, f + 0.2, c], [b + 0.09, f + 0.2, d], [a, h, v + 0.05], [a, h, v - 0.05]], C.signal, [1, 1, 0]); polyDir(B, [[a, f + 0.2, c], [a, f + 0.2, d], [a, h, v + 0.05], [a, h, v - 0.05]], C.signal, [-1, 0, 0]);
  if (on) { B.use('lit'); B.jt = 0; for (const k of [-0.1, 0.1]) polyDir(B, Array.from({ length: 6 }, (_, i) => [b + 0.004, f + 0.1 + 0.045 * Math.sin((i * Math.PI) / 3), v + k + 0.045 * Math.cos((i * Math.PI) / 3)]), [2, 1.5, 1.05], [1, 0, 0], Array(6).fill(litAt('white', 0.5, 0.5))); B.use('metal'); B.jt = PLAIN; }
}

export const MAKE = { room, bench, frame, bin, sorting, validator, smoking, cabin };
export const FAR = {
  room: (B, { u, v, y, l, w, h }) => { const [a, b, c, d] = [u - l / 2, u + l / 2, v - w / 2, v + w / 2]; B.box(a, b, y + h - 0.2, y + h, c, d, C.lid, 'xXzZY'); B.box(a, b, y + 0.87, y + h - 0.2, c, d, C.dusk, 'xXzZ'); B.box(a, b, y, y + 0.87, c, d, C.plinth, 'xXzZ'); },
  bench: (B, { u, v, y, h }) => { B.box(u - 1.4, u + 1.4, y + 0.63, y + h, v - 0.04, v + 0.04, C.blue, 'zZ'); B.box(u - 1.8, u + 1.8, y, y + 0.44, v - 0.6, v + 0.6, C.seat, 'xXzZY'); },
  sorting: (B, { u, v, y, l, w, h }) => B.box(u - l / 2, u + l / 2, y, y + h, v - w / 2, v + w / 2, C.bin, 'xXzZY'),
  cabin: (B, t) => cabin(B, t, false),
};
