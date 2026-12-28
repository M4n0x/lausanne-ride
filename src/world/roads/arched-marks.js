// What hangs on the fronts of the Tunnel de la Barre (photographs of 2020, Wikimedia Commons "Tunnel de la Barre (1)" to "(5)", looked at only): the flood light over
// each crown, the plate with the name of the square, the blue board with the ways ahead in the east. Sizes ± 10 cm. Plain quads, drawn with arched.js. (The wall of
// posters in the passage beside it: src/world/subways/posters.js)
import { quad } from './grandpont.js';

const BLUE = [0.05, 0.2, 0.66], WHITE = [1.15, 1.15, 1.13];
// strokes of the letters on a field 4 wide and 6 high, small ones 4 high
const FONT = {
  V: [[0, 6, 2, 0, 4, 6]], C: [[4, 5, 3, 6, 1, 6, 0, 5, 0, 1, 1, 0, 3, 0, 4, 1]], N: [[0, 0, 0, 6, 4, 0, 4, 6]], L: [[0, 6, 0, 0, 3.4, 0]], M: [[0, 0, 0, 6, 2, 2.4, 4, 6, 4, 0]],
  a: [[0.4, 4, 2.6, 4, 3.2, 3.3, 3.2, 0], [3.2, 2.2, 0.8, 2.2, 0, 1.1, 0.8, 0, 3.2, 0.5]], l: [[1, 6, 1, 0]], o: [[1, 0, 0, 1, 0, 3, 1, 4, 2.4, 4, 3.4, 3, 3.4, 1, 2.4, 0, 1, 0]], r: [[0.4, 0, 0.4, 4], [0.4, 2.8, 1.6, 4, 2.4, 4]],
  b: [[0, 6, 0, 0, 2.4, 0, 3.4, 1, 3.4, 3, 2.4, 4, 0, 4]], e: [[0, 2.1, 3.4, 2.1, 3.4, 3, 2.4, 4, 1, 4, 0, 3, 0, 1, 1, 0, 3.2, 0.2]], n: [[0, 0, 0, 4], [0, 3, 1.2, 4, 2.4, 4, 3.2, 3.2, 3.2, 0]],
  t: [[1.2, 5.4, 1.2, 0.5, 2.4, 0], [0, 4, 2.4, 4]], u: [[0, 4, 0, 0.8, 0.9, 0, 2.2, 0, 3.2, 1], [3.2, 4, 3.2, 0]], c: [[3.2, 3.4, 2.4, 4, 1, 4, 0, 3, 0, 1, 1, 0, 2.4, 0, 3.2, 0.6]], h: [[0, 6, 0, 0], [0, 3, 1.2, 4, 2.4, 4, 3.2, 3.2, 3.2, 0]],
};
FONT.â = [...FONT.a, [0.6, 5, 1.7, 6, 2.8, 5]];
export const letters = Object.keys(FONT);

/** sheet(x0, x1, y0, y1, colour, out): a rectangle on a board; x to the right as one reads it */
const pen = (g, P, n) => ({
  sheet: (x0, x1, y0, y1, c, out = 0) => quad(g, [P(x0, y0, out), P(x1, y0, out), P(x1, y1, out), P(x0, y1, out)], n, c),
  stroke(p, w, c, out) {
    for (let i = 0; i + 3 < p.length; i += 2) {
      const [a, b, d, e] = p.slice(i, i + 4), l = Math.hypot(d - a, e - b), u = ((d - a) / l) * w / 2, v = ((e - b) / l) * w / 2;
      quad(g, [P(a - u + v, b - v - u, out), P(d + u + v, e + v - u, out), P(d + u - v, e + v + u, out), P(a - u - v, b - v + u, out)], n, c);
    }
  },
  text(s, x, y, h, c, out) { for (const ch of s) { for (const q of FONT[ch] ?? []) this.stroke(q.map((v, i) => (i % 2 ? y : x) + (v * h) / 6), h * 0.13, c, out); x += (ch === 'l' ? 0.4 : ch === ' ' ? 0.5 : ch === 'r' || ch === 't' ? 0.55 : 0.78) * h; } },
});

export function drawMarks(g, [W, X], at) {
  const face = (F, u) => (x, y, out = 0) => { const [a, b] = at(F, x, u + out); return [a, F.road + y, b]; }, out3 = (F) => [F.n[0], 0, F.n[1]];
  // ---- flood lights over the crowns (one reads the west front with its side `r` on the right, the east front the other way round)
  for (const F of [W, X]) {
    const c = [0.95, 0.95, 0.93], y0 = F.high + 0.3, y1 = y0 + 0.3, u = 0.62, p = face(F, 0);
    const s = (f, n) => quad(g.concrete, f, n, c);
    s([p(-0.42, y0, u), p(0.42, y0, u), p(0.42, y1, u), p(-0.42, y1, u)], out3(F)); s([p(-0.42, y1, 0.05), p(0.42, y1, 0.05), p(0.42, y1, u), p(-0.42, y1, u)], [0, 1, 0]); s([p(-0.42, y0, 0.05), p(0.42, y0, 0.05), p(0.42, y0, u), p(-0.42, y0, u)], [0, -1, 0]);
    for (const k of [-1, 1]) s([p(k * 0.42, y0, 0.05), p(k * 0.42, y0, u), p(k * 0.42, y1, u), p(k * 0.42, y1, 0.05)], [k * F.r[0], 0, k * F.r[1]]);
  }
  // ---- the plate of the square on the smooth stones right of the west arch
  pen(g.concrete, face(W, 0.04), out3(W)).sheet(4.95, 5.7, 2.45, 2.77, BLUE);
  // ---- the blue board right of the east arch: straight on, and right
  const flip = face(X, 0.06), B = pen(g.concrete, (x, y, o) => flip(-x, y, o), out3(X)), x0 = 4.62, y0 = 1.3;
  B.sheet(x0 - 0.03, x0 + 1.48, y0 - 0.03, y0 + 1.71, WHITE); B.sheet(x0, x0 + 1.45, y0, y0 + 1.68, BLUE, 0.006);
  const w = (p, k = 0.075) => B.stroke(p, k, WHITE, 0.012);
  w([x0 + 0.3, y0 + 0.14, x0 + 0.3, y0 + 1.0]); w([x0 + 0.16, y0 + 0.84, x0 + 0.3, y0 + 1.04, x0 + 0.44, y0 + 0.84]);
  w([x0 + 0.3, y0 + 0.5, x0 + 0.86, y0 + 0.68]); w([x0 + 0.7, y0 + 0.79, x0 + 0.9, y0 + 0.69, x0 + 0.76, y0 + 0.51]);
  B.sheet(x0 + 1.0, x0 + 1.3, y0 + 0.6, y0 + 0.8, [0.08, 0.5, 0.26], 0.012);
  B.text('Vallorbe', x0 + 0.12, y0 + 1.42, 0.17, WHITE, 0.012); B.text('Centre', x0 + 0.12, y0 + 1.18, 0.17, WHITE, 0.012);
  B.text('Neuchâtel', x0 + 0.46, y0 + 0.31, 0.14, WHITE, 0.012); B.text('Le Mont', x0 + 0.6, y0 + 0.09, 0.14, WHITE, 0.012);
}
