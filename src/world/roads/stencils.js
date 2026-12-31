// The painted signs of the streets as filled shapes: words and numbers in the tall bold face of the stencils, lane arrows, bicycles and the small arrows after them.
// Shapes and sizes from street photos of 2024 laid flat on the ground and from the mean of the aerial photo of 2023 over all places of a sign (pipeline/roads/SURVEY.md).
// All in the frame of one sign: u across (-0.5..0.5 of its width, + = right of who reads it), v along (0 = the end nearest the reader .. 1); lists of convex pieces.
import { ShapeUtils, Vector2 } from 'three';

// a piece of an ellipse, its shoulders a little fuller as in such lettering
const full = (v) => Math.sign(v) * Math.abs(v) ** 0.88;
const arc = (cx, cy, rx, ry, a, b, n = 7) => Array.from({ length: n + 1 }, (_, k) => { const t = ((a + ((b - a) * k) / n) * Math.PI) / 180; return [cx + rx * full(Math.cos(t)), cy + ry * full(Math.sin(t))]; });

/** A stroke of the pen along the points: the pen is an ellipse, `a` half its width across, `b` along; corners are mitred, ends cut straight half a pen beyond the last point. */
export function band(P, a, b) {
  const q = P.map(([x, y]) => [x / a, y / b]).filter((p, i, A) => !i || Math.hypot(p[0] - A[i - 1][0], p[1] - A[i - 1][1]) > 1e-6), n = q.length, loop = Math.hypot(q[0][0] - q[n - 1][0], q[0][1] - q[n - 1][1]) < 1e-6;
  const dir = (i) => { const dx = q[i + 1][0] - q[i][0], dy = q[i + 1][1] - q[i][1], l = Math.hypot(dx, dy); return [dx / l, dy / l]; }, L = [], R = [];
  for (let i = 0; i < n; i++) {
    const A = dir(i ? i - 1 : loop ? n - 2 : 0), B = dir(i < n - 1 ? i : loop ? 0 : n - 2), l = Math.hypot(A[0] + B[0], A[1] + B[1]) || 1, mx = -(A[1] + B[1]) / l, my = (A[0] + B[0]) / l;
    const k = 1 / Math.max(0.35, my * B[0] - mx * B[1]), e = loop ? 0 : i === 0 ? -1 : i === n - 1 ? 1 : 0, x = q[i][0] + e * A[0], y = q[i][1] + e * A[1];
    L.push([(x + mx * k) * a, (y + my * k) * b]); R.push([(x - mx * k) * a, (y - my * k) * b]);
  }
  return L.slice(1).map((p, i) => [R[i], R[i + 1], p, L[i]]);
}

// ------------------------------------------------------------------------------------------ letters
// The middle of the pen in a box from 0 to 1 both ways. An array of points is a stroke, { d: [from, to] } a slanting one whose ends are cut level
const BOWL = (y0, y1, x = 0.6) => arc(x, (y0 + y1) / 2, 1 - x, (y1 - y0) / 2, 90, -90, 5), RING = [...arc(0.5, 0.7, 0.5, 0.3, 180, 0), ...arc(0.5, 0.3, 0.5, 0.3, 0, -180), [0, 0.7]];
const P = [[0, 0], [0, 1], ...BOWL(0.5, 1), [0, 0.5]], C = [...arc(0.5, 0.72, 0.5, 0.28, -6, 180), ...arc(0.5, 0.28, 0.5, 0.28, 180, 366)];
const FONT = {
  A: [{ d: [[0.36, 1], [0, 0]] }, { d: [[0.64, 1], [1, 0]] }, [[0.3, 0.27], [0.7, 0.27]]],
  B: [[[0, 0], [0, 1], ...BOWL(0.54, 1, 0.56), [0, 0.54]], [[0.5, 0.54], ...BOWL(0, 0.54), [0, 0]]],
  C: [C],
  D: [[[0, 0], [0, 1], [0.5, 1], ...arc(0.5, 0.7, 0.5, 0.3, 90, 0), ...arc(0.5, 0.3, 0.5, 0.3, 0, -90), [0, 0], [0, 0.1]]],
  E: [[[1, 1], [0, 1], [0, 0], [1, 0]], [[0, 0.52], [0.8, 0.52]]],
  G: [[...C.slice(0, -1), [1, 0.44], [0.6, 0.44]]],
  H: [[[0, 0], [0, 1]], [[1, 0], [1, 1]], [[0, 0.52], [1, 0.52]]],
  I: [[[0.5, 0], [0.5, 1]]],
  K: [[[0, 0], [0, 1]], { d: [[1, 1], [0.1, 0.4]] }, { d: [[0.38, 0.62], [1, 0]] }],
  L: [[[0, 1], [0, 0], [1, 0]]],
  N: [[[0, 0], [0, 1]], [[1, 0], [1, 1]], { d: [[0, 1], [1, 0]] }],
  O: [RING],
  P: [P],
  R: [P, { d: [[0.62, 0.5], [1, 0]] }],
  S: [[...arc(0.5, 0.76, 0.5, 0.24, -8, 180), [0.1, 0.61], [0.9, 0.39], ...arc(0.5, 0.24, 0.5, 0.24, 0, -188)]],
  T: [[[0, 1], [1, 1]], [[0.5, 1], [0.5, 0]]],
  U: [[[0, 1], ...arc(0.5, 0.27, 0.5, 0.27, 180, 360), [1, 1]]],
  V: [{ d: [[0, 1], [0.5, 0]] }, { d: [[1, 1], [0.5, 0]] }],
  X: [{ d: [[0, 1], [1, 0]] }, { d: [[1, 1], [0, 0]] }],
  Y: [{ d: [[0, 1], [0.5, 0.4]] }, { d: [[1, 1], [0.5, 0.4]] }, [[0.5, 0.42], [0.5, 0]]],
  Z: [[[0, 1], [1, 1]], [[0, 0], [1, 0]], { d: [[1, 1], [0, 0]] }],
  0: [RING],
  2: [[...arc(0.5, 0.74, 0.5, 0.26, 188, 0), [0.93, 0.56], [0.04, 0.06]], [[0, 0], [1, 0]]],
  3: [[...arc(0.5, 0.74, 0.5, 0.26, 184, 0), ...arc(0.7, 0.67, 0.3, 0.13, 0, -90, 3), [0.5, 0.54]], [[0.5, 0.54], ...arc(0.7, 0.4, 0.3, 0.14, 90, 0, 3), ...arc(0.5, 0.27, 0.5, 0.27, 0, -184)]],
  // P under a round roof: the way into a car park
  '^': [[[0.1, 0], [0.1, 0.66], ...arc(0.5, 0.49, 0.36, 0.17, 90, -90), [0.1, 0.32]], arc(0.5, 0.8, 0.49, 0.2, 153, 27)],
};
/** Is there a shape for a painted word (for each of its letters), or for the sign entered under that name? */
export const canPaint = (word) => word === 'children' || [...word].every((c) => FONT[c]);

/** The pen of a word: its width across in widths of a letter, along in heights; the gap between two letters in widths. Digits keep their shape (one 0.257 of its height wide), what is left over is gap; unless they are the wide ones. */
const pen = (w, slim) => (/^\d+$/.test(w) ? [0.33, 0.15, slim && slim < 0.8 && w.length > 1 ? Math.max(0.1, (slim / 0.257 - w.length) / (w.length - 1)) : 0.18] : w === 'ZONE' ? [0.36, 0.135, 0.17] : w === '^' ? [0.27, 0.086, 0] : w === 'BUS' || w === 'TAXI' ? [0.27, 0.115, 0.36] : [0.29, 0.14, 0.3]);
/** The pieces of a word; slim: its width for one of its height. An I takes the room of its stroke only. */
export function word(text, slim = 0) {
  const [stem, bar, gap] = pen(text, slim), room = [...text].map((c) => (c === 'I' ? stem : 1)), w = 1 / (room.reduce((s, r) => s + r, 0) + gap * (text.length - 1)), out = [], a = stem / 2, b = bar / 2;
  let from = 0;
  [...text].forEach((c, i) => {
    const left = from - (c === 'I' ? (1 - stem) / 2 : 0), put = (p) => out.push(p.map(([x, y]) => [-0.5 + (left + x) * w, y]));
    from += room[i] + gap;
    for (const s of FONT[c]) {
      if (!s.d) { for (const p of band(s.map(([x, y]) => [a + x * (1 - stem), b + y * (1 - bar)]), a, b)) put(p); continue; }
      const [[x0, y0], [x1, y1]] = s.d, y = (v) => (v > 0 && v < 1 ? b + v * (1 - bar) : v), h = (a * Math.hypot((x1 - x0) / a, (y0 - y1) / b)) / ((y0 - y1) / b), x = (v) => h + v * (1 - 2 * h);      // (h: half the length of its level cut)
      put([[x(x0) - h, y(y0)], [x(x1) - h, y(y1)], [x(x1) + h, y(y1)], [x(x0) + h, y(y0)]]);
    }
  });
  return out;
}

// ------------------------------------------------------------------------------- lane arrows, in metres
const shift = (S, d) => S.map((p) => p.map(([u, v]) => [u + d, v])), flip = (S) => S.map((p) => p.map(([u, v]) => [-u, v]).reverse()), bar = (u, v0, v1, w) => [[u - w, v0], [u + w, v0], [u + w, v1], [u - w, v1]];
// white, 6.4 m: an open head of two bands with their ends cut off; a turn leans out of its lane, beside a straight one it is a small arrow low on the shaft
const ahead = (u) => [bar(u, 0.12, 5.4, 0.08), [[u, 6.62], [u, 5.45], [u + 0.23, 4.02], [u + 0.39, 4.08]], [[u, 6.62], [u - 0.39, 4.08], [u - 0.23, 4.02], [u, 5.45]]];
const right = [bar(-0.15, 0.12, 4.15, 0.08), [[-0.23, 4.15], [-0.07, 4.15], [0.42, 5.85], [0.26, 5.85]], [[0.47, 6.65], [0.29, 6.05], [0.255, 4], [0.42, 4]], [[0.47, 6.65], [-0.53, 5.57], [-0.24, 5.26], [0.32, 5.88]]];
const branch = [[[-0.05, 0.98], [0.02, 0.95], [0.84, 2.4], [0.7, 2.5]], [[0.94, 2.72], [0.15, 2.71], [0.15, 2.38], [0.8, 2.36]], [[0.94, 2.72], [0.72, 2.35], [0.57, 1.38], [0.745, 1.33]]];
// yellow, for buses, 2.7 m: a full head
const busAhead = [bar(0, -0.15, 1.85, 0.085), [[-0.3, 1.8], [0.3, 1.8], [0, 2.87]]];
const busRight = [[[-0.085, -0.46], [0.085, -0.46], [0.085, 1.45], [-0.085, 1.62]], [[-0.085, 1.62], [0.085, 1.45], [0.37, 1.88], [0.19, 2.08]], [[0, 2.42], [0.54, 1.6], [0.71, 2.63]]];
const busRightToo = [[[0.02, 0.86], [0.1, 0.72], [0.56, 1.18], [0.48, 1.33]], [[0.37, 1.48], [0.67, 1.02], [1.3, 1.78]]], busLeftToo = [[[0, 0.55], [0, 0.8], [-0.36, 1.1], [-0.5, 0.95]], [[-1, 1.72], [-0.69, 0.84], [-0.17, 1.2]]];
const ARROWS = [
  { S: ahead(0), R: right, L: flip(right), SR: [...ahead(-0.05), ...branch], SL: [...ahead(0.05), ...flip(branch)], RL: [...right, ...shift(flip(branch), -0.2)], LR: [...flip(right), ...shift(branch, 0.2)] },
  { S: busAhead, R: busRight, L: flip(busRight), SR: [...busAhead, ...busRightToo], SL: [...busAhead, ...busLeftToo] },
];
const LONG = [6.4, 2.7];
function arrow(code, yellow, wid) {
  const L = LONG[yellow], k = Math.min(1, wid / (yellow ? 0.8 : 0.9)) / wid;
  return ARROWS[yellow][code].map((p) => p.map(([u, v]) => [u * k, v / L]));
}

// ------------------------------------------------------------- bicycle and its small arrow, in metres
// It rides to the left, its wheels taller than wide like all that is painted for who comes along
const PEN = [0.023, 0.032], BIKE = [
  ...[-0.315, 0.315].map((u) => { const r = Array.from({ length: 10 }, (_, k) => [u + 0.172 * Math.sin((k * Math.PI) / 4.5), 0.29 + 0.26 * Math.cos((k * Math.PI) / 4.5)]); r[9] = r[0]; return r; }),
  [[-0.31, 0.28], [-0.12, 0.89]], [[-0.115, 0.905], [-0.02, 0.905]],                                          // fork, handlebar
  [[-0.15, 0.72], [0.23, 0.72]], [[-0.17, 0.61], [0.04, 0.29], [0.295, 0.29]],                                // top tube; down tube and chain stay
  [[0.05, 0.31], [0.265, 0.82]], [[0.25, 0.7], [0.31, 0.32]], [[0.21, 0.845], [0.325, 0.845]],                 // seat tube, seat stay, saddle
].flatMap((s) => band(s, ...PEN)).map((p) => p.map(([u, v]) => [u / 1.05, v]));
const turn = [[[-0.042, 0], [0.042, 0], [0.042, 0.68], [-0.042, 0.76]], [[-0.042, 0.76], [0.042, 0.68], [0.137, 0.845], [0.065, 0.935]], [[0, 1.03], [0.2, 0.75], [0.255, 1.142]]];
const go = [bar(0, 0.03, 0.68, 0.037), [[-0.117, 0.655], [0.117, 0.655], [0, 0.965]]], side = [[[0.02, 0.2], [0.18, 0.35], [0.13, 0.42], [0.02, 0.31]], [[0.07, 0.5], [0.24, 0.28], [0.35, 0.56]]], half = turn.map((p) => p.map(([u, v]) => [u * 0.8, v * 0.8]));
const SMALL = { barrow: go, barrowR: turn, barrowL: flip(turn), barrowSR: [...go, ...side], barrowSL: [...go, ...flip(side)], barrowLR: [...half, ...flip(half)] };
for (const k of Object.keys(SMALL)) SMALL[k] = SMALL[k].map((p) => p.map(([u, v]) => [u / 0.34, v]));

// ------------------------------------------------------ the sign of the charging bays, in metres
// A car from the side with its wheels towards the lane, behind it a plug: 1.69 by 0.73 m, off a street photo of 2024 laid flat (Rue de l'Industrie)
const wheel = (u) => Array.from({ length: 6 }, (_, k) => [u - 0.135 * Math.cos((k * Math.PI) / 5), -0.14 - 0.135 * Math.sin((k * Math.PI) / 5)]);
const CHARGE = [
  ...band([[-0.545, 0.11], ...wheel(-0.41), ...wheel(0.42), [0.73, -0.13], [0.72, 0.03], [0.45, 0.19], [0.2, 0.32], [-0.02, 0.385], [-0.43, 0.385], [-0.545, 0.11]], 0.035, 0.033),
  [[-0.62, -0.03], [-0.575, -0.03], [-0.575, 0.03], [-0.62, 0.03]], [[-0.62, -0.05], [-0.62, 0.05], [-0.68, 0.1], [-0.8, 0.1], [-0.8, -0.1], [-0.68, -0.1]],                    // cable, plug
  ...[-1, 1].map((s) => [[-0.92, s * 0.03], [-0.8, s * 0.03], [-0.8, s * 0.075], [-0.92, s * 0.075]]),                                                                         // its prongs
].map((p) => p.map(([u, v]) => [(u + 0.0775) / 1.69, (v + 0.308) / 0.73]));

// ------------------------------------------------------- the warning triangle before a school, in metres
// 1.23, 2.6 m wide and 6.1 m long, behind the word ECOLE: a red rim round white in which two children and the ground under them are left out, so the road shows
const CHILDREN = [
  -55, 50, -55, 62, -47, 63, -43, 72, -41, 95, -36, 116, -32, 160, -36, 174, -44, 166, -40, 186, -34, 232, -38, 256, -34, 263, -22, 262, -23, 237, -13, 216,
  -8, 168, -12, 164, -18, 198, -21, 185, -21, 162, -12, 116, -5, 113, -5, 86, -9, 86, -11, 102, -30, 107, -35, 90, -37, 63, -5, 63, 0, 72, 2, 95,
  1, 130, 6, 174, 4, 223, -3, 213, -17, 245, -15, 255, -3, 236, 4, 289, -5, 304, -5, 325, 6, 334, 12, 330, 16, 307, 14, 286, 24, 280, 28, 269,
  34, 230, 43, 238, 50, 205, 35, 160, 49, 133, 54, 117, 53, 85, 45, 85, 45, 110, 24, 158, 19, 160, 12, 130, 12, 63, 57, 62, 57, 50], UNDER_ARM = [23, 252, 27, 239, 29, 225, 26, 230, 24, 241];
/** Triangles of a shape with holes. */
function cutOut(shape, holes = []) {
  const all = [shape, ...holes].flat(), of = (P) => P.map((p) => new Vector2(...p));
  return ShapeUtils.triangulateShape(of(shape), holes.map(of)).map((t) => t.map((i) => all[i]));
}
function children() {
  const at = (A) => A.flatMap((a, i) => (i % 2 ? [] : [[a / 254, A[i + 1] / 600]])), rim = [[-0.5, 0], [0.5, 0], [0, 1]], inner = [[-0.4, 0.055], [0.4, 0.055], [0, 0.89]], big = (P) => P.map(([u, v]) => [u * 2.6, v * 6.1]);
  const red = rim.flatMap((p, i) => { const j = (i + 1) % 3; return [[p, rim[j], inner[j]], [p, inner[j], inner[i]]].flatMap((t) => cutOut(big(t))); });
  for (const p of red) p.paint = 'signRed';
  return [...red, ...cutOut(big(inner), [big(at(CHILDREN))]), ...cutOut(big(at(UNDER_ARM)))].map((p) => Object.assign(p.map(([u, v]) => [u / 2.6, v / 6.1]), { paint: p.paint }));
}

/** 6.31, the edge of a raised crossing: `n` columns in two rows of squares, every other one white; the far row starts with one if `first` is 0. */
export function chequers(n, first) {
  const out = [];
  for (let k = 0; k < n; k++) for (const row of [0, 1]) {
    if ((k + row + first) % 2) continue;
    const u0 = k / n - 0.5, u1 = (k + 1) / n - 0.5, v0 = row ? 0 : 0.5;
    out.push([[u0, v0], [u1, v0], [u1, v0 + 0.5], [u0, v0 + 0.5]]);
  }
  return out;
}

const known = new Map();
/** The pieces of a painted sign: `type` as in markings.json, yellow or not, its width and length in metres (arrows and digits keep their proportions). A piece with a `paint` has a colour of its own. */
export function stencil(type, yellow, wid, len = 0) {
  const key = type.startsWith('arrow') ? `${type} ${yellow ? 1 : 0} ${wid}` : /^\d/.test(type) ? `${type} ${wid} ${len}` : type; let s = known.get(key);
  if (s) return s;
  if (type.startsWith('arrow')) s = arrow(type.slice(5), yellow ? 1 : 0, wid);
  else if (type.startsWith('cheq')) s = chequers(parseInt(type.slice(4), 10), type.endsWith('b') ? 1 : 0);
  else if (type === 'bike') s = BIKE;
  else if (type === 'children') s = children();
  else if (type === 'charge') s = CHARGE;
  else if (type === 'tooth') s = [[[-0.5, 0], [0.5, 0], [0, 1]]];
  else if (type === 'tri') s = [...band([[-0.4, 0.94], [0, 0.06], [0.4, 0.94]], 0.1, 0.0275), ...band([[-0.4, 0.94], [0.4, 0.94]], 0.1, 0.06)];      // 6.10, the outline of a give-way sign
  else if (SMALL[type]) s = SMALL[type];
  else s = canPaint(type) ? word(type, len && wid / len) : [];
  known.set(key, s); return s;
}
