// Monuments modelled after photos (w19, report 86), finer than the figures of park-models.js: clothes as lofted cloth with folds, faces,
// hands, lettering. Same conventions: metres, facing -z (its right hand is +x), origin on the ground, k = kit(hi). Node-safe.
// The photos were looked at only; sizes come from the laser of 2025.
import * as THREE from 'three';
import { strokes, strokeQuad } from '../../core/letters.js';

const TAU = Math.PI * 2, bump = (d, w) => Math.exp(-(d * d) / (w * w));
/** angle from the front (-z), positive to its right (+x), -π..π */
const dirOf = (t) => [Math.sin(t), -Math.cos(t)];
export const smooth = (t) => { const q = Math.min(1, Math.max(0, t)); return q * q * (3 - 2 * q); };
const lerp = (a, b, t) => a + (b - a) * t;
/** rows of numbers, first = position; the row at p between them */
function rowAt(R, p) {
  if (p <= R[0][0]) return R[0];
  for (let i = 1; i < R.length; i++) if (p <= R[i][0]) { const t = (p - R[i - 1][0]) / (R[i][0] - R[i - 1][0]); return R[i].map((v, j) => lerp(R[i - 1][j], v, t)); }
  return R[R.length - 1];
}

/** Closed skin over a grid of points: at(i, j) for ring i, side j (sides wrap round). Smooth normals; `cap`: the last ring closes to a point. */
export function skin(k, mat, rings, sides, at, { cap = false, flat = false } = {}) { // flat: hewn stone, every face with its own normal
  const P = [], I = [], U = [];
  for (let i = 0; i < rings; i++) for (let j = 0; j < sides; j++) { P.push(...at(i, j)); U.push(j / sides, i / rings); }
  for (let i = 0; i + 1 < rings; i++) for (let j = 0; j < sides; j++) {
    const a = i * sides + j, b = i * sides + ((j + 1) % sides), c = a + sides, d = b + sides;
    I.push(a, c, b, b, c, d);
  }
  if (cap) {
    const r = (rings - 1) * sides, m = [0, 1, 2].map((c) => { let s = 0; for (let j = 0; j < sides; j++) s += P[3 * (r + j) + c]; return s / sides; }), n = P.length / 3;
    P.push(...m); U.push(0.5, 1); for (let j = 0; j < sides; j++) I.push(r + j, n, r + ((j + 1) % sides));
  }
  let g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
  if (flat) g = g.toNonIndexed();
  g.computeVertexNormals();
  k.add(g, mat);
}

/** Cloth round an upright axis. rows: [y, half width x, half depth z, shift x, shift z, depth of folds]; folds: how many; sector(t, y) scales the radius; lo: [sides, rings] from afar. */
export function robe(k, mat, rows, { folds = 18, sides = 72, rings = 14, phase = 0, sector = null, sharp = 0.6, lo = [10, 5], cap = false } = {}) {
  const n = k.hi ? sides : lo[0], m = k.hi ? rings : lo[1], y0 = rows[0][0], y1 = rows[rows.length - 1][0];
  skin(k, mat, m, n, (i, j) => {
    const y = lerp(y0, y1, i / (m - 1)), [, rx, rz, sx, sz, f] = rowAt(rows, y), t = (j / n) * TAU - Math.PI, [dx, dz] = dirOf(t);
    const w = Math.sin(t * folds + phase + 0.5 * Math.sin(t * 3 + y * 2)), pleat = k.hi ? f * (Math.sign(w) * Math.abs(w) ** sharp) : 0, s = (sector ? sector(t, y) : 1) * (1 + pleat);
    return [sx + dx * rx * s, y, sz + dz * rz * s];
  }, { cap });
}
/** A round limb or roll of cloth through points [x, y, z, radius, flat]; flat: how wide it is sideways for its radius. */
export function limb(k, mat, pts, { sides = 9, rings = 3 * pts.length, wrinkle = 0, flat = 1, lo = [4, pts.length] } = {}) {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])), false, 'centripetal');
  const n = k.hi ? sides : lo[0], m = k.hi ? rings : lo[1], X = new THREE.Vector3(), Y = new THREE.Vector3(), p = new THREE.Vector3();
  const rad = (t, c = 3, d = 1) => { const q = t * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(q)); return lerp(pts[i][c] ?? d, pts[i + 1][c] ?? d, q - i); };
  const F = Array.from({ length: m }, (_, i) => { const t = i / (m - 1), T = c.getTangent(t); X.set(0, 1, 0); if (Math.abs(T.y) > 0.9) X.set(0, 0, 1); X.addScaledVector(T, -X.dot(T)).normalize(); Y.crossVectors(T, X); return [c.getPoint(t), X.clone(), Y.clone(), rad(t) * (1 + wrinkle * Math.sin(i * 2.2)), rad(t, 4, flat)]; });
  skin(k, mat, m, n, (i, j) => { const [o, a, b, r, f] = F[i], t = -(j / n) * TAU; p.copy(o).addScaledVector(a, r * Math.cos(t)).addScaledVector(b, r * f * Math.sin(t)); return [p.x, p.y, p.z]; }, { cap: true });
}
/** A head with a face: c = its middle, h = height from chin to crown, tilt = forward (rad). */
export function head(k, mat, c, h, { tilt = 0, beard = 0, sides = 24, rings = 21, lo = [8, 6] } = {}) {
  const n = k.hi ? sides : lo[0], m = k.hi ? rings : lo[1], ct = Math.cos(tilt), st = Math.sin(tilt);
  skin(k, mat, m, n, (i, j) => {
    const v = lerp(-0.5, 0.5, i / (m - 1)), y = Math.sin(v * Math.PI) * 0.5, r = Math.cos(v * Math.PI) ** 0.8, a = (j / n) * TAU - Math.PI, t = a - 0.55 * Math.sin(a), [dx, dz] = dirOf(t), front = Math.max(0, Math.cos(t));
    let rx = 0.335 * r * (y < 0 ? 1 + y * 0.35 : 1), rz = 0.4 * r;
    let out = 0.15 * bump(t, 0.15) * bump(y + 0.07, 0.08) + 0.075 * bump(t, 0.13) * bump(y - 0.03, 0.08);            // nose and its ridge
    out -= 0.085 * (bump(t - 0.4, 0.2) + bump(t + 0.4, 0.2)) * bump(y - 0.04, 0.065);                                         // eyes
    out += 0.035 * bump(Math.abs(t), 0.6) * bump(y - 0.13, 0.05) + 0.05 * bump(t, 0.24) * bump(y + 0.22, 0.045) - 0.03 * bump(t, 0.25) * bump(y + 0.29, 0.03) + 0.07 * bump(t, 0.3) * bump(y + 0.36, 0.07);
    out += beard * 0.09 * front * bump(y + 0.36, 0.16);
    const x = dx * (rx + out * Math.abs(dx)), z = dz * (rz + out);
    return [c[0] + x * h, c[1] + (y * ct + z * st) * h, c[2] + (z * ct - y * st) * h];
  }, { cap: false });
}
/** A hand at c, fingers towards d, half closed; r = half its width. */
export function hand(k, mat, c, d, r = 0.045, across = [1, 0, 0]) {
  const l = Math.hypot(...d), u = d.map((v) => v / l), P = (a, b) => [0, 1, 2].map((i) => c[i] + u[i] * a + across[i] * b);
  limb(k, mat, [[...P(-r, 0), r * 0.62], [...P(r * 0.6, 0), r * 0.95], [...P(r * 1.4, 0), r * 0.8]], { sides: 8, rings: 5, flat: 0.55 });
  if (k.hi) for (const b of [-0.66, -0.22, 0.22, 0.66]) { const q = P(r * 2.6, b * r); limb(k, mat, [[...P(r * 1.0, b * r), r * 0.25], [...q, r * 0.23], [q[0], q[1] - r * 0.9, q[2], r * 0.17]], { sides: 4, rings: 3 }); }
}
/** Lines of cut letters on a face that looks to -z at depth z: [[text, height, y of its foot], ...]. */
export function inscription(k, mat, lines, z, { x = 0, R = 0 } = {}) { // R: on a round wall of that radius
  // k: kit or turned kit
  if (!k.hi) return;
  const P = [], I = [];
  for (const [t, h, y] of lines) for (const s of strokes(t, h)) { const n = P.length / 3; for (const [a, b] of strokeQuad(s, h * 0.15)) P.push(x - a, y + b, (R ? z + R - Math.sqrt(R * R - a * a) : z) - 0.002); I.push(n, n + 2, n + 1, n, n + 3, n + 2); }
  // (someone who looks at it from -z has +x on the left: the text runs towards -x; the corners turn with it)
  for (let i = 0; i < I.length; i += 3) [I[i + 1], I[i + 2]] = [I[i + 2], I[i + 1]];
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((P.length / 3) * 2), 2)); g.setIndex(I); g.computeVertexNormals();
  k.add(g, mat);
}

/** "La Belgique reconnaissante" (Ernest Wynants, 1930s): a woman in a long pleated dress and a cloak, a garland held up before her face with both
 *  hands, dark bronze on a block of pale rough limestone. 2.05 m on 1.0 m; it looks over the lake. */
export function gratefulWoman(k) {
  const B = 'bronzeD', Y = 1.06, S = (rows) => rows.map(([y, ...r]) => [Y + y, ...r]);
  k.box('marble', 0.86, 1.6, 0.86, 0, 0.2, 0, { r: 0.012 });
  k.box(B, 0.62, 0.07, 0.6, 0, 1.03, 0.02, { r: 0.01 });
  inscription(k, 'chessD', [['LA', 0.05, 0.86], ['BELGIQUE', 0.085, 0.73], ['RECONNAISSANTE', 0.045, 0.645], ['A LA', 0.045, 0.555], ['SUISSE', 0.085, 0.43], ['HOSPITALIERE', 0.05, 0.345]], -0.43);
  // dress: narrow hips, pleats that run from the bust to the hem
  robe(k, B, S([[0.03, 0.235, 0.205, 0, 0, 0.075], [0.2, 0.225, 0.195, 0, 0, 0.075], [0.62, 0.205, 0.165, 0, 0, 0.065], [0.98, 0.195, 0.15, 0, 0, 0.05], [1.18, 0.165, 0.125, 0, -0.005, 0.045], [1.38, 0.19, 0.145, 0, -0.02, 0.03], [1.5, 0.2, 0.13, 0, -0.01, 0.015], [1.6, 0.14, 0.09, 0, 0.005, 0], [1.66, 0.06, 0.06, 0, 0, 0]]), { folds: 15, sides: 52, rings: 9 });
  // cloak: over both shoulders, open in front, down to the plinth behind her
  robe(k, B, S([[0.0, 0.31, 0.26, 0, 0.05, 0.06], [0.5, 0.285, 0.23, 0, 0.05, 0.06], [1.0, 0.265, 0.2, 0, 0.045, 0.05], [1.35, 0.27, 0.185, 0, 0.035, 0.03], [1.52, 0.255, 0.155, 0, 0.02, 0.015], [1.61, 0.17, 0.115, 0, 0.015, 0], [1.68, 0.075, 0.075, 0, 0.02, 0]]),
    { folds: 7, sides: 34, rings: 8, phase: 0.8, sector: (t, y) => lerp(0.55, 1, smooth((Math.abs(t) - 1.05) / 0.2)) });
  // the end of the shawl, over her right arm and down in front
  limb(k, B, [[0.2, Y + 1.5, -0.1, 0.05], [0.13, Y + 1.36, -0.185, 0.06], [0.06, Y + 1.2, -0.19, 0.055], [0.05, Y + 1.0, -0.185, 0.045], [0.06, Y + 0.9, -0.18, 0.03]], { sides: 8, rings: 9, wrinkle: 0.07, flat: 0.5 });
  // arms, raised before her; wide sleeves that fall back to the elbows
  for (const s of [1, -1]) {
    const E = [s * 0.35, Y + 1.27, -0.2], H = [s * (s > 0 ? 0.24 : 0.27), Y + 1.6, -0.42], T = [s * 0.2, Y + 1.53, -0.01];
    limb(k, B, [[...T, 0.08], [s * 0.29, Y + 1.41, -0.1, 0.068], [...E, 0.058], [lerp(E[0], H[0], 0.4), lerp(E[1], H[1], 0.4), lerp(E[2], H[2], 0.4), 0.064]], { sides: 10, rings: 8, wrinkle: 0.05 });
    limb(k, B, [[...E, 0.05], [lerp(E[0], H[0], 0.5), lerp(E[1], H[1], 0.5), lerp(E[2], H[2], 0.5), 0.042], [H[0], H[1] - 0.03, H[2] + 0.02, 0.027]], { sides: 8, rings: 6 });
    limb(k, B, [[s * 0.32, Y + 1.36, -0.14, 0.07], [s * 0.345, Y + 1.16, -0.19, 0.065], [s * 0.34, Y + 1.0, -0.17, 0.03]], { sides: 9, rings: 7, wrinkle: 0.08, flat: 0.45 });   // the hem of the sleeve hangs under the arm
    hand(k, B, H, [-s * 0.35, 0.75, -0.5], 0.042, [s * 0.8, 0.2, 0.3]);
  }
  // neck, head, the hair under a veil that falls on her back
  limb(k, B, [[0, Y + 1.58, 0, 0.062], [0, Y + 1.7, -0.01, 0.052], [0, Y + 1.77, -0.02, 0.055]], { sides: 9, rings: 4 });
  head(k, B, [0, Y + 1.84, -0.03], 0.245, { tilt: 0.12 });
  robe(k, B, S([[1.5, 0.15, 0.1, 0, 0.055, 0.05], [1.68, 0.115, 0.1, 0, 0.03, 0.05], [1.8, 0.1, 0.108, 0, 0.0, 0.04], [1.88, 0.1, 0.112, 0, -0.008, 0.03], [1.94, 0.082, 0.09, 0, -0.005, 0.02], [1.975, 0.045, 0.05, 0, 0, 0], [1.985, 0.004, 0.004, 0, 0, 0]]), { folds: 8, sides: 30, rings: 9, sector: (t, y) => lerp(y > Y + 1.9 ? 1 : 0.6, 1, smooth((Math.abs(t) - 0.75) / 0.35)) });
  // the garland: from hand to hand before her mouth, one end hanging from each
  const A = [0.24, Y + 1.63, -0.45], C = [-0.27, Y + 1.63, -0.45], line = [[0.29, Y + 1.4, -0.44], [0.27, Y + 1.53, -0.46], A, [0.12, Y + 1.7, -0.4], [-0.02, Y + 1.7, -0.38], [-0.15, Y + 1.69, -0.41], C, [-0.31, Y + 1.54, -0.45], [-0.32, Y + 1.44, -0.44]];
  limb(k, B, line.map((p, i) => [...p, i === 0 || i === line.length - 1 ? 0.012 : 0.022]), { sides: 5, rings: 16 });
  if (k.hi) {
    const c = new THREE.CatmullRomCurve3(line.map((p) => new THREE.Vector3(...p)), false, 'centripetal'), m = 30;
    for (let i = 0; i < m; i++) { // leaves and small blossoms
      const p = c.getPoint((i + 0.5) / m), a = i * 2.4, q = new THREE.OctahedronGeometry(1, 0).scale(0.032 + 0.008 * Math.sin(i * 1.7), 0.05, 0.014).rotateX(0.7 * Math.sin(i)).rotateZ(a);
      k.add(q.translate(p.x + 0.017 * Math.cos(a), p.y + 0.017 * Math.sin(a), p.z + 0.015 * Math.cos(i * 1.9)), B);
    }
  }
  for (const s of [1, -1]) limb(k, B, [[s * 0.075, Y + 0.035, -0.12, 0.04], [s * 0.085, Y + 0.035, -0.21, 0.038], [s * 0.09, Y + 0.025, -0.265, 0.02]], { sides: 7, rings: 5, flat: 1.1 });
}

/** General Guisan on horseback at Ouchy (Otto Bänninger): bronze gone green, on a plain granite block 3.5 × 1.3 × 1.5 m. The block's long side with the
 *  second line looks over the lake (-z), the horse walks along it towards +x: west, as the laser of 2025 sees its head. t = kit turned so that -z runs there. */
export function generalOnHorse(k, t) {
  const B = 'bronzeD', Y = 1.5, L = (pts, o) => limb(t, B, pts.map(([x, y, z, ...r]) => [x, Y + y, z, ...r]), o), S = (rows) => rows.map(([y, ...r]) => [Y + y, ...r]);
  k.box('stone', 3.5, Y + 0.4, 1.3, 0, (Y - 0.4) / 2, 0, { r: 0.012 });
  inscription(k, 'chessD', [["COMMANDANT EN CHEF DE L'ARMEE SUISSE 1939-1945", 0.078, 1.27]], -0.65); inscription(t, 'chessD', [['GENERAL HENRI GUISAN', 0.075, 1.27]], -1.75);
  // the horse: chest, barrel, croup; neck and head in one, the mouth a little open; the tail blown back
  L([[0, 1.33, -0.92, 0.1, 1], [0, 1.36, -0.8, 0.31, 0.9], [0, 1.38, -0.5, 0.4, 0.86], [0, 1.36, -0.1, 0.39, 0.93], [0, 1.38, 0.3, 0.37, 0.98], [0, 1.44, 0.62, 0.37, 0.95], [0, 1.42, 0.86, 0.27, 0.95], [0, 1.4, 0.95, 0.1, 1]], { sides: 16, rings: 13 });
  L([[0, 1.45, -0.42, 0.42, 0.62], [0, 1.74, -0.62, 0.33, 0.58], [0, 2.06, -0.76, 0.235, 0.56], [0, 2.32, -0.88, 0.18, 0.6], [0, 2.42, -1.02, 0.165, 0.7], [0, 2.36, -1.2, 0.125, 0.72], [0, 2.28, -1.38, 0.09, 0.85], [0, 2.25, -1.47, 0.065, 0.95]], { sides: 11, rings: 14 });
  L([[0, 2.29, -0.98, 0.13, 0.7], [0, 2.22, -1.16, 0.085, 0.75], [0, 2.17, -1.32, 0.052, 0.85], [0, 2.16, -1.4, 0.03, 0.9]], { sides: 7, rings: 5 });
  for (const s of [-1, 1]) L([[s * 0.075, 2.48, -0.93, 0.045, 0.6], [s * 0.085, 2.58, -0.95, 0.04, 0.6], [s * 0.08, 2.67, -0.97, 0.008]], { sides: 5, rings: 4 });
  L([[0, 1.62, 0.84, 0.07], [0, 1.7, 1.02, 0.075], [0, 1.58, 1.24, 0.09], [0.02, 1.36, 1.38, 0.11, 0.7], [0.02, 1.12, 1.44, 0.045]], { sides: 8, rings: 9, wrinkle: 0.04 });
  L([[0, 2.5, -0.98, 0.03, 0.8], [0, 2.44, -0.82, 0.045, 0.7], [0, 2.18, -0.61, 0.05, 0.7], [0, 1.9, -0.42, 0.03, 0.8]], { sides: 5, rings: 9, wrinkle: 0.12 }); // mane
  // legs: the right fore leg lifted, the others on the ground
  const hoof = (x, y, z) => [[x, y + 0.13, z + 0.045, 0.062], [x, y + 0.085, z, 0.075], [x, y, z - 0.03, 0.098]], O = { sides: 8, rings: 11 };
  L([[-0.2, 1.36, -0.58, 0.22, 0.6], [-0.21, 1.05, -0.6, 0.135, 0.85], [-0.2, 0.68, -0.6, 0.08], [-0.2, 0.6, -0.6, 0.082], [-0.2, 0.3, -0.59, 0.052], ...hoof(-0.2, 0, -0.64)], O);
  L([[0.2, 1.36, -0.6, 0.22, 0.6], [0.21, 1.17, -0.84, 0.14, 0.85], [0.21, 1.1, -1.18, 0.082], [0.21, 1.03, -1.25, 0.084], [0.21, 0.76, -1.22, 0.052], [0.21, 0.64, -1.19, 0.062], [0.21, 0.57, -1.22, 0.075], [0.21, 0.48, -1.26, 0.092]], O);
  L([[-0.2, 1.45, 0.62, 0.32, 0.6], [-0.23, 1.1, 0.66, 0.2, 0.8], [-0.22, 0.72, 0.95, 0.092], [-0.22, 0.62, 1.0, 0.085], [-0.22, 0.34, 1.02, 0.055], ...hoof(-0.22, 0, 1.0)], O);
  L([[0.2, 1.45, 0.58, 0.32, 0.6], [0.23, 1.08, 0.46, 0.2, 0.8], [0.22, 0.7, 0.58, 0.092], [0.22, 0.6, 0.6, 0.085], [0.22, 0.33, 0.5, 0.055], ...hoof(0.22, 0, 0.42)], O);
  // the rider: greatcoat that falls over the horse's flanks, boots below it, kepi
  robe(t, B, S([[1.2, 0.5, 0.33, 0, -0.2, 0.05], [1.45, 0.49, 0.32, 0, -0.14, 0.05], [1.72, 0.41, 0.28, 0, -0.04, 0.04], [1.95, 0.27, 0.21, 0, 0.03, 0.02], [2.1, 0.225, 0.175, 0, 0.03, 0.01], [2.35, 0.275, 0.19, 0, 0.02, 0], [2.52, 0.275, 0.165, 0, 0.03, 0], [2.62, 0.18, 0.125, 0, 0.03, 0], [2.67, 0.085, 0.085, 0, 0.02, 0]]), { folds: 9, sides: 36, rings: 12 });
  L([[0, 2.6, 0.02, 0.095], [0, 2.7, 0.01, 0.08], [0, 2.76, 0, 0.08]], { sides: 9, rings: 3 });
  head(t, B, [0, Y + 2.83, -0.02], 0.31, { sides: 20, rings: 17 });
  robe(t, B, S([[2.87, 0.122, 0.142, 0, -0.015, 0], [2.95, 0.128, 0.146, 0, -0.01, 0], [3.02, 0.12, 0.136, 0, 0, 0], [3.03, 0.004, 0.004, 0, 0, 0]]), { sides: 16, rings: 5 });
  L([[-0.1, 2.885, -0.13, 0.012], [-0.06, 2.875, -0.19, 0.022], [0.06, 2.875, -0.19, 0.022], [0.1, 2.885, -0.13, 0.012]], { sides: 5, rings: 6 });
  L([[0.25, 2.5, 0.02, 0.1], [0.37, 2.32, 0.1, 0.09], [0.46, 2.14, 0.12, 0.078], [0.4, 2.02, 0.0, 0.07], [0.33, 1.93, -0.1, 0.06]], { sides: 9, rings: 9, wrinkle: 0.04 }); hand(t, B, [0.3, Y + 1.9, -0.15], [-0.2, -0.45, -0.4], 0.055, [0.7, 0, -0.35]);
  L([[-0.25, 2.5, 0.02, 0.1], [-0.36, 2.32, 0.04, 0.09], [-0.41, 2.15, 0.0, 0.078], [-0.33, 2.1, -0.14, 0.07], [-0.23, 2.12, -0.25, 0.06]], { sides: 9, rings: 9, wrinkle: 0.04 }); hand(t, B, [-0.17, Y + 2.13, -0.3], [0.45, 0.05, -0.3], 0.055, [0.2, 0.6, 0.3]);
  for (const s of [-1, 1]) L([[s * 0.46, 1.32, -0.26, 0.095], [s * 0.49, 1.08, -0.2, 0.085], [s * 0.49, 0.93, -0.18, 0.065], [s * 0.5, 0.87, -0.26, 0.06], [s * 0.52, 0.85, -0.42, 0.04]], { sides: 8, rings: 8 });
}

/** Guillaume Tell before the courts at Montbenon (a gift of Osiris, says its back), white marble: he stands on a rock with his left foot raised, bearded, a feather in his hat,
 *  in a belted tunic, both hands on the crossbow he holds across his thighs, the quiver on his right hip. No boy is with him (that group is in the chapel nearby). Round pedestal on a square foot
 *  with four scrolls; 6.67 m in all, the cornice at 3.45 m (laser of 2025). */
export function guillaumeTell(k) {
  const M = 'stone', s = 1.24, Y = 4.2, Q = ([x, y, z, r, ...o]) => [x * s, Y + y * s, z * s, r * s, ...o], L = (pts, o) => limb(k, M, pts.map(Q), o);
  k.box(M, 3.35, 0.9, 3.35, 0, 0, 0, { r: 0.02 }); k.box(M, 1.7, 0.9, 1.7, 0, 0.85, 0, { r: 0.02 });
  k.lathe(M, [[0.88, 1.28], [0.88, 1.4], [0.8, 1.5], [0.74, 1.56], [0.665, 2.66], [0.7, 2.7], [0.7, 2.76], [0.67, 2.78], [0.67, 3.08], [0.74, 3.12], [1.02, 3.3], [1.02, 3.42], [0.66, 3.48], [0.62, 3.74], [0.01, 3.76]], 22, true);
  // the scrolls at the four corners: a face that swings up to the shaft, two sides
  const prof = [[1.62, 0.45], [1.62, 0.95], [1.5, 1.05], [1.24, 1.12], [1.04, 1.3], [0.94, 1.46], [0.74, 1.46]];
  for (let q = 0; q < 4; q++) {
    const a = Math.PI / 4 + (q * Math.PI) / 2, [c, d] = [Math.cos(a), Math.sin(a)], w = 0.21, at = (r, y, o) => [c * r - d * o, y, d * r + c * o], P = [], tri = (...v) => v.forEach((p) => P.push(...p));
    for (let i = 0; i + 1 < prof.length; i++) {
      const [r0, y0] = prof[i], [r1, y1] = prof[i + 1];
      tri(at(r0, y0, w), at(r1, y1, w), at(r1, y1, -w), at(r0, y0, w), at(r1, y1, -w), at(r0, y0, -w));
      for (const o of [w, -w]) { const e = [at(0.6, 0.45, o), at(r1, y1, o), at(r0, y0, o)]; tri(...(o > 0 ? e : [e[0], e[2], e[1]])); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((P.length / 3) * 2).map((_, i) => P[Math.floor(i / 2) * 3 + (i % 2)]), 2)); g.computeVertexNormals(); k.add(g, M);
  }
  inscription(k, 'chessD', [['GUILLAUME TELL', 0.088, 2.3]], -0.69, { R: 0.69 });
  // the rock, with a step for the raised foot
  robe(k, M, [[3.7, 0.6, 0.57, 0, 0, 0.1], [3.92, 0.55, 0.52, 0, 0, 0.14], [4.08, 0.44, 0.42, 0.02, 0.03, 0.14], [4.2, 0.33, 0.33, 0.06, 0.02, 0.08], [4.21, 0.01, 0.01, 0.06, 0.02, 0]], { folds: 5, sides: 18, rings: 7, sharp: 1 });
  robe(k, M, [[3.9, 0.3, 0.28, -0.24, -0.2, 0.1], [4.35, 0.23, 0.22, -0.22, -0.2, 0.12], [4.5, 0.15, 0.19, -0.2, -0.22, 0.05], [4.51, 0.01, 0.01, -0.2, -0.22, 0]], { folds: 4, sides: 12, rings: 5, phase: 1, sharp: 1 });
  // legs, bare below the tunic, in sandals
  L([[0.1, 0.9, 0.02, 0.11], [0.12, 0.52, 0.02, 0.07], [0.125, 0.36, 0.05, 0.068], [0.13, 0.09, 0.05, 0.042], [0.13, 0.05, 0.0, 0.05], [0.15, 0.03, -0.14, 0.035]], { sides: 8, rings: 10 });
  L([[-0.09, 0.9, 0.0, 0.11], [-0.14, 0.74, -0.24, 0.078], [-0.145, 0.64, -0.26, 0.068], [-0.15, 0.35, -0.12, 0.043], [-0.155, 0.31, -0.17, 0.05], [-0.175, 0.285, -0.3, 0.035]], { sides: 8, rings: 10 });
  // tunic: skirt to the knees, belt, a full blouse above it, open at the neck
  robe(k, M, [[0.6, 0.24, 0.21, 0, -0.03, 0.09], [0.8, 0.215, 0.19, 0, -0.02, 0.08], [0.97, 0.17, 0.135, 0, 0, 0.05], [1.0, 0.175, 0.14, 0, 0, 0], [1.05, 0.175, 0.14, 0, 0, 0], [1.08, 0.18, 0.145, 0, 0, 0.03], [1.26, 0.215, 0.155, 0, 0, 0.035], [1.4, 0.215, 0.13, 0, 0.01, 0.02], [1.48, 0.13, 0.09, 0, 0.01, 0], [1.52, 0.06, 0.06, 0, 0, 0]].map(([y, a, b, c, d, f]) => [Y + y * s, a * s, b * s, c * s, d * s, f]), { folds: 11, sides: 34, rings: 12, phase: 0.4 });
  // arms: the right one across the body to the stock, the left one down to the bow; sleeves rolled up at the elbows
  L([[0.19, 1.41, 0.01, 0.075], [0.27, 1.24, 0.0, 0.075], [0.29, 1.12, -0.04, 0.062], [0.2, 1.0, -0.17, 0.042], [0.1, 0.93, -0.25, 0.032]], { sides: 8, rings: 9 }); hand(k, M, Q([0.05, 0.9, -0.27, 0]).slice(0, 3), [-0.4, -0.2, 0], 0.045 * s, [0, 0.7, -0.4]);
  L([[-0.19, 1.41, 0.01, 0.075], [-0.28, 1.24, 0.0, 0.075], [-0.32, 1.12, -0.03, 0.062], [-0.35, 0.98, -0.13, 0.042], [-0.36, 0.89, -0.21, 0.032]], { sides: 8, rings: 9 }); hand(k, M, Q([-0.36, 0.85, -0.25, 0]).slice(0, 3), [0, -0.5, -0.3], 0.045 * s, [0.8, 0.1, 0]);
  // crossbow: stock from beside his right knee up to his left, the bow across its end, its string
  const A = Q([0.16, 0.6, -0.3, 0]), E = Q([-0.55, 0.97, -0.3, 0]); k.bar(M, A.slice(0, 3), E.slice(0, 3), 0.045, 6);
  L([[-0.62, 0.66, -0.34, 0.012], [-0.65, 0.78, -0.33, 0.02], [-0.58, 0.95, -0.3, 0.026], [-0.42, 1.07, -0.27, 0.02], [-0.3, 1.09, -0.26, 0.012]], { sides: 5, rings: 9 });
  k.bar('bronzeD', Q([-0.62, 0.66, -0.34, 0]).slice(0, 3), Q([-0.3, 1.09, -0.26, 0]).slice(0, 3), 0.012, 3);
  // quiver on the right hip, behind
  k.box(M, 0.19, 0.34, 0.12, 0.26 * s, Y + 0.93 * s, 0.14 * s, { rz: -0.25, r: 0.015 });
  // neck, bearded head, hat with the brim turned up on one side, feather
  L([[0, 1.46, 0.0, 0.065], [0, 1.6, -0.02, 0.055]], { sides: 8, rings: 2 });
  head(k, M, Q([0, 1.655, -0.03, 0]).slice(0, 3), 0.235 * s, { tilt: 0.15, beard: 1.3, sides: 18, rings: 16 });
  robe(k, M, [[1.7, 0.115, 0.125, 0, -0.02, 0], [1.715, 0.175, 0.185, 0, -0.02, 0], [1.73, 0.17, 0.18, 0, -0.02, 0], [1.735, 0.105, 0.115, 0, -0.01, 0], [1.81, 0.085, 0.095, 0, 0, 0], [1.83, 0.01, 0.01, 0, 0, 0]].map(([y, a, b, c, d, f]) => [Y + y * s, a * s, b * s, c * s, d * s, f]), { sides: 16, rings: 12 });
  L([[-0.08, 1.76, 0.0, 0.012], [-0.11, 1.86, 0.03, 0.03, 0.4], [-0.09, 1.94, 0.07, 0.028, 0.4], [-0.05, 1.98, 0.1, 0.006]], { sides: 5, rings: 6 });
}
