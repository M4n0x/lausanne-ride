// The body of a car of the m2 (Node-safe): front, sides, roof with its boxes, door leaves, tyres, the gear under the floor. Windows, colours, lamps: livery.js, per pixel.
// Photos (Commons, see shape.js): the front leans back over a bumper, doors hang outside on the wall, the body ends at the floor and stands on tyres a metre high.
// Guessed: the boxes under the floor, the order of what lies on the roof behind the first box.
import { LEN, HW, BOTTOM, TOP, sideX, roofY, frontAt, DOORS, LEAF, DOOR_Y, OUT, AXLES, TYRE } from './shape.js';

/** aPart: BODY, FACE as in vehicles.js; the leaves of the doors slide forwards (LEAF_A) and backwards (LEAF_B) in the vertex shader */
export const PARTS = { BODY: 0, UNDER: 1, SHINY: 2, BELLOWS: 3, FACE: 4, TYRE: 5, LEAF_A: 6, LEAF_B: 7, GUIDE: 8, UNIT: 9, HOUSING: 10, RED: 11 };
const Z0 = -LEN / 2, Z1 = LEN / 2;
const U = [0, 0.22, 0.44, 0.62, 0.76, 0.86, 0.91, 0.945, 0.975, 0.99, 1];
const ACROSS = [...U.slice(1).reverse().map((v) => -v), ...U];                                                             // left to right, shares of half the width
const UP = [0.8, 0.84, 0.9, 0.99, 1.2, 1.33, 1.45, 1.57, 1.74, 2.3, 2.9, 3.02, 3.035, 3.05, 3.15, 3.165, 3.18, 3.31, 3.33, 3.365]; // heights of the front's rows

/** B: the Builder of vehicles.js. → { sideEnd, faceEnd, seams: [[i, j], …] vertices of front and side that are one edge } */
export function buildBody(B) {
  const P = PARTS, m = ACROSS.length, n = UP.length, last = n - 1, seams = [];
  const at = (i, j) => { const x = ACROSS[i] * sideX(UP[j]); return [x, j === last ? roofY(x) : UP[j]]; };
  // once round a cross section, seen from outside anticlockwise: floor, right side, roof, left side
  const loop = []; for (let i = m >> 1; i < m; i++) loop.push([i, 0]); for (let j = 1; j < last; j++) loop.push([m - 1, j]); for (let i = m - 1; i >= 0; i--) loop.push([i, last]); for (let j = last - 1; j > 0; j--) loop.push([0, j]); for (let i = 0; i < m >> 1; i++) loop.push([i, 0]);
  const N = loop.length, rows = [null, Z0 + 1.6, Z1 - 0.12, Z1 - 0.03, Z1];
  const ring = rows.map((z, r) => loop.map(([i, j]) => { const [x, y] = at(i, j), e = r === rows.length - 1 ? 0.985 : 1; return B.v(x * e, BOTTOM + (y - BOTTOM) * e, z ?? Z0 + frontAt(x, y), P.BODY); }));
  for (let r = 0; r + 1 < ring.length; r++) for (let k = 0; k < N; k++) { const q = (k + 1) % N; B.quad(ring[r][k], ring[r][q], ring[r + 1][q], ring[r + 1][k]); }
  const sideEnd = B.index.length;
  const face = UP.map((_, j) => ACROSS.map((_, i) => { const [x, y] = at(i, j); return B.v(x, y, Z0 + frontAt(x, y), P.FACE); }));
  for (let j = 0; j < last; j++) for (let i = 0; i + 1 < m; i++) B.quad(face[j][i], face[j + 1][i], face[j + 1][i + 1], face[j][i + 1]);
  loop.forEach(([i, j], k) => { if (j) seams.push([ring[0][k], face[j][i]]); });
  const c = B.v(0, 2, Z1, P.BODY), cap = ring.at(-1).map((v) => B.v(B.pos[v * 3], B.pos[v * 3 + 1], Z1, P.BODY));
  for (let k = 0; k < N; k++) B.tri(c, cap[k], cap[(k + 1) % N]);
  const faceEnd = B.index.length;
  { // half of the bellows between the cars, open at its end
    const w = 0.98, y0 = 0.86, y1 = 3.12, z = Z1 + 0.32, Q = [[w, y0], [w, y1], [-w, y1], [-w, y0]];
    Q.forEach(([x, y], i) => { const [u, v] = Q[(i + 1) % 4]; B.quad(...[[x, y, Z1], [u, v, Z1], [u, v, z], [x, y, z]].map((q) => B.v(...q, P.BELLOWS))); });
  }

  // the bumper stands out over the grille, a shelf over the lamps
  const bar = (y0, y1, w, out, part) => { const A = []; for (let i = 0; i <= 10; i++) { const x = -w + (2 * w * i) / 10; A.push([x, Z0 + frontAt(x, y1) - out]); }
    for (let i = 0; i < 10; i++) { const [a, z] = A[i], [b, y] = A[i + 1], v = (...q) => q.map((e) => B.v(...e, part)); B.quad(...v([a, y0, z], [a, y1, z], [b, y1, y], [b, y0, y])); B.quad(...v([a, y1, z], [a, y1, z + out + 0.06], [b, y1, y + out + 0.06], [b, y1, y])); B.quad(...v([a, y0, z + out + 0.06], [a, y0, z], [b, y0, y], [b, y0, y + out + 0.06])); }
    for (const [i, s] of [[0, -1], [10, 1]]) { const [x, z] = A[i], q = [[x, y0, z], [x, y0, z + out + 0.06], [x, y1, z + out + 0.06], [x, y1, z]].map((e) => B.v(...e, part)); if (s < 0) B.quad(...q); else B.quad(...q.reverse()); } };
  bar(1, 1.22, 1.03, 0.045, P.FACE); bar(1.57, 1.6, 0.98, 0.02, P.FACE);

  // doors: two leaves each, bent like the wall, open edges closed
  const Y = [DOOR_Y[0], 1.45, DOOR_Y[1]];
  for (const e of [-1, 1]) for (const d of DOORS) for (const h of [-1, 1]) {
    const a = h < 0 ? d - LEAF : d, b = a + LEAF, part = h < 0 ? P.LEAF_A : P.LEAF_B, q = (...v) => { const w = v.map(([x, y, z]) => B.v(e * x, y, z, part)); if (e > 0) B.quad(...w); else B.quad(...w.reverse()); };
    for (let i = 0; i < 2; i++) { const y0 = Y[i], y1 = Y[i + 1], x0 = sideX(y0), x1 = sideX(y1), o = OUT;
      q([x0 + o, y0, a], [x1 + o, y1, a], [x1 + o, y1, b], [x0 + o, y0, b]); q([x0, y0, a], [x1, y1, a], [x1 + o, y1, a], [x0 + o, y0, a]); q([x0 + o, y0, b], [x1 + o, y1, b], [x1, y1, b], [x0, y0, b]); }
    const t = sideX(Y[2]), f = sideX(Y[0]); q([t + OUT, Y[2], a], [t, Y[2], a], [t, Y[2], b], [t + OUT, Y[2], b]); q([f, Y[0], a], [f + OUT, Y[0], a], [f + OUT, Y[0], b], [f, Y[0], b]);
  }

  // the roof: flaps in the blue edge, the cooling unit, a blue cover, a low grey box
  B.box(-0.35, TOP - 0.04, Z0 + 1.5, 0.45, TOP + 0.08, Z0 + 1.95, P.HOUSING); B.box(-0.75, TOP - 0.06, Z0 + 1.6, -0.5, TOP + 0.05, Z0 + 1.9, P.HOUSING);
  B.box(-0.62, TOP - 0.03, Z0 + 2.5, 0.7, TOP + 0.05, Z0 + 5.9, P.UNDER); B.box(-0.58, TOP + 0.05, Z0 + 2.4, 0.74, TOP + 0.24, Z0 + 5.8, P.UNIT);
  for (const x of [-0.78, -0.7]) B.box(x, TOP - 0.03, Z0 + 2.4, x + 0.035, TOP + 0.02, Z0 + 8.6, P.SHINY);
  B.box(-0.5, TOP - 0.03, Z0 + 7, 0.6, TOP + 0.09, Z0 + 9.2, P.UNIT);
  for (const [a, b] of [[10.5, 11.9], [12.3, 13.5]]) { // with slanting sides
    const f = [[-0.98, 3.2], [-0.74, TOP + 0.17], [0.74, TOP + 0.17], [0.98, 3.2]], z0 = Z0 + a, z1 = Z0 + b, v = (x, y, z) => B.v(x, y, z, P.HOUSING);
    for (let i = 0; i < 3; i++) { const [x0, y0] = f[i], [x1, y1] = f[i + 1]; B.quad(v(x0, y0, z0), v(x0, y0, z1), v(x1, y1, z1), v(x1, y1, z0)); }
    B.quad(...[f[0], f[1], f[2], f[3]].map(([x, y]) => v(x, y, z0))); B.quad(...[f[3], f[2], f[1], f[0]].map(([x, y]) => v(x, y, z1)));
  }
  B.box(-0.6, TOP - 0.03, Z0 + 14, 0.6, TOP + 0.1, Z0 + 14.9, P.UNIT);

  // under the floor
  const cyl = (axis, a, b, u, w, r, part, seg) => { // along x or y, middle at (u, w) of the two others
    const i0 = B.n, p = (t, k) => { const s = (k / seg) * 2 * Math.PI, c = Math.cos(s) * r, d = Math.sin(s) * r; return axis === 'x' ? [t, u + c, w + d] : [u + d, t, w + c]; };
    for (const t of [a, b]) for (let k = 0; k < seg; k++) B.v(...p(t, k), part);
    for (let k = 0; k < seg; k++) { const q = (k + 1) % seg; B.quad(i0 + k, i0 + q, i0 + seg + q, i0 + seg + k); }
    for (const [t, s] of [[a, 0], [b, 1]]) { const f = []; for (let k = 0; k < seg; k++) f.push(B.v(...p(t, k), part)); for (let k = 1; k + 1 < seg; k++) { if (s) B.tri(f[0], f[k], f[k + 1]); else B.tri(f[0], f[k + 1], f[k]); } }
  };
  for (const z of AXLES) for (const s of [-1, 1]) cyl('x', s > 0 ? 0.84 : -1.12, s > 0 ? 1.12 : -0.84, TYRE, Z0 + z, TYRE, P.TYRE, 18);
  for (const c of [2.9, 12.74]) { // a bogie: frame, motors, four wheels that lie flat and roll along the bars
    const z = Z0 + c; B.box(-0.78, 0.3, z - 1.3, 0.78, 0.62, z + 1.3, P.UNDER); for (const e of [-1, 1]) { B.box(e * 0.95 - 0.09, 0.42, z - 0.32, e * 0.95 + 0.09, 0.78, z + 0.32, P.UNDER); B.box(-0.6, 0.62, z + e * 0.8 - 0.25, 0.6, 0.8, z + e * 0.8 + 0.25, P.UNDER); }
    for (const e of [-1, 1]) for (const f of [-1, 1]) { cyl('y', 0.1, 0.24, e * 0.98, z + f * 1.62, 0.26, P.GUIDE, 12); B.box(e * 0.98 - 0.1, 0.24, z + f * 1.62 - 0.1, e * 0.98 + 0.1, 0.4, z + f * 1.62 + 0.1, P.UNDER); }
  }
  B.box(-0.98, 0.5, Z0 + 0.45, 0.98, 0.82, Z0 + 1.2, P.UNDER); cyl('x', -0.4, 0.4, 0.4, Z0 + 0.62, 0.13, P.UNIT, 12); for (const x of [-0.52, 0.52]) B.box(x - 0.04, 0.33, Z0 + 0.52, x + 0.04, 0.5, Z0 + 0.6, P.RED);
  B.box(-1.08, 0.13, Z0 + 0.52, 1.08, 0.17, Z0 + 0.66, P.SHINY);
  let z = Z0 + 4.9; for (const [l, y, w] of [[1.1, 0.34, 1.05], [0.7, 0.46, 1], [1.4, 0.3, 1.08], [0.9, 0.42, 1.02], [1.3, 0.34, 1.06]]) { B.box(-w, y, z, w, 0.82, z + l, P.UNDER); z += l + 0.09; }
  return { sideEnd, faceEnd, seams };
}
