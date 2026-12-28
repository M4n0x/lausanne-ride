// The arcade house, Place de la Riponne 4, corner Rue de la Madeleine (w20): grey plaster, small windows in pale stone frames, a tiled roof with red dormers, round arches along the
// ground floor and a covered walk behind them. A part of block 716 of the survey. Owner: hero-palud. The south side with its terraces and the wing down the Rue de la Madeleine stay as surveyed.
// MEASURED. Laser 2025: lines of the walls (0.25 to 0.9 m behind the surveyed ones, which are the middle of the eaves), slopes, eaves, dormers, chimneys, glass pyramid, floor under the arches, the low
// walls in three of them. Two street photos of 30 January 2026 through fitted cameras (looked at only): arches, windows, frames, rainwater pipes, signs of the north and the east front.
// The windows stand 1.86 m apart on all three walls, the arches 3.75 to 3.8 m. One arch (u 9.18) is hidden behind the lift of the metro on every photo: set by that pitch.
// ASSUMED: the west gable but for its dormers and the way out (mapped, laser), depth of the walk (middle of the mapped path), what stands behind the glass, bays of the shop fronts.
// Frame: u along the front from the corner of the Rue de la Madeleine westwards, c out to the square; the second piece of the front (bend) has its own u from the bend.
import { box, bandAlong, hash, makeFrame, planeFan, rgb, scale } from './geom.js';
import { edge, runLength, strips, spin, rectRing } from './fronts.js';
import { wall } from './kit.js';
import { centred, letters } from './etraz.js';
import { inRing } from '../buildings/hide.js';

const PITCH = 1.86;
export const AC = {
  // corners of the walls: end on the Rue de la Madeleine, corner on the square, bend, west corner, end over the lower terrace (both ends on the surveyed corners)
  wall: [[-70.95, -938.1], [-73.68, -954.64], [-99.3, -948.14], [-107.84, -952.64], [-115.8, -939.4]],
  eave: [[-70.25, -938.2], [-72.96, -955.92], [-99.02, -949.3], [-108.68, -954.4], [-116.38, -939.71]], eaveY: 512.72,
  ridge: { east: [-78.6, -937.9, 518.5], ne: [-79.8, -945.6, 518.5], mid: [-90, -942.9, 518.5], bend: [-100.3, -940.3, 518.5], west: [-104.9, -942.8, 518.5] },
  foot: 490.4, spring: 503.6, soffit: 513.15, crown: 503.46, ceiling: 503.56, thick: 0.5, back: -3.15, sill: 500.8,
  // arches: [u, width, low wall]
  arches: { main: [[1.68, 2.36], [5.43, 2.36], [9.18, 2.36], [12.9, 2.36], [16.6, 2.36], [20.42, 2.36], [24.22, 2.36, true]], bend: [[1.68, 2.3, true], [5.4, 2.3, true]], east: [[2.2, 2.1]], west: [[1.65, 2.3]] },
  pipes: [3.65, 10.98, 18.5, 26.2],
  // windows: [glass from, to]; which stand in which row
  rows: { low: [504.77, 506.16], mid: [507.3, 509.1], top: [510.66, 512.05] }, win: 0.92,
  windows: { main: { low: [1.77, 5.46, 7.32, 9.17, 12.88, 14.75, 16.62, 20.47, 22.38, 24.3], top: [7.32, 9.17, 12.88, 14.75, 16.62, 20.47, 22.38, 24.3] }, bend: { low: [1.7, 1.7 + PITCH, 1.7 + 2 * PITCH] }, east: { low: [2.25, 5.72, 7.5, 9.36, 12.9, 14.78], top: [5.72, 7.5, 9.36] }, west: { low: [2.9, 6.2, 9.3, 12.4], top: [6.2, 9.3] } },
  bays: [2.15, 13.85], shops: [[4.62, 6.76], [8.17, 10.4], [11.75, 15.6]], shopTop: 502.3,
  // dormers: middle on each front; all with the ridge at the same height
  dormers: { main: [13.19, 16.97, 20.64, 24.42], east: [5.66, 9.4, 13.18], west: [6.1, 9.2] }, dormer: { top: 516.26, eave: 515.5, half: 0.92, c: 0.3 },
  chimneys: [['main', 7.35, 8.4, -5.6, -4.7, 518.43], ['west', 7.6, 8.9, -5.95, -5.1, 518.66]], pyramid: { u: [11.27, 14.4], c: [-11.3, -7.4], foot: 518.1, base: 518.62, top: 519.85 }, plant: [9.05, 11.1, -10.1, -7.9, 518.9], vent: [22.6, 23.9, -8.95, -7.35, 519.37],
  // twelve steps up from the Rue de la Madeleine, a little skew to the front (the flight 130073013 of pipeline/stairs, 1.5 m wide there, laser): s = 3.65 + 0.9816 u + 0.19 c along them
  steps: { s: [4.2, 7.2], y: [498.18, 499.89], n: 12 },
  floor: { main: [[0.9, 498.18], [3.92, 499.89], [6, 500.14], [8, 500.1], [16, 500.16], [22, 500.24], [26.43, 500.3]], bend: [[0, 500.3], [5, 500.42], [9.65, 500.55], [11, 500.62]] },
};
const run = { east: [AC.wall[0], AC.wall[1]], main: [AC.wall[1], AC.wall[2]], bend: [AC.wall[2], AC.wall[3]], west: [AC.wall[3], AC.wall[4]] };
const world = () => makeFrame([0, 0], [1, 0], [0, 1]), Q = (k) => edge(world(), run[k]), len = (k) => runLength(run[k]);
export const arcadeFrame = () => Q('main');
/** Place on a front as it is measured (the east front from the corner of the square down the street) -> u of its frame. */
const own = (k, u) => (k === 'east' ? len('east') - u : u);
const line = (P, u) => { let i = 0; while (i < P.length - 2 && u > P[i + 1][0]) i++; const t = (u - P[i][0]) / (P[i + 1][0] - P[i][0]); return P[i][1] + (P[i + 1][1] - P[i][1]) * t; };
const stepU = (s, c) => (s - 3.65 - 0.19 * c) / 0.9816;
export const acFloor = (k, u) => line(AC.floor[k], u);
const half = () => { const a = Q('main').t, b = Q('bend').t; return Math.tan(Math.acos(a[0] * b[0] + a[1] * b[1]) / 2); };
/** Ends of a line c before (-: behind) the walls of the square, mitred at the bend. */
const span = (k, c) => (k === 'main' ? [0, len('main') - c * half()] : [c * half(), len('bend')]);

const K = {
  wall: rgb('#8f8b83'), low: rgb('#99958c'), pier: rgb('#a5a196'), frame: rgb('#d2cbb9'), bar: rgb('#25272a'), sill: rgb('#3d3b38'), pipe: rgb('#37332f'), pipeL: rgb('#3d3530'), wood: rgb('#4a3c33'), gutter: rgb('#3f3a35'), tile: rgb('#6f554b'), tileR: rgb('#64392f'), metal: rgb('#3b3d3d'),
  chim: rgb('#8d8a83'), dark: rgb('#1b1c1d'), copper: rgb('#7f9384'), inner: rgb('#a29e95'), ceil: rgb('#b9b5ab'), lamp: rgb('#fff3d9'), floor: rgb('#74716b'), riser: rgb('#605d58'), steel: rgb('#2c2e30'), sheet: rgb('#b4b3ac'), blind: rgb('#4b4a48'), amber: rgb('#8a6a35'), yellow: rgb('#f5b800'), white: rgb('#e9e8e4'), red: rgb('#c8161d'), blue: rgb('#1d4a94'), navy: rgb('#1c2436'), black: rgb('#141414'),
};
// the same tones on smooth plaster close to the eye (paint has no grain that darkens it)
const SMOOTH = { low: scale(K.low, 0.85), pier: scale(K.pier, 0.85), inner: scale(K.inner, 0.8) };
const GLASS = [rgb('#1d262b'), rgb('#232a2c'), rgb('#191f23')];
const plaster = (B) => { B.use('stone'); B.pat = -1; };

/** Ground floor with round arches from a to b: piers, spandrels, jambs, vaults and the face to the walk behind. */
function arcade({ B, near }, k, a, b, foot, thick = AC.thick) {
  const F = Q(k), top = AC.spring, list = AC.arches[k].map(([u, w, low]) => ({ u: own(k, u), w, low })).sort((p, q) => p.u - q.u), seg = near ? 18 : 6; B.F = F; B.use('paint'); B.pat = -1;
  const flat = (u0, u1, y0, y1, col) => { if (u1 - u0 < 0.005) return; box(B, F, u0, u1, y0, y1, -thick, 0, col, 'f'); box(B, F, u0, u1, y0, y1, -thick, 0, SMOOTH.inner, 'b'); };
  let s = a;
  for (const { u, w, low } of [...list, { u: b, w: 0 }]) {
    const p = u - w / 2, spring = AC.crown - (w || 2.36) / 2; flat(s, p, foot, spring, SMOOTH.pier); flat(s, p, spring, top, SMOOTH.low); s = u + w / 2; if (!w) break;
    const r = w / 2, at = (i) => { const t = Math.PI - (Math.PI * i) / seg; return [u + r * Math.cos(t), spring + r * Math.sin(t)]; };
    for (let i = 0; i < seg; i++) {
      const m = at(i), n = at(i + 1), mid = Math.PI - (Math.PI * (i + 0.5)) / seg;
      B.oquad(F(m[0], m[1], 0), F(n[0], n[1], 0), F(n[0], top, 0), F(m[0], top, 0), SMOOTH.low, F.dir(0, 0, 1)); B.oquad(F(m[0], m[1], -thick), F(n[0], n[1], -thick), F(n[0], top, -thick), F(m[0], top, -thick), SMOOTH.inner, F.dir(0, 0, -1));
      B.oquad(F(m[0], m[1], 0), F(n[0], n[1], 0), F(n[0], n[1], -thick), F(m[0], m[1], -thick), SMOOTH.pier, F.dir(-Math.cos(mid), -Math.sin(mid), 0));
    }
    for (const [e, n] of [[p, 1], [s, -1]]) B.oquad(F(e, foot, 0), F(e, spring, 0), F(e, spring, -thick), F(e, foot, -thick), SMOOTH.pier, F.dir(n, 0, 0));
    if (!low) { const y = (e) => (k === 'east' ? AC.floor.main[0][1] : k === 'west' ? AC.floor.bend[2][1] : acFloor(k, e)); B.oquad(F(p, foot, 0.03), F(s, foot, 0.03), F(s, y(s), 0.03), F(p, y(p), 0.03), SMOOTH.pier, F.dir(0, 0, 1)); } // threshold
    if (low) { box(B, F, p, s, foot, AC.sill - 0.08, -thick + 0.04, -0.04, SMOOTH.pier, 'fb'); box(B, F, p, s, AC.sill - 0.08, AC.sill, -thick, 0.03, K.frame, 'fbtd'); }
    B.pat = 0; if (near) bandAlong(B, F, Array.from({ length: seg + 1 }, (_, i) => at(i)), 0.13, 0.03, K.frame); B.pat = -1;
  }
  B.pat = 0;
}

/** Window rows of the upper floors with their stone frames: the uprights run on a little below the sill. */
function upper(ctx, k, y0, extra = []) {
  const { B, near } = ctx, F = Q(k), W = AC.windows[k], O = [];
  for (const [name, [lo, hi]] of Object.entries(AC.rows)) for (const u of (name === 'top' && W.top) || W.low) O.push({ u: own(k, u), w: AC.win, y0: lo, y1: hi });
  wall(ctx, F, 0, len(k), y0, AC.soffit, { pat: -1, col: K.wall, bar: K.bar, reveal: K.wall }, [...O.map((o) => ({ ...o, cols: 1, rows: 1, trim: false, sill: false, head: true, depth: 0.2 })), ...extra]);
  if (!near) return; B.F = F;
  for (const o of O) {
    const a = o.u - o.w / 2, b = o.u + o.w / 2, t = 0.14, d = 0.05, h = hash(Math.round(o.u * 9), Math.round(o.y0)); plaster(B);
    box(B, F, a - t, b + t, o.y1, o.y1 + t, 0, d, K.frame, 'flrt'); for (const [p, q] of [[a - t, a], [b, b + t]]) box(B, F, p, q, o.y0 - 0.17, o.y1, 0, d, K.frame, 'flrd');
    B.use('paint'); box(B, F, a, b, o.y0 - 0.045, o.y0, -0.18, 0.04, K.sill, 'ftd'); box(B, F, b - 0.2, b - 0.14, o.y0 + 0.05, o.y1, -0.2, -0.15, K.bar, 'fl');
    if (h < 0.22) box(B, F, a, b, o.y1 - (o.y1 - o.y0) * (0.25 + 2 * h), o.y1, -0.19, -0.13, K.blind, 'fd'); // dark cloth blind, let down in part
  }
}

/** Glazed corner rooms of the top floor over the Rue de la Madeleine: a dark box stands out under a pane. */
const bayHole = () => AC.bays.map((e) => ({ u: own('east', e), w: 2.3, y0: 510.85, y1: 512.95, cols: 3, rows: 1, trim: false, sill: false, depth: 0.45 }));
function bays({ B, near }) {
  const F = Q('east'); for (const { u, w } of bayHole()) {
    B.F = F; B.use('paint'); B.pat = 0; const a = u - w / 2, b = u + w / 2; box(B, F, a, b, 510.22, 510.85, 0, 0.38, K.steel, near ? 'flrtd' : 'flrt'); if (!near) continue;
    B.use('glass'); box(B, F, a + 0.03, b - 0.03, 510.88, 511.62, 0.3, 0.32, rgb('#5d6a70'), 'fb'); B.use('paint'); box(B, F, a, b, 511.62, 511.67, 0.28, 0.34, K.steel, 'fbtd'); for (const e of [a, (2 * a + b) / 3, (a + 2 * b) / 3, b - 0.04]) box(B, F, e, e + 0.04, 510.85, 511.62, 0.29, 0.34, K.steel, 'fblr');
  }
}

/** Fronts of glass at the back of the walk; the post office (yellow boards, two cash machines beside its door) in the main part. */
function shops({ B, near }) {
  const bays = { main: [[-0.4, 3.1, 0], [3.1, 6.3, 1], [6.5, 9.2, 1], [9.4, 12.1, 1], [12.3, 15.0, 1], [15.2, 17.9, 1], [17.9, 18.9, 3], [18.9, 19.75, 4], [19.75, 20.7, 3], [20.9, 21.7, 0], [21.7, 24.5, 2], [24.7, 27.45, 2]], bend: [[-1.05, 1.4, 2], [1.6, 4.4, 2], [4.6, 7.4, 2], [7.6, 9.4, 0]] };
  for (const k of ['main', 'bend']) {
    const F = Q(k), c = AC.back, [a, b] = span(k, c); B.F = F; B.use('paint'); B.pat = 0; box(B, F, k === 'main' ? 0.1 : a, k === 'bend' ? b - 0.1 : b, 498, AC.ceiling, c - 0.1, c, SMOOTH.inner, 'f'); if (!near) continue;
    for (const [i, [u0, u1, kind]] of bays[k].entries()) {
      if (!kind) continue; const y = Math.max(acFloor(k, Math.max(u0, 0)), acFloor(k, Math.min(u1, len(k)))), hi = 502.9; B.use('paint'); B.pat = 0;
      if (kind === 3) { // cash machine under a lit yellow board
        box(B, F, u0, u1, y - 0.3, hi, c, c + 0.06, K.steel, 'f'); const m = (u0 + u1) / 2; box(B, F, m - 0.36, m + 0.36, y + 0.55, y + 1.45, c, c + 0.16, K.metal, 'flrtd'); box(B, F, m - 0.2, m + 0.2, y + 1.1, y + 1.36, c + 0.16, c + 0.165, K.blue, 'f'); box(B, F, m - 0.4, m + 0.4, y + 1.5, y + 1.72, c, c + 0.18, K.yellow, 'flrtd'); continue;
      }
      B.use('glass'); B.pat = 0; box(B, F, u0, u1, y, hi, c, c + 0.02, GLASS[(i + (k === 'bend')) % 3], 'f'); B.use('paint'); B.pat = 0;
      const n = Math.max(1, Math.round((u1 - u0) / 1.35)); for (let j = 0; j <= n; j++) { const u = u0 + ((u1 - u0) * j) / n; box(B, F, u - 0.035, u + 0.035, y, hi, c, c + 0.09, K.steel, 'flr'); }
      for (const [p, q] of [[y - 0.3, y + 0.14], [hi - 0.06, hi], [502.28, 502.34]]) box(B, F, u0, u1, p, q, c, c + 0.08, K.steel, 'ftd');
      if (kind === 1) { box(B, F, u0 + 0.05, u1 - 0.05, 502.36, 502.82, c, c + 0.04, i % 2 ? K.yellow : K.amber, 'f'); if (i % 2 === 0) box(B, F, u0 + 0.12, u0 + (u1 - u0) / n - 0.1, y + 0.5, y + 1.7, c, c + 0.03, K.amber, 'f'); }
      if (kind === 4) box(B, F, u0 + 0.1, u0 + 0.13, y + 0.9, y + 1.3, c + 0.09, c + 0.13, K.sheet, 'flrtd');
    }
  }
}

/** Floor and ceiling of the walk, its lamps. */
function walk({ B, near }) {
  for (const k of ['main', 'bend']) {
    const F = Q(k), c = AC.back, [a0, b0] = span(k, 0), [a1, b1] = span(k, c), P = AC.floor[k].map((p) => p[0]).filter((u) => u > a0 + 5 && u < b0 - 0.05), up = k === 'main', s1 = AC.steps.s[1], S = [up ? stepU(s1, 0) : a0, ...P, b0], T = [up ? stepU(s1, c) : a1, ...P, b1]; B.F = F; B.use('paint'); B.pat = 0;
    for (let i = 0; i + 1 < S.length; i++) { const [y0, y1] = [acFloor(k, S[i]), acFloor(k, S[i + 1])]; B.oquad(F(S[i], y0, 0.03), F(S[i + 1], y1, 0.03), F(T[i + 1], y1, c), F(T[i], y0, c), K.floor, [0, 1, 0]); }
    if (up) { // foot of the flight, treads and risers
      const { s: [s0], y: [y0, y1], n } = AC.steps, ds = (s1 - s0) / n, dy = (y1 - y0) / n, U = (s, q) => stepU(s, q); B.oquad(F(-0.35, y0, 0), F(U(s0, 0), y0, 0), F(U(s0, c), y0, c), F(-0.1, y0, c), K.floor, [0, 1, 0]);
      for (let i = 0; i < n; i++) { const s = s0 + i * ds, y = y0 + (i + 1) * dy, e = s + ds; B.oquad(F(U(s, 0), y - dy, 0), F(U(s, c), y - dy, c), F(U(s, c), y, c), F(U(s, 0), y, 0), K.riser, F.dir(-1, 0, 0)); B.oquad(F(U(s, 0), y, 0), F(U(e, 0), y, 0), F(U(e, c), y, c), F(U(s, c), y, c), K.floor, [0, 1, 0]); }
    }
    B.oquad(F(a0, AC.ceiling, -0.2), F(b0, AC.ceiling, -0.2), F(b1, AC.ceiling, c), F(a1, AC.ceiling, c), K.ceil, [0, -1, 0]); if (!near) continue;
    for (const [u] of AC.arches[k]) { box(B, F, u - 0.3, u + 0.3, AC.ceiling - 0.08, AC.ceiling, -1.95, -1.65, K.lamp, 'fblrd'); }
  }
}

/** Slopes to the square and to both ends with their eaves, 4 cm over what is left of the surveyed roof. */
const slopes = () => { const e = AC.eave.map(([x, z]) => [x, AC.eaveY, z]), r = Object.fromEntries(Object.entries(AC.ridge).map(([k, [x, z, y]]) => [k, [x, y, z]])); return { east: [e[0], e[1], r.ne, r.east], main: [e[1], e[2], r.bend, r.mid, r.ne], bend: [e[2], e[3], r.west, r.bend], west: [e[3], e[4], r.west] }; };
/** Height of the roof over a front (frame of that front). */
function roofAt(k, u, c) { const [a, b, q] = slopes()[k], [x, , z] = Q(k)(own(k, u), 0, c), e = [b[0] - a[0], b[2] - a[2]], l = Math.hypot(...e), off = (p, w) => ((p - a[0]) * e[1] - (w - a[2]) * e[0]) / l; return AC.eaveY + ((q[1] - AC.eaveY) * off(x, z)) / off(q[0], q[2]); }
function roof({ B, near }) {
  const F = Q('main'), up = [0, 1, 0], S = slopes(); B.F = F; B.use('roof'); B.pat = 0;
  for (const k of Object.keys(S)) { const P = S[k]; B.F = Q(k); for (let i = 1; i + 1 < P.length; i++) B.otri(P[0], P[i], P[i + 1], K.tile, up); }
  B.use('paint'); // boarded underside, gutter
  for (let i = 0; i < 4; i++) {
    const [a, b] = [AC.eave[i], AC.eave[i + 1]], [p, q] = [AC.wall[i], AC.wall[i + 1]], n = Q(['east', 'main', 'bend', 'west'][i]); B.F = n; const y = AC.eaveY - 0.16;
    B.oquad([a[0], y, a[1]], [b[0], y, b[1]], [q[0], AC.soffit, q[1]], [p[0], AC.soffit, p[1]], K.wood, [0, -1, 0]); B.oquad([a[0], y, a[1]], [b[0], y, b[1]], [b[0], AC.eaveY + 0.02, b[1]], [a[0], AC.eaveY + 0.02, a[1]], K.gutter, n.dir(0, 0, 1));
  }
  for (const i of [0, 4]) { const [a, p] = [AC.eave[i], AC.wall[i]], d = [0, 0, 1]; B.oquad([a[0], AC.eaveY - 0.16, a[1]], [p[0], AC.soffit, p[1]], [p[0], roofAt(i ? 'west' : 'east', i ? len('west') : len('east'), 0), p[1]], [a[0], AC.eaveY, a[1]], K.wood, d); } // ends of the eaves
  if (near) { B.use('roof'); const w = 0.12; for (const [m, n] of [[S.main[0], S.main[4]], [S.bend[1], S.bend[2]], [S.main[4], S.main[3]], [S.main[3], S.main[2]], [S.main[2], S.bend[2]]]) { const d = [n[0] - m[0], n[2] - m[2]], l = Math.hypot(...d), x = (-d[1] / l) * w, z = (d[0] / l) * w, g = (v, e, f) => [v[0] + e * x, v[1] + f, v[2] + e * z]; for (const e of [-1, 1]) B.oquad(g(m, 0, 0.1), g(n, 0, 0.1), g(n, e, -0.02), g(m, e, -0.02), scale(K.tile, 1.15), up); } }
}
/** Dormer: cheeks of red tiles, a grey metal gable with one window, its own small roof. */
function dormer({ B, near }, k, at) {
  const { top, eave, half: h, c } = AC.dormer, F = Q(k), u = own(k, at), cheek = h - 0.14, meet = (y) => { let a = 0, b = -9; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (roofAt(k, at, m) > y) b = m; else a = m; } return a; }, foot = roofAt(k, at, -c) - 0.1, rc = meet(top), ec = meet(eave), front = -c + 0.12; B.F = F;
  B.use('roof'); B.pat = 0; for (const s of [-1, 1]) B.oquad(F(u + s * h, eave, front), F(u, top, front), F(u, top, rc), F(u + s * h, eave, ec), K.tile, F.dir(s, 1, 0));
  for (const s of [-1, 1]) B.otri(F(u + s * cheek, foot, -c), F(u + s * cheek, eave + 0.08, -c), F(u + s * cheek, eave + 0.08, ec), K.tileR, F.dir(s, 0, 0));
  B.use('paint'); planeFan(B, F, [[u - cheek, foot], [u + cheek, foot], [u + cheek, eave + 0.1], [u, top - 0.04], [u - cheek, eave + 0.1]], -c, K.metal);
  B.use('glass'); box(B, F, u - 0.46, u + 0.46, foot + 0.28, eave - 0.06, -c, -c + 0.02, GLASS[1], 'f'); if (!near) return;
  B.use('paint'); for (const s of [-1, 1]) { B.oquad(F(u + s * h, eave - 0.03, front), F(u, top - 0.03, front), F(u, top - 0.2, front), F(u + s * h, eave - 0.2, front), K.metal, F.dir(0, 0, 1)); B.oquad(F(u + s * h, eave - 0.05, front), F(u, top - 0.05, front), F(u, top - 0.05, -c), F(u + s * h, eave - 0.05, -c), K.metal, F.dir(-s, -1, 0)); box(B, F, u + s * 0.49 - 0.03, u + s * 0.49 + 0.03, foot + 0.24, eave - 0.03, -c, -c + 0.05, K.dark, 'flr'); }
  if (hash(Math.round(at * 7), 3) < 0.4) box(B, F, u - 0.46, u + 0.46, foot + 0.28, eave - 0.06, -c + 0.02, -c + 0.035, K.blind, 'f');
}
function onRoof(ctx) {
  const { B, near } = ctx; for (const [k, D] of Object.entries(AC.dormers)) for (const u of D) dormer(ctx, k, u);
  const F = Q('main'); B.use('paint'); B.pat = 0;
  for (const [k, u0, u1, c0, c1, y] of AC.chimneys) { const G = Q(k), m = [(u0 + u1) / 2, (c0 + c1) / 2]; B.F = G; box(B, G, u0 + 0.12, u1 - 0.12, 515.8, y - 0.55, c0, c1, K.chim, 'fblr'); box(B, G, u0 + 0.04, u1 - 0.04, y - 0.55, y - 0.47, c0 - 0.08, c1 + 0.08, K.dark, 'fblrtd'); spin(ctx, G, ...m, [[0.33, y - 0.47], [0.3, y - 0.36], [0.35, y - 0.3], [0.28, y - 0.2], [0.33, y - 0.13], [0.2, y], [0, y]], K.dark, 10); }
  const { u: [a, b], c: [d, e], foot, base, top } = AC.pyramid, m = F((a + b) / 2, top, (d + e) / 2), C = [[a, e], [b, e], [b, d], [a, d]]; B.F = F; B.use('paint'); box(B, F, a, b, foot, base, d, e, K.copper, 'fblr');
  C.forEach(([u, c], i) => { const [p, q] = C[(i + 1) % 4], n = F.dir((u + p) / 2 - (a + b) / 2, 1, (c + q) / 2 - (d + e) / 2); B.use('glass'); B.pat = 3; B.otri(F(u, base, c), F(p, base, q), m, rgb('#7c9391'), n); B.pat = 0; if (!near) return; B.use('paint'); for (const t of [0, 0.5]) { const g = (r, f) => { const s = F(u + (p - u) * r, base, c + (q - c) * r); return s.map((v, j) => v + (m[j] - v) * f + (j === 1 ? 0.03 : 0)); }; B.oquad(g(t, 0), g(t + 0.025, 0), g(t + 0.005, 1), g(t, 1), K.white, n); } });
  B.use('paint'); { const [p, q, r, s, y] = AC.plant; box(B, F, p, q, 517.6, y, r, s, K.copper, 'fblrt'); } { const [p, q, r, s, y] = AC.vent; box(B, F, p, q, 517.4, y - 0.28, r, s, K.metal, 'fblr'); box(B, F, p - 0.08, q + 0.08, y - 0.28, y, r - 0.08, s + 0.08, K.dark, 'fblrtd'); }
  for (const [k, u, c, w, l] of [['main', 6.4, -2.3, 0.8, 1.0], ['main', 9.75, -2.4, 0.7, 0.9], ['bend', 3.3, -1.9, 0.6, 0.8], ['bend', 6.6, -1.7, 1.2, 1.0]]) { // roof windows (photo and aerial photo)
    const G = Q(k), g = (x, v, h) => { const p = G(x, 0, v); return [p[0], roofAt(k, x, v) + h, p[2]]; }, n = G.dir(0, 1.5, 1); B.F = G; B.use('paint'); B.oquad(g(u - w / 2 - 0.08, c - l / 2 - 0.08, 0.07), g(u + w / 2 + 0.08, c - l / 2 - 0.08, 0.07), g(u + w / 2 + 0.08, c + l / 2 + 0.08, 0.07), g(u - w / 2 - 0.08, c + l / 2 + 0.08, 0.07), K.steel, n); B.use('glass'); B.pat = 3; B.oquad(g(u - w / 2, c - l / 2, 0.1), g(u + w / 2, c - l / 2, 0.1), g(u + w / 2, c + l / 2, 0.1), g(u - w / 2, c + l / 2, 0.1), rgb('#7c8f96'), n); B.pat = 0;
  }
}

/** Rainwater pipes: thick cast iron below, a bent head up to the gutter. */
function pipes({ B, near }) {
  const one = (k, u, y0) => { const F = Q(k); B.F = F; B.use('paint'); B.pat = 0; box(B, F, u - 0.11, u + 0.11, 503.2, 512.35, 0.02, 0.2, K.pipe, 'flr'); box(B, F, u - 0.17, u + 0.17, y0, 503.2, 0, 0.24, K.pipeL, near ? 'flrt' : 'f'); if (near) { const P = (e, y, c) => F(u + e, y, c), q = [[512.35, 0.02, 0.2], [512.68, 0.55, 0.8]]; for (const e of [-0.11, 0.11]) B.oquad(P(e, q[0][0], q[0][1]), P(e, q[0][0], q[0][2]), P(e, q[1][0] - 0.12, q[1][2]), P(e, q[1][0], q[1][1]), K.pipe, F.dir(e, 0, 0)); B.oquad(P(-0.11, q[0][0], 0.2), P(0.11, q[0][0], 0.2), P(0.11, q[1][0] - 0.12, 0.8), P(-0.11, q[1][0] - 0.12, 0.8), K.pipe, F.dir(0, -0.6, 1)); } };
  for (const u of AC.pipes) one('main', u, acFloor('main', u) - 0.4); one('east', own('east', 11.15), 496.6);
}

/** Front on the Rue de la Madeleine below the first floor: the shop windows in stone piers, a pale band across the glass. */
function streetSide(ctx) {
  const { B, near } = ctx, F = Q('east'), L = len('east'), a = L - 3.9; arcade(ctx, 'east', a, L, 496.4, 0.4);
  wall(ctx, F, 0, a, 495.4, AC.spring, { pat: -1, col: K.low, bar: K.steel, reveal: K.pier }, AC.shops.map(([p, q]) => ({ u: own('east', (p + q) / 2), w: q - p, y0: 497.0, y1: AC.shopTop, cols: q - p > 3 ? 3 : 1, rows: 1, trim: false, sill: false, depth: 0.25 })));
  B.F = F; B.use('paint'); B.pat = 0; for (const [p, q] of AC.shops) box(B, F, own('east', q), own('east', p), 499.72, 500.02, near ? -0.25 : 0, near ? -0.14 : 0.05, K.sheet, near ? 'ftd' : 'f');
}
/** West gable (assumed): the way out of the arcade, windows under the dormers, a plain wall down to the lower terrace. */
function westSide(ctx) {
  const L = len('west'), a = 3.3, F = Q('west'); arcade(ctx, 'west', 0, a, 499.6);
  wall(ctx, F, a, L, AC.foot, AC.spring, { pat: -1, col: K.low, bar: K.bar, reveal: K.pier }, [494.6, 501.0].flatMap((y) => [6.2, 9.3, 12.4].map((u) => ({ u, w: AC.win, y0: y, y1: y + 1.45, cols: 1, rows: 1, trim: false, sill: false }))));
}

function signs({ B, near }) {
  const { main: M, bend: G, east: E } = { main: Q('main'), bend: Q('bend'), east: Q('east') }; B.use('paint'); B.pat = 0;
  B.F = M; box(B, M, 15.6, 16.73, 503.63, 504.14, 0.02, 0.2, K.yellow, 'flrtd'); box(B, M, 16.73, 17.86, 503.63, 504.14, 0.02, 0.2, K.white, 'flrtd');
  // red letters of the union (30 January 2026)
  B.F = G; if (near) { const y = 503.62, h = 0.56, c = 0.14, sw = 0.24; letters(B, G, 'U', 0.78, y, h, c, K.red, sw); letters(B, G, 'N', 1.24, y, h, c, K.red, sw); box(B, G, 1.75, 1.89, y, y + 0.4, c - 0.01, c, K.red, 'f'); box(B, G, 1.75, 1.89, y + 0.47, y + 0.62, c - 0.01, c, K.red, 'f'); letters(B, G, 'A', 1.99, y, h, c, K.red, sw); } else box(B, G, 0.75, 2.45, 503.68, 504.12, 0, 0.12, K.red, 'f');
  if (!near) return;
  B.F = M; centred(B, M, 'LA POSTE', 16.165, 503.815, 0.14, 0.205, K.black, 0.17);
  // blades on the Rue de la Madeleine, across the pavement, read from both sides
  const u = own('east', 7.35), e = 0.05; B.F = E; B.use('paint'); box(B, E, u - 0.03, u + 0.03, 504.02, 504.08, 0, 1.25, K.steel, 'fblrtd');
  for (const [y0, y1, col] of [[503.66, 504.0, K.yellow], [503.32, 503.66, K.white], [502.6, 503.2, K.navy]]) box(B, E, u - e, u + e, y0, y1, 0.15, 1.22, col, 'fblrtd');
  for (const s of [1, -1]) { const S = makeFrame([E(u + s * (e + 0.004), 0, s > 0 ? 1.22 : 0.15)[0], E(u + s * (e + 0.004), 0, s > 0 ? 1.22 : 0.15)[2]], [-E.n[0] * s, -E.n[1] * s], [E.t[0] * s, E.t[1] * s]); B.F = S; centred(B, S, 'LA POSTE', 0.535, 503.76, 0.13, 0, K.black, 0.16); centred(B, S, 'BANQUE', 0.535, 502.94, 0.13, 0, K.white, 0.15); centred(B, S, 'MIGROS', 0.535, 502.74, 0.13, 0, K.white, 0.15); }
  // old lantern on its bracket, blue plate of the street
  const l = own('east', 4.15); B.F = E; box(B, E, l - 0.02, l + 0.02, 503.12, 503.17, 0, 0.95, K.dark, 'fblrtd'); B.oquad(E(l, 502.72, 0), E(l, 502.77, 0), E(l, 503.12, 0.8), E(l, 503.08, 0.8), K.dark, E.dir(1, 0, 0)); B.oquad(E(l, 502.72, 0), E(l, 502.77, 0), E(l, 503.12, 0.8), E(l, 503.08, 0.8), K.dark, E.dir(-1, 0, 0));
  spin({ B, near }, E, l, 0.85, [[0.05, 503.17], [0.12, 503.24], [0.2, 503.68], [0.25, 503.7], [0.1, 503.9], [0.03, 504.0], [0, 504.05]], K.dark, 6); box(B, E, own('east', 4.2), own('east', 3.68), 501.88, 502.08, 0, 0.02, K.blue, 'flrtd');
}

export function buildArcade(B, { lod = 'near' } = {}) {
  const ctx = { B, near: lod !== 'far', plain: -1 };
  arcade(ctx, 'main', 0, len('main'), 497.6); arcade(ctx, 'bend', 0, len('bend'), 499.4); streetSide(ctx); westSide(ctx);
  upper(ctx, 'main', AC.spring); upper(ctx, 'bend', AC.spring); upper(ctx, 'east', AC.spring, bayHole()); upper(ctx, 'west', AC.spring);
  bays(ctx); walk(ctx); shops(ctx); roof(ctx); onRoof(ctx); pipes(ctx); signs(ctx); B.F = null; B.pat = 0; return B;
}

export const acNames = () => ['La Poste', 'Poste Riponne', 'Unia', 'UNIA', 'Banque Migros'];
export const acAt = () => [[-90, -946]];
const flatRing = (P) => P.flatMap(([x, z]) => [x, z]);
/** The chimneys, the vent and the box under the glass pyramid that the buildings layer has on the ridge: they are built anew. (The notch: the flat roof round the pyramid stays.) */
const onTop = () => [...AC.chimneys.map(([k, a, b, c, d]) => [k, a, b, c, d]), ['main', ...AC.vent.slice(0, 4)]].map(([k, a, b, c, d]) => rectRing(Q(k), [a - 0.35, b + 0.35, c - 0.35, d + 0.35])).concat([[[10.7, -7], [14.6, -7], [14.6, -9.75], [13.4, -9], [13.9, -11], [10.7, -11]].flatMap(([u, c]) => { const p = Q('main')(u, 0, c); return [p[0], p[2]]; })]);
/** Walls that get a new front, the old tunnel behind them, and the slopes of the roof over them (their triangles are found by their middles, 3 to 5 m behind the wall). */
export function acHide() { return [rectRing(Q('main'), [-0.6, len('main') + 1.4, -5.2, 1.3]), rectRing(Q('bend'), [-1.4, len('bend') + 1.6, -4.7, 1.3]), rectRing(Q('east'), [0.95, len('east') + 0.02, -5.7, 1.1]), rectRing(Q('west'), [0.02, len('west') - 1.05, -4.4, 1.1]), ...onTop()]; } // (at both ends a wall of the south part that stays begins)
export const acDetails = () => strips(world(), Object.values(run), 0.9, 1.6);
/** The walk with its arches as an outline: cut from the collider of the block up to the ceiling (pipeline/buildings/collider_patches.json). */
export function acOpen(out = 1.2) {
  const M = Q('main'), G = Q('bend'), p = (F, u, c) => { const q = F(u, 0, c); return [q[0], q[2]].map((v) => Math.round(v * 100) / 100); }, [, b] = span('main', AC.back);
  return [p(M, -0.9, out), p(M, len('main') - out * half(), out), p(G, len('bend') + 1.9, out), p(G, len('bend') + 1.9, AC.back), p(M, b, AC.back), p(M, -0.9, AC.back)];
}
/** Underside of the walk over (x, z) for the camera (ctx.cameraCeilings), null outside. */
export function acCeiling() { const R = flatRing(acOpen(0)); return (x, z) => (inRing(x, z, R) ? AC.ceiling : null); }
export function acColliders() {
  const W = (k, u, c) => { const q = Q(k)(u, 0, c); return [q[0], q[2]]; }, c = AC.back / 2, h = half(), solids = [], solid = (ring, y0, y1) => solids.push({ ring, y0, y1, kind: 'building' });
  const deck = (k, U) => ({ width: -AC.back, pts: U.map((u) => { const [x, z] = W(k, u, c); return { x, z, y: acFloor(k, u) }; }) }), mid = AC.floor.main.map((p) => p[0]).filter((u) => u < len('main') - 0.5);
  const { s: [s0, s1], y: [y0, y1] } = AC.steps, flight = [[2.6, y0], [s0, y0], [s1, y1], [7.5, acFloor('main', stepU(7.5, c))]].map(([s, y]) => { const [x, z] = W('main', stepU(s, c), c); return { x, z, y }; });
  const decks = [{ width: -AC.back, pts: flight }, deck('main', [stepU(s1, c), ...mid.filter((u) => u > 4.5), len('main') - c * h]), { width: -AC.back, pts: [[c * h, 0], [5, 0], [9.65, 0], [11, 0]].map(([u]) => { const [x, z] = W('bend', u, c); return { x, z, y: acFloor('bend', Math.max(0, u)) }; }) }];
  for (const [k, foot, thick, from, to] of [['main', 497, AC.thick, 0, len('main')], ['bend', 499, AC.thick, 0, len('bend')], ['west', 499, AC.thick, 0, 3.3], ['east', 496, 0.4, len('east') - 3.9, len('east')]]) {
    let s = from; const rect = (a, b, y1) => b - a > 0.02 && solid([W(k, a, -thick), W(k, b, -thick), W(k, b, 0), W(k, a, 0)], foot, y1);
    for (const [u, w, low] of [...AC.arches[k]].map(([u, ...r]) => [own(k, u), ...r]).sort((p, q) => p[0] - q[0])) { rect(s, u - w / 2, AC.ceiling); if (low) rect(u - w / 2, u + w / 2, AC.sill); s = u + w / 2; } rect(s, to, AC.ceiling);
  }
  for (const k of ['main', 'bend']) { const [a, b] = span(k, AC.back); solid([W(k, k === 'main' ? 0.45 : a, AC.back - 0.4), W(k, k === 'bend' ? b - 0.05 : b, AC.back - 0.4), W(k, k === 'bend' ? b - 0.05 : b, AC.back), W(k, k === 'main' ? 0.45 : a, AC.back)], 496, AC.ceiling); }
  return { decks, solids };
}
