// What hangs over the platforms (w30): the thin posts of 5-6, two floodlights on every post and column, squares with tracks and sectors under grey bars with needles against pigeons, names, arrows and warnings,
// clocks, departure boards, screens and loudspeakers; the signs under the roof of platform 1. Places: quay-plan.js, one-plan.js. Near only, but for the posts and the big shapes.
import { rgb } from './geom.js';
import { faceEast, faceSouth, faceWest, fbox, picture, polyDir, rect } from './facade.js';
import { lit, litAt } from './hall-pictures.js';
import { pipe, tape } from './canopy.js';
import { BLUE } from './quay-pictures.js';
import { freePosts, lamps, SCREENS, signs, SPEAKERS, BANDS } from './quay-plan.js';
import * as one from './one-plan.js';

const C = { post: rgb('#858b90'), foot: rgb('#5d6468'), bar: rgb('#8a8f93'), blue: rgb(BLUE), box: rgb('#2a3272'), back: rgb('#8b9094'), lamp: rgb('#565c5e'), flood: rgb('#7e868b'), rim: rgb('#a5abae'), strip: rgb('#aba89f'), horn: rgb('#4a4c4a'), mouth: rgb('#a9aaa6'), hook: rgb('#7a6a5c'), band: rgb('#c8502c'), orange: rgb('#d2501e'), white: rgb('#d9dad6'), dark: rgb('#17191b') };
const PLAIN = 2, ALONG = [1, 0, 0], ACROSS = [0, 0, 1], UP = [0, 1, 0], DOWN = [0, -1, 0], WARM = [1.15, 1.02, 0.78];
/** The two faces of a sign: the one one sees from the west, the one from the east. */
const faces = (u) => [[faceWest(u), 'west'], [faceEast(u), 'east']];

export function buildSignsOver(B, D, near) {
  B.use('metal'); B.jt = PLAIN; for (const p of freePosts(D)) post(B, p, near);
  const L = [...signs(D), ...one.signs()]; for (const s of L) if (s.kind === 'display') display(B, s, near);
  if (!near) { for (const s of L) if (['square', 'board', 'way', 'flat'].includes(s.kind)) B.box(s.u - 0.03, s.u + 0.03, s.y0, s.y1, s.v - s.w / 2, s.v + s.w / 2, C.blue, 'xX'); return; }
  for (const l of lamps(D)) flood(B, l);
  for (const s of L) { ({ square, clock, flat, monitor, front, display: () => {} }[s.kind] ?? plates)(B, s); for (const v of s.rods ?? []) rod(B, s, v); }
  for (const O of one.ORANGE) B.box(O.u - 0.135, O.u + 0.135, O.y0, O.y1, O.v0, O.v1, C.orange, 'xXzZ');
  bars(B, L); for (const s of SPEAKERS(D)) speakers(B, s); for (const b of BANDS(D)) B.box(b.u - b.a, b.u + b.a, b.y, b.y + 0.17, b.v - b.b, b.v + b.b, C.band, 'xXzZ'); for (const s of SCREENS(D)) screens(B, s);
}

/** A thin post of I section: two flanges across, the web along the platform. */
function post(B, { u, v, y0, y1 }, near) {
  if (!near) { B.box(u - 0.12, u + 0.12, y0, y1, v - 0.05, v + 0.05, C.post, 'xXzZ'); return; }
  for (const k of [-1, 1]) { tape(B, [[u + k * 0.114, y0, v], [u + k * 0.114, y1, v]], 0.12, ACROSS, C.post, [k, 0, 0]); for (const e of [-1, 1]) tape(B, [[u + k * 0.108, y0, v + e * 0.06], [u + k * 0.108, y1, v + e * 0.06]], 0.012, ALONG, C.post, [0, 0, e]); }
  tape(B, [[u, y0, v], [u, y1, v]], 0.216, ALONG, C.post, ACROSS); B.box(u - 0.18, u + 0.18, y0, y0 + 0.02, v - 0.13, v + 0.13, C.foot, 'xXzZY');
}

/** A floodlight on its short arm; its light falls out of the box at the outer end. */
function flood(B, { u, y, v, side: k }) {
  const d = 0.17, P = [[-0.35, 0.04], [-0.14, 0.09], [0.08, 0.02], [0.07, -0.13], [-0.18, -0.15], [-0.35, -0.04]].map(([a, h]) => [y + h, v + k * a]), at = (i, s) => [u + s * d, P[i][0], P[i][1]];
  for (const s of [-1, 1]) polyDir(B, P.map((_, i) => at(i, s)), C.flood, [s, 0, 0]);
  for (const [i, dir] of [[0, UP], [1, UP], [2, [0, 0, k]], [4, [0, -1, -k]]]) polyDir(B, [at(i, -1), at(i, 1), at(i + 1, 1), at(i + 1, -1)], C.flood, dir);
  B.use('lit'); B.jt = 0; polyDir(B, [at(3, -1), at(3, 1), at(4, 1), at(4, -1)], WARM, DOWN, Array(4).fill(litAt('white', 0.5, 0.5))); B.use('metal'); B.jt = PLAIN;
}

/** One square of a group; its neighbour hides the side towards it. */
function square(B, s) {
  const o = s.t / 2, [a, b] = [s.v - s.w / 2, s.v + s.w / 2]; for (const [F, key] of faces(s.u)) picture(B, F, a, b, s.y0, s.y1, o, s[key]);
  B.use('metal'); B.jt = PLAIN; B.box(s.u - o + 0.002, s.u + o - 0.002, s.y0, s.y1, a, b, C.blue, `yY${s.out < 0 ? 'z' : 'Z'}`);
}
/** A sign on both sides of a post, or one thin plate that hangs. */
function plates(B, s) {
  const [a, b, o, t] = [s.v - s.w / 2, s.v + s.w / 2, s.t / 2, Math.min(0.03, s.t / 2)], col = s.kind === 'danger' ? rgb('#c9ad20') : C.blue, two = s.t > 0.1;
  for (const [F, key] of faces(s.u)) { if (s[key]) picture(B, F, a, b, s.y0, s.y1, o, s[key]); B.use('metal'); B.jt = PLAIN; if (!s[key]) rect(B, F, a, b, s.y0, s.y1, o, col); fbox(B, F, a, b, s.y0, s.y1, o - t, o - 0.002, two ? C.back : col, two ? 'b' : ''); fbox(B, F, a, b, s.y0, s.y1, o - t, o - 0.002, col, 'lrdu'); if (s.kind === 'board' && two) fbox(B, F, a + 0.08, b - 0.08, s.y0 - 0.09, s.y0 - 0.005, o - 0.026, o - 0.008, C.strip, 'fb'); }
  if (s.kind === 'board' && !two) needles(B, s.u, s.y1, a, b);
}
/** What a sign of platform 1 hangs on, from its upper edge to the girder. */
function rod(B, s, v) { const y = one.girderFoot(s.u, v) + 0.004; if (s.kind === 'flat' || s.kind === 'monitor') B.box(s.u - 0.025, s.u + 0.025, s.y1, y, v - 0.03, v + 0.03, C.lamp, 'xXzZ'); else pipe(B, [[s.u, s.y1 - 0.01, v], [s.u, y, v]], s.kind === 'clock' ? 0.03 : 0.013, C.bar, s.kind === 'clock' ? 6 : 4); }
/** A flat display with a picture on both sides. */
function flat(B, { u, v, y0, y1, w, t }) { const [a, b] = [v - w / 2, v + w / 2]; B.box(u - t / 2, u + t / 2, y0, y1, a, b, C.box); for (const [F] of faces(u)) lit(B, F, a + 0.035, b - 0.035, y0 + 0.035, y1 - 0.035, t / 2 + 0.004, 'flat', [0.72, 0.72, 0.72]); B.use('metal'); B.jt = PLAIN; }
/** A screen for whoever drives a train to the west; on its back a white bracket. */
function monitor(B, { u, v, y0, y1, w, t }) { const [a, b, o, m] = [v - w / 2, v + w / 2, t / 2, (y0 + y1) / 2]; B.box(u - o, u + o, y0, y1, a, b, C.box, 'xyYzZ'); rect(B, faceEast(u), a, b, y0, y1, o, C.dark); for (const h of [-0.11, 0.05]) B.box(u - o - 0.035, u - o, m + h, m + h + 0.06, a + 0.05, b - 0.05, C.white, 'xyYzZ'); B.box(u - o - 0.05, u - o - 0.02, m - 0.05, y1 + 0.16, v - 0.022, v + 0.022, C.lamp, 'xXzZ'); }
/** A sign along the wall, seen from the tracks: the picture fills the eastern end of the long one. */
function front(B, s) { const F = faceSouth(s.v), [a, b, o] = [s.u - s.w / 2, s.u + s.w / 2, s.t / 2], m = Math.max(a, b - (s.south === 'way70' ? 1.31 : 9)); picture(B, F, m, b, s.y0, s.y1, o, s.south); B.use('metal'); B.jt = PLAIN; if (m > a) rect(B, F, a, m, s.y0, s.y1, o, C.blue); fbox(B, F, a, b, s.y0, s.y1, -o, o - 0.002, C.blue, s.t > 0.1 || s.pole ? 'blrdu' : 'lrdu'); if (s.pole) pipe(B, [[s.pole, s.y0 + 0.02, s.v - 0.035], [s.pole, one.girderFoot(s.pole, s.v) + 0.004, s.v - 0.035]], 0.02, C.lamp, 5); }

/** The bars that carry the squares: grey, with needles on top; hooks. What hangs under a gable has two rods for each pair, what hangs in a portal a thin rod under its flat bar. */
function bars(B, L) {
  const groups = Map.groupBy(L.filter((s) => s.kind === 'square'), (s) => `${s.row} ${s.u}`);
  for (const G of groups.values()) {
    if (G[0].carry === 'girder') continue;                                               // (platform 1: rod())
    const { u, y1: y, row, carry, half } = G[0], vs = G.map((s) => s.v).sort((p, q) => p - q), a = vs[0] - 0.25, b = vs[vs.length - 1] + 0.25, m = (a + b) / 2, gap = carry === 'post' ? half : 0;
    for (const s of G) for (const k of [-1, 1]) tape(B, [[u, y - 0.01, s.v + k * 0.17], [u, y + 0.08, s.v + k * 0.17]], 0.035, ACROSS, C.hook, [-1, 0, 0]);
    if (carry === 'gable') { for (const [p, q] of [[vs[0], vs[1]], [vs[2], vs[3]]]) { const c = (p + q) / 2; B.box(u - 0.02, u + 0.02, y + 0.07, y + 0.13, c - 0.5, c + 0.5, C.bar); for (const k of [-0.36, 0.36]) pipe(B, [[u, y + 0.13, c + k], [u, 451.42, c + k]], 0.012, C.bar, 4); } continue; }
    if (carry === 'portal') { B.box(u - 0.02, u + 0.02, y + 0.07, y + 0.11, a, b, C.bar); for (const k of [-0.9, 0.9]) pipe(B, [[u, y + 0.11, m + k], [u, 450.87, m + k]], 0.012, C.bar, 4); continue; }
    for (const [p, q] of gap ? [[a, m - gap], [m + gap, b]] : [[a, b]]) { B.box(u - 0.035, u + 0.035, y + 0.07, y + 0.19, p, q, C.bar); needles(B, u, y + 0.188, p, q); } void row;
  }
}
/** A row of needles across the platform, 0.1 m high. */
function needles(B, u, y, a, b) { picture(B, faceWest(u), a, Math.min(b, a + 1.1), y, y + 0.1, 0, 'needles'); if (b - a > 1.1) picture(B, faceWest(u), a + 1.1, b, y, y + 0.1, 0, 'needles'); B.use('metal'); B.jt = PLAIN; }

/** A clock with two faces: its drum, a rim round either dial; it stands on the bar of the squares, sits on an arm of the column or hangs on a stem under the roof. */
function clock(B, s) {
  const { u, v } = s, y = (s.y0 + s.y1) / 2, R = s.w / 2, r = R - 0.028, o = s.t / 2, n = 20, at = (q, k, d) => { const a = (2 * Math.PI * k) / n; return [u + d, y + q * Math.sin(a), v + q * Math.cos(a)]; };
  const I = B.p; I.grow(2 * (n + 1), 6 * n); const base = I.n; for (let k = 0; k <= n; k++) { const N = [0, Math.sin((2 * Math.PI * k) / n), Math.cos((2 * Math.PI * k) / n)]; B.v(at(R, k, -o), N, C.rim, [0, k]); B.v(at(R, k, o), N, C.rim, [1, k]); }
  for (let k = 0; k < n; k++) { const q = base + 2 * k; for (const j of [q, q + 1, q + 3, q, q + 3, q + 2]) I.idx[I.ni++] = j; }
  for (const e of [-1, 1]) for (let k = 0; k < n; k++) polyDir(B, [at(R, k, e * o), at(R, k + 1, e * o), at(r, k + 1, e * (o - 0.012)), at(r, k, e * (o - 0.012))], C.rim, [e, 0, 0]);
  for (const [F, key] of faces(u)) picture(B, F, v - r - 0.004, v + r + 0.004, y - r - 0.004, y + r + 0.004, o - 0.014, s[key]);
  B.use('metal'); B.jt = PLAIN; const { on, half = 0.2, post: c } = s;
  if (on === 'bar') { pipe(B, [[u, s.foot, v], [u, y - R + 0.01, v]], 0.035, C.rim, 6); B.box(u - 0.06, u + 0.06, s.foot, s.foot + 0.015, v - 0.1, v + 0.1, C.rim, 'xXzZY'); }
  else if (on === 'arm') for (const h of [-0.16, 0.16]) pipe(B, [[u, y + h, c - half], [u, y + h, v + Math.sqrt(R * R - h * h) - 0.01]], 0.022, C.bar, 5);
  else if (on === 'roof') pipe(B, [[u, y + R - 0.01, v], [u, 451.86, v]], 0.03, C.bar, 6);
}

/** A departure board: a blue cabinet, on either face the lit picture and the number of the track in its outer corner; the two of a place hang under one grey beam. */
function display(B, s, near) {
  const { u, v, y0, y1, side: k } = s, [a, b, o] = [v - s.w / 2, v + s.w / 2, s.t / 2], n = s.track; B.use('metal'); B.jt = PLAIN; B.box(u - o, u + o, y0, y1, a, b, C.box);
  if (!near) return;
  for (const [F] of faces(u)) { lit(B, F, a + 0.07, b - 0.07, y0 + 0.065, y1 - 0.065, o + 0.004, `track${n}`, [0.72, 0.72, 0.72]); const c = k < 0 ? a + 0.24 : b - 0.24; lit(B, F, c - 0.13, c + 0.13, y1 - 0.38, y1 - 0.12, o + 0.008, `v${n}`, [0.72, 0.72, 0.72]); }
  B.use('metal'); B.jt = PLAIN; const m = k < 0 ? b + s.gap : a - s.gap, [p, q] = k < 0 ? [a + 0.05, m] : [m, b - 0.05]; for (const e of [-1, 1]) B.box(u + e * 0.13 - 0.04, u + e * 0.13 + 0.04, 452, 452.24, p, q, C.bar, 'xXyYzZ');
  needles(B, u - 0.13, 452.238, p, q); for (const w of [a + 0.4, b - 0.3]) B.box(u - 0.16, u + 0.16, y1, 452, w - 0.03, w + 0.03, C.lamp, 'xXzZ');
}

/** Two loudspeakers under an arm across the platform: each a dark barrel that sounds to both ends. */
function speakers(B, { u, v, y, out, half }) {
  for (const k of [-1, 1]) {
    B.box(u - 0.035, u + 0.035, y, y + 0.08, Math.min(v + k * half, v + k * (out + 0.26)), Math.max(v + k * half, v + k * (out + 0.26)), C.bar); const w = v + k * out, h = y - 0.24; B.box(u - 0.02, u + 0.02, y - 0.08, y, w - 0.02, w + 0.02, C.bar, 'xXzZ');
    pipe(B, [-0.36, -0.2, 0, 0.2, 0.36].map((d) => [u + d, h, w]), [0.115, 0.165, 0.175, 0.165, 0.115], C.horn, 8);
    for (const e of [-1, 1]) polyDir(B, Array.from({ length: 8 }, (_, i) => [u + e * 0.3, h + 0.13 * Math.sin((i * Math.PI) / 4), w + 0.13 * Math.cos((i * Math.PI) / 4)]), C.mouth, [e, 0, 0]);
  }
}

/** Screens on a post under a gable: on its northern and its southern side two slim cabinets in a V, one leaning out to the west and one to the east; the screen looks down at whoever stands there. */
function screens(B, { u, v, y, half }) {
  for (const s of [-1, 1]) for (const k of [-1, 1]) {
    const at = (h, d, w) => [u + k * (0.05 + 0.36 * h + d), y + h, v + s * (half + w)], n = [k * 0.941, -0.339, 0], T = 0.16, H = 0.7, W = 0.42, face = (P, col, dir) => polyDir(B, P, col, dir);
    face([at(0, T, 0), at(0, T, W), at(H, T, W), at(H, T, 0)], C.box, n); face([at(0, 0, 0), at(0, 0, W), at(H, 0, W), at(H, 0, 0)], C.box, [-k, 0.3, 0]); face([at(0, 0, W), at(0, T, W), at(H, T, W), at(H, 0, W)], C.box, [0, 0, s]);
    face([at(0, 0, 0), at(0, T, 0), at(0, T, W), at(0, 0, W)], C.box, DOWN); face([at(H, 0, 0), at(H, T, 0), at(H, T, W), at(H, 0, W)], C.box, UP);
    const a = W / 2 - s * k * 0.17, b = W / 2 + s * k * 0.17; B.use('lit'); B.jt = 0; polyDir(B, [[0.03, a], [0.03, b], [H - 0.03, b], [H - 0.03, a]].map(([h, w]) => at(h, T + 0.004, w)), [0.7, 0.7, 0.7], n, [[1, 0], [0, 0], [0, 1], [1, 1]].map((e) => litAt('slim', ...e))); B.use('metal'); B.jt = PLAIN;
  }
}
