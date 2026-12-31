// The saloon of a car of the m2: the same for the train one rides in and for those one sees through their windows and doors. Pure geometry (Node-safe), car frame of
// ../m2/shape.js (x right, y over the rails, z backwards, nose at -z); the rear car is the same one turned round.
// Photos (Commons "Lausanne M2 interior", doors open at the Gare) and the drawn plan of the seats: speckled beige floor; seats with small light dots on dark blue, in dark
// shells, in groups across the car with a steel arch over their backs and in rows along the wall at the bellows; blue boxes beside every door with a handrail; two broad
// bands of light, a rail under each with loops to hold on to; in every doorway a pole that parts in three; black frames round the windows; open to the other car.
// Guessed: how deep the shelf under the windscreen is (narrower here than the real driver's desk under its lid: there is a bike behind it), the inside of the bellows.
import { Kit, PLAIN, LAMP, STEEL, SEAT, SPECK, SIGN } from './kit.js';
import { LEN, FLOOR, sideX, frontAt, DOORS, LEAF, DOOR_Y, DOOR_GLASS, GLASS, HOPPER, CAB, PANES, SCREEN, SCREEN_IN, SEATS } from '../m2/shape.js';

const Z0 = -LEN / 2, Z1 = LEN / 2, FRONT = -6.92, HIGH = 3.02, COVE = 2.88, LINING = 0.065;
const WALL = [0.66, 0.655, 0.62], CEIL = [0.68, 0.68, 0.65], BLUE = [0.016, 0.075, 0.5], CLOTH = [0.02, 0.028, 0.19], SHELL = [0.075, 0.077, 0.085], INK = [0.018, 0.018, 0.02], GREY = [0.27, 0.275, 0.28], ALU = [0.62, 0.62, 0.61], FLOORING = [0.47, 0.42, 0.34];
/** where the bike of the rider stands: its middle, behind the windscreen */
export const STAND = { x: 0, z: -5.95 };
/** half the width between the inner walls at height y */
export const inX = (y) => sideX(y) - LINING;
/** the lit board over the windscreen: its corners, for a picture of its own */
export const BOARD = [[-0.5, 2.885, -7.02], [0.5, 2.885, -7.02], [0.5, 3.0, -7.0], [-0.5, 3.0, -7.0]];

/** `plan`: the place of the line plan in the sheet of signs [u0, v0, u1, v1] → { solid, glass } */
export function buildCarriage(plan) {
  let N = [0, 1, 0];
  const shade = (p) => { // two long lamps under the ceiling, a little of everything from everywhere
    let g = 0; for (const e of [-0.72, 0.72]) { const x = e - p[0], y = 2.92 - p[1], r = Math.hypot(x, y) + 0.05; g += (Math.max(0, (N[0] * x + N[1] * y) / r) + 0.42 * Math.abs(N[2])) / (0.45 + r); }
    return (0.075 + 0.125 * g) * (p[2] < FRONT ? 0.62 : 1) * (0.86 + 0.14 * Math.min(1, (p[1] - FLOOR) / 0.6));
  };
  const solid = new Kit((p) => shade(p)), glass = new Kit(() => 1);
  const map = (P, n) => { const c = Math.abs(n[1]) > 0.6 ? [0, 2] : Math.abs(n[0]) > 0.6 ? [2, 1] : [0, 1]; return P.map((p) => [p[c[0]] + 20, p[c[1]] + 20]); };
  const plate = (P, n, c, kind = PLAIN, f = 1, uv = map(P, n)) => { N = n; solid.quad(P, c, kind, uv, f); };
  const box = (x0, x1, y0, y1, z0, z1, c, kind = PLAIN, f = 1, skip = '') => {
    for (const [x, s, o] of [[x0, -1, 'l'], [x1, 1, 'r']]) if (!skip.includes(o)) plate([[x, y0, z0], [x, y0, z1], [x, y1, z1], [x, y1, z0]], [s, 0, 0], c, kind, f);
    for (const [y, s, o] of [[y0, -1, 'b'], [y1, 1, 't']]) if (!skip.includes(o)) plate([[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], [0, s, 0], c, kind, f);
    for (const [z, s, o] of [[z0, -1, 'f'], [z1, 1, 'h']]) if (!skip.includes(o)) plate([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], [0, 0, s], c, kind, f);
  };
  const tube = (A, r, c = ALU, n = 5) => { // through the points A
    for (let i = 0; i + 1 < A.length; i++) {
      const [a, b] = [A[i], A[i + 1]], d = b.map((v, q) => v - a[q]), l = Math.hypot(...d) || 1, t = d.map((v) => v / l), u = Math.abs(t[1]) > 0.8 ? [1, 0, 0] : [0, 1, 0];
      let e = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]]; const m = Math.hypot(...e); e = e.map((v) => v / m); const g = [e[1] * t[2] - e[2] * t[1], e[2] * t[0] - e[0] * t[2], e[0] * t[1] - e[1] * t[0]];
      const w = (k) => { const s = (k / n) * 2 * Math.PI; return e.map((v, q) => v * Math.cos(s) + g[q] * Math.sin(s)); };
      for (let k = 0; k < n; k++) { const p = w(k), q = w(k + 1), h = p.map((v, i2) => (v + q[i2]) / 1.9); plate([a.map((v, j) => v + p[j] * r), b.map((v, j) => v + p[j] * r), b.map((v, j) => v + q[j] * r), a.map((v, j) => v + q[j] * r)], h, c, STEEL, 1.15, [[0, 0], [l, 0], [l, 0.05], [0, 0.05]]); }
    }
  };
  /** a piece of a side wall, following its slope */
  const wall = (e, z0, z1, y0, y1, c, kind = PLAIN, f = 1, off = 0) => { if (z1 - z0 < 0.004 || y1 - y0 < 0.004) return; const Y = y0 < 1.45 && y1 > 1.45 ? [y0, 1.45, y1] : [y0, y1]; for (let i = 0; i + 1 < Y.length; i++) { const a = e * (inX(Y[i]) - off), b = e * (inX(Y[i + 1]) - off); plate([[a, Y[i], z0], [a, Y[i], z1], [b, Y[i + 1], z1], [b, Y[i + 1], z0]], [-e, 0, 0], c, kind, f); } };
  const pane = (P, slide = 0) => { glass.moves = slide ? [0, 0, slide * (LEAF - 0.02), 3] : [0, 0, 0, 0]; glass.quad(P, [1, 1, 1], PLAIN, P.map((p) => [p[2] + 20, p[1]])); };

  // ------------------------------------------------ floor, ceiling, light
  for (const [a, b] of [[Z0 + 0.35, FRONT], [FRONT, 0], [0, Z1]]) for (const [l, r] of [[-1.165, -0.55], [-0.55, 0.55], [0.55, 1.165]]) plate([[l, FLOOR, a], [r, FLOOR, a], [r, FLOOR, b], [l, FLOOR, b]], [0, 1, 0], FLOORING, SPECK);
  const cut = []; for (let i = 0; i < 8; i++) cut.push(FRONT + ((Z1 - 0.2 - FRONT) * i) / 8); cut.push(Z1 - 0.2);
  for (let i = 0; i < 8; i++) { const a = cut[i], b = cut[i + 1];
    plate([[-0.4, HIGH, a + 0.006], [0.4, HIGH, a + 0.006], [0.4, HIGH, b - 0.006], [-0.4, HIGH, b - 0.006]], [0, -1, 0], CEIL, PLAIN, 2.1);
    for (const e of [-1, 1]) {
      plate([[e * 0.4, HIGH + 0.012, a], [e * 0.47, HIGH + 0.012, a], [e * 0.47, HIGH + 0.012, b], [e * 0.4, HIGH + 0.012, b]], [0, -1, 0], INK, PLAIN, 1);
      const L = [[0.47, HIGH], [0.72, HIGH - 0.035], [0.97, COVE + 0.02]]; // the diffuser, bent, a bar between two of them
      for (let q = 0; q < 2; q++) { const [x0, y0] = L[q], [x1, y1] = L[q + 1]; plate([[e * x0, y0, a + 0.05], [e * x1, y1, a + 0.05], [e * x1, y1, b - 0.05], [e * x0, y0, b - 0.05]], [0, -1, 0], q ? [0.5, 0.49, 0.45] : [0.62, 0.6, 0.55], LAMP); plate([[e * x0, y0, b - 0.05], [e * x1, y1, b - 0.05], [e * x1, y1, b + 0.05], [e * x0, y0, b + 0.05]], [0, -1, 0], CEIL, PLAIN, 2.4); }
      plate([[e * 0.97, COVE + 0.02, a], [e * inX(COVE), COVE, a], [e * inX(COVE), COVE, b], [e * 0.97, COVE + 0.02, b]], [0, -1, 0], CEIL, PLAIN, 1.5);
    } }

  // ------------------------------------------------ sides
  for (const e of [-1, 1]) {
    const W = PANES.map(([a, b]) => [a, b]), free = [[DOORS[0] + LEAF, DOORS[1] - LEAF], [DOORS[1] + LEAF, DOORS[2] - LEAF], [DOORS[2] + LEAF, Z1 - 0.12]];
    const window = (a, b, z0, z1) => { // the wall round one window
      wall(e, a, b, FLOOR, GLASS[0] - 0.05, WALL); wall(e, a, b, GLASS[1] + 0.02, COVE, WALL, PLAIN, 1.2); wall(e, a, z0, GLASS[0] - 0.05, GLASS[1] + 0.02, WALL); wall(e, z1, b, GLASS[0] - 0.05, GLASS[1] + 0.02, WALL);
      const xi = (y) => e * inX(y), xo = (y) => e * (sideX(y) - 0.004), [y0, y1] = [GLASS[0] - 0.05, GLASS[1] + 0.02]; // the reveal, black, and the ledge
      plate([[xi(y0), y0, z0], [xi(y0), y0, z1], [xo(y0), y0, z1], [xo(y0), y0, z0]], [0, 1, 0], INK, PLAIN, 1.6); plate([[xi(y1), y1, z0], [xi(y1), y1, z1], [xo(y1), y1, z1], [xo(y1), y1, z0]], [0, -1, 0], INK);
      for (const z of [z0, z1]) plate([[xi(y0), y0, z], [xo(y0), y0, z], [xo(y1), y1, z], [xi(y1), y1, z]], [0, 0, z === z0 ? 1 : -1], INK, PLAIN, 1.4);
      for (const [a1, b1, c1, d1] of [[z0, z0 + 0.045, y0, y1], [z1 - 0.045, z1, y0, y1], [z0, z1, y0, y0 + 0.045], [z0, z1, y1 - 0.045, y1], [z0, z1, HOPPER - 0.022, HOPPER + 0.022]]) wall(e, a1, b1, c1, d1, INK, PLAIN, 1.5, -0.02);
      wall(e, z0 - 0.03, z1 + 0.03, y0 - 0.05, y0, SHELL, PLAIN, 1.3, 0.02);
    };
    free.forEach(([a, b], i) => window(a, b, ...W[i]));
    // beside the windscreen: the window whose front edge leans
    { const a = FRONT, b = DOORS[0] - LEAF, z1 = CAB[2], zf = (y) => CAB[0] + ((CAB[1] - CAB[0]) * (y - GLASS[0])) / (GLASS[1] - GLASS[0]), [y0, y1] = [GLASS[0] - 0.05, GLASS[1] + 0.02];
      wall(e, a, b, FLOOR, y0, WALL); wall(e, a, b, y1, COVE, WALL, PLAIN, 1.2); wall(e, z1, b, y0, y1, WALL); for (const z of [z1]) plate([[e * inX(y0), y0, z], [e * (sideX(y0) - 0.004), y0, z], [e * (sideX(y1) - 0.004), y1, z], [e * inX(y1), y1, z]], [0, 0, -1], INK, PLAIN, 1.4);
      plate([[e * inX(y0), y0, zf(y0)], [e * inX(y0), y0, z1], [e * (sideX(y0) - 0.004), y0, z1], [e * (sideX(y0) - 0.004), y0, zf(y0)]], [0, 1, 0], INK, PLAIN, 1.6);
      plate([[e * inX(y0), y0, zf(y0)], [e * (sideX(y0) - 0.004), y0, zf(y0)], [e * (sideX(y1) - 0.004), y1, zf(y1)], [e * inX(y1), y1, zf(y1)]], [0, 0, 1], INK, PLAIN, 1.4);
      wall(e, z1 - 0.045, z1, y0, y1, INK, PLAIN, 1.5, -0.02); wall(e, zf(y0), z1 + 0.03, y0 - 0.05, y0, SHELL, PLAIN, 1.3, 0.02);
      const s = (y, d) => [e * (inX(y) + 0.02), y, zf(y) + d]; plate([s(y0, -0.01), s(y0, 0.06), s(y1, 0.06), s(y1, -0.01)], [-e, 0, 0], INK, PLAIN, 1.5);
      const m = [y0, 2.3, y1]; for (let i = 0; i < 2; i++) pane([[e * (sideX(m[i]) - 0.01), m[i], zf(m[i])], [e * (sideX(m[i]) - 0.01), m[i], z1], [e * (sideX(m[i + 1]) - 0.01), m[i + 1], z1], [e * (sideX(m[i + 1]) - 0.01), m[i + 1], zf(m[i + 1])]]);
      // the corner post, from the leaning edge of that window to the windscreen
      const Y = [FLOOR, 1.45, SCREEN[0], 2.3, SCREEN[1] - 0.02]; for (let i = 0; i + 1 < Y.length; i++) { const at = (y) => { const w = sideX(y) - SCREEN_IN; return [[e * inX(y), y, y < y0 ? FRONT : zf(y)], [e * w, y, Z0 + frontAt(w, y) + 0.012]]; }; const [p, q] = at(Y[i]), [r, t] = at(Y[i + 1]); plate([p, q, t, r], [-e * 0.7, 0, 0.7], y0 > Y[i] ? GREY : WALL, PLAIN, 1); }
    }
    PANES.forEach(([a, b]) => { const Y = [GLASS[0] - 0.05, GLASS[1] + 0.02], x = (y) => e * (sideX(y) - 0.01); pane([[x(Y[0]), Y[0], a], [x(Y[0]), Y[0], b], [x(Y[1]), Y[1], b], [x(Y[1]), Y[1], a]]); });

    for (const d of DOORS) {
      const [y0, y1] = DOOR_Y, x = (y, o = 0) => e * (sideX(y) + o);
      plate([[e * 1.14, FLOOR + 0.003, d - LEAF], [e * 1.165, FLOOR + 0.003, d - LEAF], [e * 1.165, FLOOR + 0.003, d + LEAF], [e * 1.14, FLOOR + 0.003, d + LEAF]], [0, 1, 0], [0.55, 0.42, 0.05]); plate([[e * 1.165, FLOOR, d - LEAF], [e * 1.222, FLOOR, d - LEAF], [e * 1.222, FLOOR, d + LEAF], [e * 1.165, FLOOR, d + LEAF]], [0, 1, 0], ALU, STEEL);
      wall(e, d - LEAF, d + LEAF, y1 - 0.06, COVE, CEIL, PLAIN, 1.15); plate([[e * inX(2.9), y1 - 0.06, d - LEAF], [x(2.9, -0.004), y1 - 0.06, d - LEAF], [x(2.9, -0.004), y1 - 0.06, d + LEAF], [e * inX(2.9), y1 - 0.06, d + LEAF]], [0, -1, 0], GREY);
      for (const s of [-1, 1]) {
        const z = d + s * LEAF; plate([[e * inX(FLOOR), FLOOR, z], [x(FLOOR, -0.004), FLOOR, z], [x(2.9, -0.004), 2.9, z], [e * inX(2.9), 2.9, z]], [0, 0, -s], GREY, STEEL); // jamb
        // the leaf from inside: grey below, a black frame round its glass
        const a = s < 0 ? d - LEAF : d, b = a + LEAF, g0 = a + (s < 0 ? 0.1 : 0.075), g1 = b - (s < 0 ? 0.075 : 0.1), out = 0.006; solid.moves = [0, 0, s * (LEAF - 0.02), 3];
        const leaf = (z0, z1, u0, u1, c, kind, f = 1) => { const Y = u0 < 1.45 && u1 > 1.45 ? [u0, 1.45, u1] : [u0, u1]; for (let i = 0; i + 1 < Y.length; i++) plate([[x(Y[i], out), Y[i], z0], [x(Y[i], out), Y[i], z1], [x(Y[i + 1], out), Y[i + 1], z1], [x(Y[i + 1], out), Y[i + 1], z0]], [-e, 0, 0], c, kind, f); };
        leaf(a, b, y0, DOOR_GLASS[0], WALL, PLAIN, 0.9); leaf(a, b, DOOR_GLASS[1], y1, WALL, PLAIN, 0.9); leaf(a, g0, ...DOOR_GLASS, INK, PLAIN, 1.4); leaf(g1, b, ...DOOR_GLASS, INK, PLAIN, 1.4); solid.moves = [0, 0, 0, 0];
        pane([[x(DOOR_GLASS[0], 0.015), DOOR_GLASS[0], g0], [x(DOOR_GLASS[0], 0.015), DOOR_GLASS[0], g1], [x(DOOR_GLASS[1], 0.015), DOOR_GLASS[1], g1], [x(DOOR_GLASS[1], 0.015), DOOR_GLASS[1], g0]], s);
        // the blue box beside the door, with its handrail
        const q0 = z + s * 0.015, q1 = z + s * 0.235, [za, zb] = [Math.min(q0, q1), Math.max(q0, q1)], xo = e * (inX(2.8) + 0.02), xi = e * 0.985, [xa, xb] = [Math.min(xo, xi), Math.max(xo, xi)];
        box(xa, xb, 1.72, 2.84, za, zb, BLUE, PLAIN, 1.1, `t${e > 0 ? 'r' : 'l'}`); plate([[e * 0.984, 2.62, za + 0.03], [e * 0.984, 2.62, zb - 0.03], [e * 0.984, 2.8, zb - 0.03], [e * 0.984, 2.8, za + 0.03]], [-e, 0, 0], [0.008, 0.035, 0.24]); plate([[e * 0.983, 2.02, za + 0.03], [e * 0.983, 2.02, zb - 0.03], [e * 0.983, 2.42, zb - 0.03], [e * 0.983, 2.42, za + 0.03]], [-e, 0, 0], [0.6, 0.61, 0.6]);
        for (let i = 0; i < 5; i++) plate([[e * 0.982, 2.09 + i * 0.06, za + 0.05], [e * 0.982, 2.09 + i * 0.06, zb - 0.05 - 0.02 * (i % 3)], [e * 0.982, 2.105 + i * 0.06, zb - 0.05 - 0.02 * (i % 3)], [e * 0.982, 2.105 + i * 0.06, za + 0.05]], [-e, 0, 0], INK);
        const h = z + s * 0.03; tube([[e * 0.985, 2.5, h], [e * 0.93, 2.46, h], [e * 0.93, 1.5, h], [e * 0.985, 1.44, h], [e * inX(1.42), 1.42, h]], 0.016);
      }
      // the line plan over the door
      const v = e * 1.0, r = 0.6; plate([[e * inX(2.9), y1 - 0.055, d - r * e], [e * inX(2.9), y1 - 0.055, d + r * e], [v, COVE + 0.015, d + r * e], [v, COVE + 0.015, d - r * e]], [-e, 0, 0], CEIL, PLAIN, 1.2);
      plate([[e * (inX(2.8) - 0.012), 2.79, d - r * e], [e * (inX(2.8) - 0.012), 2.79, d + r * e], [e * (inX(2.88) - 0.035), 2.885, d + r * e], [e * (inX(2.88) - 0.035), 2.885, d - r * e]], [-e, 0, 0], [1, 1, 1], SIGN, 1.4, [[plan[0], plan[1]], [plan[2], plan[1]], [plan[2], plan[3]], [plan[0], plan[3]]]);
    }
  }

  // ------------------------------------------------ seats
  for (const [x, z, to, up] of SEATS) {
    const put = (u0, u1, y0, y1, w0, w1, c, kind, f, skip) => { // u along the seat's width, w from its back forwards
      const s = [[u0, u1, -w1, -w0], [w0, w1, u0, u1], [u0, u1, w0, w1], [-w1, -w0, u0, u1]][to]; box(x + s[0], x + s[1], y0, y1, z + s[2], z + s[3], c, kind, f, skip);
    }, F = FLOOR, across = to % 2 === 0;
    if (up) { put(-0.21, 0.21, F + 0.3, F + 0.86, -0.16, -0.11, SHELL); put(-0.19, 0.19, F + 0.58, F + 0.84, -0.11, -0.075, CLOTH, SEAT); put(-0.2, 0.2, F + 0.22, F + 0.56, -0.11, -0.05, SHELL, PLAIN, 1.2); put(-0.19, 0.19, F + 0.24, F + 0.54, -0.05, -0.04, CLOTH, SEAT); continue; }
    put(-0.235, 0.235, F + 0.38, F + 0.42, -0.24, 0.24, SHELL); put(-0.215, 0.215, F + 0.42, F + 0.475, -0.2, 0.225, CLOTH, SEAT);
    put(-0.235, 0.235, F + 0.42, F + 0.9, -0.25, -0.215, SHELL, PLAIN, 1.2); put(-0.215, 0.215, F + 0.47, F + 0.7, -0.215, -0.175, CLOTH, SEAT); put(-0.205, 0.205, F + 0.71, F + 0.88, -0.215, -0.185, CLOTH, SEAT);
    if (across) put(-0.03, 0.03, F, F + 0.38, -0.1, 0.05, GREY, STEEL); else put(-0.25, 0.25, F, F + 0.38, -0.2, 0.17, INK, PLAIN, 2, 'b');
  }
  for (const [z, s] of [[1.62, -1], [2.98, 1]]) for (const [a, b] of [[-1.1, -0.61], [0.11, 1.12]]) { const w = z + s * 0.28, F = FLOOR; tube([[a + 0.02, F + 0.3, w], [a + 0.02, F + 0.92, w], [a + 0.09, F + 1.01, w], [b - 0.09, F + 1.01, w], [b - 0.02, F + 0.92, w], [b - 0.02, F, w]].slice(a < 0 ? 1 : 0), 0.017); }
  for (const e of [-1, 1]) { tube([[e * 0.62, FLOOR, 5.52], [e * 0.62, FLOOR + 0.72, 5.52], [e * 0.7, FLOOR + 0.8, 5.52], [e * 1.12, FLOOR + 0.8, 5.52]], 0.017); box(...(e < 0 ? [-1.15, -0.9] : [0.9, 1.15]), FLOOR, FLOOR + 0.78, 5.54, 5.58, INK, PLAIN, 2); }

  // ------------------------------------------------ things to hold on to
  for (const d of DOORS) { // a pole that parts in three and closes again
    tube([[0, FLOOR, d], [0, HIGH, d]], 0.018, ALU, 6); for (const s of [-1, 1]) tube([[0, FLOOR + 0.42, d], [s * 0.05, FLOOR + 0.62, d + s * 0.05], [s * 0.085, FLOOR + 0.95, d + s * 0.085], [s * 0.085, FLOOR + 1.25, d + s * 0.085], [s * 0.05, FLOOR + 1.58, d + s * 0.05], [0, FLOOR + 1.78, d]], 0.015); box(-0.05, 0.05, FLOOR, FLOOR + 0.015, d - 0.05, d + 0.05, ALU, STEEL);
  }
  for (const e of [-1, 1]) {
    tube([[e * 0.44, HIGH, FRONT + 0.5], [e * 0.44, 2.86, FRONT + 0.6], [e * 0.44, 2.86, 0], [e * 0.44, 2.86, Z1 - 0.45], [e * 0.44, HIGH, Z1 - 0.35]], 0.016);
    for (let z = -5.2; z < 7; z += 1.02) { const x = e * 0.44; tube([[x, 2.86, z], [x, 2.72, z]], 0.012, GREY, 3); tube([[x, 2.72, z], [x, 2.62, z - 0.035], [x, 2.52, z - 0.05], [x, 2.47, z], [x, 2.52, z + 0.05], [x, 2.62, z + 0.035], [x, 2.72, z]], 0.009, ALU, 3); }
    tube([[e * inX(1.9), 1.86, -5.62], [e * 1.03, 1.86, -5.66], [e * 1.03, 1.86, -6.8], [e * inX(1.9), 1.86, -6.84]], 0.016);
  }

  // ------------------------------------------------ the front: a shelf, the windscreen and its frame, the head with the board
  const at = (x, y, back = 0.012) => [x, y, Z0 + frontAt(x, y) + back], n = 8, half = (y) => sideX(y) - SCREEN_IN;
  plate([[-1.155, FLOOR, FRONT - 0.03], [1.155, FLOOR, FRONT - 0.03], [1.13, 1.7, FRONT - 0.03], [-1.13, 1.7, FRONT - 0.03]], [0, 0, 1], GREY, PLAIN, 1.3); plate([[-1.13, 1.66, FRONT - 0.027], [1.13, 1.66, FRONT - 0.027], [1.13, 1.7, FRONT - 0.027], [-1.13, 1.7, FRONT - 0.027]], [0, 0, 1], ALU, STEEL, 1.2);
  for (let i = 0; i < n; i++) { const x = (y, k) => -half(y) + (2 * half(y) * k) / n, y0 = SCREEN[0] - 0.02, y1 = SCREEN[1], mid = 2.4;
    plate([[-1.13 + (2.26 * i) / n, 1.7, FRONT - 0.03], [-1.13 + (2.26 * (i + 1)) / n, 1.7, FRONT - 0.03], at(x(y0, i + 1), y0), at(x(y0, i), y0)], [0, 1, 0], SHELL, PLAIN, 1);
    for (const [a, b] of [[y0, mid], [mid, y1]]) pane([at(x(a, i), a, 0.02), at(x(a, i + 1), a, 0.02), at(x(b, i + 1), b, 0.02), at(x(b, i), b, 0.02)]);
    plate([at(x(y1 - 0.02, i), y1 - 0.02), at(x(y1 - 0.02, i + 1), y1 - 0.02), [-1.05 + (2.1 * (i + 1)) / n, 2.86, FRONT - 0.1], [-1.05 + (2.1 * i) / n, 2.86, FRONT - 0.1]], [0, -1, 0], INK, PLAIN, 2);
  }
  plate([[-1.09, 2.86, FRONT - 0.1], [1.09, 2.86, FRONT - 0.1], [1.05, HIGH, FRONT], [-1.05, HIGH, FRONT]], [0, 0, 1], INK, PLAIN, 1.6);

  // ------------------------------------------------ the way into the other car: a frame, half of the bellows
  const w = 0.92, t = 2.94, a = Z1 - 0.12, b = Z1 + 0.36;
  for (const e of [-1, 1]) { plate([[e * inX(FLOOR), FLOOR, a], [e * w, FLOOR, a], [e * w, t, a], [e * inX(COVE), t, a]], [0, 0, -1], WALL, PLAIN, 1.2); plate([[e * 0.4, t, a], [e * inX(COVE), t, a], [e * 0.97, HIGH, a - 0.02], [e * 0.4, HIGH, a - 0.02]], [0, 0, -1], WALL, PLAIN, 1.3);
    for (let i = 0; i < 12; i++) { const z0 = a + ((b - a) * i) / 12, z1 = a + ((b - a) * (i + 1)) / 12, x = (k) => e * (k % 2 ? w - 0.03 : w), n1 = i % 2 ? 0.7 : -0.7; plate([[x(i), FLOOR, z0], [x(i + 1), FLOOR, z1], [x(i + 1), t, z1], [x(i), t, z0]], [-e * 0.7, 0, n1], SHELL, PLAIN, i % 2 ? 1.7 : 2.4); } }
  plate([[-0.4, t, a], [0.4, t, a], [0.4, HIGH, a - 0.02], [-0.4, HIGH, a - 0.02]], [0, 0, -1], WALL, PLAIN, 1.3); plate([[-w, t, a], [w, t, a], [w, t, b], [-w, t, b]], [0, -1, 0], SHELL, PLAIN, 2); plate([[-w, FLOOR + 0.004, a], [w, FLOOR + 0.004, a], [w, FLOOR + 0.004, b - 0.05], [-w, FLOOR + 0.004, b - 0.05]], [0, 1, 0], ALU, STEEL, 0.8);
  return { solid, glass };
}
