// Platform 1 along the building (w30): what stands before its wall and hangs on it: benches, lockers, bins, a lift for wheelchairs, the machines in a recess; timetables, cases, orange cupboards with tools, a cooler over a window.
// Places and sizes: one-plan.js. What also stands on the other platforms is drawn by quay-things.js. Far: only the lockers, the machines and what quay-things.js keeps.
import { rgb } from './geom.js';
import { faceNorth, faceSouth, faceWest, fbox, picture, polyDir, rect, signUV } from './facade.js';
import { lit, litAt } from './hall-pictures.js';
import { pipe } from './canopy.js';
import { BLUE } from './quay-pictures.js';
import { FAR, MAKE } from './quay-things.js';
import * as one from './one-plan.js';
import { LEAN, leanY } from './yard-plan.js';

const C = {
  concrete: rgb('#8f8c85'), wood: rgb('#3d2c20'), dark: rgb('#26292a'), slot: rgb('#17181a'), steel: rgb('#7f8485'), pale: rgb('#868c8d'), case: rgb('#7d8382'), lid: rgb('#8f9492'), column: rgb('#b7b5ac'), blue: rgb(BLUE), locker: rgb('#27327c'), base: rgb('#1d2560'),
  yellow: rgb('#cf9a12'), shade: rgb('#8f6a0d'), red: rgb('#a3221f'), white: rgb('#b9b7b0'), pay: rgb('#a89b97'), booth: rgb('#b3b6b1'), orange: rgb('#cf5f20'), rust: rgb('#8a4318'), handle: rgb('#b9924a'), roof: rgb('#5f6567'), cooler: rgb('#9b9d97'), grille: rgb('#5b5f5d'), mirror: rgb('#93a3a9'), housing: rgb('#2a3272'), band: rgb('#8b9094'), frame: rgb('#1d1f20'),
};
const PLAIN = 2, UP = [0, 1, 0], WARM = [1.3, 0.5, 0.25];
const edges = ({ u, v, l, w }) => [u - l / 2, u + l / 2, v - w / 2, v + w / 2], plain = (B) => { B.use('metal'); B.jt = PLAIN; };

export function buildOne(B, D, near) {
  plain(B); for (const t of one.things(D)) { const make = near ? OWN[t.kind] ?? MAKE[t.kind] : AFAR[t.kind] ?? FAR[t.kind]; make?.(B, t); }
  if (near) for (const w of one.wall(D)) ON[w.kind](B, w);
}

/** Pale steel with holes, in n pieces along [p, q, r, s] (foot left, foot right, head right, head left). */
function holes(B, P, dir, n) {
  const at = (p, q, k) => p.map((x, j) => x + (q[j] - x) * k), uv = signUV('holes'); B.use('sign'); B.jt = 0;
  for (let i = 0; i < n; i++) { const f = i / n, g = (i + 1) / n; polyDir(B, [at(P[0], P[1], f), at(P[0], P[1], g), at(P[3], P[2], g), at(P[3], P[2], f)], [1, 1, 1], dir, uv); } plain(B);
}
/** A bench before the wall. West end (2012): dark slats on two blocks of concrete; else (2022) pale steel with holes, its seat and its back each one bent sheet, on two feet. */
function seat(B, t) {
  const [a, b, c, d] = edges(t), { y } = t, s = y + 0.43;
  if (t.look === 'wood') {
    for (const p of [a + 0.3, b - 0.9]) B.box(p, p + 0.6, y, s - 0.05, c, d, C.concrete, 'xXzZY'); for (let i = 0; i < 4; i++) { const z = c + 0.14 + i * 0.125; B.box(a, b, s - 0.05, s, z, z + 0.105, C.wood, 'xXzZyY'); }
    for (const p of [a + 0.6, b - 0.6]) B.box(p - 0.03, p + 0.03, s - 0.05, s + 0.36, c + 0.02, c + 0.05, C.dark, 'xXzZY'); for (const h of [0.09, 0.24]) B.box(a, b, s + h, s + h + 0.12, c + 0.05, c + 0.085, C.wood, 'xXzZyY'); return;
  }
  const e = c + 0.17, n = 4, sheet = (q, r, k, up, dir) => holes(B, [[a, r[1], r[0]], [b, r[1], r[0]], [b, q[1], q[0]], [a, q[1], q[0]]], dir, n);
  sheet([e, s - 0.02], [d - 0.05, s], 0, 0, UP); for (const [q, r, dir] of [[[d - 0.05, s], [d, s - 0.025], [0, 1, 1]], [[d, s - 0.025], [d, s - 0.085], [0, 0, 1]]]) polyDir(B, [[a, r[1], r[0]], [b, r[1], r[0]], [b, q[1], q[0]], [a, q[1], q[0]]], C.pale, dir);
  polyDir(B, [[a, s - 0.03, e], [b, s - 0.03, e], [b, s - 0.03, d], [a, s - 0.03, d]], C.steel, [0, -1, 0]); sheet([c + 0.05, s + 0.43], [c + 0.15, s + 0.06], 0, 0, [0, 0.2, 1]); polyDir(B, [[a, s + 0.05, c + 0.13], [b, s + 0.05, c + 0.13], [b, s + 0.43, c + 0.03], [a, s + 0.43, c + 0.03]], C.steel, [0, -0.2, -1]); B.box(a, b, s + 0.425, s + 0.44, c + 0.03, c + 0.06, C.pale, 'xXzZY');
  for (const p of [a + 0.4, b - 0.4]) { B.box(p - 0.03, p + 0.03, y, s - 0.03, e + 0.03, d - 0.14, C.steel, 'xXzZ'); B.box(p - 0.03, p + 0.03, s - 0.07, s + 0.3, c + 0.06, c + 0.1, C.steel, 'xXzZ'); }
}
/** Lockers for luggage: one long blue block. */
function lockers(B, t) { const [a, b, c, d] = edges(t), y = t.y; B.box(a, b, y, y + t.h, c, d, C.locker, 'xXY'); picture(B, faceSouth(d), a, b, y, y + t.h, 0, 'lockers'); plain(B); }
/** A low chest of steel, its lid slopes to the front. */
function chest(B, t) {
  const [a, b, c, d] = edges(t), { y } = t, h = y + t.h, f = h - 0.09; B.box(a + 0.02, b - 0.02, y, y + 0.06, c, d - 0.03, C.dark, 'xXZ'); B.box(a, b, y + 0.06, f, c, d, C.steel, 'xXZ');
  for (const [u, k] of [[a, -1], [b, 1]]) polyDir(B, [[u, f, c], [u, f, d], [u, h, c]], C.steel, [k, 0, 0]); polyDir(B, [[a - 0.01, f - 0.004, d + 0.02], [b + 0.01, f - 0.004, d + 0.02], [b + 0.01, h + 0.012, c], [a - 0.01, h + 0.012, c]], C.lid, [0, 1, 0.2]); B.box(a - 0.01, b + 0.01, f - 0.03, f - 0.004, d, d + 0.02, C.lid, 'xXZy');
}
/** A lift on wheels that brings a wheelchair up to the door of a train: a yellow frame, its platform folded up between two masts, a bar to push it. */
function lift(B, t) {
  const [a, b, c, d] = edges(t), { y } = t, h = y + t.h, m = (c + d) / 2, bar = (p, q, r) => pipe(B, [p, q], r, C.yellow, 5);
  for (const z of [c + 0.04, d - 0.04]) B.box(a, b, y + 0.09, y + 0.16, z - 0.03, z + 0.03, C.yellow); for (const u of [a + 0.03, b - 0.03]) B.box(u - 0.03, u + 0.03, y + 0.09, y + 0.16, c + 0.07, d - 0.07, C.yellow, 'xXyY');
  for (const u of [a + 0.13, b - 0.13]) for (const z of [c + 0.04, d - 0.04]) pipe(B, [[u, y + 0.07, z - 0.025], [u, y + 0.07, z + 0.025]], 0.07, C.slot, 8);
  for (const [u, k] of [[a + 0.2, -0.13], [b - 0.17, 0]]) { B.box(u - 0.055, u + 0.055, y + 0.16, h + k, m - 0.06, m + 0.06, C.yellow, 'xXzZY'); B.box(u - 0.025, u + 0.025, y + 0.2, h + k - 0.04, m + 0.06, m + 0.063, C.shade, 'Z'); }
  B.box(a + 0.27, b - 0.24, y + 0.24, y + 1.12, m + 0.02, m + 0.06, C.yellow, 'yYzZ'); for (let i = 0; i < 4; i++) { const u = a + 0.31 + i * 0.105; B.box(u, u + 0.05, y + 0.3, y + 1.06, m + 0.06, m + 0.064, C.shade, 'Z'); }
  bar([a + 0.2, h - 0.2, m + 0.06], [a + 0.2, h - 0.2, d + 0.06], 0.018); bar([b - 0.17, h - 0.2, m + 0.06], [b - 0.17, h - 0.2, d + 0.06], 0.018); bar([a + 0.2, h - 0.2, d + 0.06], [b - 0.17, h - 0.2, d + 0.06], 0.02);
}
/** A round white pipe before the corner of the great hall, from the platform to the roof. */
function column(B, { u, v, y, l }) { const T = leanY(u, v) - 0.02; B.cyl(u, v, l / 2, y, T, C.column, { seg: 14 }); for (const q of [y + 1.9, y + 3.2]) B.cyl(u, v, l / 2 + 0.014, q, q + 0.07, C.column, { seg: 14 }); B.box(u - 0.06, u + 0.06, y + 2.6, y + 2.66, LEAN.wall, v - l / 2 + 0.01, C.dark, 'xXyY'); }
/** The machine with snacks: a red case, dark glass with lit shelves (from the picture of the machine in the eastern pavilion), beside them where one pays, below a blue picture with the flap. */
function machine(B, t) {
  const [a, b, c, d] = edges(t), { y } = t, h = y + t.h; B.box(a, b, y + 0.08, h, c, d - 0.005, C.red, 'xXY'); B.box(a + 0.04, b - 0.04, y, y + 0.08, c, d - 0.05, C.slot, 'xXZ');
  const F = faceSouth(d), at = (p, q, r, s, col, o = 0.004) => rect(B, F, p, q, y + r, y + s, o, col), g = [a + 0.07, b - 0.42, y + 0.62, h - 0.25]; at(a, b, 0.08, t.h, C.red, -0.005); at(a + 0.05, b - 0.05, t.h - 0.2, t.h - 0.04, C.white); at(b - 0.37, b - 0.06, 0.62, t.h - 0.25, C.pay); at(b - 0.31, b - 0.12, 1.12, 1.3, C.slot, 0.008); at(b - 0.29, b - 0.21, 0.86, 1, C.slot, 0.008);
  at(a + 0.07, b - 0.06, 0.16, 0.57, C.blue); for (const [p, q, r, s, col, o = 0.008] of [[0.12, 0.5, 0.42, 0.52, C.white], [1.05, 1.4, 0.24, 0.5, C.white], [1.12, 1.33, 0.29, 0.4, C.orange, 0.012], [0.2, 0.92, 0.2, 0.38, C.slot]]) at(a + p, a + q, r, s, col, o);
  B.use('lit'); B.jt = 0; polyDir(B, [F.P(g[0], g[2], 0.004), F.P(g[1], g[2], 0.004), F.P(g[1], g[3], 0.004), F.P(g[0], g[3], 0.004)], [0.8, 0.8, 0.8], F.N, [[0.04, 0.215], [0.955, 0.215], [0.955, 0.864], [0.04, 0.864]].map((q) => litAt('snacks', ...q))); plain(B); for (const [p, q] of [[a, a + 0.04], [b - 0.04, b]]) B.box(p, q, y + 0.08, h, d - 0.005, d + 0.03, C.red, 'xXyYZ');
}
/** The photo booth beside it: its end with a panel, along the platform the curtain. */
function booth(B, t) {
  const [a, b, c, d] = edges(t), { y } = t, h = y + t.h; B.box(a, b, y + 0.05, h, c, d, C.booth, 'XY'); picture(B, faceWest(a), c, d, y + 0.05, h, 0, 'booth'); picture(B, faceSouth(d), a, b, y + 0.05, h, 0, 'boothside'); plain(B); B.box(a + 0.03, b - 0.03, y, y + 0.05, c, d - 0.03, C.slot, 'xXZ');
}
const OWN = { seat, lockers, chest, lift, column, machine, booth };
const block = (col, faces = 'xXYZ') => (B, t) => { const [a, b, c, d] = edges(t); B.box(a, b, t.y, t.y + t.h, c, d, col, faces); };
const AFAR = { lockers: block(C.locker), machine: block(C.red, 'xXZ'), booth: block(C.booth, 'xXZ') };

// ---- on the wall ---------------------------------------------------------------------------------------------------------------
/** A flat case of steel with one door; to one of them a pipe comes down from the roof. */
function kase(B, w) {
  const F = faceSouth(w.v), { u0: a, u1: b, y0, y1, out: o } = w; fbox(B, F, a, b, y0, y1, 0, o, C.case); fbox(B, F, a + 0.03, b - 0.03, y0 + 0.03, y1 - 0.03, o, o + 0.008, C.steel, 'flrdu'); fbox(B, F, b - 0.08, b - 0.05, (y0 + y1) / 2 - 0.04, (y0 + y1) / 2 + 0.04, o + 0.008, o + 0.018, C.dark, 'flrdu');
  if (w.pipe) pipe(B, [[w.pipe, y1 - 0.01, w.v + 0.05], [w.pipe, 450.84, w.v + 0.05]], 0.022, C.band, 5);
}
/** A cupboard with tools (photo of 2020): a frame of steel under a small roof, an orange door with a knob; its western side is open: a hammer with a wooden handle. */
function tools(B, w) {
  const F = faceSouth(w.v), G = faceWest(w.u0), { u0: a, u1: b, y0, y1, out: o, v } = w, t = y1 - 0.05; fbox(B, F, a - 0.03, b + 0.06, t, y1, 0, o + 0.06, C.roof); fbox(B, F, a, b, y0, t, 0, o, C.case, 'frd'); fbox(B, F, a + 0.03, b - 0.12, y0 + 0.02, t - 0.02, o, o + 0.012, C.orange); fbox(B, F, b - 0.075, b - 0.04, y0, t, o, o + 0.004, C.dark, 'f');
  rect(B, G, v, v + o, y0, t, 0, C.rust); fbox(B, G, v + o / 2 - 0.012, v + o / 2 + 0.012, y0 + 0.04, t - 0.27, 0, 0.02, C.handle, 'flru'); fbox(B, G, v + o / 2 - 0.022, v + o / 2 + 0.022, t - 0.27, t - 0.07, 0, 0.03, C.slot); { const u = b - 0.17, y = (y0 + t) / 2; fbox(B, F, u - 0.016, u + 0.016, y - 0.02, y + 0.02, o + 0.012, o + 0.035, C.lid); }
}
/** What stamps tickets, on the western side of a pier in the mouth of the passage. */
function stamp(B, w) {
  const F = faceWest(w.u1), o = w.u1 - w.u0, [a, b] = [w.v, w.v + w.out], m = (a + b) / 2, { y0, y1 } = w; fbox(B, F, a, b, y0, y1, 0, o, C.orange); fbox(B, F, m - 0.07, m + 0.07, y1 - 0.2, y1 - 0.13, o, o + 0.015, C.slot); fbox(B, F, m - 0.05, m + 0.05, 447.62, y0, 0, 0.06, C.steel, 'flr');
  B.use('lit'); B.jt = 0; polyDir(B, [F.P(m - 0.022, y1 - 0.09, o + 0.002), F.P(m + 0.022, y1 - 0.09, o + 0.002), F.P(m + 0.022, y1 - 0.045, o + 0.002), F.P(m - 0.022, y1 - 0.045, o + 0.002)], WARM, F.N, Array(4).fill(litAt('white', 0.5, 0.5))); plain(B);
}
/** A picture on a board: timetable, map; the sign of the first aid. */
const board = (key, rim, col) => (B, w) => { const F = faceSouth(w.v); fbox(B, F, w.u0, w.u1, w.y0, w.y1, 0, w.out, col); picture(B, F, w.u0 + rim, w.u1 - rim, w.y0 + rim, w.y1 - rim, w.out + 0.004, key); plain(B); };
/** The outer half of a cooler: a grille before its fan. */
function cooler(B, w) {
  const F = faceSouth(w.v), { u0: a, u1: b, y0, y1, out: o } = w, m = a + (b - a) * 0.42, y = (y0 + y1) / 2, r = (y1 - y0) * 0.41, n = 12, at = (k, q, d) => F.P(m + q * Math.cos((2 * Math.PI * k) / n), y + q * Math.sin((2 * Math.PI * k) / n), d); fbox(B, F, a, b, y0, y1, 0, o, C.cooler);
  for (let k = 0; k < n; k++) polyDir(B, [at(k, r, o + 0.004), at(k + 1, r, o + 0.004), at(k + 1, r * 0.25, o + 0.004), at(k, r * 0.25, o + 0.004)], k % 2 ? C.grille : C.dark, F.N); for (let i = 0; i < 5; i++) fbox(B, F, m + r + 0.06, b - 0.05, y0 + 0.1 + i * 0.12, y0 + 0.13 + i * 0.12, o, o + 0.003, C.grille, 'f');
}
/** Slats in a frame, where the air comes in. */
function louvre(B, w) { const F = faceSouth(w.v), n = 6, h = (w.y1 - w.y0) / n; fbox(B, F, w.u0, w.u1, w.y0, w.y1, 0, 0.02, C.dark, 'flrdu'); for (let i = 0; i < n; i++) { const y = w.y0 + i * h; polyDir(B, [F.P(w.u0 + 0.02, y + 0.01, w.out), F.P(w.u1 - 0.02, y + 0.01, w.out), F.P(w.u1 - 0.02, y + h - 0.02, 0.022), F.P(w.u0 + 0.02, y + h - 0.02, 0.022)], C.case, [0, 0.4, 1]); } }
/** A round mirror on an arm, turned to the west and to the platform. */
function mirror(B, w) {
  const m = (w.u0 + w.u1) / 2, y = (w.y0 + w.y1) / 2, r = (w.y1 - w.y0) / 2, n = 14, t = [Math.SQRT1_2, 0, Math.SQRT1_2], N = [-Math.SQRT1_2, 0, Math.SQRT1_2], z = w.v + w.out, at = (k, q, d) => { const a = (2 * Math.PI * k) / n; return [m + q * Math.cos(a) * t[0] + d * N[0], y + q * Math.sin(a), z + q * Math.cos(a) * t[2] + d * N[2]]; }, ring = (q) => Array.from({ length: n }, (_, k) => at(k, ...q));
  polyDir(B, ring([r - 0.02, 0.02]), C.mirror, N); polyDir(B, ring([r, 0]), C.dark, N.map((q) => -q)); for (let k = 0; k < n; k++) polyDir(B, [at(k, r, 0), at(k + 1, r, 0), at(k + 1, r - 0.02, 0.021), at(k, r - 0.02, 0.021)], C.red, N); pipe(B, [[m + 0.02, y, w.v], [m + 0.02, y, z - 0.03]], 0.018, C.steel, 5);
}
/** The housing of an old screen (photo of 2022): blue sheet with bevelled upper edges under a girder, two pale straps round it, a bar under it; its screen looks into the hall. */
function housing(B, w) {
  const { u0: a, u1: b, y0, y1, v: c, out } = w, d = c + out, k = 0.16, P = [[c, y0], [d - 0.05, y0], [d, y0 + 0.1], [d, y1 - k], [d - k, y1], [c, y1]], dirs = [[0, -1, 0], [0, -1, 1], [0, 0, 1], [0, 1, 1], UP]; for (const [u, q] of [[a, -1], [b, 1]]) polyDir(B, P.map(([z, y]) => [u, y, z]), C.housing, [q, 0, 0]);
  dirs.forEach((dir, i) => { const [p, q] = [P[i], P[i + 1]]; polyDir(B, [[a, p[1], p[0]], [b, p[1], p[0]], [b, q[1], q[0]], [a, q[1], q[0]]], C.housing, dir); if (i > 1) for (const u of [a + 0.18, b - 0.24]) { const o = dir.map((x) => (x * 0.006) / Math.hypot(...dir)), at = (x, z) => [x + o[0], z[1] + o[1], z[0] + o[2]]; polyDir(B, [at(u, p), at(u + 0.06, p), at(u + 0.06, q), at(u, q)], C.band, dir); } });
  const F = faceNorth(c); rect(B, F, a, b, y0, y1, 0, C.housing); lit(B, F, a + 0.07, b - 0.07, y0 + 0.09, y1 - 0.09, 0.004, 'flat', [0.6, 0.6, 0.6]); plain(B); B.box(a + 0.05, b - 0.05, y0 - 0.09, y0 - 0.03, d - 0.4, d - 0.34, C.housing); for (const u of [a + 0.21, b - 0.21]) { B.box(u - 0.02, u + 0.02, y0 - 0.03, y0, d - 0.39, d - 0.35, C.band, 'xXzZ'); B.box(u - 0.025, u + 0.025, y1, 450.95, d - 0.42, d - 0.36, C.dark, 'xXzZ'); }
}
const ON = { case: kase, tools, stamp, times: board('times', 0.025, C.blue), plan: board('plan', 0.025, C.blue), netmap: board('netmap', 0.12, C.frame), aid: board('firstaid', 0, C.lid), cooler, louvre, mirror, housing };
