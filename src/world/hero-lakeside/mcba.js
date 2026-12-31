// MCBA — Musée cantonal des Beaux-Arts (Barozzi Veiga, 2019), Plateforme 10, west of Lausanne station, with the gable of the engine shed of 1911 that was kept on its railway side. Node-safe.
// Owner: hero-lakeside agent. Measured anew for w30 (test/mcba.test.js).
// Axes: a along the tracks to the east (19° from +x), b across to the south, from the south-west corner; heights over G, the level of the square before the front.
//   - laser survey of April 2025: end walls, fins (84 at 1.7495 m, the first and the last are the end walls), entrance box, edge of the roof, north lights, shed (roof, coping, gable, side walls),
//   - free photographs of 2019 to 2024, whose cameras were fitted to the fins and corners (rms 0.4 to 1.8 px): openings, their bays and heights, portal, doors, tall window, letters, the shed's front,
//   - aerial photograph of 2023: the paved strips that lead over the gravel to doors, colours of the roof.
// Not seen on any picture and taken from what stands beside it: the windows of the bays 20, 40, 50 and 51 (the rest of their rows is known), the door in bay 64 and the one in bay 2 (a paved strip
// leads to each), the west side of the shed (as its east side), the wall that closes the portal inside. Unknown and left blank: bays 65 to 68 and 75 at the ground.
// The museum writes its name in letters some of which stand mirrored or on their heads; that is its mark, so the letters here are plain ones of the same size at the same place.
import earcut from 'earcut';
import { hex, mul, mix, rnd, localFrame } from './kit.js';

const C = {
  brick: hex('#a19c90'), finA: hex('#aba69a'), finB: hex('#a49f91'), farN: hex('#868278'), bay: hex('#9b9387'),
  concrete: hex('#aca89e'), box: hex('#908c84'), inside: hex('#7a5f38'), dark: hex('#211f1c'), sheet: hex('#3b3d3f'), step: hex('#66645e'), lamp: hex('#fff3dc'),
  glass: hex('#5f6d6c'), slot: hex('#6e5f50'), slotUp: hex('#85786a'), pale: hex('#8b9aa0'), round: hex('#a9bbc3'), frame: hex('#a39a8b'), plate: hex('#2f2f2e'), stone: hex('#a29a8c'),
  deck: hex('#a2a4a6'), edge: hex('#a7a5a0'), pit: hex('#7d8186'), violet: hex('#878c9c'), beige: hex('#96958f'), strip: hex('#8d95a4'), back: hex('#4a4850'), pane: hex('#434a56'), upstand: hex('#a2a8a7'),
  render: hex('#afaea7'), quoin: hex('#b3a583'), rock: hex('#a8a49b'), arch: hex('#bbb9b3'), zinc: hex('#a6b0b5'), blue: hex('#2c4a6c'), white: hex('#e4e2dc'), side: hex('#9b978c'), lintel: hex('#a09a8b'), bar: hex('#b7bcbd'), fine: hex('#a5a698'),
  tiles: hex('#7e7f83'), groove: hex('#6f6c66'), letter: hex('#e2e1dc'),
};
// Light on a fin's side, of that on its front: at the edge and at the wall (six photographs of overcast days and of the shade; in the slots of 1.5 by 1.45 m half the sky is missing, and the picture shows it stronger).
const SIDE = [0.6, 0.45], warm = (c, k) => [c[0] * k * 1.05, c[1] * k * 0.99, c[2] * k * 0.88];
const G = 447.05, FOOT = -1.3;
/** Fins: number i (0 and 83: the end walls) stands with its middle at fin(i); bay i lies between fin i and fin i + 1. */
export const fin = (i) => 0.65 + 1.7495 * i;
/** Measured plan (metres) and heights over G. */
export const MCBA = {
  g: G, a0: 0.3, a1: 146.2, front: -21.95, wall: -20.5, south: 0, top: 22.22, fins: 84, half: 0.125, plinth: 1,
  /** [first bay, last bay, foot, head, kind]: open from fin to fin */
  openings: [
    [17, 21, 1.05, 3.05, 'window'], [22, 26, 6.52, 10.95, 'window'], [40, 43, 6.52, 10.95, 'window'], [58, 61, 6.52, 10.95, 'window'], [34, 37, 12.92, 18.36, 'window'], [50, 53, 12.92, 18.36, 'window'],
    [29, 36, 0.04, 4.53, 'shop'], [37, 37, 0.04, 4.53, 'door'], [40, 43, 0.04, 4.53, 'shop'], [58, 62, 0.04, 4.53, 'shop'], [64, 64, 0.04, 4.53, 'door'], [69, 70, 0.04, 4.53, 'shop'], [71, 71, 0.04, 4.53, 'door'], [73, 73, 0.04, 4.53, 'door'], [74, 74, 0.04, 4.53, 'shop'],
    [2, 2, 0.04, 4.5, 'sheet'], [56, 56, 0.04, 4.5, 'sheet'], [14, 15, 0, 3.14, 'gate'], [76, 78, 0, 4.41, 'gate'], [48, 53, 0, 4.53, 'box'],
  ],
  /** the entrance: concrete box before the front, open to the north */
  box: { a0: 84.35, a1: 95.45, front: -26, back: -18.5, top: 5.05, head: 4.53, side: 0.45, door: [-19.34, -18.1, 2.6] },
  /** frames of concrete between fins and flush with them: first and last fin, underside and top of the lintel, how far in the opening ends */
  gates: [{ i0: 14, i1: 16, head: 3.14, top: 3.44, back: -19.8 }, { i0: 76, i1: 79, head: 4.41, top: 4.82, back: -18.9 }],
  /** the tall window, flush with the front of the fins 11 to 14 */
  tall: { i0: 11, i1: 14, y0: 5.97, y1: 16.4, bar: 9.74 },
  /** lamps in the gravel along the front, low domes of dark metal: how far before it, [first, last, how many] in a row (photographs of 2019; west of a 37 and at 98.4 after the rhythm; none on the paved strip to the small door) */
  lamps: { b: -25.87, rows: [[7.6, 22.7, 4], [32.75, 78, 10], [98.35, 133.9, 8]] },
  /** flat roof inside its edge: level, breadth of the edge on the four sides */
  roof: { deck: 20.22, n: -19.65, s: -1, w: 1.2, e: 145.35 },
  /** open yard for the machines under the first field of the roof (laser: floor 2.4 m under the rest) */
  pit: { a0: 4.5, a1: 25.2, b0: -19.65, b1: -1.0, y: 17.9 },
  /** north lights: seven rows, upper edge of row k at last + step k; the pane rises from `low` to `high`, a cap `cap` broad lies level behind it; between the rows a gutter; fields along a with the breadth of a pane */
  lights: { rows: 7, last: -18.21, step: 2.64, run: 1.62, cap: 0.26, low: 21.1, high: 22.17, gutter: 20.47, fields: [[29.15, 77.75, 3.65], [84.6, 95.3, 2.6], [102.4, 140.95, 3.65]], small: [[79.9, 81.9], [98.3, 100.3], [142.7, 144.8]] },
  /** the shed of 1911: side walls, gable, roof (height at a = 90 and slope of either side), coping, round window */
  shed: { a0: 78.73, a1: 101.03, gable: [78.62, 101.2], b: 10.62, tiles: 9.75, west: [15.548, 0.6013], east: [15.441, -0.605], eave: [78.27, 101.43], over: 0.61, coping: [9.95, 10.87], knee: [[78, 79.04], [100.95, 101.85]], peak: [88.62, 91.24], arch: { a: 89.93, y: 6.22, r: 4.98 }, windows: [[1.55, 5.38], [6.1, 9.92]] },
  /** the shed's outline on the east wall: (distance from the south corner, height) */
  outline: [[9.93, 0], [9.93, 8.14], [11.41, 8.15], [14.21, 9.82], [14.2, 10.5], [15.04, 10.61], [15.87, 10.47], [15.87, 9.8], [18.65, 8.15], [20.17, 8.13], [20.17, 0]],
  /** words on the south wall: text, from, to; foot and head of the letters */
  words: [['MUSÉE', 112.98, 118.67], ['CANTONAL', 119.2, 128.7], ['DES', 129.2, 132.5], ['BEAUX-ARTS', 133.1, 144.1]], letters: [18.9, 20.23],
};
/** Height at which fin i begins over the ground: [from, to] pieces, others stand on it. */
const pieces = (i) => {
  const T = MCBA.tall, on = i >= 48 && i <= 54 ? MCBA.box.top : i === 15 ? MCBA.gates[0].top : i === 77 || i === 78 ? MCBA.gates[1].top : FOOT;
  return i > T.i0 && i < T.i1 ? [[FOOT, T.y0], [T.y1, MCBA.top]] : [[on, MCBA.top]];
};

// plain capitals as strokes in a field 1 high: breadth, strokes [x0, y0, x1, y1] …
const LETTER = {
  A: [0.78, [0, 0, 0.39, 1], [0.39, 1, 0.78, 0], [0.16, 0.34, 0.62, 0.34]], B: [0.62, [0, 0, 0, 1], [0, 1, 0.42, 1], [0.42, 1, 0.56, 0.86], [0.56, 0.86, 0.56, 0.66], [0.56, 0.66, 0.44, 0.53], [0, 0.53, 0.44, 0.53], [0.44, 0.53, 0.62, 0.38], [0.62, 0.38, 0.62, 0.15], [0.62, 0.15, 0.46, 0], [0.46, 0, 0, 0]],
  C: [0.68, [0.68, 0.8, 0.5, 1], [0.5, 1, 0.18, 1], [0.18, 1, 0, 0.78], [0, 0.78, 0, 0.22], [0, 0.22, 0.18, 0], [0.18, 0, 0.5, 0], [0.5, 0, 0.68, 0.2]], D: [0.66, [0, 0, 0, 1], [0, 1, 0.42, 1], [0.42, 1, 0.66, 0.74], [0.66, 0.74, 0.66, 0.26], [0.66, 0.26, 0.42, 0], [0.42, 0, 0, 0]],
  E: [0.56, [0, 0, 0, 1], [0, 1, 0.56, 1], [0, 0.52, 0.5, 0.52], [0, 0, 0.56, 0]], L: [0.52, [0, 1, 0, 0], [0, 0, 0.52, 0]], M: [0.82, [0, 0, 0, 1], [0, 1, 0.41, 0.2], [0.41, 0.2, 0.82, 1], [0.82, 1, 0.82, 0]], N: [0.66, [0, 0, 0, 1], [0, 1, 0.66, 0], [0.66, 0, 0.66, 1]],
  O: [0.74, [0.2, 0, 0, 0.24], [0, 0.24, 0, 0.76], [0, 0.76, 0.2, 1], [0.2, 1, 0.54, 1], [0.54, 1, 0.74, 0.76], [0.74, 0.76, 0.74, 0.24], [0.74, 0.24, 0.54, 0], [0.54, 0, 0.2, 0]], R: [0.62, [0, 0, 0, 1], [0, 1, 0.44, 1], [0.44, 1, 0.6, 0.86], [0.6, 0.86, 0.6, 0.62], [0.6, 0.62, 0.44, 0.48], [0.44, 0.48, 0, 0.48], [0.34, 0.48, 0.62, 0]],
  S: [0.62, [0.6, 0.82, 0.44, 1], [0.44, 1, 0.16, 1], [0.16, 1, 0.02, 0.84], [0.02, 0.84, 0.02, 0.66], [0.02, 0.66, 0.6, 0.38], [0.6, 0.38, 0.6, 0.16], [0.6, 0.16, 0.44, 0], [0.44, 0, 0.16, 0], [0.16, 0, 0, 0.18]], T: [0.62, [0.31, 0, 0.31, 1], [0, 1, 0.62, 1]],
  U: [0.64, [0, 1, 0, 0.24], [0, 0.24, 0.18, 0], [0.18, 0, 0.46, 0], [0.46, 0, 0.64, 0.24], [0.64, 0.24, 0.64, 1]], X: [0.68, [0, 0, 0.68, 1], [0, 1, 0.68, 0]], '-': [0.3, [0, 0.42, 0.3, 0.42]],
};
LETTER['É'] = [...LETTER.E, [0.24, 1.16, 0.4, 1.3]];
/** A word in raised letters on a front: strokes as flat bars at w, between u0 and u1, y0 and y1; between two letters a gap of 0.15 m (`gap`: from the middle of one stroke to that of the next). */
function word(F, text, u0, u1, y0, y1, w, thick, mat, col) {
  const h = y1 - y0 - thick, gap = thick + 0.15, total = [...text].reduce((t, c) => t + LETTER[c][0], 0), sx = (u1 - u0 - thick - gap * (text.length - 1)) / total; let u = u0 + thick / 2; const y = y0 + thick / 2, e = thick / 2;
  for (const c of text) {
    const [breadth, ...S] = LETTER[c];
    for (const [x0, v0, x1, v1] of S) { const p = [u + x0 * sx, y + v0 * h], q = [u + x1 * sx, y + v1 * h], l = Math.hypot(q[0] - p[0], q[1] - p[1]), tx = ((q[0] - p[0]) / l) * e, ty = ((q[1] - p[1]) / l) * e, k = Math.abs(tx) < 1e-6 || Math.abs(ty) < 1e-6 ? 1 : 0.4; F.poly(mat, [[p[0] - k * tx - ty, p[1] - k * ty + tx, w], [q[0] + k * tx - ty, q[1] + k * ty + tx, w], [q[0] + k * tx + ty, q[1] + k * ty - tx, w], [p[0] - k * tx + ty, p[1] - k * ty - tx, w]], col); }
    u += breadth * sx + gap;
  }
}

export function buildMcba(kit, site, lod) {
  const near = lod === 'near', M = MCBA, LF = localFrame(site.frame.ox, site.frame.oz, site.frame.deg);
  /** a front from (a0, b0) to (a1, b1), its outside towards (na, nb); heights over G */
  const fac = (a0, b0, a1, b1, na, nb) => kit.frame(LF.W(a0, b0), LF.W(a1, b1), LF.D(na, nb), G);
  const smooth = (fn) => { const s = kit.uvConst; kit.uvConst = [0.37, 0.61]; fn(); kit.uvConst = s; };
  const level = (mat, a0, b0, a1, b1, y, col, dir = 1) => kit.flat(mat, [[a0, b0], [a1, b0], [a1, b1], [a0, b1]].map(([a, b]) => LF.W(a, b)), G + y, col, dir);
  /**
   * A piece of wall between two plan points of a front, each [u, w, metres from an upright joint], from y0 to y1; col: one colour or one for either end. The bricks (PBR.brick.bond) are laid from those
   * joints and by the height alone, so that the courses run round every corner, a fin is one brick broad and a bay six.
   */
  const laid = (mat, F, p, q, y0, y1, col, n = F.n) => {
    const c = Array.isArray(col[0]) ? col : [col, col], v = [[p, y0, c[0]], [q, y0, c[1]], [q, y1, c[1]], [p, y1, c[0]]];
    for (const t of [[0, 1, 2], [0, 2, 3]]) kit.tri(mat, ...t.map((i) => F.P(v[i][0][0], v[i][1], v[i][0][1])), t.map((i) => v[i][2]), n, null, t.map((i) => [v[i][0][2], v[i][1]]));
  };
  const env = { kit, M, LF, fac, smooth, level, laid, near, N: fac(0, M.wall, 200, M.wall, 0, -1), D: M.wall - M.front };

  front(env); entrance(env); if (near) { gates(env); tallWindow(env); }
  walls(env); roof(env); shed(env);
}

/** The north front: the wall between the fins with its openings, the fins, the step under them. */
function front({ kit, LF, M, smooth, level, laid, near, N, D }) {
  // the wall, one column for every run of bays that are open at the same heights (the columns meet behind fins)
  const holes = Array.from({ length: M.fins - 1 }, (_, i) => M.openings.filter((o) => i >= o[0] && i <= o[1]).sort((p, q) => p[2] - q[2])), same = (i, j) => holes[i].length === holes[j].length && holes[i].every((o, k) => o === holes[j][k]);
  for (let i = 0; i < holes.length;) {
    let j = i; while (j + 1 < holes.length && (near ? same(i, j + 1) : true)) j++;
    const u0 = fin(i), u1 = fin(j + 1); let y = FOOT;
    for (const [, , y0, y1] of [...(near ? holes[i] : []), [0, 0, M.top, M.top]]) {
      if (y < M.plinth && y0 > y + 0.01) smooth(() => N.rect('marble', u0, u1, y, Math.min(y0, M.plinth), 0, near ? mul(C.concrete, 0.86) : mul(C.concrete, 0.72)));
      if (y0 > M.plinth) laid('brick', N, [u0, 0, -M.half], [u1, 0, u1 - u0 - M.half], Math.max(y, M.plinth), y0, near ? C.bay : C.farN);
      y = y1;
    }
    i = j + 1;
  }
  for (const o of M.openings) if (near) glazing({ M, smooth, N }, o); else if (o[3] - o[2] > 3 && o[4] !== 'sheet' && o[4] !== 'gate' && o[4] !== 'box') N.rect('glass', fin(o[0]), fin(o[1] + 1), o[2], o[3], 0.02, mul(C.glass, 0.6));
  // the fins; those in front of nothing but wall go down to the ground with a foot of smooth concrete
  for (let i = 1; i < M.fins - 1; i++) for (const [y0, y1] of near ? pieces(i) : [[pieces(i)[0][0], M.top]]) {
    const u = fin(i), a = u - M.half, b = u + M.half, col = rnd(i, 3) < 0.5 ? C.finA : C.finB, yb = Math.max(y0, y0 < 0 ? M.plinth : y0);
    const face = [[a, D, 0.006], [b, D, 0.244]]; if (!near) { laid('brick', N, ...face, y0, y1, mul(C.finA, 0.97)); continue; }
    const side = (mat, y2, y3, c) => { laid(mat, N, ...face, y2, y3, c); for (const [e, s] of [[a, -1], [b, 1]]) laid(mat, N, [e, D, 0.125], [e, -0.12, D + 0.245], y2, y3, [mul(c, SIDE[0]), warm(c, SIDE[1])], N.t.map((v) => v * s)); };
    if (y0 < 0) smooth(() => side('marble', y0, M.plinth, C.concrete)); side('brick', yb, y1, col);
    if (y1 === M.top) smooth(() => level('marble', a, M.front, b, M.wall, y1, C.edge));
  }
  if (near) smooth(() => {
    level('marble', M.a0 + 0.3, M.front, M.box.a0, M.wall, 0.04, C.step); level('marble', M.box.a1, M.front, M.a1 - 0.3, M.wall, 0.04, C.step);
    for (const [a0, a1, n] of M.lamps.rows) for (let i = 0; i < n; i++) dome(kit, LF, a0 + ((a1 - a0) * i) / (n - 1), M.lamps.b);
    for (const i of [1, 5]) level('metal', fin(i) + M.half, M.front + 0.05, fin(i + 1) - M.half, M.wall, 0.055, C.plate);           // two bays with a dark grating instead of the step (aerial)
  });
}

/** A low lamp in the ground, eight-sided, 25 cm across and 9 cm high. */
function dome(kit, LF, a, b) {
  const at = (r, y, k) => { const t = ((k + 0.5) * Math.PI) / 4, [x, z] = LF.W(a + r * Math.cos(t), b + r * Math.sin(t)); return [x, G + y, z]; }, ring = Array.from({ length: 8 }, (_, k) => k);
  for (const k of ring) { const p = at(1, 0, k), q = at(1, 0, k + 1), m = at(0, 0, 0); kit.quad('metal', at(0.125, -0.03, k), at(0.125, -0.03, k + 1), at(0.075, 0.085, k + 1), at(0.075, 0.085, k), C.sheet, [p[0] + q[0] - 2 * m[0], 1.2, p[2] + q[2] - 2 * m[2]]); }
  kit.poly('metal', ring.map((k) => at(0.075, 0.085, k)), C.sheet, [0, 1, 0]);
}

/** What fills an opening of the front: one pane, sill and lintel behind all fins of the row, a pair of upright frames in every bay. */
function glazing({ M, smooth, N }, [i0, i1, y0, y1, kind]) {
  if (kind === 'gate' || kind === 'box') return;
  const u0 = fin(i0), u1 = fin(i1 + 1), d = -0.12, w = -0.03, up = y1 - 0.07, low = kind === 'window' ? y0 + 0.07 : 0.16;
  smooth(() => {
    N.poly('metal', [[u0, y1, 0], [u1, y1, 0], [u1, y1, d], [u0, y1, d]], C.plate); N.rect('metal', u0, u1, up, y1, w, C.plate);                                                                   // the plate that carries the wall over it
    if (kind === 'sheet') { N.rect('metal', u0, u1, y0, up, w - 0.02, C.sheet); N.rect('metal', u0, u1, 2.2, 2.23, w - 0.012, C.dark); return; }
    if (kind === 'window') { N.rect('marble', u0, u1, y0, low, 0.04, C.stone); N.poly('marble', [[u0, low, d], [u1, low, d], [u1, low, 0.04], [u0, low, 0.04]], C.stone); }
    else { N.rect('metal', u0, u1, y0, low, w, C.frame); N.poly('metal', [[u0, low, d], [u1, low, d], [u1, low, w], [u0, low, w]], C.frame); }
    N.rect('glass', u0, u1, low, up, d, y0 > 6 ? C.slotUp : C.slot);
    for (let i = i0; i <= i1; i++) {
      const a = fin(i) + M.half, b = fin(i + 1) - M.half;
      for (const [p, q] of [[a, a + 0.05], [b, b - 0.05]]) { N.rect('metal', Math.min(p, q), Math.max(p, q), low, up, w, C.frame); N.poly('metal', [[q, low, d], [q, low, w], [q, up, w], [q, up, d]], C.frame); }
      if (kind !== 'door') continue;
      N.rect('metal', a + 0.05, b - 0.05, 2.18, 2.32, w, C.frame); N.poly('metal', [[a, 2.18, d], [b, 2.18, d], [b, 2.18, w], [a, 2.18, w]], C.frame); N.rect('metal', a + 0.05, a + 0.13, low, 2.18, w + 0.002, C.frame); N.rect('metal', b - 0.13, b - 0.05, low, 2.18, w + 0.002, C.frame); N.box('metal', b - 0.12, b - 0.08, 0.95, 1.25, w, w + 0.06, C.plate, false, false, false);
    }
  });
}

/** The entrance: a box of smooth concrete, dark towards its back, small lamps along three sides of its ceiling. */
function entrance({ kit, M, LF, fac, smooth, level, near }) {
  const B = M.box, F = fac(0, B.front, 200, B.front, 0, -1), a = B.a0 + B.side, b = B.a1 - B.side, P = (u, y, v) => { const [x, z] = LF.W(u, v); return [x, G + y, z]; };
  smooth(() => {
    F.rect('marble', B.a0, B.a1, B.head, B.top, 0, C.concrete); F.rect('marble', B.a0, a, FOOT, B.head, 0, C.concrete); F.rect('marble', b, B.a1, FOOT, B.head, 0, C.concrete);
    fac(B.a0, M.wall, B.a0, B.front, -1, 0).rect('marble', 0, M.wall - B.front, FOOT, B.top, 0, C.box); fac(B.a1, M.wall, B.a1, B.front, 1, 0).rect('marble', 0, M.wall - B.front, FOOT, B.top, 0, C.box); level('marble', B.a0, B.front, B.a1, M.wall, B.top, C.edge);
    if (!near) { F.rect('marble', a, b, 0, B.head, -0.6, mul(C.inside, 0.35)); return; }
    // inside: every corner has the shade of its place, the more the deeper it lies, in the warm light of the lamps
    const at = (y, v) => { const t = (v - B.front) / (B.back - B.front); return mul(mix(C.box, C.inside, Math.min(1, 1.4 * t)), (1 - 0.62 * t) * (y > 2 ? 1 - 0.18 * t : 1)); }, quad = (p, n, k) => { const c = p.map(([, y, v]) => mul(at(y, v), k)), q = p.map((e) => P(...e)); kit.tri('marble', q[0], q[1], q[2], [c[0], c[1], c[2]], n); kit.tri('marble', q[0], q[2], q[3], [c[0], c[2], c[3]], n); };
    const W = LF.D(1, 0), E = LF.D(-1, 0), S = LF.D(0, -1), mid = (B.front + B.back) / 2;
    for (const [v0, v1] of [[B.front, mid], [mid, B.back]]) { quad([[a, 0, v0], [a, 0, v1], [a, B.head, v1], [a, B.head, v0]], [W[0], 0, W[1]], 0.85); quad([[b, 0, v0], [b, 0, v1], [b, B.head, v1], [b, B.head, v0]], [E[0], 0, E[1]], 0.85); quad([[a, B.head, v0], [b, B.head, v0], [b, B.head, v1], [a, B.head, v1]], [0, -1, 0], 0.35); quad([[a, 0.03, v0], [b, 0.03, v0], [b, 0.03, v1], [a, 0.03, v1]], [0, 1, 0], 0.6); }
    quad([[a, 0, B.back], [b, 0, B.back], [b, B.head, B.back], [a, B.head, B.back]], [S[0], 0, S[1]], 1.1);
    const [d0, d1, dh] = B.door, side = fac(a, 0, a, -100, 1, 0); side.rect('metal', -d1, -d0, 0.03, dh, 0.012, C.dark); side.rect('metal', -d1 + 0.12, -d0 - 0.12, 0.1, dh - 0.1, 0.024, C.sheet);
    for (let k = 0; k < 6; k++) for (const [u, v] of k < 4 ? [[86.7, -21.9 - 1.3 * k], [93.1, -21.9 - 1.3 * k], [86.7 + 1.28 * k, -20.5]] : [[86.7 + 1.28 * k, -20.5]]) level('marble', u - 0.07, v - 0.07, u + 0.07, v + 0.07, B.head - 0.012, C.lamp, -1);
  });
}

/** Portal in the east and small door in the west: a lintel of concrete between two fins, smooth cheeks, something dark inside. */
function gates({ M, smooth, level, N, D }) {
  smooth(() => {
    for (const { i0, i1, head, top, back } of M.gates) {
      const a = fin(i0) + M.half, b = fin(i1) - M.half, w = back - M.wall, big = head > 4, e = big ? 0 : M.half;
      N.rect('marble', a - 2 * M.half + e, b + 2 * M.half - e, head, top, D + 0.006, C.concrete); level('marble', a, M.front, b, M.wall, top, C.concrete); level('marble', a, M.front, b, back, head, mul(C.concrete, 0.6), -1);
      for (const [u, s] of [[a, 1], [b, -1]]) { const c = [C.concrete, mul(C.concrete, 0.4)]; N.poly('marble', [[u + 0.006 * s, FOOT, D], [u + 0.006 * s, FOOT, 0], [u + 0.006 * s, head, 0], [u + 0.006 * s, head, D]], c[0]); N.poly('marble', [[u + 0.006 * s, FOOT, 0], [u + 0.006 * s, FOOT, -w], [u + 0.006 * s, head, -w], [u + 0.006 * s, head, 0]], c[1]); }
      if (big) for (const [u0, u1] of [[a - 2 * M.half, a], [b, b + 2 * M.half]]) N.rect('marble', u0, u1, M.plinth, head, D + 0.006, C.concrete);
      N.rect('metal', a, b, 0, head, -w, mul(C.sheet, big ? 0.55 : 0.9)); if (big) for (const u of [1, 2, 3].map((k) => a + ((b - a) * k) / 4)) N.rect('metal', u - 0.03, u + 0.03, 0, head, -w + 0.01, C.dark);
    }
  });
}

/** The tall window between the fins 11 and 14, flush with them: three panes, a bar across. */
function tallWindow({ M, smooth, level, N, D }) {
  const T = M.tall, a = fin(T.i0) + M.half, b = fin(T.i1) - M.half, w = D - 0.03;
  smooth(() => {
    N.rect('glass', a, b, T.y0 + 0.1, T.y1 - 0.06, D - 0.1, C.pale); level('marble', a, M.front, b, M.wall, T.y0, mul(C.concrete, 0.7), -1); level('marble', a, M.front, b, M.wall, T.y1, C.concrete);
    N.box('marble', a, b, T.y0, T.y0 + 0.1, D - 0.1, D + 0.03, C.stone, false, false); N.box('metal', a, b, T.y1 - 0.06, T.y1, D - 0.1, w + 0.02, C.frame, false, true, false); N.box('metal', a, b, T.bar - 0.05, T.bar + 0.05, D - 0.1, w, C.frame);
    for (const u of [a + 0.03, fin(T.i0 + 1), fin(T.i0 + 2), b - 0.03]) N.box('metal', u - 0.03, u + 0.03, T.y0 + 0.1, T.y1 - 0.06, D - 0.1, w + 0.004, C.frame, false, false, false);
  });
}

/** End walls and the wall along the railway, with the shed's outline in the east and the museum's name in the south. */
function walls({ M, fac, smooth, laid, near }) {
  const depth = -M.front, S = fac(0, M.south, 200, M.south, 0, 1), E = fac(M.a1, 0, M.a1, -100, 1, 0), W = fac(M.a0, 0, M.a0, -100, -1, 0), inner = fin(0) + M.half;
  for (const [F, u0, u1] of [[S, M.a0, M.a1], [E, 0, depth], [W, 0, depth]]) { laid('brick', F, [u0, 0, 0], [u1, 0, u1 - u0], M.plinth, M.top, C.brick); smooth(() => F.rect('marble', u0, u1, FOOT, M.plinth, 0, C.concrete)); }
  // the end walls are as thick as a fin: their front edges and inner sides beside the first and the last bay
  const N = fac(0, M.front, 200, M.front, 0, -1), I = [fac(inner, M.wall, inner, M.front, 1, 0), fac(fin(M.fins - 1) - M.half, M.wall, fin(M.fins - 1) - M.half, M.front, -1, 0)];
  for (const [u0, u1] of [[M.a0, inner], [fin(M.fins - 1) - M.half, M.a1]]) { laid('brick', N, [u0, 0, 0], [u1, 0, u1 - u0], M.plinth, M.top, C.finA); smooth(() => N.rect('marble', u0, u1, FOOT, M.plinth, 0, C.concrete)); }
  if (!near) return;
  for (const F of I) { const e = [[0, 0, 0], [M.wall - M.front, 0, M.wall - M.front]], c = (k) => [warm(k, SIDE[1]), mul(k, SIDE[0])]; laid('brick', F, ...e, M.plinth, M.top, c(C.finA)); smooth(() => laid('marble', F, ...e, FOOT, M.plinth, c(C.concrete))); }
  smooth(() => {
    const o = M.outline; for (let i = 0; i + 1 < o.length; i++) { const [p, q] = [o[i], o[i + 1]], l = Math.hypot(q[0] - p[0], q[1] - p[1]), x = ((q[1] - p[1]) / l) * 0.03, y = ((q[0] - p[0]) / l) * 0.03; E.poly('marble', [[p[0] - x, p[1] + y, 0.012], [q[0] - x, q[1] + y, 0.012], [q[0] + x, q[1] - y, 0.012], [p[0] + x, p[1] - y, 0.012]], C.groove); }
    for (const [text, u0, u1] of M.words) word(S, text, u0, u1, M.letters[0], M.letters[1], 0.09, 0.235, 'marble', C.letter);
  });
}

/** Flat roof with its broad edge, the yard for the machines, the rows of north lights. */
function roof({ kit, M, LF, fac, smooth, level, near }) {
  const R = M.roof, p = M.pit, T = M.top, L = M.lights, x0 = fin(0) + M.half;
  smooth(() => {
    level('marble', M.a0, M.wall, M.a1, R.n, T, C.edge); level('marble', M.a0, R.s, M.a1, M.south, T, C.edge); level('marble', M.a0, R.n, R.w, R.s, T, C.edge); level('marble', R.e, R.n, M.a1, R.s, T, C.edge);
    if (near) for (const [a, b] of [[M.a0, x0], [fin(M.fins - 1) - M.half, M.a1]]) level('marble', a, M.front, b, M.wall, T, C.edge);
    level('marble', R.w, R.n, p.a0, R.s, R.deck, C.deck); level('marble', p.a1, R.n, R.e, R.s, R.deck, C.deck); level('marble', p.a0, p.b0, p.a1, p.b1, p.y, C.pit);
    if (!near) { for (const [a0, a1] of L.fields) for (let k = 0; k < L.rows; k++) { const b1 = L.last + L.step * k, P = (a, b, y) => { const [x, z] = LF.W(a, b); return [x, G + y, z]; }, n = LF.D(0, -1); kit.quad('marble', P(a0, b1 - L.run, L.low), P(a1, b1 - L.run, L.low), P(a1, b1 - 0.1, L.high), P(a0, b1 - 0.1, L.high), a1 - a0 < 20 ? C.pane : C.violet, [n[0], 1, n[1]]); } return; }
    // inner sides of the edge and of the yard
    for (const [a0, b0, a1, b1, na, nb, y0] of [[R.w, R.n, R.e, R.n, 0, 1, p.y], [R.w, R.s, R.e, R.s, 0, -1, p.y], [R.w, R.n, R.w, R.s, 1, 0, R.deck], [R.e, R.n, R.e, R.s, -1, 0, R.deck], [p.a0, p.b0, p.a0, p.b1, 1, 0, p.y], [p.a1, p.b0, p.a1, p.b1, -1, 0, p.y]]) { const F = fac(a0, b0, a1, b1, na, nb); F.rect('marble', 0, F.len, y0, a0 === p.a0 || a0 === p.a1 ? R.deck : T, 0, a0 === p.a0 || a0 === p.a1 ? C.pit : C.edge); }
    const P = (a, b, y) => { const [x, z] = LF.W(a, b); return [x, G + y, z]; }, n = LF.D(0, -1), s = LF.D(0, 1), e = LF.D(1, 0), up = [n[0] * 0.55, 0.83, n[1] * 0.55];
    for (const [a0, a1] of L.fields) level('marble', a0, L.last, a1, L.last + L.step * (L.rows - 1), L.gutter, C.upstand);
    for (let k = 0; k < L.rows; k++) {
      const b1 = L.last + L.step * k, b0 = b1 - L.run, bc = b1 - L.cap, along = (a, t) => P(a, b0 + (bc - b0) * t, L.low + (L.high - L.low) * t);
      const body = (a0, a1, pane, back) => {
        kit.quad(pane === C.pane ? 'glass' : 'marble', P(a0, b0, L.low), P(a1, b0, L.low), P(a1, bc, L.high), P(a0, bc, L.high), pane, up); level('marble', a0, bc, a1, b1, L.high, C.upstand);
        kit.quad('marble', P(a0, b1, R.deck), P(a1, b1, R.deck), P(a1, b1, L.high), P(a0, b1, L.high), back, [s[0], 0, s[1]]); kit.quad('marble', P(a0, b0, R.deck), P(a1, b0, R.deck), P(a1, b0, L.low), P(a0, b0, L.low), C.upstand, [n[0], 0, n[1]]);
        for (const [a, d] of [[a0, -1], [a1, 1]]) kit.poly('marble', [P(a, b1, R.deck), P(a, b1, L.high), P(a, bc, L.high), P(a, b0, L.low), P(a, b0, R.deck)], C.upstand, [e[0] * d, 0, e[1] * d]);
      };
      L.fields.forEach(([a0, a1, pitch], f) => {
        const m = Math.round((a1 - a0) / pitch), q = (a1 - a0) / m; body(a0, a1, f === 1 ? C.pane : k % 2 ? C.violet : C.beige, C.back);
        // the frames between the panes, a little over them; here and there a pane whose blind is another one
        const lift = (a, t) => { const v = along(a, t); return [v[0] + up[0] * 0.02, v[1] + up[1] * 0.02, v[2] + up[2] * 0.02]; }; for (let j = 0; j <= m; j++) { const a = Math.min(a1 - 0.3, Math.max(a0 + 0.3, a0 + q * j)), h = f === 1 ? 0.12 : 0.3; if (f === 1 || j % 2 === 0) kit.quad('marble', lift(a - h, 0), lift(a + h, 0), lift(a + h, 1), lift(a - h, 1), f === 1 ? C.upstand : C.strip, up); }
      });
      for (const [a0, a1] of L.small) body(a0, a1, C.strip, C.back);
      kit.beam('metal', LF.W(p.a0, b1), LF.W(p.a1, b1), 0.12, G + L.high - 0.12, G + L.high, C.upstand);                    // over the yard only the steel of the lights carries a grid
    }
  });
}

/** The gable of the engine shed with a bay of its roof: render, quoins of yellow stone, a course of rough stone at the height of the arch's springing, a coping of zinc. */
function shed({ kit, M, LF, fac, smooth, near }) {
  const H = M.shed, A = H.arch, F = fac(0, H.b, 200, H.b, 0, 1), tile = (a) => Math.min(H.west[0] + H.west[1] * (a - 90), H.east[0] + H.east[1] * (a - 90)), ridge = 90 + (H.east[0] - H.west[0]) / (H.west[1] - H.east[1]), P = (a, b, y) => { const [x, z] = LF.W(a, b); return [x, G + y, z]; }, D3 = (na, up, nb) => { const [x, z] = LF.D(na, nb); return [x, up, z]; };
  for (const [a, s] of [[H.eave[0], -1], [H.eave[1], 1]]) kit.quad('slate', P(a, 0, tile(a)), P(ridge, 0, tile(ridge)), P(ridge, H.tiles, tile(ridge)), P(a, H.tiles, tile(a)), C.tiles, D3(s * 0.5, 1, 0));
  // side walls with two broad windows each
  for (const [a, s] of [[H.a0, -1], [H.a1, 1]]) {
    const S = fac(a, 0, a, 100, s, 0), holes = near ? H.windows.map(([u0, u1]) => ({ u0, u1, y0: 0.05, y1: 4.93 })) : []; smooth(() => {
      S.wall('ashlar', 0, H.b, FOOT, 8.42, holes, C.side); if (!near) return;
      for (const h of holes) {
        S.reveal('ashlar', h, 0.22, C.lintel, false); S.rect('glass', h.u0, h.u1, h.y0, h.y1, -0.22, C.glass); const q = (h.u1 - h.u0) / 3;
        for (const u of [h.u0 + 0.036, h.u0 + q, h.u0 + 2 * q, h.u1 - 0.036]) S.box('metal', u - 0.03, u + 0.03, h.y0, h.y1, -0.22, -0.15, C.frame, false, false, false); for (const y of [h.y0 + 0.04, 2.45, h.y1 - 0.03]) S.rect('metal', h.u0, h.u1, y - 0.04, y + 0.03, -0.148, C.frame);
        const c = (h.u0 + h.u1) / 2; S.poly('ashlar', [[h.u0 - 0.17, 4.98, 0.05], [h.u1 + 0.17, 4.98, 0.05], [h.u1 + 0.17, 5.4, 0.05], [h.u0 - 0.17, 5.4, 0.05]], C.lintel); S.rect('ashlar', h.u0 - 0.17, h.u1 + 0.17, 5.4, 5.46, 0.09, C.rock); S.box('ashlar', c - 0.17, c + 0.17, 4.98, 5.76, 0, 0.12, C.rock, false, true, true);
      }
      S.box('metal', 0, H.tiles, 8.32, 8.47, 0.3, 0.46, C.white, true); S.poly('metal', [[0, 8.4, 0], [H.tiles, 8.4, 0], [H.tiles, 8.4, 0.3], [0, 8.4, 0.3]], mul(C.white, 0.6), 1);
    });
  }
  // the gable: outline up to the underside of the coping, less the arch
  const [g0, g1] = H.gable, [k0, k1] = H.knee, [p0, p1] = H.peak, cop = (a) => tile(a) + H.over, inset = 0.3, seg = near ? 20 : 6, sill = 0.3, arch = [[A.a - A.r, sill], [A.a + A.r, sill], ...Array.from({ length: seg + 1 }, (_, k) => [A.a + A.r * Math.cos((k / seg) * Math.PI), A.y + A.r * Math.sin((k / seg) * Math.PI)])];
  const out = [[g0, FOOT], [g1, FOOT], [g1, 9.2], [k1[0], 9.2], [p1 - inset, cop(p1 - inset) - 0.2], [p1 - inset, 16.5], [p0 + inset, 16.5], [p0 + inset, cop(p0 + inset) - 0.2], [k0[1], 9.2], [g0, 9.2]], pts = [...out, ...arch], idx = earcut(pts.flat(), [out.length]);
  smooth(() => {
    for (let i = 0; i < idx.length; i += 3) F.tri('ashlar', ...[0, 1, 2].map((k) => [...pts[idx[i + k]], 0]), C.render);
    const fan = earcut(arch.flat()), deep = near ? -0.34 : -0.3; for (let i = 0; i < fan.length; i += 3) F.tri('glass', ...[0, 1, 2].map((k) => [...arch[fan[i + k]], deep]), C.round);
    // coping: a band of zinc on both slopes, a block at either end, a small raised piece over the ridge
    const Q = (a, y, b) => P(a, b, y), [c0, c1] = H.coping, w1 = c1 - H.b;
    for (const [a0, a1, s] of [[k0[1], p0, -1], [p1, k1[0], 1]]) { const y0 = cop(a0), y1 = cop(a1), t = 0.43; kit.quad('metal', Q(a0, y0, c0), Q(a1, y1, c0), Q(a1, y1, c1), Q(a0, y0, c1), C.zinc, D3(s * 0.5, 1, 0)); F.poly('metal', [[a0, y0 - t, w1], [a1, y1 - t, w1], [a1, y1, w1], [a0, y0, w1]], mul(C.zinc, 0.94)); if (near) { F.poly('metal', [[a0, y0 - t, w1], [a1, y1 - t, w1], [a1, y1 - t, 0], [a0, y0 - t, 0]], mul(C.zinc, 0.6)); fac(0, c0, 200, c0, 0, -1).poly('metal', [[a0, y0 - 0.75, 0], [a1, y1 - 0.75, 0], [a1, y1, 0], [a0, y0, 0]], C.zinc); } }
    const Fc = fac(0, c0, 200, c0, 0, 1); if (near) for (const [a0, a1] of H.knee) Fc.box('metal', a0, a1, 8.9, 9.52, 0, c1 - c0, C.zinc, true);
    const m = near ? 6 : 2, mid = (p0 + p1) / 2, half = (p1 - p0) / 2, crown = (a) => 16.62 + 0.25 * (1 - ((a - mid) / half) ** 2), A0 = Array.from({ length: m + 1 }, (_, k) => p0 + ((p1 - p0) * k) / m), base = cop(p0) - 0.5;
    for (let k = 0; k < m; k++) { const a = A0[k], b = A0[k + 1]; kit.quad('metal', Q(a, crown(a), c0), Q(b, crown(b), c0), Q(b, crown(b), c1), Q(a, crown(a), c1), C.zinc, [0, 1, 0]); F.poly('metal', [[a, near ? crown(a) - 0.4 : base, w1], [b, near ? crown(b) - 0.4 : base, w1], [b, crown(b), w1], [a, crown(a), w1]], mul(C.zinc, 0.94)); }
    if (!near) return;
    for (const [a0, a1] of [[p0, p0 + 0.38], [p1 - 0.38, p1]]) F.rect('metal', a0, a1, base, crown(a0) - 0.3, w1, mul(C.zinc, 0.94)); for (const [a, s] of [[p0, -1], [p1, 1]]) fac(a, c0, a, c1, s, 0).rect('metal', 0, c1 - c0, base, crown(a), 0, C.zinc);
    for (const [a, s] of [[p0 + 0.38, 1], [p1 - 0.38, -1]]) fac(a, H.b, a, c1, s, 0).rect('metal', 0, w1, base, crown(a) - 0.4, 0, mul(C.zinc, 0.6)); fac(0, c0, 200, c0, 0, -1).rect('metal', p0, p1, base, 16.64, 0, C.zinc); F.rect('ashlar', p0 + 0.38, p1 - 0.38, 15.1, 16.5, 0.01, C.quoin);
    // arch: cheek, band of stone, seven raised stones in it
    const R = (r, t, w) => [A.a + r * Math.cos(t), A.y + r * Math.sin(t), w];
    for (let k = 0; k < arch.length; k++) { const p = arch[k], q = arch[(k + 1) % arch.length]; F.poly('ashlar', [[...p, 0], [...q, 0], [...q, deep], [...p, deep]], mul(C.arch, 0.72)); }
    for (let k = 0; k < seg; k++) { const t0 = (k / seg) * Math.PI, t1 = ((k + 1) / seg) * Math.PI; F.poly('ashlar', [R(A.r, t0, 0.05), R(A.r + 0.42, t0, 0.05), R(A.r + 0.42, t1, 0.05), R(A.r, t1, 0.05)], C.arch); F.poly('ashlar', [R(A.r + 0.42, t0, 0), R(A.r + 0.42, t0, 0.05), R(A.r + 0.42, t1, 0.05), R(A.r + 0.42, t1, 0)], C.lintel); }
    const stone = (t, r0, r1, h, w) => { const c = [[r0, -h], [r1, -h * 1.15], [r1, h * 1.15], [r0, h]].map(([r, x]) => [A.a + r * Math.cos(t) - x * Math.sin(t), A.y + r * Math.sin(t) + x * Math.cos(t)]); F.poly('rubble', c.map((p) => [...p, w]), C.rock); for (let i = 0; i < 4; i++) { const p = c[i], q = c[(i + 1) % 4], l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = [(q[1] - p[1]) / l, -(q[0] - p[0]) / l]; kit.quad('rubble', F.P(p[0], p[1], 0), F.P(q[0], q[1], 0), F.P(q[0], q[1], w), F.P(p[0], p[1], w), mul(C.rock, 0.86), [F.t[0] * n[0], n[1], F.t[2] * n[0]]); } };
    stone(Math.PI / 2, 5.0, 5.86, 0.2, 0.17); for (const d of [24, 47, 69.3]) for (const s of [-1, 1]) stone(Math.PI / 2 + (s * d * Math.PI) / 180, 5.0, 5.62, 0.15, 0.14);
    // course of rough stone at the springing, blocks at its ends and lower down, a strip of stone between them
    for (const [a0, a1] of [[g0 - 0.06, A.a - A.r - 0.02], [A.a + A.r + 0.02, g1 + 0.02]]) F.box('rubble', a0, a1, 5.91, 6.2, 0, 0.1, C.rock); for (const s of [-1, 1]) { const u = A.a + s * (A.r + 0.33); F.box('rubble', u - 0.31, u + 0.31, 5.87, 6.23, 0, 0.15, C.rock); F.box('rubble', u - 0.31, u + 0.31, 4.3, 4.6, 0, 0.15, C.rock); F.rect('ashlar', u - 0.24, u + 0.22, 0.3, 5.87, 0.02, C.arch); }
    // yellow stones: up the corners, in steps along the slopes
    for (let k = 0; k < 7; k++) { const y = 6.25 + 0.37 * k, long = k % 2 ? 0.72 : 0.42; F.rect('ashlar', g0, g0 + long, y, y + 0.35, 0.008, mul(C.quoin, 0.92 + 0.16 * rnd(k, 5))); F.rect('ashlar', g1 - long, g1, y, y + 0.35, 0.008, mul(C.quoin, 0.92 + 0.16 * rnd(k, 6))); }
    for (let k = 0; k < 13; k++) for (const s of [-1, 1]) { const a = s < 0 ? k0[1] + 0.35 + 0.7 * k : k1[0] - 0.35 - 0.7 * k, y = cop(a - 0.3 * s) - 0.43, b = a - s * 0.35; F.poly('ashlar', s < 0 ? [[a - 0.35, y - 0.32, 0.008], [b, y - 0.32, 0.008], [b, cop(b) - 0.43, 0.008], [a - 0.35, cop(a - 0.35) - 0.43, 0.008]] : [[b, y - 0.32, 0.008], [a + 0.35, y - 0.32, 0.008], [a + 0.35, cop(a + 0.35) - 0.43, 0.008], [b, cop(b) - 0.43, 0.008]], mul(C.quoin, 0.92 + 0.16 * rnd(k, 7 + s))); }
    // glazing: five mullions, a bar at the springing, small panes in front of it all
    const high = (u) => A.y + Math.sqrt(Math.max(0, A.r ** 2 - (u - A.a) ** 2)), wide = (y) => (y > A.y ? Math.sqrt(Math.max(0, A.r ** 2 - (y - A.y) ** 2)) : A.r), g = deep + 0.1;
    for (let k = 1; k < 6; k++) { const u = A.a - A.r + 1.66 * k; F.box('metal', u - 0.05, u + 0.05, sill, high(u), deep, g, C.bar, false, false, false); } F.box('metal', A.a - A.r, A.a + A.r, A.y - 0.05, A.y + 0.05, deep, g + 0.004, C.bar);
    for (let k = -9; k < 8; k++) if (k) { const y = A.y + 0.61 * k, w = wide(y); if (y > sill + 0.2 && w > 0.5) F.rect('metal', A.a - w, A.a + w, y - 0.02, y + 0.02, deep + 0.03, C.fine); } for (let k = 0; k < 6; k++) for (const q of [1, 2, 3]) { const u = A.a - A.r + 1.66 * k + 0.415 * q; F.rect('metal', u - 0.02, u + 0.02, sill, high(u), deep + 0.034, C.fine); }
    // the old station sign
    F.box('marble', 87.83, 91.9, 12.12, 13.08, 0, 0.12, C.blue); word(F, 'LAUSANNE', 88.0, 91.74, 12.33, 12.87, 0.13, 0.085, 'marble', C.white);
  });
}

/** Collider shapes the generic footprint lacks: the fins, the walls and the roof of the entrance box (one rides in up to its back wall), the shed. → [{ id, ring, yMin, yMax }] */
export function mcbaColliders(site) {
  const M = MCBA, B = M.box, H = M.shed, LF = localFrame(site.frame.ox, site.frame.oz, site.frame.deg), rect = (a0, b0, a1, b1) => [[a0, b0], [a1, b0], [a1, b1], [a0, b1]].flatMap(([a, b]) => LF.W(a, b)), y0 = G - 3, top = G + M.top;
  return [
    { id: 'west', ring: rect(M.a0, M.front, B.a0 + B.side, M.south), yMin: y0, yMax: top }, { id: 'east', ring: rect(B.a1 - B.side, M.front, M.a1, M.south), yMin: y0, yMax: top }, { id: 'middle', ring: rect(B.a0, B.back, B.a1, M.south), yMin: y0, yMax: top },
    { id: 'over', ring: rect(B.a0, M.front, B.a1, B.back), yMin: G + B.head, yMax: top }, { id: 'entrance-w', ring: rect(B.a0, B.front, B.a0 + B.side, M.front), yMin: y0, yMax: G + B.top }, { id: 'entrance-e', ring: rect(B.a1 - B.side, B.front, B.a1, M.front), yMin: y0, yMax: G + B.top },
    { id: 'entrance-roof', ring: rect(B.a0, B.front, B.a1, M.front), yMin: G + B.head, yMax: G + B.top }, { id: 'shed', ring: rect(H.gable[0], M.south, H.gable[1], H.b), yMin: y0, yMax: G + 15.5 },
  ];
}
