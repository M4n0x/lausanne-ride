// The front car of an m2 from inside, up to the window with no driver behind it. Car frame of vehicles.js: x to the right, y over the rails, z backwards, nose at -z.
// Photos: speckled beige floor, seats with a blue pattern, cream ceiling with two strips of light, blue panels beside the doors, steel poles. Guessed: the small desk
// under the front window and the wall behind the last seat (the real train is open to its second car). Pure geometry (Node-safe).
import { Kit, PLAIN, LAMP, STEEL, SEAT, SPECK, SIGN } from './kit.js';
import { FLOOR } from './stations-plan.js';

const W = 1.15, TOP = 3.05, Z0 = -7.3, Z1 = 7.2, SILL = 1.52, LINTEL = 2.62, DOOR = [-4.55, 0.05, 4.65], HALF = 0.65;
const CREAM = [0.72, 0.7, 0.64], BLUE = [0.05, 0.1, 0.42], GREY = [0.36, 0.37, 0.38], INK = [0.05, 0.05, 0.06], ALU = [0.6, 0.6, 0.6];
/** where the eyes of a rider are who stands with the bike behind the front window: the bike's middle */
export const STAND = { x: 0, z: -5.95 };

export function buildCabin(display) {
  const k = new Kit(([x, y, z]) => {
    let g = 0;
    for (const e of [-0.62, 0.62]) { const d = (x - e) ** 2 + (y - 3) ** 2 + Math.max(0, -6.6 - z) ** 2; g += 1 / (1 + 0.45 * d); }
    return 0.06 + 0.075 * Math.min(1.3, g);
  });
  const quad = (a, b, c, d, col, kind = PLAIN, uv, f = 1) => k.quad([a, b, c, d], col, kind, uv, f);
  const side = (e, x, z0, z1, y0, y1, c, kind = PLAIN, f = 1) => { // a plate in a side wall
    const n = Math.max(1, Math.round((z1 - z0) / 1.4)); for (let i = 0; i < n; i++) { const a = z0 + ((z1 - z0) * i) / n, b = z0 + ((z1 - z0) * (i + 1)) / n; quad([e * x, y0, a], [e * x, y0, b], [e * x, y1, b], [e * x, y1, a], c, kind, [[a, y0], [b, y0], [b, y1], [a, y1]], f); }
  };
  const box = (x0, x1, y0, y1, z0, z1, c, kind = PLAIN, f = 1) => {
    const P = (x, y, z) => [x, y, z], U = (a, b) => [[0, 0], [a, 0], [a, b], [0, b]];
    for (const x of [x0, x1]) quad(P(x, y0, z0), P(x, y0, z1), P(x, y1, z1), P(x, y1, z0), c, kind, U(z1 - z0, y1 - y0), f * 0.85);
    for (const z of [z0, z1]) quad(P(x0, y0, z), P(x1, y0, z), P(x1, y1, z), P(x0, y1, z), c, kind, U(x1 - x0, y1 - y0), f * 0.8);
    quad(P(x0, y1, z0), P(x1, y1, z0), P(x1, y1, z1), P(x0, y1, z1), c, kind, U(x1 - x0, z1 - z0), f); quad(P(x0, y0, z0), P(x1, y0, z0), P(x1, y0, z1), P(x0, y0, z1), c, kind, U(x1 - x0, z1 - z0), f * 0.5);
  };
  const pole = (x, z, y0, y1, r = 0.018) => { for (let i = 0; i < 6; i++) { const a = (i / 6) * 2 * Math.PI, b = ((i + 1) / 6) * 2 * Math.PI, f = 0.65 + 0.35 * Math.sin(a + 0.5); quad([x + Math.cos(a) * r, y0, z + Math.sin(a) * r], [x + Math.cos(b) * r, y0, z + Math.sin(b) * r], [x + Math.cos(b) * r, y1, z + Math.sin(b) * r], [x + Math.cos(a) * r, y1, z + Math.sin(a) * r], ALU, STEEL, undefined, f); } };
  // floor and ceiling
  for (let z = Z0; z < Z1 - 0.01; z += 1.45) for (const [a, b] of [[-W, 0], [0, W]]) {
    quad([a, FLOOR, z], [b, FLOOR, z], [b, FLOOR, z + 1.45], [a, FLOOR, z + 1.45], [0.5, 0.46, 0.38], SPECK, [[a, z], [b, z], [b, z + 1.45], [a, z + 1.45]]);
    const s = a < 0 ? -1 : 1;
    quad([s * 0.42, TOP, z], [0, TOP + 0.03, z], [0, TOP + 0.03, z + 1.45], [s * 0.42, TOP, z + 1.45], CREAM, PLAIN, undefined, 0.8);
    quad([s * 0.78, TOP - 0.03, z], [s * W, LINTEL + 0.18, z], [s * W, LINTEL + 0.18, z + 1.45], [s * 0.78, TOP - 0.03, z + 1.45], CREAM);
    if (z > Z0 + 1) quad([s * 0.42, TOP, z], [s * 0.78, TOP - 0.03, z], [s * 0.78, TOP - 0.03, z + 1.4], [s * 0.42, TOP, z + 1.4], [0.3, 0.29, 0.26], LAMP);
    else quad([s * 0.42, TOP, z], [s * 0.78, TOP - 0.03, z], [s * 0.78, TOP - 0.03, z + 1.45], [s * 0.42, TOP, z + 1.45], CREAM, PLAIN, undefined, 0.6);
  }
  // sides: the same panes as outside (material.js), doors between
  for (const e of [-1, 1]) {
    side(e, W, Z0, Z1, LINTEL, LINTEL + 0.18, CREAM);
    const free = [[Z0, DOOR[0] - HALF], [DOOR[0] + HALF, DOOR[1] - HALF], [DOOR[1] + HALF, DOOR[2] - HALF], [DOOR[2] + HALF, Z1]];
    for (const [a, b] of free) {
      side(e, W, a, b, FLOOR, SILL, CREAM); side(e, W - 0.03, a, b, SILL - 0.03, SILL + 0.02, GREY, STEEL);
      const posts = new Set([a, b]); for (let i = -6; i < 7; i++) { const z = i * 1.45 - 0.4; if (z > a && z < b) posts.add(z); }
      for (const z of posts) box(e > 0 ? W - 0.05 : -W, e > 0 ? W : -W + 0.05, SILL, LINTEL, Math.max(a, z - 0.07), Math.min(b, z + 0.07), CREAM, PLAIN, 0.8);
      if (a === Z0) side(e, W - 0.001, Z0, Z0 + 0.35, SILL, LINTEL, CREAM, PLAIN, 0.7); // the corner beside the front window
    }
    for (const d of DOOR) {
      for (const s of [-1, 1]) { // two leaves with their windows, a blue panel beside them
        const a = d + (s < 0 ? -HALF : 0), b = a + HALF, x = W + 0.02;
        side(e, x, a, b, FLOOR, 1.42, ALU, STEEL, 0.8); side(e, x, a, a + 0.07, 1.42, LINTEL, ALU, STEEL, 0.8); side(e, x, b - 0.07, b, 1.42, LINTEL, ALU, STEEL, 0.8);
        box(e > 0 ? W - 0.34 : -W, e > 0 ? W : -W + 0.34, FLOOR + 0.2, FLOOR + 1.05, d + s * (HALF + 0.04) - 0.012, d + s * (HALF + 0.04) + 0.012, BLUE); pole(e * (W - 0.34), d + s * (HALF + 0.04), FLOOR, TOP - 0.03);
      }
      quad([e * (W - 0.005), LINTEL + 0.02, d - 0.6 * e], [e * (W - 0.005), LINTEL + 0.02, d + 0.6 * e], [e * (W - 0.005), LINTEL + 0.16, d + 0.6 * e], [e * (W - 0.005), LINTEL + 0.16, d - 0.6 * e], [1, 1, 1], SIGN, [[display[0], display[1]], [display[2], display[1]], [display[2], display[3]], [display[0], display[3]]], 1.3);
    }
    // seats in pairs along the walls between the doors
    for (const [a, b] of free.slice(1)) for (let z = a + 0.42; z < b - 0.35; z += 0.5) {
      const x0 = e > 0 ? W - 0.5 : -W + 0.05, x1 = x0 + 0.45;
      box(x0, x1, FLOOR + 0.38, FLOOR + 0.47, z - 0.22, z + 0.22, [0.1, 0.16, 0.5], SEAT); box(e > 0 ? W - 0.1 : -W + 0.02, e > 0 ? W - 0.02 : -W + 0.1, FLOOR + 0.47, FLOOR + 1.0, z - 0.22, z + 0.22, [0.1, 0.16, 0.5], SEAT);
      box(x0 + 0.1, x1 - 0.1, FLOOR, FLOOR + 0.38, z - 0.05, z + 0.05, GREY, STEEL, 0.7);
    }
  }
  for (const d of DOOR.slice(1)) pole(0, d, FLOOR, TOP + 0.02, 0.022);
  for (const x of [-0.42, 0.42]) box(x - 0.014, x + 0.014, TOP - 0.17, TOP - 0.142, -5, 6.6, ALU, STEEL);
  // the front: a frame round the window, the desk under it, the head with the display
  const zf = -7.42, wx = 1.0, y0 = 1.5, y1 = 2.82;
  for (const e of [-1, 1]) quad([e * wx, FLOOR, zf + 0.02], [e * (W + 0.02), FLOOR, Z0 + 0.1], [e * (W + 0.02), LINTEL + 0.2, Z0 + 0.1], [e * wx, y1 + 0.1, zf + 0.12], [0.2, 0.2, 0.21], PLAIN, undefined, 0.8);
  quad([-wx, FLOOR, zf], [wx, FLOOR, zf], [wx, y0, zf], [-wx, y0, zf], INK);
  quad([-1.12, 1.44, -6.92], [1.12, 1.44, -6.92], [1.12, y0 + 0.02, zf], [-1.12, y0 + 0.02, zf], INK, PLAIN, undefined, 0.9);
  quad([-1.12, FLOOR, -6.98], [1.12, FLOOR, -6.98], [1.12, 1.44, -6.92], [-1.12, 1.44, -6.92], [0.42, 0.43, 0.44]);
  quad([-1.12, 1.41, -6.915], [1.12, 1.41, -6.915], [1.12, 1.45, -6.92], [-1.12, 1.45, -6.92], ALU, STEEL);
  quad([-W, y1, zf + 0.14], [W, y1, zf + 0.14], [W, TOP + 0.03, -6.98], [-W, TOP + 0.03, -6.98], [0.2, 0.2, 0.21], PLAIN, undefined, 0.8);
  // rounded corners of the pane
  for (const [sx, y, s] of [[-1, y0, 1], [1, y0, 1], [-1, y1, -1], [1, y1, -1]]) for (let i = 0; i < 4; i++) {
    const r = 0.17, p = (a) => [sx * (wx - r + r * Math.sin(a)), y + s * (r - r * Math.cos(a)), zf + (y > 2 ? 0.13 : 0.01)], a = (i / 4) * (Math.PI / 2), b = ((i + 1) / 4) * (Math.PI / 2), c = [sx * wx, y, zf + (y > 2 ? 0.13 : 0.01)];
    quad(c, p(a), p(b), c, INK);
  }
  // the wall at the back, with its window dark
  quad([-W, FLOOR, Z1], [W, FLOOR, Z1], [W, TOP, Z1], [-W, TOP, Z1], CREAM, PLAIN, undefined, 0.8); quad([-0.5, FLOOR + 0.05, Z1 - 0.01], [0.5, FLOOR + 0.05, Z1 - 0.01], [0.5, 2.8, Z1 - 0.01], [-0.5, 2.8, Z1 - 0.01], GREY, STEEL); quad([-0.36, 1.6, Z1 - 0.02], [0.36, 1.6, Z1 - 0.02], [0.36, 2.6, Z1 - 0.02], [-0.36, 2.6, Z1 - 0.02], INK);
  return k;
}
/** the lit board over the front window: corners in the car, for its own picture */
export const BOARD = [[-0.55, 2.83, -7.05], [0.55, 2.83, -7.05], [0.55, 2.99, -7.03], [-0.55, 2.99, -7.03]];
