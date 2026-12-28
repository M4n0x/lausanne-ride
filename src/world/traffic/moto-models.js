// Procedural scooters and motorbikes (no three.js here: plain typed arrays, so the tests can check them in Node). Our own shapes of the usual
// kinds, no make and no lettering. One description per kind, built three times: near (≤ 1,500 triangles), middle (≤ 350), far (≤ 40).
//
// Model space like the cars (models.js): metres, x right, y up (0 = road), −z forward, origin on the ground in the middle of the wheelbase.
// The vehicle stands upright here; those on a side stand are leaned over (`lean`) by the placing (motos.js), about the line of their tyres.
// Same attributes and materials as the cars, so that one material draws both; paint without a panel type (no car lamps on it).
import { Mesh, MAT, gridSurface } from './models.js';
import { PLATE_UV } from './format.js';

/** L × W over everything, H height of the body, WB wheelbase, R radius of the wheels, lean: how far over it stands on its stand, to the left (rad), steer: front wheel turned (rad, + left) */
export const MOTOS = [
  { name: 'scooter', L: 1.86, W: 0.72, H: 1.1, WB: 1.28, R: 0.24, lean: 0, steer: 0.3 },
  { name: 'city', L: 2.1, W: 0.74, H: 1.2, WB: 1.42, R: 0.33, lean: 0, steer: 0.35 },
  { name: 'maxi', L: 2.2, W: 0.78, H: 1.3, WB: 1.56, R: 0.285, lean: 0.14, steer: 0.32 },
  { name: 'naked', L: 2.08, W: 0.8, H: 1.1, WB: 1.42, R: 0.31, lean: 0.14, steer: 0.4 },
  { name: 'tourer', L: 2.22, W: 0.86, H: 1.35, WB: 1.52, R: 0.325, lean: 0.14, steer: 0.36 },
  { name: 'covered', L: 2.12, W: 0.82, H: 1.18, WB: 1.42, R: 0.3, lean: 0.1, steer: 0 },
];
export const MOTO_TRIANGLES = [1500, 350, 40];

const SEAT = { c: [0.022, 0.022, 0.023], p: [0.62, 0, 0, 0] }, DARK = { c: [0.03, 0.03, 0.032], p: [0.5, 0.2, 0, 0] };
const ENGINE = { c: [0.16, 0.162, 0.168], p: [0.45, 0.7, 0, 0] }, ALLOY = { c: [0.42, 0.425, 0.435], p: [0.38, 0.9, 0, 0] };
const SCREEN = { c: [0.14, 0.155, 0.165], p: [0.06, 0, 0.5, 0] }, LAMP = { c: [0.62, 0.63, 0.64], p: [0.22, 0.1, 0.5, 0] };
const COVER = { c: [0.2, 0.205, 0.215], p: [0.8, 0, 0, 0] }, DISC = { c: [0.36, 0.36, 0.37], p: [0.35, 1, 0, 0] };
const PAINT = MAT.paint, TYRE = MAT.tyre;
Object.entries({ SEAT, DARK, ENGINE, ALLOY, SCREEN, LAMP, COVER, DISC }).forEach(([k, m]) => { m.key = `moto${k}`; });
const shade = (y) => [Math.min(1, 0.62 + 0.55 * y), Math.max(0, 0.1 - 0.12 * y), 0];         // paint: darker and dustier towards the road

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** the tools of one level of detail (0 near, 1 middle): all parts go into `out` */
function tools(lod) {
  const near = lod === 0;
  const ring = (n, a, b, p) => Array.from({ length: n }, (_, k) => { const t = ((k + 0.5) / n) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); return [Math.sign(c) * Math.abs(c) ** p * a, Math.sign(s) * Math.abs(s) ** p * b]; });
  const thin = (S) => (near || S.length < 4 ? S : S.filter((_, i) => i === 0 || i === S.length - 1 || i % 2 === (S.length % 2 ? 0 : 1)));
  /** closed body along z: stations [z, y middle, half height, half width] */
  function body(out, S, mat, { n = 12, p = 0.75, x = 0, top = null } = {}) {
    const N = near ? n : mat === PAINT ? 6 : 4, Q = thin(S), P = Q.map(([z, y, h, w]) => ring(N, w, h, p).map(([a, b]) => [x + a, y + b, z]));
    const m = (i, j) => (top && P[i][j][1] + P[i][(j + 1) % N][1] > 2 * Q[i][1] + Q[i][2] * 1.1 ? top : mat);
    gridSurface(out, P, { wrap: true, flip: true, matOf: m, crease: near ? 0.45 : null, colourOf: (i, j, k) => (k === PAINT ? shade(P[i][j][1]) : null) });
    for (const [e, f] of [[0, 1], [P.length - 1, 0]]) cap(out, P[e], unit(sub(P[e][0].map((_, k) => P[e].reduce((s, q) => s + q[k], 0) / N), P[f ? 1 : P.length - 2].reduce((s, q) => [s[0] + q[0] / N, s[1] + q[1] / N, s[2] + q[2] / N], [0, 0, 0]))), mat);
  }
  /** upright shell: stations [y, z middle, half depth, half width] from the bottom up (leg shields, screens) */
  function shield(out, S, mat, { n = 8, p = 0.6, bow = 0 } = {}) {
    const N = near ? n : 4, Q = thin(S), P = Q.map(([y, z, d, w]) => ring(N, w, d, near ? p : 0.4).map(([a, b]) => [a, y, z + b + bow * (a / 0.25) ** 2]));
    gridSurface(out, P, { wrap: true, matOf: () => mat, crease: 0.35, colourOf: (i, j, k) => (k === PAINT ? shade(P[i][j][1]) : null) });
    cap(out, P[P.length - 1], [0, 1, 0], mat);
  }
  function cap(out, P, n, mat) {
    const c = mat === PAINT ? shade(P[0][1]) : null, v = P.map((q) => out.vert(q, n, mat, undefined, c)), t = cross(sub(P[1], P[0]), sub(P[2], P[0])), s = t[0] * n[0] + t[1] * n[1] + t[2] * n[2] > 0;
    for (let k = 1; k + 1 < P.length; k++) if (s) out.tri(v[0], v[k], v[k + 1]); else out.tri(v[0], v[k + 1], v[k]);
  }
  /** round bar through points; r or [r of each point] */
  function tube(out, pts, r, mat, n = 5, ends = false) {
    const N = near ? n : 3, P = pts.map((p, i) => {
      const d = unit(sub(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(0, i - 1)])), a = unit(cross(Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], d)), b = cross(d, a), q = Array.isArray(r) ? r[i] : r;
      return Array.from({ length: N }, (_, k) => { const t = (k / N) * Math.PI * 2, c = Math.cos(t) * q, s = Math.sin(t) * q; return [p[0] + a[0] * c + b[0] * s, p[1] + a[1] * c + b[1] * s, p[2] + a[2] * c + b[2] * s]; });
    });
    gridSurface(out, P, { wrap: true, flip: true, matOf: () => mat, colourOf: (i, j, k) => (k === PAINT ? shade(P[i][j][1]) : null) });
    if (ends) for (const e of [0, P.length - 1]) cap(out, P[e], unit(sub(pts[e], pts[e ? e - 1 : 1])), mat);
  }
  /** a disc, seen from the side of n */
  function disc(out, c, n, r, mat, k = 10) {
    const N = near ? k : 5, a = unit(cross(Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], n)), b = cross(n, a);
    cap(out, Array.from({ length: N }, (_, i) => { const t = (i / N) * Math.PI * 2, u = Math.cos(t) * r, v = Math.sin(t) * r; return [c[0] + a[0] * u + b[0] * v, c[1] + a[1] * u + b[1] * v, c[2] + a[2] * u + b[2] * v]; }), unit(n), mat);
  }
  function box(out, x0, x1, y0, y1, z0, z1, mat) {
    const v = (i) => [i & 1 ? x1 : x0, i & 2 ? y1 : y0, i & 4 ? z1 : z0];
    for (const [q, n] of [[[0, 2, 6, 4], [-1, 0, 0]], [[1, 5, 7, 3], [1, 0, 0]], [[2, 3, 7, 6], [0, 1, 0]], [[0, 4, 5, 1], [0, -1, 0]], [[0, 1, 3, 2], [0, 0, -1]], [[4, 6, 7, 5], [0, 0, 1]]]) cap(out, q.map(v), n, mat);
  }
  /** wheel round (0, R, z): a round tyre, a rim one sees through (spokes) or a pressed one (disc) */
  function wheel(out, z, R, w, { spokes = 0, rim = ALLOY, brake = 0 } = {}) {
    const N = near ? 18 : 8, at = (r, x, k) => { const t = (k / N) * Math.PI * 2; return [x, R + r * Math.cos(t), z + r * Math.sin(t)]; };
    const lathe = (prof, matOf) => { gridSurface(out, prof.map(([r, x]) => Array.from({ length: N }, (_, k) => at(r, x, k))), { wrap: true, crease: 0.4, flip: true, matOf }); };
    const h = w / 2, q = R - w * 0.72;
    if (!near) { lathe([[0, -h * 0.5], [q, -h * 0.8], [R, -h * 0.45], [R, h * 0.45], [q, h * 0.8], [0, h * 0.5]].slice(0, 6), (i) => (i === 0 || i === 4 ? (spokes && rim === DARK ? DARK : rim) : TYRE)); return; }
    if (!spokes) {
      lathe([[0, -h * 0.55], [q * 0.92, -h * 0.35], [q, -h * 0.85], [R - w * 0.2, -h], [R, -h * 0.4], [R, h * 0.4], [R - w * 0.2, h], [q, h * 0.85], [q * 0.92, h * 0.35], [0, h * 0.55]], (i, j) => (i > 1 && i < 7 ? TYRE : i === 1 || i === 7 ? rim : j % 4 === 3 ? DARK : rim));
      return;
    }
    lathe([[q - 0.018, h * 0.55], [q - 0.018, -h * 0.55], [q, -h * 0.85], [R - w * 0.2, -h], [R, -h * 0.4], [R, h * 0.4], [R - w * 0.2, h], [q, h * 0.85], [q - 0.018, h * 0.55]], (i) => (i > 1 && i < 7 ? TYRE : rim));
    for (let k = 0; k < spokes; k++) {
      const t = ((k + 0.5) / spokes) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), u = 0.017, P = [0.03, q].map((r) => [[-0.014, -u], [0.014, -u], [0.014, u], [-0.014, u]].map(([x, e]) => [x, R + r * c - e * s, z + r * s + e * c]));
      gridSurface(out, P, { wrap: true, flip: false, crease: 0.5, matOf: () => rim });
    }
    tube(out, [[-h, R, z], [h, R, z]], 0.036, DARK, 5, true);
    if (brake) for (const s of brake > 1 ? [-1, 1] : [-1]) disc(out, [s * h * 0.95, R, z], [s, 0, 0], q * 0.62, DISC, 10);
  }
  /** mudguard over the wheel round (y, z) from angle a to b (0 = top, + forwards) */
  function guard(out, y, z, r, w, a, b, mat, n = 6) {
    const N = near ? n : 2, P = Array.from({ length: N + 1 }, (_, k) => { const t = a + ((b - a) * k) / N, c = Math.cos(t), s = Math.sin(t); return [[-w, r - w * 0.6], [-w * 0.6, r], [w * 0.6, r], [w, r - w * 0.6]].map(([x, q]) => [x, y + q * c, z - q * s]); });
    for (const flip of near ? [true, false] : [true]) gridSurface(out, P, { matOf: () => (flip ? mat : DARK), flip, colourOf: (i, j, k) => (k === PAINT ? shade(P[i][j][1]) : null) });
  }
  /** Swiss plate of a motorbike, 180 x 140 mm, under the tail light */
  function plate(out, y, z, tilt = 0.25) {
    const [u0, v0, u1, v1] = PLATE_UV.tall, c = Math.cos(tilt), s = Math.sin(tilt), n = [0, -s, c].map((v, i) => (i === 1 ? s : v)), v = [[-1, -1, u0, v0], [1, -1, u1, v0], [1, 1, u1, v1], [-1, 1, u0, v1]].map(([x, h, u, w]) => out.vert([x * 0.09, y + h * 0.07 * c, z - h * 0.07 * s], n, MAT.plate, [u, w]));
    out.tri(v[0], v[1], v[2]); out.tri(v[0], v[2], v[3]);
  }
  /** handlebar with grips, levers and mirrors: half width w at height y; m = height of the mirrors above it */
  function bars(out, y, z, w, m = 0.2, col = DARK) {
    if (near) tube(out, [[-w * 0.62, y, z + 0.02], [-w * 0.35, y - 0.02, z - 0.03], [w * 0.35, y - 0.02, z - 0.03], [w * 0.62, y, z + 0.02]], 0.013, col, 4);
    else { tube(out, [[-w, y, z + 0.04], [w, y, z + 0.04]], 0.02, DARK); for (const s of [-1, 1]) for (const e of [-1, 1]) disc(out, [s * w * 0.86, y + m + 0.02, z - 0.03], [0, 0, e], 0.055, DARK); return; }
    for (const s of [-1, 1]) {
      tube(out, [[s * w * 0.6, y, z + 0.015], [s * w, y - 0.005, z + 0.06]], 0.019, DARK, 5, near);
      if (near) tube(out, [[s * w * 0.62, y + 0.005, z - 0.03], [s * w * 0.95, y - 0.005, z - 0.012]], 0.006, ALLOY, 3);
      if (near) tube(out, [[s * w * 0.55, y + 0.01, z], [s * w * 0.8, y + m, z - 0.03]], 0.006, DARK, 3);
      const c = [s * w * 0.86, y + m + 0.02, z - 0.03];
      body(out, [[c[2] - 0.028, c[1], 0.02, 0.03], [c[2], c[1], 0.045, 0.07]], DARK, { n: 5, p: 0.9, x: c[0] });
      if (near) disc(out, [c[0], c[1], c[2] + 0.002], [0, 0, 1], 0.043, MAT.mirror, 6);
    }
  }
  /** side stand to the left (its foot on the ground when the bike leans over by `lean`) or centre stand */
  function stand(out, z, y, lean) {
    if (!near) return;
    if (lean) { const x = -0.27; tube(out, [[-0.1, y, z], [x, -x * Math.tan(lean) + 0.012, z + 0.03]], 0.013, DARK, 4); box(out, x - 0.035, x + 0.02, -x * Math.tan(lean), -x * Math.tan(lean) + 0.012, z, z + 0.07, DARK); return; }
    for (const s of [-1, 1]) tube(out, [[s * 0.07, y, z], [s * 0.14, 0.012, z + 0.06]], 0.013, DARK, 4);
  }
  return { near, body, shield, tube, disc, box, wheel, guard, plate, bars, stand, cap };
}

/** turns what steers about the steering head: axis through (0, y, z), raked back by `rake`, by `a` to the left */
function steered(y, z, rake, a) {
  const u = [0, Math.cos(rake), Math.sin(rake)], c = Math.cos(a), s = Math.sin(a), k = 1 - c, [ux, uy, uz] = u;
  const R = [c + ux * ux * k, ux * uy * k - uz * s, ux * uz * k + uy * s, uy * ux * k + uz * s, c + uy * uy * k, uy * uz * k - ux * s, uz * ux * k - uy * s, uz * uy * k + ux * s, c + uz * uz * k];
  return [R[0], R[1], R[2], -(R[1] * y + R[2] * z), R[3], R[4], R[5], y - (R[4] * y + R[5] * z), R[6], R[7], R[8], z - (R[7] * y + R[8] * z)];
}

const KINDS = {
  /** small classic scooter: round tail over small wheels, leg shield, flat floor, one round lamp on the handlebar */
  scooter(T, t, out, front) {
    const a = T.WB / 2, R = T.R, { near } = t;
    t.wheel(front, -a, R, 0.1); t.wheel(out, a, R, 0.1);
    t.body(front, [[-a - 0.27, 0.35, 0.035, 0.04], [-a - 0.16, 0.41, 0.075, 0.09], [-a, 0.44, 0.09, 0.1], [-a + 0.15, 0.43, 0.075, 0.085], [-a + 0.2, 0.42, 0.04, 0.05]], PAINT, { n: 8 });
    t.shield(out, [[0.27, -0.34, 0.05, 0.19], [0.36, -0.4, 0.035, 0.23], [0.6, -0.435, 0.028, 0.25], [0.8, -0.46, 0.032, 0.21], [0.92, -0.475, 0.04, 0.1]], PAINT, { n: 10, bow: 0.05 });
    t.box(out, -0.17, 0.17, 0.24, 0.285, -0.36, 0.1, near ? DARK : PAINT);
    t.body(out, [[0.03, 0.47, 0.2, 0.12], [0.1, 0.48, 0.235, 0.165], [0.32, 0.475, 0.255, 0.21], [0.56, 0.475, 0.255, 0.225], [0.76, 0.51, 0.205, 0.19], [0.89, 0.55, 0.13, 0.12], [0.94, 0.57, 0.06, 0.06]], PAINT, { n: 12, p: 0.85 });
    t.body(out, [[-0.03, 0.735, 0.035, 0.1], [0.06, 0.755, 0.05, 0.13], [0.34, 0.765, 0.05, 0.14], [0.62, 0.785, 0.05, 0.13], [0.72, 0.785, 0.03, 0.09]], SEAT, { n: 8, p: 0.6 });
    if (near) t.tube(front, [[0, 0.44, -a + 0.04], [0, 0.95, -0.48]], 0.03, PAINT, 6);
    t.body(front, [[-0.62, 1.0, 0.055, 0.055], [-0.58, 1.0, 0.085, 0.09], [-0.48, 1.0, 0.075, 0.12], [-0.4, 0.99, 0.03, 0.08]], PAINT, { n: 8, p: 0.9 });
    t.disc(front, [0, 1.0, -0.623], [0, 0, -1], 0.062, LAMP);
    t.bars(front, 1.01, -0.49, 0.34, 0.18);
    t.body(out, [[0.9, 0.62, 0.03, 0.05], [0.955, 0.62, 0.025, 0.045]], MAT.tail, { n: 6 });
    t.plate(out, 0.47, 0.955, 0.15);
    t.tube(out, [[0.15, 0.2, 0.25], [0.17, 0.21, 0.5], [0.17, 0.22, 0.82]], [0.025, 0.05, 0.045], near ? ALLOY : DARK, 7, true);
    if (near) { t.tube(out, [[-0.1, 0.76, 0.66], [-0.1, 0.83, 0.86], [0.1, 0.83, 0.86], [0.1, 0.76, 0.66]], 0.009, MAT.chrome, 4); for (const s of [-1, 1]) t.disc(front, [s * 0.16, 0.8, -0.505], [0, 0, -1], 0.022, MAT.amber, 6); }
    t.stand(out, 0.2, 0.26, T.lean);
  },
  /** city scooter with big wheels, flat floor, small screen and a top case: the most frequent one */
  city(T, t, out, front) {
    const a = T.WB / 2, R = T.R, { near } = t;
    t.wheel(front, -a, R, 0.1, { spokes: 5, rim: DARK, brake: 1 }); t.wheel(out, a, R, 0.11, { spokes: 5, rim: DARK });
    t.guard(front, R, -a, R + 0.035, 0.07, -0.75, 0.6, PAINT);
    if (near) for (const s of [-1, 1]) t.tube(front, [[s * 0.075, R, -a], [s * 0.075, 0.68, -a + 0.17]], 0.019, DARK, 5);
    t.shield(out, [[0.31, -0.32, 0.06, 0.15], [0.45, -0.39, 0.06, 0.2], [0.68, -0.44, 0.07, 0.215], [0.9, -0.475, 0.07, 0.17], [1.0, -0.47, 0.05, 0.1]], PAINT, { n: 10, bow: 0.05 });
    t.box(out, -0.15, 0.15, 0.25, 0.32, -0.34, 0.12, DARK);
    t.body(out, [[0.05, 0.5, 0.2, 0.12], [0.18, 0.56, 0.2, 0.16], [0.45, 0.62, 0.165, 0.17], [0.7, 0.68, 0.12, 0.15], [0.92, 0.74, 0.06, 0.09]], PAINT, { n: 10, p: 0.7 });
    t.body(out, [[0.0, 0.76, 0.04, 0.11], [0.1, 0.785, 0.05, 0.14], [0.4, 0.8, 0.055, 0.155], [0.7, 0.835, 0.05, 0.13], [0.8, 0.84, 0.03, 0.1]], SEAT, { n: 8, p: 0.6 });
    t.body(front, [[-0.58, 1.03, 0.05, 0.08], [-0.52, 1.05, 0.075, 0.13], [-0.42, 1.05, 0.05, 0.12]], PAINT, { n: 8 });
    t.disc(out, [0, 0.83, -0.575], [0, 0.12, -1], 0.07, LAMP);
    if (near) t.shield(front, [[1.08, -0.53, 0.006, 0.13], [1.19, -0.49, 0.006, 0.14], [1.27, -0.46, 0.005, 0.09]], SCREEN, { n: 8, bow: 0.05 });
    t.bars(front, 1.08, -0.45, 0.35, 0.2);
    t.body(out, [[0.62, 1.02, 0.09, 0.15], [0.68, 1.03, 0.13, 0.19], [0.94, 1.03, 0.13, 0.2], [1.02, 1.02, 0.09, 0.16]], DARK, { n: 10, p: 0.55 });
    t.body(out, [[0.9, 0.77, 0.03, 0.08], [0.965, 0.77, 0.02, 0.07]], MAT.tail, { n: 6 });
    if (near) { t.guard(out, R, a, R + 0.04, 0.07, -1.35, -0.4, DARK, 4); t.box(out, -0.09, 0.09, 0.8, 0.92, 0.7, 0.94, DARK); }
    t.plate(out, 0.62, 1.0, 0.3);
    t.tube(out, [[0.13, 0.3, 0.12], [0.17, 0.32, 0.36], [0.18, 0.4, 0.86]], [0.022, 0.05, 0.05], near ? ENGINE : DARK, 7, true);
    if (near) t.box(out, -0.16, -0.07, 0.24, 0.42, 0.22, 0.72, ENGINE);
    t.stand(out, 0.24, 0.28, T.lean);
  },
  /** maxi scooter: long, low, a wide nose with a tall screen, a stepped seat */
  maxi(T, t, out, front) {
    const a = T.WB / 2, R = T.R, { near } = t;
    t.wheel(front, -a, R, 0.12, { spokes: 5, rim: ENGINE, brake: 2 }); t.wheel(out, a, R, 0.15, { spokes: 5, rim: ENGINE });
    t.guard(front, R, -a, R + 0.035, 0.085, -0.8, 0.7, PAINT);
    t.body(out, [[-0.93, 0.76, 0.05, 0.08], [-0.84, 0.75, 0.13, 0.19], [-0.66, 0.74, 0.21, 0.27], [-0.46, 0.68, 0.29, 0.29], [-0.3, 0.55, 0.28, 0.25], [-0.2, 0.46, 0.2, 0.19]], PAINT, { n: 10, p: 0.72 });
    t.body(out, [[-0.36, 0.38, 0.12, 0.22], [-0.1, 0.4, 0.15, 0.23], [0.2, 0.42, 0.17, 0.22], [0.4, 0.46, 0.15, 0.18]], DARK, { n: 8, p: 0.55 });
    t.body(out, [[0.0, 0.58, 0.1, 0.12], [0.18, 0.62, 0.15, 0.19], [0.5, 0.67, 0.15, 0.2], [0.8, 0.74, 0.11, 0.16], [1.03, 0.82, 0.045, 0.07]], PAINT, { n: 10, p: 0.7 });
    t.body(out, [[-0.02, 0.72, 0.05, 0.11], [0.1, 0.75, 0.06, 0.16], [0.4, 0.78, 0.06, 0.18], [0.46, 0.85, 0.08, 0.17], [0.84, 0.89, 0.055, 0.14], [0.92, 0.89, 0.03, 0.09]], SEAT, { n: 8, p: 0.6 });
    if (!near) t.disc(out, [0, 0.76, -0.932], [0, 0, -1], 0.07, LAMP); else for (const s of [-1, 1]) t.body(out, [[-0.885, 0.74, 0.02, 0.03], [-0.8, 0.77, 0.05, 0.075]], LAMP, { n: 6, x: s * 0.13 });
    t.shield(out, [[0.93, -0.74, 0.006, 0.17], [1.06, -0.66, 0.006, 0.185], [1.2, -0.58, 0.006, 0.15], [1.26, -0.55, 0.005, 0.09]], SCREEN, { n: 8, bow: 0.07 });
    if (near) for (const s of [-1, 1]) t.tube(front, [[s * 0.09, R, -a], [s * 0.09, 0.66, -a + 0.18]], 0.022, DARK, 5);
    t.bars(front, 1.04, -0.42, 0.38, 0.16);
    t.body(out, [[0.96, 0.8, 0.035, 0.11], [1.045, 0.81, 0.02, 0.09]], MAT.tail, { n: 6 });
    t.plate(out, 0.6, 1.06, 0.35);
    if (near) t.guard(out, R, a, R + 0.045, 0.08, -1.2, -0.3, DARK, 4);
    t.tube(out, [[0.17, 0.3, 0.2], [0.21, 0.34, 0.48], [0.22, 0.43, 0.98]], [0.03, 0.065, 0.06], near ? ALLOY : DARK, 6, true);
    t.stand(out, 0.02, 0.27, T.lean);
  },
  /** naked motorbike: tank, open engine, round lamp, short tail */
  naked(T, t, out, front) {
    const a = T.WB / 2, R = T.R, { near } = t;
    t.wheel(front, -a, R, 0.12, { spokes: 5, rim: DARK, brake: 2 }); t.wheel(out, a, R, 0.17, { spokes: 5, rim: DARK, brake: 1 });
    t.guard(front, R, -a, R + 0.03, 0.075, -0.7, 0.6, PAINT, 5);
    for (const s of [-1, 1]) t.tube(front, [[s * 0.1, R, -a], [s * 0.1, 0.62, -a + 0.13], [s * 0.1, 1.0, -a + 0.29]], [0.028, 0.026, 0.02], ALLOY, 6);
    t.body(out, [[-0.47, 0.83, 0.05, 0.07], [-0.4, 0.86, 0.1, 0.13], [-0.22, 0.88, 0.12, 0.155], [-0.02, 0.85, 0.1, 0.13], [0.1, 0.8, 0.05, 0.08]], PAINT, { n: 10, p: 0.8 });
    t.body(out, [[-0.36, 0.48, 0.14, 0.15], [-0.22, 0.47, 0.2, 0.19], [0.02, 0.45, 0.19, 0.2], [0.2, 0.42, 0.13, 0.16]], ENGINE, { n: 8, p: 0.45 });
    if (near) {
      t.box(out, -0.13, 0.13, 0.52, 0.76, -0.44, -0.39, DARK);                                                             // radiator
      for (const s of [-1, 1]) { t.tube(out, [[s * 0.06, 0.84, -0.42], [s * 0.15, 0.68, -0.1], [s * 0.13, 0.42, 0.22]], 0.02, DARK, 4); t.tube(out, [[s * 0.1, 0.72, 0.05], [s * 0.09, 0.8, 0.6]], 0.014, DARK, 4); }
      t.tube(out, [[0, 0.44, 0.24], [0, 0.72, 0.36]], 0.035, ENGINE, 6);                                                    // spring
      for (const x of [-0.06, 0.06]) t.tube(out, [[x, 0.5, -0.37], [x, 0.3, -0.36], [x * 0.6 + 0.05, 0.23, -0.1], [0.12, 0.27, 0.24]], 0.02, ALLOY, 3);
    }
    for (const s of [-1, 1]) t.tube(out, [[s * 0.11, 0.38, 0.18], [s * 0.115, R, a]], 0.026, DARK, 4);
    t.body(out, [[0.05, 0.8, 0.045, 0.1], [0.16, 0.81, 0.045, 0.14], [0.4, 0.83, 0.05, 0.13], [0.68, 0.89, 0.045, 0.1], [0.76, 0.9, 0.025, 0.07]], SEAT, { n: 8, p: 0.6 });
    t.body(out, [[0.3, 0.76, 0.035, 0.1], [0.6, 0.82, 0.045, 0.1], [0.86, 0.9, 0.03, 0.06]], PAINT, { n: 8, p: 0.7 });
    t.body(front, [[-0.68, 0.88, 0.085, 0.085], [-0.6, 0.88, 0.09, 0.09], [-0.52, 0.88, 0.05, 0.05]], DARK, { n: 10, p: 1 });
    t.disc(front, [0, 0.88, -0.684], [0, 0, -1], 0.078, LAMP, 12);
    t.bars(front, 1.05, -0.4, 0.385, 0.2);
    t.body(out, [[0.86, 0.88, 0.022, 0.05], [0.9, 0.89, 0.018, 0.045]], MAT.tail, { n: 6 });
    if (near) t.tube(out, [[0, 0.86, 0.78], [0, 0.7, 0.93]], 0.016, DARK, 4);
    t.plate(out, 0.62, 0.96, 0.35);
    t.tube(out, [[0.14, 0.3, 0.2], [0.17, 0.36, 0.38], [0.19, 0.47, 0.84]], [0.024, 0.052, 0.048], ALLOY, 8, true);
    t.stand(out, 0.0, 0.32, T.lean);
  },
  /** tourer: high, a beaked fairing with a screen, side cases and a top case */
  tourer(T, t, out, front) {
    const a = T.WB / 2, R = T.R, { near } = t;
    t.wheel(front, -a, R, 0.12, { spokes: 5, rim: DARK, brake: 2 }); t.wheel(out, a, R, 0.16, { spokes: 5, rim: DARK });
    t.guard(front, R, -a, R + 0.035, 0.08, -0.7, 0.6, DARK, 3);
    for (const s of near ? [-1, 1] : []) t.tube(front, [[s * 0.1, R, -a], [s * 0.1, 0.64, -a + 0.14], [s * 0.1, 0.95, -a + 0.27]], [0.03, 0.027, 0.024], DARK, 5);
    t.body(out, [[-0.98, 0.83, 0.015, 0.05], [-0.8, 0.88, 0.09, 0.13], [-0.6, 0.9, 0.17, 0.2], [-0.2, 0.9, 0.15, 0.17], [0.08, 0.84, 0.06, 0.09]], PAINT, { n: 10, p: 0.75 });
    t.body(out, [[-0.4, 0.5, 0.16, 0.18], [-0.2, 0.48, 0.21, 0.22], [0.04, 0.46, 0.2, 0.21], [0.24, 0.44, 0.13, 0.16]], ENGINE, { n: 8, p: 0.45 });
    if (near) for (const s of [-1, 1]) { t.tube(out, [[s * 0.1, 0.78, -0.4], [s * 0.17, 0.62, -0.05], [s * 0.13, 0.42, 0.26]], 0.02, DARK, 4); t.tube(out, [[s * 0.12, 0.38, 0.2], [s * 0.12, R, a]], 0.026, DARK, 4); }
    t.body(out, [[0.02, 0.85, 0.045, 0.1], [0.14, 0.86, 0.05, 0.15], [0.36, 0.88, 0.055, 0.15], [0.42, 0.93, 0.06, 0.14], [0.68, 0.94, 0.04, 0.12]], SEAT, { n: 8, p: 0.6 });
    for (const s of [-1, 1]) t.body(out, [[0.34, 0.68, 0.13, 0.06], [0.4, 0.68, 0.17, 0.095], [0.84, 0.7, 0.17, 0.095], [0.92, 0.7, 0.13, 0.06]], ENGINE, { n: 6, p: 0.5, x: s * 0.26 });
    t.body(out, [[0.6, 1.14, 0.1, 0.17], [0.66, 1.15, 0.145, 0.22], [0.98, 1.15, 0.145, 0.22], [1.05, 1.14, 0.1, 0.17]], DARK, { n: 8, p: 0.5 });
    if (near) t.box(out, -0.1, 0.1, 0.94, 1.0, 0.6, 1.0, DARK);
    if (near) for (const s of [-1, 1]) t.body(out, [[-0.83, 0.9, 0.025, 0.03], [-0.74, 0.92, 0.05, 0.06]], LAMP, { n: 6, x: s * 0.085 });
    t.shield(out, [[1.0, -0.66, 0.006, 0.13], [1.15, -0.58, 0.006, 0.145], [1.29, -0.51, 0.006, 0.1]], SCREEN, { n: 8, bow: 0.05 });
    t.bars(front, 1.13, -0.4, 0.4, 0.17);
    if (near) t.body(out, [[0.96, 0.93, 0.025, 0.07], [1.0, 0.93, 0.02, 0.06]], MAT.tail, { n: 6 });
    t.plate(out, 0.7, 1.03, 0.3);
    t.tube(out, [[0.14, 0.3, 0.2], [0.17, 0.33, 0.4], [0.18, 0.38, 0.88]], [0.024, 0.045, 0.045], ALLOY, 6, true);
    t.stand(out, 0.02, 0.33, T.lean);
  },
  /** any of them under a grey cover: the peaks of the mirrors, the dip of the seat, folds, the feet of the wheels */
  covered(T, t, out) {
    const a = T.WB / 2, R = T.R, { near } = t;
    t.wheel(out, -a, R, 0.11); t.wheel(out, a, R, 0.14);
    const S = [[-1.02, 0.52, 0.09, 0.14], [-0.97, 0.7, 0.14, 0.15], [-0.78, 0.9, 0.2, 0.17], [-0.56, 1.1, 0.34, 0.2], [-0.4, 1.16, 0.4, 0.21], [-0.22, 1.02, 0.36, 0.23], [0.02, 0.9, 0.31, 0.24], [0.4, 0.9, 0.29, 0.24], [0.76, 0.92, 0.26, 0.2], [0.95, 0.84, 0.2, 0.17], [1.03, 0.6, 0.13, 0.16]];
    const n = near ? 14 : 6, Q = near ? S : S.filter((_, i) => i % 2 === 0 || i === 9);
    const P = Q.map(([z, h, w, y0], i) => Array.from({ length: n + 1 }, (_, k) => {
      const t0 = (k / n) * Math.PI, c = Math.cos(t0), s = Math.sin(t0), fold = near ? 1 + 0.05 * Math.sin(i * 2.3 + k * 2.1) * (1 - s) : 1;
      return [-Math.sign(c) * Math.abs(c) ** 0.55 * w * fold * (1 + 0.12 * (1 - s)), y0 + (h - y0) * s ** 0.7 + (near && !s ? 0.02 * Math.sin(i * 1.9) : 0), z];
    }));
    gridSurface(out, P, { matOf: () => COVER, colourOf: (i, j) => COVER.c.map((v) => v * (0.72 + 0.28 * Math.min(1, P[i][j][1]))) });
    for (const e of [0, P.length - 1]) t.cap(out, P[e], [0, 0, e ? 1 : -1], COVER);
    t.stand(out, 0.1, 0.3, T.lean);
  },
};

/** the far version: a few plates and a hull, for what is a few pixels high */
function farMesh(T, k) {
  const out = new Mesh(), a = T.WB / 2, w = k === 5 ? 0.3 : 0.17, t = tools(1);
  for (const z of [-a, a]) for (const s of [-1, 1]) t.cap(out, [[-1, -0.45], [-0.45, -1], [0.45, -1], [1, -0.45], [0.7, 0.8], [-0.7, 0.8]].map(([u, v]) => [s * 0.05, T.R + v * T.R, z + u * T.R]), [s, 0, 0], TYRE);
  const m = k === 5 ? COVER : PAINT, c = m === PAINT ? [0.85, 0.05, 0] : null, top = k === 5 ? 0 : 1;
  const H = [[-a - 0.1, 0.5, 0.75], [-0.5, 0.35, T.H - 0.08], [-0.05, 0.3, 0.84], [a + 0.25, 0.5, 0.92]];
  const P = H.map(([z, y0, y1], i) => [[-w, y0, z], [-w * 0.8, y1, z], [w * 0.8, y1, z], [w, y0, z]].map((q) => (i === 0 ? [q[0] * 0.5, q[1], q[2]] : q)));
  gridSurface(out, P, { matOf: (i, j) => (top && j === 1 && i === 2 ? SEAT : m), crease: 0.6, colourOf: (i, j, q) => (q === PAINT ? c : null) });
  t.cap(out, P[0], [0, 0, -1], m); t.cap(out, P[3], [0, 0, 1], m);
  return out;
}

/** mesh of a kind (index in MOTOS) at a level of detail: 0 near, 1 middle, 2 far */
export function motoMesh(kind, lod) {
  const T = MOTOS[kind];
  if (lod === 2) return farMesh(T, kind);
  const out = new Mesh(), front = new Mesh();
  KINDS[T.name](T, tools(lod), out, front);
  if (front.count) out.append(front, steered(0.9, -T.WB / 2 + 0.28, 0.44, T.steer));
  // the middle of a pressed wheel is a point: no triangles without an area
  const P = out.pos, at = (i) => [P[3 * i], P[3 * i + 1], P[3 * i + 2]], idx = [];
  for (let i = 0; i < out.idx.length; i += 3) { const [a, b, c] = [at(out.idx[i]), at(out.idx[i + 1]), at(out.idx[i + 2])]; if (Math.hypot(...cross(sub(b, a), sub(c, a))) > 1e-9) idx.push(out.idx[i], out.idx[i + 1], out.idx[i + 2]); }
  out.idx = idx;
  return out;
}
