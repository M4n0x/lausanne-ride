// What stands on the park and ride of Ouchy, and the mouth of the Parking du Port d'Ouchy beside the kebab bar (w19, report 110). Bays, arrows and cars come with the
// streets (pipeline/roads/lots.json), hedges with the ground cover (pipeline/cover/rhodanie.json), walls with the walls (pipeline/walls/yards.json `lot-ouchy-…`).
// Node-safe. Owner: sagrave.
import { hex, mul } from '../hero-lakeside/kit.js';

const O = [-1112.1, 520.6], D = [0.73614, 0.67683];
/** The frame of the park and ride: u along the Chemin des Pêcheurs from the Chemin de Bellerive, v towards the lake. */
export const pr = (u, v) => [O[0] + u * D[0] - v * D[1], O[1] + u * D[1] + v * D[0]];
/** Lamp masts, foot and height of the light: laser of 2025. The light is one flat plate, 3.9 × 1.2 m, that falls 0.9 m from the car park to the path. */
export const LAMPS = [18.2, 54.3, 90.2, 126.1, 162.1, 198.1].map((u) => [u, 5.35]), LAMP_H = 13.6;
/** Signs at the three drives in: [u, v, the way its face looks (u, v)]. Where exactly they stand is assumed. */
export const SIGNS = [[3.6, -3.4, -1, 0], [3.6, -27.4, -1, 0], [219.5, -27.6, 1, 0],
  [270.2, -69.0, -0.160, -0.987, 'P']];      // the board before the ramp of the Parking du Port d'Ouchy (place from the photo)
/** Tables of the snack bar on the promenade (photo of 2023): [x, z, turn]. */
export const TABLES = [[-834.3, 657.8, 0.4], [-835.2, 659.4, 0.5], [-831.8, 659.6, 0.3], [-832.9, 661, 0.45]];
/** The mouth: the two ends of the opening in the wall `lot-ouchy-bouche`, seen from the ramp, and its top (laser: wall top 375.4, roadway 372.5). */
export const MOUTH = { a: [-843.05, 662.3], b: [-845.0, 668.3], top: 374.75, out: [-0.951, -0.309] };

/** Parapets on the walls beside the ramp and along the promenade, 1 to 1.2 m over the ground behind (laser of 2025): [x, z, top]; and the railing on the other side of the ramp, 0.8 m: [x, z, ground]. */
export const PARAPETS = [
  [[-841.3, 657.2, 376.35], [-842.6, 660.2, 376.4], [-843.4, 663.5, 376.55], [-844.6, 667.0, 376.7], [-845.4, 669.4, 376.7]],
  [[-845.0, 670.6, 376.63], [-840.4, 674.9, 376.63], [-838.6, 673.2, 376.6], [-836.5, 671.6, 376.5], [-834.4, 669.2, 376.5], [-832.6, 667.3, 376.5], [-831.6, 666.1, 376.4], [-829.9, 664.3, 376.3]],
  // the footpath's ramp runs between these two, open at its head
  [[-837.2, 675.2, 375.38], [-836.2, 674.3, 375.35], [-834.6, 672.4, 375.5], [-831.6, 669.3, 375.8], [-830.2, 667.8, 375.93], [-828.9, 666.3, 376.08], [-827.9, 665.3, 376.18], [-827.2, 663.8, 376.26], [-821.2, 664.5, 376.28]],
  [[-809.0, 668.9, 376.32], [-806.6, 671.5, 376.32], [-804.3, 674.3, 376.37], [-801.7, 676.7, 376.37], [-796.0, 680.0, 376.37], [-789.0, 682.2, 376.42], [-785.0, 684.35, 376.42]],
  [[-782.3, 686.7, 376.45], [-778.5, 692.0, 376.45]],
];
export const RAIL = [[-846.4, 669.6, 374.2], [-848.9, 668.0, 374.3], [-850.9, 666.0, 374.4], [-852.9, 664.0, 374.4], [-854.9, 662.0, 374.45]], RAIL_H = 0.8;
/** The same lines 0.12 m behind the face of the wall, where the parapet stands. */
export const crest = (l, d = 0.12) => l.map((q, i) => { const a = l[Math.max(0, i - 1)], b = l[Math.min(l.length - 1, i + 1)], n = Math.hypot(b[0] - a[0], b[1] - a[1]); return [q[0] + ((b[1] - a[1]) / n) * d, q[1] - ((b[0] - a[0]) / n) * d, q[2]]; });

const BLUE = hex('#1f56a5'), WHITE = hex('#eceeec'), POLE = hex('#8d9498'), LENS = hex('#d9dcd6'), DARK = hex('#0e0f10'), RIM = hex('#b3b0a6'), RED = hex('#a83a34');
const P = (u, v, y) => { const [x, z] = pr(u, v); return [x, y, z]; };
// strokes of the letters on a field 3 wide and 5 high: [x0, y0, x1, y1]
const LETTER = {
  P: [[0, 0, 0.8, 5], [0.8, 4.2, 2.4, 5], [0.8, 2, 2.4, 2.8], [2.2, 2.4, 3, 4.6]], '+': [[0.2, 2.1, 2.8, 2.9], [1.1, 1.2, 1.9, 3.8]],
  R: [[0, 0, 0.8, 5], [0.8, 4.2, 2.4, 5], [0.8, 2, 2.4, 2.8], [2.2, 2.4, 3, 4.6], [1.6, 1, 2.3, 2], [2.2, 0, 3, 1.2]],
};

export function parking(whole, fine, ground) {
  for (const [u, v] of LAMPS) {
    const [x, z] = pr(u, v), g = ground(x, z);
    whole.lathe('paint', x, z, [[0.14, g - 0.3], [0.12, g + 5], [0.075, g + LAMP_H - 0.15]], 6, POLE);
    const at = (a, b, dy) => P(u + a, v + b, g + LAMP_H + 0.02 - b * 0.235 + dy), c = [[-0.6, -1.75], [0.6, -1.75], [0.6, 2.15], [-0.6, 2.15]];
    const lo = c.map(([a, b]) => at(a, b, -0.1)), hi = c.map(([a, b]) => at(a, b, 0.06));
    whole.quad('paint', ...lo, LENS, [0, -1, 0]); whole.quad('paint', ...hi, POLE, [0, 1, 0]);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, n = [lo[i][0] + lo[j][0] - 2 * x, 0, lo[i][2] + lo[j][2] - 2 * z]; whole.quad('paint', lo[i], lo[j], hi[j], hi[i], mul(POLE, 0.8), n); }
  }
  for (const [u, v, a, b, text = 'P+R'] of SIGNS) {
    const [x, z] = pr(u, v), g = ground(x, z), q = (s, y, d) => P(u + a * d - b * s, v + b * d + a * s, g + y), n = [a * D[0] - b * D[1], 0, a * D[1] + b * D[0]];
    fine.strut('paint', [x, g - 0.3, z], [x, g + 3.1, z], 0.07, POLE);
    const plate = (s0, y0, s1, y1, d, col, m = 1) => fine.quad('paint', q(s0, y0, d), q(s1, y0, d), q(s1, y1, d), q(s0, y1, d), col, n.map((e) => e * m));
    plate(-0.5, 2.3, 0.5, 3.1, 0.05, WHITE); plate(-0.47, 2.33, 0.47, 3.07, 0.054, BLUE); plate(-0.5, 2.3, 0.5, 3.1, 0.04, POLE, -1);
    // (read from in front: right on the plate is the reader's right, −s when the face looks along +d with s to its left)
    [...text].forEach((l, i) => { for (const [x0, y0, x1, y1] of LETTER[l]) { const e = (t) => (i - (text.length - 1) / 2) * 0.3 - 0.12 + t * 0.08; plate(-e(x0), 2.45 + y0 * 0.1, -e(x1), 2.45 + y1 * 0.1, 0.058, WHITE); } });
  }
  for (const l of PARAPETS.map((q) => crest(q))) for (let i = 1; i < l.length; i++) {      // in pieces that follow the ground
    const [p, q] = [l[i - 1], l[i]], m = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 4)), at = (t) => p.map((v, k) => v + (q[k] - v) * t);
    for (let j = 0; j < m; j++) { const e = at(j / m), f = at((j + 1) / m), y = (e[2] + f[2]) / 2; whole.beam('concrete', e, f, 0.24, y - 1.5, y, RIM, false); }
  }
  for (const [x, z, w] of TABLES) {
    const g = ground(x, z), at = (a, b) => [x + a * Math.cos(w) - b * Math.sin(w), z + a * Math.sin(w) + b * Math.cos(w)], block = (a, b, s, y0, y1, col) => fine.beam('paint', at(a - s / 2, b), at(a + s / 2, b), s, g + y0, g + y1, col);
    block(0, 0, 0.8, 0.71, 0.75, RED); block(0, 0, 0.08, 0, 0.71, POLE);
    for (const [a, b] of [[0.75, 0], [-0.75, 0], [0, 0.75], [0, -0.75]]) { block(a, b, 0.42, 0.41, 0.45, WHITE); block(a, b, 0.3, 0, 0.41, POLE); block(a * 1.27, b * 1.27, 0.04, 0.45, 0.82, WHITE); }
  }
  const r = crest(RAIL);
  for (let i = 0; i < r.length; i++) {
    fine.strut('paint', [r[i][0], r[i][2] - 0.2, r[i][1]], [r[i][0], r[i][2] + RAIL_H, r[i][1]], 0.05, POLE);
    if (i) for (const y of [0.3, 0.55, RAIL_H]) fine.strut('paint', [r[i - 1][0], r[i - 1][2] + y, r[i - 1][1]], [r[i][0], r[i][2] + y, r[i][1]], 0.04, POLE);
  }
  const { a, b, top, out } = MOUTH, m = (p, d, y) => [p[0] + out[0] * d, y, p[1] + out[1] * d], ya = ground(...m(a, 1.2, 0).filter((_, i) => i !== 1)) - 0.3, yb = ground(...m(b, 1.2, 0).filter((_, i) => i !== 1)) - 0.3;
  const d = 0.32, n = [out[0], 0, out[1]];
  whole.quad('paint', m(a, d, ya), m(b, d, yb), m(b, d, top), m(a, d, top), DARK, n);
  whole.beam('concrete', [a[0] + out[0] * 0.3, a[1] + out[1] * 0.3], [b[0] + out[0] * 0.3, b[1] + out[1] * 0.3], 0.22, top, top + 0.4, RIM);
}
