// Lettering with a stroke font of our own (no logo files): signs of the landing stage, name on the steamer. Node-safe.
import { PART } from './builder.js';
import { BITS } from './format.js';

const H = BITS.HULL;
// ---------------------------------------------------------------- stroke font (2 × 3 cell)
const G = {
  C: [[2, 3, 0, 3], [0, 3, 0, 0], [0, 0, 2, 0]],
  G: [[2, 3, 0, 3], [0, 3, 0, 0], [0, 0, 2, 0], [2, 0, 2, 1.4], [2, 1.4, 1, 1.4]],
  N: [[0, 0, 0, 3], [0, 3, 2, 0], [2, 0, 2, 3]],
  L: [[0, 3, 0, 0], [0, 0, 2, 0]],
  A: [[0, 0, 1, 3], [1, 3, 2, 0], [0.45, 1.2, 1.55, 1.2]],
  U: [[0, 3, 0, 0], [0, 0, 2, 0], [2, 0, 2, 3]],
  S: [[2, 3, 0, 3], [0, 3, 0, 1.5], [0, 1.5, 2, 1.5], [2, 1.5, 2, 0], [2, 0, 0, 0]],
  E: [[2, 3, 0, 3], [0, 3, 0, 0], [0, 0, 2, 0], [0, 1.5, 1.5, 1.5]],
  O: [[0, 0, 2, 0], [2, 0, 2, 3], [2, 3, 0, 3], [0, 3, 0, 0]],
  H: [[0, 0, 0, 3], [2, 0, 2, 3], [0, 1.5, 2, 1.5]],
  V: [[0, 3, 1, 0], [1, 0, 2, 3]],
  I: [[1, 0, 1, 3]],
  R: [[0, 0, 0, 3], [0, 3, 2, 3], [2, 3, 2, 1.5], [2, 1.5, 0, 1.5], [1, 1.5, 2, 0]],
  T: [[0, 3, 2, 3], [1, 0, 1, 3]],
  M: [[0, 0, 0, 3], [0, 3, 1, 1.4], [1, 1.4, 2, 3], [2, 3, 2, 0]],
  Y: [[0, 3, 1, 1.5], [2, 3, 1, 1.5], [1, 1.5, 1, 0]],
  '-': [[0.4, 1.5, 1.6, 1.5]],
  ' ': [],
};
export const textWidth = (s) => s.length * 2.9 - 0.9;

/** Lettering in a vertical plane: o = bottom-left (world), r = unit right vector (x, z), n = facing normal. */
export function letter(b, text, o, r, n, k, part = PART.SWHITE) {
  const w = 0.2 * k;
  text.split('').forEach((ch, i) => {
    for (const [x0, y0, x1, y1] of G[ch] || []) {
      const ax = (i * 2.9 + x0) * k, ay = y0 * k, bx = (i * 2.9 + x1) * k, by = y1 * k;
      const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1;
      const px = (-dy / L) * w / 2, py = (dx / L) * w / 2;           // stroke half-width (in the plane)
      const ex = (dx / L) * w / 2, ey = (dy / L) * w / 2;            // square caps
      const P = (u, v) => [o[0] + r[0] * u + n[0] * 0.012, o[1] + v, o[2] + r[1] * u + n[1] * 0.012];
      b.fan([P(ax - ex + px, ay - ey + py), P(bx + ex + px, by + ey + py), P(bx + ex - px, by + ey - py), P(ax - ex - px, ay - ey - py)], [n[0], 0, n[1]], part, H);
    }
  });
}
