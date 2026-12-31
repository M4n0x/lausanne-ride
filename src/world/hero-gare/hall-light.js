// Light of the halls (w29), laid into the colours of their surfaces when they are built. The game lights a building from outside only: inside, every face gets the
// light of a room (sky/rooms.js), whatever window stands before it. So each corner of the model is multiplied by (light of the windows, lamps and shops there) / (what the game gives a face of that
// direction and height). Node-safe.
import { HALL, SHOP_BAYS } from './hall-plan.js';
import { roomLight } from '../sky/rooms.js';

/** Light of the halls against that of the shade before their doors, and of what shines or lets the day in (material 'lit'): the eye of the camera opens inside (render/post.js), so only the
 *  difference to the outside counts, and that to the light of whoever comes in (sky/rooms.js). */
const DIM = 0.7, GLOW = 0.85;

/** What the game's own light makes of a face of tone 0.5 in the halls: up to 6 m over the floor half the light of a room, over that, by height, faces up, down, north, south, west, east as test
 *  plates showed them in the running game (they change with ROOMS in hall-plan.js and with the light of the town). */
const LOW = 453.4, OWN = {
  great: { ys: [456, 458, 460, 462, 464, 469.4],
    up: [[0.07, 0.067, 0.063], [0.046, 0.042, 0.039], [0.029, 0.026, 0.024], [0.041, 0.04, 0.043], [0.039, 0.042, 0.053], [0.029, 0.038, 0.054]], down: [[0.045, 0.042, 0.037], [0.045, 0.04, 0.032], [0.048, 0.04, 0.031], [0.075, 0.06, 0.048], [0.084, 0.07, 0.056], [0.084, 0.071, 0.059]],
    n: [[0.059, 0.055, 0.051], [0.047, 0.043, 0.038], [0.043, 0.037, 0.03], [0.062, 0.055, 0.05], [0.068, 0.063, 0.062], [0.063, 0.06, 0.064]], s: [[0.059, 0.055, 0.051], [0.048, 0.043, 0.038], [0.044, 0.037, 0.03], [0.063, 0.055, 0.05], [0.071, 0.065, 0.063], [0.065, 0.062, 0.066]],
    w: [[0.06, 0.056, 0.052], [0.049, 0.044, 0.039], [0.047, 0.041, 0.033], [0.074, 0.064, 0.058], [0.086, 0.08, 0.078], [0.084, 0.079, 0.078]], e: [[0.058, 0.054, 0.05], [0.046, 0.042, 0.037], [0.04, 0.034, 0.028], [0.057, 0.05, 0.046], [0.063, 0.058, 0.057], [0.058, 0.056, 0.059]] },
  c: { ys: [454.6, 456, 457.5, 459, 460],
    up: [[0.088, 0.085, 0.079], [0.068, 0.065, 0.061], [0.049, 0.046, 0.043], [0.029, 0.026, 0.023], [0.031, 0.028, 0.026]], down: [[0.044, 0.042, 0.04], [0.044, 0.041, 0.036], [0.044, 0.039, 0.032], [0.044, 0.037, 0.028], [0.053, 0.044, 0.034]],
    n: [[0.067, 0.064, 0.06], [0.058, 0.054, 0.05], [0.049, 0.045, 0.04], [0.041, 0.034, 0.028], [0.045, 0.039, 0.032]], s: [[0.067, 0.064, 0.06], [0.058, 0.054, 0.05], [0.049, 0.045, 0.04], [0.041, 0.034, 0.028], [0.046, 0.04, 0.033]],
    w: [[0.068, 0.065, 0.06], [0.06, 0.056, 0.051], [0.051, 0.046, 0.042], [0.043, 0.037, 0.03], [0.05, 0.043, 0.037]], e: [[0.066, 0.062, 0.058], [0.056, 0.052, 0.048], [0.047, 0.043, 0.038], [0.037, 0.031, 0.025], [0.041, 0.036, 0.029]] },
};
const DIRS = (n) => [n[0] > 0 ? 'e' : 'w', n[1] > 0 ? 'up' : 'down', n[2] > 0 ? 's' : 'n'];
function own(T, y, n, out) {
  const R = roomLight(n), Y = T.ys, D = DIRS(n); for (let c = 0; c < 3; c++) out[c] = R[c] / 2; if (y <= LOW) return out;
  let k = 0; while (k < Y.length - 1 && y > Y[k]) k++; const y0 = k ? Y[k - 1] : LOW, t = Math.min(1, Math.max(0, (y - y0) / (Y[k] - y0)));                                    // between row k − 1 (or the room below) and row k
  for (let c = 0; c < 3; c++) { let a = 0, b = 0; for (let q = 0; q < 3; q++) { const w = n[q] * n[q], L = T[D[q]]; b += w * L[k][c]; if (k) a += w * L[k - 1][c]; } out[c] = (k ? a : out[c]) * (1 - t) + b * t; } return out;
}

/** Bright faces that light a hall: { p: middle, n: direction, area, c: its light }. */
const DAY = [0.95, 1, 1.06], WARM = [1.07, 0.98, 0.83];
const face = (p, n, area, c, k = 1) => ({ p, n, area, c: c.map((x) => x * k) });
export const OFFS = [0.98, 2.95, 4.8, 6.85, 8.68];
export const GREAT_LIGHT = {
  own: 'great',
  base: [0.202, 0.197, 0.19],                      // light that has been round the hall, a little warm from its stone
  faces: [
    ...OFFS.flatMap((d) => [-1, 1].flatMap((s) => [face([HALL.mid + s * d, 463.3, HALL.glass.n], [0, 0, 1], 10, DAY, 0.85), face([HALL.mid + s * d, 463.3, HALL.glass.s], [0, 0, -1], 10, DAY, 1.15)])),
    face([HALL.mid, 450.4, -0.8], [0, 0, 1], 34, DAY, 0.2),
    ...SHOP_BAYS.west.mid.map((v) => face([98.5, 450, v], [1, 0, 0], 1.6, WARM, 0.5)), ...SHOP_BAYS.east.mid.map((v) => face([115.5, 450, v], [-1, 0, 0], 1.6, WARM, 0.5)),
    ...[105.1, 107.2, 109.35].map((u) => face([u, 457.6, 8.3], [0, -1, 0], 1.6, WARM, 1.2)),
  ],
  // lamps at the feet of the columns, pointing up: [u, y, v, strength]
  lamps: [-9.7, -7.77, -3.88, 0, 3.88, 7.77, 9.7].flatMap((d) => [[HALL.mid + d, 458.6, 19.75, 1], [HALL.mid + d, 458, -3.35, 0.7]]),
};
const LAMP = [1.5, 0.95, 0.42];

/** Light at p on a face looking to n, per colour: what a white wall there shows. */
export function lightAt(S, p, n, out = [0, 0, 0]) {
  let [r, g, b] = S.base; const k = 0.8 + 0.2 * n[1]; r *= k; g *= k; b *= k;                      // (a little less from the dark floor)
  for (const f of S.faces) {
    const x = f.p[0] - p[0], y = f.p[1] - p[1], z = f.p[2] - p[2], q = x * n[0] + y * n[1] + z * n[2]; if (q <= 0) continue; const w = -(x * f.n[0] + y * f.n[1] + z * f.n[2]); if (w <= 0) continue;
    const d2 = x * x + y * y + z * z, e = (q * w * f.area) / (d2 * (Math.PI * d2 + f.area)); r += e * f.c[0]; g += e * f.c[1]; b += e * f.c[2];
  }
  for (const [u, y, v, s] of S.lamps ?? []) { const x = p[0] - u, h = p[1] - y, z = p[2] - v; if (h < 0.05 || Math.abs(x) > 6 || Math.abs(z) > 6) continue; const d2 = x * x + h * h + z * z, d = Math.sqrt(d2), c = -(x * n[0] + h * n[1] + z * n[2]) / d, a = h / d; if (c <= -0.2) continue; const e = (s * a ** 6 * Math.max(0.12, c)) / (0.35 + d2 * 0.55); r += e * LAMP[0]; g += e * LAMP[1]; b += e * LAMP[2]; }
  out[0] = r * DIM; out[1] = g * DIM; out[2] = b * DIM; return out;
}

/** The same for a picture that does not shine itself but is drawn with what does. */
export const shownAt = (S, p, n) => lightAt(S, p, n).map((x) => x / GLOW);

const LIT = ['stone', 'metal', 'roof'];
/** Runs `draw` and lays the light of S over all it has added; S.dim(p) = share of the light that comes there (a deep doorway). */
export function lighted(B, S, draw) {
  const from = [...LIT, 'lit'].map((m) => B.parts[m]?.n ?? 0); draw(); const E = [0, 0, 0], O = [0, 0, 0], p = [0, 0, 0], n = [0, 0, 0], T = OWN[S.own];
  LIT.forEach((m, k) => {
    const P = B.parts[m]; if (!P) return;
    for (let i = 3 * from[k]; i < 3 * P.n; i += 3) {
      for (let q = 0; q < 3; q++) { p[q] = P.pos[i + q]; n[q] = P.nrm[i + q]; } const d = S.dim ? S.dim(p) : 1; lightAt(S, p, n, E); own(T, p[1], n, O);
      for (let q = 0; q < 3; q++) P.col[i + q] *= Math.min(7, (d * E[q] * 0.5) / O[q]);
    }
  });
  const P = B.parts.lit; if (P) for (let i = 3 * from[LIT.length]; i < 3 * P.n; i++) P.col[i] *= GLOW;
}
