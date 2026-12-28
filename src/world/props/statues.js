// The statues of Lausanne (w19): stance, clothes, plinth and inscription after free photos (looked at only), sizes and directions after the laser of 2025.
// Same conventions as monuments.js: metres, facing -z (its right hand is +x), origin on the ground, k = kit(hi). At most 2,500 triangles near, 300 far.
// Bronze and stone only: calm surfaces, nude works as plain as a mannequin, no face is a likeness of a photo.
import * as THREE from 'three';
import { robe, limb, head, skin, inscription } from './monuments.js';

export const STATUE_MATERIALS = {
  carrara: ['#e8e5dc', 0.8, 0], vinetM: ['#d8cfbb', 0.82, 0], granite: ['#a5a39d', 0.88, 0], graniteD: ['#5b5a58', 0.8, 0], panelG: ['#33463f', 0.35, 0],
  limeG: ['#bdb6a6', 0.88, 0], sandP: ['#c3b089', 0.88, 0], beamRed: ['#8d5534', 0.6, 0], plateY: ['#d9bf5a', 0.55, 0], bronzeW: ['#6b5638', 0.45, 0.5], patinaD: ['#41584f', 0.55, 0.4], bronzeB: ['#3e372f', 0.42, 0.55], toadB: ['#5f5d57', 0.35, 0.5], toadTop: ['#7a5a3c', 0.35, 0.5], toadEye: ['#17b257', 0.3, 0, 0, 0.35], gold: ['#b8984c', 0.4, 0.7], corten: ['#8a4a2c', 0.85, 0.1],
};

const TAU = Math.PI * 2;
/** the same kit, everything turned about the vertical axis, then moved */
export function turn(k, ry, dx = 0, dy = 0, dz = 0) {
  const add = (g, mat) => k.add(g.rotateY(ry).translate(dx, dy, dz), mat);
  return { hi: k.hi, add, box: (mat, w, h, d, x, y, z, { rx = 0, ry: r = 0, rz = 0 } = {}) => add(new THREE.BoxGeometry(w, h, d).rotateX(rx).rotateY(r).rotateZ(rz).translate(x, y, z), mat) };
}
/** A block from y0 upwards; the lowest one runs on below the ground. */
const block = (k, mat, w, h, d, y0 = 0, x = 0, z = 0) => k.box(mat, w, h, d, x, y0 + h / 2, z);
const footing = (k, mat, w, h, d, x = 0, z = 0) => k.box(mat, w, h + 0.5, d, x, (h - 0.5) / 2, z);
/** Hewn stone: rows [y, half width, half depth, shift x, shift z], its faces uneven by `rough`, its top higher on the right by `slope`. */
function rock(k, mat, rows, { sides = 12, rings = 8, rough = 0.1, seed = 1, slope = 0, sector = null, lo = [6, 3] } = {}) {
  const n = k.hi ? sides : lo[0], m = k.hi ? rings : lo[1], y0 = rows[0][0], y1 = rows[rows.length - 1][0];
  const noise = (i, j) => { const q = Math.sin(i * 12.9898 + j * 78.233 + seed * 37.719) * 43758.5453; return 2 * (q - Math.floor(q)) - 1; };
  skin(k, mat, m, n, (i, j) => {
    const y = y0 + (y1 - y0) * (i / (m - 1)), a = (j / n) * TAU - Math.PI; let q = 1; while (q < rows.length - 1 && rows[q][0] < y) q++;
    const A = rows[q - 1], B = rows[q], t = (y - A[0]) / (B[0] - A[0]), [, rx, rz, sx = 0, sz = 0] = A.map((v, c) => v + (B[c] - v) * t), s = (1 + rough * noise(i, j)) * (sector ? sector(a, y) : 1);
    return [sx + Math.sin(a) * rx * s, y + (i ? (slope * Math.sin(a) + rough * 0.5 * noise(j, i + 7)) * (i / (m - 1)) : 0), sz - Math.cos(a) * rz * s];
  }, { cap: true, flat: true });
}
/** A figure in metres of a person 1.8 m tall, `s` times as large, its soles at `at`: limbs, cloth, head and hands with counts that fit the budget. */
function figure(k, mat, s, at = [0, 0, 0]) {
  const Q = (p) => [at[0] + p[0] * s, at[1] + p[1] * s, at[2] + p[2] * s], P = ([x, y, z, r, ...o]) => [...Q([x, y, z]), r * s, ...o];
  const far = (pts) => (k.hi || pts.length < 4 ? pts : [pts[0], pts[pts.length >> 1], pts[pts.length - 1]]);
  return {
    Q,
    L: (pts, o) => { const p = far(pts).map(P); limb(k, mat, p, { sides: 7, rings: Math.min(9, 2 * pts.length), lo: [3, p.length], ...o }); },
    R: (rows, o) => robe(k, mat, rows.map(([y, a, b, c = 0, d = 0, f = 0]) => [at[1] + y * s, a * s, b * s, at[0] + c * s, at[2] + d * s, f]), { sides: 28, rings: 9, folds: 9, lo: [6, 4], ...o, sector: o?.sector && ((t, y) => o.sector(t, (y - at[1]) / s)) }),
    H: (c, o) => head(k, mat, Q(c), 0.235 * s, { sides: 14, rings: 13, lo: [6, 4], ...o }),
    /** a hand at c, fingers towards d */
    W: (c, d) => { const n = Math.hypot(...d), e = (a) => c.map((v, i) => v + (d[i] / n) * a); if (k.hi) limb(k, mat, [[...e(-0.05), 0.028], [...e(0.01), 0.044, 0.7], [...e(0.06), 0.04, 0.75], [...e(0.105), 0.018, 0.8]].map(P), { sides: 6, rings: 6 }); },
    /** hair or a cap round the head */
    C: (c, r, o) => { if (k.hi) robe(k, mat, [[-0.05, 1, 1.02, 0, 0.12], [0.03, 1.06, 1.06, 0, 0.1], [0.075, 0.95, 0.98, 0, 0.06], [0.11, 0.6, 0.65], [0.122, 0.1, 0.1]].map(([y, a, b, x = 0, z = 0]) => [at[1] + (c[1] + y) * s, a * r * s, b * r * s, at[0] + (c[0] + x * r) * s, at[2] + (c[2] + z * r) * s, 0.05]), { sides: 14, rings: 6, folds: 7, cap: true, sector: (t, y) => (Math.abs(t) < 0.8 && y < at[1] + (c[1] + 0.05) * s ? 0.72 : 1), ...o }); },
    ball: (c, r) => { if (k.hi) k.add(new THREE.SphereGeometry(1, 9, 6).scale(...(Array.isArray(r) ? r : [r, r, r]).map((v) => v * s)).translate(...Q(c)), mat); },
  };
}

/** La Vierge du Lac (Ouchy): a woman comes out of a rough block of white stone, her arms raised round her head and lost in the stone again. On a round slab, 0.45 m high; 3.1 m in all. */
export function ladyOfTheLake(k) {
  const M = 'carrara', Y = 0.44;
  k.add(new THREE.CylinderGeometry(1.3, 1.3, Y + 0.4, k.hi ? 32 : 12).translate(0, (Y - 0.4) / 2, 0), 'granite');
  rock(k, M, [[Y - 0.02, 0.6, 0.44], [Y + 0.4, 0.51, 0.39, 0.01], [Y + 0.8, 0.39, 0.32, 0.03], [Y + 1.12, 0.29, 0.235, 0.05, 0.01], [Y + 1.3, 0.215, 0.19, 0.07, 0.04]], { sides: 18, rings: 10, rough: 0.085, seed: 3, slope: 0.16, sector: (a, y) => 1 + (0.13 * Math.max(0, 1 - (y - Y) / 1.1)) * Math.cos(3 * a + 0.6), lo: [7, 4] });
  const F = figure(k, M, 1, [0, Y, 0]);
  F.R([[0.75, 0.235, 0.19, 0.02], [1.02, 0.232, 0.185, 0.015], [1.2, 0.225, 0.178, 0.01], [1.36, 0.175, 0.14], [1.48, 0.15, 0.12, -0.012], [1.64, 0.18, 0.137, -0.015, -0.01], [1.78, 0.2, 0.15, -0.01, -0.012], [1.92, 0.192, 0.12], [2.0, 0.12, 0.09], [2.08, 0.056, 0.058]], { sides: 22, rings: 14, lo: [6, 5] });
  for (const s of [-1, 1]) {
    F.ball([s * 0.08 - 0.012, 1.765, -0.07], [0.085, 0.09, 0.085]);
    F.L([[s * 0.12, 1.88, 0.0, 0.07], [s * 0.185, 1.97, -0.01, 0.07], [s * 0.21, 2.14, -0.03, 0.062], [s * 0.2, 2.34, -0.03, 0.056], [s * 0.12, 2.5, 0.0, 0.05]], { sides: 8, rings: 10 });
  }
  F.ball([0, 2.19, -0.02], [0.088, 0.13, 0.105]);
  rock(k, M, [[Y + 1.98, 0.13, 0.05, 0, 0.1], [Y + 2.18, 0.23, 0.1, 0, 0.09], [Y + 2.32, 0.27, 0.18, 0, 0.02], [Y + 2.5, 0.25, 0.18, 0.01, -0.01], [Y + 2.63, 0.13, 0.1, 0.03, 0]], { sides: 13, rings: 9, rough: 0.1, seed: 8, slope: 0.05, lo: [6, 4] });
}

/** Major Davel (Raphael Lugeon, 1898) before the castle: bronze on a pedestal of pale marble, behind him a relief in a round-arched niche with a winged figure, a low wall with two
 *  green panels and a post at each end. Its back is the castle's wall, 1.15 m behind the middle of the pedestal; figure 2.9 m, niche 6.6 m high. */
export function majorDavel(k) {
  const M = 'carrara', W = 1.15;
  // the niche: a slab with a round top, a frame round it
  const arch = (w, y0, y1, n) => { const p = [[-w, y0]]; for (let i = 0; i <= n; i++) { const a = Math.PI * (1 - i / n); p.push([w * Math.cos(a), y1 + w * Math.sin(a)]); } p.push([w, y0]); return p; };
  const n = k.hi ? 12 : 4, slab = (w, y0, y1, d, z, mat) => k.add(new THREE.ExtrudeGeometry(new THREE.Shape(arch(w, y0, y1, n).map(([x, y]) => new THREE.Vector2(x, y))), { depth: d, bevelEnabled: false, curveSegments: 1 }).translate(0, 0, z), mat);
  if (k.hi) slab(1.62, 0.3, 5.02, 0.12, W - 0.12, 'sandstone'); slab(1.4, 1.5, 5.02, 0.06, W - 0.18, M);
  if (k.hi) block(k, M, 3.1, 0.24, 0.4, 1.42, 0, W - 0.2);
  // the low wall and its posts
  footing(k, M, 5.6, 0.32, 0.55, 0, W - 0.27); block(k, M, 5.4, 0.9, 0.34, 0.3, 0, W - 0.17); if (k.hi) block(k, M, 5.5, 0.14, 0.44, 1.2, 0, W - 0.22);
  for (const s of [-1, 1]) { block(k, 'panelG', 1.25, 0.5, 0.04, 0.48, s * 1.42, W - 0.35); block(k, M, 0.68, 1.4, 0.62, 0, s * 2.45, W - 0.31); if (k.hi) block(k, M, 0.8, 0.14, 0.74, 1.4, s * 2.45, W - 0.35); if (k.hi) block(k, M, 0.56, 0.1, 0.5, 1.54, s * 2.45, W - 0.33); }
  // pedestal
  footing(k, M, 1.6, 0.22, 1.4); if (k.hi) block(k, M, 1.38, 0.16, 1.2, 0.22); post(k, M, 0.62, 0.55, 0.5, 0.45, k.hi ? 0.38 : 0.22, 2.22); if (k.hi) block(k, M, 1.24, 0.14, 1.1, 2.22); block(k, M, 1.38, 0.08, 1.22, 2.36);
  inscription(k, 'chessD', [['DAVEL', 0.17, 1.42]], -0.515);
  if (k.hi) for (const s of [-1, 1]) limb(k, 'patinaD', [[s * 0.42, 2.16, -0.47, 0.05], [s * 0.2, 1.98, -0.52, 0.075], [0, 1.92, -0.52, 0.06]], { sides: 5, rings: 5, wrinkle: 0.2 });
  // the winged figure at the top of the relief, stooping over him with a wreath
  if (k.hi) {
    const A = (pts, o) => limb(k, M, pts.map(([x, y, r, z = 0]) => [-x, y, W - 0.2 - z, r * 1.35, 0.9]), { sides: 5, rings: 6, ...o });
    A([[0.62, 5.0, 0.05], [0.55, 5.35, 0.16, 0.05], [0.42, 5.68, 0.13, 0.1], [0.3, 5.92, 0.05, 0.1]]); k.add(new THREE.SphereGeometry(0.13, 8, 6).translate(-0.22, 6.03, W - 0.32), M);
    A([[0.36, 5.82, 0.06, 0.1], [0.05, 5.75, 0.05, 0.12], [-0.28, 5.62, 0.035, 0.12]]); A([[0.45, 5.85, 0.06, 0.05], [0.75, 6.02, 0.05, 0.08], [0.95, 5.85, 0.035, 0.08]]);
    A([[-0.35, 6.1, 0.03], [-0.55, 5.85, 0.08], [-0.3, 6.18, 0.09], [0.1, 6.28, 0.06], [0.55, 6.22, 0.1], [0.95, 6.1, 0.04]], { rings: 11, wrinkle: 0.2 }); A([[0.6, 5.1, 0.12], [0.8, 4.7, 0.13], [1.02, 4.45, 0.04]], { wrinkle: 0.15 });
    A([[-1.2, 4.6, 0.03], [-0.95, 4.95, 0.07], [-1.05, 5.3, 0.05], [-0.7, 5.45, 0.02]], { wrinkle: 0.2 }); for (const [x, y] of [[-1.05, 2.75], [-0.6, 2.62], [0.65, 2.72], [0.98, 2.5], [1.12, 2.95]]) k.add(new THREE.IcosahedronGeometry(0.17, 0).scale(1.2, 0.9, 0.35).translate(x, y, W - 0.2), M);
  }
  // the Major: contrapposto, coat open over a long waistcoat, breeches and boots; both forearms forward, the right hand open
  k.box('patinaD', 1.0, 0.1, 0.85, 0, 2.49, 0);
  const F = figure(k, 'patinaD', 1.6, [0, 2.53, 0]);
  F.L([[0.1, 0.92, 0, 0.1], [0.13, 0.52, -0.05, 0.072], [0.135, 0.42, -0.04, 0.076], [0.14, 0.1, 0, 0.05], [0.15, 0.04, -0.05, 0.05], [0.18, 0.03, -0.2, 0.035]]); F.L([[-0.09, 0.92, 0, 0.1], [-0.1, 0.5, 0.01, 0.07], [-0.1, 0.42, 0.02, 0.075], [-0.11, 0.1, 0.07, 0.05], [-0.12, 0.04, 0.02, 0.05], [-0.16, 0.03, -0.13, 0.035]]);
  F.R([[0.5, 0.26, 0.2, 0, 0.03, 0.09], [0.72, 0.235, 0.18, 0, 0.02, 0.07], [0.95, 0.185, 0.14, 0, 0, 0.03], [1.1, 0.185, 0.14], [1.3, 0.215, 0.145, 0, -0.01], [1.42, 0.2, 0.125], [1.5, 0.11, 0.09], [1.54, 0.065, 0.065]], { sides: 21, rings: 7, folds: 11, sector: (t, y) => (Math.abs(t) < 0.42 ? (y < 0.98 ? 0.66 : 0.9) : 1) });
  if (k.hi) F.R([[0.68, 0.15, 0.1, 0, -0.04], [0.95, 0.15, 0.105, 0, -0.035], [1.25, 0.15, 0.115, 0, -0.03], [1.42, 0.09, 0.085, 0, -0.03]], { sides: 12, rings: 5, lo: [3, 2] });
  F.L([[0.11, 1.42, 0.01, 0.06], [0.205, 1.4, 0.01, 0.08], [0.29, 1.22, 0.04, 0.07], [0.31, 1.07, 0.02, 0.066], [0.33, 1.08, -0.15, 0.06], [0.34, 1.12, -0.24, 0.056]]); F.W([0.345, 1.14, -0.3], [0.1, 0.2, -0.5]);
  F.L([[-0.11, 1.42, 0.01, 0.06], [-0.205, 1.4, 0.01, 0.08], [-0.29, 1.22, 0.05, 0.07], [-0.32, 1.05, 0.03, 0.066], [-0.31, 1.0, -0.13, 0.06], [-0.3, 0.98, -0.21, 0.056]]); F.W([-0.3, 0.97, -0.27], [0.1, -0.1, -0.5]);
  F.L([[0, 1.5, 0, 0.06], [0, 1.6, -0.01, 0.055]], { rings: 2 }); F.H([0, 1.675, -0.02], { tilt: -0.08 }); F.C([0, 1.7, 0], 0.092); F.L([[0, 1.62, 0.1, 0.035], [0, 1.5, 0.12, 0.025]], { rings: 2, sides: 5 });
}
/** a square shaft, wider at its foot: half sizes below (w0, d0) and above (w1, d1), from y0 to y1 */
function post(k, mat, w0, d0, w1, d1, y0, y1) {
  const P = [], q = [[-1, -1], [1, -1], [1, 1], [-1, 1]], at = (i, up) => { const [a, b] = q[i % 4]; return up ? [a * w1, y1, b * d1] : [a * w0, y0, b * d0]; };
  for (let i = 0; i < 4; i++) P.push(...at(i), ...at(i, 1), ...at(i + 1, 1), ...at(i), ...at(i + 1, 1), ...at(i + 1));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((P.length / 3) * 2), 2)); g.computeVertexNormals(); k.add(g, mat);
}

/** Alexandre Vinet (Maurice Reymond, 1900) at Montbenon: pale marble, seated, a long coat and a cloak over his knees, the left hand at his chin, the right on the arm of the chair.
 *  Two steps, moulded base, shaft with its inscription, cornice at 2.45 m (laser); 4.9 m in all. */
export function vinet(k) {
  const M = 'vinetM', T = 'vinetM';
  footing(k, T, 2.56, 0.22, 3.1); block(k, T, 2.2, 0.2, 2.7, 0.2); if (k.hi) block(k, T, 1.74, 0.34, 2.24, 0.4); if (k.hi) block(k, T, 1.58, 0.1, 2.08, 0.74);
  post(k, T, 0.73, 0.98, 0.7, 0.94, k.hi ? 0.8 : 0.4, k.hi ? 2.08 : 2.3); if (k.hi) { block(k, T, 1.6, 0.1, 2.1, 2.06); block(k, T, 1.8, 0.12, 2.3, 2.16); } block(k, T, 1.96, 0.13, 2.5, 2.28); block(k, T, 1.4, 0.13, 1.9, 2.4);
  if (k.hi) for (let i = 0; i < 9; i++) { block(k, T, 0.09, 0.07, 0.06, 2.09, (i - 4) * 0.185, -1.09); }
  inscription(k, 'chessD', [['A', 0.07, 1.86], ['A. VINET', 0.15, 1.6], ['1797-1847', 0.07, 1.46], ['LA SOCIETE', 0.075, 1.31], ['DE BELLES-LETTRES', 0.075, 1.17]], -0.985);
  // the chair, its back rounded
  block(k, M, 0.95, 0.72, 0.85, 2.52, 0, 0.42); block(k, M, 0.98, 0.55, 0.16, 3.2, 0, 0.8); block(k, M, 0.15, 0.26, 0.75, 3.2, 0.44, 0.42);
  const F = figure(k, M, 1.68, [0, 2.53, 0.2]);
  // cloak over the lap and the knees, down to his feet
  F.R([[0.02, 0.29, 0.2, 0.0, -0.18, 0.09], [0.25, 0.265, 0.2, 0, -0.17, 0.09], [0.42, 0.255, 0.24, 0, -0.12, 0.05], [0.53, 0.235, 0.27, 0, -0.06, 0.03], [0.6, 0.17, 0.2, 0, 0.02]], { sides: 26, rings: 7, folds: 9, cap: true, lo: [6, 4] });
  F.R([[0.5, 0.215, 0.17, 0, 0.12, 0.02], [0.7, 0.2, 0.155, 0, 0.11, 0.02], [0.92, 0.225, 0.155, 0, 0.07, 0.02], [1.04, 0.215, 0.135, 0, 0.06], [1.12, 0.12, 0.095, 0, 0.05], [1.17, 0.075, 0.075, 0, 0.04]], { sides: 20, rings: 7, folds: 6 });
  for (const s of [-1, 1]) F.L([[s * 0.1, 0.08, -0.32, 0.055], [s * 0.115, 0.05, -0.44, 0.05], [s * 0.125, 0.035, -0.53, 0.03]], { rings: 4 });
  if (k.hi) for (const s of [-1, 1]) F.L([[s * 0.05, 0.78, -0.045, 0.02], [s * 0.1, 0.98, -0.065, 0.045, 0.5], [s * 0.075, 1.12, -0.03, 0.035]], { sides: 5, rings: 5 }); // lapels
  // right arm: on the arm of the chair; left: elbow on the thigh, the hand at his chin
  F.L([[0.11, 1.03, 0.07, 0.06], [0.205, 1.01, 0.07, 0.08], [0.3, 0.84, 0.12, 0.074], [0.31, 0.72, 0.1, 0.066], [0.29, 0.63, -0.03, 0.056], [0.28, 0.6, -0.12, 0.045]]); F.W([0.28, 0.585, -0.17], [0, -0.35, -0.4]);
  F.L([[-0.11, 1.03, 0.07, 0.06], [-0.205, 1.01, 0.07, 0.082], [-0.29, 0.87, 0.02, 0.078], [-0.27, 0.77, -0.06, 0.068], [-0.18, 0.92, -0.12, 0.055], [-0.11, 1.06, -0.12, 0.042]]); F.W([-0.085, 1.12, -0.11], [0.2, 0.5, 0.05]);
  F.L([[0.12, 1.08, 0.13, 0.05], [-0.2, 1.05, 0.15, 0.075], [-0.36, 0.8, 0.14, 0.08], [-0.38, 0.45, 0.1, 0.08], [-0.36, 0.2, 0.08, 0.04]], { sides: 6, rings: 9, wrinkle: 0.1, flat: 1.3 });
  F.L([[0, 1.12, 0.04, 0.062], [0, 1.22, 0.02, 0.055]], { rings: 2 }); F.H([0, 1.285, 0.005], { tilt: 0.06 }); F.C([0, 1.31, 0.02], 0.097);
}

/** Louis Ruchonnet (Alfred Lanz) by the Riponne: bronze gone green, bareheaded, in a long buttoned frock coat, the left hand with a book on a pillar beside him, the right one half raised.
 *  Plinth 2.0 m wide, 1.55 m deep, its top at 2.2 m (laser); 5.2 m in all. */
export function ruchonnet(k) {
  const M = 'carrara', B = 'patina', Y = 2.22;
  footing(k, M, 2.34, 0.34, 1.86); block(k, M, 2.12, 0.16, 1.66, 0.34); block(k, M, 1.96, 0.14, 1.5, 0.5); post(k, M, 0.88, 0.66, 0.84, 0.62, 0.62, 1.94); block(k, M, 1.86, 0.1, 1.42, 1.92); block(k, M, 2.04, 0.14, 1.6, 2.02);
  inscription(k, 'chessD', [['LOUIS RUCHONNET', 0.115, 1.55], ['1834-1893', 0.08, 1.38]], -0.665);
  k.box(B, 1.5, 0.08, 1.0, -0.12, Y - 0.02, 0);
  // the pillar and the book
  block(k, B, 0.56, 0.16, 0.56, Y, -0.56, 0.1); block(k, B, 0.42, 1.1, 0.42, Y + 0.14, -0.56, 0.1); block(k, B, 0.52, 0.1, 0.5, Y + 1.24, -0.56, 0.1); k.box(B, 0.4, 0.09, 0.52, -0.58, Y + 1.42, -0.08, { rx: -0.3, ry: 0.35 });
  const F = figure(k, B, 1.66, [0.12, Y + 0.02, 0]);
  F.L([[0.09, 0.9, 0, 0.1], [0.1, 0.5, -0.01, 0.075], [0.105, 0.12, 0.01, 0.062], [0.11, 0.05, -0.05, 0.05], [0.13, 0.035, -0.19, 0.035]]); F.L([[-0.09, 0.9, 0, 0.1], [-0.11, 0.5, -0.03, 0.075], [-0.12, 0.12, -0.04, 0.062], [-0.13, 0.05, -0.1, 0.05], [-0.17, 0.035, -0.23, 0.035]]);
  F.R([[0.5, 0.225, 0.17, 0, 0.01, 0.05], [0.75, 0.205, 0.155, 0, 0.01, 0.035], [0.98, 0.19, 0.14], [1.1, 0.19, 0.143], [1.3, 0.215, 0.148, 0, -0.005], [1.42, 0.205, 0.128], [1.5, 0.11, 0.09], [1.545, 0.065, 0.065]], { folds: 7, sides: 26, rings: 9 });
  if (k.hi) for (const s of [-1, 1]) { F.L([[s * 0.03, 1.2, -0.145, 0.012], [s * 0.085, 1.34, -0.13, 0.035, 0.6], [s * 0.065, 1.48, -0.075, 0.03]], { sides: 5, rings: 5 }); for (let i = 0; i < 3; i++) F.ball([s * 0.055, 0.96 + i * 0.09, -0.146], 0.013); }
  F.L([[0.11, 1.42, 0, 0.06], [0.205, 1.4, 0, 0.08], [0.285, 1.2, 0.03, 0.07], [0.31, 1.04, 0.01, 0.063], [0.31, 0.95, -0.12, 0.054], [0.3, 0.91, -0.2, 0.048]]); F.W([0.295, 0.885, -0.25], [-0.1, -0.3, -0.4]);
  F.L([[-0.11, 1.42, 0, 0.06], [-0.205, 1.4, 0, 0.08], [-0.29, 1.22, 0.02, 0.07], [-0.33, 1.06, 0.0, 0.063], [-0.37, 0.96, -0.06, 0.054], [-0.395, 0.91, -0.1, 0.048]]); F.W([-0.41, 0.885, -0.13], [-0.1, -0.2, -0.4]);
  F.L([[0, 1.5, 0, 0.06], [0, 1.6, -0.01, 0.055]], { rings: 2 }); F.H([0, 1.675, -0.02], { beard: 0.7 }); F.L([[0.045, 1.645, -0.115, 0.006], [0, 1.655, -0.135, 0.02], [-0.045, 1.645, -0.115, 0.006]], { sides: 5, rings: 5 });
}


/** Two marble lions (Charles Iguel) beside the steps of the law courts at Montbenon: lying, the head high, the fore paws out in front. Block 1.7 m high; 3.3 m in all (laser). */
export function lion(k) {
  const m = 'carrara', Y = 1.68, L = (pts, o) => limb(k, m, pts.map(([x, y, z, ...r]) => [x, Y + y, z, ...r]), { lo: [4, 3], sides: 8, ...o });
  footing(k, 'stone', 1.62, 0.25, 4.65); block(k, 'stone', 1.42, 1.3, 4.45, 0.25); if (k.hi) block(k, 'stone', 1.58, 0.15, 4.6, 1.54);
  L([[0, 0.3, 1.5, 0.1], [0, 0.42, 1.32, 0.38, 0.95], [0, 0.5, 0.95, 0.47, 0.95], [0, 0.5, 0.4, 0.4, 1], [0, 0.58, -0.1, 0.43, 1], [0, 0.72, -0.55, 0.5, 0.92], [0, 0.72, -0.9, 0.36, 1], [0, 0.65, -1.05, 0.12]], { sides: 12, rings: 13, lo: [6, 5] });
  // mane: a full collar of tufts from the crown to the chest
  robe(k, m, [[0.42, 0.3, 0.3, 0, -0.72, 0.1], [0.66, 0.46, 0.44, 0, -0.68, 0.13], [0.95, 0.47, 0.45, 0, -0.72, 0.13], [1.22, 0.42, 0.38, 0, -0.82, 0.12], [1.45, 0.3, 0.28, 0, -0.88, 0.1], [1.57, 0.12, 0.12, 0, -0.9, 0]].map(([y, ...r]) => [Y + y, ...r]), { sides: 26, rings: 9, folds: 11, phase: 0.6, sharp: 1, cap: true, lo: [7, 4] });
  // head: brow, muzzle, jaw, ears
  L([[0, 1.24, -0.95, 0.27, 0.95], [0, 1.27, -1.14, 0.25, 0.9], [0, 1.19, -1.32, 0.17, 1.05], [0, 1.13, -1.46, 0.135, 1.15], [0, 1.12, -1.53, 0.05]], { sides: 10, rings: 9, lo: [5, 3] });
  if (k.hi) {
    L([[0, 1.02, -1.18, 0.12], [0, 0.99, -1.34, 0.1, 1.1], [0, 1.01, -1.44, 0.04]], { rings: 4 }); L([[0, 1.24, -1.42, 0.04, 1.5], [0, 1.19, -1.52, 0.045, 1.6], [0, 1.15, -1.55, 0.02]], { sides: 6, rings: 4 });
    for (const q of [-1, 1]) { L([[q * 0.26, 1.42, -0.98, 0.07], [q * 0.3, 1.5, -1.0, 0.06], [q * 0.3, 1.55, -1.0, 0.02]], { sides: 6, rings: 3 }); L([[q * 0.05, 1.37, -1.27, 0.05], [q * 0.13, 1.38, -1.25, 0.05], [q * 0.19, 1.33, -1.2, 0.03]], { sides: 5, rings: 3 }); }
  }
  for (const q of [-1, 1]) {
    L([[q * 0.33, 0.55, -0.6, 0.2], [q * 0.36, 0.22, -0.78, 0.17], [q * 0.33, 0.14, -1.2, 0.13], [q * 0.31, 0.13, -1.62, 0.13], [q * 0.31, 0.1, -1.85, 0.14, 1.2], [q * 0.31, 0.07, -1.98, 0.06]], { rings: 9 });
    L([[q * 0.36, 0.5, 1.2, 0.2], [q * 0.44, 0.46, 0.85, 0.32, 0.6], [q * 0.47, 0.34, 0.5, 0.22, 0.7], [q * 0.48, 0.2, 0.4, 0.1]], { rings: 7 }); L([[q * 0.46, 0.12, 1.1, 0.1], [q * 0.52, 0.11, 0.6, 0.11], [q * 0.53, 0.09, 0.22, 0.11, 1.2], [q * 0.53, 0.07, 0.1, 0.05]], { rings: 6 });
  }
  L([[0, 0.35, 1.5, 0.07], [0.25, 0.12, 1.78, 0.06], [0.6, 0.08, 1.55, 0.05], [0.68, 0.08, 1.15, 0.05], [0.68, 0.09, 0.95, 0.09], [0.68, 0.08, 0.8, 0.02]], { sides: 6, rings: 10 });
}

/** The body of an athlete: smooth, plain. hip, chest, head: points; arms: [elbow, wrist], legs: [knee, ankle, toe], right first; top / shorts: material of a vest and of short trousers. */
function athleteBody(F, { hip = [0, 0.92, 0], chest = [0, 1.32, 0], head: h = [0, 1.665, -0.02], arms, legs, w = 1, tilt = 0, hands = true, shorts = null, hair = true, headSides = 14 }) {
  const [hx, hy, hz] = hip, [cx, cy, cz] = chest, d = [cx - hx, cy - hy, cz - hz], l = Math.hypot(...d), u = d.map((v) => v / l), at = (o, a) => o.map((v, i) => v + u[i] * a);
  F.L([[...at(hip, -0.12), 0.04, 1.3], [...at(hip, -0.05), 0.1 * w, 1.45], [...at(hip, 0.04), 0.118 * w, 1.45], [...at(hip, 0.19), 0.095 * w, 1.5], [...at(chest, -0.05), 0.12 * w, 1.52], [...at(chest, 0.07), 0.12 * w, 1.6], [...at(chest, 0.155), 0.082 * w, 1.75], [...at(chest, 0.2), 0.055, 1.05]], { sides: 11, rings: 12, lo: [4, 4] });
  F.L([[...at(chest, 0.17), 0.058], [h[0] * 0.6 + at(chest, 0.17)[0] * 0.4, h[1] - 0.08, h[2] * 0.6 + at(chest, 0.17)[2] * 0.4, 0.052]], { rings: 2, sides: 7 });
  F.H(h, { tilt, sides: headSides, rings: headSides - 2 }); if (hair) F.C([h[0], h[1] + 0.02, h[2] + 0.01], 0.09, { sides: 10, rings: 5 });
  arms.forEach(([e, q], i) => {
    const s = i ? -1 : 1, S = [cx + s * 0.185 * w, cy + 0.075, cz], In = [cx + s * 0.11, cy + 0.085, cz], m = e.map((v, c) => v + (q[c] - v) * 0.35), v = q.map((a, c) => a - e[c]), n = Math.hypot(...v);
    F.L([[...In, 0.055], [...S, 0.07 * w], [...S.map((a, c) => a + (e[c] - a) * 0.5), 0.056 * w], [...e, 0.045 * w], [...m, 0.047 * w], [...q, 0.03]], { rings: 9 });
    if (hands) F.L([[...q, 0.028], [...q.map((a, c) => a + (v[c] / n) * 0.055), 0.042, 0.65], [...q.map((a, c) => a + (v[c] / n) * 0.13), 0.018, 0.7]], { sides: 6, rings: 4, lo: [3, 2] });
  });
  legs.forEach(([n, a, t], i) => {
    const s = i ? -1 : 1, H = [hx + s * 0.09 * w, hy - 0.03, hz], mix = (p, q, f) => p.map((v, c) => v + (q[c] - v) * f), heel = mix(a, t, -0.12);
    F.L([[H[0] * 0.8, H[1] + 0.05, H[2], 0.07], [...mix(H, n, 0.18), 0.098 * w], [...mix(H, n, 0.6), 0.078 * w], [...n, 0.056 * w], [...mix(n, a, 0.3), 0.06 * w], [...a, 0.036], [...heel, 0.036], [...mix(a, t, 0.6), 0.036], [...t, 0.022]], { rings: 13 });
    if (shorts) shorts.L([[H[0] * 0.7, H[1] + 0.06, H[2], 0.1], [...mix(H, n, 0.2), 0.115 * w], [...mix(H, n, 0.52), 0.108 * w]], { rings: 4, sides: 9 });
  });
  if (shorts) shorts.L([[...at(hip, -0.1), 0.08, 1.45], [...at(hip, 0.0), 0.124 * w, 1.47], [...at(hip, 0.11), 0.118 * w, 1.47]], { sides: 11, rings: 4 });
}

/** Emil Zatopek (Jaroslav Broz): running, elbows bent, the face lifted, in shorts; bronze, on a low slab. */
export function zatopek(k) {
  footing(k, 'granite', 0.75, 0.12, 1.15); const F = figure(k, 'bronzeB', 1.02, [0, 0.12, 0]);
  athleteBody(F, { hip: [0, 0.93, 0.02], chest: [0, 1.33, -0.05], head: [0.01, 1.665, -0.09], tilt: -0.12, shorts: F,
    arms: [[[0.33, 1.13, 0.08], [0.2, 1.1, -0.2]], [[-0.34, 1.16, 0.02], [-0.13, 1.25, -0.24]]], legs: [[[0.1, 0.66, -0.35], [0.1, 0.27, -0.24], [0.1, 0.2, -0.42]], [[-0.1, 0.5, 0.06], [-0.1, 0.13, 0.27], [-0.1, 0.02, 0.17]]] });
}
/** Paavo Nurmi (Wäinö Aaltonen, 1925): a long stride on the tip of one foot, the other leg stretched far behind; bronze, on a block of grey granite. */
export function nurmi(k) {
  footing(k, 'granite', 0.8, 0.68, 1.6, 0, 0.12); block(k, 'graniteD', 0.6, 0.11, 1.28, 0.68, 0, 0.08); block(k, 'bronzeD', 0.24, 0.16, 0.02, 0.36, 0, -0.69);
  const F = figure(k, 'bronzeB', 1.04, [0, 0.79, 0.04]);
  athleteBody(F, { hip: [0, 0.87, 0.02], chest: [0, 1.26, -0.12], head: [0, 1.6, -0.2],
    arms: [[[0.3, 1.02, 0.12], [0.24, 1.06, -0.16]], [[-0.3, 1.04, -0.16], [-0.2, 1.17, -0.4]]], legs: [[[0.09, 0.5, -0.3], [0.09, 0.13, -0.3], [0.09, 0.02, -0.46]], [[-0.1, 0.56, 0.28], [-0.1, 0.36, 0.74], [-0.1, 0.3, 0.94]]] });
}
/** The Diadoumenos (after Polykleitos): he ties the ribbon round his head, both elbows high, the weight on his right leg. Bronze, on the paving of the path. */
export function diadoumenos(k) {
  footing(k, 'granite', 0.75, 0.05, 0.75); const F = figure(k, 'bronzeB', 0.98, [0, 0.05, 0]);
  athleteBody(F, { hip: [0.03, 0.93, 0], chest: [0, 1.32, 0], head: [0.03, 1.655, -0.03], tilt: 0.12,
    arms: [[[0.41, 1.4, -0.06], [0.24, 1.63, -0.04]], [[-0.42, 1.47, -0.02], [-0.25, 1.69, -0.03]]], legs: [[[0.12, 0.5, -0.02], [0.13, 0.09, 0.02], [0.17, 0.03, -0.16]], [[-0.13, 0.52, -0.1], [-0.16, 0.13, 0.14], [-0.21, 0.02, 0.0]]] });
  if (k.hi) k.add(new THREE.TorusGeometry(0.092, 0.009, 4, 14).rotateX(Math.PI / 2 + 0.1).translate(0.03, 0.05 + 1.7 * 0.98, -0.02), 'bronzeB');
}
/** An athlete standing with one hand on his hip, on a low pale plinth. */
export function athlete(k) {
  footing(k, 'stone', 0.85, 0.26, 0.85); block(k, 'graniteD', 0.6, 0.05, 0.6, 0.26); const F = figure(k, 'bronzeB', 1, [0, 0.31, 0]);
  athleteBody(F, { hip: [0.03, 0.93, 0], arms: [[[0.38, 1.1, 0.06], [0.2, 0.98, -0.04]], [[-0.27, 1.1, 0.04], [-0.28, 0.85, -0.05]]], legs: [[[0.11, 0.5, -0.01], [0.12, 0.09, 0.02], [0.16, 0.03, -0.16]], [[-0.13, 0.51, -0.08], [-0.17, 0.1, -0.02], [-0.22, 0.03, -0.18]]] });
}

/** Three cyclists in a bunch (Gabor Mihaly): bronze riders bent low, gilded rims, bright frames, on a rough slab of dark stone. */
export function cyclists(k) {
  rock(k, 'graniteD', [[-0.3, 0.72, 1.0], [0.12, 0.7, 0.98], [0.2, 0.6, 0.86], [0.205, 0.05, 0.1]], { sides: 14, rings: 5, rough: 0.07, seed: 5, lo: [5, 2] });
  for (const [x, z, up] of [[-0.42, 0.2, 1], [0.02, -0.28, 0], [0.44, 0.3, 1]]) {
    const y = 0.18, W = [[-0.52], [0.5]].map(([q]) => z + q), r = 0.34, T = (p) => [p[0] + x, p[1] + y, p[2] + z];
    for (const q of W) k.add(new THREE.TorusGeometry(r, 0.014, k.hi ? 3 : 2, k.hi ? 16 : 5).rotateY(Math.PI / 2).translate(x, y + r, q), 'gold');
    const B = (a, b) => k.bar('steelB', T(a), T(b), 0.013, 4);
    if (k.hi) { B([0, 0.3, 0.05], [0, 0.86, 0.17]); B([0, 0.8, 0.15], [0, 0.78, -0.36]); B([0, 0.3, 0.05], [0, 0.72, -0.38]); B([0, 0.3, 0.05], [0, 0.34, 0.5]); B([0, 0.8, 0.15], [0, 0.34, 0.5]); B([0, 0.86, -0.36], [0, 0.34, -0.52]); }
    const F = figure(k, 'bronzeB', 0.93, [x, y, z]);
    F.L([[0, 0.92, 0.3, 0.05], [0, 0.98, 0.22, 0.13, 1.3], [0, 1.13, 0.04, 0.12, 1.35], [0, 1.2, -0.17, 0.12, 1.5], [0, 1.19, -0.3, 0.06, 1.4]], { sides: 8, rings: 7, lo: [4, 3] });
    if (k.hi) k.add(new THREE.SphereGeometry(0.1, 9, 7).scale(0.82, 1, 1.15).rotateX(-0.5).translate(x, y + 1.17, z - 0.4), 'bronzeB'); else k.add(new THREE.TetrahedronGeometry(0.12).translate(x, y + 1.17, z - 0.4), 'bronzeB');
    if (k.hi) F.L([[0, 1.2, -0.39, 0.07], [0, 1.3, -0.33, 0.08, 1.05], [0, 1.31, -0.24, 0.03]], { sides: 6, rings: 4 }); // helmet
    for (const s of [-1, 1]) {
      if (k.hi) F.L([[s * 0.14, 1.2, -0.2, 0.05], [s * 0.2, 1.0, -0.3, 0.043], [s * 0.15, 0.86, -0.47, 0.033], [s * 0.14, 0.84, -0.54, 0.02]], { sides: 5, rings: 6 });
      const d = s * (up ? 1 : -1) > 0; F.L(d ? [[s * 0.09, 0.96, 0.2, 0.1], [s * 0.1, 0.84, -0.14, 0.072], [s * 0.1, 0.55, 0.02, 0.055], [s * 0.1, 0.42, 0.06, 0.035], [s * 0.1, 0.4, -0.08, 0.02]] : [[s * 0.09, 0.96, 0.2, 0.1], [s * 0.1, 0.6, 0.0, 0.066], [s * 0.1, 0.32, 0.1, 0.05], [s * 0.1, 0.15, 0.08, 0.034], [s * 0.1, 0.13, -0.06, 0.02]], { sides: 6, rings: 8 });
    }
  }
}

/** Les Footballers (Niki de Saint Phalle, 1993): two big round players of painted resin, one at full run with the ball, the other sliding in on his side. */
export function footballers(k) {
  const at = [-1.15, 0.02, 0], fig = (m) => figure(k, m, 1.12, at), B = fig('ironD'), W = fig('white'), R = fig('pRed'), Y = fig('pYellow'), U = k.hi ? fig('pBlue') : { L: () => {} };
  // the runner: black, white shirt with a net of coloured dots, red shorts, yellow stockings with a blue band
  W.L([[-0.02, 1.0, 0, 0.1, 1.2], [-0.02, 1.08, 0, 0.17, 1.3], [-0.03, 1.32, 0, 0.19, 1.45], [-0.03, 1.5, 0, 0.13, 1.7], [-0.03, 1.57, 0, 0.05, 1.5]], { sides: 11, rings: 9, lo: [4, 3] });
  B.L([[-0.03, 1.5, 0, 0.07], [-0.03, 1.62, 0, 0.065], [-0.03, 1.7, 0, 0.1], [-0.03, 1.8, 0, 0.115], [-0.03, 1.9, 0, 0.06]], { sides: 9, rings: 8, lo: [4, 3] });
  B.L([[0.2, 1.47, 0, 0.1], [0.38, 1.4, -0.02, 0.085], [0.54, 1.44, -0.05, 0.075], [0.55, 1.6, -0.06, 0.09], [0.55, 1.68, -0.06, 0.04]]); B.L([[-0.24, 1.47, 0, 0.1], [-0.42, 1.25, 0, 0.085], [-0.5, 1.02, -0.02, 0.07], [-0.49, 0.9, -0.03, 0.09], [-0.48, 0.82, -0.03, 0.04]]);
  R.L([[-0.02, 1.12, 0, 0.17, 1.3], [-0.01, 0.98, 0, 0.18, 1.35], [0, 0.88, 0, 0.12, 1.3]], { sides: 10, rings: 5 }); R.L([[0.08, 0.95, 0, 0.17], [0.28, 0.82, -0.02, 0.16]], { rings: 3 }); U.L([[-0.1, 0.95, 0, 0.17], [-0.26, 0.76, 0.02, 0.15]], { rings: 3 });
  B.L([[0.25, 0.84, -0.02, 0.135], [0.48, 0.7, -0.04, 0.12], [0.52, 0.48, -0.03, 0.085]]); Y.L([[0.52, 0.5, -0.03, 0.095], [0.56, 0.28, -0.02, 0.09], [0.6, 0.12, 0, 0.07]], { rings: 5 }); U.L([[0.532, 0.42, -0.028, 0.099], [0.545, 0.35, -0.024, 0.097]], { rings: 2 }); B.L([[0.56, 0.08, 0, 0.07], [0.68, 0.07, -0.02, 0.08, 1.2], [0.84, 0.05, -0.03, 0.04]], { rings: 5 });
  B.L([[-0.24, 0.78, 0.02, 0.13], [-0.36, 0.6, 0.03, 0.1], [-0.52, 0.45, 0.04, 0.08]]); Y.L([[-0.48, 0.48, 0.04, 0.085], [-0.68, 0.36, 0.05, 0.075]], { rings: 3 }); B.L([[-0.66, 0.4, 0.05, 0.06], [-0.74, 0.3, 0.05, 0.075], [-0.72, 0.16, 0.04, 0.035]], { rings: 5 });
  if (k.hi) [['pRed', 0.1, 1.45], ['pBlue', -0.12, 1.42], ['pGreen', 0.0, 1.34], ['pYellow', 0.14, 1.26], ['pPink', -0.15, 1.24], ['pBlue', 0.02, 1.18], ['pRed', -0.06, 1.12], ['pYellow', -0.02, 1.48]].forEach(([m, x, y]) => { for (const s of [-1, 1]) k.add(new THREE.CircleGeometry(0.045, 5).rotateY(s < 0 ? Math.PI : 0).translate(at[0] + x * 1.12, y * 1.12, s * (0.225 - 0.25 * Math.abs(y - 1.32) ** 1.5 - Math.abs(x) * 0.22)), m); });
  k.ball('white', 0.17, -0.42, 1.12, -0.12, 10); if (k.hi) for (const [x, y] of [[0, 0], [0.1, 0.08], [-0.09, 0.09], [0.02, -0.12]]) k.add(new THREE.CircleGeometry(0.035, 5).rotateY(Math.PI).translate(-0.42 + x, 1.12 + y, -0.12 - Math.sqrt(0.172 ** 2 - x * x - y * y)), 'pPink');
  // the other one: pink, blue shirt with a red disc, yellow shorts with black marks, a green and white stocking
  const L = (m, pts, o) => limb(k, m, k.hi ? pts : [pts[0], pts[pts.length >> 1], pts[pts.length - 1]].map((q, i) => (i === 1 ? q : [q[0], q[1], q[2], Math.max(q[3], 0.08)])), { sides: 8, rings: 2 * pts.length, lo: [3, 3], ...o });
  L('pBlue', [[0.38, 0.62, 0, 0.18, 1], [0.6, 0.6, 0, 0.25, 1], [0.95, 0.56, 0, 0.27, 0.95], [1.2, 0.55, 0, 0.2], [1.3, 0.55, 0, 0.08]], { sides: 11 }); L('pYellow', [[0.52, 0.62, 0, 0.255], [0.3, 0.68, 0, 0.26], [0.08, 0.76, 0, 0.21], [-0.02, 0.78, 0, 0.16]], { sides: 11 });
  if (k.hi) L('pPink', [[1.25, 0.56, 0, 0.08], [1.4, 0.58, 0, 0.15], [1.52, 0.6, 0, 0.155], [1.66, 0.62, 0, 0.06]]); L('pBlue', [[1.05, 0.62, 0, 0.15], [1.35, 0.9, 0, 0.12]], { rings: 3 }); L('pPink', [[1.32, 0.88, 0, 0.1], [1.55, 1.12, 0, 0.085], [1.62, 1.42, 0, 0.08], [1.64, 1.55, 0, 0.1], [1.64, 1.66, 0, 0.04]]);
  if (k.hi) L('pBlue', [[1.05, 0.5, -0.1, 0.14], [1.08, 0.3, -0.32, 0.12]], { rings: 3 }); L('pPink', [[1.08, 0.32, -0.3, 0.1], [0.98, 0.16, -0.5, 0.09], [0.78, 0.12, -0.62, 0.1], [0.68, 0.12, -0.66, 0.04]]);
  L('pPink', [[0.05, 0.78, -0.02, 0.15], [-0.25, 0.86, -0.05, 0.13]], { rings: 3 }); if (k.hi) L('pGreen', [[-0.2, 0.85, -0.05, 0.12], [-0.36, 0.87, -0.06, 0.11]], { rings: 3 }); if (k.hi) L('white', [[-0.34, 0.87, -0.06, 0.112], [-0.48, 0.87, -0.07, 0.1]], { rings: 3 }); L('ironD', [[-0.46, 0.87, -0.07, 0.09], [-0.62, 0.86, -0.08, 0.1], [-0.72, 0.9, -0.08, 0.05]], { rings: 5 });
  if (k.hi) L('pPink', [[0.15, 0.6, 0.05, 0.14], [-0.02, 0.38, 0.1, 0.11], [0.15, 0.14, 0.16, 0.08], [0.3, 0.08, 0.18, 0.05]]);
  if (k.hi) { k.add(new THREE.CircleGeometry(0.16, 12).rotateY(Math.PI).translate(0.82, 0.6, -0.285), 'pRed'); k.add(new THREE.CircleGeometry(0.085, 10).rotateY(Math.PI).translate(0.82, 0.6, -0.29), 'pGreen'); for (const [x, y] of [[0.42, 0.72], [0.28, 0.62], [0.16, 0.8], [0.34, 0.8]]) k.add(new THREE.CircleGeometry(0.05, 5).rotateY(Math.PI).translate(x, y, -0.262), 'ironD'); }
}

/** Monument to Drazen Petrovic (Vasko Lipovac): a wall of pale upright slats, a player in relief across them with one arm stretched out, a ball before him, a copper plate on the grass. */
export function petrovic(k) {
  footing(k, 'granite', 2.7, 0.08, 0.8); const n = 14, M = 'white';
  if (k.hi) for (let i = 0; i < n; i++) k.box(M, 0.115, 3.2, 0.36, (i - (n - 1) / 2) * 0.18, 1.66, 0.12); else k.box('steelB', 2.45, 3.2, 0.3, 0, 1.66, 0.12);
  const F = figure(k, M, 1.62, [-0.15, 0.12, -0.05]), z = 0;
  F.L([[0.02, 0.55, z, 0.09, 1.3], [0.02, 0.8, z, 0.11, 1.5], [0, 1.0, z, 0.1, 1.45], [0, 1.25, z, 0.12, 1.6], [0, 1.42, z, 0.1, 1.9], [0, 1.52, z, 0.05]], { sides: 10, rings: 10, lo: [4, 4] });
  F.L([[0, 1.5, z, 0.05], [0, 1.62, z, 0.075], [0, 1.72, z, 0.082], [0, 1.81, z, 0.045]], { sides: 8, rings: 7 });
  F.L([[0.12, 1.42, z, 0.07], [0.34, 1.45, z, 0.058], [0.58, 1.44, z, 0.042], [0.72, 1.44, z, 0.045, 0.7], [0.8, 1.44, z, 0.02]]); F.L([[-0.14, 1.42, z, 0.075], [-0.27, 1.2, z, 0.06], [-0.32, 1.0, z - 0.03, 0.045], [-0.36, 0.86, z - 0.06, 0.048, 0.7], [-0.38, 0.77, z - 0.07, 0.02]]);
  for (const s of [-1, 1]) F.L([[s * 0.09, 0.82, z, 0.1], [s * 0.12, 0.45, z, 0.075], [s * 0.13, 0.05, z, 0.05]], { rings: 5 });
  k.ball(M, 0.21, -0.1, 0.72, -0.3, 14); k.box('bronzeD', 0.5, 0.36, 0.03, -0.1, 0.24, -0.68, { rx: 0.5 });
}

/** The Gymnast (John Robinson): a girl in a leotard steps along a balance beam, arms wide; bronze, the beam of red-brown wood on two steel trestles, 2.5 m high in all. */
export function gymnast(k) {
  const y = 0.95; k.add(new THREE.CylinderGeometry(0.115, 0.115, 2.3, k.hi ? 8 : 4).rotateX(Math.PI / 8).rotateZ(Math.PI / 2).translate(0, y, 0), 'beamRed');
  for (const x of [-0.78, 0.78]) { const B = (a, b) => k.bar('steelB', a, b, 0.025, 4), f = Math.sign(x) * 0.16; k.box('concrete', 0.14, 0.4, 0.9, x, -0.14, 0); if (k.hi) { B([x, 0.08, -0.4], [x, 0.08, 0.4]); B([x, 0.3, 0], [x, 0.06, -0.36]); B([x, 0.3, 0], [x, 0.06, 0.36]); B([x - f, y - 0.08, 0], [x, 0.5, 0]); } B([x, 0.06, 0], [x + f, y - 0.05, 0]); }
  if (k.hi) k.box('white', 0.34, 0.02, 0.22, 0.1, 0.2, -0.6, { rx: 0.6 });
  const F = figure(k, 'bronzeB', 0.8, [0.42, y + 0.11, 0]);
  athleteBody(F, { w: 0.82, hip: [0, 0.9, 0], chest: [0.02, 1.3, 0], head: [0.01, 1.64, -0.02], arms: [[[0.42, 1.44, -0.03], [0.66, 1.56, -0.03]], [[-0.42, 1.4, -0.03], [-0.68, 1.52, -0.05]]], legs: [[[0.14, 0.5, -0.02], [0.17, 0.09, 0], [0.24, 0.03, -0.08]], [[-0.17, 0.5, -0.02], [-0.27, 0.09, 0], [-0.36, 0.03, -0.04]]] });
}

/** Pierre de Coubertin (Jean Cardot, 1991): bronze, standing in jacket and trousers, both hands in his pockets, a full moustache; a low plinth on the lawn. */
export function coubertin(k) {
  footing(k, 'granite', 0.9, 0.14, 0.9); const F = figure(k, 'bronzeB', 1.04, [0, 0.14, 0]);
  for (const s of [-1, 1]) { F.L([[s * 0.08, 0.92, 0, 0.1], [s * 0.1, 0.5, -0.01, 0.08], [s * 0.115, 0.1, 0.01, 0.07], [s * 0.12, 0.05, -0.05, 0.05], [s * 0.15, 0.035, -0.18, 0.03]]); F.L([[s * 0.12, 1.43, 0, 0.06], [s * 0.21, 1.4, 0, 0.078], [s * 0.3, 1.18, 0.05, 0.068], [s * 0.31, 1.05, 0.02, 0.064], [s * 0.23, 0.9, -0.1, 0.055], [s * 0.18, 0.84, -0.11, 0.05]]); }
  F.R([[0.74, 0.21, 0.16, 0, 0, 0.03], [0.9, 0.2, 0.155, 0, 0, 0.02], [1.08, 0.185, 0.145], [1.3, 0.21, 0.148], [1.42, 0.195, 0.125], [1.5, 0.11, 0.09], [1.54, 0.06, 0.06]], { sides: 24, folds: 5, sector: (t, y) => (y < 0.95 && Math.abs(t) < 0.2 ? 0.93 : 1) });
  if (k.hi) for (const s of [-1, 1]) F.L([[s * 0.025, 1.17, -0.147, 0.01], [s * 0.075, 1.34, -0.13, 0.03, 0.6], [s * 0.055, 1.48, -0.07, 0.028]], { sides: 5, rings: 5 });
  F.L([[0, 1.5, 0, 0.058], [0, 1.6, -0.01, 0.055]], { rings: 2 }); F.H([0, 1.675, -0.02]); F.C([0, 1.7, 0], 0.09); F.L([[0.085, 1.635, -0.1, 0.008], [0.03, 1.65, -0.135, 0.02], [-0.03, 1.65, -0.135, 0.02], [-0.085, 1.635, -0.1, 0.008]], { sides: 5, rings: 7 });
}

/** Jappeloup at a proud trot, one fore leg raised, the tail carried out behind: dark bronze on a low white slab. */
export function jappeloup(k) {
  footing(k, 'carrara', 0.62, 0.14, 1.7, 0, 0.1); const q = 0.79, L = (pts, o) => limb(k, 'bronzeB', pts.map(([x, y, z, r, f = 1]) => [x * q, 0.14 + y * q, z * q, r * q, f]), { sides: 8, lo: [3, 3], ...o });
  L([[0, 1.33, -0.84, 0.1], [0, 1.37, -0.74, 0.29, 0.85], [0, 1.4, -0.46, 0.36, 0.78], [0, 1.4, -0.05, 0.32, 0.85], [0, 1.45, 0.35, 0.31, 0.88], [0, 1.5, 0.66, 0.33, 0.85], [0, 1.45, 0.88, 0.22, 0.9], [0, 1.42, 0.96, 0.08]], { sides: 13, rings: 13, lo: [5, 4] });
  L([[0, 1.5, -0.45, 0.36, 0.55], [0, 1.82, -0.66, 0.24, 0.5], [0, 2.14, -0.8, 0.165, 0.55], [0, 2.38, -0.9, 0.12, 0.6]], { sides: 9, rings: 8, lo: [4, 3] }); L([[0, 2.42, -0.84, 0.09, 0.7], [0, 2.4, -0.98, 0.145, 0.68], [0, 2.3, -1.17, 0.11, 0.7], [0, 2.18, -1.36, 0.075, 0.85], [0, 2.14, -1.43, 0.035]], { sides: 9, rings: 9, lo: [4, 3] });
  if (k.hi) { for (const s of [-1, 1]) L([[s * 0.065, 2.48, -0.86, 0.035, 0.6], [s * 0.07, 2.6, -0.87, 0.008]], { sides: 4, rings: 3 }); L([[0, 2.46, -0.8, 0.03, 0.6], [0, 2.2, -0.62, 0.04, 0.6], [0, 1.8, -0.36, 0.02, 0.6]], { sides: 4, rings: 6, wrinkle: 0.1 }); }
  L([[0, 1.62, 0.86, 0.06], [0, 1.72, 1.08, 0.075], [0, 1.6, 1.36, 0.1], [0, 1.4, 1.55, 0.09], [0, 1.32, 1.68, 0.02]], { rings: 9 });
  const hoof = (x, y, z) => [[x, y + 0.13, z + 0.04, 0.05], [x, y + 0.07, z, 0.06], [x, y, z - 0.03, 0.078]], O = { rings: 11, sides: 7 };
  L([[-0.16, 1.32, -0.55, 0.17, 0.6], [-0.17, 1.02, -0.57, 0.1], [-0.17, 0.65, -0.56, 0.065], [-0.17, 0.32, -0.54, 0.042], ...hoof(-0.17, 0, -0.58)], O); L([[0.16, 1.32, -0.6, 0.17, 0.6], [0.17, 1.18, -0.85, 0.1], [0.17, 1.12, -1.12, 0.066], [0.17, 0.85, -1.2, 0.042], [0.17, 0.74, -1.22, 0.05], [0.17, 0.62, -1.3, 0.075]], O);
  L([[-0.15, 1.42, 0.62, 0.26, 0.6], [-0.18, 1.05, 0.6, 0.15, 0.8], [-0.18, 0.68, 0.84, 0.072], [-0.18, 0.34, 0.84, 0.045], ...hoof(-0.18, 0, 0.8)], O); L([[0.15, 1.42, 0.6, 0.26, 0.6], [0.18, 1.05, 0.5, 0.15, 0.8], [0.18, 0.7, 0.56, 0.072], [0.18, 0.36, 0.38, 0.045], ...hoof(0.18, 0.02, 0.28)], O);
}

/** Baigneuse (Milo Martin, 1934): a woman kneeling back on her heels, one knee raised, both arms down at her sides, the face lifted. Stone, on a square block. */
export function bather(k) {
  const M = 'limeG'; footing(k, 'stone', 1.1, 0.06, 1.05); block(k, 'stone', 0.94, 0.8, 0.9, 0.06); k.box(M, 0.8, 0.1, 0.76, 0, 0.9, 0);
  const F = figure(k, M, 1.22, [0, 0.94, 0.06]);
  F.L([[0, 0.12, 0.16, 0.05, 1.2], [0, 0.22, 0.13, 0.14, 1.35], [0, 0.32, 0.1, 0.135, 1.4], [0, 0.47, 0.04, 0.095, 1.45], [0, 0.66, 0.0, 0.115, 1.45], [0, 0.78, 0.01, 0.1, 1.75], [0, 0.86, 0.02, 0.052, 1.1]], { sides: 12, rings: 12, lo: [5, 4] });
  if (k.hi) for (const s of [-1, 1]) F.ball([s * 0.07, 0.665, -0.06], [0.08, 0.082, 0.068]);
  F.L([[0.05, 0.24, 0.12, 0.08], [0.12, 0.2, -0.08, 0.098], [0.15, 0.12, -0.32, 0.07], [0.15, 0.06, -0.3, 0.06], [0.13, 0.05, -0.02, 0.062], [0.12, 0.045, 0.24, 0.04], [0.12, 0.03, 0.34, 0.025]], { rings: 13 });
  F.L([[-0.05, 0.26, 0.12, 0.08], [-0.12, 0.34, -0.08, 0.098], [-0.15, 0.42, -0.34, 0.066], [-0.15, 0.27, -0.32, 0.062], [-0.14, 0.08, -0.24, 0.038], [-0.14, 0.03, -0.3, 0.036], [-0.14, 0.02, -0.4, 0.02]], { rings: 13 });
  for (const s of [1, -1]) F.L([[s * 0.1, 0.795, 0.01, 0.05], [s * 0.185, 0.765, 0.02, 0.063], [s * 0.225, 0.56, 0.07, 0.05], [s * 0.21, 0.34, 0.06, 0.038], [s * 0.19, s > 0 ? 0.24 : 0.36, -0.03, 0.032, 0.8], [s * 0.18, s > 0 ? 0.2 : 0.36, -0.1, 0.015]], { rings: 10 });
  F.L([[0, 0.84, 0.02, 0.05], [0, 0.94, 0.0, 0.048]], { rings: 2 }); F.H([0, 1.03, -0.01], { tilt: -0.2 }); F.C([0, 1.04, 0.01], 0.092); if (k.hi) F.L([[0, 1.0, 0.09, 0.05], [0, 0.94, 0.13, 0.045], [0, 0.88, 0.1, 0.02]], { sides: 6, rings: 4 });
}

/** L'ete (Pierre Blanc, 1949), Mon-Repos: a woman lying on her back half raised, one forearm on the stone, the other hand at her head, one knee drawn up high. Pale stone, block 2.0 m long. */
export function summer(k) {
  const M = 'limeG', Y = 0.66; footing(k, 'stone', 2.1, 0.06, 1.0); block(k, 'stone', 2.02, Y - 0.04, 0.88, 0.02); const L = (pts, o) => limb(k, M, pts.map(([x, y, z, ...r]) => [x, Y + y, z, ...r]), { sides: 8, lo: [3, 3], ...o });
  L([[-0.12, 0.12, 0, 0.06], [0.0, 0.16, 0, 0.15, 1.15], [0.12, 0.19, 0, 0.15, 1.2], [0.32, 0.27, 0, 0.115, 1.3], [0.52, 0.43, 0, 0.135, 1.35], [0.64, 0.55, 0, 0.11, 1.65], [0.69, 0.62, 0, 0.055]], { sides: 12, rings: 12, lo: [5, 4] });
  if (k.hi) for (const s of [-1, 1]) k.add(new THREE.SphereGeometry(0.092, 9, 6).translate(0.46, Y + 0.505, s * 0.085), M);
  L([[0.66, 0.6, 0, 0.056], [0.7, 0.74, 0, 0.052]], { rings: 2 }); head(turn(k, Math.PI / 2, 0.7, Y + 0.82, 0), M, [0, 0, 0], 0.25, { tilt: 0.1, sides: 14, rings: 12, lo: [6, 4] }); if (k.hi) limb(k, M, [[0.7, Y + 0.96, 0, 0.05], [0.79, Y + 0.88, 0, 0.1], [0.83, Y + 0.72, 0, 0.09], [0.84, Y + 0.55, 0, 0.05]], { sides: 7, rings: 7 });
  L([[0.62, 0.55, -0.1, 0.055], [0.65, 0.53, -0.2, 0.068], [0.7, 0.3, -0.27, 0.055], [0.67, 0.07, -0.27, 0.05], [0.42, 0.05, -0.29, 0.042], [0.3, 0.04, -0.29, 0.035], [0.22, 0.03, -0.28, 0.018]], { rings: 11 });
  L([[0.62, 0.55, 0.1, 0.055], [0.65, 0.57, 0.2, 0.068], [0.52, 0.8, 0.27, 0.052], [0.5, 0.86, 0.25, 0.05], [0.6, 0.93, 0.15, 0.038], [0.68, 0.97, 0.08, 0.035], [0.74, 0.97, 0.03, 0.018]], { rings: 11 });
  L([[0.05, 0.15, -0.08, 0.09], [-0.12, 0.17, -0.11, 0.115], [-0.5, 0.12, -0.13, 0.075], [-0.7, 0.09, -0.12, 0.07], [-0.92, 0.06, -0.1, 0.04], [-0.98, 0.09, -0.1, 0.03], [-0.99, 0.14, -0.1, 0.016]], { rings: 12 });
  L([[0.03, 0.17, 0.08, 0.09], [-0.12, 0.3, 0.1, 0.115], [-0.34, 0.66, 0.1, 0.078], [-0.38, 0.69, 0.1, 0.068], [-0.47, 0.42, 0.1, 0.068], [-0.56, 0.08, 0.1, 0.04], [-0.64, 0.04, 0.1, 0.034], [-0.74, 0.03, 0.1, 0.018]], { rings: 14 });
}

/** Jeune fille a la balle (Fernando Botero, 1989): a very round woman in black bronze lying on her side, a cloth round her hips, one hand lifted. On a square slab of grey stone. */
export function botero(k) {
  footing(k, 'granite', 2.25, 0.1, 2.25); const M = 'bronzeB', L = (pts, o) => limb(k, M, pts.map(([x, y, z, ...r]) => [x, 0.1 + y, z, ...r]), { sides: 10, lo: [3, 3], ...o });
  L([[0.82, 0.62, 0, 0.12], [0.68, 0.62, 0, 0.27, 0.95], [0.4, 0.6, 0, 0.36, 0.9], [0.1, 0.56, 0, 0.34, 0.9], [-0.18, 0.66, 0, 0.42, 0.85], [-0.42, 0.68, 0, 0.36, 0.85], [-0.55, 0.62, 0, 0.12]], { sides: 14, rings: 13, lo: [6, 5] });
  for (const y of [0.52, 0.86]) k.ball(M, 0.19, 0.5, 0.1 + y, -0.22, 12, 0.95);
  L([[0.84, 0.75, -0.02, 0.1], [0.92, 0.85, -0.05, 0.1]], { rings: 2 }); head(k, M, [0.98, 1.08, -0.07], 0.42, { tilt: 0.05, sides: 14, rings: 12, lo: [6, 4] }); if (k.hi) L([[0.98, 1.2, -0.02, 0.14], [1.06, 1.1, 0.08, 0.19], [1.1, 0.86, 0.12, 0.15], [1.08, 0.68, 0.12, 0.05]], { sides: 8, rings: 7, wrinkle: 0.05 });
  L([[0.72, 0.5, 0, 0.15], [0.88, 0.32, -0.05, 0.16], [0.98, 0.14, -0.12, 0.14], [0.8, 0.12, -0.36, 0.12], [0.62, 0.1, -0.5, 0.1], [0.5, 0.08, -0.54, 0.05]], { rings: 10 });
  L([[0.6, 0.86, 0, 0.14], [0.42, 1.0, -0.02, 0.15], [0.2, 1.06, -0.04, 0.13], [0.12, 1.2, -0.05, 0.1], [0.08, 1.34, -0.05, 0.08], [0.1, 1.42, -0.05, 0.04]], { rings: 10 });
  L([[-0.2, 0.84, -0.04, 0.24], [-0.5, 0.88, -0.12, 0.31], [-0.8, 0.7, -0.24, 0.24], [-0.98, 0.5, -0.3, 0.17], [-1.05, 0.34, -0.34, 0.1], [-1.08, 0.24, -0.42, 0.09], [-1.08, 0.2, -0.52, 0.04]], { rings: 12 }); L([[-0.2, 0.42, 0, 0.26], [-0.52, 0.36, -0.06, 0.29], [-0.85, 0.24, -0.1, 0.21], [-1.12, 0.14, -0.1, 0.12], [-1.22, 0.12, -0.18, 0.1], [-1.22, 0.1, -0.3, 0.04]], { rings: 11 });
  // the cloth: over the hip, down before her
  L([[-0.3, 1.02, 0.26, 0.05], [-0.2, 1.1, 0.02, 0.07, 1.8], [-0.02, 0.92, -0.32, 0.09, 1.7], [0.02, 0.5, -0.42, 0.11, 1.6], [-0.1, 0.2, -0.5, 0.15, 1.6], [-0.2, 0.05, -0.58, 0.1, 1.6]], { rings: 13, wrinkle: 0.08 });
}

const PODIUM = 1.52;
/** The great seated woman of stone at the corner of Saint-Francois and the Avenue du Theatre: on a rough block, one knee drawn up, the other leg stretched down, a cloth over her lap. 2.9 m (laser). */
export function seatedMuse(kit) {
  const k = turn(kit, 0, 0, PODIUM, 0);
  // (the terrace it stands on, a metre above the pavement, is not in the ground of the game: a podium of ashlar in its place)
  const M = 'limeG'; k.box('stone', 3.0, 2.4, 3.1, 0, -1.2, 0.1); rock(k, M, [[-0.1, 0.98, 1.05, -0.05, 0.05], [0.45, 0.95, 1.0, -0.05, 0.05], [0.8, 0.78, 0.8, 0.02, 0.2], [1.0, 0.5, 0.52, 0.05, 0.42], [1.06, 0.1, 0.1, 0.05, 0.42]], { sides: 14, rings: 7, rough: 0.08, seed: 12, sector: (a) => 1 + 0.08 * Math.cos(4 * a), lo: [6, 4] });
  const F = figure(k, M, 1.72, [0, 0.42, 0.22]);
  F.L([[0, 0.26, 0.18, 0.07, 1.3], [0, 0.36, 0.17, 0.15, 1.35], [0, 0.48, 0.15, 0.14, 1.4], [0, 0.66, 0.13, 0.11, 1.5], [0, 0.88, 0.08, 0.135, 1.5], [0, 1.0, 0.07, 0.115, 1.8], [0, 1.08, 0.06, 0.056, 1.1]], { sides: 12, rings: 12, lo: [5, 4] }); if (k.hi) for (const s of [-1, 1]) F.ball([s * 0.075, 0.875, -0.01], 0.085);
  F.L([[0.05, 0.4, 0.14, 0.09], [0.14, 0.56, -0.04, 0.115], [0.19, 0.76, -0.26, 0.08], [0.19, 0.66, -0.34, 0.074], [0.17, 0.4, -0.36, 0.07], [0.16, 0.14, -0.4, 0.044], [0.16, 0.08, -0.48, 0.042], [0.16, 0.05, -0.6, 0.022]], { rings: 14 });
  F.L([[-0.05, 0.38, 0.12, 0.09], [-0.14, 0.44, -0.1, 0.12], [-0.21, 0.42, -0.36, 0.08], [-0.23, 0.24, -0.46, 0.072], [-0.26, 0.0, -0.54, 0.045], [-0.27, -0.08, -0.62, 0.04], [-0.27, -0.12, -0.7, 0.022]], { rings: 13 });
  F.L([[0.1, 1.01, 0.07, 0.055], [0.2, 0.98, 0.09, 0.075], [0.3, 0.76, 0.14, 0.06], [0.31, 0.62, 0.06, 0.052], [0.25, 0.7, -0.16, 0.04], [0.21, 0.79, -0.25, 0.036], [0.18, 0.8, -0.32, 0.018]], { rings: 12 }); F.L([[-0.1, 1.01, 0.07, 0.055], [-0.2, 0.98, 0.09, 0.075], [-0.32, 0.76, 0.2, 0.06], [-0.38, 0.52, 0.26, 0.044], [-0.42, 0.36, 0.24, 0.04, 1.1], [-0.42, 0.33, 0.14, 0.02]], { rings: 11 });
  F.L([[-0.02, 0.6, 0.02, 0.05, 1.2], [-0.12, 0.6, -0.1, 0.1, 1.3], [-0.24, 0.52, -0.26, 0.12, 1.2], [-0.36, 0.3, -0.24, 0.14, 1.2], [-0.42, 0.06, -0.2, 0.14, 1.2], [-0.44, -0.12, -0.18, 0.08]], { rings: 12, wrinkle: 0.09 });
  F.L([[0, 1.06, 0.06, 0.056], [0, 1.18, 0.04, 0.054]], { rings: 2 }); F.H([0, 1.27, 0.02], { tilt: 0.1 }); F.C([0, 1.29, 0.04], 0.1); F.L([[0, 1.36, 0.12, 0.05], [0, 1.33, 0.17, 0.06], [0, 1.26, 0.16, 0.03]], { sides: 6, rings: 4 });
}

/** The Olympic Gateway (Robert Graham, 1984), the reduced copy at the museum: two square piers with a lintel, on it two headless athletes, a man and a woman, each on a gilded cone. 1.67 × 2.73 × 0.52 m. */
export function gateway(k) {
  const M = 'bronzeD'; footing(k, 'granite', 1.95, 0.1, 0.8); for (const s of [-1, 1]) { block(k, M, 0.46, 1.42, 0.5, 0.1, s * 0.6); if (k.hi) for (let i = 0; i < 3; i++) block(k, 'steelB', 0.2, 0.012, 0.508, 0.45 + 0.4 * i, s * 0.6); }
  block(k, M, 1.67, 0.26, 0.52, 1.5);
  for (const s of [-1, 1]) {
    k.cyl('gold', 0.13, 0.03, 0.2, s * 0.42, 1.86, 0, 12); const w = s > 0 ? 1.08 : 0.9, F = figure(k, M, 0.6, [s * 0.42, 1.96, 0]);
    F.L([[0, 0.76, 0, 0.05, 1.3], [0, 0.88, 0, 0.115 * w, 1.42], [0, 1.08, 0, 0.09 * w, 1.45], [0, 1.28, 0, 0.12 * w, 1.55], [0, 1.4, 0, 0.115 * w, 1.75], [0, 1.47, 0, 0.055, 1.2]], { sides: 10, rings: 10, lo: [4, 3] });
    for (const q of [-1, 1]) { F.L([[q * 0.06, 0.92, 0, 0.08], [q * 0.09, 0.8, 0, 0.098 * w], [q * 0.1, 0.48, -0.01, 0.06], [q * 0.1, 0.36, 0.01, 0.06 * w], [q * 0.09, 0.07, 0.02, 0.036], [q * 0.1, 0.03, -0.1, 0.025]], { rings: 10, sides: 6 }); F.L([[q * 0.12, 1.4, 0, 0.06], [q * 0.21, 1.38, 0, 0.07 * w], [q * 0.27, 1.12, 0.03, 0.05 * w], [q * 0.27, 0.84, -0.02, 0.032], [q * 0.27, 0.75, -0.03, 0.018]], { rings: 8, sides: 6 }); }
  }
}

/** Porta Italica (Igor Mitoraj): the lower half of a face with neck and shoulder, broken off, of pale stone, on a tall cube of rusted steel. 2.3 m in all (laser). */
export function brokenFace(k) {
  footing(k, 'granite', 1.75, 0.05, 1.6); block(k, 'corten', 1.0, 1.02, 0.95, 0.05); if (k.hi) k.box('gold', 0.12, 0.08, 0.02, -0.25, 0.95, -0.48); k.box('graniteD', 0.88, 0.05, 0.8, 0, 1.09, 0);
  const M = 'sandP', at = (y) => 1.1 + y;
  // neck and shoulder, its edge broken
  skin(k, M, k.hi ? 9 : 4, k.hi ? 16 : 6, (i, j) => { const n = k.hi ? 16 : 6, m = k.hi ? 8 : 3, v = i / m, a = (j / n) * TAU - Math.PI, w = 0.4 - 0.24 * Math.min(1, v * 1.6) + 0.02 * Math.sin(3 * a + 4 * v), d = 0.26 - 0.1 * Math.min(1, v * 1.6); return [Math.sin(a) * w - 0.03 * (1 - v), at(0.02 + 0.6 * v) + 0.03 * Math.sin(2 * a), 0.1 - Math.cos(a) * d - 0.1 * v]; }, { cap: true });
  // chin, mouth, cheeks up to under the nose: cut off flat above
  const n = k.hi ? 22 : 7, m = k.hi ? 13 : 4, bump = (d, w) => Math.exp(-(d * d) / (w * w));
  skin(k, M, m, n, (i, j) => {
    const v = i / (m - 1), a = (j / n) * TAU - Math.PI, t = a - 0.5 * Math.sin(a), r = 0.34 * Math.sin(Math.min(1, 0.22 + v * 1.5) * Math.PI / 2), front = Math.max(0, Math.cos(t));
    const out = 0.05 * bump(t, 0.35) * bump(v - 0.18, 0.12) - 0.035 * bump(t, 0.4) * bump(v - 0.36, 0.06) + 0.055 * bump(t, 0.32) * bump(v - 0.47, 0.06) - 0.03 * bump(t, 0.42) * bump(v - 0.55, 0.025) + 0.06 * bump(t, 0.3) * bump(v - 0.63, 0.06) + 0.1 * bump(t, 0.22) * bump(v - 0.98, 0.12);
    return [Math.sin(t) * r * 0.86, at(0.5 + 0.62 * v) + (v > 0.95 ? 0.05 * Math.sin(3 * a) : 0), -0.06 - Math.cos(t) * (r * 1.08 + out * (front > 0 ? 1 : 0))];
  }, { cap: true });
}

/** Le crapaud de Bourg (Ignazio Bettua, 2003): a toad of bronze sits upright on the paving, the snout lifted for a kiss, water from its mouth, its great eyes green (they shine at night). */
export function toad(k) {
  const M = 'toadB', L = (pts, o, m = M) => limb(k, m, pts, { sides: 9, lo: [4, 3], ...o });
  L([[0, 0.2, 0.52, 0.08], [0, 0.3, 0.42, 0.27, 1.1], [0, 0.44, 0.16, 0.34, 1.05], [0, 0.6, -0.08, 0.3, 1.05], [0, 0.79, -0.27, 0.215, 1.35], [0, 0.89, -0.47, 0.12, 2], [0, 0.93, -0.6, 0.05, 2.6]], { sides: 13, rings: 13, lo: [5, 5] });
  L([[0, 0.12, -0.12, 0.12], [0, 0.36, -0.24, 0.24, 1.05], [0, 0.62, -0.38, 0.2, 1.2], [0, 0.82, -0.52, 0.08, 2]], { sides: 10, rings: 8 });
  if (k.hi) L([[0, 0.84, -0.12, 0.05, 2], [0, 0.965, -0.33, 0.06, 2.6], [0, 0.985, -0.5, 0.045, 3], [0, 0.955, -0.63, 0.025, 3]], { rings: 7 }, 'toadTop');
  for (const s of [-1, 1]) {
    k.ball('toadEye', 0.085, s * 0.245, 0.9, -0.27, 12); if (k.hi) k.add(new THREE.TorusGeometry(0.085, 0.022, 5, 12).rotateY(s * 1.35).translate(s * 0.25, 0.9, -0.27), 'toadTop');
    L([[s * 0.22, 0.5, -0.06, 0.12], [s * 0.36, 0.34, -0.08, 0.11], [s * 0.38, 0.17, -0.22, 0.075], [s * 0.34, 0.05, -0.4, 0.06, 1.3], [s * 0.34, 0.03, -0.54, 0.03, 1.8]], { rings: 9 });
    L([[s * 0.26, 0.3, 0.5, 0.12], [s * 0.38, 0.34, 0.34, 0.2, 0.8], [s * 0.42, 0.24, 0.08, 0.13, 0.9], [s * 0.42, 0.08, 0.2, 0.08], [s * 0.44, 0.04, -0.02, 0.05, 1.6], [s * 0.44, 0.03, -0.12, 0.02, 1.6]], { rings: 11 });
  }
  if (k.hi) for (let i = 0; i < 9; i++) k.add(new THREE.IcosahedronGeometry(0.045 + 0.01 * Math.sin(i * 3), 0).translate(-0.24 + 0.06 * i, 0.03, -0.34 - 0.1 * Math.sin(i * 2.1) ** 2), 'toadTop');
}

// ------------------------------------------------------------------ what is let into a wall or lies on the ground
/** Milestone of 1909 in the wall of the Avenue de Rumine: a round-headed stone, 0.81 m high, its foot 0.3 m above the pavement. Its back is the wall's face (z = 0). */
export function milestoneStClair(k) {
  const p = [[-0.2, 0.3]]; for (let i = 0; i <= 8; i++) { const a = Math.PI * (1 - i / 8); p.push([0.2 * Math.cos(a), 0.91 + 0.2 * Math.sin(a)]); } p.push([0.2, 0.3]);
  k.add(new THREE.ExtrudeGeometry(new THREE.Shape(p.map(([x, y]) => new THREE.Vector2(x, y))), { depth: 0.12, bevelEnabled: false }).translate(0, 0, -0.06), 'marble');
  inscription(k, 'chessD', [['1 KM', 0.075, 0.96], ['PL. ST FRANCOIS', 0.03, 0.87], ['ST MAURICE', 0.036, 0.72], ['53 KM', 0.075, 0.58]], -0.06);
}
/** Cast-iron direction plate of 1910, yellow with raised black letters, under a small canopy, its top 2.55 m up on the wall of the Route de Berne. */
export function castIronPlate(k) {
  k.box('ironD', 0.84, 0.46, 0.03, 0, 2.28, -0.03); k.box('plateY', 0.79, 0.41, 0.03, 0, 2.28, -0.036); k.box('ironD', 0.9, 0.02, 0.2, 0, 2.55, -0.1, { rx: -0.25 });
  inscription(k, 'ironD', [['LAUSANNE', 0.075, 2.38], ['1.2 KM PL. ST FRANCOIS', 0.04, 2.29], ['BERNE', 0.06, 2.19], ['90.8 KM', 0.05, 2.105]], -0.052);
}
/** The tablet of 1814: the three brothers Bonaparte thought here about the instability of human destinies. A slab of pale stone against a pillar. */
export function bonaparteTablet(k) {
  k.box('concrete', 0.95, 0.75, 0.3, 0, 0.12, -0.15); k.box('marble', 0.8, 1.5, 0.12, 0, 1.24, -0.08);
  inscription(k, 'chessD', [['JOSEPH BONAPARTE', 0.058, 1.86], ["ROI D'ESPAGNE", 0.036, 1.79], ['LOUIS BONAPARTE', 0.058, 1.69], ['ROI DE HOLLANDE', 0.036, 1.62], ['JEROME BONAPARTE', 0.058, 1.52], ['ROI DE WESTPHALIE', 0.036, 1.45], ['APRES LA PERTE DE LEURS TRONES', 0.026, 1.385], ['EN 1814 MEDITAIENT ICI', 0.03, 1.33], ["SUR L'INSTABILITE", 0.034, 1.27], ['DES DESTINEES HUMAINES', 0.03, 1.21]], -0.141);
}
/** Lord Byron: a metal plate on the house where he wrote The Prisoner of Chillon in June 1818 (its words after the map; what the plate looks like is not known). */
export function byronPlate(k) {
  k.box('bronzeD', 0.62, 0.42, 0.03, 0, 1.75, -0.02); inscription(k, 'gold', [['IN THIS HOUSE', 0.036, 1.88], ['JUNE 1818', 0.036, 1.82], ['LORD BYRON', 0.056, 1.73], ['WROTE THE PRISONER', 0.034, 1.66], ['OF CHILLON', 0.034, 1.6]], -0.036);
}
/** Citius, Altius, Fortius - Communiter: an upright slab with the words of the Games (size: laser; plain, as no photo shows it). */
export function mottoSlab(k) {
  footing(k, 'granite', 1.9, 0.08, 0.4); block(k, 'white', 1.8, 2.42, 0.22, 0.08); inscription(k, 'chessD', [['CITIUS', 0.17, 1.95], ['ALTIUS', 0.17, 1.68], ['FORTIUS', 0.17, 1.41], ['COMMUNITER', 0.17, 1.14]], -0.11);
}
/** The pliers someone lost in the wet concrete of a paving stone of the Riponne: 0.18 m of worn steel, level with the ground. */
export function sunkenPliers(k) {
  const B = (x0, z0, x1, z1, w) => { const l = Math.hypot(x1 - x0, z1 - z0); k.box('steelB', w, 0.012, l, (x0 + x1) / 2, 0.004, (z0 + z1) / 2, { ry: Math.atan2(x1 - x0, z1 - z0) }); };
  for (const s of [-1, 1]) { B(s * 0.006, 0.005, s * 0.012, -0.055, 0.014); B(-s * 0.004, -0.01, s * 0.026, 0.05, 0.013); B(s * 0.026, 0.048, s * 0.02, 0.125, 0.013); }
  k.cyl('ironD', 0.012, 0.012, 0.014, 0, 0.004, 0, 10);
}
/** Unplugged (Vincent Kohler, 2017), the fountain of the Esplanade du Flon: the instruments of a band without its players, in bronze, water running over them. Amplifiers and drum; places and sizes after the laser. */
export function bandAmps(k) {
  const M = 'bronzeW'; k.box(M, 0.62, 0.95, 0.42, 0, 0.42, 0, { ry: 0.15 }); k.box(M, 0.66, 0.36, 0.42, 0.02, 1.09, 0.02, { ry: 0.05 }); if (k.hi) { for (const [x, y] of [[-0.14, 0.62], [0.14, 0.62], [-0.14, 0.26], [0.14, 0.26]]) k.add(new THREE.CylinderGeometry(0.115, 0.115, 0.03, 12).rotateX(Math.PI / 2).translate(x, y, -0.22), 'bronzeD'); for (let i = 0; i < 5; i++) k.add(new THREE.CylinderGeometry(0.018, 0.018, 0.04, 6).rotateX(Math.PI / 2).translate(-0.2 + i * 0.1, 1.16, -0.2), 'gold'); }
}
export function bandDrum(k) {
  const M = 'bronzeW', R = (r, h, x, y, z, rx) => { k.add(new THREE.CylinderGeometry(r, r, h, k.hi ? 18 : 7).rotateX(rx).translate(x, y, z), M); if (k.hi) k.add(new THREE.CylinderGeometry(r * 1.05, r * 1.05, 0.04, 18).rotateX(rx).translate(x, y + Math.cos(rx) * h / 2, z - Math.sin(rx) * h / 2), 'bronzeD'); };
  R(0.33, 0.42, 0, 0.33, 0, Math.PI / 2); R(0.17, 0.2, 0.2, 0.85, 0.05, 0.3); R(0.17, 0.2, -0.2, 0.85, 0.05, 0.3); R(0.21, 0.36, 0.55, 0.42, 0.28, 0); k.bar(M, [-0.55, 0, 0.2], [-0.5, 1.2, 0.15], 0.018, 6); k.add(new THREE.CylinderGeometry(0.24, 0.24, 0.015, k.hi ? 16 : 6).rotateX(0.2).translate(-0.5, 1.2, 0.15), M);
}
export function bandMic(k) {
  const M = 'bronzeW'; k.box(M, 0.55, 0.42, 0.4, 0, 0.18, 0.1, { rx: -0.35 }); k.bar(M, [-0.45, 0, 0], [-0.45, 1.15, 0], 0.018, 6); k.bar(M, [-0.45, 1.05, 0], [-0.2, 1.3, -0.12], 0.012, 5); k.cyl(M, 0.2, 0.22, 0.05, -0.45, 0.02, 0, 12); k.ball('bronzeD', 0.045, -0.18, 1.32, -0.13, 8);
}

/** kinds of parks.js; the first ones keep the names they had as plain figures */
export const STATUES = {
  ladyOnDrum: ladyOfTheLake, majorMonument: majorDavel, seatedScholar: vinet, standingStatesman: ruchonnet, lionOnBlock: lion, standingGentleman: coubertin, footballers, cyclists, jumpingHorse: jappeloup, tallPlayers: petrovic,
  runner: zatopek, runnerOnBlock: nurmi, diadoumenos, athlete, gymnast, kneelingBather: bather, recliningWoman: summer, roundWoman: botero, frog: toad, seatedMuse, olympicGateway: gateway, brokenFace, milestoneStone: milestoneStClair,
  castIronPlate, bonaparteTablet, byronPlate, mottoSlab, sunkenPliers, bandAmps, bandDrum, bandMic,
};
